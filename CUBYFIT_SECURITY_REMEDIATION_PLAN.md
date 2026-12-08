# Cubyfit Security Remediation Plan

> **Independent P0 verification, 6 December 2026:** Read `CUBYFIT_SECURITY_P0_VERIFICATION_REPORT.md` before acting on this historical plan. Its P0 table predates the independent fixes and the remaining dashboard/device gates. Do not implement the age-only `syncOperations` pruning in P1-A, treat an unknown receipt as proof of cloud deletion in P1-B, infer cloud deletion from a missing local row in P1-C, or ship the simple `updatedAt > since` pull proposed in P2-A. The verification report gives the required safety invariants and corrected design direction. A RevenueCat Test Store app may share the correct production project.

> **Phase 3 supersession, 6 December 2026:** The P1-B account-deletion robustness items and P1-C paused-backup deletion intent described below have now been implemented in source. See `CUBYFIT_SECURITY_PHASE3_DELETION_REPORT.md` for the actual changes, regression coverage, validation results and remaining operator/deployment/device gates. The historical recommendations below are not outstanding implementation instructions where Phase 3 reports completion.

> **Phase 4 implementation, 6 December 2026:** NV-05 widget cleanup, NV-07 Sentry minimization, F-09 workout route initiation, production logging, website source headers and JSON-LD escaping, and deletion-worker crash accounting have code-level changes. See `CUBYFIT_SECURITY_PHASE4_CLIENT_REPORT.md` for validation and remaining release gates. Dependency advisories, Sentry dashboard rules, website response headers, Cloudflare routing/buckets, device backup behavior and physical WidgetKit redaction remain unverified; historical plan text below does not override the Phase 4 report.

This plan comes from `CUBYFIT_SECURITY_AUDIT_REPORT.md`, which holds the full evidence for each finding (IDs F-xx and NV-xx). Related fixes are grouped so each work package can be implemented and tested in one pass.

Ground rules for whoever implements this:
- Keep existing behavior otherwise unchanged.
- Run `npx expo lint`, `npx tsc --noEmit` and `npx vitest run` after each package.
- No package below requires a dependency upgrade.

How to read "Rebuild":
- **JS** means a JavaScript-only change. It still ships in the next store binary, because there is no OTA channel.
- **Convex** means a `convex deploy`.
- **Native** means a new native build is required (prebuild changes).
- **Dashboard** means owner configuration only.

---

## P0: Critical release blockers (complete before public launch)

**Status (2026-12-05).** The code and document parts of P0 are implemented (uncommitted). The owner checks that remain open are listed per item.

| Item | Done | Still open (owner) |
|---|---|---|
| P0-A | `ACCOUNT_DELETION_SECURITY.md` now has a production configuration section and an end-to-end verification procedure | Set the production Convex RevenueCat values, then delete a disposable production account and confirm the customer is gone. The optional apps-list code guard was not added. |
| P0-B | `repo.clear()` deletes every account table explicitly (`accountDataTables` in `src/data/schema.ts`). `tests/local-data-clear.test.ts` reproduces the production FK-off writer, fails on the old code, and also fails if a new table is not classified. | None |
| P0-C | Website privacy page (iOS ads, ATT, privacy-options location), deletion page (Apple path), `PRIVACY_POLICY_DRAFT.md` and `DATA_PRIVACY.md` corrected | Review the wording, then deploy the website |
| P0-D | `app.config.js` fails production builds that contain RevenueCat Test Store or iOS development keys, or platform keys without the `appl_`/`goog_` prefix. Covered by `tests/release-credential-guard.test.ts`. | `eas env:list --environment production`, plus the RevenueCat, Clerk and Cloudflare dashboard checks in steps 2–5 |

### P0-A: Make RevenueCat deletion target the production project (NV-01)

| | |
|---|---|
| Rebuild | Dashboard, plus Convex for the guard |
| Effort | Small |

1. In the Convex **production** deployment environment, set `REVENUECAT_PROJECT_ID` to the project that contains the App Store and Play production apps. Set `REVENUECAT_SECRET_KEY` to a v2 secret key from that project with customer read and read/write permissions.
2. Update `ACCOUNT_DELETION_SECURITY.md:27-28` so it distinguishes the development (Test Store) values from the production values.
3. Optional guard in `convex/accountDeletionActions.ts`: when the deployment is production, refuse to run if a configured `REVENUECAT_EXPECTED_APP_IDS` list does not match `GET /v2/projects/{id}/apps`. Fail the job as `revenuecat_permissions`, never as success.
4. Verify by deleting a disposable production test account that has made a sandbox purchase. Confirm in the RevenueCat dashboard that the customer is gone.

**Regression test.** Unit test showing that the guard throws when the project's apps do not match the expected list.

### P0-B: Fix "Delete this account's local data" (F-01)

| | |
|---|---|
| Files | `src/data/db.ts` (`repo.clear`), `src/app/cloud-sync.tsx` |
| Rebuild | JS |
| Effort | Small |

Preferred approach:
1. Close the account connections (reader and writer).
2. Call the existing `removeLocalAccountData(userId)`.
3. Reopen through `db()`. This re-runs the migrations and seeds.
4. Keep `sync_control` at `local`.

Alternative: explicitly `DELETE` every owner-scoped table inside one serialized transaction. The tables are `habit_progress`, `habit_completions`, `habit_days`, `habits`, `mission_completions`, `missions`, `weights`, `measurements`, `workout_sets`, `workout_exercises`, `workouts`, `routine_exercises`, `routines`, `rest_days`, `favorites`, `nutrition_*`, `custom_foods`, `food_entries`, `sync_outbox`, `sync_versions`, `sync_failures`, `sync_meta`, `notification_schedules`, `preferences`, `profile`, plus custom exercises.

**Regression test.** Open the database with **foreign keys OFF**, the way the production writer does, seed every table, call `clear()`, and assert zero rows everywhere except `exercise_catalog`. Also fix `tests/schema.test.ts` so it no longer masks FK-off behavior.

### P0-C: Correct the published privacy policy for iOS advertising (section 8 of the report)

| | |
|---|---|
| Files | `C:\fit-legal\src\app\privacy\page.tsx:13`, `C:\Fit\PRIVACY_POLICY_DRAFT.md:41` |
| Rebuild | Website deploy |
| Effort | Small |

Describe AdMob on iOS, the ATT prompt delivered by UMP, and the non-personalized option. Also add the Apple reauthorization and manual-revocation path to `delete-account/page.tsx`, and fix the stale `DATA_PRIVACY.md:15`. No legal conclusion is implied; this only aligns the documents with what the code does.

### P0-D: Release-configuration gates (NV-02, plus the dashboard checks)

| | |
|---|---|
| Files | `app.config.js`, `tests/production-config.test.ts` |
| Rebuild | Native (config is resolved at build time) |
| Effort | Small |

1. In `app.config.js`, when `validateProductionConfig` is true, `throw` if `EXPO_PUBLIC_REVENUECAT_TEST_KEY` or `EXPO_PUBLIC_REVENUECAT_IOS_DEVELOPMENT_API_KEY` is non-empty. Also throw if `EXPO_PUBLIC_REVENUECAT_IOS_API_KEY` does not start with `appl_`.
2. In the owner's terminal, run `npx eas-cli@latest env:list --environment production` and confirm that no test or development keys are listed and that `SENTRY_AUTH_TOKEN` has secret visibility.
3. In the RevenueCat dashboard, confirm the Test Store app is **not** in the production project.
4. Complete the Clerk production checklist: bot protection on, email verification required, sign-in/OTP attempt limits at their defaults or stricter, and an OAuth redirect allowlist containing only the app's schemes.
5. In Cloudflare, disable R2 public access on `cubyfit-assets` and confirm only the production gateway Worker is deployed (NV-09). Source shows `workers_dev: true` in `env.production`; set it to `false` and route production through the custom domain.

**Regression test.** Load `app.config.js` with production channel, `EAS_BUILD=true` and a `test_` key, and expect a throw.

---

## P1: High-priority pre-launch fixes (target: before launch, or within the first release cycle)

### P1-A: Server-side abuse and cost limits (F-02)

| | |
|---|---|
| Files | `convex/sync.ts`, `convex/schema.ts`, new `convex/crons.ts`, `convex/habits.ts`, `convex/weights.ts`, `convex/profile.ts`, `convex/records.ts` |
| Rebuild | Convex |
| Effort | Medium |

1. Add a `usage` table with one document per owner holding `records` and `bytes`. Update it inside `apply`. Reject writes beyond generous caps, for example 50,000 records or 50 MB, with a distinct `Quota exceeded` error. The client already classifies this as a validation failure and parks the operation.
2. Rate-limit `apply` per owner, for example 30 per second burst and 10 per second sustained, using the Convex rate-limiter component or a simple token bucket stored in `usage`.
3. Add a cron that prunes `syncOperations` older than 30 days. Also consider storing only a payload hash instead of the full payload, since the duplicate comparison only needs a hash.
4. Remove the legacy `habits.*`, `weights.*`, `profile.*` and `records.*` public functions. The mobile client does not call them. Keep the tables in `privateTables` so account deletion still covers old rows.

**Regression tests.**
- A cap is enforced.
- The rate limit returns an error.
- The prune cron removes old rows but keeps recent ones.
- `api.habits`, `api.weights`, `api.profile` and `api.records` no longer exist.

### P1-B: Deletion lifecycle robustness (F-03, F-04, F-08, F-07)

| | |
|---|---|
| Files | `convex/accountDeletion.ts`, `convex/accountDeletionActions.ts`, `src/app/_layout.tsx`, `src/data/deletionLifecycle.ts`, `src/data/db.ts`, `src/ui/DeletionProgress.tsx` |
| Rebuild | Convex + JS |
| Effort | Medium |

1. **Server.** Classify errors as permanent or transient. `revenuecat_shared_customer`, `revenuecat_permissions`, `revenuecat_not_configured`, `clerk_permissions` and `clerk_not_configured` are permanent. Add a terminal `needs_support` stage, with a schema change, reached on a permanent error or after N transient attempts. Emit an operator alert when a job reaches it. Add `rcRequest` timeouts.
2. **Server.** Have `completionStatus` return `{state:'completed'|'pending'|'unknown'}`. To avoid revealing anything new, return `pending` for every non-completed known receipt. Keep a hashed-receipt tombstone after `expire()` so completed stays answerable.
3. **Server.** Generate the receipt server-side in `begin()`, or reject receipts that already exist in `by_receipt` (F-07). Also delete `appleDeletionChallenges` by owner in `cleanBatch`.
4. **Client.** Make `removeAccountDatabase` idempotent by treating "not found" as success. If the status is `unknown` after a 7-day grace period, run local cleanup and forget the receipt.
5. **Client.** Let the signed-out progress view reach the sign-in stack, with a banner about the pending cleanup. Serialize `rememberDeletion` and `forgetDeletion` through a promise chain.

**Regression tests.**
- A permanent failure reaches `needs_support` with no further scheduling.
- The reconcile loop reaches `forgetDeletion` after an `unknown` status and after a transient `signOut` failure.
- A signed-out device with a receipt can reach sign-in.
- A duplicate receipt is rejected.

### P1-C: Sync correctness (F-05)

| | |
|---|---|
| Files | `src/data/syncLocal.ts` (`chooseSync`) |
| Rebuild | JS |
| Effort | Small |

On `chooseSync('enabled')`, for each `sync_versions(kind, record_id)` whose local row no longer exists (using per-kind key expressions), `INSERT OR IGNORE` a `delete` outbox operation with a fresh operation ID.

**Regression test.** Enable, sync, pause, delete, re-enable: a delete operation is queued, and a restore into an empty database does not resurrect the record.

### P1-D: Bind sync writes to the producing account (NV-04)

| | |
|---|---|
| Files | `convex/sync.ts`, `src/state/sync.tsx`, `src/app/_layout.tsx` |
| Rebuild | Convex + JS |
| Effort | Small |

1. Add `expectedSubject: v.string()` to `sync.apply`, and throw if it is not equal to `identity.subject`. Pass the Clerk `userId` from `SyncProvider`.
2. Optionally create a new `ConvexReactClient` per signed-in `userId` and `close()` the old one on sign-out.

**Regression tests.**
- Server: a mismatched `expectedSubject` is rejected.
- Client: a mock-socket test where auth switches from A to B during an in-flight mutation does not write A's payload under B.

### P1-E: Widget cleanup on cold start (NV-05)

| | |
|---|---|
| Files | `src/app/_layout.tsx:163,189`, `src/widgets/publisher.ts:69`, `src/widgets/publishGate.ts` |
| Rebuild | JS |
| Effort | Small |

In deletion and eligibility-revocation paths, call `invalidateWidgetAccount()` **without** an expected user, or make invalidate always write neutral snapshots when `gate.activeUser` is null. Also, when a publish fails after the user narrows privacy, write neutral `hidden` snapshots for that kind.

**Regression tests.**
- An inactive gate plus `invalidateWidgetAccount('A')` writes neutral snapshots for all four kinds.
- A failed publish after privacy-off writes `hidden`.

### P1-F: Sentry data minimization (NV-07)

| | |
|---|---|
| Files | `src/core/monitoring.ts`, `tests/monitoring-sanitizer.test.ts` |
| Rebuild | JS (native SDK options apply at init) |
| Effort | Small |

1. Add a `beforeSendTransaction` that strips `contexts`, `user`, `request`, span `data`, and URLs (keep the host only). Alternatively, set `tracesSampleRate: 0` until this has been reviewed.
2. Set `tracePropagationTargets: []`.
3. Derive `environment` from the build channel (`internal` / `production`) instead of `__DEV__`.
4. Call `Purchases.setLogLevel(WARN)` in release.
5. Configure server-side data scrubbing in Sentry.

**Regression test.** Assert that `Sentry.init` options include `beforeSendTransaction` and an empty `tracePropagationTargets`, and that a sample transaction is reduced as expected.

### P1-G: Deep-link side effects (F-09)

| | |
|---|---|
| Files | new `src/app/+native-intent.tsx`, `src/app/workout-form.tsx`, `src/app/(tabs)/workouts.tsx` |
| Rebuild | JS |
| Effort | Small |

Rewrite inbound `/workout-form` links that have no `id` or `session` to `/workouts?routine=<id>`. Alternatively, only start a session when an in-memory intent token set by `startRoutine` is present.

**Regression tests.**
- The native-intent rewrite produces the expected routes.
- Mounting `WorkoutForm` without the token does not call `beginWorkoutSession`.

### P1-H: Dependency advisory review (section 13 of the report)

| | |
|---|---|
| Rebuild | n/a |
| Effort | Small |

Run `npm audit --omit=dev` and `npm audit` in `C:\Fit` and `C:\fit-legal` on a machine where sending the dependency list to npm is acceptable. For each advisory:
1. Decide whether the package ships in the app bundle or website runtime, or is dev/build-only.
2. Decide whether the vulnerable API is reachable.
3. Choose an SDK-compatible fix. In the app, use `npx expo install --fix` or `npx expo install <pkg>`, never a forced major bump.

Also add a `package.json` and lockfile to `cloudflare/catalog-gateway` to pin wrangler.

---

## P2: Important improvements (first post-launch cycle)

| ID | Item | Files | Rebuild |
|---|---|---|---|
| P2-A | Incremental sync pull: `by_owner_updatedAt` index, a `since` argument, a stored high-water mark, and interval backoff (F-06) | `convex/schema.ts`, `convex/sync.ts`, `src/services/syncEngine.ts`, `src/state/sync.tsx` | Convex + JS |
| P2-B | Website security headers in `next.config.ts` `headers()`: CSP with `frame-ancestors 'none'`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Content-Type-Options: nosniff`, `Permissions-Policy`. Do this only if the edge does not already add them (NV-08). Also escape `<` in the JSON-LD. | `C:\fit-legal\next.config.ts`, `src/app/layout.tsx` | Website deploy |
| P2-C | Catalog gateway hardening: `workers_dev:false` for production; give the default env its own dev bucket; check `azp`; add a global daily byte budget; add a Durable Object TTL alarm (NV-09) | `cloudflare/catalog-gateway/*` | Worker deploy |
| P2-D | Catalog integrity: sign the manifest with an Ed25519 public key embedded in the app, or pin hashes for bundled versions | `src/data/foodCatalog.ts`, `scripts/r2-catalog.py` | JS |
| P2-E | Local data at rest: `NSFileProtectionComplete` for the database directory, decide on backup inclusion, `android.allowBackup=false` or `dataExtractionRules` | `app.json`, config plugin | **Native** |
| P2-F | RevenueCat restore behavior: choose the policy in the dashboard; optionally warn when `originalAppUserId` differs on restore (NV-03) | Dashboard, `src/state/subscriptions.tsx` | Dashboard / JS |
| P2-G | Guest data: mark the legacy guest file consumed after import, or delete it; close the guest connection | `src/data/syncLocal.ts` | JS |

---

## P3: Post-launch hardening

- Use `Object.hasOwn` in `src/data/syncLocal.ts:145`.
- Fix the "Its receipt is saved" copy, or persist the receipt before `prepare`.
- Add a CI release-bundle scan for `test_`, `sk_`, `sntrys_` and `PRIVATE KEY` patterns.
- Add an explicit `.easignore` that excludes `builds/`, `dist-*/`, `.expo-*/` and `.env*`.
- Remove the `.r2-tools` virtualenv from the repository, and dedupe `EXPO_PUBLIC_CONVEX_URL` in `.env.local`.
- Make widget `accessibilityLabel` neutral for accessory families. Reset `widget` after `clear()` in `registration.tsx`.
- Server-side caps that mirror the free-tier limits, if you want revenue protection beyond the UI (optional, since Pro features are local-only).
- Delete the local `dist-android`, `dist-ios` and `.expo-*-export` directories, which contain the Test Store key, once they are no longer needed.

---

## Suggested implementation order

1. Before launch, all independent of each other: **P0-A** (dashboard), **P0-B** (JS), **P0-C** (website), **P0-D** (config plus dashboards).
2. Next, **P1-A**, **P1-B** and **P1-D**. All three touch Convex, so do them in one branch and one deploy.
3. In parallel, **P1-C**, **P1-E**, **P1-F** and **P1-G**, which are client-only and touch independent files.
4. Then **P1-H**.
5. Complete the physical iPhone checklist (report section 10) before flipping `EXPO_PUBLIC_CLERK_APPLE_IOS_DELETION_REVOCATION_VERIFIED`. **Leave that safeguard in place.**
