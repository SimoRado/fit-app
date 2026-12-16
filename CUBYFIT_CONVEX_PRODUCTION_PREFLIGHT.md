# Cubyfit Convex Production deployment preflight

15 December 2026. Target: `different-cat-438`. This is a read-only preflight and a proposed command, not authorization to deploy. The five earlier audit reports and Phase 1 package remain the baseline.

## Decision

**NO-GO until the owner resolves the old internal build and verifies private provider dashboard mappings.** The schema, document and dry-run gates below pass with the local legacy-schema retention change. No Production data, tables, settings or functions were changed.

## Production data and validator check

Read-only `npx convex data <table> --deployment different-cat-438 --format jsonLines --limit 9999` was parsed in memory and emitted counts only. None reached the limit.

| Retained table | Documents | Compatibility with current validator |
| --- | ---: | --- |
| `ageRejections` | 1 | Required fields and types match; no unexpected fields |
| `eligibility` | 2 | Required/optional fields and types match; no unexpected fields |
| `deletionJobs` | 0 | No active or pending jobs |
| `syncRecords` | 0 | Vacuously compatible |
| `syncOperations` | 0 | Vacuously compatible |

The check compared document shapes and types, without printing values or identifiers. It does not establish business-level validity of the two eligibility records. The owner confirmed all 13 legacy fitness tables are empty. No data backfill is needed for those tables on this evidence; keep them until old-client compatibility and retention decisions are settled.

## Old-client and provider evidence

- Read-only EAS listing found **16 internal builds**, including **one finished Android `production-smoke` build from 22 November 2026** (commit `a8ffa780fdaff73a244d1e6201bc1209933590b3`) and two failed `production-smoke` attempts. The `production-smoke` profile is configured for Production services. The build may still be installed or distributed; EAS build history cannot prove usage or queued local writes. The owner must identify every tester/install and confirm the build is retired or its offline queue has been safely uploaded before replacing old Production endpoints.
- A bounded read-only Production log-history sample with success events returned **zero events**. This provides no positive evidence of recent old endpoint calls and does not prove inactivity; logs have a limited history and offline clients may not call the backend until later.
- The Production function inventory has 32 functions; the current Development/source inventory has 45. The exact name-level delta is below. Old `profile`, `habits`, `weights`, `records`, and `accountDeletion:retry` endpoints would disappear. Existing `sync:apply`, `eligibility:accept`, and deletion internals change arguments/behavior. Old sync writes lacking `expectedSubject` are rejected by the new handler.
- Name-only Production environment inventory confirms all 10 required names. In-memory comparisons, with no values printed, confirm `CLERK_FRONTEND_API_URL` equals the owner-confirmed `https://clerk.cubyfit.app`, `APPLE_NATIVE_CLIENT_ID` equals native bundle `com.bettereveryday.fitness`, and `REVENUECAT_PROJECT_ID` is nonempty and equals `REVENUECAT_EXPECTED_PROJECT_ID`. The owner confirmed OIDC application ID `convex`. Secret validity, Clerk key permissions, RevenueCat API key's actual project, Apple Team/Key/App ID linkage, and dashboard policy state still require private provider-dashboard checks.

## Exact dry-run result

The installed Convex CLI 1.49.0 supports `deploy --dry-run`. A process-local Production selector avoided the earlier Development-vs-Production target mismatch prompt without using `--yes` or answering a prompt. The command completed against the displayed target `https://different-cat-438.convex.cloud`:

```powershell
$env:CONVEX_DEPLOYMENT = 'prod:different-cat-438'
npx convex deploy --dry-run --codegen enable --typecheck enable
```

The first dry run on the unmodified 12-table source would have removed **31 legacy indexes**, so it did **not** meet the requirement to leave legacy tables untouched. `convex/schema.ts` now temporarily retains the 13 legacy table definitions and indexes, copied from the previous deployed-schema revision. The final dry run passed schema validation and TypeScript, reported **“No indexes are deleted by this push”**, and listed these **13 added indexes**:

| Table | Added indexes |
| --- | --- |
| `appleDeletionChallenges` | `by_owner`, `by_receipt` |
| `deletionJobs` | `by_receipt_hash`, `by_stage` |
| `deletionReceiptEvidence` | `by_expiry`, `by_receipt_hash` |
| `deletionReceiptHashes` | `by_receipt_hash` |
| `securityRateLimits` | `by_owner`, `by_owner_bucket` |
| `syncOperations` | `by_owner_sequence` |
| `syncProfileReservations` | `by_owner` |
| `syncResetGenerations` | `by_owner` |
| `syncState` | `by_owner` |

The schema gains seven tables: `appleDeletionChallenges`, `deletionReceiptEvidence`, `deletionReceiptHashes`, `securityRateLimits`, `syncProfileReservations`, `syncResetGenerations`, and `syncState`. It retains the 13 empty legacy tables with their existing validators/indexes and retains `ageRejections`, `eligibility`, `deletionJobs`, `syncRecords`, and `syncOperations`. Existing validator changes include optional health-sync authorization on `eligibility`, optional sequence/fingerprint metadata on sync records/operations, and optional deletion recovery/Apple-revocation metadata. The three nonempty documents pass the new shapes. The dry run also reports a change to the server version for Node.js actions; it reports **no authentication provider additions/removals** and no index removals. The CLI's summary does not enumerate function changes, so read-only Production and Development function specs were compared separately.

### Function inventory delta

**Added (25):** `accountDeletion:claim`, `consumeAppleChallenge`, `createAppleChallenge`, `discardAppleChallenges`, `expireAppleChallenge`, `expireReceiptEvidence`, `operatorNeedsSupport`, `operatorRecover`, `recoverWorker`, `takeActionRateToken`; `accountDeletionActions:prepare`, `prepareAppleReverification`, `submitAppleAuthorization`, `useManualAppleRevocationFallback`; `eligibility:authorizeHealthSync`; `sync:accountResetGeneration`, `changes`, `ensureReady`, `establishDevCleanStart`, `initializeUsageBatch`, `profileIdentity`, `reserveProfileIdentity`, `snapshotPage`, `startSnapshot`; `syncDiagnostics:ownerSummary`.

**Removed (12):** `accountDeletion:retry`; `habits:completions`, `list`, `save`, `setCompletion`; `profile:current`, `save`; `records:get`, `list`; `weights:history`, `remove`, `save`.

**Changed signatures/metadata (9):** `sync:apply` adds `expectedGeneration` and `expectedSubject`; `eligibility:accept` adds `healthSyncAuthorized`; `accountDeletion:begin`, `cleanBatch`, `advance`, `complete`, `fail`, `resume`, and `accountDeletionActions:processJob` change job/recovery arguments. Shared function behavior can also change without a signature delta; in particular `accountDeletionActions:request` now directs callers to `prepare`.

The 13 legacy tables will remain physically present and indexed in this first deployment. Their eventual removal is **not automatic**. After all old clients are retired and a separate retention/data-deletion decision is authorized, remove their schema definitions/indexes in a later reviewed deployment and delete the empty physical tables only through a separately approved dashboard/CLI action. Recheck zero counts immediately before any later removal.

## Deployment command after explicit authorization

Run from the reviewed `C:\Fit` revision in a fresh PowerShell session, after confirming the old build is retired, private provider mappings, and a repeated dry run with the same index/function delta. The selector must display `different-cat-438`. Do not use `--yes`, `--skip-large-indexes-check`, or `--allow-unstaging-schema`.

```powershell
$env:CONVEX_DEPLOYMENT = 'prod:different-cat-438'
npx convex deploy --dry-run --codegen enable --typecheck enable
npx convex deploy --codegen enable --typecheck enable --message "Cubyfit sync protocol rollout; retain legacy tables"
```

The second command is **not authorized by this preflight**. If the first command reports any removed index, incompatible validator, unexpected target or function change, stop and review again.

## Post-deployment verification plan

1. Confirm the CLI success line and Convex Dashboard → `fitapp` → Production `different-cat-438` → Deployments/Logs show the intended version and no schema/index failure. Do not run old-client writes as a test.
2. Read-only recheck counts: legacy 13 remain zero; `ageRejections=1`, `eligibility=2`, and `deletionJobs=syncRecords=syncOperations=0` unless an approved disposable-account test changed them. Confirm all 18 pre-existing physical tables remain, the seven new table definitions are deployed, the 13 new indexes are enabled/backfilled, and no legacy index disappeared. Convex may not list a newly declared table as physical until its first document is inserted.
3. Re-read Production function metadata: confirm all expected added/removed names and changed signatures; verify auth remains `https://clerk.cubyfit.app` / `convex`. Inspect errors, latency and quotas in Convex Dashboard → Logs/Usage without exposing customer data.
4. Under a separately approved disposable Production account, verify eligibility, canonical profile reservation, all-kind sync, idempotency, snapshot/change restore, tombstone and deletion. Confirm no legacy-table writes and no local queue loss. The Production Apple flags remain false pending physical revocation evidence.
5. If unexpected client failures arise, the owner may set Production `CUBYFIT_SYNC_PAUSE_ALL=1` in Convex Dashboard → Environment Variables to defer new sync writes while preserving local queues. This is not a universal read stop or rollback. Investigate and ship a compatible forward fix; do not restore old unbound writes or delete tables.

## Remaining owner actions

1. Identify all installs of the finished 22 November `production-smoke` APK and any manually distributed older builds; verify they are retired or their queues have safely uploaded. If old clients must remain, this proposed direct rollout is **NO-GO** and needs a separately reviewed compatibility stage.
2. Privately verify Clerk Production key/template/provider permissions, RevenueCat secret key project/app mapping, and Apple Team/Key/native App ID linkage in their dashboards. Only presence and internal equality were checked here.
3. Reconfirm the 13 legacy table counts and retained-table counts immediately before the real deployment. Review the repeated dry run. Then give **explicit authorization for the exact command above**; any later table removal needs separate authorization.

Local verification after the legacy-schema retention edit: `npx tsc --noEmit` passed, `npx expo lint` passed, `npx vitest run --maxWorkers=4` passed **110 files / 1,125 tests / 1 skipped / 0 failed**, and `git diff --check` passed. No Production deployment or write occurred.
