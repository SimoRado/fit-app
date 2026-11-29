import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DEFAULT_REST_SECONDS, REST_PREFERENCE_KEY, adjustRestEndsAt, clampRestSeconds, formatRestSeconds, parseRestSeconds, restIntervalEndsAt } from '../src/core/restTimer';

const read = (path: string) => readFileSync(path, 'utf8');
const form = read('src/app/workout-form.tsx');
const finish = form.slice(form.indexOf('async function finishLiveWorkout'), form.indexOf('function discardWorkout'));

describe('finishing a live workout', () => {
  it('persists first, then leaves for Train with the workout screen removed from the stack', () => {
    expect(finish.indexOf('await repo.persistWorkoutSession(workout')).toBeLessThan(finish.indexOf("router.dismissTo('/(tabs)/workouts')"));
    expect(finish).not.toContain('router.back()');
  });
  it('never shows the "Opening workout…" placeholder after a successful finish', () => {
    expect(finish).not.toContain('setReady(false)');
    expect(finish).not.toContain('setDraft(candidate)');
  });
  it('ignores repeated taps and navigates once', () => {
    expect(finish).toContain('if (saving || finishedRef.current || finishLock.current) return;');
    expect(finish).toContain('if (left) return;');
    expect(finish).toContain('setTimeout(leave, 600)');
  });
  it('keeps the session and its sets when the save fails', () => {
    const tryBlock = finish.slice(0, finish.indexOf('} catch (error) { message(error); }'));
    // Completion state is only set after the save resolves.
    expect(tryBlock.indexOf('finishedRef.current = true')).toBeGreaterThan(tryBlock.indexOf('await repo.persistWorkoutSession'));
    expect(finish).toContain('finally { finishLock.current = false; setSaving(false); }');
  });
  it('stops the active rest timer and refreshes statistics through the existing change signal', () => {
    expect(finish).toContain('setRestEndsAt(null);');
    expect(finish).toContain('changed();');
  });
  it('sends a stale link to a finished session (Back, resumed card) to Train instead of reopening it', () => {
    expect(form).toContain("if (session && !id && bundle.workout.completed) { router.replace('/(tabs)/workouts'); return; }");
  });
  it('saves with an idempotent update inside one transaction (retry-safe, works offline)', () => {
    const db = read('src/data/db.ts');
    const persist = db.slice(db.indexOf('persistWorkoutSession: async'), db.indexOf('persistWorkoutSession: async') + 1200);
    expect(persist).toContain('withExclusiveTransactionAsync');
    expect(persist).toContain('UPDATE workouts SET');
  });
});

describe('default rest timer', () => {
  it('keeps the original 90 s when nothing is saved or the value is invalid', () => {
    expect(DEFAULT_REST_SECONDS).toBe(90);
    for (const value of [null, undefined, '', 'abc', '-30', '0']) expect(parseRestSeconds(value)).toBe(90);
  });
  it('reads a saved default and clamps it to 15 s – 10 min', () => {
    expect(parseRestSeconds('180')).toBe(180);
    expect(parseRestSeconds('5')).toBe(15);
    expect(parseRestSeconds('9999')).toBe(600);
    expect(clampRestSeconds(92)).toBe(90);
  });
  it('starts every new interval from the saved default', () => {
    expect(restIntervalEndsAt(1_000_000, 180)).toBe(1_180_000);
    expect(restIntervalEndsAt(2_000_000, 180)).toBe(2_180_000);
  });
  it('+15 / −15 change only the active interval, never below 5 s left or above 15 min', () => {
    const now = 1_000_000, endsAt = restIntervalEndsAt(now, 180);
    expect(adjustRestEndsAt(endsAt, 15, now)).toBe(endsAt + 15_000);
    expect(adjustRestEndsAt(endsAt, -15, now)).toBe(endsAt - 15_000);
    expect(adjustRestEndsAt(now + 6_000, -15, now)).toBe(now + 5_000);
    expect(adjustRestEndsAt(now + 899_000, 15, now)).toBe(now + 900_000);
    // The next set still starts at the default (adjustments never touch it).
    expect(restIntervalEndsAt(now, 180)).toBe(now + 180_000);
  });
  it('formats durations compactly', () => {
    expect(formatRestSeconds(45)).toBe('45 s');
    expect(formatRestSeconds(90)).toBe('1:30');
    expect(formatRestSeconds(300)).toBe('5:00');
  });
  it('is stored in the account-scoped preferences table and used by the workout screen', () => {
    const train = read('src/app/(tabs)/workouts.tsx');
    expect(train).toContain('await repo.setPreference(REST_PREFERENCE_KEY, String(seconds))');
    expect(form).toContain('restIntervalEndsAt(currentTimestamp(), restDefault.current)');
    expect(form).toContain('adjustRestEndsAt(value, delta, currentTimestamp())');
    expect(form).not.toContain('REST_SECONDS * 1000');
    expect(REST_PREFERENCE_KEY).toBe('workout.rest_seconds');
    expect(read('src/data/db.ts')).toContain("setPreference: async (key: string, value: string) => (await db()).runAsync('INSERT OR REPLACE INTO preferences");
  });
});
