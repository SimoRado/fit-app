/**
 * Pure Home dashboard summaries. Every value is derived from rules other screens already own, so Home
 * can never disagree with them:
 *   - week calendar      → `overallDay` (the Overall progress month/year calendars on Home);
 *   - workout card       → `workoutDayStatus` (the Train calendar's status priority);
 *   - habits             → `scheduled` + completions / quantity progress (the Habits tab);
 *   - weight             → `dailyWeights` + `weightGoal` ("since start", as on the Weight screen);
 *   - calories           → `calorieHeadline` (the Nutrition tab, remaining mode).
 * Nothing here reads storage, so the module is unit-tested without SQLite.
 */
import { overallDay } from './overallProgress';
import { weekDays } from './weekCalendar';
import { scheduled } from './logic';
import { dailyWeights } from './weightChart';
import { weightGoal } from './weightPolicy';
import { workoutDayStatus, type WorkoutCalendarData, type WorkoutDayKind } from './workoutCalendar';
import { calorieHeadline, sumNutrients, type CalorieDisplay, type Meal, type Nutrients } from './nutrition';
import { MEAL_ORDER } from './nutritionDashboard';
import type { Habit, HabitCompletion, HabitProgress, Language, WeightEntry, Workout } from './types';
import type { OverallRange } from '../data/overallProgress';

/** Home weeks start on Monday, like the Train calendar and its widget. */
export const HOME_WEEK_STARTS_ON = 1 as const;

export type WeekDaySummary = {
  day: string;
  /** 0–1 overall progress; null when there is nothing honest to show (future, before the account, locked, not loaded). */
  value: number | null;
  future: boolean;
  /** Earlier month hidden by the Free plan (same rule as the month calendar). */
  locked: boolean;
};

export type WeekSummary = { days: WeekDaySummary[]; average: number | null; counted: number };

/**
 * Seven days of overall progress for the week containing `anchor`. The weekly figure is the mean of the
 * days that have a value — the same averaging the year calendar uses for its month summaries.
 */
export function weekSummary(anchor: string, today: string, started: string | null, range: OverallRange | null, canSee: (day: string) => boolean): WeekSummary {
  const days = weekDays(anchor, HOME_WEEK_STARTS_ON).map(day => {
    const future = day > today;
    const locked = !future && !canSee(day);
    const value = future || locked || !range ? null : overallDay(day, today, started, range);
    return { day, value: value ? value.percent / 100 : null, future, locked };
  });
  const values = days.map(day => day.value).filter((value): value is number => value !== null);
  return { days, average: values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null, counted: values.length };
}

export type HabitItem = { habit: Habit; complete: boolean; progress: HabitProgress | undefined };

/** Today's due habits with completion, exactly as the Habits tab counts them. */
export function habitItemsFor(habits: readonly Habit[], completions: readonly HabitCompletion[], progress: readonly HabitProgress[], day: string): HabitItem[] {
  return habits.filter(habit => !habit.archived && scheduled(habit, day)).map(habit => {
    const row = progress.find(item => item.habit_id === habit.id && item.day === day);
    const complete = habit.habit_type === 'quantity'
      ? !!row && row.amount >= row.target_snapshot
      : completions.some(item => item.habit_id === habit.id && item.day === day);
    return { habit, complete, progress: row };
  });
}

export type HabitsState = 'none' | 'none-due' | 'all-done' | 'open';
export function habitsState(activeHabits: number, items: readonly HabitItem[]): HabitsState {
  if (activeHabits === 0) return 'none';
  if (items.length === 0) return 'none-due';
  return items.every(item => item.complete) ? 'all-done' : 'open';
}

export type WorkoutCardState =
  | { kind: 'active'; paused: boolean; name: string; completedSets: number; totalSets: number }
  | { kind: 'done'; names: string[]; durationMin: number | null }
  | { kind: 'planned'; routineId: string; oneOff: boolean }
  | { kind: 'rest'; oneOff: boolean }
  | { kind: 'missed'; routineId: string | null }
  | { kind: 'unplanned' };

/**
 * What the Home workout card shows for `day`. The status comes from `workoutDayStatus`, so Home and the
 * Train calendar always agree; an in-progress session (today only) is shown first because Train also
 * shows it above everything else. Unplanned days are never called rest days.
 */
export function workoutCardState(day: string, today: string, data: WorkoutCalendarData, completed: readonly Pick<Workout, 'day' | 'name' | 'duration_min'>[], open: { name: string; session_status?: string | null; completed_sets: number; total_sets: number } | null): WorkoutCardState {
  if (open && day === today) return { kind: 'active', paused: open.session_status === 'paused', name: open.name, completedSets: open.completed_sets, totalSets: open.total_sets };
  const status = workoutDayStatus(day, today, data);
  const kind: WorkoutDayKind = status.kind;
  if (kind === 'done') {
    const sessions = completed.filter(item => item.day === day);
    const minutes = sessions.reduce((sum, item) => sum + (item.duration_min ?? 0), 0);
    return { kind: 'done', names: sessions.map(item => item.name), durationMin: minutes > 0 ? minutes : null };
  }
  if (kind === 'rest') return { kind: 'rest', oneOff: status.plan?.kind === 'rest' ? status.plan.oneOff : false };
  if (kind === 'planned') return status.plan?.kind === 'routine' ? { kind: 'planned', routineId: status.plan.routineId, oneOff: !!status.plan.oneOff } : { kind: 'unplanned' };
  if (kind === 'missed') return { kind: 'missed', routineId: status.plan?.kind === 'routine' ? status.plan.routineId : null };
  return { kind: 'unplanned' };
}

export type WeightSummary = { latestKg: number; latestDay: string; changeKg: number | null } | null;

/** Latest daily weigh-in and the Weight screen's "since start" change (shown only with 2+ weigh-ins and a start weight). */
export function weightSummary(entries: readonly WeightEntry[], startWeight: number | null | undefined): WeightSummary {
  const daily = dailyWeights(entries);
  const latest = daily.at(-1);
  if (!latest) return null;
  const changeKg = startWeight != null && Number.isFinite(startWeight) && daily.length > 1 ? weightGoal(startWeight, latest.kg, null).change : null;
  return { latestKg: latest.kg, latestDay: latest.day, changeKg };
}

/** Goals counted by the Daily progress card: tracks with a goal for the day, and those fully met. */
export function goalsMet(values: readonly (number | null)[]) {
  const counted = values.filter((value): value is number => value !== null && Number.isFinite(value));
  return { met: counted.filter(value => value >= 1).length, total: counted.length };
}

export type CalorieSummary = {
  consumed: number;
  target: number | null;
  headline: { value: number; label: string; over: boolean };
  /** Per-meal kcal in the fixed legend order, and each meal's share of the bar (0–1, scaled to the target or to the total when over). */
  segments: { meal: Meal; kcal: number; share: number }[];
};

/** Home legend order (reference): Breakfast, Lunch, Snacks, Dinner — the same order Nutrition uses. */
export const HOME_MEAL_ORDER: readonly Meal[] = MEAL_ORDER;

/**
 * Calorie headline and meal segments, shared by Home and Nutrition (one implementation). `mode` is the
 * Nutrition "calorie summary shows" preference; Home always shows calories left.
 */
export function calorieSummary(entries: readonly (Nutrients & { meal: Meal })[], target: number | null, mode: CalorieDisplay = 'remaining'): CalorieSummary {
  const goal = target !== null && Number.isFinite(target) && target > 0 ? target : null;
  const consumed = sumNutrients([...entries]).kcal;
  const scale = Math.max(goal ?? 0, consumed);
  const kcalOf = (meal: Meal) => sumNutrients(entries.filter(entry => entry.meal === meal)).kcal;
  return {
    consumed,
    target: goal,
    headline: calorieHeadline(consumed, goal, mode),
    segments: HOME_MEAL_ORDER.map(meal => { const kcal = kcalOf(meal); return { meal, kcal, share: scale > 0 ? kcal / scale : 0 }; }),
  };
}

// ---------------------------------------------------------------------------
// Copy with counts. Plural rules come from Intl.PluralRules; the words are kept here so they are tested.

const plural = (language: Language, count: number) => new Intl.PluralRules(language === 'ar' ? 'ar' : language === 'fr' ? 'fr' : 'en').select(count);
const localeOf = (language: Language) => language === 'fr' ? 'fr-FR' : language === 'ar' ? 'ar-u-nu-arab' : 'en-US';
export const formatCount = (value: number, language: Language, digits = 0) => new Intl.NumberFormat(localeOf(language), { maximumFractionDigits: digits, minimumFractionDigits: digits }).format(value);

export function streakText(count: number, language: Language) {
  const n = formatCount(count, language);
  if (language === 'fr') return plural('fr', count) === 'one' ? `${n} jour de suite` : `${n} jours de suite`;
  if (language === 'ar') {
    switch (plural('ar', count)) {
      case 'one': return 'سلسلة يوم واحد';
      case 'two': return 'سلسلة يومين';
      case 'few': return `سلسلة ${n} أيام`;
      default: return `سلسلة ${n} يومًا`;
    }
  }
  return `${n} day streak`;
}

export function daysTrackedText(count: number, language: Language) {
  const n = formatCount(count, language);
  if (language === 'fr') return plural('fr', count) === 'one' ? `Moyenne sur ${n} jour` : `Moyenne sur ${n} jours`;
  if (language === 'ar') {
    switch (plural('ar', count)) {
      case 'one': return 'المتوسط خلال يوم واحد';
      case 'two': return 'المتوسط خلال يومين';
      case 'few': return `المتوسط خلال ${n} أيام`;
      default: return `المتوسط خلال ${n} يومًا`;
    }
  }
  return count === 1 ? 'Average of 1 day so far' : `Average of ${n} days so far`;
}

export function goalsMetText(met: number, total: number, language: Language) {
  const a = formatCount(met, language), b = formatCount(total, language);
  if (language === 'fr') return `${a} sur ${b} objectif${total > 1 ? 's' : ''} atteint${met > 1 ? 's' : ''}`;
  if (language === 'ar') return `${a} من ${b} أهداف مكتملة`;
  return `${a} of ${b} goal${total === 1 ? '' : 's'} met`;
}

export function exercisesText(count: number, language: Language) {
  const n = formatCount(count, language);
  if (language === 'fr') return plural('fr', count) === 'one' ? `${n} exercice` : `${n} exercices`;
  if (language === 'ar') return plural('ar', count) === 'one' ? 'تمرين واحد' : plural('ar', count) === 'two' ? 'تمرينان' : `${n} تمارين`;
  return count === 1 ? '1 exercise' : `${n} exercises`;
}

export function sessionsDoneText(count: number, language: Language) {
  const n = formatCount(count, language);
  if (language === 'fr') return `${n} séances terminées`;
  if (language === 'ar') return plural('ar', count) === 'two' ? 'جلستان مكتملتان' : `${n} جلسات مكتملة`;
  return `${n} sessions completed`;
}
