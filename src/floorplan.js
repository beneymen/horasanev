// Floor plan editor (2D) and the 3D house view. Units are metres.
import { LitElement, html, svg, nothing } from "lit";
import { domainOf, entityName, formatState, isActive, stateObj, toggle, uid } from "./ha.js";
import { iconFor } from "./icons.js";

const SCALE = 60; // px per metre in the editor
const FURNITURE = [
  ["sofa", "Koltuk", 2.2, 0.9], ["bed", "Yatak", 1.6, 2.0], ["table", "Masa", 1.6, 0.9], ["wardrobe", "Dolap", 1.8, 0.6],
  ["kitchen", "Tezgah", 2.4, 0.6], ["tv", "TV ünitesi", 1.8, 0.45], ["bath", "Küvet", 1.7, 0.75], ["desk", "Çalışma masası", 1.4, 0.7],
];

class HevFloorplan extends LitElement {
  static properties = {
    app: { attribute: false },
    hass: { attribute: false },
    mode: { state: true },
    tool: { state: true },
    sel: { state: true },
    rotX: { state: true },
    rotZ: { state: true },
    zoom: { state: true },
  };

  constructor() {
    super();
    this.mode = "3d";
    this.tool = "select";
    this.sel = null;
    this.rotX = 58;
    this.rotZ = -30;
    this.zoom = 1;
  }

  createRenderRoot() {
    return this;
  }

  get plan() {
    return this.app.config.floorplan;
  }

  _save(plan) {
    this.app.patchConfig({ floorplan: plan });
  }

  render() {
    const editing = this.mode === "edit";
    return html`
      <div class="row between wrap" style="margin-bottom:10px">
        <h1 class="page-title">Evin 3D</h1>
        <div class="seg">
          <button class=${this.mode === "3d" ? "sel" : ""} @click=${() => (this.mode = "3d")}>3D</button>
          <button class=${this.mode === "2d" ? "sel" : ""} @click=${() => (this.mode = "2d")}>Plan</button>
          <button class=${editing ? "sel" : ""} @click=${() => this.app.requirePin(() => (this.mode = "edit"))}>Planı çiz</button>
        </div>
      </div>
      ${editing ? this._toolbar() : nothing}
      ${this.mode === "3d" ? this._three() : this._svg(editing)}
      ${editing && this.sel ? this._inspector() : nothing}
    `;
  }

  // ---------------------------------------------------------------- 2D
  _toolbar() {
    const t = (id, icon, label) => html`<button class=${this.tool === id ? "sel" : ""} @click=${() => (this.tool = id)}><ha-icon icon=${icon}></ha-icon> ${label}</button>`;
    return html`<div class="row wrap" style="margin-bottom:10px">
      <div class="seg">${t("select", "mdi:cursor-default", "Seç/taşı")}${t("room", "mdi:vector-square", "Oda")}${t("wall", "mdi:wall", "Duvar")}${t("door", "mdi:door", "Kapı")}${t("window", "mdi:window-closed-variant", "Pencere")}${t("device", "mdi:lightbulb-on-outline", "Cihaz")}${t("furniture", "mdi:sofa", "Eşya")}</div>
      <button class="btn small" @click=${() => { if (this.sel) this._delete(this.sel); }} ?disabled=${!this.sel}><ha-icon icon="mdi:delete"></ha-icon>Sil</button>
    </div>
    <div class="muted" style="font-size:13px;margin-bottom:8px">${{ select: "Öğeyi sürükle. Odanın sağ alt köşesinden boyutunu değiştir.", room: "Boş alanda sürükleyerek oda çiz.", wall: "Sürükleyerek duvar çiz.", door: "Kapı koymak için dokun.", window: "Pencere koymak için dokun.", device: "Cihazı koymak için dokun, sonra sağdan cihazı seç.", furniture: "Eşya koymak için dokun." }[this.tool]}</div>`;
  }

  _bounds() {
    const p = this.plan;
    let w = 12, h = 9;
    p.rooms.forEach((r) => { w = Math.max(w, r.x + r.w + 1); h = Math.max(h, r.y + r.h + 1); });
    (p.walls || []).forEach((l) => { w = Math.max(w, l.x1 + 1, l.x2 + 1); h = Math.max(h, l.y1 + 1, l.y2 + 1); });
    return { w, h };
  }

  _pt(e) {
    const svgEl = this.querySelector("svg.plan");
    const r = svgEl.getBoundingClientRect();
    const { w } = this._bounds();
    const k = (w * SCALE) / r.width;
    const snap = (v) => Math.round(v * 10) / 10;
    return { x: snap(((e.clientX - r.left) * k) / SCALE), y: snap(((e.clientY - r.top) * k) / SCALE) };
  }

  _down(e, target) {
    if (this.mode !== "edit") return;
    e.preventDefault();
    const p = this._pt(e);
    const plan = JSON.parse(JSON.stringify(this.plan));
    plan.walls = plan.walls || [];
    plan.doors = plan.doors || [];
    plan.furniture = plan.furniture || [];
    if (this.tool === "select" && target) {
      this.sel = target;
      const coll = plan[target.kind];
      const obj = coll.find((o) => o.id === target.id);
      this._drag = { plan, obj, start: p, orig: { ...obj }, resize: target.resize };
    } else if (this.tool === "room") {
      const obj = { id: uid(), name: "Yeni oda", x: p.x, y: p.y, w: 0.1, h: 0.1, room_id: null };
      plan.rooms.push(obj);
      this._drag = { plan, obj, start: p, orig: { ...obj }, resize: true };
      this.sel = { kind: "rooms", id: obj.id };
    } else if (this.tool === "wall") {
      const obj = { id: uid(), x1: p.x, y1: p.y, x2: p.x, y2: p.y };
      plan.walls.push(obj);
      this._drag = { plan, obj, start: p, wall: true };
      this.sel = { kind: "walls", id: obj.id };
    } else if (this.tool === "door" || this.tool === "window") {
      const obj = { id: uid(), type: this.tool, x: p.x, y: p.y, rot: 0, w: this.tool === "door" ? 0.9 : 1.2 };
      plan.doors.push(obj);
      this._save(plan);
      this.sel = { kind: "doors", id: obj.id };
      return;
    } else if (this.tool === "device") {
      const obj = { id: uid(), entity_id: "", x: p.x, y: p.y };
      plan.items.push(obj);
      this._save(plan);
      this.sel = { kind: "items", id: obj.id };
      this.tool = "select";
      return;
    } else if (this.tool === "furniture") {
      const [type, name, fw, fh] = FURNITURE[0];
      const obj = { id: uid(), type, name, x: p.x, y: p.y, w: fw, h: fh, rot: 0 };
      plan.furniture.push(obj);
      this._save(plan);
      this.sel = { kind: "furniture", id: obj.id };
      this.tool = "select";
      return;
    } else {
      this.sel = null;
      return;
    }
    const move = (ev) => this._dragMove(ev);
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      if (this._drag) {
        const d = this._drag;
        this._drag = null;
        if (d.obj.w !== undefined && (d.obj.w < 0.3 || d.obj.h < 0.3) && this.tool === "room") d.plan.rooms = d.plan.rooms.filter((r) => r !== d.obj);
        this._save(d.plan);
      }
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  }

  _dragMove(e) {
    const d = this._drag;
    if (!d) return;
    const p = this._pt(e);
    const dx = p.x - d.start.x, dy = p.y - d.start.y;
    if (d.wall) {
      // keep walls straight when nearly horizontal/vertical
      let { x, y } = p;
      if (Math.abs(x - d.obj.x1) < Math.abs(y - d.obj.y1) * 0.25) x = d.obj.x1;
      if (Math.abs(y - d.obj.y1) < Math.abs(x - d.obj.x1) * 0.25) y = d.obj.y1;
      d.obj.x2 = x; d.obj.y2 = y;
    } else if (d.resize) {
      d.obj.w = Math.max(0.1, +(d.orig.w + dx).toFixed(1));
      d.obj.h = Math.max(0.1, +(d.orig.h + dy).toFixed(1));
    } else if (d.obj.x1 !== undefined) {
      d.obj.x1 = d.orig.x1 + dx; d.obj.y1 = d.orig.y1 + dy; d.obj.x2 = d.orig.x2 + dx; d.obj.y2 = d.orig.y2 + dy;
    } else {
      d.obj.x = +(d.orig.x + dx).toFixed(1);
      d.obj.y = +(d.orig.y + dy).toFixed(1);
    }
    this._preview = d.plan;
    this.requestUpdate();
  }

  _delete(sel) {
    const plan = JSON.parse(JSON.stringify(this.plan));
    plan[sel.kind] = (plan[sel.kind] || []).filter((o) => o.id !== sel.id);
    this.sel = null;
    this._save(plan);
  }

  _svg(editing) {
    const plan = (this._drag && this._preview) || this.plan;
    const { w, h } = this._bounds();
    const hass = this.app.hass;
    const isSel = (kind, id) => this.sel && this.sel.kind === kind && this.sel.id === id;
    return html`<div class="plan-wrap"><svg class="plan ${editing ? "editing" : ""}" viewBox="0 0 ${w * SCALE} ${h * SCALE}" @pointerdown=${(e) => this._down(e, null)}>
      ${editing ? svg`<defs><pattern id="grid" width="${SCALE / 2}" height="${SCALE / 2}" patternUnits="userSpaceOnUse"><path d="M ${SCALE / 2} 0 L 0 0 0 ${SCALE / 2}" fill="none" stroke="var(--hev-line)" stroke-width="1"/></pattern></defs><rect width="100%" height="100%" fill="url(#grid)"/>` : nothing}
      ${plan.rooms.map((r) => {
        const room = r.room_id && this.app.config.rooms.find((x) => x.id === r.room_id);
        const lit = room && room.entities.some((e) => domainOf(e) === "light" && stateObj(hass, e) && stateObj(hass, e).state === "on");
        return svg`<g class="p-room ${lit ? "lit" : ""} ${isSel("rooms", r.id) ? "sel" : ""}" @pointerdown=${(e) => { e.stopPropagation(); editing ? this._down(e, { kind: "rooms", id: r.id }) : room && this.app.go("room", room.id); }}>
          <rect x=${r.x * SCALE} y=${r.y * SCALE} width=${r.w * SCALE} height=${r.h * SCALE} rx="4"></rect>
          <text x=${(r.x + 0.2) * SCALE} y=${(r.y + 0.45) * SCALE}>${r.name}</text>
          ${editing ? svg`<rect class="handle" x=${(r.x + r.w) * SCALE - 12} y=${(r.y + r.h) * SCALE - 12} width="16" height="16" @pointerdown=${(e) => { e.stopPropagation(); this._down(e, { kind: "rooms", id: r.id, resize: true }); }}></rect>` : nothing}
        </g>`;
      })}
      ${(plan.walls || []).map((l) => svg`<line class="p-wall ${isSel("walls", l.id) ? "sel" : ""}" x1=${l.x1 * SCALE} y1=${l.y1 * SCALE} x2=${l.x2 * SCALE} y2=${l.y2 * SCALE} @pointerdown=${(e) => { e.stopPropagation(); this._down(e, { kind: "walls", id: l.id }); }}></line>`)}
      ${(plan.furniture || []).map((f) => svg`<g class="p-furn ${isSel("furniture", f.id) ? "sel" : ""}" transform="rotate(${f.rot || 0} ${(f.x + f.w / 2) * SCALE} ${(f.y + f.h / 2) * SCALE})" @pointerdown=${(e) => { e.stopPropagation(); this._down(e, { kind: "furniture", id: f.id }); }}>
        <rect x=${f.x * SCALE} y=${f.y * SCALE} width=${f.w * SCALE} height=${f.h * SCALE} rx="6"></rect><text x=${(f.x + f.w / 2) * SCALE} y=${(f.y + f.h / 2) * SCALE + 4} text-anchor="middle">${f.name}</text></g>`)}
      ${(plan.doors || []).map((dr) => svg`<g class="p-door ${dr.type} ${isSel("doors", dr.id) ? "sel" : ""}" transform="rotate(${dr.rot || 0} ${dr.x * SCALE} ${dr.y * SCALE})" @pointerdown=${(e) => { e.stopPropagation(); this._down(e, { kind: "doors", id: dr.id }); }}>
        <rect x=${dr.x * SCALE - (dr.w * SCALE) / 2} y=${dr.y * SCALE - 5} width=${dr.w * SCALE} height="10"></rect>
        ${dr.type === "door" ? svg`<path d="M ${dr.x * SCALE - (dr.w * SCALE) / 2} ${dr.y * SCALE} a ${dr.w * SCALE} ${dr.w * SCALE} 0 0 1 ${dr.w * SCALE} ${-dr.w * SCALE}" fill="none"></path>` : nothing}</g>`)}
      ${plan.items.map((it) => {
        const st = it.entity_id && stateObj(hass, it.entity_id);
        const on = st && isActive(st);
        return svg`<g class="p-dev ${on ? "on" : ""} ${isSel("items", it.id) ? "sel" : ""}" @pointerdown=${(e) => { e.stopPropagation(); if (editing) this._down(e, { kind: "items", id: it.id }); else if (st) this.app.tapEntity(it.entity_id); }}>
          ${on && domainOf(it.entity_id) === "light" ? svg`<circle class="glow" cx=${it.x * SCALE} cy=${it.y * SCALE} r="${SCALE * 1.2}"></circle>` : nothing}
          <circle cx=${it.x * SCALE} cy=${it.y * SCALE} r="18"></circle>
          <foreignObject x=${it.x * SCALE - 12} y=${it.y * SCALE - 12} width="24" height="24"><ha-icon icon=${iconFor(st)} style="--mdc-icon-size:24px"></ha-icon></foreignObject>
        </g>`;
      })}
    </svg></div>`;
  }

  _inspector() {
    const { kind, id } = this.sel;
    const obj = (this.plan[kind] || []).find((o) => o.id === id);
    if (!obj) return nothing;
    const set = (patch) => {
      const plan = JSON.parse(JSON.stringify(this.plan));
      Object.assign(plan[kind].find((o) => o.id === id), patch);
      this._save(plan);
    };
    const hass = this.app.hass;
    return html`<div class="card" style="margin-top:12px">
      ${kind === "rooms" ? html`<div class="row wrap">
        <div class="field grow"><label>Ad</label><input .value=${obj.name} @change=${(e) => set({ name: e.target.value })} /></div>
        <div class="field grow"><label>Paneldeki oda</label><select @change=${(e) => { const room = this.app.config.rooms.find((r) => r.id === e.target.value); set({ room_id: e.target.value || null, name: room ? room.name : obj.name }); }}>
          <option value="">—</option>${this.app.config.rooms.map((r) => html`<option value=${r.id} ?selected=${r.id === obj.room_id}>${r.name}</option>`)}</select></div>
        <div class="field"><label>Genişlik (m)</label><input type="number" step="0.1" .value=${String(obj.w)} @change=${(e) => set({ w: Number(e.target.value) })} style="width:90px" /></div>
        <div class="field"><label>Uzunluk (m)</label><input type="number" step="0.1" .value=${String(obj.h)} @change=${(e) => set({ h: Number(e.target.value) })} style="width:90px" /></div></div>` : nothing}
      ${kind === "items" ? html`<div class="field"><label>Cihaz</label>${this.app.entityPicker(obj.entity_id, (v) => set({ entity_id: v }))}</div>${obj.entity_id ? html`<div class="muted">${entityName(hass, obj.entity_id)} · ${formatState(hass, stateObj(hass, obj.entity_id))}</div>` : nothing}` : nothing}
      ${kind === "doors" ? html`<div class="row wrap"><div class="field"><label>Genişlik (m)</label><input type="number" step="0.1" .value=${String(obj.w)} @change=${(e) => set({ w: Number(e.target.value) })} style="width:90px" /></div>
        <button class="btn small" @click=${() => set({ rot: ((obj.rot || 0) + 90) % 360 })}><ha-icon icon="mdi:rotate-right"></ha-icon>Döndür</button></div>` : nothing}
      ${kind === "furniture" ? html`<div class="row wrap"><div class="field"><label>Eşya</label><select @change=${(e) => { const f = FURNITURE.find((x) => x[0] === e.target.value); set({ type: f[0], name: f[1], w: f[2], h: f[3] }); }}>${FURNITURE.map((f) => html`<option value=${f[0]} ?selected=${f[0] === obj.type}>${f[1]}</option>`)}</select></div>
        <button class="btn small" @click=${() => set({ rot: ((obj.rot || 0) + 90) % 360 })}><ha-icon icon="mdi:rotate-right"></ha-icon>Döndür</button></div>` : nothing}
      ${kind === "walls" ? html`<div class="muted">Duvar ${Math.hypot(obj.x2 - obj.x1, obj.y2 - obj.y1).toFixed(1)} m</div>` : nothing}
      <div class="row" style="justify-content:flex-end"><button class="btn small danger" @click=${() => this._delete(this.sel)}><ha-icon icon="mdi:delete"></ha-icon>Sil</button></div>
    </div>`;
  }

  // ---------------------------------------------------------------- 3D
  _three() {
    const plan = this.plan;
    const { w, h } = this._bounds();
    const hass = this.app.hass;
    const S = 46; // px per metre in 3D
    const wh = (plan.wall_height || 2.6) * S * 0.55;
    const walls = [];
    plan.rooms.forEach((r) => {
      walls.push([r.x, r.y, r.x + r.w, r.y], [r.x + r.w, r.y, r.x + r.w, r.y + r.h], [r.x, r.y + r.h, r.x + r.w, r.y + r.h], [r.x, r.y, r.x, r.y + r.h]);
    });
    (plan.walls || []).forEach((l) => walls.push([l.x1, l.y1, l.x2, l.y2]));
    const onDown = (e) => {
      if (e.target.closest(".d3-dev")) return;
      const sx = e.clientX, sy = e.clientY, rz = this.rotZ, rx = this.rotX;
      const move = (ev) => {
        this.rotZ = rz + (ev.clientX - sx) * 0.35;
        this.rotX = Math.max(10, Math.min(80, rx - (ev.clientY - sy) * 0.25));
      };
      const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); };
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", up);
    };
    if (!plan.rooms.length) return html`<div class="empty">Kat planı boş. "Planı çiz" ile odaları çiz ya da kurulum sihirbazını yeniden çalıştır.</div>`;
    return html`<div class="d3-stage" @pointerdown=${onDown} @wheel=${(e) => { e.preventDefault(); this.zoom = Math.max(0.4, Math.min(2.5, this.zoom - e.deltaY * 0.001)); }}>
      <div class="d3-world" style="width:${w * S}px;height:${h * S}px;transform:translate(-50%,-50%) scale(${this.zoom}) rotateX(${this.rotX}deg) rotateZ(${this.rotZ}deg)">
        ${plan.rooms.map((r) => {
          const room = r.room_id && this.app.config.rooms.find((x) => x.id === r.room_id);
          const lit = room && room.entities.some((e) => domainOf(e) === "light" && stateObj(hass, e) && stateObj(hass, e).state === "on");
          const motion = room && room.motion_sensor && stateObj(hass, room.motion_sensor) && stateObj(hass, room.motion_sensor).state === "on";
          return html`<div class="d3-floor ${lit ? "lit" : ""} ${motion ? "motion" : ""}" style="left:${r.x * S}px;top:${r.y * S}px;width:${r.w * S}px;height:${r.h * S}px" @click=${() => room && this.app.go("room", room.id)}><span>${r.name}</span></div>`;
        })}
        ${(plan.furniture || []).map((f) => html`<div class="d3-furn" style="left:${f.x * S}px;top:${f.y * S}px;width:${f.w * S}px;height:${f.h * S}px;transform:rotateZ(${f.rot || 0}deg) translateZ(8px)"></div>`)}
        ${walls.map(([x1, y1, x2, y2]) => {
          const len = Math.hypot(x2 - x1, y2 - y1) * S;
          const ang = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI;
          return html`<div class="d3-wall" style="left:${x1 * S}px;top:${y1 * S}px;width:${len}px;height:${wh}px;transform:rotateZ(${ang}deg) rotateX(90deg)"></div>`;
        })}
        ${plan.items.filter((it) => it.entity_id && stateObj(hass, it.entity_id)).map((it) => {
          const st = stateObj(hass, it.entity_id);
          const on = isActive(st);
          return html`<div class="d3-dev ${on ? "on" : ""} d-${domainOf(it.entity_id)}" style="left:${it.x * S}px;top:${it.y * S}px;transform:translate(-50%,-50%) translateZ(${wh * 0.55}px) rotateZ(${-this.rotZ}deg) rotateX(${-this.rotX}deg)"
            @click=${(e) => { e.stopPropagation(); this.app.tapEntity(it.entity_id); }} title=${entityName(hass, it.entity_id)}>
            <ha-icon icon=${iconFor(st)}></ha-icon></div>`;
        })}
      </div>
      <div class="d3-help muted">Döndürmek için sürükle · yakınlaşmak için kaydır · cihaza dokunup aç/kapa</div>
      <div class="d3-zoom"><button class="btn icon" @click=${() => (this.zoom = Math.min(2.5, this.zoom + 0.2))}><ha-icon icon="mdi:plus"></ha-icon></button><button class="btn icon" @click=${() => (this.zoom = Math.max(0.4, this.zoom - 0.2))}><ha-icon icon="mdi:minus"></ha-icon></button></div>
    </div>`;
  }
}
customElements.define("hev-floorplan", HevFloorplan);

export const floorplanView = (app) => html`<hev-floorplan .app=${app} .hass=${app.hass}></hev-floorplan>`;
export { toggle };
