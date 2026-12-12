import { describe, expect, it, vi } from 'vitest';
import { runSyncCycle, type SyncCursor, type SyncStore, type SyncTransport } from '../src/services/syncEngine';
import type { CloudRow, OutboxRow } from '../src/data/syncOrder';
import { retryDelayMs, retryDelayWithJitter, syncPollDelayMs } from '../src/services/syncFailures';

const op: OutboxRow = { kind: 'habits', record_id: 'habit-1', action: 'upsert', operation_id: 'a'.repeat(32), conflict: 0 };
function fixture() {
  let queued = true;
  let cursor: SyncCursor | null = null;
  let baseline = false;
  const cloud: CloudRow[] = [{ kind: 'habits', clientId: op.record_id, payload: '{"id":"habit-1"}', revision: 1, deleted: false }];
  const store: SyncStore = {
    pendingOperations: async () => queued ? [op] : [],
    localPayload: async () => '{"id":"habit-1"}', localRevision: async () => 0,
    acknowledge: vi.fn(async () => { queued = false; }), markConflict: vi.fn(async () => {}),
    markFailure: vi.fn(async () => {}), recordSuccess: vi.fn(async () => {}),
    syncCursor: async () => cursor,
    baselineComplete: async () => baseline,
    markBaselineComplete: vi.fn(async () => { baseline = true; }),
    localProfileId: async () => null,
    applyCloud: vi.fn(async (_rows, _account, next) => { cursor = next; return { applied: 1, conflicts: 0 }; }),
  };
  const transport: SyncTransport = {
    ensureReady: vi.fn(async () => ({ ready: true })),
    profileIdentity: vi.fn(async () => ({ profileId: null, reservedId: null })),
    apply: vi.fn(async () => ({ status: 'applied' as const, revision: 1 })),
    startSnapshot: vi.fn(async () => ({ watermark: 1 })),
    snapshotPage: vi.fn(async () => ({ page: cloud, isDone: true, continueCursor: '' })),
    changes: vi.fn(async (_subject, after, watermark) => ({ invalidCursor: false, events: [], nextSequence: watermark, done: true })),
  };
  return { store, transport };
}

describe('sync cycle', () => {
  it('bounds exponential retries and adds jitter', () => {
    expect([1, 2, 3, 10].map(retryDelayMs)).toEqual([5000, 10000, 20000, 300000]);
    expect(retryDelayWithJitter(1, () => 0)).toBe(3750);
    expect(retryDelayWithJitter(10, () => 1)).toBe(375000);
    expect([syncPollDelayMs(false, false, 0, 0), syncPollDelayMs(true, true, 0, 0), syncPollDelayMs(true, false, 3, 0), syncPollDelayMs(true, false, 0, 1), syncPollDelayMs(true, false, 0, 0)]).toEqual([null, 5000, 20000, 60000, 120000]);
  });
  it('restores the baseline before uploading a queued change', async () => {
    const { store, transport } = fixture();
    expect(await runSyncCycle('user_A', () => true, transport, store)).toEqual({ applied: 3, conflicts: 0, incomplete: false });
    expect(transport.apply).toHaveBeenCalledWith({ kind: op.kind, clientId: op.record_id, payload: '{"id":"habit-1"}', expectedRevision: 0, operationId: op.operation_id, expectedSubject: 'user_A' });
    expect(store.acknowledge).toHaveBeenCalledWith(op, 1);
    expect(store.applyCloud).toHaveBeenNthCalledWith(1, expect.any(Array), 'user_A', { version: 2, phase: 'changes', sequence: 1, watermark: null }, expect.any(Function));
    expect(store.applyCloud).toHaveBeenNthCalledWith(2, [], 'user_A', { version: 2, phase: 'changes', sequence: 1, watermark: null }, expect.any(Function));
    expect(store.recordSuccess).toHaveBeenCalledWith('user_A');
    expect(vi.mocked(transport.snapshotPage).mock.invocationCallOrder[0]).toBeLessThan(vi.mocked(transport.apply).mock.invocationCallOrder[0]);
  });
  it('keeps outbox data during initialization and does not poll failed setup as a tight loop', async () => {
    const { store, transport } = fixture();
    transport.ensureReady = vi.fn(async () => ({ ready: false, retryAfterMs: 2000 }));
    expect(await runSyncCycle('user_A', () => true, transport, store)).toEqual({ applied: 0, conflicts: 0, incomplete: true, deferred: true });
    expect(transport.apply).not.toHaveBeenCalled();
    expect(store.acknowledge).not.toHaveBeenCalled();
  });
  it('classifies an account recovery hold without reading or uploading its queue', async () => {
    const { store, transport } = fixture();
    const pending = vi.spyOn(store, 'pendingOperations');
    transport.ensureReady = vi.fn(async () => ({ ready: false, reason: 'recovery_hold' as const, retryAfterMs: 60_000 }));
    expect(await runSyncCycle('user_A', () => true, transport, store)).toEqual({ applied: 0, conflicts: 0, incomplete: true, deferred: true, recoveryHeld: true });
    expect(pending).not.toHaveBeenCalled();
    expect(transport.profileIdentity).not.toHaveBeenCalled();
    expect(transport.apply).not.toHaveBeenCalled();
    expect(store.acknowledge).not.toHaveBeenCalled();
  });
  it('preserves competing local profile and pending data before any upload', async () => {
    const { store, transport } = fixture();
    store.localProfileId = async () => 'redmi-profile';
    transport.profileIdentity = async () => ({ profileId: 'iphone-profile', reservedId: null });
    await expect(runSyncCycle('user_A', () => true, transport, store)).rejects.toThrow('profile identity conflict');
    expect(transport.apply).not.toHaveBeenCalled();
    expect(transport.snapshotPage).not.toHaveBeenCalled();
    expect(store.acknowledge).not.toHaveBeenCalled();
  });
  it('does not upload while a paginated baseline is interrupted', async () => {
    const { store, transport } = fixture();
    transport.snapshotPage = vi.fn(async () => ({ page: [], isDone: false, continueCursor: 'next' }));
    expect(await runSyncCycle('user_A', () => true, transport, store)).toMatchObject({ incomplete: true });
    expect(transport.apply).not.toHaveBeenCalled();
    expect(store.markBaselineComplete).not.toHaveBeenCalled();
  });
  it('continues promptly when the final snapshot page uses the page budget', async () => {
    const { store, transport } = fixture();
    store.pendingOperations = async () => [];
    let snapshotPage = 0;
    transport.snapshotPage = vi.fn(async () => ({ page: [], isDone: ++snapshotPage === 5, continueCursor: `page-${snapshotPage}` }));
    expect(await runSyncCycle('user_A', () => true, transport, store)).toMatchObject({ incomplete: true });
    expect(transport.snapshotPage).toHaveBeenCalledTimes(5);
    expect(transport.changes).not.toHaveBeenCalled();
    transport.changes = vi.fn(async (_subject, _after, watermark) => ({ invalidCursor: false, events: [], nextSequence: watermark, done: true }));
    expect(await runSyncCycle('user_A', () => true, transport, store)).toMatchObject({ incomplete: false });
    expect(transport.changes).toHaveBeenCalledTimes(2);
  });
  it('preserves the operation after a network failure and retries with the same ID', async () => {
    const { store, transport } = fixture();
    const realApply = transport.apply;
    let fail = true;
    transport.apply = async args => { if (fail) { fail = false; throw Error('Network offline'); } return realApply(args); };
    await runSyncCycle('user_A', () => true, transport, store);
    expect(store.acknowledge).not.toHaveBeenCalled();
    expect(store.markFailure).toHaveBeenCalledWith(op, 'network', expect.any(String), 1, expect.any(Number));
    await runSyncCycle('user_A', () => true, transport, store);
    expect(store.acknowledge).toHaveBeenCalledWith(op, 1);
  });
  it('does not acknowledge or download after the account changes mid-upload', async () => {
    const { store, transport } = fixture();
    let current = true;
    transport.apply = async () => { current = false; return { status: 'applied', revision: 1 }; };
    await expect(runSyncCycle('user_A', () => current, transport, store)).rejects.toThrow('Account changed');
    expect(store.acknowledge).not.toHaveBeenCalled();
    expect(transport.snapshotPage).toHaveBeenCalled();
    expect(store.applyCloud).toHaveBeenCalled();
  });
  it('marks revision conflicts without deleting the pending operation', async () => {
    const { store, transport } = fixture();
    transport.apply = async () => ({ status: 'conflict', revision: 2 });
    await runSyncCycle('user_A', () => true, transport, store);
    expect(store.markConflict).toHaveBeenCalledWith(op);
    expect(store.acknowledge).not.toHaveBeenCalled();
  });
  it('keeps a conflicted record out of retries while unrelated changes continue', async () => {
    const { store, transport } = fixture();
    const conflicted: OutboxRow = { ...op };
    const unrelated: OutboxRow = { ...op, kind: 'weights', record_id: 'weight-1', operation_id: 'c'.repeat(32) };
    const queue = [conflicted, unrelated];
    store.pendingOperations = async () => queue;
    store.markConflict = vi.fn(async conflicted => { conflicted.conflict = 1; });
    store.acknowledge = vi.fn(async acknowledged => { queue.splice(queue.indexOf(acknowledged), 1); });
    transport.apply = vi.fn(async args => args.kind === 'habits' ? { status: 'conflict' as const, revision: 2 } : { status: 'applied' as const, revision: 1 });

    await runSyncCycle('user_A', () => true, transport, store);

    expect(transport.apply).toHaveBeenCalledTimes(2);
    expect(transport.apply).toHaveBeenNthCalledWith(1, expect.objectContaining({ kind: 'habits', operationId: conflicted.operation_id }));
    expect(transport.apply).toHaveBeenNthCalledWith(2, expect.objectContaining({ kind: 'weights', operationId: unrelated.operation_id }));
    expect(store.markConflict).toHaveBeenCalledWith(conflicted);
    expect(store.acknowledge).toHaveBeenCalledWith(unrelated, 1);
    vi.mocked(transport.apply).mockClear();
    await runSyncCycle('user_A', () => true, transport, store);
    expect(transport.apply).not.toHaveBeenCalled();
  });
  it('stores rate-limit retry timing and leaves the rest of a large queue for later cycles', async () => {
    const { store, transport } = fixture();
    const queue = Array.from({ length: 10_000 }, (_, index) => ({ ...op, record_id: `habit-${index}`, operation_id: index.toString(16).padStart(32, '0') }));
    store.pendingOperations = async () => queue;
    let accepted = 0;
    transport.apply = vi.fn(async args => {
      if (accepted++ < 200) return { status: 'applied' as const, revision: 1 };
      return { status: 'rate_limited' as const, retryAfterMs: 250 };
    });
    await runSyncCycle('user_A', () => true, transport, store);
    expect(transport.apply).toHaveBeenCalledTimes(201);
    expect(store.acknowledge).toHaveBeenCalledTimes(200);
    expect(store.markFailure).toHaveBeenCalledWith(queue[200], 'temporary', expect.any(String), 1, expect.any(Number));
  });
});
