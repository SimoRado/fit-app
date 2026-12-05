/**
 * Habits widget design data (pure snapshot logic): category-coloured segmented bar, quantity fills,
 * compact fallback, legend, streak, lock-screen copy, privacy, account isolation and all four themes.
 * Layout rendering itself is covered by widgets-render.test.ts.
 */
import { describe, expect, it } from 'vitest';
import type { Habit, HabitCompletion, HabitProgress } from '../src/core/types';
import { groupColors } from '../src/ui/habitGroupColors';
import { getAppearancePalette } from '../src/ui/theme';
import { buildWidgetSnapshots, neutralSnapshots, validateSnapshots, type WidgetInput } from '../src/widgets/model';
import { SEGMENT_LIMIT, habitLegend, resolveWidgetPalette, segmentBar, toHex, widgetTheme } from '../src/widgets/widgetDesign';

const day = '2026-12-04';
const owner = 'profile-one';
const habit = (id: string, partial: Partial<Habit> = {}): Habit => ({
  id, owner_id: owner, name: id, description: '', category: 'Body', icon: 'drop', frequency: 'daily', days: '', weekly_target: 7,
  start_date: '2026-01-01', archived: 0, reminder_time: null, created_at: '2026-01-01T00:00:00Z', sort_order: 0, ...partial,
});
const at = (time: string) => ({ reminder_times: JSON.stringify([time]) });
const done = (id: string, on = day): HabitCompletion => ({ id: `c-${id}-${on}`, habit_id: id, day: on, created_at: on });
const amount = (id: string, value: number, target: number, unit: string): HabitProgress => ({ id: `p-${id}`, habit_id: id, day, amount: value, target_snapshot: target, unit_snapshot: unit, updated_at: day });
const input = (changes: Partial<WidgetInput> = {}): WidgetInput => ({
  day, language: 'en', style: 'volt', appearance: 'shore', showData: true, showNames: true, ownerId: owner, isPremium: false,
  habits: [], completions: [], progress: [], foods: [], nutritionTarget: null, workouts: [], openWorkout: null, routines: [], routineLinks: [], exercises: [], preferences: [], restDays: [], deck: null,
  ...changes,
});

/** The reference day: 6 habits, 3 done, Water 1,500 / 2,000 ml. */
const reference = () => {
  const habits = [
    habit('Exercise', { ...at('18:00'), category: 'Body', sort_order: 1 }),
    habit('Sleep', { ...at('23:00'), category: 'Routine', sort_order: 2 }),
    habit('Water', { category: 'Body', habit_type: 'quantity', target_value: 2000, unit: 'ml', sort_order: 3 }),
    habit('Wake up', { ...at('07:00'), category: 'Routine', sort_order: 4 }),
    habit('Read', { ...at('08:00'), category: 'Mind', sort_order: 5 }),
    habit('Meditate', { ...at('09:00'), category: 'Mind', sort_order: 6 }),
  ];
  return { habits, completions: [done('Wake up'), done('Read'), done('Meditate')], progress: [amount('Water', 1500, 2000, 'ml')] };
};

describe('segmented daily bar', () => {
  it('one segment per scheduled habit, in the day’s order, with category and real fill', () => {
    const out = buildWidgetSnapshots(input(reference())).habits;
    // Order: 07:00 Wake up, 08:00 Read, 09:00 Meditate, 18:00 Exercise, 23:00 Sleep, then anytime Water.
    expect(out.large.items.map(item => item.name)).toEqual(['Wake up', 'Read', 'Meditate', 'Exercise', 'Sleep', 'Water']);
    expect(out.segments.wide).toEqual([
      { group: 'Routine', ratio: 1 }, { group: 'Mind', ratio: 1 }, { group: 'Mind', ratio: 1 },
      { group: 'Body', ratio: 0 }, { group: 'Routine', ratio: 0 }, { group: 'Body', ratio: 0.75 },
    ]);
    expect(out.segments.small).toEqual(out.segments.wide);
    expect([out.done, out.total, out.countRatio]).toEqual(['3', '6', 0.5]);
    // 75 % water is not completion.
    expect(out.large.items[5]).toMatchObject({ done: false, ratio: 0.75, progress: '1,500 / 2,000 ml' });
    expect([out.toGo, out.toGoToday, out.nextLabel, out.inline]).toEqual(['3 to go', '3 to go today', 'Next · 3 left', '3 of 6 habits']);
  });

  it('a quantity habit counts as done only at its target, and over-target is capped at a full segment', () => {
    const water = habit('Water', { habit_type: 'quantity', target_value: 2000, unit: 'ml' });
    const full = buildWidgetSnapshots(input({ habits: [water], progress: [amount('Water', 2500, 2000, 'ml')] })).habits;
    expect(full.segments.wide).toEqual([{ group: 'Body', ratio: 1 }]);
    expect([full.done, full.allDone]).toEqual(['1', true]);
  });

  it('zero habits draw no segments; many habits stay within readable limits via the documented fallback', () => {
    expect(buildWidgetSnapshots(input()).habits.segments).toEqual({ small: [], wide: [] });
    const many = Array.from({ length: 30 }, (_, i) => habit(`h${i}`, { sort_order: i, category: i < 15 ? 'Body' : 'Mind' }));
    const out = buildWidgetSnapshots(input({ habits: many, completions: many.slice(0, 10).map(h => done(h.id)) })).habits;
    expect(out.segments.small).toHaveLength(SEGMENT_LIMIT.small);
    expect(out.segments.wide).toHaveLength(SEGMENT_LIMIT.wide);
    // Counts are never derived from the compact bar.
    expect([out.done, out.total]).toEqual(['10', '30']);
    expect(validateSnapshots(buildWidgetSnapshots(input({ habits: many })))).toBe(true);
  });

  it('compact fallback buckets keep order, average fill and the dominant category', () => {
    const items = [
      { group: 'Body' as const, ratio: 1 }, { group: 'Body' as const, ratio: 0 },
      { group: 'Mind' as const, ratio: 1 }, { group: 'Mind' as const, ratio: 1 },
      { group: 'Routine' as const, ratio: 0.5 }, { group: 'Routine' as const, ratio: 0.5 },
    ];
    expect(segmentBar(items, 3)).toEqual([{ group: 'Body', ratio: 0.5 }, { group: 'Mind', ratio: 1 }, { group: 'Routine', ratio: 0.5 }]);
    expect(segmentBar(items, 6)).toEqual(items);
    expect(segmentBar([{ group: 'Body', ratio: Number.NaN }, { group: 'Mind', ratio: 4 }], 5)).toEqual([{ group: 'Body', ratio: 0 }, { group: 'Mind', ratio: 1 }]);
  });

  it('legend lists the categories actually present, in bar order, localized', () => {
    expect(habitLegend([{ group: 'Routine' }, { group: 'Mind' }, { group: 'Routine' }])).toEqual(['Routine', 'Mind']);
    expect(buildWidgetSnapshots(input(reference())).habits.legend).toEqual([{ group: 'Routine', label: 'Routine' }, { group: 'Mind', label: 'Mind' }, { group: 'Body', label: 'Body' }]);
    expect(buildWidgetSnapshots(input({ ...reference(), language: 'fr' })).habits.legend.map(entry => entry.label)).toEqual(['Routine', 'Esprit', 'Corps']);
    expect(buildWidgetSnapshots(input({ ...reference(), language: 'ar' })).habits.legend.map(entry => entry.label)).toEqual(['الروتين', 'العقل', 'الجسم']);
  });
});

describe('selection per size', () => {
  it('small: the first incomplete habit; medium: open first then completed; large: first eight in place', () => {
    const out = buildWidgetSnapshots(input(reference())).habits;
    expect(out.small.items.map(item => item.name)).toEqual(['Exercise']);
    expect(out.medium.items.map(item => item.name)).toEqual(['Exercise', 'Sleep', 'Water', 'Wake up']);
    expect(out.medium.items.map(item => item.done)).toEqual([false, false, false, true]);
    expect(out.large.items).toHaveLength(6);
    expect(out.large.more).toBe('');
  });

  it('large: more than eight habits shows the first eight and a localized overflow count', () => {
    const many = Array.from({ length: 11 }, (_, i) => habit(`h${i}`, { sort_order: i }));
    const out = buildWidgetSnapshots(input({ habits: many, completions: [done('h0'), done('h3')] })).habits;
    expect(out.large.items.map(item => item.name)).toEqual(['h0', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'h7']);
    expect(out.large.items[0].done).toBe(true);
    expect(out.large.more).toBe('+3 more');
  });
});

describe('themes: Volt/Lotus family × iPhone light/dark', () => {
  for (const style of ['volt', 'lotus'] as const) for (const appearance of ['shore', 'deep'] as const) for (const scheme of ['light', 'dark'] as const) {
    it(`${style} app ${appearance === 'shore' ? 'light' : 'dark'} + iPhone ${scheme} → ${style} ${scheme}`, () => {
      const theme = buildWidgetSnapshots(input({ ...reference(), style, appearance })).habits.theme;
      const palette = resolveWidgetPalette(theme, scheme);
      const app = getAppearancePalette(scheme === 'light' ? 'shore' : 'deep', style);
      expect(palette).toEqual(scheme === 'light' ? widgetTheme(style, 'shore').light : widgetTheme(style, 'deep').dark);
      // Category colours come from the app's own category palette.
      for (const group of ['Body', 'Mind', 'Routine'] as const) expect(palette.groups[group].solid).toBe(toHex(groupColors(app, group).solid));
      expect(palette.fg).toBe(toHex(app.text));
      for (const colour of [palette.chip, palette.chipInk]) expect(colour).toMatch(/^#[0-9A-F]{6}([0-9A-F]{2})?$/);
    });
  }

  it('the four variants differ: Volt light uses the lime chip, Lotus light a lilac chip, dark ones a translucent wash', () => {
    expect(widgetTheme('volt', 'shore').light.chip).toBe('#DFFF1F');
    expect(widgetTheme('lotus', 'shore').light.chip).toBe('#E6D6FA');
    expect(widgetTheme('volt', 'deep').dark.chip).toMatch(/^#FFFFFF[0-9A-F]{2}$/);
    expect(widgetTheme('lotus', 'deep').dark.chip).toHaveLength(9);
  });
});

describe('streak', () => {
  it('matches the dashboard streak (best current run of non-quota habits); empty when zero', () => {
    const walk = habit('walk', { start_date: '2026-11-28' });
    const quota = habit('quota', { frequency: 'quota', weekly_target: 1, start_date: '2026-01-01' });
    const days = ['2026-11-28', '2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03'];
    const out = buildWidgetSnapshots(input({ habits: [walk, quota], completions: [...days.map(d => done('walk', d)), ...days.map(d => done('quota', d))] })).habits;
    // Today not done yet: the run in progress (6) is kept, as in the app.
    expect(out.streak).toBe('6 days');
    expect(buildWidgetSnapshots(input({ habits: [walk] })).habits.streak).toBe('');
    expect(buildWidgetSnapshots(input({ habits: [walk], completions: [done('walk')], language: 'fr' })).habits.streak).toBe('1 jour');
    expect(buildWidgetSnapshots(input({ habits: [walk], completions: [...days.map(d => done('walk', d))], language: 'ar' })).habits.streak).toBe('٦ أيام');
  });
});

describe('privacy and account isolation', () => {
  it('names hidden: no names, times, quantities or categories in segments, legend or lock-screen copy', () => {
    const out = buildWidgetSnapshots(input({ ...reference(), showNames: false })).habits;
    const serialized = JSON.stringify(out);
    for (const name of ['Exercise', 'Water', 'Meditate', '18:00', '1,500', 'ml']) expect(serialized).not.toContain(name);
    expect(out.legend).toEqual([]);
    expect(new Set(out.segments.wide.map(segment => segment.group))).toEqual(new Set(['Routine']));
    // Progress still reads correctly from fill alone.
    expect(out.segments.wide.map(segment => segment.ratio)).toEqual([1, 1, 1, 0, 0, 0.75]);
    expect(out.inline).toBe('3 of 6 habits');
  });

  it('daily data hidden / signed out / stale: neutral content with no progress', () => {
    for (const out of [buildWidgetSnapshots(input({ ...reference(), showData: false })).habits, neutralSnapshots('signedOut', day).habits, neutralSnapshots('stale', day, 'ar').habits]) {
      expect(out.segments).toEqual({ small: [], wide: [] });
      expect([out.inline, out.streak, out.countRatio, out.legend.length]).toEqual(['', '', 0, 0]);
      expect(out.small.items).toEqual([]);
    }
  });

  it('another account’s habits, completions and streak never leak into the snapshot', () => {
    const mine = habit('mine');
    const theirs = habit('theirs', { owner_id: 'other-profile', name: 'Their secret' });
    const out = buildWidgetSnapshots(input({ habits: [mine, theirs], completions: [done('theirs'), done('theirs', '2026-12-03')] })).habits;
    expect([out.total, out.done, out.streak]).toEqual(['1', '0', '']);
    expect(out.segments.wide).toHaveLength(1);
    expect(JSON.stringify(out)).not.toContain('Their secret');
  });
});
