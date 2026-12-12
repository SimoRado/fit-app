import { addDays } from './date';

/** The Home dashboard retains its recent-day data window when a calendar date is selected. */
export const HOME_LOOKBACK_DAYS = 30;
export const homeEarliestDay = (today: string) => addDays(today, -HOME_LOOKBACK_DAYS);
export const homeDaySelectable = (day: string, today: string) => day <= today && day >= homeEarliestDay(today);

/** Clamp a selected dashboard day after midnight or an account date change. */
export function clampHomeDay(day: string, today: string) {
  const earliest = homeEarliestDay(today);
  return day > today ? today : day < earliest ? earliest : day;
}
