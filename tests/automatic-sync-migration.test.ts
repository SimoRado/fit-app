/// <reference types="vite/client" />
import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it, vi } from 'vitest';
import { migrations } from '../src/data/schema';

const fixture = vi.hoisted(() => ({ database: null as unknown }));
vi.mock('expo-sqlite', () => ({}));
vi.mock('../src/data/db', () => ({ db: async () => fixture.database, getLocalAccount: () => 'user_test' }));
import { activateAutomaticSync, baselineComplete, syncChoice } from '../src/data/syncLocal';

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
    withExclusiveTransactionAsync: async (task: (tx: TestDb) => Promise<void>) => {
      raw.exec('BEGIN IMMEDIATE');
      try { await task(connection); raw.exec('COMMIT'); }
      catch (cause) { raw.exec('ROLLBACK'); throw cause; }
    },
  };
  return connection;
}

const profile = ['profile-1', 'Test', '1990-01-01', 170, 75, null, 'Beginner', 'Health', '', 'en', '2026-12-01T00:00:00.000Z'] as const;

describe('automatic synchronization migration', () => {
  for (const choice of ['ask', 'local', 'enabled'] as const) it(`preserves ${choice} records and stable pending IDs`, async () => {
    const raw = new DatabaseSync(':memory:');
    for (const migration of migrations.slice(0, -1)) raw.exec(migration);
    raw.prepare('INSERT INTO profile VALUES (?,?,?,?,?,?,?,?,?,?,?)').run(...profile);
    raw.prepare('INSERT INTO weights VALUES (?,?,?,?,?,?)').run('weight-1', profile[0], '2026-12-01', 75, '', '2026-12-01T00:00:00.000Z');
    raw.prepare('INSERT INTO sync_outbox(kind,record_id,action,operation_id) VALUES (?,?,?,?)').run('weights', 'weight-1', 'upsert', 'stable-operation-id');
    raw.prepare('UPDATE sync_control SET choice=? WHERE id=1').run(choice);
    raw.exec(migrations.at(-1)!);
    raw.exec(migrations.at(-1)!);
    fixture.database = adapter(raw);
    expect(await syncChoice()).toBe(choice);
    expect(raw.prepare("SELECT value FROM sync_meta WHERE key='automatic_sync_legacy_choice'").get()?.value).toBe(choice);
    expect(raw.prepare("SELECT operation_id FROM sync_outbox WHERE kind='weights'").get()?.operation_id).toBe('stable-operation-id');
    await activateAutomaticSync();
    const queued = raw.prepare('SELECT kind,record_id,operation_id FROM sync_outbox ORDER BY kind').all() as { kind: string; record_id: string; operation_id: string }[];
    expect(queued.filter(row => row.kind === 'profile')).toHaveLength(choice === 'enabled' ? 0 : 1);
    expect(queued.find(row => row.kind === 'weights')?.operation_id).toBe('stable-operation-id');
    await activateAutomaticSync();
    expect(raw.prepare('SELECT kind,record_id,operation_id FROM sync_outbox ORDER BY kind').all()).toEqual(queued);
    expect(raw.prepare('SELECT choice FROM sync_control WHERE id=1').get()?.choice).toBe('enabled');
    expect(await baselineComplete()).toBe(false);
    raw.close();
  });
  it('does not requeue an acknowledged cloud cache record', async () => {
    const raw = new DatabaseSync(':memory:');
    for (const migration of migrations) raw.exec(migration);
    raw.prepare('INSERT INTO profile VALUES (?,?,?,?,?,?,?,?,?,?,?)').run(...profile);
    raw.prepare('INSERT INTO sync_versions VALUES (?,?,?)').run('profile', profile[0], 4);
    fixture.database = adapter(raw);
    await activateAutomaticSync();
    expect(raw.prepare("SELECT count(*) AS n FROM sync_outbox WHERE kind='profile'").get()?.n).toBe(0);
    raw.close();
  });
});
