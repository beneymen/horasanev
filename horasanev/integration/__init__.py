"""HorasanEv: an automatic, room based tablet panel for Home Assistant."""

from __future__ import annotations

import logging
from pathlib import Path
from typing import Any

import voluptuous as vol

from homeassistant.components import frontend, panel_custom, websocket_api
from homeassistant.components.http import StaticPathConfig
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant, ServiceCall, callback
from homeassistant.helpers import config_validation as cv

from .const import (
    DOMAIN,
    IPAD_URL,
    PANEL_COMPONENT,
    PANEL_ICON,
    PANEL_TITLE,
    PANEL_URL_PATH,
    STATIC_URL,
    VERSION,
)
from . import talk
from .manager import HorasanEvManager

_LOGGER = logging.getLogger(__name__)

CONFIG_SCHEMA = cv.config_entry_only_config_schema(DOMAIN)
FRONTEND_DIR = Path(__file__).parent / "frontend"
DATA_STATIC = f"{DOMAIN}_static_registered"
DATA_WS = f"{DOMAIN}_ws_registered"


def _manager(hass: HomeAssistant) -> HorasanEvManager | None:
    return hass.data.get(DOMAIN)


def _frontend_version() -> str:
    """Cache-busting token: version plus newest file time."""
    newest = max((p.stat().st_mtime for p in FRONTEND_DIR.rglob("*.js")), default=0)
    return f"{VERSION}-{int(newest)}"


async def async_setup(hass: HomeAssistant, config: dict[str, Any]) -> bool:
    """Register websocket commands once."""
    if not hass.data.get(DATA_WS):
        for handler in (
            ws_get,
            ws_save,
            ws_backups,
            ws_restore,
            ws_tablet_register,
            ws_tablet_save,
            ws_tablet_delete,
            ws_broadcast,
            ws_subscribe,
            ws_timer,
            ws_talk,
        ):
            websocket_api.async_register_command(hass, handler)
        hass.data[DATA_WS] = True
    return True


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Load storage, serve the frontend and add the sidebar panel."""
    manager = HorasanEvManager(hass)
    await manager.async_load()
    hass.data[DOMAIN] = manager

    if not hass.data.get(DATA_STATIC):
        await hass.http.async_register_static_paths(
            [
                StaticPathConfig(STATIC_URL, str(FRONTEND_DIR), False),
                # Light page with the intercom for iPads whose Safari cannot run the panel.
                StaticPathConfig(IPAD_URL, str(FRONTEND_DIR / "ipad.html"), False),
            ]
        )
        hass.data[DATA_STATIC] = True

    module_url = f"{STATIC_URL}/horasanev-panel.js?v={await hass.async_add_executor_job(_frontend_version)}"
    # Load the bundle on every page too, so the kiosk dashboard can use custom:horasanev-card.
    if not hass.data.get(f"{DOMAIN}_extra_js"):
        frontend.add_extra_js_url(hass, module_url)
        hass.data[f"{DOMAIN}_extra_js"] = module_url
    await panel_custom.async_register_panel(
        hass,
        frontend_url_path=PANEL_URL_PATH,
        webcomponent_name=PANEL_COMPONENT,
        sidebar_title=PANEL_TITLE,
        sidebar_icon=PANEL_ICON,
        module_url=module_url,
        embed_iframe=False,
        require_admin=False,
        config={"version": VERSION},
    )
    talk.async_register_view(hass)
    _register_services(hass)
    return True


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Remove the panel and stop rule listeners."""
    frontend.async_remove_panel(hass, PANEL_URL_PATH)
    for service in ("notify", "navigate", "show_camera", "wake"):
        hass.services.async_remove(DOMAIN, service)
    manager: HorasanEvManager | None = hass.data.pop(DOMAIN, None)
    if manager:
        await manager.async_unload()
    return True


# ---------------------------------------------------------------- services
@callback
def _register_services(hass: HomeAssistant) -> None:
    def _targets(call: ServiceCall) -> list[str] | None:
        tablet = call.data.get("tablet")
        return [tablet] if tablet else None

    async def notify(call: ServiceCall) -> None:
        manager = _manager(hass)
        if manager:
            manager.push(
                {
                    "type": "alert",
                    "title": call.data["title"],
                    "message": call.data.get("message", ""),
                    "level": call.data.get("level", "info"),
                    "duration": call.data.get("duration", 30),
                    "entity_id": call.data.get("entity_id"),
                    "sound": call.data.get("sound", True),
                },
                _targets(call),
            )

    async def navigate(call: ServiceCall) -> None:
        manager = _manager(hass)
        if manager:
            manager.push({"type": "navigate", "page": call.data["page"]}, _targets(call))

    async def show_camera(call: ServiceCall) -> None:
        manager = _manager(hass)
        if manager:
            manager.push(
                {
                    "type": "camera",
                    "entity_id": call.data["entity_id"],
                    "duration": call.data.get("duration", 60),
                },
                _targets(call),
            )

    async def wake(call: ServiceCall) -> None:
        manager = _manager(hass)
        if manager:
            manager.push({"type": "wake"}, _targets(call))

    hass.services.async_register(
        DOMAIN,
        "notify",
        notify,
        vol.Schema(
            {
                vol.Required("title"): cv.string,
                vol.Optional("message", default=""): cv.string,
                vol.Optional("level", default="info"): vol.In(["info", "warning", "critical"]),
                vol.Optional("duration", default=30): vol.Coerce(int),
                vol.Optional("entity_id"): cv.entity_id,
                vol.Optional("tablet"): cv.string,
                vol.Optional("sound", default=True): cv.boolean,
            }
        ),
    )
    hass.services.async_register(
        DOMAIN,
        "navigate",
        navigate,
        vol.Schema({vol.Required("page"): cv.string, vol.Optional("tablet"): cv.string}),
    )
    hass.services.async_register(
        DOMAIN,
        "show_camera",
        show_camera,
        vol.Schema(
            {
                vol.Required("entity_id"): cv.entity_id,
                vol.Optional("duration", default=60): vol.Coerce(int),
                vol.Optional("tablet"): cv.string,
            }
        ),
    )
    hass.services.async_register(
        DOMAIN, "wake", wake, vol.Schema({vol.Optional("tablet"): cv.string})
    )


# --------------------------------------------------------------- websocket
def _not_loaded(connection: websocket_api.ActiveConnection, msg_id: int) -> None:
    connection.send_error(msg_id, "not_loaded", "HorasanEv is not set up")


def _may_edit(manager: HorasanEvManager, connection: websocket_api.ActiveConnection) -> bool:
    settings = manager.config.get("settings") or {}
    return connection.user.is_admin or not settings.get("admin_only_edit")


@websocket_api.websocket_command({vol.Required("type"): "horasanev/get"})
@callback
def ws_get(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    manager = _manager(hass)
    if manager is None:
        _not_loaded(connection, msg["id"])
        return
    connection.send_result(
        msg["id"],
        {
            "version": VERSION,
            "config": manager.config,
            "tablets": manager.tablets,
            "timers": manager.timers,
            "is_admin": connection.user.is_admin,
            "user": connection.user.name,
        },
    )


@websocket_api.websocket_command(
    {
        vol.Required("type"): "horasanev/save",
        vol.Required("config"): dict,
        vol.Optional("origin"): str,
    }
)
@callback
def ws_save(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    manager = _manager(hass)
    if manager is None:
        _not_loaded(connection, msg["id"])
        return
    if not _may_edit(manager, connection):
        connection.send_error(msg["id"], "unauthorized", "Only admins may edit the panel")
        return
    manager.save_config(msg["config"], msg.get("origin"), connection.user.name)
    connection.send_result(msg["id"], {"ok": True})


@websocket_api.websocket_command({vol.Required("type"): "horasanev/backups"})
@callback
def ws_backups(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    manager = _manager(hass)
    if manager is None:
        _not_loaded(connection, msg["id"])
        return
    connection.send_result(
        msg["id"],
        [{"id": b["id"], "time": b["time"], "user": b.get("user")} for b in manager.backups],
    )


@websocket_api.websocket_command(
    {vol.Required("type"): "horasanev/restore", vol.Required("backup_id"): str}
)
@callback
def ws_restore(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    manager = _manager(hass)
    if manager is None:
        _not_loaded(connection, msg["id"])
        return
    if not _may_edit(manager, connection):
        connection.send_error(msg["id"], "unauthorized", "Only admins may edit the panel")
        return
    if manager.restore_backup(msg["backup_id"], connection.user.name):
        connection.send_result(msg["id"], {"ok": True})
    else:
        connection.send_error(msg["id"], "not_found", "Backup not found")


@websocket_api.websocket_command(
    {
        vol.Required("type"): "horasanev/tablet/register",
        vol.Optional("tablet_id"): vol.Any(str, None),
        vol.Optional("info", default={}): dict,
    }
)
@callback
def ws_tablet_register(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    manager = _manager(hass)
    if manager is None:
        _not_loaded(connection, msg["id"])
        return
    info = dict(msg["info"])
    info["user"] = connection.user.name
    connection.send_result(msg["id"], manager.register_tablet(msg.get("tablet_id"), info))


@websocket_api.websocket_command(
    {
        vol.Required("type"): "horasanev/tablet/save",
        vol.Required("tablet_id"): str,
        vol.Required("data"): dict,
    }
)
@callback
def ws_tablet_save(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    manager = _manager(hass)
    if manager is None:
        _not_loaded(connection, msg["id"])
        return
    if not _may_edit(manager, connection):
        connection.send_error(msg["id"], "unauthorized", "Only admins may edit the panel")
        return
    tablet = manager.save_tablet(msg["tablet_id"], msg["data"])
    if tablet is None:
        connection.send_error(msg["id"], "not_found", "Tablet not found")
    else:
        connection.send_result(msg["id"], tablet)


@websocket_api.websocket_command(
    {vol.Required("type"): "horasanev/tablet/delete", vol.Required("tablet_id"): str}
)
@callback
def ws_tablet_delete(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    manager = _manager(hass)
    if manager is None:
        _not_loaded(connection, msg["id"])
        return
    if not _may_edit(manager, connection):
        connection.send_error(msg["id"], "unauthorized", "Only admins may edit the panel")
        return
    manager.delete_tablet(msg["tablet_id"])
    connection.send_result(msg["id"], {"ok": True})


@websocket_api.websocket_command(
    {
        vol.Required("type"): "horasanev/broadcast",
        vol.Optional("targets"): [str],
        vol.Required("payload"): dict,
    }
)
@callback
def ws_broadcast(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    """Send a message from one screen to others (intercom text, identify, reload)."""
    manager = _manager(hass)
    if manager is None:
        _not_loaded(connection, msg["id"])
        return
    payload = dict(msg["payload"])
    allowed = {"message", "identify", "reload", "wake", "navigate", "alert", "camera"}
    if payload.get("type") not in allowed:
        connection.send_error(msg["id"], "invalid", "Unknown broadcast type")
        return
    payload["from_user"] = connection.user.name
    manager.push(payload, msg.get("targets") or None)
    connection.send_result(msg["id"], {"ok": True})


@websocket_api.websocket_command(
    {
        vol.Required("type"): "horasanev/talk",
        vol.Required("audio"): str,
        vol.Required("mime"): str,
        vol.Optional("targets"): [str],
        vol.Optional("speakers", default=True): bool,
        vol.Optional("phones"): [str],
        vol.Optional("from_tablet"): vol.Any(str, None),
        vol.Optional("tablet_id"): vol.Any(str, None),
        vol.Optional("duration"): vol.Coerce(float),
    }
)
@websocket_api.async_response
async def ws_talk(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    """Push-to-talk: store a voice clip, play it on the other screens and the intercom speakers."""
    manager = _manager(hass)
    if manager is None:
        _not_loaded(connection, msg["id"])
        return
    try:
        data, mime = talk.decode_clip(msg["audio"], msg["mime"])
    except talk.TalkError as err:
        connection.send_error(msg["id"], "invalid", str(err))
        return
    clip_id, mime = await talk.async_store_clip(hass, data, mime)
    settings = manager.config.get("settings") or {}
    players = list(settings.get("talk_players") or settings.get("announce_players") or [])
    message = talk.summary(
        clip_id,
        mime,
        {
            "from_user": connection.user.name,
            "from_tablet": msg.get("from_tablet"),
            "sender": msg.get("tablet_id"),
            "duration": msg.get("duration"),
        },
    )
    targets = msg.get("targets") or None
    manager.push(message, targets)
    failed: list[str] = []
    if msg["speakers"] and players:
        failed = await talk.async_play_on_speakers(hass, players, clip_id, mime)
    phones = msg.get("phones")
    if phones is None:
        phones = list(settings.get("talk_phones") or settings.get("announce_phones") or [])
    sent_phones = talk.phone_services(hass, phones)
    if sent_phones:
        sender = msg.get("from_tablet") or connection.user.name
        seconds = msg.get("duration")
        failed += await talk.async_notify_phones(
            hass,
            sent_phones,
            f"Sesli mesaj · {sender}",
            f"{round(seconds)} sn sesli mesaj. Dinlemek için bildirime basılı tut." if seconds else "Dinlemek için bildirime basılı tut.",
            talk.clip_phone_url(hass, clip_id),
        )
    connection.send_result(
        msg["id"],
        {
            "ok": True,
            "clip_id": clip_id,
            "mime": mime,
            "speakers": [p for p in players if p not in failed] if msg["speakers"] else [],
            "phones": [p for p in sent_phones if p not in failed],
            "failed": failed,
        },
    )


@websocket_api.websocket_command(
    {vol.Required("type"): "horasanev/subscribe", vol.Optional("tablet_id"): vol.Any(str, None)}
)
@callback
def ws_subscribe(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    manager = _manager(hass)
    if manager is None:
        _not_loaded(connection, msg["id"])
        return

    @callback
    def _send(message: dict[str, Any]) -> None:
        connection.send_message(websocket_api.event_message(msg["id"], message))

    connection.subscriptions[msg["id"]] = manager.subscribe(msg.get("tablet_id"), _send)
    connection.send_result(msg["id"])


@websocket_api.websocket_command(
    {
        vol.Required("type"): "horasanev/timer",
        vol.Required("timer_id"): str,
        vol.Required("action"): vol.In(["start", "pause", "resume", "cancel", "add", "rename"]),
        vol.Optional("duration"): vol.Coerce(int),
        vol.Optional("name"): str,
    }
)
@callback
def ws_timer(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    manager = _manager(hass)
    if manager is None:
        _not_loaded(connection, msg["id"])
        return
    try:
        timer = manager.timer_action(
            msg["timer_id"], msg["action"], msg.get("duration"), msg.get("name")
        )
    except KeyError:
        connection.send_error(msg["id"], "not_found", "Timer not found")
        return
    except ValueError:
        connection.send_error(msg["id"], "invalid", "Duration must be above zero")
        return
    connection.send_result(msg["id"], timer)
