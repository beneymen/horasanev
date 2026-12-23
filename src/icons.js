// Icon of a device by its kind and state.
import { domainOf, isActive } from "./ha.js";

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
