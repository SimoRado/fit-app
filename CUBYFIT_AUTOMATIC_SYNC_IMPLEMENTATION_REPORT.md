# Cubyfit automatic sync and cross-device restoration

**Updated:** 12 December 2026  
**Release recommendation: NO-GO**  
**Scope:** C:\Fit app and the related C:\fit-legal privacy/terms text. The production environment was not deployed to, and no app build or dependency change was made.

## Executive summary

The automatic synchronization and restore path has been implemented and exercised against local tests and an isolated synthetic user on the Development Convex deployment `greedy-scorpion-117`. The development deployment currently answers `sync.ensureReady` successfully, accepts and acknowledges test operations, and returns their data through the snapshot and change-feed paths.

The owner later authorized discarding the obsolete Development fitness records and pending operations for the original test account. Its Redmi reached 82 local and 82 pending records while the intentional recovery hold was active. The iPhone remains unavailable. The export-only attempt did not locate the expected database, and no original database was copied. The new account-scoped clean start clears the Redmi's old account data at the next normal Development app startup. A server generation rejects an old iPhone's pending operations before any write. The Clerk and RevenueCat identities are untouched.

The original account's hold has been removed on Development after the generation was established. Live backend checks confirm that an old client is deferred/rejected and the current generation is ready. Actual new Redmi record upload and iPhone restoration still require device testing. Release remains **NO-GO** pending that evidence, legal review, store declarations, and native validation.

## Current clean-start update — 12 December 2026

**Implemented:** Added a single owner-indexed reset generation in Convex. Readiness, profile reservation, and record writes require the current generation only for that account; other accounts use the existing protocol. A one-time internal Development operator mutation required the exact held subject, Development issuer, a temporary operator flag, existing eligibility, and an empty cloud sync dataset. It did not delete cloud rows. Its operator flag was removed after use.

The local Development entry checks the reset marker only for the configured affected subject. Before mounting ordinary app providers, it discards that account's obsolete SQLite account tables, sync outbox, failures, conflicts, cursor and baseline, and custom exercises, then stores the new generation. It leaves other local account databases alone. Reopening with the same generation is idempotent. Onboarding must run once because no canonical cloud profile existed. Afterward, the established local generation allows offline access and is sent with automatic sync operations.

**Live backend verified:** Deployment `greedy-scorpion-117` had current legal authorization and zero sync records, receipts, state, profile reservations, legacy profiles and deletion jobs before clean start. The reset marker was created; the target hold was then removed, and the global pause remained inactive. A stale-generation readiness call returned `reset_required`; a stale operation was rejected. A current-generation readiness call returned `ready: true` and initialized sync state. Post-probe count: zero fitness sync records, zero operation receipts, zero profile reservation, one reset marker, initialized sync state. No customer fitness record has yet been uploaded from Redmi under the new generation.

**UI and routing:** Removed the ordinary user's local-data deletion section. Data & Privacy keeps automatic sync status, privacy/terms links, advertising privacy choices, and Delete Account; technical queue counts remain Development only. An established local adult account with accepted terms may open offline while remote eligibility is unavailable. Empty local installations still wait for a cloud profile check before onboarding. Account deletion also removes the reset marker.

**Physical status:** The owner physically observed the old recovery-hold error and 82/82 Redmi local/pending counts. No post-reset Redmi upload, offline reconnect, or iPhone restore has been physically verified yet. The owner must restart the normal Metro app, complete onboarding once, and create new records before backend receipt counts can be verified. The iPhone should be opened with the updated bundle when available; an older bundle cannot upload its previous queue.

## Final validation update — 12 December 2026

- Expanded the Dev backend check from five representative types to **all 22 synchronized kinds**. The synthetic run uploaded 51 rows, continued a 50+1 snapshot cursor, verified idempotent retry, an accepted second-device update, a stale concurrent conflict, a reconnect-style operation, and an explicit deletion tombstone. Final aggregate: 52 live rows, 1 tombstone, and 56 operation receipts.
- Added a two-database restore regression covering all 22 kinds. Both fresh SQLite databases restore without outgoing operations; replay is a no-op. Local edits on either fixture flow to the other without creating an outbox entry for the downloaded row.
- Deployed the current additive Convex functions/schema to **Development `greedy-scorpion-117` only** after checking the account-specific recovery hold. The hold was rechecked after deployment and before synthetic writes. The deployment-wide pause is implemented and tested but was not activated. Production remains untouched.
- Prepared a Metro-only, export-only entry and Windows launcher. It checks one exact existing account database name and skips normal Cubyfit startup/migrations. No physical device was opened and no original database copy was made.
- Created [`CUBYFIT_PHYSICAL_SYNC_TEST_CHECKLIST.md`](C:/Fit/CUBYFIT_PHYSICAL_SYNC_TEST_CHECKLIST.md) with the Android/iOS procedure, aggregate Development check, export steps, and current release blockers.
- Two intermediate matrix-harness attempts left isolated synthetic records in the Development deployment. They were not real Clerk customers, were not cleaned up, and did not touch Production or the held account. The successful final matrix used a separate synthetic identity.

This earlier validation preceded the owner's later decision to discard the historical Development test records. The current clean-start update above supersedes its recovery instructions.

## Incident findings

### Confirmed design defects

- Ordinary sync depended on a per-device `sync_control` choice. A second device therefore did not inherit the first device's local setting.
- Startup selected onboarding from the local SQLite profile before checking whether an authenticated account already had a cloud profile. An existing account on a fresh device could be treated as new.
- The sync engine uploaded its outbox before it established the remote baseline, creating a first-upload race when devices had different local profile IDs.
- Profile creation had no server-reserved canonical ID to coordinate concurrent onboarding.
- SQLite data and outboxes are device-local; the UI counts are not a substitute for an exported and verified database copy.

These code-path findings explain why a fresh-device restore could fail and why two locally initialized devices could race. They do not prove what happened on either historical phone session.

### Observed on the affected Development account

The earlier investigation found one eligibility row, zero fitness records, and zero sync-operation receipts. The user reported both phones were using Expo Go with Metro, both showed a sync error, Redmi showed 73 local and pending records, iPhone showed 14, and both showed zero failed operations and zero conflicts. iPhone onboarding had been completed separately. Actual SQLite contents and profile IDs remain unknown.

During the earlier inspection, `syncState.by_owner` returned a Convex backfill/unavailable error. After the current Development deployment, read-only aggregate checks could query that index and showed: zero `syncRecords`, zero `syncOperations`, no `syncState`, no profile reservation, and the existing eligibility row. The historical reason the index was unavailable is **not established**. The current probe establishes that the index is queryable now; it does not prove the deployment event caused or permanently resolved the earlier error. The affected account still has no cloud copy to restore.

## Implemented

### Automatic sync and explicit data authorization

- Removed ordinary user-facing backup activation, pause, and restore controls. Sync is driven by authenticated account readiness and current server-side authorization rather than a user-selected `ask`/`enabled` product setting.
- Terms acceptance, account-data synchronization authorization, and advertising/privacy choices are represented separately. Current Terms and Privacy versions are checked on the backend before account-data synchronization is allowed.
- The account and Data & Privacy screens describe automatic sync and show sync health/status instead of presenting backup as a feature toggle. Local-only data deletion retains its pending-change protection.
- Updated the app's legal-version constants to `2026-12-12`; revised the privacy policy and terms to describe local-first storage, automatic account synchronization, the Convex service provider, cross-device restore, local deletion versus account deletion, and the authorization path. The legal site was not published.

### Migration and local data safety

- Added a transactional, versioned, idempotent local migration that records the prior local choice for migration/audit purposes.
- Activation adds only eligible local rows that have neither a server revision nor an unresolved conflict. Existing outbox operation IDs, entity IDs, revisions, cursors, and conflicts are retained. Explicit paused deletion intents are materialized before ordinary sync resumes.
- Migration runs in a single SQLite transaction and can safely resume. It does not treat a historical choice alone as the current authorization; server-side current authorization is required before synchronization.
- Downloaded cloud pages and their cursor continue to commit together. A baseline-complete marker is written only after the snapshot has reached its change-feed phase.

### Restore, startup, and profile identity

- Startup now waits for the authenticated identity and local migrations, then uses server eligibility/profile identity and sync authorization to choose between restore, new-account onboarding, and a connection-required state.
- An initialized local profile continues to support local-first startup and offline use; background sync begins when authentication and connectivity are available.
- An empty local database does not immediately imply a new account. It checks the cloud and restores a known account before normal dashboard navigation. If the remote account cannot be checked, it does not create a competing empty profile.
- Added the `syncProfileReservations` table and owner index. A serializable server mutation reserves one profile ID per account, and onboarding uses that reservation. Existing cloud profile IDs remain authoritative. Multiple existing profiles stop for recovery instead of being silently rewritten.
- Server writes, readiness, reservations, owner binding, eligibility and current privacy authorization are checked before data is accepted. Account deletion cleanup also removes a profile reservation.

### Initial sync ordering and conflicts

For an uninitialized or migrated device, the client now verifies server readiness and profile identity, fetches all snapshot pages, applies them locally, and marks the baseline before uploading pending changes. It then processes acknowledged operations and incremental changes. A profile mismatch or incomplete baseline stops the client safely; it does not report sync success.

Pending same-record edits are retained as conflicts when a cloud row cannot safely overwrite them. Existing revision/operation receipt protections remain in place. Habit-day summaries use the existing deterministic final/newer rule. There is no general automatic merge for arbitrary overlapping edits and no new conflict-resolution UI; those cases remain visible and pending rather than silently discarding local work.

### Recovery hold

A Development environment hold is configured for only the affected Clerk Development subject. It rejects sync readiness, profile reservation, and writes for that subject; a read-only profile identity check remains possible. The hold value was verified without printing it. The aggregate query after the final deployment confirmed no cloud fitness records, receipts, sync state, or reservation for that account. No affected-account data was written, deleted, or altered.

## Synchronization lifecycle

1. Resolve Clerk identity and select its account-specific SQLite database; complete local migrations.
2. Confirm the Convex identity, deployment pairing, eligibility, and current account-data authorization.
3. If the local profile is absent, query the canonical remote profile. Restore it when present; otherwise require a reliable online check before allowing new-account onboarding.
4. Reserve the account's canonical profile ID before creating a new profile.
5. On first sync or after an invalid/missing baseline, page the cloud snapshot into SQLite and persist each page with its cursor.
6. Preserve existing local pending changes and unresolved conflicts while reconciling the snapshot.
7. Upload pending operations with stable operation IDs and expected revisions; persist acknowledgements and then consume incremental changes.
8. Report success only after the baseline and sync cycle complete without pending work or unresolved conflicts.

## Development-backend verification

Deployment selected explicitly: **Development `greedy-scorpion-117` only**. The latest local Convex schema and functions were deployed there after verifying the recovery hold. No production deployment was selected.

### Affected account — read-only

After deployment, a read-only query returned 0 sync records, 0 operation receipts, no sync-state row, no profile reservation, and an existing eligibility row. The Clerk ID and record contents are omitted. The hold remains configured. No write was attempted against this account.

### Synthetic QA account

- Updated the disposable Development fixture to the current Terms/Privacy version and explicit account-data authorization.
- `sync.ensureReady` returned ready. `sync.profileIdentity` returned the same ID for the active profile and reservation.
- Accepted, acknowledged, and downloaded five synthetic record kinds: profile, weight, habit, workout, and food entry.
- Replayed a create operation and received the existing acknowledgement rather than a duplicate.
- Applied a subsequent weight update through the change feed into a separate temporary SQLite restore fixture; it applied cleanly and left no local outbox operation.
- The Dev query showed five live records and six operation receipts/sequence entries after the test operations.

The final synthetic matrix supersedes the earlier five-kind coverage:

- Accepted and read back 51 live synthetic records across all 22 current sync kinds.
- Resumed the paginated snapshot after a simulated interruption between page 1 (50 rows) and page 2 (1 row).
- Replayed the same operation ID/payload and received the same revision with no duplicate record or receipt.
- Submitted competing edits from two logical clients: the accepted revision won; the stale edit returned a conflict without a receipt. A separate accepted update appeared in the change feed.
- Submitted a queued offline-style operation after reconnection and observed it in the change feed; an explicit delete produced a tombstone event.
- Aggregate final state was 52 live rows, 1 tombstone, 56 operation receipts, and no duplicate keys for the successful synthetic identity.

This Dev matrix tests the backend protocol with a generated synthetic identity; it is not a real Clerk token, physical network outage, or physical app transport test. Offline queue durability and download behavior are additionally covered by local sync-engine/restore tests. Synthetic QA rows remain on Development as test data.

## Verification performed

| Check | Result |
| --- | --- |
| `npx vitest run` | 106 test files; 1,109 passed, 1 skipped, 0 failed |
| `npx tsc --noEmit` in `C:\Fit` | Passed |
| `npx expo lint` in `C:\Fit` | Passed |
| `git diff --check` in `C:\Fit` | Passed; Git emitted only line-ending conversion notices. |
| PowerShell parser for Dev/export/count scripts | Passed |
| `npx expo-doctor` | 19/20. The remaining package-version check reports 12 Expo/RN packages out of date. Versions were left unchanged under the no-dependency-change constraint. |
| `C:\fit-legal` lint on changed privacy/terms/legal-document files | Passed |
| `C:\fit-legal` `npx tsc --noEmit` | Passed |
| `git diff --check` in both workspaces | Passed; Git emitted only line-ending conversion notices. |

No build was generated. Automated tests do not substitute for physical device or store review.

## Privacy, legal, and store declarations

The privacy and terms pages are prepared in the local legal-site workspace but have not been published. The app now asks separately for account-data authorization; current backend authorization is required before onboarding/sync can proceed. Advertising choices remain separate. The public policy currently directs authorization withdrawal requests to `privacy@cubyfit.app`; there is no in-app withdrawal control or revocation mutation in this implementation.

Recommended product-compatible next step: add one account-level **Stop account synchronization** control in Data & Privacy, separate from advertising and account deletion. It should stop new server reads/writes, preserve local data and pending operations, and clearly state whether the existing cloud copy is retained or deleted. The user should not need support email to withdraw. Counsel must decide the lawful basis, whether sync is truly necessary to the account service, and what cloud-retention/deletion consequences are legally appropriate. Do not interpret this as a legal conclusion. Current CNDP guidance describes prior treatment notification/authorization and a separate transfer-abroad process; qualified counsel should verify the applicable filings, provider destinations, and safeguards before processing Moroccan users' data abroad. See [CNDP processing/transfer guidance](https://www.cndp.ma/notifier-un-traitement/) and [Morocco Law 09-08](https://www.cndp.ma/wp-content/uploads/2023/11/Loi-09-08-Fr.pdf).

This is a legal-release blocker. Fitness and nutrition records can qualify as health data depending on their content and applicable law. If GDPR applies, Articles 7 and 9 require particular review of the lawful basis, separable consent, freely given consent, special-category processing, and withdrawal being as easy as giving consent. Making service use conditional on consent can be problematic if that processing is not necessary to provide the service. The current email-only withdrawal route is not equivalent in ease to the in-app authorization prompt. Counsel should assess the appropriate legal basis, user choice and consequences, Morocco CNDP processing/transfer requirements, and international data transfers before release. This report records a review issue, not a legal conclusion. See [GDPR Articles 7 and 9](https://eur-lex.europa.eu/eli/reg/2016/679/oj/eng/) and [EDPB Guidelines 05/2020 on consent](https://www.edpb.europa.eu/our-work-tools/our-documents/guidelines/guidelines-052020-consent-under-regulation-2016679_en).

The supplied Play Data Safety export and existing Cubyfit declaration artifacts were reviewed but not edited or filed. Recheck the Play and App Store disclosures against the final shipped behavior, including:

- Health and Fitness data that now synchronizes automatically after account-data authorization; the older declaration treated some health/fitness answers as optional based on the former backup toggle. Confirm collection and required/optional status from the actual consent and feature behavior.
- Profile name, account/user identifiers, fitness/workout/habit/nutrition records, and any free-form user content that may contain sensitive information.
- Purpose (account functionality and cross-device restore), account linkage, retention/deletion, encryption in transit/at rest, service-provider processing, and whether any SDK uses data for its own purposes.
- Apple privacy data types, including Health & Fitness and data linked to the user's account. Google Play's form distinguishes collected data from sharing with third parties and asks whether collection is optional or required; verify current answers in both consoles.

Primary references: [Google Play Data Safety guidance](https://support.google.com/googleplay/android-developer/answer/10787469?hl=en-en) and [Apple App Privacy Details](https://developer.apple.com/app-store/app-privacy-details/). The full app-store-compliance scanner could not be run because the installed skill's referenced checklist and runner files were unavailable. Store-console answers were not changed.

## Physical-device verification

The original Redmi attempt confirmed the deliberate hold, not an ordinary sync failure. The owner then authorized discarding the obsolete Development test data. The export attempt did not locate the old SQLite file, and no further export or historical merge is required for this account. The one-time Development clean start and stale-client generation gate are now active. The next physical evidence must come from new Redmi records created after its automatic local reset and one-time onboarding; the iPhone remains untested.

## Rollback and data-preservation strategy

- Preserve ordinary accounts' SQLite databases, outboxes, operation IDs, cursors, conflict records, server revisions, receipts, profile reservations, and cloud rows. The owner-authorized obsolete Development test dataset is the sole clean-start exception.
- The target account's hold is removed; its generation marker now rejects obsolete clients. Do not remove the marker to bypass this protection.
- No production backend or app code was deployed, so there is no production rollback to perform.
- A reversible deployment-wide pause is implemented as `CUBYFIT_SYNC_PAUSE_ALL=1`. It defers readiness, profile reservations, and writes without creating sync state/receipts or altering client queues. Automated tests verify the behavior. It was not activated on Development during this validation.
- Mixed-version tests reject old writes without the expected-subject protocol, reject stale profile overwrites, and prevent a stale write from resurrecting a tombstone. Account-switch and deletion tests remain in the suite. A JavaScript rollback to an older sync client is not safe: it will be rejected and may strand pending changes. Keep the additive server schema and receipts; pause sync and ship a compatible forward fix.

## Files changed and purpose

### Sync implementation

- `convex/schema.ts`, `convex/sync.ts`, `convex/eligibility.ts`, `convex/accountDeletion.ts`: canonical profile reservation, authorization/version gates, sync readiness and writes, and deletion cleanup.
- `convex/schema.ts`, `convex/sync.ts`, `convex/accountDeletion.ts`: one-owner clean generation, stale-client rejection, and generation cleanup during secure account deletion.
- `shared/legalVersions.ts`: current Terms and Privacy version constants.
- `src/data/schema.ts`, `src/data/syncLocal.ts`, `src/data/syncSchema.ts`, `src/data/syncDeletionIntent.ts`, `src/data/db.ts`: migration, durable queue behavior, baseline metadata, legacy choice/deletion handling, and local deletion safety.
- `src/services/syncEngine.ts`, `src/state/sync.tsx`: authenticated lifecycle, pull-before-push baseline, automatic trigger, and truthful completion state.
- `src/data/db.ts`, `src/app/_layout.tsx`, `src/app/onboarding.tsx`, `src/core/accessGate.ts`, `src/app/index.tsx`: one-time Development local clean start before provider mount, generation-bound onboarding/writes, and established-account offline routing.
- `index.js`, `src/dev/SQLiteExportOnly.tsx`, `src/dev/sqliteExportTarget.ts`, `scripts/start-sqlite-export.ps1`: opt-in Expo Go export-only runtime with a strict existing-file/account-name guard; normal app entry is unchanged unless the local task-specific environment flag is set.
- `scripts/validate-dev-sync-matrix.ps1`, `scripts/check-dev-sync-counts.ps1`: disposable synthetic Dev protocol matrix and read-only aggregate checker for an owner-selected Clerk Development subject.
- `src/app/_layout.tsx`, `src/app/index.tsx`, `src/app/onboarding.tsx`, `src/app/legal-agreements.tsx`, `src/app/cloud-sync.tsx`, `src/app/account.tsx`, `src/ui/LegalAgreements.tsx`, `src/ui/ProfileSheets.tsx`, `src/core/i18n.ts`: bootstrap/restore navigation, separate authorization UI, status screen, account copy, and localization.
- Sync-related tests under `tests/`, including `tests/automatic-sync-migration.test.ts`, `tests/sync-engine.test.ts`, `tests/sync-restore.test.ts`, and `tests/sync.test.ts`: migration, restore ordering, authorization, and isolation coverage.
- `tests/sqlite-export-target.test.ts` and the all-kind restore case in `tests/sync-restore.test.ts`: exact existing-account filename guard, refusal of a missing database file, and restore/no-outbox/idempotency across all 22 kinds.

### Legal site

- `C:\fit-legal\src\app\privacy\page.tsx`, `C:\fit-legal\src\app\terms\page.tsx`, and `C:\fit-legal\src\components\LegalDocument.tsx`: prepared disclosure updates and local last-updated date. These pages were not published.

The workspaces contained unrelated uncommitted changes before/during this task. Those changes were left intact; this report does not attribute unrelated home, workout, or overall-progress changes to the sync implementation.

## Remaining release gates

1. Restart normal Metro and Expo Go on Redmi. Complete onboarding once after the automatic Development clean start, create a new habit and weight entry, and confirm pending returns to zero and backend record/receipt counts increase. Then check offline edits and automatic upload on foreground reconnect.
2. When iPhone is available, load the updated Development bundle before opening the original account. Its obsolete local generation will be cleared before ordinary providers mount; verify automatic restoration and reverse-direction edits. A cached old bundle is rejected by Convex before writes.
3. Resolve the current consent/withdrawal legal issues with qualified counsel and implement any required privacy-rights behavior. The prepared legal text was not published; its description of local versus cloud deletion remains technically accurate after removing the UI control.
4. Reassess and file accurate Apple and Google declarations; review console settings and current SDK/vendor behavior.
5. Validate native-only behavior with supported development/store builds, and align the 12-package Expo Doctor version drift in a separate maintenance change.

Until these gates are met, the implementation remains **NO-GO for release**.
