// Run: npx esbuild test/legacy.test.js --bundle --platform=node --format=esm --outfile=test/legacy.out.mjs && node --test test/legacy.out.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { legacyDashboard, syncLegacyDashboard, LEGACY_DASHBOARD } from "../src/legacy.js";
import { defaultConfig } from "../src/model.js";

const DRAWN_BY_APP = new Set(["heading", "horizontal-stack", "button", "tile", "entities", "thermostat", "media-control", "picture-entity", "calendar", "custom:clock-weather-card"]);
const state = (id, value, attributes = {}) => [id, { entity_id: id, state: value, attributes: { friendly_name: id, ...attributes } }];

function setup() {
  const hass = {
    user: { is_admin: true }, config: { state: "RUNNING" }, entities: {}, devices: {},
    states: Object.fromEntries([
      state("sun.sun", "above_horizon"), state("weather.ev", "sunny"), state("calendar.ev", "off"),
      state("light.tavan", "on", { supported_color_modes: ["brightness"] }), state("light.basit", "off", { supported_color_modes: ["onoff"] }),
      state("light.kopuk", "unavailable"), state("sensor.isi", "21", { device_class: "temperature" }),
      state("binary_sensor.kapi", "off", { device_class: "door" }), state("switch.camera_on_p_2_1", "on"), state("switch.camera_p_2_9", "on"),
      state("media_player.tv", "off"), state("climate.klima", "off"), state("light.gizli", "on"),
    ]),
  };
  const cfg = {
    ...defaultConfig(), setup_done: true,
    rooms: [
      { id: "salon", area_id: "salon", name: "Salon", icon: "mdi:sofa", temp_sensor: "sensor.isi", hidden: ["light.gizli"], entities: Object.keys(hass.states).filter((id) => !/^(sun|weather|calendar)/.test(id)) },
      { id: "Diğer 1", area_id: null, name: "Diğer", icon: "mdi:shape", hidden: [], entities: ["switch.camera_on_p_2_1"] },
      { id: "bos", area_id: "bos", name: "Boş", icon: "mdi:home", hidden: [], entities: [] },
    ],
  };
  cfg.settings.weather_entity = "weather.ev";
  cfg.calendar.calendars = ["calendar.ev"];
  cfg.media.players = ["media_player.tv"];
  return { hass, cfg };
}

const cardsOf = (view) => view.sections.flatMap((s) => s.cards).flatMap((c) => [c, ...(c.cards || [])]);

test("uses only cards the old app draws, and every button has an entity", () => {
  const { hass, cfg } = setup();
  for (const card of legacyDashboard(hass, cfg).views.flatMap(cardsOf)) {
    assert.ok(DRAWN_BY_APP.has(card.type), card.type);
    if (card.type === "button") assert.ok(hass.states[card.entity]);
  }
});

test("every navigation target exists and every other view leads home", () => {
  const { hass, cfg } = setup();
  const { views } = legacyDashboard(hass, cfg);
  const paths = views.map((v) => v.path);
  assert.deepEqual(paths, ["ev", "oda-salon", "oda-di-er-1", "takvim"]);
  const targets = (view) => cardsOf(view).map((c) => c.tap_action && c.tap_action.navigation_path).filter(Boolean);
  for (const target of views.flatMap(targets)) assert.ok(paths.includes(target.replace(`/${LEGACY_DASHBOARD}/`, "")), target);
  for (const view of views.slice(1)) assert.ok(targets(view).includes(`/${LEGACY_DASHBOARD}/ev`));
});

test("leaves out hidden entities and option switches, dims only dimmable lights", () => {
  const { hass, cfg } = setup();
  const dashboard = legacyDashboard(hass, cfg);
  const text = JSON.stringify(dashboard);
  assert.ok(!text.includes("light.gizli") && !text.includes("switch.camera_p_2_9"));
  assert.ok(text.includes("switch.camera_on_p_2_1"));
  const lights = cardsOf(dashboard.views[1]).filter((c) => c.type === "tile" && c.entity.startsWith("light."));
  assert.deepEqual(lights.filter((c) => c.features).map((c) => c.entity), ["light.tavan"]);
});

test("does not change when a light drops off", () => {
  const { hass, cfg } = setup();
  const before = JSON.stringify(legacyDashboard(hass, cfg));
  hass.states["light.basit"] = { ...hass.states["light.basit"], state: "unavailable" };
  assert.equal(JSON.stringify(legacyDashboard(hass, cfg)), before);
});

test("offers the intercom only when a secure address exists", () => {
  const { hass, cfg } = setup();
  const urls = () => cardsOf(legacyDashboard(hass, cfg).views[0]).map((c) => c.tap_action && c.tap_action.url_path).filter(Boolean);
  assert.deepEqual(urls(), []);
  hass.config.external_url = "https://ev.example/";
  assert.deepEqual(urls(), ["https://ev.example/horasanev-ipad"]);
});

test("saves only when something changed, and never while starting or for non-admins", async () => {
  const { hass, cfg } = setup();
  const calls = [];
  let saved = null;
  hass.callWS = async (msg) => {
    calls.push(msg.type);
    if (msg.type === "lovelace/dashboards/list") return saved ? [{ url_path: LEGACY_DASHBOARD }] : [];
    if (msg.type === "lovelace/config") { if (!saved) throw { code: "config_not_found" }; return JSON.parse(saved); }
    if (msg.type === "lovelace/config/save") saved = JSON.stringify(msg.config);
    return null;
  };
  await syncLegacyDashboard({ ...hass, config: { state: "STARTING" } }, cfg);
  await syncLegacyDashboard({ ...hass, user: { is_admin: false } }, cfg);
  assert.equal(calls.length, 0);
  await syncLegacyDashboard(hass, cfg);
  await syncLegacyDashboard(hass, cfg);
  assert.equal(calls.filter((c) => c === "lovelace/config/save").length, 1);
  assert.equal(calls.filter((c) => c === "lovelace/dashboards/create").length, 1);
});

test("each calendar has its own named card, and shortcuts stay wide enough to read", () => {
  const { hass, cfg: two } = setup();
  hass.config.external_url = "https://ev.example";
  const more = { ...hass, states: { ...hass.states, ...Object.fromEntries([state("calendar.is", "off", { friendly_name: "biri@example.com İş" })]) } };
  two.calendar.calendars = ["calendar.ev", "calendar.is"];
  const { views } = legacyDashboard(more, two);
  const cards = views.find((v) => v.path === "takvim").sections.flatMap((s) => s.cards);
  assert.deepEqual(cards.filter((c) => c.type === "calendar").map((c) => c.entities), [["calendar.ev"], ["calendar.is"]]);
  assert.deepEqual(cards.filter((c) => c.type === "heading").map((c) => c.heading), ["calendar.ev", "İş"]);
  for (const view of views) for (const s of view.sections) for (const c of s.cards) if (c.type === "horizontal-stack") assert.ok(c.cards.length <= 3);
});
