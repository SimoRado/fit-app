import { describe, expect, it } from 'vitest';
import { setTabTransition, tabEntranceOffset, takeTabTransition } from '../src/core/tabTransition';

describe('bottom tab content entrance', () => {
  it('enters from the direction of the actual tab order', () => {
    expect(tabEntranceOffset('index', 'nutrition', false)).toBe(22);
    expect(tabEntranceOffset('habits', 'nutrition', false)).toBe(-22);
    expect(tabEntranceOffset('workouts', 'progress', false)).toBe(22);
    expect(tabEntranceOffset('progress', 'index', false)).toBe(-22);
    expect(tabEntranceOffset('index', 'nutrition', true)).toBe(-22);
    expect(tabEntranceOffset('habits', 'nutrition', true)).toBe(22);
    expect(tabEntranceOffset('index', 'nutrition', false, true)).toBe(0);
    expect(tabEntranceOffset('nutrition', 'nutrition', false)).toBe(0);
    expect(tabEntranceOffset('profile', 'nutrition', false)).toBe(0);
  });

  it('only lets the newest warm destination animate once', () => {
    setTabTransition('nutrition', 22);
    setTabTransition('habits', 22);
    expect(takeTabTransition('nutrition')).toBe(0);
    expect(takeTabTransition('habits')).toBe(22);
    expect(takeTabTransition('habits')).toBe(0);
  });

  it('clears entrance for cold skeletons and selected-tab taps', () => {
    setTabTransition('nutrition', 22);
    setTabTransition('progress', 0);
    expect(takeTabTransition('nutrition')).toBe(0);
    expect(takeTabTransition('progress')).toBe(0);
  });
});
