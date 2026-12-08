# Cubyfit Security Remediation Phase 3

**Scope:** account deletion robustness and paused-backup synchronization deletion correctness. Work was performed in `C:\Fit` on the existing worktree. Existing P0 safeguards, Phase 2 sync/accounting/rate limits, and unrelated UI, widget, animation, and runtime changes were preserved. This report records source and synthetic automated-test evidence only; it does not claim provider or physical-device verification.

## Findings and root causes

- **F-03 — permanent provider errors retried indefinitely.** `processJob` previously routed all thrown provider failures through one retry path. There was no terminal operator state, so configuration errors, permissions failures, shared RevenueCat customers and temporary outages could all be retried forever.
- **F-04 — stale receipts could block sign-in.** The public status endpoint could no longer find a completed job after its approximately 30-day retention period. The signed-out app kept displaying deletion progress with no sign-in exit, while a missing receipt did not distinguish expired evidence from a pending job.
- **F-05 — paused-backup deletes could be resurrected.** Sync triggers were active only while backup was enabled. Re-enabling backup scanned rows still present and therefore missed deliberate deletes. Treating every absent local row as deleted would incorrectly turn resets, restores and interrupted operations into cloud deletes.
- **F-07 — receipts were client-generated but not unique.** Although the app already used high-entropy random UUIDs, the server accepted duplicate capabilities and resolved public status with an ambiguous first match.
- **F-08 — local cleanup could become permanently stuck.** Removing the SQLite file was not treated as idempotent, independent stages could overlap, and cleanup did not re-check the active account after awaiting I/O before signing out.

These causes were independently confirmed against current source and reproduced or covered with focused regressions. Existing P0 handling of malformed RevenueCat responses and the independent `REVENUECAT_EXPECTED_PROJECT_ID` check remain intact.

## Deletion failure classification and bounded retries

`convex/accountDeletionActions.ts` now assigns a safe internal category based on the provider response and operation semantics:

| Failure | Handling |
|---|---|
| Network failure / 15-second request timeout | Retryable |
| RevenueCat or Clerk HTTP 408, 425, 423, 429, or 5xx | Retryable; parse `Retry-After` seconds or HTTP-date |
| RevenueCat delete accepted but customer remains on verification GET | Retryable pending confirmation |
| RevenueCat or Clerk HTTP 401/403, missing credentials, incorrect expected project pin | `needs_support` |
| Malformed, ambiguous, paginated, unexpected or invalid provider response; missing RevenueCat project/list/alias route | `needs_support`; never interpret as customer absence |
| RevenueCat customer has another identified account alias | `needs_support`; shared customer is not deleted |
| Missing individual RevenueCat customer or already-absent Clerk user (404) | Safe idempotent success |

Provider requests have a 15-second deadline covering connection and response-body reads. Response bodies over 1 MiB fail closed as invalid provider responses. There are at most **five automatic retries** after an initial attempt. Base delays are 30 seconds, 2 minutes, 8 minutes, 30 minutes and 2 hours, with ±20% jitter. A valid provider delay is honored when longer. An invalid or over-seven-day `Retry-After` enters support-required state instead of creating a long or unbounded retry. Permanent failures transition directly to `needs_support`.

RevenueCat's official API v2 reference documents `Retry-After` on rate-limit responses; the handler uses this information when present ([RevenueCat API v2](https://www.revenuecat.com/docs/api-v2)).

Deletion remains a server-side access block from job creation through completion. `needs_support` means the job is unresolved, not that deletion succeeded; public status remains `pending`, and the app says the account is still blocked. No automatic worker is scheduled in that state.

Each job uses a generation number and transactional claim lease. A claim stores a random lease token for 90 seconds and schedules recovery. Progress, retry, failure and recovery mutations require the current generation and token, so duplicate and stale workers cannot make job-state progress or schedule a second effective retry. Recovery only takes over after lease expiry. Convex documents scheduled functions as durable and scheduling from a mutation as atomic with that mutation ([Convex scheduled functions](https://docs.convex.dev/scheduling/scheduled-functions)). The operator support query is index-backed and paginated.

## Operator visibility and recovery

No external email or Sentry alert is configured by this repository, so delivery is not claimed. `needs_support` is a durable support queue exposed only by the internal, paginated `accountDeletion.operatorNeedsSupport` query. Convex documents that internal functions cannot be called directly from a Convex client ([Convex internal functions](https://docs.convex.dev/functions/internal-functions)). The queue returns only job ID, safe error category, attempts, stage, update time and generation.

An authorized Convex operator should inspect the queue, resolve the project/credential/permission/customer-ownership issue using approved dashboards, and call internal `accountDeletion.operatorRecover` with the job ID and current generation. That mutation resets the automatic attempt counter and schedules one new generation. Ordinary clients have no retry control. Verify the owner-authenticated status and minimal public completion result after recovery. If it fails again, the job returns to `needs_support`; private access remains blocked. The existing verified support address is `privacy@cubyfit.app`.

## Receipt security, expiry and unknown status

The local client retains the existing CSPRNG receipt construction (two UUIDs, 72 hexadecimal/hyphen characters), but persists it in SecureStore **before** sending a request or starting Apple challenge/revocation work. This avoids deleting an account before the device has its recovery capability. Writes to the pending-receipt collection are serialized. The server transaction binds a job to the authenticated owner, allows one effective job per owner, hashes the receipt, reserves the hash in an ownerless uniqueness ledger, and returns the canonical server receipt. Concurrent retries for the same owner recover the same job/receipt. Detailed status remains authenticated and owner-bound.

The public endpoint returns only `{status: 'pending'|'completed'|'unknown'}`. It never reveals owner, email, fitness data, or provider error. If a receipt from an older deployment matches multiple raw jobs, the endpoint returns `unknown` instead of choosing one and risking false completion. Completed deletion jobs and raw receipts are retained for 30 days. On completion, separate evidence stores only the receipt SHA-256, completion time and expiry for **180 days**; it contains no owner or account data. Scheduled expiration removes completion evidence after that period. A separate ownerless `deletionReceiptHashes` ledger retains only the SHA-256 capability hash indefinitely to prevent a receipt from ever being rebound to another job. This ledger is not used to assert completion and contains no owner or personal account data. Incomplete and support-required jobs remain until resolved.

An expired or unknown receipt is not proof of cloud deletion. The client does not delete its local account database or claim cloud completion for `unknown`. It can continue to sign-in while retaining the unresolved receipt and local data. This intentionally avoids the old plan's unsafe suggestion to treat `unknown` as completed after a grace period. When another account is already active, recovery for the old account does not disturb the new one. Minimal hashed completion evidence is a deliberate bounded retention exception, not a provider retention guarantee.

## Local cleanup and account isolation

Cleanup is serialized per user ID and ordered as widget invalidation, reminders for the deleting active account, that account's SQLite database, sign-out only if the same user is still active, then SecureStore receipt removal. The account identity is checked after each awaited stage. Receipt removal is last, so an interruption leaves enough information to retry. Database removal treats only the SDK 58 `DatabaseNotFoundException`/missing-database error as an already completed step; open-handle and other filesystem errors remain retryable cleanup failures. Existing local-data epoch behavior remains intact.

Production SQLite writers intentionally have foreign keys disabled. Account-owned tables are removed explicitly by reset/deletion paths and child records are explicitly handled. The change does not globally enable foreign keys. Local cleanup tests cover interruption and repetition at widget, reminder, database, sign-out and receipt stages, already-missing database files, and account A cleanup while account B is active. Expo SDK 58's versioned [SQLite documentation](https://docs.expo.dev/versions/v58.0.0/sdk/sqlite/) was checked before relying on this API. These tests use deterministic service boundaries; database trigger/materialization and reset behavior use SQLite fixtures with `foreign_keys=OFF`.

## Complete deletion inventory

The owner-indexed Convex batch now includes legacy domain tables `ageRejections`, `eligibility`, `profiles`, `habits`, `habitCompletions`, `missions`, `missionCompletions`, custom `exercises`, `routines`, nested `workouts`, `weights`, `measurements`, `restDays`, `favorites`, `preferences`; Phase 2 tables `syncRecords`, `syncOperations`, `syncState`, and `securityRateLimits`; and `appleDeletionChallenges`. `deletionJobs`, `deletionReceiptEvidence` and the ownerless `deletionReceiptHashes` ledger are deliberately retained according to the policies above. Shared exercise catalogs and public/shared data are not deleted. Convex storage has no current owner file references.

The per-account SQLite reset inventory includes domain records, notification schedules, preferences, profile, sync outbox, versions, failures, conflict copies, cursors/meta and `sync_delete_intents`. Shared catalogs, built-in exercises, `sync_control` and maintenance operation context remain. Widget snapshots and scheduled reminders are separately cleared for only the matching active account. Inventory tests fail if an account-scoped local table is omitted. Deletion rate limiting uses the existing owner-scoped `securityRateLimits` table and is removed during cleanup; provider job processing does not depend on ordinary sync quota.

## Apple Sign In and revocation

Fresh native Apple authorization still requires the owner-bound server challenge, single-use nonce, verified identity token, matching Apple subject, authorization-code exchange and successful token revocation before a deletion job is created. The explicit manual revocation fallback records `manual_required`; it does not claim automated revocation. Clerk email-code reverification retains its current signed-session and recent-factor (10-minute) checks. Challenge records have an expiry and are also included in owner-wide deletion cleanup. The production feature gate is unchanged and remains closed pending Apple verification. Physical-device checks remain outstanding.

## Paused-backup deletion intents (F-05)

An additive SQLite migration adds `sync_delete_intents` and a transaction-scoped `sync_operation_context`. Triggers record an intent only for an explicitly wrapped user deletion while backup is paused and only if that exact row has a prior synchronized revision. The intent carries kind, stable record key, base revision and operation ID. Unsynchronized rows create no cloud delete. Internal reset, remote apply/restore, migration and other maintenance deletes run in maintenance context and do not create intents.

When the user explicitly resumes backup, one exclusive transaction queues current records and materializes remaining intents into the existing `sync_outbox` as deletes with their stable operation IDs. Repeated resume cannot duplicate an operation. Recreated local records cancel the stale intent and are queued as upserts. Existing conflicts stay intact; no deletion is scheduled while a conflict copy/outbox conflict exists. The server's expected revision check detects a remote edit made while the device was paused and preserves it as a conflict rather than overwriting the newer cloud revision. No fitness data or deletion operation is transmitted while backup is paused.

## Incremental synchronization and quotas

The Phase 2 snapshot watermark, server-assigned sequence, cursor, durable fingerprints, tombstones, account-bound requests, quotas, rate limits and local-data epoch are preserved. The change feed orders compact operation receipts by sequence and resolves each referenced key against the current `syncRecords` row; it does not need payload copies in receipts. If the same record changes repeatedly, pages can contain repeated references to its latest row/revision, but the sequence cursor advances through each retained operation and converges to the current state. Tombstones remain in `syncRecords`. A regression creates 57 successive changes to one key across the 50-event page limit, pulls both pages and verifies the final revision is not skipped.

The 100,000 live-record, 100 MiB live-payload and 500,000 lifetime operation-receipt ceilings and Phase 2 rate limits remain unchanged. Deletion jobs and local intent creation do not pass through ordinary sync quotas; cloud account deletion can still be requested at sync quota. Delete operations remain permitted under the receipt ceiling as already designed. The long-term 500,000 receipt lifetime ceiling remains: no unsafe age pruning was added.

## Modified files

Phase 3 implementation changes are in `convex/accountDeletion.ts`, `convex/accountDeletionActions.ts`, `convex/schema.ts`, `src/app/_layout.tsx`, `src/app/delete-account.tsx`, `src/core/i18n.ts`, `src/data/db.ts`, `src/data/deletionCleanup.ts`, `src/data/motivationStore.ts`, `src/data/nutrition.ts`, `src/data/pendingDeletion.ts`, `src/data/routineStore.ts`, `src/data/schema.ts`, `src/data/syncDeletionIntent.ts`, `src/data/syncLocal.ts`, `src/data/syncSchema.ts`, `src/ui/DeletionProgress.tsx`, `tests/accountDeletion.test.ts`, `tests/deletion-local-cleanup.test.ts`, `tests/motivation.test.ts`, `tests/pendingDeletion.test.ts`, and `tests/sync.test.ts`. Related documentation was updated in `ACCOUNT_DELETION_SECURITY.md`, `DATA_PRIVACY.md`, `PRIVACY_POLICY_DRAFT.md` (the historical draft, still not a publication source), `CUBYFIT_SECURITY_EXECUTIVE_SUMMARY.md`, `CUBYFIT_SECURITY_REMEDIATION_PLAN.md` and `CUBYFIT_SECURITY_PHASE2_BACKEND_REPORT.md`. Numerous unrelated dirty files were present before this phase and were preserved.

## Automated validation

All tests use local code and synthetic identities/provider responses. RevenueCat, Clerk, Apple, Convex production and physical-device behavior were not exercised. Results from the final validation run:

| Check | Result |
|---|---|
| Focused account-deletion, cleanup, Apple, reset, sync, abuse, owner-isolation, reminders, widgets and auth suite | **18 files, 179 passed** |
| Complete Vitest suite | **97 files, 1,030 passed, 1 skipped, 0 failed** |
| Application TypeScript (`npx tsc --noEmit`) | **Passed** |
| Convex TypeScript (`npx tsc -p convex/tsconfig.json --noEmit --pretty false`) | **Passed** |
| Expo lint (`npx expo lint`) | **Passed** after moving active-account ref update into an effect |
| Expo public configuration | **Passed**; output suppressed |
| Expo introspected configuration | **Passed**; output suppressed |
| `git diff --check` | **Passed**; Git printed only working-tree LF/CRLF notices |

## Migration, deployment and operational gates

The Convex schema additions are additive: a `needs_support` stage, optional generation/lease/retry metadata, the `by_stage` index, expiring `deletionReceiptEvidence`, and the ownerless `deletionReceiptHashes` uniqueness ledger. Existing job fields and rows remain valid. Local migrations add intent/context tables and explicit paused-delete triggers without changing existing rows or toggling foreign-key enforcement. No destructive migration was run.

Before deploying the updated Convex backend, independently verify and configure `REVENUECAT_EXPECTED_PROJECT_ID` in the target deployment and confirm it matches the shipped App Store and Google Play app mapping. Review RevenueCat v2 secret permissions and matching Clerk production credentials. No environment values or dashboard settings were changed. No Convex deploy, website deploy, EAS build, commit or push was performed.

An attempted standalone `npx convex codegen` connected to the configured deployment while evaluating local configuration, printed an upload-related CLI message and then failed at local typechecking; no generated files changed. Convex's [standalone codegen documentation](https://docs.convex.dev/cli/reference/codegen) says codegen can communicate with a deployment but does not change deployed code. No deploy command was executed. The standalone local Convex TypeScript check passes. This attempt is disclosed because it contacted the configured deployment; check Convex logs if operational confirmation is required.

Remaining release checks include manual operator queue monitoring, dashboard/project/key verification, authenticated recovery rehearsal on a disposable job, Apple sign-in/deletion and token revocation on physical iOS devices, interruption tests on Android and iOS devices, offline receipt recovery beyond 30 days, backup pause/delete/resume with another device editing the same record, and a disposable sandbox-purchase provider deletion. No live customer was deleted, no provider response was observed live, and no support alert delivery is claimed.

## Unresolved risks

- There is no automatic external notification for `needs_support`; operators must monitor the durable internal queue.
- The current support recipient and mailbox delivery have not been independently verified in this phase.
- After 180-day completion evidence expires, a device that remains offline receives `unknown`, retains local data and requires the user/operator to decide further action; cloud deletion is not inferred.
- The client uses high-entropy CSPRNG UUIDs rather than server-minted receipts because pre-request local persistence is needed to recover a lost response.
- SQLite is not encrypted by SQLCipher. Physical-device cleanup timing, OS notification behavior and widget invalidation remain unverified.
- The 500,000 retained sync-operation receipt ceiling is finite and has no safe pruning policy yet.
- A configuration that sets both RevenueCat project IDs to the same wrong project passes the equality check; dashboard project/app mapping remains a required owner check.
- This report describes application retention only. It does not promise deletion timing or retention behavior by Apple, Clerk, RevenueCat, Convex, operating systems or other processors.
