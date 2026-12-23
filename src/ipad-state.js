// Shared state of the old-iPad panel. Everything on the page is drawn from `app`.
export const app = {
  status: "offline", hass: { states: {} }, config: null, tablets: {}, tablet: null, timers: {}, externalUrl: null,
  view: { page: "home" }, forecast: [], events: [], todos: {},
  mic: "off", // off | on | denied | insecure
  talk: "idle", // idle | recording | sending
  started: false, target: null, incoming: null, pending: false,
  notice: "", confirm: null, asleep: false, touched: Date.now(), held: {},
};

let draw = () => {};
let frame = 0;
export const onDraw = (fn) => { draw = fn; };
export function update() {
  if (frame) return;
  frame = requestAnimationFrame(() => { frame = 0; draw(); });
}

let connection;
export const useConnection = (c) => { connection = c; };
export const call = (msg, onEvent) => connection.call(msg, onEvent);

let noticeTimer;
export function notice(text) {
  app.notice = text;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => { app.notice = ""; update(); }, 5000);
  update();
}

export function service(domain, name, entity_id, data = {}) {
  return call({ type: "call_service", domain, service: name, service_data: data, target: { entity_id } })
    .catch((e) => notice(`Olmadı: ${(e && e.message) || "cihaza ulaşılamadı"}`));
}

export function wake() {
  app.touched = Date.now();
  app.asleep = false;
  update();
}

export function go(page, id) {
  app.view = { page, id };
  const main = document.querySelector("main");
  if (main) main.scrollTop = 0;
  update();
}

export function ask(text, run) {
  app.confirm = { text, run };
  update();
}
