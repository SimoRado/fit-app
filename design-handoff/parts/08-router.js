/* ==========================================================================
   8. CLIENT-SIDE ROUTING
   Hash based (#/home, #/habits?new=1 ...) so it works from file:// with no
   server. Route names mirror the Expo Router files in src/app/.
   ========================================================================== */
const TAB_ROUTES = ['home', 'workouts', 'nutrition', 'habits', 'progress'];
const TAB_META = { home: ['Home', 'home-outline'], workouts: ['Workouts', 'barbell-outline'], nutrition: ['Nutrition', 'restaurant-outline'], habits: ['Habits', 'checkmark-circle-outline'], progress: ['Progress', 'bar-chart-outline'] };
const ROUTE_LABEL = { welcome: 'welcome', 'sign-in': 'sign-in', 'sign-up': 'sign-up', 'verify-email': '(auth)/verify-email', 'forgot-password': '(auth)/forgot-password', 'reset-password': '(auth)/reset-password', 'oauth-callback': '(auth)/oauth-callback', home: '(tabs)/index' };

function parseHash() {
  const raw = (location.hash || '').replace(/^#/, '') || (S.auth.in ? '/home' : '/welcome'), [path, query = ''] = raw.split('?');
  const name = path.replace(/^\//, '') || 'home', params = {}; new URLSearchParams(query).forEach((v, k) => { params[k] = v; });
  return { raw: raw.startsWith('/') ? raw : '/' + raw, name, params };
}
const currentRoute = () => parseHash();
function go(path, opts = {}) {
  if (!path.startsWith('/')) path = '/' + path;
  if (opts.replace) S.nav.replaceNext = true;
  if (location.hash === '#' + path) { route(); return; }
  if (opts.replace) location.replace('#' + path); else location.hash = path;
}
function back() { if (S.nav.stack.length > 1) history.back(); else go(S.auth.in ? '/home' : '/welcome', { replace: true }); }

function route() {
  const R = parseHash(), def = SCREENS[R.name] || SCREENS.home;
  if (def.redirect) { go(def.redirect(R.params), { replace: true }); return; }
  const key = R.raw, st = S.nav, last = st.stack[st.stack.length - 1];
  let dir = 'fwd';
  const isTab = !!def.tab && R.name !== 'profile';
  if (st.replaceNext) { st.stack[st.stack.length - 1 || 0] = key; if (!st.stack.length) st.stack.push(key); dir = isTab ? 'tab' : 'fwd'; }
  else if (st.stack.length >= 2 && st.stack[st.stack.length - 2] === key) { st.stack.pop(); dir = 'back'; }
  else if (key === last) dir = 'none';
  else if (isTab) { st.stack = [key]; dir = 'tab'; }
  else { st.stack.push(key); dir = def.modal ? 'up' : 'fwd'; }
  st.replaceNext = false; st.dir = dir; st.key = key;
  if (def.auth === undefined && !S.auth.in && !['age-hold'].includes(R.name)) { /* designers may open any screen directly: sign in silently */ S.auth.in = true; save(); }
  if (R.name === 'onboarding' && !S.ui.onb) onb();
  closeSheetsSilently();
  renderScreen(dir !== 'none');
  renderDesigner();
}
function closeSheetsSilently() { if (S.sheets.length || S.dialog) { S.sheets = []; S.dialog = null; renderOverlay(); } }

function rerender() { renderScreen(false); }
function renderScreen(animate) {
  const R = parseHash(), def = SCREENS[R.name] || SCREENS.home, host = $('#screens'); if (!host) return;
  const old = $('.page', host); const prevKey = host.dataset.key;
  if (old && prevKey) S.scroll[prevKey] = old.scrollTop;
  let html = ''; try { html = def.render(R.params) || ''; } catch (err) { console.error(err); html = page({ title: 'Something went wrong', body: `<div class="card8 fcard"><span class="text14">${esc(String(err && err.message))}</span>${btn('Try again', 'rerenderNow')}</div>` }); }
  const cls = animate && S.anim ? ({ tab: 'enter-tab', fwd: 'enter-fwd', back: 'enter-back', up: 'enter-up' }[S.nav.dir] || '') : '';
  host.innerHTML = `<div class="screen ${cls}" style="position:absolute;inset:0">${html}</div>`; host.dataset.key = R.raw;
  const pg = $('.page', host); if (pg && S.scroll[R.raw] && !animate) pg.scrollTop = S.scroll[R.raw]; else if (pg && prevKey === R.raw && S.scroll[R.raw]) pg.scrollTop = S.scroll[R.raw];
  const vp = $('#vp'); vp.dataset.route = R.name;
  $('#bg').classList.toggle('nofade', !!def.auth || R.name === 'onboarding');
  updateTabbar(R, def);
  vp.classList.toggle('modalroute', !!def.modal);
}
A.rerenderNow = () => rerender();

/* ---- floating tab bar [FloatingTabBar] ---- */
function buildTabbar() {
  $('#tabbar').innerHTML = TAB_ROUTES.map(r => `<button data-a="go" data-v="/${r}" data-tab="${r}" aria-label="${esc(T(TAB_META[r][0]))}">${ic(TAB_META[r][1], 20)}<span>${esc(T(TAB_META[r][0]))}</span></button>`).join('');
}
function updateTabbar(R, def) {
  const tb = $('#tabbar'); const show = !!def.tab; tb.classList.toggle('gone', !show);
  const active = R.name === 'profile' ? 'home' : R.name;
  $$('#tabbar button').forEach(b => b.classList.toggle('on', b.dataset.tab === active));
}
window.addEventListener('hashchange', route);
