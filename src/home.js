// Home page: living sky with clock and forecast, today card, now playing, room cards.
import { cloudImage } from "./clouds.js";
import { html, svg, nothing } from "lit";
import { callService, domainOf, duration, entityName, formatNumber, formatState, isActive, isUnavailable, pictureOf, stateObj } from "./ha.js";
import { OPENING_CLASSES, safetyKind } from "./model.js";
import { iconFor } from "./icons.js";

// ---------------------------------------------------------------- room lights
const LAMP_NAME = /lamba|ışık|ışığ|avize|aplik|spot|\blamp\b/i;

/** Lights of a room, plus switches that are named like a lamp. A switch that mirrors a light is skipped. */
export function roomLights(hass, room, withUnavailable = false) {
  const ids = room.entities.filter((e) => !(room.hidden || []).includes(e) && stateObj(hass, e) && (withUnavailable || stateObj(hass, e).state !== "unavailable"));
  const lights = ids.filter((e) => domainOf(e) === "light");
  const mirrored = new Set(lights.map((e) => e.split(".")[1]));
  const lamps = ids.filter((e) => domainOf(e) === "switch" && LAMP_NAME.test(entityName(hass, e)) && !mirrored.has(e.split(".")[1].replace(/_switch$/, "")));
  return [...lights, ...lamps];
}

export function setLights(app, ids, on) {
  if (!ids.length) return;
  if (navigator.vibrate) navigator.vibrate(15);
  Promise.resolve(callService(app.hass, "homeassistant", on ? "turn_on" : "turn_off", {}, { entity_id: ids }))
    .catch((e) => app.toast((e && e.message) || "Işıklara ulaşılamadı"));
}

/** Two buttons that switch every light of a room, without opening the room. */
export function lightButtons(app, room) {
  const ids = roomLights(app.hass, room);
  if (!ids.length) return nothing;
  const states = ids.map((e) => stateObj(app.hass, e).state);
  const press = (on) => (e) => {
    e.stopPropagation();
    setLights(app, ids, on);
  };
  return html`<div class="room-lights">
    <button ?disabled=${states.every((s) => s === "on")} aria-label=${`${room.name}: bütün ışıkları aç`} @click=${press(true)}><ha-icon icon="mdi:lightbulb-on"></ha-icon>Aç</button>
    <button ?disabled=${states.every((s) => s === "off")} aria-label=${`${room.name}: bütün ışıkları kapat`} @click=${press(false)}><ha-icon icon="mdi:lightbulb-off-outline"></ha-icon>Kapat</button>
  </div>`;
}

// Devices worth showing as "running". Camera and purifier option switches are always on, so they do not count.
export function runningDevices(hass, ids) {
  return ids.filter((e) => {
    const st = stateObj(hass, e);
    if (!st || isUnavailable(st)) return false;
    const d = domainOf(e);
    if (d === "media_player") return ["playing", "on", "buffering"].includes(st.state);
    if (["fan", "climate", "vacuum", "humidifier"].includes(d)) return isActive(st) || (d === "humidifier" && st.state === "on");
    if (d === "switch") return st.state === "on" && !/chuangmi|camera|kamera/i.test(e) && (!/_p_\d+_\d+$/.test(e) || /_on_p_/.test(e));
    return false;
  });
}

export function roomGlow(hass, on) {
  const colored = on.map((e) => stateObj(hass, e).attributes.rgb_color).find((c) => c && Math.max(...c) - Math.min(...c) > 40);
  return colored ? `rgb(${colored.join(",")})` : "#ffc766";
}

function roomTile(app, room, index, total, span) {
  const { hass } = app;
  const ids = room.entities.filter((e) => !room.hidden.includes(e));
  const lights = roomLights(hass, room);
  const on = lights.filter((e) => stateObj(hass, e).state === "on");
  const running = runningDevices(hass, ids).filter((e) => !lights.includes(e) && !(domainOf(e) === "switch" && LAMP_NAME.test(entityName(hass, e))));
  const open = ids.filter((e) => {
    const s = stateObj(hass, e);
    return s && domainOf(e) === "binary_sensor" && OPENING_CLASSES.has(s.attributes.device_class) && s.state === "on";
  }).length;
  const temp = room.temp_sensor && stateObj(hass, room.temp_sensor);
  const tempVal = temp ? (domainOf(temp.entity_id) === "climate" ? temp.attributes.current_temperature : temp.state) : null;
  const hum = room.humidity_sensor && stateObj(hass, room.humidity_sensor);
  const motion = room.motion_sensor && stateObj(hass, room.motion_sensor);
  const alarm = ids.some((e) => safetyKind(hass, e) && stateObj(hass, e) && stateObj(hass, e).state === "on");
  const showHum = hum && hum.state !== "" && !isNaN(Number(hum.state));
  const moving = motion && motion.state === "on";
  const status = on.length ? `${on.length} ışık açık` : running.length ? `${running.length} cihaz açık` : lights.length ? "Işıklar kapalı" : "Açık cihaz yok";
  const stop = (e) => e.stopPropagation();
  return html`<div class="room-tile ${on.length ? "lit" : running.length ? "busy" : ""} ${alarm ? "alert" : ""}" style="--glow:${roomGlow(hass, on)};--i:${index}${span > 1 ? `;grid-column:span ${span}` : ""}" @click=${() => !app.editing && app.go("room", room.id)}>
    <div class="room-head">
      <span class="room-icon"><ha-icon icon=${room.icon}></ha-icon></span>
      <div class="room-text"><div class="room-name ellipsis">${room.name}</div><div class="room-status ellipsis">${status}</div></div>
      ${!app.editing && tempVal !== null && tempVal !== undefined && tempVal !== "" && !isNaN(Number(tempVal)) ? html`<span class="room-temp">${formatNumber(tempVal, 1)}°</span>` : nothing}
    </div>
    ${app.editing ? html`<div class="room-lights" @click=${stop}>
      <button ?disabled=${index === 0} aria-label="Öne al" @click=${() => app.moveRoom(room.id, -1)}><ha-icon icon="mdi:chevron-left"></ha-icon></button>
      <button ?disabled=${index === total - 1} aria-label="Arkaya al" @click=${() => app.moveRoom(room.id, 1)}><ha-icon icon="mdi:chevron-right"></ha-icon></button>
      <button aria-label="Odayı düzenle" @click=${() => app.openDialog({ type: "edit-room", roomId: room.id })}><ha-icon icon="mdi:pencil"></ha-icon></button>
    </div>` : html`<div class="room-foot">
      ${running.length || open || moving || showHum || alarm ? html`<div class="room-meta">
        ${running.slice(0, 3).map((e) => html`<span class="run" title=${entityName(hass, e)}><ha-icon icon=${iconFor(stateObj(hass, e))}></ha-icon></span>`)}
        ${open ? html`<span class="warn"><ha-icon icon="mdi:door-open"></ha-icon>${open}</span>` : nothing}
        ${moving ? html`<span class="run" title="Hareket var"><ha-icon icon="mdi:motion-sensor"></ha-icon></span>` : nothing}
        ${showHum ? html`<span><ha-icon icon="mdi:water-percent"></ha-icon>${formatNumber(hum.state, 0)}</span>` : nothing}
        ${alarm ? html`<span class="bad"><ha-icon icon="mdi:alert"></ha-icon>Uyarı</span>` : nothing}
      </div>` : nothing}
      ${lightButtons(app, room)}
    </div>`}
  </div>`;
}

// ------------------------------------------------------------------------ sky
const HOUR = 3600 * 1000;
const hhmm = (d) => new Date(d).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" });

export function greeting(h = new Date().getHours()) {
  return h >= 5 && h < 12 ? "Günaydın" : h >= 12 && h < 18 ? "İyi günler" : h >= 18 && h < 23 ? "İyi akşamlar" : "İyi geceler";
}

/** Sun times of today and how far the sun (or moon) is along its arc, 0 to 1. */
export function skyPosition(hass, now = Date.now()) {
  const sun = stateObj(hass, "sun.sun");
  let rise, set;
  if (sun && sun.attributes.next_rising && sun.attributes.next_setting) {
    rise = new Date(sun.attributes.next_rising).getTime();
    set = new Date(sun.attributes.next_setting).getTime();
  } else {
    rise = new Date(now).setHours(7, 0, 0, 0);
    set = new Date(now).setHours(19, 0, 0, 0);
    if (rise <= now) rise += 24 * HOUR;
    if (set <= now) set += 24 * HOUR;
  }
  const day = set < rise;
  const from = day ? rise - 24 * HOUR : set - 24 * HOUR;
  const to = day ? set : rise;
  const p = Math.max(0, Math.min(1, (now - from) / (to - from)));
  const edge = Math.min(now - from, to - now);
  return { rise, set, day, p, dusk: edge < HOUR };
}

/** Moon age as a fraction of the cycle: 0 new, 0.5 full. */
export const moonPhase = (now = Date.now()) => (((now - Date.UTC(2000, 0, 6, 18, 14)) / 86400000 / 29.530588853) % 1 + 1) % 1;

export function moonPath(phase) {
  const r = 20;
  const k = Math.cos(phase * 2 * Math.PI) * r;
  const waxing = phase < 0.5;
  // Lit limb plus the terminator, drawn as two half ellipses.
  return `M0,${-r} A${r},${r} 0 0 ${waxing ? 1 : 0} 0,${r} A${Math.abs(k)},${r} 0 0 ${(k > 0) === waxing ? 0 : 1} 0,${-r} Z`;
}

/** Falling rain or snow, stars and clouds. Shared by the sky card and the page background. */
export function skyEffects(app, wx, { count = 40 } = {}) {
  const kind = wx.replace("wx-", "");
  const n = (len, fn) => Array.from({ length: len }, (_, i) => fn(i));
  const { hass } = app;
  const w = stateObj(hass, app.config.settings.weather_entity);
  const { day } = skyPosition(hass);
  const partly = kind === "wind" || (kind === "cloud" && w && w.state === "partlycloudy");
  const wet = ["rain", "storm", "snow"].includes(kind);
  const layer = (shape, light, cls) => {
    const url = cloudImage(shape, light, () => app.requestUpdate());
    return url ? html`<b class="clouds ${cls}" style="background-image:url(${url})"></b>` : nothing;
  };
  const grey = kind === "storm" ? "storm" : day ? "grey" : "greynight";
  return html`
    ${kind === "night" || (partly && !day) ? n(count, (i) => html`<b class="star" style="left:${(i * 61.8) % 100}%;top:${(i * 37.7) % 78}%;animation-delay:${(i % 9) * -0.6}s;--s:${1 + (i % 3)}px"></b>`) : nothing}
    ${partly ? html`${layer("cumulus", day ? "day" : "night", "far")}${layer("cumulus", day ? "day" : "night", "near")}`
      : wet || kind === "cloud" || kind === "fog" ? html`${layer("overcast", grey, "far")}${layer("overcast", grey, "near")}` : nothing}
    ${wet ? n(count, (i) => html`<i style="left:${(i * 37) % 100}%;animation-delay:${(i % 10) * -0.23}s;animation-duration:${kind === "snow" ? 6 + (i % 5) : 0.8 + (i % 5) * 0.15}s"></i>`) : nothing}
  `;
}

// A small house whose windows light up with the real rooms.
export function houseScene(app, rooms) {
  const lit = rooms.slice(0, 6).map((r) => {
    const on = roomLights(app.hass, r).filter((e) => stateObj(app.hass, e).state === "on");
    return on.length ? roomGlow(app.hass, on) : null;
  });
  return html`<svg class="sky-house" viewBox="0 0 220 130" aria-hidden="true">
    <path class="hill" d="M0,130 V108 Q60,84 120,102 T220,96 V130 Z"></path>
    <path class="wall" d="M52,112 V58 L108,22 L164,58 V112 Z"></path>
    <path class="roof" d="M42,64 L108,20 L174,64" fill="none"></path>
    <rect class="wall" x="138" y="22" width="12" height="26"></rect>
    ${lit.map((c, i) => svg`<rect class="win ${c ? "lit" : ""}" style=${c ? `fill:${c}` : ""} x=${64 + (i % 3) * 34} y=${60 + Math.floor(i / 3) * 27} width="20" height="16" rx="2"></rect>`)}
  </svg>`;
}

function skyCard(app, rooms) {
  const { hass } = app;
  const id = app.config.settings.weather_entity;
  const w = id && stateObj(hass, id);
  const sky = skyPosition(hass);
  let wx = w && !isUnavailable(w) ? app.weatherKind(w) : "wx-sun";
  if (wx === "wx-sun" && !sky.day) wx = "wx-night";
  if (wx === "wx-night" && sky.day) wx = "wx-sun";
  const x = 46 + sky.p * 42; // right of the clock
  const y = 62 - Math.sin(sky.p * Math.PI) * 46;
  const hours = ((app.forecast && app.forecast.hourly) || []).filter((f) => new Date(f.datetime).getTime() > Date.now()).slice(0, 6);
  const today = app.forecast && app.forecast.daily && app.forecast.daily[0];
  const covered = ["wx-rain", "wx-storm", "wx-snow", "wx-fog"].includes(wx) || (w && w.state === "cloudy");
  const [hh, mm] = app.clock.split(":");
  return html`<section class="sky ${sky.day ? "day" : "dark"} ${sky.dusk ? "dusk" : ""} ${wx}">
    <div class="sky-fx" aria-hidden="true">
      <div class="orb ${sky.day ? "sun" : "moon"} ${covered ? "dim" : ""}" style="left:${x}%;top:${y}%">
        ${sky.day ? nothing : html`<svg viewBox="-22 -22 44 44"><circle r="20" class="moon-dark"></circle><path d=${moonPath(moonPhase())}></path></svg>`}
      </div>
      ${skyEffects(app, wx, { count: 34 })}
      ${houseScene(app, rooms)}
    </div>
    <div class="sky-main">
      <div>
        <div class="sky-clock">${hh}<span>:</span>${mm}</div>
        <div class="sky-date">${app.dateText}</div>
      </div>
      ${w ? html`<button class="sky-now" @click=${() => app.openMoreInfo(id)}>
        <b>${formatNumber(w.attributes.temperature, 0)}°</b>
        <span>${formatState(hass, w)}${today && today.templow !== undefined && today.templow !== null ? html`<br />${formatNumber(today.temperature, 0)}° / ${formatNumber(today.templow, 0)}°` : nothing}</span>
      </button>` : nothing}
    </div>
    <div class="sky-foot">
      ${hours.map((f) => html`<div class="sky-hour"><small>${hhmm(f.datetime)}</small><ha-icon icon=${app.weatherIcon(f.condition)}></ha-icon><b>${formatNumber(f.temperature, 0)}°</b></div>`)}
      <div class="sky-hour sun-times"><small>${sky.day ? "Batış" : "Doğuş"}</small><ha-icon icon=${sky.day ? "mdi:weather-sunset-down" : "mdi:weather-sunset-up"}></ha-icon><b>${hhmm(sky.day ? sky.set : sky.rise)}</b></div>
    </div>
  </section>`;
}

// ---------------------------------------------------------------------- today
const eventStart = (ev) => new Date(ev.start.dateTime || `${ev.start.date}T00:00:00`);

function todayCard(app) {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const events = app.calendarEvents || [];
  const colors = {};
  events.forEach((ev) => {
    const key = eventStart(ev).toDateString();
    colors[key] = colors[key] || ev._color;
  });
  const week = Array.from({ length: 7 }, (_, i) => new Date(year, month, now.getDate() + i));
  const next = events.filter((ev) => {
    const end = ev.end && (ev.end.dateTime || (ev.end.date && `${ev.end.date}T00:00:00`));
    return (end ? new Date(end) : eventStart(ev)) > now;
  }).slice(0, 3);
  const tomorrow = new Date(year, month, now.getDate() + 1).toDateString();
  const dayName = (d) => (d <= now || d.toDateString() === now.toDateString() ? "Bugün" : d.toDateString() === tomorrow ? "Yarın" : d.toLocaleDateString("tr-TR", { weekday: "short", day: "numeric", month: "short" }));
  const todo = app.config.calendar.todos.filter((t) => stateObj(app.hass, t) && Number(stateObj(app.hass, t).state) > 0).slice(0, 2);
  return html`<section class="today" @click=${() => app.go("calendar")}>
    <div class="week">${week.map((d, i) => html`<span class=${i ? "" : "now"}><small>${d.toLocaleDateString("tr-TR", { weekday: "short" })}</small><b>${d.getDate()}</b><i style=${colors[d.toDateString()] ? `background:${colors[d.toDateString()]}` : ""}></i></span>`)}</div>
    <div class="today-list">
      ${next.length ? next.map((ev) => html`<div class="today-ev" style="border-color:${ev._color}"><b class="ellipsis">${ev.summary}</b><small>${dayName(eventStart(ev))}${ev.start.dateTime ? ` ${hhmm(ev.start.dateTime)}` : ""}</small></div>`)
        : html`<div class="muted">${app.config.calendar.calendars.length ? "Yaklaşan etkinlik yok" : "Takvim seçilmedi"}</div>`}
      ${todo.length ? html`<div class="today-todo">${todo.map((t) => html`<span><ha-icon icon="mdi:format-list-checks"></ha-icon>${entityName(app.hass, t)}: ${stateObj(app.hass, t).state}</span>`)}</div>` : nothing}
    </div>
  </section>`;
}

function nowPlaying(app) {
  const { hass } = app;
  const list = app.config.media.players.filter((p) => stateObj(hass, p) && stateObj(hass, p).state === "playing").slice(0, 2);
  return list.map((p) => {
    const st = stateObj(hass, p);
    const pic = pictureOf(hass, st);
    const act = (service) => (e) => {
      e.stopPropagation();
      callService(hass, "media_player", service, {}, { entity_id: p });
    };
    return html`<div class="playing" @click=${() => app.openMoreInfo(p)}>
      ${pic ? html`<img src=${pic} alt="" />` : html`<span class="playing-icon"><ha-icon icon="mdi:music"></ha-icon></span>`}
      <span class="eq" aria-hidden="true"><i></i><i></i><i></i></span>
      <div class="grow"><b class="ellipsis" style="display:block">${st.attributes.media_title || entityName(hass, p)}</b><small class="muted">${[st.attributes.media_artist, entityName(hass, p)].filter(Boolean).join(" · ")}</small></div>
      <button class="btn icon" aria-label="Duraklat" @click=${act("media_play_pause")}><ha-icon icon="mdi:pause"></ha-icon></button>
      <button class="btn icon" aria-label="Sonraki" @click=${act("media_next_track")}><ha-icon icon="mdi:skip-next"></ha-icon></button>
    </div>`;
  });
}

// ----------------------------------------------------------------------- page
/** The page fills the screen: every block has a small minimum size and grows into the free space. */
export function homeView(app, remaining) {
  const { hass, config } = app;
  const rooms = app.visibleRooms();
  const n = rooms.length;
  const wide = window.innerWidth >= 900 && !app.narrow;
  const cols = !wide ? Math.min(2, n) : n <= 4 ? n : n <= 10 ? Math.ceil(n / 2) : 5;
  const spare = n % cols ? cols - (n % cols) : 0;
  const fav = config.home.show_scenes === false ? [] : (config.home.favorites || []).filter((id) => stateObj(hass, id));
  const on = [...new Set(rooms.flatMap((r) => roomLights(hass, r)))].filter((e) => stateObj(hass, e).state === "on");
  return html`<div class="home">
    ${app.safetyBanner()}
    <div class="hero">${skyCard(app, rooms)}${todayCard(app)}</div>
    <div class="strip">
      ${nowPlaying(app)}
      ${remaining.map((r) => html`<button class="chip on" @click=${() => (r.kitchen ? app.go("kitchen") : app.openMoreInfo(r.id))}><ha-icon icon="mdi:timer-sand"></ha-icon>${r.name} <b>${duration(r.end ? (r.end - Date.now()) / 1000 : r.remaining)}</b></button>`)}
      ${app.renderChips(["lights_on", "playing", "kitchen_timers"])}
      ${fav.map((id) => html`<button class="chip" @click=${() => app.runEntity(id)}><ha-icon icon=${iconFor(stateObj(hass, id))}></ha-icon>${entityName(hass, id)}</button>`)}
    </div>
    <div class="rooms-head"><h2>Odalar</h2>
      ${app.editing ? html`<div class="row"><button class="btn small" @click=${() => app.addRoom()}><ha-icon icon="mdi:plus"></ha-icon>Oda ekle</button>
          <button class="btn small" @click=${() => app.openDialog({ type: "add-entity", target: { kind: "room" } })}><ha-icon icon="mdi:plus-box-multiple"></ha-icon>Cihaz/kart ekle</button></div>`
        : on.length ? html`<button class="btn small" @click=${() => app.confirmAction(`${on.length} ışık kapatılsın mı?`, () => setLights(app, on, false))}><ha-icon icon="mdi:lightbulb-off-outline"></ha-icon>Evdeki ${on.length} ışığı kapat</button>`
        : html`<span class="muted">Bütün ışıklar kapalı</span>`}</div>
    <div class="rooms ${app.eff.large_cards ? "large" : ""}" style="grid-template-columns:repeat(${cols || 1},minmax(0,1fr))">
      ${rooms.map((r, i) => roomTile(app, r, i, n, i === n - 1 ? 1 + spare : 1))}
    </div>
  </div>`;
}
