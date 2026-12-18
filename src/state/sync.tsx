import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useAuth } from '@clerk/expo';
import { useConvex, useConvexAuth, useQuery } from 'convex/react';
import { api } from '../../convex/_generated/api';
import { getLocalAccount, getLocalDataEpoch, localSyncGeneration } from '../data/db';
import { acknowledge, activateAutomaticSync, applyCloud, baselineComplete, confirmLocalHealthSyncWithdrawal, localPayload, localProfileId, localRevision, localSyncStatus, markBaselineComplete, markConflict, markFailure, pendingOperations, recordSyncSuccess, requestLocalHealthSyncWithdrawal, syncCursor, type SyncChoice } from '../data/syncLocal';
import { runSyncCycle } from '../services/syncEngine';
import { submitPendingSyncWithdrawal } from '../services/pendingSyncWithdrawal';
import { syncPollDelayMs } from '../services/syncFailures';
import { useApp } from './app';
import { reportFailure } from '../core/monitoring';
import { PRIVACY_VERSION, TERMS_VERSION } from '../../shared/legalVersions';

type Phase = 'local' | 'waiting' | 'syncing' | 'synced' | 'offline' | 'error' | 'conflict' | 'held';
type Failure = { kind: string; action: string; operation_id: string; category: string; detail: string; next_retry_at: number };
type WithdrawalStatus = 'authorized' | 'pending' | 'withdrawn' | 'not_authorized' | 'failed';
type State = { phase: Phase; choice: SyncChoice; baseline: boolean; pending: number; conflicts: number; failureCount: number; failures: Failure[]; lastCheck: string | null; error: string | null; withdrawalStatus: WithdrawalStatus; withdrawalAt: number | null; withdrawDataSync: () => Promise<void>; authorizationRestored: () => void };
const Context = createContext<State | null>(null);

export function SyncProvider({ children }: { children: React.ReactNode }) {
  const { userId } = useAuth();
  const { isAuthenticated } = useConvexAuth();
  const client = useConvex();
  const remoteEligibility = useQuery(api.eligibility.current, isAuthenticated ? {} : 'skip');
  const { revision, refresh, profile, legalAccepted, ageRejected } = useApp();
  const [choice, setChoice] = useState<SyncChoice>('ask');
  const [baseline, setBaseline] = useState(false);
  const [pending, setPending] = useState(0);
  const [conflicts, setConflicts] = useState(0);
  const [failureCount, setFailureCount] = useState(0);
  const [failures, setFailures] = useState<Failure[]>([]);
  const [lastCheck, setLastCheck] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>('waiting');
  const [error, setError] = useState<string | null>(null);
  const [withdrawalStatus, setWithdrawalStatus] = useState<WithdrawalStatus>('not_authorized');
  const [withdrawalAt, setWithdrawalAt] = useState<number | null>(null);
  const [nonce, setNonce] = useState(0);
  const [foreground, setForeground] = useState(AppState.currentState === 'active');
  const pollDelayMs = useRef(120_000);
  const lastRunAt = useRef(0);
  const busy = useRef(false);
  const withdrawalBlocked = useRef(false);
  const withdrawalPersistenceFailed = useRef(false);

  const submitSavedWithdrawal = useCallback(async (owner: string, requestedAt: number) => {
    if (getLocalAccount() !== owner) return false;
    const delivered = await submitPendingSyncWithdrawal(requestedAt,
      () => client.mutation(api.eligibility.withdrawHealthSync, { expectedSubject: owner }),
      async () => {
        if (getLocalAccount() !== owner) throw Error('Account changed before confirming the withdrawal request');
        await confirmLocalHealthSyncWithdrawal(owner);
      });
    if (!delivered.handled || getLocalAccount() !== owner) return false;
    const result = delivered.result;
    withdrawalBlocked.current = true;
    setWithdrawalStatus('withdrawn');
    setWithdrawalAt(result.withdrawnAt);
    setPhase('waiting');
    setError(null);
    return result.withdrawn;
  }, [client]);

  async function withdrawDataSync() {
    const owner = userId;
    if (!owner || getLocalAccount() !== owner) throw Error('Sign in to manage account synchronization');
    // Block the current cycle synchronously, before waiting for SQLite or network work.
    withdrawalBlocked.current = true;
    setWithdrawalStatus('pending');
    setPhase('waiting');
    setError(null);
    try {
      const requestedAt = await requestLocalHealthSyncWithdrawal(owner);
      withdrawalPersistenceFailed.current = false;
      if (getLocalAccount() !== owner) return;
      setWithdrawalStatus('pending');
      if (!isAuthenticated) { setPhase('offline'); return; }
      try { await submitSavedWithdrawal(owner, requestedAt); }
      catch (cause) {
        if (getLocalAccount() !== owner) return;
        const detail = cause instanceof Error ? cause.message : '';
        setError(/network|fetch|connection|offline/i.test(detail)
          ? 'This device has paused synchronization. The withdrawal is saved and will be sent before any queued fitness operations when you reconnect. Account-wide withdrawal is still pending.'
          : 'This device has paused synchronization. The withdrawal is saved, but account-wide confirmation is still pending.');
        setPhase(/network|fetch|connection|offline/i.test(detail) ? 'offline' : 'error');
      }
    } catch {
      // Keep the in-memory block if local persistence itself failed; report that the durable request was not saved.
      setWithdrawalStatus('failed');
      withdrawalPersistenceFailed.current = true;
      const error = new Error('This device paused synchronization for this session, but the withdrawal request could not be saved. Account-wide withdrawal is not confirmed. Retry the request before leaving this device.');
      setError(error.message);
      setPhase('error');
      throw error;
    }
  }

  function authorizationRestored() {
    withdrawalBlocked.current = false;
    withdrawalPersistenceFailed.current = false;
    setWithdrawalStatus('authorized');
    setError(null);
    setNonce(value => value + 1);
  }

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
    const identityCurrent = () => active && !!owner && getLocalAccount() === owner && getLocalDataEpoch() === epoch;
    const current = () => identityCurrent() && !withdrawalBlocked.current;
    const assertCurrent = () => { if (!current()) throw Error('Account changed during synchronization'); };
    const run = async () => {
      if (!foreground || !identityCurrent() || busy.current) return;
      busy.current = true;
      lastRunAt.current = Date.now();
      try {
        const status = await localSyncStatus();
        if (!identityCurrent()) return;
        setChoice(status.choice); setBaseline(status.baseline); setPending(status.pending); setConflicts(status.conflicts); setFailureCount(status.failureCount); setFailures(status.failures); setLastCheck(status.lastCheck);
        pollDelayMs.current = syncPollDelayMs(foreground, false, status.pending, status.failureCount) ?? 120_000;
        if (status.withdrawalRequestedAt !== null) {
          withdrawalBlocked.current = true;
          setWithdrawalStatus('pending');
          if (!isAuthenticated) { setPhase('offline'); return; }
          try { await submitSavedWithdrawal(owner!, status.withdrawalRequestedAt); }
          catch (cause) {
            if (identityCurrent()) {
              const detail = cause instanceof Error ? cause.message : '';
              setError(/network|fetch|connection|offline/i.test(detail)
                ? 'The withdrawal is saved on this device and will be sent before any queued fitness operations when you reconnect. Account-wide withdrawal is still pending.'
                : 'The withdrawal is saved on this device, but account-wide confirmation is still pending.');
              setPhase(/network|fetch|connection|offline/i.test(detail) ? 'offline' : 'error');
            }
          }
          return;
        }
        if (remoteEligibility?.healthSyncAuthorized && !withdrawalPersistenceFailed.current) withdrawalBlocked.current = false;
        else withdrawalBlocked.current = true;
        setWithdrawalStatus(remoteEligibility?.healthSyncAuthorized ? withdrawalPersistenceFailed.current ? 'failed' : 'authorized' : remoteEligibility?.healthSyncAuthorizationState === 'withdrawn' ? 'withdrawn' : 'not_authorized');
        setWithdrawalAt(remoteEligibility?.healthSyncAuthorizationState === 'withdrawn' ? remoteEligibility.healthSyncWithdrawnAt : null);
        if (ageRejected || (profile && !legalAccepted)) { setPhase('waiting'); return; }
        if (!isAuthenticated) { setPhase('waiting'); return; }
        if (!remoteEligibility?.healthSyncAuthorized || remoteEligibility.termsVersion !== TERMS_VERSION || remoteEligibility.privacyVersion !== PRIVACY_VERSION) { setPhase('waiting'); return; }
        if (status.choice !== 'enabled') { await activateAutomaticSync(); if (!current()) return; setChoice('enabled'); }
        setPhase('syncing'); setError(null);
        const expectedGeneration = await localSyncGeneration();
        const applied = await runSyncCycle(owner!, current, {
          ensureReady: expectedSubject => client.mutation(api.sync.ensureReady, { expectedSubject, expectedGeneration }),
          profileIdentity: expectedSubject => client.query(api.sync.profileIdentity, { expectedSubject }),
          apply: args => client.mutation(api.sync.apply, { ...args, expectedGeneration }),
          startSnapshot: expectedSubject => client.query(api.sync.startSnapshot, { expectedSubject }),
          snapshotPage: (expectedSubject, watermark, cursor) => client.query(api.sync.snapshotPage, { expectedSubject, watermark, paginationOpts: { numItems: 50, cursor } }),
          changes: (expectedSubject, afterSequence, watermark) => client.query(api.sync.changes, { expectedSubject, afterSequence, watermark }),
        }, { pendingOperations, localPayload, localRevision, localProfileId, baselineComplete, markBaselineComplete,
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
        setPending(after.pending); setConflicts(after.conflicts); setFailureCount(after.failureCount); setFailures(after.failures); setLastCheck(after.lastCheck); setBaseline(after.baseline);
        const recoveryHeld = 'recoveryHeld' in applied && applied.recoveryHeld;
        const resetRequired = 'resetRequired' in applied && applied.resetRequired;
        setError(recoveryHeld ? 'Account synchronization is paused for recovery. Changes remain on this device.' : resetRequired ? 'Restart the app to finish preparing account synchronization.' : null);
        setPhase(recoveryHeld ? 'held' : resetRequired ? 'error' : after.conflicts ? 'conflict' : after.failures.some(f => ['validation', 'auth', 'quota', 'upgrade'].includes(f.category)) ? 'error' : after.pending || applied.incomplete || !after.baseline ? 'waiting' : 'synced');
        pollDelayMs.current = recoveryHeld || resetRequired ? 60_000 : syncPollDelayMs(foreground, Boolean(applied.incomplete), after.pending, after.failureCount) ?? 120_000;
      } catch (cause) {
        if (identityCurrent() && !withdrawalBlocked.current) {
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
  }, [client, isAuthenticated, remoteEligibility?.healthSyncAuthorized, remoteEligibility?.healthSyncAuthorizationState, remoteEligibility?.healthSyncWithdrawnAt, remoteEligibility?.termsVersion, remoteEligibility?.privacyVersion, userId, revision, nonce, refresh, profile, legalAccepted, ageRejected, foreground, submitSavedWithdrawal]);

  return <Context.Provider value={{ phase, choice, baseline, pending, conflicts, failureCount, failures, lastCheck, error, withdrawalStatus, withdrawalAt, withdrawDataSync, authorizationRestored }}>{children}</Context.Provider>;
}
export function useSync() { const value = useContext(Context); if (!value) throw Error('SyncProvider missing'); return value; }
