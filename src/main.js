// HorasanEv panel: app shell, navigation, overlays, tablet logic and push channel.
import { LitElement, html, nothing } from "lit";
import { base } from "./styles.js";
import { appStyles } from "./app-styles.js";
import { supports,
  cameraUrl, callService, domainOf, duration, entityName, formatNumber, formatState, isActive, stateObj,
  toggle, uid, timeStr, dateStr, TOGGLEABLE, debounce,
} from "./ha.js";
import {
  THEMES, defaultConfig, effective, inTimeRange, safetyKind, seasonalTheme, TABLET_KEY, OPENING_CLASSES,
} from "./model.js";
import { syncLegacyDashboard } from "./legacy.js";
import "./cards.js";
import { iconFor } from "./icons.js";
import "./cards.js";
import {
  homeView, roomView, securityView, vacuumView, mediaView, energyView, climateView, calendarView, kitchenView,
  peopleView, healthView, customPageView,
} from "./views.js";
import { floorplanView } from "./floorplan.js";
import {
  settingsView, wizardView, roomDialog, addEntityDialog, cardDialog, pageDialog, ruleDialog, announceDialog, tabletForm,
} from "./settings.js";
import { greeting, skyEffects } from "./home.js";
import { TalkSession, talkButton, talkOverlay, playClip, playPending, unlockAudio } from "./talk.js";

const VERSION = "1.10.0";

class HorasanEvPanel extends LitElement {
  static styles = [base, appStyles];
  static properties = {
    narrow: { type: Boolean },
    panel: { attribute: false },
    route: { attribute: false },
    _hass: { state: true },
    config: { state: true },
    tablets: { state: true },
    timers: { state: true },
    view: { state: true },
    dialog: { state: true },
    alerts: { state: true },
    saver: { state: true },
    editing: { state: true },
    locked: { state: true },
    cleaningUntil: { state: true },
    identify: { state: true },
    toastMsg: { state: true },
    loadError: { state: true },
    forecast: { state: true },
  };

  constructor() {
    super();
    this.version = VERSION;
    this.config = null;
    this.tablets = {};
    this.timers = {};
    this.view = { page: "home" };
    this.dialog = null;
    this.alerts = [];
    this.saver = false;
    this.editing = false;
    this.locked = false;
    this.cleaningUntil = 0;
    this.talk = new TalkSession(this);
    this.pageId = `page-${uid()}`;
    this.tabletId = localStorage.getItem(TABLET_KEY);
    this.tablet = null;
    this._lastActivity = Date.now();
    this._prevStates = {};
    this._saveDebounced = debounce(() => this._flushSave(), 600);
    this.clock = timeStr();
    this.dateText = dateStr();
  }

  // ------------------------------------------------------------- lifecycle
  get hass() {
    return this._hass;
  }
  set hass(h) {
    const first = !this._hass;
    this._hass = h;
    if (first) this._init();
    else if (this.config) this._watchStates();
  }

  connectedCallback() {
    super.connectedCallback();
    this._tick = setInterval(() => this._onTick(), 1000);
    this._activity = () => this._onActivity();
    ["pointerdown", "keydown", "wheel"].forEach((ev) => window.addEventListener(ev, this._activity, { passive: true }));
    this._vis = () => {
      if (document.visibilityState !== "visible") return;
      this._requestWakeLock();
      setTimeout(() => playPending(this), 300);
    };
    document.addEventListener("visibilitychange", this._vis);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    clearInterval(this._tick);
    ["pointerdown", "keydown", "wheel"].forEach((ev) => window.removeEventListener(ev, this._activity));
    document.removeEventListener("visibilitychange", this._vis);
    if (this._unsub) this._unsub.then((u) => u && u()).catch(() => {});
    this._unsub = null;
    this._stopForecast();
  }

  async _init() {
    try {
      const data = await this.ws({ type: "horasanev/get" });
      this.isAdmin = data.is_admin;
      this.tablets = data.tablets || {};
      this.timers = data.timers || {};
      const cfg = data.config && data.config.setup_done ? this._migrate(data.config) : null;
      const tablet = await this.ws({
        type: "horasanev/tablet/register",
        tablet_id: this.tabletId,
        info: { ua: navigator.userAgent.slice(0, 120), width: window.innerWidth, height: window.innerHeight },
      });
      this.tabletId = tablet.id;
      this.tablet = tablet;
      localStorage.setItem(TABLET_KEY, tablet.id);
      this._subscribe();
      ensureKioskDashboard(this.hass).catch((e) => console.warn("HorasanEv kiosk dashboard:", e));
      if (!cfg) {
        this.config = defaultConfig();
        this.view = { page: "wizard" };
      } else {
        this.config = cfg;
        this._syncLegacy();
        this.view = this._pageFromKey(this.eff.start_page);
        this._loadSide();
      }
      this._snapshotStates();
      this._requestWakeLock();
    } catch (e) {
      console.error("HorasanEv", e);
      this.loadError = e && e.code === "unknown_command"
        ? "HorasanEv entegrasyonu kurulu değil. Ayarlar → Cihazlar ve servisler → Entegrasyon ekle → HorasanEv."
        : `Panel yüklenemedi: ${(e && e.message) || e}`;
    }
  }

  _migrate(cfg) {
    const def = defaultConfig();
    const out = { ...def, ...cfg };
    for (const k of ["home", "security", "doorbell", "media", "energy", "climate", "vacuum", "floorplan", "calendar"]) out[k] = { ...def[k], ...(cfg[k] || {}) };
    out.settings = { ...def.settings, ...(cfg.settings || {}) };
    out.settings.night = { ...def.settings.night, ...(cfg.settings && cfg.settings.night) };
    out.settings.screensaver = { ...def.settings.screensaver, ...(cfg.settings && cfg.settings.screensaver) };
    out.rooms = (cfg.rooms || []).map((r) => ({ hidden: [], entities: [], ...r }));
    out.pages = (cfg.pages || def.pages).map((p) => ({ cards: [], ...p }));
    return out;
  }

  get eff() {
    return this.config ? effective(this.config, this.tablet) : effective(defaultConfig(), null);
  }

  ws(msg) {
    return this._hass.callWS(msg);
  }

  async _subscribe() {
    if (this._unsub) return;
    this._unsub = this._hass.connection.subscribeMessage((m) => this._onPush(m), { type: "horasanev/subscribe", tablet_id: this.tabletId });
    this._unsub.catch((e) => console.error("HorasanEv subscribe", e));
  }

  _onPush(m) {
    switch (m.type) {
      case "config":
        if (m.origin !== this._saveOrigin || !this._pendingSave) this.config = this._migrate(m.config);
        break;
      case "tablets":
        this.tablets = m.tablets;
        if (m.tablets[this.tabletId]) this.tablet = m.tablets[this.tabletId];
        break;
      case "timers":
        this.timers = m.timers;
        break;
      case "timer_finished":
        this.pushAlert({ title: "Süre doldu", message: m.timer.name, level: "warning", icon: "mdi:timer-alert", duration: 0, sound: "timer", page: "kitchen" });
        break;
      case "rule":
        this._ruleAction(m.action, m.name);
        break;
      case "alert":
        this.pushAlert({ title: m.title, message: m.message, level: m.level, duration: m.duration, entity_id: m.entity_id, sound: m.sound ? "chime" : null });
        break;
      case "navigate":
        this.wake();
        this.view = this._pageFromKey(m.page);
        break;
      case "camera":
        this.wake();
        this.openDialog({ type: "camera", entityId: m.entity_id, until: Date.now() + (m.duration || 60) * 1000 });
        break;
      case "wake":
        this.wake();
        break;
      case "message":
        this.pushAlert({ title: `Mesaj${m.from_tablet ? ` · ${m.from_tablet}` : m.from_user ? ` · ${m.from_user}` : ""}`, message: m.text, level: "info", icon: "mdi:message-text", duration: 0, sound: "chime" });
        break;
      case "talk":
        this._onTalk(m);
        break;
      case "identify":
        this.identify = true;
        setTimeout(() => (this.identify = false), 6000);
        break;
      case "reload":
        location.reload();
        break;
      default:
        break;
    }
  }

  _onTalk(m) {
    if (m.sender && (m.sender === this.tabletId || m.sender === this.pageId)) return;
    const dnd = this.eff.dnd;
    if (dnd && dnd.start && dnd.end && inTimeRange(dnd.start, dnd.end)) return;
    const from = m.from_tablet || m.from_user || "";
    this.pushAlert({ title: `Sesli mesaj${from ? ` · ${from}` : ""}`, message: m.duration ? `${Math.round(m.duration)} sn` : "", level: "info", icon: "mdi:account-voice", duration: Math.max(20, Math.round((m.duration || 0) + 15)), talk: m });
    if (this.config.settings.sound === false) return;
    this._sound("talk_in");
    setTimeout(() => playClip(this, m).then((ok) => { if (!ok) this.toast("Dinlemek için \"Dinle\"ye dokun"); }), 450);
  }

  _ruleAction(a, name) {
    if (!a) return;
    if (a.type === "alert") this.pushAlert({ title: a.title || name, message: a.message, level: a.level || "info", duration: a.duration ?? 30, entity_id: a.entity_id, sound: "chime" });
    else if (a.type === "popup" && a.entity_id) { this.wake(); this.openMoreInfo(a.entity_id); }
    else if (a.type === "page" && a.page) { this.wake(); this.view = this._pageFromKey(a.page); }
    else if (a.type === "camera" && a.entity_id) { this.wake(); this.openDialog({ type: "camera", entityId: a.entity_id, until: Date.now() + (a.duration || 45) * 1000 }); }
  }

  _loadSide() {
    this.loadCalendar();
    this.loadBackups();
  }

  // -------------------------------------------------------- state watching
  _snapshotStates() {
    const prev = {};
    for (const [id, st] of Object.entries(this._hass.states)) prev[id] = st;
    this._prevStates = prev;
  }

  _watchStates() {
    const h = this._hass;
    const prev = this._prevStates;
    const cfg = this.config;
    if (!cfg || !cfg.setup_done) {
      this._prevStates = { ...h.states };
      return;
    }
    const db = cfg.doorbell || {};
    const wake = this.eff.wake_sensors || [];
    for (const [id, st] of Object.entries(h.states)) {
      const old = prev[id];
      if (old === st) continue;
      // safety sensors: smoke, gas, CO, leak — everybody sees it
      if (st.state === "on" && (!old || old.state !== "on") && old && safetyKind(h, id)) {
        const kind = safetyKind(h, id);
        const label = { smoke: "DUMAN ALGILANDI", gas: "GAZ KAÇAĞI", carbon_monoxide: "KARBONMONOKSİT", moisture: "SU KAÇAĞI", safety: "TEHLİKE" }[kind];
        this.pushAlert({ title: label, message: entityName(h, id), level: "critical", duration: 0, sound: "alarm", page: "security", icon: "mdi:alert-octagon" });
      }
      // doorbell
      if (db.enabled && db.trigger === id && old && this.eff.doorbell_target) {
        const d = domainOf(id);
        const rang = d === "event" || d === "sensor" ? st.state !== old.state && st.state !== "unavailable" : st.state === "on" && old.state !== "on";
        if (rang) {
          this.wake();
          this._sound("doorbell");
          if (db.camera) this.openDialog({ type: "camera", entityId: db.camera, until: Date.now() + (db.close_after || 60) * 1000, lock: db.lock, doorbell: true });
          else this.pushAlert({ title: "Kapı zili", message: "Kapıda biri var.", level: "info", duration: 30, icon: "mdi:doorbell" });
        }
      }
      // motion wake
      if (wake.includes(id) && st.state === "on") this.wake();
    }
    this._prevStates = { ...h.states };
  }

  // ------------------------------------------------------------- timing
  _onTick() {
    const now = new Date();
    this.clock = timeStr(now);
    this.dateText = dateStr(now);
    if (!this.config) return;
    this._watchForecast();
    if (this.view.page === "home") this.loadCalendar();
    const eff = this.eff;
    const idle = (Date.now() - this._lastActivity) / 1000;
    const wakeActive = (eff.wake_sensors || []).some((id) => stateObj(this._hass, id) && stateObj(this._hass, id).state === "on");
    if (wakeActive) this._lastActivity = Date.now();
    const ss = eff.screensaver || {};
    const offHours = eff.screen_hours && eff.screen_hours.on && eff.screen_hours.off && !inTimeRange(eff.screen_hours.on, eff.screen_hours.off);
    if (wakeActive && this.saver && !offHours) this.wake();
    if (!this.saver && !this.dialog && !this.editing && ((ss.enabled && idle > (ss.timeout || 180)) || (offHours && idle > 30))) this.saver = true;
    if (eff.return_home_after > 0 && idle > eff.return_home_after && this.view.page !== "home" && this.view.page !== "wizard" && this.view.page !== "settings" && !this.editing) this.view = this._pageFromKey(eff.start_page);
    if (this.dialog && this.dialog.until && Date.now() > this.dialog.until) this.dialog = null;
    if (this.cleaningUntil && Date.now() > this.cleaningUntil) this.cleaningUntil = 0;
    this.alerts = this.alerts.filter((a) => !a.until || Date.now() < a.until);
    if (this.saver && ss.style === "photo" && now.getSeconds() % 12 === 0) this._photoIndex = (this._photoIndex || 0) + 1;
    this._syncBacklight();
    if (!(this.saver && this._saverStyle() === "black")) this.requestUpdate();
  }

  _onActivity() {
    this._lastActivity = Date.now();
    // iOS suspends audio again after the app was in the background, so unlock on every touch.
    unlockAudio(this);
    this._audioPrimed = true;
    if (this._pendingClip) playPending(this);
  }

  wake() {
    this._lastActivity = Date.now();
    this.saver = false;
    this._syncBacklight();
  }

  _saverStyle() {
    const { screen_hours: hours, screensaver } = this.eff;
    return hours && hours.on && hours.off && !inTimeRange(hours.on, hours.off) ? "black" : (screensaver || {}).style;
  }

  // Set the tablet's real backlight through its Companion app. A web page cannot do this by itself.
  setBacklight(level) {
    const { service } = this.eff.power;
    if (!service) return Promise.resolve();
    const android = /Android/i.test(navigator.userAgent);
    const send = (message, data) => callService(this._hass, "notify", service, { message, data });
    if (!android) return send("kiosk_set_brightness", { level: level === 1 ? 2 : level }); // the app reads 1 as 100%
    return Promise.resolve(send("command_auto_screen_brightness", { command: "turn_off", ttl: 0, priority: "high" }))
      .then(() => send("command_screen_brightness_level", { command: Math.round(level * 2.55), ttl: 0, priority: "high" }));
  }

  _syncBacklight() {
    if (!this.config || !this._hass) return;
    const { save, service, bright, idle } = this.eff.power;
    if (!save || !service || document.visibilityState !== "visible") {
      this._backlight = null;
      return;
    }
    const level = this.saver ? idle : bright;
    if (this._backlight === level) return;
    // Notifications are limited per day. Stop dimming well before the limit, so a dark screen can always be lit again.
    const day = new Date().toDateString();
    if (!this._dims || this._dims.day !== day) this._dims = { day, n: 0 };
    if (this.saver && ++this._dims.n > 180) return;
    this._backlight = level;
    Promise.resolve(this.setBacklight(level)).catch((e) => console.warn("HorasanEv backlight:", e));
  }

  async _requestWakeLock() {
    try {
      if ("wakeLock" in navigator && !this._wakeLock) {
        this._wakeLock = await navigator.wakeLock.request("screen");
        this._wakeLock.addEventListener("release", () => (this._wakeLock = null));
      }
    } catch (e) {
      /* not allowed on http or without gesture */
    }
  }

  // --------------------------------------------------------------- sound
  _primeAudio() {
    try {
      this._ctx = this._ctx || new (window.AudioContext || window.webkitAudioContext)();
      if (this._ctx.state === "suspended") this._ctx.resume();
      this._audioPrimed = true;
    } catch (e) {
      this._audioPrimed = true;
    }
  }

  _sound(kind) {
    if (!this.config || this.config.settings.sound === false) return;
    const dnd = this.eff.dnd;
    if (dnd && dnd.start && dnd.end && inTimeRange(dnd.start, dnd.end) && kind !== "alarm") return;
    try {
      const ctx = this._ctx || (this._ctx = new (window.AudioContext || window.webkitAudioContext)());
      const notes = { talk_start: [[1047, 0, 0.08]], talk_in: [[784, 0, 0.12], [1047, 0.12, 0.2]], doorbell: [[659, 0, 0.35], [523, 0.38, 0.6]], chime: [[880, 0, 0.18], [1175, 0.16, 0.35]], timer: [[988, 0, 0.15], [988, 0.25, 0.15], [988, 0.5, 0.15], [1319, 0.75, 0.4]], alarm: [[880, 0, 0.25], [660, 0.3, 0.25], [880, 0.6, 0.25], [660, 0.9, 0.25], [880, 1.2, 0.25], [660, 1.5, 0.25]] }[kind] || [[880, 0, 0.2]];
      const t0 = ctx.currentTime + 0.02;
      notes.forEach(([f, start, len]) => {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = kind === "alarm" ? "square" : "sine";
        o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t0 + start);
        g.gain.exponentialRampToValueAtTime(0.25, t0 + start + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + start + len);
        o.connect(g).connect(ctx.destination);
        o.start(t0 + start);
        o.stop(t0 + start + len + 0.05);
      });
    } catch (e) {
      /* audio blocked */
    }
  }

  // ------------------------------------------------------------- alerts
  pushAlert(a) {
    const dnd = this.eff.dnd;
    const quiet = dnd && dnd.start && dnd.end && inTimeRange(dnd.start, dnd.end);
    if (quiet && a.level !== "critical") return;
    this.wake();
    const alert = { id: uid(), ...a, until: a.duration ? Date.now() + a.duration * 1000 : 0 };
    this.alerts = [...this.alerts.filter((x) => x.title !== a.title || x.message !== a.message), alert];
    if (a.sound) this._sound(a.sound === true ? "chime" : a.sound);
  }

  dismissAlert(id) {
    this.alerts = this.alerts.filter((a) => a.id !== id);
  }

  toast(msg) {
    this.toastMsg = msg;
    clearTimeout(this._toastT);
    this._toastT = setTimeout(() => (this.toastMsg = ""), 2600);
  }

  // ---------------------------------------------------------- navigation
  pageList() {
    const c = this.config || defaultConfig();
    const list = [{ key: "home", label: "Ev", icon: "mdi:home" }];
    const sec = c.security;
    if (sec.alarm || sec.entities.length || sec.cameras.length || sec.locks.length) list.push({ key: "security", label: "Güvenlik", icon: "mdi:shield-home" });
    if (c.vacuum.entities.length) list.push({ key: "vacuum", label: "Robot", icon: "mdi:robot-vacuum" });
    if (c.media.players.length) list.push({ key: "media", label: "Medya", icon: "mdi:music" });
    if (c.energy.power.length || c.energy.daily.length || c.energy.solar_power || c.energy.grid_power) list.push({ key: "energy", label: "Enerji", icon: "mdi:lightning-bolt" });
    if (c.climate.entities.length) list.push({ key: "climate", label: "İklim", icon: "mdi:thermostat" });
    if (c.calendar.calendars.length || c.calendar.todos.length) list.push({ key: "calendar", label: "Takvim", icon: "mdi:calendar-month" });
    list.push({ key: "kitchen", label: "Mutfak", icon: "mdi:timer-sand" });
    list.push({ key: "floorplan", label: "3D Ev", icon: "mdi:home-floor-3" });
    if (c.people.length) list.push({ key: "people", label: "Kişiler", icon: "mdi:account-group" });
    list.push({ key: "health", label: "Sağlık", icon: "mdi:heart-pulse" });
    c.pages.forEach((p) => list.push({ key: `page:${p.id}`, label: p.title, icon: p.icon || "mdi:view-dashboard" }));
    c.rooms.forEach((r) => list.push({ key: `room:${r.id}`, label: r.name, icon: r.icon, room: true }));
    return list;
  }

  _pageFromKey(key) {
    if (!key) return { page: "home" };
    if (key.startsWith("page:")) return { page: "page", id: key.slice(5) };
    if (key.startsWith("room:")) return { page: "room", id: key.slice(5) };
    if (this.config && this.config.rooms.some((r) => r.id === key)) return { page: "room", id: key };
    if (this.config && this.config.pages.some((p) => p.id === key)) return { page: "page", id: key };
    return { page: key };
  }

  go(page, id) {
    if (page === "settings" || page === "wizard") return this.requirePin(() => { this.view = { page, id }; this.loadBackups(); });
    this.view = { page, id };
    if (page === "calendar") this.loadCalendar();
    this.updateComplete.then(() => {
      const main = this.renderRoot.querySelector("main");
      if (main) main.scrollTo({ top: 0, behavior: "instant" });
    });
  }

  visibleRooms() {
    const f = this.eff.rooms_filter;
    return f ? this.config.rooms.filter((r) => f.includes(r.id)) : this.config.rooms;
  }

  // ------------------------------------------------------------ actions
  _onAction(e) {
    const { action, entityId, card } = e.detail;
    const kind = e.detail.kind;
    let act = action;
    if (act === "default") act = TOGGLEABLE.has(domainOf(entityId)) && !["climate", "media_player", "vacuum", "lock", "cover", "water_heater"].includes(domainOf(entityId)) ? "toggle" : "more-info";
    if (kind === "hold" && act === "more-info" && card && !card.hold) act = this.config.settings.hold_action === "default" ? "more-info" : this.config.settings.hold_action || "more-info";
    if (kind === "double" && (!card || !card.double)) act = this.config.settings.double_action || "none";
    if (act === "toggle") {
      if (domainOf(entityId) === "lock") return this.confirmAction(`${entityName(this._hass, entityId)} ${stateObj(this._hass, entityId).state === "locked" ? "açılsın" : "kilitlensin"} mi?`, () => toggle(this._hass, entityId));
      toggle(this._hass, entityId);
    } else if (act === "more-info") this.openMoreInfo(entityId);
    else if (act === "navigate") this.view = this._pageFromKey(card[kind].page);
    else if (act === "call-service" && card[kind].service) {
      const [d, s] = card[kind].service.split(".");
      let data = {};
      try { data = card[kind].data ? JSON.parse(card[kind].data) : {}; } catch (err) { this.toast("Servis verisi geçerli JSON değil"); return; }
      callService(this._hass, d, s, data, { entity_id: entityId });
    }
  }

  tapEntity(id) {
    const d = domainOf(id);
    if (TOGGLEABLE.has(d) && !["climate", "media_player", "vacuum", "lock", "cover", "camera"].includes(d)) toggle(this._hass, id);
    else this.openMoreInfo(id);
  }

  runEntity(id) {
    const d = domainOf(id);
    if (["scene", "script", "button", "input_button"].includes(d)) {
      toggle(this._hass, id);
      this.toast(`${entityName(this._hass, id)} çalıştırıldı`);
    } else this.tapEntity(id);
  }

  openMoreInfo(entityId) {
    this.openDialog({ type: domainOf(entityId) === "camera" ? "camera" : "more-info", entityId });
  }

  openNativeMoreInfo(entityId) {
    this.dialog = null;
    this.dispatchEvent(new CustomEvent("hass-more-info", { detail: { entityId }, bubbles: true, composed: true }));
  }

  openDialog(d) {
    this.wake();
    this.dialog = d;
  }

  closeDialog() {
    this.dialog = null;
  }

  confirmAction(text, fn) {
    this.dialog = { type: "confirm", text, fn, prev: this.dialog };
  }

  requirePin(fn) {
    const pin = this.config && this.config.settings.pin;
    if (!pin || this._pinOk) return fn();
    this.dialog = { type: "pin", next: fn, code: "" };
  }

  transferMedia(from, to) {
    const h = this._hass;
    const src = stateObj(h, from);
    if (h.services.music_assistant && h.services.music_assistant.transfer_queue) {
      callService(h, "music_assistant", "transfer_queue", { source_player: from, auto_play: true }, { entity_id: to });
    } else if (src && src.attributes.media_content_id) {
      callService(h, "media_player", "play_media", { media_content_id: src.attributes.media_content_id, media_content_type: src.attributes.media_content_type || "music" }, { entity_id: to })
        .then(() => callService(h, "media_player", "media_pause", {}, { entity_id: from }));
      if (src.attributes.volume_level !== undefined) callService(h, "media_player", "volume_set", { volume_level: src.attributes.volume_level }, { entity_id: to });
    } else {
      this.toast("Bu oynatıcı taşımayı desteklemiyor");
      return;
    }
    this.toast(`Müzik ${entityName(h, to)} hoparlörüne taşınıyor`);
  }

  groupVolume(players, level) {
    players.forEach((p) => callService(this._hass, "media_player", "volume_set", { volume_level: level }, { entity_id: p }));
  }

  playShortcut(s) {
    const player = s.player || this.config.media.players[0];
    if (!player || !s.media_content_id) return this.toast("Kısayolda oynatıcı ya da içerik yok");
    callService(this._hass, "media_player", "play_media", { media_content_id: s.media_content_id, media_content_type: s.media_content_type || "music" }, { entity_id: player });
    this.toast(`${s.name} çalıyor`);
  }

  phoneServices() {
    const notify = (this._hass && this._hass.services.notify) || {};
    return Object.keys(notify).filter((k) => k.startsWith("mobile_app_")).sort().map((k) => ({ id: k, name: this._phoneName(k) }));
  }

  _phoneName(service) {
    const slug = service.replace(/^mobile_app_/, "");
    const flat = (t) => String(t).toLocaleLowerCase("tr").replace(/ı/g, "i").normalize("NFKD").replace(/[^a-z0-9]/g, "");
    const key = flat(slug);
    const dev = Object.values(this._hass.devices || {}).find((d) => flat(d.name || "") === key || flat(d.name_by_user || "") === key);
    return dev ? dev.name_by_user || dev.name : slug.replace(/_/g, " ");
  }

  notifyPhones(phones, title, message) {
    (phones || []).forEach((p) => callService(this._hass, "notify", p, { title, message, data: { push: { sound: "default", "interruption-level": "time-sensitive" }, channel: "HorasanEv interkom", importance: "high", priority: "high", ttl: 0 } }));
  }

  announce(text, speak, screens, targets, phones) {
    if (!text) return;
    const s = this.config.settings;
    if (phones && phones.length) this.notifyPhones(phones, `Duyuru${this.tablet ? ` · ${this.tablet.name}` : ""}`, text);
    if (speak) {
      if (!s.tts_entity || !(s.announce_players || []).length) this.toast("Sesli duyuru için TTS ve hoparlör seç");
      else callService(this._hass, "tts", "speak", { media_player_entity_id: s.announce_players, message: text, cache: true }, { entity_id: s.tts_entity });
    }
    if (screens) this.broadcast({ type: "message", text, from_tablet: this.tablet && this.tablet.name }, targets.length ? targets : null);
    this.toast("Duyuru gönderildi");
  }

  broadcast(payload, targets) {
    return this.ws({ type: "horasanev/broadcast", payload, ...(targets ? { targets } : {}) });
  }

  timerAction(id, action, durationSec, name) {
    const msg = { type: "horasanev/timer", timer_id: id, action };
    if (durationSec) msg.duration = durationSec;
    if (name) msg.name = name;
    return this.ws(msg).catch((e) => this.toast(e.message || "Zamanlayıcı hatası"));
  }

  // --------------------------------------------------------- side data
  async loadCalendar(force) {
    if (!this.config) return;
    if (!force && this._calLoaded && Date.now() - this._calLoaded < 5 * 60 * 1000) return;
    this._calLoaded = Date.now();
    const colors = ["#ffb84d", "#4cd2ff", "#ff6b9a", "#7ee081", "#b48cff", "#ffd84d"];
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const end = new Date(start.getTime() + 14 * 86400000);
    const events = [];
    await Promise.all(this.config.calendar.calendars.map(async (cal, i) => {
      try {
        const res = await this._hass.callApi("GET", `calendars/${cal}?start=${encodeURIComponent(start.toISOString())}&end=${encodeURIComponent(end.toISOString())}`);
        res.forEach((ev) => events.push({ ...ev, _cal: cal, _color: colors[i % colors.length] }));
      } catch (e) { /* calendar not readable */ }
    }));
    events.sort((a, b) => new Date(a.start.dateTime || a.start.date) - new Date(b.start.dateTime || b.start.date));
    this.calendarEvents = events;
    const todos = {};
    await Promise.all(this.config.calendar.todos.map(async (t) => {
      try {
        const res = await this.ws({ type: "todo/item/list", entity_id: t });
        todos[t] = res.items || [];
      } catch (e) { todos[t] = []; }
    }));
    this.todoItems = todos;
    this.requestUpdate();
  }

  async addTodo(entityId, text) {
    await callService(this._hass, "todo", "add_item", { item: text }, { entity_id: entityId });
    this.loadCalendar(true);
  }

  async completeTodo(entityId, item, reopen) {
    await callService(this._hass, "todo", "update_item", { item: item.uid || item.summary, status: reopen ? "needs_action" : "completed" }, { entity_id: entityId });
    this.loadCalendar(true);
  }

  async loadBackups() {
    try {
      this.backups = await this.ws({ type: "horasanev/backups" });
      this.requestUpdate();
    } catch (e) { /* ignore */ }
  }

  // ------------------------------------------------------------- config
  saveConfig(cfg) {
    this.config = cfg;
    this._pendingSave = true;
    this._saveDebounced();
  }

  async _flushSave() {
    this._saveOrigin = uid();
    try {
      await this.ws({ type: "horasanev/save", config: this.config, origin: this._saveOrigin });
      this._syncLegacy();
    } catch (e) {
      this.toast(e.code === "unauthorized" ? "Paneli yalnız yöneticiler düzenleyebilir" : `Kaydedilemedi: ${e.message}`);
    }
    this._pendingSave = false;
  }

  _syncLegacy() {
    syncLegacyDashboard(this.hass, this.config).catch((e) => console.warn("HorasanEv old iPad dashboard:", e));
  }

  patchConfig(patch) {
    this.saveConfig({ ...this.config, ...patch });
  }

  patchSettings(patch) {
    this.patchConfig({ settings: { ...this.config.settings, ...patch } });
  }

  async saveTablet(id, patch) {
    try {
      const t = await this.ws({ type: "horasanev/tablet/save", tablet_id: id, data: patch });
      if (id === this.tabletId) this.tablet = t;
      this.tablets = { ...this.tablets, [id]: t };
    } catch (e) {
      this.toast(`Kaydedilemedi: ${e.message}`);
    }
  }

  saveRule(rule) {
    const list = this.config.automations || [];
    const exists = list.some((r) => r.id === rule.id);
    this.patchConfig({ automations: exists ? list.map((r) => (r.id === rule.id ? rule : r)) : [...list, rule] });
  }

  saveCard(pageId, card) {
    this.patchConfig({
      pages: this.config.pages.map((p) => {
        if (p.id !== pageId) return p;
        const exists = p.cards.some((c) => c.id === card.id);
        return { ...p, cards: exists ? p.cards.map((c) => (c.id === card.id ? card : c)) : [...p.cards, card] };
      }),
    });
  }

  moveCard(pageId, cardId, dir) {
    this.patchConfig({
      pages: this.config.pages.map((p) => {
        if (p.id !== pageId) return p;
        const cards = [...p.cards];
        const i = cards.findIndex((c) => c.id === cardId);
        const j = i + dir;
        if (j < 0 || j >= cards.length) return p;
        [cards[i], cards[j]] = [cards[j], cards[i]];
        return { ...p, cards };
      }),
    });
  }

  deleteCard(pageId, cardId) {
    this.patchConfig({ pages: this.config.pages.map((p) => (p.id === pageId ? { ...p, cards: p.cards.filter((c) => c.id !== cardId) } : p)) });
  }

  addPage() {
    const page = { id: "p_" + uid(), title: "Yeni sayfa", icon: "mdi:view-dashboard", cards: [] };
    this.patchConfig({ pages: [...this.config.pages, page] });
    this.view = { page: "page", id: page.id };
    this.editing = true;
  }

  addRoom() {
    const room = { id: "r_" + uid(), area_id: null, name: "Yeni oda", icon: "mdi:home-outline", entities: [], hidden: [], temp_sensor: null, humidity_sensor: null, motion_sensor: null };
    this.patchConfig({ rooms: [...this.config.rooms, room] });
    this.openDialog({ type: "edit-room", roomId: room.id });
  }

  updateRoom(id, patch) {
    this.patchConfig({ rooms: this.config.rooms.map((r) => (r.id === id ? { ...r, ...patch } : r)) });
  }

  moveRoom(id, dir) {
    const rooms = [...this.config.rooms];
    const i = rooms.findIndex((r) => r.id === id);
    const j = i + dir;
    if (j < 0 || j >= rooms.length) return;
    [rooms[i], rooms[j]] = [rooms[j], rooms[i]];
    this.patchConfig({ rooms });
  }

  moveEntity(roomId, id, dir) {
    const room = this.config.rooms.find((r) => r.id === roomId);
    const list = [...room.entities];
    const i = list.indexOf(id);
    const j = i + dir;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    this.updateRoom(roomId, { entities: list });
  }

  toggleHidden(roomId, id) {
    const room = this.config.rooms.find((r) => r.id === roomId);
    this.updateRoom(roomId, { hidden: room.hidden.includes(id) ? room.hidden.filter((x) => x !== id) : [...room.hidden, id] });
  }

  removeEntity(roomId, id) {
    const room = this.config.rooms.find((r) => r.id === roomId);
    this.updateRoom(roomId, { entities: room.entities.filter((x) => x !== id), hidden: room.hidden.filter((x) => x !== id) });
  }

  addEntityToRoom(roomId, id) {
    const room = this.config.rooms.find((r) => r.id === roomId);
    if (!room || room.entities.includes(id)) return;
    this.updateRoom(roomId, { entities: [...room.entities, id] });
  }

  exportConfig() {
    const blob = new Blob([JSON.stringify({ horasanev: VERSION, exported: new Date().toISOString(), config: this.config }, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `horasanev-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  async importConfig(file) {
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      const cfg = data.config || data;
      if (!cfg.rooms || !cfg.settings) throw new Error("format");
      this.confirmAction("İçe aktarılan ayarlar mevcut düzenin yerine geçsin mi? Mevcut düzen yedeklenir.", () => {
        this.saveConfig(this._migrate({ ...cfg, setup_done: true }));
        this.toast("Ayarlar içe aktarıldı");
      });
    } catch (e) {
      this.toast("Dosya HorasanEv ayarı değil");
    }
  }

  fullscreen() {
    const el = document.documentElement;
    if (document.fullscreenElement) document.exitFullscreen();
    else if (el.requestFullscreen) el.requestFullscreen().catch(() => this.toast("Tam ekran açılamadı"));
  }

  toggleHaSidebar() {
    this.dispatchEvent(new CustomEvent("hass-toggle-menu", { bubbles: true, composed: true }));
  }

  // ------------------------------------------------------------- pickers
  entityPicker(value, onChange, domains) {
    const listId = "el-" + (domains ? domains.join("-") : "all");
    return html`<span class="picker"><input list=${listId} placeholder="varlık seç…" .value=${value || ""} @change=${(e) => onChange(e.target.value.trim() || null)} />
      ${value && stateObj(this._hass, value) ? html`<small class="muted ellipsis">${entityName(this._hass, value)}</small>` : nothing}
      ${this._datalist(listId, domains)}</span>`;
  }

  multiPicker(values, onChange, domains) {
    const listId = "el-" + (domains ? domains.join("-") : "all");
    values = values || [];
    return html`<div class="multi">
      ${values.map((v) => html`<span class="chip">${stateObj(this._hass, v) ? entityName(this._hass, v) : v}<button @click=${() => onChange(values.filter((x) => x !== v))}><ha-icon icon="mdi:close" style="--mdc-icon-size:16px"></ha-icon></button></span>`)}
      <input list=${listId} placeholder="+ ekle" @change=${(e) => { const v = e.target.value.trim(); if (v && !values.includes(v)) onChange([...values, v]); e.target.value = ""; }} />
      ${this._datalist(listId, domains)}</div>`;
  }

  _datalist(id, domains) {
    this._dl = this._dl || {};
    const key = id + Object.keys(this._hass.states).length;
    if (!this._dl[key]) {
      const ids = Object.keys(this._hass.states).filter((e) => !domains || domains.includes(domainOf(e))).sort();
      this._dl[key] = html`<datalist id=${id}>${ids.map((e) => html`<option value=${e}>${entityName(this._hass, e)}</option>`)}</datalist>`;
    }
    return this._dl[key];
  }

  maintenanceRow(id) {
    const st = stateObj(this._hass, id);
    if (!st) return nothing;
    const unit = st.attributes.unit_of_measurement;
    const v = Number(st.state);
    let pct = null;
    if (unit === "%") pct = v;
    else if (unit === "h" || unit === "min" || unit === "s") pct = null;
    return html`<div class="bar-row" @click=${() => this.openMoreInfo(id)}><span class="ellipsis">${entityName(this._hass, id)}</span>
      <div class="bar">${pct !== null ? html`<div style="width:${pct}%;background:${pct < 15 ? "var(--hev-bad)" : pct < 35 ? "var(--hev-warn)" : "var(--hev-ok)"}"></div>` : nothing}</div><b>${formatState(this._hass, st)}</b></div>`;
  }

  weatherCard(entityId) {
    const id = entityId || this.config.settings.weather_entity;
    const st = id && stateObj(this._hass, id);
    if (!st) return html`<div class="card muted">Hava durumu seçilmedi</div>`;
    const a = st.attributes;
    return html`<div class="card weather-card" @click=${() => this.openMoreInfo(id)}>
      <div class="row"><ha-icon icon=${iconFor(st)} style="--mdc-icon-size:48px"></ha-icon>
        <div><div class="big-value">${formatNumber(a.temperature, 0)}${a.temperature_unit || "°"}</div><div class="muted">${formatState(this._hass, st)}</div></div></div>
      <div class="row wrap muted" style="margin-top:8px;font-size:13px">${a.humidity !== undefined ? html`<span>Nem %${a.humidity}</span>` : nothing}${a.wind_speed !== undefined ? html`<span>· Rüzgar ${formatNumber(a.wind_speed, 0)} ${a.wind_speed_unit || ""}</span>` : nothing}</div>
    </div>`;
  }

  // ---------------------------------------------------------- chips
  renderChips(skip = []) {
    const h = this._hass;
    const rooms = this.visibleRooms();
    const ids = rooms.flatMap((r) => r.entities.filter((e) => !r.hidden.includes(e)));
    return (this.config.home.chips || []).filter((c) => !skip.includes(c.kind)).map((c) => {
      let text = "", show = true, cls = "", target = null;
      if (c.kind === "lights_on") {
        const n = ids.filter((e) => domainOf(e) === "light" && stateObj(h, e) && stateObj(h, e).state === "on");
        show = n.length > 0; text = `${n.length} ${c.label || "açık ışık"}`; cls = "on";
        target = () => this.confirmAction(`${n.length} ışık kapatılsın mı?`, () => callService(h, "light", "turn_off", {}, { entity_id: n }));
      } else if (c.kind === "open_openings") {
        const n = ids.filter((e) => { const s = stateObj(h, e); return s && domainOf(e) === "binary_sensor" && OPENING_CLASSES.has(s.attributes.device_class) && s.state === "on"; });
        show = n.length > 0; text = `${n.length} ${c.label || "açık"}`; cls = "warn";
        target = () => this.go("security");
      } else if (c.kind === "playing") {
        const n = this.config.media.players.filter((p) => stateObj(h, p) && stateObj(h, p).state === "playing");
        show = n.length > 0; text = n.length === 1 ? stateObj(h, n[0]).attributes.media_title || entityName(h, n[0]) : `${n.length} ${c.label || "çalıyor"}`; cls = "on";
        target = () => this.go("media");
      } else if (c.kind === "kitchen_timers") {
        const act = Object.values(this.timers || {}).filter((t) => t.state === "active");
        show = act.length > 0;
        if (show) { const t = act.sort((a, b) => new Date(a.end) - new Date(b.end))[0]; text = `${t.name} ${duration((new Date(t.end) - Date.now()) / 1000)}`; }
        cls = "on"; target = () => this.go("kitchen");
      } else if (c.kind === "people_home") {
        const n = this.config.people.filter((p) => stateObj(h, p) && stateObj(h, p).state === "home");
        show = this.config.people.length > 0; text = `${n.length} evde`;
        target = () => this.go("people");
      } else if (c.kind === "entity") {
        const st = c.entity_id && stateObj(h, c.entity_id);
        if (!st) return nothing;
        if (c.only_state && st.state !== c.only_state) show = false;
        if (show && c.min_minutes && Date.now() - new Date(st.last_changed).getTime() < c.min_minutes * 60000) show = false;
        text = `${c.label ? c.label + " " : ""}${formatState(h, st)}`;
        if (domainOf(c.entity_id) === "timer" && st.state === "active" && st.attributes.finishes_at) text = `${c.label || entityName(h, c.entity_id)} ${duration((new Date(st.attributes.finishes_at) - Date.now()) / 1000)}`;
        cls = isActive(st) ? "on" : "";
        if (st.state === "triggered") cls = "bad";
        target = () => this.openMoreInfo(c.entity_id);
      }
      if (!show) return nothing;
      return html`<button class="chip ${cls}" @click=${target}><ha-icon icon=${c.icon || "mdi:information-outline"} style="--mdc-icon-size:18px"></ha-icon>${text}</button>`;
    });
  }

  safetyBanner() {
    const h = this._hass;
    const active = Object.keys(h.states).filter((id) => safetyKind(h, id) && h.states[id].state === "on");
    if (!active.length) return nothing;
    return html`<div class="safety-banner" @click=${() => this.go("security")}><ha-icon icon="mdi:alert-octagon"></ha-icon><div><b>Güvenlik uyarısı</b><div>${active.map((id) => entityName(h, id)).join(", ")}</div></div></div>`;
  }

  // ------------------------------------------------------------- render
  _themeVars() {
    const s = this.eff;
    let themeId = s.theme || "dark";
    if (this.config && this.config.settings.seasonal_themes && !(this.tablet && this.tablet.theme)) themeId = seasonalTheme() || themeId;
    const t = THEMES[themeId] || THEMES.dark;
    return Object.entries(t).filter(([k]) => !["name", "seasonal"].includes(k)).map(([k, v]) => `--hev-${k}:${v}`).join(";");
  }

  _weatherClass() {
    if (!this.config || !this.config.settings.live_weather_bg) return "";
    const st = this.config.settings.weather_entity && stateObj(this._hass, this.config.settings.weather_entity);
    if (!st) return "";
    return this.weatherKind(st);
  }

  weatherKind(st) {
    const map = { sunny: "sun", "clear-night": "night", partlycloudy: "cloud", cloudy: "cloud", fog: "fog", rainy: "rain", pouring: "rain", "lightning-rainy": "storm", lightning: "storm", snowy: "snow", "snowy-rainy": "snow", hail: "snow", windy: "wind", "windy-variant": "wind" };
    return "wx-" + (map[st.state] || "cloud");
  }

  weatherIcon(condition) {
    const map = { sunny: "sunny", "clear-night": "night", partlycloudy: "partly-cloudy", cloudy: "cloudy", fog: "fog", rainy: "rainy", pouring: "pouring", "lightning-rainy": "lightning-rainy", lightning: "lightning", snowy: "snowy", "snowy-rainy": "snowy-rainy", hail: "hail", windy: "windy", "windy-variant": "windy-variant" };
    return `mdi:weather-${map[condition] || "cloudy"}`;
  }

  // Hourly and daily forecast, pushed by Home Assistant while the panel is open.
  _watchForecast() {
    const id = this.config.settings.weather_entity;
    const st = id && stateObj(this._hass, id);
    const key = st && st.state !== "unavailable" ? id : null;
    if (key === this._fcKey || !this._hass.connection) return;
    this._stopForecast();
    this._fcKey = key;
    if (!key) return;
    this._fcUnsubs = [["daily", 1], ["hourly", 2]].filter(([, bit]) => supports(st, bit)).map(([type]) =>
      this._hass.connection.subscribeMessage((m) => {
        if (this._fcKey === key) this.forecast = { ...(this.forecast || {}), [type]: m.forecast || [] };
      }, { type: "weather/subscribe_forecast", forecast_type: type, entity_id: key }).catch((e) => console.warn("HorasanEv forecast:", e)));
  }

  _stopForecast() {
    (this._fcUnsubs || []).forEach((p) => p.then((u) => u && u()).catch(() => {}));
    this._fcUnsubs = [];
    this._fcKey = null;
    this.forecast = null;
  }

  render() {
    if (this.loadError) return html`<div class="fatal"><ha-icon icon="mdi:alert-circle"></ha-icon><p>${this.loadError}</p></div>`;
    if (!this._hass || !this.config) return html`<div class="fatal"><div class="spinner"></div><p>HorasanEv yükleniyor…</p></div>`;
    const s = this.config.settings;
    const night = s.night.enabled && inTimeRange(s.night.start, s.night.end);
    const perf = s.performance_mode;
    if (perf) this.setAttribute("perf", ""); else this.removeAttribute("perf");
    const wide = window.innerWidth >= 900 && !this.narrow;
    // Behind an opaque screensaver nothing is drawn: no animations, no camera streams, less power.
    if (this.saver && this._saverStyle() !== "dim" && this.view.page !== "wizard")
      return html`<div class="app" style=${this._themeVars()}>${this._screensaver()}${this._alerts()}${talkOverlay(this)}</div>`;
    const wx = perf ? "" : this._weatherClass();
    return html`<div class="app ${night ? "night" : ""} ${wide ? "wide" : "narrow"} ${wx}" style=${this._themeVars()} @hev-action=${this._onAction}>
      ${wx ? html`<div class="wx-bg ${wx}">${skyEffects(this, wx)}</div>` : nothing}
      ${this.view.page === "wizard" ? html`<main class="wizard-main">${wizardView(this)}</main>` : html`
        ${wide ? this._rail() : nothing}
        <div class="content">
          ${this._topbar()}
          <main class=${this.view.page === "home" ? "fit" : ""}>${this._page()}</main>
        </div>
        ${!wide ? this._bottomNav() : nothing}
      `}
      ${this._alerts()}
      ${this.dialog ? this._dialog() : nothing}
      ${this.saver ? this._screensaver() : nothing}
      ${this.locked ? this._lockScreen() : nothing}
      ${this.cleaningUntil ? html`<div class="cleaning" @pointerdown=${(e) => e.stopPropagation()}><ha-icon icon="mdi:spray-bottle"></ha-icon><h2>Temizlik modu</h2><p>Ekranı silebilirsin. Dokunmalar ${Math.ceil((this.cleaningUntil - Date.now()) / 1000)} saniye kilitli.</p></div>` : nothing}
      ${talkOverlay(this)}
      ${this.identify ? html`<div class="identify"><ha-icon icon="mdi:tablet"></ha-icon><h1>${this.tablet ? this.tablet.name : ""}</h1></div>` : nothing}
      ${this.toastMsg ? html`<div class="toast">${this.toastMsg}</div>` : nothing}
    </div>`;
  }

  _rail() {
    const pages = this.pageList().filter((p) => !p.room);
    const cur = this._curKey();
    return html`<nav class="rail">
      <div class="brand"><ha-icon icon="mdi:home-heart"></ha-icon><span>HorasanEv</span></div>
      ${pages.map((p) => html`<button class="rail-btn ${cur === p.key ? "sel" : ""}" @click=${() => this.go(...this._keyToGo(p.key))}><ha-icon icon=${p.icon}></ha-icon><span>${p.label}</span></button>`)}
      <div style="flex:1"></div>
      <button class="rail-btn ${cur === "settings" ? "sel" : ""}" @click=${() => this.go("settings")}><ha-icon icon="mdi:cog"></ha-icon><span>Ayarlar</span></button>
    </nav>`;
  }

  _bottomNav() {
    const pages = this.pageList().filter((p) => !p.room);
    const cur = this._curKey();
    const main = pages.slice(0, 4);
    return html`<nav class="bottom">
      ${main.map((p) => html`<button class=${cur === p.key ? "sel" : ""} @click=${() => this.go(...this._keyToGo(p.key))}><ha-icon icon=${p.icon}></ha-icon><span>${p.label}</span></button>`)}
      <button class=${this.dialog && this.dialog.type === "menu" ? "sel" : ""} @click=${() => this.openDialog({ type: "menu" })}><ha-icon icon="mdi:dots-grid"></ha-icon><span>Daha</span></button>
    </nav>`;
  }

  _curKey() {
    const v = this.view;
    if (v.page === "page") return `page:${v.id}`;
    if (v.page === "room") return `room:${v.id}`;
    return v.page;
  }

  _keyToGo(key) {
    const v = this._pageFromKey(key);
    return [v.page, v.id];
  }

  // The home page has its own clock and weather, so its top bar greets and shows who is in.
  _homeHead() {
    const people = this.config.people.map((p) => stateObj(this._hass, p)).filter(Boolean).slice(0, 5);
    return html`<div class="home-head"><h1>${greeting()}</h1>
      <div class="who">${people.map((st) => {
        const name = entityName(this._hass, st.entity_id);
        const label = `${name}: ${st.state === "home" ? "evde" : "dışarıda"}`;
        return html`<button class=${st.state === "home" ? "in" : ""} title=${label} aria-label=${label} @click=${() => this.go("people")}>${st.attributes.entity_picture ? html`<img src=${st.attributes.entity_picture} alt="" />` : name.charAt(0)}</button>`;
      })}</div></div>`;
  }

  _topbar() {
    const w = this.config.settings.weather_entity && stateObj(this._hass, this.config.settings.weather_entity);
    const home = this.view.page === "home";
    return html`<header class="topbar">
      ${home ? this._homeHead() : html`<div class="tb-time"><div class="tb-clock">${this.clock}</div><div class="tb-date">${this.dateText}</div></div>`}
      ${w && !home ? html`<button class="tb-weather" @click=${() => this.openMoreInfo(w.entity_id)}><ha-icon icon=${iconFor(w)}></ha-icon><b>${formatNumber(w.attributes.temperature, 0)}°</b><span class="muted">${formatState(this._hass, w)}</span></button>` : nothing}
      <div class="grow"></div>
      <div class="tb-actions">
        <button class="btn icon" title="Ara / Assist" @click=${() => this.openDialog({ type: "assist", query: "" })}><ha-icon icon="mdi:magnify"></ha-icon></button>
        ${this.config.settings.talk_enabled !== false ? talkButton(this, { label: "Bas konuş (bütün ekranlar ve hoparlörler)" }) : nothing}
        <button class="btn icon" title="Duyuru" @click=${() => this.openDialog({ type: "announce" })}><ha-icon icon="mdi:bullhorn-outline"></ha-icon></button>
        <button class="btn icon" title="Temizlik modu" @click=${() => (this.cleaningUntil = Date.now() + 30000)}><ha-icon icon="mdi:spray-bottle"></ha-icon></button>
        ${this.config.settings.pin ? html`<button class="btn icon" title="Paneli kilitle" @click=${() => { this.locked = true; this._pinOk = false; }}><ha-icon icon="mdi:lock-outline"></ha-icon></button>` : nothing}
        ${["home", "room", "page"].includes(this.view.page) ? html`<button class="btn icon ${this.editing ? "on" : ""}" title="Düzenle" @click=${() => (this.editing ? (this.editing = false) : this.requirePin(() => (this.editing = true)))}><ha-icon icon=${this.editing ? "mdi:check" : "mdi:pencil-outline"}></ha-icon></button>` : nothing}
      </div>
    </header>`;
  }

  _page() {
    const v = this.view;
    switch (v.page) {
      case "room": return roomView(this, v.id);
      case "security": return securityView(this);
      case "vacuum": return vacuumView(this);
      case "media": return mediaView(this);
      case "energy": return energyView(this);
      case "climate": return climateView(this);
      case "calendar": return calendarView(this);
      case "kitchen": return kitchenView(this);
      case "floorplan": return floorplanView(this);
      case "people": return peopleView(this);
      case "health": return healthView(this);
      case "page": return customPageView(this, v.id);
      case "settings": return settingsView(this);
      default: return homeView(this);
    }
  }

  _alerts() {
    if (!this.alerts.length) return nothing;
    const a = this.alerts[this.alerts.length - 1];
    return html`<div class="alert-overlay ${a.level}">
      <div class="alert-box">
        <ha-icon icon=${a.icon || (a.level === "critical" ? "mdi:alert-octagon" : a.level === "warning" ? "mdi:alert" : "mdi:bell-ring")} style="--mdc-icon-size:64px"></ha-icon>
        <h1>${a.title}</h1>${a.message ? html`<p>${a.message}</p>` : nothing}
        ${this.alerts.length > 1 ? html`<small class="muted">+${this.alerts.length - 1} uyarı daha</small>` : nothing}
        <div class="row" style="justify-content:center;margin-top:18px;gap:12px">
          ${a.entity_id ? html`<button class="btn" @click=${() => { this.dismissAlert(a.id); this.openMoreInfo(a.entity_id); }}>Cihazı aç</button>` : nothing}
          ${a.page ? html`<button class="btn" @click=${() => { this.dismissAlert(a.id); this.go(a.page); }}>Sayfaya git</button>` : nothing}
          ${a.talk ? html`<button class="btn" @click=${() => playClip(this, a.talk)}><ha-icon icon="mdi:play"></ha-icon>Dinle</button>${talkButton(this, { targets: a.talk.sender ? [a.talk.sender] : null, big: true, label: "Bas cevapla" })}` : nothing}
          <button class="btn primary" @click=${() => this.dismissAlert(a.id)}>Tamam</button>
        </div>
      </div></div>`;
  }

  _dialog() {
    const d = this.dialog;
    const close = () => this.closeDialog();
    let body;
    let cls = "";
    switch (d.type) {
      case "more-info":
        body = html`<hev-more-info .app=${this} entity-id=${d.entityId} .st=${stateObj(this._hass, d.entityId)}></hev-more-info>`;
        break;
      case "camera": {
        cls = "wide";
        const left = d.until ? Math.max(0, Math.ceil((d.until - Date.now()) / 1000)) : null;
        body = html`<div class="row between"><h2>${d.doorbell ? "Kapıda biri var" : entityName(this._hass, d.entityId)}</h2>${left !== null ? html`<span class="muted">${left} sn</span>` : nothing}</div>
          <img class="cam-live" src=${cameraUrl(this._hass, d.entityId, true)} alt="Kamera" />
          <div class="row" style="justify-content:center;margin-top:12px;gap:12px">
            ${d.lock ? html`<button class="btn primary" @click=${() => { const dm = domainOf(d.lock); if (dm === "lock") callService(this._hass, "lock", "unlock", {}, { entity_id: d.lock }); else toggle(this._hass, d.lock); this.toast("Kapı açılıyor"); }}><ha-icon icon="mdi:lock-open-variant"></ha-icon>Kapıyı aç</button>` : nothing}
            <button class="btn" @click=${() => (d.until = null) || this.requestUpdate()}><ha-icon icon="mdi:pin"></ha-icon>Açık tut</button>
            <button class="btn" @click=${close}>Kapat</button>
          </div>`;
        break;
      }
      case "confirm":
        cls = "small";
        body = html`<h2>Emin misin?</h2><p>${d.text}</p><div class="row" style="justify-content:flex-end;gap:10px"><button class="btn" @click=${() => (this.dialog = d.prev || null)}>Vazgeç</button><button class="btn primary" @click=${() => { this.dialog = d.prev || null; d.fn(); }}>Evet</button></div>`;
        break;
      case "pin":
        cls = "small";
        body = this._pinPad(d, () => { this._pinOk = true; setTimeout(() => (this._pinOk = false), 5 * 60 * 1000); this.dialog = null; d.next(); });
        break;
      case "edit-room": body = roomDialog(this, d); break;
      case "add-entity": body = addEntityDialog(this, d); break;
      case "edit-card": body = cardDialog(this, d); cls = "wide"; break;
      case "edit-page": body = pageDialog(this, d); cls = "small"; break;
      case "edit-rule": body = ruleDialog(this, d); cls = "wide"; break;
      case "announce": body = announceDialog(this, d); break;
      case "edit-tablet": body = html`<h2>Tablet ayarları</h2>${tabletForm(this, this.tablets[d.tabletId], d.tabletId === this.tabletId)}<div class="row" style="justify-content:flex-end"><button class="btn primary" @click=${close}>Tamam</button></div>`; break;
      case "assist": body = this._assist(d); break;
      case "menu":
        body = html`<h2>Sayfalar</h2><div class="menu-grid">${this.pageList().map((p) => html`<button class="menu-btn" @click=${() => { close(); this.go(...this._keyToGo(p.key)); }}><ha-icon icon=${p.icon}></ha-icon><span>${p.label}</span></button>`)}
          <button class="menu-btn" @click=${() => { close(); this.go("settings"); }}><ha-icon icon="mdi:cog"></ha-icon><span>Ayarlar</span></button></div>`;
        break;
      default:
        body = nothing;
    }
    return html`<div class="dialog-backdrop" @click=${(e) => e.target === e.currentTarget && close()}>
      <div class="dialog ${cls}" role="dialog" aria-modal="true"><button class="dialog-x" @click=${close} aria-label="Kapat"><ha-icon icon="mdi:close"></ha-icon></button>${body}</div></div>`;
  }

  _pinPad(d, ok) {
    const press = (k) => {
      if (k === "C") d.code = "";
      else if (k === "⌫") d.code = d.code.slice(0, -1);
      else d.code += k;
      if (d.code === this.config.settings.pin) ok();
      else if (d.code.length >= this.config.settings.pin.length + 2) { d.code = ""; this.toast("PIN yanlış"); }
      this.requestUpdate();
    };
    return html`<h2 style="text-align:center">PIN</h2><div class="keypad-code">${"•".repeat(d.code.length) || " "}</div>
      <div class="keypad">${[1, 2, 3, 4, 5, 6, 7, 8, 9, "C", 0, "⌫"].map((k) => html`<button class="btn" @click=${() => press(String(k))}>${k}</button>`)}</div>`;
  }

  _lockScreen() {
    const d = this._lockPad || (this._lockPad = { code: "" });
    return html`<div class="lockscreen"><div class="tb-clock" style="font-size:64px">${this.clock}</div><div class="muted">${this.dateText}</div>
      <div class="card" style="margin-top:24px;width:320px">${this._pinPad(d, () => { this.locked = false; this._lockPad = null; })}</div></div>`;
  }

  _screensaver() {
    const ss = this.eff.screensaver || {};
    const style = this._saverStyle();
    const w = this.config.settings.weather_entity && stateObj(this._hass, this.config.settings.weather_entity);
    const photos = ss.photos || [];
    const photo = style === "photo" && photos.length ? photos[(this._photoIndex || 0) % photos.length] : null;
    return html`<div class="saver ${style}" style=${style === "dim" ? `background:rgba(0,0,0,${1 - (ss.dim ?? 0.15)})` : ""} @pointerdown=${(e) => { e.stopPropagation(); e.preventDefault(); this.wake(); }}>
      ${photo ? html`<div class="saver-photo" style="background-image:url('${photo}')"></div>` : nothing}
      ${style !== "black" ? html`<div class="saver-info">
        <div class="saver-clock">${this.clock}</div><div class="saver-date">${this.dateText}</div>
        ${w ? html`<div class="saver-wx"><ha-icon icon=${iconFor(w)}></ha-icon>${formatNumber(w.attributes.temperature, 0)}° · ${formatState(this._hass, w)}</div>` : nothing}
        <div class="saver-chips">${this.renderChips()}</div>
      </div>` : nothing}
    </div>`;
  }

  _assist(d) {
    const h = this._hass;
    const q = (d.query || "").toLowerCase();
    const matches = q.length > 1 ? Object.keys(h.states).filter((id) => id.includes(q) || entityName(h, id).toLowerCase().includes(q)).slice(0, 12) : [];
    const send = async () => {
      if (!d.query) return;
      d.busy = true;
      this.requestUpdate();
      try {
        const res = await this.ws({ type: "conversation/process", text: d.query, language: h.language || "tr", conversation_id: d.conv || undefined });
        d.conv = res.conversation_id;
        d.answer = (res.response && res.response.speech && res.response.speech.plain && res.response.speech.plain.speech) || "Tamam.";
      } catch (e) {
        d.answer = `Assist hatası: ${e.message}`;
      }
      d.busy = false;
      this.requestUpdate();
    };
    return html`<h2>Ara ya da söyle</h2>
      <form class="row" @submit=${(e) => { e.preventDefault(); send(); }}>
        <input class="grow" autofocus placeholder="ör. salon ışığını aç, ya da cihaz ara" .value=${d.query || ""} @input=${(e) => { d.query = e.target.value; this.requestUpdate(); }} />
        <button class="btn primary" ?disabled=${d.busy}><ha-icon icon="mdi:send"></ha-icon></button></form>
      ${d.answer ? html`<div class="card" style="margin-top:12px"><ha-icon icon="mdi:robot-happy-outline"></ha-icon> ${d.answer}</div>` : nothing}
      ${matches.length ? html`<div class="section-title">Cihazlar</div>${matches.map((id) => html`<button class="list-item" style="width:100%;text-align:left" @click=${() => this.openMoreInfo(id)}><ha-icon icon=${iconFor(stateObj(h, id))}></ha-icon><span class="grow ellipsis">${entityName(h, id)}</span><span class="muted">${formatState(h, stateObj(h, id))}</span></button>`)}` : nothing}`;
  }
}

customElements.define("horasanev-panel", HorasanEvPanel);

// Lovelace card that shows the whole panel. The Companion app's kiosk mode only lists
// dashboards, so HorasanEv also lives on a dashboard made of this one card.
class HorasanEvCard extends HTMLElement {
  setConfig() {}
  set hass(hass) {
    if (!this._panel) {
      this.style.cssText = "display:block;height:100vh;height:100dvh";
      this._panel = document.createElement("horasanev-panel");
      this._panel.style.cssText = "display:block;height:100%";
      this._panel.narrow = window.innerWidth < 870;
      this.appendChild(this._panel);
    }
    this._panel.hass = hass;
  }
  getCardSize() {
    return 12;
  }
}
if (!customElements.get("horasanev-card")) customElements.define("horasanev-card", HorasanEvCard);

const KIOSK_DASHBOARD = "horasanev-kiosk";

// Create the kiosk dashboard once, from an admin's browser (the API needs an admin).
export async function ensureKioskDashboard(hass) {
  if (!hass || !hass.user || !hass.user.is_admin) return;
  const list = await hass.callWS({ type: "lovelace/dashboards/list" });
  if (list.some((d) => d.url_path === KIOSK_DASHBOARD)) return;
  await hass.callWS({ type: "lovelace/dashboards/create", url_path: KIOSK_DASHBOARD, title: "HorasanEv Kiosk", icon: "mdi:home-heart", show_in_sidebar: false, require_admin: false, mode: "storage" });
  await hass.callWS({ type: "lovelace/config/save", url_path: KIOSK_DASHBOARD, config: { views: [{ title: "HorasanEv", path: "ev", type: "panel", cards: [{ type: "custom:horasanev-card" }] }] } });
}
