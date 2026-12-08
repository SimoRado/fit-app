/// <reference types="vite/client" />
import { afterEach, describe, expect, it, vi } from 'vitest';
import { convexTest } from 'convex-test';
import schema from '../convex/schema';
import { api } from '../convex/_generated/api';
import { adultAgreement } from './eligibilityFixture';

const modules = import.meta.glob('../convex/**/*.{ts,js}');
const op = (n: number) => n.toString(16).padStart(32, '0');
const preference = (key: string, value = 'value') => ({ key, value });
const setup = async (subject = 'user_A') => {
  const t = convexTest(schema, modules);
  const user = t.withIdentity({ subject, issuer: 'https://clerk.example' });
  await user.mutation(api.eligibility.accept, adultAgreement());
  const owner = await t.run(async ctx => (await ctx.db.query('eligibility').first())!.owner);
  return { t, user, owner };
};
afterEach(() => vi.useRealTimers());

describe('sync quotas and abuse controls', () => {
  it('rejects new live records over quota while accounting and operations remain unchanged', async () => {
    const { t, user, owner } = await setup();
    await t.run(async ctx => ctx.db.insert('syncState', { owner, initialized: true, liveRecords: 100_000, liveBytes: 1024, sequence: 0, rateTokens: 20, rateUpdatedAt: Date.now() }));
    const result = await user.mutation(api.sync.apply, { kind: 'preferences', clientId: 'theme', payload: JSON.stringify(preference('theme')), expectedRevision: 0, operationId: op(1), expectedSubject: 'user_A' });
    expect(result).toEqual({ status: 'quota_exceeded', limit: 'records' });
    expect(await t.run(async ctx => (await ctx.db.query('syncState').withIndex('by_owner', q => q.eq('owner', owner)).unique())?.liveRecords)).toBe(100_000);
    expect(await t.run(async ctx => ctx.db.query('syncRecords').withIndex('by_owner', q => q.eq('owner', owner)).collect())).toEqual([]);
    expect(await t.run(async ctx => ctx.db.query('syncOperations').withIndex('by_owner', q => q.eq('owner', owner)).collect())).toEqual([]);
  });

  it('counts update and delete deltas transactionally and allows deletion while above quota', async () => {
    const { t, user, owner } = await setup();
    const oldPayload = JSON.stringify(preference('existing', 'a'));
    await t.run(async ctx => {
      await ctx.db.insert('syncState', { owner, initialized: true, liveRecords: 100_000, liveBytes: 100 * 1024 * 1024, sequence: 4, rateTokens: 20, rateUpdatedAt: Date.now() });
      await ctx.db.insert('syncRecords', { owner, kind: 'preferences', clientId: 'existing', payload: oldPayload, revision: 1, deleted: false, updatedAt: Date.now(), sequence: 4 });
    });
    const updated = JSON.stringify(preference('existing', 'b'));
    expect(await user.mutation(api.sync.apply, { kind: 'preferences', clientId: 'existing', payload: updated, expectedRevision: 1, operationId: op(2), expectedSubject: 'user_A' })).toEqual({ status: 'applied', revision: 2 });
    expect(await t.run(async ctx => (await ctx.db.query('syncState').withIndex('by_owner', q => q.eq('owner', owner)).unique())?.liveRecords)).toBe(100_000);
    expect(await user.mutation(api.sync.apply, { kind: 'preferences', clientId: 'existing', payload: null, expectedRevision: 2, operationId: op(3), expectedSubject: 'user_A' })).toEqual({ status: 'applied', revision: 3 });
    const [state, record] = await t.run(async ctx => Promise.all([
      ctx.db.query('syncState').withIndex('by_owner', q => q.eq('owner', owner)).unique(),
      ctx.db.query('syncRecords').withIndex('by_owner_kind_id', q => q.eq('owner', owner).eq('kind', 'preferences').eq('clientId', 'existing')).unique(),
    ]));
    expect(state?.liveRecords).toBe(99_999);
    expect(state?.liveBytes).toBe(100 * 1024 * 1024 - new TextEncoder().encode(updated).length);
    expect(record).toMatchObject({ deleted: true, revision: 3 });
  });

  it('rejects byte growth at the storage limit and accepts a smaller replacement', async () => {
    const { t, user, owner } = await setup();
    const oldPayload = JSON.stringify(preference('existing', 'x'));
    await t.run(async ctx => {
      await ctx.db.insert('syncState', { owner, initialized: true, liveRecords: 1, liveBytes: 100 * 1024 * 1024, operationCount: 0, sequence: 1, rateTokens: 200, rateUpdatedAt: Date.now() });
      await ctx.db.insert('syncRecords', { owner, kind: 'preferences', clientId: 'existing', payload: oldPayload, revision: 1, deleted: false, updatedAt: Date.now(), sequence: 1 });
    });
    const larger = JSON.stringify(preference('existing', 'x'.repeat(100)));
    expect(await user.mutation(api.sync.apply, { kind: 'preferences', clientId: 'existing', payload: larger, expectedRevision: 1, operationId: op(48), expectedSubject: 'user_A' })).toEqual({ status: 'quota_exceeded', limit: 'bytes' });
    const smaller = JSON.stringify(preference('existing', ''));
    expect(await user.mutation(api.sync.apply, { kind: 'preferences', clientId: 'existing', payload: smaller, expectedRevision: 1, operationId: op(49), expectedSubject: 'user_A' })).toEqual({ status: 'applied', revision: 2 });
    const [state, record, operations] = await t.run(async ctx => Promise.all([
      ctx.db.query('syncState').withIndex('by_owner', q => q.eq('owner', owner)).unique(),
      ctx.db.query('syncRecords').withIndex('by_owner_kind_id', q => q.eq('owner', owner).eq('kind', 'preferences').eq('clientId', 'existing')).unique(),
      ctx.db.query('syncOperations').withIndex('by_owner', q => q.eq('owner', owner)).collect(),
    ]));
    expect(state?.liveBytes).toBe(100 * 1024 * 1024 - new TextEncoder().encode(oldPayload).length + new TextEncoder().encode(smaller).length);
    expect(record).toMatchObject({ payload: smaller, revision: 2, deleted: false });
    expect(operations).toHaveLength(1);
  });

  it('initializes old-account usage in bounded resumable batches', async () => {
    vi.useFakeTimers();
    const { t, user, owner } = await setup();
    const entries = Array.from({ length: 150 }, (_, i) => ({ key: `legacy-${i}`, value: 'old' }));
    await t.run(async ctx => {
      for (const row of entries) await ctx.db.insert('syncRecords', { owner, kind: 'preferences', clientId: row.key, payload: JSON.stringify(row), revision: 1, deleted: false, updatedAt: Date.now() });
      await ctx.db.insert('syncRecords', { owner, kind: 'preferences', clientId: 'deleted', payload: null, revision: 2, deleted: true, updatedAt: Date.now() });
      await ctx.db.insert('syncOperations', { owner, operationId: op(40), kind: 'preferences', clientId: 'old-a', payload: '{"key":"old-a","value":"x"}', revision: 1 });
      await ctx.db.insert('syncOperations', { owner, operationId: op(41), kind: 'preferences', clientId: 'old-b', payload: '{"key":"old-b","value":"x"}', revision: 1 });
    });
    expect(await user.mutation(api.sync.ensureReady, { expectedSubject: 'user_A' })).toEqual({ ready: false, retryAfterMs: 2_000 });
    await t.finishAllScheduledFunctions(() => vi.runAllTimers());
    const state = await t.run(async ctx => ctx.db.query('syncState').withIndex('by_owner', q => q.eq('owner', owner)).unique());
    expect(state).toMatchObject({ initialized: true, liveRecords: 150, operationCount: 2, liveBytes: entries.reduce((sum, row) => sum + new TextEncoder().encode(JSON.stringify(row)).length, 0) });
  });

  it('enforces the per-account token bucket and returns a bounded retry delay', async () => {
    const { t, user, owner } = await setup();
    await t.run(async ctx => ctx.db.insert('syncState', { owner, initialized: true, liveRecords: 0, liveBytes: 0, sequence: 0, rateTokens: 0, rateUpdatedAt: Date.now() }));
    expect(await user.mutation(api.sync.apply, { kind: 'preferences', clientId: 'k', payload: JSON.stringify(preference('k')), expectedRevision: 0, operationId: op(4), expectedSubject: 'user_A' })).toEqual({ status: 'rate_limited', retryAfterMs: 50 });
    expect(await t.run(async ctx => ctx.db.query('syncOperations').withIndex('by_owner', q => q.eq('owner', owner)).collect())).toEqual([]);
  });

  it('caps retained operation receipts while preserving replay and live-record deletions', async () => {
    const { t, user, owner } = await setup();
    const payload = JSON.stringify(preference('existing', 'live'));
    await t.run(async ctx => {
      await ctx.db.insert('syncState', { owner, initialized: true, liveRecords: 1, liveBytes: new TextEncoder().encode(payload).length, operationCount: 500_000, sequence: 0, rateTokens: 20, rateUpdatedAt: Date.now() });
      await ctx.db.insert('syncRecords', { owner, kind: 'preferences', clientId: 'existing', payload, revision: 1, deleted: false, updatedAt: Date.now() });
    });
    expect(await user.mutation(api.sync.apply, { kind: 'preferences', clientId: 'another', payload: JSON.stringify(preference('another')), expectedRevision: 0, operationId: op(45), expectedSubject: 'user_A' })).toEqual({ status: 'quota_exceeded', limit: 'operations' });
    const deletion = { kind: 'preferences' as const, clientId: 'existing', payload: null, expectedRevision: 1, operationId: op(46), expectedSubject: 'user_A' };
    expect(await user.mutation(api.sync.apply, deletion)).toEqual({ status: 'applied', revision: 2 });
    expect(await user.mutation(api.sync.apply, deletion)).toEqual({ status: 'applied', revision: 2 });
    expect(await user.mutation(api.sync.apply, { ...deletion, clientId: 'never-existed', expectedRevision: 0, operationId: op(47) })).toEqual({ status: 'applied', revision: 0 });
    const [state, operations] = await t.run(async ctx => Promise.all([
      ctx.db.query('syncState').withIndex('by_owner', q => q.eq('owner', owner)).unique(),
      ctx.db.query('syncOperations').withIndex('by_owner', q => q.eq('owner', owner)).collect(),
    ]));
    expect(state?.operationCount).toBe(500_001);
    expect(operations).toHaveLength(1);
  });

  it('preserves semantic idempotency, lost-ack replay, concurrent retries, and compact receipts', async () => {
    const { t, user, owner } = await setup();
    const original = preference('theme', 'dark');
    const args = { kind: 'preferences' as const, clientId: original.key, payload: JSON.stringify(original), expectedRevision: 0, operationId: op(5), expectedSubject: 'user_A' };
    const [first, concurrent] = await Promise.all([user.mutation(api.sync.apply, args), user.mutation(api.sync.apply, args)]);
    expect(first).toEqual({ status: 'applied', revision: 1 });
    expect(concurrent).toEqual(first);
    expect(await user.mutation(api.sync.apply, { ...args, payload: '{"value":"dark","key":"theme"}' })).toEqual(first);
    expect(await user.mutation(api.sync.apply, { ...args, payload: JSON.stringify(preference('theme', 'light')) })).toMatchObject({ status: 'rejected', code: 'operation_id_reused' });
    expect(await user.mutation(api.sync.apply, { ...args, expectedRevision: 1 })).toMatchObject({ status: 'rejected', code: 'operation_id_reused' });
    const [operations, records] = await t.run(async ctx => Promise.all([
      ctx.db.query('syncOperations').withIndex('by_owner', q => q.eq('owner', owner)).collect(),
      ctx.db.query('syncRecords').withIndex('by_owner', q => q.eq('owner', owner)).collect(),
    ]));
    expect(operations).toHaveLength(1);
    expect(operations[0]).toMatchObject({ fingerprint: expect.stringMatching(/^[0-9a-f]{64}$/), sequence: 1 });
    expect(operations[0]).not.toHaveProperty('payload');
    expect(records).toHaveLength(1);
  });

  it('accounts for concurrent distinct writes transactionally', async () => {
    const { t, user, owner } = await setup();
    await t.run(async ctx => ctx.db.insert('syncState', { owner, initialized: true, liveRecords: 0, liveBytes: 0, operationCount: 0, sequence: 0, rateTokens: 200, rateUpdatedAt: Date.now() }));
    const payloads = Array.from({ length: 100 }, (_, index) => {
      const row = preference(`parallel-${index}`);
      return { kind: 'preferences' as const, clientId: row.key, payload: JSON.stringify(row), expectedRevision: 0, operationId: op(5_000 + index), expectedSubject: 'user_A' };
    });
    const results = await Promise.all(payloads.map(args => user.mutation(api.sync.apply, args)));
    expect(results.every(result => result.status === 'applied')).toBe(true);
    const [state, records, operations] = await t.run(async ctx => Promise.all([
      ctx.db.query('syncState').withIndex('by_owner', q => q.eq('owner', owner)).unique(),
      ctx.db.query('syncRecords').withIndex('by_owner', q => q.eq('owner', owner)).collect(),
      ctx.db.query('syncOperations').withIndex('by_owner', q => q.eq('owner', owner)).collect(),
    ]));
    expect(state).toMatchObject({ liveRecords: 100, operationCount: 100, sequence: 100 });
    expect(state?.liveBytes).toBe(payloads.reduce((total, item) => total + new TextEncoder().encode(item.payload).length, 0));
    expect(records).toHaveLength(100);
    expect(operations).toHaveLength(100);
  });

  it('replays pre-migration payload receipts without rewriting them', async () => {
    const { t, user, owner } = await setup();
    const row = preference('legacy', 'offline');
    const payload = JSON.stringify(row);
    await t.run(async ctx => {
      await ctx.db.insert('syncState', { owner, initialized: true, liveRecords: 1, liveBytes: new TextEncoder().encode(payload).length, sequence: 0, rateTokens: 20, rateUpdatedAt: Date.now() });
      await ctx.db.insert('syncRecords', { owner, kind: 'preferences', clientId: row.key, payload, revision: 1, deleted: false, updatedAt: Date.now() });
      await ctx.db.insert('syncOperations', { owner, operationId: op(6), kind: 'preferences', clientId: row.key, payload, revision: 1 });
    });
    expect(await user.mutation(api.sync.apply, { kind: 'preferences', clientId: row.key, payload, expectedRevision: 0, operationId: op(6), expectedSubject: 'user_A' })).toEqual({ status: 'applied', revision: 1 });
    const receipt = await t.run(async ctx => ctx.db.query('syncOperations').withIndex('by_owner_operation', q => q.eq('owner', owner).eq('operationId', op(6))).unique());
    expect(receipt).toMatchObject({ payload, revision: 1 });
    expect(receipt?.sequence).toBeUndefined();
  });

  it('binds sync operations to the current subject and safely rejects old clients', async () => {
    const { t, user, owner } = await setup();
    const args = { kind: 'preferences' as const, clientId: 'x', payload: JSON.stringify(preference('x')), expectedRevision: 0, operationId: op(7) };
    await expect(user.mutation(api.sync.apply, args)).rejects.toThrow('Sync protocol upgrade required');
    await expect(user.mutation(api.sync.apply, { ...args, expectedSubject: 'user_B' })).rejects.toThrow('Sync account mismatch');
    expect(await t.run(async ctx => ctx.db.query('syncRecords').withIndex('by_owner', q => q.eq('owner', owner)).collect())).toEqual([]);
  });
});

describe('monotonic incremental pull', () => {
  it('survives equal wall-clock timestamps and updates during snapshot pagination', async () => {
    const { user } = await setup();
    for (let i = 0; i < 60; i++) {
      const row = preference(`p-${i}`);
      expect(await user.mutation(api.sync.apply, { kind: 'preferences', clientId: row.key, payload: JSON.stringify(row), expectedRevision: 0, operationId: op(100 + i), expectedSubject: 'user_A' })).toMatchObject({ status: 'applied' });
    }
    const start = await user.query(api.sync.startSnapshot, { expectedSubject: 'user_A' });
    const first = await user.query(api.sync.snapshotPage, { expectedSubject: 'user_A', watermark: start.watermark, paginationOpts: { numItems: 50, cursor: null } });
    expect(first.page).toHaveLength(50);
    const updated = first.page[0];
    const content = JSON.parse(updated.payload!) as { key: string; value: string };
    await user.mutation(api.sync.apply, { kind: 'preferences', clientId: updated.clientId, payload: JSON.stringify({ ...content, value: 'changed during snapshot' }), expectedRevision: updated.revision, operationId: op(300), expectedSubject: 'user_A' });
    const added = preference('late');
    await user.mutation(api.sync.apply, { kind: 'preferences', clientId: added.key, payload: JSON.stringify(added), expectedRevision: 0, operationId: op(301), expectedSubject: 'user_A' });
    const second = await user.query(api.sync.snapshotPage, { expectedSubject: 'user_A', watermark: start.watermark, paginationOpts: { numItems: 50, cursor: first.continueCursor } });
    expect(second.isDone).toBe(true);
    const watermark = await user.query(api.sync.startSnapshot, { expectedSubject: 'user_A' });
    const changes = await user.query(api.sync.changes, { expectedSubject: 'user_A', afterSequence: start.watermark, watermark: watermark.watermark });
    expect(changes.invalidCursor).toBe(false);
    expect(changes.done).toBe(true);
    expect(changes.events.map(row => row.clientId).sort()).toEqual([updated.clientId, 'late'].sort());
    expect(changes.events.find(row => row.clientId === updated.clientId)?.payload).toContain('changed during snapshot');
    expect(await user.query(api.sync.changes, { expectedSubject: 'user_A', afterSequence: watermark.watermark, watermark: watermark.watermark })).toMatchObject({ invalidCursor: false, events: [], done: true });
    expect(await user.query(api.sync.changes, { expectedSubject: 'user_A', afterSequence: 0, watermark: watermark.watermark + 1 })).toMatchObject({ invalidCursor: true });
  });

  it('delivers remote tombstones as sequence-ordered changes', async () => {
    const { user } = await setup();
    const row = preference('to-delete');
    await user.mutation(api.sync.apply, { kind: 'preferences', clientId: row.key, payload: JSON.stringify(row), expectedRevision: 0, operationId: op(400), expectedSubject: 'user_A' });
    const before = await user.query(api.sync.startSnapshot, { expectedSubject: 'user_A' });
    await user.mutation(api.sync.apply, { kind: 'preferences', clientId: row.key, payload: null, expectedRevision: 1, operationId: op(401), expectedSubject: 'user_A' });
    const after = await user.query(api.sync.startSnapshot, { expectedSubject: 'user_A' });
    const changes = await user.query(api.sync.changes, { expectedSubject: 'user_A', afterSequence: before.watermark, watermark: after.watermark });
    expect(changes.events).toMatchObject([{ kind: 'preferences', clientId: 'to-delete', payload: null, revision: 2, deleted: true }]);
  });
});
