// Fake Home Assistant for local testing of the HorasanEv panel.
import * as mdi from "@mdi/js";
import "../src/main.js";

class HaIcon extends HTMLElement {
  static get observedAttributes() { return ["icon"]; }
  connectedCallback() { this.draw(); }
  attributeChangedCallback() { this.draw(); }
  set icon(v) { this.setAttribute("icon", v); }
  draw() {
    const name = (this.getAttribute("icon") || "").replace("mdi:", "");
    const key = "mdi" + name.split("-").map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join("");
    const path = mdi[key] || mdi.mdiHelpCircleOutline;
    const size = getComputedStyle(this).getPropertyValue("--mdc-icon-size").trim() || "24px";
    this.style.display = "inline-flex";
    const root = this.shadowRoot || this.attachShadow({ mode: "open" });
    root.innerHTML = `<svg viewBox="0 0 24 24" width="${size}" height="${size}" style="fill:currentColor"><path d="${path}"/></svg>`;
  }
}
customElements.define("ha-icon", HaIcon);

const now = () => new Date().toISOString();
const mk = (id, state, attributes = {}) => ({ entity_id: id, state, attributes, last_changed: now(), last_updated: now(), context: {} });
const areas = { salon: { area_id: "salon", name: "Salon" }, mutfak: { area_id: "mutfak", name: "Mutfak" }, yatak: { area_id: "yatak", name: "Yatak Odası" }, banyo: { area_id: "banyo", name: "Banyo" }, antre: { area_id: "antre", name: "Antre" } };
const S = {};
const E = {};
const D = {};
function add(id, state, attrs, area, opts = {}) {
  S[id] = mk(id, state, attrs);
  const dev = opts.device || id.split(".")[1];
  D[dev] = D[dev] || { id: dev, area_id: area, name: dev };
  E[id] = { entity_id: id, device_id: dev, area_id: null, entity_category: opts.cat || null, hidden: false, name: null };
}
add("light.salon_tavan", "on", { friendly_name: "Salon Tavan", brightness: 180, supported_color_modes: ["color_temp", "hs"], color_temp_kelvin: 3200, min_color_temp_kelvin: 2200, max_color_temp_kelvin: 6500, rgb_color: [255, 200, 140] }, "salon");
add("light.salon_lambader", "off", { friendly_name: "Salon Lambader", supported_color_modes: ["brightness"] }, "salon");
add("light.salon_led", "on", { friendly_name: "Salon LED Şerit", brightness: 90, supported_color_modes: ["hs"], rgb_color: [120, 80, 255], effect_list: ["Gökkuşağı", "Nefes"] }, "salon");
add("media_player.salon_tv", "playing", { friendly_name: "Salon TV", device_class: "tv", media_title: "Haberler", app_name: "TRT", supported_features: 152461, volume_level: 0.3, source_list: ["HDMI 1", "Netflix", "YouTube", "TRT"], source: "TRT" }, "salon");
add("media_player.mutfak_hoparlor", "idle", { friendly_name: "Mutfak Hoparlör", supported_features: 152461, volume_level: 0.4 }, "mutfak");
add("climate.salon_klima", "cool", { friendly_name: "Salon Klima", temperature: 23, current_temperature: 25.4, hvac_modes: ["off", "cool", "heat", "auto", "dry"], hvac_action: "cooling", fan_modes: ["low", "medium", "high"], fan_mode: "medium", target_temp_step: 0.5, supported_features: 9 }, "salon");
add("sensor.salon_sicaklik", "24.8", { friendly_name: "Salon Sıcaklık", device_class: "temperature", unit_of_measurement: "°C", state_class: "measurement" }, "salon");
add("sensor.salon_nem", "48", { friendly_name: "Salon Nem", device_class: "humidity", unit_of_measurement: "%" }, "salon");
add("binary_sensor.salon_hareket", "on", { friendly_name: "Salon Hareket", device_class: "motion" }, "salon");
add("binary_sensor.balkon_kapisi", "on", { friendly_name: "Balkon Kapısı", device_class: "door" }, "salon");
add("cover.salon_perde", "open", { friendly_name: "Salon Perde", current_position: 70, supported_features: 15, device_class: "curtain" }, "salon");
add("light.mutfak", "off", { friendly_name: "Mutfak Işık", supported_color_modes: ["onoff"] }, "mutfak");
add("switch.kahve_makinesi", "off", { friendly_name: "Kahve Makinesi", device_class: "outlet" }, "mutfak");
add("sensor.camasir_makinesi_guc", "1.2", { friendly_name: "Çamaşır Makinesi Güç", device_class: "power", unit_of_measurement: "W" }, "mutfak");
add("sensor.bulasik_bitis", new Date(Date.now() + 42 * 60000).toISOString(), { friendly_name: "Bulaşık Makinesi Bitiş", device_class: "timestamp" }, "mutfak");
add("binary_sensor.mutfak_gaz", "off", { friendly_name: "Mutfak Dedektör" }, "mutfak");
add("sensor.mutfak_sicaklik", "22.1", { friendly_name: "Mutfak Sıcaklık", device_class: "temperature", unit_of_measurement: "°C" }, "mutfak");
add("light.yatak_odasi", "off", { friendly_name: "Yatak Odası Işık", supported_color_modes: ["brightness"] }, "yatak");
add("cover.yatak_panjur", "closed", { friendly_name: "Yatak Panjur", current_position: 0, supported_features: 15 }, "yatak");
add("sensor.yatak_sicaklik", "20.5", { friendly_name: "Yatak Odası Sıcaklık", device_class: "temperature", unit_of_measurement: "°C" }, "yatak");
add("binary_sensor.yatak_pencere", "off", { friendly_name: "Yatak Odası Pencere", device_class: "window" }, "yatak");
add("binary_sensor.banyo_su_kacagi", "off", { friendly_name: "Banyo Su Sensörü", device_class: "moisture" }, "banyo");
add("light.banyo", "off", { friendly_name: "Banyo Işık", supported_color_modes: ["onoff"] }, "banyo");
add("fan.banyo_aspirator", "off", { friendly_name: "Banyo Aspiratör", percentage: 0, supported_features: 1 }, "banyo");
add("lock.dis_kapi", "locked", { friendly_name: "Dış Kapı", supported_features: 1 }, "antre");
add("camera.kapi", "idle", { friendly_name: "Kapı Kamerası", access_token: "x" }, "antre", { device: "zil" });
add("event.kapi_zili", now(), { friendly_name: "Kapı Zili", device_class: "doorbell", event_types: ["ring"] }, "antre", { device: "zil" });
add("binary_sensor.antre_hareket", "off", { friendly_name: "Antre Hareket", device_class: "motion" }, "antre");
add("light.antre", "off", { friendly_name: "Antre Işık", supported_color_modes: ["onoff"] }, "antre");
add("alarm_control_panel.ev_alarm", "disarmed", { friendly_name: "Ev Alarmı", code_format: "number", supported_features: 63 }, null);
add("vacuum.robot", "docked", { friendly_name: "Robot Süpürge", battery_level: 100, fan_speed_list: ["Sessiz", "Standart", "Güçlü"], fan_speed: "Standart", supported_features: 16383 }, "salon", { device: "robotdev" });
add("sensor.robot_ana_firca_kalan", "62", { friendly_name: "Robot Ana Fırça Kalan", unit_of_measurement: "%" }, "salon", { device: "robotdev", cat: "diagnostic" });
add("sensor.robot_filtre_kalan", "12", { friendly_name: "Robot Filtre Kalan", unit_of_measurement: "%" }, "salon", { device: "robotdev", cat: "diagnostic" });
add("sensor.ev_guc", "1840", { friendly_name: "Ev Toplam Güç", device_class: "power", unit_of_measurement: "W" }, null);
add("sensor.grid_power", "900", { friendly_name: "Şebeke Güç", device_class: "power", unit_of_measurement: "W" }, null);
add("sensor.solar_power", "940", { friendly_name: "Güneş Paneli Güç", device_class: "power", unit_of_measurement: "W" }, null);
add("sensor.elektrik_fiyat", "2.6", { friendly_name: "Elektrik Fiyatı", unit_of_measurement: "TRY/kWh", device_class: "monetary" }, null);
add("sensor.gunluk_enerji", "8.4", { friendly_name: "Günlük Enerji", device_class: "energy", unit_of_measurement: "kWh", state_class: "total_increasing" }, null);
add("sensor.kapi_sensoru_pil", "14", { friendly_name: "Kapı Sensörü Pil", device_class: "battery", unit_of_measurement: "%" }, "antre", { device: "kapi_pil" });
add("sun.sun", "below_horizon", { next_rising: new Date(Date.now() + 9 * 3600e3).toISOString(), next_setting: new Date(Date.now() + 19 * 3600e3).toISOString() }, null);
add("weather.ev", "partlycloudy", { friendly_name: "Ev", supported_features: 3, temperature: 7, temperature_unit: "°C", humidity: 71, wind_speed: 14, wind_speed_unit: "km/h" }, null);
add("person.eymen", "home", { friendly_name: "Eymen" }, null);
add("person.gulben", "not_home", { friendly_name: "Gülben" }, null);
add("scene.film_gecesi", "unknown", { friendly_name: "Film Gecesi" }, null);
add("scene.iyi_geceler", "unknown", { friendly_name: "İyi Geceler" }, null);
add("calendar.aile", "off", { friendly_name: "Aile" }, null);
add("todo.alisveris", "2", { friendly_name: "Alışveriş" }, null);
add("tts.google_translate", "unknown", { friendly_name: "Google TTS" }, null);
add("timer.cay", "active", { friendly_name: "Çay Demleme", duration: "0:15:00", remaining: "0:09:00", finishes_at: new Date(Date.now() + 9 * 60000).toISOString() }, "mutfak");

// ----------------------------------------------- fake backend
const store = { config: JSON.parse(localStorage.getItem("mock.cfg") || "null") || {}, tablets: {}, timers: {} };
for (let i = 1; i <= 4; i++) store.timers["t" + i] = { id: "t" + i, name: "Zamanlayıcı " + i, state: "idle", duration: 0, remaining: 0, end: null };
const subs = [];
const push = (m) => subs.forEach((cb) => cb(m));
const todos = [{ uid: "1", summary: "Süt", status: "needs_action" }, { uid: "2", summary: "Ekmek", status: "needs_action" }];
const log = (...a) => { (window.__calls = window.__calls || []).push(a); console.log("[mock]", ...a); };

const listeners = new Set();
let hass;
function emit() {
  hass = { ...hass, states: { ...S } };
  const p = document.querySelector("horasanev-panel");
  p.hass = hass;
}
function setState(id, state, attrs = {}) {
  S[id] = { ...S[id], state, attributes: { ...S[id].attributes, ...attrs }, last_changed: now(), last_updated: now() };
  emit();
}
window.mockSet = setState;

async function callWS(msg) {
  log("ws", msg.type, msg);
  switch (msg.type) {
    case "horasanev/get": return { version: "1.0.0", config: store.config, tablets: store.tablets, timers: store.timers, is_admin: true, user: "Eymen" };
    case "horasanev/save": store.config = msg.config; localStorage.setItem("mock.cfg", JSON.stringify(msg.config)); setTimeout(() => push({ type: "config", config: msg.config, origin: msg.origin })); return { ok: true };
    case "horasanev/tablet/register": { const id = msg.tablet_id || "tab1"; store.tablets[id] = store.tablets[id] || { id, name: "Salon Tableti" }; store.tablets[id].last_seen = now(); store.tablets[id].info = { ...msg.info, user: "Eymen" }; return store.tablets[id]; }
    case "horasanev/tablet/save": Object.assign(store.tablets[msg.tablet_id], msg.data); push({ type: "tablets", tablets: store.tablets }); return store.tablets[msg.tablet_id];
    case "horasanev/backups": return [{ id: "b1", time: now(), user: "Eymen" }];
    case "horasanev/broadcast": setTimeout(() => push(msg.payload)); return { ok: true };
    case "horasanev/timer": {
      const t = store.timers[msg.timer_id];
      if (msg.action === "start") Object.assign(t, { state: "active", duration: msg.duration, remaining: msg.duration, end: new Date(Date.now() + msg.duration * 1000).toISOString() });
      if (msg.action === "pause") Object.assign(t, { state: "paused", remaining: Math.round((new Date(t.end) - Date.now()) / 1000), end: null });
      if (msg.action === "resume") Object.assign(t, { state: "active", end: new Date(Date.now() + t.remaining * 1000).toISOString() });
      if (msg.action === "cancel") Object.assign(t, { state: "idle", end: null, remaining: 0 });
      if (msg.action === "add" && t.end) { t.end = new Date(new Date(t.end).getTime() + msg.duration * 1000).toISOString(); t.duration += msg.duration; }
      if (msg.action === "rename") t.name = msg.name;
      push({ type: "timers", timers: store.timers });
      return t;
    }
    case "history/history_during_period": {
      const id = msg.entity_ids[0];
      const base = Number(S[id] && S[id].state) || 0;
      const start = new Date(msg.start_time).getTime() / 1000, end = new Date(msg.end_time).getTime() / 1000;
      const pts = [];
      for (let t = start; t < end; t += (end - start) / 60) pts.push({ s: isNaN(Number(S[id].state)) ? (Math.random() > 0.6 ? "on" : "off") : String((base + Math.sin(t / 3000) * 2 + Math.random()).toFixed(1)), lu: t });
      return { [id]: pts };
    }
    case "recorder/statistics_during_period": {
      const id = msg.statistic_ids[0];
      const base = Number(S[id] && S[id].state) || 10;
      const start = new Date(msg.start_time).getTime(), end = Date.now();
      const step = { hour: 3600e3, day: 86400e3, week: 7 * 86400e3 }[msg.period];
      const rows = [];
      for (let t = start; t < end; t += step) rows.push({ start: t, mean: base + Math.sin(t / 5e8) * 3 + Math.random(), min: base - 2, max: base + 2 });
      return { [id]: rows };
    }
    case "todo/item/list": return { items: todos };
    case "conversation/process": return { conversation_id: "c1", response: { speech: { plain: { speech: `Anladım: "${msg.text}"` } } } };
    default: throw { code: "unknown_command", message: msg.type };
  }
}

async function callService(domain, service, data = {}, target = {}) {
  log("service", `${domain}.${service}`, data, target);
  const ids = [].concat(target.entity_id || data.entity_id || []);
  for (const id of ids) {
    const s = S[id];
    if (!s) continue;
    if (service === "toggle") setState(id, s.state === "on" ? "off" : "on");
    else if (service === "turn_on") setState(id, "on", data.brightness_pct ? { brightness: Math.round(data.brightness_pct * 2.55) } : data.rgb_color ? { rgb_color: data.rgb_color } : {});
    else if (service === "turn_off") setState(id, "off");
    else if (service === "lock") setState(id, "locked");
    else if (service === "unlock") setState(id, "unlocked");
    else if (service === "open_cover") setState(id, "open", { current_position: 100 });
    else if (service === "close_cover") setState(id, "closed", { current_position: 0 });
    else if (service === "set_cover_position") setState(id, data.position ? "open" : "closed", { current_position: data.position });
    else if (service === "set_temperature") setState(id, s.state, { temperature: data.temperature });
    else if (service === "set_hvac_mode") setState(id, data.hvac_mode);
    else if (service === "media_play_pause") setState(id, s.state === "playing" ? "paused" : "playing");
    else if (service === "volume_set") setState(id, s.state, { volume_level: data.volume_level });
    else if (service === "start") setState(id, "cleaning");
    else if (service === "return_to_base") setState(id, "returning");
    else if (service.startsWith("alarm_arm")) setState(id, service.replace("alarm_", "").replace("arm_", "armed_"));
    else if (service === "alarm_disarm") setState(id, "disarmed");
  }
}

hass = {
  states: { ...S }, entities: E, devices: D, areas, language: "tr", user: { name: "Eymen", is_admin: true },
  config: { unit_system: { temperature: "°C" } }, services: { light: {}, media_player: {} },
  callWS, callService,
  callApi: async (method, path) => { log("api", method, path); return [{ summary: "Doktor randevusu", start: { dateTime: new Date(Date.now() + 86400000).toISOString() }, end: {} }, { summary: "Annemin doğum günü", start: { date: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10) }, end: {} }]; },
  hassUrl: (p) => p,
  connection: { subscribeMessage: (cb, msg) => { log("subscribe", msg);
    if (msg.type === "weather/subscribe_forecast") {
      const step = msg.forecast_type === "daily" ? 86400e3 : 3600e3;
      setTimeout(() => cb({ type: msg.forecast_type, forecast: Array.from({ length: 12 }, (_, i) => ({ datetime: new Date(Date.now() + i * step).toISOString(), condition: ["rainy", "cloudy", "clear-night", "sunny"][i % 4], temperature: 9 - (i % 5), templow: 2 })) }), 50);
      return Promise.resolve(() => {});
    }
    subs.push(cb); return Promise.resolve(() => {}); } },
};

const panel = document.createElement("horasanev-panel");
document.body.appendChild(panel);
panel.hass = hass;
window.__hass = () => hass;
window.__push = push;
window.__set = setState;
