import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';

// Production shape: db.ts opens a main connection (it enables foreign keys itself) and a separate
// serialized writer connection that never does. expo-sqlite connections default to foreign keys
// OFF, so the writer here is opened with enforcement disabled. node:sqlite defaults to ON, which
// is why tests that share one connection never noticed cascades missing on the writer.
const fixture = vi.hoisted(() => ({ dir: '', open: [] as { close(): void; isOpen: boolean }[] }));
vi.mock('expo-sqlite', () => ({
  openDatabaseAsync: async (name: string, options?: { useNewConnection?: boolean }) =>
    adapter(track(new DatabaseSync(join(fixture.dir, name), { enableForeignKeyConstraints: !options?.useNewConnection }))),
}));
vi.mock('../src/data/exerciseCatalog', () => ({ importExerciseCatalog: vi.fn(), normalizeExerciseText: (value: string) => value, exerciseSearchStatement: vi.fn(() => ({ sql: '', args: [] })) }));
vi.mock('../src/core/monitoring', () => ({ reportFailure: vi.fn() }));

fixture.dir = mkdtempSync(join(tmpdir(), 'cubyfit-clear-'));
const { adoptAccountSyncGeneration, localSyncGeneration, repo, setLocalAccount, getLocalDataEpoch } = await import('../src/data/db');
const { accountDataTables, retainedLocalTables, migrations } = await import('../src/data/schema');
const { localDatabaseName } = await import('../src/data/account');
const { applyCloud, ensureNoPendingBeforeLocalDelete, recordSyncSuccess } = await import('../src/data/syncLocal');
const { deleteCustomFood } = await import('../src/data/nutrition');
const { runSyncCycle } = await import('../src/services/syncEngine');

function track(raw: DatabaseSync) { fixture.open.push(raw); return raw; }

type Conn = { [key: string]: (...args: never[]) => unknown };
function adapter(raw: DatabaseSync): Conn {
  const c: Conn = {
    execAsync: async (sql: string) => { raw.exec(sql); },
    getFirstAsync: async (sql: string, ...args: (string | number | null)[]) => raw.prepare(sql).get(...args) ?? null,
    getAllAsync: async (sql: string, ...args: (string | number | null)[]) => raw.prepare(sql).all(...args),
    runAsync: async (sql: string, ...args: (string | number | null)[]) => raw.prepare(sql).run(...args),
    closeAsync: async () => { if (raw.isOpen) raw.close(); },
    withExclusiveTransactionAsync: async (task: (tx: Conn) => Promise<void>) => {
      raw.exec('BEGIN IMMEDIATE');
      try { await task(c); raw.exec('COMMIT'); } catch (cause) { raw.exec('ROLLBACK'); throw cause; }
    },
  };
  return c;
}

const ACCOUNT = 'user_ClearTest1';
const file = () => join(fixture.dir, localDatabaseName(ACCOUNT));
const userTables = (raw: DatabaseSync) => (raw.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").all() as { name: string }[]).map(row => row.name);

/** One dummy row per account table; constraints are relaxed so the seed does not depend on column semantics. */
function seedEveryAccountTable() {
  const raw = new DatabaseSync(file(), { enableForeignKeyConstraints: false });
  raw.exec('PRAGMA ignore_check_constraints = ON');
  raw.exec("UPDATE sync_control SET choice='local' WHERE id=1");
  for (const table of accountDataTables) {
    const columns = raw.prepare(`PRAGMA table_info(${table})`).all() as { name: string; type: string }[];
    const values = columns.map(column => /INT|REAL|NUM/i.test(column.type) ? 1 : `seed-${column.name}`);
    raw.prepare(`INSERT INTO ${table} (${columns.map(column => column.name).join(',')}) VALUES (${columns.map(() => '?').join(',')})`).run(...values);
  }
  raw.prepare("INSERT INTO exercises (id,name,metric,custom) VALUES ('custom-1','Mine','reps',1)").run();
  raw.close();
}

afterAll(() => {
  setLocalAccount(null);
  for (const raw of fixture.open) if (raw.isOpen) raw.close();
  rmSync(fixture.dir, { recursive: true, force: true });
});

describe('account-scoped rest deadline storage', () => {
  it('restores, cancels, isolates accounts, and clears on completion', async () => {
    const makeProfile = (id: string) => ({ id, name: 'Rest test', birth_date: '1990-01-01', height_cm: 170, start_weight: 70, target_weight: null, experience: 'Beginner', fitness_goal: 'Health', growth_goals: '', language: 'en' as const, completed_at: '2026-12-09T00:00:00.000Z' });
    setLocalAccount('user_RestA');
    await repo.createProfile(makeProfile('rest-owner-A'));
    const { bundle } = await repo.beginWorkoutSession('rest-owner-A', null, 1_000_000);
    const id = bundle.workout.id;
    await repo.setWorkoutRestEndsAt('rest-owner-A', id, 1_090_000);
    expect((await repo.workoutSession('rest-owner-A', id))?.workout.rest_ends_at_ms).toBe(1_090_000);
    await repo.setWorkoutRestEndsAt('rest-owner-A', id, null);
    expect((await repo.workoutSession('rest-owner-A', id))?.workout.rest_ends_at_ms).toBeNull();
    await repo.setWorkoutRestEndsAt('rest-owner-A', id, 1_120_000);

    setLocalAccount('user_RestB');
    await repo.createProfile(makeProfile('rest-owner-B'));
    expect(await repo.workoutSession('rest-owner-A', id)).toBeNull();
    await expect(repo.setWorkoutRestEndsAt('rest-owner-A', id, 1_130_000)).rejects.toThrow('no longer available');

    setLocalAccount('user_RestA');
    const restored = await repo.workoutSession('rest-owner-A', id);
    expect(restored?.workout.rest_ends_at_ms).toBe(1_120_000);
    await repo.persistWorkoutSession({ ...restored!.workout, completed: 1, session_status: 'completed' }, restored!.exercises);
    expect((await repo.workoutSession('rest-owner-A', id))?.workout.rest_ends_at_ms).toBeNull();
    await expect(repo.setWorkoutRestEndsAt('rest-owner-A', id, 1_140_000)).rejects.toThrow('no longer available');
  });
});

describe("Delete this account's local data", () => {
  it('reproduces the old cascade failure on the production-shaped FK-off writer', () => {
    const raw = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
    for (const migration of migrations) raw.exec(migration);
    raw.exec("INSERT INTO profile VALUES ('p','Synthetic','1990-01-01',170,70,NULL,'Beginner','Health','','en','2026-12-06'); INSERT INTO weights VALUES ('w','p','2026-12-06',70,'','2026-12-06'); INSERT INTO measurements VALUES ('m','p','2026-12-06','waist',80,'cm')");
    raw.exec('BEGIN IMMEDIATE; DELETE FROM profile; DELETE FROM preferences; DELETE FROM notification_schedules; DELETE FROM exercises WHERE custom=1; COMMIT');
    expect(raw.prepare('SELECT count(*) n FROM profile').get()).toEqual({ n: 0 });
    expect(raw.prepare('SELECT count(*) n FROM weights').get()).toEqual({ n: 1 });
    expect(raw.prepare('SELECT count(*) n FROM measurements').get()).toEqual({ n: 1 });
    raw.close();
  });

  it('removes every account table on the foreign-key-off writer and keeps built-in exercises', async () => {
    setLocalAccount(ACCOUNT);
    await repo.profile(); // opens the account database and runs the real migrations
    seedEveryAccountTable();
    const before = new DatabaseSync(file());
    before.exec("UPDATE sync_control SET choice='enabled' WHERE id=1");
    before.close();

    await repo.clear();

    const raw = new DatabaseSync(file());
    for (const table of accountDataTables) {
      expect({ table, rows: (raw.prepare(`SELECT count(*) AS n FROM ${table}`).get() as { n: number }).n }).toEqual({ table, rows: 0 });
    }
    expect((raw.prepare('SELECT count(*) AS n FROM exercises WHERE custom=1').get() as { n: number }).n).toBe(0);
    expect((raw.prepare('SELECT count(*) AS n FROM exercises WHERE custom=0').get() as { n: number }).n).toBeGreaterThan(0);
    expect(raw.prepare('SELECT choice FROM sync_control').get()).toEqual({ choice: 'local' });
    raw.close();
  });

  it('rolls back every local deletion and worker state if interrupted before commit', async () => {
    seedEveryAccountTable();
    const raw = new DatabaseSync(file(), { enableForeignKeyConstraints: false });
    raw.exec("UPDATE sync_control SET choice='enabled'; CREATE TRIGGER fail_reset BEFORE DELETE ON measurements BEGIN SELECT RAISE(ABORT,'synthetic interruption'); END");
    await expect(repo.clear()).rejects.toThrow('synthetic interruption');
    for (const table of accountDataTables) expect(raw.prepare(`SELECT count(*) n FROM ${table}`).get()).toEqual({ n: 1 });
    expect(raw.prepare('SELECT choice FROM sync_control').get()).toEqual({ choice: 'enabled' });
    raw.exec('DROP TRIGGER fail_reset');
    raw.close();
    await repo.clear();
  });

  it('keeps catalog rows and never touches other accounts, guest or common food databases', async () => {
    const siblings = ['better-day.db', localDatabaseName('user_ClearOther'), 'foods-full-v4.sqlite'].map(name => join(fixture.dir, name));
    const snapshots = siblings.map(path => {
      const raw = new DatabaseSync(path);
      raw.exec("CREATE TABLE sentinel(value TEXT); INSERT INTO sentinel VALUES ('synthetic preserved data')");
      raw.close();
      return readFileSync(path);
    });
    const raw = new DatabaseSync(file());
    raw.exec("INSERT INTO exercise_catalog_imports VALUES ('synthetic','v1')");
    await repo.clear();
    expect(raw.prepare('SELECT * FROM exercise_catalog_imports').all()).toEqual([{ source: 'synthetic', version: 'v1' }]);
    raw.close();
    siblings.forEach((path, i) => expect(readFileSync(path)).toEqual(snapshots[i]));
  });

  it('blocks pending changes atomically before local data reset', async () => {
    const raw = new DatabaseSync(file());
    raw.exec("UPDATE sync_control SET choice='enabled'; INSERT INTO sync_outbox VALUES ('habits','h','upsert','synthetic',1)");
    await expect(ensureNoPendingBeforeLocalDelete()).rejects.toThrow('pending changes');
    expect(raw.prepare('SELECT choice FROM sync_control').get()).toEqual({ choice: 'enabled' });
    raw.exec('DELETE FROM sync_outbox');
    await ensureNoPendingBeforeLocalDelete();
    expect(raw.prepare('SELECT choice FROM sync_control').get()).toEqual({ choice: 'local' });
    raw.close();
  });

  it('rejects a delayed confirmation or queued reset after the account changes', async () => {
    setLocalAccount('user_ClearOther');
    await expect(ensureNoPendingBeforeLocalDelete(ACCOUNT)).rejects.toThrow('Account changed');
    await expect(repo.clear(ACCOUNT)).rejects.toThrow('Account changed');
    setLocalAccount(ACCOUNT);
  });

  it('rejects an in-flight restore after reset and does not recreate sync metadata', async () => {
    const epoch = getLocalDataEpoch();
    const apply = vi.fn();
    const save = vi.fn();
    await expect(runSyncCycle(ACCOUNT, () => getLocalDataEpoch() === epoch, {
      ensureReady: async () => ({ ready: true }), profileIdentity: async () => ({ profileId: null, reservedId: null }), apply,
      startSnapshot: async () => ({ watermark: 0 }),
      snapshotPage: async () => { await repo.clear(); return { page: [], isDone: true, continueCursor: '' }; },
      changes: async (_subject, _after, watermark) => ({ invalidCursor: false, events: [], nextSequence: watermark, done: true }),
    }, {
      pendingOperations: async () => [], localPayload: vi.fn(), localRevision: vi.fn(), acknowledge: vi.fn(), markConflict: vi.fn(), markFailure: vi.fn(), applyCloud: save, recordSuccess: vi.fn(), syncCursor: async () => null, baselineComplete: async () => false, markBaselineComplete: vi.fn(), localProfileId: async () => null,
    })).rejects.toThrow('Account changed');
    expect(save).not.toHaveBeenCalled();
    expect(apply).not.toHaveBeenCalled();
    await expect(applyCloud([], ACCOUNT)).rejects.toThrow('not enabled');
    await recordSyncSuccess(ACCOUNT);
    const raw = new DatabaseSync(file());
    expect(raw.prepare('SELECT count(*) n FROM sync_meta').get()).toEqual({ n: 0 });
    raw.close();
  });

  it('explicitly removes replaced and removed workout sets with foreign keys off', async () => {
    const workout = { id: 'w', owner_id: 'p', name: 'Synthetic', day: '2026-12-06', started_at: '2026-12-06', duration_min: null, notes: '', completed: 0, created_at: '2026-12-06' };
    const exercises = [{ link: { id: 'link', workout_id: 'w', exercise_id: 'bench', position: 0 }, sets: [{ id: 'set', workout_exercise_id: 'link', set_number: 1, reps: 5, weight_kg: 10, duration_sec: null, note: '', completed: 0 }] }];
    await repo.saveWorkoutBundle(workout, exercises);
    // Reusing set IDs previously failed UNIQUE because old sets survived the parent delete.
    await repo.saveWorkoutBundle(workout, exercises);
    await repo.persistWorkoutSession(workout, []);
    const raw = new DatabaseSync(file());
    expect(raw.prepare('SELECT count(*) n FROM workout_sets').get()).toEqual({ n: 0 });
    raw.close();
    await repo.clear();
  });

  it('detaches custom foods while preserving diary snapshots and queuing their updates', async () => {
    const raw = new DatabaseSync(file(), { enableForeignKeyConstraints: false });
    raw.exec("INSERT INTO profile VALUES ('p','Synthetic','1990-01-01',170,70,NULL,'Beginner','Health','','en','2026-12-06'); INSERT INTO custom_foods VALUES ('f','p','Synthetic food',100,10,10,1,'2026-12-06'); INSERT INTO food_entries(id,owner_id,food_id,day,meal,name,kcal,protein,carbs,fat,created_at) VALUES ('entry','p','f','2026-12-06','lunch','Synthetic food',100,10,10,1,'2026-12-06'); UPDATE sync_control SET choice='enabled'");
    await deleteCustomFood('f');
    expect(raw.prepare('SELECT food_id,name,kcal FROM food_entries').get()).toEqual({ food_id: null, name: 'Synthetic food', kcal: 100 });
    expect(raw.prepare("SELECT action FROM sync_outbox WHERE kind='food_entries'").get()).toEqual({ action: 'upsert' });
    expect(raw.prepare("SELECT action FROM sync_outbox WHERE kind='custom_foods'").get()).toEqual({ action: 'delete' });
    raw.close();
    await repo.clear();
  });

  it('classifies every local table as either account data or intentionally retained', () => {
    const raw = new DatabaseSync(file());
    const known = new Set<string>([...accountDataTables, ...retainedLocalTables]);
    // FTS virtual tables and their shadow tables belong to the retained exercise catalog.
    const ftsTables = new Set(['exercise_catalog_fts', 'exercise_catalog_fts_data', 'exercise_catalog_fts_idx', 'exercise_catalog_fts_content', 'exercise_catalog_fts_docsize', 'exercise_catalog_fts_config']);
    const unclassified = userTables(raw).filter(name => !known.has(name) && !ftsTables.has(name));
    raw.close();
    expect(unclassified).toEqual([]);
  });
});

describe('account-scoped Development clean start', () => {
  it('discards only the selected account once and retains its new generation across account switches', async () => {
    const generation = '11111111-1111-4111-8111-111111111111';
    const other = 'user_CleanStartOther';
    const makeProfile = (id: string) => ({ id, name: 'Clean start test', birth_date: '1990-01-01', height_cm: 170, start_weight: 70, target_weight: null, experience: 'Beginner', fitness_goal: 'Health', growth_goals: '', language: 'en' as const, completed_at: '2026-12-09T00:00:00.000Z' });
    setLocalAccount(other);
    await repo.createProfile(makeProfile('other-profile'));
    setLocalAccount(ACCOUNT);
    await repo.createProfile(makeProfile('obsolete-profile'));
    expect(await adoptAccountSyncGeneration(ACCOUNT, generation)).toBe(true);
    expect(await repo.profile()).toBeNull();
    expect(await localSyncGeneration()).toBe(generation);
    expect(await adoptAccountSyncGeneration(ACCOUNT, generation)).toBe(false);
    setLocalAccount(other);
    expect((await repo.profile())?.id).toBe('other-profile');
    await expect(adoptAccountSyncGeneration(ACCOUNT, generation)).rejects.toThrow('identity mismatch');
    setLocalAccount(ACCOUNT);
    expect(await localSyncGeneration()).toBe(generation);
  });
});
