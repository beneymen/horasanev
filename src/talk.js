// Push-to-talk intercom: hold the button, speak, release to send to the other screens and speakers.
import { html, nothing } from "lit";

const MAX_SECONDS = 60;
const MIN_MS = 500;
const MIME_CANDIDATES = ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/mp4", "audio/webm"];

export function talkSupport() {
  if (!window.isSecureContext) return "insecure";
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) return "unsupported";
  return "ok";
}

function pickMime() {
  return MIME_CANDIDATES.find((m) => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(m)) || "";
}

function toBase64(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(",")[1] || "");
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

export class TalkSession {
  constructor(app) {
    this.app = app;
    this.state = "idle"; // idle | arming | recording | sending
    this.level = 0;
    this.started = 0;
    this._stream = null;
    this._rec = null;
    this._chunks = [];
    this._targets = null;
    this._release = false;
  }

  get seconds() {
    return this.started ? Math.min(MAX_SECONDS, (Date.now() - this.started) / 1000) : 0;
  }

  async start(targets, phones) {
    if (this.state !== "idle") return;
    this._phones = phones;
    const support = talkSupport();
    if (support === "insecure") return this.app.toast("Mikrofon için panel HTTPS ile açılmalı (Nabu Casa ya da SSL adresi)");
    if (support === "unsupported") return this.app.toast("Bu tarayıcı ses kaydını desteklemiyor");
    this.state = "arming";
    this._release = false;
    this._targets = targets && targets.length ? targets : null;
    this.app.requestUpdate();
    try {
      this._stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    } catch (e) {
      this.state = "idle";
      this.app.requestUpdate();
      return this.app.toast(e && e.name === "NotAllowedError" ? "Mikrofon izni verilmedi" : "Mikrofon açılamadı");
    }
    if (this._release) return this._cleanup(); // button already released while permission was asked
    const mime = pickMime();
    this._rec = new MediaRecorder(this._stream, mime ? { mimeType: mime, audioBitsPerSecond: 48000 } : undefined);
    this._chunks = [];
    this._rec.ondataavailable = (e) => e.data && e.data.size && this._chunks.push(e.data);
    this._rec.onstop = () => this._finish();
    this._rec.start(250);
    this.started = Date.now();
    this.state = "recording";
    this._meter();
    this._limit = setTimeout(() => this.stop(true), MAX_SECONDS * 1000);
    this.app._sound && this.app._sound("talk_start");
    this.app.requestUpdate();
  }

  stop(send = true) {
    this._release = true;
    if (this.state !== "recording") return;
    clearTimeout(this._limit);
    this.state = "stopping";
    this._send = send && Date.now() - this.started >= MIN_MS;
    if (!this._send && send) this.app.toast("Göndermek için düğmeyi basılı tut ve konuş");
    this._rec.stop();
  }

  async _finish() {
    const duration = (Date.now() - this.started) / 1000;
    const type = (this._rec && this._rec.mimeType) || "audio/webm";
    const blob = new Blob(this._chunks, { type });
    this._cleanup(false);
    if (!this._send || !blob.size) return this._idle();
    this.state = "sending";
    this.app.requestUpdate();
    try {
      const s = this.app.config.settings;
      const res = await this.app.ws({
        type: "horasanev/talk",
        audio: await toBase64(blob),
        mime: type,
        speakers: s.talk_speakers !== false,
        duration: Math.round(duration * 10) / 10,
        tablet_id: this.app.tabletId || this.app.pageId,
        from_tablet: (this.app.tablet && this.app.tablet.name) || null,
        ...(this._targets ? { targets: this._targets } : {}),
        ...(Array.isArray(this._phones) ? { phones: this._phones } : {}),
      });
      const parts = ["Sesli mesaj gönderildi"];
      if (res && res.phones && res.phones.length) parts.push(`${res.phones.length} telefona bildirildi`);
      if (res && res.failed && res.failed.length) parts.push(`${res.failed.length} hoparlörde çalınamadı`);
      this.app.toast(parts.join(" · "));
    } catch (e) {
      this.app.toast(`Gönderilemedi: ${(e && e.message) || e}`);
    }
    this._idle();
  }

  _idle() {
    this.state = "idle";
    this.started = 0;
    this.level = 0;
    this.app.requestUpdate();
  }

  _cleanup(idle = true) {
    cancelAnimationFrame(this._raf);
    if (this._ctx) this._ctx.close().catch(() => {});
    this._ctx = null;
    if (this._stream) this._stream.getTracks().forEach((t) => t.stop());
    this._stream = null;
    if (idle) this._idle();
  }

  _meter() {
    try {
      this._ctx = new (window.AudioContext || window.webkitAudioContext)();
      const an = this._ctx.createAnalyser();
      an.fftSize = 512;
      this._ctx.createMediaStreamSource(this._stream).connect(an);
      const buf = new Uint8Array(an.fftSize);
      const tick = () => {
        an.getByteTimeDomainData(buf);
        let peak = 0;
        for (const v of buf) peak = Math.max(peak, Math.abs(v - 128));
        this.level = Math.min(1, peak / 64);
        this.app.requestUpdate();
        this._raf = requestAnimationFrame(tick);
      };
      tick();
    } catch (_) {
      /* level meter is optional */
    }
  }
}

// Hold-to-talk button. Pointer events cover mouse, touch and pen; keyboard uses Space/Enter.
export function talkButton(app, { targets = null, phones = undefined, big = false, label = "Bas konuş" } = {}) {
  const ph = () => (typeof phones === "function" ? phones() : phones);
  const t = app.talk;
  const active = t.state === "recording" || t.state === "arming";
  const down = (e) => {
    e.preventDefault();
    if (e.currentTarget.setPointerCapture && e.pointerId !== undefined) e.currentTarget.setPointerCapture(e.pointerId);
    t.start(typeof targets === "function" ? targets() : targets, ph());
  };
  const up = () => t.stop(true);
  const key = (e) => {
    if (e.key !== " " && e.key !== "Enter") return;
    e.preventDefault();
    if (e.type === "keydown" && !e.repeat) t.start(typeof targets === "function" ? targets() : targets, ph());
    if (e.type === "keyup") t.stop(true);
  };
  return html`<button class="btn ${big ? "talk-big" : "icon"} talk-btn ${active ? "on" : ""}" title=${label}
    style=${active ? `--lvl:${t.level.toFixed(2)}` : ""}
    @pointerdown=${down} @pointerup=${up} @pointercancel=${() => t.stop(false)} @lostpointercapture=${up}
    @contextmenu=${(e) => e.preventDefault()} @keydown=${key} @keyup=${key}>
    <ha-icon icon=${t.state === "sending" ? "mdi:send-clock" : active ? "mdi:microphone" : "mdi:microphone-outline"}></ha-icon>
    ${big ? html`<span>${t.state === "sending" ? "Gönderiliyor…" : active ? "Bırakınca gönderilir" : label}</span>` : nothing}
  </button>`;
}

// Full-screen hint while recording.
export function talkOverlay(app) {
  const t = app.talk;
  if (t.state !== "recording" && t.state !== "arming") return nothing;
  const s = Math.floor(t.seconds);
  return html`<div class="talk-overlay">
    <div class="talk-ring" style="--lvl:${t.level.toFixed(2)}"><ha-icon icon="mdi:microphone"></ha-icon></div>
    <h2>${t.state === "arming" ? "Mikrofon açılıyor…" : "Konuş, bırakınca gönderilir"}</h2>
    <div class="talk-time">0:${String(s).padStart(2, "0")} / 1:00</div>
  </div>`;
}

// Short silent WAV used to unlock the shared audio element during a touch.
const SILENT = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=";

// Mobile webviews (Home Assistant app on iOS) refuse audio that does not start in a
// touch handler. Call this from every touch: it unlocks one shared <audio> element and
// resumes the Web Audio context, which later clips reuse without a touch.
export function unlockAudio(app) {
  try {
    const ctx = app._ctx || (app._ctx = new (window.AudioContext || window.webkitAudioContext)());
    if (ctx.state !== "running") ctx.resume().catch(() => {});
  } catch (e) {
    /* no Web Audio */
  }
  if (!app._talkAudio) {
    app._talkAudio = new Audio();
    app._talkAudio.setAttribute("playsinline", "");
  }
  const a = app._talkAudio;
  if (!a._unlocked && (a.paused || !a.src)) {
    a.src = SILENT;
    a.play().then(() => { a._unlocked = true; }, () => {});
  }
}

async function playWithContext(app, url) {
  const ctx = app._ctx;
  if (!ctx) return false;
  if (ctx.state !== "running") {
    try { await ctx.resume(); } catch (e) { return false; }
    if (ctx.state !== "running") return false;
  }
  const buf = await (await fetch(url)).arrayBuffer();
  const audio = await new Promise((ok, bad) => ctx.decodeAudioData(buf, ok, bad));
  const src = ctx.createBufferSource();
  src.buffer = audio;
  src.connect(ctx.destination);
  src.start();
  app._talkSource = src;
  return true;
}

// Play an incoming clip: the unlocked element first, Web Audio second. If both are
// refused (screen never touched, app in background) the clip waits and plays as soon
// as the page is visible again, like a walkie-talkie catching up.
export async function playClip(app, m) {
  const url = new URL(m.url, location.origin).toString();
  try { app._talkSource && app._talkSource.stop(); } catch (e) { /* already ended */ }
  if (!app._talkAudio) app._talkAudio = new Audio();
  const a = app._talkAudio;
  a.pause();
  a.src = url;
  a.volume = 1;
  try {
    await a.play();
    app._pendingClip = null;
    return true;
  } catch (e) {
    /* refused: try Web Audio */
  }
  try {
    if (await playWithContext(app, url)) {
      app._pendingClip = null;
      return true;
    }
  } catch (e) {
    /* refused or undecodable */
  }
  app._pendingClip = { m, until: Date.now() + 5 * 60 * 1000 };
  return false;
}

// Called when the page becomes visible or is touched: play a clip that was missed.
export function playPending(app) {
  const p = app._pendingClip;
  if (!p) return;
  if (Date.now() > p.until) { app._pendingClip = null; return; }
  if (document.visibilityState !== "visible") return;
  app._pendingClip = null;
  playClip(app, p.m);
}
