// Push-to-talk for Safari on iOS 12, which has no MediaRecorder and no pointer events.
import { app, call, notice, update } from "./ipad-state.js";
import { encodeWav, toBase64 } from "./wav.js";

const MAX_SECONDS = 45;
const MIN_SECONDS = 0.5;
const TAIL_MS = 150;

let speaker = null; // AudioContext that plays, unlocked by the first touch
let recorder = null; // { context, stream, blocks, node }
let playing = null;

const newContext = () => new (window.AudioContext || window.webkitAudioContext)();
const resume = (context) => (context && context.state !== "running" ? context.resume().catch(() => {}) : Promise.resolve());

/** Safari plays sound only after a touch, so every touch makes sure that it may. */
export function unlockSound() {
  if (!speaker) speaker = newContext();
  resume(speaker);
  if (recorder) resume(recorder.context);
}

export function beep(times = 1) {
  if (!speaker || speaker.state !== "running") return;
  for (let i = 0; i < times; i++) {
    const at = speaker.currentTime + i * 0.35;
    const osc = speaker.createOscillator();
    const gain = speaker.createGain();
    gain.gain.value = 0.15;
    osc.frequency.value = 880;
    osc.connect(gain);
    gain.connect(speaker.destination);
    osc.start(at);
    osc.stop(at + 0.15);
  }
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

export async function start() {
  unlockSound();
  beep();
  app.started = true;
  update();
  await openMicrophone();
  update();
}

let limit;
let ending = false;
export async function talkStart(e) {
  e.preventDefault();
  if (app.talk !== "idle") return;
  if (!microphoneAlive()) return openMicrophone().then(update);
  if (playing) { playing.stop(); playing = null; }
  resume(recorder.context);
  recorder.blocks = [];
  listen(true);
  app.talk = "recording";
  limit = setTimeout(() => talkEnd(), MAX_SECONDS * 1000);
  update();
}

export async function talkEnd(send = true) {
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
    const res = await call({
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

export async function play(message) {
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

/** Safari suspends sound and the microphone while the page is hidden. */
export function pageShown() {
  resume(speaker);
  if (recorder) resume(recorder.context);
  if (app.started && app.mic === "on" && !microphoneAlive()) openMicrophone().then(update);
  if (app.pending && app.incoming && app.incoming.talk) play(app.incoming.talk);
}
