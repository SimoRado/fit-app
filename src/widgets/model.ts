import { addDays, dayKey, validDay } from '../core/date';
import { scheduled } from '../core/logic';
import { dayTarget, habitRatio, quantityDone } from '../core/habitProgress';
import { sumNutrients, progressRatio, calorieBalance, type Nutrients } from '../core/nutrition';
import { parseGymOverrides, parseGymSchedule, gymOverridesPreferenceKey, gymSchedulePreferenceKey, resolveDayPlan } from '../core/gymSchedule';
import { catalogIds, motivationCard } from '../core/motivationCatalog';
import { visibleIds, resolveDeck, hashSeed, type DeckState } from '../core/motivationDeck';
import { getAppearancePalette, type Appearance, type Style } from '../ui/theme';
import type { FoodEntry, NutritionTarget } from '../data/nutrition';
import type { Exercise, Habit, HabitCompletion, HabitProgress, Language, Preference, Routine, RoutineExercise, Workout } from '../core/types';

export type WidgetKind = 'nutrition' | 'habits' | 'workout' | 'motivation';
export const widgetKinds: readonly WidgetKind[] = ['nutrition', 'habits', 'workout', 'motivation'];
export type WidgetState = 'ready' | 'signedOut' | 'unavailable' | 'stale' | 'hidden';
export type WidgetTheme = { background: string; foreground: string; muted: string; accent: string; track: string; style: Style; dark: boolean };
export type WidgetBase = { state: WidgetState; day: string; dayLabel: string; title: string; message: string; refreshMessage: string; accessibility: string; theme: WidgetTheme; rtl: boolean; url: string };
export type NutritionSnapshot = WidgetBase & { consumed: string; target: string; balance: string; balanceLabel: string; ratio: number; macros: { label: string; value: string; target: string; ratio: number }[]; kcalLabel: string };
export type HabitsSnapshot = WidgetBase & { done: string; total: string; ratio: number; items: { name: string; done: boolean; progress: string }[] };
export type WorkoutSnapshot = WidgetBase & { name: string; status: string; count: string; exercises: string[]; action: string };
export type MotivationSnapshot = WidgetBase & { phrase: string; attribution: string };
export type WidgetSnapshots = { nutrition: NutritionSnapshot; habits: HabitsSnapshot; workout: WorkoutSnapshot; motivation: MotivationSnapshot };
export type WidgetInput = {
  day: string; language: Language; style: Style; appearance: Appearance; showData: boolean; showNames: boolean; ownerId: string; isPremium: boolean;
  habits: Habit[]; completions: HabitCompletion[]; progress: HabitProgress[];
  foods: FoodEntry[]; nutritionTarget: NutritionTarget | null;
  workouts: Workout[]; openWorkout: Workout | null; routines: Routine[]; routineLinks: RoutineExercise[]; exercises: Exercise[]; preferences: Preference[]; restDays: string[];
  deck: DeckState | null;
};

const dictionary = {
  en: { nutrition: 'Nutrition', habits: 'Habits', workout: 'Workout', motivation: 'Motivation', signedOut: 'Sign in to see your day', unavailable: 'Open Cubyfit to refresh', stale: 'Open Cubyfit for today', hidden: 'Hidden in widget settings', kcal: 'kcal', consumed: 'Consumed', target: 'Target', remaining: 'Remaining', over: 'Over target', protein: 'Protein', carbs: 'Carbs', fat: 'Fat', done: 'done', noHabits: 'No habits scheduled', allDone: 'Great work today', keepGoing: 'Keep going', noRoutines: 'No workout planned', rest: 'Rest day', planned: 'Planned', completed: 'Completed', active: 'In progress', paused: 'Paused', exercise: 'exercise', exercises: 'exercises', open: 'Open workout', noCard: 'Your daily card is ready in Cubyfit' },
  fr: { nutrition: 'Nutrition', habits: 'Habitudes', workout: 'Entraînement', motivation: 'Motivation', signedOut: 'Connectez-vous pour voir votre journée', unavailable: 'Ouvrez Cubyfit pour actualiser', stale: 'Ouvrez Cubyfit pour aujourd’hui', hidden: 'Masqué dans les réglages des widgets', kcal: 'kcal', consumed: 'Consommées', target: 'Objectif', remaining: 'Restantes', over: 'Au-dessus de l’objectif', protein: 'Protéines', carbs: 'Glucides', fat: 'Lipides', done: 'terminées', noHabits: 'Aucune habitude prévue', allDone: 'Bravo aujourd’hui', keepGoing: 'Continuez', noRoutines: 'Aucune séance prévue', rest: 'Jour de repos', planned: 'Prévue', completed: 'Terminée', active: 'En cours', paused: 'En pause', exercise: 'exercice', exercises: 'exercices', open: 'Ouvrir la séance', noCard: 'Votre carte du jour est dans Cubyfit' },
  ar: { nutrition: 'التغذية', habits: 'العادات', workout: 'التمرين', motivation: 'التحفيز', signedOut: 'سجّل الدخول لعرض يومك', unavailable: 'افتح Cubyfit للتحديث', stale: 'افتح Cubyfit لعرض اليوم', hidden: 'مخفي في إعدادات الأدوات', kcal: 'سعرة', consumed: 'المستهلكة', target: 'الهدف', remaining: 'المتبقية', over: 'فوق الهدف', protein: 'بروتين', carbs: 'كربوهيدرات', fat: 'دهون', done: 'مكتملة', noHabits: 'لا عادات مجدولة', allDone: 'أحسنت اليوم', keepGoing: 'واصل التقدم', noRoutines: 'لا تمرين مخطط', rest: 'يوم راحة', planned: 'مخطط', completed: 'مكتمل', active: 'جارٍ', paused: 'متوقف مؤقتًا', exercise: 'تمرين', exercises: 'تمارين', open: 'افتح التمرين', noCard: 'بطاقتك اليومية في Cubyfit' },
} as const;

const safe = (value: string | null | undefined, max = 72) => (value ?? '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, max);
const finite = (value: number | null | undefined) => Number.isFinite(value) ? Math.max(0, value ?? 0) : 0;
const ratio = (value: number) => Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0));
const locale = (language: Language) => language === 'fr' ? 'fr-FR' : language === 'ar' ? 'ar-u-nu-arab' : 'en-US';
const number = (value: number, language: Language, digits = 0) => new Intl.NumberFormat(locale(language), { maximumFractionDigits: digits }).format(finite(value));
const shortDay = (day: string, language: Language) => validDay(day) ? new Intl.DateTimeFormat(locale(language), { day: 'numeric', month: 'short' }).format(new Date(`${day}T12:00:00`)) : '';
const themeFor = (style: Style, appearance: Appearance): WidgetTheme => {
  const p = getAppearancePalette(appearance, style);
  return { background: p.card, foreground: p.text, muted: p.muted, accent: p.accent, track: p.borderStrong, style, dark: !p.light };
};
const base = (kind: WidgetKind, state: WidgetState, day: string, language: Language, theme: WidgetTheme): WidgetBase => {
  const copy = dictionary[language];
  const title = copy[kind];
  return { state, day, dayLabel: shortDay(day, language), title, message: state === 'signedOut' ? copy.signedOut : state === 'hidden' ? copy.hidden : state === 'stale' ? copy.stale : state === 'unavailable' ? copy.unavailable : '', refreshMessage: copy.stale, accessibility: title, theme, rtl: language === 'ar', url: `betterday:///${kind === 'workout' ? 'workouts' : kind}` };
};

export function neutralSnapshots(state: Exclude<WidgetState, 'ready'>, day = dayKey(), language: Language = 'en', style: Style = 'volt', appearance: Appearance = 'shore'): WidgetSnapshots {
  const theme = themeFor(style, appearance);
  const n = (kind: WidgetKind) => base(kind, state, day, language, theme);
  return {
    nutrition: { ...n('nutrition'), consumed: '—', target: '—', balance: '—', balanceLabel: '', ratio: 0, macros: [], kcalLabel: dictionary[language].kcal },
    habits: { ...n('habits'), done: '—', total: '—', ratio: 0, items: [] },
    workout: { ...n('workout'), name: '', status: '', count: '', exercises: [], action: '' },
    motivation: { ...n('motivation'), phrase: '', attribution: '' },
  };
}

export function buildWidgetSnapshots(input: WidgetInput): WidgetSnapshots {
  const { day, language } = input;
  if (!validDay(day) || !input.ownerId) return neutralSnapshots('unavailable', day, language, input.style, input.appearance);
  if (!input.showData) return neutralSnapshots('hidden', day, language, input.style, input.appearance);
  const copy = dictionary[language];
  const theme = themeFor(input.style, input.appearance);
  const b = (kind: WidgetKind) => base(kind, 'ready', day, language, theme);

  const consumed: Nutrients = sumNutrients(input.foods.filter(row => row.day === day && row.owner_id === input.ownerId));
  const target = input.nutritionTarget?.owner_id === input.ownerId ? input.nutritionTarget : null;
  const kcalTarget = target?.kcal && target.kcal > 0 ? target.kcal : null;
  const balance = calorieBalance(kcalTarget, consumed.kcal);
  const macros = (['protein', 'carbs', 'fat'] as const).map(key => ({ label: copy[key], value: `${number(consumed[key], language, 1)} g`, target: target && target[key] > 0 ? `${number(target[key], language, 1)} g` : '—', ratio: progressRatio(consumed[key], target?.[key] ?? null) }));
  const nutrition: NutritionSnapshot = { ...b('nutrition'), consumed: number(consumed.kcal, language), target: kcalTarget ? number(kcalTarget, language) : '—', balance: number(balance.amount, language), balanceLabel: kcalTarget ? (balance.over ? copy.over : copy.remaining) : copy.consumed, ratio: progressRatio(consumed.kcal, kcalTarget), macros, kcalLabel: copy.kcal };
  nutrition.accessibility = `${copy.nutrition}: ${nutrition.consumed} ${copy.kcal}, ${copy.target} ${nutrition.target} ${copy.kcal}. ${macros.map(m => `${m.label} ${m.value}`).join(', ')}`;

  const due = input.habits.filter(h => h.owner_id === input.ownerId && scheduled(h, day));
  const items = due.map(habit => {
    const row = input.progress.find(p => p.habit_id === habit.id && p.day === day);
    const complete = habit.habit_type === 'quantity' ? quantityDone(habit, row) : input.completions.some(c => c.habit_id === habit.id && c.day === day);
    const progress = habit.habit_type === 'quantity' ? `${number(row?.amount ?? 0, language, 2)} / ${number(dayTarget(habit, row), language, 2)} ${safe(row?.unit_snapshot || habit.unit, 12)}`.trim() : '';
    return { name: input.showNames ? safe(habit.name, 34) : '', done: complete, progress: input.showNames ? progress : '', ratio: habitRatio(habit, row, complete) };
  });
  const done = items.filter(item => item.done).length;
  const habits: HabitsSnapshot = { ...b('habits'), done: number(done, language), total: number(items.length, language), ratio: items.length ? ratio(items.reduce((sum, item) => sum + item.ratio, 0) / items.length) : 0, items: items.slice(0, 3).map(({ name, done: isDone, progress }) => ({ name, done: isDone, progress })), message: !items.length ? copy.noHabits : done === items.length ? copy.allDone : copy.keepGoing };
  habits.accessibility = `${copy.habits}: ${habits.done} / ${habits.total} ${copy.done}. ${habits.message}`;

  const prefs = new Map(input.preferences.map(row => [row.key, row.value]));
  const routines = input.routines.filter(r => r.owner_id === input.ownerId);
  const plan = resolveDayPlan(parseGymSchedule(prefs.get(gymSchedulePreferenceKey)), day, input.restDays, new Set(routines.map(r => r.id)), parseGymOverrides(prefs.get(gymOverridesPreferenceKey)));
  const routine = plan?.kind === 'routine' ? routines.find(r => r.id === plan.routineId) : undefined;
  const links = routine ? input.routineLinks.filter(link => link.routine_id === routine.id) : [];
  const exerciseNames = new Map(input.exercises.map(exercise => [exercise.id, exercise.name]));
  const completed = input.workouts.find(w => w.owner_id === input.ownerId && w.day === day && w.completed);
  const active = input.openWorkout?.owner_id === input.ownerId && (input.openWorkout.session_status === 'running' || input.openWorkout.session_status === 'paused') ? input.openWorkout : null;
  const status = active ? (active.session_status === 'paused' ? copy.paused : copy.active) : completed ? copy.completed : plan?.kind === 'rest' ? copy.rest : routine ? copy.planned : copy.noRoutines;
  const workout: WorkoutSnapshot = { ...b('workout'), name: safe(active?.name || completed?.name || routine?.name || (plan?.kind === 'rest' ? copy.rest : copy.noRoutines), 48), status, count: routine && !active && !completed ? `${number(links.length, language)} ${links.length === 1 ? copy.exercise : copy.exercises}` : '', exercises: routine && !active && !completed && input.showNames ? links.slice(0, 3).map(link => safe(exerciseNames.get(link.exercise_id), 32)).filter(Boolean) : [], action: copy.open };
  workout.accessibility = `${copy.workout}: ${workout.name}. ${status}. ${workout.count}`;

  const resolved = resolveDeck(input.deck, day, input.ownerId, catalogIds()).state;
  const permitted = visibleIds(resolved, input.isPremium);
  const card = permitted.length ? motivationCard(permitted[hashSeed(`${input.ownerId}|${day}|widget`) % permitted.length]) : null;
  const phrase = card ? safe(card.text[language] ?? card.text.en, 220) : copy.noCard;
  const motivation: MotivationSnapshot = { ...b('motivation'), phrase, attribution: card?.attribution ? safe(card.attribution, 48) : '' };
  motivation.accessibility = `${copy.motivation}: ${phrase}`;
  return { nutrition, habits, workout, motivation };
}

export function nextLocalMidnight(now = new Date()) { return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0); }
export function staleForTomorrow(current: WidgetSnapshots, language: Language, appearance: Appearance) {
  return neutralSnapshots('stale', addDays(current.nutrition.day, 1), language, current.nutrition.theme.style, appearance);
}
export function validWidgetUrl(value: string) { return /^(betterday:\/\/\/(nutrition|habits|workouts|motivation))$/.test(value); }

export function validateSnapshots(value: WidgetSnapshots): boolean {
  for (const kind of widgetKinds) {
    const row = value[kind];
    if (!row || !validWidgetUrl(row.url) || !validDay(row.day) || row.title.length > 80 || row.dayLabel.length > 40 || row.message.length > 100 || row.accessibility.length > 400) return false;
    if (!/^#[0-9a-fA-F]{6}$/.test(row.theme.background) || !/^#[0-9a-fA-F]{6}$/.test(row.theme.foreground)) return false;
  }
  const validRatio = (n: number) => Number.isFinite(n) && n >= 0 && n <= 1;
  return validRatio(value.nutrition.ratio) && validRatio(value.habits.ratio) &&
    value.nutrition.macros.length <= 3 && value.nutrition.macros.every(m => validRatio(m.ratio) && m.label.length <= 30 && m.value.length <= 30 && m.target.length <= 30) &&
    value.habits.items.length <= 3 && value.habits.items.every(item => item.name.length <= 34 && item.progress.length <= 60) &&
    value.workout.name.length <= 48 && value.workout.exercises.length <= 3 && value.workout.exercises.every(name => name.length <= 32) &&
    value.motivation.phrase.length <= 220 && value.motivation.attribution.length <= 48;
}
