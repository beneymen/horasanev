// Pages of the panel. Each function takes the app and returns a template.
import { html, svg, nothing } from "lit";
import {
  areaOf, cameraUrl, domainOf, duration, entityName, formatNumber, formatState, isActive, isUnavailable,
  parseDuration, pictureOf, relativeTime, stateObj,
} from "./ha.js";
import { MOTION_CLASSES, OPENING_CLASSES, conditionsPass, safetyKind } from "./model.js";
import { iconFor } from "./cards.js";

const tile = (app, id, card = {}, strip = "") =>
  html`<hev-tile .hass=${app.hass} entity-id=${id} .st=${stateObj(app.hass, id)} .card=${card} .stripName=${strip} ?editing=${app.editing}></hev-tile>`;

// ------------------------------------------------------------------- home
export function homeView(app) {
  const { hass, config } = app;
  const rooms = app.visibleRooms();
  const fav = (config.home.favorites || []).filter((id) => stateObj(hass, id));
  const remaining = remainingItems(app);
  return html`
    ${app.safetyBanner()}
    <div class="chips-row">${app.renderChips()}</div>
    ${fav.length && config.home.show_scenes !== false ? html`<div class="section-title"><ha-icon icon="mdi:star-outline"></ha-icon>Hızlı</div>
      <div class="scenes">${fav.map((id) => html`<button class="scene-btn" @click=${() => app.runEntity(id)}><ha-icon icon=${iconFor(stateObj(hass, id))}></ha-icon>${entityName(hass, id)}</button>`)}</div>` : nothing}
    ${remaining.length ? html`<div class="section-title"><ha-icon icon="mdi:timer-sand"></ha-icon>Kalan süre</div><div class="grid" style="--tile:220px">${remaining.map((r) => remainingCard(app, r))}</div>` : nothing}
    <div class="section-title row between"><span class="row"><ha-icon icon="mdi:floor-plan"></ha-icon>Odalar</span>
      ${app.editing ? html`<button class="btn small" @click=${() => app.addRoom()}><ha-icon icon="mdi:plus"></ha-icon>Oda ekle</button>` : nothing}</div>
    <div class="grid rooms-grid" style="--tile:${app.eff.large_cards ? 260 : 200}px">
      ${rooms.map((r, i) => roomTile(app, r, i, rooms.length))}
    </div>
    ${app.editing ? html`<div class="row" style="margin-top:18px"><button class="btn" @click=${() => app.openDialog({ type: "add-entity", target: { kind: "room" } })}><ha-icon icon="mdi:plus-box-multiple"></ha-icon>Cihaz/kart ekle</button></div>` : nothing}
  `;
}

function roomTile(app, room, index, total) {
  const { hass } = app;
  const ids = room.entities.filter((e) => !room.hidden.includes(e));
  const lightsOn = ids.filter((e) => domainOf(e) === "light" && stateObj(hass, e) && stateObj(hass, e).state === "on").length;
  const open = ids.filter((e) => {
    const s = stateObj(hass, e);
    return s && domainOf(e) === "binary_sensor" && OPENING_CLASSES.has(s.attributes.device_class) && s.state === "on";
  }).length;
  const temp = room.temp_sensor && stateObj(hass, room.temp_sensor);
  const tempVal = temp ? (domainOf(temp.entity_id) === "climate" ? temp.attributes.current_temperature : temp.state) : null;
  const hum = room.humidity_sensor && stateObj(hass, room.humidity_sensor);
  const motion = room.motion_sensor && stateObj(hass, room.motion_sensor);
  const alarm = ids.some((e) => safetyKind(hass, e) && stateObj(hass, e) && stateObj(hass, e).state === "on");
  const media = ids.find((e) => domainOf(e) === "media_player" && stateObj(hass, e) && stateObj(hass, e).state === "playing");
  return html`<div class="room-tile ${lightsOn ? "lit" : ""} ${alarm ? "alert" : ""}" @click=${() => !app.editing && app.go("room", room.id)}>
    <div class="row between">
      <span class="room-icon"><ha-icon icon=${room.icon}></ha-icon></span>
      ${app.editing ? html`<span class="row" @click=${(e) => e.stopPropagation()}>
        <button class="btn small" ?disabled=${index === 0} @click=${() => app.moveRoom(room.id, -1)}><ha-icon icon="mdi:chevron-left"></ha-icon></button>
        <button class="btn small" ?disabled=${index === total - 1} @click=${() => app.moveRoom(room.id, 1)}><ha-icon icon="mdi:chevron-right"></ha-icon></button>
        <button class="btn small" @click=${() => app.openDialog({ type: "edit-room", roomId: room.id })}><ha-icon icon="mdi:pencil"></ha-icon></button>
      </span>` : tempVal !== null && tempVal !== undefined && !isNaN(Number(tempVal)) ? html`<span class="room-temp">${formatNumber(tempVal, 1)}°</span>` : nothing}
    </div>
    <div class="room-name">${room.name}</div>
    <div class="room-meta">
      ${lightsOn ? html`<span class="on"><ha-icon icon="mdi:lightbulb-on"></ha-icon>${lightsOn}</span>` : nothing}
      ${open ? html`<span class="warn"><ha-icon icon="mdi:door-open"></ha-icon>${open}</span>` : nothing}
      ${motion && motion.state === "on" ? html`<span class="on"><ha-icon icon="mdi:motion-sensor"></ha-icon></span>` : nothing}
      ${hum && !isNaN(Number(hum.state)) ? html`<span><ha-icon icon="mdi:water-percent"></ha-icon>${formatNumber(hum.state, 0)}</span>` : nothing}
      ${media ? html`<span class="on"><ha-icon icon="mdi:music"></ha-icon></span>` : nothing}
      ${alarm ? html`<span class="bad"><ha-icon icon="mdi:alert"></ha-icon>Uyarı</span>` : nothing}
      ${!lightsOn && !open && !alarm ? html`<span class="muted">${ids.length} cihaz</span>` : nothing}
    </div>
  </div>`;
}

// ------------------------------------------------------------------- room
export function roomView(app, roomId) {
  const room = app.config.rooms.find((r) => r.id === roomId);
  if (!room) return html`<div class="empty">Oda bulunamadı.</div>`;
  const ids = app.editing ? room.entities : room.entities.filter((e) => !room.hidden.includes(e));
  const groups = [
    ["Işıklar", ["light"]],
    ["Kontrol", ["switch", "fan", "cover", "climate", "humidifier", "water_heater", "valve", "input_boolean", "siren", "vacuum", "lock", "lawn_mower"]],
    ["Medya", ["media_player"]],
    ["Kamera", ["camera"]],
    ["Sensörler", ["binary_sensor", "sensor", "timer", "event"]],
    ["Sahneler", ["scene", "script", "button"]],
  ];
  const used = new Set();
  const graphs = ids.filter((e) => domainOf(e) === "sensor" && ["temperature", "humidity", "power", "carbon_dioxide"].includes((stateObj(app.hass, e) || { attributes: {} }).attributes.device_class)).slice(0, 2);
  const lights = ids.filter((e) => domainOf(e) === "light");
  return html`
    <div class="row between" style="margin-bottom:6px">
      <div class="row"><button class="btn icon" @click=${() => app.go("home")}><ha-icon icon="mdi:arrow-left"></ha-icon></button><h1 class="page-title">${room.name}</h1></div>
      <div class="row">
        ${lights.length > 1 && !app.editing ? html`<button class="btn small" @click=${() => app.hass.callService("light", "turn_off", {}, { entity_id: lights })}><ha-icon icon="mdi:lightbulb-off"></ha-icon>Hepsini kapat</button>` : nothing}
        ${app.editing ? html`<button class="btn small" @click=${() => app.openDialog({ type: "edit-room", roomId: room.id })}><ha-icon icon="mdi:pencil"></ha-icon>Odayı düzenle</button>
          <button class="btn small" @click=${() => app.openDialog({ type: "add-entity", target: { kind: "room", roomId: room.id } })}><ha-icon icon="mdi:plus"></ha-icon>Cihaz ekle</button>` : nothing}
      </div>
    </div>
    ${groups.map(([title, domains]) => {
      const list = ids.filter((e) => domains.includes(domainOf(e)) && !used.has(e));
      list.forEach((e) => used.add(e));
      if (!list.length) return nothing;
      if (title === "Kamera")
        return html`<div class="section-title">${title}</div><div class="grid" style="--tile:300px">${list.map((e) => cameraCard(app, e))}</div>`;
      return html`<div class="section-title">${title}</div><div class="grid" style="--tile:${app.eff.large_cards ? 210 : 160}px">${list.map((e) => roomEntity(app, room, e))}</div>`;
    })}
    ${(() => {
      const rest = ids.filter((e) => !used.has(e));
      return rest.length ? html`<div class="section-title">Diğer</div><div class="grid">${rest.map((e) => roomEntity(app, room, e))}</div>` : nothing;
    })()}
    ${graphs.length && !app.editing ? html`<div class="section-title">Geçmiş</div><div class="grid" style="--tile:320px">${graphs.map((g) => html`<div class="card"><div class="row between"><b>${entityName(app.hass, g, room.name)}</b><span class="muted">${formatState(app.hass, stateObj(app.hass, g))}</span></div><hev-graph .hass=${app.hass} entity-id=${g}></hev-graph></div>`)}</div>` : nothing}
  `;
}

function roomEntity(app, room, id) {
  if (!app.editing) return tile(app, id, {}, room.name);
  const hidden = room.hidden.includes(id);
  return html`<div class="edit-wrap ${hidden ? "hidden-ent" : ""}">${tile(app, id, {}, room.name)}
    <div class="edit-tools">
      <button class="btn small" title="Sola" @click=${() => app.moveEntity(room.id, id, -1)}><ha-icon icon="mdi:chevron-left"></ha-icon></button>
      <button class="btn small" title="Sağa" @click=${() => app.moveEntity(room.id, id, 1)}><ha-icon icon="mdi:chevron-right"></ha-icon></button>
      <button class="btn small" title=${hidden ? "Göster" : "Gizle"} @click=${() => app.toggleHidden(room.id, id)}><ha-icon icon=${hidden ? "mdi:eye" : "mdi:eye-off"}></ha-icon></button>
      <button class="btn small" title="Kaldır" @click=${() => app.removeEntity(room.id, id)}><ha-icon icon="mdi:close"></ha-icon></button>
    </div></div>`;
}

export function cameraCard(app, id, title) {
  const st = stateObj(app.hass, id);
  return html`<div class="cam-card" @click=${() => app.openDialog({ type: "camera", entityId: id })}>
    ${st && !isUnavailable(st) ? html`<img src=${cameraUrl(app.hass, id)} alt="" loading="lazy" />` : html`<div class="empty">Kamera ulaşılamıyor</div>`}
    <div class="cam-label"><ha-icon icon="mdi:cctv"></ha-icon>${title || entityName(app.hass, id)}</div>
  </div>`;
}

// ---------------------------------------------------------- remaining time
export function remainingItems(app) {
  const { hass } = app;
  const items = [];
  const now = Date.now();
  for (const st of Object.values(hass.states)) {
    const d = domainOf(st.entity_id);
    if (d === "timer" && (st.state === "active" || st.state === "paused")) {
      items.push({ id: st.entity_id, name: entityName(hass, st.entity_id), end: st.state === "active" && st.attributes.finishes_at ? new Date(st.attributes.finishes_at).getTime() : null, remaining: parseDuration(st.attributes.remaining), total: parseDuration(st.attributes.duration), paused: st.state === "paused" });
    } else if (d === "sensor" && st.attributes.device_class === "timestamp") {
      const t = new Date(st.state).getTime();
      const name = `${st.entity_id} ${st.attributes.friendly_name || ""}`;
      if (t > now && t - now < 12 * 3600 * 1000 && /finish|end|bitis|bitiş|remaining|kalan|done|complete|program/i.test(name))
        items.push({ id: st.entity_id, name: entityName(hass, st.entity_id), end: t, total: null });
    } else if (d === "sensor" && /remaining|kalan/i.test(st.entity_id) && ["min", "h", "s"].includes(st.attributes.unit_of_measurement) && Number(st.state) > 0) {
      const mult = { s: 1, min: 60, h: 3600 }[st.attributes.unit_of_measurement];
      items.push({ id: st.entity_id, name: entityName(hass, st.entity_id), remaining: Number(st.state) * mult, total: null });
    }
  }
  for (const t of Object.values(app.timers || {})) {
    if (t.state === "active" || t.state === "paused") items.push({ kitchen: t.id, name: t.name, end: t.state === "active" ? new Date(t.end).getTime() : null, remaining: t.remaining, total: t.duration, paused: t.state === "paused" });
  }
  return items;
}

function remainingCard(app, r) {
  const left = r.end ? (r.end - Date.now()) / 1000 : r.remaining;
  const pct = r.total ? Math.max(0, Math.min(100, 100 - (left / r.total) * 100)) : null;
  return html`<div class="card remaining" @click=${() => (r.kitchen ? app.go("kitchen") : app.openMoreInfo(r.id))}>
    <div class="row between"><b class="ellipsis">${r.name}</b>${r.paused ? html`<span class="chip">Duraklatıldı</span>` : nothing}</div>
    <div class="big-value">${duration(left)}</div>
    ${r.end ? html`<div class="muted">Bitiş ${new Date(r.end).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" })}</div>` : nothing}
    ${pct !== null ? html`<div class="tile-bar"><div style="width:${pct}%"></div></div>` : nothing}
  </div>`;
}

// --------------------------------------------------------------- security
export function securityView(app) {
  const { hass, config } = app;
  const sec = config.security;
  const alarm = sec.alarm && stateObj(hass, sec.alarm);
  const ents = sec.entities.filter((e) => stateObj(hass, e));
  const safety = ents.filter((e) => safetyKind(hass, e));
  const openings = ents.filter((e) => OPENING_CLASSES.has(stateObj(hass, e).attributes.device_class) && !safetyKind(hass, e));
  const motion = ents.filter((e) => MOTION_CLASSES.has(stateObj(hass, e).attributes.device_class));
  const other = ents.filter((e) => !safety.includes(e) && !openings.includes(e) && !motion.includes(e));
  const openNow = openings.filter((e) => stateObj(hass, e).state === "on");
  return html`
    <h1 class="page-title">Güvenlik</h1>
    ${app.safetyBanner()}
    <div class="grid" style="--tile:300px">
      ${alarm ? html`<div class="card alarm-card ${alarm.state}" @click=${() => app.openMoreInfo(sec.alarm)}>
        <ha-icon icon=${iconFor(alarm)} style="--mdc-icon-size:48px"></ha-icon>
        <div><div class="mi-title">${entityName(hass, sec.alarm)}</div><div class="big-value" style="font-size:26px">${formatState(hass, alarm)}</div></div></div>` : nothing}
      <div class="card"><div class="mi-title">Özet</div>
        <div class="list-item"><ha-icon icon="mdi:door-open"></ha-icon><span class="grow">Açık kapı/pencere</span><b class=${openNow.length ? "warn" : ""}>${openNow.length}</b></div>
        <div class="list-item"><ha-icon icon="mdi:lock"></ha-icon><span class="grow">Açık kilit</span><b>${sec.locks.filter((l) => stateObj(hass, l) && stateObj(hass, l).state !== "locked").length}</b></div>
        <div class="list-item"><ha-icon icon="mdi:smoke-detector"></ha-icon><span class="grow">Güvenlik sensörü</span><b class=${safety.some((e) => stateObj(hass, e).state === "on") ? "bad" : "ok"}>${safety.some((e) => stateObj(hass, e).state === "on") ? "UYARI" : "Temiz"}</b></div>
      </div>
    </div>
    ${sec.cameras.length ? html`<div class="section-title">Kameralar</div><div class="grid" style="--tile:320px">${sec.cameras.map((c) => cameraCard(app, c))}</div>` : nothing}
    ${sec.locks.length ? html`<div class="section-title">Kilitler</div><div class="grid">${sec.locks.map((l) => tile(app, l))}</div>` : nothing}
    ${safety.length ? html`<div class="section-title">Duman, gaz, su kaçağı</div><div class="grid">${safety.map((e) => tile(app, e))}</div>` : nothing}
    ${openings.length ? html`<div class="section-title">Kapı ve pencereler</div><div class="grid">${openings.map((e) => tile(app, e))}</div>` : nothing}
    ${motion.length ? html`<div class="section-title">Hareket</div><div class="grid">${motion.map((e) => tile(app, e))}</div>` : nothing}
    ${other.length ? html`<div class="section-title">Diğer</div><div class="grid">${other.map((e) => tile(app, e))}</div>` : nothing}
    <p class="muted" style="margin-top:24px;font-size:13px">HorasanEv bir ekran ve kumandadır, alarm ürünü değildir. Alarm, kilit ve ısıtıcıda yalnız panele güvenme.</p>
  `;
}

// ----------------------------------------------------------------- vacuum
export function vacuumView(app) {
  const { hass, config } = app;
  return html`<h1 class="page-title">Robot süpürge</h1>
    ${config.vacuum.entities.map((v) => {
      const st = stateObj(hass, v);
      if (!st) return nothing;
      return html`<div class="card" style="margin-bottom:var(--gap)"><hev-more-info .app=${app} entity-id=${v} .st=${st}></hev-more-info></div>`;
    })}
    ${config.vacuum.maintenance.length ? html`<div class="section-title">Bakım paneli</div><div class="card">${config.vacuum.maintenance.map((m) => app.maintenanceRow(m))}</div>` : nothing}
    ${config.vacuum.entities.length ? html`<div class="section-title">Temizlik geçmişi</div><div class="card"><hev-graph .hass=${hass} entity-id=${config.vacuum.entities[0]} no-controls></hev-graph><div class="muted" style="font-size:13px;margin-top:6px">Son 24 saat: renkli alanlar temizlik süreleri.</div></div>` : nothing}`;
}

// ------------------------------------------------------------------ media
export function mediaView(app) {
  const { hass, config } = app;
  const players = config.media.players.filter((p) => stateObj(hass, p));
  const playing = players.filter((p) => ["playing", "paused"].includes(stateObj(hass, p).state));
  return html`<h1 class="page-title">Medya</h1>
    ${config.media.shortcuts.length ? html`<div class="section-title">Kısayollar</div><div class="scenes">${config.media.shortcuts.map((s) => html`<button class="scene-btn" @click=${() => app.playShortcut(s)}><ha-icon icon=${s.icon || "mdi:playlist-music"}></ha-icon>${s.name}</button>`)}</div>` : nothing}
    ${playing.length ? html`<div class="section-title">Şimdi çalıyor</div><div class="grid" style="--tile:360px">${playing.map((p) => html`<div class="card"><hev-more-info .app=${app} entity-id=${p} .st=${stateObj(hass, p)}></hev-more-info></div>`)}</div>` : html`<div class="empty">Şu an çalan bir şey yok.</div>`}
    <div class="section-title">Hoparlörler ve TV</div>
    <div class="grid">${players.map((p) => tile(app, p))}</div>
    ${players.length > 1 ? html`<div class="section-title">Grup sesi</div><div class="card"><div class="muted" style="margin-bottom:6px">Çalan bütün hoparlörlerin sesini birlikte ayarla</div>
      <input type="range" min="0" max="100" value="30" @change=${(e) => app.groupVolume(playing.length ? playing : players, Number(e.target.value) / 100)} /></div>` : nothing}`;
}

// ----------------------------------------------------------------- energy
export function energyFlow(app) {
  const { hass, config } = app;
  const e = config.energy;
  const val = (id) => {
    const s = id && stateObj(hass, id);
    if (!s || isNaN(Number(s.state))) return null;
    const u = s.attributes.unit_of_measurement;
    return Number(s.state) * (u === "kW" ? 1000 : 1);
  };
  const solar = val(e.solar_power), grid = val(e.grid_power), batt = val(e.battery_power);
  const soc = e.battery_soc && stateObj(hass, e.battery_soc);
  const home = (solar || 0) + (grid || 0) + (batt || 0) || e.power.map(val).filter((v) => v !== null).reduce((a, b) => a + b, 0);
  const fmt = (w) => (w === null ? "—" : Math.abs(w) >= 1000 ? `${formatNumber(w / 1000, 2)} kW` : `${formatNumber(w, 0)} W`);
  const speed = (w) => (w ? Math.max(0.4, 3 - Math.min(2.6, Math.abs(w) / 1500)) : 0);
  const line = (x1, y1, x2, y2, w, rev) => svg`<line x1=${x1} y1=${y1} x2=${x2} y2=${y2} class="flow ${w ? "run" : ""} ${rev ? "rev" : ""}" style="animation-duration:${speed(w)}s"></line>`;
  const price = e.price && stateObj(hass, e.price);
  return html`<div class="card energy-flow">
    <svg viewBox="0 0 400 260">
      ${solar !== null ? line(200, 52, 200, 130, solar, false) : nothing}
      ${grid !== null ? line(62, 200, 200, 130, grid, grid < 0) : nothing}
      ${batt !== null ? line(338, 200, 200, 130, batt, batt < 0) : nothing}
      ${solar !== null ? svg`<g class="node solar"><circle cx="200" cy="40" r="30"></circle><text x="200" y="36">Güneş</text><text x="200" y="52" class="v">${fmt(solar)}</text></g>` : nothing}
      ${grid !== null ? svg`<g class="node grid"><circle cx="50" cy="210" r="30"></circle><text x="50" y="206">Şebeke</text><text x="50" y="222" class="v">${fmt(grid)}</text></g>` : nothing}
      ${batt !== null ? svg`<g class="node batt"><circle cx="350" cy="210" r="30"></circle><text x="350" y="206">Batarya${soc ? ` %${formatNumber(soc.state, 0)}` : ""}</text><text x="350" y="222" class="v">${fmt(batt)}</text></g>` : nothing}
      ${svg`<g class="node home"><circle cx="200" cy="140" r="38"></circle><text x="200" y="136">Ev</text><text x="200" y="154" class="v">${fmt(home)}</text></g>`}
    </svg>
    ${price ? html`<div class="row between"><span class="muted">Tarife</span><b>${formatState(hass, price)}</b></div>
      ${!isNaN(Number(price.state)) && home ? html`<div class="row between"><span class="muted">Şu anki maliyet</span><b>${formatNumber((home / 1000) * Number(price.state), 2)} ${(price.attributes.unit_of_measurement || "").split("/")[0]}/sa</b></div>` : nothing}` : nothing}
  </div>`;
}

export function energyView(app) {
  const { hass, config } = app;
  const powers = config.energy.power.filter((p) => stateObj(hass, p)).sort((a, b) => Number(stateObj(hass, b).state) - Number(stateObj(hass, a).state));
  const max = Math.max(1, ...powers.map((p) => Number(stateObj(hass, p).state) || 0));
  return html`<h1 class="page-title">Enerji</h1>
    <div class="grid" style="--tile:340px">
      ${energyFlow(app)}
      <div class="card"><div class="mi-title" style="margin-bottom:8px">Anlık tüketim</div>
        ${powers.length ? powers.map((p) => { const v = Number(stateObj(hass, p).state) || 0; return html`<div class="bar-row" @click=${() => app.openMoreInfo(p)}><span class="ellipsis">${entityName(hass, p)}</span><div class="bar"><div style="width:${(v / max) * 100}%"></div></div><b>${formatState(hass, stateObj(hass, p))}</b></div>`; }) : html`<div class="muted">Güç sensörü seçilmedi.</div>`}
      </div>
    </div>
    ${config.energy.daily.length ? html`<div class="section-title">Enerji sayaçları (30 gün)</div><div class="grid" style="--tile:340px">${config.energy.daily.slice(0, 4).map((d) => html`<div class="card"><div class="row between"><b>${entityName(hass, d)}</b><span class="muted">${formatState(hass, stateObj(hass, d))}</span></div><hev-graph .hass=${hass} entity-id=${d}></hev-graph></div>`)}</div>` : nothing}`;
}

// ---------------------------------------------------------------- climate
export function climateView(app) {
  const { hass, config } = app;
  const rooms = app.visibleRooms().filter((r) => r.temp_sensor && stateObj(hass, r.temp_sensor));
  return html`<h1 class="page-title">İklim ve kombi</h1>
    ${rooms.length ? html`<div class="section-title">Oda sıcaklıkları</div><div class="temps">${rooms.map((r) => {
      const s = stateObj(hass, r.temp_sensor);
      const t = domainOf(s.entity_id) === "climate" ? s.attributes.current_temperature : s.state;
      const h = r.humidity_sensor && stateObj(hass, r.humidity_sensor);
      const cls = Number(t) < 18 ? "cold" : Number(t) > 26 ? "hot" : "ok";
      return html`<div class="temp-pill ${cls}" @click=${() => app.openMoreInfo(r.temp_sensor)}><span>${r.name}</span><b>${formatNumber(t, 1)}°</b>${h ? html`<small>%${formatNumber(h.state, 0)}</small>` : nothing}</div>`;
    })}</div>` : nothing}
    <div class="grid" style="--tile:340px;margin-top:var(--gap)">
      ${config.climate.entities.filter((e) => stateObj(hass, e)).map((e) => html`<div class="card"><hev-more-info .app=${app} entity-id=${e} .st=${stateObj(hass, e)}></hev-more-info></div>`)}
    </div>
    ${!config.climate.entities.length ? html`<div class="empty">Klima, termostat ya da kombi bulunamadı.</div>` : nothing}`;
}

// --------------------------------------------------------------- calendar
export function calendarView(app) {
  const { hass, config } = app;
  const events = app.calendarEvents || [];
  const byDay = {};
  events.forEach((ev) => {
    const d = new Date(ev.start.dateTime || ev.start.date || ev.start);
    const key = d.toDateString();
    (byDay[key] = byDay[key] || { date: d, items: [] }).items.push(ev);
  });
  return html`<div class="row between"><h1 class="page-title">Aile takvimi</h1><button class="btn small" @click=${() => app.loadCalendar(true)}><ha-icon icon="mdi:refresh"></ha-icon>Yenile</button></div>
    <div class="grid" style="--tile:340px">
      <div class="card"><div class="mi-title">Yaklaşan 14 gün</div>
        ${Object.values(byDay).length ? Object.values(byDay).sort((a, b) => a.date - b.date).map((g) => html`<div class="cal-day"><div class="cal-date">${g.date.toLocaleDateString("tr-TR", { weekday: "short", day: "numeric", month: "short" })}</div>
          ${g.items.map((ev) => html`<div class="cal-ev" style="border-color:${ev._color}"><b>${ev.summary}</b><span class="muted">${ev.start.dateTime ? new Date(ev.start.dateTime).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" }) : "Tüm gün"} · ${entityName(hass, ev._cal)}</span></div>`)}</div>`) : html`<div class="muted" style="margin-top:8px">${config.calendar.calendars.length ? "Etkinlik yok." : "Takvim seçilmedi."}</div>`}
      </div>
      ${config.calendar.todos.filter((t) => stateObj(hass, t)).map((t) => todoCard(app, t))}
    </div>`;
}

function todoCard(app, entityId) {
  const items = (app.todoItems || {})[entityId] || [];
  const open = items.filter((i) => i.status !== "completed");
  const done = items.filter((i) => i.status === "completed").slice(0, 5);
  return html`<div class="card"><div class="mi-title">${entityName(app.hass, entityId)}</div>
    <form class="row" style="margin:10px 0" @submit=${(e) => { e.preventDefault(); const inp = e.target.querySelector("input"); if (inp.value.trim()) app.addTodo(entityId, inp.value.trim()); inp.value = ""; }}>
      <input class="grow" placeholder="Yeni madde ekle" /><button class="btn small primary"><ha-icon icon="mdi:plus"></ha-icon></button></form>
    ${open.map((i) => html`<label class="list-item"><input type="checkbox" @change=${() => app.completeTodo(entityId, i)} /><span class="grow">${i.summary}</span>${i.due ? html`<small class="muted">${i.due}</small>` : nothing}</label>`)}
    ${done.map((i) => html`<label class="list-item muted"><input type="checkbox" checked @change=${() => app.completeTodo(entityId, i, true)} /><s class="grow">${i.summary}</s></label>`)}
    ${!items.length ? html`<div class="muted">Liste boş.</div>` : nothing}
  </div>`;
}

// ---------------------------------------------------------------- kitchen
export function kitchenView(app) {
  const presets = [1, 3, 5, 10, 15, 20, 30, 45, 60];
  return html`<h1 class="page-title">Mutfak zamanlayıcısı</h1>
    <div class="grid" style="--tile:280px">
      ${Object.values(app.timers || {}).map((t) => {
        const left = t.state === "active" ? (new Date(t.end).getTime() - Date.now()) / 1000 : t.state === "paused" ? t.remaining : 0;
        const pct = t.duration ? 100 - (left / t.duration) * 100 : 0;
        return html`<div class="card kitchen ${t.state}">
          <div class="row between"><input class="kt-name" .value=${t.name} @change=${(e) => app.timerAction(t.id, "rename", null, e.target.value)} /><ha-icon icon="mdi:timer-sand"></ha-icon></div>
          <div class="kt-ring" style="--p:${pct}"><span>${t.state === "idle" ? "--:--" : duration(left)}</span></div>
          ${t.state === "idle" ? html`<div class="row wrap" style="justify-content:center">${presets.map((m) => html`<button class="btn small" @click=${() => app.timerAction(t.id, "start", m * 60)}>${m} dk</button>`)}
            <form class="row" @submit=${(e) => { e.preventDefault(); const v = Number(e.target.querySelector("input").value); if (v > 0) app.timerAction(t.id, "start", Math.round(v * 60)); }}><input type="number" min="0.1" step="0.5" placeholder="dk" style="width:80px" /><button class="btn small primary">Başlat</button></form></div>`
            : html`<div class="row" style="justify-content:center">
              ${t.state === "active" ? html`<button class="btn" @click=${() => app.timerAction(t.id, "pause")}><ha-icon icon="mdi:pause"></ha-icon></button>` : html`<button class="btn primary" @click=${() => app.timerAction(t.id, "resume")}><ha-icon icon="mdi:play"></ha-icon></button>`}
              <button class="btn" @click=${() => app.timerAction(t.id, "add", 60)}>+1 dk</button>
              <button class="btn" @click=${() => app.timerAction(t.id, "cancel")}><ha-icon icon="mdi:close"></ha-icon></button></div>`}
        </div>`;
      })}
    </div>
    <p class="muted" style="font-size:13px;margin-top:16px">Zamanlayıcılar Home Assistant'ta çalışır: tablet kapansa da sürer. Bitince bütün ekranlar haber verir ve <code>horasanev_timer_finished</code> olayı tetiklenir.</p>`;
}

// ----------------------------------------------------------------- people
export function peopleView(app) {
  const { hass, config } = app;
  return html`<h1 class="page-title">Kişiler</h1>
    <div class="grid" style="--tile:220px">${config.people.filter((p) => stateObj(hass, p)).map((p) => {
      const st = stateObj(hass, p);
      const pic = pictureOf(hass, st);
      return html`<div class="card person ${st.state === "home" ? "home" : ""}" @click=${() => app.openMoreInfo(p)}>
        ${pic ? html`<img src=${pic} alt="" />` : html`<div class="avatar"><ha-icon icon="mdi:account"></ha-icon></div>`}
        <b>${entityName(hass, p)}</b><span class="muted">${formatState(hass, st)} · ${relativeTime(st.last_changed)}</span></div>`;
    })}</div>
    ${!config.people.length ? html`<div class="empty">Kişi bulunamadı.</div>` : nothing}`;
}

// ----------------------------------------------------------------- health
export function healthView(app) {
  const { hass } = app;
  const all = Object.values(hass.states).filter((s) => !(hass.entities[s.entity_id] && (hass.entities[s.entity_id].hidden || hass.entities[s.entity_id].disabled_by)));
  const batteries = all.filter((s) => (s.attributes.device_class === "battery" && domainOf(s.entity_id) === "sensor" && !isNaN(Number(s.state)))).sort((a, b) => Number(a.state) - Number(b.state));
  const low = batteries.filter((s) => Number(s.state) <= 25);
  const lowBin = all.filter((s) => s.attributes.device_class === "battery" && domainOf(s.entity_id) === "binary_sensor" && s.state === "on");
  const shown = new Set(app.config.rooms.flatMap((r) => r.entities));
  const unavailable = all.filter((s) => shown.has(s.entity_id) && s.state === "unavailable");
  return html`<h1 class="page-title">Ev sağlığı</h1>
    <div class="grid" style="--tile:340px">
      <div class="card"><div class="mi-title">Pili azalan (${low.length + lowBin.length})</div>
        ${[...low, ...lowBin].map((s) => html`<div class="list-item" @click=${() => app.openMoreInfo(s.entity_id)}><ha-icon icon="mdi:battery-alert" class="warn"></ha-icon><span class="grow ellipsis">${entityName(hass, s.entity_id)}</span><b class="warn">${domainOf(s.entity_id) === "sensor" ? `%${s.state}` : "Düşük"}</b></div>`)}
        ${!low.length && !lowBin.length ? html`<div class="muted">Bütün piller iyi durumda.</div>` : nothing}</div>
      <div class="card"><div class="mi-title">Ulaşılamayan cihazlar (${unavailable.length})</div>
        ${unavailable.map((s) => html`<div class="list-item"><ha-icon icon="mdi:lan-disconnect" class="bad"></ha-icon><span class="grow ellipsis">${entityName(hass, s.entity_id)}</span><span class="muted">${relativeTime(s.last_changed)}</span></div>`)}
        ${!unavailable.length ? html`<div class="muted">Paneldeki bütün cihazlar çevrim içi.</div>` : nothing}</div>
      <div class="card"><div class="mi-title">Bütün piller</div>
        ${batteries.slice(0, 40).map((s) => html`<div class="bar-row"><span class="ellipsis">${entityName(hass, s.entity_id)}</span><div class="bar"><div style="width:${s.state}%;background:${Number(s.state) <= 25 ? "var(--hev-warn)" : "var(--hev-ok)"}"></div></div><b>%${s.state}</b></div>`)}</div>
    </div>`;
}

// ------------------------------------------------------------ custom page
export function customPageView(app, pageId) {
  const page = app.config.pages.find((p) => p.id === pageId);
  if (!page) return html`<div class="empty">Sayfa bulunamadı.</div>`;
  const cards = app.editing ? page.cards : page.cards.filter((c) => conditionsPass(app.hass, c.conditions));
  return html`<div class="row between"><h1 class="page-title">${page.title}</h1>
      ${app.editing ? html`<div class="row"><button class="btn small" @click=${() => app.openDialog({ type: "edit-page", pageId })}><ha-icon icon="mdi:pencil"></ha-icon>Sayfa</button>
        <button class="btn small primary" @click=${() => app.openDialog({ type: "edit-card", pageId, card: null })}><ha-icon icon="mdi:plus"></ha-icon>Kart ekle</button></div>` : nothing}</div>
    <div class="grid page-grid" style="--tile:${app.eff.large_cards ? 220 : 170}px">
      ${cards.map((c, i) => html`<div class="pcard size-${c.size || 1} ${app.editing && !conditionsPass(app.hass, c.conditions) ? "cond-off" : ""}">
        ${renderCard(app, c)}
        ${app.editing ? html`<div class="edit-tools">
          <button class="btn small" ?disabled=${i === 0} @click=${() => app.moveCard(pageId, c.id, -1)}><ha-icon icon="mdi:chevron-left"></ha-icon></button>
          <button class="btn small" ?disabled=${i === cards.length - 1} @click=${() => app.moveCard(pageId, c.id, 1)}><ha-icon icon="mdi:chevron-right"></ha-icon></button>
          <button class="btn small" @click=${() => app.openDialog({ type: "edit-card", pageId, card: c })}><ha-icon icon="mdi:pencil"></ha-icon></button>
          <button class="btn small" @click=${() => app.deleteCard(pageId, c.id)}><ha-icon icon="mdi:delete"></ha-icon></button></div>` : nothing}
      </div>`)}
    </div>
    ${!cards.length ? html`<div class="empty">Bu sayfada kart yok. ${app.editing ? "" : "Düzenle'ye basıp kart ekle."}</div>` : nothing}`;
}

export function renderCard(app, c) {
  const { hass } = app;
  switch (c.type) {
    case "entity":
      return c.entity_id ? tile(app, c.entity_id, c) : html`<div class="card muted">Cihaz seçilmedi</div>`;
    case "graph":
      return html`<div class="card"><div class="row between"><b>${c.title || entityName(hass, c.entity_id)}</b><span class="muted">${formatState(hass, stateObj(hass, c.entity_id))}</span></div><hev-graph .hass=${hass} entity-id=${c.entity_id} ?compact=${(c.size || 1) < 2}></hev-graph></div>`;
    case "camera":
      return cameraCard(app, c.entity_id, c.title);
    case "buttons":
      return html`<div class="card"><b>${c.title || ""}</b><div class="row wrap" style="margin-top:8px">${(c.entities || []).map((e) => html`<button class="btn small ${isActive(stateObj(hass, e)) ? "on" : ""}" @click=${() => app.runEntity(e)}><ha-icon icon=${iconFor(stateObj(hass, e))}></ha-icon>${entityName(hass, e)}</button>`)}</div></div>`;
    case "weather":
      return app.weatherCard(c.entity_id);
    case "clock":
      return html`<div class="card clock-card"><div class="big-clock">${app.clock}</div><div class="muted">${app.dateText}</div></div>`;
    case "markdown":
      return html`<div class="card"><b>${c.title || ""}</b><div class="md">${(c.text || "").split("\n").map((l) => html`<p>${l}</p>`)}</div></div>`;
    case "energy":
      return energyFlow(app);
    case "media":
      return c.entity_id && stateObj(hass, c.entity_id) ? html`<div class="card"><hev-more-info .app=${app} entity-id=${c.entity_id} .st=${stateObj(hass, c.entity_id)}></hev-more-info></div>` : html`<div class="card muted">Oynatıcı seçilmedi</div>`;
    case "remaining": {
      const items = remainingItems(app);
      return items.length ? html`<div class="grid" style="--tile:200px">${items.map((r) => remainingCard(app, r))}</div>` : html`<div class="card muted">Çalışan sayaç yok</div>`;
    }
    case "kitchen":
      return html`<div class="card" @click=${() => app.go("kitchen")}><b>Mutfak zamanlayıcısı</b>${Object.values(app.timers || {}).filter((t) => t.state !== "idle").map((t) => html`<div class="row between"><span>${t.name}</span><b>${duration(t.state === "active" ? (new Date(t.end) - Date.now()) / 1000 : t.remaining)}</b></div>`)}</div>`;
    case "calendar":
      return html`<div class="card" @click=${() => app.go("calendar")}><b>Takvim</b>${(app.calendarEvents || []).slice(0, 4).map((ev) => html`<div class="cal-ev" style="border-color:${ev._color}"><b>${ev.summary}</b><span class="muted">${new Date(ev.start.dateTime || ev.start.date).toLocaleString("tr-TR", { weekday: "short", hour: "2-digit", minute: "2-digit" })}</span></div>`)}</div>`;
    default:
      return html`<div class="card muted">Bilinmeyen kart</div>`;
  }
}

// -------------------------------------------------------------- helpers
export function roomOfEntity(app, id) {
  const area = areaOf(app.hass, id);
  return app.config.rooms.find((r) => r.entities.includes(id)) || app.config.rooms.find((r) => r.area_id === area);
}
