/* ==========================================================================
   7b. SCREEN RENDERING - Home, Habits (+ habit editor / menu / manage / history),
       shared month & year calendar sheets
   Routes: /home /habits /habit-form /habit-history
   ========================================================================== */
/* ---- shared domain helpers ---- */
const D = () => S.data;
const habitAmount = (h, day) => { const v = (D().done[day] || {})[h.id]; return v === true ? (h.type === 'quantity' ? h.target : 1) : (v || 0); };
const habitDone = (h, day) => (h.type === 'quantity' ? habitAmount(h, day) >= h.target : !!(D().done[day] || {})[h.id]);
const habitRatio = (h, day) => (h.type === 'quantity' ? clamp(habitAmount(h, day) / h.target, 0, 1) : habitDone(h, day) ? 1 : 0);
const dueHabits = day => D().habits.filter(h => habitDue(h, day));
const habitStreak = h => { let n = 0; for (let k = TODAY, guard = 0; guard < 400; k = addDays(k, -1), guard++) { if (!habitDue(h, k)) continue; if (habitDone(h, k)) n++; else if (k !== TODAY) break; } return n; };
const dayHabitPct = day => { const due = dueHabits(day); return due.length ? due.reduce((a, h) => a + habitRatio(h, day), 0) / due.length : null; };
const hmin = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
const dispTime = t => { if (!t) return ''; return new Date(2000, 0, 1, ...t.split(':').map(Number)).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit', hour12: false }).replace('24:', '00:'); };
const freqLabel = h => (h.freq === 'daily' ? T('Daily') : h.freq === 'weekdays' ? T('Weekdays') : h.freq === 'quota3' ? '3× ' + T('a week') : h.freq === 'quota' ? `${h.weekly}× ${T('a week')}` : h.days.map(d => fmtDay(addDays(sundayStart(TODAY), d), { weekday: 'short' })).join(', '));
const amtLabel = (h, day) => `${+(habitAmount(h, day).toFixed(2))} / ${h.target} ${h.unit}`.trim();
const gcolors = group => {
  const light = S.mode === 'light', lotus = S.style === 'lotus';
  if (lotus) { if (group === 'Body') return { solid: 'var(--blue)', ink: 'var(--accent-ink)', soft: 'var(--pale-blue)', softInk: 'var(--accent)' }; if (group === 'Mind') return { solid: 'var(--lime)', ink: 'var(--accent-ink)', soft: 'var(--soft-lime)', softInk: 'var(--accent)' }; return { solid: 'var(--g-1)', ink: 'var(--pl-ink)', soft: 'var(--soft-1)', softInk: 'var(--accent)' }; }
  if (group === 'Body') return { solid: 'var(--blue)', ink: 'var(--brand-ink)', soft: light ? '#EAF3FF' : 'rgba(185,138,240,0.12)', softInk: light ? '#5E7FAE' : 'rgba(185,138,240,0.78)' };
  if (group === 'Mind') return { solid: 'var(--lime)', ink: 'var(--brand-ink)', soft: light ? '#F4FBD2' : 'rgba(226,110,229,0.10)', softInk: light ? '#7C8A2E' : 'rgba(226,110,229,0.72)' };
  return { solid: light ? 'var(--brand-violet)' : 'var(--brand-mist)', ink: light ? '#FFFFFF' : 'var(--brand-ink)', soft: light ? '#E7ECF8' : 'rgba(238,246,255,0.08)', softInk: light ? '#55618A' : 'rgba(238,246,255,0.66)' };
};
const glyph = (icon, size, color, filled) => (HABIT_ICONS[icon] ? ic(HABIT_ICONS[icon][filled ? 0 : 1], size, color) : `<span style="font-size:${size * 0.95}px;color:${color}">${esc(icon || '•')}</span>`);
const sumNut = list => list.reduce((a, e) => { const n = entryNutrients(e); return { kcal: a.kcal + n.kcal, p: a.p + n.p, c: a.c + n.c, f: a.f + n.f }; }, { kcal: 0, p: 0, c: 0, f: 0 });
const foodsOn = day => D().foodLog[day] || [];
const workoutOn = day => D().workouts.find(w => w.day === day && w.completed);
const routineName = id => (D().routines.find(r => r.id === id) || {}).name;
function planFor(day) {
  const ov = D().plan.overrides[day]; if (D().plan.rest.includes(day)) return { kind: 'rest', oneOff: true };
  if (ov) return ov.kind === 'routine' ? { kind: 'routine', routine: D().routines.find(r => r.id === ov.routineId), oneOff: true } : ov.kind === 'rest' ? { kind: 'rest', oneOff: true } : null;
  const w = D().plan.weekly[fromDay(day).getDay()]; if (!w) return null; if (w === 'rest') return { kind: 'rest' };
  const r = D().routines.find(x => x.id === w); return r ? { kind: 'routine', routine: r } : null;
}
const mealForHour = h => (h < 11 ? 'breakfast' : h < 15 ? 'lunch' : h < 20 ? 'dinner' : 'snacks');
const loadGate = (kind, inner) => (S.dev.load === 'loading' ? skeleton(kind) : S.dev.load === 'error' ? loadError('Could not load your data.') : inner);

/* ---- /home ---- */
SCREENS.home = { tab: 'home', render() {
  const st = uiState('home', () => ({ day: TODAY, week: sundayStart(TODAY) }));
  const p = D().profile || { name: 'Friend' }, first = (p.name || 'friend').trim().split(/\s+/)[0], initial = (p.name || 'C')[0].toUpperCase();
  const min = addDays(TODAY, -30), canBack = addDays(st.week, -1) >= min, canFwd = st.week < sundayStart(TODAY);
  const days = daysBetween(st.week, addDays(st.week, 6)).map(k => ({ key: k, number: String(fromDay(k).getDate()), label: fmtDay(k, { weekday: 'short' }), disabled: k > TODAY || k < min, today: k === TODAY }));
  const weekLabel = st.week === sundayStart(TODAY) ? T('This week') : `${fmtDay(st.week, { day: 'numeric', month: 'short' })} – ${fmtDay(addDays(st.week, 6), { day: 'numeric', month: 'short' })}`;
  const arrow = (dir, dis) => `<button class="cbtn press" style="width:34px;height:34px;${dis ? 'opacity:.35;pointer-events:none' : ''}" ${attr('homeWeek', dir)} aria-label="${esc(T(dir < 0 ? 'Previous week' : 'Next week'))}">${chev(dir < 0 ? 'back' : 'forward', 16)}</button>`;
  const day = st.day, due = dueHabits(day), hd = due.filter(h => habitDone(h, day)).length, nut = sumNut(foodsOn(day)), tgt = D().target, w = workoutOn(day), hasRoutine = D().routines.length > 0;
  const ring = [nut.kcal && tgt.kcal ? nut.kcal / tgt.kcal : (foodsOn(day).length ? 0 : null), due.length ? hd / due.length : null, w ? 1 : hasRoutine ? 0 : null];
  const act = ring.filter(v => v !== null), pct = act.length ? Math.round(act.reduce((a, v) => a + Math.min(1, v), 0) / act.length * 100) : null;
  const streak = Math.max(0, ...D().habits.filter(h => h.freq !== 'quota').map(habitStreak));
  const legend = (icon, color, bg, label, value) => `<div class="row gap8"><span class="lgico" style="background:${bg || 'var(--lgi)'}">${ic(icon, 13, color)}</span><span class="f1 muted ell f6" style="font-size:12px">${esc(T(label))}</span><span class="ell f7" style="max-width:62%;font-size:12.5px">${esc(value)}</span></div>`;
  const voltLight = S.mode === 'light' && S.style === 'volt';
  const todo = due.filter(h => !habitDone(h, day)).sort((a, b) => (a.time || '99:99').localeCompare(b.time || '99:99')), next = day === TODAY ? todo[0] : null;
  const nextMeal = mealForHour(new Date().getHours()), nextKcal = sumNut(foodsOn(day).filter(e => e.meal === nextMeal)).kcal;
  const plan = planFor(day), routine = (plan && plan.kind === 'routine' ? plan.routine : null) || (plan && plan.kind === 'rest' ? null : D().routines[0]);
  const live = D().live;
  const upNext = (o) => `<div class="nx"><button class="nxmain press" ${attr(o.open, o.ov)}>${ib(o.icon, { size: 42, radius: 14, bg: o.done ? (S.mode === 'light' ? 'var(--pale-blue)' : 'var(--soft-1)') : o.emphasis ? 'var(--g-1)' : 'var(--soft-1)', color: o.done ? (S.mode === 'light' ? 'var(--text)' : 'var(--blue)') : o.emphasis ? 'var(--pl-ink)' : 'var(--accent)', iconSize: 18 })}<span class="f1 col" style="gap:2px;min-width:0"><span class="muted f6 ell" style="font-size:11.5px">${esc(o.caption)}</span><span class="fd ell" style="font-size:15px">${esc(o.title)}</span>${o.detail ? `<span class="acc f6 ell" style="font-size:11.5px">${esc(o.detail)}</span>` : ''}</span></button>${o.btn ? `<button class="nxbtn press" ${attr(o.btn.act, o.btn.v)} aria-label="${esc(o.btn.label)}">${ic(o.btn.icon, 20, 'var(--candy-ink)')}</button>` : o.link ? `<button class="acc f7" style="padding:6px 8px;font-size:12.5px" ${attr(o.open, o.ov)}>${esc(T(o.link))}</button>` : chev('forward', 16, 'var(--text)')}</div>`;
  let nx = '';
  if (live) nx += upNext({ icon: 'play', caption: T('Workout in progress'), title: live.name, detail: `${live.items.reduce((a, i) => a + i.sets.filter(s => s.done).length, 0)}/${live.items.reduce((a, i) => a + i.sets.length, 0)} ${T('sets')}`, open: 'go', ov: '/workout-form?session=live', btn: { icon: 'play', act: 'go', v: '/workout-form?session=live', label: T('Resume workout') } });
  if (day === TODAY) nx += !D().habits.length ? upNext({ icon: 'add', caption: T('Get started'), title: T('Add your first habit'), open: 'go', ov: '/habits?new=1', emphasis: true }) : next ? upNext({ icon: next.type === 'quantity' ? 'water-outline' : 'checkmark-circle-outline', caption: `${T('Up next')}${next.time ? ' · ' + dispTime(next.time) : ''}`, title: next.name, detail: next.type === 'quantity' ? amtLabel(next, day) : '', open: 'go', ov: '/habits', btn: { icon: next.type === 'quantity' ? 'add' : 'checkmark', act: 'homeAdvance', v: next.id, label: next.name } }) : due.length ? upNext({ icon: 'checkmark', caption: T('Habits'), title: T('All done today. Nice.'), open: 'go', ov: '/progress', done: true, link: 'See progress' }) : '';
  const lotusFlower = S.style === 'lotus' && S.mode === 'light' ? `<svg class="lotusflower" width="150" height="92" viewBox="-130 -130 260 160" style="right:-34px;bottom:-26px">${lotusPetals('var(--brand-violet)', 0.06, 0.18)}</svg>` : '';
  const body = `<div class="top8"><span class="logo40">${cubyMark(40, true, 'brand')}</span><div class="f1" style="min-width:0"><div class="fd ell" style="font-size:19px;letter-spacing:-.4px">${esc(T('Hi'))} ${esc(first)}</div><div class="muted f5 ell" style="font-size:12.5px">${esc(T("Here's your day so far"))}</div></div><button class="avatar38 press" ${attr('go', '/profile')} aria-label="${esc(T('Profile'))}">${esc(initial)}</button></div>
  <div class="row jc gap14">${arrow(-1, !canBack)}<span class="f7 center" style="min-width:112px;font-size:13.5px">${esc(weekLabel)}</span>${arrow(1, !canFwd)}</div>
  <div class="pg" key="${st.week}">${dayPills(days, st.day, 'homeDay')}</div>
  ${loadGate('home', `<div class="pg">${card(`<div class="row jb gap8"><span class="fd" style="font-size:15.5px">${esc(T('Daily progress'))}</span>${chip8('flame-outline', `${streak} ${T('day streak')}`)}</div><div class="row gap16" style="margin-top:14px">${sqRings(ring.map(v => v || 0), 124)}<div class="f1" style="min-width:0">${heroNumber(pct === null ? '—' : String(pct), pct === null ? '' : '%', 38, 'var(--accent)')}<div class="col gap8" style="margin-top:10px">${legend('restaurant-outline', 'var(--q-1)', '', 'Calories', tgt.kcal ? `${num(nut.kcal)} / ${num(tgt.kcal)}` : T('Not set'))}${legend('checkmark-circle-outline', 'var(--q-2)', '', 'Habits', due.length ? `${hd} / ${due.length}` : T('None due'))}${legend('barbell-outline', voltLight ? 'var(--chip-fg)' : 'var(--q-3)', voltLight ? 'var(--soft-lime)' : '', 'Workout', w ? T('Done') : hasRoutine ? (day === TODAY ? T('To do') : T('Rest')) : T('Not planned'))}</div></div></div>`)}</div>`)}
  <div class="row gap8">${[['restaurant-outline', 'Nutrition', '/nutrition'], ['barbell-outline', 'Train', '/workouts'], ['checkmark-circle-outline', 'Habits', '/habits'], ['bar-chart-outline', 'Progress', '/progress']].map(([i, t, path]) => `<button class="orbbtn press" ${attr('go', path)}><span class="orb">${ic(i, 22, 'var(--orb-icon)')}</span><span class="f7 ell" style="font-size:11.5px">${esc(T(t))}</span></button>`).join('')}</div>
  ${S.dev.load === 'ready' ? `<div class="col gap12 pg">${nx}<div class="row gap10">
    <button class="card8 soft1 raised tap press duo" ${attr('homeWorkout')} aria-label="${esc(T('Open workouts'))}">${ib('barbell-outline', { size: 36, iconSize: 18 })}<span class="duoplay">${ic(w ? 'checkmark' : 'play', 15, 'var(--candy-ink)')}</span><span class="duotxt"><b class="fd ell" style="font-size:16px">${esc(w ? w.name : routine ? routine.name : T('Workout'))}</b><span class="muted f5" style="font-size:12px">${esc(w ? `${T('Done')} · ${w.duration} min` : routine ? `${plan && plan.kind === 'routine' ? T('Planned') + ' · ' : ''}${routine.items.length} ${T('exercises')}` : plan && plan.kind === 'rest' ? T('Rest day') : T('Create your first routine'))}</span></span></button>
    <button class="card8 soft2 raised tap press duo" ${attr('homeFood', nextMeal)} style="overflow:hidden;${S.style === 'lotus' ? (S.mode === 'light' ? 'background-image:linear-gradient(160deg,#FBE4FB,#F3E9FE)' : 'background-image:linear-gradient(160deg,rgba(226,110,229,.16),rgba(126,48,225,.10))') : ''}">${lotusFlower}${ib('restaurant-outline', { size: 36, iconSize: 18 })}<span class="duotxt"><b class="fd ell" style="font-size:16px">${esc(T(MEAL_LABEL[nextMeal]))}</b><span class="muted f5 ell" style="font-size:12px">${nextKcal ? `${num(nextKcal)} kcal ${T('logged')}` : esc(T('Not logged yet'))}</span><span class="addmeal">${ic('add', 14, 'var(--candy-ink)')}<span>${esc(T('Add meal'))}</span></span></span></button></div></div>` : ''}
  <div class="row gap8" style="margin-top:4px">${[['scale-outline', 'Weight', '/weight'], ['sparkles-outline', 'Motivation', '/motivation']].map(([i, t, path]) => `<button class="morelink press" ${attr('go', path)}>${ic(i, 15, 'var(--accent)')}<span class="f7 ell" style="font-size:11.5px">${esc(T(t))}</span></button>`).join('')}</div><div style="height:8px"></div>`;
  return page({ tab: true, header: '', body });
} };
function lotusPetals(color, fo, so) { return [-78, -52, -26, 0, 26, 52, 78].map(a => `<path d="M0 0C22-34 22-82 0-118C-22-82-22-34 0 0Z" transform="rotate(${a})" fill="${color}" fill-opacity="${fo}" stroke="${color}" stroke-opacity="${so}" stroke-width="2"/>`).join('') + `<path d="M-92 4C-60 22 60 22 92 4" fill="none" stroke="${color}" stroke-opacity="${so}" stroke-width="2"/><circle cx="0" cy="-6" r="7" fill="${color}" fill-opacity="${so}"/>`; }
A.homeWeek = (el, v) => { const st = uiState('home'); const nw = addDays(st.week, 7 * +v); if (+v < 0 && addDays(nw, 6) < addDays(TODAY, -30)) return; if (+v > 0 && nw > sundayStart(TODAY)) return; st.week = nw; st.day = nw === sundayStart(TODAY) ? TODAY : clamp2(nw, addDays(TODAY, -30), TODAY); rerender(); };
const clamp2 = (k, a, b) => (k < a ? a : k > b ? b : k);
A.homeDay = (el, v) => { uiState('home').day = v; rerender(); };
A.homeAdvance = (el, id) => { const h = D().habits.find(x => x.id === id); if (!h) return; setHabitAmount(h, uiState('home').day, h.type === 'quantity' ? habitAmount(h, uiState('home').day) + h.increment : true); rerender(); };
A.homeWorkout = () => { const st = uiState('home'), w = workoutOn(st.day), plan = planFor(st.day); if (D().live) return go('/workout-form?session=live'); if (w) return go('/workout-form?id=' + w.id); const r = plan && plan.kind === 'routine' ? plan.routine : D().routines[0]; r ? go('/workout-form?routine=' + r.id) : go('/workouts'); };
A.homeFood = (el, meal) => openSheet('food', { meal, day: uiState('home').day });
function setHabitAmount(h, day, value) {
  const d = (D().done[day] ||= {});
  if (h.type === 'quantity') { value = Math.max(0, Math.round(value * 10000) / 10000); if (value) d[h.id] = value; else delete d[h.id]; } else if (value) d[h.id] = true; else delete d[h.id];
  save();
}

/* ---- /habits ---- */
const hstate = () => uiState('habits', () => ({ day: TODAY }));
SCREENS.habits = { tab: 'habits', render(params) {
  const st = hstate(); if (params.new && !st.handledNew) { st.handledNew = true; setTimeout(() => A.newHabit(null, 'time'), 30); } if (!params.new) st.handledNew = false;
  const day = st.day, habits = D().habits.filter(h => !h.archived), due = dueHabits(day).sort((a, b) => hmin(a.time || '99:99') - hmin(b.time || '99:99'));
  const dayLabel = fmtDay(day).toUpperCase(), done = due.filter(h => habitDone(h, day)).length;
  const timed = due.filter(h => h.time), any = due.filter(h => !h.time);
  const calBtns = `${cbtn('grid-outline', 'habYear', { label: 'Year calendar' })}${cbtn('calendar-outline', 'habMonth', { label: 'Month calendar' })}`;
  const header = `<div class="top"><span class="eyebrow">${esc(day === TODAY ? `${T('TODAY')} · ${dayLabel}` : dayLabel)}</span><div class="acts">${calBtns}${cbtn('add', 'newHabit', { tone: 'accent', v: 'time', label: 'New habit' })}</div></div><div class="row jb" style="align-items:flex-end;gap:12px"><h1 class="ptitle">${esc(T('Habits'))}<b>.</b></h1>${habits.length ? `<button class="row gap4" style="align-items:baseline;padding-bottom:8px" ${attr('openSheet', 'manage')} aria-label="${esc(T('Manage habits'))}"><span class="fd" style="font-size:22px">${done}/${due.length}</span><span class="muted f6" style="font-size:12.5px">${esc(T('done · Manage'))}</span>${chev('forward', 13, 'var(--muted)')}</button>` : ''}</div>`;
  const rows = (list, withTime) => list.map((h, i) => habitRow(h, day, withTime, i, list)).join('');
  let content;
  if (S.dev.load !== 'ready') content = loadGate('habits', '');
  else if (!habits.length) content = `<div class="col gap10" style="margin-top:6px"><div class="col ac gap8" style="padding:10px 0"><span style="width:72px;height:72px;border-radius:22px;overflow:hidden;margin-bottom:6px;display:block">${cubyMark(72, true, 'brand')}</span><div class="fd center" style="font-size:21px">${esc(T('Start with one small habit'))}</div><div class="muted f5 center" style="font-size:13.5px;line-height:19px;max-width:290px">${esc(T('Pick one below, or make your own. You can change it anytime.'))}</div></div>${STARTER_HABITS.map(s => { const c = gcolors(s.group); return `<button class="starter press" ${attr('starterHabit', s.name)}><span class="ib" style="width:38px;height:38px;border-radius:12px;background:${c.soft}">${glyph(s.icon, 18, c.softInk)}</span><span class="f1 f7" style="font-size:14.5px">${esc(T(s.name))}</span>${ic('add', 20)}</button>`; }).join('')}<button class="createown press" ${attr('newHabit', 'time')}>${ic('add', 20, 'var(--bg)')}<span class="f7" style="font-size:15.5px">${esc(T('Create my own'))}</span></button></div>`;
  else content = `${due.length ? `<div class="segbar">${due.map(h => `<i><b style="width:${habitRatio(h, day) * 100}%"></b></i>`).join('')}</div>` : ''}${day !== TODAY ? `<div class="muted f5" style="font-size:12.5px">${esc(T(day < TODAY ? 'Looking back at' : 'Planning ahead for'))} <b class="f7" style="color:var(--text)">${esc(dayLabel)}</b>. <button class="acc f7" ${attr('habToday')}>${esc(T('Back to today'))}</button></div>` : ''}
    ${secl('Schedule', { right: `<div class="row gap10"><span class="muted f6" style="font-size:12px">${timed.length} ${esc(T('planned'))}</span>${cbtn('add', 'newHabit', { tone: 'accent', size: 30, v: 'time', label: 'New habit at a time' })}</div>` })}
    ${timed.length ? `<div class="timeline">${rows(timed, true)}</div>` : emp('Give a habit a time to see it on your schedule.', 'time-outline', 'newHabit', 'time')}
    ${secl('Anytime', { right: `<div class="row gap10"><span class="muted f6" style="font-size:12px">${esc(T('whenever suits you'))}</span>${cbtn('add', 'newHabit', { tone: 'accent', size: 30, v: 'anytime', label: 'New anytime habit' })}</div>` })}
    ${any.length ? rows(any, false) : emp('Add something to do anytime, like water', 'add', 'newHabit', 'anytime')}
    ${!due.length ? `<div class="muted f5" style="font-size:12.5px">${esc(T('No habits are scheduled on this day. Manage shows every habit.'))}</div>` : ''}
    ${day !== TODAY ? `<div style="padding:12px;border-radius:14px;background:${S.mode === 'light' ? 'var(--soft-1)' : 'var(--card-2)'}" class="muted f5"><span style="font-size:12.5px">${esc(T(day < TODAY ? 'Viewing a past day. Measured habits can still be adjusted; yes/no habits can only be changed today.' : 'Planning view. Habits can be completed on the day itself.'))}</span></div>` : ''}
    <div class="row gap6 muted">${ic('information-circle-outline', 14)}<span class="f1 f5" style="font-size:11.5px">${esc(T('Tap the circle to complete or add progress. Tap ⋯ to edit, correct or manage a habit.'))}</span></div>`;
  return page({ tab: true, header, body: content });
} };
function habitRow(h, day, withTime, index, list) {
  const c = gcolors(h.group), done = habitDone(h, day), ratio = habitRatio(h, day), q = h.type === 'quantity', canAct = q ? day <= TODAY && !done : day === TODAY;
  const nowMin = new Date().getHours() * 60 + new Date().getMinutes();
  const left = h.time && day === TODAY && h.duration ? Math.max(0, hmin(h.time) + h.duration - nowMin) : null, active = left !== null && nowMin >= hmin(h.time) && left > 0;
  const capH = h.duration ? Math.min(108, 52 + Math.round(Math.min(h.duration, 90) / 90 * 48)) : 52;
  const sub = h.time ? (active ? `${left} min left` : `${dispTime(h.time)}${h.duration ? ` · ${h.duration} min` : ''}`) : freqLabel(h);
  const st = habitStreak(h);
  const RING = 34, R = 15.5, CIRC = 2 * Math.PI * R;
  const prev = list[index - 1];
  const nowMarker = withTiming(h, prev, day);
  return `${nowMarker}<div class="hrow pg" style="animation-delay:${Math.min(index, 8) * 40}ms">${withTime ? `<span class="htime">${esc(dispTime(h.time))}</span>` : ''}<span class="capsule" style="height:${capH}px;background:${done ? c.solid : c.soft};${active && !done ? `border:2px solid ${c.solid}` : ''}">${glyph(h.icon, 20, done ? c.ink : c.softInk, done)}</span><button class="hinfo" ${attr('habMenu', h.id)} aria-label="${esc(h.name)}"><span class="muted f5 ell" style="font-size:11.5px">${esc(sub)}${!h.time && st > 0 ? ` · ${st} ${esc(T('day streak'))}` : ''}</span><span class="fd" style="font-size:15px;line-height:19px">${esc(h.name)}</span>${q ? `<span class="f7" style="font-size:11.5px;color:${done ? 'var(--text)' : 'var(--muted)'}">${esc(amtLabel(h, day))}</span>` : ''}</button><button class="pcheck" style="opacity:${canAct || done ? 1 : 0.4}" ${canAct ? attr('habPrimary', h.id) : 'disabled'} aria-label="${esc(h.name)}"><svg width="${RING}" height="${RING}" style="position:absolute;inset:0"><circle cx="17" cy="17" r="${R}" stroke="var(--border-strong)" stroke-width="2" fill="none"/>${q ? `<circle cx="17" cy="17" r="${R}" stroke="${c.solid}" stroke-width="3" fill="none" stroke-linecap="round" stroke-dasharray="${CIRC} ${CIRC}" stroke-dashoffset="${CIRC * (1 - ratio)}" transform="rotate(-90 17 17)" style="transition:stroke-dashoffset .3s"/>` : ''}</svg><span class="pcfill" style="background:${done ? c.solid : 'transparent'};transform:scale(${done ? 1 : 0.92})">${done ? ic('checkmark', 17, c.ink) : q ? ic('add', 17, 'var(--accent)') : ''}</span></button><button class="hmore" ${attr('habMenu', h.id)} aria-label="${esc(T('More actions'))}">${ic('ellipsis-horizontal', 18, 'var(--muted)')}</button></div>`;
}
function withTiming(h, prev, day) { if (day !== TODAY || !h.time) return ''; const now = new Date().getHours() * 60 + new Date().getMinutes(); const t = hmin(h.time), pt = prev && prev.time ? hmin(prev.time) : -1; return now >= pt + (prev ? 1 : 0) && now < t && (!prev || now >= pt) && (prev ? now >= pt : true) ? `<div class="nowmark" aria-label="Now"><span>${esc(T('Now'))}</span><i></i></div>` : ''; }
A.habToday = () => { hstate().day = TODAY; rerender(); };
A.habPrimary = (el, id) => { const h = D().habits.find(x => x.id === id), day = hstate().day; if (!h) return; if (h.type === 'quantity') setHabitAmount(h, day, habitAmount(h, day) + h.increment); else setHabitAmount(h, day, !habitDone(h, day)); rerender(); };
A.starterHabit = (el, name) => { const s = STARTER_HABITS.find(x => x.name === name); if (!limitGate('habits')) return; D().habits.push({ id: uid('h'), name: s.name, group: s.group, icon: s.icon, type: 'check', target: 1, increment: 1, unit: '', archived: false, remind: false, days: [0, 1, 2, 3, 4, 5, 6], freq: 'daily', weekly: 7, duration: null, time: s.time, created: TODAY }); save(); rerender(); };
function limitGate(kind) {
  const count = kind === 'habits' ? D().habits.filter(h => !h.archived).length : D().routines.length, lim = kind === 'habits' ? FREE_HABIT_LIMIT : FREE_ROUTINE_LIMIT;
  if (S.pro || count < lim) return true;
  S.dialog = { title: 'Free plan limit reached', body: kind === 'habits' ? `You can track up to ${lim} habits on Cubyfit Free.` : `You can create up to ${lim} gym routines on Cubyfit Free.`, buttons: [{ text: 'Not now' }, { text: 'See Cubyfit Pro', fn: () => go('/paywall') }] }; renderOverlay(); return false;
}
A.newHabit = (el, mode) => { if (!limitGate('habits')) return; openSheet('habit', { habit: null, mode: mode || 'time' }); };

/* ---- habit editor sheet [HabitEditor] ---- */
const DAY_LETTER = ['S', 'M', 'T', 'W', 'T', 'F', 'S'], DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];
SHEETS.habit = {
  title: sh => (sh.params.habit ? 'Edit habit' : 'New habit'), layout: 'fixed',
  init: p => { const h = p.habit; return h ? { name: h.name, group: h.group, icon: h.icon, preset: h.freq === 'custom' || h.freq === 'quota' ? 'custom' : h.freq, days: [...h.days], quota: h.weekly || 3, customKind: h.freq === 'quota' ? 'quota' : 'days', mode: h.time ? 'time' : 'anytime', time: h.time || '09:00', remind: h.remind, measured: h.type === 'quantity', target: String(h.target), unit: h.unit, step: String(h.increment), archived: h.archived, id: h.id } : { name: '', group: 'Body', icon: 'bolt', preset: 'daily', days: [0, 1, 2, 3, 4, 5, 6], quota: 3, customKind: 'days', mode: p.mode === 'anytime' ? 'anytime' : 'time', time: '09:00', remind: false, measured: false, target: '', unit: '', step: '1', archived: false }; },
  render(sh) {
    const s = sh.st, g = gcolors(s.group), chip = (on, act, v, t) => `<button class="hchip ${on ? 'on' : ''}" ${attr(act, v)}>${esc(T(t))}</button>`;
    const swrow = (t, sub, on, act) => `<div class="row gap12" style="min-height:48px"><div class="f1"><div class="f6" style="font-size:15px">${esc(T(t))}</div><div class="muted" style="font-size:12px">${esc(T(sub))}</div></div>${toggle(on, act)}</div>`;
    return `<div class="col gap12" style="padding-bottom:16px"><span class="label" style="margin:0">${esc(T('PREVIEW'))}</span><div class="hrow" style="padding:6px 0"><span class="capsule" style="height:52px;background:${g.soft}">${glyph(s.icon, 20, g.softInk)}</span><div class="f1 col"><span class="muted f5" style="font-size:11.5px">${esc(s.mode === 'time' ? dispTime(s.time) : T(s.preset === 'daily' ? 'Daily' : s.preset === 'weekdays' ? 'Weekdays' : 'Custom'))}</span><span class="fd" style="font-size:15px">${esc(s.name || T('Give your habit a name'))}</span></div></div>
    <span class="label" style="margin:0">${esc(T('NAME'))}</span><input class="in" data-bind="sheets.${S.sheets.indexOf(sh)}.st.name" data-live="habitPreview" placeholder="${esc(T('Give your habit a name'))}" value="${esc(s.name)}" autocomplete="off"/>
    <div class="col gap6">${HABIT_GROUPS.map(gr => `<button class="grp press ${s.group === gr.id ? 'on' : ''}" ${attr('hGroup', gr.id)}><span class="ib" style="background:${gcolors(gr.id).soft}">${glyph(gr.icon, 17, gcolors(gr.id).softInk)}</span><span class="f1 col"><b class="f7" style="font-size:14px">${esc(T(gr.id))}</b><span class="muted" style="font-size:12px">${esc(T(gr.sub))}</span></span>${s.group === gr.id ? ic('checkmark-circle', 20, 'var(--accent)') : ''}</button>`).join('')}</div>
    ${!s.name ? `<div class="row wrap gap6">${(HABIT_GROUPS.find(x => x.id === s.group) || HABIT_GROUPS[0]).sugg.map(x => `<button class="hchip" ${attr('hSugg', x)}>${esc(T(x))}</button>`).join('')}</div>` : ''}
    <span class="label" style="margin:0">${esc(T('ICON'))}</span><div class="row gap6">${Object.keys(HABIT_ICONS).map(id => `<button class="iconpick ${s.icon === id ? 'on' : ''}" ${attr('hIcon', id)} aria-label="${id}">${glyph(id, 17, s.icon === id ? 'var(--bg)' : 'var(--text)', s.icon === id)}</button>`).join('')}</div>
    <span class="label" style="margin:0">${esc(T('WHEN'))}</span><div class="row wrap gap8">${[['daily', 'Daily'], ['weekdays', 'Weekdays'], ['quota3', '3× a week'], ['custom', s.customKind === 'quota' ? `${s.quota}× a week` : 'Pick days']].map(([v, t]) => chip(s.preset === v, 'hPreset', v, t)).join('')}</div>
    ${s.preset === 'custom' ? `<div class="row gap6">${DAY_ORDER.map(d => `<button class="iconpick ${s.days.includes(d) ? 'on' : ''}" ${attr('hDay', d)} style="font-weight:700;font-size:13px;border:1px solid var(--border-strong)">${DAY_LETTER[d]}</button>`).join('')}</div>` : ''}
    <div style="align-self:flex-start;min-width:210px">${seg(['time', 'anytime'], s.mode, 'hMode', { labels: { time: 'At a time', anytime: 'Anytime' } })}</div>
    ${s.mode === 'time' ? `<div class="row jb gap12"><span class="f6" style="font-size:15px">${esc(T('Time'))}</span><label class="timepill">${ic('time-outline', 18)}<input type="time" data-bind="sheets.${S.sheets.indexOf(sh)}.st.time" value="${esc(s.time)}"/></label></div>${swrow('Remind me', 'A notification at this time. Off unless you turn it on.', s.remind, 'hRemind')}` : ''}
    ${swrow('Track an amount', 'For example 20 min or 2 L. Minutes also set the schedule length.', s.measured, 'hMeasured')}
    ${s.measured ? `<div class="row gap8">${[['Daily target', 'target', 'decimal'], ['Unit', 'unit', 'text'], ['Per tap', 'step', 'decimal']].map(([l, k, m]) => `<div class="f1 col gap4"><span class="label" style="margin:0">${esc(T(l)).toUpperCase()}</span><input class="in" style="min-height:46px;border-radius:16px;border-width:1px;padding:0 14px;font-size:15px" data-bind="sheets.${S.sheets.indexOf(sh)}.st.${k}" inputmode="${m}" value="${esc(s[k])}" placeholder="${k === 'unit' ? 'min' : ''}"/></div>`).join('')}</div>` : ''}
    ${sh.params.habit ? `<div class="row gap8" style="margin-top:6px"><button class="hchip f1" style="justify-content:center" ${attr('hArchive')}>${esc(T(s.archived ? 'Restore habit' : 'Archive habit'))}</button><button class="hchip f1 dng" style="justify-content:center;border-color:var(--danger)" ${attr('hDelete')}>${esc(T('Delete habit'))}</button></div>` : ''}</div>`;
  },
  footer: sh => `<button class="savebtn press" ${attr('hSave')}>${esc(sh.params.habit ? T('Save changes') : sh.st.name.trim() ? `${T('Create')} “${sh.st.name.trim()}”` : T('Create habit'))}</button>`,
};
const hs = () => topSheet().st;
A.hGroup = (el, v) => { hs().group = v; if (!HABIT_ICONS[hs().icon] || !hs().iconTouched) hs().icon = HABIT_GROUPS.find(g => g.id === v).icon; refreshSheet(); };
A.hSugg = (el, v) => { hs().name = v; refreshSheet(); };
A.hIcon = (el, v) => { hs().icon = v; hs().iconTouched = true; refreshSheet(); };
A.hPreset = (el, v) => { const s = hs(); s.preset = v; if (v === 'custom') s.customKind = s.customKind || 'days'; refreshSheet(); };
A.hDay = (el, v) => { const s = hs(), d = +v; s.days = s.days.includes(d) ? s.days.filter(x => x !== d) : [...s.days, d]; refreshSheet(); };
A.hMode = (el, v) => { hs().mode = v; refreshSheet(); };
A.hRemind = () => { hs().remind = !hs().remind; refreshSheet(); };
A.hMeasured = () => { const s = hs(); s.measured = !s.measured; if (s.measured && !s.target) { s.target = '2'; s.unit = s.unit || 'L'; s.step = '0.25'; } refreshSheet(); };
A.hArchive = () => { hs().archived = !hs().archived; refreshSheet(); toast(hs().archived ? 'Will be archived on save' : 'Will be restored on save'); };
A.hDelete = () => { const sh = topSheet(); confirmDlg(`Delete “${sh.st.name}”?`, 'This removes the habit. Days already in History keep their results.', 'Delete habit', () => { D().habits = D().habits.filter(h => h.id !== sh.st.id); save(); closeSheet(sh.id, rerender); }); };
A.hSave = () => {
  const sh = topSheet(), s = sh.st; if (!s.name.trim()) { toast('Give your habit a name'); return; }
  const freq = s.preset === 'custom' ? (s.customKind === 'quota' ? 'quota' : 'custom') : s.preset, days = s.preset === 'daily' ? [0, 1, 2, 3, 4, 5, 6] : s.preset === 'weekdays' ? [1, 2, 3, 4, 5] : s.preset === 'quota3' ? [0, 1, 2, 3, 4, 5, 6] : s.days;
  const h = { id: s.id || uid('h'), name: s.name.trim(), group: s.group, icon: s.icon, type: s.measured ? 'quantity' : 'check', target: s.measured ? +s.target || 1 : 1, increment: s.measured ? +s.step || 1 : 1, unit: s.measured ? s.unit : '', archived: s.archived, remind: s.mode === 'time' && s.remind, days, freq: freq === 'custom' && s.days.length === 7 ? 'daily' : freq, weekly: s.preset === 'quota3' ? 3 : s.quota, duration: s.measured && /^min/i.test(s.unit) ? +s.target : (sh.params.habit || {}).duration || null, time: s.mode === 'time' ? s.time : null, created: sh.params.habit ? sh.params.habit.created : TODAY };
  if (sh.params.habit) Object.assign(sh.params.habit, h); else D().habits.push(h);
  save(); closeSheet(sh.id, rerender); toast(sh.params.habit ? 'Habit saved' : 'Habit created');
};

/* ---- habit action menu / manage / history ---- */
SHEETS.habitMenu = {
  title: sh => sh.params.habit.name,
  render(sh) {
    const h = sh.params.habit, day = hstate().day, q = h.type === 'quantity', can = day <= TODAY && !h.archived && habitDue(h, day), done = habitDone(h, day), amt = habitAmount(h, day);
    return `<div class="col gap6">${q ? `<div class="fd" style="font-size:18px">${esc(amtLabel(h, day))}</div>${miniBar(amt / h.target, 'var(--pg-bar)', 'var(--q-track)')}${can ? `<div class="row gap6"><div class="f1">${menuItem('remove', `Remove ${h.increment} ${h.unit}`, 'hmAdd', { v: -1, disabled: !amt })}</div><div class="f1">${menuItem('add', `Add ${h.increment} ${h.unit}`, 'hmAdd', { v: 1, kind: 'ok' })}</div></div>${field('Set total', 'sheets.' + S.sheets.indexOf(sh) + '.st.total', { mode: 'decimal' })}${btn('Save total', 'hmTotal', { kind: 'ghost' })}${menuItem('refresh', 'Reset day', 'hmReset')}` : ''}` : day === TODAY && can ? menuItem(done ? 'arrow-undo' : 'checkmark', done ? 'Mark as not done' : 'Mark as done', 'hmToggle', { kind: 'ok' }) : ''}${menuItem('create-outline', 'Edit habit', 'hmEdit', { kind: 'ed' })}${menuItem('time-outline', 'History', 'hmHistory')}<div class="row gap6"><div class="f1">${menuItem('arrow-up', 'Move up', 'hmMove', { v: -1 })}</div><div class="f1">${menuItem('arrow-down', 'Move down', 'hmMove', { v: 1 })}</div></div>${menuItem('trash-outline', 'Delete habit', 'hmDelete', { kind: 'danger' })}</div>`;
  },
  init: p => ({ total: String(habitAmount(p.habit, hstate().day)) }),
};
A.habMenu = (el, id) => { const h = D().habits.find(x => x.id === id); openSheet('habitMenu', { habit: h }); };
const hm = () => topSheet().params.habit;
A.hmAdd = (el, v) => { const h = hm(), day = hstate().day; setHabitAmount(h, day, habitAmount(h, day) + h.increment * +v); topSheet().st.total = String(habitAmount(h, day)); refreshSheet(); rerender(); };
A.hmTotal = () => { const sh = topSheet(); setHabitAmount(sh.params.habit, hstate().day, +sh.st.total || 0); closeSheet(sh.id, rerender); };
A.hmReset = () => { const sh = topSheet(), h = sh.params.habit; confirmDlg('Reset this day’s progress?', 'This removes the measured progress for this day.', 'Reset', () => { setHabitAmount(h, hstate().day, 0); closeSheet(sh.id, rerender); }); };
A.hmToggle = () => { const sh = topSheet(), h = sh.params.habit; closeSheet(sh.id, () => { setHabitAmount(h, hstate().day, !habitDone(h, hstate().day)); rerender(); }); };
A.hmEdit = () => { const sh = topSheet(), h = sh.params.habit; closeSheet(sh.id, () => openSheet('habit', { habit: h, mode: 'time' })); };
A.hmHistory = () => { const sh = topSheet(), h = sh.params.habit; closeSheet(sh.id, () => go('/habit-history?id=' + h.id)); };
A.hmMove = (el, v) => { const h = hm(), list = D().habits, i = list.indexOf(h), j = i + +v; if (j < 0 || j >= list.length) return; [list[i], list[j]] = [list[j], list[i]]; save(); rerender(); };
A.hmDelete = () => { const sh = topSheet(), h = sh.params.habit; confirmDlg(`Delete “${h.name}”?`, 'This removes the habit. Days already in History keep their results.', 'Delete habit', () => { D().habits = D().habits.filter(x => x !== h); save(); closeSheet(sh.id, rerender); }); };
SHEETS.manage = { title: 'Manage habits', render() { const hs2 = D().habits; return `<div class="col gap6">${hs2.length ? hs2.map(h => { const c = gcolors(h.group); return `<button class="mrow press" style="${h.archived ? 'opacity:.6' : ''}" ${attr('manageEdit', h.id)}><span class="ib" style="width:36px;height:36px;background:${c.soft}">${glyph(h.icon, 17, c.softInk)}</span><span class="f1 col" style="min-width:0"><b class="f7" style="font-size:14.5px">${esc(h.name)}</b><span class="muted" style="font-size:12px">${esc(T(h.group))} · ${esc(freqLabel(h))} · ${h.time ? dispTime(h.time) : T('Anytime')}${h.archived ? ' · ' + T('Archived') : ''}</span></span>${chev('forward', 16, 'var(--muted)')}</button>`; }).join('') : `<span class="muted">${esc(T('No habits yet.'))}</span>`}</div>`; } };
A.manageEdit = (el, id) => { const sh = topSheet(), h = D().habits.find(x => x.id === id); closeSheet(sh.id, () => openSheet('habit', { habit: h, mode: 'time' })); };
SCREENS['habit-form'] = { redirect: p => (p.id ? '/habits?edit=' + p.id : '/habits?new=1'), render() { return ''; } };
SCREENS['habit-history'] = { render(params) {
  const h = D().habits.find(x => x.id === params.id) || D().habits[0]; if (!h) return page({ title: 'History', body: emp('No habits yet.', 'time-outline') });
  const c = gcolors(h.group), days = daysBetween(addDays(TODAY, -83), TODAY), done = days.filter(d => habitDue(h, d) && habitDone(h, d)).length, due = days.filter(d => habitDue(h, d)).length;
  const cells = days.map(d => { const ok = habitDue(h, d) && habitDone(h, d), miss = habitDue(h, d) && !ok; return `<i class="hcell ${ok ? 'ok' : miss ? 'miss' : ''}" title="${d}"></i>`; }).join('');
  const rows = days.slice().reverse().filter(d => habitDue(h, d)).slice(0, 20).map(d => row8({ icon: habitDone(h, d) ? 'checkmark' : 'close', iconBg: habitDone(h, d) ? c.solid : 'var(--soft-1)', iconColor: habitDone(h, d) ? c.ink : 'var(--muted)', title: fmtDay(d, { weekday: 'long', day: 'numeric', month: 'short' }), sub: h.type === 'quantity' ? amtLabel(h, d) : T(habitDone(h, d) ? 'Completed' : 'Missed') })).join('');
  return page({ title: h.name, body: `${trio([{ label: 'Streak', value: String(habitStreak(h)), unit: 'd' }, { label: 'Done', value: `${done}/${due}` }, { label: 'Rate', value: due ? Math.round(done / due * 100) : 0, unit: '%' }])}${secl('Last 12 weeks')}${card(`<div class="hgrid">${cells}</div>`)}${secl('Recent days')}<div class="col gap8">${rows}</div>` });
} };

/* ---- shared month / year calendar sheets [MonthCalendarSheet / YearCalendarSheet] ---- */
SHEETS.month = {
  title: sh => sh.params.title, layout: 'fixed',
  init: p => ({ month: (p.selected || TODAY).slice(0, 7), locked: false }),
  render(sh) {
    const { kind } = sh.params, st = sh.st, m = st.month, first = fromDay(m + '-01'), pad = first.getDay(), dim = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
    const cur = TODAY.slice(0, 7), prevM = shiftMonth(cur, -1), freeOK = mm => S.pro || mm >= prevM, locked = !freeOK(m);
    const sel = (S.ui.calSel && S.ui.calSel[kind]) || TODAY;
    const title = new Intl.DateTimeFormat(locale(), { month: 'long', year: 'numeric' }).format(fromDay(m + '-15'));
    const cells = [];
    for (let i = 0; i < pad; i++) cells.push('<i></i>');
    for (let d = 1; d <= dim; d++) { const k = `${m}-${pad2(d)}`; cells.push(calCell(kind, k, sel)); }
    const wd = Array.from({ length: 7 }, (_, i) => `<span>${fmtDay(addDays(sundayStart(TODAY), i), { weekday: 'narrow' })}</span>`).join('');
    const legend = kind === 'workouts' ? `<div class="row gap10 muted" style="font-size:11px"><span class="row gap4"><i class="lg done"></i>${esc(T('Done'))}</span><span class="row gap4">${ic('barbell', 11)}${esc(T('Planned'))}</span><span class="row gap4">${ic('moon', 11)}${esc(T('Rest'))}</span></div>` : `<div class="row gap6 muted" style="font-size:11px">${esc(T('Less'))}${['var(--lv-1)', 'var(--lv-2)', 'var(--lv-3)'].map(c => `<i class="lg" style="background:${c}"></i>`).join('')}${esc(T('More'))}</div>`;
    return `<div class="col gap12" style="padding:0 20px 24px;overflow:auto"><div class="row jb"><button class="cbtn press" style="width:34px;height:34px" ${attr('calNav', -1)}>${chev('back', 16)}${freeOK(shiftMonth(m, -1)) ? '' : ic('lock-closed', 10, 'var(--muted)')}</button><span class="f7" style="font-size:15px">${esc(title)}</span><button class="cbtn press" style="width:34px;height:34px;${m >= cur ? 'opacity:.35;pointer-events:none' : ''}" ${attr('calNav', 1)}>${chev('forward', 16)}</button></div>
    ${locked ? `<div class="card8 col gap8" style="background:var(--soft-1)"><b class="fd" style="font-size:16px">${esc(T('Look back further'))}</b><span class="text14" style="margin:0">${esc(T('Cubyfit Pro unlocks the yearly heatmap and every month you have recorded.'))}</span><div class="row gap8">${btn('See Cubyfit Pro', 'calUpgrade')}${btn('Not now', 'calBack', { kind: 'ghost' })}</div></div>` : `<div class="calgrid"><div class="calwd">${wd}</div><div class="calbody">${cells.join('')}</div></div>`}
    <div class="row jb">${legend}${(m !== cur || sel !== TODAY) && !locked ? `<button class="acc f7" style="font-size:12px" ${attr('calToday')}>${esc(T('Today'))}</button>` : ''}</div>${locked ? '' : calDetails(kind, sel)}</div>`;
  },
};
const shiftMonth = (m, n) => { const d = new Date(+m.slice(0, 4), +m.slice(5, 7) - 1 + n, 15); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`; };
function calCell(kind, k, sel) {
  const future = k > TODAY; let inner = '', cls = '', style = '';
  if (kind === 'habits') { const pct = k <= TODAY ? dayHabitPct(k) : null; if (pct !== null) { cls = 'has'; style = `--p:${pct}`; inner = `<svg class="cring" viewBox="0 0 36 36"><circle cx="18" cy="18" r="15" fill="none" stroke="var(--q-track)" stroke-width="3"/><circle cx="18" cy="18" r="15" fill="none" stroke="var(--pg-bar)" stroke-width="3" stroke-linecap="round" stroke-dasharray="${94.2 * pct} 94.2" transform="rotate(-90 18 18)"/></svg>`; } }
  if (kind === 'workouts') { const w = workoutOn(k), pl = k >= TODAY ? planFor(k) : null; if (w) cls = 'wdone'; else if (pl && pl.kind === 'routine') inner = `<span class="mk">${ic('barbell', 10)}</span>`; else if (pl && pl.kind === 'rest') inner = `<span class="mk">${ic('moon', 10)}</span>`; }
  if (kind === 'nutrition') { const e = foodsOn(k); if (e.length) { const r = Math.min(1.2, sumNut(e).kcal / D().target.kcal); cls = 'has'; inner = `<svg class="cring" viewBox="0 0 36 36"><circle cx="18" cy="18" r="15" fill="none" stroke="var(--q-track)" stroke-width="3"/><circle cx="18" cy="18" r="15" fill="none" stroke="var(--q-1)" stroke-width="3" stroke-linecap="round" stroke-dasharray="${94.2 * Math.min(1, r)} 94.2" transform="rotate(-90 18 18)"/></svg>`; } }
  return `<button class="calcell ${cls} ${k === sel ? 'sel' : ''} ${k === TODAY ? 'today' : ''}" ${future && kind !== 'workouts' ? 'disabled' : ''} ${attr('calPick', k)}>${inner}<b>${+k.slice(8)}</b></button>`;
}
function calDetails(kind, sel) {
  const lab = fmtDay(sel, { weekday: 'long', day: 'numeric', month: 'long' });
  if (kind === 'habits') { const due = dueHabits(sel); return `<div class="col gap8"><b class="fd" style="font-size:16px">${esc(lab)}</b>${sel > TODAY ? `<span class="muted f5" style="font-size:12.5px">${due.length ? `${due.length} ${T('habits are scheduled on this day.')}` : T('No habits are scheduled on this day.')}</span>` : due.length ? due.map(h => `<div class="row gap8"><span class="ib" style="width:26px;height:26px;border-radius:9px;background:${habitDone(h, sel) ? gcolors(h.group).solid : 'var(--soft-1)'}">${ic(habitDone(h, sel) ? 'checkmark' : 'ellipse-outline', 13, habitDone(h, sel) ? gcolors(h.group).ink : 'var(--muted)')}</span><span class="f1 f6" style="font-size:13.5px">${esc(h.name)}</span><span class="muted" style="font-size:12px">${h.type === 'quantity' ? esc(amtLabel(h, sel)) : ''}</span></div>`).join('') : `<span class="muted" style="font-size:12.5px">${esc(T('No habits are scheduled on this day.'))}</span>`}${btn(sel === TODAY ? 'Show today' : 'Show ' + fmtDay(sel), 'calShow', { kind: 'ghost' })}</div>`; }
  if (kind === 'workouts') { const w = workoutOn(sel), pl = planFor(sel); return `<div class="col gap8"><b class="fd" style="font-size:16px">${esc(lab)}</b>${w ? row8({ icon: 'barbell-outline', title: w.name, sub: `${w.duration} min · ${num(workoutVolume(w))} kg`, act: 'go', v: '/workout-form?id=' + w.id, right: chev('forward', 16) }) : `<span class="muted f5" style="font-size:12.5px">${esc(pl ? (pl.kind === 'rest' ? T('Rest day') : `${T('Planned')}: ${pl.routine.name}`) : T('Nothing planned'))}</span>`}${sel >= TODAY ? btn('Plan this day', 'calPlan', { kind: 'ghost' }) : ''}</div>`; }
  const n = sumNut(foodsOn(sel)); return `<div class="col gap8"><b class="fd" style="font-size:16px">${esc(lab)}</b><span class="muted f5" style="font-size:12.5px">${foodsOn(sel).length ? `${num(n.kcal)} kcal · P ${num(n.p)}g · C ${num(n.c)}g · F ${num(n.f)}g` : esc(T('Nothing recorded yet'))}</span>${btn('View this day', 'calShow', { kind: 'ghost' })}</div>`;
}
A.calNav = (el, v) => { const sh = topSheet(); sh.st.month = shiftMonth(sh.st.month, +v); refreshSheet(); };
A.calPick = (el, k) => { (S.ui.calSel ||= {})[topSheet().params.kind] = k; refreshSheet(); };
A.calToday = () => { const sh = topSheet(); (S.ui.calSel ||= {})[sh.params.kind] = TODAY; sh.st.month = TODAY.slice(0, 7); refreshSheet(); };
A.calBack = () => { const sh = topSheet(); sh.st.month = TODAY.slice(0, 7); refreshSheet(); };
A.calUpgrade = () => { const sh = topSheet(); closeSheet(sh.id, () => go('/paywall')); };
A.calShow = () => { const sh = topSheet(), k = ((S.ui.calSel || {})[sh.params.kind]) || TODAY; if (sh.params.kind === 'habits') hstate().day = k; else if (sh.params.kind === 'nutrition') nstate().day = k; closeSheet(sh.id, rerender); };
A.calPlan = () => { const sh = topSheet(), k = ((S.ui.calSel || {})[sh.params.kind]) || TODAY; closeSheet(sh.id, () => openSheet('planDay', { day: k })); };
A.habMonth = () => { (S.ui.calSel ||= {}).habits = hstate().day; openSheet('month', { kind: 'habits', title: 'History', selected: hstate().day }); };
SHEETS.year = {
  title: sh => sh.params.title, layout: '',
  init: p => ({ year: new Date().getFullYear() }),
  render(sh) {
    if (!S.pro) return `<div class="col ac gap12 center" style="padding:10px 0 4px"><span class="ib" style="width:64px;height:64px;border-radius:22px;background:var(--soft-1)">${ic('lock-closed', 28, 'var(--accent)')}</span><b class="fd" style="font-size:20px">${esc(T('See your whole year'))}</b><span class="text14" style="margin:0">${esc(T('Cubyfit Pro unlocks the yearly heatmap and every month you have recorded.'))}</span>${btn('See Cubyfit Pro', 'yearUpgrade')}${btn('Not now', 'closeSheet', { kind: 'ghost' })}</div>`;
    const y = sh.st.year, kind = sh.params.kind;
    const months = Array.from({ length: 12 }, (_, mi) => { const first = new Date(y, mi, 1), dim = new Date(y, mi + 1, 0).getDate(); const cells = Array.from({ length: first.getDay() }, () => '<i></i>').concat(Array.from({ length: dim }, (_, d) => { const k = `${y}-${pad2(mi + 1)}-${pad2(d + 1)}`; let lv = 0; if (k <= TODAY) { if (kind === 'habits') { const p = dayHabitPct(k); lv = p === null ? 0 : p > 0.75 ? 3 : p > 0.4 ? 2 : p > 0 ? 1 : 0; } else if (kind === 'workouts') lv = workoutOn(k) ? 3 : 0; else lv = foodsOn(k).length ? 2 : 0; } return `<i class="yc l${lv}"></i>`; })); return `<button class="ymonth press" ${attr('yearMonth', `${y}-${pad2(mi + 1)}`)}><b class="f7" style="font-size:12px">${esc(fmtDay(`${y}-${pad2(mi + 1)}-15`, { month: 'long' }))}</b><div class="ygrid">${cells.join('')}</div></button>`; }).join('');
    return `<div class="row jb"><button class="cbtn press" style="width:34px;height:34px" ${attr('yearNav', -1)}>${chev('back', 16)}</button><b class="fd" style="font-size:18px">${y}</b><button class="cbtn press" style="width:34px;height:34px" ${attr('yearNav', 1)}>${chev('forward', 16)}</button></div><div class="ymonths">${months}</div>${btn('Share your year', 'toastShare', { kind: 'ghost', icon: 'share-outline' })}`;
  },
};
A.yearUpgrade = () => { const sh = topSheet(); closeSheet(sh.id, () => go('/paywall')); };
A.yearNav = (el, v) => { topSheet().st.year += +v; refreshSheet(); };
A.yearMonth = (el, m) => { const sh = topSheet(), kind = sh.params.kind; closeSheet(sh.id, () => { (S.ui.calSel ||= {})[kind] = m + '-01'; openSheet('month', { kind, title: kind === 'habits' ? 'History' : kind === 'workouts' ? 'Training calendar' : 'Nutrition calendar', selected: m + '-01' }); }); };
A.toastShare = () => toast('Share image created (simulated)');
A.habYear = () => openSheet('year', { kind: 'habits', title: 'Year calendar' });
