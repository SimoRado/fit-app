/* ==========================================================================
   5. MOCK DATA  (100% fictional - no real customer data)
   Everything below is generated locally. "Reset mock data" in the designer
   toolbar rebuilds it. Real catalog snippets (exercises, motivation cards)
   come from the app's bundled libraries, not from any account.
   ========================================================================== */
const EXERCISE_LIB = /*{{EXERCISES_JSON}}*/[];
const MOTIVATION = /*{{MOTIVATION_JSON}}*/{categories:[],cards:[]};
const ION = /*{{ION_MAP}}*/{};
const PAYWALL_IMG = /*{{PAYWALL_IMAGES}}*/{};
const TRANSLATIONS = /*{{TRANSLATIONS}}*/{fr:{},ar:{}};

/* ---- date helpers (local calendar days as 'YYYY-MM-DD') ---- */
const pad2 = n => String(n).padStart(2, '0');
const dayKey = (d = new Date()) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const fromDay = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d, 12); };
const addDays = (k, n) => { const d = fromDay(k); d.setDate(d.getDate() + n); return dayKey(d); };
const daysBetween = (a, b) => { const out = []; for (let k = a; k <= b; k = addDays(k, 1)) out.push(k); return out; };
const diffDays = (a, b) => Math.round((fromDay(b) - fromDay(a)) / 864e5);
const sundayStart = k => addDays(k, -fromDay(k).getDay());
const TODAY = dayKey();
const LOCALES = { en: 'en-US', fr: 'fr-FR', ar: 'ar-u-nu-arab' };
let _uid = 1000; const uid = p => `${p || 'id'}${++_uid}`;

/* ---- seeded PRNG so history looks the same every time ---- */
function seeded(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

/* ---- exercise library (names cleaned for display) ---- */
const EX_RENAME = {
  'Cable Reverse Grip Triceps Pushdown (Sz-Bar) (With Arm Blaster)': 'Cable Triceps Pushdown', 'Cable Triceps Pushdown (V-Bar)': 'Triceps Pushdown (V-Bar)',
  'Barbell Lying Triceps Extension Skull Crusher': 'Skull Crusher', 'Cable Lat Pulldown Full Range Of Motion': 'Lat Pulldown', 'Back Extension On Exercise Ball': 'Back Extension',
  'Lever Alternate Leg Press': 'Leg Press', 'Lever Leg Extension': 'Leg Extension', 'Lever Lying Leg Curl': 'Lying Leg Curl', 'Bodyweight Incline Side Plank': 'Side Plank',
  'Side Plank Hip Adduction': 'Side Plank Hip Raise', 'Band Bicycle Crunch': 'Bicycle Crunch', 'Stationary Bike Run V. 3': 'Stationary Bike', 'Barbell Lying Preacher Curl': 'Preacher Curl',
  'Crunch (Hands Overhead)': 'Crunch', 'Dumbbell Alternate Biceps Curl': 'Alternating Dumbbell Curl', 'Run': 'Running', 'Barbell Full Squat': 'Barbell Squat',
};
const EXERCISES = EXERCISE_LIB.map(e => ({ ...e, name: EX_RENAME[e.name] || e.name, label: cap(e.muscle || e.group) }));
if (!EXERCISES.length) EXERCISES.push({ id: 'x00', name: 'Barbell Bench Press', cat: 'chest', eq: 'barbell', muscle: 'pectorals', group: 'chest', metric: 'weight_reps', steps: [], label: 'Pectorals' });
if (!EXERCISES.some(e => e.name === 'Plank')) EXERCISES.push({ id: 'xplank', name: 'Plank', cat: 'waist', eq: 'body weight', muscle: 'abs', group: 'core', metric: 'duration', steps: ['Support your weight on your forearms and toes.', 'Keep your body in a straight line and hold.'], label: 'Abs' });
function cap(s) { return String(s || '').replace(/\b\w/g, c => c.toUpperCase()); }
const exById = id => EXERCISES.find(e => e.id === id) || EXERCISES[0];
const exByName = n => EXERCISES.find(e => e.name === n) || EXERCISES[0];
const MUSCLE_GROUPS = ['All', ...new Set(EXERCISES.map(e => e.cat))];
const EQUIPMENT = ['All', ...new Set(EXERCISES.map(e => e.eq))];

/* ---- food catalog (representative sample, per 100 g unless a serving is given) ---- */
const FOODS = [
  ['Oats, rolled', 'Pantry', 379, 13.2, 67.7, 6.5, 'bowl', 40], ['Greek yogurt, plain 2%', 'Dairy', 73, 9.9, 3.9, 1.9, 'cup', 170], ['Banana', 'Fruit', 89, 1.1, 22.8, 0.3, 'medium', 118],
  ['Egg, whole, boiled', 'Eggs', 155, 12.6, 1.1, 10.6, 'egg', 50], ['Whole wheat bread', 'Bakery', 247, 13, 41, 3.4, 'slice', 32], ['Peanut butter', 'Spreads', 588, 25, 20, 50, 'tbsp', 16],
  ['Chicken breast, grilled', 'Meat', 165, 31, 0, 3.6, 'fillet', 120], ['Salmon fillet, baked', 'Fish', 206, 22, 0, 12, 'fillet', 150], ['Brown rice, cooked', 'Grains', 123, 2.7, 25.6, 1, 'cup', 195],
  ['White rice, cooked', 'Grains', 130, 2.7, 28.2, 0.3, 'cup', 158], ['Pasta, cooked', 'Grains', 158, 5.8, 30.9, 0.9, 'cup', 140], ['Sweet potato, baked', 'Vegetables', 90, 2, 20.7, 0.2, 'medium', 130],
  ['Broccoli, steamed', 'Vegetables', 35, 2.4, 7.2, 0.4, 'cup', 156], ['Avocado', 'Fruit', 160, 2, 8.5, 14.7, 'half', 100], ['Apple', 'Fruit', 52, 0.3, 13.8, 0.2, 'medium', 182],
  ['Almonds', 'Nuts', 579, 21.2, 21.6, 49.9, 'handful', 28], ['Cottage cheese', 'Dairy', 98, 11.1, 3.4, 4.3, 'cup', 113], ['Whey protein shake', 'Supplements', 120, 24, 3, 1.5, 'scoop', 30],
  ['Tuna, canned in water', 'Fish', 116, 25.5, 0, 0.8, 'can', 142], ['Lentils, cooked', 'Legumes', 116, 9, 20.1, 0.4, 'cup', 198], ['Chickpeas, cooked', 'Legumes', 164, 8.9, 27.4, 2.6, 'cup', 164],
  ['Olive oil', 'Fats', 884, 0, 0, 100, 'tbsp', 13.5], ['Milk, semi-skimmed', 'Dairy', 46, 3.4, 4.8, 1.7, 'glass', 244], ['Orange juice', 'Drinks', 45, 0.7, 10.4, 0.2, 'glass', 248],
  ['Dark chocolate 70%', 'Sweets', 598, 7.8, 45.9, 42.6, 'square', 10], ['Hummus', 'Spreads', 166, 7.9, 14.3, 9.6, 'tbsp', 15], ['Beef mince, 10% fat', 'Meat', 176, 20, 0, 10, 'portion', 125],
  ['Turkey slices', 'Meat', 104, 17, 4.2, 2.1, 'slice', 28], ['Cheddar cheese', 'Dairy', 403, 24.9, 1.3, 33.1, 'slice', 28], ['Tomato', 'Vegetables', 18, 0.9, 3.9, 0.2, 'medium', 123],
  ['Cucumber', 'Vegetables', 15, 0.7, 3.6, 0.1, 'half', 150], ['Spinach, raw', 'Vegetables', 23, 2.9, 3.6, 0.4, 'cup', 30], ['Blueberries', 'Fruit', 57, 0.7, 14.5, 0.3, 'cup', 148],
  ['Strawberries', 'Fruit', 32, 0.7, 7.7, 0.3, 'cup', 152], ['Quinoa, cooked', 'Grains', 120, 4.4, 21.3, 1.9, 'cup', 185], ['Tofu, firm', 'Soy', 144, 17.3, 2.8, 8.7, 'block', 100],
  ['Protein bar', 'Snacks', 370, 33, 36, 11, 'bar', 60], ['Rice cakes', 'Snacks', 387, 8.2, 81.5, 2.8, 'cake', 9], ['Honey', 'Sweets', 304, 0.3, 82.4, 0, 'tsp', 7], ['Pizza, margherita', 'Meals', 266, 11, 33, 10, 'slice', 107],
  ['Falafel', 'Meals', 333, 13.3, 31.8, 17.8, 'piece', 17], ['Couscous, cooked', 'Grains', 112, 3.8, 23.2, 0.2, 'cup', 157], ['Dates, medjool', 'Fruit', 277, 1.8, 75, 0.2, 'date', 24],
  ['Black coffee', 'Drinks', 2, 0.3, 0, 0, 'cup', 237], ['Latte, semi-skimmed', 'Drinks', 54, 3.6, 5.4, 2, 'cup', 240],
].map((r, i) => ({ id: 'f' + i, name: r[0], cat: r[1], kcal: r[2], p: r[3], c: r[4], f: r[5], unit: r[6], g: r[7] }));
const MEALS = ['breakfast', 'lunch', 'dinner', 'snacks'];
const MEAL_LABEL = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snacks: 'Snacks' };
const MEAL_ICON = { breakfast: 'sunny-outline', lunch: 'restaurant-outline', dinner: 'moon-outline', snacks: 'cafe-outline' };
const foodById = id => FOODS.find(f => f.id === id) || (S && S.data.customFoods.find(f => f.id === id));
const entryNutrients = e => { const f = foodById(e.foodId); const g = e.grams != null ? e.grams : (f ? f.g * (e.qty || 1) : 0); const k = f ? g / 100 : 0; return e.manual ? { kcal: e.kcal, p: e.p, c: e.c, f: e.f } : { kcal: f.kcal * k, p: f.p * k, c: f.c * k, f: f.f * k }; };

/* ---- habits ---- */
const STARTER_HABITS = [
  { name: 'Drink 2L of water', group: 'Body', icon: 'drop', time: null }, { name: 'Read 10 pages', group: 'Mind', icon: 'book', time: null },
  { name: 'Bed by 11 PM', group: 'Routine', icon: 'moon', time: '23:00' }, { name: 'Walk 20 min', group: 'Body', icon: 'bolt', time: null },
];
const HABIT_GROUPS = [
  { id: 'Body', sub: 'Move and fuel', icon: 'bolt', sugg: ['Stretch 10 min', 'Walk 20 min', 'Drink 2L of water'] },
  { id: 'Mind', sub: 'Learn and focus', icon: 'book', sugg: ['Journal 5 min', 'Read 10 pages', 'Meditate 5 min'] },
  { id: 'Routine', sub: 'Your daily rhythm', icon: 'sun', sugg: ['Wake up at 7 AM', 'Bed by 11 PM', 'Plan tomorrow'] },
];
const HABIT_ICONS = { bolt: ['flash', 'flash-outline'], flame: ['flame', 'flame-outline'], book: ['book', 'book-outline'], sun: ['sunny', 'sunny-outline'], moon: ['moon', 'moon-outline'], drop: ['water', 'water-outline'], target: ['radio-button-on', 'radio-button-on-outline'], dumbbell: ['barbell', 'barbell-outline'] };
const FREE_HABIT_LIMIT = 3, FREE_ROUTINE_LIMIT = 6;

function makeHabits() {
  const base = { type: 'check', target: 1, increment: 1, unit: '', archived: false, remind: false, days: [0, 1, 2, 3, 4, 5, 6], freq: 'daily', weekly: 7, duration: null, time: null };
  return [
    { ...base, id: 'h1', name: 'Drink 2L of water', group: 'Body', icon: 'drop', type: 'quantity', target: 2, increment: 0.25, unit: 'L' },
    { ...base, id: 'h2', name: 'Morning stretch', group: 'Body', icon: 'bolt', time: '07:00', duration: 10, remind: true },
    { ...base, id: 'h3', name: 'Meditate 5 min', group: 'Mind', icon: 'sun', time: '08:15', duration: 5, remind: true },
    { ...base, id: 'h4', name: 'Read 10 pages', group: 'Mind', icon: 'book' },
    { ...base, id: 'h5', name: 'Walk 20 min', group: 'Body', icon: 'bolt', time: '18:30', duration: 20, freq: 'weekdays', days: [1, 2, 3, 4, 5], remind: true },
    { ...base, id: 'h6', name: 'Bed by 11 PM', group: 'Routine', icon: 'moon', time: '23:00', remind: true },
  ];
}
function makeCompletions(habits) {
  const r = seeded(7), done = {};
  for (let i = 0; i < 120; i++) {
    const day = addDays(TODAY, -i); done[day] = {};
    for (const h of habits) {
      if (!habitDue(h, day)) continue;
      const chance = i === 0 ? 0.0 : 0.62 + 0.25 * Math.sin(i / 9);
      if (r() < chance) done[day][h.id] = h.type === 'quantity' ? h.target : true;
      else if (h.type === 'quantity' && r() < 0.5) done[day][h.id] = Math.round(r() * h.target * 4) / 4;
    }
  }
  // today: a realistic mid-day state
  done[TODAY] = { h1: 1.25, h2: true, h3: true };
  return done;
}
function habitDue(h, day) {
  if (h.archived) return false; if (day < (h.created || '0000')) return false;
  if (h.freq === 'quota3') return true;
  return h.days.includes(fromDay(day).getDay());
}

/* ---- workouts ---- */
const set = (reps, weight, duration) => ({ reps: reps || '', weight: weight || '', duration: duration || '' });
const exId = n => exByName(n).id;
function makeRoutines() {
  const mk = (id, name, list) => ({ id, name, items: list.map(([n, sets]) => ({ id: uid('ri'), ex: exId(n), sets: sets.map(s => set(s[0], s[1], s[2])) })) });
  return [
    mk('r1', 'Push Day', [['Barbell Bench Press', [[8, 70], [8, 70], [6, 75], [6, 75]]], ['Dumbbell Bench Press', [[10, 26], [10, 26], [10, 26]]], ['Dumbbell Lateral Raise', [[12, 10], [12, 10], [12, 10]]], ['Triceps Pushdown (V-Bar)', [[12, 30], [12, 30], [12, 30]]], ['Push-Up', [[15], [15]]]]),
    mk('r2', 'Pull Day', [['Pull-Up', [[8], [8], [6]]], ['Barbell Bent Over Row', [[8, 60], [8, 60], [8, 60]]], ['Lat Pulldown', [[10, 55], [10, 55], [10, 55]]], ['Barbell Curl', [[10, 30], [10, 30], [10, 30]]], ['Dumbbell Hammer Curl', [[12, 14], [12, 14]]]]),
    mk('r3', 'Leg Day', [['Barbell Squat', [[8, 90], [8, 90], [6, 100], [6, 100]]], ['Barbell Romanian Deadlift', [[10, 80], [10, 80], [10, 80]]], ['Leg Press', [[12, 160], [12, 160], [12, 160]]], ['Lying Leg Curl', [[12, 40], [12, 40]]], ['Barbell Standing Calf Raise', [[15, 60], [15, 60], [15, 60]]]]),
    mk('r4', 'Full Body Express', [['Barbell Deadlift', [[5, 100], [5, 100]]], ['Dumbbell Lunge', [[10, 16], [10, 16]]], ['Plank', [[0, 0, 60], [0, 0, 60]]], ['Burpee', [[12], [12]]]]),
  ];
}
function makeWorkouts(routines) {
  const out = [], r = seeded(11); const plan = [[1, 'r1'], [3, 'r2'], [5, 'r3']];
  for (let i = 1; i <= 34; i++) {
    const day = addDays(TODAY, -i), wd = fromDay(day).getDay(); const hit = plan.find(p => p[0] === wd); if (!hit || r() < 0.18) continue;
    const rt = routines.find(x => x.id === hit[1]);
    const items = rt.items.map(it => ({ id: uid('wi'), ex: it.ex, sets: it.sets.map(s => ({ ...s, done: true })) }));
    const dur = 42 + Math.round(r() * 26);
    out.push({ id: uid('w'), day, name: rt.name, start: '18:' + pad2(Math.round(r() * 40)), duration: dur, items, completed: true, notes: '' });
  }
  return out;
}
const setVolume = (it) => it.sets.reduce((a, s) => a + (s.done || s.done === undefined ? (Number(s.reps) || 0) * (Number(s.weight) || 0) : 0), 0);
const workoutVolume = w => Math.round(w.items.reduce((a, it) => a + setVolume(it), 0));

/* ---- nutrition ---- */
function makeFoodLog() {
  const log = {}, r = seeded(5);
  const meal = (m, list) => list.map(([n, g]) => { const f = FOODS.find(x => x.name === n); return { id: uid('e'), meal: m, foodId: f.id, grams: g, qty: g / f.g }; });
  for (let i = 1; i <= 21; i++) {
    const day = addDays(TODAY, -i); const k = (r() * 0.25 + 0.88);
    log[day] = [...meal('breakfast', [['Oats, rolled', 60 * k], ['Banana', 118], ['Greek yogurt, plain 2%', 150]]), ...meal('lunch', [['Chicken breast, grilled', 160 * k], ['Brown rice, cooked', 200 * k], ['Broccoli, steamed', 150]]), ...meal('dinner', [['Salmon fillet, baked', 150], ['Sweet potato, baked', 200 * k], ['Spinach, raw', 60]]), ...meal('snacks', [['Almonds', 28], ['Apple', 182]])];
    if (i % 4 === 0) log[day].push(...meal('snacks', [['Protein bar', 60]]));
  }
  log[TODAY] = [...meal('breakfast', [['Oats, rolled', 60], ['Banana', 118], ['Greek yogurt, plain 2%', 150]]), ...meal('lunch', [['Chicken breast, grilled', 180], ['Brown rice, cooked', 200], ['Broccoli, steamed', 150]]), ...meal('snacks', [['Almonds', 28]])];
  return log;
}

/* ---- body ---- */
function makeWeights() {
  const r = seeded(21), out = []; let kg = 84.5;
  for (let i = 90; i >= 0; i -= (i > 14 ? 4 : 1)) { kg += (r() - 0.62) * 0.5; out.push({ id: uid('wt'), day: addDays(TODAY, -i), kg: Math.round(kg * 10) / 10, note: '' }); }
  return out;
}
function makeMeasurements() {
  const types = [['Chest', 102, 'cm'], ['Waist', 88, 'cm'], ['Arms', 36.5, 'cm'], ['Legs', 59, 'cm']], out = [];
  [60, 30, 0].forEach((back, ix) => types.forEach(([t, v, u]) => out.push({ id: uid('m'), day: addDays(TODAY, -back), type: t, value: Math.round((v + (t === 'Waist' ? -ix * 1.6 : ix * 0.4)) * 10) / 10, unit: u })));
  return out;
}

/* ---- the full data set ---- */
function makeData(opts = {}) {
  const empty = !!opts.empty, habits = empty ? [] : makeHabits();
  habits.forEach(h => { h.created = addDays(TODAY, -120); });
  const routines = empty ? [] : makeRoutines();
  return {
    profile: opts.newUser ? null : { name: 'Alex Morgan', birth: '1994-06-12', sex: 'male', height: 178, weight: 84.5, target: 78, experience: 'Intermediate', goal: 'Lose weight', growth: ['Build discipline', 'Improve consistency'] },
    habits, done: empty ? {} : makeCompletions(habits),
    routines, plan: { weekly: empty ? {} : { 1: 'r1', 3: 'r2', 5: 'r3', 0: 'rest' }, rest: [], overrides: {} },
    workouts: empty ? [] : makeWorkouts(routines), live: null,
    foodLog: empty ? {} : makeFoodLog(), customFoods: empty ? [] : [{ id: 'cf1', name: 'Homemade granola', cat: 'Custom', kcal: 450, p: 10, c: 62, f: 18, unit: 'bowl', g: 50, custom: true }],
    target: { kcal: 2400, protein: 160, carbs: 260, fat: 70, auto: true },
    weights: empty ? [] : makeWeights(), measurements: empty ? [] : makeMeasurements(),
    saved: empty ? [] : ['m01', 'm05', 'c3'], deckPos: {},
    prefs: { habitReminders: true, workoutReminders: true, workoutTime: '18:00', motivationReminders: false, motivationTime: '08:00', restSeconds: 90, display: 'kcal', streakRisk: true },
    sync: { choice: 'local', lastBackup: null },
  };
}
