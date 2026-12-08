import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useAuth } from '@clerk/expo';
import { useConvex, useConvexAuth } from 'convex/react';
import { api } from '../../convex/_generated/api';
import { getLocalAccount, getLocalDataEpoch } from '../data/db';
import { acknowledge, applyCloud, chooseSync, localPayload, localRevision, localSyncStatus, markConflict, markFailure, pendingOperations, recordSyncSuccess, retrySyncFailures, syncCursor, type SyncChoice } from '../data/syncLocal';
import { runSyncCycle } from '../services/syncEngine';
import { syncPollDelayMs } from '../services/syncFailures';
import { useApp } from './app';
import { reportFailure } from '../core/monitoring';

type Phase = 'local' | 'waiting' | 'syncing' | 'synced' | 'offline' | 'error' | 'conflict';
type Failure = { kind: string; action: string; operation_id: string; category: string; detail: string; next_retry_at: number };
type State = { phase: Phase; choice: SyncChoice; pending: number; conflicts: number; failureCount: number; failures: Failure[]; lastCheck: string | null; error: string | null; enable: () => Promise<void>; keepLocal: () => Promise<void>; retry: () => Promise<void> };
const Context = createContext<State | null>(null);

export function SyncProvider({ children }: { children: React.ReactNode }) {
  const { userId } = useAuth();
  const { isAuthenticated } = useConvexAuth();
  const client = useConvex();
  const { revision, refresh, profile, legalAccepted, ageRejected } = useApp();
  const [choice, setChoice] = useState<SyncChoice>('ask');
  const [pending, setPending] = useState(0);
  const [conflicts, setConflicts] = useState(0);
  const [failureCount, setFailureCount] = useState(0);
  const [failures, setFailures] = useState<Failure[]>([]);
  const [lastCheck, setLastCheck] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>('waiting');
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);
  const [foreground, setForeground] = useState(AppState.currentState === 'active');
  const pollDelayMs = useRef(120_000);
  const lastRunAt = useRef(0);
  const busy = useRef(false);

  useEffect(() => {
    const listener = AppState.addEventListener('change', state => {
      const active = state === 'active';
      setForeground(active);
      if (active) setNonce(value => value + 1);
    });
    return () => listener.remove();
  }, []);

  useEffect(() => {
    let active = true;
    const owner = userId;
    const epoch = getLocalDataEpoch();
    const current = () => active && !!owner && getLocalAccount() === owner && getLocalDataEpoch() === epoch;
    const assertCurrent = () => { if (!current()) throw Error('Account changed during synchronization'); };
    const run = async () => {
      if (!foreground || !current() || busy.current) return;
      busy.current = true;
      lastRunAt.current = Date.now();
      try {
        const status = await localSyncStatus();
        if (!current()) return;
        setChoice(status.choice); setPending(status.pending); setConflicts(status.conflicts); setFailureCount(status.failureCount); setFailures(status.failures); setLastCheck(status.lastCheck);
        pollDelayMs.current = syncPollDelayMs(foreground, false, status.pending, status.failureCount) ?? 120_000;
        if (ageRejected || (profile && !legalAccepted)) { setPhase('waiting'); return; }
        if (status.choice !== 'enabled') { setPhase('local'); return; }
        if (!isAuthenticated) { setPhase('waiting'); return; }
        setPhase('syncing'); setError(null);
        const applied = await runSyncCycle(owner!, current, {
          ensureReady: expectedSubject => client.mutation(api.sync.ensureReady, { expectedSubject }),
          apply: args => client.mutation(api.sync.apply, args),
          startSnapshot: expectedSubject => client.query(api.sync.startSnapshot, { expectedSubject }),
          snapshotPage: (expectedSubject, watermark, cursor) => client.query(api.sync.snapshotPage, { expectedSubject, watermark, paginationOpts: { numItems: 50, cursor } }),
          changes: (expectedSubject, afterSequence, watermark) => client.query(api.sync.changes, { expectedSubject, afterSequence, watermark }),
        }, { pendingOperations, localPayload, localRevision,
          acknowledge: (op, revision) => acknowledge(op, revision, owner!, assertCurrent),
          markConflict: op => markConflict(op, owner!, assertCurrent),
          markFailure: (op, category, detail, attempts, retryAt) => markFailure(op, category, detail, attempts, retryAt, owner!, assertCurrent),
          recordSuccess: recordSyncSuccess,
          syncCursor: async () => { assertCurrent(); const cursor = await syncCursor(); assertCurrent(); return cursor; },
          applyCloud });
        if (!current()) return;
        if (applied.applied) await refresh();
        const after = await localSyncStatus();
        if (!current()) return;
        setPending(after.pending); setConflicts(after.conflicts); setFailureCount(after.failureCount); setFailures(after.failures); setLastCheck(after.lastCheck);
        setPhase(after.conflicts ? 'conflict' : after.failures.some(f => ['validation', 'auth', 'quota', 'upgrade'].includes(f.category)) ? 'error' : after.pending || applied.incomplete ? 'waiting' : 'synced');
        pollDelayMs.current = syncPollDelayMs(foreground, Boolean(applied.incomplete), after.pending, after.failureCount) ?? 120_000;
      } catch (cause) {
        if (current()) {
          const detail = cause instanceof Error ? cause.message : '';
          const offline = /network|fetch|connection|offline/i.test(detail);
          if (!offline) reportFailure('cloud-sync', cause);
          setError(offline ? 'Connection unavailable. Changes remain on this device.' : 'Sync paused after an error. Changes remain on this device.');
          setPhase(offline ? 'offline' : 'error');
          pollDelayMs.current = syncPollDelayMs(foreground, false, 0, 1) ?? 60_000;
        }
      } finally { busy.current = false; }
    };
    // Each local change bumps `revision`; wait briefly so a sync cycle (status queries, network,
    // acknowledgements) never competes with the user's own saves and screen reloads.
    if (!foreground) return () => { active = false; };
    const kick = setTimeout(() => { void run(); }, 1500);
    const timer = setInterval(() => { if (Date.now() - lastRunAt.current >= pollDelayMs.current) void run(); }, 5000);
    return () => { active = false; clearTimeout(kick); clearInterval(timer); };
  }, [client, isAuthenticated, userId, revision, nonce, refresh, profile, legalAccepted, ageRejected, foreground]);

  async function enable() { await chooseSync('enabled'); setChoice('enabled'); setNonce(value => value + 1); }
  async function keepLocal() { await chooseSync('local'); setChoice('local'); setPhase('local'); setNonce(value => value + 1); }
  async function retry() { await retrySyncFailures(); setNonce(value => value + 1); }
  return <Context.Provider value={{ phase, choice, pending, conflicts, failureCount, failures, lastCheck, error, enable, keepLocal, retry }}>{children}</Context.Provider>;
}
export function useSync() { const value = useContext(Context); if (!value) throw Error('SyncProvider missing'); return value; }
