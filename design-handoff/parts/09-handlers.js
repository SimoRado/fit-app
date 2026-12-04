/* ==========================================================================
   9. INTERACTION HANDLERS
   One delegated listener per event type. Elements carry data-a="actionName"
   (+ data-v / data-v2 arguments); actions live in the A object (see the
   07x files). Text inputs use data-bind="path.in.state".
   ========================================================================== */
A.go = (el, v) => go(v);
A.back = () => back();
A.closeSheet = (el, id) => closeSheet(id && id !== 'undefined' ? id : undefined);
A.openSheet = (el, v) => { if (SHEETS[v]) openSheet(v); };
A.dialogBtn = (el, i) => { const d = S.dialog; if (!d) return; const b = d.buttons[+i]; S.dialog = null; renderOverlay(); if (b && b.fn) b.fn(); };
A.legalDoc = (el, v) => toast(`Opens cubyfit.app/${v} in the browser (simulated)`);
A.closeAd = () => { S.ad = false; renderOverlay(); };
function showAd() { S.ad = true; renderOverlay(); }
A.setLang = (el, v) => applyLang(v);
A.setLangClose = (el, v) => { applyLang(v); const sh = topSheet(); if (sh) closeSheet(sh.id); };
A.setStyle = (el, v) => { S.style = v; applyTheme(); rerender(); refreshSheet(); renderDesigner(); save(); };
A.setMode = (el, v) => { S.mode = v; applyTheme(); rerender(); refreshSheet(); renderDesigner(); save(); };
A.setPro = (el, v) => { S.pro = v === '1' || v === true; save(); rerender(); renderDesigner(); toast(S.pro ? 'Cubyfit Pro active (mock)' : 'Free plan (mock)'); };

function applyLang(l) {
  S.lang = l; const vp = $('#vp'); vp.lang = l; vp.dir = l === 'ar' ? 'rtl' : 'ltr';
  buildTabbar(); updateTabbar(parseHash(), SCREENS[parseHash().name] || SCREENS.home); rerender(); renderOverlay(); renderDesigner(); save();
}
function applyTheme() { const vp = $('#vp'); vp.dataset.style = S.style; vp.dataset.mode = S.mode; const m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = S.mode === 'light' ? '#F5F9FF' : '#000000'; }
function applyDevice() {
  const d = DEVICES[S.device] || DEVICES.iphone, dev = $('#device'), full = S.device === 'full';
  dev.className = full ? 'full' : 'framed'; dev.dataset.dev = S.device;
  dev.style.setProperty('--dw', full ? '100%' : d.w + 'px'); dev.style.setProperty('--dh', full ? '100%' : d.h + 'px'); dev.style.setProperty('--bezel', d.bezel + 'px'); dev.style.setProperty('--dradius', d.radius + 'px');
  const vp = $('#vp'); vp.style.setProperty('--sat', d.sat + 'px'); vp.style.setProperty('--sab', d.sab + 'px');
  $('#homebar').style.display = d.home ? 'block' : 'none'; $('#island').style.display = d.island ? 'block' : 'none';
  fitDevice();
}
function fitDevice() {
  const dev = $('#device'), stage = $('#stage'); if (!dev || !stage) return; const d = DEVICES[S.device];
  if (S.device === 'full' || !d) { dev.style.zoom = 1; return; }
  const avW = stage.clientWidth - 24, avH = stage.clientHeight - 24, w = d.w + d.bezel * 2, h = d.h + d.bezel * 2;
  dev.style.zoom = Math.min(1, avW / w, avH / h);
}
window.addEventListener('resize', () => { fitDevice(); updateNarrow(); });
function updateNarrow() { const narrow = window.innerWidth <= 720; document.body.classList.toggle('narrow', narrow); if (narrow && !S.narrowInit) { S.narrowInit = true; S.panelOpen = false; document.body.classList.remove('panel-open'); } if (narrow && S.device !== 'full' && !S.narrowFull) { /* on phones use the whole screen */ } document.body.classList.toggle('phone-fill', narrow); }

/* ---- click delegation ---- */
document.addEventListener('click', e => {
  const d = e.target.closest('[data-d]'); if (d) { DESIGNER[d.dataset.d] && DESIGNER[d.dataset.d](d.dataset.v, d, e); return; }
  const el = e.target.closest('#device [data-a]'); if (!el) return;
  if (el.disabled || el.hasAttribute('disabled')) return;
  const fn = A[el.dataset.a]; if (!fn) { console.warn('Missing action', el.dataset.a); return; }
  try { fn(el, el.dataset.v, e, el.dataset.v2); } catch (err) { console.error(err); toast('Something went wrong: ' + (err.message || err)); }
});
/* the scrim only closes when it is itself clicked (not the sheet) */
document.addEventListener('keydown', e => { if (e.key === 'Escape') { if (S.dialog) { S.dialog = null; renderOverlay(); } else if (S.sheets.length) closeSheet(); } });

/* ---- text input binding ---- */
document.addEventListener('input', e => {
  const t = e.target; if (!t.matches || !t.matches('[data-bind]')) return;
  let path = t.dataset.bind, v = t.type === 'checkbox' ? t.checked : t.value;
  if (t.dataset.otp) { v = v.replace(/\D/g, '').slice(0, 6); t.value = v; }
  if (t.dataset.maxlen) { v = v.replace(/\D/g, '').slice(0, +t.dataset.maxlen); t.value = v; }
  const m = path.match(/^ui\.(wf|rf)\.(\d+)\.(\d+)\.(\w+)$/);
  if (m) { const draft = m[1] === 'wf' ? wfDraft : rfDraft; if (draft) { draft.items[+m[2]].sets[+m[3]][m[4]] = v; if (m[1] === 'wf') save(); } return; }
  setPath(S, path, v);
  if (t.dataset.otp) { const nodes = $$('.otpbox'); nodes.forEach((n, i) => { n.textContent = v[i] || ''; n.classList.toggle('cur', i === v.length); }); }
  if (t.dataset.maxlen && v.length === +t.dataset.maxlen) { const all = $$('.dpart'), i = all.indexOf(t); if (all[i + 1]) all[i + 1].focus(); else rerender(); }
  if (t.dataset.live && A[t.dataset.live]) A[t.dataset.live](t, v);
  if (path.startsWith('data.')) save();
});
document.addEventListener('focusin', e => { const t = e.target; if (t.classList && t.classList.contains('otpin')) $('.otprow') && $('.otprow').classList.add('focus'); });
A.habitPreview = () => { const sh = topSheet(); if (!sh) return; const prev = $('[data-region="sheet-' + sh.id + '"] .hrow .fd'); if (prev) prev.textContent = sh.st.name || T('Give your habit a name'); const btnEl = $('.sfoot .savebtn'); if (btnEl) btnEl.textContent = sh.params.habit ? T('Save changes') : sh.st.name.trim() ? `${T('Create')} “${sh.st.name.trim()}”` : T('Create habit'); };

/* ---- drag the sheet header down to dismiss (mouse + touch) ---- */
(function sheetDrag() {
  let sheetEl = null, startY = 0, dy = 0, id = null;
  document.addEventListener('pointerdown', e => { const h = e.target.closest('[data-drag]'); if (!h || e.target.closest('button')) return; id = h.dataset.drag; sheetEl = h.closest('.sheet'); startY = e.clientY; dy = 0; sheetEl.style.transition = 'none'; try { h.setPointerCapture(e.pointerId); } catch (x) { /* noop */ } });
  document.addEventListener('pointermove', e => { if (!sheetEl) return; dy = Math.max(0, e.clientY - startY); sheetEl.style.transform = `translateY(${dy}px)`; });
  const end = () => { if (!sheetEl) return; const el = sheetEl; sheetEl = null; el.style.transition = ''; if (dy > 110) { el.style.transform = ''; closeSheet(id); } else el.style.transform = ''; };
  document.addEventListener('pointerup', end); document.addEventListener('pointercancel', end);
})();

/* ---- scroll position memory ---- */
document.addEventListener('scroll', e => { const t = e.target; if (t && t.classList && t.classList.contains('page') && t.dataset.skey) S.scroll[$('#screens').dataset.key] = t.scrollTop; }, true);

/* ---- live clocks (workout timer, rest countdown) ---- */
setInterval(() => {
  const l = D().live; if (!l) return;
  $$('[data-livetimer]').forEach(n => { n.textContent = fmtElapsed(liveElapsed()); });
  if (l.restEnds) { $$('[data-restlabel]').forEach(n => { n.textContent = restLabel(l); }); if (l.restEnds - Date.now() <= 0 && !l.restDone) { l.restDone = true; if (parseHash().name === 'workout-form') rerender(); } if (l.restEnds - Date.now() > 0) l.restDone = false; }
}, 500);
