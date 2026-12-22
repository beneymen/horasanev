// Device tiles and their detail windows. Each device shows only what it can do.
import { LitElement, html, nothing } from "lit";
import {
  TOGGLEABLE, callService, cameraUrl, domainOf, duration, entityName, formatNumber, formatState, isActive,
  isUnavailable, parseDuration, pictureOf, stateObj, supports, toggle,
} from "./ha.js";
import "./graph.js";

// ------------------------------------------------------------------ icons
const DC_ICONS = {
  temperature: "mdi:thermometer", humidity: "mdi:water-percent", power: "mdi:flash", energy: "mdi:lightning-bolt",
  carbon_dioxide: "mdi:molecule-co2", pm25: "mdi:blur", pm10: "mdi:blur", illuminance: "mdi:brightness-5",
  battery: "mdi:battery", pressure: "mdi:gauge", timestamp: "mdi:clock-outline", duration: "mdi:timer-outline",
  monetary: "mdi:cash", gas: "mdi:meter-gas", water: "mdi:water", aqi: "mdi:air-filter", volatile_organic_compounds: "mdi:air-filter",
};
const BIN_ICONS = {
  door: ["mdi:door-closed", "mdi:door-open"], window: ["mdi:window-closed", "mdi:window-open"],
  garage_door: ["mdi:garage", "mdi:garage-open"], opening: ["mdi:square-outline", "mdi:square-off-outline"],
  motion: ["mdi:motion-sensor-off", "mdi:motion-sensor"], occupancy: ["mdi:home-outline", "mdi:home-account"],
  presence: ["mdi:account-off-outline", "mdi:account"], moisture: ["mdi:water-off", "mdi:water-alert"],
  smoke: ["mdi:smoke-detector", "mdi:smoke-detector-alert"], gas: ["mdi:gas-cylinder", "mdi:alert"],
  carbon_monoxide: ["mdi:molecule-co", "mdi:alert"], safety: ["mdi:shield-check", "mdi:shield-alert"],
  lock: ["mdi:lock", "mdi:lock-open"], vibration: ["mdi:vibrate-off", "mdi:vibrate"], tamper: ["mdi:check", "mdi:alert"],
  problem: ["mdi:check-circle", "mdi:alert-circle"], running: ["mdi:stop", "mdi:play"], plug: ["mdi:power-plug-off", "mdi:power-plug"],
};
const DOMAIN_ICONS = {
  light: ["mdi:lightbulb-outline", "mdi:lightbulb-on"], switch: ["mdi:toggle-switch-off-outline", "mdi:toggle-switch"],
  fan: ["mdi:fan-off", "mdi:fan"], cover: ["mdi:window-shutter", "mdi:window-shutter-open"],
  climate: ["mdi:thermostat", "mdi:thermostat"], media_player: ["mdi:speaker", "mdi:speaker-play"],
  lock: ["mdi:lock", "mdi:lock-open-variant"], camera: ["mdi:cctv", "mdi:cctv"], vacuum: ["mdi:robot-vacuum", "mdi:robot-vacuum"],
  alarm_control_panel: ["mdi:shield-off-outline", "mdi:shield-lock"], humidifier: ["mdi:air-humidifier-off", "mdi:air-humidifier"],
  water_heater: ["mdi:water-boiler-off", "mdi:water-boiler"], valve: ["mdi:valve-closed", "mdi:valve-open"],
  scene: ["mdi:palette", "mdi:palette"], script: ["mdi:script-text", "mdi:script-text-play"],
  input_boolean: ["mdi:toggle-switch-off-outline", "mdi:toggle-switch"], timer: ["mdi:timer-outline", "mdi:timer"],
  siren: ["mdi:alarm-light-off", "mdi:alarm-light"], person: ["mdi:account-outline", "mdi:account"],
  weather: ["mdi:weather-partly-cloudy", "mdi:weather-partly-cloudy"], button: ["mdi:gesture-tap-button", "mdi:gesture-tap-button"],
  calendar: ["mdi:calendar", "mdi:calendar"], todo: ["mdi:clipboard-list", "mdi:clipboard-list"],
  lawn_mower: ["mdi:robot-mower", "mdi:robot-mower"], sensor: ["mdi:eye", "mdi:eye"], binary_sensor: ["mdi:checkbox-blank-circle-outline", "mdi:checkbox-marked-circle"],
  number: ["mdi:ray-vertex", "mdi:ray-vertex"], input_number: ["mdi:ray-vertex", "mdi:ray-vertex"], select: ["mdi:format-list-bulleted", "mdi:format-list-bulleted"],
  event: ["mdi:bell-outline", "mdi:bell-ring"], automation: ["mdi:robot-off", "mdi:robot"], update: ["mdi:package", "mdi:package-up"],
};

export function iconFor(st, override) {
  if (override) return override;
  if (!st) return "mdi:help-circle-outline";
  if (st.attributes.icon) return st.attributes.icon;
  const d = domainOf(st.entity_id);
  const dc = st.attributes.device_class;
  const active = isActive(st);
  if (d === "binary_sensor" && BIN_ICONS[dc]) return BIN_ICONS[dc][st.state === "on" ? 1 : 0];
  if (d === "sensor" && DC_ICONS[dc]) return DC_ICONS[dc];
  if (d === "cover" && dc === "garage") return active ? "mdi:garage-open" : "mdi:garage";
  if (d === "cover" && (dc === "curtain" || dc === "blind")) return active ? "mdi:curtains" : "mdi:curtains-closed";
  if (d === "media_player" && dc === "tv") return "mdi:television";
  if (d === "switch" && dc === "outlet") return active ? "mdi:power-socket-eu" : "mdi:power-socket-eu";
  const pair = DOMAIN_ICONS[d];
  return pair ? pair[active ? 1 : 0] : "mdi:checkbox-blank-circle-outline";
}

// ------------------------------------------------------------------ tile
class HevTile extends LitElement {
  static properties = {
    entityId: { attribute: "entity-id" },
    st: { attribute: false },
    card: { attribute: false },
    stripName: { attribute: false },
    editing: { type: Boolean },
    _level: { state: true },
  };

  createRenderRoot() {
    return this;
  }

  // What a horizontal drag on this tile changes, as a percentage. Null when there is nothing to set.
  _slider() {
    const st = this.st;
    if (!st || st.state === "unavailable" || this.editing) return null;
    const a = st.attributes;
    const target = { entity_id: this.entityId };
    const call = (domain, service, data) => callService(this.hass, domain, service, data, target);
    switch (domainOf(this.entityId)) {
      case "light":
        if (!(a.supported_color_modes || []).some((m) => !["onoff", "unknown"].includes(m))) return null;
        return { live: true, drag: true, label: "Parlaklık", value: st.state === "on" ? Math.max(1, Math.round(((a.brightness || 0) / 255) * 100)) : 0, set: (v) => (v ? call("light", "turn_on", { brightness_pct: v }) : call("light", "turn_off", {})) };
      case "fan":
        if (!supports(st, 1)) return null;
        return { label: "Hız", value: st.state === "on" ? a.percentage || 0 : 0, set: (v) => call("fan", "set_percentage", { percentage: v }) };
      case "cover":
        if (!supports(st, 4)) return null;
        return { label: "Açıklık", value: a.current_position || 0, set: (v) => call("cover", "set_cover_position", { position: v }) };
      case "media_player":
        if (!supports(st, 4) || a.volume_level === undefined) return null;
        return { live: true, label: "Ses", value: Math.round(a.volume_level * 100), set: (v) => call("media_player", "volume_set", { volume_level: v / 100 }) };
      default:
        return null;
    }
  }

  _send(slider, value, final) {
    if (!final && (!slider.live || Date.now() - (this._sentAt || 0) < 250)) return;
    if (this._sent === value) return;
    this._sentAt = Date.now();
    this._sent = value;
    Promise.resolve(slider.set(value)).catch(() => (this._level = null));
  }

  // Keep the chosen level on screen until the device reports back.
  _settle() {
    clearTimeout(this._levelT);
    this._levelT = setTimeout(() => (this._level = null), 2500);
  }

  _barValue(e) {
    const box = this.querySelector(".tile-slider").getBoundingClientRect();
    return Math.max(0, Math.min(100, Math.round(((e.clientX - box.left) / box.width) * 100)));
  }

  _key(e) {
    const slider = this._slider();
    const step = { ArrowRight: 5, ArrowUp: 5, ArrowLeft: -5, ArrowDown: -5 }[e.key];
    if (!slider || !step) return;
    e.preventDefault();
    const from = this._level !== null && this._level !== undefined ? this._level : slider.value;
    this._level = Math.max(0, Math.min(100, from + step));
    this._send(slider, this._level, true);
    this._settle();
  }

  _emit(kind) {
    const card = this.card || {};
    const action = (card[kind] && card[kind].action) || (kind === "tap" ? "default" : kind === "hold" ? "more-info" : "none");
    this.dispatchEvent(new CustomEvent("hev-action", { bubbles: true, composed: true, detail: { action, entityId: this.entityId, card, kind } }));
  }

  _down(e) {
    if (this.editing) return;
    if (e.button && e.button !== 0) return;
    this._held = false;
    this._sx = e.clientX;
    this._sy = e.clientY;
    this._onBar = !!(e.target.closest && e.target.closest(".tile-slider"));
    this._drag = null;
    this._pressed = true;
    clearTimeout(this._holdT);
    if (this._onBar) return;
    this._holdT = setTimeout(() => {
      this._held = true;
      if (navigator.vibrate) navigator.vibrate(15);
      this._emit("hold");
    }, 520);
  }
  _move(e) {
    if (!this._pressed) return;
    const dx = e.clientX - this._sx;
    const dy = e.clientY - this._sy;
    if (Math.abs(dx) > 12 || Math.abs(dy) > 12) clearTimeout(this._holdT);
    if (!this._drag) {
      if (this._held || Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(dy)) return;
      const slider = this._slider();
      if (!slider || !(this._onBar || slider.drag)) return;
      this._drag = { slider, from: this._level !== null && this._level !== undefined ? this._level : slider.value, x: e.clientX };
      this._sent = undefined;
      clearTimeout(this._levelT);
      try { e.currentTarget.setPointerCapture(e.pointerId); } catch (err) { /* pointer already gone */ }
    }
    const width = this.getBoundingClientRect().width || 1;
    this._level = this._onBar ? this._barValue(e) : Math.max(0, Math.min(100, Math.round(this._drag.from + ((e.clientX - this._drag.x) / width) * 110)));
    this._send(this._drag.slider, this._level, false);
  }
  _cancel() {
    clearTimeout(this._holdT);
    this._pressed = false;
    if (this._drag) this._level = null;
    this._drag = null;
  }
  _up(e) {
    if (this.editing || !this._pressed) return;
    this._pressed = false;
    clearTimeout(this._holdT);
    if (this._drag) {
      this._send(this._drag.slider, this._level, true);
      this._drag = null;
      this._settle();
      return;
    }
    if (this._onBar) {
      const slider = this._slider();
      if (!slider || Math.abs(e.clientY - this._sy) > 12) return;
      this._sent = undefined;
      this._level = Math.max(1, this._barValue(e));
      this._send(slider, this._level, true);
      this._settle();
      return;
    }
    if (Math.abs(e.clientX - this._sx) > 12 || Math.abs(e.clientY - this._sy) > 12) return;
    if (this._held) return;
    const card = this.card || {};
    const hasDouble = card.double && card.double.action && card.double.action !== "none";
    if (!hasDouble) return this._emit("tap");
    if (this._tapT) {
      clearTimeout(this._tapT);
      this._tapT = null;
      this._emit("double");
    } else {
      this._tapT = setTimeout(() => {
        this._tapT = null;
        this._emit("tap");
      }, 260);
    }
  }

  render() {
    const st = this.st;
    const id = this.entityId;
    const d = domainOf(id);
    const card = this.card || {};
    const name = card.name || (this.hass ? entityName(this.hass, id, this.stripName) : id);
    // Some lights never report a state ("unknown") but still take commands.
    const unavailable = isUnavailable(st) && !(d === "light" && st && st.state === "unknown");
    const slider = this._slider();
    const touched = this._level !== null && this._level !== undefined;
    const level = slider ? (touched ? this._level : slider.value) : 0;
    const active = slider && slider.drag && touched ? level > 0 : isActive(st);
    const rgb = d === "light" && st && st.attributes.rgb_color ? `rgb(${st.attributes.rgb_color.join(",")})` : null;
    const alertState = d === "binary_sensor" && st && st.state === "on" && ["smoke", "gas", "carbon_monoxide", "moisture", "safety"].includes(st.attributes.device_class);
    const pic = d === "media_player" && st && st.state === "playing" ? pictureOf(this.hass, st) : "";
    return html`<div
      class="tile ${active ? "active" : ""} ${unavailable ? "unavail" : ""} ${alertState ? "alert" : ""} ${card.size === 2 ? "wide" : ""} ${slider ? "has-slider" : ""} ${slider && slider.drag ? "can-drag" : ""} d-${d}"
      style=${rgb && active ? `--tile-on:${rgb}` : ""}
      @pointerdown=${this._down} @pointermove=${this._move} @pointerup=${this._up} @pointercancel=${this._cancel} @pointerleave=${() => { if (!this._drag) this._cancel(); }}
      @contextmenu=${(e) => e.preventDefault()}
    >
      ${pic ? html`<div class="tile-art" style="background-image:url('${pic}')"></div>` : nothing}
      <div class="tile-top">
        <span class="tile-icon"><ha-icon icon=${iconFor(st, card.icon)}></ha-icon></span>
        ${this._quick(d, st)}
      </div>
      <div class="tile-name ellipsis">${name}</div>
      <div class="tile-state ellipsis">${d === "light" && st && st.state !== "unavailable" ? (active ? "Açık" : st.state === "unknown" && !touched ? "Durum bildirmiyor" : "Kapalı") : formatState(this.hass, st)}</div>
      ${slider ? html`<div class="tile-slider" role="slider" tabindex="0" aria-label=${`${name} ${slider.label}`} aria-valuemin="0" aria-valuemax="100" aria-valuenow=${level} @keydown=${this._key}>
        <div style="width:${level}%"></div><span>${slider.label}</span><b>%${level}</b></div>` : nothing}
      ${this.editing ? html`<div class="tile-edit"><ha-icon icon="mdi:drag"></ha-icon></div>` : nothing}
    </div>`;
  }

  _quick(d, st) {
    if (!st || isUnavailable(st) || this.editing) return nothing;
    const stop = (e) => e.stopPropagation();
    const svc = (domain, service, data = {}) => (e) => {
      e.stopPropagation();
      callService(this.hass, domain, service, data, { entity_id: this.entityId });
    };
    if (d === "cover")
      return html`<span class="tile-quick" @pointerdown=${stop} @pointerup=${stop}>
        <button @click=${svc("cover", "open_cover")}><ha-icon icon="mdi:arrow-up"></ha-icon></button>
        <button @click=${svc("cover", "stop_cover")}><ha-icon icon="mdi:stop"></ha-icon></button>
        <button @click=${svc("cover", "close_cover")}><ha-icon icon="mdi:arrow-down"></ha-icon></button>
      </span>`;
    if (d === "climate" && st.attributes.temperature !== undefined && st.attributes.temperature !== null) {
      const step = st.attributes.target_temp_step || 0.5;
      const t = Number(st.attributes.temperature);
      return html`<span class="tile-quick" @pointerdown=${stop} @pointerup=${stop}>
        <button @click=${svc("climate", "set_temperature", { temperature: t - step })}><ha-icon icon="mdi:minus"></ha-icon></button>
        <b style="padding:0 4px">${formatNumber(t, 1)}°</b>
        <button @click=${svc("climate", "set_temperature", { temperature: t + step })}><ha-icon icon="mdi:plus"></ha-icon></button>
      </span>`;
    }
    if (d === "media_player" && ["playing", "paused", "idle", "on"].includes(st.state))
      return html`<span class="tile-quick" @pointerdown=${stop} @pointerup=${stop}>
        <button @click=${svc("media_player", "media_play_pause")}><ha-icon icon=${st.state === "playing" ? "mdi:pause" : "mdi:play"}></ha-icon></button>
      </span>`;
    return nothing;
  }
}
customElements.define("hev-tile", HevTile);

// --------------------------------------------------------- detail window
class HevMoreInfo extends LitElement {
  static properties = {
    entityId: { attribute: "entity-id" },
    st: { attribute: false },
    app: { attribute: false },
    tab: { state: true },
  };

  constructor() {
    super();
    this.tab = "controls";
  }

  createRenderRoot() {
    return this;
  }

  get hass() {
    return this.app.hass;
  }

  svc(domain, service, data = {}) {
    return callService(this.hass, domain, service, data, { entity_id: this.entityId });
  }

  render() {
    const st = this.st;
    if (!st) return html`<div class="empty">Cihaz bulunamadı: ${this.entityId}</div>`;
    const d = domainOf(this.entityId);
    const graphable = ["sensor", "binary_sensor", "climate", "input_number", "number", "person", "device_tracker", "light", "switch", "cover", "lock", "fan", "media_player"].includes(d);
    const controls = this.controls(d, st);
    return html`
      <div class="mi-head row">
        <span class="mi-icon ${isActive(st) ? "active" : ""}"><ha-icon icon=${iconFor(st)}></ha-icon></span>
        <div class="grow">
          <div class="mi-title ellipsis">${entityName(this.hass, this.entityId)}</div>
          <div class="muted">${formatState(this.hass, st)}</div>
        </div>
        ${TOGGLEABLE.has(d) && !["scene", "script", "button", "input_button", "media_player", "vacuum", "cover", "lock", "climate"].includes(d)
          ? html`<button class="switch ${isActive(st) ? "on" : ""}" @click=${() => toggle(this.hass, this.entityId)} aria-label="Aç/kapa"><span></span></button>`
          : nothing}
      </div>
      ${controls !== nothing && graphable
        ? html`<div class="seg" style="margin:14px 0">
            <button class=${this.tab === "controls" ? "sel" : ""} @click=${() => (this.tab = "controls")}>Kontrol</button>
            <button class=${this.tab === "history" ? "sel" : ""} @click=${() => (this.tab = "history")}>Geçmiş</button>
          </div>`
        : nothing}
      <div class="mi-body">
        ${controls === nothing || this.tab === "history"
          ? graphable
            ? html`<hev-graph .hass=${this.hass} entity-id=${this.entityId}></hev-graph>`
            : html`<div class="muted">${this._attrs(st)}</div>`
          : controls}
      </div>
      <div class="row" style="margin-top:16px;justify-content:flex-end">
        <button class="btn small" @click=${() => this.app.openNativeMoreInfo(this.entityId)}><ha-icon icon="mdi:cog-outline"></ha-icon>Gelişmiş</button>
      </div>
    `;
  }

  _attrs(st) {
    const skip = new Set(["friendly_name", "icon", "entity_picture", "supported_features", "access_token", "attribution"]);
    return html`${Object.entries(st.attributes)
      .filter(([k, v]) => !skip.has(k) && typeof v !== "object")
      .slice(0, 14)
      .map(([k, v]) => html`<div class="row between list-item"><span>${k}</span><b>${String(v)}</b></div>`)}`;
  }

  controls(d, st) {
    const a = st.attributes;
    switch (d) {
      case "light": return this.light(st, a);
      case "cover": return this.cover(st, a);
      case "climate": return this.climate(st, a);
      case "fan": return this.fan(st, a);
      case "media_player": return this.media(st, a);
      case "lock": return this.lock(st);
      case "alarm_control_panel": return this.alarm(st, a);
      case "camera": return html`<img class="cam-live" src=${cameraUrl(this.hass, this.entityId, true)} alt="Kamera" />`;
      case "vacuum": return this.vacuum(st, a);
      case "humidifier": return this.humidifier(st, a);
      case "water_heater": return this.waterHeater(st, a);
      case "valve": return html`<div class="row"><button class="btn" @click=${() => this.svc("valve", "open_valve")}>Aç</button><button class="btn" @click=${() => this.svc("valve", "close_valve")}>Kapat</button></div>`;
      case "siren": return html`<div class="row"><button class="btn danger" @click=${() => this.svc("siren", "turn_on")}>Çal</button><button class="btn" @click=${() => this.svc("siren", "turn_off")}>Sustur</button></div>`;
      case "scene":
      case "script": return html`<button class="btn primary" @click=${() => this.svc(d, "turn_on")}><ha-icon icon="mdi:play"></ha-icon>Çalıştır</button>`;
      case "button":
      case "input_button": return html`<button class="btn primary" @click=${() => this.svc(d, "press")}>Bas</button>`;
      case "timer": return this.timer(st, a);
      case "number":
      case "input_number": {
        const step = a.step || 1;
        return html`<div class="big-value">${formatNumber(st.state)} ${a.unit_of_measurement || ""}</div>
          <input type="range" min=${a.min} max=${a.max} step=${step} .value=${st.state} @change=${(e) => this.svc(d, "set_value", { value: Number(e.target.value) })} />`;
      }
      case "select":
      case "input_select": return html`<div class="seg">${(a.options || []).map((o) => html`<button class=${o === st.state ? "sel" : ""} @click=${() => this.svc(d, "select_option", { option: o })}>${o}</button>`)}</div>`;
      default: return nothing;
    }
  }

  light(st, a) {
    const on = st.state === "on";
    const modes = a.supported_color_modes || [];
    const dim = modes.some((m) => m !== "onoff");
    const ct = modes.includes("color_temp");
    const color = modes.some((m) => ["hs", "rgb", "rgbw", "rgbww", "xy"].includes(m));
    const pct = a.brightness ? Math.round((a.brightness / 255) * 100) : 0;
    const colors = [[255, 180, 107], [255, 255, 255], [255, 80, 80], [255, 160, 40], [255, 230, 60], [80, 220, 120], [60, 170, 255], [140, 90, 255], [255, 90, 200]];
    return html`
      ${dim ? html`<div class="big-value">${on ? `%${pct}` : "Kapalı"}</div>
        <input class="slider-big" type="range" min="1" max="100" .value=${String(pct || 1)} @change=${(e) => this.svc("light", "turn_on", { brightness_pct: Number(e.target.value) })} />` : nothing}
      ${ct ? html`<div class="field"><label>Renk sıcaklığı</label>
        <input type="range" class="ct" min=${a.min_color_temp_kelvin || 2000} max=${a.max_color_temp_kelvin || 6500} .value=${String(a.color_temp_kelvin || 3000)} @change=${(e) => this.svc("light", "turn_on", { color_temp_kelvin: Number(e.target.value) })} /></div>` : nothing}
      ${color ? html`<div class="field"><label>Renk</label><div class="row wrap">${colors.map((c) => html`<button class="swatch" style="background:rgb(${c.join(",")})" @click=${() => this.svc("light", "turn_on", { rgb_color: c })}></button>`)}
        <input type="color" @change=${(e) => { const h = e.target.value; this.svc("light", "turn_on", { rgb_color: [1, 3, 5].map((i) => parseInt(h.substr(i, 2), 16)) }); }} /></div></div>` : nothing}
      ${a.effect_list && a.effect_list.length ? html`<div class="field"><label>Efekt</label><select @change=${(e) => this.svc("light", "turn_on", { effect: e.target.value })}>${a.effect_list.map((x) => html`<option ?selected=${x === a.effect}>${x}</option>`)}</select></div>` : nothing}
      ${!dim && !ct && !color ? html`<button class="btn primary" @click=${() => toggle(this.hass, this.entityId)}>${on ? "Kapat" : "Aç"}</button>` : nothing}
    `;
  }

  cover(st, a) {
    const pos = supports(st, 4);
    const tilt = supports(st, 128);
    return html`
      ${a.current_position !== undefined ? html`<div class="big-value">%${a.current_position}</div>` : nothing}
      <div class="row" style="justify-content:center;gap:16px;margin:10px 0">
        ${supports(st, 1) ? html`<button class="btn icon" @click=${() => this.svc("cover", "open_cover")}><ha-icon icon="mdi:arrow-up"></ha-icon></button>` : nothing}
        ${supports(st, 8) ? html`<button class="btn icon" @click=${() => this.svc("cover", "stop_cover")}><ha-icon icon="mdi:stop"></ha-icon></button>` : nothing}
        ${supports(st, 2) ? html`<button class="btn icon" @click=${() => this.svc("cover", "close_cover")}><ha-icon icon="mdi:arrow-down"></ha-icon></button>` : nothing}
      </div>
      ${pos ? html`<div class="field"><label>Konum</label><input type="range" min="0" max="100" .value=${String(a.current_position || 0)} @change=${(e) => this.svc("cover", "set_cover_position", { position: Number(e.target.value) })} /></div>` : nothing}
      ${tilt ? html`<div class="field"><label>Eğim</label><input type="range" min="0" max="100" .value=${String(a.current_tilt_position || 0)} @change=${(e) => this.svc("cover", "set_cover_tilt_position", { tilt_position: Number(e.target.value) })} /></div>` : nothing}
    `;
  }

  climate(st, a) {
    const step = a.target_temp_step || (this.hass.config.unit_system.temperature === "°F" ? 1 : 0.5);
    const t = a.temperature;
    const set = (v) => this.svc("climate", "set_temperature", { temperature: Math.round(v / step) * step });
    const label = { off: "Kapalı", heat: "Isıt", cool: "Soğut", heat_cool: "Otomatik", auto: "Otomatik", dry: "Nem al", fan_only: "Fan" };
    return html`
      <div class="row" style="justify-content:center;gap:24px;margin:8px 0 14px">
        ${t !== undefined && t !== null ? html`
          <button class="btn icon" @click=${() => set(t - step)}><ha-icon icon="mdi:minus"></ha-icon></button>
          <div style="text-align:center"><div class="big-value">${formatNumber(t, 1)}°</div><div class="muted">Şu an ${formatNumber(a.current_temperature, 1)}°${a.current_humidity ? ` · %${a.current_humidity}` : ""}</div></div>
          <button class="btn icon" @click=${() => set(t + step)}><ha-icon icon="mdi:plus"></ha-icon></button>` : html`<div class="big-value">${formatNumber(a.current_temperature, 1)}°</div>`}
      </div>
      ${a.hvac_action ? html`<div class="muted" style="text-align:center;margin-bottom:10px">${{ heating: "Isıtıyor", cooling: "Soğutuyor", idle: "Bekliyor", off: "Kapalı", drying: "Nem alıyor", fan: "Fan" }[a.hvac_action] || a.hvac_action}</div>` : nothing}
      <div class="field"><label>Mod</label><div class="seg">${(a.hvac_modes || []).map((m) => html`<button class=${m === st.state ? "sel" : ""} @click=${() => this.svc("climate", "set_hvac_mode", { hvac_mode: m })}>${label[m] || m}</button>`)}</div></div>
      ${a.preset_modes && a.preset_modes.length ? html`<div class="field"><label>Ön ayar</label><div class="seg">${a.preset_modes.map((m) => html`<button class=${m === a.preset_mode ? "sel" : ""} @click=${() => this.svc("climate", "set_preset_mode", { preset_mode: m })}>${m}</button>`)}</div></div>` : nothing}
      ${a.fan_modes && a.fan_modes.length ? html`<div class="field"><label>Fan</label><div class="seg">${a.fan_modes.map((m) => html`<button class=${m === a.fan_mode ? "sel" : ""} @click=${() => this.svc("climate", "set_fan_mode", { fan_mode: m })}>${m}</button>`)}</div></div>` : nothing}
    `;
  }

  fan(st, a) {
    return html`
      ${a.percentage !== undefined && a.percentage !== null ? html`<div class="big-value">%${a.percentage}</div>
        <input class="slider-big" type="range" min="0" max="100" step=${a.percentage_step || 1} .value=${String(a.percentage || 0)} @change=${(e) => this.svc("fan", "set_percentage", { percentage: Number(e.target.value) })} />` : nothing}
      ${a.preset_modes && a.preset_modes.length ? html`<div class="field"><label>Mod</label><div class="seg">${a.preset_modes.map((m) => html`<button class=${m === a.preset_mode ? "sel" : ""} @click=${() => this.svc("fan", "set_preset_mode", { preset_mode: m })}>${m}</button>`)}</div></div>` : nothing}
      ${supports(st, 2) ? html`<label class="row"><input type="checkbox" .checked=${!!a.oscillating} @change=${(e) => this.svc("fan", "oscillate", { oscillating: e.target.checked })} /> Salınım</label>` : nothing}
    `;
  }

  media(st, a) {
    const pic = pictureOf(this.hass, st);
    const app = this.app;
    const hidden = ((app.config.media || {}).hidden_sources || {})[this.entityId] || [];
    const sources = (a.source_list || []).filter((s) => !hidden.includes(s));
    const others = ((app.config.media || {}).players || []).filter((p) => p !== this.entityId && stateObj(this.hass, p));
    return html`
      <div class="media-box">
        ${pic ? html`<img class="media-art" src=${pic} alt="" />` : html`<div class="media-art ph"><ha-icon icon="mdi:music"></ha-icon></div>`}
        <div class="grow">
          <div class="mi-title ellipsis">${a.media_title || "—"}</div>
          <div class="muted ellipsis">${a.media_artist || a.app_name || ""}</div>
          <div class="row" style="margin-top:12px;gap:10px">
            ${supports(st, 16) ? html`<button class="btn icon" @click=${() => this.svc("media_player", "media_previous_track")}><ha-icon icon="mdi:skip-previous"></ha-icon></button>` : nothing}
            <button class="btn icon on" @click=${() => this.svc("media_player", "media_play_pause")}><ha-icon icon=${st.state === "playing" ? "mdi:pause" : "mdi:play"}></ha-icon></button>
            ${supports(st, 32) ? html`<button class="btn icon" @click=${() => this.svc("media_player", "media_next_track")}><ha-icon icon="mdi:skip-next"></ha-icon></button>` : nothing}
            ${supports(st, 256) ? html`<button class="btn icon" @click=${() => this.svc("media_player", st.state === "off" ? "turn_on" : "turn_off")}><ha-icon icon="mdi:power"></ha-icon></button>` : nothing}
          </div>
        </div>
      </div>
      ${supports(st, 4) ? html`<div class="field" style="margin-top:12px"><label>Ses %${Math.round((a.volume_level || 0) * 100)}</label>
        <div class="row"><button class="btn small" @click=${() => this.svc("media_player", "volume_mute", { is_volume_muted: !a.is_volume_muted })}><ha-icon icon=${a.is_volume_muted ? "mdi:volume-off" : "mdi:volume-high"}></ha-icon></button>
        <input type="range" min="0" max="100" .value=${String(Math.round((a.volume_level || 0) * 100))} @change=${(e) => this.svc("media_player", "volume_set", { volume_level: Number(e.target.value) / 100 })} /></div></div>` : nothing}
      ${sources.length ? html`<div class="field"><label>Kaynak</label><div class="seg">${sources.map((s) => html`<button class=${s === a.source ? "sel" : ""} @click=${() => this.svc("media_player", "select_source", { source: s })}>${s}</button>`)}</div></div>` : nothing}
      ${others.length && st.state === "playing" ? html`<div class="field"><label>Müziği başka odaya taşı</label><div class="row wrap">
        ${others.map((p) => html`<button class="btn small" @click=${() => app.transferMedia(this.entityId, p)}><ha-icon icon="mdi:speaker-wireless"></ha-icon>${entityName(this.hass, p)}</button>`)}</div></div>` : nothing}
      ${a.group_members && a.group_members.length > 1 ? html`<div class="field"><label>Grup sesi</label>
        <input type="range" min="0" max="100" .value=${String(Math.round((a.volume_level || 0) * 100))} @change=${(e) => app.groupVolume(a.group_members, Number(e.target.value) / 100)} /></div>` : nothing}
    `;
  }

  lock(st) {
    const locked = st.state === "locked";
    return html`<div class="row" style="justify-content:center;gap:12px">
      <button class="btn ${locked ? "on" : ""}" @click=${() => this.svc("lock", "lock")}><ha-icon icon="mdi:lock"></ha-icon>Kilitle</button>
      <button class="btn ${!locked ? "on" : ""}" @click=${() => this.app.confirmAction("Kilidi açmak istediğine emin misin?", () => this.svc("lock", "unlock"))}><ha-icon icon="mdi:lock-open-variant"></ha-icon>Aç</button>
      ${supports(st, 1) ? html`<button class="btn" @click=${() => this.app.confirmAction("Kapıyı açmak istediğine emin misin?", () => this.svc("lock", "open"))}><ha-icon icon="mdi:door-open"></ha-icon>Kapıyı aç</button>` : nothing}
    </div>`;
  }

  alarm(st, a) {
    const code = a.code_format;
    const send = (service) => {
      const data = {};
      if (code) data.code = this._code || "";
      this.svc("alarm_control_panel", service, data);
      this._code = "";
      this.requestUpdate();
    };
    const arms = [
      [2, "alarm_arm_away", "Dışarıda"], [1, "alarm_arm_home", "Evde"], [4, "alarm_arm_night", "Gece"], [32, "alarm_arm_vacation", "Tatil"],
    ].filter(([bit]) => supports(st, bit));
    return html`
      <div class="big-value ${st.state === "triggered" ? "bad" : ""}" style="text-align:center">${formatState(this.hass, st)}</div>
      ${code ? html`<div class="keypad-code">${"•".repeat((this._code || "").length) || " "}</div>
        <div class="keypad">${[1, 2, 3, 4, 5, 6, 7, 8, 9, "C", 0, "⌫"].map((k) => html`<button class="btn" @click=${() => {
          if (k === "C") this._code = "";
          else if (k === "⌫") this._code = (this._code || "").slice(0, -1);
          else this._code = (this._code || "") + k;
          this.requestUpdate();
        }}>${k}</button>`)}</div>` : nothing}
      <div class="row wrap" style="justify-content:center;margin-top:12px">
        ${st.state === "disarmed" ? arms.map(([, s, l]) => html`<button class="btn primary" @click=${() => send(s)}>${l}</button>`) : html`<button class="btn danger" @click=${() => send("alarm_disarm")}>Devre dışı bırak</button>`}
      </div>`;
  }

  vacuum(st, a) {
    const app = this.app;
    const maint = ((app.config.vacuum || {}).maintenance || []).filter((e) => {
      const dev = this.hass.entities[e] && this.hass.entities[e].device_id;
      const mine = this.hass.entities[this.entityId] && this.hass.entities[this.entityId].device_id;
      return !mine || dev === mine;
    });
    return html`
      <div class="row wrap" style="justify-content:center;gap:10px">
        <button class="btn primary" @click=${() => this.svc("vacuum", "start")}><ha-icon icon="mdi:play"></ha-icon>Başlat</button>
        <button class="btn" @click=${() => this.svc("vacuum", "pause")}><ha-icon icon="mdi:pause"></ha-icon>Duraklat</button>
        <button class="btn" @click=${() => this.svc("vacuum", "return_to_base")}><ha-icon icon="mdi:home-import-outline"></ha-icon>İstasyona</button>
        <button class="btn" @click=${() => this.svc("vacuum", "locate")}><ha-icon icon="mdi:map-marker"></ha-icon>Bul</button>
      </div>
      ${a.battery_level !== undefined ? html`<div class="muted" style="text-align:center;margin-top:10px">Pil %${a.battery_level}</div>` : nothing}
      ${a.fan_speed_list && a.fan_speed_list.length ? html`<div class="field" style="margin-top:12px"><label>Emiş gücü</label><div class="seg">${a.fan_speed_list.map((f) => html`<button class=${f === a.fan_speed ? "sel" : ""} @click=${() => this.svc("vacuum", "set_fan_speed", { fan_speed: f })}>${f}</button>`)}</div></div>` : nothing}
      ${maint.length ? html`<div class="section-title">Bakım</div>${maint.map((m) => this.app.maintenanceRow(m))}` : nothing}
    `;
  }

  humidifier(st, a) {
    return html`<div class="big-value">%${a.humidity || "—"}</div>
      <input type="range" min=${a.min_humidity || 0} max=${a.max_humidity || 100} .value=${String(a.humidity || 50)} @change=${(e) => this.svc("humidifier", "set_humidity", { humidity: Number(e.target.value) })} />
      ${a.available_modes ? html`<div class="seg">${a.available_modes.map((m) => html`<button class=${m === a.mode ? "sel" : ""} @click=${() => this.svc("humidifier", "set_mode", { mode: m })}>${m}</button>`)}</div>` : nothing}`;
  }

  waterHeater(st, a) {
    const t = a.temperature;
    return html`<div class="row" style="justify-content:center;gap:24px">
      <button class="btn icon" @click=${() => this.svc("water_heater", "set_temperature", { temperature: t - 1 })}><ha-icon icon="mdi:minus"></ha-icon></button>
      <div class="big-value">${formatNumber(t, 1)}°</div>
      <button class="btn icon" @click=${() => this.svc("water_heater", "set_temperature", { temperature: t + 1 })}><ha-icon icon="mdi:plus"></ha-icon></button></div>
      ${a.operation_list ? html`<div class="seg" style="margin-top:12px">${a.operation_list.map((m) => html`<button class=${m === st.state ? "sel" : ""} @click=${() => this.svc("water_heater", "set_operation_mode", { operation_mode: m })}>${m}</button>`)}</div>` : nothing}`;
  }

  timer(st, a) {
    const remaining = st.state === "active" && a.finishes_at ? (new Date(a.finishes_at) - Date.now()) / 1000 : parseDuration(a.remaining || a.duration);
    return html`<div class="big-value" style="text-align:center">${duration(remaining)}</div>
      <div class="row" style="justify-content:center">
        ${st.state === "active" ? html`<button class="btn" @click=${() => this.svc("timer", "pause")}>Duraklat</button>` : html`<button class="btn primary" @click=${() => this.svc("timer", "start")}>Başlat</button>`}
        <button class="btn" @click=${() => this.svc("timer", "cancel")}>İptal</button>
      </div>`;
  }
}
customElements.define("hev-more-info", HevMoreInfo);
