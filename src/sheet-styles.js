// Styles of the floating button and the side sheet, adopted into their
// shadow root. They use GitHub's Primer CSS variables, which inherit into
// the shadow tree, so light and dark mode follow the page.
globalThis.GHPRC_SHEET_CSS = `
:host { all: initial; }
* { box-sizing: border-box; }

.root {
  --bg: var(--bgColor-default, #fff);
  --bg-muted: var(--bgColor-muted, #f6f8fa);
  --fg: var(--fgColor-default, #1f2328);
  --fg-muted: var(--fgColor-muted, #59636e);
  --border: var(--borderColor-default, #d1d9e0);
  --accent: var(--fgColor-accent, #0969da);
  --primary-bg: var(--button-primary-bgColor-rest, #1f883d);
  --primary-bg-hover: var(--button-primary-bgColor-hover, #1c8139);
  --primary-fg: var(--button-primary-fgColor-rest, #fff);
  --danger: var(--fgColor-danger, #d1242f);
  --radius: 6px;
  font-family: var(--fontStack-system, -apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans", Helvetica, Arial, sans-serif);
  font-size: 14px;
  line-height: 1.5;
  color: var(--fg);
}

button, input, select, textarea { font: inherit; color: inherit; }

.btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 4px;
  height: 32px; padding: 0 12px;
  border: 1px solid var(--border); border-radius: var(--radius);
  background: var(--bg-muted); cursor: pointer; font-weight: 500; white-space: nowrap;
}
.btn:hover { background: var(--bgColor-neutral-muted, #eaeef2); }
.btn:focus-visible, .icon-btn:focus-visible, .fab:focus-visible, input:focus-visible, select:focus-visible, textarea:focus-visible, .saved-apply:focus-visible {
  outline: 2px solid var(--accent); outline-offset: 1px;
}
.btn.primary { background: var(--primary-bg); color: var(--primary-fg); border-color: transparent; }
.btn.primary:hover { background: var(--primary-bg-hover); }
.btn.small { height: 26px; padding: 0 8px; font-size: 12px; }
.btn.danger { color: var(--danger); }

.icon-btn {
  display: inline-flex; align-items: center; justify-content: center;
  width: 28px; height: 28px; border: 0; border-radius: var(--radius);
  background: transparent; color: var(--fg-muted); cursor: pointer;
}
.icon-btn:hover { background: var(--bg-muted); color: var(--fg); }
.icon-btn svg { width: 16px; height: 16px; }

/* Floating button */
.fab {
  position: fixed; right: 0; top: 50%; transform: translateY(-50%);
  display: flex; align-items: center; justify-content: center;
  width: 44px; height: 48px; padding: 0 0 0 4px;
  border: 1px solid var(--border); border-right: 0; border-radius: 12px 0 0 12px;
  background: var(--bg); color: var(--fg);
  box-shadow: var(--shadow-floating-medium, 0 8px 24px rgba(66, 74, 83, .2));
  cursor: pointer; transition: width .15s ease;
}
.fab:hover { width: 50px; color: var(--accent); }
.fab svg { width: 24px; height: 24px; }
.root.open .fab { display: none; }

/* Side sheet */
.sheet {
  position: fixed; top: 0; right: 0; bottom: 0;
  width: min(420px, 100vw);
  display: flex; flex-direction: column;
  background: var(--bg); border-left: 1px solid var(--border);
  box-shadow: var(--shadow-floating-large, 0 12px 48px rgba(31, 35, 40, .3));
  transform: translateX(100%); visibility: hidden;
  transition: transform .2s ease, visibility 0s linear .2s;
}
.root.open .sheet { transform: none; visibility: visible; transition: transform .2s ease; }
@media (prefers-reduced-motion: reduce) { .sheet, .root.open .sheet, .fab { transition: none; } }

.sheet-header {
  display: flex; align-items: center; gap: 8px;
  padding: 12px 12px 12px 16px; border-bottom: 1px solid var(--border);
}
.sheet-header h2 { margin: 0; font-size: 16px; font-weight: 600; display: flex; align-items: center; gap: 6px; }
.sheet-header h2 svg { width: 18px; height: 18px; color: var(--accent); }
.sheet-header .repo { color: var(--fg-muted); font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; flex: 1; }

.sheet-body { flex: 1; overflow-y: auto; padding: 0 16px 16px; }

section { padding: 16px 0; border-bottom: 1px solid var(--border); }
section:last-child { border-bottom: 0; }
h3 { margin: 0 0 8px; font-size: 14px; font-weight: 600; }
.hint { margin: 0; color: var(--fg-muted); font-size: 12px; }

/* Saved filters */
.saved-list { list-style: none; margin: 0 0 12px; padding: 0; display: flex; flex-direction: column; gap: 4px; }
.saved-item {
  display: flex; align-items: center; gap: 4px;
  padding: 4px 4px 4px 0; border-radius: var(--radius);
}
.saved-item:hover { background: var(--bg-muted); }
.saved-item.active { background: var(--bgColor-accent-muted, #ddf4ff); }
.saved-apply {
  flex: 1; min-width: 0; display: flex; flex-direction: column; align-items: flex-start;
  border: 0; background: transparent; padding: 4px 8px; text-align: left; cursor: pointer; border-radius: var(--radius);
}
.saved-name { font-weight: 600; display: flex; gap: 6px; align-items: center; max-width: 100%; }
.saved-name span:first-child { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.saved-query { font-family: var(--fontStack-monospace, ui-monospace, SFMono-Regular, Menlo, monospace); font-size: 11px; color: var(--fg-muted); max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.scope { font-size: 11px; font-weight: 500; color: var(--fg-muted); border: 1px solid var(--border); border-radius: 999px; padding: 0 6px; white-space: nowrap; }
.saved-rename { flex: 1; height: 28px; padding: 0 8px; border: 1px solid var(--accent); border-radius: var(--radius); background: var(--bg); }

.save-form { display: flex; flex-direction: column; gap: 8px; }
.save-row { display: flex; gap: 8px; }
.save-row input { flex: 1; }

/* Filter form: one collapsible group per category */
.section-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px; }
.section-head h3 { margin: 0; }
.link-btn { border: 0; background: transparent; color: var(--accent); cursor: pointer; font-size: 12px; font-weight: 500; padding: 2px 4px; border-radius: var(--radius); }
.link-btn:hover { text-decoration: underline; }
.link-btn:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }

.groups { display: flex; flex-direction: column; gap: 8px; }
.group { border: 1px solid var(--border); border-radius: 8px; background: var(--bg); }
.group > summary {
  display: flex; align-items: center; gap: 8px;
  padding: 10px 12px; border-radius: 8px;
  list-style: none; cursor: pointer; font-weight: 600; user-select: none;
}
.group > summary::-webkit-details-marker { display: none; }
.group > summary:hover { background: var(--bg-muted); }
.group > summary:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
.group[open] > summary { border-bottom: 1px solid var(--border); border-radius: 8px 8px 0 0; }
.chevron { display: inline-flex; color: var(--fg-muted); }
.chevron svg { width: 16px; height: 16px; transition: transform .15s ease; }
.group[open] .chevron svg { transform: rotate(90deg); }
@media (prefers-reduced-motion: reduce) { .chevron svg { transition: none; } }
.badges { margin-left: auto; display: flex; align-items: center; gap: 6px; }
.pending {
  padding: 0 8px; border-radius: 999px; border: 1px dashed var(--fgColor-attention, #9a6700);
  color: var(--fgColor-attention, #9a6700); font-size: 12px; font-weight: 500; line-height: 18px;
}
.count {
  padding: 0 8px; border-radius: 999px;
  background: var(--bgColor-accent-muted, #ddf4ff); color: var(--accent);
  font-size: 12px; font-weight: 600; line-height: 20px;
}
.group-body { display: grid; grid-template-columns: 1fr 1fr; gap: 16px 12px; padding: 16px 12px; }
.field { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.field.wide { grid-column: 1 / -1; }
.field > label, .field > .label { font-size: 12px; font-weight: 600; }
.field .sub { font-size: 11px; color: var(--fg-muted); }
.check { display: flex; align-items: center; gap: 6px; font-size: 12px; color: var(--fg-muted); cursor: pointer; }
.check input { margin: 0; }

input[type="text"], input[type="date"], select, textarea {
  width: 100%; min-width: 0; height: 32px; padding: 0 8px;
  border: 1px solid var(--border); border-radius: var(--radius);
  background: var(--bg);
}
input:disabled { opacity: .5; }
textarea { height: auto; min-height: 56px; padding: 6px 8px; resize: vertical; font-family: var(--fontStack-monospace, ui-monospace, SFMono-Regular, Menlo, monospace); font-size: 12px; }
.input-row { display: flex; gap: 4px; }
.input-row > select { width: 92px; flex: none; }
.input-row > input { flex: 1; }
.me-btn { flex: none; }

.chips {
  display: flex; flex-wrap: wrap; gap: 4px; align-items: center;
  min-height: 32px; padding: 3px 4px;
  border: 1px solid var(--border); border-radius: var(--radius); background: var(--bg);
}
.chips:focus-within { outline: 2px solid var(--accent); outline-offset: -1px; }
.chips input { flex: 1; min-width: 100px; height: 24px; border: 0; padding: 0 4px; background: transparent; }
.chips input:focus-visible { outline: none; }
.chip {
  display: inline-flex; align-items: center; gap: 2px;
  height: 22px; padding: 0 2px 0 8px; border-radius: 999px;
  background: var(--bgColor-accent-muted, #ddf4ff); color: var(--accent); font-size: 12px; font-weight: 500;
}
.chip.exclude { background: var(--bgColor-danger-muted, #ffebe9); color: var(--danger); }
.chip button { display: inline-flex; border: 0; background: transparent; color: inherit; cursor: pointer; padding: 0 4px; border-radius: 999px; font-size: 14px; line-height: 1; }

/* Footer */
.sheet-footer { border-top: 1px solid var(--border); padding: 12px 16px; display: flex; flex-direction: column; gap: 8px; background: var(--bg); }
.sheet-footer .label { font-size: 12px; font-weight: 600; display: flex; justify-content: space-between; }
.actions { display: flex; gap: 8px; justify-content: flex-end; }
.status { font-size: 12px; color: var(--fg-muted); margin-right: auto; align-self: center; }
`;
