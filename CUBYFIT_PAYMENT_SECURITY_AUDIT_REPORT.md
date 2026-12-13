# Cubyfit payment security and subscription audit

Date: 13 December 2026. Scope: source and automated tests in `C:\Fit`; no live purchase, provider dashboard change, production deployment, or physical-device billing test was performed.

## Recommendation

**CONDITIONAL GO for continued sandbox testing; NO-GO for production payments until the release blockers below are verified.** The code now prevents overlapping native purchase and restore calls from this JS runtime, and uses account-bound verified RevenueCat CustomerInfo for local Pro access. Store configuration, receipt transfer policy and native billing behavior remain unverified. A modified client can bypass local-only premium features; no current Convex operation is identified as a dedicated Pro-only backend resource.

## Architecture and source of truth

| Area | Existing implementation and audit result |
| --- | --- |
| Paywall | `src/app/paywall.tsx` opens `src/ui/Paywall.tsx`; monthly and annual packages come from the current RevenueCat offering. Store-provided localized prices drive cards and disclosures. Restore and Manage Subscription remain available. |
| Identity | `src/state/subscriptions.tsx` configures RevenueCat with the stable Clerk `userId`, serializes identity changes, and rejects an SDK App User ID mismatch. It clears visible CustomerInfo when Clerk changes. Email is not the identifier. |
| Entitlement | `src/services/subscriptionLogic.ts` checks only active `cubyfit_pro` with `VERIFIED` or `VERIFIED_ON_DEVICE` status. `SubscriptionProvider.isPremium` is the app's local source of truth. Purchase callback resolution alone does not grant Pro. RevenueCat manages caching, expiry, grace and offline entitlement behavior. |
| Premium features | UI and local SQLite write checks read `useSubscription().isPremium`; see inventory below. A user-modified app or SQLite file can bypass local feature restrictions. |
| Ads | `src/state/AdEligibilityBridge.tsx` derives eligibility from subscription state; `src/services/interstitialManager.ts` rechecks eligibility before presenting and releases preloaded ads when eligibility changes. Unknown state suppresses ads. |
| Backend | Convex `sync.ts` stores ordinary fitness data for both tiers; `security.ts` derives the owner from authenticated Clerk identity and blocks deletion jobs. No premium-only server endpoint, entitlement table or webhook exists. Client-provided Pro state is not used for backend authorization. |
| Deletion | `src/app/delete-account.tsx`, `src/data/deletionLifecycle.ts`, `convex/accountDeletion.ts` and `convex/accountDeletionActions.ts` implement account-bound, staged deletion including RevenueCat cleanup. Deletion does not cancel a store subscription. |
| Configuration | `src/services/subscriptionLogic.ts` checks public SDK key prefixes and rejects Test Store in release runtime. `app.config.js` validates production build keys and Clerk/Convex targets; `eas.json` has development, preview, TestFlight, production and internal smoke profiles. Private RevenueCat deletion credentials are backend environment variables, not Expo public variables. |

The sole entitlement decision used by the unmodified app is `hasPremium(CustomerInfo, 'cubyfit_pro')`. It is **client-side authorization for local features**, not server-side protection from a modified client. Convex's ordinary synchronization is authenticated and account isolated but intentionally remains available to Free users.

## Findings, fixes and evidence

| Severity | Finding and realistic impact | Fix and verification |
| --- | --- | --- |
| **High, fixed in code** | `SubscriptionProvider.purchase` and `restore` checked `busyRef` then awaited `assertIdentity` before taking the lock. Rapid taps or separate paywall instances could enter together and start two native calls. | `src/services/purchaseFlight.ts` now acquires one module-wide synchronous lock before the first await. Purchase and restore share it; identity transitions wait for it. `tests/purchase-flight.test.ts` covers 20 synchronous attempts, restore contention, release and identity waiting. Native billing still needs device testing. |
| **High, fixed in code** | A network failure after a store transaction could be presented as a simple failed purchase and invite a second charge. | `src/state/subscriptions.tsx` now reconciles with RevenueCat CustomerInfo once without retrying `purchasePackage`; unresolved native or confirmation responses become an explicit uncertain outcome. `src/services/paywallLogic.ts` gives English, French and Arabic guidance to check Restore before buying again. This cannot guarantee that an offline provider can be queried immediately. |
| **Medium, fixed in code** | Account deletion could be initiated from another screen during an in-flight native purchase. | `src/app/delete-account.tsx` blocks submission while purchase or restore is active and checks again after token/receipt awaits. Server-side deletion jobs still protect deleted accounts. A native callback arriving after deletion must be checked on physical devices. |
| **Low, fixed in code** | The paywall's cancellation text claimed no charge and restore errors appended a generic retry sentence. | Cancellation now uses the localized RevenueCat code message; restore displays its categorized message. Plan selection is frozen while processing and Restore is disabled during purchase. |
| **Unverified, production blocker** | RevenueCat's dashboard restore/transfer setting is unavailable in this workspace. Its default can transfer a purchase from account A to B on restore, contrary to strict account isolation. | Verify the exact project and sandbox override before launch. For mandatory login with strict one-account ownership, consider **Keep with original App User ID**; this can prevent recovery if the original Clerk account is lost and can complicate new purchases on the same Apple receipt. Establish a support recovery policy. Do not change this setting blindly. |
| **Unverified, production blocker** | Actual Android product IDs, base-plan IDs, offering attachment, Apple subscription group and store credentials cannot be established from source. | Verify in RevenueCat, Play Console and App Store Connect using the checklist. The app intentionally does not hardcode Android product IDs. Monthly $6.99 and annual $69.99 are requirements; actual localized storefront prices remain dashboard/store dependent. |
| **Informational** | No Pro-only backend resource exists. SQLite and UI can be altered by an attacker with control of the device or JS bundle; sync still accepts fitness records from both tiers as required. | Do not add a redundant entitlement table, private RevenueCat API lookup on every sync, or webhook now. Add server-owned verification when a genuinely Pro-only backend action or resource is introduced. |

### Premium feature inventory

| Feature | Entry and enforcement |
| --- | --- |
| Ad-free experience | `AdEligibilityBridge` → `adEligibility` → `interstitialManager`; verified Pro or unresolved state suppresses requests and presentation. |
| Habit count and expanded habit types | `HabitEditor`, `habits.tsx`, `featureLimits.ts`, and `data/db.ts` local write boundary use subscription `isPremium`. |
| Routine count | `routine-form.tsx` and `data/routineStore.ts` use subscription `isPremium` with local limit helper. |
| Extended calendar/history | Home, habits, workouts, nutrition, habit history and `HabitHistorySheet` call `calendarAccess` or subscription `isPremium`. |
| Extended weight and progress ranges | `weight.tsx`, `progress.tsx`, `proAccess.ts`, `progressAccess.ts` gate 90-day/all-history choices and fall back to Free ranges. |
| Motivation features | `motivation.tsx` consumes subscription `isPremium` for its Pro access decisions. |

Direct routes are still local UI. These gates deter accidental unlocks in the legitimate app; they cannot secure a modified binary. Expiration changes the entitlement decision without deleting personal records. Convex sync continues for both tiers.

## Lifecycle and failure handling

- Session initialization, foreground return, periodic active-session refresh, RevenueCat CustomerInfo listener, successful purchase and Restore all reconcile entitlement state. The SDK's cached verified CustomerInfo supports its documented offline behavior. No permanent local `isPro` flag is used. A fresh install offline cannot establish a new entitlement; device clock and long-offline edge cases need native tests.
- Pending Store transactions do not grant a new entitlement. Cancellation preserves an existing valid entitlement. The operation lock releases in `finally` after a terminal SDK response or reconcilable error; it is in-memory, so a crash does not leave the app locked after restart. RevenueCat remains the transaction system of record.
- Existing Pro users see management instead of a buy button. Store-managed plan changes are routed through the management UI. This avoids an independent in-app purchase attempt while entitled. Verify Apple plans share a subscription group and Google plans use the intended subscription/base-plan structure. Different store accounts or separate stores may still create overlapping charges outside this client's control.
- Account A's pending callback cannot assign Pro to B: the provider clears visibility on Clerk change, SDK identity switches wait for the purchase lock, and post-purchase reads assert the captured Clerk/RevenueCat identity. RevenueCat aliases and dashboard transfer behavior can still affect provider ownership and must be checked.
- Ads are reevaluated at presentation, including a preloaded interstitial. Consent remains independent from entitlement. No ad frequency or unit configuration was changed.

## Backend and webhook decision

No backend entitlement verification was added because this audit found no dedicated Pro-only Convex operation. The current backend's fitness synchronization must remain available to Free and Pro. A fabricated local Pro flag cannot authorize a distinct premium backend action because none exists; it can alter local UI and potentially sync client-created fitness data. If future Pro-only server actions are added, derive the RevenueCat App User ID from authenticated Clerk identity on the server, query the RevenueCat subscriber/entitlement API with a backend-only credential, enforce `cubyfit_pro`, use bounded cache refresh, and reject client claims. Separate sandbox and production credentials/projects.

No RevenueCat webhook was added. It would add an HTTP endpoint, secret, event deduplication and reconciliation state without an actual premium backend consumer. If needed later, authenticate RevenueCat's configured authorization header, cap payload size, isolate SANDBOX/PRODUCTION, durably accept before acknowledgement, deduplicate event IDs, reconcile current subscriber state rather than applying event order, serialize or version concurrent writes, handle transfers for both IDs and deleted accounts, and permit provider retries on transient failures. Never expose webhook secrets to Expo.

## Dashboard and release checks

1. **RevenueCat:** confirm the intended project per build profile; `cubyfit_pro` attached to both monthly and annual products on Apple and Google; current offering and package mapping; Test Store isolation; correct public SDK keys; receipt transfer/restore policy and sandbox override; any aliases or existing subscribers; no accidental server-to-server notification ownership conflict.
2. **Apple App Store Connect:** confirm `cubyfit_pro_monthly` and `cubyfit_pro_annual`, approved prices, active status, availability, both in the same subscription group, group level/crossgrade behavior, trial eligibility, app shared secret/store integration and sandbox testers.
3. **Google Play Console:** confirm the **actual** subscription product IDs and base-plan IDs, active offers, regions and prices, RevenueCat product mapping, service-account billing credentials, tester list and replacement behavior. Android IDs are **unverified**; do not assume iOS IDs.
4. **Builds:** run production-profile configuration preflight for each platform and inspect resolved EAS environment without printing values. Confirm Test Store key absent from production bundles, platform keys are scoped correctly, and private `REVENUECAT_SECRET_KEY`/project credentials exist only in Convex. Verify production smoke remains internal. No live settings were changed.
5. **Legal and management:** verify Terms and Privacy URLs resolve in all builds and the subscription management URL/action opens the correct store. The account-deletion screen warns that deletion does not cancel subscriptions.

## Validation and limits

- Focused payment tests: **30 passed across four files** after the change. Full regression: **1113 passed, 1 skipped across 107 files**. `npx tsc --noEmit` and `npx expo lint` passed. These are mocked/unit and source-level tests, not evidence of an actual store charge or receipt.
- The requested 26-scenario matrix is **not fully automated**. Existing tests cover entitlement identity/isolation, unrelated entitlements, pricing, release-key guards, local access, ads and Free-user sync; the new tests cover synchronous contention and lock release. Native SDK invocation count, interrupted store confirmation, pending/renewal/refund lifecycle, cross-device ownership, deleted-account callback timing and provider dashboard behavior still need device or integration tests. The checklist names these gaps; passing unit tests must not be read as a pass for all 26 scenarios.
- Native payment tests performed: **0**. RevenueCat Test Store tests performed: **0**. Apple sandbox/TestFlight tests performed: **0**. Google Play license-testing purchases performed: **0**. Physical tests and dashboard assertions are listed in `CUBYFIT_PHYSICAL_PAYMENT_TEST_CHECKLIST.md`.
- No Development or Production backend deployment was required or performed. No new Convex table, webhook, billing mechanism or dependency was added.
- A single-flight JS lock protects this app instance only. Store-managed duplicate subscriptions across multiple devices, accounts or Apple/Google stores require dashboard policy, store configuration and support processes. A compromised client cannot be made tamper-proof for local-only features.

## References

- [Expo SDK 58 reference](https://docs.expo.dev/versions/v58.0.0/) and [Expo documentation index](https://docs.expo.dev/llms.txt)
- [RevenueCat CustomerInfo and offline entitlements](https://www.revenuecat.com/docs/customers/customer-info)
- [RevenueCat error handling](https://www.revenuecat.com/docs/test-and-launch/errors)
- [RevenueCat restore transfer settings](https://www.revenuecat.com/docs/projects/restore-behavior)
- [RevenueCat subscription management](https://www.revenuecat.com/docs/subscription-guidance/managing-subscriptions)
- [RevenueCat webhooks](https://www.revenuecat.com/docs/integrations/webhooks)
