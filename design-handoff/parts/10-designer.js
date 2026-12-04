/* ==========================================================================
   10. DESIGNER PREVIEW TOOLS  (NOT part of the Cubyfit app)
   The left panel is for the design department only: screen navigator, plan /
   user / language / theme switches, viewport sizes, reset. Everything here
   works on local mock state; nothing is sent anywhere.
   ========================================================================== */
const DESIGNER = {};
const NAV_GROUPS = [
  ['Authentication', [['Welcome (sign up / log in)', '/welcome'], ['Sign in', '/sign-in'], ['Sign up', '/sign-up'], ['Verify email (code)', '/verify-email'], ['Forgot password', '/forgot-password'], ['Reset password', '/reset-password'], ['OAuth callback (transient)', '/oauth-callback']]],
  ['Gates & onboarding', [['Age eligibility hold', '/age-hold'], ['Review our terms', '/legal-agreements'], ['Onboarding · step 1 About you', '/onboarding', 0], ['Onboarding · step 2 Starting point', '/onboarding', 1], ['Onboarding · step 3 Goals', '/onboarding', 2], ['Onboarding · step 4 Review', '/onboarding', 3]]],
  ['Main tabs', [['Home', '/home'], ['Train (Workouts)', '/workouts'], ['Nutrition', '/nutrition'], ['Habits', '/habits'], ['Progress', '/progress'], ['Profile', '/profile']]],
  ['Detail screens', [['Habit history', '/habit-history?id=h1'], ['Active workout', '/workout-form?routine=r1'], ['Log workout (manual)', '/workout-form'], ['Edit past workout', '/workout-form?id=__LAST__'], ['New routine', '/routine-form'], ['Edit routine', '/routine-form?id=r1'], ['Weight', '/weight'], ['Add weight', '/weight-form'], ['Add measurement', '/measurement-form'], ['Motivation', '/motivation'], ['Reminders', '/reminders'], ['Account', '/account'], ['Data & Privacy (cloud sync)', '/cloud-sync'], ['Delete account', '/delete-account'], ['Cubyfit Pro paywall', '/paywall']]],
];
const SHEET_PRESETS = [
  ['Language picker', '/welcome', 'language'], ['New habit', '/habits', 'habit:new'], ['Edit habit', '/habits', 'habit:edit'], ['Habit action menu', '/habits', 'habitMenu'], ['Manage habits', '/habits', 'manage'], ['Habit month calendar', '/habits', 'month:habits'], ['Habit year calendar', '/habits', 'year:habits'],
  ['Rest timer', '/workouts', 'rest'], ['Routine menu', '/workouts', 'routineMenu'], ['Routine details', '/workouts', 'routineDetails'], ['Plan a day', '/workouts', 'planDay'], ['Training calendar', '/workouts', 'month:workouts'], ['Exercise browser', '/workout-form?routine=r1', 'exercises'], ['Exercise options', '/workout-form?routine=r1', 'wfExMenu'], ['Finish workout', '/workout-form?routine=r1', 'finish'],
  ['Add food', '/nutrition', 'food'], ['Edit food entry', '/nutrition', 'foodEdit'], ['Nutrition settings', '/nutrition', 'targets'], ['Nutrition calendar', '/nutrition', 'month:nutrition'], ['Add weight / measurement', '/weight', 'addBody'],
  ['Edit profile', '/profile', 'p_edit'], ['Goals & tracking', '/profile', 'p_goals'], ['Notifications', '/profile', 'p_notifications'], ['Appearance', '/profile', 'p_appearance'], ['Language (profile)', '/profile', 'p_language'],
  ['Dialog · Free plan limit', '/habits', 'dlg:limit'], ['Dialog · Sign out', '/profile', 'dlg:signout'], ['Dialog · Delete workout', '/workouts', 'dlg:delete'], ['Mock interstitial ad', '/home', 'ad'],
];
const STATE_SETS = [['Free', 'Pro'], ['Existing user', 'New user'], ['Populated', 'Empty'], ['Ready', 'Loading', 'Error']];
const dbtn = (label, act, v, on, extra = '') => `<button class="dbtn ${on ? 'on' : ''} ${extra}" data-d="${act}" data-v="${esc(v)}">${esc(label)}</button>`;

function renderDesigner() {
  const el = $('#designer'); if (!el) return; const cur = parseHash().raw, lastW = (S.data.workouts[S.data.workouts.length - 1] || {}).id || '';
  const sec = (title, inner, open = true) => `<details class="dsec" ${open ? 'open' : ''}><summary>${esc(title)}</summary><div class="dbody">${inner}</div></details>`;
  const navBtn = (l, p, step) => { const path = p.replace('__LAST__', lastW); const v = step !== undefined ? `${path}|${step}` : path; return `<button class="dnav ${cur === path && (step === undefined || (S.ui.onb && S.ui.onb.step === step)) ? 'on' : ''}" data-d="nav" data-v="${esc(v)}"><span>${esc(l)}</span><code>${esc(path)}</code></button>`; };
  el.innerHTML = `<div class="dhead"><div><b>Cubyfit</b> interactive prototype<small>Designer toolbar · not part of the app</small></div><button class="dclose" data-d="panel" aria-label="Hide designer panel">×</button></div>
  ${sec('Viewport', `<div class="dgrid">${Object.entries(DEVICES).map(([k, d]) => dbtn(k === 'full' ? 'Responsive' : d.label, 'device', k, S.device === k)).join('')}</div><div class="dnote">${S.device === 'full' ? 'Uses the full stage' : `${DEVICES[S.device].w} × ${DEVICES[S.device].h} · safe area ${DEVICES[S.device].sat}/${DEVICES[S.device].sab}`}</div>`)}
  ${sec('App state', `<div class="drow"><span>Plan</span>${dbtn('Free', 'pro', '0', !S.pro)}${dbtn('Pro', 'pro', '1', S.pro)}</div><div class="drow"><span>User</span>${dbtn('Existing', 'user', 'existing', S.userKind === 'existing')}${dbtn('New', 'user', 'new', S.userKind === 'new')}</div><div class="drow"><span>Data</span>${dbtn('Populated', 'empty', '0', !S.dev.empty)}${dbtn('Empty', 'empty', '1', S.dev.empty)}</div><div class="drow"><span>Content</span>${dbtn('Ready', 'load', 'ready', S.dev.load === 'ready')}${dbtn('Loading', 'load', 'loading', S.dev.load === 'loading')}${dbtn('Error', 'load', 'error', S.dev.load === 'error')}</div><div class="drow"><span>Auth errors</span>${dbtn('Off', 'authErr', '0', !S.dev.authError)}${dbtn('On', 'authErr', '1', S.dev.authError)}</div><div class="drow"><span>Mock ads</span>${dbtn('Off', 'ads', '0', !S.dev.ad)}${dbtn('On (Free)', 'ads', '1', S.dev.ad)}</div><div class="drow"><span>Animations</span>${dbtn('On', 'anim', '1', S.anim)}${dbtn('Off', 'anim', '0', !S.anim)}</div>`)}
  ${sec('Look & language', `<div class="drow"><span>Style</span>${dbtn('Volt', 'style', 'volt', S.style === 'volt')}${dbtn('Lotus', 'style', 'lotus', S.style === 'lotus')}</div><div class="drow"><span>Mode</span>${dbtn('Light', 'mode', 'light', S.mode === 'light')}${dbtn('Dark', 'mode', 'dark', S.mode === 'dark')}</div><div class="drow"><span>Language</span>${LANGS.map(l => dbtn(l[1], 'lang', l[0], S.lang === l[0])).join('')}</div>`)}
  ${sec('Actions', `<div class="dgrid">${dbtn('Restart onboarding', 'restartOnb', '')}${dbtn('Fill onboarding answers', 'fillOnb', '')}${dbtn('Reset mock data', 'reset', '')}${dbtn('Sign out', 'signout', '')}${dbtn('Preview ad', 'previewAd', '')}${dbtn('Clear saved prefs', 'clearStore', '')}</div>`)}
  ${sec('Screens', NAV_GROUPS.map(([g, items]) => `<div class="dgroup">${esc(g)}</div>${items.map(i => navBtn(i[0], i[1], i[2])).join('')}`).join(''))}
  ${sec('Sheets, modals & dialogs', `<div class="dgrid one">${SHEET_PRESETS.map((p, i) => `<button class="dnav" data-d="preset" data-v="${i}"><span>${esc(p[0])}</span><code>${esc(p[1])}</code></button>`).join('')}</div>`, false)}
  <div class="dfoot">Single-file HTML · no network · no backend. Mock data lives in this browser only.</div>`;
  const tog = $('#paneltoggle'); if (tog) tog.textContent = S.panelOpen ? '⟨ Hide designer panel' : '⚙ Designer';
  document.body.classList.toggle('panel-open', !!S.panelOpen);
}
DESIGNER.panel = () => { S.panelOpen = !S.panelOpen; renderDesigner(); fitDevice(); setTimeout(fitDevice, 280); save(); };
DESIGNER.nav = v => { const [path, step] = v.split('|'); if (step !== undefined) { onb().step = +step; S.auth.in = true; } go(path); if (step !== undefined) rerender(); closeNarrowPanel(); };
DESIGNER.device = v => { S.device = v; applyDevice(); renderDesigner(); save(); };
DESIGNER.pro = v => { A.setPro(null, v); };
DESIGNER.user = v => {
  S.userKind = v; S.ui = {}; resetDrafts(); S.sheets = []; S.dialog = null;
  if (v === 'new') { S.data = makeData({ empty: true, newUser: true }); S.dev.empty = false; S.auth.in = false; go('/welcome', { replace: true }); }
  else { S.data = makeData(); S.dev.empty = false; go(S.auth.in ? '/home' : '/welcome', { replace: true }); }
  save(); renderDesigner(); rerender();
};
DESIGNER.empty = v => { const profile = S.data.profile; S.dev.empty = v === '1'; S.data = makeData({ empty: S.dev.empty }); S.data.profile = profile || S.data.profile; resetDrafts(); save(); rerender(); renderDesigner(); toast(S.dev.empty ? 'Empty states shown' : 'Populated data restored'); };
DESIGNER.load = v => { S.dev.load = v; save(); rerender(); renderDesigner(); };
DESIGNER.authErr = v => { S.dev.authError = v === '1'; save(); rerender(); renderDesigner(); };
DESIGNER.ads = v => { S.dev.ad = v === '1'; save(); renderDesigner(); toast(S.dev.ad ? 'Mock ads on (shown to Free users after a workout)' : 'Mock ads off'); };
DESIGNER.anim = v => { S.anim = v === '1'; document.body.classList.toggle('noanim', !S.anim); save(); renderDesigner(); };
DESIGNER.style = v => A.setStyle(null, v);
DESIGNER.mode = v => A.setMode(null, v);
DESIGNER.lang = v => applyLang(v);
DESIGNER.restartOnb = () => { S.ui.onb = null; S.auth.in = true; go('/onboarding'); rerender(); closeNarrowPanel(); };
DESIGNER.fillOnb = () => { A.onbFill(); toast('Sample onboarding answers filled'); };
DESIGNER.reset = () => { S.data = makeData({ empty: S.dev.empty, newUser: S.userKind === 'new' }); S.ui = {}; S.scroll = {}; S.pro = false; resetDrafts(); Object.keys(softCount).forEach(k => delete softCount[k]); S.sheets = []; S.dialog = null; save(); rerender(); renderOverlay(); renderDesigner(); toast('Mock data reset'); };
DESIGNER.signout = () => { S.auth.in = false; save(); go('/welcome', { replace: true }); };
DESIGNER.previewAd = () => showAd();
DESIGNER.clearStore = () => { try { localStorage.removeItem(STORE_KEY); } catch (e) { /* noop */ } toast('Saved preferences cleared'); };
DESIGNER.preset = i => {
  const [label, path, key] = SHEET_PRESETS[+i]; closeNarrowPanel();
  const open = () => setTimeout(() => {
    if (key.startsWith('dlg:')) { const k = key.slice(4); if (k === 'limit') { S.pro = false; limitGateForce(); } if (k === 'signout') A.confirmSignOut(); if (k === 'delete') A.wkDelete(null, (S.data.workouts[0] || {}).id); return; }
    if (key === 'ad') return showAd();
    if (key.startsWith('habit:')) return openSheet('habit', key === 'habit:new' ? { habit: null, mode: 'time' } : { habit: D().habits[1] || D().habits[0], mode: 'time' });
    if (key === 'habitMenu') return openSheet('habitMenu', { habit: D().habits[0] });
    if (key.startsWith('month:')) { const kind = key.slice(6); (S.ui.calSel ||= {})[kind] = TODAY; return openSheet('month', { kind, title: kind === 'habits' ? 'History' : kind === 'workouts' ? 'Training calendar' : 'Nutrition calendar', selected: TODAY }); }
    if (key.startsWith('year:')) return openSheet('year', { kind: key.slice(5), title: 'Year calendar' });
    if (key === 'routineMenu' || key === 'routineDetails') return openSheet(key, { routine: D().routines[0] || { id: 'x', name: 'Routine', items: [] } });
    if (key === 'planDay') return openSheet('planDay', { day: TODAY });
    if (key === 'exercises') return openSheet('exercises', { selected: [], onPick: e => { wfd().items.push({ id: uid('wi'), ex: e.id, sets: [{ reps: '', weight: '', duration: '', done: false }] }); rerender(); } });
    if (key === 'wfExMenu') return wfd() && wfd().items.length ? openSheet('wfExMenu', { i: 0 }) : toast('Start a workout with exercises first');
    if (key === 'finish') return openSheet('finish');
    if (key === 'food') return openSheet('food', { meal: 'breakfast', day: TODAY });
    if (key === 'foodEdit') { const e = foodsOn(TODAY)[0]; return e ? openSheet('food', { meal: e.meal, day: TODAY, entry: e }) : toast('No food logged today (Empty data mode)'); }
    openSheet(key);
  }, 380);
  if (parseHash().raw === path) open(); else { go(path); open(); }
};
function limitGateForce() { S.dialog = { title: 'Free plan limit reached', body: `You can track up to ${FREE_HABIT_LIMIT} habits on Cubyfit Free.`, buttons: [{ text: 'Not now' }, { text: 'See Cubyfit Pro', fn: () => go('/paywall') }] }; renderOverlay(); }
function closeNarrowPanel() { if (document.body.classList.contains('narrow')) { S.panelOpen = false; renderDesigner(); fitDevice(); } }

/* ---- boot ---- */
function boot() {
  loadSaved(); document.body.classList.toggle('noanim', !S.anim);
  const vp = $('#vp'); vp.lang = S.lang; vp.dir = S.lang === 'ar' ? 'rtl' : 'ltr';
  buildBackground(); buildTabbar(); applyTheme(); applyDevice(); updateNarrow();
  if (document.body.classList.contains('narrow')) S.panelOpen = false;
  if (!location.hash) { history.replaceState(null, '', S.auth.in ? '#/home' : '#/welcome'); }
  route();
  document.getElementById('paneltoggle').addEventListener('click', () => DESIGNER.panel());
  window.addEventListener('beforeunload', () => { try { /* flush */ } catch (e) { /* noop */ } });
}
function buildBackground() {
  const lotus = [['M250 70c40-48 118-30 122 30 4 52-56 74-88 44-26-24-6-62 22-56'], ['M226 64c52-80 196-50 196 50 0 92-112 122-160 64'], ['M-20 196C60 150 140 170 210 196S330 238 420 190'], ['M-20 226C60 182 150 202 220 226S340 262 420 222'], ['M-20 520C70 480 150 500 230 526S350 560 420 516'], ['M40 640c-30 34-4 84 40 76 36-6 40-54 10-60-22-4-30 22-14 30'], ['M-20 780C60 744 150 760 220 784S340 812 420 776']];
  $('#bg').innerHTML = `<div class="glow"></div><div class="bgart"></div><svg class="lotus" viewBox="0 0 400 860" preserveAspectRatio="xMidYMin slice"><defs><linearGradient id="lbfade" x1="0" y1="0" x2="0" y2="860" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="var(--pattern)" stop-opacity="var(--pattern-o)"/><stop offset=".7" stop-color="var(--pattern)" stop-opacity="var(--pattern-o)"/><stop offset="1" stop-color="var(--pattern)" stop-opacity="0"/></linearGradient></defs><g fill="none" stroke="url(#lbfade)" stroke-width="1.6" stroke-linecap="round">${lotus.map(d => `<path d="${d[0]}"/>`).join('')}</g></svg><div class="fade-t"></div><div class="fade-b"></div>`;
}
document.addEventListener('DOMContentLoaded', boot);
