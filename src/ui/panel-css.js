export const PANEL_CSS = `
  :host { all: initial; }
  * { box-sizing: border-box; }
  .wrap {
    font-family: var(--font-base, "Inter", "Roobert", "Helvetica Neue", Helvetica, Arial, sans-serif);
    font-size: 13px;
    line-height: 1.4;
  }

  .toasts {
    position: fixed; right: 16px; bottom: 16px;
    display: flex; flex-direction: column; gap: 6px;
    pointer-events: none; z-index: 3; align-items: flex-end;
  }
  .toast {
    background: var(--color-background-button-primary-default, #9147ff);
    color: #fff; padding: 8px 12px; border-radius: var(--border-radius-medium, 4px);
    font-size: 12.5px; font-weight: 600; box-shadow: 0 4px 14px rgba(0, 0, 0, .45);
    opacity: 0; transform: translateY(6px);
    transition: opacity .2s ease, transform .2s ease;
  }
  .toast.in { opacity: 1; transform: translateY(0); }

  .fab {
    width: 40px; height: 40px; border: none; border-radius: 50%;
    background: #9147ff; color: #fff; cursor: pointer; padding: 0;
    display: flex; align-items: center; justify-content: center;
    box-shadow: 0 3px 12px rgba(0, 0, 0, .45);
    opacity: .55; pointer-events: auto;
    transform: scale(1);
    transition: opacity .22s ease, transform .22s ease, background .18s ease;
  }
  .fab svg { width: 20px; height: 20px; display: block; }
  .fab.awake, .fab.reveal { opacity: .75; transform: scale(1.02); }
  .fab.flash { opacity: .9; transform: scale(1.06); }
  .fab.near { opacity: 1; transform: scale(1.08); background: #a970ff; }
  .fab:hover { opacity: 1; transform: scale(1.08); background: #a970ff; }
  .fab.active { background: #eb0400; opacity: .95; }
  .fab.dragging { cursor: grabbing !important; opacity: .9; transform: scale(1.05); }
  .fab:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
  .wrap.has-menu-entry .fab { display: none; }

  .panel {
    --bg: var(--color-background-base, #18181b);
    --surface: var(--color-background-alt, #26262c);
    --input: var(--color-background-input, #0e0e10);
    --border: var(--color-border-base, rgba(83, 83, 95, .48));
    --text: var(--color-text-base, #efeff1);
    --muted: var(--color-text-alt-2, #adadb8);
    --accent: var(--color-background-button-primary-default, #9147ff);
    --accent-hover: var(--color-background-button-primary-hover, #772ce8);
    --accent-soft: rgba(145, 71, 255, .16);
    --danger: #eb0400;
    --danger-text: #ff9a9a;
    --danger-border: rgba(235, 4, 0, .45);
    --danger-soft: rgba(235, 4, 0, .12);
    --warning: #e3b341;
    --remote: #00d4aa;
    --radius: var(--border-radius-medium, 4px);

    position: fixed;
    display: flex; flex-direction: column;
    width: 340px; height: min(640px, calc(100vh - 24px));
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: var(--radius);
    box-shadow: 0 8px 24px rgba(0, 0, 0, .5);
    color: var(--text);
    overflow: hidden;
    user-select: none;
    z-index: 2;
  }
  .panel[hidden] { display: none; }
  .panel:not([hidden]) { animation: twpp-panel-in .16s ease-out; }
  .panel.docked {
    border-top: 0; border-right: 0; border-bottom: 0;
    border-radius: 0; box-shadow: none;
  }
  .panel[data-theme="light"] {
    --bg: #ffffff;
    --surface: #f7f7f8;
    --input: #ffffff;
    --border: #d8d8de;
    --text: #0e0e10;
    --muted: #53535f;
    --accent: #9147ff;
    --accent-hover: #772ce8;
    --accent-soft: rgba(145, 71, 255, .12);
    --danger: #c81e1e;
    --danger-text: #a31212;
    --danger-border: rgba(200, 30, 30, .35);
    --danger-soft: rgba(200, 30, 30, .08);
    --warning: #8a6d00;
    --remote: #007a63;
    box-shadow: 0 8px 24px rgba(0, 0, 0, .18);
  }

  .head {
    display: flex; align-items: center; justify-content: space-between; gap: 8px;
    min-height: 44px; padding: 7px 8px 7px 12px;
    background: var(--bg); border-bottom: 1px solid var(--border);
  }
  .brand {
    display: flex; align-items: center; gap: 7px;
    font-size: 14px; font-weight: 700; letter-spacing: -.01em;
  }
  .brand-mark {
    width: 20px; height: 20px; border-radius: 4px;
    background: var(--accent); color: #fff;
    display: inline-flex; align-items: center; justify-content: center;
    flex: 0 0 auto;
  }
  .brand-mark svg { width: 14px; height: 14px; display: block; }
  .head-right { display: flex; align-items: center; gap: 6px; }
  .ver { font-size: 11px; color: var(--muted); user-select: text; }
  .close {
    width: 30px; height: 30px; padding: 0; border: 0; border-radius: var(--radius);
    background: transparent; color: var(--muted); cursor: pointer;
    display: flex; align-items: center; justify-content: center;
  }
  .close:hover { background: var(--surface); color: var(--text); }
  .close:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }

  .toolbar {
    display: flex; gap: 8px; padding: 8px 12px;
    background: var(--bg); border-bottom: 1px solid var(--border);
  }
  .search, .preset {
    height: 30px; padding: 0 8px;
    background: var(--input); color: var(--text);
    border: 1px solid var(--border); border-radius: var(--radius);
    font: inherit; font-size: 12.5px; outline: none;
  }
  .search { flex: 1; min-width: 0; }
  .search::placeholder { color: var(--muted); }
  .preset { max-width: 132px; }
  .search:focus, .preset:focus { border-color: var(--accent); }
  .search:focus-visible, .preset:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }

  .update {
    display: flex; align-items: center; justify-content: space-between; gap: 8px;
    padding: 8px 12px; background: var(--accent-soft);
    border-bottom: 1px solid var(--border);
    color: var(--text); font-size: 12px; line-height: 1.35;
  }
  .update[hidden] { display: none; }
  .update-text b { font-weight: 600; }
  .update-actions { display: flex; align-items: center; gap: 4px; flex: 0 0 auto; }
  .update-install {
    height: 26px; padding: 0 9px;
    border: 1px solid var(--accent); border-radius: var(--radius);
    background: var(--accent); color: #fff;
    font: inherit; font-size: 12px; font-weight: 600; cursor: pointer;
  }
  .update-install:hover { background: var(--accent-hover); border-color: var(--accent-hover); }
  .update-close {
    width: 24px; height: 24px; padding: 0;
    border: 0; border-radius: var(--radius);
    background: transparent; color: var(--muted);
    font: inherit; font-size: 16px; line-height: 1; cursor: pointer;
  }
  .update-close:hover { background: var(--surface); color: var(--text); }
  .update-install:focus-visible, .update-close:focus-visible {
    outline: 2px solid var(--accent); outline-offset: 1px;
  }

  .body {
    flex: 1; overflow-y: auto; padding: 2px 8px 12px;
    scrollbar-width: thin; scrollbar-color: var(--border) transparent;
  }
  .body::-webkit-scrollbar { width: 6px; }
  .body::-webkit-scrollbar-thumb { background: var(--border); border-radius: 3px; }

  .empty {
    padding: 28px 12px; text-align: center;
    color: var(--muted); font-size: 12.5px;
  }
  .empty[hidden] { display: none; }

  .section { border-bottom: 1px solid var(--border); }
  .section:last-child { border-bottom: 0; }
  .section-title {
    width: 100%; display: flex; align-items: center; justify-content: space-between; gap: 8px;
    padding: 10px 6px; margin: 0; border: 0; border-radius: var(--radius);
    background: none; color: var(--text);
    font: inherit; font-size: 12px; font-weight: 600; text-align: left; cursor: pointer;
  }
  .section-title:hover { background: var(--surface); }
  .section-title:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
  .section-title::after {
    content: ""; width: 6px; height: 6px; margin-right: 4px;
    border-right: 1.5px solid currentColor; border-bottom: 1.5px solid currentColor;
    transform: rotate(45deg); opacity: .65;
    transition: transform .15s ease;
  }
  .section.collapsed .section-title::after { transform: rotate(-45deg); }
  .section.collapsed .section-body { display: none; }

  .row {
    display: flex; align-items: center; justify-content: space-between; gap: 12px;
    padding: 9px 6px; color: var(--text);
  }
  .row.label { cursor: pointer; }
  .row-text { display: flex; flex-direction: column; gap: 2px; min-width: 0; flex: 1; }
  .row-title { font-size: 13px; font-weight: 600; line-height: 1.35; }
  .row-desc { font-size: 12px; line-height: 1.35; color: var(--muted); }
  .row-note { font-size: 11.5px; line-height: 1.35; color: var(--warning); user-select: text; }
  .row-note[hidden] { display: none; }

  .row input[type="checkbox"] {
    appearance: none; width: 35px; height: 20px; border-radius: 10px;
    background: var(--border); position: relative; cursor: pointer; flex: 0 0 auto; margin: 0;
    transition: background .18s ease;
  }
  .row input[type="checkbox"]::after {
    content: ""; position: absolute; top: 2px; left: 2px; width: 16px; height: 16px;
    border-radius: 50%; background: #fff; transition: transform .18s ease;
  }
  .row input[type="checkbox"]:checked { background: var(--accent); }
  .row input[type="checkbox"]:checked::after { transform: translateX(15px); }
  .row input[type="checkbox"]:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }

  .settings {
    display: flex; flex-direction: column; gap: 6px;
    padding: 0 6px 10px 14px; margin-left: 4px;
    border-left: 2px solid var(--border);
  }
  .settings[hidden] { display: none; }
  .setting { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  .setting > span { color: var(--muted); font-size: 11.5px; line-height: 1.35; }
  .setting input[type="text"], .setting input[type="number"], .setting select {
    flex: 1; min-width: 0; max-width: 170px; height: 28px; padding: 0 6px;
    background: var(--input); color: var(--text);
    border: 1px solid var(--border); border-radius: var(--radius);
    font: inherit; font-size: 12px; outline: none;
  }
  .setting input:focus, .setting select:focus { border-color: var(--accent); }
  .setting input:focus-visible, .setting select:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
  .setting .check { margin: 0; }

  .kb-input {
    width: 96px; height: 26px; padding: 0 6px;
    background: var(--input); color: var(--text);
    border: 1px solid var(--border); border-radius: var(--radius);
    font-size: 11px; font-family: ui-monospace, Menlo, monospace; outline: none; text-align: center;
  }
  .kb-input:focus { border-color: var(--accent); }
  .kb-input:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }

  .badge-remote {
    font-size: 9px; color: var(--remote); border: 1px solid var(--remote);
    border-radius: 3px; padding: 0 3px; margin-left: 4px; vertical-align: 1px;
  }

  .catalog-note {
    padding: 2px 6px 8px; font-size: 11.5px; line-height: 1.4;
    color: var(--warning); user-select: text;
  }
  .catalog-note[hidden] { display: none; }

  .advanced-actions {
    display: flex; flex-direction: column; gap: 6px;
    margin-top: 10px; padding-top: 10px; border-top: 1px solid var(--border);
  }
  .advanced-title {
    font-size: 10px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase;
    color: var(--muted); margin-bottom: 2px;
  }

  .actions { padding: 8px 12px; background: var(--bg); border-top: 1px solid var(--border); }
  .action-btn {
    width: 100%; height: 32px; padding: 0 10px;
    border: 1px solid var(--border); border-radius: var(--radius);
    background: var(--color-background-button-secondary-default, rgba(83, 83, 95, .38));
    color: var(--text); font: inherit; font-size: 12.5px; font-weight: 600; cursor: pointer;
    transition: background .15s ease, border-color .15s ease;
  }
  .action-btn:hover { background: var(--color-background-button-secondary-hover, rgba(83, 83, 95, .48)); }
  .action-btn:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .action-btn:disabled { opacity: .5; cursor: default; }
  .action-btn.primary {
    background: var(--accent); border-color: var(--accent); color: #fff;
  }
  .action-btn.primary:hover { background: var(--accent-hover); border-color: var(--accent-hover); }
  .action-btn.primary.on { background: var(--danger); border-color: var(--danger); color: #fff; }
  .action-btn.danger { color: var(--danger-text); border-color: var(--danger-border); }
  .action-btn.danger:hover { background: var(--danger-soft); border-color: var(--danger); }

  .note {
    padding: 0 12px 8px; font-size: 11.5px; line-height: 1.45;
    color: var(--muted); background: var(--surface); user-select: text;
  }
  .note[hidden] { display: none; }

  .foot {
    padding: 7px 12px; background: var(--bg); border-top: 1px solid var(--border);
    font-size: 11px; line-height: 1.45; color: var(--muted); text-align: center; user-select: text;
  }
  .foot #active { color: var(--text); font-weight: 600; }

  @keyframes twpp-panel-in {
    from { opacity: 0; transform: translateX(12px); }
    to { opacity: 1; transform: translateX(0); }
  }

  @media (prefers-reduced-motion: reduce) {
    .fab, .toast, .section-title::after, .panel { transition: none; animation: none; }
  }
`;
