// Pages of the old-iPad panel.
import { html, nothing, svg } from "lit";
import { cloudImage } from "./clouds.js";
import { dateStr, domainOf, duration, entityName, formatNumber, formatState, isActive, isUnavailable, listName, pictureOf, stateObj, supports, timeStr } from "./ha.js";
import { greeting, houseScene, moonPath, moonPhase, roomGlow, roomLights, runningDevices, skyPosition } from "./home.js";
import { iconFor } from "./icons.js";
import { ICONS } from "./ipad-icons.js";
import { login } from "./ipad-connection.js";
import { app, ask, call, go, notice, service, update } from "./ipad-state.js";
import { play, start, talkEnd, talkStart } from "./ipad-talk.js";
import { MOTION_CLASSES, OPENING_CLASSES, isOptionSwitch, safetyKind } from "./model.js";

export const PAGES = [
  { id: "home", name: "Ev", icon: "mdi:home" },
  { id: "security", name: "Güvenlik", icon: "mdi:shield-home" },
  { id: "media", name: "Medya", icon: "mdi:music" },
  { id: "calendar", name: "Takvim", icon: "mdi:calendar-month" },
  { id: "kitchen", name: "Mutfak", icon: "mdi:timer-sand" },
  { id: "talk", name: "Diafon", icon: "mdi:account-voice" },
];
const HOLD_MS = 2500; // how long a slider keeps its new place while the device catches up
const COLORS = [[255, 180, 107], [255, 255, 255], [255, 60, 60], [255, 150, 0], [60, 220, 90], [40, 150, 255], [170, 80, 255]];
const TIMER_MINUTES = [1, 3, 5, 10, 15, 20, 30, 45];
const SKY = { sunny: "sun", "clear-night": "night", partlycloudy: "cloud", cloudy: "cloud", fog: "fog", rainy: "rain", pouring: "rain", "lightning-rainy": "storm", lightning: "storm", snowy: "snow", "snowy-rainy": "snow", hail: "snow", windy: "wind", "windy-variant": "wind" };
const WEATHER_ICONS = { "clear-night": "mdi:weather-night", partlycloudy: "mdi:weather-partly-cloudy", fog: "mdi:weather-fog", hail: "mdi:weather-hail", lightning: "mdi:weather-lightning", "lightning-rainy": "mdi:weather-lightning-rainy", pouring: "mdi:weather-pouring", rainy: "mdi:weather-rainy", snowy: "mdi:weather-snowy", "snowy-rainy": "mdi:weather-snowy-rainy", sunny: "mdi:weather-sunny", windy: "mdi:weather-windy", "windy-variant": "mdi:weather-windy-variant" };

const icon = (name) => html`<svg class="icon" viewBox="0 0 24 24">${svg`<path d=${ICONS[name] || ICONS["mdi:checkbox-blank-circle-outline"]}></path>`}</svg>`;
const get = (id) => stateObj(app.hass, id);
const known = (ids) => ids.filter(get);
const deviceClass = (id) => get(id).attributes.device_class;
const number = (v) => (v === null || v === undefined || v === "" || isNaN(Number(v)) ? null : Number(v));
const clock = (d) => d.toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" });

/** The device's own icon when this page has a drawing for it, else the usual one for its kind. */
function deviceIcon(st) {
  if (ICONS[st.attributes.icon]) return icon(st.attributes.icon);
  return icon(iconFor({ ...st, attributes: { ...st.attributes, icon: undefined } }));
}

// ---------------------------------------------------------------- controls
function slider(key, value, commit, { min = 0, max = 100, label = "" } = {}) {
  const shown = app.held[key] === undefined ? value : app.held[key];
  const fill = ((shown - min) / (max - min)) * 100;
  return html`<input type="range" aria-label=${label} min=${min} max=${max} .value=${String(shown)} style="background-image:linear-gradient(90deg,#ffc766 ${fill}%,#323b4b ${fill}%)"
    @click=${(e) => e.stopPropagation()}
    @input=${(e) => { app.held[key] = Number(e.target.value); update(); }}
    @change=${(e) => {
      const v = Number(e.target.value);
      app.held[key] = v;
      commit(v);
      setTimeout(() => { if (app.held[key] === v) { delete app.held[key]; update(); } }, HOLD_MS);
    }}>`;
}

const small = (name, label, press, on = false) => html`<button class="round ${on ? "on" : ""}" aria-label=${label} @click=${(e) => { e.stopPropagation(); press(); }}>${icon(name)}</button>`;

function card(id, room, { press, foot, on = isActive(get(id)), text } = {}) {
  const st = get(id);
  const away = st.state === "unavailable";
  return html`<div class="card device ${on ? "lit" : ""} ${away ? "away" : ""} ${press ? "tap" : ""}" @click=${press && !away ? press : null}>
    <div class="line"><span class="badge">${deviceIcon(st)}</span><div class="grow"><b>${entityName(app.hass, id, room)}</b><small>${text || formatState(app.hass, st)}</small></div></div>
    ${foot && !away ? foot : nothing}</div>`;
}

function lightCard(id, room) {
  const { attributes: a, state } = get(id);
  const modes = a.supported_color_modes || [];
  const dims = modes.some((m) => m !== "onoff");
  const colors = modes.some((m) => ["hs", "rgb", "rgbw", "rgbww", "xy"].includes(m));
  const level = state === "on" ? Math.max(1, Math.round(((a.brightness || 0) / 255) * 100)) : 0;
  return card(id, room, {
    press: () => service("homeassistant", "toggle", id),
    foot: dims || colors ? html`
      ${dims ? slider(id, level, (v) => (v ? service("light", "turn_on", id, { brightness_pct: v }) : service("light", "turn_off", id)), { label: "Parlaklık" }) : nothing}
      ${colors ? html`<div class="swatches">${COLORS.map((c) => html`<button aria-label="Renk" style="background:rgb(${c.join(",")})" @click=${(e) => { e.stopPropagation(); service("light", "turn_on", id, { rgb_color: c }); }}></button>`)}</div>` : nothing}` : null,
  });
}

function climateCard(id, room) {
  const { attributes: a, state } = get(id);
  const step = a.target_temp_step || 0.5;
  const target = number(app.held[id] === undefined ? a.temperature : app.held[id]);
  const move = (by) => {
    const v = Math.min(a.max_temp || 35, Math.max(a.min_temp || 5, target + by));
    app.held[id] = v;
    update();
    clearTimeout(climateCard.timer);
    climateCard.timer = setTimeout(() => {
      service("climate", "set_temperature", id, { temperature: v });
      setTimeout(() => { if (app.held[id] === v) { delete app.held[id]; update(); } }, HOLD_MS);
    }, 700);
  };
  return card(id, room, {
    foot: html`${target === null ? nothing : html`<div class="line spread">${small("mdi:minus", "Azalt", () => move(-step))}<span class="value">${formatNumber(target, 1)}°</span>${small("mdi:plus", "Artır", () => move(step))}</div>`}
      <div class="chips">${(a.hvac_modes || []).map((m) => html`<button class=${m === state ? "on" : ""} @click=${() => service("climate", "set_hvac_mode", id, { hvac_mode: m })}>${formatState(null, { entity_id: "x.x", state: m, attributes: {} })}</button>`)}</div>`,
  });
}

function mediaCard(id, room) {
  const st = get(id);
  const a = st.attributes;
  const busy = ["playing", "paused", "buffering"].includes(st.state);
  const act = (name) => () => service("media_player", name, id);
  const picture = busy && pictureOf(app.hass, st);
  const canPower = supports(st, 128 | 256);
  return card(id, room, {
    text: busy ? [a.media_title, a.media_artist].filter(Boolean).join(" · ") || formatState(app.hass, st) : undefined,
    foot: html`<div class="line controls">
        ${picture ? html`<img class="art" src=${picture} alt="">` : nothing}
        ${busy ? html`${small("mdi:skip-previous", "Önceki", act("media_previous_track"))}${small(st.state === "playing" ? "mdi:pause" : "mdi:play", "Oynat ya da duraklat", act("media_play_pause"), true)}${small("mdi:skip-next", "Sonraki", act("media_next_track"))}` : nothing}
        ${canPower ? small("mdi:power", "Aç ya da kapat", act(st.state === "off" || st.state === "standby" ? "turn_on" : "turn_off")) : nothing}</div>
      ${number(a.volume_level) === null ? nothing : slider(id, Math.round(a.volume_level * 100), (v) => service("media_player", "volume_set", id, { volume_level: v / 100 }), { label: "Ses" })}`,
  });
}

function coverCard(id, room) {
  const act = (name) => () => service("cover", name, id);
  return card(id, room, { foot: html`<div class="line controls">${small("mdi:arrow-up", "Aç", act("open_cover"))}${small("mdi:stop", "Durdur", act("stop_cover"))}${small("mdi:arrow-down", "Kapat", act("close_cover"))}</div>` });
}

function vacuumCard(id, room) {
  const act = (name) => () => service("vacuum", name, id);
  return card(id, room, { foot: html`<div class="line controls">${small("mdi:play", "Başlat", act("start"))}${small("mdi:pause", "Duraklat", act("pause"))}${small("mdi:home", "İstasyona dön", act("return_to_base"))}</div>` });
}

function cameraCard(id, room) {
  const src = pictureOf(app.hass, get(id));
  // A new address every ten seconds makes Safari fetch a fresh picture.
  return html`<div class="card camera">${src && !isUnavailable(get(id)) ? html`<img src="${src}${src.includes("?") ? "&" : "?"}t=${Math.floor(Date.now() / 10000)}" alt="">` : html`<p>Kamera ulaşılamıyor</p>`}<b>${entityName(app.hass, id, room)}</b></div>`;
}

function deviceCard(id, room) {
  const domain = domainOf(id);
  switch (domain) {
    case "light": return lightCard(id, room);
    case "climate": return climateCard(id, room);
    case "media_player": return mediaCard(id, room);
    case "cover": return coverCard(id, room);
    case "vacuum": return vacuumCard(id, room);
    case "camera": return cameraCard(id, room);
    // Anyone can reach a wall screen, so it may lock a door but never open it.
    case "lock": return card(id, room, { press: get(id).state === "locked" ? null : () => service("lock", "lock", id) });
    case "scene": case "script": return card(id, room, { press: () => { service(domain, "turn_on", id); notice(`${entityName(app.hass, id)} çalıştı`); }, text: "Çalıştır" });
    case "button": case "input_button": return card(id, room, { press: () => { service(domain, "press", id); notice(`${entityName(app.hass, id)} çalıştı`); }, text: "Bas" });
    case "switch": case "input_boolean": case "fan": case "humidifier": case "siren": return card(id, room, { press: () => service("homeassistant", "toggle", id) });
    default: return nothing;
  }
}

const sensorRow = (id, room) => html`<div class="row ${isActive(get(id)) ? "active" : ""}">${deviceIcon(get(id))}<span class="grow">${entityName(app.hass, id, room)}</span><b>${formatState(app.hass, get(id))}</b></div>`;
const block = (title, items) => (items.length ? html`<h2>${title}</h2><div class="devices">${items}</div>` : nothing);
const list = (title, ids, room) => (ids.length ? html`<h2>${title}</h2><div class="card rows">${ids.map((id) => sensorRow(id, room))}</div>` : nothing);

// ---------------------------------------------------------------- home
const rooms = () => {
  const only = app.eff.rooms_filter;
  return app.config.rooms.filter((r) => !only || only.includes(r.id));
};
const lightsOf = (room) => roomLights(app.hass, room);
const isOn = (id) => get(id).state === "on";

function skyCard() {
  const id = app.config.settings.weather_entity;
  const w = id && get(id);
  const sky = skyPosition(app.hass);
  let kind = (w && SKY[w.state]) || (w ? "cloud" : "sun");
  if (kind === "sun" && !sky.day) kind = "night";
  if (kind === "night" && sky.day) kind = "sun";
  const covered = ["rain", "storm", "snow", "fog"].includes(kind) || (w && w.state === "cloudy");
  const broken = kind === "wind" || (w && w.state === "partlycloudy");
  const clouds = broken ? cloudImage("cumulus", sky.day ? "day" : "night", update) : covered ? cloudImage("overcast", kind === "storm" ? "storm" : sky.day ? "grey" : "greynight", update) : "";
  const today = app.forecast[0];
  return html`<section class="sky ${sky.day ? "day" : "dark"} ${sky.dusk ? "dusk" : ""} ${kind}">
    <div class="orb ${sky.day ? "sun" : "moon"} ${covered ? "dim" : ""}" style="left:${46 + sky.p * 42}%;top:${62 - Math.sin(sky.p * Math.PI) * 46}%">
      ${sky.day ? nothing : html`<svg viewBox="-22 -22 44 44"><circle r="20" class="moon-dark"></circle><path d=${moonPath(moonPhase())}></path></svg>`}</div>
    ${!sky.day && !covered ? Array.from({ length: 26 }, (_, i) => html`<i class="star" style="left:${(i * 61.8) % 100}%;top:${(i * 37.7) % 74}%;width:${1 + (i % 3)}px;height:${1 + (i % 3)}px"></i>`) : nothing}
    ${clouds ? html`<div class="clouds" style="background-image:url(${clouds})"></div>` : nothing}
    ${houseScene(app, rooms())}
    <div class="sky-top"><div><div class="clock">${timeStr()}</div><div class="date">${dateStr()}</div></div>
      ${w && number(w.attributes.temperature) !== null ? html`<div class="now"><b>${formatNumber(w.attributes.temperature, 0)}°</b>${formatState(app.hass, w)}${today && number(today.templow) !== null ? html`<br>${formatNumber(today.temperature, 0)}° / ${formatNumber(today.templow, 0)}°` : nothing}</div>` : nothing}</div>
    <div class="sky-foot">${app.forecast.slice(1, 5).map((f) => html`<div><small>${new Date(f.datetime).toLocaleDateString("tr-TR", { weekday: "short" })}</small>${icon(WEATHER_ICONS[f.condition] || "mdi:weather-cloudy")}<b>${formatNumber(f.temperature, 0)}°</b></div>`)}
      <div><small>${sky.day ? "Batış" : "Doğuş"}</small>${icon(sky.day ? "mdi:weather-sunset-down" : "mdi:weather-sunset-up")}<b>${clock(new Date(sky.day ? sky.set : sky.rise))}</b></div></div>
  </section>`;
}

function roomCard(room) {
  const lights = lightsOf(room);
  const on = lights.filter(isOn);
  const ids = known(room.entities).filter((id) => !(room.hidden || []).includes(id));
  const running = runningDevices(app.hass, ids).filter((id) => !lights.includes(id));
  const open = ids.filter((id) => domainOf(id) === "binary_sensor" && OPENING_CLASSES.has(deviceClass(id)) && isOn(id)).length;
  const temp = room.temp_sensor && get(room.temp_sensor);
  const degrees = temp ? number(domainOf(room.temp_sensor) === "climate" ? temp.attributes.current_temperature : temp.state) : null;
  const humidity = room.humidity_sensor && get(room.humidity_sensor) ? number(get(room.humidity_sensor).state) : null;
  const press = (state) => (e) => { e.stopPropagation(); service("homeassistant", state ? "turn_on" : "turn_off", lights); };
  return html`<div class="card room tap ${on.length ? "lit" : ""}" style=${on.length ? `border-color:${roomGlow(app.hass, on)}` : ""} @click=${() => go("room", room.id)}>
    <div class="line"><span class="badge" style=${on.length ? `background:${roomGlow(app.hass, on)}` : ""}>${icon(ICONS[room.icon] ? room.icon : "mdi:home-outline")}</span>
      <div class="grow"><b>${room.name}</b><small>${on.length ? `${on.length} ışık açık` : running.length ? `${running.length} cihaz açık` : lights.length ? "Işıklar kapalı" : "Açık cihaz yok"}</small></div>
      ${degrees === null ? nothing : html`<span class="temp">${formatNumber(degrees, 1)}°</span>`}</div>
    ${lights.length ? html`<div class="pair"><button @click=${press(true)}>${icon("mdi:lightbulb-on")}Aç</button><button @click=${press(false)}>${icon("mdi:lightbulb-off-outline")}Kapat</button></div>`
      : html`<div class="line meta">${humidity === null ? nothing : html`${icon("mdi:water-percent")}<span>%${formatNumber(humidity, 0)}</span>`}${open ? html`${icon("mdi:door-open")}<span class="warn">${open} açık</span>` : nothing}</div>`}
  </div>`;
}

function playingStrip(id) {
  const { attributes: a, state } = get(id);
  const act = (name) => () => service("media_player", name, id);
  return html`<div class="card line playing tap" @click=${() => go("media")}>${icon("mdi:music")}<div class="grow"><b>${a.media_title || entityName(app.hass, id)}</b><small>${[a.media_artist, entityName(app.hass, id)].filter(Boolean).join(" · ")}</small></div>
    ${small("mdi:pause", "Duraklat", act("media_play_pause"), state === "playing")}${small("mdi:skip-next", "Sonraki", act("media_next_track"))}</div>`;
}

function homePage() {
  const on = Array.from(new Set(rooms().reduce((all, r) => all.concat(lightsOf(r)), []))).filter(isOn);
  const next = app.events.find((ev) => ev.end > new Date());
  const scenes = app.config.home && app.config.home.show_scenes !== false ? known(app.config.home.favorites || []) : [];
  const playing = known(app.config.media.players).filter((id) => get(id).state === "playing");
  return html`<div class="hero">${skyCard()}<section class="card intercom">${talkArea()}</section></div>
    <div class="line bar"><h2 class="grow">${greeting()}</h2>
      ${next ? html`<button @click=${() => go("calendar")}>${icon("mdi:calendar")}<span class="cut">${dayName(next.start)}${next.allDay ? "" : ` ${clock(next.start)}`} · ${next.summary}</span></button>` : nothing}
      ${on.length ? html`<button @click=${() => ask(`${on.length} ışık kapatılsın mı?`, () => service("homeassistant", "turn_off", on))}>${icon("mdi:lightbulb-off-outline")}${on.length} ışığı kapat</button>` : nothing}</div>
    ${playing.slice(0, 2).map(playingStrip)}
    ${scenes.length ? html`<div class="chips">${scenes.map((id) => html`<button @click=${() => service(domainOf(id) === "script" ? "script" : "homeassistant", domainOf(id) === "script" || domainOf(id) === "scene" ? "turn_on" : "toggle", id)}>${entityName(app.hass, id)}</button>`)}</div>` : nothing}
    <div class="rooms">${rooms().map(roomCard)}</div>`;
}

// ---------------------------------------------------------------- other pages
function roomPage(id) {
  const room = app.config.rooms.find((r) => r.id === id);
  if (!room) return html`<h1>Oda bulunamadı</h1>`;
  const ids = known(room.entities).filter((e) => !(room.hidden || []).includes(e) && !isOptionSwitch(e) && deviceClass(e) !== "timestamp");
  const lights = roomLights(app.hass, room, true);
  const mirrored = new Set(lights.map((e) => e.split(".")[1]));
  const rest = ids.filter((e) => !lights.includes(e) && !(domainOf(e) === "switch" && mirrored.has(e.split(".")[1].replace(/_switch$/, ""))));
  const sensors = rest.filter((e) => ["sensor", "binary_sensor"].includes(domainOf(e)));
  const devices = rest.filter((e) => !sensors.includes(e)).map((e) => deviceCard(e, room.name)).filter((c) => c !== nothing);
  const press = (on) => () => service("homeassistant", on ? "turn_on" : "turn_off", lightsOf(room));
  return html`<div class="line bar"><button @click=${() => go("home")}>${icon("mdi:chevron-left")}Ev</button><h1 class="grow">${room.name}</h1>
      ${lights.length ? html`<button @click=${press(true)}>${icon("mdi:lightbulb-on")}Aç</button><button @click=${press(false)}>${icon("mdi:lightbulb-off-outline")}Kapat</button>` : nothing}</div>
    ${block("Işıklar", lights.map((e) => deviceCard(e, room.name)))}${block("Cihazlar", devices)}${list("Sensörler", sensors, room.name)}`;
}

function securityPage() {
  const { entities, cameras, locks } = app.config.security;
  const ids = known(entities);
  const safety = ids.filter((id) => safetyKind(app.hass, id));
  const openings = ids.filter((id) => !safety.includes(id) && OPENING_CLASSES.has(deviceClass(id)));
  const motion = ids.filter((id) => !safety.includes(id) && MOTION_CLASSES.has(deviceClass(id)));
  const open = openings.filter(isOn).length;
  return html`<h1>Güvenlik</h1><div class="card line"><span class="badge">${icon(open ? "mdi:door-open" : "mdi:shield-check")}</span><b class=${open ? "warn" : ""}>${open ? `${open} kapı ya da pencere açık` : "Açık kapı ya da pencere yok"}</b></div>
    ${block("Kameralar", known(cameras).map((id) => cameraCard(id)))}${block("Kilitler", known(locks).map((id) => deviceCard(id)))}
    ${list("Duman, gaz, su kaçağı", safety)}${list("Kapı ve pencereler", openings)}${list("Hareket", motion)}`;
}

function mediaPage() {
  const players = known(app.config.media.players);
  const reachable = players.filter((id) => get(id).state !== "unavailable");
  const away = players.length - reachable.length;
  return html`<h1>Medya</h1>${reachable.length ? html`<div class="devices">${reachable.map((id) => mediaCard(id))}</div>` : html`<p class="empty">Şu an ulaşılabilen TV ya da hoparlör yok.</p>`}
    ${away && reachable.length ? html`<p class="empty">${away} cihaz kapalı ya da ulaşılamıyor.</p>` : nothing}`;
}

function dayName(d) {
  const day = new Date();
  if (d <= day || d.toDateString() === day.toDateString()) return "Bugün";
  day.setDate(day.getDate() + 1);
  return d.toDateString() === day.toDateString() ? "Yarın" : d.toLocaleDateString("tr-TR", { weekday: "short", day: "numeric", month: "short" });
}

function calendarPage() {
  const { calendars, todos } = app.config.calendar;
  const coming = app.events.filter((ev) => ev.end > new Date());
  return html`<h1>Takvim</h1><div class="columns"><div class="card rows"><h2>Yaklaşan 14 gün</h2>
      ${coming.length ? coming.map((ev) => html`<div class="row"><div class="when"><b>${dayName(ev.start)}</b><small>${ev.allDay ? "Tüm gün" : clock(ev.start)}</small></div><div class="grow"><b>${ev.summary}</b><small>${get(ev.calendar) ? listName(app.hass, ev.calendar) : ""}</small></div></div>`)
        : html`<p>${calendars.length ? "Etkinlik yok" : "Takvim seçilmedi"}</p>`}</div>
    ${known(todos).map((id) => html`<div class="card rows"><h2>${listName(app.hass, id)}</h2>
      <form class="line" @submit=${(e) => {
        e.preventDefault();
        const field = e.target.querySelector("input");
        const item = field.value.trim();
        if (item) service("todo", "add_item", id, { item });
        field.value = "";
        field.blur();
      }}><input class="grow" type="text" placeholder="Yeni madde" aria-label="Yeni madde"><button aria-label="Ekle">${icon("mdi:plus")}</button></form>
      ${(app.todos[id] || []).filter((i) => i.status !== "completed").map((i) => html`<button class="row todo" @click=${() => { service("todo", "update_item", id, { item: i.uid, status: "completed" }); app.todos = { ...app.todos, [id]: app.todos[id].filter((x) => x !== i) }; update(); }}>${icon("mdi:checkbox-blank-circle-outline")}<span class="grow">${i.summary}</span></button>`)}
      ${(app.todos[id] || []).some((i) => i.status !== "completed") ? nothing : html`<p>Liste boş</p>`}</div>`)}</div>`;
}

function kitchenPage() {
  const act = (t, action, seconds) => call({ type: "horasanev/timer", timer_id: t.id, action, ...(seconds ? { duration: seconds } : {}) }).catch((e) => notice(`Olmadı: ${(e && e.message) || ""}`));
  return html`<h1>Mutfak zamanlayıcısı</h1><div class="devices">${Object.values(app.timers).map((t) => html`<div class="card timer ${t.state === "active" ? "lit" : ""}"><b>${t.name}</b>
    ${t.state === "idle" ? html`<div class="chips">${TIMER_MINUTES.map((m) => html`<button @click=${() => act(t, "start", m * 60)}>${m} dk</button>`)}</div>`
      : html`<div class="value">${duration(Math.max(0, t.state === "active" ? (new Date(t.end) - Date.now()) / 1000 : t.remaining))}</div>
        <div class="line controls">${t.state === "active" ? small("mdi:pause", "Duraklat", () => act(t, "pause")) : small("mdi:play", "Devam et", () => act(t, "resume"), true)}<button @click=${() => act(t, "add", 60)}>+1 dk</button>${small("mdi:close", "İptal", () => act(t, "cancel"))}</div>`}</div>`)}</div>`;
}

// ---------------------------------------------------------------- intercom
const targetName = () => (app.target && app.tablets[app.target] ? app.tablets[app.target].name : "Herkes");

const talkButton = (cls = "") => html`<button class="talk ${app.talk} ${cls}" aria-label="Basılı tut ve konuş" ?disabled=${app.mic !== "on" || app.status !== "online" || app.talk === "sending"}
  @touchstart=${talkStart} @touchend=${(e) => { e.preventDefault(); talkEnd(); }} @touchcancel=${() => talkEnd(false)}
  @mousedown=${talkStart} @mouseup=${() => talkEnd()} @mouseleave=${() => talkEnd()} @contextmenu=${(e) => e.preventDefault()}>${icon("mdi:microphone")}</button>`;

function talkArea(full = false) {
  if (!app.started) return html`<button class="primary big" @click=${start}>${icon("mdi:microphone")}Diafonu aç</button><small>Konuşmak için mikrofona izin ver. Ses yalnız düğmeyi tutarken kaydedilir.</small>`;
  if (app.mic === "insecure") {
    const url = app.externalUrl && app.externalUrl.startsWith("https:") ? app.externalUrl.replace(/\/$/, "") + location.pathname : null;
    return html`<p class="warn">Mikrofon yalnız güvenli adreste çalışır. Gelen sesleri duyarsın, konuşamazsın.</p>${url ? html`<a class="button primary" href=${url}>Güvenli adresi aç</a>` : nothing}`;
  }
  if (app.mic === "denied") return html`<p class="warn">Mikrofon izni yok. Ayarlar › Safari › Mikrofon'dan izin ver.</p><button class="primary" @click=${start}>Tekrar dene</button>`;
  return html`${talkButton()}<p>${app.talk === "recording" ? "Konuş, bırakınca gider" : app.talk === "sending" ? "Gönderiliyor…" : app.mic === "on" ? "Basılı tut, konuş" : "Mikrofon açılıyor…"}</p>
    ${full ? nothing : html`<button class="cut" @click=${() => go("talk")}>${icon("mdi:account-voice")}${targetName()}</button>`}`;
}

function talkPage() {
  const others = Object.values(app.tablets).filter((t) => !app.tablet || t.id !== app.tablet.id);
  const choice = (id, name) => html`<button class=${app.target === id ? "on" : ""} @click=${() => { app.target = id; update(); }}>${name}</button>`;
  return html`<h1>Diafon</h1><div class="columns"><div class="card intercom tall">${talkArea(true)}</div>
    <div class="card"><h2>Kime gitsin?</h2><div class="chips">${choice(null, "Herkes")}${others.map((t) => choice(t.id, t.name))}</div></div></div>`;
}

// ---------------------------------------------------------------- frame
function currentPage() {
  const { page: name, id } = app.view;
  return { home: homePage, room: () => roomPage(id), security: securityPage, media: mediaPage, calendar: calendarPage, kitchen: kitchenPage, talk: talkPage }[name]();
}

function incomingCard() {
  const m = app.incoming;
  const close = () => { app.incoming = null; update(); };
  return html`<div class="incoming card ${m.critical ? "critical" : ""}">${m.camera && get(m.camera) ? cameraCard(m.camera) : nothing}<div class="line">${icon(m.critical ? "mdi:alert" : m.talk ? "mdi:account-voice" : "mdi:bell-ring")}<div class="grow"><b>${m.title}</b><small>${m.text}</small></div>
    ${m.talk ? html`<button class=${app.pending ? "primary" : ""} @click=${() => play(m.talk)}>${icon("mdi:play")}Dinle</button>` : nothing}
    ${m.talk && m.talk.sender && app.tablets[m.talk.sender] ? html`<button @click=${() => { app.target = m.talk.sender; close(); go("talk"); }}>Cevapla</button>` : nothing}
    <button @click=${close}>Tamam</button></div></div>`;
}

function sleepScreen() {
  const now = new Date();
  const black = app.eff.screensaver && app.eff.screensaver.style === "black";
  // The clock wanders a little so it does not burn into the screen.
  return html`<div class="sleep">${black ? nothing : html`<div style="-webkit-transform:translate(${((now.getMinutes() * 37) % 120) - 60}px,${((now.getMinutes() * 53) % 160) - 80}px)"><div class="clock">${timeStr(now)}</div><div class="date">${dateStr(now)}</div></div>`}</div>`;
}

export function page() {
  if (app.status === "login") return html`<div class="full"><h1>HorasanEv</h1><button class="primary big" @click=${login}>Home Assistant'a giriş yap</button></div>`;
  if (!app.config || !app.eff) return html`<div class="full"><h1>HorasanEv</h1><p>Bağlanıyor…</p></div>`;
  const showTalk = app.started && app.mic === "on" && !["home", "talk"].includes(app.view.page);
  return html`<nav>${PAGES.map((p) => html`<button class=${app.view.page === p.id || (p.id === "home" && app.view.page === "room") ? "here" : ""} @click=${() => go(p.id)}>${icon(p.icon)}${p.name}</button>`)}<span class="grow"></span>${showTalk ? talkButton("mini") : nothing}</nav>
    <main>${currentPage()}</main>
    ${app.status === "online" ? nothing : html`<div class="notice">Bağlanıyor…</div>`}
    ${app.notice ? html`<div class="notice">${app.notice}</div>` : nothing}
    ${app.confirm ? html`<div class="full"><h1>${app.confirm.text}</h1><div class="line"><button class="big" @click=${() => { app.confirm = null; update(); }}>Vazgeç</button><button class="primary big" @click=${() => { const { run } = app.confirm; app.confirm = null; run(); update(); }}>Evet</button></div></div>` : nothing}
    ${app.asleep ? sleepScreen() : nothing}
    ${app.incoming ? incomingCard() : nothing}`;
}
