# Cubyfit release preparation — Phase 1 authorization package

15 December 2026. Scope: local SDK 58 alignment and read-only Production preparation. No Production Convex write, provider dashboard change, EAS build, credential rotation, customer deletion, or website deployment was performed.

## 1. Dependency alignment

`npx expo install --check` identified the following exact installed-to-recommended changes. `npx expo install --fix` installed the SDK 58 recommendations; `package.json` and `package-lock.json` now agree.

| Dependency | Before (installed) | After (installed; SDK 58 recommended) |
| --- | --- | --- |
| `@expo/ui` | 58.1.0 | 58.1.2 |
| `expo` | 58.1.0 | 58.1.3 |
| `expo-dev-client` | 58.0.22 | 58.0.23 |
| `expo-file-system` | 58.0.15 | 58.0.18 |
| `expo-notifications` | 58.1.10 | 58.1.11 |
| `expo-router` | 58.0.33 | 58.1.0 |
| `expo-secure-store` | 58.0.3 | 58.0.4 |
| `expo-sqlite` | 58.0.18 | 58.0.19 |
| `expo-status-bar` | 58.0.5 | 58.0.6 |
| `expo-widgets` | 58.0.31 | 58.0.33 |
| `react-native` | 0.88.1 | 0.88.2 |
| `react-native-screens` | 4.30.1 | 4.31.0 |

The original manifest specified `~58.0.13` for `expo-file-system` and `~58.0.31` for `expo-widgets`, although the installed versions above were already newer. `app.json` now declares the SDK-required `expo-status-bar` config plugin. No Expo SDK major, application identifier, RevenueCat, AdMob, Clerk, or Convex dependency was intentionally changed. The lockfile includes npm's transitive resolution changes caused by the alignment.

Compatibility review covered the existing Expo Router layouts, SQLite sync store and migration code, SecureStore authentication storage, notifications, widgets, RevenueCat and AdMob native plugins, and the local Android/iOS config plugins. The existing native contract tests and full suite passed. This is source-level and automated evidence, not a device run.

| Check | Result |
| --- | --- |
| `npx expo install --check` | Dependencies up to date |
| `npx expo-doctor` | **20/20 checks passed** |
| `npx tsc --noEmit` | Passed |
| `npx expo lint` | Passed |
| `npx vitest run --maxWorkers=4` | **110 files; 1,125 passed; 1 skipped; 0 failed** |
| `git diff --check` | Passed (Git reported only CRLF conversion notices) |
| `npx convex codegen --dry-run --typecheck enable` | Passed on the local Development selector |

**Existing development APKs must be rebuilt** to test this revision: the aligned set includes React Native and several bundled native modules (`expo-dev-client`, SQLite, notifications, screens, widgets, `@expo/ui`). Their embedded native binaries remain at the old versions. An old APK may continue running its own bundled version, but it is not a valid test of the updated JavaScript and native integration. No build was generated here.

## 2. Production Convex state and proposed change

Read-only CLI calls selected Production `different-cat-438`; Development is `greedy-scorpion-117`. Production has **18 physical tables**, including 13 legacy fitness tables (`profiles`, `habits`, `habitCompletions`, `missions`, `missionCompletions`, `exercises`, `routines`, `workouts`, `weights`, `measurements`, `restDays`, `favorites`, `preferences`). The other five are `ageRejections`, `deletionJobs`, `eligibility`, `syncOperations`, `syncRecords`. Counts, documents, and deployed index definitions were not obtained; no table is assumed empty.

Current source `convex/schema.ts` declares **12 tables**: `eligibility`, `ageRejections`, `syncRecords`, `syncOperations`, `syncState`, `syncProfileReservations`, `syncResetGenerations`, `securityRateLimits`, `deletionJobs`, `deletionReceiptEvidence`, `deletionReceiptHashes`, `appleDeletionChallenges`. Its explicit indexes are:

| Table | Indexes in current source |
| --- | --- |
| `eligibility`, `ageRejections`, `syncState`, `syncProfileReservations`, `syncResetGenerations` | `by_owner` |
| `syncRecords` | `by_owner`, `by_owner_kind_id` |
| `syncOperations` | `by_owner`, `by_owner_operation`, `by_owner_sequence` |
| `securityRateLimits` | `by_owner_bucket`, `by_owner` |
| `deletionJobs` | `by_owner`, `by_receipt`, `by_receipt_hash`, `by_stage` |
| `deletionReceiptEvidence` | `by_receipt_hash`, `by_expiry` |
| `deletionReceiptHashes` | `by_receipt_hash` |
| `appleDeletionChallenges` | `by_owner`, `by_receipt` |

Important validator compatibility: historical `syncOperations.kind`, `clientId`, `payload`, `fingerprint`, and `sequence` are optional; `syncRecords.sequence` is optional; `deletionJobs.appleRevocation` and later recovery fields are optional. These choices permit old documents, but do not migrate their contents or prove that every Production document satisfies all current validators.

Read-only Production versus Development function metadata gives the following **candidate public API delta**. It is not a server-generated deployment diff; shared function implementations and deployed schema/index changes still need the authenticated dry run.

| New in current Development/source | Present in Production, absent from current Development |
| --- | --- |
| `accountDeletion:claim`, `consumeAppleChallenge`, `createAppleChallenge`, `discardAppleChallenges`, `expireAppleChallenge`, `expireReceiptEvidence`, `operatorNeedsSupport`, `operatorRecover`, `recoverWorker`, `takeActionRateToken` | `accountDeletion:retry` |
| `accountDeletionActions:prepare`, `prepareAppleReverification`, `submitAppleAuthorization`, `useManualAppleRevocationFallback` | `habits:completions`, `habits:list`, `habits:save`, `habits:setCompletion` |
| `eligibility:authorizeHealthSync` | `profile:current`, `profile:save` |
| `sync:accountResetGeneration`, `changes`, `ensureReady`, `establishDevCleanStart`, `initializeUsageBatch`, `profileIdentity`, `reserveProfileIdentity`, `snapshotPage`, `startSnapshot` | `records:get`, `records:list` |
| `syncDiagnostics:ownerSummary` | `weights:history`, `weights:remove`, `weights:save` |

The changed shared endpoints are decisive: old Production `sync:apply` accepts `clientId, expectedRevision, kind, operationId, payload`; current source adds `expectedGeneration` and `expectedSubject`. The latter is validator-optional but **required by handler behavior**, which rejects missing binding as a protocol upgrade. Current `eligibility:accept` adds `healthSyncAuthorized` and rejects absent/false authorization. Current `accountDeletionActions:request` exists but directs callers to the new `prepare` flow. `sync:page` remains read-only. A direct deploy can strand old installed clients at onboarding, sync writes, or deletion even if no function name disappears.

The current client protocol reserves a canonical profile identity, initializes owner usage state, sends subject/generation-bound idempotent operations, and restores by snapshot/change cursor. The old Production protocol used revision-based writes and legacy table/function paths. New empty `syncRecords` and `syncState` tables do not automatically incorporate documents in legacy fitness tables or reconcile historical revisions. Do not delete those tables or silently reset customers.

### Owner dashboard checklist — names and locations only

1. **Convex Dashboard → project `fitapp` → Production `different-cat-438` → Data / Schema**: record each of the 18 table counts, the current 12-table target, field-shape samples using private access only, and every existing/proposed index and backfill status. Especially inspect `syncRecords`, `syncOperations`, `eligibility`, `deletionJobs`, and all 13 legacy fitness tables. Preserve all data. Check for active deletion jobs and historical receipt records.
2. **Convex Dashboard → Production → Functions**: compare deployed public/internal functions with the API delta above; record exact source deployment/version and recent calls to `sync:apply`, `profile:*`, `habits:*`, `weights:*`, `records:*`, and deletion endpoints. Verify whether distributed internal APKs or integrations still point at `different-cat-438`. The read-only EAS store-build list returned zero builds, which does not rule out separately distributed APKs.
3. **Convex Dashboard → Production → Settings → Authentication**: verify `CLERK_FRONTEND_API_URL` names the intended **Production Clerk issuer**, and the Clerk JWT template has application ID `convex`. **Clerk Dashboard → Production instance → JWT Templates / Domains / User & Authentication → Social Connections**: verify issuer, template, native Apple provider and callback/bundle mapping, and that Production and Development accounts are isolated. Inspect privately; record status, not credentials or user IDs.
4. **Convex Dashboard → Production → Settings → Environment Variables**: verify presence and correct private mapping of exactly these currently listed names: `CLERK_FRONTEND_API_URL`, `CLERK_JWT_KEY`, `CLERK_SECRET_KEY`, `REVENUECAT_SECRET_KEY`, `REVENUECAT_PROJECT_ID`, `REVENUECAT_EXPECTED_PROJECT_ID`, `APPLE_TEAM_ID`, `APPLE_SIGN_IN_KEY_ID`, `APPLE_SIGN_IN_PRIVATE_KEY`, `APPLE_NATIVE_CLIENT_ID`. `npx convex env list --prod --names-only` confirmed name presence only. Confirm the Apple native client ID corresponds to `com.bettereveryday.fitness` and RevenueCat project ID matches the expected project, privately. No values should enter the report or chat.
5. **RevenueCat Dashboard → intended Production project → Project settings / API keys and Apps**: verify the secret API key's project, iOS/Android app mapping, entitlement and subscriber identity policy used by deletion. **Apple Developer → Certificates, Identifiers & Profiles → Identifiers / Keys**: verify Sign in with Apple on the native App ID, Team ID, Key ID, private-key provenance and Services ID linkage. **Clerk Production Dashboard → API keys / social connection**: verify deletion key permissions and the trusted Apple `provider_user_id` mapping. Do not alter settings in this phase.
6. **Convex Dashboard → Production → Logs / Usage / Limits**: review recent old endpoint usage, errors, index/backfill capacity and current clients. **EAS Dashboard → project → Builds / Environment variables**: check whether any internal build targets Production and keep Development (`greedy-scorpion-117`) and Production credentials separate.

`CUBYFIT_SYNC_PAUSE_ALL` is **absent** from the current Production environment-name inventory. If the owner later sets it to exact value `1`, new readiness/write paths defer or return initialization/retry while local queues remain on devices. It does not stop every read-only query, old deployed functions, or independent provider activity. Remove it only after a verified forward fix; do not treat it as a data migration or rollback. `CUBYFIT_DEV_DIAGNOSTICS`, `CUBYFIT_DEV_CLEAN_START_ALLOWED`, and `CUBYFIT_SYNC_RECOVERY_HOLD_SUBJECT` are not required Production variables.

### Dry run and staged decision

[Convex's CLI reference](https://docs.convex.dev/cli/reference/deploy) documents `deploy --dry-run` as producing deployment configuration without deploying. The previous audit's `npx convex deploy --dry-run --codegen disable --typecheck enable` stopped at **“Do you want to push your code to your prod deployment ... now?”** before showing a change set. Inspection of the installed CLI shows the confirmation is reached because local `.env.local` selects Development while the implicit deploy target is Production; the prompt occurs before the dry-run path. No answer or Production write was sent. Do not auto-answer or use `--yes` merely to bypass it.

For the exact server-generated diff, the owner should supply a secure, untracked Production-target env file/deployment credential to an authorized operator. After privately verifying that the selector resolves specifically to `different-cat-438`, run `npx convex deploy --dry-run --env-file <secure-prod-env-file> --codegen enable --typecheck enable`. Capture only redacted schema/index/function changes and target identity. Stop if the CLI still prompts, produces no reliable diff, reports unexpected deletes, or targets another deployment. A normal `deploy` remains separately unauthorized. [Convex index documentation](https://docs.convex.dev/database/reading-data/indexes) explains index backfill/removal implications; review actual Production index state first.

**Conditional staged migration required:** If any legacy fitness table contains customer data, first map each row to the new owner/record kind and preserve IDs, revisions, deletion tombstones and operation deduplication semantics. Build an idempotent, resumable migration against a privately copied Development dataset, validate count/checksum and representative two-device restore, then approve a Production backfill separately while retaining originals. If old Production clients remain, first deliver a compatible forward backend/client transition or retire them with verified queue upload and user communication. Do not weaken subject/generation binding to accommodate old writes. Deploying current schema/functions directly is authorized only after counts, old-client usage and a trustworthy exact dry run establish that no staged transition is needed.

**Final authorization gate:** owner signs off on the 18-table inventory and data disposition, exact redacted dry-run diff and index effects, client-compatibility evidence, private auth/RevenueCat/Apple mappings, pause/forward recovery plan, and a named disposable-account smoke plan. Only then request explicit authorization for the specific Production deploy. Deployment, data backfill, table deletion, and provider setting changes are separate actions. The legacy tables must remain intact.

## 3. Apple native authentication and revocation

The Production release flags `EXPO_PUBLIC_CLERK_APPLE_IOS_NATIVE_ENABLED=false` and `EXPO_PUBLIC_CLERK_APPLE_IOS_DELETION_REVOCATION_VERIFIED=false` remain false because a physical iPhone has not demonstrated native sign-in **and** successful Apple token revocation on the intended backend. Existing code has no circular dependency: the Apple button can be enabled only in a Metro-served `development-client` with `__DEV__`, native enabled, and `EXPO_PUBLIC_CLERK_APPLE_IOS_DEVELOPMENT_TESTING_ENABLED=true` while revocation verified remains false. A standalone release build does not accept that development exception, and `app.config.js` blocks enabling native Apple sign-in in a Production build without the verification flag. Local Development flags already support this internal route. No flags were changed.

1. Use a signed **iOS Development client on a physical iPhone** built from the aligned dependencies, targeting Development Clerk and `greedy-scorpion-117`, with a disposable Apple ID and disposable Cubyfit account. Do not use an existing customer account or Production data. Check the effective build/Metro environment, native bundle ID, Sign in with Apple entitlement and Development provider mapping before login. Name-only Development Convex checks found all four Apple revocation variable names plus Clerk/RevenueCat deletion names present.
2. Exercise native `useSignInWithApple()` login, cancellation, relaunch/session restoration, account switching and Clerk Apple external-account `provider_user_id` mapping. Capture only safe result markers and screenshots with identity/token details redacted.
3. From the disposable account, complete the recent first-factor check and deletion preparation. Request a **fresh deletion-only Apple authorization**; the backend must validate nonce, Apple subject, signature and code, exchange the code, receive `200` from `/auth/revoke`, and only then start the resumable Convex → RevenueCat → Clerk cleanup. Verify the deletion receipt and no local/sync resurrection. A mocked unit test or local credential-signing diagnostic is not evidence of Apple server revocation.
4. On separate disposable accounts, test cancelled/unavailable authorization, exchange failure, revocation failure and timeout. Confirm the app labels automatic revocation unsuccessful and offers the separately confirmed manual fallback; check Apple ID Settings → Sign in with Apple → Cubyfit → Stop Using Apple ID. Test an email-only/Google-only account to confirm it does not require an Apple challenge. Verify one-use challenge and cross-account rejection. Record outcome, device/build, backend deployment, and time without exposing codes, tokens, keys or user IDs.
5. Before public release flags change, repeat the successful path on the intended Production-equivalent configuration and signed release candidate under an approved disposable-account smoke plan. Owner approval is required for any Production account creation/deletion or EAS paid build. Keep both Production flags false until physical evidence supports them; never mark revocation verified from code inspection alone.

## Remaining owner decisions

- Verify Production table counts/documents/indexes and old-client usage; approve a staged data/client migration if required.
- Verify private Convex, Clerk, RevenueCat and Apple dashboard mappings and obtain a trustworthy Production-target dry-run diff.
- Review the exact resulting change set and explicitly authorize the named Production deploy, separately from any data migration or table retirement.
- Provide/approve a physical iPhone Development client test and later the Production-equivalent disposable-account smoke test before changing Apple release flags.

The five audit reports present at task start were preserved unchanged.
