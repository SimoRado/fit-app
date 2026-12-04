import { describe, expect, it } from 'vitest';
import { reconcilePendingTabKey, visualTabKey } from '../src/core/tabSelection';

describe('immediate tab selection state', () => {
  it('acknowledges a pressed destination before navigator state commits', () => {
    expect(visualTabKey('home', 'nutrition')).toBe('nutrition');
    expect(reconcilePendingTabKey('home', 'nutrition')).toBe('nutrition');
  });

  it('returns control to the navigator as soon as it commits', () => {
    expect(reconcilePendingTabKey('nutrition', 'nutrition')).toBeNull();
    expect(visualTabKey('nutrition', null)).toBe('nutrition');
  });

  it('keeps the most recent rapid press visible, then returns to the committed route when a transition fails', () => {
    let pending: string | null = 'nutrition';
    expect(visualTabKey('home', pending)).toBe('nutrition');
    pending = 'progress';
    expect(visualTabKey('home', pending)).toBe('progress');
    // The timeout/failure path clears intent; it never changes navigation.
    pending = reconcilePendingTabKey('home', null);
    expect(visualTabKey('home', pending)).toBe('home');
  });
});
