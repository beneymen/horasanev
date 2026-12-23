// Home Assistant helpers: names, areas, services, history, formatting.

export const domainOf = (entityId) => entityId.split(".")[0];

export const stateObj = (hass, id) => (hass && hass.states ? hass.states[id] : undefined);

export const isUnavailable = (st) => !st || st.state === "unavailable" || st.state === "unknown";

export const supports = (st, bit) => ((st && st.attributes.supported_features) || 0) & bit;

export function entityName(hass, id, stripArea = "") {
  const st = stateObj(hass, id);
  const ent = hass.entities && hass.entities[id];
  let name = (st && st.attributes.friendly_name) || (ent && ent.name) || id.split(".")[1].replace(/_/g, " ");
  if (stripArea) {
    const re = new RegExp("^" + stripArea.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\s+", "i");
    const short = name.replace(re, "");
    if (short.length > 1) name = short.charAt(0).toUpperCase() + short.slice(1);
  }
  return name;
}

// Account calendars and lists are called "someone@example.com Work"; the address has no place on a wall.
export const listName = (hass, id) => entityName(hass, id).replace(/^\S+@\S+\s+(?=\S)/, "");

export function areaOf(hass, id) {
  const ent = hass.entities && hass.entities[id];
  if (!ent) return null;
  if (ent.area_id) return ent.area_id;
  const dev = ent.device_id && hass.devices && hass.devices[ent.device_id];
  return dev ? dev.area_id || null : null;
}

export function deviceOf(hass, id) {
  const ent = hass.entities && hass.entities[id];
  return ent && ent.device_id ? hass.devices[ent.device_id] : null;
}

export function entitiesOfDevice(hass, deviceId) {
  return Object.values(hass.entities || {})
    .filter((e) => e.device_id === deviceId)
    .map((e) => e.entity_id);
}

export const callService = (hass, domain, service, data = {}, target) =>
  hass.callService(domain, service, data, target);

export function toggle(hass, id) {
  const d = domainOf(id);
  const st = stateObj(hass, id);
  if (d === "scene") return callService(hass, "scene", "turn_on", {}, { entity_id: id });
  if (d === "script") return callService(hass, "script", "turn_on", {}, { entity_id: id });
  if (d === "button" || d === "input_button") return callService(hass, d, "press", {}, { entity_id: id });
  if (d === "lock") return callService(hass, "lock", st && st.state === "locked" ? "unlock" : "lock", {}, { entity_id: id });
  if (d === "cover") return callService(hass, "cover", "toggle", {}, { entity_id: id });
  if (d === "valve") return callService(hass, "valve", "toggle", {}, { entity_id: id });
  if (d === "media_player") return callService(hass, "media_player", "media_play_pause", {}, { entity_id: id });
  if (d === "vacuum") {
    const cleaning = st && st.state === "cleaning";
    return callService(hass, "vacuum", cleaning ? "return_to_base" : "start", {}, { entity_id: id });
  }
  if (d === "automation") return callService(hass, "automation", "toggle", {}, { entity_id: id });
  return callService(hass, "homeassistant", "toggle", {}, { entity_id: id });
}

export const TOGGLEABLE = new Set([
  "light", "switch", "fan", "input_boolean", "cover", "lock", "scene", "script", "button",
  "input_button", "media_player", "humidifier", "siren", "valve", "automation", "vacuum", "climate",
  "water_heater",
]);

export const ACTIVE_STATES = new Set([
  "on", "open", "opening", "closing", "unlocked", "playing", "cleaning", "heat", "cool", "heat_cool",
  "auto", "dry", "fan_only", "home", "detected", "active", "triggered", "unlocking", "locking", "jammed",
  "armed_away", "armed_home", "armed_night", "armed_vacation", "armed_custom_bypass", "pending", "arming",
]);

export function isActive(st) {
  if (!st) return false;
  const d = domainOf(st.entity_id);
  if (d === "climate") return st.state !== "off";
  if (d === "media_player") return st.state === "playing";
  if (d === "lock") return st.state !== "locked";
  return ACTIVE_STATES.has(st.state);
}

// --------------------------------------------------------------- formatting
const LOCALE = "tr-TR";

export function formatNumber(v, digits) {
  const n = Number(v);
  if (!isFinite(n)) return v;
  const d = digits !== undefined ? digits : Math.abs(n) >= 100 ? 0 : Math.abs(n) >= 10 ? 1 : 2;
  return n.toLocaleString(LOCALE, { maximumFractionDigits: d });
}

const STATE_TR = {
  on: "Açık", off: "Kapalı", open: "Açık", closed: "Kapalı", opening: "Açılıyor", closing: "Kapanıyor",
  locked: "Kilitli", unlocked: "Kilit açık", locking: "Kilitleniyor", unlocking: "Açılıyor", jammed: "Sıkıştı",
  playing: "Çalıyor", paused: "Duraklatıldı", idle: "Boşta", standby: "Beklemede", buffering: "Yükleniyor",
  home: "Evde", not_home: "Dışarıda", unavailable: "Ulaşılamıyor", unknown: "Bilinmiyor",
  cleaning: "Temizliyor", docked: "İstasyonda", returning: "Dönüyor", error: "Hata",
  heat: "Isıtma", cool: "Soğutma", heat_cool: "Isıt/Soğut", auto: "Otomatik", dry: "Nem alma", fan_only: "Fan",
  disarmed: "Devre dışı", armed_away: "Dışarıda kurulu", armed_home: "Evde kurulu", armed_night: "Gece kurulu",
  armed_vacation: "Tatil kurulu", armed_custom_bypass: "Özel kurulu", pending: "Bekliyor", arming: "Kuruluyor",
  triggered: "ALARM!", active: "Çalışıyor", above_horizon: "Gündüz", below_horizon: "Gece",
  sunny: "Güneşli", "clear-night": "Açık", cloudy: "Bulutlu", partlycloudy: "Parçalı bulutlu", rainy: "Yağmurlu",
  pouring: "Sağanak", snowy: "Karlı", "snowy-rainy": "Karla karışık", fog: "Sisli", windy: "Rüzgarlı",
  "windy-variant": "Rüzgarlı", lightning: "Fırtına", "lightning-rainy": "Gök gürültülü", hail: "Dolu",
  exceptional: "Olağandışı",
};

const BINARY_TR = {
  door: ["Kapalı", "Açık"], window: ["Kapalı", "Açık"], garage_door: ["Kapalı", "Açık"], opening: ["Kapalı", "Açık"],
  motion: ["Hareket yok", "Hareket"], occupancy: ["Boş", "Dolu"], presence: ["Yok", "Var"],
  moisture: ["Kuru", "Su kaçağı!"], smoke: ["Temiz", "DUMAN!"], gas: ["Temiz", "GAZ!"], carbon_monoxide: ["Temiz", "CO!"],
  safety: ["Güvenli", "Tehlike"], problem: ["Sorun yok", "Sorun"], battery: ["Normal", "Düşük"],
  connectivity: ["Bağlantı yok", "Bağlı"], plug: ["Takılı değil", "Takılı"], lock: ["Kilitli", "Kilit açık"],
  vibration: ["Sakin", "Titreşim"], sound: ["Sessiz", "Ses"], tamper: ["Normal", "Kurcalandı"], light: ["Karanlık", "Işık"],
  running: ["Durdu", "Çalışıyor"], power: ["Kapalı", "Açık"], heat: ["Normal", "Sıcak"], cold: ["Normal", "Soğuk"],
};

export function formatState(hass, st) {
  if (!st) return "—";
  const d = domainOf(st.entity_id);
  if (st.state === "unavailable" || st.state === "unknown") return STATE_TR[st.state];
  if (d === "binary_sensor") {
    const pair = BINARY_TR[st.attributes.device_class];
    if (pair) return pair[st.state === "on" ? 1 : 0];
  }
  if (d === "sensor" || d === "number" || d === "input_number") {
    if (st.attributes.device_class === "timestamp") return relativeTime(st.state);
    const unit = st.attributes.unit_of_measurement || "";
    if (!isNaN(Number(st.state))) return `${formatNumber(st.state)}${unit ? " " + unit : ""}`;
    return st.state + (unit ? " " + unit : "");
  }
  if (d === "climate") {
    const cur = st.attributes.current_temperature;
    return (STATE_TR[st.state] || st.state) + (cur !== undefined && cur !== null ? ` · ${formatNumber(cur, 1)}°` : "");
  }
  if (d === "light" && st.state === "on" && st.attributes.brightness)
    return `%${Math.round((st.attributes.brightness / 255) * 100)}`;
  if (d === "cover" && st.attributes.current_position !== undefined && st.state !== "closed")
    return `%${st.attributes.current_position}`;
  if (d === "media_player" && st.state === "playing" && st.attributes.media_title)
    return st.attributes.media_title;
  if (d === "timer" && st.state === "active") return "Çalışıyor";
  if (hass && hass.formatEntityState) {
    try {
      return hass.formatEntityState(st);
    } catch (e) {
      /* fall through */
    }
  }
  return STATE_TR[st.state] || st.state;
}

export function relativeTime(iso) {
  const t = new Date(iso).getTime();
  if (!isFinite(t)) return iso;
  const diff = Math.round((t - Date.now()) / 1000);
  const abs = Math.abs(diff);
  const rtf = new Intl.RelativeTimeFormat(LOCALE, { numeric: "auto" });
  if (abs < 60) return rtf.format(diff, "second");
  if (abs < 3600) return rtf.format(Math.round(diff / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), "hour");
  return rtf.format(Math.round(diff / 86400), "day");
}

export function duration(seconds) {
  seconds = Math.max(0, Math.round(seconds));
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  const pad = (n) => String(n).padStart(2, "0");
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

export function parseDuration(str) {
  if (!str) return 0;
  if (typeof str === "number") return str;
  const parts = String(str).split(":").map(Number);
  if (parts.some((p) => isNaN(p))) return 0;
  return parts.reduce((acc, p) => acc * 60 + p, 0);
}

export const timeStr = (d = new Date()) => d.toLocaleTimeString(LOCALE, { hour: "2-digit", minute: "2-digit" });
export const dateStr = (d = new Date()) => d.toLocaleDateString(LOCALE, { weekday: "long", day: "numeric", month: "long" });

// ------------------------------------------------------------------ history
export async function fetchHistory(hass, entityId, hours) {
  const end = new Date();
  const start = new Date(end.getTime() - hours * 3600 * 1000);
  const res = await hass.callWS({
    type: "history/history_during_period",
    start_time: start.toISOString(),
    end_time: end.toISOString(),
    entity_ids: [entityId],
    minimal_response: true,
    no_attributes: true,
    significant_changes_only: false,
  });
  const rows = (res && res[entityId]) || [];
  let last;
  return rows
    .map((r) => {
      const state = r.s !== undefined ? r.s : r.state;
      const ts = r.lu !== undefined ? r.lu * 1000 : new Date(r.last_updated || r.last_changed).getTime();
      if (state !== undefined) last = state;
      return { t: ts, v: last };
    })
    .filter((p) => p.v !== undefined);
}

export async function fetchStatistics(hass, entityId, hours, period) {
  const end = new Date();
  const start = new Date(end.getTime() - hours * 3600 * 1000);
  const res = await hass.callWS({
    type: "recorder/statistics_during_period",
    start_time: start.toISOString(),
    end_time: end.toISOString(),
    statistic_ids: [entityId],
    period,
    types: ["mean", "min", "max", "state", "sum", "change"],
  });
  const rows = (res && res[entityId]) || [];
  return rows.map((r) => ({
    t: typeof r.start === "number" ? r.start : new Date(r.start).getTime(),
    v: r.mean !== null && r.mean !== undefined ? r.mean : r.change !== undefined && r.change !== null ? r.change : r.state,
    min: r.min,
    max: r.max,
  }));
}

export function cameraUrl(hass, id, stream = false) {
  const st = stateObj(hass, id);
  if (!st) return "";
  const token = st.attributes.access_token;
  const base = stream ? "/api/camera_proxy_stream/" : "/api/camera_proxy/";
  return `${base}${id}?token=${token}${stream ? "" : "&t=" + Math.floor(Date.now() / 5000)}`;
}

export function pictureOf(hass, st) {
  if (!st) return "";
  const p = st.attributes.entity_picture;
  if (!p) return "";
  return p.startsWith("/") ? hass.hassUrl(p) : p;
}

export const uid = () => Math.random().toString(36).slice(2, 10);

export function debounce(fn, ms) {
  let t;
  return (...a) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...a), ms);
  };
}
