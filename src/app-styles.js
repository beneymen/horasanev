import { css } from "lit";

export const appStyles = css`
  :host { display: block; height: 100%; }
  .app { position: relative; display: flex; height: 100vh; height: 100dvh; background: var(--hev-bg); color: var(--hev-text); overflow: hidden; }
  .app.narrow { flex-direction: column; }
  .content { flex: 1; display: flex; flex-direction: column; min-width: 0; position: relative; z-index: 1; }
  main { flex: 1; overflow-y: auto; padding: 4px 24px 32px; scroll-behavior: smooth; }
  .narrow main { padding: 4px 12px 90px; }
  .wizard-main { flex: 1; overflow-y: auto; padding: 24px; position: relative; z-index: 1; }
  .page-title { font-size: 28px; font-weight: 800; margin: 8px 0 10px; letter-spacing: -0.02em; }
  .fatal { height: 100vh; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; color: var(--primary-text-color, #ddd); padding: 24px; text-align: center; background: var(--primary-background-color, #111); }
  .fatal ha-icon { --mdc-icon-size: 48px; }
  .spinner { width: 42px; height: 42px; border-radius: 50%; border: 4px solid rgba(255,255,255,.15); border-top-color: #ffb84d; animation: spin 1s linear infinite; }
  @keyframes spin { to { transform: rotate(360deg); } }
  .ok { color: var(--hev-ok); } .warn { color: var(--hev-warn); } .bad { color: var(--hev-bad); } .on { color: var(--hev-on); }

  /* rail and nav */
  .rail { width: 92px; background: var(--hev-surface); border-right: 1px solid var(--hev-line); display: flex; flex-direction: column; align-items: stretch; padding: 12px 8px; gap: 4px; overflow-y: auto; z-index: 2; }
  .brand { display: flex; flex-direction: column; align-items: center; gap: 2px; color: var(--hev-accent); font-weight: 800; font-size: 12px; margin-bottom: 10px; }
  .brand ha-icon { --mdc-icon-size: 30px; }
  .rail-btn { display: flex; flex-direction: column; align-items: center; gap: 3px; padding: 9px 4px; border-radius: 14px; color: var(--hev-muted); font-size: 11px; font-weight: 600; text-align: center; }
  .rail-btn span { max-width: 76px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .rail-btn.sel { background: var(--hev-surface2); color: var(--hev-accent); }
  .bottom { position: fixed; left: 0; right: 0; bottom: 0; display: flex; background: var(--hev-surface); border-top: 1px solid var(--hev-line); padding: 6px 4px calc(6px + env(safe-area-inset-bottom)); z-index: 5; }
  .bottom button { flex: 1; display: flex; flex-direction: column; align-items: center; gap: 2px; font-size: 11px; color: var(--hev-muted); padding: 4px 0; }
  .bottom button.sel { color: var(--hev-accent); }
  .menu-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(110px, 1fr)); gap: 10px; }
  .menu-btn { display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 16px 6px; border-radius: 16px; background: var(--hev-surface2); font-weight: 600; font-size: 13px; }

  /* top bar */
  .topbar { display: flex; align-items: center; gap: 16px; padding: 14px 24px 8px; }
  .narrow .topbar { padding: 10px 12px 6px; gap: 10px; }
  .tb-clock { font-size: 34px; font-weight: 800; letter-spacing: -0.03em; line-height: 1; }
  .narrow .tb-clock { font-size: 26px; }
  .tb-date { color: var(--hev-muted); font-size: 14px; text-transform: capitalize; }
  .tb-weather { display: flex; align-items: center; gap: 8px; padding: 8px 14px; border-radius: 14px; background: var(--hev-surface); border: 1px solid var(--hev-line); }
  .narrow .tb-weather span { display: none; }
  .tb-actions { display: flex; gap: 8px; }
  .narrow .tb-actions .btn.icon { width: 40px; height: 40px; }
  .chips-row { display: flex; gap: 8px; overflow-x: auto; padding: 4px 0 2px; scrollbar-width: none; }

  /* tiles */
  .tile { position: relative; overflow: hidden; background: var(--hev-surface); border: 1px solid var(--hev-line); border-radius: var(--r); padding: 14px; min-height: 118px; display: flex; flex-direction: column; justify-content: flex-end; user-select: none; touch-action: manipulation; cursor: pointer; transition: transform 0.12s, background 0.2s, border-color 0.2s; }
  .tile:active { transform: scale(0.97); }
  .tile-top { position: absolute; top: 12px; left: 12px; right: 12px; display: flex; justify-content: space-between; align-items: flex-start; }
  .tile-icon { flex: none; width: 42px; height: 42px; border-radius: 50%; display: flex; align-items: center; justify-content: center; background: var(--hev-surface2); color: var(--hev-muted); transition: all .2s; }
  .tile.active .tile-icon { background: var(--tile-on, var(--hev-on)); color: #1a1200; box-shadow: 0 0 22px -4px var(--tile-on, var(--hev-on)); }
  .tile.active { border-color: color-mix(in srgb, var(--tile-on, var(--hev-on)) 45%, var(--hev-line)); background: color-mix(in srgb, var(--tile-on, var(--hev-on)) 10%, var(--hev-surface)); }
  .tile.unavail { opacity: 0.45; }
  .tile.alert { border-color: var(--hev-bad); background: color-mix(in srgb, var(--hev-bad) 22%, var(--hev-surface)); animation: pulse 1.2s infinite; }
  .tile.alert .tile-icon { background: var(--hev-bad); color: #fff; }
  @keyframes pulse { 50% { box-shadow: 0 0 0 6px color-mix(in srgb, var(--hev-bad) 30%, transparent); } }
  .tile-name { font-weight: 700; font-size: 15px; margin-top: 46px; }
  .tile-state { color: var(--hev-muted); font-size: 13px; margin-top: 2px; }
  .tile.active .tile-state { color: var(--hev-text); }
  .tile-bar { height: 4px; background: var(--hev-surface2); border-radius: 2px; margin-top: 8px; overflow: hidden; }
  .tile-bar > div { height: 100%; background: var(--tile-on, var(--hev-accent)); border-radius: 2px; transition: width .3s; }
  .tile-quick { display: flex; align-items: center; gap: 2px; background: var(--hev-surface2); border-radius: 12px; padding: 2px; }
  .tile-quick button { width: 30px; height: 34px; border-radius: 10px; display: flex; align-items: center; justify-content: center; }
  .tile-quick button:active { background: var(--hev-line); }
  .tile-art { position: absolute; inset: 0; background-size: cover; background-position: center; opacity: 0.28; filter: blur(1px); }
  .tile-edit { position: absolute; top: 8px; right: 8px; color: var(--hev-muted); }
  .edit-wrap { position: relative; }
  .edit-wrap.hidden-ent { opacity: 0.4; }
  .edit-tools { display: flex; gap: 4px; justify-content: center; margin-top: 6px; flex-wrap: wrap; }
  .edit-tools .btn.small { min-height: 30px; padding: 4px 8px; }

  /* A layer of plain colour with opacity marks active cards: old iPads do not know color-mix. */
  .tile.active { border-color: var(--tile-on, var(--hev-on)); }
  .tile::before, .room-tile::before { content: ""; position: absolute; inset: 0; opacity: 0; transition: opacity .3s; pointer-events: none; }
  .tile::before { background: var(--tile-on, var(--hev-on)); }
  .tile.d-light { --tile-on: #ffc766; }
  .tile.active::before { opacity: .16; }
  .tile > * { z-index: 1; }
  .tile > :not(.tile-top):not(.tile-art):not(.tile-edit) { position: relative; }
  .tile > .tile-art { z-index: 0; }
  .tile.has-slider { min-height: 158px; }
  .tile.can-drag { touch-action: pan-y; }
  .tile-slider { position: relative; height: 38px; margin-top: 10px; border-radius: 12px; overflow: hidden; background: rgba(0,0,0,.28); touch-action: pan-y; cursor: ew-resize; display: flex; align-items: center; justify-content: space-between; padding: 0 12px; font-size: 13px; }
  .tile-slider:focus-visible { outline: 2px solid var(--hev-accent); outline-offset: 2px; }
  .tile-slider > div { position: absolute; left: 0; top: 0; bottom: 0; background: var(--tile-on, var(--hev-on)); opacity: .55; border-right: 3px solid #fff; }
  .tile-slider > div[style="width:0%"] { border: 0; }
  .tile-slider span, .tile-slider b { position: relative; color: #fff; text-shadow: 0 1px 3px rgba(0,0,0,.75); }
  .tile-slider b { font-size: 16px; font-variant-numeric: tabular-nums; }

  /* rooms */
  .rooms-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin: 0 2px; min-height: 36px; }
  .rooms-head h2 { margin: 0; font-size: 19px; font-weight: 800; letter-spacing: -0.02em; }
  .room-tile { position: relative; background: var(--hev-surface); border: 2px solid var(--hev-line); border-radius: 20px; padding: 11px 13px; min-height: 108px; cursor: pointer; display: flex; flex-direction: column; justify-content: space-between; gap: 8px; transition: transform .12s, border-color .3s, box-shadow .3s; overflow: hidden; animation: rise .45s cubic-bezier(.2,.8,.2,1) backwards; animation-delay: calc(var(--i, 0) * 50ms); }
  @keyframes rise { from { opacity: 0; transform: translateY(14px); } }
  .room-tile > * { position: relative; }
  .room-tile:active { transform: scale(0.98); }
  .room-tile::before { position: absolute; background: radial-gradient(circle at 15% 0%, var(--glow), transparent 95%); }
  .room-tile.lit { border-color: var(--glow); box-shadow: 0 10px 34px -12px var(--glow); }
  .room-tile.lit::before { opacity: .42; animation: breathe 5s ease-in-out infinite; }
  @keyframes breathe { 50% { opacity: .3; } }
  .room-tile.busy { border-color: var(--hev-accent); }
  .room-tile.alert { border-color: var(--hev-bad); animation: pulse 1.2s infinite; }
  .room-icon { flex: none; width: 42px; height: 42px; border-radius: 13px; background: var(--hev-surface2); color: var(--hev-muted); display: flex; align-items: center; justify-content: center; transition: background .3s; }
  .room-icon ha-icon { --mdc-icon-size: 25px; }
  .room-head { display: flex; align-items: center; gap: 10px; }
  .room-text { flex: 1; min-width: 0; }
  .room-foot { display: flex; align-items: flex-end; flex-wrap: wrap; gap: 6px 12px; }
  .room-tile.lit .room-icon { background: var(--glow); color: #1a1200; box-shadow: 0 0 26px var(--glow); }
  .room-tile.busy .room-icon { background: var(--hev-accent); color: #1a1200; }
  .room-temp { font-size: 20px; align-self: flex-start; font-weight: 800; letter-spacing: -0.02em; font-variant-numeric: tabular-nums; }
  .room-name { font-size: 17px; font-weight: 800; line-height: 1.2; }
  .room-status { font-size: 13px; color: var(--hev-muted); margin-top: 2px; }
  .room-tile.lit .room-status, .room-tile.busy .room-status { color: var(--hev-text); font-weight: 700; }
  .room-meta { display: flex; gap: 10px; flex-wrap: wrap; font-size: 13px; font-weight: 600; }
  .room-meta span { display: inline-flex; align-items: center; gap: 3px; }
  .room-meta .run { color: var(--hev-accent); }
  .room-meta ha-icon { --mdc-icon-size: 19px; }
  .room-lights { display: flex; gap: 8px; }
  .room-tile .room-lights { flex: 1 1 130px; }
  .room-lights button { flex: 1; display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-height: 40px; padding: 0 10px; border-radius: 12px; background: var(--hev-surface2); border: 1px solid var(--hev-line); color: var(--hev-text); font-weight: 700; font-size: 14px; transition: transform .1s; }
  .room-lights button:active { transform: scale(.95); }
  .room-lights button:disabled { opacity: .4; cursor: default; }
  .room-lights ha-icon { --mdc-icon-size: 20px; }
  .home { flex: 1 0 auto; display: flex; flex-direction: column; gap: 10px; min-width: 0; }
  main.fit { display: flex; flex-direction: column; padding-bottom: 14px; }
  .narrow main.fit { padding-bottom: calc(76px + env(safe-area-inset-bottom)); }
  .home .safety-banner { margin: 0; padding: 8px 14px; }
  .rooms { flex: 3 0 auto; display: grid; grid-auto-rows: 1fr; gap: 10px; }
  .rooms.large .room-tile { min-height: 150px; }
  .strip { display: flex; align-items: center; gap: 8px; overflow-x: auto; scrollbar-width: none; }
  .strip:empty { display: none; }
  .strip > * { flex: none; }
  .strip .chip { min-height: 44px; }
  .strip .chip ha-icon { --mdc-icon-size: 18px; }

  /* home */
  .home-head { display: flex; align-items: center; gap: 16px; min-width: 0; }
  .home-head h1 { margin: 0; font-size: 30px; font-weight: 800; letter-spacing: -0.03em; white-space: nowrap; }
  .narrow .home-head h1 { font-size: 21px; }
  .narrow .home-head { gap: 8px; }
  .who { display: flex; }
  .who button { width: 40px; height: 40px; padding: 0; border-radius: 50%; overflow: hidden; background: var(--hev-surface2); border: 2px solid var(--hev-line); font-weight: 800; opacity: .5; margin-left: -8px; }
  .who button:first-child { margin-left: 0; }
  .who button.in { border-color: var(--hev-ok); opacity: 1; }
  .who img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .narrow .who { display: none; }
  .hero { flex: 2 0 auto; display: flex; flex-wrap: wrap; gap: 10px; }
  .sky { flex: 3 1 330px; min-width: 0; position: relative; overflow: hidden; border-radius: 22px; min-height: 196px; color: #fff; display: flex; flex-direction: column; justify-content: space-between; background: linear-gradient(180deg, #1f6fb5, #5fa3d3 75%, #8fbfdc); text-shadow: 0 1px 10px rgba(0,20,50,.45); }
  .sky.dark { background: linear-gradient(180deg, #070b1f, #16224a 65%, #2c3a6b); }
  .sky.dusk { background: linear-gradient(180deg, #2a2a5e, #8a4a78 55%, #d9805a); }
  .sky.day.wx-cloud, .sky.day.wx-wind { background: linear-gradient(180deg, #3f6f98, #7798b2); }
  .sky.day.wx-rain, .sky.day.wx-fog, .sky.day.wx-snow { background: linear-gradient(180deg, #394e66, #6a7f94); }
  .sky.dark.wx-rain, .sky.dark.wx-fog, .sky.dark.wx-snow { background: linear-gradient(180deg, #0b1220, #26344a); }
  .sky.wx-storm { background: linear-gradient(180deg, #12151f, #38415a); }
  .sky-fx { position: absolute; inset: 0; overflow: hidden; pointer-events: none; }
  .orb { position: absolute; width: 60px; height: 60px; margin: -14px 0 0 -30px; border-radius: 50%; }
  .orb.dim { opacity: .25; }
  .orb.sun { background: radial-gradient(circle, #fff6c9 30%, #ffd84d 68%); box-shadow: 0 0 60px 20px rgba(255,216,90,.55), 0 0 140px 60px rgba(255,216,90,.25); animation: sunny 6s ease-in-out infinite; }
  @keyframes sunny { 50% { box-shadow: 0 0 80px 30px rgba(255,216,90,.6), 0 0 170px 80px rgba(255,216,90,.28); } }
  .orb.sun.dim { filter: blur(12px); animation: none; }
  .orb.moon svg { width: 100%; height: 100%; filter: drop-shadow(0 0 16px rgba(220,230,255,.65)); }
  .orb.moon path { fill: #f3f1e3; } .moon-dark { fill: rgba(255,255,255,.08); }
  .star { position: absolute; width: var(--s); height: var(--s); border-radius: 50%; background: #fff; animation: twinkle 5s ease-in-out infinite; }
  @keyframes twinkle { 0%, 100% { opacity: .85; } 50% { opacity: .15; } }
  .clouds { --w: 1024px; position: absolute; top: 0; left: 0; width: calc(100% + var(--w)); height: calc(var(--w) / 4); background-repeat: repeat-x; background-size: var(--w) 100%; will-change: transform; animation: drift 150s linear infinite; }
  .clouds.far { --w: 620px; opacity: .55; animation-duration: 210s; }
  .wx-bg .clouds { --w: 1800px; opacity: .5; } .wx-bg .clouds.far { display: none; }
  @keyframes drift { from { transform: translateX(calc(var(--w) * -1)); } to { transform: none; } }
  .sky-fx i { position: absolute; top: -70px; width: 2px; height: 54px; background: linear-gradient(transparent, rgba(205,225,255,.7)); animation: skyfall linear infinite; }
  .sky.wx-snow .sky-fx i { width: 7px; height: 7px; border-radius: 50%; background: #fff; }
  .sky.wx-storm .sky-fx { animation: lightning 7s infinite; }
  @keyframes skyfall { to { transform: translateY(460px); } }
  .sky-house { position: absolute; right: 0; bottom: 64px; width: 170px; height: 100px; }
  .sky-house .hill, .sky-house .wall { fill: #0b1226; opacity: .8; }
  .sky-house .roof { stroke: #0b1226; stroke-width: 7; stroke-linecap: round; stroke-linejoin: round; }
  .sky-house .win { fill: rgba(255,255,255,.13); transition: fill .5s; }
  .sky-house .win.lit { filter: drop-shadow(0 0 7px #ffd98a); }
  .sky-main { position: relative; display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; padding: 14px 20px 0; }
  .sky-clock { font-size: clamp(60px, 7.4vw, 108px); font-weight: 700; letter-spacing: -0.05em; line-height: .95; font-variant-numeric: tabular-nums; }
  .sky-clock span { animation: tick 2s steps(1) infinite; }
  @keyframes tick { 50% { opacity: .35; } }
  .sky-date { font-size: 16px; font-weight: 600; margin-top: 5px; }
  .sky-now { display: flex; flex-direction: column; align-items: flex-end; gap: 2px; text-align: right; font-size: 14px; font-weight: 600; line-height: 1.35; padding: 4px; color: #fff; text-shadow: inherit; }
  .sky-now b { font-size: 40px; font-weight: 700; letter-spacing: -0.04em; line-height: 1; }
  .sky-foot { position: relative; display: flex; justify-content: space-between; gap: 6px; padding: 6px 18px 8px; background: rgba(5,10,28,.42); overflow-x: auto; scrollbar-width: none; }
  .sky-hour { display: flex; flex-direction: column; align-items: center; font-size: 14px; flex: none; }
  .sky-hour ha-icon { --mdc-icon-size: 20px; }
  .sky-hour small { font-size: 12px; }
  .today { flex: 1 1 270px; min-width: 0; background: var(--hev-surface); border: 1px solid var(--hev-line); border-radius: 22px; padding: 14px; cursor: pointer; display: flex; flex-direction: column; gap: 12px; }
  .week { display: grid; grid-template-columns: repeat(7, 1fr); gap: 2px; text-align: center; }
  .week span { display: flex; flex-direction: column; align-items: center; padding: 5px 0; border-radius: 12px; }
  .week small { font-size: 11px; color: var(--hev-muted); } .week b { font-size: 16px; line-height: 1.25; font-variant-numeric: tabular-nums; }
  .week i { width: 6px; height: 6px; border-radius: 50%; margin-top: 2px; }
  .week .now { background: var(--hev-accent); color: #14100a; } .week .now small { color: inherit; }
  .today-list { display: flex; flex-direction: column; gap: 7px; font-size: 14px; }
  .today-ev { border-left: 3px solid; padding-left: 10px; display: flex; justify-content: space-between; gap: 10px; }
  .today-ev small { color: var(--hev-muted); white-space: nowrap; }
  .today-todo { display: flex; gap: 14px; color: var(--hev-muted); font-size: 13px; overflow: hidden; white-space: nowrap; }
  .today-todo span { display: inline-flex; align-items: center; gap: 4px; } .today-todo ha-icon { --mdc-icon-size: 16px; }
  @media (max-width: 600px) {
    .sky { min-height: 146px; } .sky-main { padding: 9px 14px 0; } .sky-foot { padding: 3px 12px 4px; }
    .sky-clock { font-size: 52px; } .sky-date { font-size: 14px; margin-top: 2px; } .sky-now b { font-size: 32px; } .sky-now { font-size: 13px; }
    .clouds { --w: 680px; } .clouds.far { --w: 440px; }
    .sky-house { display: none; } .orb { width: 40px; height: 40px; margin-left: -20px; }
    .today { padding: 7px 13px; border-radius: 14px; } .week, .today-todo, .today-ev:nth-child(n + 2) { display: none; }
    .home, .rooms, .hero { gap: 7px; }
    .room-tile { padding: 7px 8px; min-height: 84px; gap: 5px; border-radius: 16px; } .room-head { gap: 7px; }
    .room-icon { width: 32px; height: 32px; border-radius: 10px; } .room-icon ha-icon { --mdc-icon-size: 20px; }
    .room-name { font-size: 14px; } .room-status { font-size: 12px; } .room-temp { font-size: 14px; }
    .room-tile .room-lights { flex: 1 1 100%; min-width: 0; } .room-tile .room-lights button { min-height: 34px; min-width: 0; padding: 0 4px; }
    .room-lights ha-icon { display: none; } .room-foot .room-meta:not(:only-child) { display: none; }
  }
  @media (max-width: 370px) { .room-tile .room-lights ha-icon { display: none; } .room-tile { min-height: 80px; } .home, .rooms { gap: 5px; } }
  @media (min-width: 601px) and (max-height: 700px) {
    .sky { min-height: 158px; } .sky-clock { font-size: 60px; } .home { gap: 8px; }
    .room-tile { min-height: 94px; padding: 8px 12px; gap: 5px; } .room-lights button { min-height: 36px; }
  }
  .playing { display: flex; align-items: center; gap: 10px; padding: 4px 6px; max-width: 340px; border-radius: 16px; background: var(--hev-surface); border: 1px solid var(--hev-line); cursor: pointer; }
  .playing .btn.icon { width: 40px; height: 40px; min-height: 40px; }
  .playing small { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12px; }
  .playing b { font-size: 14px; }
  .playing img, .playing-icon { width: 38px; height: 38px; border-radius: 11px; object-fit: cover; flex: none; background: var(--hev-surface2); display: flex; align-items: center; justify-content: center; }
  .eq { display: flex; align-items: flex-end; gap: 3px; height: 22px; flex: none; }
  .eq i { width: 4px; height: 100%; background: var(--hev-accent); border-radius: 2px; transform-origin: bottom; animation: eq 1s ease-in-out infinite alternate; }
  .eq i:nth-child(2) { animation-duration: .7s; } .eq i:nth-child(3) { animation-duration: 1.3s; }
  @keyframes eq { from { transform: scaleY(.25); } }
  @media (prefers-reduced-motion: reduce) {
    .room-tile, .room-tile.lit::before, .orb, .star, .clouds, .sky-fx i, .sky-clock span, .eq i, .wx-bg, .wx-bg i, .sky.wx-storm .sky-fx { animation: none; }
    .sky-fx i, .wx-bg i { display: none; }
  }
  .scenes { display: flex; gap: 10px; flex-wrap: wrap; }
  .scene-btn { display: inline-flex; align-items: center; gap: 8px; padding: 12px 18px; border-radius: 16px; background: var(--hev-surface); border: 1px solid var(--hev-line); font-weight: 700; }
  .scene-btn:active { background: var(--hev-accent); color: #111; }
  .safety-banner { display: flex; align-items: center; gap: 14px; background: var(--hev-bad); color: #fff; padding: 14px 18px; border-radius: 18px; margin: 8px 0; cursor: pointer; animation: pulse 1.2s infinite; }
  .safety-banner ha-icon { --mdc-icon-size: 34px; }

  /* cards */
  .cam-card { position: relative; border-radius: var(--r); overflow: hidden; background: #000; aspect-ratio: 16/9; cursor: pointer; border: 1px solid var(--hev-line); }
  .cam-card img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .cam-label { position: absolute; left: 0; right: 0; bottom: 0; padding: 10px 12px; background: linear-gradient(transparent, rgba(0,0,0,.75)); color: #fff; font-weight: 700; display: flex; gap: 6px; align-items: center; }
  .cam-live { width: 100%; border-radius: 14px; background: #000; display: block; max-height: 70vh; object-fit: contain; }
  .remaining { cursor: pointer; }
  .big-value { font-size: 40px; font-weight: 800; letter-spacing: -0.02em; line-height: 1.1; margin: 6px 0; }
  .alarm-card { display: flex; gap: 16px; align-items: center; cursor: pointer; }
  .alarm-card.triggered { background: var(--hev-bad); color: #fff; animation: pulse 1s infinite; }
  .alarm-card[class*="armed"] { border-color: var(--hev-ok); }
  .bar-row { display: grid; grid-template-columns: minmax(90px, 1.3fr) 2fr auto; gap: 10px; align-items: center; padding: 7px 0; cursor: pointer; font-size: 14px; }
  .bar { height: 8px; background: var(--hev-surface2); border-radius: 4px; overflow: hidden; }
  .bar > div { height: 100%; background: var(--hev-accent); border-radius: 4px; }
  .energy-flow svg { width: 100%; max-height: 300px; }
  .energy-flow .node circle { fill: var(--hev-surface2); stroke: var(--hev-line); stroke-width: 2; }
  .energy-flow .node.solar circle { stroke: #ffd24d; } .energy-flow .node.grid circle { stroke: #6fb7ff; } .energy-flow .node.batt circle { stroke: #6fe3a0; } .energy-flow .node.home circle { stroke: var(--hev-accent); }
  .energy-flow text { fill: var(--hev-muted); font-size: 11px; text-anchor: middle; font-weight: 600; }
  .energy-flow text.v { fill: var(--hev-text); font-size: 13px; font-weight: 800; }
  .flow { stroke: var(--hev-line); stroke-width: 4; stroke-linecap: round; }
  .flow.run { stroke: var(--hev-accent); stroke-dasharray: 6 10; animation: dash linear infinite; }
  .flow.run.rev { animation-direction: reverse; }
  @keyframes dash { to { stroke-dashoffset: -32; } }
  .temps { display: flex; flex-wrap: wrap; gap: 10px; }
  .temp-pill { display: flex; flex-direction: column; padding: 12px 16px; border-radius: 16px; background: var(--hev-surface); border: 1px solid var(--hev-line); min-width: 110px; cursor: pointer; }
  .temp-pill b { font-size: 24px; } .temp-pill.cold b { color: #6fb7ff; } .temp-pill.hot b { color: var(--hev-bad); }
  .cal-day { margin-top: 12px; } .cal-date { font-weight: 800; text-transform: capitalize; margin-bottom: 4px; }
  .cal-ev { display: flex; flex-direction: column; border-left: 4px solid var(--hev-accent); padding: 4px 10px; margin: 6px 0; }
  .kitchen { text-align: center; } .kitchen.active { border-color: var(--hev-accent); }
  .kt-name { background: transparent; border: 0; font-weight: 800; font-size: 16px; padding: 4px 0; width: 70%; }
  .kt-ring { --p: 0; width: 150px; height: 150px; margin: 12px auto; border-radius: 50%; background: conic-gradient(var(--hev-accent) calc(var(--p) * 1%), var(--hev-surface2) 0); display: flex; align-items: center; justify-content: center; position: relative; }
  .kt-ring::before { content: ""; position: absolute; inset: 10px; border-radius: 50%; background: var(--hev-surface); }
  .kt-ring span { position: relative; font-size: 30px; font-weight: 800; font-variant-numeric: tabular-nums; }
  .person { display: flex; flex-direction: column; align-items: center; gap: 6px; text-align: center; cursor: pointer; }
  .person img, .person .avatar { width: 72px; height: 72px; border-radius: 50%; object-fit: cover; background: var(--hev-surface2); display: flex; align-items: center; justify-content: center; border: 3px solid var(--hev-line); }
  .person.home img, .person.home .avatar { border-color: var(--hev-ok); }
  .weather-card { cursor: pointer; }
  .clock-card { text-align: center; } .big-clock { font-size: 56px; font-weight: 800; }
  .md p { margin: 4px 0; }
  .page-grid .pcard.size-2 { grid-column: span 2; } .page-grid .pcard.size-3 { grid-column: 1 / -1; }
  .narrow .page-grid .pcard.size-2 { grid-column: 1 / -1; }
  .pcard.cond-off { opacity: 0.45; outline: 2px dashed var(--hev-line); border-radius: var(--r); }
  .tpl { display: flex; align-items: center; gap: 10px; text-align: left; }

  /* graph */
  .graph-box { width: 100%; }
  .graph { width: 100%; height: 200px; display: block; }
  .graph-box.compact .graph { height: 90px; }
  .gl { fill: var(--hev-muted); font-size: 11px; }
  .timeline { display: flex; height: 28px; border-radius: 8px; overflow: hidden; gap: 1px; }

  /* more-info */
  .mi-head { gap: 14px; }
  .mi-icon { width: 54px; height: 54px; border-radius: 50%; display: flex; align-items: center; justify-content: center; background: var(--hev-surface2); }
  .mi-icon.active { background: var(--hev-on); color: #1a1200; }
  .mi-title { font-size: 19px; font-weight: 800; }
  .mi-body { margin-top: 12px; }
  .dialog .mi-head { padding-right: 46px; }
  .narrow .rooms-grid { --tile: 150px !important; }
  .narrow .grid { --tile: 150px; }
  @media (max-width: 420px) { .tb-actions .btn.icon[title="Temizlik modu"], .tb-actions .btn.icon[title="Duyuru"] { display: none; } }
  .switch { width: 58px; height: 34px; border-radius: 17px; background: var(--hev-surface2); border: 1px solid var(--hev-line); position: relative; transition: background .2s; flex: none; }
  .switch span { position: absolute; top: 3px; left: 3px; width: 26px; height: 26px; border-radius: 50%; background: var(--hev-muted); transition: all .2s; }
  .switch.on { background: var(--hev-accent); } .switch.on span { left: 27px; background: #fff; }
  .slider-big { height: 48px; }
  input.ct { background: linear-gradient(90deg, #ffb46b, #fff, #9cc7ff); border-radius: 10px; height: 16px; }
  .swatch { width: 40px; height: 40px; border-radius: 50%; border: 2px solid var(--hev-line); }
  input[type="color"] { width: 44px; height: 40px; padding: 2px; }
  .media-box { display: flex; gap: 16px; align-items: center; }
  .media-art { width: 120px; height: 120px; border-radius: 14px; object-fit: cover; flex: none; background: var(--hev-surface2); display: flex; align-items: center; justify-content: center; }
  .keypad { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; max-width: 280px; margin: 0 auto; }
  .keypad .btn { height: 60px; font-size: 22px; }
  .keypad-code { text-align: center; font-size: 30px; letter-spacing: 8px; min-height: 42px; margin: 8px 0; }

  /* dialog */
  .dialog-backdrop { position: fixed; inset: 0; background: rgba(0,0,0,.55); backdrop-filter: blur(6px); z-index: 20; display: flex; align-items: center; justify-content: center; padding: 16px; animation: fade .15s; }
  @keyframes fade { from { opacity: 0; } }
  .dialog { position: relative; background: var(--hev-surface); border: 1px solid var(--hev-line); border-radius: 24px; padding: 22px; width: min(560px, 100%); max-height: 92vh; overflow-y: auto; box-shadow: 0 30px 80px rgba(0,0,0,.5); animation: pop .18s; }
  .dialog.wide { width: min(860px, 100%); } .dialog.small { width: min(400px, 100%); }
  .dialog h2 { margin: 0 40px 12px 0; }
  @keyframes pop { from { transform: scale(.96); opacity: 0; } }
  .dialog-x { position: absolute; top: 14px; right: 14px; width: 40px; height: 40px; border-radius: 50%; background: var(--hev-surface2); display: flex; align-items: center; justify-content: center; z-index: 1; }
  .ent-list { max-height: 50vh; overflow-y: auto; }
  .picker { display: inline-flex; flex-direction: column; gap: 2px; min-width: 220px; }
  .multi { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
  .multi .chip button { display: inline-flex; padding: 0; margin-left: 2px; }
  .multi input { min-width: 180px; }

  /* overlays */
  .alert-overlay { position: fixed; inset: 0; z-index: 30; display: flex; align-items: center; justify-content: center; background: rgba(0,0,0,.6); backdrop-filter: blur(8px); padding: 20px; }
  .alert-box { background: var(--hev-surface); border: 2px solid var(--hev-accent); border-radius: 28px; padding: 32px; text-align: center; width: min(560px, 100%); animation: pop .2s; }
  .alert-box h1 { margin: 10px 0 6px; font-size: 32px; }
  .alert-box p { font-size: 20px; margin: 0; color: var(--hev-muted); }
  .alert-overlay.warning .alert-box { border-color: var(--hev-warn); } .alert-overlay.warning ha-icon { color: var(--hev-warn); }
  .alert-overlay.critical { background: color-mix(in srgb, var(--hev-bad) 55%, rgba(0,0,0,.6)); animation: flash 1s infinite; }
  .alert-overlay.critical .alert-box { border-color: var(--hev-bad); } .alert-overlay.critical ha-icon { color: var(--hev-bad); }
  @keyframes flash { 50% { background: rgba(0,0,0,.7); } }
  .saver { position: fixed; inset: 0; z-index: 40; background: #000; color: #fff; display: flex; align-items: center; justify-content: center; cursor: none; }
  .saver.dim { background: rgba(0,0,0,.85); }
  .saver-photo { position: absolute; inset: 0; background-size: cover; background-position: center; animation: kenburns 24s ease-in-out infinite alternate; }
  @keyframes kenburns { to { transform: scale(1.12); } }
  .saver-info { position: relative; text-align: center; text-shadow: 0 2px 20px rgba(0,0,0,.6); }
  .saver.photo .saver-info { position: absolute; left: 40px; bottom: 40px; text-align: left; }
  .saver-clock { font-size: clamp(80px, 16vw, 180px); font-weight: 200; letter-spacing: -0.04em; line-height: 1; }
  .saver-date { font-size: 24px; opacity: .8; text-transform: capitalize; }
  .saver-wx { font-size: 26px; margin-top: 16px; display: flex; gap: 10px; align-items: center; justify-content: center; }
  .saver-chips { display: flex; gap: 8px; justify-content: center; margin-top: 18px; flex-wrap: wrap; pointer-events: none; }
  .saver-chips .chip { background: rgba(255,255,255,.12); border-color: transparent; color: #fff; }
  .lockscreen { position: fixed; inset: 0; z-index: 45; background: var(--hev-bg); display: flex; flex-direction: column; align-items: center; justify-content: center; }
  .talk-btn { touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
  .talk-btn.on { background: var(--hev-accent); color: #fff; box-shadow: 0 0 0 calc(4px + var(--lvl, 0) * 14px) color-mix(in srgb, var(--hev-accent) 35%, transparent); }
  .talk-big { display: inline-flex; align-items: center; gap: 10px; padding: 16px 26px; border-radius: 999px; font-size: 17px; font-weight: 600; }
  .talk-big ha-icon { --mdc-icon-size: 28px; }
  .talk-overlay { position: fixed; inset: 0; z-index: 60; pointer-events: none; background: rgba(0,0,0,.55); color: #fff; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; }
  .talk-ring { width: 150px; height: 150px; border-radius: 50%; background: var(--hev-accent); display: flex; align-items: center; justify-content: center; box-shadow: 0 0 0 calc(10px + var(--lvl, 0) * 50px) color-mix(in srgb, var(--hev-accent) 30%, transparent); transition: box-shadow .08s; }
  .talk-ring ha-icon { --mdc-icon-size: 72px; color: #fff; }
  .talk-time { font-variant-numeric: tabular-nums; opacity: .8; }
  .cleaning, .identify { position: fixed; inset: 0; z-index: 50; background: rgba(0,0,0,.9); color: #fff; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; }
  .cleaning ha-icon, .identify ha-icon { --mdc-icon-size: 80px; color: var(--hev-accent); }
  .identify h1 { font-size: 64px; margin: 10px; }
  .toast { position: fixed; bottom: 90px; left: 50%; transform: translateX(-50%); background: var(--hev-text); color: var(--hev-bg); padding: 12px 20px; border-radius: 14px; font-weight: 700; z-index: 60; animation: fade .2s; }

  /* night view */
  .app.night { filter: brightness(0.72) saturate(0.8); }
  .app.night .tile.active .tile-icon { box-shadow: none; }

  /* live weather background */
  .wx-bg { position: absolute; inset: 0; z-index: 0; pointer-events: none; overflow: hidden; opacity: .55; }
  .wx-bg.wx-sun { background: radial-gradient(circle at 85% -10%, rgba(255,200,80,.35), transparent 50%); }
  .wx-bg.wx-night { background: radial-gradient(circle at 80% 0%, rgba(120,140,255,.22), transparent 55%); }
  .wx-bg.wx-cloud { background: radial-gradient(ellipse at 70% -20%, rgba(180,190,210,.22), transparent 60%); }
  .wx-bg.wx-fog { background: linear-gradient(180deg, rgba(200,200,210,.18), transparent 60%); }
  .wx-bg.wx-wind { background: linear-gradient(100deg, transparent, rgba(160,200,255,.12), transparent); background-size: 200% 100%; animation: wind 6s linear infinite; }
  @keyframes wind { to { background-position: -200% 0; } }
  .wx-bg.wx-rain, .wx-bg.wx-storm { background: linear-gradient(180deg, rgba(90,120,160,.25), transparent 70%); }
  .wx-bg.wx-storm { animation: lightning 7s infinite; }
  @keyframes lightning { 0%, 92%, 96%, 100% { filter: none; } 94% { filter: brightness(3); } }
  .wx-bg i { position: absolute; top: -10%; width: 1px; height: 60px; background: linear-gradient(transparent, rgba(170,200,255,.6)); animation: fall linear infinite; }
  .wx-bg.wx-snow i { width: 6px; height: 6px; border-radius: 50%; background: rgba(255,255,255,.8); }
  @keyframes fall { to { transform: translateY(120vh); } }

  /* settings */
  .settings { display: grid; grid-template-columns: 230px 1fr; gap: 16px; align-items: start; }
  .narrow .settings { grid-template-columns: 1fr; }
  .settings-nav { display: flex; flex-direction: column; gap: 4px; position: sticky; top: 0; }
  .narrow .settings-nav { flex-direction: row; overflow-x: auto; position: static; }
  .settings-nav button { display: flex; align-items: center; gap: 10px; padding: 11px 14px; border-radius: 12px; font-weight: 600; text-align: left; white-space: nowrap; color: var(--hev-muted); }
  .settings-nav button.sel { background: var(--hev-surface); color: var(--hev-text); border: 1px solid var(--hev-line); }
  .settings-body { min-height: 300px; }
  .theme-grid { display: flex; flex-wrap: wrap; gap: 10px; }
  .theme-sw { display: flex; align-items: center; gap: 8px; padding: 12px 16px; border-radius: 14px; border: 2px solid; font-weight: 700; }
  .theme-sw span { width: 16px; height: 16px; border-radius: 50%; }
  .theme-sw.sel { outline: 3px solid var(--hev-accent); outline-offset: 2px; }

  /* wizard */
  .wizard { max-width: 980px; margin: 0 auto; }
  .wz-steps { display: flex; gap: 14px; flex-wrap: wrap; color: var(--hev-muted); font-weight: 700; font-size: 14px; margin-bottom: 10px; }
  .wz-steps .sel { color: var(--hev-accent); } .wz-steps .done { color: var(--hev-ok); }
  .wz-stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 12px; margin: 20px 0; }
  .wz-stats div { background: var(--hev-surface2); border-radius: 16px; padding: 16px; display: flex; flex-direction: column; }
  .wz-stats b { font-size: 34px; color: var(--hev-accent); }
  .wz-room.off { opacity: .45; }
  .wz-room input:not([type]) { background: transparent; border: 0; font-weight: 800; font-size: 16px; padding: 2px; }

  /* floor plan and 3D */
  .plan-wrap { background: var(--hev-surface); border: 1px solid var(--hev-line); border-radius: var(--r); overflow: auto; }
  svg.plan { width: 100%; min-width: 600px; display: block; touch-action: none; }
  .p-room rect:first-child { fill: var(--hev-surface2); stroke: var(--hev-text); stroke-width: 3; cursor: pointer; }
  .p-room.lit rect:first-child { fill: color-mix(in srgb, var(--hev-on) 22%, var(--hev-surface2)); }
  .p-room text { fill: var(--hev-muted); font-size: 15px; font-weight: 700; pointer-events: none; }
  .p-room.sel rect:first-child, .p-furn.sel rect, .p-door.sel rect { stroke: var(--hev-accent); }
  .p-room .handle { fill: var(--hev-accent); cursor: nwse-resize; }
  .p-wall { stroke: var(--hev-text); stroke-width: 7; stroke-linecap: round; cursor: move; }
  .p-wall.sel { stroke: var(--hev-accent); }
  .p-furn rect { fill: color-mix(in srgb, var(--hev-muted) 20%, transparent); stroke: var(--hev-muted); stroke-width: 1.5; cursor: move; }
  .p-furn text { fill: var(--hev-muted); font-size: 11px; pointer-events: none; }
  .p-door rect { fill: var(--hev-bg); stroke: var(--hev-muted); stroke-width: 2; cursor: move; }
  .p-door.window rect { fill: #6fb7ff55; stroke: #6fb7ff; }
  .p-door path { stroke: var(--hev-muted); stroke-dasharray: 4 4; }
  .p-dev circle { fill: var(--hev-surface); stroke: var(--hev-line); stroke-width: 2; cursor: pointer; }
  .p-dev.on circle:not(.glow) { fill: var(--hev-on); stroke: var(--hev-on); }
  .p-dev.sel circle:not(.glow) { stroke: var(--hev-accent); stroke-width: 4; }
  .p-dev .glow { fill: var(--hev-on); opacity: .18; stroke: none; pointer-events: none; }
  .p-dev ha-icon { color: var(--hev-text); pointer-events: none; }
  .p-dev.on ha-icon { color: #1a1200; }
  .d3-stage { position: relative; height: min(70vh, 640px); background: radial-gradient(ellipse at center, var(--hev-surface2), var(--hev-bg)); border-radius: var(--r); overflow: hidden; perspective: 1400px; touch-action: none; cursor: grab; border: 1px solid var(--hev-line); }
  .d3-world { position: absolute; left: 50%; top: 52%; transform-style: preserve-3d; transition: transform .05s; }
  .d3-floor { position: absolute; background: color-mix(in srgb, var(--hev-surface) 85%, transparent); border: 1px solid var(--hev-line); transform-style: preserve-3d; display: flex; align-items: center; justify-content: center; cursor: pointer; transition: background .3s, box-shadow .3s; }
  .d3-floor span { color: var(--hev-muted); font-weight: 800; font-size: 13px; }
  .d3-floor.lit { background: color-mix(in srgb, var(--hev-on) 30%, var(--hev-surface)); box-shadow: inset 0 0 60px color-mix(in srgb, var(--hev-on) 50%, transparent); }
  .d3-floor.motion { outline: 2px solid var(--hev-accent); }
  .d3-wall { position: absolute; transform-origin: 0 0; background: linear-gradient(180deg, color-mix(in srgb, var(--hev-text) 30%, transparent), color-mix(in srgb, var(--hev-text) 12%, transparent)); border-top: 2px solid color-mix(in srgb, var(--hev-text) 55%, transparent); backface-visibility: visible; pointer-events: none; }
  .d3-furn { position: absolute; background: color-mix(in srgb, var(--hev-muted) 35%, transparent); border-radius: 4px; pointer-events: none; }
  .d3-dev { position: absolute; width: 40px; height: 40px; border-radius: 50%; display: flex; align-items: center; justify-content: center; background: var(--hev-surface); border: 2px solid var(--hev-line); cursor: pointer; transform-style: preserve-3d; box-shadow: 0 6px 18px rgba(0,0,0,.4); }
  .d3-dev.on { background: var(--hev-on); color: #1a1200; border-color: var(--hev-on); box-shadow: 0 0 30px var(--hev-on); }
  .d3-dev.on.d-binary_sensor { background: var(--hev-warn); box-shadow: 0 0 24px var(--hev-warn); }
  .d3-help { position: absolute; left: 14px; bottom: 12px; font-size: 12px; }
  .d3-zoom { position: absolute; right: 12px; bottom: 12px; display: flex; flex-direction: column; gap: 8px; }
  code { background: var(--hev-surface2); padding: 1px 6px; border-radius: 6px; font-size: 0.9em; }
`;
