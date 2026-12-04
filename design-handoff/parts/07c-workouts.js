/* ==========================================================================
   7c. SCREEN RENDERING - Workouts ("Train"), active workout / log workout,
       routine builder, exercise browser, rest timer, day planner
   Routes: /workouts /workout-form /routine-form
   ========================================================================== */
const fmtRest = s => `${Math.floor(s / 60)}:${pad2(s % 60)}`;
const fmtElapsed = s => { const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60; return h ? `${h}:${pad2(m)}:${pad2(x)}` : `${pad2(m)}:${pad2(x)}`; };
const setCountOf = r => r.items.reduce((a, i) => a + i.sets.length, 0);
const exMeta = id => { const e = exById(id); return `${cap(e.muscle || e.group)} · ${cap(e.eq)}`; };

SCREENS.workouts = { tab: 'workouts', render() {
  const D_ = D(), live = D_.live, plan = planFor(TODAY), todayRt = plan && plan.kind === 'routine' ? plan.routine : null, trained = !!workoutOn(TODAY);
  const wk = sundayStart(TODAY), thisWeek = D_.workouts.filter(w => w.day >= wk && w.completed).length, last30 = D_.workouts.filter(w => w.day >= addDays(TODAY, -30)), month = D_.workouts.filter(w => w.day.slice(0, 7) === TODAY.slice(0, 7)).length;
  const avg = last30.length ? Math.round(last30.reduce((a, w) => a + w.duration, 0) / last30.length) : null;
  const recent = D_.workouts.slice().sort((a, b) => (a.day < b.day ? 1 : -1)).slice(0, 20);
  const action = `${cbtn('grid-outline', 'wkYear', { label: 'Year calendar' })}${cbtn('calendar-outline', 'wkMonth', { label: 'Month calendar' })}${cbtn('add', 'go', { tone: 'accent', v: '/workout-form', label: 'Log workout' })}`;
  const nxRow = (icon, bg, color, cap1, title, detail, open, btnHtml) => `<div class="nx" style="gap:12px"><button class="nxmain press" ${attr('go', open)}>${ib(icon, { size: 42, radius: 14, bg, color, iconSize: 18 })}<span class="f1 col" style="gap:2px;min-width:0"><span class="muted f6 ell" style="font-size:11.5px">${esc(cap1)}</span><span class="fd ell" style="font-size:15px">${esc(title)}</span><span class="acc f6" style="font-size:11.5px">${esc(detail)}</span></span></button>${btnHtml}</div>`;
  let top = '';
  if (!live) top = todayRt ? nxRow(trained ? 'checkmark' : 'calendar-outline', trained ? 'var(--lime)' : 'var(--soft-1)', trained ? 'var(--brand-ink)' : 'var(--accent)', trained ? T('Planned today · done') : T('Planned today'), todayRt.name, `${todayRt.items.length} ${T('exercises')} · ${setCountOf(todayRt)} ${T('sets')}`, '/routine-form?id=' + todayRt.id, `<button class="nxbtn press" ${attr('startRoutine', todayRt.id)} aria-label="${esc(T('Start'))}">${ic('play', 20, 'var(--candy-ink)')}</button>`) : plan && plan.kind === 'rest' ? `<div class="row gap12 card8 soft1" style="padding:12px;border-radius:22px">${ib('moon-outline', { size: 42, radius: 14, color: 'var(--text)', iconSize: 18 })}<div class="f1"><b class="fd" style="font-size:15px">${esc(T('Rest day'))}</b><div class="muted" style="font-size:12px">${esc(T(plan.oneOff ? 'Marked for today only.' : 'Part of your weekly plan.'))} ${esc(T('Recovery is part of training.'))}</div></div></div>` : '';
  const liveCard = live ? `<button class="card8 tap press livecard" ${attr('go', '/workout-form?session=live')}>${ib('play', { size: 42, radius: 14, bg: 'var(--g-1)', color: 'var(--pl-ink)', iconSize: 18 })}<span class="f1 col" style="gap:2px;text-align:start"><span class="muted f6" style="font-size:11.5px">${esc(T(live.status === 'paused' ? 'Workout paused' : 'Workout in progress'))}</span><b class="fd" style="font-size:15px">${esc(live.name)}</b><span class="acc f6" style="font-size:11.5px"><span data-livetimer>${fmtElapsed(liveElapsed())}</span> · ${liveDone()}/${liveTotal()} ${esc(T('sets'))}</span></span>${chev('forward', 16)}</button>` : '';
  const rrow = (r, i) => `<div class="row8 pg" style="padding:10px 10px 10px 14px;gap:10px;animation-delay:${i * 40}ms"><button class="f1 col press" style="gap:2px;min-width:0;text-align:start" ${attr('routineDetails', r.id)}><b class="fd ell" style="font-size:15px">${esc(r.name)}</b><span class="muted f5" style="font-size:12px">${r.items.length} ${esc(T(r.items.length === 1 ? 'exercise' : 'exercises'))} · ${setCountOf(r)} ${esc(T(setCountOf(r) === 1 ? 'set' : 'sets'))}</span></button><button class="cbtn press" style="width:34px;height:34px" ${attr('routineMenu', r.id)} aria-label="${esc(T('More actions'))}">${ic('ellipsis-horizontal', 17)}</button><button class="nxbtn press" style="width:42px;height:42px" ${attr('startRoutine', r.id)} aria-label="${esc(T('Start workout'))}">${ic('play', 17, 'var(--candy-ink)')}</button></div>`;
  const hrow = (w, i) => `<div class="hist pg" style="animation-delay:${Math.min(i, 8) * 30}ms"><button class="hmain press" ${attr('go', '/workout-form?id=' + w.id)}><span class="ib" style="background:var(--soft-1)">${ic('barbell-outline', 18)}</span><span class="f1 col" style="gap:1px;text-align:start;min-width:0"><b class="fd ell" style="font-size:14.5px">${esc(w.name)}</b><span class="muted f5" style="font-size:12px">${esc(fmtDay(w.day))} · ${w.duration} min · ${num(workoutVolume(w))} kg</span></span></button><button class="hmore" ${attr('wkDelete', w.id)} aria-label="${esc(T('Delete'))}">${ic('trash-outline', 17, 'var(--muted)')}</button></div>`;
  const body = loadGate('list', `${top}${liveCard}${secl('My routines', { action: 'New', act: 'go', v: '/routine-form' })}${D_.routines.length ? `<div class="col gap8" style="margin-top:4px">${D_.routines.map(rrow).join('')}</div>` : emp('Create your first routine to start training faster.', 'add', 'go', '/routine-form')}
  <div class="row gap8" style="margin-top:6px"><div class="f1">${btn('Create routine', 'go', { v: '/routine-form' })}</div><div class="f1">${btn(plan && plan.kind === 'rest' ? 'Undo rest day' : 'Rest day', 'wkRest', { kind: 'ghost' })}</div></div>
  <button class="restpill press" ${attr('openSheet', 'rest')}>${ic('timer-outline', 15)}<b class="f7" style="font-size:12.5px">${esc(T('Rest timer'))}</b><span class="muted f6" style="font-size:12.5px;font-variant-numeric:tabular-nums">${fmtRest(D_.prefs.restSeconds)}</span>${chev('forward', 13, 'var(--muted)')}</button>
  ${secl('History')}${trio([{ label: 'Sessions', value: String(last30.length) }, { label: 'This month', value: String(month) }, { label: 'Avg time', value: avg === null ? '—' : avg + 'm' }])}<div class="label" style="margin:2px 0 0">${esc(T('Recent sessions'))} · ${D_.workouts.length} ${esc(T('total'))}</div>${recent.length ? `<div>${recent.map(hrow).join('')}</div>` : emp(live ? 'Your current workout is shown above.' : 'Finished workouts will appear here.', 'time-outline')}`);
  return page({ tab: true, title: 'Train', eyebrow: `${thisWeek} ${T(thisWeek === 1 ? 'session' : 'sessions')} ${T('this week')}`, headerAction: action, body });
} };
A.wkMonth = () => { (S.ui.calSel ||= {}).workouts = TODAY; openSheet('month', { kind: 'workouts', title: 'Training calendar', selected: TODAY }); };
A.wkYear = () => openSheet('year', { kind: 'workouts', title: 'Year calendar' });
A.wkDelete = (el, id) => confirmDlg('Delete workout?', 'This cannot be undone.', 'Delete', () => { D().workouts = D().workouts.filter(w => w.id !== id); save(); rerender(); });
A.wkRest = () => { const pl = planFor(TODAY), p = D().plan; if (pl && pl.kind === 'rest') { p.rest = p.rest.filter(d => d !== TODAY); if (p.overrides[TODAY]) delete p.overrides[TODAY]; else p.overrides[TODAY] = { kind: 'none' }; } else { p.rest.push(TODAY); } save(); rerender(); };
SHEETS.routineMenu = { title: sh => sh.params.routine.name, render(sh) { const id = sh.params.routine.id; return `<div class="col gap6">${menuItem('list-outline', 'View routine details', 'rmAct', { v: 'details' })}${menuItem('play', 'Start workout', 'rmAct', { v: 'start' })}${menuItem('create-outline', 'Edit routine', 'rmAct', { v: 'edit' })}${menuItem('trash-outline', 'Delete routine', 'rmAct', { v: 'delete', kind: 'danger' })}</div>`; } };
A.routineMenu = (el, id) => openSheet('routineMenu', { routine: D().routines.find(r => r.id === id) });
A.routineDetails = (el, id) => openSheet('routineDetails', { routine: D().routines.find(r => r.id === id) });
A.rmAct = (el, v) => { const sh = topSheet(), r = sh.params.routine; closeSheet(sh.id, () => { if (v === 'details') openSheet('routineDetails', { routine: r }); if (v === 'start') startRoutine(r.id); if (v === 'edit') go('/routine-form?id=' + r.id); if (v === 'delete') confirmDlg(`Delete “${r.name}”?`, 'Completed workouts are kept.', 'Delete routine', () => { D().routines = D().routines.filter(x => x !== r); save(); rerender(); }); }); };
SHEETS.routineDetails = { title: sh => sh.params.routine.name, render(sh) { const r = sh.params.routine; return `<span class="muted f5" style="font-size:12.5px">${r.items.length} ${esc(T('exercises'))} · ${setCountOf(r)} ${esc(T('sets'))}</span>${r.items.length ? `<div class="col gap8">${r.items.map((it, i) => row8({ icon: undefined, title: `${i + 1}. ${exById(it.ex).name}`, sub: exMeta(it.ex), right: `<span class="muted f6" style="font-size:12px;white-space:nowrap">${it.sets.length} × ${it.sets[0] && it.sets[0].weight ? it.sets[0].weight + ' kg' : it.sets[0] && it.sets[0].duration ? it.sets[0].duration + ' s' : (it.sets[0] || {}).reps + ' reps'}</span>` })).join('')}</div>` : emp('This routine has no exercises yet. Add some.', 'add')}${btn('Edit routine', 'rdEdit', { kind: 'ghost' })}`; } };
A.rdEdit = () => { const sh = topSheet(), r = sh.params.routine; closeSheet(sh.id, () => go('/routine-form?id=' + r.id)); };
A.startRoutine = (el, id) => { if (D().live) return go('/workout-form?session=live'); go('/workout-form?routine=' + id); };

/* ---- rest timer sheet ---- */
SHEETS.rest = { title: 'Default rest time', init: () => ({ s: D().prefs.restSeconds }), render(sh) { const s = sh.st.s; return `<span class="text14" style="margin:0">${esc(T('Choose how long you want to rest between sets.'))}</span><div class="row wrap gap8">${[30, 45, 60, 90, 120, 180].map(v => `<button class="choice ${s === v ? 'on' : ''}" ${attr('restPick', v)}>${fmtRest(v)}</button>`).join('')}</div><div class="row jb gap12 card8" style="padding:10px 14px;border-radius:20px"><span class="f6" style="font-size:15px">${esc(T('Custom'))}</span><div class="row gap12">${cbtn('remove', 'restPick', { v: Math.max(5, s - 5), size: 38 })}<b class="fd" style="font-size:24px;min-width:64px;text-align:center;font-variant-numeric:tabular-nums">${fmtRest(s)}</b>${cbtn('add', 'restPick', { v: s + 5, size: 38 })}</div></div>${btn('Save', 'restSave')}`; } };
A.restPick = (el, v) => { topSheet().st.s = +v; refreshSheet(); };
A.restSave = () => { const sh = topSheet(); D().prefs.restSeconds = sh.st.s; save(); closeSheet(sh.id, rerender); };

/* ---- plan a day sheet [PlanDay] ---- */
SHEETS.planDay = {
  title: sh => `${T('Plan')} ${fmtDay(sh.params.day, { weekday: 'long', day: 'numeric', month: 'short' })}`, init: () => ({ scope: 'day' }),
  render(sh) {
    const day = sh.params.day, wd = fromDay(day).getDay(), wname = fmtDay(day, { weekday: 'long' }), dname = day === TODAY ? T('today') : fmtDay(day, { day: 'numeric', month: 'short' }), res = planFor(day), wk = D().plan.weekly[wd], scope = sh.st.scope;
    const status = res ? (res.kind === 'rest' ? `${T('Rest day')} · ${res.oneOff ? T('this date only') : T('every') + ' ' + wname}` : `${res.routine.name} · ${res.oneOff ? T('this date only') : T('every') + ' ' + wname}`) : T('Nothing planned');
    const opt = (icon, label, detail, selected, act, v) => `<button class="planopt press ${selected ? 'on' : ''}" ${attr(act, v)}>${ib(icon, { size: 36, bg: 'var(--soft-1)' })}<span class="f1 col" style="text-align:start"><b class="f7" style="font-size:14px">${esc(label)}</b>${detail ? `<span class="muted" style="font-size:12px">${esc(detail)}</span>` : ''}</span>${selected ? ic('checkmark-circle', 20, 'var(--accent)') : ''}</button>`;
    const routines = D().routines.map(r => scope === 'day' ? opt('barbell-outline', r.name, `${r.items.length} ${T('exercises')} · ${setCountOf(r)} ${T('sets')}`, res && res.kind === 'routine' && res.routine.id === r.id, 'planDayPick', 'r:' + r.id) : opt('barbell-outline', r.name, `${r.items.length} ${T('exercises')} · ${setCountOf(r)} ${T('sets')}`, wk === r.id, 'planWeekPick', 'r:' + r.id)).join('');
    return `<span class="muted f6" style="font-size:12.5px">${esc(status)}</span>${seg(['day', 'week'], scope, 'planScope', { labels: { day: T('This day only'), week: `${T('Every')} ${wname}` } })}<span class="muted f5" style="font-size:11.5px">${esc(scope === 'day' ? `${T('Changes')} ${dname} ${T('only. Your weekly plan stays as it is.')}` : `${T('Repeats every')} ${wname} ${T('from today on. Earlier days keep their record.')}`)}</span>${routines}${scope === 'day' ? `${opt('moon-outline', `${T('Rest on')} ${dname}`, '', res && res.kind === 'rest', 'planDayPick', 'rest')}${opt('remove-circle-outline', `${T('No plan on')} ${dname}`, '', !res, 'planDayPick', 'none')}` : `${opt('moon-outline', `${T('Rest every')} ${wname}`, '', wk === 'rest', 'planWeekPick', 'rest')}${opt('remove-circle-outline', T('No weekly plan'), '', !wk, 'planWeekPick', 'none')}`}${!D().routines.length ? emp('Create a routine to plan it on this day.', 'add', 'go', '/routine-form') : ''}`;
  },
};
A.planScope = (el, v) => { topSheet().st.scope = v; refreshSheet(); };
A.planDayPick = (el, v) => { const sh = topSheet(), day = sh.params.day, p = D().plan; p.rest = p.rest.filter(d => d !== day); if (v === 'rest') p.overrides[day] = { kind: 'rest' }; else if (v === 'none') p.overrides[day] = { kind: 'none' }; else p.overrides[day] = { kind: 'routine', routineId: v.slice(2) }; save(); closeSheet(sh.id, rerender); };
A.planWeekPick = (el, v) => { const sh = topSheet(), wd = fromDay(sh.params.day).getDay(), p = D().plan; if (v === 'none') delete p.weekly[wd]; else p.weekly[wd] = v === 'rest' ? 'rest' : v.slice(2); delete p.overrides[sh.params.day]; save(); closeSheet(sh.id, rerender); };

/* ---- exercise browser sheet [ExerciseBrowser] ---- */
SHEETS.exercises = {
  title: sh => (sh.params.replace ? 'Replace exercise' : 'Add exercise'), layout: 'tall',
  init: () => ({ q: '', muscle: 'All', eq: 'All', custom: '' }),
  render(sh) {
    const s = sh.st, results = exResults(s), sel = new Set(sh.params.selected || []);
    const filterRow = (title, list, key) => `<div class="col gap6"><span class="label" style="margin:0">${esc(T(title))}</span><div class="chiprow">${list.map(v => `<button class="hchip ${s[key] === v ? 'on' : ''}" ${attr('exFilter', key + ':' + v)}>${esc(T(cap(v)))}</button>`).join('')}</div></div>`;
    return `<div class="col gap10"><div class="searchbox">${ic('search', 17, 'var(--muted)')}<input data-bind="sheets.${S.sheets.indexOf(sh)}.st.q" data-live="exSearch" placeholder="${esc(T('Name, alternative name, or barcode')).replace('Name, alternative name, or barcode', 'Search exercises')}" value="${esc(s.q)}" autocomplete="off"/></div>${filterRow('Muscle group', MUSCLE_GROUPS, 'muscle')}${filterRow('Equipment', EQUIPMENT, 'eq')}<div data-region="exresults">${exResultsHtml(sh)}</div>
    <div class="col gap8" style="margin-top:6px">${field('Custom exercise name', 'sheets.' + S.sheets.indexOf(sh) + '.st.custom')}${btn('Create custom exercise', 'exCustom', { kind: 'ghost' })}</div></div>`;
  },
};
const exResults = s => EXERCISES.filter(e => (s.muscle === 'All' || e.cat === s.muscle) && (s.eq === 'All' || e.eq === s.eq) && (!s.q.trim() || (e.name + ' ' + e.muscle + ' ' + e.eq + ' ' + e.cat).toLowerCase().includes(s.q.trim().toLowerCase())));
function exResultsHtml(sh) {
  const s = sh.st, res = exResults(s), sel = new Set(sh.params.selected || []);
  if (!res.length) return `<div class="col ac gap8 center" style="padding:18px 0"><span class="text14" style="margin:0">${esc(T('No exercises found. Try another word or clear the filters.'))}</span>${btn('Clear filters', 'exClear', { kind: 'ghost' }).replace('width:100%', '')}</div>`;
  return `<div class="col gap6">${res.slice(0, 60).map(e => `<button class="exrow press ${sel.has(e.id) ? 'dim' : ''}" ${attr('exPick', e.id)}><span class="ib" style="width:38px;height:38px;border-radius:12px;background:var(--soft-1)">${ic(e.metric === 'duration' ? 'timer-outline' : 'barbell-outline', 18)}</span><span class="f1 col" style="text-align:start;min-width:0"><b class="f7 ell" style="font-size:14.5px">${esc(e.name)}</b><span class="muted ell" style="font-size:12px">${esc(exMeta(e.id))}</span></span>${sel.has(e.id) ? ic('checkmark-circle', 20, 'var(--accent)') : plusDot(26)}</button>`).join('')}${res.length > 60 ? `<span class="muted center" style="font-size:12px">${esc(T('Showing the first 60 matches. Refine your search for more.'))}</span>` : ''}</div>`;
}
REGIONS.exresults = () => exResultsHtml(topSheet());
A.exSearch = () => refresh('exresults');
A.exFilter = (el, v) => { const [k, ...rest] = v.split(':'); topSheet().st[k] = rest.join(':'); refreshSheet(); };
A.exClear = () => { Object.assign(topSheet().st, { q: '', muscle: 'All', eq: 'All' }); refreshSheet(); };
A.exPick = (el, id) => { const sh = topSheet(); sh.params.onPick(exById(id)); closeSheet(sh.id); };
A.exCustom = () => { const sh = topSheet(), n = sh.st.custom.trim(); if (!n) return toast('Enter a name for the exercise'); const e = { id: uid('cx'), name: n, cat: 'custom', eq: 'body weight', muscle: 'custom', group: 'custom', metric: 'weight_reps', steps: [], label: 'Custom', custom: true }; EXERCISES.push(e); sh.params.onPick(e); closeSheet(sh.id); };

/* ---- /workout-form : active workout / manual log / edit ---- */
let wfDraft = null, wfKey = '';
function wfLoad(params) {
  const key = JSON.stringify(params); if (wfKey === key && wfDraft) return wfDraft; wfKey = key;
  if (params.session === 'live' && D().live) wfDraft = D().live;
  else if (params.routine) { const r = D().routines.find(x => x.id === params.routine) || D().routines[0]; D().live = wfDraft = { id: uid('lv'), name: r ? r.name : 'Workout', day: TODAY, start: new Date().toTimeString().slice(0, 5), items: r ? r.items.map(i => ({ id: uid('wi'), ex: i.ex, sets: i.sets.map(s => ({ ...s, done: false })) })) : [], status: 'running', elapsed: 0, startedAt: Date.now(), notes: '', restEnds: null, live: true }; }
  else if (params.id) { const w = D().workouts.find(x => x.id === params.id); wfDraft = w ? { ...w, live: false, edit: true } : null; }
  if (!wfDraft) wfDraft = { id: uid('w'), name: 'Workout', day: TODAY, start: new Date().toTimeString().slice(0, 5), duration: '', items: [], completed: true, notes: '', live: false };
  Object.assign(S.ui, { wfname: wfDraft.name, wfdate: wfDraft.day, wftime: wfDraft.start, wfdur: String(wfDraft.duration || ''), wfnotes: wfDraft.notes || '' });
  return wfDraft;
}
const liveElapsed = () => { const l = D().live; if (!l) return 0; return Math.floor(l.elapsed + (l.status === 'running' ? (Date.now() - l.startedAt) / 1000 : 0)); };
const liveDone = () => (D().live ? D().live.items.reduce((a, i) => a + i.sets.filter(s => s.done).length, 0) : 0);
const liveTotal = () => (D().live ? D().live.items.reduce((a, i) => a + i.sets.length, 0) : 0);
const wTotals = w => { const done = w.items.reduce((a, i) => a + i.sets.filter(s => s.done !== false && (w.live ? s.done : true)).length, 0), tot = w.items.reduce((a, i) => a + i.sets.length, 0), vol = w.items.reduce((a, i) => a + i.sets.reduce((b, s) => b + ((w.live ? s.done : true) ? (+s.reps || 0) * (+s.weight || 0) : 0), 0), 0); return { done, tot, vol, ex: w.items.length }; };
SCREENS['workout-form'] = { render(params) {
  const w = wfLoad(params), live = !!w.live, T3 = wTotals(w), active = live ? w.items.findIndex(i => i.sets.some(s => !s.done)) : -1;
  const title = live ? '' : w.edit ? 'Edit workout' : 'Log workout';
  const headerContent = live ? `<div class="bigtimer" data-livetimer>${fmtElapsed(liveElapsed())}</div>` : null;
  const headerAction = live ? `<button class="finishbtn press" ${attr('wfFinish')} aria-label="${esc(T('Finish workout'))}">${esc(T('Finish'))}</button>` : '';
  const blocks = w.items.map((it, i) => {
    const ex = exById(it.ex), metric = ex.metric, doneN = it.sets.filter(s => s.done).length, finished = it.sets.length && doneN === it.sets.length, upcoming = live && active >= 0 && i > active;
    const head = `<div class="row" style="gap:10px;align-items:flex-start;margin-bottom:8px"><div class="f1" style="min-width:0"><div class="fd" style="font-size:26px;line-height:28px;letter-spacing:-.8px">${esc(ex.name)}</div><div class="row jb" style="margin-top:5px"><span class="muted f7 upper ell" style="font-size:10.5px;letter-spacing:.8px">${esc(ex.custom ? T('Custom') : cap(ex.muscle || ex.group))}</span><span class="muted f7" style="font-size:10.5px;letter-spacing:.8px">${doneN} / ${it.sets.length}</span></div></div>${cbtn('ellipsis-horizontal', 'wfExMenu', { v: i, size: 34, label: 'Options' })}</div>`;
    const cap2 = (t, wd) => `<span class="setcap" style="${wd ? `width:${wd}px` : 'flex:1'}">${t}</span>`;
    const hdr = it.sets.length ? `<div class="setrow hdr"><span class="setcap" style="width:48px">SET</span>${live ? cap2('PREV') : '<span style="flex:1"></span>'}${metric === 'weight_reps' ? cap2('KG', 62) : ''}${cap2(metric === 'duration' ? 'SEC' : 'REPS', 62)}${live ? '<span style="width:40px"></span>' : ''}</div>` : `<span class="muted f5" style="font-size:12.5px;padding:6px 0">${esc(T('No sets. Add a set or remove this exercise.'))}</span>`;
    const setRows = it.sets.map((s, j) => setRowHtml(i, j, s, metric, live, ex, it, w)).join('');
    return `<div class="exb pg" style="margin-top:14px;opacity:${live && (finished || upcoming) ? 0.55 : 1}">${head}${hdr}${setRows}<button class="addset press" ${attr('wfAddSet', i)}>${ic('add', 16, 'var(--accent)')}<span>${esc(T('Add set'))}</span></button></div>`;
  }).join('');
  const detailsOpen = uiState('wf', {}).details;
  const footer = `<div style="flex:1">${btn('+ Exercise', 'wfAddEx', { kind: 'ghost' })}</div><div style="flex:1.3">${btn(live ? '✓  Complete' : 'Save workout', 'wfFinish')}</div>`;
  const body = `<div class="wprog"><i style="width:${T3.tot ? T3.done / T3.tot * 100 : 0}%"></i></div>
  ${live ? `<div class="row jc gap10"><span class="f7 upper ell" style="font-size:10.5px;letter-spacing:.8px;color:${w.status === 'paused' ? 'var(--accent)' : 'var(--muted)'}">${w.status === 'paused' ? T('Paused') + ' · ' : ''}${esc(w.name)}</span><button class="pausebtn press ${w.status === 'paused' ? 'on' : ''}" ${attr('wfPause')}>${ic(w.status === 'paused' ? 'play' : 'pause', 12, w.status === 'paused' ? 'var(--pl-ink)' : 'var(--text)')}<b class="f7" style="font-size:11.5px">${esc(T(w.status === 'paused' ? 'Resume' : 'Pause'))}</b></button></div>` : ''}
  ${trio([{ label: 'Sets', value: `${T3.done}/${T3.tot}` }, { label: 'Volume', value: `${num(T3.vol)} kg` }, { label: 'Exercises', value: String(T3.ex) }])}
  ${blocks}${!w.items.length ? emp('Add your first exercise', 'add', 'wfAddEx') : ''}
  <button class="link" style="display:flex;align-items:center;justify-content:center;gap:4px;margin-top:8px" ${attr('wfDetails')}>${ic(detailsOpen ? 'chevron-up' : 'create-outline', 14, 'var(--accent)')}<span>${esc(T(detailsOpen ? 'Hide session details' : 'Session name, notes & details'))}</span></button>
  ${detailsOpen ? fcard(`${field('Workout name', 'ui.wfname', { cls: '' })}${live ? `<span class="text14" style="margin:0">${esc(T('Started'))} ${w.day} ${esc(T('at'))} ${w.start}. ${esc(T('The timer saves active time automatically.'))}</span>` : `${field('Date', 'ui.wfdate', { type: 'date' })}${field('Start time (HH:MM local)', 'ui.wftime', { ph: '18:30' })}${field('Duration (minutes, optional)', 'ui.wfdur', { mode: 'numeric' })}`}${field('Notes', 'ui.wfnotes', { multiline: true })}`) : ''}
  ${!live ? btn('Discard changes', 'wfDiscard', { kind: 'ghost' }) : ''}
  ${live && w.restEnds ? `<div class="resttimer ${w.restEnds - Date.now() <= 0 ? 'done' : ''}" data-resttimer>${ic(w.restEnds - Date.now() <= 0 ? 'notifications' : 'timer-outline', 18, w.restEnds - Date.now() <= 0 ? 'var(--brand-ink)' : '#fff')}<b class="f1 fd" style="font-size:18px" data-restlabel>${restLabel(w)}</b><button ${attr('wfRestAdj', -15)}>−15</button><button ${attr('wfRestAdj', 15)}>+15</button><button class="skip" ${attr('wfRestSkip')}>${esc(T(w.restEnds - Date.now() <= 0 ? 'Dismiss' : 'Skip'))}</button></div>` : ''}`;
  return page({ title, headerContent, headerAction, back: !live || true, body, footer, backAct: 'wfBack' });
} };
function restLabel(w) { const s = Math.ceil((w.restEnds - Date.now()) / 1000); return s <= 0 ? T('Rest over') : `${T('Rest')} ${fmtRest(s)}`; }
function setRowHtml(i, j, s, metric, live, ex, it, w) {
  const prevSet = D().workouts.slice().reverse().map(x => x.items.find(y => y.ex === it.ex)).filter(Boolean).pop(), pv = prevSet && prevSet.sets[j] ? (metric === 'duration' ? `${prevSet.sets[j].duration} s` : metric === 'reps' ? `${prevSet.sets[j].reps} reps` : `${prevSet.sets[j].weight} × ${prevSet.sets[j].reps}`) : '—';
  const cell = (k, dec) => `<input class="setcell ${s.done ? 'done' : ''}" data-bind="ui.wf.${i}.${j}.${k}" data-set="${i}.${j}.${k}" inputmode="${dec ? 'decimal' : 'numeric'}" maxlength="${dec ? 6 : 5}" placeholder="–" value="${esc(s[k])}" aria-label="${esc(ex.name)} set ${j + 1}"/>`;
  return `<div class="setrow"><span class="setnum">${live ? `<b class="fd" style="font-size:16px;color:${s.done ? 'var(--text)' : 'var(--muted)'}">${j + 1}</b>` : `<b class="fd muted" style="font-size:16px">${j + 1}</b>`}<button class="setrm" ${attr('wfRmSet', `${i}.${j}`)} aria-label="${esc(T('Remove set'))}">${ic('remove', 14, 'var(--muted)')}</button></span>${live ? `<span class="setprev">${esc(pv)}</span>` : '<span style="flex:1"></span>'}${metric === 'weight_reps' ? cell('weight', true) : ''}${metric === 'duration' ? cell('duration') : cell('reps')}${live ? `<button class="setcheck ${s.done ? 'on' : ''}" ${attr('wfToggle', `${i}.${j}`)} role="checkbox" aria-checked="${!!s.done}">${s.done ? ic('checkmark', 20, 'var(--pl-ink)') : ''}</button>` : ''}</div>`;
}
const wfd = () => wfDraft;
A.wfBack = () => { const w = wfd(); if (w && w.live) return back(); if (w && !w.edit && w.items.length) return confirmDlg('Discard workout changes?', 'This workout has not been saved.', 'Discard changes', () => { wfDraft = null; back(); }); wfDraft = null; back(); };
A.wfDiscard = () => A.wfBack();
A.wfDetails = () => { uiState('wf', {}).details = !uiState('wf', {}).details; rerender(); };
A.wfAddSet = (el, i) => { const it = wfd().items[+i], last = it.sets[it.sets.length - 1] || {}; it.sets.push({ reps: last.reps || '', weight: last.weight || '', duration: last.duration || '', done: false }); persistLive(); rerender(); };
A.wfRmSet = (el, v) => { const [i, j] = v.split('.').map(Number); wfd().items[i].sets.splice(j, 1); persistLive(); rerender(); };
A.wfToggle = (el, v) => { const [i, j] = v.split('.').map(Number), w = wfd(), s = w.items[i].sets[j]; s.done = !s.done; if (s.done && w.live) w.restEnds = Date.now() + D().prefs.restSeconds * 1000; persistLive(); rerender(); };
A.wfPause = () => { const l = wfd(); if (l.status === 'running') { l.elapsed += (Date.now() - l.startedAt) / 1000; l.status = 'paused'; } else { l.startedAt = Date.now(); l.status = 'running'; } persistLive(); rerender(); };
A.wfRestAdj = (el, v) => { const w = wfd(); w.restEnds = Math.max(Date.now() + 1000, w.restEnds + +v * 1000); rerender(); };
A.wfRestSkip = () => { wfd().restEnds = null; rerender(); };
A.wfAddEx = () => openSheet('exercises', { selected: wfd().items.map(i => i.ex), onPick: e => { wfd().items.push({ id: uid('wi'), ex: e.id, sets: [{ reps: '', weight: '', duration: '', done: false }] }); persistLive(); rerender(); } });
SHEETS.wfExMenu = { title: sh => exById(wfd().items[sh.params.i].ex).name, render(sh) { const i = sh.params.i, n = wfd().items.length; return `<div class="col gap6">${menuItem('arrow-up', 'Move up', 'wfMove', { v: -1, disabled: i <= 0 })}${menuItem('arrow-down', 'Move down', 'wfMove', { v: 1, disabled: i >= n - 1 })}${menuItem('swap-horizontal', 'Replace exercise', 'wfReplace')}${menuItem('trash-outline', 'Remove exercise', 'wfRemoveEx', { kind: 'danger' })}</div>`; } };
A.wfExMenu = (el, i) => openSheet('wfExMenu', { i: +i });
A.wfMove = (el, v) => { const sh = topSheet(), items = wfd().items, i = sh.params.i, j = i + +v; if (j < 0 || j >= items.length) return; [items[i], items[j]] = [items[j], items[i]]; sh.params.i = j; refreshSheet(); rerender(); };
A.wfReplace = () => { const sh = topSheet(), i = sh.params.i; closeSheet(sh.id, () => openSheet('exercises', { replace: true, selected: [], onPick: e => { wfd().items[i].ex = e.id; persistLive(); rerender(); } })); };
A.wfRemoveEx = () => { const sh = topSheet(), i = sh.params.i; closeSheet(sh.id, () => { wfd().items.splice(i, 1); persistLive(); rerender(); }); };
function persistLive() { save(); }
SHEETS.finish = {
  title: () => (wfd().live ? 'Finish workout?' : 'Save workout'),
  render() { const w = wfd(), t = wTotals(w), left = t.tot - t.done; return `${trio([{ label: 'Sets', value: `${t.done}/${t.tot}` }, { label: 'Volume', value: `${num(t.vol)} kg` }, { label: 'Exercises', value: String(t.ex) }])}${w.live ? `<div class="row gap6"><span class="text14" style="margin:0">${esc(T('Active time'))}</span><b class="fd" style="font-size:18px" data-livetimer>${fmtElapsed(liveElapsed())}</b></div>` : ''}<span class="text14" style="margin:0">${esc(T('Only completed sets count toward workout statistics and records.'))}${w.live && left > 0 ? ` ${left} ${esc(T(left === 1 ? 'set is not checked yet.' : 'sets are not checked yet.'))}` : ''}</span>${btn(w.live ? 'Finish workout' : 'Save workout', 'wfSave')}${w.live ? btn('Save and Exit', 'wfSaveExit', { kind: 'ghost' }) + btn('Discard workout', 'wfDiscardLive', { kind: 'danger' }) : ''}${btn('Keep training', 'closeSheet', { kind: 'ghost' })}`; },
};
A.wfFinish = () => openSheet('finish');
A.wfSave = () => {
  const w = wfd(), sh = topSheet(), live = w.live, dur = live ? Math.max(1, Math.round(liveElapsed() / 60)) : +ui_wf('wfdur') || +w.duration || 45;
  const rec = { id: w.edit ? w.id : uid('w'), day: live ? TODAY : (S.ui.wfdate || w.day), name: S.ui.wfname || w.name, start: w.start, duration: dur, items: w.items.map(i => ({ ...i, sets: i.sets.map(s => ({ ...s, done: live ? s.done : true })) })), completed: true, notes: S.ui.wfnotes || w.notes || '' };
  if (live) rec.items.forEach(i => { i.sets = i.sets.filter(s => s.done); }); rec.items = rec.items.filter(i => i.sets.length);
  const ix = D().workouts.findIndex(x => x.id === rec.id); if (ix >= 0) D().workouts[ix] = rec; else D().workouts.push(rec);
  D().live = null; wfDraft = null; wfKey = ''; S.ui.wfname = null; save();
  closeSheet(sh.id, () => { back(); toast('Workout saved'); if (!S.pro && S.dev.ad) showAd(); });
};
const ui_wf = k => S.ui[k];
A.wfSaveExit = () => { const sh = topSheet(); closeSheet(sh.id, () => { back(); toast('Workout kept as in progress'); }); };
A.wfDiscardLive = () => { const sh = topSheet(); confirmDlg('Discard workout?', 'This session will not be saved.', 'Discard workout', () => { D().live = null; wfDraft = null; wfKey = ''; save(); closeSheet(sh.id, () => back()); }); };

/* ---- /routine-form ---- */
let rfDraft = null, rfKey = '';
function rfLoad(params) {
  const key = JSON.stringify(params); if (rfKey === key && rfDraft) return rfDraft; rfKey = key;
  const r = params.id ? D().routines.find(x => x.id === params.id) : null;
  rfDraft = r ? { id: r.id, name: r.name, items: JSON.parse(JSON.stringify(r.items)), edit: true } : { id: uid('r'), name: '', items: [], edit: false }; return rfDraft;
}
SCREENS['routine-form'] = { render(params) {
  const r = rfLoad(params);
  const blocks = r.items.map((it, i) => { const ex = exById(it.ex), metric = ex.metric; return `<div class="exb pg" style="margin-top:12px"><div class="row" style="gap:10px;align-items:flex-start;margin-bottom:8px"><div class="f1"><div class="fd" style="font-size:22px;line-height:25px;letter-spacing:-.6px">${esc(ex.name)}</div><span class="muted f7 upper" style="font-size:10.5px;letter-spacing:.8px">${esc(cap(ex.muscle || ex.group))}</span></div>${cbtn('ellipsis-horizontal', 'rfExMenu', { v: i, size: 34, label: 'Options' })}</div>${it.sets.length ? `<div class="setrow hdr"><span class="setcap" style="width:48px">SET</span><span style="flex:1"></span>${metric === 'weight_reps' ? '<span class="setcap" style="width:62px">KG</span>' : ''}<span class="setcap" style="width:62px">${metric === 'duration' ? 'SEC' : 'REPS'}</span></div>` : `<span class="muted f5" style="font-size:12.5px">${esc(T('No sets planned. Add one below.'))}</span>`}${it.sets.map((s, j) => `<div class="setrow"><span class="setnum"><b class="fd muted" style="font-size:16px">${j + 1}</b><button class="setrm" ${attr('rfRmSet', `${i}.${j}`)}>${ic('remove', 14, 'var(--muted)')}</button></span><span style="flex:1"></span>${metric === 'weight_reps' ? `<input class="setcell" data-bind="ui.rf.${i}.${j}.weight" inputmode="decimal" placeholder="–" value="${esc(s.weight)}"/>` : ''}<input class="setcell" data-bind="ui.rf.${i}.${j}.${metric === 'duration' ? 'duration' : 'reps'}" inputmode="numeric" placeholder="–" value="${esc(metric === 'duration' ? s.duration : s.reps)}"/></div>`).join('')}<button class="addset press" ${attr('rfAddSet', i)}>${ic('add', 16, 'var(--accent)')}<span>${esc(T('Add set'))}</span></button></div>`; }).join('');
  const body = `<div class="col gap8"><h2 class="fd" style="margin:0;font-size:22px">${esc(T('Build your routine'))}</h2><span class="text14" style="margin:0">${esc(T(r.name.trim() || r.items.length ? 'Routine changes never alter workouts you already completed.' : 'Give your routine a name.'))}</span></div>${fcard(`<div class="field"><span class="label">ROUTINE NAME</span><input class="in" data-bind="ui.rfname" value="${esc(S.ui.rfname ?? r.name)}" placeholder="e.g. Push Day" autocomplete="off"/></div>`)}${blocks}${emp('Add exercise', 'add', 'rfAddEx')}${r.edit ? btn('Delete routine', 'rfDelete', { kind: 'danger' }) : ''}`;
  return page({ title: r.edit ? 'Edit routine' : 'New routine', body, footer: `<div style="flex:1">${btn('Cancel', 'rfCancel', { kind: 'ghost' })}</div><div style="flex:1.3">${btn('Save routine', 'rfSave')}</div>`, backAct: 'rfCancel' });
} };
A.rfCancel = () => { rfDraft = null; rfKey = ''; S.ui.rfname = null; back(); };
A.rfAddSet = (el, i) => { const it = rfDraft.items[+i], l = it.sets[it.sets.length - 1] || {}; it.sets.push({ reps: l.reps || '', weight: l.weight || '', duration: l.duration || '' }); rerender(); };
A.rfRmSet = (el, v) => { const [i, j] = v.split('.').map(Number); rfDraft.items[i].sets.splice(j, 1); rerender(); };
A.rfAddEx = () => openSheet('exercises', { selected: rfDraft.items.map(i => i.ex), onPick: e => { rfDraft.items.push({ id: uid('ri'), ex: e.id, sets: [{ reps: '10', weight: '', duration: '' }] }); rerender(); } });
SHEETS.rfExMenu = { title: sh => exById(rfDraft.items[sh.params.i].ex).name, render(sh) { const i = sh.params.i; return `<div class="col gap6">${menuItem('arrow-up', 'Move up', 'rfMove', { v: -1, disabled: i <= 0 })}${menuItem('arrow-down', 'Move down', 'rfMove', { v: 1, disabled: i >= rfDraft.items.length - 1 })}${menuItem('swap-horizontal', 'Replace exercise', 'rfReplace')}${menuItem('trash-outline', 'Remove exercise', 'rfRemoveEx', { kind: 'danger' })}</div>`; } };
A.rfExMenu = (el, i) => openSheet('rfExMenu', { i: +i });
A.rfMove = (el, v) => { const sh = topSheet(), a = rfDraft.items, i = sh.params.i, j = i + +v; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; sh.params.i = j; refreshSheet(); rerender(); };
A.rfReplace = () => { const sh = topSheet(), i = sh.params.i; closeSheet(sh.id, () => openSheet('exercises', { replace: true, selected: [], onPick: e => { rfDraft.items[i].ex = e.id; rerender(); } })); };
A.rfRemoveEx = () => { const sh = topSheet(), i = sh.params.i; closeSheet(sh.id, () => { rfDraft.items.splice(i, 1); rerender(); }); };
A.rfSave = () => {
  const name = (S.ui.rfname ?? rfDraft.name).trim(); if (!name) return toast('Give your routine a name.');
  if (!rfDraft.edit && !limitGate('routines')) return;
  const rec = { id: rfDraft.id, name, items: rfDraft.items }, i = D().routines.findIndex(x => x.id === rec.id); if (i >= 0) D().routines[i] = rec; else D().routines.push(rec);
  rfDraft = null; rfKey = ''; S.ui.rfname = null; save(); toast('Routine saved'); back();
};
A.rfDelete = () => confirmDlg(`Delete “${rfDraft.name}”?`, 'Completed workouts are kept.', 'Delete routine', () => { D().routines = D().routines.filter(r => r.id !== rfDraft.id); rfDraft = null; rfKey = ''; save(); back(); });
const resetDrafts = () => { wfDraft = null; wfKey = ''; rfDraft = null; rfKey = ''; S.ui.wfname = null; S.ui.rfname = null; };
