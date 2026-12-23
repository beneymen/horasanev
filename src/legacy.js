// HorasanEv for iPads whose browser is too old for the panel (iOS 9 to 14).
// The "HA Dashboard" app draws dashboards natively and knows only the stock cards,
// so this builds a plain dashboard from the panel's own rooms. Everything used here
// is supported by app version 1.2.5, the last one those iPads can install.
import { domainOf, entityName, stateObj } from "./ha.js";
import { roomLights } from "./home.js";
import { MOTION_CLASSES, OPENING_CLASSES, safetyKind } from "./model.js";

export const LEGACY_DASHBOARD = "horasanev-eski";
const HOME = "ev";
const TILES_PER_ROOM = 4;

const attributes = (hass, id) => (stateObj(hass, id) || { attributes: {} }).attributes;
const width = (columns) => ({ grid_options: { columns } });
const whenReachable = (id) => ({ visibility: [{ condition: "state", entity: id, state_not: "unavailable" }] });
const goTo = (path) => ({ action: "navigate", navigation_path: `/${LEGACY_DASHBOARD}/${path}` });
const switchAll = (ids, on) => ({ action: "perform-action", perform_action: `homeassistant.turn_${on ? "on" : "off"}`, target: { entity_id: ids } });

// The app ignores buttons without an entity. The sun always exists and nothing can switch it.
const openUrl = (url) => ({ action: "url", url_path: url });
const button = (name, icon, tap_action) => ({ type: "button", entity: "sun.sun", name, icon, show_state: false, tap_action, hold_action: { action: "none" } });
const buttons = (cards) => ({ type: "horizontal-stack", cards, ...width(12) });
// Four buttons in one row are too narrow for their names when the iPad stands upright.
function buttonRows(cards) {
  const perRow = cards.length === 4 ? 2 : 3;
  const rows = [];
  for (let i = 0; i < cards.length; i += perRow) rows.push(buttons(cards.slice(i, i + perRow)));
  return rows;
}
const lightButtons = (lights, on, off) => (lights.length ? [button(on, "mdi:lightbulb-on", switchAll(lights, true)), button(off, "mdi:lightbulb-off", switchAll(lights, false))] : []);

const tile = (id, name, extra = {}) => ({ type: "tile", entity: id, name, ...width(6), ...whenReachable(id), ...extra });
const heading = (text, icon) => ({ type: "heading", heading: text, icon });
// Account calendars are called "someone@example.com Work"; the address has no place on a wall.
const calendarName = (hass, id) => entityName(hass, id).replace(/^\S+@\S+\s+(?=\S)/, "");
const section = (cards) => ({ type: "grid", cards });
const viewPath = (room) => `oda-${room.id}`.toLowerCase().replace(/[^a-z0-9-]+/g, "-");

// Settings of a device, such as a camera's watermark, are no use on a wall.
const isOptionSwitch = (id) => domainOf(id) === "switch" && /_p_\d+_\d+$/.test(id) && !/_on_p_/.test(id);

const visibleIds = (hass, room) => room.entities.filter((id) => !(room.hidden || []).includes(id) && stateObj(hass, id) && !isOptionSwitch(id));

const dimmable = (hass, id) => domainOf(id) === "light" && (attributes(hass, id).supported_color_modes || []).some((mode) => mode !== "onoff");

const lightTile = (hass, room, id, extra) => tile(id, entityName(hass, id, room.name), { tap_action: { action: "toggle" }, ...extra });

function deviceCard(hass, room, id) {
  const name = entityName(hass, id, room.name);
  const still = { tap_action: { action: "none" } };
  const wide = (type, extra) => tile(id, name, { ...width(12), features: [{ type }], ...extra });
  const full = (type) => ({ type, entity: id, name, ...width(12), ...whenReachable(id) });
  switch (domainOf(id)) {
    case "climate": return full("thermostat");
    case "media_player": return full("media-control");
    case "camera": return full("picture-entity");
    case "cover": return wide("cover-open-close", still);
    case "lock": return wide("lock-commands", still);
    case "vacuum": return wide("vacuum-commands", still);
    case "fan": return wide("fan-speed");
    case "switch": case "input_boolean": case "humidifier": case "scene": return tile(id, name, { tap_action: { action: "toggle" } });
    default: return null;
  }
}

function roomSensors(hass, room, ids) {
  const deviceClass = (id) => (domainOf(id) === "binary_sensor" ? attributes(hass, id).device_class : undefined);
  const climateSensor = (id, name) => (id && domainOf(id) === "sensor" && stateObj(hass, id) ? [tile(id, name)] : []);
  return [
    ...climateSensor(room.temp_sensor, "Sıcaklık"),
    ...climateSensor(room.humidity_sensor, "Nem"),
    ...ids.filter((id) => safetyKind(hass, id) || OPENING_CLASSES.has(deviceClass(id))).map((id) => tile(id, entityName(hass, id, room.name))),
    ...ids.filter((id) => MOTION_CLASSES.has(deviceClass(id))).slice(0, 1).map((id) => tile(id, "Hareket")),
  ];
}

function roomView(hass, room) {
  const ids = visibleIds(hass, room);
  const lights = roomLights(hass, room, true);
  const devices = ids.filter((id) => !lights.includes(id)).map((id) => deviceCard(hass, room, id)).filter(Boolean);
  const sensors = ids.filter((id) => ["sensor", "binary_sensor"].includes(domainOf(id)) && attributes(hass, id).device_class !== "timestamp");
  return {
    title: room.name,
    path: viewPath(room),
    icon: room.icon,
    type: "sections",
    max_columns: 3,
    sections: [
      section([
        heading(room.name, room.icon),
        buttons([button("Ana sayfa", "mdi:home", goTo(HOME)), ...lightButtons(lights, "Işıkları aç", "Işıkları kapat")]),
        ...lights.map((id) => lightTile(hass, room, id, { ...width(12), ...(dimmable(hass, id) ? { features: [{ type: "light-brightness" }] } : {}) })),
      ]),
      ...(devices.length ? [section([heading("Cihazlar", "mdi:devices"), ...devices])] : []),
      ...(sensors.length ? [section([heading("Sensörler", "mdi:gauge"), { type: "entities", ...width(12), entities: sensors.map((id) => ({ entity: id, name: entityName(hass, id, room.name) })) }])] : []),
    ],
  };
}

function roomSummary(hass, room) {
  const lights = roomLights(hass, room, true);
  const tiles = [...lights.map((id) => lightTile(hass, room, id)), ...roomSensors(hass, room, visibleIds(hass, room))];
  return section([
    heading(room.name, room.icon),
    buttons([...lightButtons(lights, "Aç", "Kapat"), button("Odaya gir", "mdi:arrow-right", goTo(viewPath(room)))]),
    ...tiles.slice(0, TILES_PER_ROOM),
  ]);
}

/** Home Assistant dashboard with a home view, one view per room and a calendar. */
export function legacyDashboard(hass, cfg) {
  const rooms = cfg.rooms.filter((room) => visibleIds(hass, room).length);
  const main = rooms.filter((room) => room.area_id);
  const others = rooms.filter((room) => !room.area_id);
  const lights = [...new Set(rooms.flatMap((room) => roomLights(hass, room, true)))];
  const weather = cfg.settings.weather_entity;
  const calendars = cfg.calendar.calendars.filter((id) => stateObj(hass, id));
  const players = [...new Set(cfg.media.players)].filter((id) => stateObj(hass, id));

  // Safari gives the microphone only to secure pages.
  const secureUrl = /^https:/.test((hass.config && hass.config.external_url) || "") ? hass.config.external_url.replace(/\/$/, "") : null;
  const shortcuts = [
    ...(secureUrl ? [button("Diafon", "mdi:microphone", openUrl(`${secureUrl}/horasanev-ipad`))] : []),
    ...(lights.length ? [button("Hepsini kapat", "mdi:lightbulb-off", switchAll(lights, false))] : []),
    ...(calendars.length ? [button("Takvim", "mdi:calendar", goTo("takvim"))] : []),
    ...others.map((room) => button(room.name, room.icon, goTo(viewPath(room)))),
  ];
  const overview = [
    // The app draws this card itself; it need not be installed in Home Assistant.
    ...(weather && stateObj(hass, weather) ? [{ type: "custom:clock-weather-card", entity: weather, forecast_rows: 3, time_format: 24, date_pattern: "d MMMM EEEE", locale: "tr", ...width(12) }] : []),
    ...buttonRows(shortcuts),
    ...players.map((id) => ({ type: "media-control", entity: id, name: entityName(hass, id), ...width(12), visibility: [{ condition: "state", entity: id, state: ["playing", "paused"] }] })),
  ];

  const views = [{
    title: "Ev",
    path: HOME,
    icon: "mdi:home-heart",
    type: "sections",
    max_columns: 3,
    sections: [...(overview.length ? [section(overview)] : []), ...main.map((room) => roomSummary(hass, room))],
  }, ...rooms.map((room) => roomView(hass, room))];
  if (calendars.length) {
    views.push({
      title: "Takvim",
      path: "takvim",
      icon: "mdi:calendar",
      type: "sections",
      max_columns: 2, // in three columns the card's date runs into its icons
      // The app reads only the first calendar of a card and shows no name on it.
      sections: [
        section([buttons([button("Ana sayfa", "mdi:home", goTo(HOME))])]),
        ...calendars.map((id) => section([
          heading(calendarName(hass, id), "mdi:calendar"),
          { type: "calendar", entities: [id], initial_view: "listWeek", ...width(12) },
        ])),
      ],
    });
  }
  return { title: "HorasanEv", views };
}

/** Create the dashboard, or bring it up to date with the rooms. Only an admin's browser may write it. */
export async function syncLegacyDashboard(hass, cfg) {
  if (!hass || !hass.user || !hass.user.is_admin || !cfg || !cfg.setup_done) return;
  // While Home Assistant starts, devices are missing and the rooms would come out empty.
  if (!hass.config || hass.config.state !== "RUNNING") return;
  const url_path = LEGACY_DASHBOARD;
  const list = await hass.callWS({ type: "lovelace/dashboards/list" });
  if (!list.some((d) => d.url_path === url_path)) {
    await hass.callWS({ type: "lovelace/dashboards/create", url_path, title: "HorasanEv Eski iPad", icon: "mdi:tablet", show_in_sidebar: false, require_admin: false, mode: "storage" });
  }
  const config = legacyDashboard(hass, cfg);
  const current = await hass.callWS({ type: "lovelace/config", url_path, force: false }).catch(() => null);
  if (JSON.stringify(current) !== JSON.stringify(config)) await hass.callWS({ type: "lovelace/config/save", url_path, config });
}
