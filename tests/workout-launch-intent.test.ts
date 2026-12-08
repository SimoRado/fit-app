import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';

vi.mock('expo-crypto', () => ({ randomUUID: vi.fn(() => `intent-${Math.random()}`) }));
import { consumeWorkoutLaunchIntent, issueWorkoutLaunchIntent } from '../src/core/workoutLaunchIntent';

describe('workout launch intent', () => {
  it('rejects an external route parameter and binds one in-app tap to owner and routine', () => {
    expect(consumeWorkoutLaunchIntent(undefined, 'account-a', null)).toBe(false);
    expect(consumeWorkoutLaunchIntent('forged', 'account-a', 'routine')).toBe(false);
    const token = issueWorkoutLaunchIntent('account-a', 'routine');
    expect(consumeWorkoutLaunchIntent(token, 'account-b', 'routine')).toBe(false);
    expect(consumeWorkoutLaunchIntent(token, 'account-a', 'routine')).toBe(false);
    const valid = issueWorkoutLaunchIntent('account-a', 'routine');
    expect(consumeWorkoutLaunchIntent(valid, 'account-a', null)).toBe(false);
    const second = issueWorkoutLaunchIntent('account-a', 'routine');
    expect(consumeWorkoutLaunchIntent(second, 'account-a', 'routine')).toBe(true);
    expect(consumeWorkoutLaunchIntent(second, 'account-a', 'routine')).toBe(false);
  });

  it('expires an unused launch token', () => {
    vi.useFakeTimers();
    try {
      const token = issueWorkoutLaunchIntent('account-a');
      vi.advanceTimersByTime(60_001);
      expect(consumeWorkoutLaunchIntent(token, 'account-a', null)).toBe(false);
    } finally { vi.useRealTimers(); }
  });
  it('gates the only workout creation call before any database write', () => {
    const source = readFileSync(new URL('../src/app/workout-form.tsx', import.meta.url), 'utf8');
    const guard = source.indexOf('consumeWorkoutLaunchIntent(launch, ownerId, routine ?? null)');
    const write = source.indexOf('repo.beginWorkoutSession(ownerId, routine ?? null)');
    expect(guard).toBeGreaterThan(0);
    expect(write).toBeGreaterThan(guard);
    expect(source).toContain("router.replace('/(tabs)/workouts')");
  });
});
