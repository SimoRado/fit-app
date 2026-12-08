# Cubyfit Pre-Launch Security Audit: Technical Report

| | |
|---|---|
| Audit date | 2026-12-05 |
| Projects | `C:\Fit` (Expo SDK 58 app, Convex backend, Cloudflare catalog gateway, iOS widgets) and `C:\fit-legal` (Next.js 16 website) |
| Source reference | `C:\Fit` at commit `c958505` with a **dirty worktree** (25 modified and 10 untracked files, including the pending widget runtime fixes), reviewed as-is. `C:\fit-legal` working tree as-is. |
| Method | Cloudflare `security-audit` skill, full-audit mode, `standard` profile. Phases: reconnaissance, coverage-led hunting (5 parallel read-only hunters plus a direct parent review of all Convex code), parent verification, isolated local reproduction, structured records, independent record verification, and these reports. A fresh verifier that took no part in hunting re-checked every final record against source. Its line corrections and two verdict upgrades (F-08, F-09) are applied here. |
| Machine-readable output | `C:\Users\User\security-audit-skill\Fit\run-1\` (`findings.json`, `coverage-ledger.json`, `run-metadata.json`, reproduction tests in `agents/parent/artifacts/`) |
| Prior runs | No prior run of this skill existed. Earlier in-repo audit documents (`SECURITY_AUDIT*.md`, `CONVEX_*_AUDIT*.md`) were treated as claims to verify, not as evidence. |

---

## 1. Scope, rules followed, and limits

**What was done**
- I read every Convex function in `convex/` line by line myself, plus the shared eligibility and legal-version modules.
- Hunters covered:
  - client authentication and account lifecycle
  - SQLite isolation and sync
  - RevenueCat, AdMob, Sentry, secrets and release configuration
  - iOS widgets
  - the website, the catalog gateway, and dependencies
- I checked every high-impact hunter claim against source before accepting it. One claim was refuted (section 6).
- I ran the existing test suite and 8 isolated reproduction tests. The reproductions live outside the repository and use dummy identities, an in-memory `convex-test` backend, and in-memory/scratch SQLite files.
- I searched git history for secret patterns. I grepped local build exports (`dist-*`, `.expo-*-export`, `builds/`) for credential patterns.

**What was not done, as instructed or by necessity**
- No application source, configuration, database, credential or third-party setting was modified. Nothing was committed, pushed, deployed, built with EAS, or upgraded.
- No request was sent to any deployed service, including the public website. Website header checks are listed as owner checks (NV-08).
- **`npm audit` was not run.** It transmits the dependency tree to the npm registry, which the "do not transmit project data" rule forbids. Dependency review was offline: lockfile source origins, install scripts, and versions (section 9.4).
- **Sandbox deviation.** The skill requires target code to run only inside an OS-enforced sandbox. Windows here cannot provide that. You explicitly asked me to run existing tests and isolated reproductions, so I ran `vitest` locally on your own code. All runs were offline and touched only dummy in-memory or scratch data. The skill's `validate-*.cjs` command-line validators refuse to run on Windows (no `O_NOFOLLOW`), so I called their exported validation functions on the generated JSON instead. Both returned zero errors.
- **No physical iPhone or dashboard access.** Everything that depends on these is listed in section 10.

**Test baseline**: `npx vitest run` gives **94 files, 943 passed, 1 skipped, 0 failed**, in about 30 s.

---

## 2. Overall posture

The backend authorization model is sound:
- Every public Convex function derives the owner from `ctx.auth.getUserIdentity().tokenIdentifier`. No function accepts an owner, user ID, or document ID from the client for a read or write.
- Private-data functions also require server-recorded adult eligibility and acceptance of the current Terms (`convex/security.ts:19-24`).
- Account deletion requires a server-verified Clerk session token with a recent first-factor (`fva`). The Apple path uses a server-issued, owner-bound, single-use, 10-minute nonce challenge, checks Apple's signature, issuer and audience, verifies the identity token both before and after code exchange, and revokes the token.

**No Critical or High vulnerability was confirmed.** The confirmed issues are:
- privacy controls that do less than they promise
- missing abuse and cost limits
- deletion-lifecycle robustness gaps

Several decisive facts can only be checked in a dashboard (RevenueCat, Convex env, EAS env, Cloudflare, Clerk). The most important one is **NV-01**: production account deletion may target the wrong RevenueCat project.

| Severity | Confirmed | Needs validation (no severity assigned) |
|---|---|---|
| Critical | 0 | |
| High | 0 | |
| Medium | 2 | |
| Low | 5 | |
| Informational | 2 | |
| Total | **9** | **8** |

One hunter candidate was rejected after verification. Section 8 lists three documentation-accuracy findings.

---

## 3. Convex externally callable function inventory

There are no HTTP actions (`convex/http.ts` does not exist) and no crons. Terms used in the table:
- **Auth**: identity required.
- **Owner**: owner derived server-side.
- **Elig**: adult and current Terms required, via `requireOwner`.
- **DelBlock**: blocked while a deletion job exists, via `requireAuthenticatedOwner`.

| Function | Type | Auth / Owner / Elig / DelBlock | Input validation | Bounds | Notes |
|---|---|---|---|---|---|
| `health.ping` | query | none | none | n/a | Returns `{ok:true}` only. |
| `identity.current` | query | Auth | none | n/a | Returns the caller's own subject and issuer. |
| `eligibility.current` | query | Auth, Owner, DelBlock | none | `first()` | Own record only. |
| `eligibility.reject` | mutation | Auth, Owner, DelBlock | none | single row | No-op if already accepted. |
| `eligibility.accept` | mutation | Auth, Owner, DelBlock | Terms and privacy version equality, date format, time zone ≤100 chars and valid, adult on day | single row | Birth date immutable after first accept. Mutations are serializable, so there is no duplicate-row race. The time zone is client-chosen, which can shift the "adult today" boundary by at most about a day (informational). |
| `profile.current` / `profile.save` | query / mutation | Auth, Owner, Elig, DelBlock | strict field validation; birth date must equal eligibility | single row | **Legacy**: not used by the client sync engine. |
| `habits.list` / `habits.completions` | query | Auth, Owner, Elig, DelBlock | clientId | **unbounded `collect()`** | Legacy. F-02. |
| `habits.save` / `habits.setCompletion` | mutation | Auth, Owner, Elig, DelBlock | strict | none per owner | Legacy. Completion requires an owned habit. F-02. |
| `weights.history` | query | Auth, Owner, Elig, DelBlock | none | **unbounded `collect()`** | Legacy. F-02. |
| `weights.save` / `weights.remove` | mutation | Auth, Owner, Elig, DelBlock | strict | none per owner | Legacy. F-02. |
| `records.list` / `records.get` | query | Auth, Owner, Elig, DelBlock | table enum, clientId | `take(501)` | Legacy, bounded. |
| `sync.apply` | mutation | Auth, Owner, Elig, DelBlock | kind enum; exact per-kind field set (no mass assignment); types, ranges and dates; payload ≤20,000 chars; operationId `^[0-9a-f]{32}$`; parent and owner linkage; ID consistency; birth date locked; profile singleton | **no per-owner count, byte, or rate limit** | Idempotent per (owner, operationId). Reusing an operationId with different data is rejected. Optimistic revisions. F-02. |
| `sync.page` | query | Auth, Owner, Elig, DelBlock | `numItems ≤ 100` | paginated | Own records only. |
| `accountDeletion.current` | query | optional auth; own job only | none | `first()` | Returns receipt and stage for the caller's own job. |
| `accountDeletion.status` | query | Auth plus job owner match | receipt length 60–100 | `first()` | |
| `accountDeletion.completionStatus` | query | **unauthenticated** by design | receipt `^[0-9a-f-]{72}$` | `first()` | Exposes only a completed bit for a high-entropy receipt. F-07. |
| `accountDeletion.retry` | mutation | Auth, own job | only in `retry_required` | one schedule | |
| `accountDeletionActions.prepare` | action | Auth; Clerk JWT re-verified (`sub`/`iss` match, `fva` < 10 min) | confirmation `DELETE`, token ≤8000, receipt format | Clerk API call per request | Starts the job or issues an Apple challenge (5 per hour per owner). |
| `accountDeletionActions.prepareAppleReverification` | action | Auth; Clerk JWT re-verified **without** a recent factor | as above | 5 challenges per hour | Safe: deletion still requires a fresh Apple token bound to the challenge. |
| `accountDeletionActions.submitAppleAuthorization` | action | Auth; challenge consumed first (owner, Clerk user and receipt bound, single use, unexpired) | code 8–8000, token 32–16000 | one challenge | Verifies the Apple identity token (RS256, issuer, audience, subject, nonce) both before and after code exchange, then revokes. |
| `accountDeletionActions.useManualAppleRevocationFallback` | action | Auth; recent factor | as above | | Records `manual_required`. |
| `accountDeletionActions.request` | action | n/a | n/a | n/a | Always throws (legacy safeguard). |

All other deletion functions (`begin`, `cleanBatch`, `advance`, `complete`, `fail`, `resume`, `expire`, `createAppleChallenge`, `consumeAppleChallenge`, `discardAppleChallenges`, `expireAppleChallenge`, `job`, `processJob`) are `internal*` and cannot be called by clients.

**Cross-account testing (BOLA/IDOR).** Existing `tests/row-isolation.test.ts` covers a second identity attempting to read, overwrite, delete, and attach child records to another owner's data. The source review confirms there is no code path where a client-supplied identifier selects another owner's document.

---

## 4. Confirmed findings

Every finding below was reproduced locally. Reproduction files are in `C:\Users\User\security-audit-skill\Fit\run-1\agents\parent\artifacts\`, with output in `repro-output.txt`.

### F-01: The "Delete this account's local data" control leaves fitness and health history on the device

| | |
|---|---|
| ID / fingerprint | F-01 / `local/clear-local-data-incomplete` |
| Severity / confidence | **Medium** (likelihood medium, impact medium) / high |
| Project | Cubyfit app |
| Component | `repo.clear()` called from `clearLocal()` |
| Launch blocker | **Yes** (P0). Fix it or change the UI promise. The fix is small. |
| Native rebuild | No (JS only). Ships in the next store binary because no OTA channel is configured. |

**Evidence**
- `src/app/cloud-sync.tsx:28-30`: the confirmation says the action "permanently removes this account's fitness profile and history from this device".
- `src/data/db.ts:508`: `clear()` deletes only `profile`, `preferences`, `notification_schedules` and custom exercises.
- `src/data/db.ts:34-36` and `:41-45`: the serialized writer connection never enables `PRAGMA foreign_keys`. The comment says so explicitly.
- `src/data/db.ts:129`: `withExclusiveTransactionAsync` is rerouted to that writer.
- `src/data/schema.ts:4+`: weights, measurements, habits, workouts, nutrition entries and so on depend on `REFERENCES profile(id) ON DELETE CASCADE`, which therefore never fires.

**Root cause.** `clear()` relies on cascades, but runs on a connection where foreign keys are off. That is the SQLite and expo-sqlite default.

**Prerequisites.** A signed-in user with history and no pending sync operations uses the control.

**Scenario.** A user wipes local data before selling or sharing the phone. Weights, body measurements, food logs, workouts and habit history remain in `better-day-<userId>.db`. They are recoverable from the app container or a device backup, and they reappear in unfiltered queries after re-onboarding.

**Impact.** Sensitive health data that the user explicitly deleted is retained on the device. There is no cross-account access.

**Safe reproduction (R5).** Migrate a scratch SQLite file with the real migrations and insert a profile, one weight and one measurement. Open a second connection with foreign keys off, mirroring `openWriter`, and run the exact `clear()` statements. Result: `profile=0, weights=1, measurements=1`.

**Related variants (same root cause, Low).** `saveWorkoutBundle` and `saveWorkoutSession` (`src/data/db.ts:438,472`) leave orphaned `workout_sets`. `deleteCustomFood` (`src/data/nutrition.ts:175`) does not apply `ON DELETE SET NULL`, so a later upload of the entry is rejected and becomes a stuck sync failure. After `clear()`, the unfiltered `all()` query (`src/data/db.ts:193`) shows the orphaned history again following re-onboarding.

**Why existing tests miss it.** `tests/schema.test.ts:8` enables `foreign_keys=ON`, and Node's `node:sqlite` enables foreign keys by default. Both mask production behavior.

**Remediation.** Choose one:
- Close the account's connections and delete the account database file, reusing `removeLocalAccountData(userId)`, then reopen.
- Explicitly `DELETE` every owner-scoped and sync bookkeeping table inside one transaction.

**Regression tests.** Open through an FK-off connection like production, seed every owner-scoped table, call `clear()`, and assert every table has 0 rows while `exercise_catalog` is kept.

### F-02: No per-account quotas or rate limits on Convex writes; the operation log keeps full payload copies forever

| | |
|---|---|
| ID / fingerprint | F-02 / `convex/no-per-owner-quota-or-rate-limit` |
| Severity / confidence | **Medium** (likelihood medium, impact medium: cost) / high |
| Project | Convex backend |
| Component | `sync.apply`; legacy `habits.*`, `weights.*`, `profile.save`; unbounded `habits.list`, `habits.completions`, `weights.history` |
| Launch blocker | No. P1 before or shortly after launch, depending on how quickly you expect public traffic. |
| Native rebuild | No (Convex deploy only). |

**Evidence**
- `convex/sync.ts:105-165`: validation exists, but no record-count, byte, or call-rate limit.
- `convex/sync.ts:164`: every applied operation inserts a `syncOperations` row that duplicates the payload, and nothing prunes it.
- `convex/weights.ts:7` and `convex/habits.ts:7,40`: unbounded `collect()`.
- `convex/habits.ts:10` and `convex/weights.ts:10`: legacy public writes are still exported, although `convex/records.ts:22-23` says writes are disabled.
- Free-tier limits are enforced only in the client (`src/services/featureLimits.ts`).

**Prerequisites.** A free Clerk account plus a self-declared adult birth date.

**Scenario.** A script uses a normal session token to call `sync.apply` in a loop, creating many 20 KB records and operation rows. This grows Convex storage, bandwidth and function-call billing. Unbounded legacy queries make each read cost proportional to the abuser's own data.

**Impact.** Cost and abuse only. No data exposure and no cross-account effect.

**Safe reproduction (R1, R2).** In `convex-test`, a dummy identity accepted all 300 distinct records and produced 500 `syncOperations` rows. Fifty legacy `weights.save` rows were accepted and all returned by `weights.history`.

**Remediation.**
- Keep a per-owner usage document (record count and bytes) updated in `apply`, and reject above generous caps, for example 50k records or 50 MB.
- Add a per-owner token-bucket rate limit to `apply`, for example with the Convex rate-limiter component.
- Prune `syncOperations` older than about 30 days with a cron. The client never replays operation IDs older than its outbox.
- Delete or internalize the legacy `habits`, `weights`, `profile` and `records` functions. The mobile client does not call them.

**Regression tests.**
- `apply` beyond the cap returns a quota error.
- The prune cron removes old operation rows but keeps recent idempotency.
- Legacy functions are not present in `api`.

### F-03: Deletion jobs with permanent failures retry forever, with no terminal state or alert

| | |
|---|---|
| ID / fingerprint | F-03 / `convex/deletion-job-infinite-retry` |
| Severity / confidence | **Low** / high |
| Component | `accountDeletion.fail` / `resume`, `accountDeletionActions.processJob` |
| Launch blocker | No (P1, because deletion completeness matters for store and privacy obligations). |
| Native rebuild | No. |

**Evidence.**
- `convex/accountDeletion.ts:114-121`: `fail` always schedules `resume`, with backoff capped at 1 hour and no attempt ceiling.
- `convex/accountDeletionActions.ts:147`: every error maps to `fail`, including permanent ones such as `revenuecat_shared_customer` and `clerk_permissions`.

**Scenario.** RevenueCat reports a shared customer, or a key loses permissions. Convex data is already deleted, but the RevenueCat customer and Clerk user persist indefinitely. The job retries hourly forever and nobody is alerted.

**Safe reproduction (R3).** Twenty `fail()` calls left the job in `retry_required` with 20 `resume` functions scheduled.

**Remediation.**
- Split error categories into transient and permanent.
- On a permanent error, or after N attempts, move to a terminal `needs_support` stage, stop scheduling, and alert an operator (for example a server-side Sentry event or an email).
- Show the user a support contact.

**Regression tests.** A permanent category reaches the terminal stage after one attempt. A transient category stops after N attempts.

### F-04: A deletion receipt that never resolves locks the signed-out app on the deletion screen

| | |
|---|---|
| ID / fingerprint | F-04 / `auth/stale-deletion-receipt-lockout` |
| Severity / confidence | **Low** / medium |
| Component | `accountDeletionView`, the `_layout.tsx` reconcile loop, `completionStatus` |
| Launch blocker | No (P1). |
| Native rebuild | No. |

**Evidence.**
- `src/data/deletionLifecycle.ts:32`: when signed out, any saved receipt routes to the progress view, which has no sign-in path.
- `src/app/_layout.tsx:185`: cleanup continues only when the status is `completed`.
- `convex/accountDeletion.ts:128-134`: completed jobs are deleted after about 30 days, after which `completionStatus` returns `null` forever.
- `src/ui/DeletionProgress.tsx:34`: Retry is shown only when signed in.
- Receipts live in SecureStore (`src/data/pendingDeletion.ts:15`), which on iOS can survive a reinstall.

**Scenario.** A user starts deletion and the device stays offline for more than 30 days. Alternatively, the job sticks in F-03 and the session ends. The app then shows "Checking account deletion" permanently. Nobody can sign in on that device, and the deleted account's local database is never removed.

**Safe reproduction (R6).** `accountDeletionView({signedIn:false, pending:[…]})` returns `'progress'`. Combined with R3 and `expire()`, nothing ever removes the receipt.

**Remediation.**
- Have `completionStatus` return an explicit `unknown`, or keep a hashed tombstone past job expiry.
- Treat `unknown` after a grace period as completed: remove the local database, then forget the receipt.
- Let the signed-out view reach the sign-in stack, with a cleanup banner.
- Make the cleanup steps idempotent (see F-08).

**Regression tests.** A reconcile test where `completionStatus` returns `null`/`unknown` ends with the receipt forgotten and the welcome view shown.

### F-05: Records deleted while cloud backup is paused stay in the cloud and come back on restore

| | |
|---|---|
| ID / fingerprint | F-05 / `local/paused-deletes-never-propagate` |
| Severity / confidence | **Low** / high |
| Component | `chooseSync('enabled')` and the outbox triggers |
| Launch blocker | No (P1). |
| Native rebuild | No. |

**Evidence.**
- `src/data/syncSchema.ts:47`: triggers fire only when `choice='enabled'`.
- `src/data/syncLocal.ts:36-46`: re-enabling enqueues upserts only for rows that still exist. `sync_versions` still records the uploaded revision.

**Scenario.** The user pauses backup, deletes sensitive weigh-ins or food logs, then re-enables backup. The cloud copy is never deleted, and it reappears after a reinstall or on a new phone.

**Safe reproduction (R7).** After pause, delete, and re-enable, no `delete` operation was queued, and `sync_versions` still held the record.

**Remediation.** On re-enable, enqueue `delete` for each `sync_versions` row whose local record is missing. Alternatively, keep delete triggers active whenever a `sync_versions` row exists.

**Regression tests.** A pause, delete, and re-enable sequence produces a delete operation. A restore into an empty database does not resurrect the record.

### F-06: Every sync cycle re-downloads the user's whole cloud dataset

| | |
|---|---|
| ID / fingerprint | F-06 / `local/full-cloud-pull-every-cycle` |
| Severity / confidence | **Low** / high |
| Component | `runSyncCycle` and `SyncProvider` (20 s interval plus a run 1.5 s after each local change) |
| Launch blocker | No (P2). |
| Native rebuild | No. |

**Evidence.** `src/services/syncEngine.ts:55` always starts pagination at `cursor=null`. `convex/sync.ts:168` has no `since` filter. `src/state/sync.tsx:69-70` sets the intervals.

**Impact.** Convex query and bandwidth cost grows linearly with dataset size times the number of foreground cycles. There is also battery and data use. No confidentiality impact.

**Safe reproduction (R8).** Three unchanged cycles made 6 page calls, restarting from `null` each time.

**Remediation.**
- Persist a `last_pulled_updatedAt` value.
- Add a `by_owner_updatedAt` index and a `since` argument.
- Lengthen the interval and back off after errors.

**Regression tests.** A second unchanged cycle makes at most one cheap call.

### F-07: Deletion receipts are client-chosen and not unique (Informational)

`convex/accountDeletion.ts:16` inserts the client receipt without a uniqueness check, and `completionStatus` (`:77-81`, unauthenticated) resolves by receipt with `first()`. In R4, a duplicate receipt was accepted and `completionStatus` returned another owner's completed bit.

The official client generates two CSPRNG UUIDs, about 244 bits (`src/app/delete-account.tsx:116,130`), so this is only a robustness note. **Fix:** mint the receipt server-side in `begin()`, or reject duplicates. P3.

### F-08: Local deletion cleanup gets permanently stuck if interrupted after the database is removed

| | |
|---|---|
| ID / fingerprint | F-08 / `local/deletion-cleanup-not-idempotent` |
| Severity / confidence | **Low** / medium. Established by source trace of the app and the expo-sqlite native code. Not executed on a device. |
| Launch blocker | No (P1, in package P1-B) |
| Native rebuild | No |

**Evidence.**
- `src/app/_layout.tsx:192-196`: the reconcile steps run as sqlite, then signOut, then forgetDeletion.
- `src/data/db.ts:94`: `deleteDatabaseAsync` is called unconditionally.
- expo-sqlite throws `DatabaseNotFoundException` for a missing file on iOS (`DatabaseFileUtils.swift:98-99`) and on Android (`SQLiteHelpers.kt:12-13`).

**Scenario.** The app is killed, or `signOut` rejects, after the database file is deleted but before the receipt is forgotten. Every later reconcile then fails at the sqlite step, and the device stays on the deletion screen (compounding F-04).

**Why tests miss it.** `tests/deletion-local-cleanup.test.ts` mocks the delete as always succeeding.

**Remediation.** Treat "not found" as success, or check for the file first.

**Regression test.** Reconcile twice with the database already gone. The second run reaches `forgetDeletion`.

### F-09: An external `betterday:///workout-form` link starts a running workout without a user tap (Informational)

| | |
|---|---|
| ID / fingerprint | F-09 / `deeplink/workout-form-autostart` |
| Severity / confidence | **Informational** / medium. Complete source trace. Not executed on a simulator. |
| Launch blocker | No (P1-G) |
| Native rebuild | No |

**Evidence.**
- `app.json:5` defines the scheme, and there is no `src/app/+native-intent.tsx`, so Expo Router's default linking maps the link to the route.
- `src/app/workout-form.tsx:196-204`: on mount with no `id` or `session`, the screen calls `repo.beginWorkoutSession`.
- `src/data/db.ts:417` inserts a running session. If a session is already open, an alert appears instead.

**Impact.** Anyone who sends the user a link can create an empty local running workout, which may later sync. Nothing is disclosed, and the user can discard it.

**The widget's own Start shortcut does not use this route.** It was verified to open routine details only.

**Remediation.** Add `+native-intent.tsx` to rewrite such links to `/workouts?routine=<id>`, or require an in-app start token.

---

## 5. Needs validation (no severity assigned)

Each item has a source-grounded trace but depends on a fact that only a dashboard, a device, or a deployed configuration can settle. These are prioritized leads, not confirmed vulnerabilities.

| ID | Title | Trace | Exact blocker | Safe check |
|---|---|---|---|---|
| **NV-01** | Production account deletion may search the **RevenueCat Test Store project** and silently skip the real customer | `ACCOUNT_DELETION_SECURITY.md:27` instructs a Test Store project key. `convex/accountDeletionActions.ts:139-146` treats "no customer found" as success and advances. | Production Convex environment values are not visible. | In the Convex production deployment, confirm `REVENUECAT_PROJECT_ID` is the project that contains the App Store and Play production apps and that the v2 secret has customer read/write there. Delete a disposable production test account and confirm its RevenueCat customer is gone. **Treat as a launch gate.** |
| **NV-02** | The RevenueCat Test Store key is inlined into release bundles whenever it is present in the build environment, and no build guard rejects it | `src/state/subscriptions.tsx:13`; `app.config.js:71-74` validates only the Convex URL and Clerk key. Runtime rejects `test_` keys in release (`src/services/subscriptionLogic.ts:54`), but the key is still bundled. A Test Store key (redacted) is present in the local `dist-android`/`dist-ios` exports. | The EAS `production` environment contents and the RevenueCat project layout. | `eas env:list --environment production` must not list `EXPO_PUBLIC_REVENUECAT_TEST_KEY` or `..._IOS_DEVELOPMENT_API_KEY`. Confirm the Test Store app is not in the production project. Add the guard described in the remediation plan. |
| NV-03 | A store subscription may move between two Clerk accounts that share one Apple ID | `src/app/account.tsx:36` (no RevenueCat identity reset); `src/state/subscriptions.tsx:203` (restore under the current App User ID) | RevenueCat "Restore behavior" setting | Choose "Keep with original App User ID" or "Transfer if no active subscriptions". UI isolation of entitlements is already correct (`visibleCustomerInfo`, `assertIdentity`). |
| NV-04 | The shared `ConvexReactClient` may replay an in-flight `sync.apply` under the next account's identity after sign-out, sign-in and a socket reconnect | `src/app/_layout.tsx:86` (one module-level client); `src/services/syncEngine.ts:36`; `convex/sync.ts:106` (owner comes only from the current auth). The convex 1.49 client source shows that a reconnect sends the current Authenticate message and then resends in-flight mutations. Impact is limited to record kinds with no parent check (preferences, custom exercises, and profile when the birth date matches), because other kinds fail the parent-ownership check. | Whether the server deduplicates an already-executed mutation, and whether a realistic timing window exists | Mock-WebSocket unit test (remediation plan item P1-D). Defense-in-depth fix: add an `expectedSubject` argument checked server-side. |
| NV-05 | Widget snapshots may stay visible during a pending deletion after a cold start | `src/app/_layout.tsx:163,189` call `invalidateWidgetAccount(userId)`; `src/widgets/publisher.ts:69` returns early when the gate has no active user | Cold-start ordering and native timeline contents | Device test: publish widgets, kill the app, start deletion from another device, relaunch, and look at the widgets. Unit test: invalidate with an inactive gate. |
| NV-07 | Sentry performance transactions (5% in release) and native crash events bypass the JS sanitizer, and trace headers go to every host | `src/core/monitoring.ts:21-25`: there is `beforeSend` but no `beforeSendTransaction` or `tracePropagationTargets` | Exact span URLs and contexts uploaded by this SDK version | Internal release build with a test DSN and `tracesSampleRate: 1`; inspect one transaction and one forced native crash. |
| NV-08 | The website sets no security headers in source (CSP/frame-ancestors, X-Frame-Options, Referrer-Policy, Permissions-Policy, nosniff) | `fit-legal/next.config.ts:3`; no middleware or `vercel.json` | Vercel or Cloudflare may add headers at the edge | `curl -sI https://<site>/`, `/privacy`, `/delete-account`. The site is static with no forms, so even if headers are missing, the impact is limited to framing or spoofing. |
| NV-09 | The catalog gateway quota may be bypassable through public R2 access, `workers.dev`, or a default-environment Worker that trusts the dev Clerk issuer and points at the production bucket | `cloudflare/catalog-gateway/wrangler.jsonc:7-19,34`; `scripts/r2-catalog.py:123` | R2 public-access state and the list of deployed Workers | Cloudflare dashboard: R2 public access disabled; only the production Worker deployed. Note that source already shows `workers_dev: true` in `env.production` (line 34), so disable it. Clerk bot protection on, which also bounds Sybil quota abuse. |

---

## 6. Rejected candidate

- **`local/sync-upload-after-consent-revoked`** ("uploads continue after pausing backup") was rejected. `keepLocal()` bumps `nonce`, which is a dependency of the sync effect (`src/state/sync.tsx:72-75`). The effect cleanup sets `active=false`, so the next `check()` in `runSyncCycle` throws, and at most the single already-sent operation completes.

---

## 7. Area-by-area results (requested sections 1–16)

### 7.1 Authentication and account security (section 1)

**Verified controls**
- Clerk session tokens are stored in SecureStore through `@clerk/expo/token-cache`.
- Routes are protected with `Stack.Protected` (`src/app/_layout.tsx:124-135`). The `(auth)` group is unreachable when signed in. App routes require server eligibility, meaning adult status and current Terms.
- Release builds refuse non-live Clerk keys and mismatched Convex deployments before any client is created (`src/app/_layout.tsx:64-84`).
- Google OAuth uses Clerk's flow with scheme redirect helpers.
- Apple native sign-in is gated on an explicit "deletion revocation verified" flag, and production iOS builds fail if Apple sign-in is enabled without it (`app.config.js:84`). **This existing safeguard was preserved and is not changed by any recommendation.**
- Auth diagnostics are `__DEV__`-only and carry no tokens.

**Server enforcement.** The important boundaries are enforced in Convex, not just the client: ownership, eligibility, deletion blocking, recent-factor deletion, and the Apple challenge.

**Client-only by nature.** The age gate is self-declared, which is inherent. An underage date in onboarding is never sent to the server, so a minor can retype a different date. The server still enforces adult status for cloud functions.

**Findings in this area.** F-04, NV-04, F-08.

**Dashboard-only.** OTP and password attempt limits, email verification, bot protection, the OAuth redirect allowlist, session lifetime, and single- versus multi-session mode are Clerk dashboard settings (section 10).

### 7.2 Convex backend (section 2)

See the inventory in section 3. **No BOLA/IDOR, client-controlled owner, mass assignment, or replay weakness was found.**
- Idempotency is keyed by (owner, operationId), and reuse with different data is rejected.
- Revisions use optimistic concurrency.
- Convex mutations are serializable, so read-then-insert races are not possible.
- Payload size, field set and value ranges are validated per kind.

**Gaps.** Cost and abuse limits (F-02) and deletion terminal states (F-03). There are no HTTP endpoints and no webhooks, so there is no webhook authentication surface.

### 7.3 SQLite and local account isolation (section 3)

**Verified controls**
- Database file names are restricted to `/^user_[A-Za-z0-9]+$/` (`src/data/account.ts:2`), so there is no path traversal.
- Each account has its own connection and writer.
- `db()` refuses to run without an active account and aborts an open if the account changed mid-open (`src/data/db.ts:106-124`).
- Providers are keyed by `userId` and cleared on unmount.
- The sync engine rechecks the account after every `await`.
- All user values in SQL are bound parameters. Interpolated identifiers come from fixed allowlists (cloud columns are whitelisted against `syncRecordFields`). FTS input is restricted.
- Guest import refuses accounts that already have a profile or cloud sync, and is user-confirmed.

**Findings.** F-01 (Medium) and F-08.

**Encryption threat model.** SQLite files are plaintext with the iOS default data protection (complete until first user authentication). They are included in iCloud and Finder encrypted backups, and Android `allowBackup` is not disabled. For an app storing body weight and food logs, the realistic threats are device backups and forensic access to an unlocked device, not remote attackers. On iOS, file-level protection is already provided by the OS. **SQLCipher is not required for launch.** Recommended P2 options:
- `NSFileProtectionComplete` for the database directory
- excluding it from backup, or documenting that backups contain it
- `android.allowBackup=false` (needs a native rebuild)

### 7.4 Cloud backup and synchronization (section 4)

**Verified controls**
- Nothing is queued before consent: triggers fire only when `choice='enabled'`.
- Echo uploads are suppressed during apply (`choice='applying'`).
- Operation IDs are 128-bit random.
- Restore skips rows whose local revision is greater than or equal to the cloud revision, treats pending local operations as conflicts, and never applies a cloud delete while the outbox has entries.
- Validation and auth failures are parked instead of retried. Backoff is capped at 5 minutes.

**Findings.** F-05, F-06, and NV-04. Conflicts have no resolution UI. This is functional, not security.

### 7.5 RevenueCat and subscriptions (section 5)

**Verified controls**
- The entitlement ID is pinned to `cubyfit_pro`.
- Pro is derived only from live `CustomerInfo` after `logIn` aligns identity. `visibleCustomerInfo` and `assertIdentity` prevent a previous account's entitlement from rendering.
- Unknown or offline state is never treated as Pro.
- Release builds reject `test_` keys and wrong platform prefixes at runtime.
- `premium-test.tsx` only redirects to the paywall.

**Server-side boundary.** None exists. **All Pro gating is client-side.** Because Pro unlocks only local features and Convex does no Pro-priced work, a user who patches their own client gains only their own Pro UI. This is expected for a local-first app and is not reported as a vulnerability.

**Findings.** NV-01, NV-02, NV-03.

**Production Test Store key.** No source guard exists (NV-02). Add the build-time check.

### 7.6 Apple Sign In and account deletion (section 6)

The Apple implementation follows the documented pattern:
- The nonce is SHA-256 of 32 random bytes, server-generated and server-stored.
- Challenges are owner, Clerk-user and receipt bound, last 10 minutes, are consumed before verification (so they cannot be replayed even after a failed validation), and are limited to 5 per hour.
- The JWKS is remote with RS256 only, plus issuer and audience checks, and a timing-safe comparison of subject and nonce.
- The client secret is ES256 with a 5-minute expiry. The private key is read from the Convex environment only.
- Both refresh and access tokens are handled. A manual-revocation fallback requires a recent factor and is recorded as `manual_required`.

**Deletion order.** Convex (50-row batches per table, with private-data access blocked as soon as the job exists), then RevenueCat (exact-alias match, refusing shared customers, confirming the 404), then Clerk. The completed job is kept 30 days, then deleted.

**Covered locally on deletion.** SQLite (`removeLocalAccountData`), widget snapshots, reminders, and SecureStore receipts.

**Findings.** F-03, F-04, F-07, NV-01, NV-05, F-08.

**Requires a physical iPhone.** Whether Apple's token-endpoint `id_token` carries the nonce, which the second verification at `accountDeletionActions.ts:122` requires. If it does not, Apple-account deletion fails closed and the manual fallback applies. The existing "revocation verified" production flag correctly blocks Apple sign-in until this is proven on device. **Keep it.**

### 7.7 Secrets and environment variables (section 7)

- **No server secret was found in source, git history, `EXPO_PUBLIC_*` variables, or local build artifacts.**
- `SENTRY_AUTH_TOKEN` exists only in the gitignored `.env.local` and is masked in build logs.
- Clerk, RevenueCat and Apple server keys are read only by Convex `process.env`.
- `tests/credential-boundaries.test.ts` enumerates forbidden `EXPO_PUBLIC_` secret names.
- Committed values are public client identifiers by design: AdMob app and unit IDs, the RevenueCat `appl_` public SDK key in `eas.json`, the Cloudflare account ID in `wrangler.jsonc`, and Convex deployment names.
- `.gitignore` covers `.env*`, keys, certificates, builds and exports.
- There is no `.easignore`, so EAS falls back to `.gitignore`. That is fine, but an explicit `.easignore` is recommended.

**Hygiene items**
- Commit `5b0203a` contains a full Python virtualenv (`.r2-tools`). No credentials were found in it.
- `.env.local` defines `EXPO_PUBLIC_CONVEX_URL` twice.
- Local release exports contain the RevenueCat Test Store key (NV-02).

### 7.8 Network and API security (section 8)

- All configured endpoints are HTTPS. The catalog gateway URL must be HTTPS with no credentials, path, query or hash (`src/data/catalogProtection.ts:92-104`).
- Deletion's outbound Clerk and Apple calls use bounded 10 s timeouts. RevenueCat calls in `rcRequest` have no timeout (hardening; the Convex action timeout bounds them).
- The gateway uses strict RS256 Clerk JWT verification (issuer, audience `convex`, exp/nbf, kid-bound JWKS), fixed R2 keys (no traversal), no SSRF surface, query strings rejected, per-IP and per-account Durable Object quotas, generic errors, and `no-store`.
- The client verifies the catalog SHA-256 before decompressing and verifies the unpacked SQLite hash.

**Hardening.** The expected hashes arrive in the same gateway-served manifest, so a compromised Worker or R2 could serve a matching malicious database. Sign the manifest, or pin the hashes for bundled versions (P2).

**Deep links.** F-09 is the only side-effecting route found. Widget links are allowlisted (`src/widgets/model.ts:319-350`) and checked against the signed-in account's data.

**Universal links.** None are configured. There are no open redirects in the app or the website.

### 7.9 Native iOS widgets (section 9)

The widget hunter verified every requested requirement in source:

| Requirement | Result | Evidence |
|---|---|---|
| Account-scoped snapshots; stale reads cannot publish | Verified | `publisher.ts:98,105`, `publishGate.ts:72` |
| Sign-out neutralizes all 4 families before the session ends; failures cannot abort sign-out | Verified | `profile.tsx:112-114`, `account.tsx:36`, `publisher.ts:73`, `registration.tsx:56-59` |
| Account switch replaces the whole timeline | Verified | `WidgetBridge.tsx:15`, expo-widgets `updateTimeline` replace |
| Deletion clears widgets | Verified in-session; **cold start is NV-05** | `_layout.tsx:163,189,221` |
| Privacy "Show daily data" off neutralizes all families, including accessories | Verified | `model.ts:148`; each layout gates on `state==='ready'` |
| Names hidden unless opted in; private habits drop names, icons and quantities | Verified | `model.ts:109,178-183,227-259` |
| Lock-screen accessory text marked `privacySensitive` | Verified in source; **redaction needs device confirmation** | `HabitsWidget.tsx:44-66`, `WorkoutWidget.tsx:39-58`, `MotivationWidget.tsx:36-43` |
| Workout "Start" only opens routine details | Verified | `model.ts:263-266`, `workouts.tsx:111-122` |
| Motivation widgets cannot exceed the Free (3) or Pro (10) daily limit; they display a published slice only | Verified | `model.ts:281-301`, `motivationDeck.ts:79,107` |
| Background images from a fixed allowlist only (no arbitrary files or URLs) | Verified | `motivationBackgrounds.ts:31-33`, `model.ts:343`, `withWidgetBackgrounds.js:23` |
| Bounded, type-safe serialization | Verified | `model.ts:102,330-350`, `storageProps.ts:2-18` |
| Native exceptions cannot break auth, navigation or cleanup | Verified, including the uncommitted runtime fixes | `publisher.ts:39-51,73,92`, `registration.tsx:44-59`, `diagnostics.ts` logs no content |

**Hardening**
- When a publish fails after the user narrows privacy, fall back to neutral snapshots.
- Reset `widget` after `clear()` in `registration.tsx`.
- Accessibility labels are not `privacySensitive`. Check on device whether VoiceOver reads them while locked.
- App Group data is stored in a plaintext plist (user-opted names only).

### 7.10 AdMob and privacy (section 10)

Verified:
- AdMob `initialize()` runs only after UMP `canRequestAds`, free eligibility, and a server-verified adult with current Terms.
- A failed UMP refresh disables ad requests.
- `delayAppMeasurementInit` is true.
- Pro or unresolved subscription state suppresses ads.
- Development, internal and preview builds use Google test inventory. The production iOS build fails without real IDs.
- Debug and testing screens are unreachable in production builds.
- A privacy-options entry point exists.

**Documentation mismatch.** The published privacy policy says ads are Android-only, but the iOS app is configured for AdMob with an ATT prompt (section 8). I make no legal conclusion; this is a factual mismatch to correct.

**Dashboard-only.** Whether an IDFA/ATT message and GDPR or US-state messages are published in AdMob Privacy & messaging.

### 7.11 Sentry and logging (section 11)

Verified:
- `sendDefaultPii:false`, with no screenshots, view hierarchy, or session tracking.
- JS breadcrumbs are dropped except navigation, which is stripped of data.
- `beforeSend` strips request, user, extra, contexts, breadcrumbs, message and exception values.
- `reportFailure` sends static area strings only, rate-limited.
- Router integration drops query parameters.
- Production console logging is limited to generic strings. RevenueCat, auth and perf diagnostics are `__DEV__`-only.

**Gaps.**
- NV-07: transactions and native events.
- The Sentry environment is `production` for internal preview builds, which mixes data.
- The RevenueCat SDK log level is not set to warn or error in release.

### 7.12 Website (section 12)

Verified:
- No forms, APIs, server actions, middleware or redirects.
- The only `NEXT_PUBLIC` value is the site URL.
- No `http://` links. No browser source maps.
- `.env*` and `.next` are gitignored.
- The single `dangerouslySetInnerHTML` is build-time JSON-LD from a normalized URL. Escape `<` as hardening.

**Findings.** NV-08 (headers), plus the documentation mismatches in section 8. The account-deletion page describes only the email reverification path; the Apple path should be mentioned.

### 7.13 Dependencies and supply chain (section 13)

Done offline:
- Every lockfile `resolved` entry in both projects points to `registry.npmjs.org`. There are no git or tarball sources.
- Install scripts are only expected ones: `@sentry/cli` (two copies, which download the CLI binary at install time; build tooling only), `esbuild`, `core-js` (banner), `browser-tabs-lock` (banner, via `@clerk/clerk-js`), and `fsevents` (macOS optional).
- Config plugins in `plugins/*.js` touch only local Xcode and Gradle settings. No network or `child_process` use.
- No known advisory could be confirmed offline, and confidence is low because `npm audit` was not run.
- The catalog gateway has no `package.json` or lockfile, so its wrangler and toolchain versions are unpinned.

**Owner action.** Run `npm audit --omit=dev` and `npm audit` in both projects. Assess each advisory as described in the plan (P1-H).

### 7.14 Abuse and infrastructure cost (section 14)

| Vector | Current control | Gap |
|---|---|---|
| Repeated Convex writes and large sync payloads | 20 KB per record, owner scoping, eligibility gate | **No count, byte or rate cap (F-02)** |
| Expensive queries | `page ≤100`, legacy `records.list` capped at 501 | Legacy `collect()` queries are unbounded (F-02). Every cycle does a full pull (F-06). |
| Repeated account creation and OTP abuse | Clerk-managed | Dashboard: bot protection, sign-up and OTP rate limits (section 10) |
| Repeated deletion requests | Idempotent `begin`, 5 Apple challenges per hour, Clerk API call per `prepare` | Permanent-failure retry loop (F-03) |
| Excessive retries | Client backoff up to 5 min; validation and auth failures parked | 20 s pull interval regardless of errors (F-06) |
| Catalog gateway | Per-IP 120/min, per-account authorizations and byte budgets | Sybil accounts and deployment bypass paths (NV-09) |

### 7.15 Production release (section 15)

Verified fail-closed guards:
- An EAS production worker build fails on a non-production Convex URL or a non-`pk_live_` Clerk key.
- Internal builds must target development.
- iOS production requires real AdMob IDs and verified Apple revocation before enabling Apple sign-in.
- At runtime, `configurationError()` refuses mismatched configuration.
- `production-smoke` keeps test ad inventory.
- No OTA (`expo-updates`) channel exists that could ship `.env.local` values.

**Gaps.**
- No guard rejects RevenueCat test or development keys in production (NV-02).
- The `testflight` and `production` profiles do not set `EXPO_PUBLIC_ADMOB_PRODUCTION_ADS_ENABLED`. This fails safe (test ads), so confirm it is intended.

### 7.16 Security test coverage (section 16)

**Existing strengths.** Row isolation and unauthenticated rejection, deletion flows (fresh factor, Apple challenge single-use and cross-account, RevenueCat shared customer), sanitizer, credential boundaries, production configuration, and widget contracts.

**Mocks that hide real behavior**
- Schema tests enable foreign keys, which hides F-01.
- `deletion-local-cleanup` mocks an always-successful database delete, which hides F-08.
- Account-isolation tests check names only.

**Missing coverage.** Per-owner quotas, deletion terminal states, the paused-delete sequence, incremental pull, the Convex client across account switch, cold-start widget cleanup, the RevenueCat test-key build guard, Sentry transaction sanitization, and website headers. The full list of regression tests is in the remediation plan.

The 943 passing tests are a good baseline, but they are not proof of security. Several issues above coexist with green tests.

---

## 8. Documentation accuracy (compared with implemented behavior)

| Document | Claim | Actual behavior |
|---|---|---|
| `fit-legal/src/app/privacy/page.tsx:13` | Ads: "eligible free users on **Android** may see Google AdMob ads". ATT is not mentioned. | iOS production builds require iOS AdMob IDs (`app.config.js:81-83`), `canUseAdMobNative` allows iOS, and an ATT usage string is configured. **Update before iOS launch.** |
| `C:\Fit\PRIVACY_POLICY_DRAFT.md:41` | Android-only ads | Same as above |
| `C:\Fit\DATA_PRIVACY.md:15` | "Delete Account … does not execute deletion" | Deletion is fully implemented (internal document is stale) |
| `fit-legal/src/app/privacy/page.tsx` (storage and deletion sections) and in-app copy | Local deletion removes history | F-01: currently it does not |
| `fit-legal/src/app/delete-account/page.tsx:8` | Describes email-code reverification only | The Apple reauthorization and manual-revocation paths also exist |

The published claims that match code are: Convex batch deletion, RevenueCat then Clerk ordering, 30-day job retention, blocking of new private operations, recent-factor reverification, widget and reminder cleanup, and Cloudflare gateway state disclosure.

---

## 9. Hardening and positive patterns

**Hardening (not findings)**
- Mint deletion receipts server-side (F-07).
- Serialize `rememberDeletion` and `forgetDeletion` read-modify-write in SecureStore.
- Persist the receipt before calling `prepare`, or correct the "Its receipt is saved" copy in `src/core/accountDeletionErrors.ts:18-19`.
- Delete or mark the legacy guest file as consumed after import.
- Use `Object.hasOwn` in place of `in` for `descriptors` in `src/data/syncLocal.ts:145`.
- Add a gateway `azp` check, or a dedicated JWT template audience.
- Add a TTL to the gateway Durable Object quota state.
- Add a `rcRequest` timeout.
- Prune `appleDeletionChallenges` by owner in `cleanBatch` (they currently expire within 10 minutes anyway).
- Add a CI bundle scan for `test_`, `sk_`, `sntrys_` and `PRIVATE KEY` patterns.
- Add an explicit `.easignore`.
- Remove the `.r2-tools` venv from the repository.

**Strong patterns to keep**
- Server-derived ownership everywhere.
- Exact-field payload contracts.
- Eligibility gating on the server.
- Fail-closed release configuration.
- A generation-token widget publish gate.
- Account-checked async sync.
- Recent-factor and Apple-bound deletion.
- An aggressive Sentry sanitizer for error events.

---

## 10. Requires physical iPhone testing or dashboard verification

**Physical iPhone**
1. Apple account deletion end to end: code exchange, whether the exchanged `id_token` includes the nonce, and revocation. This is a prerequisite for flipping the "revocation verified" flag.
2. Lock-screen and StandBy redaction of widget `privacySensitive` text, and whether VoiceOver reads accessibility labels while locked.
3. A cold-start pending-deletion widget state (NV-05).
4. After sign-out, every widget shows the signed-out state.
5. Whether the SecureStore deletion receipt survives reinstall (F-04).
6. Whether expo-sqlite deletion of a missing database throws, and whether Clerk `signOut` behaves correctly for a deleted user (F-08).
7. The `betterday:///workout-form` deep link (F-09).
8. Database file protection class and backup inclusion.
9. ATT and UMP prompt order.

**Dashboards**
- **Convex production**: RevenueCat project and key (NV-01), Clerk issuer, Apple key env.
- **EAS production environment**: no test keys (NV-02); `SENTRY_AUTH_TOKEN` has secret visibility.
- **RevenueCat**: project layout and Restore behavior (NV-02, NV-03).
- **Clerk production**: bot protection, sign-up, OTP and password rate limits, email verification, OAuth redirect allowlist, session lifetime.
- **Cloudflare**: R2 public access, deployed Workers, `workers.dev` (NV-09).
- **Vercel / Cloudflare website headers** (NV-08).
- **AdMob Privacy & messaging**: IDFA, GDPR and US-state messages.
- **Sentry**: server-side data scrubbing, and whether transactions are received (NV-07).
