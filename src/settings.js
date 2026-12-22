// Settings, editors, the setup wizard and panel automations.
import { talkButton } from "./talk.js";
import { html, nothing } from "lit";
import { domainOf, entityName, relativeTime, stateObj, uid } from "./ha.js";
import { THEMES, autoFloorplan, autoLayout, missingEntities, roomIcon } from "./model.js";

const SECTIONS = [
  ["general", "mdi:tune-variant", "Genel"],
  ["tablet", "mdi:tablet", "Bu tablet"],
  ["tablets", "mdi:tablet-dashboard", "Bütün ekranlar"],
  ["home", "mdi:home-edit", "Ana ekran"],
  ["rooms", "mdi:floor-plan", "Odalar"],
  ["security", "mdi:shield-home", "Güvenlik ve zil"],
  ["automations", "mdi:robot", "Panel otomasyonları"],
  ["announce", "mdi:bullhorn", "Duyuru ve interkom"],
  ["media", "mdi:music", "Medya"],
  ["sources", "mdi:database-cog", "Sayfa kaynakları"],
  ["backup", "mdi:backup-restore", "Yedek"],
  ["about", "mdi:information-outline", "Hakkında"],
];

export function settingsView(app) {
  const sec = app.settingsSection || "general";
  return html`<h1 class="page-title">Ayarlar</h1>
    <div class="settings">
      <nav class="settings-nav">${SECTIONS.map(([id, icon, label]) => html`<button class=${sec === id ? "sel" : ""} @click=${() => { app.settingsSection = id; app.requestUpdate(); }}><ha-icon icon=${icon}></ha-icon><span>${label}</span></button>`)}</nav>
      <div class="settings-body card">${section(app, sec)}</div>
    </div>`;
}

const field = (label, control, hint) => html`<div class="field"><label>${label}</label>${control}${hint ? html`<small class="muted">${hint}</small>` : nothing}</div>`;
const check = (label, value, onChange) => html`<label class="row" style="margin:8px 0"><input type="checkbox" .checked=${!!value} @change=${(e) => onChange(e.target.checked)} />${label}</label>`;

function section(app, sec) {
  const s = app.config.settings;
  const set = (patch) => app.patchSettings(patch);
  switch (sec) {
    case "general":
      return html`
        ${field("Tema", html`<div class="theme-grid">${Object.entries(THEMES).filter(([, t]) => !t.seasonal).map(([id, t]) => html`<button class="theme-sw ${s.theme === id ? "sel" : ""}" style="background:${t.bg};color:${t.text};border-color:${t.accent}" @click=${() => set({ theme: id })}><span style="background:${t.accent}"></span>${t.name}</button>`)}</div>`)}
        ${check("Özel gün ve mevsim temaları (yılbaşı, kış, ilkbahar)", s.seasonal_themes, (v) => set({ seasonal_themes: v }))}
        ${check("Canlı hava arka planı (dışarıdaki havaya göre değişir)", s.live_weather_bg, (v) => set({ live_weather_bg: v }))}
        ${field("Hava durumu", app.entityPicker(s.weather_entity, (v) => set({ weather_entity: v }), ["weather"]))}
        <div class="section-title">Gece görünümü</div>
        ${check("Saate göre gece görünümünü aç", s.night.enabled, (v) => set({ night: { ...s.night, enabled: v } }))}
        <div class="row wrap">${field("Başlangıç", html`<input type="time" .value=${s.night.start} @change=${(e) => set({ night: { ...s.night, start: e.target.value } })} />`)}${field("Bitiş", html`<input type="time" .value=${s.night.end} @change=${(e) => set({ night: { ...s.night, end: e.target.value } })} />`)}</div>
        <div class="section-title">Ekran koruyucu</div>
        ${check("Ekran koruyucu açık", s.screensaver.enabled, (v) => set({ screensaver: { ...s.screensaver, enabled: v } }))}
        <div class="row wrap">
          ${field("Süre (saniye)", html`<input type="number" min="15" .value=${String(s.screensaver.timeout)} @change=${(e) => set({ screensaver: { ...s.screensaver, timeout: Number(e.target.value) } })} />`)}
          ${field("Görünüm", html`<select @change=${(e) => set({ screensaver: { ...s.screensaver, style: e.target.value } })}>${[["clock", "Saat ve hava"], ["photo", "Fotoğraf slaytı"], ["dim", "Kararmış panel"], ["black", "Siyah ekran"]].map(([v, l]) => html`<option value=${v} ?selected=${s.screensaver.style === v}>${l}</option>`)}</select>`)}
        </div>
        ${s.screensaver.style === "photo" ? field("Fotoğraf adresleri (her satıra bir adres; /local/... ya da medya)", html`<textarea rows="3" .value=${(s.screensaver.photos || []).join("\n")} @change=${(e) => set({ screensaver: { ...s.screensaver, photos: e.target.value.split("\n").map((x) => x.trim()).filter(Boolean) } })}></textarea>`) : nothing}
        <div class="section-title">Davranış</div>
        ${check("Performans modu (bütün animasyonlar durur)", s.performance_mode, (v) => set({ performance_mode: v }))}
        ${check("Sesler (zil, uyarı, zamanlayıcı)", s.sound, (v) => set({ sound: v }))}
        ${field("Belirli süre sonra ana ekrana dön (saniye, 0 kapalı)", html`<input type="number" min="0" .value=${String(s.return_home_after || 0)} @change=${(e) => set({ return_home_after: Number(e.target.value) })} />`)}
        ${field("Uzun basınca", actionSelect(s.hold_action, (v) => set({ hold_action: v })))}
        ${field("Çift dokununca", actionSelect(s.double_action, (v) => set({ double_action: v })))}
        <div class="section-title">Güvenlik</div>
        ${field("Panel PIN kodu (düzenleme, ayarlar ve panel kilidi için)", html`<input type="password" inputmode="numeric" maxlength="8" placeholder="Boş: PIN yok" .value=${s.pin || ""} @change=${(e) => set({ pin: e.target.value.replace(/\D/g, "") })} />`)}
        ${check("Paneli yalnız Home Assistant yöneticileri düzenleyebilsin", s.admin_only_edit, (v) => set({ admin_only_edit: v }))}
      `;
    case "tablet":
      return tabletForm(app, app.tablet, true);
    case "tablets":
      return html`<p class="muted">Evdeki bütün ekranları buradan adlandır, ayarla, mesaj gönder.</p>
        ${Object.values(app.tablets).sort((a, b) => (b.last_seen || "").localeCompare(a.last_seen || "")).map((t) => html`<div class="list-item">
          <ha-icon icon="mdi:tablet"></ha-icon>
          <div class="grow"><b>${t.name}</b>${t.id === app.tabletId ? html` <span class="chip">bu tablet</span>` : nothing}<div class="muted" style="font-size:13px">${t.info && t.info.user ? t.info.user + " · " : ""}${t.info ? `${t.info.width}×${t.info.height} · ` : ""}son görülme ${t.last_seen ? relativeTime(t.last_seen) : "—"}</div></div>
          <button class="btn small" @click=${() => app.openDialog({ type: "edit-tablet", tabletId: t.id })}><ha-icon icon="mdi:pencil"></ha-icon></button>
          <button class="btn small" title="Tanımla" @click=${() => app.broadcast({ type: "identify" }, [t.id])}><ha-icon icon="mdi:eye"></ha-icon></button>
          <button class="btn small" title="Yenile" @click=${() => app.broadcast({ type: "reload" }, [t.id])}><ha-icon icon="mdi:refresh"></ha-icon></button>
          ${t.id !== app.tabletId ? html`<button class="btn small" title="Sil" @click=${() => app.confirmAction(`${t.name} silinsin mi?`, () => app.ws({ type: "horasanev/tablet/delete", tablet_id: t.id }))}><ha-icon icon="mdi:delete"></ha-icon></button>` : nothing}
        </div>`)}
        <div class="row" style="margin-top:12px"><button class="btn" @click=${() => app.broadcast({ type: "reload" })}><ha-icon icon="mdi:refresh"></ha-icon>Bütün ekranları yenile</button></div>`;
    case "home":
      return homeSection(app);
    case "rooms":
      return html`${app.config.rooms.map((r, i) => html`<div class="list-item"><ha-icon icon=${r.icon}></ha-icon><span class="grow"><b>${r.name}</b> <span class="muted">${r.entities.length} cihaz</span></span>
          <button class="btn small" ?disabled=${i === 0} @click=${() => app.moveRoom(r.id, -1)}><ha-icon icon="mdi:arrow-up"></ha-icon></button>
          <button class="btn small" ?disabled=${i === app.config.rooms.length - 1} @click=${() => app.moveRoom(r.id, 1)}><ha-icon icon="mdi:arrow-down"></ha-icon></button>
          <button class="btn small" @click=${() => app.openDialog({ type: "edit-room", roomId: r.id })}><ha-icon icon="mdi:pencil"></ha-icon></button></div>`)}
        <button class="btn" style="margin-top:10px" @click=${() => app.addRoom()}><ha-icon icon="mdi:plus"></ha-icon>Oda ekle</button>`;
    case "security": {
      const sec = app.config.security;
      const db = app.config.doorbell;
      const setSec = (p) => app.patchConfig({ security: { ...sec, ...p } });
      const setDb = (p) => app.patchConfig({ doorbell: { ...db, ...p } });
      return html`
        ${field("Alarm paneli", app.entityPicker(sec.alarm, (v) => setSec({ alarm: v }), ["alarm_control_panel"]))}
        ${field("Kameralar", app.multiPicker(sec.cameras, (v) => setSec({ cameras: v }), ["camera"]))}
        ${field("Kilitler", app.multiPicker(sec.locks, (v) => setSec({ locks: v }), ["lock"]))}
        ${field("Sensörler (kapı, pencere, hareket, duman, gaz, su)", app.multiPicker(sec.entities, (v) => setSec({ entities: v }), ["binary_sensor"]))}
        <small class="muted">Duman, gaz, karbonmonoksit ve su kaçağı sensörleri, adı ne olursa olsun kendiliğinden uyarı verir.</small>
        <div class="section-title">Kapı zili</div>
        ${check("Zil çalınca kamerayı ekranın ortasında aç", db.enabled, (v) => setDb({ enabled: v }))}
        ${field("Zil (event, binary_sensor ya da button)", app.entityPicker(db.trigger, (v) => setDb({ trigger: v }), ["event", "binary_sensor", "sensor", "input_boolean"]))}
        ${field("Kamera", app.entityPicker(db.camera, (v) => setDb({ camera: v }), ["camera"]))}
        ${field("Kamera penceresindeki kilit düğmesi", app.entityPicker(db.lock, (v) => setDb({ lock: v }), ["lock", "button", "switch", "script"]))}
        ${field("Pencere kaç saniye sonra kapansın", html`<input type="number" min="5" .value=${String(db.close_after || 60)} @change=${(e) => setDb({ close_after: Number(e.target.value) })} />`)}
        <small class="muted">Zilin hangi tabletlerde açılacağını "Bütün ekranlar"dan her tablet için seçebilirsin.</small>`;
    }
    case "automations":
      return automationsSection(app);
    case "announce":
      return html`
        ${field("Sesli duyuru için TTS", app.entityPicker(s.tts_entity, (v) => set({ tts_entity: v }), ["tts"]))}
        ${field("Duyuru hoparlörleri", app.multiPicker(s.announce_players || [], (v) => set({ announce_players: v }), ["media_player"]))}
        <h3 style="margin:18px 0 6px">Bas konuş (diyafon)</h3>
        <label class="row" style="margin:6px 0"><input type="checkbox" .checked=${s.talk_enabled !== false} @change=${(e) => set({ talk_enabled: e.target.checked })} />Üst çubukta bas konuş düğmesi</label>
        <label class="row" style="margin:6px 0"><input type="checkbox" .checked=${s.talk_speakers !== false} @change=${(e) => set({ talk_speakers: e.target.checked })} />Sesli mesajı hoparlörlerden de çal</label>
        ${phoneChips(app, "Duyuru ve bas konuş telefonları", s.announce_phones || [], (v) => set({ announce_phones: v }))}
        ${field("Bas konuş hoparlörleri (boş: duyuru hoparlörleri)", app.multiPicker(s.talk_players || [], (v) => set({ talk_players: v }), ["media_player"]))}
        <p class="muted" style="font-size:13px">Mikrofon düğmesini basılı tut, konuş, bırak: ses bütün tabletlerde ve seçili hoparlörlerde çalar. Gelen mesajda "Bas cevapla" ile yalnız gönderene cevap verilir. Mikrofon tarayıcı kuralı gereği yalnız HTTPS adresinden (Nabu Casa ya da SSL) çalışır. Seçili telefonlara uygulama kapalıyken de bildirim gider: iPhone'da bildirime basılı tutunca ses çalar, Android'de bildirime dokununca açılır.</p>
        <button class="btn primary" @click=${() => app.openDialog({ type: "announce" })}><ha-icon icon="mdi:bullhorn"></ha-icon>Duyuru yap</button>
        <p class="muted" style="font-size:13px">Duyuru, seçtiğin hoparlörlerde okunur ve istersen bütün tabletlerde yazı olarak çıkar. Tablete mesaj (interkom) göndermek için de bu pencereyi kullan.</p>`;
    case "media": {
      const m = app.config.media;
      const setM = (p) => app.patchConfig({ media: { ...m, ...p } });
      return html`
        ${field("Medya sayfasındaki oynatıcılar", app.multiPicker(m.players, (v) => setM({ players: v }), ["media_player"]))}
        <div class="section-title">Kısayollar</div>
        ${m.shortcuts.map((sc, i) => html`<div class="row wrap list-item">
          <input placeholder="Ad" .value=${sc.name} @change=${(e) => { const l = [...m.shortcuts]; l[i] = { ...sc, name: e.target.value }; setM({ shortcuts: l }); }} />
          <input class="grow" placeholder="media_content_id (ör. spotify:playlist:…, radyo adresi)" .value=${sc.media_content_id} @change=${(e) => { const l = [...m.shortcuts]; l[i] = { ...sc, media_content_id: e.target.value }; setM({ shortcuts: l }); }} />
          <select @change=${(e) => { const l = [...m.shortcuts]; l[i] = { ...sc, media_content_type: e.target.value }; setM({ shortcuts: l }); }}>${["music", "playlist", "url", "channel", "radio"].map((t) => html`<option ?selected=${t === sc.media_content_type}>${t}</option>`)}</select>
          ${app.entityPicker(sc.player, (v) => { const l = [...m.shortcuts]; l[i] = { ...sc, player: v }; setM({ shortcuts: l }); }, ["media_player"])}
          <button class="btn small" @click=${() => setM({ shortcuts: m.shortcuts.filter((_, j) => j !== i) })}><ha-icon icon="mdi:delete"></ha-icon></button></div>`)}
        <button class="btn small" @click=${() => setM({ shortcuts: [...m.shortcuts, { id: uid(), name: "Yeni kısayol", media_content_id: "", media_content_type: "music", player: m.players[0] || null }] })}><ha-icon icon="mdi:plus"></ha-icon>Kısayol ekle</button>
        <div class="section-title">Gösterilecek kaynaklar</div>
        ${m.players.filter((p) => stateObj(app.hass, p) && (stateObj(app.hass, p).attributes.source_list || []).length).map((p) => {
          const hidden = (m.hidden_sources || {})[p] || [];
          return html`<div class="field"><label>${entityName(app.hass, p)}</label><div class="row wrap">${stateObj(app.hass, p).attributes.source_list.map((src) => html`<label class="chip"><input type="checkbox" .checked=${!hidden.includes(src)} @change=${(e) => {
            const next = e.target.checked ? hidden.filter((x) => x !== src) : [...hidden, src];
            setM({ hidden_sources: { ...(m.hidden_sources || {}), [p]: next } });
          }} />${src}</label>`)}</div></div>`;
        })}`;
    }
    case "sources": {
      const c = app.config;
      return html`
        <div class="section-title">Enerji</div>
        ${field("Güneş gücü", app.entityPicker(c.energy.solar_power, (v) => app.patchConfig({ energy: { ...c.energy, solar_power: v } }), ["sensor"]))}
        ${field("Şebeke gücü (eksi: şebekeye veriş)", app.entityPicker(c.energy.grid_power, (v) => app.patchConfig({ energy: { ...c.energy, grid_power: v } }), ["sensor"]))}
        ${field("Batarya gücü", app.entityPicker(c.energy.battery_power, (v) => app.patchConfig({ energy: { ...c.energy, battery_power: v } }), ["sensor"]))}
        ${field("Batarya doluluğu", app.entityPicker(c.energy.battery_soc, (v) => app.patchConfig({ energy: { ...c.energy, battery_soc: v } }), ["sensor"]))}
        ${field("Elektrik fiyatı / dinamik tarife", app.entityPicker(c.energy.price, (v) => app.patchConfig({ energy: { ...c.energy, price: v } }), ["sensor", "input_number"]))}
        ${field("Güç sensörleri (anlık tüketim listesi)", app.multiPicker(c.energy.power, (v) => app.patchConfig({ energy: { ...c.energy, power: v } }), ["sensor"]))}
        ${field("Enerji sayaçları (grafik)", app.multiPicker(c.energy.daily, (v) => app.patchConfig({ energy: { ...c.energy, daily: v } }), ["sensor"]))}
        <div class="section-title">İklim</div>
        ${field("Klima, termostat, kombi", app.multiPicker(c.climate.entities, (v) => app.patchConfig({ climate: { ...c.climate, entities: v } }), ["climate", "water_heater", "humidifier"]))}
        <div class="section-title">Robot süpürge</div>
        ${field("Robotlar", app.multiPicker(c.vacuum.entities, (v) => app.patchConfig({ vacuum: { ...c.vacuum, entities: v } }), ["vacuum"]))}
        ${field("Bakım sensörleri (fırça, filtre, sensör ömrü)", app.multiPicker(c.vacuum.maintenance, (v) => app.patchConfig({ vacuum: { ...c.vacuum, maintenance: v } }), ["sensor"]))}
        <div class="section-title">Takvim ve yapılacaklar</div>
        ${field("Takvimler", app.multiPicker(c.calendar.calendars, (v) => app.patchConfig({ calendar: { ...c.calendar, calendars: v } }), ["calendar"]))}
        ${field("Yapılacaklar listeleri", app.multiPicker(c.calendar.todos, (v) => app.patchConfig({ calendar: { ...c.calendar, todos: v } }), ["todo"]))}
        <div class="section-title">Kişiler</div>
        ${field("Kişiler", app.multiPicker(c.people, (v) => app.patchConfig({ people: v }), ["person"]))}`;
    }
    case "backup":
      return html`
        <div class="row wrap">
          <button class="btn" @click=${() => app.exportConfig()}><ha-icon icon="mdi:download"></ha-icon>Ayarları dışa aktar</button>
          <label class="btn"><ha-icon icon="mdi:upload"></ha-icon>İçe aktar<input type="file" accept="application/json" hidden @change=${(e) => app.importConfig(e.target.files[0])} /></label>
          <button class="btn" @click=${() => app.confirmAction("Kurulum sihirbazı yeniden çalışsın mı? Mevcut düzen yedeklenir.", () => app.go("wizard"))}><ha-icon icon="mdi:auto-fix"></ha-icon>Sihirbazı yeniden çalıştır</button>
        </div>
        <div class="section-title">Otomatik yedekler</div>
        <p class="muted" style="font-size:13px">Her kayıttan önce önceki düzen Home Assistant'ta saklanır (son 15).</p>
        ${(app.backups || []).map((b) => html`<div class="list-item"><ha-icon icon="mdi:history"></ha-icon><span class="grow">${new Date(b.time).toLocaleString("tr-TR")} <span class="muted">${b.user || ""}</span></span>
          <button class="btn small" @click=${() => app.confirmAction("Bu yedeğe dönülsün mü?", () => app.ws({ type: "horasanev/restore", backup_id: b.id }).then(() => app.toast("Yedek geri yüklendi")))}>Geri yükle</button></div>`)}
        <button class="btn small" @click=${() => app.loadBackups()}><ha-icon icon="mdi:refresh"></ha-icon>Listeyi yenile</button>`;
    case "about":
      return html`<h2>HorasanEv ${app.version}</h2>
        <p>Home Assistant için otomatik, oda tabanlı tablet paneli. Bütün özellikler açık; lisans, hesap ya da bulut yok.</p>
        <p class="muted">Panel senin Home Assistant'ında çalışır, dışarıya veri göndermez. Düzen Home Assistant deposunda (<code>.storage/horasanev.data</code>) saklanır.</p>
        <p class="muted">Home Assistant otomasyonlarından panele mesaj göndermek için servisler: <code>horasanev.notify</code>, <code>horasanev.navigate</code>, <code>horasanev.show_camera</code>, <code>horasanev.wake</code>.</p>
        <p class="muted">HorasanEv bir ekran ve kumandadır; güvenlik ya da alarm ürünü değildir. Paneli ve Home Assistant'ı internete doğrudan açma.</p>`;
    default:
      return nothing;
  }
}

export function actionSelect(value, onChange) {
  return html`<select @change=${(e) => onChange(e.target.value)}>${[["default", "Varsayılan (aç/kapa)"], ["toggle", "Aç/kapa"], ["more-info", "Ayrıntı penceresi"], ["none", "Hiçbir şey"]].map(([v, l]) => html`<option value=${v} ?selected=${value === v}>${l}</option>`)}</select>`;
}

function powerForm(app, tablet, self, save) {
  const power = { save: false, service: "", bright: 80, idle: 0, timeout: 60, ...(tablet.power || {}) };
  const set = (patch) => save({ power: { ...power, ...patch } });
  const num = (key, min, max) => html`<input type="number" min=${min} max=${max} .value=${String(power[key])} @change=${(e) => set({ [key]: Math.max(min, Math.min(max, Number(e.target.value) || 0)) })} />`;
  return html`
    ${check("Enerji tasarrufu: oda boşken ekran kararsın", power.save, (v) => set({ save: v }))}
    ${power.save ? html`<div class="row wrap">
        ${field("Kimse yokken kaç saniye sonra", num("timeout", 15, 3600))}
        ${field("Açık parlaklık (%)", num("bright", 5, 100))}
        ${field("Boş parlaklık (%)", num("idle", 0, 100))}
      </div>
      ${field("Bu tabletin Home Assistant uygulaması", html`<select @change=${(e) => set({ service: e.target.value })}><option value="">Seçilmedi: yalnız siyah ekran</option>${app.phoneServices().map((p) => html`<option value=${p.id} ?selected=${power.service === p.id}>${p.name}</option>`)}</select>`, "Seçilince ekranın gerçek ışığı kısılır; asıl tasarruf budur. iPad: uygulamada kiosk modu ve uzaktan komutlar açık olmalı. Android: sistem ayarlarını değiştirme izni gerekir.")}
      ${self && power.service ? html`<button class="btn small" @click=${() => { app.setBacklight(power.idle); setTimeout(() => app.setBacklight(power.bright), 4000); app.toast("Ekran kısılıp 4 saniye sonra açılmalı"); }}><ha-icon icon="mdi:brightness-6"></ha-icon>Parlaklığı dene</button>` : nothing}` : nothing}`;
}

function chargeForm(app, tablet, save) {
  const charge = { on: false, battery: "", plug: "", low: 30, high: 80, ...(tablet.charge || {}) };
  const set = (patch) => save({ charge: { ...charge, ...patch } });
  const { states } = app.hass;
  const batteries = Object.keys(states).filter((id) => id.startsWith("sensor.") && states[id].attributes.device_class === "battery");
  const num = (key, min, max) => html`<input type="number" min=${min} max=${max} .value=${String(charge[key])} @change=${(e) => set({ [key]: Math.max(min, Math.min(max, Number(e.target.value) || min)) })} />`;
  const level = states[charge.battery];
  return html`
    ${check("Pil koruma: şarjı akıllı prizle yönet", charge.on, (v) => set({ on: v }))}
    ${charge.on ? html`
      ${field("Tabletin pil sensörü", html`<select @change=${(e) => set({ battery: e.target.value })}><option value="">Seç</option>${batteries.map((id) => html`<option value=${id} ?selected=${charge.battery === id}>${states[id].attributes.friendly_name || id} (${states[id].state}%)</option>`)}</select>`)}
      ${field("Tabletin takılı olduğu akıllı priz", app.entityPicker(charge.plug, (v) => set({ plug: v }), ["switch"]), "Bu prizde yalnız tabletin adaptörü takılı olsun; priz kendiliğinden açılıp kapanır.")}
      <div class="row wrap">
        ${field("Şarj başlasın (%)", num("low", 15, 70))}
        ${field("Şarj dursun (%)", num("high", 40, 100))}
      </div>
      <small class="muted">${charge.battery && charge.plug ? `Pil %${level ? level.state : "?"}, priz ${states[charge.plug] ? (states[charge.plug].state === "on" ? "açık" : states[charge.plug].state === "off" ? "kapalı" : "ulaşılamıyor") : "yok"}. ` : "Çalışması için pil sensörünü ve prizi seç. "}6 saat pil bilgisi gelmezse priz güvenlik için açılır.</small>` : nothing}`;
}

export function tabletForm(app, tablet, self) {
  if (!tablet) return html`<div class="muted">Tablet kaydı yükleniyor…</div>`;
  const save = (patch) => app.saveTablet(tablet.id, patch);
  const pages = app.pageList();
  return html`
    ${field("Tablet adı", html`<input .value=${tablet.name || ""} @change=${(e) => save({ name: e.target.value })} />`)}
    ${field("Bu tablette gösterilecek odalar (boş: hepsi)", html`<div class="row wrap">${app.config.rooms.map((r) => html`<label class="chip"><input type="checkbox" .checked=${(tablet.rooms || []).includes(r.id)} @change=${(e) => {
      const list = new Set(tablet.rooms || []);
      e.target.checked ? list.add(r.id) : list.delete(r.id);
      save({ rooms: [...list] });
    }} />${r.name}</label>`)}</div>`)}
    ${field("Açılış sayfası", html`<select @change=${(e) => save({ start_page: e.target.value })}>${pages.map((p) => html`<option value=${p.key} ?selected=${(tablet.start_page || "home") === p.key}>${p.label}</option>`)}</select>`)}
    ${field("Tema", html`<select @change=${(e) => save({ theme: e.target.value || null })}><option value="">Evin teması</option>${Object.entries(THEMES).map(([id, t]) => html`<option value=${id} ?selected=${tablet.theme === id}>${t.name}</option>`)}</select>`)}
    ${field("Hareketle uyanma sensörleri", app.multiPicker(tablet.wake_sensors || [], (v) => save({ wake_sensors: v }), ["binary_sensor"]), "Biri algılanınca ekran uyanır, algılama sürdükçe kararmaz.")}
    ${powerForm(app, tablet, self, save)}
    ${chargeForm(app, tablet, save)}
    <div class="row wrap">
      ${field("Ekran koruyucu süresi (sn, boş: evin ayarı)", html`<input type="number" min="15" .value=${String((tablet.screensaver || {}).timeout || "")} @change=${(e) => save({ screensaver: { ...(tablet.screensaver || {}), timeout: e.target.value ? Number(e.target.value) : undefined } })} />`)}
      ${field("Ekran koruyucu görünümü", html`<select @change=${(e) => save({ screensaver: { ...(tablet.screensaver || {}), style: e.target.value || undefined } })}><option value="">Evin ayarı</option>${[["clock", "Saat ve hava"], ["photo", "Fotoğraf"], ["dim", "Kararmış"], ["black", "Siyah"]].map(([v, l]) => html`<option value=${v} ?selected=${(tablet.screensaver || {}).style === v}>${l}</option>`)}</select>`)}
    </div>
    <div class="row wrap">
      ${field("Rahatsız etmeyin: başlangıç", html`<input type="time" .value=${(tablet.dnd || {}).start || ""} @change=${(e) => save({ dnd: { ...(tablet.dnd || {}), start: e.target.value } })} />`)}
      ${field("bitiş", html`<input type="time" .value=${(tablet.dnd || {}).end || ""} @change=${(e) => save({ dnd: { ...(tablet.dnd || {}), end: e.target.value } })} />`)}
    </div>
    <div class="row wrap">
      ${field("Ekran saatleri: açılış", html`<input type="time" .value=${(tablet.screen_hours || {}).on || ""} @change=${(e) => save({ screen_hours: { ...(tablet.screen_hours || {}), on: e.target.value } })} />`)}
      ${field("kapanış", html`<input type="time" .value=${(tablet.screen_hours || {}).off || ""} @change=${(e) => save({ screen_hours: { ...(tablet.screen_hours || {}), off: e.target.value } })} />`, "Bu saatler dışında ekran siyah kalır, dokununca açılır.")}
    </div>
    ${field("Ana ekrana dönüş (sn, boş: evin ayarı)", html`<input type="number" min="0" .value=${tablet.return_home === undefined || tablet.return_home === null ? "" : String(tablet.return_home)} @change=${(e) => save({ return_home: e.target.value === "" ? null : Number(e.target.value) })} />`)}
    ${check("Büyük kartlar (uzaktan okunur)", tablet.large_cards, (v) => save({ large_cards: v }))}
    ${check("Kapı zili çalınca bu tablette kamerayı aç", tablet.doorbell_target !== false, (v) => save({ doorbell_target: v }))}
    ${self ? html`<div class="row wrap" style="margin-top:12px"><button class="btn" @click=${() => app.fullscreen()}><ha-icon icon="mdi:fullscreen"></ha-icon>Tam ekran</button>
      <button class="btn" @click=${() => app.toggleHaSidebar()}><ha-icon icon="mdi:menu"></ha-icon>HA menüsünü gizle/göster</button></div>` : nothing}
  `;
}

function homeSection(app) {
  const h = app.config.home;
  const setH = (p) => app.patchConfig({ home: { ...h, ...p } });
  const kinds = [["lights_on", "Açık ışık sayısı"], ["open_openings", "Açık kapı/pencere"], ["playing", "Çalan medya"], ["kitchen_timers", "Mutfak zamanlayıcısı"], ["entity", "Bir cihazın durumu"], ["people_home", "Evdekiler"]];
  return html`
    ${check("Hızlı sahneleri göster", h.show_scenes !== false, (v) => setH({ show_scenes: v }))}
    ${field("Hızlı sahneler ve betikler", app.multiPicker(h.favorites, (v) => setH({ favorites: v }), ["scene", "script", "button", "input_button"]))}
    <div class="section-title">Özet çipleri</div>
    <p class="muted" style="font-size:13px">Çip yalnız bir durumda görünebilir ya da durum belirli süredir sürüyorsa çıkar. Zamanlayıcı çipi geri sayım gösterir.</p>
    ${h.chips.map((c, i) => {
      const upd = (p) => { const l = [...h.chips]; l[i] = { ...c, ...p }; setH({ chips: l }); };
      return html`<div class="card" style="margin-bottom:10px;padding:12px">
        <div class="row wrap">
          <select @change=${(e) => upd({ kind: e.target.value })}>${kinds.map(([v, l]) => html`<option value=${v} ?selected=${c.kind === v}>${l}</option>`)}</select>
          <input placeholder="Etiket" .value=${c.label || ""} @change=${(e) => upd({ label: e.target.value })} style="width:140px" />
          <input placeholder="mdi:ikon" .value=${c.icon || ""} @change=${(e) => upd({ icon: e.target.value })} style="width:140px" />
          <button class="btn small" @click=${() => setH({ chips: h.chips.filter((_, j) => j !== i) })}><ha-icon icon="mdi:delete"></ha-icon></button>
        </div>
        ${c.kind === "entity" ? html`<div class="row wrap" style="margin-top:8px">${app.entityPicker(c.entity_id, (v) => upd({ entity_id: v }))}
          <input placeholder="Yalnız şu durumda (ör. on)" .value=${c.only_state || ""} @change=${(e) => upd({ only_state: e.target.value })} style="width:180px" />
          <input type="number" placeholder="kaç dk sürerse" .value=${c.min_minutes || ""} @change=${(e) => upd({ min_minutes: Number(e.target.value) || 0 })} style="width:140px" /></div>` : nothing}
      </div>`;
    })}
    <button class="btn small" @click=${() => setH({ chips: [...h.chips, { id: uid(), kind: "entity", icon: "mdi:information-outline" }] })}><ha-icon icon="mdi:plus"></ha-icon>Çip ekle</button>
    <div class="section-title">Kendi sayfaların</div>
    ${app.config.pages.map((p) => html`<div class="list-item"><ha-icon icon=${p.icon || "mdi:view-dashboard"}></ha-icon><span class="grow">${p.title} <span class="muted">${p.cards.length} kart</span></span>
      <button class="btn small" @click=${() => app.openDialog({ type: "edit-page", pageId: p.id })}><ha-icon icon="mdi:pencil"></ha-icon></button></div>`)}
    <button class="btn small" @click=${() => app.addPage()}><ha-icon icon="mdi:plus"></ha-icon>Sayfa ekle</button>`;
}

// ------------------------------------------------------------ automations
export const RULE_TEMPLATES = [
  { name: "Çamaşır makinesi bitti", icon: "mdi:washing-machine", trigger: { entity_id: "", below: 5, for: 180 }, action: { type: "alert", title: "Çamaşır bitti", message: "Çamaşır makinesi işini bitirdi.", level: "info", duration: 0 }, cooldown: 1800, domains: ["sensor"] },
  { name: "Bulaşık makinesi bitti", icon: "mdi:dishwasher", trigger: { entity_id: "", below: 5, for: 300 }, action: { type: "alert", title: "Bulaşık bitti", message: "Bulaşık makinesi işini bitirdi.", level: "info", duration: 0 }, cooldown: 1800, domains: ["sensor"] },
  { name: "Garaj açık kaldı", icon: "mdi:garage-open", trigger: { entity_id: "", to: "open", for: 600 }, action: { type: "alert", title: "Garaj açık kaldı", message: "Garaj kapısı 10 dakikadır açık.", level: "warning", duration: 0 }, domains: ["cover", "binary_sensor"] },
  { name: "Kapı/pencere açık kaldı", icon: "mdi:door-open", trigger: { entity_id: "", to: "on", for: 600 }, action: { type: "alert", title: "Açık kaldı", message: "Kapı ya da pencere 10 dakikadır açık.", level: "warning", duration: 0 }, domains: ["binary_sensor"] },
  { name: "Su kaçağı", icon: "mdi:water-alert", trigger: { entity_id: "", to: "on", for: 0 }, action: { type: "alert", title: "SU KAÇAĞI", message: "Su kaçağı algılandı!", level: "critical", duration: 0 }, domains: ["binary_sensor"] },
  { name: "Hareket olunca kamerayı göster", icon: "mdi:cctv", trigger: { entity_id: "", to: "on", for: 0 }, action: { type: "camera", entity_id: "", duration: 45 }, domains: ["binary_sensor"] },
  { name: "Kapı açılınca sesli duyuru", icon: "mdi:bullhorn", trigger: { entity_id: "", to: "on", for: 0 }, action: { type: "tts", message: "Kapı açıldı." }, domains: ["binary_sensor"] },
  { name: "Sıcaklık yükseldi", icon: "mdi:thermometer-alert", trigger: { entity_id: "", above: 28, for: 300 }, action: { type: "alert", title: "Sıcaklık yüksek", message: "Oda sıcaklığı 28°'nin üstünde.", level: "warning", duration: 60 }, domains: ["sensor"] },
];

function automationsSection(app) {
  const rules = app.config.automations || [];
  return html`<p class="muted">Evde bir şey olunca panelde büyük uyarı, cihaz penceresi, sayfa ya da kamera açılır, ya da hoparlörden duyuru yapılır. Kurallar Home Assistant içinde çalışır; tablet kapalıyken de sayılır.</p>
    ${rules.map((r) => html`<div class="list-item">
      <input type="checkbox" .checked=${r.enabled !== false} @change=${(e) => app.saveRule({ ...r, enabled: e.target.checked })} />
      <div class="grow"><b>${r.name}</b><div class="muted" style="font-size:13px">${ruleSummary(app, r)}</div></div>
      <button class="btn small" @click=${() => app.openDialog({ type: "edit-rule", rule: JSON.parse(JSON.stringify(r)) })}><ha-icon icon="mdi:pencil"></ha-icon></button>
      <button class="btn small" @click=${() => app.confirmAction(`"${r.name}" silinsin mi?`, () => app.patchConfig({ automations: rules.filter((x) => x.id !== r.id) }))}><ha-icon icon="mdi:delete"></ha-icon></button></div>`)}
    ${!rules.length ? html`<div class="muted" style="margin:10px 0">Henüz kural yok.</div>` : nothing}
    <div class="section-title">Hazır şablonlar</div>
    <div class="grid" style="--tile:220px">${RULE_TEMPLATES.map((t) => html`<button class="card tpl" @click=${() => app.openDialog({ type: "edit-rule", rule: { ...JSON.parse(JSON.stringify(t)), id: uid(), enabled: true, targets: [] } })}><ha-icon icon=${t.icon}></ha-icon><b>${t.name}</b></button>`)}
      <button class="card tpl" @click=${() => app.openDialog({ type: "edit-rule", rule: { id: uid(), name: "Yeni kural", enabled: true, trigger: { entity_id: "", to: "on", for: 0 }, action: { type: "alert", title: "", message: "", level: "info", duration: 30 }, targets: [] } })}><ha-icon icon="mdi:plus"></ha-icon><b>Boş kural</b></button></div>`;
}

function ruleSummary(app, r) {
  const t = r.trigger || {};
  const who = t.entity_id ? entityName(app.hass, t.entity_id) : "cihaz seçilmedi";
  const cond = t.to ? `"${t.to}" olunca` : t.below !== undefined && t.below !== "" ? `${t.below} altına inince` : t.above !== undefined && t.above !== "" ? `${t.above} üstüne çıkınca` : "değişince";
  const dur = Number(t.for) ? ` ${Math.round(t.for / 60) || t.for + " sn"}${Math.round(t.for / 60) ? " dk" : ""} sürerse` : "";
  const act = { alert: "uyarı", popup: "cihaz penceresi", page: "sayfa", camera: "kamera", tts: "sesli duyuru" }[(r.action || {}).type] || "";
  return `${who} ${cond}${dur} → ${act}`;
}

export function ruleDialog(app, d) {
  const r = d.rule;
  const upd = () => app.requestUpdate();
  const t = r.trigger;
  const a = r.action;
  const tpl = RULE_TEMPLATES.find((x) => x.name === r.name);
  return html`<h2>Panel otomasyonu</h2>
    <div class="field"><label>Ad</label><input .value=${r.name} @input=${(e) => (r.name = e.target.value)} /></div>
    <div class="section-title">Ne olunca?</div>
    <div class="field"><label>Cihaz</label>${app.entityPicker(t.entity_id, (v) => { t.entity_id = v; upd(); }, (tpl && tpl.domains) || null)}</div>
    <div class="row wrap">
      <div class="field"><label>Şu duruma gelince</label><input placeholder="ör. on, open" .value=${t.to || ""} @input=${(e) => (t.to = e.target.value)} style="width:140px" /></div>
      <div class="field"><label>ya da şunun üstüne</label><input type="number" .value=${t.above ?? ""} @input=${(e) => (t.above = e.target.value)} style="width:110px" /></div>
      <div class="field"><label>ya da şunun altına</label><input type="number" .value=${t.below ?? ""} @input=${(e) => (t.below = e.target.value)} style="width:110px" /></div>
      <div class="field"><label>Şu kadar sürerse (sn)</label><input type="number" min="0" .value=${String(t.for || 0)} @input=${(e) => (t.for = Number(e.target.value))} style="width:120px" /></div>
    </div>
    ${t.entity_id && stateObj(app.hass, t.entity_id) ? html`<small class="muted">Şu anki durum: <b>${stateObj(app.hass, t.entity_id).state}</b></small>` : nothing}
    <div class="section-title">Ne yapılsın?</div>
    <div class="seg" style="margin-bottom:10px">${[["alert", "Ekran uyarısı"], ["popup", "Cihaz penceresi"], ["page", "Sayfa aç"], ["camera", "Kamera"], ["tts", "Sesli duyuru"]].map(([v, l]) => html`<button class=${a.type === v ? "sel" : ""} @click=${() => { a.type = v; upd(); }}>${l}</button>`)}</div>
    ${a.type === "alert" ? html`<div class="field"><label>Başlık</label><input .value=${a.title || ""} @input=${(e) => (a.title = e.target.value)} /></div>
      <div class="field"><label>Mesaj</label><input .value=${a.message || ""} @input=${(e) => (a.message = e.target.value)} /></div>
      <div class="row wrap"><div class="field"><label>Seviye</label><select @change=${(e) => (a.level = e.target.value)}>${[["info", "Bilgi"], ["warning", "Uyarı"], ["critical", "Kritik"]].map(([v, l]) => html`<option value=${v} ?selected=${a.level === v}>${l}</option>`)}</select></div>
      <div class="field"><label>Kapanma (sn, 0: elle)</label><input type="number" min="0" .value=${String(a.duration ?? 30)} @input=${(e) => (a.duration = Number(e.target.value))} style="width:120px" /></div></div>` : nothing}
    ${a.type === "popup" ? html`<div class="field"><label>Açılacak cihaz</label>${app.entityPicker(a.entity_id || t.entity_id, (v) => { a.entity_id = v; upd(); })}</div>` : nothing}
    ${a.type === "camera" ? html`<div class="field"><label>Kamera</label>${app.entityPicker(a.entity_id, (v) => { a.entity_id = v; upd(); }, ["camera"])}</div><div class="field"><label>Süre (sn)</label><input type="number" .value=${String(a.duration || 45)} @input=${(e) => (a.duration = Number(e.target.value))} /></div>` : nothing}
    ${a.type === "page" ? html`<div class="field"><label>Sayfa</label><select @change=${(e) => (a.page = e.target.value)}>${app.pageList().map((p) => html`<option value=${p.key} ?selected=${a.page === p.key}>${p.label}</option>`)}</select></div>` : nothing}
    ${a.type === "tts" ? html`<div class="field"><label>Okunacak metin</label><input .value=${a.message || ""} @input=${(e) => (a.message = e.target.value)} /></div>
      <div class="field"><label>Hoparlörler (boş: duyuru hoparlörleri)</label>${app.multiPicker(a.media_players || [], (v) => { a.media_players = v; upd(); }, ["media_player"])}</div>` : nothing}
    ${a.type !== "tts" ? html`<div class="field"><label>Hangi tabletler (boş: hepsi)</label><div class="row wrap">${Object.values(app.tablets).map((tb) => html`<label class="chip"><input type="checkbox" .checked=${(r.targets || []).includes(tb.id)} @change=${(e) => { const s = new Set(r.targets || []); e.target.checked ? s.add(tb.id) : s.delete(tb.id); r.targets = [...s]; }} />${tb.name}</label>`)}</div></div>` : nothing}
    <div class="field"><label>Tekrar bekleme (sn)</label><input type="number" min="0" .value=${String(r.cooldown || 0)} @input=${(e) => (r.cooldown = Number(e.target.value))} style="width:120px" /></div>
    <div class="row" style="justify-content:flex-end;margin-top:12px">
      <button class="btn" @click=${() => app.closeDialog()}>Vazgeç</button>
      <button class="btn primary" ?disabled=${!t.entity_id} @click=${() => { delete r.domains; delete r.icon; app.saveRule(r); app.closeDialog(); }}>Kaydet</button>
    </div>`;
}

// ------------------------------------------------------------------ editors
export function roomDialog(app, d) {
  const room = app.config.rooms.find((r) => r.id === d.roomId);
  if (!room) return nothing;
  const save = (patch) => app.updateRoom(room.id, patch);
  const opts = (dom) => room.entities.filter((e) => dom.includes(domainOf(e)));
  return html`<h2>Odayı düzenle</h2>
    <div class="row wrap"><div class="field grow"><label>Ad</label><input .value=${room.name} @change=${(e) => save({ name: e.target.value })} /></div>
    <div class="field"><label>İkon</label><input .value=${room.icon} @change=${(e) => save({ icon: e.target.value || roomIcon(room.name) })} style="width:180px" /></div></div>
    <div class="row wrap">
      <div class="field"><label>Sıcaklık</label><select @change=${(e) => save({ temp_sensor: e.target.value || null })}><option value="">—</option>${opts(["sensor", "climate"]).map((e) => html`<option value=${e} ?selected=${room.temp_sensor === e}>${entityName(app.hass, e)}</option>`)}</select></div>
      <div class="field"><label>Nem</label><select @change=${(e) => save({ humidity_sensor: e.target.value || null })}><option value="">—</option>${opts(["sensor"]).map((e) => html`<option value=${e} ?selected=${room.humidity_sensor === e}>${entityName(app.hass, e)}</option>`)}</select></div>
      <div class="field"><label>Hareket</label><select @change=${(e) => save({ motion_sensor: e.target.value || null })}><option value="">—</option>${opts(["binary_sensor"]).map((e) => html`<option value=${e} ?selected=${room.motion_sensor === e}>${entityName(app.hass, e)}</option>`)}</select></div>
    </div>
    <div class="section-title">Cihazlar (${room.entities.length})</div>
    <div class="ent-list">${room.entities.map((e) => html`<div class="list-item"><span class="grow ellipsis">${entityName(app.hass, e)} <small class="muted">${e}</small></span>
      <label class="row"><input type="checkbox" .checked=${!room.hidden.includes(e)} @change=${() => app.toggleHidden(room.id, e)} />Göster</label>
      <button class="btn small" @click=${() => app.removeEntity(room.id, e)}><ha-icon icon="mdi:close"></ha-icon></button></div>`)}</div>
    <div class="row between" style="margin-top:14px">
      <button class="btn danger" @click=${() => app.confirmAction(`${room.name} silinsin mi? Cihazlar Home Assistant'ta kalır.`, () => { app.patchConfig({ rooms: app.config.rooms.filter((r) => r.id !== room.id) }); app.closeDialog(); app.go("home"); })}><ha-icon icon="mdi:delete"></ha-icon>Odayı sil</button>
      <button class="btn primary" @click=${() => app.closeDialog()}>Tamam</button></div>`;
}

export function addEntityDialog(app, d) {
  const q = (d.query || "").toLowerCase();
  const list = missingEntities(app.hass, app.config).filter((id) => !q || id.includes(q) || entityName(app.hass, id).toLowerCase().includes(q)).slice(0, 80);
  const roomId = d.target.roomId || (app.config.rooms[0] && app.config.rooms[0].id);
  return html`<h2>Cihaz/kart ekle</h2>
    <p class="muted">Panelde olmayan cihazlar. Dokunarak odaya ekle.</p>
    <div class="row wrap"><input class="grow" placeholder="Ara…" .value=${d.query || ""} @input=${(e) => { d.query = e.target.value; app.requestUpdate(); }} />
      <select @change=${(e) => { d.target.roomId = e.target.value; app.requestUpdate(); }}>${app.config.rooms.map((r) => html`<option value=${r.id} ?selected=${r.id === roomId}>${r.name}</option>`)}</select></div>
    <div class="ent-list" style="margin-top:10px">${list.map((id) => html`<button class="list-item" style="width:100%;text-align:left" @click=${() => { app.addEntityToRoom(roomId, id); app.toast(`${entityName(app.hass, id)} eklendi`); app.requestUpdate(); }}>
      <ha-icon icon="mdi:plus-circle-outline"></ha-icon><span class="grow ellipsis">${entityName(app.hass, id)}</span><small class="muted">${id}</small></button>`)}
      ${!list.length ? html`<div class="muted">Eklenmemiş cihaz yok.</div>` : nothing}</div>
    <div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn primary" @click=${() => app.closeDialog()}>Tamam</button></div>`;
}

const CARD_TYPES = [
  ["entity", "Cihaz"], ["graph", "Grafik"], ["camera", "Kamera"], ["buttons", "Düğme grubu"], ["weather", "Hava durumu"], ["clock", "Saat"],
  ["markdown", "Not"], ["energy", "Enerji akışı"], ["media", "Medya oynatıcı"], ["remaining", "Kalan süre"], ["kitchen", "Mutfak zamanlayıcısı"], ["calendar", "Takvim"],
];

export function cardDialog(app, d) {
  if (!d.draft) d.draft = d.card ? JSON.parse(JSON.stringify(d.card)) : { id: uid(), type: "entity", size: 1, conditions: { mode: "all", items: [] } };
  const c = d.draft;
  c.conditions = c.conditions || { mode: "all", items: [] };
  const upd = () => app.requestUpdate();
  const needsEntity = ["entity", "graph", "camera", "weather", "media"].includes(c.type);
  const dom = { camera: ["camera"], weather: ["weather"], media: ["media_player"], graph: ["sensor", "binary_sensor", "climate", "input_number"] }[c.type] || null;
  return html`<h2>${d.card ? "Kartı düzenle" : "Kart ekle"}</h2>
    <div class="field"><label>Tür</label><div class="seg">${CARD_TYPES.map(([v, l]) => html`<button class=${c.type === v ? "sel" : ""} @click=${() => { c.type = v; upd(); }}>${l}</button>`)}</div></div>
    ${needsEntity ? html`<div class="field"><label>Cihaz</label>${app.entityPicker(c.entity_id, (v) => { c.entity_id = v; upd(); }, dom)}</div>` : nothing}
    ${c.type === "buttons" ? html`<div class="field"><label>Cihazlar</label>${app.multiPicker(c.entities || [], (v) => { c.entities = v; upd(); })}</div>` : nothing}
    <div class="row wrap">
      <div class="field grow"><label>Başlık / ad</label><input .value=${c.title || c.name || ""} @input=${(e) => { c.title = e.target.value; if (c.type === "entity") c.name = e.target.value; }} /></div>
      <div class="field"><label>Boyut</label><select @change=${(e) => (c.size = Number(e.target.value))}><option value="1" ?selected=${(c.size || 1) === 1}>Küçük</option><option value="2" ?selected=${c.size === 2}>Geniş</option><option value="3" ?selected=${c.size === 3}>Tam satır</option></select></div>
      ${c.type === "entity" ? html`<div class="field"><label>İkon</label><input placeholder="mdi:…" .value=${c.icon || ""} @input=${(e) => (c.icon = e.target.value)} style="width:150px" /></div>` : nothing}
    </div>
    ${c.type === "markdown" ? html`<div class="field"><label>Metin</label><textarea rows="4" .value=${c.text || ""} @input=${(e) => (c.text = e.target.value)}></textarea></div>` : nothing}
    ${c.type === "entity" ? html`<div class="row wrap">
      ${["tap", "hold", "double"].map((k) => html`<div class="field"><label>${{ tap: "Dokununca", hold: "Uzun basınca", double: "Çift dokununca" }[k]}</label>
        <select @change=${(e) => { c[k] = { ...(c[k] || {}), action: e.target.value }; upd(); }}>${[["default", "Varsayılan"], ["toggle", "Aç/kapa"], ["more-info", "Ayrıntı"], ["navigate", "Sayfaya git"], ["call-service", "Servis çağır"], ["none", "Hiçbir şey"]].map(([v, l]) => html`<option value=${v} ?selected=${((c[k] || {}).action || (k === "tap" ? "default" : k === "hold" ? "more-info" : "none")) === v}>${l}</option>`)}</select>
        ${(c[k] || {}).action === "navigate" ? html`<select @change=${(e) => (c[k].page = e.target.value)}>${app.pageList().map((p) => html`<option value=${p.key} ?selected=${c[k].page === p.key}>${p.label}</option>`)}</select>` : nothing}
        ${(c[k] || {}).action === "call-service" ? html`<input placeholder="domain.servis" .value=${c[k].service || ""} @input=${(e) => (c[k].service = e.target.value)} /><input placeholder='{"veri": 1}' .value=${c[k].data || ""} @input=${(e) => (c[k].data = e.target.value)} />` : nothing}
      </div>`)}</div>` : nothing}
    <div class="section-title">Koşullu görünme</div>
    <div class="row"><span class="muted">Koşulların</span><div class="seg"><button class=${c.conditions.mode !== "any" ? "sel" : ""} @click=${() => { c.conditions.mode = "all"; upd(); }}>hepsi</button><button class=${c.conditions.mode === "any" ? "sel" : ""} @click=${() => { c.conditions.mode = "any"; upd(); }}>biri yeter</button></div></div>
    ${c.conditions.items.map((it, i) => html`<div class="row wrap list-item">
      <select @change=${(e) => { it.type = e.target.value; upd(); }}>${[["state", "Cihaz durumu"], ["time", "Saat aralığı"], ["width", "Ekran genişliği"], ["user", "Kullanıcı"]].map(([v, l]) => html`<option value=${v} ?selected=${it.type === v}>${l}</option>`)}</select>
      ${it.type === "state" ? html`${app.entityPicker(it.entity_id, (v) => { it.entity_id = v; upd(); })}<label class="row"><input type="checkbox" .checked=${!!it.not} @change=${(e) => (it.not = e.target.checked)} />değil</label><input placeholder="durum" .value=${it.state || ""} @input=${(e) => (it.state = e.target.value)} style="width:100px" /><input placeholder="üstü" type="number" .value=${it.above ?? ""} @input=${(e) => (it.above = e.target.value)} style="width:80px" /><input placeholder="altı" type="number" .value=${it.below ?? ""} @input=${(e) => (it.below = e.target.value)} style="width:80px" />` : nothing}
      ${it.type === "time" ? html`<input type="time" .value=${it.after || ""} @input=${(e) => (it.after = e.target.value)} /><span>–</span><input type="time" .value=${it.before || ""} @input=${(e) => (it.before = e.target.value)} />` : nothing}
      ${it.type === "width" ? html`<input type="number" placeholder="en az px" .value=${it.min || ""} @input=${(e) => (it.min = e.target.value)} style="width:110px" /><input type="number" placeholder="en çok px" .value=${it.max || ""} @input=${(e) => (it.max = e.target.value)} style="width:110px" />` : nothing}
      ${it.type === "user" ? html`<input placeholder="kullanıcı adları, virgülle" .value=${(it.users || []).join(", ")} @input=${(e) => (it.users = e.target.value.split(",").map((x) => x.trim()).filter(Boolean))} />` : nothing}
      <button class="btn small" @click=${() => { c.conditions.items.splice(i, 1); upd(); }}><ha-icon icon="mdi:close"></ha-icon></button></div>`)}
    <button class="btn small" @click=${() => { c.conditions.items.push({ type: "state" }); upd(); }}><ha-icon icon="mdi:plus"></ha-icon>Koşul ekle</button>
    <div class="row" style="justify-content:flex-end;margin-top:14px">
      <button class="btn" @click=${() => app.closeDialog()}>Vazgeç</button>
      <button class="btn primary" @click=${() => { app.saveCard(d.pageId, c); app.closeDialog(); }}>Kaydet</button></div>`;
}

export function pageDialog(app, d) {
  const page = app.config.pages.find((p) => p.id === d.pageId);
  if (!page) return nothing;
  const save = (patch) => app.patchConfig({ pages: app.config.pages.map((p) => (p.id === page.id ? { ...p, ...patch } : p)) });
  return html`<h2>Sayfa</h2>
    <div class="field"><label>Ad</label><input .value=${page.title} @change=${(e) => save({ title: e.target.value })} /></div>
    <div class="field"><label>İkon</label><input .value=${page.icon || ""} @change=${(e) => save({ icon: e.target.value })} /></div>
    <div class="row between" style="margin-top:12px">
      <button class="btn danger" @click=${() => app.confirmAction("Sayfa silinsin mi?", () => { app.patchConfig({ pages: app.config.pages.filter((p) => p.id !== page.id) }); app.closeDialog(); app.go("home"); })}>Sayfayı sil</button>
      <button class="btn primary" @click=${() => app.closeDialog()}>Tamam</button></div>`;
}

function phoneChips(app, label, selected, onChange) {
  const phones = app.phoneServices();
  const sel = new Set(selected || []);
  return html`<div class="field"><label>${label}</label>${phones.length
    ? html`<div class="row wrap">${phones.map((p) => html`<label class="chip"><input type="checkbox" .checked=${sel.has(p.id)} @change=${(e) => { e.target.checked ? sel.add(p.id) : sel.delete(p.id); onChange([...sel]); }} /><ha-icon icon="mdi:cellphone"></ha-icon>${p.name}</label>`)}</div>`
    : html`<small class="muted">Home Assistant uygulaması kurulu telefon bulunamadı.</small>`}</div>`;
}

export function announceDialog(app, d) {
  d.text = d.text || "";
  const s = app.config.settings;
  if (!d.phones) d.phones = [...(s.announce_phones || [])];
  return html`<h2>Duyuru ve interkom</h2>
    <div class="field"><label>Mesaj</label><textarea rows="3" .value=${d.text} @input=${(e) => (d.text = e.target.value)} placeholder="Yemek hazır!"></textarea></div>
    <div class="row wrap" style="margin-bottom:6px">${["Yemek hazır!", "Kapıya bakar mısın?", "Işıkları kapatın, uyku vakti.", "Çıkıyoruz, hazırlanın."].map((t) => html`<button class="chip" @click=${() => { d.text = t; app.requestUpdate(); }}>${t}</button>`)}</div>
    <label class="row" style="margin:8px 0"><input type="checkbox" .checked=${d.speak !== false} @change=${(e) => (d.speak = e.target.checked)} />Hoparlörlerden oku ${s.tts_entity ? "" : html`<small class="bad">(TTS seçilmedi)</small>`}</label>
    <label class="row" style="margin:8px 0"><input type="checkbox" .checked=${d.screens !== false} @change=${(e) => (d.screens = e.target.checked)} />Tabletlerde göster</label>
    <div class="field"><label>Hangi tabletler (boş: hepsi)</label><div class="row wrap">${Object.values(app.tablets).filter((t) => t.id !== app.tabletId).map((tb) => html`<label class="chip"><input type="checkbox" @change=${(e) => { const s2 = new Set(d.targets || []); e.target.checked ? s2.add(tb.id) : s2.delete(tb.id); d.targets = [...s2]; }} />${tb.name}</label>`)}</div></div>
    ${phoneChips(app, "Telefonlara bildirim gönder", d.phones, (v) => { d.phones = v; app.requestUpdate(); })}
    <div class="field"><label>Ya da sesle söyle</label>${talkButton(app, { targets: () => d.targets || [], phones: () => d.phones, big: true, label: "Basılı tut, konuş" })}</div>
    <div class="row" style="justify-content:flex-end"><button class="btn" @click=${() => app.closeDialog()}>Vazgeç</button>
      <button class="btn primary" @click=${() => { app.announce(d.text, d.speak !== false, d.screens !== false, d.targets || [], d.phones); app.closeDialog(); }}><ha-icon icon="mdi:send"></ha-icon>Gönder</button></div>`;
}

// ------------------------------------------------------------------ wizard
export function wizardView(app) {
  const w = app.wizard || (app.wizard = { step: 0, draft: null });
  if (!w.draft) w.draft = autoLayout(app.hass, app.config && app.config.setup_done ? { ...app.config, rooms: [] } : undefined);
  const dr = w.draft;
  const stats = { areas: Object.keys(app.hass.areas || {}).length, devices: Object.keys(app.hass.devices || {}).length, entities: Object.keys(app.hass.states).length };
  const steps = ["Hoş geldin", "Odalar", "Sayfalar", "Hazır"];
  return html`<div class="wizard card">
    <div class="wz-steps">${steps.map((s, i) => html`<span class=${i === w.step ? "sel" : i < w.step ? "done" : ""}>${i + 1}. ${s}</span>`)}</div>
    ${w.step === 0 ? html`<h1>HorasanEv'e hoş geldin</h1>
      <p>Sihirbaz Home Assistant'ındaki cihazları bulur, odalara yerleştirir, gereksiz ayrıntıları eler.</p>
      <div class="wz-stats"><div><b>${stats.areas}</b><span>alan</span></div><div><b>${stats.devices}</b><span>cihaz</span></div><div><b>${stats.entities}</b><span>varlık</span></div><div><b>${dr.rooms.length}</b><span>oda bulundu</span></div></div>
      ${!stats.areas ? html`<p class="warn">Home Assistant'ta hiç alan yok. Cihazlar "Diğer" odasına konur; Ayarlar → Alanlar'dan alan oluşturup sihirbazı yeniden çalıştırabilirsin.</p>` : nothing}` : nothing}
    ${w.step === 1 ? html`<h2>Odalar</h2><p class="muted">Panele girmesini istemediğin odanın işaretini kaldır. Adları sonra da değiştirebilirsin.</p>
      <div class="grid" style="--tile:240px">${dr.rooms.map((r) => html`<label class="card wz-room ${r._off ? "off" : ""}"><div class="row"><input type="checkbox" .checked=${!r._off} @change=${(e) => { r._off = !e.target.checked; app.requestUpdate(); }} /><ha-icon icon=${r.icon}></ha-icon><input class="grow" .value=${r.name} @change=${(e) => (r.name = e.target.value)} /></div>
        <div class="muted" style="font-size:13px;margin-top:6px">${r.entities.length} cihaz: ${r.entities.slice(0, 4).map((e) => entityName(app.hass, e, r.name)).join(", ")}${r.entities.length > 4 ? "…" : ""}</div></label>`)}</div>` : nothing}
    ${w.step === 2 ? html`<h2>Hazır sayfalar</h2><p class="muted">Evinde bulunanlara göre bu sayfalar kendiliğinden açılır.</p>
      ${[["Güvenlik", "mdi:shield-home", dr.security.entities.length + dr.security.cameras.length + dr.security.locks.length + (dr.security.alarm ? 1 : 0)], ["Kapı zili", "mdi:doorbell-video", dr.doorbell.trigger ? 1 : 0], ["Robot süpürge", "mdi:robot-vacuum", dr.vacuum.entities.length], ["Medya", "mdi:music", dr.media.players.length], ["Enerji", "mdi:lightning-bolt", dr.energy.power.length + dr.energy.daily.length], ["İklim", "mdi:thermostat", dr.climate.entities.length], ["Takvim", "mdi:calendar", dr.calendar.calendars.length + dr.calendar.todos.length], ["Kişiler", "mdi:account-group", dr.people.length]].map(([n, i, c]) => html`<div class="list-item"><ha-icon icon=${i}></ha-icon><span class="grow">${n}</span><b class=${c ? "ok" : "muted"}>${c ? `${c} öğe` : "bulunamadı"}</b></div>`)}` : nothing}
    ${w.step === 3 ? html`<h2>Panelin hazır</h2><p>${dr.rooms.filter((r) => !r._off).length} oda ve ${dr.rooms.filter((r) => !r._off).reduce((a, r) => a + r.entities.length, 0)} cihazla panel kurulacak. Kartları sonra Düzenle ile taşıyabilir, gizleyebilir, ekleyebilirsin.</p>` : nothing}
    <div class="row between" style="margin-top:20px">
      <button class="btn" ?disabled=${w.step === 0} @click=${() => { w.step--; app.requestUpdate(); }}>Geri</button>
      ${w.step < 3 ? html`<button class="btn primary" @click=${() => { w.step++; app.requestUpdate(); }}>İleri</button>`
        : html`<button class="btn primary" @click=${() => {
          const cfg = { ...dr, rooms: dr.rooms.filter((r) => !r._off).map(({ _off, ...r }) => r), setup_done: true };
          cfg.floorplan = app.config && app.config.floorplan && app.config.floorplan.rooms.length ? app.config.floorplan : autoFloorplan(cfg);
          if (app.config && app.config.setup_done) { cfg.pages = app.config.pages; cfg.automations = app.config.automations; cfg.settings = { ...cfg.settings, ...app.config.settings }; }
          app.wizard = null;
          app.saveConfig(cfg);
          app.go("home");
        }}><ha-icon icon="mdi:check"></ha-icon>Paneli kur</button>`}
    </div></div>`;
}
