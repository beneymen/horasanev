// Sensor graph: 6h/24h from history, 7d/30d/1y from long-term statistics, live mode appends values.
import { LitElement, html, svg } from "lit";
import { domainOf, fetchHistory, fetchStatistics, formatNumber, stateObj } from "./ha.js";

export const RANGES = [
  { id: "6h", label: "6 sa", hours: 6 },
  { id: "24h", label: "24 sa", hours: 24 },
  { id: "7d", label: "7 gün", hours: 168, stat: "hour" },
  { id: "30d", label: "30 gün", hours: 720, stat: "day" },
  { id: "1y", label: "1 yıl", hours: 8760, stat: "week" },
  { id: "live", label: "Canlı", hours: 0.25, live: true },
];

class HevGraph extends LitElement {
  static properties = {
    entityId: { attribute: "entity-id" },
    range: { state: true },
    points: { state: true },
    loading: { state: true },
    error: { state: true },
    compact: { type: Boolean },
    noControls: { type: Boolean, attribute: "no-controls" },
  };

  constructor() {
    super();
    this.range = "24h";
    this.points = [];
    this._hass = null;
  }

  createRenderRoot() {
    return this;
  }

  set hass(h) {
    const first = !this._hass;
    this._hass = h;
    if (first) {
      if (this.entityId) this._load();
      return;
    }
    if (this.range === "live" && this.entityId) {
      const st = stateObj(h, this.entityId);
      const last = this.points[this.points.length - 1];
      if (st && (!last || last.v !== st.state)) {
        const cutoff = Date.now() - 15 * 60 * 1000;
        this.points = [...this.points.filter((p) => p.t > cutoff), { t: Date.now(), v: st.state }];
      }
    }
  }
  get hass() {
    return this._hass;
  }

  updated(changed) {
    if (changed.has("entityId") || changed.has("range")) this._load();
  }

  async _load() {
    if (!this._hass || !this.entityId) return;
    const r = RANGES.find((x) => x.id === this.range) || RANGES[1];
    this.loading = true;
    this.error = "";
    try {
      if (r.stat) {
        this.points = await fetchStatistics(this._hass, this.entityId, r.hours, r.stat);
        if (!this.points.length) this.error = "Bu sensör için uzun dönem istatistik yok (durum sınıfı gerekir).";
      } else {
        this.points = await fetchHistory(this._hass, this.entityId, r.hours);
      }
    } catch (e) {
      this.error = "Geçmiş okunamadı.";
      this.points = [];
    }
    this.loading = false;
  }

  render() {
    const numeric = this.points.filter((p) => !isNaN(parseFloat(p.v)));
    const isNum = numeric.length >= Math.max(1, this.points.length * 0.6) && domainOf(this.entityId || "x.y") !== "binary_sensor";
    return html`
      ${this.noControls
        ? ""
        : html`<div class="seg" style="margin-bottom:10px">
            ${RANGES.map((r) => html`<button class=${this.range === r.id ? "sel" : ""} @click=${() => (this.range = r.id)}>${r.label}</button>`)}
          </div>`}
      <div class="graph-box ${this.compact ? "compact" : ""}">
        ${this.loading ? html`<div class="empty">Yükleniyor…</div>` : this.error ? html`<div class="empty">${this.error}</div>` : isNum ? this._line(numeric) : this._timeline()}
      </div>
    `;
  }

  _line(pts) {
    if (pts.length < 2) return html`<div class="empty">Yeterli veri yok.</div>`;
    const W = 600, H = this.compact ? 90 : 200, P = this.compact ? 4 : 28;
    const vals = pts.map((p) => parseFloat(p.v));
    let min = Math.min(...vals), max = Math.max(...vals);
    if (min === max) { min -= 1; max += 1; }
    const t0 = pts[0].t, t1 = Math.max(pts[pts.length - 1].t, Date.now() - (this.range === "1y" ? 0 : 0));
    const x = (t) => P + ((t - t0) / Math.max(1, t1 - t0)) * (W - P * 2);
    const y = (v) => H - P - ((v - min) / (max - min)) * (H - P * 2);
    const d = pts.map((p, i) => `${i ? "L" : "M"}${x(p.t).toFixed(1)},${y(parseFloat(p.v)).toFixed(1)}`).join(" ");
    const area = `${d} L${x(pts[pts.length - 1].t).toFixed(1)},${H - P} L${x(t0).toFixed(1)},${H - P} Z`;
    const st = stateObj(this._hass, this.entityId);
    const unit = (st && st.attributes.unit_of_measurement) || "";
    const fmt = (t) => {
      const dt = new Date(t);
      return this.range === "6h" || this.range === "24h" || this.range === "live"
        ? dt.toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" })
        : dt.toLocaleDateString("tr-TR", { day: "numeric", month: "short" });
    };
    return html`<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" class="graph">
      <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--hev-accent)" stop-opacity="0.35"/><stop offset="1" stop-color="var(--hev-accent)" stop-opacity="0"/></linearGradient></defs>
      ${svg`<path d=${area} fill="url(#g)"></path><path d=${d} fill="none" stroke="var(--hev-accent)" stroke-width="2.2" vector-effect="non-scaling-stroke"></path>`}
      ${this.compact ? "" : svg`
        <text x="${P}" y="14" class="gl">${formatNumber(max)} ${unit}</text>
        <text x="${P}" y="${H - 8}" class="gl">${formatNumber(min)} ${unit}</text>
        <text x="${W - P}" y="${H - 8}" class="gl" text-anchor="end">${fmt(t1)}</text>
        <text x="${W / 2}" y="${H - 8}" class="gl" text-anchor="middle">${fmt(t0 + (t1 - t0) / 2)}</text>`}
    </svg>`;
  }

  _timeline() {
    if (!this.points.length) return html`<div class="empty">Veri yok.</div>`;
    const t0 = this.points[0].t, t1 = Date.now();
    const segs = this.points.map((p, i) => {
      const end = i + 1 < this.points.length ? this.points[i + 1].t : t1;
      return { from: p.t, to: end, v: p.v };
    });
    const on = (v) => ["on", "open", "unlocked", "playing", "home", "detected", "cleaning"].includes(v);
    return html`<div class="timeline">
      ${segs.map((s) => html`<div title="${s.v} · ${new Date(s.from).toLocaleTimeString("tr-TR")}" style="flex:${Math.max(1, s.to - s.from)};background:${on(s.v) ? "var(--hev-accent)" : "var(--hev-surface2)"}"></div>`)}
    </div>
    <div class="row between muted" style="font-size:12px;margin-top:6px">
      <span>${new Date(t0).toLocaleString("tr-TR", { hour: "2-digit", minute: "2-digit", day: "numeric", month: "short" })}</span><span>Şimdi</span>
    </div>`;
  }
}
customElements.define("hev-graph", HevGraph);
