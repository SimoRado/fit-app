/// <reference types="vite/client" />
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync, rmdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { convexTest } from 'convex-test';
import { accountDataTables, migrations } from '../src/data/schema';
import { orderOutbox, upsertOrder, type OutboxRow, type SyncKind } from '../src/data/syncOrder';
import { syncTables } from '../src/data/syncSchema';
import { cloudUpsertSql } from '../src/data/syncSql';
import { materializePausedDeletionIntents, withUserRequestedDeletion } from '../src/data/syncDeletionIntent';
import schema from '../convex/schema';
import { syncRecordFields } from '../convex/syncContract';
import { api, internal } from '../convex/_generated/api';
import { adultAgreement } from './eligibilityFixture';

const modules = import.meta.glob('../convex/**/*.{ts,js}');
const profile = { id: 'profile-1', name: 'A', birth_date: '1995-01-01', height_cm: 170, start_weight: 75, target_weight: null, experience: 'Beginner', fitness_goal: 'Health', growth_goals: '', language: 'en', completed_at: '2026-11-05T00:00:00.000Z' };
const habit = { id: 'habit-1', owner_id: 'profile-1', name: 'Walk', description: '', category: 'Fitness', icon: '✓', frequency: 'daily', days: '', weekly_target: 3, start_date: '2026-11-05', archived: 0, reminder_time: null, created_at: '2026-11-05T00:00:00.000Z' };
const op = (n: number) => n.toString(16).padStart(32, '0');

function sqliteTx(db: DatabaseSync) {
  return {
    getAllAsync: async <T>(sql: string, ...args: (string | number | null)[]) => db.prepare(sql).all(...args) as T[],
    getFirstAsync: async <T>(sql: string, ...args: (string | number | null)[]) => db.prepare(sql).get(...args) as T | undefined,
    runAsync: async (sql: string, ...args: (string | number | null)[]) => { db.prepare(sql).run(...args); return { changes: 1, lastInsertRowId: 0 }; },
  } as unknown as Parameters<typeof materializePausedDeletionIntents>[0];
}
function queueCurrentRows(db: DatabaseSync) {
  for (const table of syncTables) {
    const key = table.key.replaceAll('NEW.', '');
    const condition = 'whenNew' in table ? `WHERE ${table.whenNew.replaceAll('NEW.', '')}` : '';
    db.exec(`INSERT OR IGNORE INTO sync_outbox(kind,record_id,action,operation_id) SELECT '${table.name}',${key},'upsert',lower(hex(randomblob(16))) FROM ${table.name} ${condition};`);
  }
}

describe('durable SQLite queue', () => {
  it('keeps every synchronized SQLite column in the strict server contract', () => {
    const db = new DatabaseSync(':memory:');
    for (const migration of migrations) db.exec(migration);
    for (const table of syncTables) {
      const columns = (db.prepare(`PRAGMA table_info(${table.name})`).all() as { name: string }[]).map(row => row.name);
      expect([...syncRecordFields[table.name]].sort(), table.name).toEqual(columns.sort());
    }
    db.close();
  });
  it('restores composite-key records, including rows with no mutable columns', () => {
    const db = new DatabaseSync(':memory:');
    for (const migration of migrations) db.exec(migration);
    db.prepare('INSERT INTO profile VALUES (?,?,?,?,?,?,?,?,?,?,?)').run(...Object.values(profile));
    const sql = cloudUpsertSql('rest_days', ['owner_id','day'], 'owner_id,day');
    db.prepare(sql).run(profile.id, '2026-11-05');
    db.prepare(sql).run(profile.id, '2026-11-05');
    expect(db.prepare('SELECT count(*) AS n FROM rest_days').get()?.n).toBe(1);
    db.close();
  });
  it('does not enqueue before consent, then captures changes and deletions atomically', () => {
    const db = new DatabaseSync(':memory:');
    db.exec('PRAGMA foreign_keys = ON');
    for (const migration of migrations) db.exec(migration);
    const insertProfile = db.prepare('INSERT INTO profile VALUES (?,?,?,?,?,?,?,?,?,?,?)');
    insertProfile.run(...Object.values(profile));
    expect(db.prepare('SELECT count(*) AS n FROM sync_outbox').get()?.n).toBe(0);
    db.exec("UPDATE sync_control SET choice='enabled' WHERE id=1");
    db.prepare('UPDATE profile SET name=? WHERE id=?').run('Updated', profile.id);
    expect(db.prepare('SELECT action FROM sync_outbox WHERE kind=? AND record_id=?').get('profile', profile.id)?.action).toBe('upsert');
    db.prepare('INSERT INTO habits (id,owner_id,name,description,category,icon,frequency,days,weekly_target,start_date,archived,reminder_time,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)').run(...Object.values(habit));
    db.prepare('INSERT INTO habit_completions VALUES (?,?,?,?)').run('completion-1', habit.id, '2026-11-05', '2026-11-05T00:00:00.000Z');
    db.prepare('DELETE FROM habits WHERE id=?').run(habit.id);
    expect(db.prepare('SELECT action FROM sync_outbox WHERE kind=? AND record_id=?').get('habits', habit.id)?.action).toBe('delete');
    expect(db.prepare('SELECT action FROM sync_outbox WHERE kind=? AND record_id=?').get('habit_completions', `${habit.id}:2026-11-05`)?.action).toBe('delete');
    db.close();
  });

  it('captures explicit deletes from legacy local-only mode and preserves stable tombstones', async () => {
    const db = new DatabaseSync(':memory:');
    db.exec('PRAGMA foreign_keys=OFF');
    for (const migration of migrations) db.exec(migration);
    db.prepare('INSERT INTO profile VALUES (?,?,?,?,?,?,?,?,?,?,?)').run(...Object.values(profile));
    db.prepare('INSERT INTO habits (id,owner_id,name,description,category,icon,frequency,days,weekly_target,start_date,archived,reminder_time,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)').run(...Object.values(habit));
    db.prepare('INSERT INTO habit_completions VALUES (?,?,?,?)').run('completion-1', habit.id, '2026-11-05', '2026-11-05T00:00:00.000Z');
    db.prepare('INSERT INTO weights VALUES (?,?,?,?,?,?)').run('weight-1', profile.id, '2026-11-05', 75, '', '2026-11-05T00:00:00.000Z');
    db.prepare('INSERT INTO sync_versions VALUES (?,?,?)').run('habits', habit.id, 3);
    db.prepare('INSERT INTO sync_versions VALUES (?,?,?)').run('habit_completions', `${habit.id}:2026-11-05`, 4);
    db.prepare('INSERT INTO sync_versions VALUES (?,?,?)').run('weights', 'weight-1', 7);
    db.prepare('INSERT INTO sync_outbox VALUES (?,?,?,?,?)').run('weights', 'weight-1', 'upsert', op(99), 0);
    db.exec("UPDATE sync_control SET choice='local' WHERE id=1");
    const tx = sqliteTx(db);
    db.exec('BEGIN IMMEDIATE');
    await withUserRequestedDeletion(tx as never, async () => {
      await tx.runAsync('DELETE FROM habit_completions WHERE habit_id=? AND day=?', habit.id, '2026-11-05');
      await tx.runAsync('DELETE FROM habits WHERE id=?', habit.id);
      await tx.runAsync('DELETE FROM weights WHERE id=?', 'weight-1');
    });
    db.exec('COMMIT');
    const intents = db.prepare('SELECT kind,record_id,base_revision,operation_id FROM sync_delete_intents ORDER BY kind').all() as { kind: string; record_id: string; base_revision: number; operation_id: string }[];
    expect(intents.map(item => [item.kind,item.record_id,item.base_revision])).toEqual([
      ['habit_completions', `${habit.id}:2026-11-05`, 4], ['habits', habit.id, 3], ['weights', 'weight-1', 7],
    ]);
    const stableWeightDelete = intents.find(item => item.kind === 'weights')!.operation_id;
    expect(db.prepare('SELECT count(*) AS n FROM sync_outbox').get()?.n).toBe(1); // The prior pending upsert only.

    db.exec('BEGIN IMMEDIATE');
    queueCurrentRows(db);
    await materializePausedDeletionIntents(tx);
    db.exec("UPDATE sync_control SET choice='enabled' WHERE id=1");
    db.exec('COMMIT');
    const queued = db.prepare('SELECT kind,record_id,action,operation_id FROM sync_outbox ORDER BY kind').all() as { kind: string; record_id: string; action: string; operation_id: string }[];
    expect(queued).toContainEqual({ kind: 'weights', record_id: 'weight-1', action: 'delete', operation_id: stableWeightDelete });
    expect(queued).toContainEqual({ kind: 'habits', record_id: habit.id, action: 'delete', operation_id: expect.any(String) });
    expect(queued).toContainEqual({ kind: 'habit_completions', record_id: `${habit.id}:2026-11-05`, action: 'delete', operation_id: expect.any(String) });
    db.exec('BEGIN IMMEDIATE');
    await materializePausedDeletionIntents(tx);
    db.exec('COMMIT');
    expect((db.prepare("SELECT operation_id FROM sync_outbox WHERE kind='weights' AND record_id='weight-1'").get() as { operation_id: string }).operation_id).toBe(stableWeightDelete);
    expect(db.prepare('SELECT count(*) AS n FROM sync_delete_intents').get()?.n).toBe(0);
    db.close();
  });

  it('does not cloud-delete an unsynced record, a recreated row, a conflict, or rows removed by local reset/restore', async () => {
    const db = new DatabaseSync(':memory:');
    db.exec('PRAGMA foreign_keys=OFF');
    for (const migration of migrations) db.exec(migration);
    db.prepare('INSERT INTO profile VALUES (?,?,?,?,?,?,?,?,?,?,?)').run(...Object.values(profile));
    db.prepare('INSERT INTO weights VALUES (?,?,?,?,?,?)').run('unsynced-weight', profile.id, '2026-11-04', 74, '', '2026-11-04T00:00:00.000Z');
    db.prepare('INSERT INTO sync_versions VALUES (?,?,?)').run('profile', profile.id, 5);
    db.exec("UPDATE sync_control SET choice='local' WHERE id=1");
    const tx = sqliteTx(db);
    db.exec('BEGIN IMMEDIATE');
    await withUserRequestedDeletion(tx as never, async () => {
      await tx.runAsync('DELETE FROM weights WHERE id=?', 'unsynced-weight');
      await tx.runAsync('DELETE FROM profile WHERE id=?', profile.id);
    });
    db.exec('COMMIT');
    expect(db.prepare('SELECT base_revision FROM sync_delete_intents').get()?.base_revision).toBe(5);
    expect(db.prepare("SELECT count(*) AS n FROM sync_delete_intents WHERE kind='weights'").get()?.n).toBe(0);
    // Recreate before consent resumes. This is an upsert, not an authorization to delete cloud data.
    db.prepare('INSERT INTO profile VALUES (?,?,?,?,?,?,?,?,?,?,?)').run(...Object.values(profile));
    db.exec('BEGIN IMMEDIATE');
    queueCurrentRows(db);
    await materializePausedDeletionIntents(tx);
    db.exec('COMMIT');
    expect(db.prepare('SELECT action FROM sync_outbox WHERE kind=? AND record_id=?').get('profile', profile.id)?.action).toBe('upsert');
    expect(db.prepare('SELECT count(*) AS n FROM sync_delete_intents').get()?.n).toBe(0);

    // A conflict copy is preserved; the deletion intent remains pending for explicit resolution.
    db.exec("UPDATE sync_control SET choice='local' WHERE id=1");
    db.exec('BEGIN IMMEDIATE');
    await withUserRequestedDeletion(tx as never, async () => { await tx.runAsync('DELETE FROM profile WHERE id=?', profile.id); });
    db.exec('COMMIT');
    db.prepare('INSERT INTO sync_conflicts VALUES (?,?,?,?,?,?)').run('profile', profile.id, JSON.stringify(profile), 6, 0, Date.now());
    db.exec('BEGIN IMMEDIATE');
    await materializePausedDeletionIntents(tx);
    db.exec('COMMIT');
    expect(db.prepare('SELECT count(*) AS n FROM sync_delete_intents').get()?.n).toBe(1);
    expect(db.prepare('SELECT revision FROM sync_conflicts WHERE kind=? AND record_id=?').get('profile', profile.id)?.revision).toBe(6);

    // Local reset and maintenance/restore deletes leave no deletion intent or tombstone.
    db.exec("UPDATE sync_control SET choice='local' WHERE id=1; UPDATE sync_operation_context SET mode='maintenance' WHERE id=1");
    for (const table of accountDataTables) db.exec(`DELETE FROM ${table}`);
    expect(db.prepare('SELECT count(*) AS n FROM sync_delete_intents').get()?.n).toBe(0);
    expect(db.prepare("SELECT count(*) AS n FROM sync_outbox WHERE action='delete'").get()?.n).toBe(0);
    db.exec('BEGIN IMMEDIATE');
    await tx.runAsync("UPDATE sync_operation_context SET mode='maintenance' WHERE id=1");
    await tx.runAsync('INSERT INTO profile VALUES (?,?,?,?,?,?,?,?,?,?,?)', ...Object.values(profile));
    db.exec('COMMIT');
    expect(db.prepare('SELECT count(*) AS n FROM sync_delete_intents').get()?.n).toBe(0);
    expect(db.prepare('SELECT count(*) AS n FROM sync_outbox').get()?.n).toBe(0);
    db.close();
  });

  it('uploads parents first and deletes children first', () => {
    const make = (kind: OutboxRow['kind'], action: OutboxRow['action']): OutboxRow => ({ kind, action, record_id: 'x', operation_id: op(1), conflict: 0 });
    expect(orderOutbox([make('habit_completions','upsert'),make('habits','upsert'),make('habits','delete'),make('habit_completions','delete')]).map(x => `${x.action}:${x.kind}`)).toEqual(['upsert:habits','upsert:habit_completions','delete:habit_completions','delete:habits']);
  });
  it('keeps queued changes after the database is closed and reopened offline', () => {
    const folder = mkdtempSync(join(tmpdir(), 'fitapp-sync-'));
    const file = join(folder, 'account.db');
    try {
      const first = new DatabaseSync(file);
      for (const migration of migrations) first.exec(migration);
      first.exec("UPDATE sync_control SET choice='enabled' WHERE id=1");
      first.prepare('INSERT INTO profile VALUES (?,?,?,?,?,?,?,?,?,?,?)').run(...Object.values(profile));
      first.close();
      const reopened = new DatabaseSync(file);
      expect(reopened.prepare('SELECT kind,record_id,action FROM sync_outbox').get()).toMatchObject({ kind: 'profile', record_id: profile.id, action: 'upsert' });
      reopened.close();
    } finally { rmSync(file, { force: true }); rmdirSync(folder); }
  });
  it('persists an offline withdrawal ahead of queued operations without deleting local work', () => {
    const folder = mkdtempSync(join(tmpdir(), 'fitapp-sync-withdrawal-'));
    const file = join(folder, 'account.db');
    try {
      const first = new DatabaseSync(file);
      for (const migration of migrations) first.exec(migration);
      first.exec("UPDATE sync_control SET choice='enabled' WHERE id=1");
      first.prepare('INSERT INTO profile VALUES (?,?,?,?,?,?,?,?,?,?,?)').run(...Object.values(profile));
      const queued = first.prepare("SELECT operation_id FROM sync_outbox WHERE kind='profile' AND record_id=?").get(profile.id) as { operation_id: string };
      first.exec('BEGIN IMMEDIATE');
      first.prepare("INSERT INTO sync_meta(key,value) VALUES ('health_sync_withdrawal_requested_at',?)").run(String(Date.now()));
      first.prepare('UPDATE profile SET name=? WHERE id=?').run('Edited while withdrawal is pending', profile.id);
      first.exec('COMMIT');
      const latestQueued = first.prepare("SELECT operation_id FROM sync_outbox WHERE kind='profile' AND record_id=?").get(profile.id) as { operation_id: string };
      expect(latestQueued.operation_id).not.toBe(queued.operation_id);
      first.close();

      const reopened = new DatabaseSync(file);
      expect(reopened.prepare('SELECT choice FROM sync_control WHERE id=1').get()).toMatchObject({ choice: 'enabled' });
      expect(reopened.prepare("SELECT value FROM sync_meta WHERE key='health_sync_withdrawal_requested_at'").get()).toMatchObject({ value: expect.any(String) });
      expect(reopened.prepare("SELECT operation_id FROM sync_outbox WHERE kind='profile' AND record_id=?").get(profile.id)).toEqual(latestQueued);
      expect(reopened.prepare('SELECT name FROM profile WHERE id=?').get(profile.id)).toMatchObject({ name: 'Edited while withdrawal is pending' });
      // Confirmation clears only the request marker; queued operations remain intact on-device.
      reopened.exec('BEGIN IMMEDIATE');
      reopened.exec("DELETE FROM sync_meta WHERE key='health_sync_withdrawal_requested_at'");
      reopened.exec('COMMIT');
      expect(reopened.prepare('SELECT count(*) AS n FROM sync_outbox').get()?.n).toBe(1);
      expect(reopened.prepare('SELECT choice FROM sync_control WHERE id=1').get()).toMatchObject({ choice: 'enabled' });
      reopened.close();
    } finally { rmSync(file, { force: true }); rmdirSync(folder); }
  });
  it('keeps failure diagnostics across restart without acknowledging the operation', () => {
    const folder = mkdtempSync(join(tmpdir(), 'fitapp-sync-failure-'));
    const file = join(folder, 'account.db');
    try {
      const first = new DatabaseSync(file);
      for (const migration of migrations) first.exec(migration);
      first.exec("UPDATE sync_control SET choice='enabled' WHERE id=1");
      first.prepare('INSERT INTO profile VALUES (?,?,?,?,?,?,?,?,?,?,?)').run(...Object.values(profile));
      const queued = first.prepare("SELECT kind,record_id,operation_id FROM sync_outbox WHERE kind='profile'").get() as { kind: string; record_id: string; operation_id: string };
      first.prepare('INSERT INTO sync_failures VALUES (?,?,?,?,?,?,?)').run(queued.kind, queued.record_id, queued.operation_id, 'validation', 'Rejected record', 1, 0);
      first.close();
      const reopened = new DatabaseSync(file);
      expect(reopened.prepare('SELECT count(*) AS n FROM sync_outbox').get()?.n).toBe(1);
      expect(reopened.prepare('SELECT category FROM sync_failures').get()?.category).toBe('validation');
      reopened.close();
    } finally { rmSync(file, { force: true }); rmdirSync(folder); }
  });
  it('records a failure only while its exact queued operation remains current', () => {
    const db = new DatabaseSync(':memory:');
    for (const migration of migrations) db.exec(migration);
    db.exec("UPDATE sync_control SET choice='enabled' WHERE id=1");
    db.prepare('INSERT INTO profile VALUES (?,?,?,?,?,?,?,?,?,?,?)').run(...Object.values(profile));
    const queued = db.prepare("SELECT kind,record_id,operation_id FROM sync_outbox WHERE kind='profile'").get() as { kind: string; record_id: string; operation_id: string };
    const sql = `INSERT INTO sync_failures(kind,record_id,operation_id,category,detail,attempts,next_retry_at)
      SELECT kind,record_id,operation_id,?,?,?,? FROM sync_outbox WHERE kind=? AND record_id=? AND operation_id=?
      ON CONFLICT(kind,record_id,operation_id) DO UPDATE SET category=excluded.category,detail=excluded.detail,attempts=excluded.attempts,next_retry_at=excluded.next_retry_at`;
    db.prepare(sql).run('validation','Rejected',1,0,queued.kind,queued.record_id,queued.operation_id);
    expect(db.prepare('SELECT count(*) AS n FROM sync_failures').get()?.n).toBe(1);
    db.prepare('UPDATE profile SET name=? WHERE id=?').run('Updated', profile.id);
    db.prepare(sql).run('validation','Rejected',1,0,queued.kind,queued.record_id,queued.operation_id);
    const current = db.prepare("SELECT operation_id FROM sync_outbox WHERE kind='profile'").get() as { operation_id: string };
    expect(current.operation_id).not.toBe(queued.operation_id);
    expect(db.prepare('SELECT count(*) AS n FROM sync_failures WHERE operation_id=?').get(current.operation_id)?.n).toBe(0);
    db.close();
  });
});

describe('authenticated cloud sync', () => {
  it('requires explicit health-data authorization before any sync state or upload', async () => {
    const t = convexTest(schema, modules);
    const user = t.withIdentity({ subject: 'user_without_consent', issuer: 'https://clerk.example' });
    await t.run(async ctx => { await ctx.db.insert('eligibility', { owner: 'https://clerk.example|user_without_consent', birthDate: '1995-01-01', timeZone: 'UTC', termsVersion: adultAgreement().termsVersion, privacyVersion: adultAgreement().privacyVersion, acceptedAt: Date.now() }); });
    await expect(user.mutation(api.sync.ensureReady, { expectedSubject: 'user_without_consent' })).rejects.toThrow('authorization required');
    await expect(user.mutation(api.sync.apply, { kind: 'profile', clientId: profile.id, payload: JSON.stringify(profile), expectedRevision: 0, operationId: op(902), expectedSubject: 'user_without_consent' })).rejects.toThrow('authorization required');
    expect(await user.query(api.sync.profileIdentity, { expectedSubject: 'user_without_consent' })).toEqual({ profileId: null, reservedId: null });
    await user.mutation(api.eligibility.authorizeHealthSync, { authorized: true, agreed: true, termsVersion: adultAgreement().termsVersion, privacyVersion: adultAgreement().privacyVersion });
    expect(await user.mutation(api.sync.ensureReady, { expectedSubject: 'user_without_consent' })).toMatchObject({ ready: true });
  });
  it('reserves one canonical profile ID across concurrent onboarding requests', async () => {
    const t = convexTest(schema, modules);
    const user = t.withIdentity({ subject: 'user_new', issuer: 'https://clerk.example' });
    expect(await user.query(api.sync.profileIdentity, { expectedSubject: 'user_new' })).toEqual({ profileId: null, reservedId: null });
    await user.mutation(api.eligibility.accept, adultAgreement(profile.birth_date));
    const [first, second] = await Promise.all([
      user.mutation(api.sync.reserveProfileIdentity, { expectedSubject: 'user_new' }),
      user.mutation(api.sync.reserveProfileIdentity, { expectedSubject: 'user_new' }),
    ]);
    expect(first.profileId).toBe(second.profileId);
    expect(await user.query(api.sync.profileIdentity, { expectedSubject: 'user_new' })).toEqual({ profileId: null, reservedId: first.profileId });
    const wrong = { ...profile, id: 'other-profile' };
    expect(await user.mutation(api.sync.apply, { kind: 'profile', clientId: wrong.id, payload: JSON.stringify(wrong), expectedRevision: 0, operationId: op(903), expectedSubject: 'user_new' })).toMatchObject({ status: 'conflict' });
    const right = { ...profile, id: first.profileId };
    expect(await user.mutation(api.sync.apply, { kind: 'profile', clientId: right.id, payload: JSON.stringify(right), expectedRevision: 0, operationId: op(904), expectedSubject: 'user_new' })).toMatchObject({ status: 'applied' });
    expect(await user.query(api.sync.profileIdentity, { expectedSubject: 'user_new' })).toEqual({ profileId: first.profileId, reservedId: first.profileId });
  });
  it('holds only the named account before readiness or writes', async () => {
    const t = convexTest(schema, modules);
    const held = t.withIdentity({ subject: 'user_held', issuer: 'https://clerk.example' });
    const other = t.withIdentity({ subject: 'user_other', issuer: 'https://clerk.example' });
    await held.mutation(api.eligibility.accept, adultAgreement(profile.birth_date));
    await other.mutation(api.eligibility.accept, adultAgreement(profile.birth_date));
    vi.stubEnv('CUBYFIT_SYNC_RECOVERY_HOLD_SUBJECT', 'user_held');
    try {
      expect(await held.mutation(api.sync.ensureReady, { expectedSubject: 'user_held' })).toEqual({ ready: false, reason: 'recovery_hold', retryAfterMs: 60_000 });
      await expect(held.mutation(api.sync.reserveProfileIdentity, { expectedSubject: 'user_held' })).rejects.toThrow('Sync recovery hold');
      await expect(held.mutation(api.sync.apply, { kind: 'profile', clientId: profile.id, payload: JSON.stringify(profile), expectedRevision: 0, operationId: op(901), expectedSubject: 'user_held' })).rejects.toThrow('Sync recovery hold');
      expect((await held.query(api.sync.page, { paginationOpts: { numItems: 10, cursor: null } })).page).toHaveLength(0);
      expect(await other.mutation(api.sync.ensureReady, { expectedSubject: 'user_other' })).toMatchObject({ ready: true });
      await t.run(async ctx => {
        const owner = 'https://clerk.example|user_held';
        expect(await ctx.db.query('syncState').withIndex('by_owner', q => q.eq('owner', owner)).take(1)).toHaveLength(0);
        expect(await ctx.db.query('syncProfileReservations').withIndex('by_owner', q => q.eq('owner', owner)).take(1)).toHaveLength(0);
      });
    } finally { vi.unstubAllEnvs(); }
  });
  it('establishes a one-account clean generation and rejects an unavailable old device', async () => {
    const t = convexTest(schema, modules);
    const issuer = 'https://supreme-civet-424.clerk.accounts.dev';
    const subject = 'user_devCleanStart';
    const owner = `${issuer}|${subject}`;
    const held = t.withIdentity({ subject, issuer });
    const other = t.withIdentity({ subject: 'user_other', issuer });
    await held.mutation(api.eligibility.accept, adultAgreement(profile.birth_date));
    await other.mutation(api.eligibility.accept, adultAgreement(profile.birth_date));
    vi.stubEnv('CUBYFIT_SYNC_RECOVERY_HOLD_SUBJECT', subject);
    vi.stubEnv('CUBYFIT_DEV_CLEAN_START_ALLOWED', 'greedy-scorpion-117');
    try {
      await expect(t.mutation(internal.sync.establishDevCleanStart, { expectedSubject: 'user_other', expectedOwner: owner })).rejects.toThrow('not authorized');
      expect(await t.mutation(internal.sync.establishDevCleanStart, { expectedSubject: subject, expectedOwner: owner })).toEqual({ established: true, alreadyExisted: false });
      const generation = await held.query(api.sync.accountResetGeneration, { expectedSubject: subject });
      expect(generation).toMatch(/^[0-9a-f-]{36}$/);
      expect(await t.mutation(internal.sync.establishDevCleanStart, { expectedSubject: subject, expectedOwner: owner })).toEqual({ established: true, alreadyExisted: true });
      vi.stubEnv('CUBYFIT_SYNC_RECOVERY_HOLD_SUBJECT', '');
      expect(await held.mutation(api.sync.ensureReady, { expectedSubject: subject })).toMatchObject({ ready: false, reason: 'reset_required' });
      await expect(held.mutation(api.sync.reserveProfileIdentity, { expectedSubject: subject })).rejects.toThrow('Sync generation upgrade required');
      await expect(held.mutation(api.sync.apply, { kind: 'profile', clientId: profile.id, payload: JSON.stringify(profile), expectedRevision: 0, operationId: op(990), expectedSubject: subject })).rejects.toThrow('Sync generation upgrade required');
      await t.run(async ctx => {
        expect(await ctx.db.query('syncRecords').withIndex('by_owner', q => q.eq('owner', owner)).take(1)).toHaveLength(0);
        expect(await ctx.db.query('syncOperations').withIndex('by_owner', q => q.eq('owner', owner)).take(1)).toHaveLength(0);
        expect(await ctx.db.query('syncState').withIndex('by_owner', q => q.eq('owner', owner)).take(1)).toHaveLength(0);
      });
      expect(await held.mutation(api.sync.ensureReady, { expectedSubject: subject, expectedGeneration: generation! })).toMatchObject({ ready: true });
      const reserved = await held.mutation(api.sync.reserveProfileIdentity, { expectedSubject: subject, expectedGeneration: generation! });
      const canonical = { ...profile, id: reserved.profileId };
      expect(await held.mutation(api.sync.apply, { kind: 'profile', clientId: canonical.id, payload: JSON.stringify(canonical), expectedRevision: 0, operationId: op(991), expectedSubject: subject, expectedGeneration: generation! })).toMatchObject({ status: 'applied' });
      await t.run(async ctx => {
        expect(await ctx.db.query('syncRecords').withIndex('by_owner', q => q.eq('owner', owner)).collect()).toHaveLength(1);
        expect(await ctx.db.query('syncOperations').withIndex('by_owner', q => q.eq('owner', owner)).collect()).toHaveLength(1);
      });
      expect(await other.mutation(api.sync.ensureReady, { expectedSubject: 'user_other' })).toMatchObject({ ready: true });
      expect(await other.query(api.sync.accountResetGeneration, { expectedSubject: 'user_other' })).toBeNull();
      await expect(held.mutation(api.sync.apply, { kind: 'profile', clientId: canonical.id, payload: JSON.stringify(canonical), expectedRevision: 0, operationId: op(992), expectedSubject: subject })).rejects.toThrow('Sync generation upgrade required');
      await t.run(async ctx => {
        expect(await ctx.db.query('syncRecords').withIndex('by_owner', q => q.eq('owner', owner)).collect()).toHaveLength(1);
        expect(await ctx.db.query('syncOperations').withIndex('by_owner', q => q.eq('owner', owner)).collect()).toHaveLength(1);
      });
    } finally { vi.unstubAllEnvs(); }
  });
  it('pauses the whole sync service without creating server state or receipts', async () => {
    const t = convexTest(schema, modules);
    const user = t.withIdentity({ subject: 'user_maintenance', issuer: 'https://clerk.example' });
    await user.mutation(api.eligibility.accept, adultAgreement(profile.birth_date));
    vi.stubEnv('CUBYFIT_SYNC_PAUSE_ALL', '1');
    try {
      expect(await user.mutation(api.sync.ensureReady, { expectedSubject: 'user_maintenance' })).toEqual({ ready: false, retryAfterMs: 60_000 });
      await expect(user.mutation(api.sync.reserveProfileIdentity, { expectedSubject: 'user_maintenance' })).rejects.toThrow('paused for maintenance');
      expect(await user.mutation(api.sync.apply, { kind: 'profile', clientId: profile.id, payload: JSON.stringify(profile), expectedRevision: 0, operationId: op(905), expectedSubject: 'user_maintenance' })).toEqual({ status: 'initializing', retryAfterMs: 60_000 });
      expect(await user.query(api.sync.profileIdentity, { expectedSubject: 'user_maintenance' })).toEqual({ profileId: null, reservedId: null });
      await t.run(async ctx => {
        const owner = 'https://clerk.example|user_maintenance';
        expect(await ctx.db.query('syncRecords').withIndex('by_owner', q => q.eq('owner', owner)).take(1)).toHaveLength(0);
        expect(await ctx.db.query('syncOperations').withIndex('by_owner', q => q.eq('owner', owner)).take(1)).toHaveLength(0);
        expect(await ctx.db.query('syncState').withIndex('by_owner', q => q.eq('owner', owner)).take(1)).toHaveLength(0);
        expect(await ctx.db.query('syncProfileReservations').withIndex('by_owner', q => q.eq('owner', owner)).take(1)).toHaveLength(0);
      });
    } finally { vi.unstubAllEnvs(); }
  });
  it('rejects legacy write clients and prevents stale profile overwrite or tombstone resurrection', async () => {
    const t = convexTest(schema, modules);
    const user = t.withIdentity({ subject: 'user_legacy_client', issuer: 'https://clerk.example' });
    await user.mutation(api.eligibility.accept, adultAgreement(profile.birth_date));
    const legacyArgs = { kind: 'profile' as const, clientId: profile.id, payload: JSON.stringify(profile), expectedRevision: 0, operationId: op(906) };
    await expect(user.mutation(api.sync.apply, legacyArgs)).rejects.toThrow('protocol upgrade required');
    await user.mutation(api.eligibility.authorizeHealthSync, { authorized: true, agreed: true, termsVersion: adultAgreement().termsVersion, privacyVersion: adultAgreement().privacyVersion });
    const reservation = await user.mutation(api.sync.reserveProfileIdentity, { expectedSubject: 'user_legacy_client' });
    const canonical = { ...profile, id: reservation.profileId };
    expect(await user.mutation(api.sync.apply, { ...legacyArgs, clientId: canonical.id, payload: JSON.stringify(canonical), expectedSubject: 'user_legacy_client' })).toMatchObject({ status: 'applied', revision: 1 });
    expect(await user.mutation(api.sync.apply, { ...legacyArgs, clientId: canonical.id, payload: JSON.stringify({ ...canonical, name: 'stale client' }), operationId: op(909), expectedSubject: 'user_legacy_client' })).toMatchObject({ status: 'conflict', revision: 1 });
    expect(await user.mutation(api.sync.apply, { ...legacyArgs, clientId: canonical.id, payload: null, expectedRevision: 1, operationId: op(907), expectedSubject: 'user_legacy_client' })).toMatchObject({ status: 'applied', revision: 2 });
    expect(await user.mutation(api.sync.apply, { ...legacyArgs, clientId: canonical.id, payload: JSON.stringify(canonical), expectedRevision: 1, operationId: op(908), expectedSubject: 'user_legacy_client' })).toMatchObject({ status: 'conflict', revision: 2 });
    await t.run(async ctx => {
      const owner = 'https://clerk.example|user_legacy_client';
      expect(await ctx.db.query('syncRecords').withIndex('by_owner_kind_id', q => q.eq('owner', owner).eq('kind', 'profile').eq('clientId', canonical.id)).unique()).toMatchObject({ deleted: true, revision: 2 });
    });
  });
  it('accepts and deletes representative records for every synchronized entity', async () => {
    const local = new DatabaseSync(':memory:');
    local.exec('PRAGMA foreign_keys=ON');
    for (const migration of migrations) local.exec(migration);
    local.prepare('INSERT INTO profile VALUES (?,?,?,?,?,?,?,?,?,?,?)').run(...Object.values(profile));
    local.exec(`
      INSERT INTO exercises VALUES ('exercise-1','Custom','weight_reps',1);
      INSERT INTO habits (id,owner_id,name,description,category,icon,frequency,days,weekly_target,start_date,archived,reminder_time,created_at,reminder_enabled,reminder_times) VALUES ('habit-1','profile-1','Walk','','Fitness','x','daily','',3,'2026-11-15',0,NULL,'2026-11-15T12:00:00.000Z',1,'["09:30"]');
      INSERT INTO habit_completions VALUES ('completion-1','habit-1','2026-11-15','2026-11-15T12:00:00.000Z');
      INSERT INTO habit_progress VALUES ('habit-1:2026-11-15','habit-1','2026-11-15',1,1,'','2026-11-15T12:00:00.000Z');
      INSERT INTO habit_days VALUES ('profile-1:2026-11-15','profile-1','2026-11-15','final','tracked',2,1,50,'[{"h":"habit-1","n":"Walk","i":"x","c":"Fitness","t":"b","d":1},{"h":"habit-2","n":"Water","i":"water","c":"Nutrition","t":"q","d":0,"g":3,"a":2,"u":"L"}]','2026-11-15T23:00:00.000Z');
      INSERT INTO missions VALUES ('mission-1','profile-1','Walk','manual',1,'daily',1,'2026-11-15T12:00:00.000Z');
      INSERT INTO mission_completions VALUES ('mission-completion-1','mission-1','2026-11-15');
      INSERT INTO routines VALUES ('routine-1','profile-1','Test','2026-11-15T12:00:00.000Z');
      INSERT INTO routine_exercises VALUES ('routine-exercise-1','routine-1','exercise-1',0);
      INSERT INTO workouts (id,owner_id,name,day,started_at,duration_min,notes,completed,created_at,session_status,elapsed_seconds,running_since_ms,paused_since_ms,paused_seconds,finished_at_ms) VALUES ('workout-1','profile-1','Test','2026-11-15','2026-11-15T12:00:00.000Z',NULL,'',0,'2026-11-15T12:00:00.000Z','running',60,1794744000000,NULL,0,NULL);
      INSERT INTO workout_exercises VALUES ('workout-exercise-1','workout-1','exercise-1',0);
      INSERT INTO workout_sets (id,workout_exercise_id,set_number,reps,weight_kg,duration_sec,note,completed) VALUES ('set-1','workout-exercise-1',1,10,20,NULL,'',1);
      INSERT INTO weights VALUES ('weight-1','profile-1','2026-11-15',75,'','2026-11-15T12:00:00.000Z');
      INSERT INTO measurements VALUES ('measurement-1','profile-1','2026-11-15','waist',80,'cm');
      INSERT INTO rest_days VALUES ('profile-1','2026-11-15');
      INSERT INTO favorites VALUES ('home','profile-1');
      INSERT INTO preferences VALUES ('nutrition:calorie-display','remaining');
      INSERT INTO nutrition_preferences VALUES ('profile-1',1);
      INSERT INTO nutrition_targets VALUES ('profile-1:2026-11-15','profile-1','2026-11-15',2000,100,200,60,'2026-11-15T12:00:00.000Z');
      INSERT INTO custom_foods VALUES ('custom-food-1','profile-1','Test food',100,1,20,1,'2026-11-15T12:00:00.000Z');
      INSERT INTO food_entries (id,owner_id,food_id,day,meal,name,grams,kcal,protein,carbs,fat,kcal_100,protein_100,carbs_100,fat_100,created_at,catalog_food_id) VALUES ('entry-1','profile-1','custom-food-1','2026-11-15','lunch','Test food',100,100,1,20,1,100,1,20,1,'2026-11-15T12:00:00.000Z','fd_2dObzdqa6o2J');
    `);
    const records = new Map<SyncKind, { id: string; payload: string }>();
    const idFor = (kind: SyncKind, row: Record<string, string | number | null>) => kind === 'preferences' ? String(row.key)
      : kind === 'nutrition_preferences' ? String(row.owner_id)
      : kind === 'favorites' ? `${row.owner_id}:${row.card_id}`
      : kind === 'rest_days' ? `${row.owner_id}:${row.day}`
      : kind === 'habit_completions' || kind === 'habit_progress' ? `${row.habit_id}:${row.day}`
      : kind === 'mission_completions' ? `${row.mission_id}:${row.day}` : String(row.id);
    for (const kind of upsertOrder) {
      const row = local.prepare(`SELECT * FROM ${kind}`).get() as Record<string, string | number | null>;
      expect(row, kind).toBeTruthy();
      records.set(kind, { id: idFor(kind, row), payload: JSON.stringify(row) });
    }
    local.close();
    const t = convexTest(schema, modules);
    const user = t.withIdentity({ subject: 'user_A', issuer: 'https://clerk.example' });
    await user.mutation(api.eligibility.accept, adultAgreement(profile.birth_date));
    for (const [index, kind] of upsertOrder.entries()) {
      const record = records.get(kind)!;
      expect(await user.mutation(api.sync.apply, { kind, clientId: record.id, payload: record.payload, expectedRevision: 0, operationId: op(100 + index), expectedSubject: 'user_A' }), kind).toMatchObject({ status: 'applied', revision: 1 });
    }
    for (const [index, kind] of [...upsertOrder].reverse().entries()) {
      const record = records.get(kind)!;
      expect(await user.mutation(api.sync.apply, { kind, clientId: record.id, payload: null, expectedRevision: 1, operationId: op(200 + index), expectedSubject: 'user_A' }), kind).toMatchObject({ status: 'applied', revision: 2 });
    }
    const page = await user.query(api.sync.page, { paginationOpts: { numItems: 100, cursor: null } });
    expect(page.page).toHaveLength(upsertOrder.length);
    expect(page.page.every(row => row.deleted)).toBe(true);
  });
  it('accepts current workout session fields, catalog food IDs and reminder times', async () => {
    const t = convexTest(schema, modules);
    const user = t.withIdentity({ subject: 'user_A', issuer: 'https://clerk.example' });
    await user.mutation(api.eligibility.accept, adultAgreement(profile.birth_date));
    await user.mutation(api.sync.apply, { kind: 'profile', clientId: profile.id, payload: JSON.stringify(profile), expectedRevision: 0, operationId: op(21), expectedSubject: 'user_A' });
    const workout = { id: 'workout-1', owner_id: profile.id, name: 'Test', day: '2026-11-15', started_at: '2026-11-15T12:00:00.000Z', duration_min: null, notes: '', completed: 0, created_at: '2026-11-15T12:00:00.000Z', session_status: 'running', elapsed_seconds: 60, running_since_ms: 1794744000000, paused_since_ms: null, paused_seconds: 0, finished_at_ms: null };
    expect(await user.mutation(api.sync.apply, { kind: 'workouts', clientId: workout.id, payload: JSON.stringify(workout), expectedRevision: 0, operationId: op(22), expectedSubject: 'user_A' })).toMatchObject({ status: 'applied' });
    const currentHabit = { ...habit, habit_type: 'boolean', target_value: 1, unit: '', increment: 1, reminder_enabled: 1, reminder_times: '["09:30"]', sort_order: 0 };
    expect(await user.mutation(api.sync.apply, { kind: 'habits', clientId: habit.id, payload: JSON.stringify(currentHabit), expectedRevision: 0, operationId: op(23), expectedSubject: 'user_A' })).toMatchObject({ status: 'applied' });
    const food = { id: 'food-1', owner_id: profile.id, food_id: null, day: '2026-11-15', meal: 'lunch', name: 'Test food', grams: 100, kcal: 100, protein: 1, carbs: 20, fat: 1, kcal_100: 100, protein_100: 1, carbs_100: 20, fat_100: 1, created_at: '2026-11-15T12:00:00.000Z', catalog_food_id: 'fd_2dObzdqa6o2J' };
    expect(await user.mutation(api.sync.apply, { kind: 'food_entries', clientId: food.id, payload: JSON.stringify(food), expectedRevision: 0, operationId: op(24), expectedSubject: 'user_A' })).toMatchObject({ status: 'applied' });
  });
  it('rejects unauthenticated operations and isolates owners', async () => {
    const t = convexTest(schema, modules);
    const args = { kind: 'profile' as const, clientId: profile.id, payload: JSON.stringify(profile), expectedRevision: 0, operationId: op(1), expectedSubject: 'user_A' };
    await expect(t.mutation(api.sync.apply, args)).rejects.toThrow('Authentication required');
    await expect(t.query(api.sync.page, { paginationOpts: { numItems: 10, cursor: null } })).rejects.toThrow('Authentication required');
    const alice = t.withIdentity({ subject: 'user_A', issuer: 'https://clerk.example' });
    const bob = t.withIdentity({ subject: 'user_B', issuer: 'https://clerk.example' });
    await alice.mutation(api.eligibility.accept, adultAgreement(profile.birth_date));
    await bob.mutation(api.eligibility.accept, adultAgreement(profile.birth_date));
    await alice.mutation(api.sync.apply, args);
    expect((await bob.query(api.sync.page, { paginationOpts: { numItems: 10, cursor: null } })).page).toHaveLength(0);
    expect(await bob.mutation(api.sync.apply, { ...args, kind: 'habits', clientId: habit.id, payload: JSON.stringify(habit), operationId: op(2), expectedSubject: 'user_B' })).toMatchObject({ status: 'rejected', code: 'dependency' });
  });

  it('retries idempotently, detects stale edits and protects deletion conflicts', async () => {
    const t = convexTest(schema, modules);
    const user = t.withIdentity({ subject: 'user_A', issuer: 'https://clerk.example' });
    await user.mutation(api.eligibility.accept, adultAgreement(profile.birth_date));
    const args = { kind: 'profile' as const, clientId: profile.id, payload: JSON.stringify(profile), expectedRevision: 0, operationId: op(3), expectedSubject: 'user_A' };
    expect(await user.mutation(api.sync.apply, args)).toEqual({ status: 'applied', revision: 1 });
    expect(await user.mutation(api.sync.apply, args)).toEqual({ status: 'applied', revision: 1 });
    expect(await user.mutation(api.sync.apply, { ...args, payload: JSON.stringify({ ...profile, name: 'Changed under same operation ID' }) })).toMatchObject({ status: 'rejected', code: 'operation_id_reused' });
    expect((await user.mutation(api.sync.apply, { ...args, payload: JSON.stringify({ ...profile, name: 'Other' }), operationId: op(4), expectedSubject: 'user_A' })).status).toBe('conflict');
    expect(await user.mutation(api.sync.apply, { ...args, payload: null, expectedRevision: 1, operationId: op(5), expectedSubject: 'user_A' })).toEqual({ status: 'applied', revision: 2 });
    expect((await user.mutation(api.sync.apply, { ...args, expectedRevision: 1, operationId: op(6), expectedSubject: 'user_A' })).status).toBe('conflict');
  });

  it('preserves a newer remote revision when a legacy local-only deletion resumes', async () => {
    const t = convexTest(schema, modules);
    const user = t.withIdentity({ subject: 'user_A', issuer: 'https://clerk.example' });
    await user.mutation(api.eligibility.accept, adultAgreement(profile.birth_date));
    await user.mutation(api.sync.apply, { kind: 'profile', clientId: profile.id, payload: JSON.stringify(profile), expectedRevision: 0, operationId: op(410), expectedSubject: 'user_A' });
    const remote = { ...profile, name: 'Changed on another device' };
    await user.mutation(api.sync.apply, { kind: 'profile', clientId: profile.id, payload: JSON.stringify(remote), expectedRevision: 1, operationId: op(411), expectedSubject: 'user_A' });
    expect(await user.mutation(api.sync.apply, { kind: 'profile', clientId: profile.id, payload: null, expectedRevision: 1, operationId: op(412), expectedSubject: 'user_A' })).toEqual({ status: 'conflict', revision: 2 });
    const cloud = await user.query(api.sync.page, { paginationOpts: { numItems: 10, cursor: null } });
    expect(JSON.parse(cloud.page.find(row => row.kind === 'profile')!.payload!)).toMatchObject({ name: 'Changed on another device' });
    const state = await user.query(api.sync.changes, { expectedSubject: 'user_A', afterSequence: 0, watermark: 2 });
    expect(state.events).toHaveLength(2);
    expect(state.events.every(event => event.kind === 'profile' && event.clientId === profile.id && event.payload === JSON.stringify(remote) && event.revision === 2 && !event.deleted)).toBe(true);
  });

  it('paginates repeated changes to one record across sequence pages without skipping the final state', async () => {
    const t = convexTest(schema, modules);
    const user = t.withIdentity({ subject: 'user_A', issuer: 'https://clerk.example' });
    await user.mutation(api.eligibility.accept, adultAgreement(profile.birth_date));
    let revision = 0;
    for (let index = 0; index < 55; index++) {
      const next = { ...profile, name: `Update ${index}` };
      const result = await user.mutation(api.sync.apply, { kind: 'profile', clientId: profile.id, payload: JSON.stringify(next), expectedRevision: revision, operationId: op(1000 + index), expectedSubject: 'user_A' });
      if (result.status !== 'applied') throw Error(`Unexpected apply result: ${result.status}`);
      revision = result.revision;
    }
    const removed = await user.mutation(api.sync.apply, { kind: 'profile', clientId: profile.id, payload: null, expectedRevision: revision, operationId: op(1060), expectedSubject: 'user_A' });
    if (removed.status !== 'applied') throw Error(`Unexpected delete result: ${removed.status}`);
    revision = removed.revision;
    const final = { ...profile, name: 'Restored after delete' };
    const restored = await user.mutation(api.sync.apply, { kind: 'profile', clientId: profile.id, payload: JSON.stringify(final), expectedRevision: revision, operationId: op(1061), expectedSubject: 'user_A' });
    if (restored.status !== 'applied') throw Error(`Unexpected restore result: ${restored.status}`);
    const restoredRevision = restored.revision;
    const watermark = (await user.query(api.sync.startSnapshot, { expectedSubject: 'user_A' })).watermark;
    expect(watermark).toBe(57);
    const first = await user.query(api.sync.changes, { expectedSubject: 'user_A', afterSequence: 0, watermark });
    expect(first.events).toHaveLength(50);
    expect(first.nextSequence).toBe(50);
    expect(first.done).toBe(false);
    expect(first.events.every(event => event.revision === restoredRevision && event.payload === JSON.stringify(final) && !event.deleted)).toBe(true);
    const second = await user.query(api.sync.changes, { expectedSubject: 'user_A', afterSequence: first.nextSequence, watermark });
    expect(second.events).toHaveLength(7);
    expect(second.nextSequence).toBe(watermark);
    expect(second.done).toBe(true);
    expect(second.events.every(event => event.revision === restoredRevision && event.payload === JSON.stringify(final) && !event.deleted)).toBe(true);
  });

  it('deduplicates completion events by parent and day', async () => {
    const t = convexTest(schema, modules);
    const user = t.withIdentity({ subject: 'user_A', issuer: 'https://clerk.example' });
    await user.mutation(api.eligibility.accept, adultAgreement(profile.birth_date));
    await user.mutation(api.sync.apply, { kind: 'profile', clientId: profile.id, payload: JSON.stringify(profile), expectedRevision: 0, operationId: op(7), expectedSubject: 'user_A' });
    await user.mutation(api.sync.apply, { kind: 'habits', clientId: habit.id, payload: JSON.stringify(habit), expectedRevision: 0, operationId: op(8), expectedSubject: 'user_A' });
    const event = { id: 'device-a', habit_id: habit.id, day: '2026-11-05', created_at: '2026-11-05T00:00:00.000Z' };
    const id = `${habit.id}:${event.day}`;
    expect(await user.mutation(api.sync.apply, { kind: 'habit_completions', clientId: id, payload: JSON.stringify(event), expectedRevision: 0, operationId: op(9), expectedSubject: 'user_A' })).toEqual({ status: 'applied', revision: 1 });
    expect(await user.mutation(api.sync.apply, { kind: 'habit_completions', clientId: id, payload: JSON.stringify({ ...event, id: 'device-b' }), expectedRevision: 0, operationId: op(10), expectedSubject: 'user_A' })).toEqual({ status: 'applied', revision: 1 });
  });
  it('queues measured progress only with consent and protects its cloud owner', async () => {
    const db = new DatabaseSync(':memory:');
    db.exec('PRAGMA foreign_keys=ON');
    for (const migration of migrations) db.exec(migration);
    db.prepare('INSERT INTO profile VALUES (?,?,?,?,?,?,?,?,?,?,?)').run(...Object.values(profile));
    db.prepare('INSERT INTO habits (id,owner_id,name,description,category,icon,frequency,days,weekly_target,start_date,archived,reminder_time,created_at,habit_type,target_value,unit,increment) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(...Object.values(habit), 'quantity', 4, 'L', 0.5);
    const progress = { id: `${habit.id}:2026-11-05`, habit_id: habit.id, day: '2026-11-05', amount: 2, target_snapshot: 4, unit_snapshot: 'L', updated_at: '2026-11-05T12:00:00.000Z' };
    db.prepare('INSERT INTO habit_progress (id,habit_id,day,amount,target_snapshot,unit_snapshot,updated_at) VALUES (?,?,?,?,?,?,?)').run(...Object.values(progress));
    expect(db.prepare("SELECT count(*) AS n FROM sync_outbox WHERE kind='habit_progress'").get()?.n).toBe(0);
    db.exec("UPDATE sync_control SET choice='enabled' WHERE id=1");
    db.prepare('UPDATE habit_progress SET amount=3 WHERE id=?').run(progress.id);
    expect(db.prepare('SELECT action FROM sync_outbox WHERE kind=? AND record_id=?').get('habit_progress', progress.id)?.action).toBe('upsert');
    db.close();
    const t = convexTest(schema, modules);
    const alice = t.withIdentity({ subject: 'user_A', issuer: 'https://clerk.example' });
    const bob = t.withIdentity({ subject: 'user_B', issuer: 'https://clerk.example' });
    await alice.mutation(api.eligibility.accept, adultAgreement(profile.birth_date));
    await bob.mutation(api.eligibility.accept, adultAgreement(profile.birth_date));
    await alice.mutation(api.sync.apply, { kind: 'profile', clientId: profile.id, payload: JSON.stringify(profile), expectedRevision: 0, operationId: op(11), expectedSubject: 'user_A' });
    await alice.mutation(api.sync.apply, { kind: 'habits', clientId: habit.id, payload: JSON.stringify(habit), expectedRevision: 0, operationId: op(12), expectedSubject: 'user_A' });
    expect(await bob.mutation(api.sync.apply, { kind: 'habit_progress', clientId: progress.id, payload: JSON.stringify(progress), expectedRevision: 0, operationId: op(13), expectedSubject: 'user_B' })).toMatchObject({ status: 'rejected', code: 'dependency' });
    expect(await alice.mutation(api.sync.apply, { kind: 'habit_progress', clientId: progress.id, payload: JSON.stringify(progress), expectedRevision: 0, operationId: op(14), expectedSubject: 'user_A' })).toEqual({ status: 'applied', revision: 1 });
  });
});
