import { describe, expect, it } from 'vitest';
import { reconcileCoveredTab, selectedTabKey, shouldNavigateTab } from '../src/core/tabSelection';

describe('committed tab selection', () => {
  it('keeps the highlighted tab aligned with displayed content during navigation', () => {
    expect(selectedTabKey('home')).toBe('home');
    expect(selectedTabKey('home', 'habits')).toBe('habits'); // matching cold-route skeleton is visible
    expect(selectedTabKey('habits')).toBe('habits');
    expect(selectedTabKey(undefined)).toBe('');
  });

  it('uses the latest committed destination after rapid presses', () => {
    expect(shouldNavigateTab(0, 3, false)).toBe(true);
    expect(shouldNavigateTab(0, 2, false)).toBe(true);
    const latest = { key: 'nutrition' };
    expect(reconcileCoveredTab('habits', latest)).toBe(latest);
    expect(reconcileCoveredTab('nutrition', latest)).toBeNull();
    expect(selectedTabKey('nutrition')).toBe('nutrition');
    expect(selectedTabKey('home', null)).toBe('home'); // warm route keeps real content
  });

  it('does not navigate for a repeated or prevented press', () => {
    expect(shouldNavigateTab(2, 2, false)).toBe(false);
    expect(shouldNavigateTab(2, 3, true)).toBe(false);
  });
});
