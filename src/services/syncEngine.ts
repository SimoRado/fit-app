import type { CloudRow, OutboxRow, SyncKind } from '../data/syncOrder';
import { classifySyncFailure, orderedBehindFailure, retryDelayWithJitter, type FailureCategory } from './syncFailures';

type ApplyResult =
  | { status: 'applied'; revision: number }
  | { status: 'conflict'; revision: number }
  | { status: 'rate_limited'; retryAfterMs: number }
  | { status: 'initializing'; retryAfterMs: number }
  | { status: 'quota_exceeded'; limit: 'records' | 'bytes' | 'operations' }
  | { status: 'rejected'; code: string; message: string };
type Page = { page: CloudRow[]; isDone: boolean; continueCursor: string };
export type SyncCursor =
  | { version: 2; phase: 'snapshot'; watermark: number; cursor: string | null }
  | { version: 2; phase: 'changes'; sequence: number; watermark: number | null };
export type SyncTransport = {
  ensureReady: (expectedSubject: string) => Promise<{ ready: boolean; reason?: 'recovery_hold' | 'reset_required'; retryAfterMs?: number }>;
  profileIdentity: (expectedSubject: string) => Promise<{ profileId: string | null; reservedId: string | null }>;
  apply: (args: { kind: SyncKind; clientId: string; payload: string | null; expectedRevision: number; operationId: string; expectedSubject: string }) => Promise<ApplyResult>;
  startSnapshot: (expectedSubject: string) => Promise<{ watermark: number }>;
  snapshotPage: (expectedSubject: string, watermark: number, cursor: string | null) => Promise<Page>;
  changes: (expectedSubject: string, afterSequence: number, watermark: number) => Promise<{ invalidCursor: boolean; events: CloudRow[]; nextSequence: number; done: boolean }>;
};
export type SyncStore = {
  pendingOperations: () => Promise<OutboxRow[]>;
  localPayload: (op: OutboxRow) => Promise<string | null>;
  localRevision: (kind: SyncKind, id: string) => Promise<number>;
  acknowledge: (op: OutboxRow, revision: number) => Promise<void>;
  markConflict: (op: OutboxRow) => Promise<void>;
  markFailure: (op: OutboxRow, category: FailureCategory, detail: string, attempts: number, retryAt: number) => Promise<void>;
  recordSuccess: (account: string) => Promise<void>;
  syncCursor: () => Promise<SyncCursor | null>;
  baselineComplete: () => Promise<boolean>;
  markBaselineComplete: () => Promise<void>;
  localProfileId: () => Promise<string | null>;
  applyCloud: (rows: CloudRow[], account: string, cursor: SyncCursor, assertCurrent: () => void) => Promise<{ applied: number; conflicts: number }>;
};

const MAX_PULL_PAGES_PER_CYCLE = 5;
const retryable = (category: FailureCategory) => category === 'network' || category === 'temporary';

function invalidCursorError(cause: unknown) { return /invalid.?cursor|cursor.*invalid/i.test(cause instanceof Error ? cause.message : String(cause)); }

async function startSnapshot(transport: SyncTransport, account: string, check: () => void) {
  const started = await transport.startSnapshot(account);
  check();
  return { version: 2 as const, phase: 'snapshot' as const, watermark: started.watermark, cursor: null };
}

/** Runs bounded pages and commits each page with its local cursor in one SQLite transaction. */
async function pullCloud(account: string, check: () => void, transport: SyncTransport, store: SyncStore) {
  let cursor = await store.syncCursor();
  let applied = 0, conflicts = 0, pageCount = 0;
  let pullCompleted = false;
  if (!cursor) cursor = await startSnapshot(transport, account, check);

  while (pageCount < MAX_PULL_PAGES_PER_CYCLE) {
    check();
    if (cursor.phase === 'snapshot') {
      let response: Page;
      try {
        response = await transport.snapshotPage(account, cursor.watermark, cursor.cursor);
      } catch (cause) {
        if (!invalidCursorError(cause)) throw cause;
        cursor = await startSnapshot(transport, account, check);
        response = await transport.snapshotPage(account, cursor.watermark, null);
      }
      check();
      const next: SyncCursor = response.isDone
        ? { version: 2, phase: 'changes', sequence: cursor.watermark, watermark: null }
        : { ...cursor, cursor: response.continueCursor };
      const outcome = await store.applyCloud(response.page, account, next, check);
      check();
      applied += outcome.applied; conflicts += outcome.conflicts; cursor = next; pageCount++;
      if (response.isDone) continue;
      continue;
    }

    const watermark: number = cursor.watermark ?? (await transport.startSnapshot(account)).watermark;
    check();
    const response = await transport.changes(account, cursor.sequence, watermark);
    check();
    if (response.invalidCursor) {
      cursor = await startSnapshot(transport, account, check);
      continue;
    }
    const next: SyncCursor = response.done
      ? { version: 2, phase: 'changes', sequence: response.nextSequence, watermark: null }
      : { version: 2, phase: 'changes', sequence: response.nextSequence, watermark };
    const outcome = await store.applyCloud(response.events, account, next, check);
    check();
    applied += outcome.applied; conflicts += outcome.conflicts; cursor = next; pageCount++;
    if (response.done) { pullCompleted = true; break; }
  }

  return { applied, conflicts, incomplete: !pullCompleted };
}

export async function runSyncCycle(account: string, isCurrent: () => boolean, transport: SyncTransport, store: SyncStore) {
  const check = () => { if (!isCurrent()) throw Error('Account changed during synchronization'); };
  check();
  const readiness = await transport.ensureReady(account);
  check();
  if (!readiness.ready) return readiness.reason === 'recovery_hold'
    ? { applied: 0, conflicts: 0, incomplete: true, deferred: true, recoveryHeld: true }
    : readiness.reason === 'reset_required' ? { applied: 0, conflicts: 0, incomplete: true, deferred: true, resetRequired: true }
    : { applied: 0, conflicts: 0, incomplete: true, deferred: true };

  let baseline = await store.baselineComplete();
  let initialApplied = 0, initialConflicts = 0;
  if (!baseline) {
    const remote = await transport.profileIdentity(account);
    check();
    const localId = await store.localProfileId();
    check();
    if (localId && ((remote.profileId && remote.profileId !== localId) || (remote.reservedId && remote.reservedId !== localId))) {
      throw Error('Account profile identity conflict; local changes are preserved for recovery');
    }
    const first = await pullCloud(account, check, transport, store);
    check();
    initialApplied = first.applied; initialConflicts = first.conflicts;
    if (first.incomplete) return { applied: initialApplied, conflicts: initialConflicts, incomplete: true };
    await store.markBaselineComplete();
    check();
    baseline = true;
  }

  const failed: OutboxRow[] = [];
  for (const op of await store.pendingOperations()) {
    check();
    if (op.conflict || ['validation', 'auth', 'quota', 'upgrade'].includes(op.failure_category ?? '') || (op.next_retry_at ?? 0) > Date.now() || failed.some(previous => orderedBehindFailure(op, previous))) {
      failed.push(op);
      continue;
    }
    const payload = await store.localPayload(op);
    const expectedRevision = await store.localRevision(op.kind, op.record_id);
    check();
    let result: ApplyResult;
    try {
      result = await transport.apply({ kind: op.kind, clientId: op.record_id, payload, expectedRevision, operationId: op.operation_id, expectedSubject: account });
    } catch (cause) {
      check();
      const category = classifySyncFailure(cause);
      const attempts = (op.attempts ?? 0) + 1;
      const detail = category === 'validation' ? 'The server rejected this record. Review it or retry after a backend update.'
        : category === 'dependency' ? 'A required parent record has not synchronized.'
        : category === 'auth' ? 'Cloud authentication is unavailable.'
        : category === 'upgrade' ? 'Update the app to resume cloud synchronization.'
        : 'Cloud service temporarily unavailable.';
      await store.markFailure(op, category, detail, attempts, retryable(category) ? Date.now() + retryDelayWithJitter(attempts) : 0);
      failed.push(op);
      if (category === 'network' || category === 'auth' || category === 'temporary') break;
      continue;
    }

    check();
    if (result.status === 'conflict') { await store.markConflict(op); continue; }
    if (result.status === 'applied') { await store.acknowledge(op, result.revision); continue; }
    if (result.status === 'rate_limited' || result.status === 'initializing') {
      const attempts = (op.attempts ?? 0) + 1;
      const retryAt = Date.now() + Math.max(result.retryAfterMs, retryDelayWithJitter(attempts));
      await store.markFailure(op, 'temporary', 'Cloud sync is temporarily busy. Changes remain on this device.', attempts, retryAt);
      failed.push(op);
      break;
    }
    const category: FailureCategory = result.status === 'quota_exceeded' ? 'quota' : result.code === 'dependency' ? 'dependency' : 'validation';
    const detail = result.status === 'quota_exceeded'
      ? result.limit === 'operations'
        ? 'Cloud sync history reached its safety limit. Deletions still work; contact support before continuing synchronization.'
        : `Cloud storage limit reached (${result.limit}). Delete cloud records or retry after making space.`
      : result.status === 'rejected' && result.code === 'dependency' ? 'A required parent record has not synchronized.'
      : 'The server rejected this record. Review it or retry after a backend update.';
    await store.markFailure(op, category, detail, (op.attempts ?? 0) + 1, 0);
    failed.push(op);
  }

  check();
  const outcome = await pullCloud(account, check, transport, store);
  check();
  if (!outcome.incomplete) await store.recordSuccess(account);
  return { ...outcome, applied: outcome.applied + initialApplied, conflicts: outcome.conflicts + initialConflicts };
}
