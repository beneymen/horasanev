import { css } from "lit";

export const base = css`
  :host {
    --r: 18px;
    --gap: 14px;
    font-family: "Inter", "Segoe UI", Roboto, system-ui, -apple-system, sans-serif;
    color: var(--hev-text);
    -webkit-tap-highlight-color: transparent;
  }
  * { box-sizing: border-box; }
  button { font: inherit; color: inherit; cursor: pointer; border: 0; background: none; }
  input, select, textarea { font: inherit; color: var(--hev-text); background: var(--hev-surface2); border: 1px solid var(--hev-line); border-radius: 10px; padding: 9px 11px; }
  input[type="range"] { padding: 0; border: 0; background: transparent; accent-color: var(--hev-accent); width: 100%; height: 34px; }
  input[type="checkbox"] { width: 20px; height: 20px; accent-color: var(--hev-accent); }
  ha-icon { --mdc-icon-size: 24px; display: inline-flex; }
  .muted { color: var(--hev-muted); }
  .row { display: flex; align-items: center; gap: 10px; }
  .wrap { flex-wrap: wrap; }
  .grow { flex: 1; min-width: 0; }
  .between { justify-content: space-between; }
  .ellipsis { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .btn { display: inline-flex; align-items: center; justify-content: center; gap: 8px; padding: 10px 16px; border-radius: 12px; background: var(--hev-surface2); border: 1px solid var(--hev-line); font-weight: 600; min-height: 44px; }
  .btn:hover { filter: brightness(1.12); }
  .btn.primary { background: var(--hev-accent); color: #111; border-color: transparent; }
  .btn.danger { background: var(--hev-bad); color: #fff; border-color: transparent; }
  .btn.small { padding: 6px 10px; min-height: 34px; font-size: 13px; border-radius: 10px; }
  .btn.icon { width: 48px; height: 48px; padding: 0; border-radius: 50%; }
  .btn.on { background: var(--hev-accent); color: #111; }
  .seg { display: inline-flex; background: var(--hev-surface2); border-radius: 12px; padding: 3px; gap: 2px; flex-wrap: wrap; }
  .seg button { padding: 7px 12px; border-radius: 9px; font-size: 13px; font-weight: 600; color: var(--hev-muted); }
  .seg button.sel { background: var(--hev-surface); color: var(--hev-text); box-shadow: 0 1px 4px rgba(0, 0, 0, 0.25); }
  .card { background: var(--hev-surface); border-radius: var(--r); padding: 16px; border: 1px solid var(--hev-line); }
  .section-title { font-size: 13px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; color: var(--hev-muted); margin: 22px 4px 10px; display: flex; align-items: center; gap: 8px; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(var(--tile, 160px), 1fr)); gap: var(--gap); }
  .field { display: flex; flex-direction: column; gap: 6px; margin-bottom: 12px; }
  .field > label { font-size: 13px; color: var(--hev-muted); font-weight: 600; }
  .chip { display: inline-flex; align-items: center; gap: 6px; padding: 7px 12px; border-radius: 999px; background: var(--hev-surface); border: 1px solid var(--hev-line); font-size: 14px; font-weight: 600; white-space: nowrap; }
  .chip.warn { border-color: var(--hev-warn); color: var(--hev-warn); }
  .chip.bad { border-color: var(--hev-bad); color: var(--hev-bad); }
  .chip.on { border-color: var(--hev-on); color: var(--hev-on); }
  .badge { min-width: 20px; height: 20px; padding: 0 6px; border-radius: 10px; background: var(--hev-accent); color: #111; font-size: 12px; font-weight: 800; display: inline-flex; align-items: center; justify-content: center; }
  .empty { padding: 40px 20px; text-align: center; color: var(--hev-muted); }
  .list-item { display: flex; align-items: center; gap: 12px; padding: 10px 4px; border-bottom: 1px solid var(--hev-line); }
  .list-item:last-child { border-bottom: 0; }
  :host([perf]) *, :host([perf]) *::before, :host([perf]) *::after { animation: none !important; transition: none !important; backdrop-filter: none !important; }
`;
