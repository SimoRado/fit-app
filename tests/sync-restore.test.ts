/// <reference types="vite/client" />
import { DatabaseSync } from 'node:sqlite';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { migrations } from '../src/data/schema';
import type { CloudRow } from '../src/data/syncOrder';

const fixture = vi.hoisted(() => ({ account: 'user_A', database: null as unknown }));
vi.mock('expo-sqlite', () => ({}));
vi.mock('../src/data/db', () => ({
  db: async () => fixture.database,
  getLocalAccount: () => fixture.account,
  ensureExerciseCatalog: async () => {},
}));
import { applyCloud, syncCursor } from '../src/data/syncLocal';
import type { SyncCursor } from '../src/services/syncEngine';

type TestDb = {
  getAllAsync: (sql: string, ...args: (string | number | null)[]) => Promise<unknown[]>;
  getFirstAsync: (sql: string, ...args: (string | number | null)[]) => Promise<unknown>;
  runAsync: (sql: string, ...args: (string | number | null)[]) => Promise<unknown>;
  execAsync: (sql: string) => Promise<void>;
  withExclusiveTransactionAsync: (task: (tx: TestDb) => Promise<void>) => Promise<void>;
};

function adapter(raw: DatabaseSync) {
  const connection: TestDb = {
    getAllAsync: async (sql: string, ...args: (string | number | null)[]) => raw.prepare(sql).all(...args),
    getFirstAsync: async (sql: string, ...args: (string | number | null)[]) => raw.prepare(sql).get(...args) ?? null,
    runAsync: async (sql: string, ...args: (string | number | null)[]) => raw.prepare(sql).run(...args),
    execAsync: async (sql: string) => { raw.exec(sql); },
    withExclusiveTransactionAsync: async task => {
      raw.exec('BEGIN IMMEDIATE');
      try { await task(connection); raw.exec('COMMIT'); }
      catch (cause) { raw.exec('ROLLBACK'); throw cause; }
    },
  };
  return connection;
}

const profile = { id: 'profile-1', name: 'Test', birth_date: '1995-01-01', height_cm: 170, start_weight: 75, target_weight: null, experience: 'Beginner', fitness_goal: 'Health', growth_goals: '', language: 'en', completed_at: '2026-11-15T12:00:00.000Z' };
const food = { id: 'entry-1', owner_id: profile.id, food_id: null, day: '2026-11-15', meal: 'lunch', name: 'Test food', grams: 150, kcal: 200, protein: 10, carbs: 20, fat: 5, kcal_100: 133, protein_100: 6.67, carbs_100: 13.33, fat_100: 3.33, created_at: '2026-11-15T12:00:00.000Z', catalog_food_id: 'fd_2dObzdqa6o2J' };
const target = { id: 'profile-1:2026-11-15', owner_id: profile.id, effective_day: '2026-11-15', kcal: 2500, protein: 100, carbs: 300, fat: 70, created_at: '2026-11-15T12:00:00.000Z' };
const workout = { id: 'workout-1', owner_id: profile.id, name: 'Test', day: '2026-11-15', started_at: '2026-11-15T12:00:00.000Z', duration_min: null, notes: '', completed: 0, created_at: '2026-11-15T12:00:00.000Z', session_status: 'paused', elapsed_seconds: 60, running_since_ms: null, paused_since_ms: 1794744060000, paused_seconds: 10, finished_at_ms: null };
const cloud = (kind: CloudRow['kind'], id: string, payload: object | null, revision = 1): CloudRow => ({ kind, clientId: id, payload: payload === null ? null : JSON.stringify(payload), revision, deleted: payload === null });

describe('cloud restore into account SQLite', () => {
  let raw: DatabaseSync;
  beforeEach(() => {
    fixture.account = 'user_A';
    raw = new DatabaseSync(':memory:');
    for (const migration of migrations) raw.exec(migration);
    raw.exec("UPDATE sync_control SET choice='enabled' WHERE id=1");
    fixture.database = adapter(raw);
  });
  it('restores food, targets, preferences and session state once, then preserves a pending local edit', async () => {
    const rows = [cloud('food_entries', food.id, food), cloud('workouts', workout.id, workout), cloud('nutrition_targets', target.id, target), cloud('preferences', 'nutrition:calorie-display', { key: 'nutrition:calorie-display', value: 'remaining' }), cloud('profile', profile.id, profile)];
    expect(await applyCloud(rows, 'user_A')).toEqual({ applied: 5, conflicts: 0 });
    expect(raw.prepare('SELECT day,meal,grams,kcal,protein,carbs,fat,catalog_food_id FROM food_entries WHERE id=?').get(food.id)).toEqual({ day: food.day, meal: food.meal, grams: food.grams, kcal: food.kcal, protein: food.protein, carbs: food.carbs, fat: food.fat, catalog_food_id: food.catalog_food_id });
    expect(raw.prepare('SELECT kcal,protein,carbs,fat FROM nutrition_targets WHERE id=?').get(target.id)).toEqual({ kcal: 2500, protein: 100, carbs: 300, fat: 70 });
    expect(raw.prepare('SELECT value FROM preferences WHERE key=?').get('nutrition:calorie-display')?.value).toBe('remaining');
    expect(raw.prepare('SELECT session_status,elapsed_seconds,paused_since_ms FROM workouts WHERE id=?').get(workout.id)).toEqual({ session_status: 'paused', elapsed_seconds: 60, paused_since_ms: 1794744060000 });
    expect(await applyCloud(rows, 'user_A')).toEqual({ applied: 0, conflicts: 0 });
    raw.prepare('UPDATE food_entries SET grams=200 WHERE id=?').run(food.id);
    expect(raw.prepare("SELECT count(*) AS n FROM sync_outbox WHERE kind='food_entries'").get()?.n).toBe(1);
    expect(await applyCloud([cloud('food_entries', food.id, { ...food, grams: 175 }, 2)], 'user_A')).toEqual({ applied: 0, conflicts: 1 });
    expect(raw.prepare('SELECT grams FROM food_entries WHERE id=?').get(food.id)?.grams).toBe(200);
    expect(raw.prepare('SELECT payload,revision,deleted FROM sync_conflicts WHERE kind=? AND record_id=?').get('food_entries', food.id)).toEqual({ payload: JSON.stringify({ ...food, grams: 175 }), revision: 2, deleted: 0 });
    raw.close();
  });
  it('restores every synchronized kind into a fresh database without creating outgoing operations', async () => {
    const day = '2026-12-12';
    const timestamp = `${day}T12:00:00.000Z`;
    const habitId = 'restore-habit';
    const missionId = 'restore-mission';
    const routineId = 'restore-routine';
    const workoutId = 'restore-workout';
    const workoutExerciseId = 'restore-workout-exercise';
    const customFoodId = 'restore-food';
    const items = JSON.stringify([{ h: habitId, n: 'Walk', d: 1, t: 'b' }]);
    const rows: CloudRow[] = [
      cloud('profile', profile.id, profile),
      cloud('exercises', 'restore-exercise', { id: 'restore-exercise', name: 'Custom lift', metric: 'weight_reps', custom: 1 }),
      cloud('habits', habitId, { id: habitId, owner_id: profile.id, name: 'Walk', description: '', category: 'Fitness', icon: 'walk', frequency: 'daily', days: '', weekly_target: 3, start_date: day, archived: 0, reminder_time: null, created_at: timestamp, habit_type: 'boolean', target_value: 1, unit: '', increment: 1, reminder_enabled: 0, reminder_times: '[]', sort_order: 0 }),
      cloud('habit_completions', `${habitId}:${day}`, { id: `${habitId}:${day}`, habit_id: habitId, day, created_at: timestamp }),
      cloud('habit_progress', `${habitId}:${day}`, { id: `${habitId}:${day}`, habit_id: habitId, day, amount: 1, target_snapshot: 1, unit_snapshot: '', updated_at: timestamp }),
      cloud('missions', missionId, { id: missionId, owner_id: profile.id, title: 'Restore mission', type: 'manual', target: 1, period: 'daily', active: 1, created_at: timestamp }),
      cloud('mission_completions', `${missionId}:${day}`, { id: `${missionId}:${day}`, mission_id: missionId, day }),
      cloud('routines', routineId, { id: routineId, owner_id: profile.id, name: 'Restore routine', created_at: timestamp }),
      cloud('routine_exercises', 'restore-routine-exercise', { id: 'restore-routine-exercise', routine_id: routineId, exercise_id: 'restore-exercise', position: 0 }),
      cloud('workouts', workoutId, { id: workoutId, owner_id: profile.id, name: 'Restore workout', day, started_at: timestamp, duration_min: 10, notes: '', completed: 1, created_at: timestamp, session_status: 'completed', elapsed_seconds: 600, running_since_ms: null, paused_since_ms: null, paused_seconds: 0, finished_at_ms: Date.parse(timestamp) }),
      cloud('workout_exercises', workoutExerciseId, { id: workoutExerciseId, workout_id: workoutId, exercise_id: 'restore-exercise', position: 0 }),
      cloud('workout_sets', 'restore-set', { id: 'restore-set', workout_exercise_id: workoutExerciseId, set_number: 1, reps: 8, weight_kg: 20, duration_sec: null, note: '', completed: 1 }),
      cloud('weights', 'restore-weight', { id: 'restore-weight', owner_id: profile.id, day, kg: 75, note: '', created_at: timestamp }),
      cloud('measurements', 'restore-measurement', { id: 'restore-measurement', owner_id: profile.id, day, type: 'waist', value: 80, unit: 'cm' }),
      cloud('rest_days', `${profile.id}:${day}`, { owner_id: profile.id, day }),
      cloud('favorites', `${profile.id}:restore-card`, { card_id: 'restore-card', owner_id: profile.id }),
      cloud('preferences', 'restore.preference', { key: 'restore.preference', value: 'restored' }),
      cloud('nutrition_preferences', profile.id, { owner_id: profile.id, enabled: 1 }),
      cloud('nutrition_targets', `${profile.id}:${day}`, { id: `${profile.id}:${day}`, owner_id: profile.id, effective_day: day, kcal: 2000, protein: 100, carbs: 200, fat: 60, created_at: timestamp }),
      cloud('custom_foods', customFoodId, { id: customFoodId, owner_id: profile.id, name: 'Restore oats', kcal_100: 380, protein_100: 13, carbs_100: 68, fat_100: 7, created_at: timestamp }),
      cloud('food_entries', 'restore-food-entry', { id: 'restore-food-entry', owner_id: profile.id, food_id: customFoodId, day, meal: 'breakfast', name: 'Restore oats', grams: 50, kcal: 190, protein: 6.5, carbs: 34, fat: 3.5, kcal_100: 380, protein_100: 13, carbs_100: 68, fat_100: 7, created_at: timestamp, catalog_food_id: null }),
      cloud('habit_days', `${profile.id}:${day}`, { id: `${profile.id}:${day}`, owner_id: profile.id, day, status: 'final', source: 'tracked', eligible: 1, completed: 1, percent: 100, items, updated_at: timestamp }),
    ];

    expect(new Set(rows.map(row => row.kind)).size).toBe(22);
    expect(await applyCloud(rows, 'user_A')).toEqual({ applied: 22, conflicts: 0 });
    expect(raw.prepare('SELECT count(*) AS n FROM sync_versions').get()?.n).toBe(22);
    expect(raw.prepare('SELECT count(*) AS n FROM sync_outbox').get()?.n).toBe(0);
    expect(raw.prepare('SELECT count(*) AS n FROM sync_conflicts').get()?.n).toBe(0);
    expect(raw.prepare('SELECT count(*) AS n FROM workouts WHERE id=?').get(workoutId)?.n).toBe(1);
    expect(raw.prepare('SELECT count(*) AS n FROM food_entries WHERE id=?').get('restore-food-entry')?.n).toBe(1);
    expect(raw.prepare('SELECT count(*) AS n FROM habit_days WHERE id=?').get(`${profile.id}:${day}`)?.n).toBe(1);

    expect(await applyCloud(rows, 'user_A')).toEqual({ applied: 0, conflicts: 0 });
    expect(raw.prepare('SELECT count(*) AS n FROM sync_outbox').get()?.n).toBe(0);
    expect(raw.prepare('SELECT count(*) AS n FROM workouts WHERE id=?').get(workoutId)?.n).toBe(1);

    const secondDevice = new DatabaseSync(':memory:');
    for (const migration of migrations) secondDevice.exec(migration);
    secondDevice.exec("UPDATE sync_control SET choice='enabled' WHERE id=1");
    fixture.database = adapter(secondDevice);
    expect(await applyCloud(rows, 'user_A')).toEqual({ applied: 22, conflicts: 0 });
    expect(secondDevice.prepare('SELECT count(*) AS n FROM sync_outbox').get()?.n).toBe(0);
    expect(secondDevice.prepare('SELECT count(*) AS n FROM sync_versions').get()?.n).toBe(22);

    // A local change on device A is downloaded by device B without adding another outbox row.
    fixture.database = adapter(raw);
    raw.prepare('UPDATE weights SET kg=? WHERE id=?').run(76, 'restore-weight');
    expect(raw.prepare("SELECT count(*) AS n FROM sync_outbox WHERE kind='weights'").get()?.n).toBe(1);
    fixture.database = adapter(secondDevice);
    expect(await applyCloud([cloud('weights', 'restore-weight', { id: 'restore-weight', owner_id: profile.id, day, kg: 76, note: '', created_at: timestamp }, 2)], 'user_A')).toEqual({ applied: 1, conflicts: 0 });
    expect(secondDevice.prepare('SELECT kg FROM weights WHERE id=?').get('restore-weight')?.kg).toBe(76);
    expect(secondDevice.prepare('SELECT count(*) AS n FROM sync_outbox').get()?.n).toBe(0);

    // A local change on device B returns to device A; its unrelated pending weight stays queued.
    secondDevice.prepare('UPDATE food_entries SET grams=? WHERE id=?').run(75, 'restore-food-entry');
    expect(secondDevice.prepare("SELECT count(*) AS n FROM sync_outbox WHERE kind='food_entries'").get()?.n).toBe(1);
    fixture.database = adapter(raw);
    expect(await applyCloud([cloud('food_entries', 'restore-food-entry', { id: 'restore-food-entry', owner_id: profile.id, food_id: customFoodId, day, meal: 'breakfast', name: 'Restore oats', grams: 75, kcal: 190, protein: 6.5, carbs: 34, fat: 3.5, kcal_100: 380, protein_100: 13, carbs_100: 68, fat_100: 7, created_at: timestamp, catalog_food_id: null }, 2)], 'user_A')).toEqual({ applied: 1, conflicts: 0 });
    expect(raw.prepare('SELECT grams FROM food_entries WHERE id=?').get('restore-food-entry')?.grams).toBe(75);
    expect(raw.prepare("SELECT count(*) AS n FROM sync_outbox WHERE kind='weights'").get()?.n).toBe(1);
    expect(raw.prepare("SELECT count(*) AS n FROM sync_outbox WHERE kind='food_entries'").get()?.n).toBe(0);
    raw.close();
    secondDevice.close();
  });
  it('rejects a different account and applies a cloud deletion without recreating the row', async () => {
    await expect(applyCloud([cloud('profile', profile.id, profile)], 'user_B')).rejects.toThrow('Account changed');
    await applyCloud([cloud('profile', profile.id, profile), cloud('food_entries', food.id, food)], 'user_A');
    expect(await applyCloud([cloud('food_entries', food.id, null, 2)], 'user_A')).toEqual({ applied: 1, conflicts: 0 });
    expect(raw.prepare('SELECT count(*) AS n FROM food_entries').get()?.n).toBe(0);
    expect(await applyCloud([cloud('food_entries', food.id, null, 2)], 'user_A')).toEqual({ applied: 0, conflicts: 0 });
    raw.close();
  });

  it('commits each page cursor with its records and rolls both back on a failed local transaction', async () => {
    const first: SyncCursor = { version: 2, phase: 'snapshot', watermark: 10, cursor: 'page-2' };
    const resumed: SyncCursor = { version: 2, phase: 'changes', sequence: 10, watermark: null };
    await applyCloud([cloud('profile', profile.id, profile)], 'user_A', first);
    expect(await syncCursor()).toEqual(first);
    await expect(applyCloud([{ kind: 'unknown', clientId: 'bad', payload: '{}', revision: 1, deleted: false }], 'user_A', resumed)).rejects.toThrow('Invalid cloud record');
    expect(await syncCursor()).toEqual(first);
    expect(raw.prepare('SELECT count(*) AS n FROM profile').get()?.n).toBe(1);
    await applyCloud([], 'user_A', resumed);
    expect(await syncCursor()).toEqual(resumed);
    raw.close();
  });
  it('does not queue derived history when a fresh device restores cloud habits', async () => {
    const habit = { id: 'habit-restored', owner_id: profile.id, name: 'Walk', description: '', category: 'Fitness', icon: 'walk', frequency: 'daily', days: '', weekly_target: 3, start_date: '2026-11-15', archived: 0, reminder_time: null, created_at: '2026-11-15T12:00:00.000Z', habit_type: 'boolean', target_value: 1, unit: '', increment: 1, reminder_enabled: 0, reminder_times: '[]', sort_order: 0 };
    await applyCloud([cloud('profile', profile.id, profile), cloud('habits', habit.id, habit)], 'user_A', { version: 2, phase: 'changes', sequence: 2, watermark: null });
    expect(raw.prepare('SELECT count(*) AS n FROM sync_outbox').get()?.n).toBe(0);
    raw.close();
  });
});
