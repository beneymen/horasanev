"""Core state for HorasanEv: storage, tablets, push channel, rules and kitchen timers."""

from __future__ import annotations

import copy
from datetime import datetime, timedelta
import logging
from typing import Any, Callable
import uuid

from homeassistant.core import CALLBACK_TYPE, Event, HomeAssistant, State, callback
from homeassistant.helpers.event import (
    async_call_later,
    async_track_point_in_utc_time,
    async_track_state_change_event,
    async_track_time_interval,
)
from homeassistant.helpers.storage import Store
from homeassistant.util import dt as dt_util

from .const import (
    EVENT_RULE_FIRED,
    EVENT_TIMER_FINISHED,
    KITCHEN_TIMER_COUNT,
    STORAGE_KEY,
    STORAGE_VERSION,
)

_LOGGER = logging.getLogger(__name__)

MAX_BACKUPS = 15
CHARGE_CHECK = timedelta(minutes=5)
# With no battery report for this long, charge anyway: a flat tablet cannot report either.
CHARGE_STALE = timedelta(hours=6)
TABLET_FIELDS = {
    "name",
    "rooms",
    "start_page",
    "theme",
    "screensaver",
    "wake_sensors",
    "power",
    "charge",
    "dnd",
    "screen_hours",
    "return_home",
    "large_cards",
    "doorbell_target",
    "kiosk",
}


def _default_timers() -> dict[str, dict[str, Any]]:
    return {
        f"t{i}": {
            "id": f"t{i}",
            "name": f"Zamanlayıcı {i}",
            "state": "idle",
            "duration": 0,
            "remaining": 0,
            "end": None,
        }
        for i in range(1, KITCHEN_TIMER_COUNT + 1)
    }


class HorasanEvManager:
    """Hold everything the panel stores and pushes."""

    def __init__(self, hass: HomeAssistant) -> None:
        self.hass = hass
        self._store: Store[dict[str, Any]] = Store(hass, STORAGE_VERSION, STORAGE_KEY)
        self.config: dict[str, Any] = {}
        self.tablets: dict[str, dict[str, Any]] = {}
        self.timers: dict[str, dict[str, Any]] = _default_timers()
        self.backups: list[dict[str, Any]] = []
        self._subscribers: dict[int, tuple[str | None, Callable[[dict[str, Any]], None]]] = {}
        self._next_sub = 0
        self._rule_unsubs: list[CALLBACK_TYPE] = []
        self._rule_pending: dict[str, CALLBACK_TYPE] = {}
        self._rule_last_fired: dict[str, datetime] = {}
        self._timer_unsubs: dict[str, CALLBACK_TYPE] = {}
        self._charge_unsub: CALLBACK_TYPE | None = None

    # ------------------------------------------------------------------ storage
    async def async_load(self) -> None:
        data = await self._store.async_load() or {}
        self.config = data.get("config") or {}
        self.tablets = data.get("tablets") or {}
        self.backups = data.get("backups") or []
        stored_timers = data.get("timers") or {}
        for key, value in stored_timers.items():
            if key in self.timers:
                self.timers[key].update(value)
        self._restore_timers()
        self._setup_rules()
        self._charge_unsub = async_track_time_interval(self.hass, self._check_charging, CHARGE_CHECK)

    @callback
    def _data(self) -> dict[str, Any]:
        return {
            "config": self.config,
            "tablets": self.tablets,
            "timers": self.timers,
            "backups": self.backups,
        }

    @callback
    def _schedule_save(self) -> None:
        self._store.async_delay_save(self._data, 1.0)

    async def async_unload(self) -> None:
        if self._charge_unsub:
            self._charge_unsub()
            self._charge_unsub = None
        for unsub in self._rule_unsubs:
            unsub()
        self._rule_unsubs.clear()
        for unsub in self._rule_pending.values():
            unsub()
        self._rule_pending.clear()
        for unsub in self._timer_unsubs.values():
            unsub()
        self._timer_unsubs.clear()
        await self._store.async_save(self._data())

    # ------------------------------------------------------------------- config
    @callback
    def save_config(self, config: dict[str, Any], origin: str | None, user: str | None) -> None:
        if self.config:
            self.backups.insert(
                0,
                {
                    "id": uuid.uuid4().hex[:10],
                    "time": dt_util.utcnow().isoformat(),
                    "user": user,
                    "config": copy.deepcopy(self.config),
                },
            )
            del self.backups[MAX_BACKUPS:]
        self.config = config
        self._schedule_save()
        self._setup_rules()
        self.push({"type": "config", "config": config, "origin": origin})

    @callback
    def restore_backup(self, backup_id: str, user: str | None) -> bool:
        for backup in self.backups:
            if backup["id"] == backup_id:
                self.save_config(copy.deepcopy(backup["config"]), None, user)
                return True
        return False

    # ------------------------------------------------------------------ tablets
    @callback
    def register_tablet(self, tablet_id: str | None, info: dict[str, Any]) -> dict[str, Any]:
        if not tablet_id or tablet_id not in self.tablets:
            tablet_id = tablet_id or uuid.uuid4().hex[:12]
            self.tablets[tablet_id] = {
                "id": tablet_id,
                "name": f"Tablet {len(self.tablets) + 1}",
                "created": dt_util.utcnow().isoformat(),
            }
        tablet = self.tablets[tablet_id]
        tablet["last_seen"] = dt_util.utcnow().isoformat()
        tablet["info"] = {k: info[k] for k in ("ua", "width", "height", "user") if k in info}
        self._schedule_save()
        self.push({"type": "tablets", "tablets": self.tablets})
        return tablet

    @callback
    def save_tablet(self, tablet_id: str, data: dict[str, Any]) -> dict[str, Any] | None:
        tablet = self.tablets.get(tablet_id)
        if tablet is None:
            return None
        old_plug = self._charge_plug(tablet)
        for key, value in data.items():
            if key in TABLET_FIELDS:
                tablet[key] = value
        if "charge" in data:
            if old_plug and old_plug != self._charge_plug(tablet):
                self._switch_plug(old_plug, True)
            self._check_charging()
        self._schedule_save()
        self.push({"type": "tablets", "tablets": self.tablets})
        return tablet

    @callback
    def delete_tablet(self, tablet_id: str) -> None:
        tablet = self.tablets.pop(tablet_id, None)
        if tablet and (plug := self._charge_plug(tablet)):
            self._switch_plug(plug, True)
        self._schedule_save()
        self.push({"type": "tablets", "tablets": self.tablets})

    # ----------------------------------------------------------------- charging
    @staticmethod
    def _charge_plug(tablet: dict[str, Any]) -> str | None:
        """The smart plug this tablet controls, or None when charge control is off."""
        charge = tablet.get("charge") or {}
        return charge.get("plug") if charge.get("on") and charge.get("battery") and charge.get("plug") else None

    @callback
    def _switch_plug(self, plug: str, on: bool) -> None:
        state = self.hass.states.get(plug)
        if state is None or state.state != ("off" if on else "on"):
            return
        self.hass.async_create_task(
            self.hass.services.async_call(plug.split(".")[0], "turn_on" if on else "turn_off", {"entity_id": plug})
        )

    @callback
    def _check_charging(self, _now: datetime | None = None) -> None:
        """Keep each tablet's battery between its two limits with a smart plug."""
        for tablet in self.tablets.values():
            plug = self._charge_plug(tablet)
            if not plug:
                continue
            charge = tablet["charge"]
            low = float(charge.get("low") or 30)
            high = max(float(charge.get("high") or 80), low + 10)
            state = self.hass.states.get(charge["battery"])
            try:
                level = float(state.state) if state else None
            except ValueError:
                level = None
            if level is None or dt_util.utcnow() - state.last_reported > CHARGE_STALE or level <= low:
                self._switch_plug(plug, True)
            elif level >= high:
                self._switch_plug(plug, False)

    @callback
    def resolve_target(self, target: str | None) -> str | None:
        """Turn a tablet name into its id. None or 'all' means every tablet."""
        if not target or target == "all":
            return None
        if target in self.tablets:
            return target
        for tablet_id, tablet in self.tablets.items():
            if str(tablet.get("name", "")).strip().lower() == target.strip().lower():
                return tablet_id
        return target

    # --------------------------------------------------------------------- push
    @callback
    def subscribe(self, tablet_id: str | None, send: Callable[[dict[str, Any]], None]) -> CALLBACK_TYPE:
        self._next_sub += 1
        sub_id = self._next_sub
        self._subscribers[sub_id] = (tablet_id, send)

        @callback
        def _unsub() -> None:
            self._subscribers.pop(sub_id, None)

        return _unsub

    @callback
    def push(self, message: dict[str, Any], targets: list[str] | None = None) -> None:
        """Send a message to subscribed screens. Empty targets means all."""
        resolved = {self.resolve_target(t) for t in (targets or [])}
        resolved.discard(None)
        for tablet_id, send in list(self._subscribers.values()):
            if resolved and tablet_id not in resolved:
                continue
            try:
                send(message)
            except Exception:  # noqa: BLE001 - one broken socket must not stop others
                _LOGGER.debug("Push to tablet %s failed", tablet_id, exc_info=True)

    # -------------------------------------------------------------------- rules
    @callback
    def _setup_rules(self) -> None:
        for unsub in self._rule_unsubs:
            unsub()
        self._rule_unsubs.clear()
        for unsub in self._rule_pending.values():
            unsub()
        self._rule_pending.clear()

        rules = [r for r in self.config.get("automations", []) if r.get("enabled", True)]
        by_entity: dict[str, list[dict[str, Any]]] = {}
        for rule in rules:
            entity_id = (rule.get("trigger") or {}).get("entity_id")
            if entity_id:
                by_entity.setdefault(entity_id, []).append(rule)
        if not by_entity:
            return

        @callback
        def _changed(event: Event) -> None:
            entity_id = event.data["entity_id"]
            for rule in by_entity.get(entity_id, []):
                self._evaluate(rule, event.data.get("old_state"), event.data.get("new_state"))

        self._rule_unsubs.append(
            async_track_state_change_event(self.hass, list(by_entity), _changed)
        )

    @staticmethod
    def _condition(trigger: dict[str, Any], state: State | None) -> bool:
        if state is None or state.state in ("unavailable", "unknown"):
            return False
        attribute = trigger.get("attribute")
        value: Any = state.attributes.get(attribute) if attribute else state.state
        to = trigger.get("to")
        if to not in (None, "") and str(value) != str(to):
            return False
        above = trigger.get("above")
        below = trigger.get("below")
        if above not in (None, "") or below not in (None, ""):
            try:
                number = float(value)
            except (TypeError, ValueError):
                return False
            if above not in (None, "") and not number > float(above):
                return False
            if below not in (None, "") and not number < float(below):
                return False
        return True

    @callback
    def _evaluate(self, rule: dict[str, Any], old: State | None, new: State | None) -> None:
        trigger = rule.get("trigger") or {}
        rule_id = rule.get("id") or ""
        now_match = self._condition(trigger, new)
        was_match = self._condition(trigger, old)
        frm = trigger.get("from")
        if frm not in (None, "") and (old is None or old.state != str(frm)):
            was_match = True  # "from" not met: treat as no edge

        if not now_match:
            pending = self._rule_pending.pop(rule_id, None)
            if pending:
                pending()
            return
        if was_match:
            return

        delay = float(trigger.get("for") or 0)
        if delay <= 0:
            self._fire(rule)
            return

        @callback
        def _later(_now: datetime) -> None:
            self._rule_pending.pop(rule_id, None)
            if self._condition(trigger, self.hass.states.get(trigger["entity_id"])):
                self._fire(rule)

        pending = self._rule_pending.pop(rule_id, None)
        if pending:
            pending()
        self._rule_pending[rule_id] = async_call_later(self.hass, delay, _later)

    @callback
    def _fire(self, rule: dict[str, Any]) -> None:
        rule_id = rule.get("id") or ""
        cooldown = float(rule.get("cooldown") or 0)
        now = dt_util.utcnow()
        last = self._rule_last_fired.get(rule_id)
        if cooldown and last and (now - last).total_seconds() < cooldown:
            return
        self._rule_last_fired[rule_id] = now
        action = rule.get("action") or {}
        self.hass.bus.async_fire(EVENT_RULE_FIRED, {"rule_id": rule_id, "name": rule.get("name")})

        if action.get("type") == "tts":
            self.hass.async_create_task(self._speak(action))
            return
        self.push(
            {"type": "rule", "rule_id": rule_id, "name": rule.get("name"), "action": action},
            rule.get("targets") or None,
        )

    async def _speak(self, action: dict[str, Any]) -> None:
        settings = self.config.get("settings") or {}
        tts_entity = action.get("tts_entity") or settings.get("tts_entity")
        players = action.get("media_players") or settings.get("announce_players") or []
        message = action.get("message") or action.get("title") or ""
        if not tts_entity or not players or not message:
            _LOGGER.warning("HorasanEv announcement skipped: TTS entity, speaker or text missing")
            return
        await self.hass.services.async_call(
            "tts",
            "speak",
            {"media_player_entity_id": players, "message": message, "cache": True},
            target={"entity_id": tts_entity},
            blocking=False,
        )

    # ------------------------------------------------------------ kitchen timers
    @callback
    def _restore_timers(self) -> None:
        now = dt_util.utcnow()
        for timer in self.timers.values():
            if timer["state"] == "active" and timer.get("end"):
                end = dt_util.parse_datetime(timer["end"])
                if end is None or end <= now:
                    timer.update(state="idle", remaining=0, end=None)
                else:
                    self._schedule_timer(timer["id"], end)

    @callback
    def _schedule_timer(self, timer_id: str, end: datetime) -> None:
        old = self._timer_unsubs.pop(timer_id, None)
        if old:
            old()

        @callback
        def _done(_now: datetime) -> None:
            self._timer_unsubs.pop(timer_id, None)
            timer = self.timers[timer_id]
            timer.update(state="idle", remaining=0, end=None)
            self._schedule_save()
            self.hass.bus.async_fire(
                EVENT_TIMER_FINISHED, {"timer_id": timer_id, "name": timer["name"]}
            )
            self.push({"type": "timer_finished", "timer": timer})
            self.push({"type": "timers", "timers": self.timers})

        self._timer_unsubs[timer_id] = async_track_point_in_utc_time(self.hass, _done, end)

    @callback
    def timer_action(self, timer_id: str, action: str, duration: int | None, name: str | None) -> dict[str, Any]:
        timer = self.timers.get(timer_id)
        if timer is None:
            raise KeyError(timer_id)
        now = dt_util.utcnow()
        if name:
            timer["name"] = name[:40]
        if action == "start":
            seconds = int(duration or timer.get("duration") or 0)
            if seconds <= 0:
                raise ValueError("duration")
            end = now + timedelta(seconds=seconds)
            timer.update(state="active", duration=seconds, remaining=seconds, end=end.isoformat())
            self._schedule_timer(timer_id, end)
        elif action == "pause" and timer["state"] == "active":
            end = dt_util.parse_datetime(timer["end"])
            remaining = max(0, int((end - now).total_seconds())) if end else 0
            timer.update(state="paused", remaining=remaining, end=None)
            unsub = self._timer_unsubs.pop(timer_id, None)
            if unsub:
                unsub()
        elif action == "resume" and timer["state"] == "paused":
            end = now + timedelta(seconds=int(timer["remaining"]))
            timer.update(state="active", end=end.isoformat())
            self._schedule_timer(timer_id, end)
        elif action == "add" and timer["state"] in ("active", "paused"):
            extra = int(duration or 60)
            if timer["state"] == "active":
                end = dt_util.parse_datetime(timer["end"]) + timedelta(seconds=extra)
                timer["end"] = end.isoformat()
                self._schedule_timer(timer_id, end)
            timer["remaining"] = int(timer["remaining"]) + extra
            timer["duration"] = int(timer["duration"]) + extra
        elif action == "cancel":
            timer.update(state="idle", remaining=0, end=None)
            unsub = self._timer_unsubs.pop(timer_id, None)
            if unsub:
                unsub()
        self._schedule_save()
        self.push({"type": "timers", "timers": self.timers})
        return timer
