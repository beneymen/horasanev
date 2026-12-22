"""Backend tests: setup, storage, tablets, push, rules, timers and services."""
from datetime import timedelta

from homeassistant.core import HomeAssistant
from homeassistant.setup import async_setup_component
from homeassistant.util import dt as dt_util
from pytest_homeassistant_custom_component.common import MockConfigEntry, async_fire_time_changed

DOMAIN = "horasanev"


async def _setup(hass: HomeAssistant):
    assert await async_setup_component(hass, "http", {})
    entry = MockConfigEntry(domain=DOMAIN, data={}, title="HorasanEv")
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    return entry


async def test_setup_registers_panel_and_services(hass: HomeAssistant, hass_ws_client) -> None:
    entry = await _setup(hass)
    panels = hass.data["frontend_panels"]
    assert "horasanev" in panels
    assert panels["horasanev"].sidebar_title == "HorasanEv"
    for svc in ("notify", "navigate", "show_camera", "wake"):
        assert hass.services.has_service(DOMAIN, svc)

    assert await hass.config_entries.async_unload(entry.entry_id)
    await hass.async_block_till_done()
    assert "horasanev" not in hass.data["frontend_panels"]


async def test_config_save_backup_and_push(hass: HomeAssistant, hass_ws_client) -> None:
    await _setup(hass)
    client = await hass_ws_client(hass)

    await client.send_json_auto_id({"type": "horasanev/get"})
    res = await client.receive_json()
    assert res["success"] and res["result"]["config"] == {}
    assert len(res["result"]["timers"]) == 4

    await client.send_json_auto_id({"type": "horasanev/tablet/register", "info": {"width": 1280, "height": 800}})
    tablet = (await client.receive_json())["result"]
    assert tablet["id"] and tablet["name"] == "Tablet 1"

    await client.send_json_auto_id({"type": "horasanev/subscribe", "tablet_id": tablet["id"]})
    sub = await client.receive_json()
    assert sub["success"]
    sub_id = sub["id"]

    await client.send_json_auto_id({"type": "horasanev/save", "config": {"setup_done": True, "rooms": [], "settings": {}}, "origin": "a"})
    msgs = [await client.receive_json() for _ in range(2)]
    push = next(m for m in msgs if m.get("type") == "event")
    assert push["id"] == sub_id and push["event"]["type"] == "config" and push["event"]["origin"] == "a"

    await client.send_json_auto_id({"type": "horasanev/save", "config": {"setup_done": True, "rooms": [{"id": "r1"}], "settings": {}}})
    msgs = [await client.receive_json() for _ in range(2)]
    await client.send_json_auto_id({"type": "horasanev/backups"})
    backups = (await client.receive_json())["result"]
    assert len(backups) == 1

    await client.send_json_auto_id({"type": "horasanev/restore", "backup_id": backups[0]["id"]})
    msgs = [await client.receive_json() for _ in range(2)]
    assert any(m.get("success") for m in msgs)
    await client.send_json_auto_id({"type": "horasanev/get"})
    assert (await client.receive_json())["result"]["config"]["rooms"] == []

    # tablet settings + targeted push by tablet name
    await client.send_json_auto_id({"type": "horasanev/tablet/save", "tablet_id": tablet["id"], "data": {"name": "Mutfak", "bogus": 1}})
    msgs = [await client.receive_json() for _ in range(2)]
    saved = next(m for m in msgs if m.get("type") == "result")["result"]
    assert saved["name"] == "Mutfak" and "bogus" not in saved

    await hass.services.async_call(DOMAIN, "notify", {"title": "Merhaba", "tablet": "mutfak"}, blocking=True)
    ev = await client.receive_json()
    assert ev["event"]["type"] == "alert" and ev["event"]["title"] == "Merhaba"

    await hass.services.async_call(DOMAIN, "navigate", {"page": "security", "tablet": "Salon"}, blocking=True)
    await client.send_json_auto_id({"type": "horasanev/broadcast", "payload": {"type": "message", "text": "Yemek"}})
    msgs = [await client.receive_json() for _ in range(2)]
    types = [m.get("event", {}).get("type") for m in msgs]
    assert "message" in types and "navigate" not in types

    await client.send_json_auto_id({"type": "horasanev/broadcast", "payload": {"type": "evil"}})
    assert not (await client.receive_json())["success"]


async def test_rule_fires_after_duration(hass: HomeAssistant, hass_ws_client) -> None:
    await _setup(hass)
    client = await hass_ws_client(hass)
    await client.send_json_auto_id({"type": "horasanev/subscribe"})
    await client.receive_json()

    hass.states.async_set("sensor.washer_power", "300")
    rule = {
        "id": "w1", "name": "Çamaşır", "enabled": True,
        "trigger": {"entity_id": "sensor.washer_power", "below": 5, "for": 120},
        "action": {"type": "alert", "title": "Çamaşır bitti"}, "targets": [],
    }
    await client.send_json_auto_id({"type": "horasanev/save", "config": {"automations": [rule], "settings": {}}})
    [await client.receive_json() for _ in range(2)]

    fired = []
    hass.bus.async_listen("horasanev_rule_fired", lambda e: fired.append(e))

    hass.states.async_set("sensor.washer_power", "2")
    await hass.async_block_till_done()
    async_fire_time_changed(hass, dt_util.utcnow() + timedelta(seconds=60))
    await hass.async_block_till_done()
    assert not fired
    # back above threshold cancels, then below again and wait the full duration
    hass.states.async_set("sensor.washer_power", "200")
    hass.states.async_set("sensor.washer_power", "1")
    await hass.async_block_till_done()
    async_fire_time_changed(hass, dt_util.utcnow() + timedelta(seconds=130))
    await hass.async_block_till_done()
    assert len(fired) == 1
    ev = await client.receive_json()
    assert ev["event"]["type"] == "rule" and ev["event"]["action"]["title"] == "Çamaşır bitti"

    # same state again: no second edge
    hass.states.async_set("sensor.washer_power", "0.5")
    await hass.async_block_till_done()
    async_fire_time_changed(hass, dt_util.utcnow() + timedelta(seconds=300))
    await hass.async_block_till_done()
    assert len(fired) == 1


async def test_kitchen_timer(hass: HomeAssistant, hass_ws_client) -> None:
    await _setup(hass)
    client = await hass_ws_client(hass)
    done = []
    hass.bus.async_listen("horasanev_timer_finished", lambda e: done.append(e.data))

    await client.send_json_auto_id({"type": "horasanev/timer", "timer_id": "t1", "action": "start", "duration": 90, "name": "Makarna"})
    t = (await client.receive_json())["result"]
    assert t["state"] == "active" and t["name"] == "Makarna"

    await client.send_json_auto_id({"type": "horasanev/timer", "timer_id": "t1", "action": "pause"})
    assert (await client.receive_json())["result"]["state"] == "paused"
    await client.send_json_auto_id({"type": "horasanev/timer", "timer_id": "t1", "action": "resume"})
    assert (await client.receive_json())["result"]["state"] == "active"

    async_fire_time_changed(hass, dt_util.utcnow() + timedelta(seconds=95))
    await hass.async_block_till_done()
    assert done and done[0]["name"] == "Makarna"

    await client.send_json_auto_id({"type": "horasanev/timer", "timer_id": "t2", "action": "start", "duration": 0})
    assert not (await client.receive_json())["success"]
    await client.send_json_auto_id({"type": "horasanev/timer", "timer_id": "nope", "action": "cancel"})
    assert not (await client.receive_json())["success"]


async def test_admin_only_edit(hass: HomeAssistant, hass_ws_client, hass_admin_user) -> None:
    await _setup(hass)
    client = await hass_ws_client(hass)
    await client.send_json_auto_id({"type": "horasanev/save", "config": {"settings": {"admin_only_edit": True}}})
    await client.receive_json()
    hass_admin_user.groups = []
    await client.send_json_auto_id({"type": "horasanev/save", "config": {"settings": {}}})
    res = await client.receive_json()
    assert not res["success"] and res["error"]["code"] == "unauthorized"


async def test_config_flow_single_instance(hass: HomeAssistant) -> None:
    result = await hass.config_entries.flow.async_init(DOMAIN, context={"source": "user"})
    assert result["type"] == "form"
    result = await hass.config_entries.flow.async_configure(result["flow_id"], {})
    assert result["type"] == "create_entry"
    result = await hass.config_entries.flow.async_init(DOMAIN, context={"source": "user"})
    assert result["type"] == "abort"


async def test_push_to_talk_clip(hass, hass_ws_client, hass_client_no_auth) -> None:
    """A talk clip is stored, pushed to the other screens and served without login."""
    import base64

    from homeassistant.setup import async_setup_component
    from pytest_homeassistant_custom_component.common import MockConfigEntry

    await async_setup_component(hass, "http", {})
    entry = MockConfigEntry(domain="horasanev", title="HorasanEv")
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()

    listener = await hass_ws_client(hass)
    await listener.send_json({"id": 1, "type": "horasanev/subscribe", "tablet_id": None})
    assert (await listener.receive_json())["success"]

    sender = await hass_ws_client(hass)
    audio = bytes(range(256)) * 4
    await sender.send_json(
        {
            "id": 2,
            "type": "horasanev/talk",
            "audio": base64.b64encode(audio).decode(),
            "mime": "audio/mpeg",
            "speakers": False,
            "tablet_id": "abc",
            "from_tablet": "Mutfak",
            "duration": 2.5,
        }
    )
    result = await sender.receive_json()
    assert result["success"], result
    clip_id = result["result"]["clip_id"]

    event = await listener.receive_json()
    assert event["event"]["type"] == "talk"
    assert event["event"]["sender"] == "abc"
    assert event["event"]["from_tablet"] == "Mutfak"

    client = await hass_client_no_auth()
    resp = await client.get(event["event"]["url"])
    assert resp.status == 200
    assert await resp.read() == audio
    assert (await client.get("/api/horasanev/talk/" + "0" * 32)).status == 404

    await sender.send_json({"id": 3, "type": "horasanev/talk", "audio": "@@@", "mime": "audio/mpeg"})
    assert not (await sender.receive_json())["success"]
    await sender.send_json({"id": 4, "type": "horasanev/talk", "audio": "QUJD", "mime": "video/x-evil"})
    assert not (await sender.receive_json())["success"]
    assert clip_id


async def test_push_to_talk_phone_notification(hass, hass_ws_client) -> None:
    """Chosen Companion app phones get a notification carrying the clip."""
    import base64

    from homeassistant.setup import async_setup_component
    from pytest_homeassistant_custom_component.common import MockConfigEntry, async_mock_service

    await async_setup_component(hass, "http", {})
    await hass.config.async_update(external_url="https://example.test")
    calls = async_mock_service(hass, "notify", "mobile_app_phone")
    entry = MockConfigEntry(domain="horasanev", title="HorasanEv")
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()

    ws = await hass_ws_client(hass)
    await ws.send_json(
        {
            "id": 1,
            "type": "horasanev/talk",
            "audio": base64.b64encode(bytes(range(256)) * 4).decode(),
            "mime": "audio/mpeg",
            "speakers": False,
            "phones": ["mobile_app_phone", "mobile_app_missing", "persistent_notification"],
            "from_tablet": "Salon",
            "duration": 3,
        }
    )
    result = await ws.receive_json()
    assert result["success"], result
    assert result["result"]["phones"] == ["mobile_app_phone"]
    assert len(calls) == 1
    data = calls[0].data
    assert data["title"] == "Sesli mesaj · Salon"
    url = data["data"]["attachment"]["url"]
    assert url.startswith("https://example.test/api/horasanev/talk/")
    assert data["data"]["clickAction"] == url


async def test_push_to_talk_android_autoplay(hass, hass_ws_client) -> None:
    """Android phones also get a command that opens the clip in the default player."""
    import base64

    from homeassistant.setup import async_setup_component
    from pytest_homeassistant_custom_component.common import MockConfigEntry, async_mock_service

    await async_setup_component(hass, "http", {})
    await hass.config.async_update(external_url="https://example.test")
    android = async_mock_service(hass, "notify", "mobile_app_tablet")
    ios = async_mock_service(hass, "notify", "mobile_app_iphone")
    MockConfigEntry(domain="mobile_app", data={"device_name": "Tablet", "os_name": "Android"}).add_to_hass(hass)
    MockConfigEntry(domain="mobile_app", data={"device_name": "iPhone", "os_name": "iOS"}).add_to_hass(hass)
    entry = MockConfigEntry(domain="horasanev", title="HorasanEv")
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()

    ws = await hass_ws_client(hass)
    await ws.send_json(
        {
            "id": 1,
            "type": "horasanev/talk",
            "audio": base64.b64encode(bytes(range(256)) * 4).decode(),
            "mime": "audio/mpeg",
            "speakers": False,
            "phones": ["mobile_app_tablet", "mobile_app_iphone"],
            "duration": 2,
        }
    )
    result = await ws.receive_json()
    assert result["success"], result
    assert len(ios) == 1
    assert len(android) == 2
    command = android[1].data
    assert command["message"] == "command_activity"
    assert command["data"]["intent_uri"] == android[0].data["data"]["clickAction"]
    assert command["data"]["intent_type"] == "audio/mpeg"


async def test_charge_control_keeps_battery_between_limits(hass: HomeAssistant, hass_ws_client, freezer) -> None:
    entry = await _setup(hass)
    client = await hass_ws_client(hass)
    calls = []

    async def _switch(call) -> None:
        calls.append(call.service)
        hass.states.async_set("switch.plug", "on" if call.service == "turn_on" else "off")

    hass.services.async_register("switch", "turn_on", _switch)
    hass.services.async_register("switch", "turn_off", _switch)
    hass.states.async_set("switch.plug", "on")
    hass.states.async_set("sensor.battery", "85")

    await client.send_json_auto_id({"type": "horasanev/tablet/register", "info": {}})
    tablet = (await client.receive_json())["result"]

    async def save(charge) -> None:
        await client.send_json_auto_id({"type": "horasanev/tablet/save", "tablet_id": tablet["id"], "data": {"charge": charge}})
        assert (await client.receive_json())["success"]
        await hass.async_block_till_done()

    async def tick(**delta) -> None:
        freezer.tick(timedelta(**delta))
        async_fire_time_changed(hass)
        await hass.async_block_till_done()

    charge = {"on": True, "battery": "sensor.battery", "plug": "switch.plug", "low": 30, "high": 80}
    await save(charge)
    assert calls == ["turn_off"]  # full enough: stop at once

    hass.states.async_set("sensor.battery", "50")
    await tick(minutes=6)
    assert calls == ["turn_off"]  # between the limits nothing changes

    hass.states.async_set("sensor.battery", "30")
    await tick(minutes=6)
    assert calls == ["turn_off", "turn_on"]

    hass.states.async_set("sensor.battery", "80")
    await tick(minutes=6)
    assert calls[-1] == "turn_off" and len(calls) == 3

    await tick(hours=7)  # no battery report: charge, and do not flap afterwards
    await tick(minutes=6)
    assert calls[-1] == "turn_on" and len(calls) == 4

    hass.states.async_set("sensor.battery", "81")
    await tick(minutes=6)
    assert calls[-1] == "turn_off"
    # The time jump expired the access token, so call the manager directly.
    hass.data[DOMAIN].save_tablet(tablet["id"], {"charge": {**charge, "on": False}})
    await hass.async_block_till_done()  # switching the feature off gives the power back
    assert calls[-1] == "turn_on" and len(calls) == 6

    assert await hass.config_entries.async_unload(entry.entry_id)
    await hass.async_block_till_done()


async def test_old_ipad_page_and_wav_clip(hass: HomeAssistant, hass_ws_client, hass_client_no_auth) -> None:
    """The light page is served without login and its WAV recordings reach the other screens."""
    import base64
    import struct

    await _setup(hass)
    http = await hass_client_no_auth()
    page = await http.get("/horasanev-ipad")
    assert page.status == 200 and "text/html" in page.headers["Content-Type"]
    assert "/horasanev_static/ipad.js" in await page.text()
    assert (await http.get("/horasanev_static/ipad.js")).status == 200

    samples = b"\x00\x10" * 8000
    wav = b"RIFF" + struct.pack("<I", 36 + len(samples)) + b"WAVEfmt " + struct.pack("<IHHIIHH", 16, 1, 1, 16000, 32000, 2, 16) + b"data" + struct.pack("<I", len(samples)) + samples
    client = await hass_ws_client(hass)
    await client.send_json_auto_id({"type": "horasanev/subscribe", "tablet_id": "wall"})
    assert (await client.receive_json())["success"]
    await client.send_json_auto_id({"type": "horasanev/talk", "audio": base64.b64encode(wav).decode(), "mime": "audio/wav", "targets": ["wall"], "phones": [], "speakers": False, "tablet_id": "ipad", "duration": 0.5})
    messages = [await client.receive_json() for _ in range(2)]
    push = next(m for m in messages if m["type"] == "event")["event"]
    assert push["type"] == "talk" and push["sender"] == "ipad"
    assert (await http.get(push["url"])).status == 200
