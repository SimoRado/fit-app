# Convex architecture audit — December 12, 2026, with cleanup update December 13

## Verified account state

The existing Development account currently has 15 live `syncRecords`, no tombstones or duplicate `(kind, clientId)` keys, and 17 operation receipts. Its profile and canonical reservation are consistent, sync state is initialized at sequence 17, and its reset generation remains active. The latest aggregate check did not inspect or print record payloads. Device attribution and iPhone restoration still require physical testing.

The former `InvalidModules` error could not be reproduced from a direct inline query. Convex CLI analyzes `--inline-query` as a temporary module; this is the failure surface, but the precise historical analyzer cause is unavailable. The script now invokes a deployed, read-only `internalQuery` and accepts `-Subject`, avoiding temporary module compilation and unreliable piped `Read-Host` input. It prints aggregates only. The repaired script completed successfully against `greedy-scorpion-117`.

## Complete table inventory

The counts below are the post-cleanup Development counts. The deployment `greedy-scorpion-117` has 12 declared tables and 25 physical table names: 13 undeclared legacy tables remain visible, each with zero documents. Production remains unchanged and still has its previous schema and endpoints. `accountDeletion.cleanBatch` removes owner data from the retained tables only.

| Table (Dev count) | Purpose and access | Data class / decision |
|---|---|---|
| `eligibility` (8) | Consent, age and legal versions; `eligibility`, `security`, `sync` read/write | Customer legal data; retain |
| `ageRejections` (0) | Underage rejection marker; `eligibility` read/write | Security/legal; retain |
| `profiles` (0) | Old typed profile | Empty, undeclared legacy table; dashboard removal pending |
| `habits` (0) | Old typed habits | Empty, undeclared legacy table; dashboard removal pending |
| `habitCompletions` (0) | Old habit completion rows | Empty, undeclared legacy table; dashboard removal pending |
| `missions` (0) | Old typed missions | Empty, undeclared legacy table; dashboard removal pending |
| `missionCompletions` (0) | Old mission completions | Empty, undeclared legacy table; dashboard removal pending |
| `exercises` (0) | Old typed exercises | Empty, undeclared legacy table; dashboard removal pending |
| `routines` (0) | Old typed routines | Empty, undeclared legacy table; dashboard removal pending |
| `workouts` (0) | Old nested workout documents | Empty, undeclared legacy table; dashboard removal pending |
| `weights` (0) | Old typed weight entries | Empty, undeclared legacy table; dashboard removal pending |
| `measurements` (0) | Old typed measurements | Empty, undeclared legacy table; dashboard removal pending |
| `restDays` (0) | Old typed rest days | Empty, undeclared legacy table; dashboard removal pending |
| `favorites` (0) | Old typed favorites | Empty, undeclared legacy table; dashboard removal pending |
| `preferences` (0) | Old typed settings | Empty, undeclared legacy table; dashboard removal pending |
| `syncRecords` (22) | Canonical 22-kind versioned records/tombstones; `sync` reads/writes | Customer fitness data; retain |
| `syncOperations` (25) | Idempotency receipts and change sequence; `sync` reads/writes | Customer sync metadata; retain |
| `syncState` (2) | Readiness, sequence, quota counters and rate tokens; `sync` reads/writes | Sync metadata; retain |
| `syncProfileReservations` (2) | One canonical profile ID before first upload; `sync` reads/writes | Identity metadata; retain |
| `syncResetGenerations` (1) | Blocks obsolete pre-reset queues; `sync` reads/writes | Safety metadata; retain while old iPhone exists |
| `securityRateLimits` (0) | Provider-backed deletion action rate limit; `accountDeletion` reads/writes | Security metadata; retain |
| `deletionJobs` (9) | Durable cloud/RevenueCat/Clerk deletion workflow; `accountDeletion`, `security`, `sync` read/write | Customer support/legal workflow; retain |
| `deletionReceiptEvidence` (0) | Expiring completion proof after job purge; `accountDeletion` reads/writes | Deletion proof; retain |
| `deletionReceiptHashes` (0) | Prevents receipt reuse; `accountDeletion` reads/writes | Deletion security; retain |
| `appleDeletionChallenges` (0) | Short-lived Apple authorization challenges; `accountDeletion` reads/writes | Security metadata; retain |

`accountDeletionActions` orchestrates deletion mutations and provider calls. Current mobile code uses `sync`, `eligibility`, `identity` and account-deletion APIs, with SQLite as local persistence. All 22 synchronized kinds use `syncRecords`. The old profile, habits, weights and records modules have been removed from source and Development; Production still serves its old public endpoints until a separately authorized Production deploy.

## Architecture choice

**Approved and implemented: Option A keeps `syncRecords` as the canonical fitness store**, plus the five sync metadata tables. The payload is serialized JSON, not a typed Convex object. `sync.apply` parses it, checks the per-kind field contract, values, IDs, parent references, size/quota, revisions and ownership before writing. The `(owner, kind, clientId)` index gives efficient exact-record lookup; owner pagination supports snapshot restore. Kind-wide reads share that index, while field filtering/analytics inside payloads require application parsing or a future derived index. JSON adds serialization and prevents Convex schema-level field typing. It does not duplicate fitness data in the legacy tables. The current design already supports offline SQLite queues, idempotency, tombstones and automatic cross-device restore.

Option B would improve dashboard readability, typed fields, field-specific indexes and future web queries. It would require typed tables for all 22 kinds, an atomic mapping from each table's writes to one ordered change feed, preservation of revision/idempotency/tombstone/reset semantics, backfill, dual-read compatibility and account-deletion changes. This is materially more migration and maintenance risk for the present phone app. A web app can use the current API initially; revisit typed projections if concrete server-side query needs arise. A single shared sync engine is essential with either model.

**Current declared schema: 12 tables** — `eligibility`, `ageRejections`, `syncRecords`, `syncOperations`, `syncState`, `syncProfileReservations`, `syncResetGenerations`, `securityRateLimits`, `deletionJobs`, `deletionReceiptEvidence`, `deletionReceiptHashes`, `appleDeletionChallenges`. Development schema deployment removed the 13 legacy definitions and their indexes. Convex keeps undeclared physical tables visible until each is explicitly deleted; those 13 Development tables remain empty pending the dashboard action. Production has not been changed.

Profile reservations could be folded into `syncState`, but that requires a one-time identity-safe migration without meaningful runtime benefit. `syncState` counters duplicate quantities derivable from row scans but make quota checks and readiness bounded. `syncOperations` grows with each accepted operation; new receipts store fingerprints instead of payload copies. Retention cannot safely be shortened without a defined maximum offline interval and checkpoint protocol. The reset generation should remain until the old iPhone queue cannot reconnect; it is also a useful general safeguard for account-scoped resets.

## Synthetic data and remaining verification

Three generated matrix-test owners were verified against the Development test generator, its synthetic consent/profile signatures, operation receipt counts and record shapes. Cleanup removed 121 `syncRecords`, 124 operation receipts, 3 sync states, 3 profile reservations and 3 eligibility rows. The private manifest now confirms zero remaining rows for each owner in sync records, receipts, state, reservation, eligibility and reset-generation checks. The deletion function was removed after cleanup. Nine unrelated deletion jobs were preserved; all are completed. The manifest is stored outside the repository at `%LOCALAPPDATA%\Cubyfit\ConvexCleanup\development-synthetic-cleanup.json` and contains aggregates plus private owner identifiers, not payloads.

The repaired read-only account script confirms 15 live records, 17 receipts, zero duplicate keys, a consistent profile, and active reset-generation protection. The reset-generation marker remains active. The nine deletion jobs remain intact and completed. The private manifest at `%LOCALAPPDATA%\Cubyfit\ConvexCleanup\development-synthetic-cleanup.json` records the exact three synthetic owners, zero owner-associated rows after cleanup, Development table counts, the intact real-account aggregates, and the preserved deletion jobs; it is outside the repository and contains no record payloads.

## Regression validation

After the schema and endpoint changes, the full Vitest run passed: 106 test files, 1,109 passed, 1 skipped, 0 failed. The passing coverage includes sync, restoration, migrations, access/security, and account deletion. `npx tsc --noEmit`, `npx expo lint`, and Convex code generation plus Convex TypeScript checking also completed successfully. One earlier parallel test run had a timing timeout under concurrent CPU load; the isolated four-worker full-suite rerun passed.

Source search found no obsolete calls to the removed profile, habits, weights, or records endpoints. Development function inventory has the canonical sync endpoints and the internal diagnostics query; the temporary cleanup mutation is absent. Diagnostics are gated by a Development-only environment flag. Production has no diagnostics or cleanup function and was not modified.

## Pending dashboard action and Production procedure

The Development deletion of the 13 physical empty tables could not be completed through the available dashboard session. Do not use a database bypass. In Convex Dashboard, open project `fitapp`, select the Development deployment `greedy-scorpion-117`, open **Data**, and for each of `profiles`, `habits`, `habitCompletions`, `missions`, `missionCompletions`, `exercises`, `routines`, `workouts`, `weights`, `measurements`, `restDays`, `favorites`, and `preferences`: confirm the selected deployment is still `greedy-scorpion-117`, confirm the table contains zero documents, open that table's **⋮** menu, choose **Delete table**, and confirm the table name. Then verify the 12 declared essential tables remain. Convex documents this as a permanent table-and-data deletion action ([Data page](https://docs.convex.dev/dashboard/deployments/data)).

Production is deployment `different-cat-438`; its 13 legacy tables were read-only checked empty before this Development cleanup, and no Production schema or data change has been made. For a future separately authorized release: use a Production-scoped deployment key in a secure, untracked env file; run Convex `deploy --dry-run --env-file <secure-prod-env-file> --codegen enable --typecheck enable`; verify that the target is exactly `different-cat-438` and the generated diff contains only the approved legacy schema/index and endpoint removals; stop if either check differs. Only after explicit release authorization run the same command without `--dry-run`, then verify the Production schema/function inventory and recheck legacy table counts before any separately authorized physical-table deletion. No Production command has been executed.
