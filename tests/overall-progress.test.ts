import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { overallDay, overallShade } from '../src/core/overallProgress';
import { calendarAccess, guardMonth } from '../src/core/calendarAccess';
import { trainingDaysRangeQuery } from '../src/data/queries';
import { migrations } from '../src/data/schema';
import type { OverallRange } from '../src/data/overallProgress';

const today = '2026-12-10';
const day = '2026-12-08';
function range({ nutrition = 0, protein = 0, target = 100, habit = 0, eligible = 1, workouts = false, rest = false }: {
  nutrition?: number; protein?: number; target?: number | null; habit?: number; eligible?: number; workouts?: boolean; rest?: boolean;
} = {}): OverallRange {
  return {
    nutrition: new Map([[day, { day, entries: 1, kcal: nutrition, protein, carbs: 0, fat: 0 }]]),
    habits: new Map([[day, { day, status: 'final', source: 'tracked', eligible, completed: habit ? 1 : 0, percent: habit }]]),
    workouts: new Set(workouts ? [day] : []), rest: new Set(rest ? [day] : []),
    targets: target === null ? [] : [{ id: 't', owner_id: 'a', effective_day: '2026-01-01', created_at: '', kcal: target, protein: 0, carbs: 0, fat: 0 }],
  };
}

describe('Home overall progress', () => {
  it('weights the three capped sections equally and keeps the visual tier separate', () => {
    const result = overallDay(day, today, '2026-01-01', range({ nutrition: 13.5, habit: 100, workouts: true }))!;
    expect(result.nutrition).toBe(15);
    expect(result.percent).toBeCloseTo(71.6667, 3);
    expect(Math.round(result.percent)).toBe(72);
    expect(result.shade).toBe(2);
  });
  it('never lets nutrition overachievement or duplicate workouts replace missing progress', () => {
    const result = overallDay(day, today, '2026-01-01', range({ nutrition: 10000, workouts: true }))!;
    expect(result.nutrition).toBeLessThanOrEqual(100);
    expect(result.percent).toBeLessThanOrEqual(200 / 3);
    expect(result.training).toBe(100);
  });
  it('counts a recorded rest day and ignores unfinished workouts', () => {
    expect(overallDay(day, today, '2026-01-01', range({ rest: true }))?.training).toBe(100);
    expect(overallDay(day, today, '2026-01-01', range())?.training).toBe(0);
  });
  it('uses zero contribution for no target and no scheduled habits, without invalid percentages', () => {
    const result = overallDay(day, today, '2026-01-01', range({ target: null, eligible: 0, rest: true }))!;
    expect(result.nutrition).toBeNull();
    expect(result.habits).toBeNull();
    expect(result.percent).toBeCloseTo(100 / 3);
    expect(Number.isFinite(result.percent)).toBe(true);
  });
  it('clamps corrupt or oversized section values before display and averaging', () => {
    const data = range({ nutrition: 90, habit: 100 });
    data.habits.get(day)!.percent = 130;
    data.nutrition.get(day)!.kcal = Number.NaN;
    const result = overallDay(day, today, '2026-01-01', data)!;
    expect(result.nutrition).toBe(0);
    expect(result.habits).toBe(100);
    expect(result.percent).toBeCloseTo(100 / 3);
  });
  it('distinguishes pre-account and future days from empty tracked days', () => {
    expect(overallDay('2025-12-31', today, '2026-01-01', range())).toBeNull();
    expect(overallDay('2026-12-11', today, '2026-01-01', range())).toBeNull();
    const empty = range({ target: null, eligible: 0 });
    empty.nutrition.clear(); empty.habits.clear();
    expect(overallDay(day, today, '2026-01-01', empty)?.percent).toBe(0);
  });
  it('maps to the nearest of 0, 33, 67 and 100 percent', () => {
    expect([0, 16.49, 16.5, 49.99, 50, 71.67, 83.49, 83.5, 100, 999, NaN].map(overallShade))
      .toEqual([0, 0, 1, 1, 2, 2, 2, 3, 3, 3, 0]);
  });
  it('uses the shared Free and Pro navigation guard', () => {
    const free = calendarAccess(false, today);
    expect(free.canBrowseMonth('2026-12')).toBe(true);
    expect(guardMonth(free, '2026-11')).toEqual({ month: '2026-12', locked: true });
    expect(free.canOpenYear).toBe(false);
    const pro = calendarAccess(true, today);
    expect(pro.canBrowseMonth('2026-11')).toBe(true);
    expect(pro.canOpenYear).toBe(true);
    expect(guardMonth(calendarAccess(false, today), '2026-11').month).toBe('2026-12');
  });
});

describe('bounded completed-workout query', () => {
  it('excludes incomplete and foreign sessions and uses the account/day index', () => {
    const db = new DatabaseSync(':memory:');
    for (const migration of migrations) db.exec(migration);
    db.exec(`INSERT INTO profile VALUES ('a','A','2000-01-01',170,70,NULL,'beginner','health','','en','2026-01-01');
      INSERT INTO profile VALUES ('b','B','2000-01-01',170,70,NULL,'beginner','health','','en','2026-01-01');
      INSERT INTO exercises(id,name,metric,custom) VALUES ('e','Exercise','reps',0);
      INSERT INTO workouts(id,owner_id,name,day,started_at,duration_min,notes,completed,created_at) VALUES
        ('done','a','Done','2026-12-08','',0,'',1,''),('draft','a','Draft','2026-12-09','',0,'',0,''),
        ('discarded','a','Discarded','2026-12-07','',0,'',1,''),
        ('foreign','b','Foreign','2026-12-08','',0,'',1,'');
      INSERT INTO workout_exercises(id,workout_id,exercise_id,position) VALUES ('we1','done','e',0),('we2','draft','e',0),('we3','foreign','e',0),('we4','discarded','e',0);
      INSERT INTO workout_sets(id,workout_exercise_id,set_number,reps,weight_kg,duration_sec,note,completed) VALUES
        ('s1','we1',1,8,0,0,'',1),('s2','we2',1,8,0,0,'',1),('s3','we3',1,8,0,0,'',1),('s4','we4',1,8,0,0,'',0);`);
    expect(db.prepare(trainingDaysRangeQuery).all('a', '2026-12-01', '2026-12-31')).toEqual([{ day }]);
    const plan = db.prepare(`EXPLAIN QUERY PLAN ${trainingDaysRangeQuery}`).all('a', '2026-12-01', '2026-12-31') as { detail: string }[];
    expect(plan.some(row => row.detail.includes('workouts_owner_day'))).toBe(true);
    db.close();
  });
});

it('keeps the Rest timer sheet and renders its setting as a flat card', () => {
  const source = readFileSync('src/app/(tabs)/workouts.tsx', 'utf8');
  const card = source.slice(source.indexOf('{/* Rest duration setting.'), source.indexOf('{/* History (`.wa-rec`) */}'));
  expect(card).toContain('setRestSheet(true)');
  expect(card).toContain('Between sets');
  expect(card).not.toMatch(/boxShadow|shadowOpacity|elevation|cardShadow/);
  expect(source).toContain('<RestTimerSheet initial={restSeconds}');
});
