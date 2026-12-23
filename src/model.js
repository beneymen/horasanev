// Config model, defaults and the automatic layout used by the setup wizard.
import { areaOf, deviceOf, domainOf, entitiesOfDevice, entityName, stateObj, uid } from "./ha.js";

export const KEEP_DOMAINS = new Set([
  "light", "switch", "fan", "cover", "climate", "media_player", "lock", "camera", "vacuum", "sensor",
  "binary_sensor", "alarm_control_panel", "humidifier", "water_heater", "valve", "scene", "input_boolean",
  "timer", "siren", "lawn_mower", "event", "button", "select", "number", "input_number", "input_select",
]);

const SENSOR_CLASSES = new Set([
  "temperature", "humidity", "power", "energy", "carbon_dioxide", "pm25", "pm10", "illuminance",
  "volatile_organic_compounds", "aqi", "gas", "water", "moisture", "pressure", "timestamp", "duration",
  "battery", "current", "voltage", "monetary",
]);

const BINARY_CLASSES = new Set([
  "door", "window", "garage_door", "opening", "motion", "occupancy", "presence", "moisture", "smoke", "gas",
  "carbon_monoxide", "safety", "tamper", "lock", "vibration", "problem", "running", "plug",
]);

export const SAFETY_CLASSES = new Set(["smoke", "gas", "carbon_monoxide", "moisture", "safety"]);
export const OPENING_CLASSES = new Set(["door", "window", "garage_door", "opening"]);
export const MOTION_CLASSES = new Set(["motion", "occupancy", "presence"]);

// Settings of a device, such as a camera's watermark, are no use on a wall.
export const isOptionSwitch = (id) => domainOf(id) === "switch" && /_p_\d+_\d+$/.test(id) && !/_on_p_/.test(id);

const NAME_HINTS = {
  smoke: /duman|smoke/i,
  gas: /\bgaz\b|\bgas\b|lpg|dogalgaz|doğalgaz/i,
  carbon_monoxide: /karbon|monoksit|\bco\b|co_/i,
  moisture: /su ?ka[cç]a|leak|water_?leak|sızıntı|sizinti|flood/i,
};

/** Smoke, gas, CO and leak sensors, recognised by class or by name in any language. */
export function safetyKind(hass, id) {
  if (domainOf(id) !== "binary_sensor") return null;
  const st = stateObj(hass, id);
  const dc = st && st.attributes.device_class;
  if (SAFETY_CLASSES.has(dc)) return dc;
  const text = `${id} ${(st && st.attributes.friendly_name) || ""}`;
  for (const [kind, re] of Object.entries(NAME_HINTS)) if (re.test(text)) return kind;
  return null;
}

export const ROOM_ICONS = [
  [/salon|oturma|living/i, "mdi:sofa"],
  [/mutfak|kitchen/i, "mdi:silverware-fork-knife"],
  [/yatak|bedroom/i, "mdi:bed-king"],
  [/çocuk|cocuk|kid|bebek/i, "mdi:teddy-bear"],
  [/banyo|bath|wc|tuvalet/i, "mdi:shower"],
  [/ofis|çalışma|calisma|office|study/i, "mdi:desk"],
  [/koridor|hol|antre|giriş|giris|hall|entry/i, "mdi:door"],
  [/balkon|teras|bahçe|bahce|garden|balcony/i, "mdi:flower"],
  [/garaj|garage/i, "mdi:garage"],
  [/kiler|depo|storage|çamaşır|camasir|laundry/i, "mdi:washing-machine"],
  [/yemek|dining/i, "mdi:table-chair"],
];

export const roomIcon = (name) => (ROOM_ICONS.find(([re]) => re.test(name)) || [null, "mdi:home-outline"])[1];

export function defaultConfig() {
  return {
    version: 1,
    setup_done: false,
    rooms: [],
    home: { chips: [], favorites: [], show_scenes: true },
    pages: [{ id: "p_" + uid(), title: "Sayfam", icon: "mdi:star", cards: [] }],
    security: { alarm: null, entities: [], cameras: [], locks: [] },
    doorbell: { enabled: true, trigger: null, camera: null, lock: null, close_after: 60 },
    automations: [],
    media: { players: [], shortcuts: [], hidden_sources: {} },
    energy: { power: [], solar_power: null, grid_power: null, battery_power: null, battery_soc: null, price: null, daily: [] },
    climate: { entities: [], boiler: null },
    vacuum: { entities: [], maintenance: [] },
    floorplan: { rooms: [], items: [], wall_height: 2.6 },
    calendar: { calendars: [], todos: [] },
    people: [],
    settings: {
      theme: "dark",
      seasonal_themes: true,
      live_weather_bg: true,
      night: { enabled: true, start: "22:30", end: "07:00" },
      screensaver: { enabled: true, timeout: 180, style: "clock", photos: [], dim: 0.15 },
      pin: "",
      admin_only_edit: false,
      tts_entity: null,
      announce_players: [],
      talk_enabled: true,
      talk_speakers: true,
      talk_players: [],
      announce_phones: [],
      weather_entity: null,
      performance_mode: false,
      return_home_after: 0,
      long_history: true,
      hold_action: "more-info",
      double_action: "none",
      sound: true,
    },
  };
}

function usefulEntity(hass, id) {
  const ent = hass.entities[id];
  const st = stateObj(hass, id);
  if (!st || !ent) return false;
  if (ent.entity_category || ent.hidden || ent.hidden_by || ent.disabled_by) return false;
  const d = domainOf(id);
  if (!KEEP_DOMAINS.has(d)) return false;
  const dc = st.attributes.device_class;
  if (d === "sensor") return SENSOR_CLASSES.has(dc) && dc !== "battery" && dc !== "voltage" && dc !== "current";
  if (d === "binary_sensor") return BINARY_CLASSES.has(dc) || !!safetyKind(hass, id);
  if (d === "button" || d === "select" || d === "number" || d === "event") return false;
  return true;
}

const ORDER = [
  "light", "switch", "fan", "cover", "climate", "humidifier", "water_heater", "media_player", "vacuum",
  "lock", "camera", "valve", "input_boolean", "scene", "timer", "binary_sensor", "sensor", "siren",
];
const rank = (id) => {
  const i = ORDER.indexOf(domainOf(id));
  return i === -1 ? 99 : i;
};

/** Build the whole panel layout from what Home Assistant already knows. */
export function autoLayout(hass, base = defaultConfig()) {
  const cfg = JSON.parse(JSON.stringify(base));
  const all = Object.keys(hass.states);
  const useful = all.filter((id) => usefulEntity(hass, id));
  const areas = Object.values(hass.areas || {}).sort((a, b) => a.name.localeCompare(b.name, "tr"));

  const rooms = [];
  const assigned = new Set();
  for (const area of areas) {
    const ids = useful.filter((id) => areaOf(hass, id) === area.area_id).sort((a, b) => rank(a) - rank(b));
    if (!ids.length) continue;
    ids.forEach((i) => assigned.add(i));
    rooms.push(makeRoom(hass, area.area_id, area.name, ids, area.icon));
  }
  const rest = useful.filter((id) => !assigned.has(id) && domainOf(id) !== "scene").sort((a, b) => rank(a) - rank(b));
  if (rest.length) rooms.push(makeRoom(hass, null, "Diğer", rest, "mdi:dots-grid"));
  cfg.rooms = rooms;

  const by = (pred) => all.filter((id) => !hass.entities[id] || !hass.entities[id].hidden).filter(pred);
  const dc = (id) => (stateObj(hass, id).attributes || {}).device_class;

  cfg.security.alarm = by((id) => domainOf(id) === "alarm_control_panel")[0] || null;
  cfg.security.locks = by((id) => domainOf(id) === "lock");
  cfg.security.cameras = by((id) => domainOf(id) === "camera");
  cfg.security.entities = by(
    (id) =>
      domainOf(id) === "binary_sensor" &&
      (OPENING_CLASSES.has(dc(id)) || MOTION_CLASSES.has(dc(id)) || dc(id) === "tamper" || !!safetyKind(hass, id)) &&
      !(hass.entities[id] && hass.entities[id].entity_category)
  );

  // Doorbell: event or binary sensor with doorbell class or name, camera from the same device.
  const bell = by(
    (id) =>
      (domainOf(id) === "event" && dc(id) === "doorbell") ||
      (domainOf(id) === "binary_sensor" && /doorbell|kapı_?zili|kapi_?zili|\bzil\b|ring/i.test(id + " " + (stateObj(hass, id).attributes.friendly_name || "")))
  )[0];
  if (bell) {
    cfg.doorbell.trigger = bell;
    const dev = deviceOf(hass, bell);
    const sameCam = dev && entitiesOfDevice(hass, dev.id).find((e) => domainOf(e) === "camera");
    cfg.doorbell.camera = sameCam || cfg.security.cameras[0] || null;
    cfg.doorbell.lock = cfg.security.locks[0] || null;
  }

  cfg.media.players = by((id) => domainOf(id) === "media_player" && !(hass.entities[id] && hass.entities[id].entity_category));
  cfg.climate.entities = by((id) => ["climate", "water_heater", "humidifier"].includes(domainOf(id)));
  cfg.climate.boiler = by((id) => domainOf(id) === "water_heater" || /kombi|boiler/i.test(id))[0] || null;

  cfg.vacuum.entities = by((id) => domainOf(id) === "vacuum");
  cfg.vacuum.maintenance = [];
  for (const v of cfg.vacuum.entities) {
    const dev = deviceOf(hass, v);
    if (!dev) continue;
    entitiesOfDevice(hass, dev.id)
      .filter((e) => domainOf(e) === "sensor" && /brush|filter|f[ıi]r[çc]a|filtre|sensor|sens[öo]r|mop|paspas|consumable|left|remaining|kalan/i.test(e + " " + ((stateObj(hass, e) || {}).attributes || {}).friendly_name))
      .forEach((e) => cfg.vacuum.maintenance.push(e));
  }

  cfg.energy.power = by((id) => domainOf(id) === "sensor" && dc(id) === "power" && !(hass.entities[id] && hass.entities[id].entity_category)).slice(0, 12);
  cfg.energy.solar_power = by((id) => domainOf(id) === "sensor" && dc(id) === "power" && /solar|g[üu]ne[şs]|pv/i.test(id))[0] || null;
  cfg.energy.grid_power = by((id) => domainOf(id) === "sensor" && dc(id) === "power" && /grid|[şs]ebeke|import|net/i.test(id))[0] || null;
  cfg.energy.battery_power = by((id) => domainOf(id) === "sensor" && dc(id) === "power" && /battery|batarya|ak[üu]/i.test(id))[0] || null;
  cfg.energy.battery_soc = by((id) => domainOf(id) === "sensor" && dc(id) === "battery" && /home|ev|inverter|batarya_?soc|soc/i.test(id))[0] || null;
  cfg.energy.price = by((id) => domainOf(id) === "sensor" && (dc(id) === "monetary" || /price|fiyat|tarife|tariff/i.test(id)))[0] || null;
  cfg.energy.daily = by((id) => domainOf(id) === "sensor" && dc(id) === "energy" && !(hass.entities[id] && hass.entities[id].entity_category)).slice(0, 12);

  cfg.calendar.calendars = by((id) => domainOf(id) === "calendar");
  cfg.calendar.todos = by((id) => domainOf(id) === "todo");
  cfg.people = by((id) => domainOf(id) === "person");
  cfg.settings.weather_entity = by((id) => domainOf(id) === "weather")[0] || null;
  cfg.settings.tts_entity = by((id) => domainOf(id) === "tts")[0] || null;

  cfg.home.favorites = by((id) => domainOf(id) === "scene").slice(0, 8);
  cfg.home.chips = defaultChips(hass, cfg);
  cfg.floorplan = autoFloorplan(cfg);
  return cfg;
}

function makeRoom(hass, areaId, name, ids, icon) {
  const st = (id) => stateObj(hass, id);
  const find = (pred) => ids.find((id) => pred(st(id)));
  return {
    id: "r_" + (areaId || uid()),
    area_id: areaId,
    name,
    icon: icon || roomIcon(name),
    entities: ids,
    hidden: [],
    temp_sensor: find((s) => domainOf(s.entity_id) === "sensor" && s.attributes.device_class === "temperature") ||
      find((s) => domainOf(s.entity_id) === "climate") || null,
    humidity_sensor: find((s) => domainOf(s.entity_id) === "sensor" && s.attributes.device_class === "humidity") || null,
    motion_sensor: find((s) => domainOf(s.entity_id) === "binary_sensor" && MOTION_CLASSES.has(s.attributes.device_class)) || null,
  };
}

function defaultChips(hass, cfg) {
  const chips = [
    { id: uid(), kind: "lights_on", label: "Açık ışık", icon: "mdi:lightbulb-group" },
    { id: uid(), kind: "open_openings", label: "Açık kapı/pencere", icon: "mdi:door-open" },
  ];
  if (cfg.security.alarm) chips.push({ id: uid(), kind: "entity", entity_id: cfg.security.alarm, icon: "mdi:shield-home" });
  if (cfg.media.players.length) chips.push({ id: uid(), kind: "playing", label: "Çalıyor", icon: "mdi:music" });
  chips.push({ id: uid(), kind: "kitchen_timers", label: "Zamanlayıcı", icon: "mdi:timer-sand" });
  return chips;
}

export function autoFloorplan(cfg) {
  // Simple grid of room boxes the user can then move and resize.
  const cols = Math.max(2, Math.ceil(Math.sqrt(cfg.rooms.length || 1)));
  const rooms = cfg.rooms.map((r, i) => ({
    id: "f_" + r.id,
    room_id: r.id,
    name: r.name,
    x: (i % cols) * 4.2 + 0.2,
    y: Math.floor(i / cols) * 3.6 + 0.2,
    w: 4,
    h: 3.4,
  }));
  const items = [];
  cfg.rooms.forEach((r, i) => {
    const box = rooms[i];
    r.entities
      .filter((e) => ["light", "binary_sensor", "lock", "cover", "climate", "media_player", "camera", "switch", "fan"].includes(domainOf(e)))
      .slice(0, 6)
      .forEach((e, j) => items.push({ id: uid(), entity_id: e, x: box.x + 0.6 + (j % 3) * 1.3, y: box.y + 0.8 + Math.floor(j / 3) * 1.4 }));
  });
  return { rooms, items, walls: [], doors: [], furniture: [], wall_height: 2.6 };
}

/** Entities that HA knows but the panel does not show yet ("Cihaz/kart ekle"). */
export function missingEntities(hass, cfg) {
  const shown = new Set();
  cfg.rooms.forEach((r) => r.entities.forEach((e) => shown.add(e)));
  return Object.keys(hass.states)
    .filter((id) => !shown.has(id) && KEEP_DOMAINS.has(domainOf(id)))
    .sort((a, b) => entityName(hass, a).localeCompare(entityName(hass, b), "tr"));
}

// ----------------------------------------------------------------- tablets
export const TABLET_KEY = "horasanev.tablet_id";
export const LOCAL_KEY = "horasanev.local";

export function localSettings() {
  try {
    return JSON.parse(localStorage.getItem(LOCAL_KEY) || "{}");
  } catch (e) {
    return {};
  }
}
export function saveLocal(patch) {
  const next = { ...localSettings(), ...patch };
  localStorage.setItem(LOCAL_KEY, JSON.stringify(next));
  return next;
}

/** Merge home-wide settings with this tablet's own settings. */
export function effective(cfg, tablet) {
  const s = JSON.parse(JSON.stringify(cfg.settings || {}));
  const t = tablet || {};
  if (t.theme) s.theme = t.theme;
  if (t.screensaver) s.screensaver = { ...s.screensaver, ...t.screensaver };
  if (t.return_home !== undefined && t.return_home !== null && t.return_home !== "") s.return_home_after = Number(t.return_home);
  s.wake_sensors = t.wake_sensors || [];
  // Saving mode: a black screen soon after the room empties, plus the real backlight when a Companion app is linked.
  s.power = { save: false, service: "", bright: 80, idle: 0, timeout: 60, ...(t.power || {}) };
  if (s.power.save) s.screensaver = { ...s.screensaver, enabled: true, style: "black", timeout: s.power.timeout };
  s.dnd = t.dnd || null;
  s.screen_hours = t.screen_hours || null;
  s.large_cards = !!t.large_cards;
  s.rooms_filter = t.rooms && t.rooms.length ? t.rooms : null;
  s.start_page = t.start_page || "home";
  s.doorbell_target = t.doorbell_target !== false;
  return s;
}

export function inTimeRange(start, end, now = new Date()) {
  if (!start || !end) return false;
  const [sh, sm] = start.split(":").map(Number);
  const [eh, em] = end.split(":").map(Number);
  const m = now.getHours() * 60 + now.getMinutes();
  const s = sh * 60 + sm;
  const e = eh * 60 + em;
  return s <= e ? m >= s && m < e : m >= s || m < e;
}

/** Conditional cards: state, time range and screen width rules, joined by all/any. */
export function conditionsPass(hass, cond) {
  if (!cond || !cond.items || !cond.items.length) return true;
  const results = cond.items.map((c) => {
    if (c.type === "state") {
      const st = stateObj(hass, c.entity_id);
      if (!st) return false;
      let ok;
      if (c.above !== undefined && c.above !== "") ok = Number(st.state) > Number(c.above);
      else if (c.below !== undefined && c.below !== "") ok = Number(st.state) < Number(c.below);
      else ok = String(st.state) === String(c.state);
      return c.not ? !ok : ok;
    }
    if (c.type === "time") return inTimeRange(c.after, c.before);
    if (c.type === "width") {
      const w = window.innerWidth;
      return (!c.min || w >= Number(c.min)) && (!c.max || w <= Number(c.max));
    }
    if (c.type === "user") return !c.users || !c.users.length || c.users.includes(hass.user && hass.user.name);
    return true;
  });
  return cond.mode === "any" ? results.some(Boolean) : results.every(Boolean);
}

// ------------------------------------------------------------------- themes
export const THEMES = {
  dark: { name: "Koyu", bg: "#0f1115", surface: "#1a1d24", surface2: "#232731", text: "#f2f4f8", muted: "#9aa3b2", accent: "#ffb84d", on: "#ffcc66", ok: "#4cd29b", warn: "#ffb020", bad: "#ff5c5c", line: "#2c313c" },
  light: { name: "Açık", bg: "#eef1f5", surface: "#ffffff", surface2: "#f4f6f9", text: "#17202b", muted: "#5d6878", accent: "#e8890c", on: "#f5a623", ok: "#14a46c", warn: "#d98200", bad: "#d93636", line: "#dde2e9" },
  ocean: { name: "Okyanus", bg: "#071a26", surface: "#0d2a3b", surface2: "#12374d", text: "#e8f6ff", muted: "#8fb4c9", accent: "#3fd0e0", on: "#6fe6f0", ok: "#4be0a0", warn: "#ffc857", bad: "#ff6b6b", line: "#1b4660" },
  forest: { name: "Orman", bg: "#0e1711", surface: "#17241b", surface2: "#1f3125", text: "#edf7ef", muted: "#9bb5a1", accent: "#8bd36a", on: "#b6ec8f", ok: "#5fd38d", warn: "#f2c14e", bad: "#f06a6a", line: "#284032" },
  sunset: { name: "Gün batımı", bg: "#1b0f17", surface: "#2a1622", surface2: "#36202d", text: "#fff0f4", muted: "#c7a1b0", accent: "#ff7a59", on: "#ffa47a", ok: "#58d6a0", warn: "#ffc24b", bad: "#ff4d6d", line: "#47283a" },
  nord: { name: "Nord", bg: "#242933", surface: "#2e3440", surface2: "#3b4252", text: "#eceff4", muted: "#a3adbf", accent: "#88c0d0", on: "#ebcb8b", ok: "#a3be8c", warn: "#ebcb8b", bad: "#bf616a", line: "#434c5e" },
  contrast: { name: "Yüksek kontrast", bg: "#000000", surface: "#0b0b0b", surface2: "#161616", text: "#ffffff", muted: "#d0d0d0", accent: "#ffe600", on: "#ffe600", ok: "#00ff88", warn: "#ffae00", bad: "#ff3b3b", line: "#555555" },
  winter: { name: "Kış", bg: "#0d1622", surface: "#152233", surface2: "#1c2d42", text: "#f1f7ff", muted: "#9db2cc", accent: "#9fd3ff", on: "#cfe9ff", ok: "#6fe3b5", warn: "#ffd27a", bad: "#ff7a8a", line: "#26405e", seasonal: true },
  newyear: { name: "Yılbaşı", bg: "#0f1a14", surface: "#18271e", surface2: "#20342a", text: "#fff8ee", muted: "#bfb7a5", accent: "#e8b64c", on: "#ffd57a", ok: "#59d18c", warn: "#ffc84a", bad: "#e5484d", line: "#2c4537", seasonal: true },
  ramazan: { name: "Bayram", bg: "#14112a", surface: "#1d1940", surface2: "#272153", text: "#f6f2ff", muted: "#b2a9d6", accent: "#f0c75e", on: "#ffe08a", ok: "#5fd7a5", warn: "#ffc857", bad: "#ff6b81", line: "#352d6b", seasonal: true },
  spring: { name: "İlkbahar", bg: "#f3f7ef", surface: "#ffffff", surface2: "#f1f6ec", text: "#1d2a1f", muted: "#5c6f5f", accent: "#e85d8a", on: "#f28cb0", ok: "#2fa86b", warn: "#d98a00", bad: "#d93a4a", line: "#dbe6d3", seasonal: true },
};

/** Special-day and season theme for today, when the user turned it on. */
export function seasonalTheme(now = new Date()) {
  const m = now.getMonth() + 1;
  const d = now.getDate();
  if ((m === 12 && d >= 24) || (m === 1 && d <= 2)) return "newyear";
  if (m === 12 || m === 1 || m === 2) return "winter";
  if (m === 4 || m === 5) return "spring";
  return null;
}
