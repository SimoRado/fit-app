import { db } from './db';
import { nutritionDayTotals, nutritionTargets, type NutritionTarget } from './nutrition';
import { trainingDaysRangeQuery } from './queries';
import type { HistoryDay } from '../core/habitHistory';
import type { NutritionDayTotals } from '../core/nutritionCalendar';

export type OverallRange = {
  nutrition: Map<string, NutritionDayTotals>;
  habits: Map<string, HistoryDay>;
  workouts: Set<string>;
  rest: Set<string>;
  targets: NutritionTarget[];
};

/** Four bounded local reads and the small target history, independent of the number of days. */
export async function overallProgressRange(ownerId: string, from: string, to: string): Promise<OverallRange> {
  const database = await db();
  const [nutrition, habits, workouts, rest, targets] = await Promise.all([
    nutritionDayTotals(from, to),
    database.getAllAsync<HistoryDay>('SELECT day,status,source,eligible,completed,percent FROM habit_days WHERE owner_id=? AND day BETWEEN ? AND ? ORDER BY day', ownerId, from, to),
    database.getAllAsync<{ day: string }>(trainingDaysRangeQuery, ownerId, from, to),
    database.getAllAsync<{ day: string }>('SELECT day FROM rest_days WHERE owner_id=? AND day BETWEEN ? AND ?', ownerId, from, to),
    nutritionTargets(),
  ]);
  return {
    nutrition: new Map(nutrition.map(row => [row.day, row])),
    habits: new Map(habits.map(row => [row.day, row])),
    workouts: new Set(workouts.map(row => row.day)),
    rest: new Set(rest.map(row => row.day)),
    targets,
  };
}
