import { addDays, dayKey, validDay } from '../core/date';
import { habitStreak, scheduled } from '../core/logic';
import { dayTarget, habitRatio, quantityDone } from '../core/habitProgress';
import { sumNutrients, progressRatio, calorieBalance, type Nutrients } from '../core/nutrition';
import { parseGymOverrides, parseGymSchedule, gymOverridesPreferenceKey, gymSchedulePreferenceKey, gymPlanHistoryPreferenceKey, parseGymPlanHistory, resolveDayPlan } from '../core/gymSchedule';
import { catalogIds, motivationCard } from '../core/motivationCatalog';
import { visibleIds, resolveDeck, hashSeed, type DeckState } from '../core/motivationDeck';
import type { Appearance, Style } from '../ui/theme';
import { habitGroup } from '../core/habitDesign';
import { localize } from '../core/i18n';
import { HABIT_CAPACITY, SEGMENT_LIMIT, habitLegend, habitSymbol, habitTimeLabel, largeHabitSelection, mediumHabitSelection, fitsInline, orderTodayHabits, pickMotivation, safeAccent, segmentBar, smallHabitSelection, widgetTheme, type WidgetHabitItem, type WidgetSegment, type WidgetTheme } from './widgetDesign';
import type { HabitGroup } from '../core/habitDesign';
import { MOTIVATION_ASSETS, motivationBackground, type MotivationBackground } from './motivationBackgrounds';
import { daysBetweenKeys, setSummary, workoutWeek, type WorkoutWeekDay } from './workoutDesign';
import { workoutCalendarData } from '../core/workoutCalendar';
import { decodeRoutineTargets, routineSetsPreferenceKey } from '../core/routineDraft';
import type { FoodEntry, NutritionTarget } from '../data/nutrition';
import type { Exercise, Habit, HabitCompletion, HabitProgress, Language, Preference, Routine, RoutineExercise, Workout } from '../core/types';

export type WidgetKind = 'nutrition' | 'habits' | 'workout' | 'motivation';
export const widgetKinds: readonly WidgetKind[] = ['nutrition', 'habits', 'workout', 'motivation'];
export type WidgetState = 'ready' | 'signedOut' | 'unavailable' | 'stale' | 'hidden';
export type { WidgetTheme } from './widgetDesign';
export type WidgetBase = { state: WidgetState; day: string; dayLabel: string; title: string; message: string; refreshMessage: string; accessibility: string; theme: WidgetTheme; rtl: boolean; url: string };
/** `amount` = consumed grams only (the bar label); `hasTarget` false → neutral track, no invented percentage. */
export type NutritionMacro = { label: string; value: string; target: string; ratio: number; amount: string; hasTarget: boolean };
/** `left` remaining (or over / consumed without a target), `calories` drives the copy, `addUrl` is the small widget's Add food shortcut. */
export type NutritionSnapshot = WidgetBase & {
  consumed: string; target: string; balance: string; balanceLabel: string; ratio: number; macros: NutritionMacro[]; kcalLabel: string;
  calories: 'left' | 'reached' | 'over' | 'noTarget'; left: string; leftLabel: string; of: string; goalHint: string; addUrl: string;
};
export type HabitSelection = { items: WidgetHabitItem[]; more: string };
/**
 * `small` = the next incomplete habit, `medium` = incomplete habits first (completed ones fill free
 * positions), `large` = first eight in order with completed ones kept in place. Counts/ratio always
 * cover every applicable habit; `segments` is the category-coloured daily bar (one per habit, or the
 * documented compact fallback past `SEGMENT_LIMIT`).
 */
export type HabitsSnapshot = WidgetBase & {
  done: string; total: string; ratio: number; percent: string; heading: string; anytime: string; celebration: string; allDone: boolean; namesShown: boolean;
  small: HabitSelection; medium: HabitSelection; large: HabitSelection;
  /** Completed ÷ scheduled (binary count, as the "3/6" label) for the lock-screen gauge. */
  countRatio: number;
  /** "3 to go" (medium), "3 to go today" (large), "Next · 3 left" (small), "Next habit" (lock screen). */
  toGo: string; toGoToday: string; nextLabel: string; nextHeading: string;
  /** "3 of 6 habits" for the inline lock-screen accessory. */
  inline: string;
  /** Existing app streak (dashboard "day streak"), e.g. "12 days"; empty when 0. */
  streak: string;
  /** Shown in place of a habit name when names are private. */
  privateName: string;
  segments: { small: WidgetSegment[]; wide: WidgetSegment[] };
  legend: { group: HabitGroup; label: string }[];
};
export type WorkoutPhase = 'planned' | 'active' | 'paused' | 'completed' | 'rest' | 'none';
/** One planned exercise row of the large widget ("1 · Bench Press · 3 × 12 · 40 kg"). */
export type WorkoutPreviewRow = { n: string; name: string; detail: string };
/**
 * `name` is today's routine/session (or the state title), `summary` its real exercise/set counts,
 * `week` the Train calendar for this Monday-first week, `weekBold`+`weekRest` the "3 of 4" +
 * "sessions" line, `actionUrl` the navigation-only shortcut (never starts a session).
 */
export type WorkoutSnapshot = WidgetBase & {
  phase: WorkoutPhase | 'noRoutines'; name: string; status: string; count: string; exercises: string[]; detail: string; action: string;
  kicker: string; summary: string; weekTitle: string; week: WorkoutWeekDay[]; weekBold: string; weekRest: string; weekLarge: string; weekRatio: number; weekCount: string;
  last: string; preview: WorkoutPreviewRow[]; more: string; actionUrl: string; lockTitle: string; lockLine: string; namesShown: boolean; today: string;
};
/** One complete phrase per size (usually the same card); font sizes chosen so the full text fits. */
/**
 * One complete phrase for one size (usually the same card everywhere). `fontSize` was chosen so the
 * whole phrase fits that size's conservative box; `accent` is the card's own highlighted words
 * (word-boundary safe, '' when none); `category` is that card's localized category.
 */
export type MotivationPhrase = { text: string; fontSize: number; uppercase: boolean; showCategory: boolean; accent: string; category: string };
/**
 * `inline` is a complete short phrase or, when no permitted phrase fits the inline accessory, the
 * localized invitation (`inlinePhrase` false). `background` names today's bundled photos (null → gradient).
 */
export type MotivationSnapshot = WidgetBase & {
  phrase: string; attribution: string; category: string; small: MotivationPhrase; medium: MotivationPhrase;
  large: MotivationPhrase; rect: MotivationPhrase; inline: string; inlinePhrase: boolean;
  background: { square: MotivationBackground | null; landscape: MotivationBackground | null };
  dailyLabel: string; dateLabel: string;
};
export type WidgetSnapshots = { nutrition: NutritionSnapshot; habits: HabitsSnapshot; workout: WorkoutSnapshot; motivation: MotivationSnapshot };
export type WidgetInput = {
  day: string; language: Language; style: Style; appearance: Appearance; showData: boolean; showNames: boolean; ownerId: string; isPremium: boolean;
  habits: Habit[]; completions: HabitCompletion[]; progress: HabitProgress[];
  foods: FoodEntry[]; nutritionTarget: NutritionTarget | null;
  workouts: Workout[]; openWorkout: Workout | null; routines: Routine[]; routineLinks: RoutineExercise[]; exercises: Exercise[]; preferences: Preference[]; restDays: string[];
  deck: DeckState | null;
  /** Device clock preference for habit times (defaults to 24 h). */
  hour12?: boolean;
};

const dictionary = {
  en: { nutrition: 'Nutrition', habits: 'Habits', workout: 'Workout', motivation: 'Motivation', signedOut: 'Sign in to see your day', unavailable: 'Open Cubyfit to refresh', stale: 'Open Cubyfit for today', hidden: 'Hidden in widget settings', kcal: 'kcal', consumed: 'Consumed', target: 'Target', remaining: 'Remaining', over: 'Over target', protein: 'Protein', carbs: 'Carbs', fat: 'Fat', done: 'done', noHabits: 'No habits scheduled', allDone: 'Great work today', keepGoing: 'Keep going', noRoutines: 'No workout planned', rest: 'Rest day', planned: 'Planned', completed: 'Completed', active: 'In progress', paused: 'Paused', exercise: 'exercise', exercises: 'exercises', open: 'Open workout', noCard: 'Your daily card is ready in Cubyfit', todayHabits: 'Today’s habits', anytime: 'Anytime', more: 'more', allDoneDetail: 'Every habit for today is complete', planHint: 'Plan a session in Cubyfit', restHint: 'Recovery is part of the plan', completedHint: 'Session logged today', activeHint: 'Your session is running', pausedHint: 'Pick up where you left off', resume: 'Resume workout', plannedAction: 'Open workout', hiddenNames: 'Names hidden in widget settings', noHabitsYet: 'Add your first habit in Cubyfit', habitsToday: 'Habits today', nextHabit: 'Next habit', next: 'Next', left: 'left', toGo: 'to go', toGoToday: 'to go today', of: 'of', habitsWord: 'habits', privateName: 'Habit', Body: 'Body', Mind: 'Mind', Routine: 'Routine', kcalLeft: 'kcal left', kcalOver: 'kcal over', kcalToday: 'kcal today', ofWord: 'of', setTarget: 'Set your calorie target in Cubyfit', resumeShort: 'Resume', dailyQuote: 'Daily quote', rectInvite: 'Open Cubyfit for today’s cards', inlineInvite: 'Today’s motivation is ready', todaysWorkout: 'Today’s workout', thisWeek: 'This week', sessionsWord: 'sessions', sessionWord: 'session', thisWeekWord: 'this week', start: 'Start', view: 'View', openTrain: 'Open', create: 'Create', set: 'set', sets: 'sets', last: 'last', today: 'Today', yesterday: 'yesterday', todayLower: 'today', daysAgo: 'days ago', moreExercises: 'more exercises', workoutPlanned: 'Workout planned', noRoutinesTitle: 'No routines yet', noRoutinesHint: 'Create a routine in Cubyfit', doneThisWeek: 'done this week' },
  fr: { nutrition: 'Nutrition', habits: 'Habitudes', workout: 'Entraînement', motivation: 'Motivation', signedOut: 'Connectez-vous pour voir votre journée', unavailable: 'Ouvrez Cubyfit pour actualiser', stale: 'Ouvrez Cubyfit pour aujourd’hui', hidden: 'Masqué dans les réglages des widgets', kcal: 'kcal', consumed: 'Consommées', target: 'Objectif', remaining: 'Restantes', over: 'Au-dessus de l’objectif', protein: 'Protéines', carbs: 'Glucides', fat: 'Lipides', done: 'terminées', noHabits: 'Aucune habitude prévue', allDone: 'Bravo aujourd’hui', keepGoing: 'Continuez', noRoutines: 'Aucune séance prévue', rest: 'Jour de repos', planned: 'Prévue', completed: 'Terminée', active: 'En cours', paused: 'En pause', exercise: 'exercice', exercises: 'exercices', open: 'Ouvrir la séance', noCard: 'Votre carte du jour est dans Cubyfit', todayHabits: 'Habitudes du jour', anytime: 'À tout moment', more: 'de plus', allDoneDetail: 'Toutes les habitudes du jour sont faites', planHint: 'Planifiez une séance dans Cubyfit', restHint: 'La récupération fait partie du plan', completedHint: 'Séance enregistrée aujourd’hui', activeHint: 'Votre séance est en cours', pausedHint: 'Reprenez là où vous vous êtes arrêté', resume: 'Reprendre la séance', plannedAction: 'Ouvrir la séance', hiddenNames: 'Noms masqués dans les réglages des widgets', noHabitsYet: 'Ajoutez votre première habitude dans Cubyfit', habitsToday: 'Habitudes du jour', nextHabit: 'Prochaine habitude', next: 'Suivante', left: 'restantes', toGo: 'restantes', toGoToday: 'restantes aujourd’hui', of: 'sur', habitsWord: 'habitudes', privateName: 'Habitude', Body: 'Corps', Mind: 'Esprit', Routine: 'Routine', kcalLeft: 'kcal restantes', kcalOver: 'kcal en trop', kcalToday: 'kcal aujourd’hui', ofWord: 'sur', setTarget: 'Définissez votre objectif calorique dans Cubyfit', resumeShort: 'Reprendre', dailyQuote: 'Citation du jour', rectInvite: 'Ouvrez Cubyfit pour vos cartes du jour', inlineInvite: 'Motivation du jour prête', todaysWorkout: 'Séance du jour', thisWeek: 'Cette semaine', sessionsWord: 'séances', sessionWord: 'séance', thisWeekWord: 'cette semaine', start: 'Démarrer', view: 'Voir', openTrain: 'Ouvrir', create: 'Créer', set: 'série', sets: 'séries', last: 'dernière', today: 'Aujourd’hui', yesterday: 'hier', todayLower: 'aujourd’hui', daysAgo: 'jours', moreExercises: 'exercices de plus', workoutPlanned: 'Séance prévue', noRoutinesTitle: 'Aucune routine', noRoutinesHint: 'Créez une routine dans Cubyfit', doneThisWeek: 'faites cette semaine' },
  ar: { nutrition: 'التغذية', habits: 'العادات', workout: 'التمرين', motivation: 'التحفيز', signedOut: 'سجّل الدخول لعرض يومك', unavailable: 'افتح Cubyfit للتحديث', stale: 'افتح Cubyfit لعرض اليوم', hidden: 'مخفي في إعدادات الأدوات', kcal: 'سعرة', consumed: 'المستهلكة', target: 'الهدف', remaining: 'المتبقية', over: 'فوق الهدف', protein: 'بروتين', carbs: 'كربوهيدرات', fat: 'دهون', done: 'مكتملة', noHabits: 'لا عادات مجدولة', allDone: 'أحسنت اليوم', keepGoing: 'واصل التقدم', noRoutines: 'لا تمرين مخطط', rest: 'يوم راحة', planned: 'مخطط', completed: 'مكتمل', active: 'جارٍ', paused: 'متوقف مؤقتًا', exercise: 'تمرين', exercises: 'تمارين', open: 'افتح التمرين', noCard: 'بطاقتك اليومية في Cubyfit', todayHabits: 'عادات اليوم', anytime: 'أي وقت', more: 'أخرى', allDoneDetail: 'اكتملت كل عادات اليوم', planHint: 'خطّط لتمرين في Cubyfit', restHint: 'الراحة جزء من الخطة', completedHint: 'تم تسجيل تمرين اليوم', activeHint: 'تمرينك جارٍ الآن', pausedHint: 'تابع من حيث توقفت', resume: 'متابعة التمرين', plannedAction: 'افتح التمرين', hiddenNames: 'الأسماء مخفية في إعدادات الأدوات', noHabitsYet: 'أضف عادتك الأولى في Cubyfit', habitsToday: 'عادات اليوم', nextHabit: 'العادة التالية', next: 'التالية', left: 'متبقية', toGo: 'متبقية', toGoToday: 'متبقية اليوم', of: 'من', habitsWord: 'عادات', privateName: 'عادة', Body: 'الجسم', Mind: 'العقل', Routine: 'الروتين', kcalLeft: 'سعرة متبقية', kcalOver: 'سعرة زائدة', kcalToday: 'سعرة اليوم', ofWord: 'من', setTarget: 'حدّد هدف السعرات في Cubyfit', resumeShort: 'متابعة', dailyQuote: 'اقتباس اليوم', rectInvite: 'افتح Cubyfit لبطاقات اليوم', inlineInvite: 'تحفيز اليوم جاهز', todaysWorkout: 'تمرين اليوم', thisWeek: 'هذا الأسبوع', sessionsWord: 'جلسات', sessionWord: 'جلسة', thisWeekWord: 'هذا الأسبوع', start: 'ابدأ', view: 'عرض', openTrain: 'فتح', create: 'إنشاء', set: 'مجموعة', sets: 'مجموعات', last: 'الأخير', today: 'اليوم', yesterday: 'أمس', todayLower: 'اليوم', daysAgo: 'أيام', moreExercises: 'تمارين أخرى', workoutPlanned: 'تمرين مخطط', noRoutinesTitle: 'لا توجد روتينات', noRoutinesHint: 'أنشئ روتينًا في Cubyfit', doneThisWeek: 'مكتملة هذا الأسبوع' },
} as const;

const safe = (value: string | null | undefined, max = 72) => (value ?? '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, max);
const finite = (value: number | null | undefined) => Number.isFinite(value) ? Math.max(0, value ?? 0) : 0;
const ratio = (value: number) => Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0));
const locale = (language: Language) => language === 'fr' ? 'fr-FR' : language === 'ar' ? 'ar-u-nu-arab' : 'en-US';
const number = (value: number, language: Language, digits = 0) => new Intl.NumberFormat(locale(language), { maximumFractionDigits: digits }).format(finite(value));
/** "Fri 4 Dec" in the user's language (local calendar day). */
const weekdayDay = (day: string, language: Language) => validDay(day) ? new Intl.DateTimeFormat(locale(language), { weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(`${day}T12:00:00`)) : '';
const shortDay = (day: string, language: Language) => validDay(day) ? new Intl.DateTimeFormat(locale(language), { day: 'numeric', month: 'short' }).format(new Date(`${day}T12:00:00`)) : '';
const themeFor = (style: Style, appearance: Appearance): WidgetTheme => widgetTheme(style, appearance);
const base = (kind: WidgetKind, state: WidgetState, day: string, language: Language, theme: WidgetTheme): WidgetBase => {
  const copy = dictionary[language];
  const title = copy[kind];
  return { state, day, dayLabel: shortDay(day, language), title, message: state === 'signedOut' ? copy.signedOut : state === 'hidden' ? copy.hidden : state === 'stale' ? copy.stale : state === 'unavailable' ? copy.unavailable : '', refreshMessage: copy.stale, accessibility: title, theme, rtl: language === 'ar', url: `betterday:///${kind === 'workout' ? 'workouts' : kind}` };
};

/** Small Nutrition widget shortcut: the Nutrition tab opens its existing Add food sheet (see nutrition.tsx). */
export const NUTRITION_ADD_URL = 'betterday:///nutrition?add=food';
const emptySelection: HabitSelection = { items: [], more: '' };
/** Localized "12 days" for the streak chip (Arabic uses its dual/plural forms). */
function streakLabel(days: number, language: Language) {
  if (days <= 0) return '';
  const n = number(days, language);
  if (language === 'fr') return `${n} ${days === 1 ? 'jour' : 'jours'}`;
  if (language === 'ar') return days === 1 ? 'يوم واحد' : days === 2 ? 'يومان' : days <= 10 ? `${n} أيام` : `${n} يومًا`;
  return `${n} ${days === 1 ? 'day' : 'days'}`;
}
const emptyHabitDesign = (language: Language) => {
  const copy = dictionary[language];
  return { countRatio: 0, toGo: '', toGoToday: '', nextLabel: '', nextHeading: copy.nextHabit, inline: '', streak: '', privateName: copy.privateName, segments: { small: [], wide: [] }, legend: [] };
};
const emptyPhrase: MotivationPhrase = { text: '', fontSize: 14, uppercase: false, showCategory: false, accent: '', category: '' };

export function neutralSnapshots(state: Exclude<WidgetState, 'ready'>, day = dayKey(), language: Language = 'en', style: Style = 'volt', appearance: Appearance = 'shore'): WidgetSnapshots {
  const theme = themeFor(style, appearance);
  const n = (kind: WidgetKind) => base(kind, state, day, language, theme);
  return {
    nutrition: { ...n('nutrition'), consumed: '—', target: '—', balance: '—', balanceLabel: '', ratio: 0, macros: [], kcalLabel: dictionary[language].kcal, calories: 'noTarget', left: '—', leftLabel: '', of: '', goalHint: '', addUrl: NUTRITION_ADD_URL },
    habits: { ...n('habits'), title: dictionary[language].habitsToday, done: '—', total: '—', ratio: 0, percent: '', heading: dictionary[language].habitsToday, anytime: dictionary[language].anytime, celebration: '', allDone: false, namesShown: false, small: emptySelection, medium: emptySelection, large: emptySelection, ...emptyHabitDesign(language) },
    workout: { ...n('workout'), phase: 'none', name: '', status: '', count: '', exercises: [], detail: '', action: '', kicker: dictionary[language].todaysWorkout, summary: '', weekTitle: dictionary[language].thisWeek, week: [], weekBold: '', weekRest: '', weekLarge: '', weekRatio: 0, weekCount: '', last: '', preview: [], more: '', actionUrl: '', lockTitle: '', lockLine: '', namesShown: false, today: dictionary[language].today },
    motivation: { ...n('motivation'), phrase: '', attribution: '', category: '', small: emptyPhrase, medium: emptyPhrase, large: emptyPhrase, rect: emptyPhrase, inline: '', inlinePhrase: false, background: { square: null, landscape: null }, dailyLabel: dictionary[language].dailyQuote, dateLabel: '' },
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
  const macros: NutritionMacro[] = (['protein', 'carbs', 'fat'] as const).map(key => {
    const goal = target && target[key] > 0 ? target[key] : null;
    return { label: copy[key], value: `${number(consumed[key], language, 1)} g`, target: goal ? `${number(goal, language, 1)} g` : '—', ratio: progressRatio(consumed[key], goal), amount: number(consumed[key], language), hasTarget: !!goal };
  });
  // Same rules as the Nutrition screen headline (calorieHeadline): left ≥ 0, otherwise "over"; never negative.
  const calories: NutritionSnapshot['calories'] = !kcalTarget ? 'noTarget' : balance.over ? 'over' : balance.amount === 0 ? 'reached' : 'left';
  const nutrition: NutritionSnapshot = {
    ...b('nutrition'), consumed: number(consumed.kcal, language), target: kcalTarget ? number(kcalTarget, language) : '—', balance: number(balance.amount, language), balanceLabel: kcalTarget ? (balance.over ? copy.over : copy.remaining) : copy.consumed, ratio: progressRatio(consumed.kcal, kcalTarget), macros, kcalLabel: copy.kcal,
    calories, left: number(balance.amount, language), leftLabel: calories === 'noTarget' ? copy.kcalToday : calories === 'over' ? copy.kcalOver : copy.kcalLeft,
    of: kcalTarget ? `${copy.ofWord} ${number(kcalTarget, language)} ${copy.kcal}` : '', goalHint: calories === 'noTarget' ? copy.setTarget : '', addUrl: NUTRITION_ADD_URL,
  };
  nutrition.accessibility = `${copy.nutrition}: ${nutrition.consumed} ${copy.kcal}, ${copy.target} ${nutrition.target} ${copy.kcal}. ${macros.map(m => `${m.label} ${m.value}`).join(', ')}`;

  // Habits: one order everywhere (timed by time, then anytime, manual order for ties), then a
  // size-specific selection. Counts and the overall ratio always cover every applicable habit.
  const due = orderTodayHabits(input.habits.filter(h => h.owner_id === input.ownerId && scheduled(h, day)));
  const names = input.showNames;
  const items: WidgetHabitItem[] = due.map(habit => {
    const row = input.progress.find(p => p.habit_id === habit.id && p.day === day);
    const complete = habit.habit_type === 'quantity' ? quantityDone(habit, row) : input.completions.some(c => c.habit_id === habit.id && c.day === day);
    const progress = habit.habit_type === 'quantity' ? `${number(row?.amount ?? 0, language, 2)} / ${number(dayTarget(habit, row), language, 2)} ${safe(row?.unit_snapshot || habit.unit, 12)}`.trim() : '';
    // Private by default: without the names toggle nothing identifies the habit (name, icon,
    // category colour, time or quantity). Only its progress ring remains.
    return {
      name: names ? safe(habit.name, 34) : '', time: names ? habitTimeLabel(habit, input.hour12 ?? false) : '', progress: names ? progress : '',
      symbol: names ? habitSymbol(habit.icon, habit.category) : '', group: names ? habitGroup(habit.category) : 'Routine',
      done: complete, ratio: ratio(habitRatio(habit, row, complete)),
    };
  });
  const done = items.filter(item => item.done).length;
  const overall = items.length ? ratio(items.reduce((sum, item) => sum + item.ratio, 0) / items.length) : 0;
  const more = (count: number) => count > 0 ? `+${number(count, language)} ${copy.more}` : '';
  const select = (pick: { items: WidgetHabitItem[]; more: number }): HabitSelection => ({ items: pick.items, more: more(pick.more) });
  const allDone = items.length > 0 && done === items.length;
  const left = items.length - done;
  // Same streak the dashboard shows ("N day streak"): best current run among active, non-quota habits.
  const owned = input.habits.filter(h => h.owner_id === input.ownerId && !h.archived);
  const streakDays = Math.max(0, ...owned.filter(h => h.frequency !== 'quota').map(h => habitStreak(h, input.completions.filter(c => c.habit_id === h.id), day).current));
  const n = (value: number) => number(value, language);
  const habits: HabitsSnapshot = {
    ...b('habits'), title: copy.habitsToday, done: n(done), total: n(items.length), ratio: overall,
    percent: `${n(Math.round(overall * 100))}%`, heading: copy.habitsToday, anytime: copy.anytime, celebration: copy.allDoneDetail, allDone, namesShown: names,
    small: select(smallHabitSelection(items)), medium: select(mediumHabitSelection(items)), large: select(largeHabitSelection(items)),
    message: !owned.length ? copy.noHabitsYet : !items.length ? copy.noHabits : allDone ? copy.allDone : names ? copy.keepGoing : copy.hiddenNames,
    countRatio: items.length ? done / items.length : 0,
    toGo: `${n(left)} ${copy.toGo}`, toGoToday: `${n(left)} ${copy.toGoToday}`, nextLabel: `${copy.next} · ${n(left)} ${copy.left}`, nextHeading: copy.nextHabit,
    inline: `${n(done)} ${copy.of} ${n(items.length)} ${copy.habitsWord}`,
    streak: streakLabel(streakDays, language), privateName: copy.privateName,
    // Private mode already publishes every habit as the neutral group, so colours reveal nothing.
    segments: { small: segmentBar(items, SEGMENT_LIMIT.small), wide: segmentBar(items, SEGMENT_LIMIT.wide) },
    legend: names ? habitLegend(items).map(group => ({ group, label: copy[group] })) : [],
  };
  habits.accessibility = `${copy.habits}: ${habits.done} / ${habits.total} ${copy.done}. ${allDone ? copy.allDoneDetail : habits.message}`;

  const prefs = new Map(input.preferences.map(row => [row.key, row.value]));
  const routines = input.routines.filter(r => r.owner_id === input.ownerId);
  const routineIds = new Set(routines.map(r => r.id));
  const weeklyPlan = parseGymSchedule(prefs.get(gymSchedulePreferenceKey));
  const overrides = parseGymOverrides(prefs.get(gymOverridesPreferenceKey));
  const plan = resolveDayPlan(weeklyPlan, day, input.restDays, routineIds, overrides);
  const routine = plan?.kind === 'routine' ? routines.find(r => r.id === plan.routineId) : undefined;
  const links = routine ? input.routineLinks.filter(link => link.routine_id === routine.id).sort((x, y) => x.position - y.position) : [];
  const exerciseById = new Map(input.exercises.map(exercise => [exercise.id, exercise]));
  const training = input.workouts.filter(w => w.owner_id === input.ownerId && w.completed);
  const completed = training.filter(w => w.day === day).sort((x, y) => (x.started_at ?? '').localeCompare(y.started_at ?? '')).at(-1);
  const active = input.openWorkout?.owner_id === input.ownerId && (input.openWorkout.session_status === 'running' || input.openWorkout.session_status === 'paused') ? input.openWorkout : null;
  const phase: WorkoutSnapshot['phase'] = active ? (active.session_status === 'paused' ? 'paused' : 'active') : completed ? 'completed' : plan?.kind === 'rest' ? 'rest' : routine ? 'planned' : routines.length ? 'none' : 'noRoutines';
  const status = { active: copy.active, paused: copy.paused, completed: copy.completed, rest: copy.rest, planned: copy.planned, none: copy.noRoutines, noRoutines: copy.noRoutinesTitle }[phase];
  const detail = { active: copy.activeHint, paused: copy.pausedHint, completed: copy.completedHint, rest: copy.restHint, planned: '', none: copy.planHint, noRoutines: copy.noRoutinesHint }[phase];
  // "Show habit and exercise names" off: no routine, session or exercise names, no planned weights.
  const named = input.showNames;
  const sessionName = active?.name || completed?.name || routine?.name || '';
  const title = phase === 'rest' ? copy.rest : phase === 'none' ? copy.noRoutines : phase === 'noRoutines' ? copy.noRoutinesTitle
    : named && sessionName ? sessionName : phase === 'planned' ? copy.workoutPlanned : status;
  const wn = (value: number) => number(value, language);
  // Planned sets exactly as the Train screen reads them (routine targets preference, position-aligned).
  const targets = routine ? decodeRoutineTargets(prefs.get(routineSetsPreferenceKey(routine.id)), links.map(link => link.exercise_id)) : [];
  const setCount = targets.reduce((sum, sets) => sum + Math.max(1, sets.length), 0);
  const summary = routine && (phase === 'planned' || phase === 'active' || phase === 'paused' || phase === 'completed')
    ? [`${wn(links.length)} ${links.length === 1 ? copy.exercise : copy.exercises}`, ...(links.length ? [`${wn(setCount)} ${setCount === 1 ? copy.set : copy.sets}`] : [])].join(' · ')
    : detail;
  const format = (value: number, digits = 0) => number(value, language, digits);
  const preview: WorkoutPreviewRow[] = routine && named ? links.slice(0, 4).map((link, index) => {
    const exercise = exerciseById.get(link.exercise_id);
    return { n: wn(index + 1), name: safe(exercise?.name, 40), detail: safe(setSummary(targets[index] ?? [], exercise?.metric, format, { set: copy.set, sets: copy.sets }), 30) };
  }) : [];
  const hiddenCount = Math.max(0, links.length - preview.length);
  const nextName = routine && named && hiddenCount === 1 ? safe(exerciseById.get(links[4]?.exercise_id ?? '')?.name, 32) : '';
  const moreLine = !routine || !named || !hiddenCount ? '' : nextName ? `+1 ${copy.more} · ${nextName}` : `+${wn(hiddenCount)} ${copy.moreExercises}`;
  // This week, from the Train calendar rules (Monday-first, plan in force for past days).
  const calendar = workoutCalendarData(training, input.restDays, weeklyPlan, routineIds, overrides, parseGymPlanHistory(prefs.get(gymPlanHistoryPreferenceKey)));
  const routineName = new Map(routines.map(r => [r.id, r.name]));
  const week = workoutWeek(day, calendar, {
    language, activeToday: !!active,
    nameOf: (on, routineId) => !named ? '' : routineId ? routineName.get(routineId) ?? '' : training.find(w => w.day === on)?.name ?? '',
  });
  const weekBold = week.planned ? `${wn(week.donePlanned)} ${copy.of} ${wn(week.planned)}` : wn(week.doneDays);
  const weekRest = week.planned ? copy.sessionsWord : (week.doneDays === 1 ? copy.sessionWord : copy.sessionsWord);
  // Last completed session before today (a session today is already the headline).
  const previous = training.filter(w => w.day < day).sort((x, y) => x.day.localeCompare(y.day) || (x.started_at ?? '').localeCompare(y.started_at ?? '')).at(-1);
  const ago = previous ? daysBetweenKeys(previous.day, day) : 0;
  const when = ago === 1 ? copy.yesterday : `${wn(ago)} ${copy.daysAgo}`;
  const last = previous ? `${copy.last}: ${named ? `${safe(previous.name, 24)}, ` : ''}${when}` : '';
  const trainUrl = 'betterday:///workouts';
  // An id outside the URL allow-list falls back to the plain Train tab instead of dropping the publish.
  const idOk = (id: string | undefined): id is string => !!id && /^[A-Za-z0-9_-]{1,64}$/.test(id);
  const actionUrl = phase === 'planned' && idOk(routine?.id) ? `${trainUrl}?routine=${routine.id}`
    : (phase === 'active' || phase === 'paused') && idOk(active?.id) ? `${trainUrl}?session=${active.id}`
    : phase === 'completed' && idOk(completed?.id) ? `${trainUrl}?workout=${completed.id}`
    : phase === 'noRoutines' ? 'betterday:///routine-form' : trainUrl;
  const workout: WorkoutSnapshot = {
    ...b('workout'), phase, name: safe(title, 48), status,
    count: routine && !active && !completed ? `${wn(links.length)} ${links.length === 1 ? copy.exercise : copy.exercises}` : '',
    exercises: preview.slice(0, 3).map(row => row.name).filter(Boolean), detail,
    action: phase === 'planned' ? copy.start : phase === 'active' || phase === 'paused' ? copy.resumeShort : phase === 'completed' ? copy.view : phase === 'noRoutines' ? copy.create : phase === 'none' ? copy.openTrain : '',
    kicker: copy.todaysWorkout, summary: safe(summary, 60), weekTitle: copy.thisWeek, week: week.days, weekBold, weekRest,
    weekLarge: week.planned ? copy.thisWeekWord : weekRest, weekRatio: week.planned ? week.donePlanned / week.planned : 0,
    weekCount: week.planned ? `${wn(week.donePlanned)}/${wn(week.planned)}` : wn(week.doneDays),
    last: safe(last, 60), preview, more: safe(moreLine, 60), actionUrl, url: actionUrl,
    lockTitle: safe(title, 48), lockLine: safe([summary && phase !== 'rest' && phase !== 'none' && phase !== 'noRoutines' ? `${wn(links.length)} ${links.length === 1 ? copy.exercise : copy.exercises}` : '', week.planned ? `${weekBold} ${copy.doneThisWeek}` : ''].filter(Boolean).join(' · '), 60),
    namesShown: named, today: copy.today,
  };
  workout.accessibility = `${copy.workout}: ${workout.name}. ${status}. ${workout.summary}. ${copy.thisWeek}: ${weekBold} ${weekRest}`;

  const resolved = resolveDeck(input.deck, day, input.ownerId, catalogIds()).state;
  const permitted = visibleIds(resolved, input.isPremium);
  // Stable daily card within the Free/Pro slice; each size gets a complete phrase that fits it,
  // preferring the same card for both sizes (see pickMotivation).
  const start = permitted.length ? hashSeed(`${input.ownerId}|${day}|widget`) % permitted.length : 0;
  const cards = permitted.map(id => motivationCard(id)).filter((card): card is NonNullable<typeof card> => !!card);
  const startIndex = cards.length ? Math.min(start, cards.length - 1) : 0;
  const textOf = (card: NonNullable<ReturnType<typeof motivationCard>>) => safe(card.text[language] ?? card.text.en, 220);
  const mediumPick = pickMotivation(cards, startIndex, textOf, language, 'medium');
  const mediumIndex = mediumPick ? cards.indexOf(mediumPick.card) : startIndex;
  const smallPick = pickMotivation(cards, mediumIndex, textOf, language, 'small');
  const largePick = pickMotivation(cards, mediumIndex, textOf, language, 'large');
  const rectPick = pickMotivation(cards, mediumIndex, textOf, language, 'rect');
  const card = mediumPick?.card ?? null;
  const phrase = card ? textOf(card) : copy.noCard;
  const asPhrase = (pick: typeof mediumPick, family: 'small' | 'medium' | 'large' | 'rect'): MotivationPhrase => pick
    ? { text: textOf(pick.card), fontSize: pick.fit.fontSize, uppercase: false, showCategory: pick.fit.showCategory, accent: safe(safeAccent(textOf(pick.card), pick.card.accent?.[language]), 120), category: safe(localize(pick.card.category, language), 24) }
    : { text: copy.noCard, fontSize: { small: 14, medium: 17, large: 22, rect: 13 }[family], uppercase: false, showCategory: false, accent: '', category: '' };
  // Inline accessory: the first permitted card (from today's) whose complete phrase fits one line;
  // otherwise the invitation to open today's cards. A phrase is never cut there.
  const inlineCard = cards.length ? [...cards.slice(mediumIndex), ...cards.slice(0, mediumIndex)].find(item => fitsInline(textOf(item), language)) : undefined;
  const motivation: MotivationSnapshot = {
    ...b('motivation'), phrase, attribution: card?.attribution ? safe(card.attribution, 48) : '', category: card ? safe(localize(card.category, language), 24) : '',
    small: asPhrase(smallPick, 'small'), medium: asPhrase(mediumPick, 'medium'), large: asPhrase(largePick, 'large'), rect: rectPick && !rectPick.fit.fits ? { ...emptyPhrase, text: copy.rectInvite, fontSize: 13 } : asPhrase(rectPick, 'rect'),
    inline: inlineCard ? textOf(inlineCard) : copy.inlineInvite, inlinePhrase: !!inlineCard,
    // Decorative, public and account-independent: same for Free and Pro, stable all day.
    background: { square: motivationBackground(day, input.style, 'square'), landscape: motivationBackground(day, input.style, 'landscape') },
    dailyLabel: copy.dailyQuote, dateLabel: weekdayDay(day, language),
  };
  motivation.accessibility = `${copy.motivation}: ${phrase}`;
  return { nutrition, habits, workout, motivation };
}

export function nextLocalMidnight(now = new Date()) { return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0); }
export function staleForTomorrow(current: WidgetSnapshots, language: Language, appearance: Appearance) {
  return neutralSnapshots('stale', addDays(current.nutrition.day, 1), language, current.nutrition.theme.style, appearance);
}
/** Fixed tab URLs, the Nutrition Add food shortcut, routine creation and the Train tab with one id (validated in-app against the signed-in account). */
export function validWidgetUrl(value: string) {
  return /^(betterday:\/\/\/(nutrition|habits|workouts|motivation|routine-form))$/.test(value) || value === NUTRITION_ADD_URL || /^betterday:\/\/\/workouts\?(routine|workout|session)=[A-Za-z0-9_-]{1,64}$/.test(value);
}

const HEX = /^#[0-9A-F]{6}([0-9A-F]{2})?$/;
function validPalette(p: WidgetTheme['light']) {
  const colours = [p.start, p.mid, p.end, p.dot, p.fg, p.muted, p.accent, p.onAccent, p.track, p.chip, p.chipInk, p.protein, p.carbs, p.fat, p.kcalStart, p.kcalEnd, p.plus, p.plusInk, p.wStart, p.wEnd, p.wFg, p.wMuted, p.wAccent, p.wOnAccent, p.wTrack, p.wLine, p.mAccent, ...Object.values(p.groups).flatMap(g => [g.solid, g.ink, g.soft, g.softInk])];
  return colours.every(colour => HEX.test(colour));
}
const validSymbol = (symbol: string) => symbol === '' || /^[a-z0-9.]{1,40}$/.test(symbol);

export function validateSnapshots(value: WidgetSnapshots): boolean {
  for (const kind of widgetKinds) {
    const row = value[kind];
    if (!row || !validWidgetUrl(row.url) || !validDay(row.day) || row.title.length > 80 || row.dayLabel.length > 40 || row.message.length > 100 || row.accessibility.length > 400) return false;
    if (!row.theme || !validPalette(row.theme.light) || !validPalette(row.theme.dark)) return false;
  }
  const validRatio = (n: number) => Number.isFinite(n) && n >= 0 && n <= 1;
  const h = value.habits;
  const validSegments = (list: WidgetSegment[], max: number) => list.length <= max && list.every(segment => validRatio(segment.ratio) && ['Body', 'Mind', 'Routine'].includes(segment.group));
  const validItems = (selection: HabitSelection, max: number) => selection.items.length <= max && selection.more.length <= 30 &&
    selection.items.every(item => item.name.length <= 34 && item.progress.length <= 60 && item.time.length <= 12 && validSymbol(item.symbol) && validRatio(item.ratio));
  const phrase = (p: MotivationPhrase) => p.text.length <= 220 && Number.isFinite(p.fontSize) && p.fontSize >= 10 && p.fontSize <= 30 && p.accent.length <= 120 && (p.accent === '' || p.text.includes(p.accent)) && p.category.length <= 24;
  const m = value.motivation;
  const validBackground = (bg: MotivationBackground | null) => bg === null || (MOTIVATION_ASSETS.has(bg.asset) && ['leading', 'trailing'].includes(bg.align) && ['light', 'medium', 'strong'].includes(bg.scrim));
  return validRatio(value.nutrition.ratio) && validRatio(h.ratio) && value.nutrition.addUrl === NUTRITION_ADD_URL && value.nutrition.left.length <= 20 && value.nutrition.goalHint.length <= 80 &&
    value.nutrition.macros.length <= 3 && value.nutrition.macros.every(m => validRatio(m.ratio) && m.amount.length <= 12 && (m.hasTarget || m.ratio === 0) && m.label.length <= 30 && m.value.length <= 30 && m.target.length <= 30) &&
    validItems(h.small, HABIT_CAPACITY.small) && validRatio(h.countRatio) && validSegments(h.segments.small, SEGMENT_LIMIT.small) && validSegments(h.segments.wide, SEGMENT_LIMIT.wide) &&
    h.legend.length <= 3 && h.inline.length <= 60 && h.streak.length <= 24 && h.nextLabel.length <= 60 && validItems(h.medium, HABIT_CAPACITY.medium) && validItems(h.large, HABIT_CAPACITY.large) &&
    value.workout.name.length <= 48 && value.workout.exercises.length <= 3 && value.workout.week.length <= 7 && value.workout.preview.length <= 4 && validRatio(value.workout.weekRatio) && (value.workout.actionUrl === '' || validWidgetUrl(value.workout.actionUrl)) && value.workout.week.every(d => d.letter.length <= 4 && d.label.length <= 8) && value.workout.preview.every(r => r.name.length <= 40 && r.detail.length <= 30) && value.workout.exercises.every(name => name.length <= 32) && value.workout.detail.length <= 80 &&
    value.motivation.phrase.length <= 220 && value.motivation.attribution.length <= 48 && value.motivation.category.length <= 24 && phrase(value.motivation.small) && phrase(value.motivation.medium) && phrase(m.large) && phrase(m.rect) && m.inline.length <= 60 && validBackground(m.background.square) && validBackground(m.background.landscape) && m.dateLabel.length <= 40;
}
