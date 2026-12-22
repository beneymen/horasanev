// HorasanEv for old iPads in Safari (iOS 12): push-to-talk intercom, clock, weather and room lights.
// The full panel needs a newer browser. Avoid here: flex gap, pointer events, MediaRecorder.
import { html, nothing, render, svg } from "lit";
import {
  mdiAccountVoice, mdiBedOutline, mdiHomeOutline, mdiLightbulbOffOutline, mdiLightbulbOn, mdiMicrophone, mdiPlay, mdiShapeOutline, mdiSilverwareForkKnife, mdiSofaOutline,
} from "@mdi/js";
import { dateStr, domainOf, entityName, formatNumber, stateObj, timeStr } from "./ha.js";
import { roomLights } from "./home.js";
import { TABLET_KEY, inTimeRange } from "./model.js";
import { applyEntities, Connection, login } from "./ipad-connection.js";
import { encodeWav, toBase64 } from "./wav.js";

const MAX_SECONDS = 45;
const MIN_SECONDS = 0.5;
const TAIL_MS = 150;
const ICONS = { "mdi:sofa": mdiSofaOutline, "mdi:sofa-outline": mdiSofaOutline, "mdi:bed": mdiBedOutline, "mdi:bed-outline": mdiBedOutline, "mdi:silverware-fork-knife": mdiSilverwareForkKnife, "mdi:shape": mdiShapeOutline };
const WEATHER = {
  "clear-night": "Açık", cloudy: "Bulutlu", fog: "Sisli", hail: "Dolu", lightning: "Fırtına", "lightning-rainy": "Fırtınalı yağmur", partlycloudy: "Parçalı bulutlu",
  pouring: "Sağanak", rainy: "Yağmurlu", snowy: "Karlı", "snowy-rainy": "Karla karışık yağmur", sunny: "Güneşli", windy: "Rüzgarlı", "windy-variant": "Rüzgarlı", exceptional: "Olağanüstü",
};
const icon = (path) => html`<svg class="icon" viewBox="0 0 24 24">${svg`<path d=${path}></path>`}</svg>`;

const app = {
  status: "offline", hass: { states: {} }, config: null, tablets: {}, tablet: null, externalUrl: null,
  mic: "off", // off | on | denied | insecure
  talk: "idle", // idle | recording | sending
  target: null, incoming: null, pending: false, notice: "",
};

let frame = 0;
function update() {
  if (frame) return;
  frame = requestAnimationFrame(() => { frame = 0; render(page(), document.getElementById("app")); });
}

let noticeTimer;
function notice(text) {
  app.notice = text;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => { app.notice = ""; update(); }, 5000);
  update();
}

// ---------------------------------------------------------------- sound
let speaker = null; // AudioContext that plays, unlocked by the first touch
let recorder = null; // { context, stream, blocks, node }
let playing = null;

const newContext = () => new (window.AudioContext || window.webkitAudioContext)();
const resume = (context) => (context && context.state !== "running" ? context.resume().catch(() => {}) : Promise.resolve());

function beep() {
  if (!speaker || speaker.state !== "running") return;
  const osc = speaker.createOscillator();
  const gain = speaker.createGain();
  gain.gain.value = 0.15;
  osc.frequency.value = 880;
  osc.connect(gain);
  gain.connect(speaker.destination);
  osc.start();
  osc.stop(speaker.currentTime + 0.15);
}

async function openMicrophone() {
  if (!window.isSecureContext || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    app.mic = "insecure";
    return;
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true } });
    closeMicrophone();
    // Safari records noise when the context is older than the stream, so make it now.
    const context = newContext();
    await resume(context);
    const node = context.createScriptProcessor(4096, 1, 1);
    recorder = { context, stream, node, blocks: [] };
    node.onaudioprocess = (e) => {
      if (app.talk === "recording") recorder.blocks.push(new Float32Array(e.inputBuffer.getChannelData(0)));
    };
    context.createMediaStreamSource(stream).connect(node);
    node.connect(context.destination);
    listen(false);
    app.mic = "on";
  } catch (e) {
    app.mic = "denied";
  }
}

// The microphone stays open but muted, so talking starts at once and Safari asks only once.
function listen(on) {
  recorder.stream.getTracks().forEach((t) => { t.enabled = on; });
}

function closeMicrophone() {
  if (!recorder) return;
  recorder.stream.getTracks().forEach((t) => t.stop());
  recorder.context.close().catch(() => {});
  recorder = null;
}

const microphoneAlive = () => recorder && recorder.stream.getTracks().every((t) => t.readyState === "live");

async function start() {
  if (!speaker) speaker = newContext();
  resume(speaker);
  beep();
  app.started = true;
  update();
  await openMicrophone();
  update();
}

let limit;
let ending = false;
async function talkStart(e) {
  e.preventDefault();
  if (app.talk !== "idle") return;
  if (!microphoneAlive()) return openMicrophone().then(update);
  if (playing) { playing.stop(); playing = null; }
  resume(recorder.context);
  recorder.blocks = [];
  listen(true);
  app.talk = "recording";
  app.since = Date.now();
  limit = setTimeout(() => talkEnd(), MAX_SECONDS * 1000);
  update();
}

async function talkEnd(send = true) {
  if (app.talk !== "recording" || ending) return;
  clearTimeout(limit);
  ending = true;
  if (send) await new Promise((done) => setTimeout(done, TAIL_MS)); // the last block is still on its way
  ending = false;
  app.talk = "sending";
  update();
  listen(false);
  const { blocks, context } = recorder;
  recorder.blocks = [];
  const duration = blocks.reduce((n, b) => n + b.length, 0) / context.sampleRate;
  try {
    if (!send) return;
    if (duration < MIN_SECONDS) {
      resume(context);
      notice("Düğmeyi basılı tut ve konuş");
      return;
    }
    const settings = (app.config && app.config.settings) || {};
    const res = await connection.call({
      type: "horasanev/talk",
      audio: toBase64(encodeWav(blocks, context.sampleRate)),
      mime: "audio/wav",
      duration: Math.round(duration * 10) / 10,
      tablet_id: app.tablet && app.tablet.id,
      from_tablet: app.tablet && app.tablet.name,
      speakers: !app.target && settings.talk_speakers !== false,
      ...(app.target ? { targets: [app.target], phones: [] } : {}),
    });
    notice(res.failed && res.failed.length ? `Gönderildi, ${res.failed.length} cihaza ulaşmadı` : "Gönderildi");
  } catch (e) {
    notice(`Gönderilemedi: ${(e && e.message) || "bilinmeyen hata"}`);
  } finally {
    app.talk = "idle";
    update();
  }
}

async function play(message) {
  app.pending = false;
  try {
    await resume(speaker);
    if (!speaker || speaker.state !== "running") throw new Error("locked");
    const res = await fetch(message.url);
    if (!res.ok) throw new Error(`clip ${res.status}`);
    const data = await res.arrayBuffer();
    const buffer = await new Promise((ok, bad) => speaker.decodeAudioData(data, ok, bad));
    if (playing) playing.stop();
    playing = speaker.createBufferSource();
    playing.buffer = buffer;
    playing.connect(speaker.destination);
    playing.start();
  } catch (e) {
    app.pending = true;
  }
  update();
}

// ---------------------------------------------------------------- Home Assistant
const connection = new Connection({
  onStatus(status) { app.status = status; update(); },
  async onReady() {
    const data = await connection.call({ type: "horasanev/get" });
    app.config = data.config;
    app.tablets = data.tablets || {};
    const tablet = await connection.call({
      type: "horasanev/tablet/register",
      tablet_id: localStorage.getItem(TABLET_KEY),
      info: { ua: navigator.userAgent.slice(0, 120), width: window.innerWidth, height: window.innerHeight },
    });
    app.tablet = tablet;
    localStorage.setItem(TABLET_KEY, tablet.id);
    if (/^Tablet \d+$/.test(tablet.name)) {
      connection.call({ type: "horasanev/tablet/save", tablet_id: tablet.id, data: { name: "Eski iPad" } }).catch(() => {});
    }
    await connection.call({ type: "horasanev/subscribe", tablet_id: tablet.id }, onPush);
    const ha = await connection.call({ type: "get_config" });
    app.externalUrl = ha.external_url;
    app.hass = { ...app.hass, config: ha };
    await watchEntities();
    update();
  },
});

const rooms = () => ((app.config && app.config.rooms) || []);

async function watchEntities() {
  const weather = app.config && app.config.settings && app.config.settings.weather_entity;
  const wanted = rooms().reduce((ids, r) => ids.concat((r.entities || []).filter((id) => ["light", "switch"].includes(domainOf(id))), r.temp_sensor || []), weather ? [weather] : []);
  const entity_ids = Array.from(new Set(wanted));
  app.hass = { ...app.hass, states: {} };
  if (!entity_ids.length) return;
  await connection.call({ type: "subscribe_entities", entity_ids }, (event) => {
    app.hass = { ...app.hass, states: applyEntities(app.hass.states, event) };
    update();
  });
}

function onPush(m) {
  if (m.type === "talk") onTalk(m);
  else if (m.type === "tablets") {
    app.tablets = m.tablets;
    if (app.tablet && m.tablets[app.tablet.id]) app.tablet = m.tablets[app.tablet.id];
    if (app.target && !m.tablets[app.target]) app.target = null;
  } else if (m.type === "config") connection.restart(); // reloading would need a new touch before sound works
  else if (m.type === "reload") location.reload();
  else if (m.type === "message" || m.type === "alert") {
    app.incoming = { title: m.type === "message" ? `Mesaj${m.from_tablet || m.from_user ? ` · ${m.from_tablet || m.from_user}` : ""}` : m.title, text: m.text || m.message };
    beep();
  }
  update();
}

function onTalk(m) {
  if (app.tablet && m.sender === app.tablet.id) return;
  const quiet = app.tablet && app.tablet.dnd;
  if (quiet && inTimeRange(quiet.start, quiet.end)) return;
  app.incoming = { title: `Sesli mesaj · ${m.from_tablet || m.from_user || ""}`, text: m.duration ? `${Math.round(m.duration)} sn` : "", talk: m };
  if (app.config.settings && app.config.settings.sound === false) return;
  beep();
  setTimeout(() => play(m), 300);
}

function switchLights(ids, on) {
  connection.call({ type: "call_service", domain: "homeassistant", service: on === undefined ? "toggle" : on ? "turn_on" : "turn_off", target: { entity_id: ids } })
    .catch((e) => notice(`Olmadı: ${(e && e.message) || ""}`));
}

// ---------------------------------------------------------------- page
const isOn = (id) => stateObj(app.hass, id).state === "on";

function roomCard(room) {
  const lights = roomLights(app.hass, room);
  const temp = room.temp_sensor && stateObj(app.hass, room.temp_sensor);
  const degrees = temp && (domainOf(room.temp_sensor) === "climate" ? temp.attributes.current_temperature : temp.state);
  const on = lights.filter(isOn).length;
  if (!lights.length && !temp) return nothing;
  return html`<div class="card ${on ? "lit" : ""}">
    <div class="room">${icon(ICONS[room.icon] || mdiHomeOutline)}<div class="grow"><b>${room.name}</b><small>${on ? `${on} ışık açık` : lights.length ? "Işıklar kapalı" : ""}</small></div>
      ${degrees !== undefined && degrees !== null && degrees !== "" && !isNaN(Number(degrees)) ? html`<span class="temp">${formatNumber(degrees, 1)}°</span>` : nothing}</div>
    ${lights.length ? html`<div class="grid two">
      <button @click=${() => switchLights(lights, true)}>${icon(mdiLightbulbOn)}Aç</button>
      <button @click=${() => switchLights(lights, false)}>${icon(mdiLightbulbOffOutline)}Kapat</button>
      ${lights.map((id) => html`<button class="light ${isOn(id) ? "on" : ""}" @click=${() => switchLights([id])}>${entityName(app.hass, id, room.name)}</button>`)}
    </div>` : nothing}
  </div>`;
}

function weatherText() {
  const id = app.config && app.config.settings && app.config.settings.weather_entity;
  const st = id && stateObj(app.hass, id);
  if (!st) return "";
  const t = st.attributes.temperature;
  return [t !== undefined && t !== null ? `${formatNumber(t, 0)}°` : "", WEATHER[st.state] || ""].filter(Boolean).join(" · ");
}

function talkArea() {
  if (app.mic === "insecure") {
    const url = app.externalUrl && app.externalUrl.startsWith("https:") ? app.externalUrl.replace(/\/$/, "") + location.pathname : null;
    return html`<p class="warn">Mikrofon yalnız güvenli adreste çalışır. Gelen sesleri duyarsın, konuşamazsın.</p>${url ? html`<a class="button primary" href=${url}>Güvenli adresi aç</a>` : nothing}`;
  }
  if (app.mic === "denied") return html`<p class="warn">Mikrofon izni yok. Ayarlar › Safari › Mikrofon'dan izin ver.</p><button class="primary" @click=${start}>Tekrar dene</button>`;
  const others = Object.values(app.tablets).filter((t) => !app.tablet || t.id !== app.tablet.id);
  const recording = app.talk === "recording";
  return html`<button class="talk ${app.talk}" ?disabled=${app.mic !== "on" || app.status !== "online" || app.talk === "sending"}
      @touchstart=${talkStart} @touchend=${(e) => { e.preventDefault(); talkEnd(); }} @touchcancel=${() => talkEnd(false)}
      @mousedown=${talkStart} @mouseup=${() => talkEnd()} @mouseleave=${() => talkEnd()} @contextmenu=${(e) => e.preventDefault()}>${icon(mdiMicrophone)}</button>
    <p>${recording ? "Konuş, bırakınca gider" : app.talk === "sending" ? "Gönderiliyor…" : app.mic === "on" ? "Basılı tut, konuş" : "Mikrofon açılıyor…"}</p>
    <div class="grid two">
      <button class=${app.target ? "" : "on"} @click=${() => { app.target = null; update(); }}>Herkes</button>
      ${others.map((t) => html`<button class=${app.target === t.id ? "on" : ""} @click=${() => { app.target = t.id; update(); }}>${t.name}</button>`)}
    </div>`;
}

function page() {
  if (app.status === "login") return html`<div class="full"><h1>HorasanEv</h1><button class="primary big" @click=${login}>Home Assistant'a giriş yap</button></div>`;
  const incoming = app.incoming;
  return html`<header><div class="clock">${timeStr()}</div><div class="grow"><b>${dateStr()}</b><small>${weatherText()}</small></div>
      ${app.status === "online" ? nothing : html`<span class="warn">Bağlanıyor…</span>`}</header>
    <main><section class="card intercom">${app.started ? talkArea() : nothing}</section><section class="rooms">${rooms().map(roomCard)}</section></main>
    ${incoming ? html`<div class="incoming card">${icon(mdiAccountVoice)}<div class="grow"><b>${incoming.title}</b><small>${incoming.text}</small></div>
      ${incoming.talk ? html`<button class=${app.pending ? "primary" : ""} @click=${() => play(incoming.talk)}>${icon(mdiPlay)}Dinle</button>` : nothing}
      ${incoming.talk && incoming.talk.sender && app.tablets[incoming.talk.sender] ? html`<button @click=${() => { app.target = incoming.talk.sender; app.incoming = null; update(); }}>Cevapla</button>` : nothing}
      <button @click=${() => { app.incoming = null; update(); }}>Tamam</button></div>` : nothing}
    ${app.notice ? html`<div class="notice">${app.notice}</div>` : nothing}
    ${app.started ? nothing : html`<div class="full"><h1>HorasanEv</h1><button class="primary big" @click=${start}>Diafonu başlat</button><p>Mikrofon açık kalır ama ses yalnız düğmeyi tutarken kaydedilir.</p></div>`}`;
}

// Safari suspends sound and the connection while the page is hidden.
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "visible") {
    talkEnd(false);
    return;
  }
  connection.check();
  resume(speaker);
  if (recorder) resume(recorder.context);
  if (app.started && app.mic === "on" && !microphoneAlive()) openMicrophone().then(update);
  if (app.pending && app.incoming && app.incoming.talk) play(app.incoming.talk);
});
document.addEventListener("touchend", () => {
  resume(speaker);
  if (recorder) resume(recorder.context);
});
setInterval(update, 10000);
update();
connection.open();
