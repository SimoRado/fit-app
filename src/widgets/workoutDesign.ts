/**
 * Pure presentation rules for the Workout widgets (no React Native, no native modules). The isolated
 * widget layouts only receive their results through the snapshot.
 *
 * - Week: the Train screen's own calendar rules (`workoutDayStatus`, Monday-first `weekStart`), so
 *   the widget never keeps a second workout calendar.
 * - Sessions: "done of planned" counts planned days with at least one completed session (several
 *   sessions on one day count once). Unplanned sessions are shown on their day but never inflate the
 *   planned count; with no planned day the summary falls back to the plain session count.
 * - Exercise preview: the routine's real order and planned sets (`training.routine-sets.v1:<id>`),
 *   summarised truthfully: equal values once, differing values as a range, missing values omitted.
 */
import { addDays, weekStart } from '../core/date';
import { workoutDayStatus, type WorkoutCalendarData } from '../core/workoutCalendar';
import type { TargetSet } from '../core/routineDraft';
import type { Exercise, Language } from '../core/types';

export type WorkoutDayMark = 'done' | 'today' | 'active' | 'planned' | 'missed' | 'rest' | 'open';
export type WorkoutWeekDay = { label: string; letter: string; mark: WorkoutDayMark };

const locale = (language: Language) => language === 'fr' ? 'fr-FR' : language === 'ar' ? 'ar-u-nu-arab' : 'en-US';
const at = (day: string) => new Date(`${day}T12:00:00`);

/** First letter or digit of a routine name, uppercased for the locale; '' when there is none (emoji only…). */
export function routineInitial(name: string | null | undefined, language: Language = 'en') {
  const match = /[\p{L}\p{N}]/u.exec(name ?? '');
  return match ? match[0].toLocaleUpperCase(locale(language)) : '';
}

/**
 * The seven days of the current Monday-first week with their state.
 * `nameOf(day)` returns the routine/workout name used for the day's initial ('' hides it).
 */
export function workoutWeek(today: string, data: WorkoutCalendarData, options: {
  language: Language; activeToday: boolean; nameOf: (day: string, routineId: string | null) => string;
}) {
  const start = weekStart(today);
  const narrow = new Intl.DateTimeFormat(locale(options.language), { weekday: 'narrow' });
  let planned = 0, donePlanned = 0, doneDays = 0;
  const days: WorkoutWeekDay[] = [];
  for (let index = 0; index < 7; index++) {
    const day = addDays(start, index);
    const status = workoutDayStatus(day, today, data);
    const routineId = status.plan?.kind === 'routine' ? status.plan.routineId : null;
    if (routineId) planned++;
    if (status.workouts > 0) { doneDays++; if (routineId) donePlanned++; }
    const mark: WorkoutDayMark = status.kind === 'done' ? 'done'
      : day === today && options.activeToday ? 'active'
      : status.kind === 'rest' ? 'rest'
      : status.kind === 'missed' ? (routineId ? 'missed' : 'open')
      : status.kind === 'planned' ? (day === today ? 'today' : 'planned')
      : 'open';
    const showsLetter = mark === 'done' || mark === 'today' || mark === 'active' || mark === 'planned' || mark === 'missed';
    days.push({ label: narrow.format(at(day)), letter: showsLetter ? routineInitial(options.nameOf(day, routineId), options.language) : '', mark });
  }
  return { days, planned, donePlanned, doneDays };
}

/** "45 s", "2 min", "1:30". */
function durationLabel(seconds: number, format: (value: number) => string) {
  if (seconds < 60) return `${format(seconds)} s`;
  if (seconds % 60 === 0) return `${format(seconds / 60)} min`;
  return `${format(Math.floor(seconds / 60))}:${String(seconds % 60).padStart(2, '0')}`;
}
/** Equal values once, otherwise "min–max"; '' unless every set has the value (never invented). */
function span(values: (number | null)[], format: (value: number) => string) {
  if (!values.length || values.some(value => value === null)) return '';
  const numbers = values as number[];
  const low = Math.min(...numbers), high = Math.max(...numbers);
  return low === high ? format(low) : `${format(low)}–${format(high)}`;
}

/**
 * Compact planned-set summary for one exercise, e.g. "3 × 12 · 40 kg", "3 × 8–12 · 20–25 kg",
 * "3 × 45 s", "4 sets", or '' with no planned sets. Weights only for weighted movements (kg, the
 * unit training data is stored and shown in).
 */
export function setSummary(sets: readonly TargetSet[], metric: Exercise['metric'] | undefined, format: (value: number, digits?: number) => string, words: { set: string; sets: string }) {
  const count = sets.length;
  if (!count) return '';
  const head = (detail: string) => detail ? `${format(count)} × ${detail}` : `${format(count)} ${count === 1 ? words.set : words.sets}`;
  if (metric === 'duration') return head(span(sets.map(set => set.durationSec), seconds => durationLabel(seconds, format)));
  const reps = head(span(sets.map(set => set.reps), value => format(value)));
  const weight = metric === 'weight_reps' || metric === undefined ? span(sets.map(set => set.weightKg), value => format(value, 2)) : '';
  return weight && !/^0(\.0+)?$/.test(weight) ? `${reps} · ${weight} kg` : reps;
}

/** Whole local days between two day keys (b − a). */
export function daysBetweenKeys(a: string, b: string) {
  return Math.round((at(b).getTime() - at(a).getTime()) / 86_400_000);
}
