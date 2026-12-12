import { nutritionScore, targetForDay } from './nutritionCalendar';
import type { OverallRange } from '../data/overallProgress';

export type OverallDay = { percent: number; shade: 0 | 1 | 2 | 3; nutrition: number | null; habits: number | null; training: number };
const zero = { kcal: 0, protein: 0, carbs: 0, fat: 0 };
const clamp = (value: number) => Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : 0;

/** Nearest of the four displayed intensities; the percentage itself stays unrounded. */
export function overallShade(percent: number): 0 | 1 | 2 | 3 {
  const value = clamp(percent);
  return value < 16.5 ? 0 : value < 50 ? 1 : value < 83.5 ? 2 : 3;
}

/** A missing goal contributes zero, never free completion. Pre-account and future days are neutral. */
export function overallDay(day: string, today: string, started: string | null, range: OverallRange): OverallDay | null {
  if (day > today || !started || day < started) return null;
  const totals = range.nutrition.get(day);
  const nutritionRaw = nutritionScore(totals ?? zero, !!totals?.entries, targetForDay(range.targets, day))?.percent ?? null;
  const nutrition = nutritionRaw === null ? null : clamp(nutritionRaw);
  const habitRow = range.habits.get(day);
  const habits = habitRow?.eligible ? clamp(habitRow.percent) : null;
  const training = range.workouts.has(day) || range.rest.has(day) ? 100 : 0;
  const percent = ((nutrition ?? 0) + (habits ?? 0) + training) / 3;
  return { percent, shade: overallShade(percent), nutrition, habits, training };
}
