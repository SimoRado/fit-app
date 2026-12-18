# Cubyfit Privacy, Terms and Release Readiness

**Review date:** 18 December 2026  
**Status:** Owner and counsel review draft. **Do not publish yet.**  
**Scope:** Current app source and reports, local unpublished legal-site edits, public legal URLs, food catalog license files, and current official legal/store/provider sources. No production site, Vercel configuration, provider account, App Store Connect listing, reviewer account, subscription, or backend data was changed.

## Executive summary

The public Privacy Policy, Terms and Account Deletion pages still show 18 November 2026 content. The public Privacy Policy and Terms describe optional/manual backup even though the current app automatically synchronizes after a separate account-data authorization. The December 12 unpublished legal-site copy had already corrected much of this and was preserved as the starting point.

The local drafts now describe current synchronization, providers, advertising flags, deletion boundaries, subscription behavior and catalog licensing. They also state the known product and operational limitations instead of promising unavailable controls. The website design, branding, navigation style and existing routes were preserved. A food-data notice page and the exact source license files were added; the Nutrition screen now links to them.

**There are material publication blockers:** account-data authorization cannot currently be withdrawn while retaining the account; the proposed email deletion route does not start the backend deletion job; support replies are unverified; the controller/legal arrangement, lawful bases, Moroccan filings and international transfer safeguards are not confirmed; and the Vercel plan is inaccessible. The revised local pages are therefore review drafts, not ready-to-publish policies.

## 1. Outdated statements and corrections

| Finding | Correction in the local draft |
| --- | --- |
| Public policies are dated 18 November and still describe optional/manual cloud backup. | Privacy and Terms drafts explain local-first storage and automatic synchronization after separate account-data authorization. The public pages were not changed. |
| The December 12 Privacy draft said sync could be authorized “when accepting the updated terms and privacy notice.” | The draft now says acceptance of the Terms and acknowledgement of the Privacy Policy are separate from explicit account-data authorization. |
| The December 12 draft suggested deleting only this device’s local data and described email as a working deletion route. | No local-only account deletion feature is promised. The Account Deletion and Privacy drafts say an email does not currently start the authenticated backend deletion job. |
| The December 12 draft offered a seven-day acknowledgment target, though the support email’s outbound handling was unverified. | That unverified service target was removed. The drafts refer to applicable statutory response deadlines and flag the support workflow for verification. |
| The Terms referred generally to third-party materials without identifying the current nutrition data sources. | Terms now identify OpenNutrition, Open Food Facts, ODbL and the modified DbCL; a dedicated notice page serves the source notices and exact license files. |
| The local shared legal-page metadata said “Last updated: 12 December 2026.” | It now says 18 December 2026. |

## 2. Application behavior verified against source

### Account and records

- Clerk handles account identity, email, sign-in, verification, recovery and sessions. Google sign-in is available; Apple sign-in is subject to the current release configuration.
- The app checks the supplied birth date and requires an adult account (18+).
- User-entered information includes a sex-related profile setting when provided, height, weight, measurements, goals, training experience, habits, schedules and completions, workouts and routines, nutrition targets and food entries, reminders, preferences and favorites.
- Cubyfit generates estimates, summaries and progress views. Sync creates record identifiers, versions, operation receipts, retries and conflict state.
- Account-scoped SQLite stores records locally first. Guest records are separate. The fitness SQLite database is not independently encrypted with SQLCipher.
- Convex synchronization is automatic after an explicit account-data authorization is recorded. Offline changes wait locally for connectivity; another signed-in device can restore eligible synchronized records. No ordinary manual backup toggle is presented.

### Account-data authorization withdrawal

The signup and legal-agreement screens have a separate checkbox for account-data synchronization. The backend records `healthSyncAuthorizedAt`, and sync checks that authorization before running. Current source has no user-facing revoke/pause control and no backend mutation that records `authorized: false`; the authorization mutation only accepts `authorized: true`. The app continues synchronizing while the authorization remains recorded. Contacting the privacy email does not stop it.

This is a genuine product/privacy blocker. The Privacy draft explicitly describes the limitation and does not claim that an email request disables sync. Before publication and launch, decide whether to implement a supported withdrawal/pause flow, how already synchronized cloud records are handled, and how to preserve pending local edits. Withdrawal must not silently require irreversible account deletion where a less extensive option is legally required.

### Account deletion and retention

- In-app account deletion exists under **Account → Data & Privacy → Delete Account**. The flow uses recent identity verification and a typed confirmation.
- A submitted deletion blocks private cloud operations and starts deletion of supported owner records. The backend requests deletion of the matching RevenueCat customer and Clerk identity. Recoverable provider failures receive up to five automatic attempts; unresolved failures require operator help.
- After confirmed completion reaches a device, that device’s account SQLite database is removed. Offline devices cannot be erased remotely; guest data and the shared food catalog are separate.
- The completed job and raw receipt are retained for about 30 days after completion; receipt-hash evidence for 180 days from completion; and an ownerless receipt-hash ledger indefinitely to prevent reuse. Unfinished jobs remain while they are resolved. Provider backups, store billing, diagnostics, advertising/consent events and some Cloudflare records sit outside this deletion job.
- Deleting a Cubyfit account does not cancel an Apple or Google subscription.
- The website’s email alternative has not been verified as a supported out-of-app deletion flow. Sending an email cannot currently start the authenticated deletion job. The local draft now says so plainly. Define and test an out-of-app process or remove the alternative claim before publication.

### Providers and advertising

- RevenueCat associates subscription/customer information with the Cubyfit account identifier; Apple or Google processes store checkout. Cubyfit does not receive payment-card details entered at store checkout.
- AdMob/UMP can process advertising identifiers, network information, consent signals and ad events. Source review found no code passing profile, body, workout or nutrition records as AdMob targeting values.
- The current `testflight` and `production` profiles have live ads disabled. TestFlight selects Google test inventory. Eligible Free users may receive live ads only if a later released configuration enables them; Pro is designed to suppress ads.
- UMP provides applicable consent messages and privacy choices. The Account → Data & Privacy control appears when Google requires it and the native service is available. On iOS, the configured UMP flow may request ATT permission where the AdMob message/configuration calls for the advertising identifier. This is separate from account-data authorization.
- Sentry is configured with `sendDefaultPii: false`, `tracesSampleRate: 0` and transaction filtering. Error/diagnostic context can still be sent.
- Cloudflare supports inbound email routing and the protected catalog-update path. Ordinary food search uses the local catalog; it does not send food entries or nutrition history to the gateway.
- Vercel hosts the legal site. The local site source shows no separate analytics, advertising, account or form integration.

Provider privacy links in the draft were checked against official pages: [Clerk](https://clerk.com/legal/privacy), [Convex](https://www.convex.dev/legal/privacy), [RevenueCat](https://www.revenuecat.com/privacy-policy), [Apple](https://www.apple.com/legal/privacy/), [Google](https://policies.google.com/privacy), [Sentry](https://sentry.io/privacy/), [Cloudflare](https://www.cloudflare.com/privacypolicy/) and [Vercel](https://vercel.com/legal/privacy-notice). The active account’s contracts, subprocessors, regions and retention settings were not accessible for verification.

## 3. Suggested App Store Connect privacy-answer matrix

Apple requires disclosure of data collected by the app and integrated third-party SDKs, including data used only for app functionality. This is a **proposed source-based checklist**, not a completed App Store Connect submission. Confirm each row against the release build, SDK documentation and active provider dashboards before submitting.

| Apple data type | Suggested answer and purpose | Linked to user? | Tracking? | Manual confirmation needed |
| --- | --- | --- | --- | --- |
| Contact Info — Email Address; Name | Disclose. Account creation, sign-in, recovery and support. | Yes for Clerk account information. | No indication from app source. | Confirm Clerk sign-in fields and whether support mail is collected through any app SDK. |
| Other Data Types — birth date/age eligibility | Disclose if the date of birth is transmitted to/retained by the app backend, as current eligibility code does. App functionality and age eligibility. | Yes. | No indication. | Confirm data flow for each store build and legal basis. |
| Health & Fitness — Fitness and possibly Health | Disclose. User-entered body measurements, weight, workouts, nutrition records, goals and derived fitness/progress data support app functionality. Do not use these records for advertising. | Yes; synchronized records are account-owned. | No use for ad targeting found in source. | Confirm exact Apple category mapping with App Store Connect and legal counsel. |
| Identifiers — User ID | Disclose. Clerk/Convex account identity and RevenueCat app user ID support accounts, synchronization and entitlements. | Yes. | No indication for these identifiers, subject to SDK review. | Confirm RevenueCat and Clerk SDK transmission/retention. |
| Identifiers — Device ID | Likely disclose for AdMob/device advertising identifiers and any persistent SDK identifiers. | Device/account linkage depends on SDK and consent configuration. | **Do not answer yes/no until verified.** ATT purpose text exists and live ad requests are currently disabled, but provider settings and future live-ad behavior determine tracking. | Check iOS AdMob Privacy & Messaging, IDFA access, vendor list, ATT state and the release binary. |
| Purchases — Purchase History | Disclose subscription products, transaction/customer and entitlement information handled by RevenueCat for subscription management. | Likely yes through the Cubyfit user ID. | No indication. | Confirm exact RevenueCat customer fields and Apple/Google treatment. |
| Usage Data — Advertising Data | Disclose when AdMob requests/serves ads and records impressions or interaction events. Purpose: third-party advertising and measurement as applicable. | Provider-specific; confirm. | Configuration-dependent; confirm before answering. | Verify UMP, AdMob, ATT and vendor settings. |
| Usage Data — Product Interaction | Include if the final SDK configuration sends app launches, taps, navigation or other app-interaction events beyond ad interactions. | Confirm. | Confirm. | Inspect Sentry integrations/breadcrumbs and any enabled analytics in the final binary/dashboard. |
| Diagnostics — Crash Data, Performance Data, Other Diagnostic Data | Disclose diagnostic/error context sent to Sentry. Purpose: app functionality, stability and security. | No direct Sentry user assignment was found, but device/event correlation is possible. | No indication. | Confirm actual event fields and Sentry options from a release build/dashboard. |
| Location — Coarse Location | Do not declare precise location based on current app source. Declare coarse location only if an SDK uses IP-derived location as collected app data. | Confirm. | Confirm. | Review AdMob/Sentry/provider behavior and Apple’s IP-address guidance. |
| User Content — Customer Support | Include support data if the app or a vendor collects user messages as part of the app experience. | Depends on support channel. | No indication. | Confirm whether support happens only through external email or is collected in-app. |
| Financial Info — Payment Info | Do not disclose card/bank details based on current flow; store checkout collects those details outside Cubyfit and the app does not receive them. | N/A. | N/A. | Confirm against actual store integration. |

No source evidence was found that Cubyfit requests precise location, phone contacts, photos, HealthKit/Apple Health records, or medical-device data. Do not mark those categories collected unless the release build or SDK inventory shows otherwise. Apple’s definition of “tracking” is linking app data to third-party data for targeted advertising/measurement or sharing it with a data broker; the ATT and AdMob dashboard setup must be checked before selecting the answer.

## 4. Food catalog attribution and licenses

- Catalog manifest `v4` identifies OpenNutrition as its source and `ODbL-1.0 / modified DbCL-1.0` as its licenses. The source notice says portions include data © Open Food Facts contributors. No USDA source is identified in the current catalog manifest or notice, so no USDA attribution was added.
- The Nutrition dashboard already displayed linked OpenNutrition and Open Food Facts credits. The app also showed a source credit for a selected catalog item, but the initial FoodSheet search/recent list did not expose the full attribution or license notice. The source credit and license link now appear in that search sheet and selected catalog detail, and the dashboard links to the new Food Data Notices page.
- The legal site serves the exact `LICENSE-ODbL.txt`, modified `LICENSE-DbCL.txt` and `OPENNUTRITION_NOTICE.md` copies from the app repository. The Terms name the source and licenses. The live site remains unchanged until a separate authorized publication.
- The App Store and Google Play listing descriptions still need the required OpenNutrition and Open Food Facts attribution before distribution. Verify the release binary exposes the notices and that catalog package/source offers preserve the license texts; the current source files alone do not prove end-user access.
- The food records and nutrient values are not owned by Cubyfit. Terms describe them as reference information and warn about accuracy limits.

## 5. Morocco and international privacy review

This review identifies questions for Moroccan and EU/EEA counsel; it is not a legal determination or compliance certificate.

- **Morocco:** CNDP’s Law 09-08 materials describe prior declaration/authorization requirements for personal-data processing and a separate foreign-transfer request. The CNDP transfer page says transfer authorization is considered after the underlying processing has an approved declaration or authorization. Confirm the controller, applicable filing/authorization, sensitive-data status, recipients and transfer paperwork with CNDP-qualified counsel. No filing receipt or approval was available in the reviewed project files.
- **EU/EEA:** GDPR territorial scope depends on EU establishment or offering services to people in the EU/monitoring their behavior; worldwide availability by itself does not settle the question. If it applies, counsel must map an Article 6 basis for each purpose and an Article 9 condition for any health data, confirm Article 13 notice details and rights, and determine whether an EU representative is required under Article 27.
- Where processing relies on consent, GDPR Article 7 requires withdrawal at any time and as easy as giving consent. The current app has no working account-data withdrawal route, so the legal and product gap is unresolved.
- Morocco is not included in the European Commission’s current list of adequacy decisions. If GDPR applies and data are transferred, counsel must confirm an applicable Chapter V mechanism and the actual destination countries. Provider region/subprocessor settings were not verified.
- Confirm controller identity/contact details and whether the three named operators are joint controllers or whether a registered entity must operate the service. Do not add a company name, street address, EU representative or legal basis until verified.

Official sources reviewed: [Morocco Law 09-08 (CNDP)](https://www.cndp.ma/wp-content/uploads/2023/11/Loi-09-08-Fr.pdf), [CNDP processing and foreign-transfer guidance](https://www.cndp.ma/notifier-un-traitement/), [EU GDPR](https://eur-lex.europa.eu/eli/reg/2016/679/oj/eng/), [European Commission adequacy decisions](https://commission.europa.eu/law/law-topic/data-protection/international-dimension-data-protection/adequacy-decisions_en).

## 6. Apple review and subscription consistency

- Apple requires a privacy-policy link in App Store Connect and an accessible in-app link, clear collection/use/provider/retention/deletion disclosures, in-app account deletion, health-data restrictions and clear auto-renewable subscription terms. The app currently links the Privacy Policy and Terms from Account → Data & Privacy; account deletion is available in-app.
- The revised Terms say monthly and annual auto-renewing plans may be offered, store checkout controls storefront prices and renewal information, cancellation is through the store, Restore Purchases exists, refunds follow store rules and mandatory law, and account deletion does not cancel billing. No worldwide prices were hardcoded.
- Verify final store product names, benefits, durations, regional prices, renewal/cancellation disclosures and privacy answers in App Store Connect. The store account and metadata were not accessible. The app-level/legal copy cannot prove the store listing or purchase screen is accurate.
- Reference: [Apple App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/), [Apple account deletion guidance](https://developer.apple.com/help/app-review/guideline-reference/5-1-1-account-deletion/), [Apple App Privacy Details](https://developer.apple.com/app-store/app-privacy-details/), [Google Play subscription policy](https://support.google.com/googleplay/android-developer/answer/9900533?hl=en).

## 7. Legal versioning and reviewer impact

`C:\Fit\shared\legalVersions.ts` currently sets both `TERMS_VERSION` and `PRIVACY_VERSION` to `2026-12-12`. The backend requires those exact versions. A changed version causes accounts with old server versions to enter the legal-agreement flow; that screen requires a Terms checkbox and a separate account-data authorization checkbox. The reviewer account was not inspected or changed.

The re-accept path also preserves an existing `healthSyncAuthorizedAt` timestamp rather than storing a fresh authorization timestamp/version. Do not bump app versions just because the local draft date changed. Before publishing, counsel/product should classify which changes are material, decide whether notice or renewed acceptance is required, and update the version logic only when appropriate. If renewed consent is necessary, record the new authorization properly and avoid forcing unrelated accounts or the reviewer through an unnecessary onboarding gate. No app legal-version constants were changed in this task.

## 8. Hosting status

The Vercel plan could not be verified. The legal-site directory has no `.vercel/project.json`; `vercel whoami` failed because the available CLI token is invalid. No dashboard plan or billing page was accessible, and no plan or DNS setting was changed.

Vercel’s [Hobby terms](https://vercel.com/legal/terms) limit Hobby use to personal/non-commercial use. Its [fair-use guidelines](https://vercel.com/docs/limits/fair-use-guidelines#commercial-usage) say commercial usage requires Pro or Enterprise. Since Cubyfit offers a paid Pro subscription, confirm the actual Vercel plan with the site owner; if the site is on Hobby for this commercial service, move it to an eligible plan before launch. No purchase was made.

## 9. Files changed

- `C:\fit-legal\src\app\privacy\page.tsx` — updated Privacy draft and explicit unresolved withdrawal, identity, basis and transfer disclosures.
- `C:\fit-legal\src\app\terms\page.tsx` — updated Terms draft for adult eligibility, health disclaimers, subscriptions, store billing, cancellation, restore, refunds, deletion and food-data licensing.
- `C:\fit-legal\src\app\delete-account\page.tsx` — removed unsupported seven-day target and clarified that email does not currently start deletion.
- `C:\fit-legal\src\app\food-data-notices\page.tsx` — new source attribution and license page.
- `C:\fit-legal\src\components\LegalDocument.tsx` — updated local review date and added the Food Data Notices cross-link; design and layout remain intact.
- `C:\fit-legal\public\food-data-licenses\LICENSE-ODbL.txt`, `LICENSE-DbCL.txt`, `OPENNUTRITION_NOTICE.md` — copies of the exact catalog notice/license texts.
- `C:\Fit\src\app\(tabs)\nutrition.tsx` and `C:\Fit\src\ui\NutritionSheets.tsx` — added links from the Nutrition dashboard and catalog search/detail views to the license-notice page, and made the source credit visible in the search sheet.
- `C:\Fit\CUBYFIT_LEGAL_READINESS_REPORT.md` — this report.

Existing uncommitted work in both repositories was preserved. No changes were made to provider credentials, RevenueCat configuration, the reviewer account, subscription products, backend data or production site.

## 10. Local verification

- `npm run lint` in `C:\fit-legal` — passed.
- `npx tsc --noEmit` in `C:\fit-legal` — passed.
- `npm run build` in `C:\fit-legal` — passed on Next.js 16.4.6. The build generated the static `/food-data-notices` route and existing legal routes.
- `node --test tests/security-headers.test.mjs` in `C:\fit-legal` — passed (1 test; expected security headers present on website routes).
- Ran the production server locally and requested `/privacy`, `/terms`, `/delete-account`, `/food-data-notices`, and all three `/food-data-licenses/*` files — all returned HTTP 200. The policy routes contain the 18 December 2026 date; the Privacy page contains the withdrawal limitation; the Terms and notice page contain source/license content.
- Compared SHA-256 hashes of the three website license/notice files with the app catalog originals — all matched.
- `npx expo lint` in `C:\Fit` — passed.
- `npx tsc --noEmit` in `C:\Fit` — passed.
- The public pages were checked before editing and still returned HTTP 200 with the older 18 November date. No production site deploy or publication was performed.

The legal-site repository has no npm test script; its existing security-header test was run directly. Local route, content, static-file, lint, type and production-build checks were used. No TestFlight build was started.

## 11. Publication checklist

- [ ] Resolve and implement an account-data authorization withdrawal/pause path; define what happens to already-synchronized cloud records and queued local changes.
- [ ] Implement and test a verified out-of-app deletion procedure, or remove the unsupported email-deletion alternative from the published page. Confirm people can receive replies from the privacy/support addresses.
- [ ] Confirm the legal controller/operator identity, legal arrangement, contact address and any required registered entity.
- [ ] Obtain Moroccan counsel/CNDP advice on Law 09-08 notification/authorization, health-related data and foreign transfers; record any required approvals.
- [ ] Confirm GDPR/EEA scope, lawful bases, special-category condition, rights process, Article 27 representative requirement and Chapter V transfer mechanism where applicable.
- [ ] Collect provider DPAs/subprocessor lists, account region settings, retention settings and transfer safeguards for Clerk, Convex, RevenueCat, Apple/Google, AdMob/UMP, Sentry, Cloudflare and Vercel.
- [ ] Complete App Store Connect and Google Play privacy answers from final SDK behavior; check AdMob UMP/ATT, identifiers and any tracking. Add catalog credits to both store listings.
- [ ] Confirm the Vercel plan and use Pro/Enterprise if commercial use is covered by the Hobby restriction.
- [ ] Decide whether revised policy content requires new app document versions or a notice-only update; do not trigger unnecessary reviewer/account re-acceptance.
- [ ] Review the local drafts with the owner and qualified counsel, then publish the approved site separately and verify all production links and email handling.
- [ ] Before TestFlight, complete physical-device checks for the final privacy/consent screens and subscription disclosures. No TestFlight build was started in this task.

## Key App Store references

- [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/)
- [Account deletion guidance](https://developer.apple.com/help/app-review/guideline-reference/5-1-1-account-deletion/)
- [App Privacy Details](https://developer.apple.com/app-store/app-privacy-details/)
- [Health and fitness app guidance](https://developer.apple.com/health-fitness/)
- [Google Play subscription policy](https://support.google.com/googleplay/android-developer/answer/9900533?hl=en)

## 12. Functional privacy follow-up — 18 December 2026

This addendum supersedes the earlier account-data-authorization and external-deletion findings above where they describe the implementation. The report remains an unpublished owner/counsel review draft. `TERMS_VERSION` and `PRIVACY_VERSION` remain `2026-12-12`; no legal version constant was changed.

### Implemented account-data authorization withdrawal

- `eligibility.withdrawHealthSync` derives the owner from the authenticated server identity, records the withdrawn state and server timestamp, and is idempotent. It does not touch profile data, authentication or Pro entitlements.
- `convex.sync.requireSyncAuthorization` now rejects every upload and fitness-data read endpoint when authorization is withdrawn, including older queued or replayed operations. Existing records are retained.
- The app’s **Account → Data & Privacy** screen offers **Withdraw data synchronization authorization** with a consequence confirmation. It blocks the active device sync cycle immediately and stores a withdrawal marker in that account’s own SQLite database. When offline, it sends the request before any queued fitness operation after connection returns. The interface distinguishes local pending from server-confirmed account-wide withdrawal; other devices may still sync until the backend receives and confirms an offline request.
- Sync triggers continue to capture edits locally while the sync engine is blocked. This preserves changes made during withdrawal without uploading them. Pending queue entries and deletion intents are not cleared.
- A separate **Reauthorize automatic synchronization** flow requires current Terms/Privacy confirmation and a fresh, explicit data authorization. The backend records a new `healthSyncAuthorizedAt`; it does not reuse the previous timestamp. After confirmation, the existing automatic sync cycle resumes.
- This task adds only optional fields to `eligibility` (`healthSyncAuthorizationState`, `healthSyncWithdrawnAt`); existing documents remain valid and legacy authorized accounts continue to work. No data backfill, index change, legacy-table deletion or physical record deletion is required.

**Unresolved retention decision:** withdrawal prevents further authorized synchronization; it does not erase cloud records already stored. The period and method for retaining or erasing those records after withdrawal need a separate owner and legal decision. Neither the UI nor the revised Privacy draft promises indefinite retention.

### External account-deletion request status

The live [Account Deletion page](https://cubyfit.app/delete-account) remains the old public version. It requests an account email and promises a seven-calendar-day acknowledgment without describing a verified operator workflow. It was not published or modified during this task. The unpublished local draft now provides a clear `deletion@cubyfit.app` request option, says receipt of email does not start deletion, prohibits sharing passwords/codes/tokens/receipts/fitness data by email, describes account ownership verification and the existing durable workflow as required operator steps, and keeps store-subscription cancellation separate.

The external process is **not yet a verified working deletion channel**. DNS confirms Cloudflare Email Routing MX hosts and an SPF record, but DNS does not prove that aliases reach a monitored operator mailbox or that the operator can reply. The earlier owner report says inbound forwarding was tested; this environment has no mailbox/email sender access, so no fresh receive/reply test was possible. The existing durable deletion job requires an authenticated user session; there is no tested restricted operator path for a requester who cannot sign in. Exact configuration steps are in [ACCOUNT_DELETION_SUPPORT_SETUP.md](C:/Fit/ACCOUNT_DELETION_SUPPORT_SETUP.md). The in-app authenticated deletion flow exists in source but still needs release-like provider round-trip verification. Do not present the email route as complete deletion service.

### Food-data listing attribution

The exact DbCL requirement is clear and visible attribution to **OpenNutrition** linked to `https://www.opennutrition.app` wherever catalog contents are displayed, including app store listings. The source notice also attributes portions to **(c) Open Food Facts contributors**, linked to `https://world.openfoodfacts.org`. Ready-to-paste Apple and Google Play text is in [CUBYFIT_FOOD_DATA_STORE_ATTRIBUTION.md](C:/Fit/CUBYFIT_FOOD_DATA_STORE_ATTRIBUTION.md). The underlying notices and licenses were preserved unchanged.

### Current verification and deployment diff

- Main repository: `npm test` passed **1,213 tests** (1 skipped); `npm run lint` passed; `npx tsc --noEmit` passed.
- Legal repository: `npm run lint`, `npx tsc --noEmit` and `npm run build` passed. The build produced `/delete-account`, `/privacy`, `/terms` and `/food-data-notices` locally.
- No email delivery/reply test was possible. No multi-device physical-device or real offline network test was run; automated tests cover two sessions for one account, durable offline marker/retry ordering, stale-operation rejection, preserved records and fresh reauthorization.
- At the time this readiness review was drafted, Production had not been deployed. The subsequent explicit owner authorization and completed deployment are recorded below. The legal website remains unpublished and no TestFlight build was started.
- The backend deployment diff was additive in `convex/schema.ts`, `convex/eligibility.ts` and `convex/sync.ts`. The Production preflight and deployment outcome are recorded below.

### Files changed in this follow-up

- App: `convex/schema.ts`, `convex/eligibility.ts`, `convex/sync.ts`, `src/data/syncLocal.ts`, `src/state/sync.tsx`, new `src/services/pendingSyncWithdrawal.ts`, `src/app/cloud-sync.tsx`, new `src/app/reauthorize-sync.tsx`, `src/app/_layout.tsx`, `src/app/index.tsx`, `src/app/legal-agreements.tsx`, `tests/convex-auth.test.ts`, `tests/sync.test.ts`, new `tests/pending-sync-withdrawal.test.ts`, `tests/device-route-audit.test.ts`.
- Legal drafts: `C:\fit-legal\src\app\privacy\page.tsx`, `C:\fit-legal\src\app\terms\page.tsx`, `C:\fit-legal\src\app\delete-account\page.tsx`.
- Reference: `ACCOUNT_DELETION_SUPPORT_SETUP.md`, `CUBYFIT_FOOD_DATA_STORE_ATTRIBUTION.md`.

### Production deployment follow-up — 2026-12-18

- Development target verified as `greedy-scorpion-117`. Deployed the reviewed functions and optional schema fields there before the Production preflight. The Development deployment added 30 legacy indexes already present in the source schema and removed none; this aligned the lagging Development schema. A temporary, owner-restricted synthetic smoke fixture was removed, its rows were verified absent, and the temporary function was removed from Development. The final Development function set matches Production at 46 functions.
- Live Development smoke used a synthetic identity only. Authorized account sync completed profile and weight uploads, then snapshot and change reads at watermark 2. Withdrawal immediately changed the account view to `withdrawn`; sync readiness, snapshot reads and a queued replay were rejected by the backend. Reauthorization recorded a later timestamp; replaying the old operation remained idempotent and a new edit synchronized at revision 2. Existing automated tests cover two sessions for one owner, offline withdrawal queue ordering, stale operations and reauthorization. This was not a physical-device or real network-disconnection test.
- Production dry run explicitly targeted `different-cat-438` and passed typecheck/schema validation. The expected eligibility shape is additive: `healthSyncAuthorizationState` and `healthSyncWithdrawnAt` are optional; the existing `healthSyncAuthorizedAt` field remains optional. The only function changes were the eligibility status/accept/reauthorization/withdrawal behavior and the server-side authorization guard used by sync endpoints. The dry-run schema diff showed no added or removed indexes, no auth configuration diff, and no other schema changes. It reported only the Convex Node.js action-server runtime version update already noted in the Phase 1 deployment review.
- Production deployment to `different-cat-438` succeeded. Post-deploy function metadata lists all required eligibility and synchronization endpoints; total function count is 46. `health:ping` returns `{ "ok": true }`, and unauthenticated withdrawal and sync calls are rejected as expected.
- Final verification passed: the focused Convex authorization/sync/offline-withdrawal suites passed 30 tests; `npx expo lint` and `npx tsc --noEmit` both exited successfully.
- All 25 audited Production table counts match the pre-deployment snapshot: `eligibility` 2, `ageRejections` 1, and the other audited tables 0. Both prior eligibility documents remain. Neither has been backfilled with the new optional withdrawal fields. No Production account, reviewer credential, Pro entitlement, cloud record, subscription configuration, legal version constant, or legacy table was changed by this deployment.
- Backend deployment readiness is confirmed. The separate owner/legal cloud-record retention decision remains open. The external deletion email path still needs mailbox receipt/reply and monitored-operator verification from `ACCOUNT_DELETION_SUPPORT_SETUP.md`. The legal site remains unpublished; no TestFlight build was started.
