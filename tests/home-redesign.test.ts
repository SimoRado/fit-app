import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { perimeterStroke, roundedRectLength, roundedSquareOutline } from '../src/core/voltGeometry';
import {
  calorieSummary, daysTrackedText, goalsMet, goalsMetText, habitItemsFor, habitsState, streakText, weekSummary, weightSummary, workoutCardState,
} from '../src/core/homeSummary';
import { workoutCalendarData, workoutDayStatus } from '../src/core/workoutCalendar';
import { getAppearancePalette, type Palette } from '../src/ui/theme';
import type { OverallRange } from '../src/data/overallProgress';
import type { Habit, WeightEntry } from '../src/core/types';

const read = (path: string) => readFileSync(path, 'utf8');

describe('rounded-square perimeter progress', () => {
  const outline = roundedSquareOutline(40, 4, 12);
  it('starts at the top centre and runs clockwise around a rounded square', () => {
    expect(outline.d.startsWith('M20 2H')).toBe(true); // top centre, moving right (clockwise on screen)
    expect(outline.d).toContain('A12 12 0 0 1'); // sweep-flag 1 = clockwise corners
    expect(outline.d.endsWith('Z')).toBe(true);
    expect(outline.length).toBeCloseTo(roundedRectLength(36, 12), 6);
  });
  it('draws 0% as track only, 25/50/75% as that share of the perimeter, 100% as a closed seamless path', () => {
    expect(perimeterStroke(0, outline.length)).toEqual({ kind: 'none' });
    expect(perimeterStroke(null, outline.length)).toEqual({ kind: 'none' });
    expect(perimeterStroke(Number.NaN, outline.length)).toEqual({ kind: 'none' });
    for (const value of [0.25, 0.5, 0.75]) {
      const stroke = perimeterStroke(value, outline.length);
      expect(stroke.kind).toBe('partial');
      const [on, off] = (stroke as { dash: string }).dash.split(' ').map(Number);
      expect(on).toBeCloseTo(outline.length * value, 2);
      expect(off).toBeGreaterThan(outline.length); // a single dash: never repeats round the path
    }
    expect(perimeterStroke(1, outline.length)).toEqual({ kind: 'full' });
    expect(perimeterStroke(1.4, outline.length)).toEqual({ kind: 'full' });
  });
  it('keeps the visual centre empty and renders 100% without a dash pattern or round caps', () => {
    const kit = read('src/ui/voltKit.tsx');
    const component = kit.slice(kit.indexOf('export function RoundedSquareProgress('), kit.indexOf('/** `Horseshoe`'));
    expect(component).toContain("line.kind === 'full' && <Path d={outline.d} fill=\"none\" stroke={color} strokeWidth={stroke} strokeLinejoin=\"round\"/>");
    expect(component).not.toMatch(/<Text|Ionicons/);
    expect(component).toContain('fill="none"');
  });
});

const emptyRange = (): OverallRange => ({ nutrition: new Map(), habits: new Map(), workouts: new Set(), rest: new Set(), targets: [] });

describe('week calendar data', () => {
  const today = '2026-12-17'; // Thursday
  it('uses Monday-first weeks and never fabricates future completion', () => {
    const range = emptyRange();
    range.workouts.add('2026-12-14');
    range.rest.add('2026-12-15');
    const week = weekSummary(today, today, '2026-01-01', range, () => true);
    expect(week.days.map(day => day.day)).toEqual(['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20']);
    expect(week.days.slice(4).every(day => day.future && day.value === null)).toBe(true);
    // Training counts one third of overall progress, as in the month calendar.
    expect(week.days[0].value).toBeCloseTo(1 / 3, 5);
    expect(week.days[1].value).toBeCloseTo(1 / 3, 5);
    expect(week.days[2].value).toBe(0);
    expect(week.counted).toBe(4);
    expect(week.average).toBeCloseTo((2 / 3) / 4, 5);
  });
  it('handles year boundaries and days before the account began', () => {
    const week = weekSummary('2027-01-01', '2027-01-01', '2026-12-30', emptyRange(), () => true);
    expect(week.days[0].day).toBe('2026-12-28');
    expect(week.days[0].value).toBeNull(); // before the first record
    expect(week.days[2].value).toBe(0);
  });
  it('respects Pro history restrictions', () => {
    const week = weekSummary('2026-12-01', '2026-12-03', '2026-01-01', emptyRange(), day => day >= '2026-12-01');
    expect(week.days[0]).toMatchObject({ day: '2026-11-30', locked: true, value: null });
    expect(week.days[1].locked).toBe(false);
  });
});

describe('workout card follows the Train plan', () => {
  const today = '2026-12-17'; // Thursday (weekday 4)
  const routines = new Set(['chest', 'legs']);
  const plan = [{ weekday: 4, kind: 'routine' as const, routineId: 'chest' }, { weekday: 5, kind: 'rest' as const }];
  const done = { day: today, name: 'Chest', duration_min: 50, completed: 1 };
  const cases = [
    { label: 'weekly routine', data: workoutCalendarData([], [], plan, routines), day: today, kind: 'planned' },
    { label: 'one-off rest', data: workoutCalendarData([], [today], plan, routines), day: today, kind: 'rest' },
    { label: 'date exception (none)', data: workoutCalendarData([], [], plan, routines, new Map([[today, { day: today, kind: 'none' as const }]])), day: today, kind: 'unplanned' },
    { label: 'date exception (routine)', data: workoutCalendarData([], [], [], routines, new Map([[today, { day: today, kind: 'routine' as const, routineId: 'legs' }]])), day: today, kind: 'planned' },
    { label: 'nothing planned', data: workoutCalendarData([], [], [], routines), day: today, kind: 'unplanned' },
    { label: 'completed', data: workoutCalendarData([done], [], plan, routines), day: today, kind: 'done' },
    { label: 'past planned, not logged', data: workoutCalendarData([], [], plan, routines), day: '2026-12-10', kind: 'missed' },
    { label: 'deleted routine', data: workoutCalendarData([], [], plan, new Set()), day: today, kind: 'unplanned' },
  ];
  for (const item of cases) {
    it(`${item.label} → ${item.kind}, matching workoutDayStatus`, () => {
      const state = workoutCardState(item.day, today, item.data, item.kind === 'done' ? [done] : [], null);
      expect(state.kind).toBe(item.kind);
      const train = workoutDayStatus(item.day, today, item.data).kind;
      const expected = { planned: 'planned', rest: 'rest', done: 'done', missed: 'missed', unplanned: item.day === today ? 'pending' : 'open' }[item.kind];
      expect(train).toBe(expected);
    });
  }
  it('never labels an unplanned day as a rest day, and shows active sessions first today', () => {
    expect(workoutCardState(today, today, workoutCalendarData([], [], [], routines), [], null).kind).toBe('unplanned');
    const active = workoutCardState(today, today, workoutCalendarData([], [], plan, routines), [], { name: 'Push', session_status: 'paused', completed_sets: 3, total_sets: 9 });
    expect(active).toEqual({ kind: 'active', paused: true, name: 'Push', completedSets: 3, totalSets: 9 });
  });
  it('keeps several completed sessions visible', () => {
    const sessions = [done, { ...done, name: 'Run', duration_min: 20 }];
    expect(workoutCardState(today, today, workoutCalendarData(sessions, [], plan, routines), sessions, null)).toEqual({ kind: 'done', names: ['Chest', 'Run'], durationMin: 70 });
  });
});

describe('weight, habits, goals and calories', () => {
  const entry = (day: string, kg: number): WeightEntry => ({ id: day, owner_id: 'u', day, kg, note: '', created_at: `${day}T08:00:00Z` });
  it('uses the latest weigh-in and the Weight screen’s since-start change, honestly when missing', () => {
    expect(weightSummary([], 90)).toBeNull();
    expect(weightSummary([entry('2026-12-10', 88)], 90)).toEqual({ latestKg: 88, latestDay: '2026-12-10', changeKg: null });
    expect(weightSummary([entry('2026-12-10', 88), entry('2026-12-16', 86.9)], 90)?.changeKg).toBe(-3.1);
    expect(weightSummary([entry('2026-12-10', 88), entry('2026-12-16', 86.9)], null)?.changeKg).toBeNull();
  });
  it('distinguishes no habits, none due and done', () => {
    const habit = { id: 'h', archived: 0, frequency: 'days', days: '1', start_date: '2026-01-01', weekly_target: 1, habit_type: 'boolean' } as unknown as Habit;
    expect(habitsState(0, [])).toBe('none');
    const thursday = habitItemsFor([habit], [], [], '2026-12-17');
    expect(habitsState(1, thursday)).toBe('none-due');
    const monday = habitItemsFor([habit], [{ id: 'c', habit_id: 'h', day: '2026-12-14', created_at: '' }], [], '2026-12-14');
    expect(habitsState(1, monday)).toBe('all-done');
  });
  it('counts only goals that exist for the day', () => {
    expect(goalsMet([1, 0.5, null])).toEqual({ met: 1, total: 2 });
    expect(goalsMet([null, null, null])).toEqual({ met: 0, total: 0 });
  });
  it('summarises calories by meal without macros, including over target', () => {
    const rows = [{ meal: 'breakfast' as const, kcal: 450, protein: 1, carbs: 1, fat: 1 }, { meal: 'lunch' as const, kcal: 651, protein: 1, carbs: 1, fat: 1 }, { meal: 'snacks' as const, kcal: 100, protein: 1, carbs: 1, fat: 1 }];
    const under = calorieSummary(rows, 2280);
    expect(under.headline).toEqual({ value: 1079, label: 'kcal left', over: false });
    expect(under.segments.map(segment => segment.meal)).toEqual(['breakfast', 'lunch', 'snacks', 'dinner']);
    expect(under.segments[0].share).toBeCloseTo(450 / 2280, 6);
    const over = calorieSummary(rows, 1000);
    expect(over.headline.over).toBe(true);
    expect(over.segments.reduce((sum, segment) => sum + segment.share, 0)).toBeCloseTo(1, 6);
    expect(Object.keys(under)).not.toContain('protein');
  });
});

describe('localized counts', () => {
  it('pluralizes streaks and summaries in English, French and Arabic', () => {
    expect(streakText(1, 'en')).toBe('1 day streak');
    expect(streakText(1, 'fr')).toBe('1 jour de suite');
    expect(streakText(3, 'fr')).toBe('3 jours de suite');
    expect(streakText(1, 'ar')).toBe('سلسلة يوم واحد');
    expect(streakText(2, 'ar')).toBe('سلسلة يومين');
    expect(streakText(3, 'ar')).toContain('أيام');
    expect(daysTrackedText(1, 'en')).toBe('Average of 1 day so far');
    expect(goalsMetText(0, 2, 'en')).toBe('0 of 2 goals met');
    expect(goalsMetText(1, 1, 'en')).toBe('1 of 1 goal met');
  });
});

describe('dark shared navbar', () => {
  const rgb = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const lum = (hex: string) => { const [r, g, b] = rgb(hex).map(v => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
  for (const style of ['volt', 'lotus'] as const) for (const appearance of ['shore', 'abyss', 'deep'] as const) {
    it(`${style}/${appearance}: dark surface, bright active, readable inactive`, () => {
      const p: Readonly<Palette> = getAppearancePalette(appearance, style);
      expect(lum(p.navBackground)).toBeLessThan(0.05);
      expect(contrast(p.navOn, p.navBackground)).toBeGreaterThanOrEqual(7);
      expect(contrast(p.navOff, p.navBackground)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(p.navDot, p.navBackground)).toBeGreaterThanOrEqual(3);
      // Separated from the page in dark appearances.
      if (!p.light) expect(p.navBackground.toUpperCase()).not.toBe(p.bg.toUpperCase());
    });
  }
  it('keeps the navigation fixes in the shared bar', () => {
    const tabs = read('src/app/(tabs)/_layout.tsx');
    expect(tabs).toContain('selectedTabKey(committedKey, covered?.key) === route.key');
    expect(tabs).toContain('{covered && <TabTransitionCover route={covered.name}/>}');
    expect(tabs).toContain('<Tabs activityEnabled');
    expect(tabs).toContain('tabEntranceOffset(previous, route.name, language === \'ar\', reducedMotion)');
    expect(tabs).toContain('onColor={palette.navOn} offColor={palette.navOff} dotColor={palette.navDot}');
  });
});
