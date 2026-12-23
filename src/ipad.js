// HorasanEv panel for old iPads in Safari (iOS 12): rooms, media, calendar and the push-to-talk intercom.
// The full panel needs a newer browser. Avoid here: flex gap, pointer events, MediaRecorder, Intl.RelativeTimeFormat.
import { render } from "lit";
import { domainOf, entityName, stateObj } from "./ha.js";
import { TABLET_KEY, defaultConfig, effective, inTimeRange, safetyKind } from "./model.js";
import { applyEntities, Connection } from "./ipad-connection.js";
import { app, call, go, notice, onDraw, update, useConnection, wake } from "./ipad-state.js";
import { beep, pageShown, play, talkEnd, unlockSound } from "./ipad-talk.js";
import { PAGES, page } from "./ipad-views.js";

const CALENDAR_DAYS = 14;
const CALENDAR_MS = 10 * 60 * 1000;

onDraw(() => render(page(), document.getElementById("app")));

// ---------------------------------------------------------------- Home Assistant
const connection = new Connection({
  onStatus(status) { app.status = status; update(); },
  async onReady() {
    const data = await call({ type: "horasanev/get" });
    // A page left open for weeks would otherwise keep running the old version.
    if (app.version && app.version !== data.version) return location.reload();
    app.version = data.version;
    const base = defaultConfig();
    const config = { ...base, ...data.config };
    for (const key of ["settings", "security", "media", "calendar", "doorbell", "climate"]) config[key] = { ...base[key], ...(data.config[key] || {}) };
    app.config = config;
    app.tablets = data.tablets || {};
    app.timers = data.timers || {};
    const tablet = await call({
      type: "horasanev/tablet/register",
      tablet_id: localStorage.getItem(TABLET_KEY),
      info: { ua: navigator.userAgent.slice(0, 120), width: window.innerWidth, height: window.innerHeight },
    });
    setTablet(tablet);
    localStorage.setItem(TABLET_KEY, tablet.id);
    if (/^Tablet \d+$/.test(tablet.name) && /iPad/.test(navigator.userAgent)) {
      call({ type: "horasanev/tablet/save", tablet_id: tablet.id, data: { name: "Eski iPad" } }).catch(() => {});
    }
    await call({ type: "horasanev/subscribe", tablet_id: tablet.id }, onPush);
    const ha = await call({ type: "get_config" });
    app.externalUrl = ha.external_url;
    app.hass = { config: ha, states: {}, hassUrl: (path) => path };
    app.forecast = [];
    await watchEntities();
    loadCalendar();
    update();
  },
});
useConnection(connection);

function setTablet(tablet) {
  app.tablet = tablet;
  app.eff = effective(app.config, tablet);
}

function wantedEntities() {
  const c = app.config;
  const ids = ["sun.sun", c.settings.weather_entity, c.doorbell.trigger]
    .concat(c.security.entities, c.security.cameras, c.security.locks, c.media.players, c.climate.entities, c.calendar.calendars, c.calendar.todos, app.eff.wake_sensors);
  for (const r of c.rooms) ids.push(r.temp_sensor, r.humidity_sensor, r.motion_sensor, ...(r.entities || []));
  return Array.from(new Set(ids.filter(Boolean)));
}

async function watchEntities() {
  let first = true;
  await call({ type: "subscribe_entities", entity_ids: wantedEntities() }, (event) => {
    const before = app.hass.states;
    app.hass = { ...app.hass, states: applyEntities(before, event) };
    if (first) watchForecast();
    first = false;
    for (const id of Object.keys(event.c || {})) onChange(id, before[id], app.hass.states[id]);
    update();
  });
}

function onChange(id, old, st) {
  if (!old || !st || old.state === st.state) return;
  const on = st.state === "on" && old.state !== "on";
  if (on && safetyKind(app.hass, id)) {
    const title = { smoke: "DUMAN ALGILANDI", gas: "GAZ KAÇAĞI", carbon_monoxide: "KARBONMONOKSİT", moisture: "SU KAÇAĞI", safety: "TEHLİKE" }[safetyKind(app.hass, id)];
    announce({ title, text: entityName(app.hass, id), critical: true }, 8);
  }
  const bell = app.config.doorbell;
  if (bell.enabled && bell.trigger === id && app.eff.doorbell_target) {
    const rang = ["event", "sensor"].includes(domainOf(id)) ? !["unavailable", "unknown"].includes(st.state) && old.state !== "unavailable" : on;
    if (rang) announce({ title: "Kapı zili", text: "Kapıda biri var", camera: bell.camera }, 3);
  }
  if (on && app.eff.wake_sensors.includes(id)) wake();
  if (domainOf(id) === "todo") loadTodo(id);
}

function watchForecast() {
  const id = app.config.settings.weather_entity;
  if (!id || !stateObj(app.hass, id)) return;
  call({ type: "weather/subscribe_forecast", forecast_type: "daily", entity_id: id }, (m) => { app.forecast = m.forecast || []; update(); }).catch(() => {});
}

async function loadCalendar() {
  const { calendars, todos } = app.config.calendar;
  todos.forEach(loadTodo);
  if (!calendars.length) return;
  const from = new Date();
  from.setHours(0, 0, 0, 0);
  try {
    const res = await call({
      type: "call_service", domain: "calendar", service: "get_events", return_response: true, target: { entity_id: calendars },
      service_data: { start_date_time: from.toISOString(), end_date_time: new Date(from.getTime() + CALENDAR_DAYS * 86400000).toISOString() },
    });
    const all = [];
    for (const [id, found] of Object.entries(res.response || {})) {
      for (const ev of found.events || []) {
        const allDay = !ev.start.includes("T");
        const time = (t) => new Date(allDay ? `${t}T00:00:00` : t);
        all.push({ calendar: id, summary: ev.summary || "Adsız etkinlik", allDay, start: time(ev.start), end: time(ev.end) });
      }
    }
    app.events = all.sort((a, b) => a.start - b.start);
  } catch (e) { /* the calendar account is away; keep what is shown */ }
  update();
}

async function loadTodo(id) {
  try {
    const res = await call({ type: "todo/item/list", entity_id: id });
    app.todos = { ...app.todos, [id]: res.items || [] };
    update();
  } catch (e) { /* the list is away */ }
}

// ---------------------------------------------------------------- messages to this screen
function announce(incoming, beeps = 1) {
  if (app.incoming && app.incoming.critical && !incoming.critical) return;
  app.incoming = incoming;
  if (incoming.critical || app.config.settings.sound !== false) beep(beeps);
  wake();
}

function onPush(m) {
  switch (m.type) {
    case "talk": onTalk(m); break;
    case "tablets":
      app.tablets = m.tablets;
      if (app.tablet && m.tablets[app.tablet.id]) setTablet(m.tablets[app.tablet.id]);
      if (app.target && !m.tablets[app.target]) app.target = null;
      break;
    case "timers": app.timers = m.timers; break;
    case "timer_finished": announce({ title: "Süre doldu", text: m.timer.name }, 6); break;
    case "config": connection.restart(); break; // reloading would need a new touch before sound works
    case "reload": location.reload(); break;
    case "wake": wake(); break;
    case "navigate": wake(); if (PAGES.some((p) => p.id === m.page)) go(m.page); break;
    case "camera": announce({ title: "Kamera", text: "", camera: m.entity_id }); break;
    case "message": announce({ title: `Mesaj${m.from_tablet || m.from_user ? ` · ${m.from_tablet || m.from_user}` : ""}`, text: m.text }); break;
    case "alert": announce({ title: m.title, text: m.message }); break;
    case "identify": notice(app.tablet.name); wake(); break;
    default: break;
  }
  update();
}

function onTalk(m) {
  if (app.tablet && m.sender === app.tablet.id) return;
  const quiet = app.eff.dnd;
  if (quiet && inTimeRange(quiet.start, quiet.end)) return;
  announce({ title: `Sesli mesaj · ${m.from_tablet || m.from_user || ""}`, text: m.duration ? `${Math.round(m.duration)} sn` : "", talk: m });
  if (app.config.settings.sound !== false) setTimeout(() => play(m), 300);
}

// ---------------------------------------------------------------- the screen itself
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "visible") return void talkEnd(false);
  connection.check();
  pageShown();
  wake();
});
document.addEventListener("touchend", unlockSound);
document.addEventListener("mouseup", unlockSound);
// The touch that wakes the screen must not press what lies under it.
const touched = (e) => {
  if (app.asleep) e.preventDefault();
  wake();
};
document.addEventListener("touchstart", touched, { passive: false });
document.addEventListener("mousedown", touched);

let drawnMinute;
setInterval(() => {
  const was = app.asleep;
  if (app.eff && app.talk === "idle") {
    const idle = (Date.now() - app.touched) / 1000;
    const occupied = app.eff.wake_sensors.some((id) => (stateObj(app.hass, id) || {}).state === "on");
    const saver = app.eff.screensaver || {};
    if (occupied || app.incoming || app.confirm) app.touched = Date.now();
    else if (saver.enabled && idle > (saver.timeout || 180)) app.asleep = true;
    if (app.eff.return_home_after && idle > app.eff.return_home_after && app.view.page !== "home") go("home");
  }
  // Drawing is slow on these iPads, so do it only when something on the page moves with time.
  const minute = new Date().getMinutes();
  const picture = new Date().getSeconds() % 10 === 0 && document.querySelector(".camera");
  if (minute !== drawnMinute || was !== app.asleep || picture || Object.values(app.timers).some((t) => t.state === "active")) update();
  drawnMinute = minute;
}, 1000);
setInterval(() => { if (app.status === "online" && app.config) loadCalendar(); }, CALENDAR_MS);
update();
connection.open();
