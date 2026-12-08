# Cubyfit Security Remediation Phase 2

> **Phase 3 update, 6 December 2026:** The paused-backup deletion-intent limitation described below was addressed in source with the explicit local intent and transactional outbox flow documented in `CUBYFIT_SECURITY_PHASE3_DELETION_REPORT.md`. The Phase 2 section remains a record of the earlier phase and its validation snapshot.

**Scope:** backend abuse prevention, incremental synchronization and identity binding. Work performed in the existing `C:\Fit` worktree. The pre-existing P0 fixes, `REVENUECAT_EXPECTED_PROJECT_ID` safeguard and unrelated UI/widget/runtime changes were preserved.

## Findings and root causes

- **F-02 — write/storage abuse:** `sync.apply` validated individual documents but had no per-owner row, byte or request-rate limit. It copied every successful payload into `syncOperations` indefinitely. The older `habits.list`, `habits.completions` and `weights.history` queries used unbounded reads, and the legacy profile/habits/weights mutations remained public. The legacy `records.list` already had a bounded response.
- **F-06 — repeated full downloads:** the client restarted pagination at a null cursor on every pull, and the active foreground poll ran every 20 seconds in addition to a 1.5-second local-change kick. A no-change cycle therefore transferred the full account dataset again.
- **NV-04 — account switch:** the shared Convex client can retry in-flight mutations after authentication changes. The request carried no originating subject, so ownership was derived correctly from the *new* identity but the payload could have come from the prior account.

## Storage limits and accounting

Limits are keyed by the authenticated Convex owner (`tokenIdentifier`); the client cannot submit an owner or usage counter. The selected limits are **100,000 live records**, **100 MiB of live UTF-8 serialized payloads**, **20,000 characters per payload**, and **500,000 retained operation receipts**. The live row and byte limits are intentionally higher than the audit's 50,000/50 MiB examples to leave room for several years of detailed history. As one synthetic five-year profile: four workouts a week, eight exercises and three sets each (about 34,320 records), three food entries and three habit-progress entries daily (about 10,950), daily habit snapshots and weekly weights (about 2,085) total roughly **47,400 records** before profile/setup rows. A busier user can exceed that, so the limit has about 2× headroom. The 100 MiB byte ceiling also permits payloads averaging over 2 KiB across that representative profile. These are protective ceilings, not commercial plan limits.

`syncState` stores live row count, live bytes, operation count, monotonic sequence and rate tokens. Applying an upsert or tombstone updates the record, receipt and usage/sequence state in the same Convex mutation. Payload bytes use UTF-8, not JavaScript character count. Updates apply byte deltas; smaller replacements can reduce usage; deleting a live row decrements both live counters. Tombstones and operation receipts are counted separately from live data. Failed validation, conflict, quota and rate-limit paths do not create user rows or receipts; structured results are used where a rejected result must still persist the token debit. Convex transaction rollback protects thrown failures.

Accounts already holding sync data are initialized through a resumable internal migration: existing `syncRecords` and `syncOperations` are scanned in pages of 100, with a state checkpoint after each page. Writes and pulls wait for initialization. Accounts over a new ceiling keep their data; deletes and byte-reducing replacements remain possible. New upserts are rejected with a structured quota result, and no data is silently removed.

## Rate limiting and retry behavior

`sync.apply` uses a per-owner transactional token bucket with a **200-operation burst and 20 operations/second sustained refill**. This lets a first backup or a long-offline queue upload quickly, then bounds a modified client's sustained request rate. A 10,000-operation queue needs about 8 minutes at the sustained ceiling after the initial burst, excluding network time. Exhaustion returns `{ status: "rate_limited", retryAfterMs }`; it does not throw and roll back the limiter. A request arriving before one token is available makes no state write.

The client leaves rate-limited operations in SQLite, records a temporary failure and retries with bounded exponential backoff plus jitter, using the larger of the server delay and client backoff. Temporary failures are not classified as permanent validation failures. It pauses a queue at the first rate-limit result instead of producing a rapid retry loop. Provider-backed account-deletion preparation actions have a separate owner bucket (five-action burst, one token per 12 seconds); the existing Apple challenge creation limit remains in place. Eligibility accept/reject mutations are naturally owner-singleton/idempotent, not append-only.

## Operation log, replay and tombstones

New operation receipts store a SHA-256 fingerprint of canonical `[kind, clientId, semantic payload, expectedRevision]`, the operation ID, revision and sequence. The raw payload is not duplicated in new receipts. A repeated ID with semantically identical JSON is acknowledged, including after a lost acknowledgement or concurrent retry; changing the payload or expected revision with that ID is rejected. There is no age-based pruning: receipts are retained indefinitely so a device offline for months or years can safely replay.

Existing payload-bearing receipts remain readable and are not rewritten or deleted. Their legacy shape does not contain the original expected revision, so compatibility replay checks the saved kind, client ID and payload and acknowledges the stored revision; it cannot perform the newer expected-revision fingerprint check for those legacy receipts. No old receipt is re-applied as a new data change. Once the 500,000 receipt ceiling is reached, further upserts stop; deletion of existing live rows is still allowed and may extend the receipt count by at most the existing live-row ceiling. No-op deletes that need no data change do not grow the log at that ceiling. This makes log/tombstone storage finite while retaining long-offline deduplication; the account may need support if it reaches the lifetime write ceiling.

Deletion tombstones in `syncRecords` are retained. They are the durable signal that prevents a long-offline device from resurrecting an old cloud record. No tombstone-pruning policy was introduced.

## Incremental sync protocol and local conflict safety

New sync requests carry the producing Clerk subject. The server compares it with the verified Convex identity, while continuing to derive all ownership from the authenticated identity. It is a consistency check, not an authorization credential. The server assigns a monotonically increasing sequence in the same mutation as each new operation and exposes an owner-plus-sequence index.

The first pull uses a server sequence watermark and Convex's stable pagination cursor, in pages of 50. Each page is applied to SQLite in a single exclusive transaction with its next cursor; a local transaction failure leaves both data and cursor unchanged. After the snapshot, change pages read only operation sequences in `(cursor, watermark]`. The client processes at most five pages per cycle and persists each checkpoint before continuing. It resumes an interrupted page, catches up every five seconds, and takes a new snapshot if the cursor is invalid. Sequence ordering handles equal timestamps and client clock differences. Changes arriving after a watermark remain for the next cycle. A snapshot can observe a newer record revision while pagination is in progress; the revision check makes later replay of that operation harmless.

Remote tombstones travel through the same sequence feed. SQLite applies a cloud row only when it has no pending local operation and a matching version baseline. Otherwise it stores the remote copy in the account-local `sync_conflicts` table and advances the cursor without deleting the local change. Existing local rows with no version baseline are also preserved as conflicts during restore. No conflict is silently resolved. A simple backup pause retains the cursor and resumes incrementally. Local reset clears the cursor and conflict copies through the existing explicit account-data inventory; re-enabling after reset starts a safe resnapshot.

Foreground entry starts sync promptly. Local changes are debounced for 1.5 seconds. Idle foreground polling is 120 seconds, pending queues poll at 20 seconds, interrupted restore catches up every five seconds, and failures poll at 60 seconds. Background/inactive apps do not run cycles. Cloud sync still requires an enabled choice and authenticated, prepared account; SQLite remains primary and usable offline.

## Account binding and legacy endpoints

The current app submits only the local outbox for the account selected at cycle start. The client checks the authenticated account and local-data epoch before remote work, before acknowledgements and inside SQLite transactions. Account switch, sign-out and reset invalidate late work. The server rejects a mismatched expected subject; a server-accepted operation that loses its local acknowledgement remains on the originating account's outbox and is safely replayed there.

Current source has no calls to legacy `profile.save`, `habits.save`, `habits.setCompletion`, `weights.save` or `weights.remove`. Those authenticated endpoints now return a stable upgrade error without writing. Legacy reads remain for compatibility and are bounded (habits and completions: 500 rows; weights history: 500; `records.list`: 500). Existing legacy tables remain in the account-deletion inventory. Old cloud data in those domain tables is **not automatically imported into `syncRecords`** by this phase; a later consented migration is needed if a user depends on data that exists only in those legacy cloud tables. Other historical app versions were not available to inventory. Older clients without the subject binding keep local outbox data but cannot continue cloud writes; treat the v2 client as the minimum sync version.

## Deletion inventory, migration and rollout

The Convex deletion job now also removes owner rows from `syncState` and `securityRateLimits`, in owner-indexed batches. The account-deletion regression seeds and verifies removal of both. The new local `sync_conflicts` table is included in the explicit SQLite account reset inventory and reset regression. No Convex or SQLite data is destructively migrated; schema changes are additive, legacy receipts stay intact, and usage initialization is bounded and resumable.

Before any deployment, set and independently verify `REVENUECAT_EXPECTED_PROJECT_ID` for the target deployment as required by the preserved P0 safeguard; this task did not configure it. A coordinated rollout should deploy the additive Convex schema and v2 handlers first, then distribute the v2 client. Old clients will receive a clear protocol-upgrade failure while their local records remain intact. Keep the v2 backend running if an app release is rolled back; a backend rollback after v2 writes would require reconciling usage and sequences before re-enabling v2 sync. No deployment, environment change, dashboard action, build, commit or push occurred here.

## Synthetic resource comparison

This is an analytical synthetic model, not a Convex billing measurement. It assumes `N` live records averaging 500 serialized bytes each, old pages of 100, new snapshot pages of 50, one local changed record also uploaded at 500 bytes, old foreground pulls every 20 seconds, and one idle new poll per 120 seconds. Call counts include readiness, watermark and page requests; payload bytes exclude protocol envelopes and HTTP framing. New initial restore counts include the extra bounded-watermark query after the snapshot and repeated readiness checks when five-page cycles are needed.

| Dataset | Initial restore: old → new (requests / records / approx. bytes) | No-change over 120 s: old → new | One local record change: old → new |
|---:|---|---|---|
| 100 | `1 / 100 / 50 KB` → `6 / 100 / 50 KB` | `6 / 600 / 300 KB` → `3 / 0 / 0 record bytes` | `2 / 100 + 1 upload / ~50.5 KB` → `4 / 1 + 1 upload / ~1 KB` |
| 1,000 | `10 / 1,000 / 500 KB` → `28 / 1,000 / 500 KB` | `60 / 6,000 / 3 MB` → `3 / 0 / 0 record bytes` | `11 / 1,000 + 1 upload / ~500.5 KB` → `4 / 1 + 1 upload / ~1 KB` |
| 10,000 | `100 / 10,000 / 5 MB` → `244 / 10,000 / 5 MB` | `600 / 60,000 / 30 MB` → `3 / 0 / 0 record bytes` | `101 / 10,000 + 1 upload / ~5 MB` → `4 / 1 + 1 upload / ~1 KB` |

Initial restore transfers the dataset once in either protocol and uses more requests in v2 because of smaller pages, bounded work and checkpoints. The sustained gain is on unchanged and one-record-change cycles: no-change pulls transfer no record payload; a one-record change pulls only that record. Each successful new sync operation adds one transactional `syncState` patch for usage, sequence and rate accounting; the old path wrote the record and operation receipt. Read-only watermark/change queries add no backend writes. Existing-account initialization adds one state update per 100-record or 100-operation batch. These synthetic counts do not predict Convex billing or actual serialized document sizes.

## Changed files in this phase

- Backend: `convex/schema.ts`, `convex/sync.ts`, `convex/accountDeletion.ts`, `convex/accountDeletionActions.ts`, `convex/profile.ts`, `convex/habits.ts`, `convex/weights.ts`.
- Client/data: `src/data/schema.ts`, `src/data/syncLocal.ts`, `src/services/syncEngine.ts`, `src/services/syncFailures.ts`, `src/state/sync.tsx`.
- Regression coverage: `tests/sync-abuse.test.ts`, `tests/sync-engine.test.ts`, `tests/sync-restore.test.ts`, `tests/sync.test.ts`, `tests/habit-history-sync.test.ts`, `tests/nutrition.test.ts`, `tests/row-isolation.test.ts`, `tests/convex-auth.test.ts`, `tests/security.test.ts`, `tests/accountDeletion.test.ts`, `tests/local-data-clear.test.ts`.
- Account deletion inventory documentation: `ACCOUNT_DELETION_SECURITY.md`.

Unrelated pre-existing widget, UI, animation, monitoring and runtime changes were left in place.

## Validation and remaining risks

Validation is limited to local TypeScript, lint, Convex test behavior, SQLite regression fixtures and local Expo config resolution. Configuration output was suppressed; the introspection used Google's published sample AdMob identifiers. No production endpoint, dashboard or native device was used. The current Expo SDK is 58; the matching versioned Expo docs and the React Native AppState docs were consulted before using the app-state API.

| Check | Result |
|---|---|
| Full Vitest suite | **97 files, 1,009 passed, 1 skipped, 0 failed** |
| Focused sync, auth, quota/rate, deletion and reset suite | **11 files, 108 passed** |
| Application TypeScript (`npx tsc --noEmit --pretty false`) | Passed |
| Convex TypeScript (`npx tsc -p convex/tsconfig.json --noEmit --pretty false`) | Passed |
| Expo lint (`npx expo lint`) | Passed |
| Expo public config (`npx expo config --type public --json`) | Passed; JSON output suppressed |
| Expo introspected config (`npx expo config --type introspect --json`) | Passed with published sample AdMob identifiers; JSON output suppressed |
| `git diff --check` | Passed; Git printed line-ending conversion notices for existing working-tree files |

Remaining risks and follow-up:

- The 500,000 receipt ceiling is a lifetime write ceiling; users who reach it can delete but cannot sync additional upserts without support intervention. Legacy payload receipts cannot be converted to expected-revision fingerprints without changing old replay semantics.
- Legacy domain-table cloud data is not migrated into `syncRecords`; determine whether a consented import is needed before retiring that data. Old clients need the v2 sync protocol to resume cloud writes.
- Remote conflict copies are preserved and counted, but this phase does not add a conflict-resolution UI. P1-C paused-backup deletion intent remains outside scope; do not infer cloud deletion from a record missing after backup is re-enabled.
- Backend rollback after v2 writes is not a drop-in rollback: older handlers do not maintain the new usage/sequence state. Keep sync paused or remain on the v2 backend until counters and sequence state can be reconciled.
- Physical-device checks remain for background/foreground timing, account switching during actual network requests, long interrupted restores and platform SQLite behavior. No new native module or native project configuration was added, so a native-code rebuild is not required; under the repository's release process without OTA delivery, the JS client changes still need to ship in a new app release binary. No build was started.
