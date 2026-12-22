// Small Home Assistant connection for the old iPad page: sign-in, websocket, reconnect.
const OWN_TOKENS = "horasanev.ipad_tokens";
const FRONTEND_TOKENS = "hassTokens"; // left by Home Assistant's own page in the same browser
const STATE_KEY = "horasanev.ipad_login";
const PING_MS = 25000;
const RETRY_MS = 3000;

const clientId = () => `${location.origin}/`;
const pageUrl = () => location.origin + location.pathname;

function readTokens() {
  for (const key of [OWN_TOKENS, FRONTEND_TOKENS]) {
    try {
      const t = JSON.parse(localStorage.getItem(key));
      if (t && t.refresh_token && (!t.hassUrl || t.hassUrl === location.origin)) return { ...t, key };
    } catch (e) { /* damaged entry */ }
  }
  return null;
}

class LoginNeeded extends Error {}

async function tokenRequest(fields) {
  const body = new FormData();
  for (const [k, v] of Object.entries(fields)) body.append(k, v);
  const res = await fetch("/auth/token", { method: "POST", body, credentials: "same-origin" });
  if (res.status === 400 || res.status === 403) throw new LoginNeeded();
  if (!res.ok) throw new Error(`auth ${res.status}`);
  return res.json();
}

/** Finish a sign-in that just came back from Home Assistant's login page. */
async function finishLogin() {
  const query = new URLSearchParams(location.search);
  const code = query.get("code");
  if (!code) return;
  const expected = sessionStorage.getItem(STATE_KEY);
  sessionStorage.removeItem(STATE_KEY);
  history.replaceState(null, "", location.pathname);
  if (!expected || query.get("state") !== expected) return;
  const t = await tokenRequest({ grant_type: "authorization_code", code, client_id: clientId() });
  localStorage.setItem(OWN_TOKENS, JSON.stringify({ refresh_token: t.refresh_token, clientId: clientId() }));
}

export function login() {
  const state = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
  sessionStorage.setItem(STATE_KEY, state);
  location.href = `/auth/authorize?response_type=code&client_id=${encodeURIComponent(clientId())}&redirect_uri=${encodeURIComponent(pageUrl())}&state=${state}`;
}

async function accessToken() {
  await finishLogin();
  for (let saved = readTokens(); saved; saved = readTokens()) {
    try {
      return (await tokenRequest({ grant_type: "refresh_token", refresh_token: saved.refresh_token, client_id: saved.clientId || clientId() })).access_token;
    } catch (e) {
      if (!(e instanceof LoginNeeded)) throw e;
      if (saved.key !== OWN_TOKENS) break;
      localStorage.removeItem(OWN_TOKENS);
    }
  }
  throw new LoginNeeded();
}

/** Keeps one websocket open. `onReady` runs after every (re)connect, `onStatus` gets online | offline | login. */
export class Connection {
  constructor({ onReady, onStatus }) {
    this.onReady = onReady;
    this.onStatus = onStatus;
    this._id = 0;
    this._pending = new Map();
    this._subs = new Map();
  }

  async open() {
    clearTimeout(this._retry);
    if (this._opening || (this._ws && this._ws.readyState <= 1)) return;
    this._opening = true;
    try {
      const token = await accessToken();
      const ws = new WebSocket(`${location.origin.replace(/^http/, "ws")}/api/websocket`);
      this._ws = ws;
      ws.onmessage = (e) => this._message(ws, JSON.parse(e.data), token);
      ws.onclose = () => this._closed(ws);
    } catch (e) {
      if (e instanceof LoginNeeded) this.onStatus("login");
      else this._later();
    }
    this._opening = false;
  }

  _later() {
    this.onStatus("offline");
    clearTimeout(this._retry);
    this._retry = setTimeout(() => this.open(), RETRY_MS);
  }

  _closed(ws) {
    if (ws !== this._ws) return;
    this._ws = null;
    clearInterval(this._ping);
    for (const p of this._pending.values()) p.reject(new Error("Bağlantı koptu"));
    this._pending.clear();
    this._subs.clear();
    this._later();
  }

  _message(ws, data, token) {
    if (ws !== this._ws) return;
    for (const m of [].concat(data)) {
      if (m.type === "auth_required") ws.send(JSON.stringify({ type: "auth", access_token: token }));
      else if (m.type === "auth_invalid") ws.close();
      else if (m.type === "auth_ok") this._ready();
      else if (m.type === "event") { const cb = this._subs.get(m.id); if (cb) cb(m.event); }
      else if (m.type === "result" || m.type === "pong") {
        const p = this._pending.get(m.id);
        this._pending.delete(m.id);
        if (p && (m.type === "pong" || m.success)) p.resolve(m.result);
        else if (p) { this._subs.delete(m.id); p.reject(m.error); }
      }
    }
  }

  _ready() {
    clearInterval(this._ping);
    this._ping = setInterval(() => this.check(), PING_MS);
    this.onStatus("online");
    Promise.resolve(this.onReady()).catch(() => this._ws && this._ws.close());
  }

  /** Drop every subscription and set the page up again with fresh data. */
  restart() {
    if (this._ws) this._ws.close();
  }

  /** Reconnect when the server no longer answers, e.g. after the iPad slept. */
  check() {
    const ws = this._ws;
    if (!ws) return this.open();
    if (ws.readyState !== 1) return undefined;
    const dead = setTimeout(() => { ws.close(); this._closed(ws); }, 6000);
    return this.call({ type: "ping" }).then(() => clearTimeout(dead), () => clearTimeout(dead));
  }

  call(msg, onEvent) {
    const ws = this._ws;
    if (!ws || ws.readyState !== 1) return Promise.reject(new Error("Bağlantı yok"));
    const id = ++this._id;
    if (onEvent) this._subs.set(id, onEvent);
    return new Promise((resolve, reject) => {
      this._pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ ...msg, id }));
    });
  }
}

/** Apply one message of Home Assistant's compressed `subscribe_entities` feed. */
export function applyEntities(states, event) {
  const next = { ...states };
  for (const [id, s] of Object.entries(event.a || {})) next[id] = { entity_id: id, state: s.s, attributes: s.a || {} };
  for (const id of event.r || []) delete next[id];
  for (const [id, change] of Object.entries(event.c || {})) {
    const old = next[id];
    if (!old) continue;
    const plus = change["+"] || {};
    const attributes = { ...old.attributes, ...(plus.a || {}) };
    for (const key of (change["-"] && change["-"].a) || []) delete attributes[key];
    next[id] = { ...old, state: plus.s === undefined ? old.state : plus.s, attributes };
  }
  return next;
}
