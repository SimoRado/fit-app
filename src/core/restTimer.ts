/**
 * Rest between sets.
 *
 * - The saved default (account-scoped `preferences` row) starts every new rest interval.
 *   Without one, the original 90 s applies. There are no per-routine or per-exercise rest values,
 *   so precedence is simply: saved default → 90 s.
 * - −15 / +15 only move the active interval's end time; they never change the saved default.
 * - Intervals are absolute timestamps, so time keeps counting correctly in the background.
 */
export const REST_PREFERENCE_KEY = 'workout.rest_seconds';
export const DEFAULT_REST_SECONDS = 90;
export const MIN_REST_SECONDS = 15;
export const MAX_REST_SECONDS = 600;
export const REST_PRESETS = [30, 60, 90, 120, 180, 300] as const;
/** How long "Rest over" stays on screen before the timer dismisses itself (Skip/OK closes it at once). */
export const REST_OVER_HOLD_MS = 4_000;
/** The active interval never drops below 5 s left or grows beyond 15 min. */
const MIN_REMAINING_MS = 5_000;
const MAX_REMAINING_MS = 15 * 60_000;

export function clampRestSeconds(seconds: number) {
  if (!Number.isFinite(seconds)) return DEFAULT_REST_SECONDS;
  return Math.min(MAX_REST_SECONDS, Math.max(MIN_REST_SECONDS, Math.round(seconds / 5) * 5));
}

/** Saved preference → seconds (missing or invalid values fall back to the original 90 s). */
export function parseRestSeconds(value: string | null | undefined) {
  if (value == null || value.trim() === '') return DEFAULT_REST_SECONDS;
  const seconds = Number(value);
  return Number.isFinite(seconds) && seconds > 0 ? clampRestSeconds(seconds) : DEFAULT_REST_SECONDS;
}

/** End time of a new rest interval, always from the saved default. */
export const restIntervalEndsAt = (nowMs: number, defaultSeconds: number) => nowMs + clampRestSeconds(defaultSeconds) * 1000;

/** Only an unfinished session may restore an active or briefly completed countdown. */
export function restoredRestEndsAt(endsAtMs: number | null | undefined, status: string | undefined, completed: number, nowMs: number) {
  if (completed || (status !== 'running' && status !== 'paused')) return null;
  if (endsAtMs == null || !Number.isSafeInteger(endsAtMs) || endsAtMs <= 0) return null;
  return endsAtMs + REST_OVER_HOLD_MS > nowMs ? endsAtMs : null;
}

/** −15 / +15 on the active interval only. */
export function adjustRestEndsAt(endsAtMs: number, deltaSeconds: number, nowMs: number) {
  return Math.min(nowMs + MAX_REMAINING_MS, Math.max(nowMs + MIN_REMAINING_MS, endsAtMs + deltaSeconds * 1000));
}

/** "1:30", "3:00", "45 s". */
export function formatRestSeconds(seconds: number) {
  return seconds < 60 ? `${seconds} s` : `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
