/* ==========================================================================
   6. SHARED UI RENDERING FUNCTIONS  +  application state
   Every function returns an HTML string. Class names match 03-components.css.
   ========================================================================== */
'use strict';
const STORE_KEY = 'cubyfit-design-prototype-v1';
const DEVICES = {
  iphone: { label: 'iPhone', w: 390, h: 844, sat: 47, sab: 34, bezel: 11, radius: 54, home: true, island: true },
  iphonemax: { label: 'iPhone Plus/Max', w: 430, h: 932, sat: 59, sab: 34, bezel: 11, radius: 56, home: true, island: true },
  android: { label: 'Android', w: 360, h: 800, sat: 30, sab: 20, bezel: 9, radius: 34, home: false, island: false },
  full: { label: 'Responsive', w: 0, h: 0, sat: 24, sab: 16, bezel: 0, radius: 0, home: false, island: false },
};
const S = {
  lang: 'en', style: 'volt', mode: 'light', pro: false, device: 'iphone', anim: true, userKind: 'existing',
  auth: { in: false }, dev: { empty: false, load: 'ready', authError: false, ad: false },
  data: makeData(), ui: {}, sheets: [], dialog: null, scroll: {}, nav: { stack: [], dir: 'fwd', key: '' }, panelOpen: true,
};
const uiState = (key, init) => (S.ui[key] ||= (typeof init === 'function' ? init() : init));

/* ---- persistence (localStorage is optional; every access is guarded) ---- */
let saveTimer = 0;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try { localStorage.setItem(STORE_KEY, JSON.stringify({ lang: S.lang, style: S.style, mode: S.mode, pro: S.pro, device: S.device, anim: S.anim, userKind: S.userKind, auth: S.auth, dev: S.dev, data: S.data, panelOpen: S.panelOpen })); } catch (e) { /* storage unavailable: prototype still works */ }
  }, 250);
}
function loadSaved() {
  try { const raw = localStorage.getItem(STORE_KEY); if (!raw) return; const o = JSON.parse(raw); Object.assign(S, { lang: o.lang, style: o.style, mode: o.mode, pro: o.pro, device: o.device, anim: o.anim, userKind: o.userKind, auth: o.auth, dev: o.dev, panelOpen: o.panelOpen }); if (o.data && o.data.habits) S.data = o.data; } catch (e) { /* ignore */ }
}

/* ---- tiny helpers ---- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const T = s => (S.lang !== 'en' && TRANSLATIONS[S.lang] && TRANSLATIONS[S.lang][s]) || s;
const isAr = () => S.lang === 'ar';
const locale = () => LOCALES[S.lang] || 'en-US';
const num = n => Math.round(n).toLocaleString('en-US');
const fix1 = n => (Math.round(n * 10) / 10).toFixed(1);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const fmtDay = (k, o) => new Intl.DateTimeFormat(locale(), o || { weekday: 'short', day: 'numeric', month: 'short' }).format(fromDay(k));
const getPath = (o, p) => p.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
const setPath = (o, p, v) => { const ks = p.split('.'); const last = ks.pop(); const t = ks.reduce((a, k) => (a[k] ??= {}), o); t[last] = v; };
const ic = (name, size = 18, color, cls = '') => `<i class="ion ${cls}" style="font-size:${size}px;${color ? 'color:' + color : ''}">${ION[name] ? String.fromCodePoint(ION[name]) : ''}</i>`;
const chev = (dir = 'forward', size = 16, color) => ic('chevron-' + (dir === 'back' ? 'back' : 'forward'), size, color, 'flip');
const attr = (act, v, v2) => `data-a="${act}"${v !== undefined ? ` data-v="${esc(v)}"` : ''}${v2 !== undefined ? ` data-v2="${esc(v2)}"` : ''}`;
const isPro = () => S.pro;

/* ---- buttons ---- */
const cbtn = (icon, act, o = {}) => `<button class="cbtn press ${o.tone === 'accent' ? 'acc' : ''}" ${attr(act, o.v, o.v2)} aria-label="${esc(T(o.label || icon))}" style="${o.size ? `width:${o.size}px;height:${o.size}px;` : ''}">${ic(icon, Math.round((o.size || 36) * 0.5), o.tone === 'accent' ? 'var(--candy-ink)' : 'var(--text)')}</button>`;
const btn = (title, act, o = {}) => `<button class="btn ${o.kind || 'primary'} ${o.hero ? 'hero' : ''} ${o.cls || ''}" ${attr(act, o.v, o.v2)} ${o.disabled ? 'disabled' : ''}>${o.icon ? ic(o.icon, 19) : ''}${esc(T(title))}</button>`;
const backBtn = (act = 'back') => `<button class="cbtn press" ${attr(act)} aria-label="${esc(T('Back'))}">${chev('back', 18, 'var(--text)')}</button>`;

/* ---- cards & rows ---- */
const card = (inner, o = {}) => `<div class="card8 ${o.cls || ''} ${o.act ? 'tap press' : ''}" ${o.act ? attr(o.act, o.v, o.v2) : ''} style="${o.style || ''}">${inner}</div>`;
const fcard = inner => card(inner, { cls: 'fcard' });
const ib = (icon, o = {}) => `<span class="ib" style="${o.size ? `width:${o.size}px;height:${o.size}px;` : ''}${o.radius ? `border-radius:${o.radius}px;` : ''}${o.bg ? `background:${o.bg};` : ''}">${ic(icon, o.iconSize || Math.round((o.size || 36) * 0.5), o.color)}</span>`;
const chip8 = (icon, text) => `<span class="chip8">${icon ? ic(icon, 12) : ''}${esc(text)}</span>`;
const secl = (title, o = {}) => `<div class="secl"><h3>${esc(T(title))}</h3>${o.right || (o.action ? `<button class="more" ${attr(o.act, o.v)}>${esc(T(o.action))}${chev('forward', 14)}</button>` : '')}</div>`;
const row8 = o => `<${o.act ? 'button' : 'div'} class="row8 ${o.act ? 'tap' : ''}" ${o.act ? attr(o.act, o.v, o.v2) : ''} style="${o.style || ''}">${o.icon ? ib(o.icon, { bg: o.iconBg, color: o.iconColor }) : ''}<div class="f1 col" style="gap:2px;min-width:0"><span class="rt ell">${esc(T(o.title))}</span>${o.sub ? `<span class="rs ell">${esc(o.sub)}</span>` : ''}</div>${o.right || ''}</${o.act ? 'button' : 'div'}>`;
const rowValue = (v, unit) => `<div class="rowval"><b>${esc(v)}</b>${unit ? `<span>${esc(unit)}</span>` : ''}</div>`;
const plusDot = (size = 30) => `<span class="plus8" style="width:${size}px;height:${size}px">${ic('add', size * 0.56, 'var(--candy-ink)')}</span>`;
const emp = (text, icon = 'add', act, v) => `<${act ? 'button' : 'div'} class="emp ${act ? 'press' : 'solid'}" ${act ? attr(act, v) : ''}>${ic(icon, 18, 'var(--muted)')}<span class="f1">${esc(T(text))}</span></${act ? 'button' : 'div'}>`;
const menuItem = (icon, label, act, o = {}) => `<button class="menuitem ${o.kind || ''}" ${attr(act, o.v, o.v2)} ${o.disabled ? 'disabled' : ''}><span class="mi">${ic(icon, 18)}</span><span class="f1">${esc(T(label))}</span></button>`;
const trio = items => `<div class="trio">${items.slice(0, 3).map(i => `<div><div class="tl">${esc(T(i.label))}</div><div class="tv">${esc(i.value)}${i.unit ? `<small>${esc(i.unit)}</small>` : ''}</div></div>`).join('')}</div>`;
const kpis = items => `<div class="kpis">${items.map(i => `<div><b>${esc(i.value)}</b><span>${esc(T(i.label))}</span></div>`).join('')}</div>`;
const heroNumber = (v, sup, size = 40, supColor) => `<div class="hnum"><b style="font-size:${size}px;line-height:${Math.round(size * 1.05)}px;letter-spacing:${-size * 0.05}px">${esc(v)}</b>${sup ? `<sup style="font-size:${Math.max(14, size * 0.36)}px;color:${supColor || 'var(--accent)'};margin-top:${size * 0.02}px">${esc(sup)}</sup>` : ''}</div>`;
const miniBar = (v, color, track, h = 6) => `<div class="mbar" style="height:${h}px;border-radius:${h / 2}px;${track ? `background:${track}` : ''}"><i style="width:${clamp(v, 0, 1) * 100}%;background:${color}"></i></div>`;
const dayPills = (days, sel, act) => `<div class="pills">${days.map(d => `<button class="pill ${d.key === sel ? 'on' : ''} ${d.today ? 'today' : ''}" ${attr(act, d.key)} ${d.disabled ? 'disabled' : ''}><b>${esc(d.number)}</b><span>${esc(d.label)}</span>${d.marker || ''}</button>`).join('')}</div>`;
const uTabs = (options, value, act, o = {}) => { const i = Math.max(0, options.indexOf(value)); return `<div class="utabs">${options.map(op => `<button class="${op === value ? 'on' : ''}" ${attr(act, op)}>${esc(T((o.labels || {})[op] || op))}${(o.icons || {})[op] ? ic(o.icons[op], 12) : ''}</button>`).join('')}<i class="ind" style="width:28px;left:${(100 / options.length) * (i + 0.5)}%;margin-left:-14px"></i></div>`; };
const seg = (options, value, act, o = {}) => { const i = Math.max(0, options.indexOf(value)); const n = options.length; return `<div class="seg ${o.cls || ''} ${o.stretch === false ? 'nostretch' : ''}"><i class="thumb" style="width:calc((100% - 8px) / ${n});transform:translateX(${i * 100}%)"></i>${options.map(op => `<button class="${op === value ? 'on' : ''}" ${attr(act, op)}>${esc(T((o.labels || {})[op] || op))}${(o.icons || {})[op] ? ic(o.icons[op], 11) : ''}</button>`).join('')}</div>`; };
const choices = (label, options, value, act, o = {}) => `<div class="col gap8">${label ? `<span class="label" style="margin:0">${esc(T(label))}</span>` : ''}<div class="row wrap gap8" style="flex-wrap:${o.eq ? 'nowrap' : 'wrap'};gap:${o.eq ? 6 : 8}px">${options.map(op => { const [val, lab] = Array.isArray(op) ? op : [op, op]; return `<button class="choice ${val === value ? 'on' : ''} ${o.eq ? 'eq' : ''}" ${attr(act, val)}>${esc(T(lab))}</button>`; }).join('')}</div></div>`;
const multiChoices = (label, options, value, act) => `<div class="col gap8"><span class="label" style="margin:0">${esc(T(label))}</span><div class="row wrap gap8">${options.map(op => `<button class="choice col2 ${value.includes(op) ? 'on' : ''}" style="min-width:calc(50% - 4px);font-size:14px" ${attr(act, op)}>${esc(T(op))}</button>`).join('')}</div></div>`;
const toggle = (on, act, v) => `<button class="switch ${on ? 'on' : ''}" role="switch" aria-checked="${on}" ${attr(act, v)}><i></i></button>`;
const checkbox = (on, act, v, o = {}) => `<button class="check ${on ? 'on' : ''} ${o.lg ? 'lg' : ''}" role="checkbox" aria-checked="${on}" ${attr(act, v)}>${on ? ic('checkmark', o.lg ? 18 : 16, o.lg ? 'var(--accent-text)' : 'var(--candy-ink)') : ''}</button>`;
const field = (label, path, o = {}) => { const val = getPath(S, path) ?? ''; return `<div class="field">${label ? `<span class="label">${esc(T(label))}</span>` : ''}${o.multiline ? `<textarea class="in" data-bind="${path}" ${o.live ? `data-live="${o.live}"` : ''} placeholder="${esc(T(o.ph || ''))}" ${o.attrs || ''}>${esc(val)}</textarea>` : `<input class="in ${o.cls || ''}" data-bind="${path}" ${o.live ? `data-live="${o.live}"` : ''} value="${esc(val)}" placeholder="${esc(T(o.ph || ''))}" type="${o.type || 'text'}" ${o.mode ? `inputmode="${o.mode}"` : ''} autocomplete="off" ${o.attrs || ''}/>`}</div>`; };
const region = (name, html) => `<div data-region="${name}" style="display:contents">${html}</div>`;

/* ---- ring graphics (inline SVG, ported from voltGeometry) ---- */
function sqRings(values, size = 124) {
  const geo = [{ o: 14, w: 108, r: 30 }, { o: 30, w: 76, r: 20 }, { o: 46, w: 44, r: 11 }], cols = ['var(--q-1)', 'var(--q-2)', 'var(--q-3)'];
  return `<svg class="sqr" width="${size}" height="${size}" viewBox="0 0 136 136">${geo.map((g, i) => { const len = 4 * (g.w - 2 * g.r) + 2 * Math.PI * g.r, v = clamp(values[i] || 0, 0, 1); return `<rect x="${g.o}" y="${g.o}" width="${g.w}" height="${g.w}" rx="${g.r}" fill="none" stroke="var(--q-track)" stroke-width="11"/><rect class="arc" x="${g.o}" y="${g.o}" width="${g.w}" height="${g.w}" rx="${g.r}" fill="none" stroke="${cols[i]}" stroke-width="11" stroke-linecap="round" stroke-dasharray="${len} ${len}" stroke-dashoffset="${len * (1 - v)}"/>`; }).join('')}</svg>`;
}
function horseshoe(value, big, label, width = 240) {
  const R = 78, cx = 120, cy = 100, a0 = (210 * Math.PI) / 180, a1 = (-30 * Math.PI) / 180;
  const pt = (r, a) => `${(cx + r * Math.cos(a)).toFixed(2)} ${(cy - r * Math.sin(a)).toFixed(2)}`;
  const arc = r => `M${pt(r, a0)} A${r} ${r} 0 1 1 ${pt(r, a1)}`;
  const len = (240 * Math.PI / 180) * R, f = Math.max(0, value || 0), cl = Math.min(1, f), shown = Math.max(0.02, cl);
  const ang = a0 - (a0 - a1) * shown, scale = width / 240, sz = 47.5 * scale, bx = (cx + R * Math.cos(ang)) * scale - sz / 2, by = (cy - R * Math.sin(ang)) * scale - sz / 2, height = width * 196 / 240;
  return `<div class="hs-wrap" style="width:${width}px;height:${height}px"><svg class="hs" width="${width}" height="${height}" viewBox="0 0 240 196"><defs><linearGradient id="hsg" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="var(--g-1)"/><stop offset="1" stop-color="var(--g-2)"/></linearGradient></defs><path d="${arc(R)}" fill="none" stroke="var(--hs-rim)" stroke-width="36" stroke-linecap="round"/><path d="${arc(R)}" fill="none" stroke="var(--hs-track)" stroke-width="27" stroke-linecap="round"/><path class="arc" d="${arc(R)}" fill="none" stroke="url(#hsg)" stroke-width="25" stroke-linecap="round" stroke-dasharray="${len} ${len}" stroke-dashoffset="${len * (1 - shown)}"/><path d="${arc(66)}" fill="none" stroke="var(--hs-dot)" stroke-width="5.5" stroke-linecap="round" stroke-dasharray="0 11.5"/></svg><div class="hs-badge" style="width:${sz}px;height:${sz}px;border-width:${5.5 * scale}px;font-size:${12 * scale}px;transform:translate(${bx}px,${by}px)">${Math.round(f * 100)}%</div><div class="hs-mid" style="top:${height * 0.25}px"><span class="fl">${ic('flame', 18)}</span><span class="big">${esc(big)}</span><span class="lab">${esc(label)}</span></div></div>`;
}
const cubyMark = (size = 40, tile = true, variant = 'brand') => {
  const lotus = S.style === 'lotus';
  const stops = !tile ? null : lotus ? (variant === 'brand' ? ['#E26EE5', '#B04FE4', '#7E30E1'] : ['#F1EBFC', '#E6D6FA', '#B98AF0']) : ['#EEF6FF', '#C9E3FF', '#9CCBFF'];
  const head = lotus ? (variant === 'brand' ? '#49108B' : '#7E30E1') : '#1D2E8F', eye = lotus ? (variant === 'brand' ? '#FFFFFF' : '#E26EE5') : '#DFFF1F';
  const gid = 'cm' + Math.random().toString(36).slice(2, 7);
  return `<svg width="${size}" height="${size}" viewBox="0 0 1024 1024" aria-label="Cubyfit">${tile ? `<defs><linearGradient id="${gid}" x1="0" y1="1024" x2="1024" y2="0" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${stops[0]}"/><stop offset=".5" stop-color="${stops[1]}"/><stop offset="1" stop-color="${stops[2]}"/></linearGradient></defs><rect width="1024" height="1024" rx="148.2" fill="url(#${gid})"/>` : ''}<g transform="scale(1.043833) translate(-18.5 -19)"><path d="${CUBY_CAT_PATH}" fill="${head}"/><path d="${CUBY_EYES_PATH}" fill="${eye}"/></g></svg>`;
};

/* ---- page scaffold [Page] ---- */
function page(o) {
  const tab = !!o.tab, compact = !tab && !o.noBack && o.title !== undefined && !o.bare;
  const title = o.title ? `<h1 class="ptitle ${compact ? 'sm' : ''}">${esc(T(o.title))}<b>.</b></h1>` : '';
  let head = '';
  if (o.header !== undefined) head = o.header;
  else if (compact) head = `<div class="compact-head">${o.back === false ? '' : backBtn(o.backAct)}<div class="ht">${o.headerContent || title}</div>${o.headerAction || ''}</div>`;
  else if (o.eyebrow !== undefined || o.headerAction) head = `<div class="top"><span class="eyebrow">${esc(T(o.eyebrow || ''))}</span>${o.headerAction ? `<div class="acts">${o.headerAction}</div>` : ''}</div>${title}`;
  else head = title;
  const skey = o.skey || S.nav.key;
  return `<div class="page ${tab ? 'tab' : ''} ${o.footer ? 'hasfooter' : ''} ${o.cls || ''}" data-skey="${esc(skey)}"><div class="content">${head}${o.body || ''}</div></div>${o.footer ? `<div class="dock"><div class="dk">${o.footer}</div></div>` : ''}`;
}
const loadError = (text, act = 'retryLoad') => `<div class="loaderr"><span class="text14">${esc(T(text))}</span>${btn('Try again', act, { kind: 'ghost' }).replace('width:100%', '')}</div>`;
const skBlock = (w, h, r = 8, extra = '') => `<div class="sk" style="width:${w};height:${h}px;border-radius:${r}px;${extra}"></div>`;
const skCard = inner => `<div class="card8 fcard" style="background:var(--c-8)">${inner}</div>`;
const skeleton = kind => {
  if (kind === 'home') return `${skCard(`<div class="row jb">${skBlock('118px', 16)}${skBlock('104px', 28, 14)}</div><div class="row gap16">${skBlock('124px', 124, 34)}<div class="f1 col gap10">${skBlock('64px', 34, 10)}${[0, 1, 2].map(() => `<div class="row gap8">${skBlock('22px', 22, 7)}${skBlock('38%', 10, 5)}<div class="f1"></div>${skBlock('26%', 10, 5)}</div>`).join('')}</div></div>`)}<div class="row gap10">${[0, 1].map(() => `<div class="card8 soft1 f1 col" style="min-height:132px;padding:14px;justify-content:space-between">${skBlock('36px', 36, 12)}<div class="col gap8">${skBlock('62%', 13, 7)}${skBlock('80%', 9, 5)}</div></div>`).join('')}</div>`;
  const list = [0, 1, 2, 3].map(() => `<div class="card8 row gap12" style="padding:12px">${skBlock('42px', 42, 14)}<div class="f1 col gap8">${skBlock('34%', 9, 5)}${skBlock('56%', 13, 7)}</div>${skBlock('34px', 34, 17)}</div>`).join('');
  return `<div class="col gap10">${skBlock('100%', 8, 4)}${list}</div>`;
};
const toast = msg => { const t = $('#toast'); if (!t) return; t.textContent = T(msg); t.classList.add('show'); clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), 2000); };

/* ---- bottom sheets / dialogs ---- */
const SHEETS = {};
function openSheet(name, params = {}) {
  const def = SHEETS[name]; if (!def) return;
  S.sheets.push({ id: uid('sh'), name, params, st: def.init ? def.init(params) : {}, open: false });
  renderOverlay(true);
}
function closeSheet(id, after) {
  const sh = id ? S.sheets.find(s => s.id === id) : S.sheets[S.sheets.length - 1]; if (!sh || sh.closing) { if (after) after(); return; }
  sh.closing = true; sh.open = false; renderOverlay();
  setTimeout(() => { S.sheets = S.sheets.filter(s => s !== sh); renderOverlay(); if (after) after(); }, 260);
}
const closeAllSheets = () => { S.sheets = []; renderOverlay(); };
function sheetHtml(sh) {
  /* while a sheet slides away its content must not be re-rendered (state it reads may already be gone) */
  if (sh.closing && sh.lastHtml) return sh.lastHtml.replace('sheetwrap open', 'sheetwrap');
  const html = sheetHtmlRender(sh); sh.lastHtml = html; return html;
}
function sheetHtmlRender(sh) {
  const def = SHEETS[sh.name], title = typeof def.title === 'function' ? def.title(sh) : def.title;
  const body = def.render(sh), foot = def.footer ? def.footer(sh) : '';
  return `<div class="sheetwrap ${sh.open ? 'open' : ''}" data-sheet="${sh.id}"><div class="scrim" ${attr('closeSheet', sh.id)}></div><div class="sheet ${def.layout || ''}"><div class="shead" data-drag="${sh.id}"><div class="grab"><i></i></div><div class="stitle"><h2>${esc(T(title))}</h2><button class="cbtn press" ${attr('closeSheet', sh.id)} aria-label="${esc(T('Cancel'))}" style="width:38px;height:38px">${ic('close', 20)}</button></div></div><div class="sbody" data-region="sheet-${sh.id}">${body}</div>${foot ? `<div class="sfoot">${foot}</div>` : ''}</div></div>`;
}
function renderOverlay(animate) {
  const ov = $('#overlay'); if (!ov) return;
  const opening = S.sheets.filter(s => !s.open && !s.closing);
  ov.innerHTML = S.sheets.map(sheetHtml).join('') + (S.dialog ? dialogHtml(S.dialog) : '') + (S.ad ? adHtml() : '');
  ov.style.pointerEvents = S.sheets.length || S.dialog || S.ad ? 'auto' : 'none';
  if (opening.length) { void ov.offsetWidth; requestAnimationFrame(() => { opening.forEach(s => { s.open = true; const el = $(`[data-sheet="${s.id}"]`); if (el) el.classList.add('open'); }); }); }
}
function refreshSheet(id) { const sh = S.sheets.find(s => s.id === id) || S.sheets[S.sheets.length - 1]; if (!sh) return; const el = $(`[data-region="sheet-${sh.id}"]`); if (!el) return; const top = el.scrollTop; el.innerHTML = SHEETS[sh.name].render(sh); el.scrollTop = top; const foot = el.parentElement.querySelector('.sfoot'); const def = SHEETS[sh.name]; if (def.footer) { const f = def.footer(sh); if (foot) foot.innerHTML = f; } }
const topSheet = () => S.sheets[S.sheets.length - 1];
function dialogHtml(d) { return `<div class="dialogwrap"><div class="scrim" style="opacity:.5"></div><div class="dialog"><div class="dbody"><h4>${esc(T(d.title))}</h4>${d.body ? `<p>${esc(T(d.body))}</p>` : ''}</div><div class="dbtns">${(d.buttons || []).map((b, i) => `<button class="${b.destructive ? 'destr' : ''}" ${attr('dialogBtn', i)}>${esc(T(b.text))}</button>`).join('')}</div></div></div>`; }
function confirmDlg(title, body, okText, onOk, destructive = true) { S.dialog = { title, body, buttons: [{ text: 'Cancel' }, { text: okText, destructive, fn: onOk }] }; renderOverlay(); }
function alertDlg(title, body, onOk) { S.dialog = { title, body, buttons: [{ text: 'OK', fn: onOk }] }; renderOverlay(); }
const adHtml = () => `<div class="dialogwrap" style="z-index:70;padding:0"><div class="scrim" style="opacity:1;background:var(--bg)"></div><div class="col ac jc gap12" style="position:relative;width:100%;height:100%;padding:30px;text-align:center"><span class="chip8">Ad</span><div class="card8 col ac jc gap12" style="width:100%;max-width:300px;height:250px;border-style:dashed"><span style="font-size:13px" class="muted">MOCK INTERSTITIAL AD<br>(design preview only - no ad network is used)</span></div><div class="dock" style="position:absolute;bottom:20px"><div class="dk">${btn('Close ad', 'closeAd', { kind: 'ghost' })}</div></div></div></div>`;

/* ---- generic keyed region refresh (used by live search inputs) ---- */
const REGIONS = {};
function refresh(name) { const el = $(`[data-region="${name}"]`); if (el && REGIONS[name]) el.innerHTML = REGIONS[name](); }
