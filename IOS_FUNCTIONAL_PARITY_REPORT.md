# CUBYFIT iOS functional parity report

Date: 2 December 2026  
Scope: source audit and JavaScript/Convex changes only. No EAS build, native configuration change, deployment, account deletion, purchase, customer-record change, commit, or push was performed.

## Evidence and status vocabulary

- **PHYSICALLY VERIFIED** means evidence supplied from the two iPhone sessions, not a claim made by this review.
- **FIXED IN CODE — DEVICE RETEST REQUIRED** means a targeted source change passed automated validation but has not been operated on an iPhone in this task.
- **ROOT CAUSE IDENTIFIED** is reserved for a cause established from the implementation and observed result.
- **PARTIAL**, **DEVELOPMENT DEPLOYMENT REQUIRED**, and **NOT TESTED** retain their ordinary meanings. Passing JavaScript tests is not native-device evidence.

## December 2 continuation update

This update preserves the earlier in-progress working-tree repairs. The following are the additional changes made during the continuation after the physical findings were supplied:

- `src/services/subscriptionLogic.ts` now derives a sanitized CustomerInfo entitlement snapshot for development diagnostics. It contains only public product and entitlement identifiers, never an App User ID, receipt, transaction identifier, key, email, or purchase date. This differentiates a product observed without `cubyfit_pro` from an account/SDK/cache failure.
- `src/ui/motivation/SwipeDeck.tsx` no longer reads `pending.value` back on the JavaScript thread after a UI worklet completes. The worklet reads and clears the queued direction on the UI thread and passes a plain number to JavaScript. This is a concrete Reanimated cross-thread-read repair, but it is not yet proof that every device warning is gone.
- `tests/subscription-logic.test.ts` adds a behavior test for an observed product with a missing expected entitlement. `tests/tab-selection.test.ts` now covers rapid tab presses followed by a failed transition returning to the navigator's committed route.

At the start of this continuation, `vitest` found 82 files and **738 passed, 1 skipped**. The earlier **735** report was stale; it predated current uncommitted iOS work. The owner-reported **736** baseline also predates the current working tree. There are no deleted or excluded test files in the current test configuration. After the continuation's two added behavior tests, final validation is **740 passed, 1 skipped** across 82 files.

### Validation performed

| Check | Result |
|---|---|
| `npm run typecheck` | Passed |
| `npx tsc -p convex/tsconfig.json --noEmit` | Passed |
| `npx eslint . --no-cache` | Passed |
| Targeted subscription/deletion/tab tests | 28 passed |
| Full Vitest suite | **740 passed, 1 skipped, 82 files** |
| `npx expo config --type public --json` | Passed |
| `npx expo-doctor` | 20/20 checks passed |
| Expo JS export | iOS and Android passed (Hermes bundles produced) |
| `git diff --check` | Passed; existing CRLF conversion warnings only |

The exports printed an existing `expo-router` package-export fallback warning, but produced both bundles. It is not evidence of the reported runtime symptoms.

## User-facing route and feature inventory

Android evidence is the established Android implementation/source behavior unless an iPhone session explicitly confirmed it. iOS evidence is deliberately limited to supplied physical results; all other rows require a device pass.

| Screen / feature | Expected behavior | Android evidence | iOS evidence | Identified defect | Fix | Remaining verification |
|---|---|---|---|---|---|---|
| `(auth)/welcome` | Choose email, Google, or Apple entry and route to auth flow. | Existing flow/source. | Apple and Google sign-in **PHYSICALLY VERIFIED**. | None reported. | Preserved. | Email paths and cancel/error states: **NOT TESTED**. |
| `(auth)/sign-in`, `sign-up`, `verify-email`, `forgot-password`, `reset-password` | Credential entry, validation, recovery, errors, and back navigation. | Existing flow/source. | Account creation **PHYSICALLY VERIFIED**; remaining flows **NOT TESTED**. | No iOS-specific defect established. | No speculative change. | Exercise all error/retry/keyboard paths. |
| `(auth)/oauth-callback` | Complete provider redirect without losing session. | Existing flow/source. | Google and Apple completion **PHYSICALLY VERIFIED**. | None reported. | Preserved. | Retry/cancel and returning-user route. |
| `index`, session restoration | Send signed-in users through age/legal/onboarding gates or tabs; restore local account safely. | Existing state gates/source. | Onboarding **PHYSICALLY VERIFIED**. | None reported. | Preserved. | Cold launch, expired session, account switch: **NOT TESTED**. |
| `onboarding`, `legal-agreements`, `age-hold` | Persist profile/consent/age outcome and redirect correctly. | Existing flow/source. | Onboarding **PHYSICALLY VERIFIED**. | None reported. | Preserved. | Legal decline, under-age hold, relaunch: **NOT TESTED**. |
| `(tabs)/index` Home | Cards, date actions, shortcuts to habits/workouts/nutrition/missions/motivation/progress/profile. | Existing flow/source. | **NOT TESTED**. | General interaction audit still required. | Shared tab feedback repair below. | Every shortcut, empty/error/loading state, and back path. |
| `(tabs)/habits`, `habit-form`, `habit-history` | Add/edit/delete habits; complete/uncomplete or add amount; dates, calendar/history, sheets, schedule and Free gate. | Existing repository logic/source. | Primary controls reported unresponsive under Apple and Google. | **PARTIAL**: previous SVG patch insufficient; source alone cannot prove the remaining hit-test cause. | Removed the per-row entering layout wrapper only on Habits and added touch-to-SQLite traces. | Full chronology under "Third physical test" before classifying fixed. |
| `(tabs)/workouts`, `workout-form`, `routine-form` | Library/search/favourites, routines, exercises/sets, start/finish/cancel workout, timers/history and Free routine limit. | Exercise library **PHYSICALLY VERIFIED**; rest source-audited. | Library **PHYSICALLY VERIFIED**; other controls **NOT TESTED**. | None established. | No behavior change. | Run creation/edit/delete/timer/back/limit pass. |
| `(tabs)/nutrition` | Date, meal logging/editing/deletion, food catalog/search/saved/custom foods, goals/history and gates. | Existing source, cache/debounce protections retained. | Food library **PHYSICALLY VERIFIED**; controls **NOT TESTED**. | No proven iOS defect; no log evidence was available for reported excess searches. | No speculative optimization. | Capture operations while idle and while typing; verify sheets/keyboard. |
| `(tabs)/progress`, `weight`, `weight-form`, `measurement-form` | Charts, range/calendar navigation, weight/measurements CRUD, history and premium periods. | Existing flow/source. | **NOT TESTED**. | No proven defect. | No change. | Verify Free/Pro boundary and date navigation. |
| `(tabs)/profile`, `account`, `reminders`, `cloud-sync` | Profile/language/theme, notifications/reminders, backup consent/sync/conflicts, account settings. | Existing persistence/sync source. | **NOT TESTED**. | No proven defect. | No change. | Test permissions, failures, account isolation and logout. |
| `missions`, `mission-form`, `motivation` | Create/complete missions and browse/save/swipe motivation cards; Pro card limit. | Existing flow/source. | **NOT TESTED**. | Reanimated warning origin not established; SwipeDeck remains a candidate to inspect with a stack trace. | No global animation removal. | Test gestures/buttons and capture warning stack if emitted. |
| `paywall`, `premium-test` | Load offering, select package, purchase/restore, immediately reconcile Pro and ad eligibility. | Product retrieval/source. | Offering and Test Store transaction **PHYSICALLY VERIFIED**; Pro activation fails. | See critical bug 1. | Account-scoped bounded refresh and diagnostics. | Purchase/restore with diagnostic capture. |
| `admob-testing`, ad eligibility | Eligible Free development users see test ads; Pro suppresses ads. | Existing bridge/source. | Test ad display and Free restrictions **PHYSICALLY VERIFIED**. | Pro transition unverified because entitlement did not activate. | Subscription provider remains shared source of ad eligibility. | Verify ad disappears after an active entitlement and returns after expiry. |
| `delete-account` | Fresh verification, explicit DELETE phrase, revocation where applicable, resumable cloud/local cleanup and sign-out. | Google deletion **PHYSICALLY VERIFIED**. | Apple email code not received. | **ROOT CAUSE IDENTIFIED**: only email OTP could unlock the required fresh factor before a deletion challenge. | Secure native-Apple reverification route added; see critical bug 6. | Deploy to Convex development and use a disposable Apple account. |
| Custom bottom tab bar | Acknowledge a destination immediately, reconcile to navigator state, recover from failed/rapid selection. | Existing source. | Delayed highlight reported. | Source derived visual state only from delayed navigator commit. | Pending selection state with reconciliation/fallback. | Tap all five tabs during skeleton/loading and with rapid taps. |
| Shared controls, PageReveal, sheets, modals, keyboard, safe areas | Pressables/inputs/toggles/scroll/gestures should remain usable across platforms. | Existing shared components/source. | Habits failure is the only supplied shared-control symptom. | No systemic cause proven. | Diagnostics are narrowly opt-in; no global gesture/animation removal. | Device audit across rows above. |

## Critical bug report

### 1. RevenueCat purchase and entitlement activation — **FIXED IN CODE — DEVICE RETEST REQUIRED**

The installed `react-native-purchases` declarations confirm that `purchasePackage` returns `customerInfo`; it was already extracted correctly. The unresolved app-side risk was a cached/late `CustomerInfo` update winning over the purchase result. `src/state/subscriptions.tsx:176-192` now records a single operation ID, preserves identity checks, invalidates the CustomerInfo cache exactly once, refetches for the same identified account, and prevents an older listener continuation from committing after a newer result.

Premium still requires `entitlements.active.cubyfit_pro`; a successful purchase never grants access by itself. Logs now include only SDK environment, package/product identifiers, active entitlement identifiers, identity alignment, and prior/new premium state. No customer ID, key, receipt, or transaction data is emitted.

Automated validation: subscription logic tests and full suite passed. Runtime evidence: the supplied iPhone session confirmed Test Store transaction recording but no active Pro state. Dashboard requirement if the final `purchase-refreshed` log still has no `cubyfit_pro`: export the corresponding sanitized operation sequence and inspect that Test Store customer's entitlement propagation in RevenueCat; no app change should fabricate access. No backend deployment or native rebuild is required for this JavaScript change.

The continuation adds `purchasedProductIds`, `activeSubscriptionProductIds`, `knownEntitlementIds`, and `activeEntitlementIds` to that sanitized sequence. A purchased product without `cubyfit_pro` in `knownEntitlementIds` establishes a product-to-entitlement attachment problem in the selected Test Store project. No purchased product indicates an SDK-project/store or customer-identity issue. A known-but-inactive `cubyfit_pro` requires Test Store transaction-state/expiry investigation. None is grounds for a local Pro override.

### 2. Premium feature unlocking — **PARTIAL**

The premium gates consume the shared `SubscriptionProvider` state, so a legitimate active `cubyfit_pro` entitlement unlocks the listed habits, routines, histories, progress, motivation, and ad-free gates without restart. Expiry remains a state change and does not remove stored data. This cannot be physically verified until bug 1 produces an active entitlement. Automated premium-gate tests passed; no dashboard action beyond the RevenueCat investigation above and no native rebuild are required.

### 3. Habits interactions — **PARTIAL**

No log or static evidence proves a single hit-test root cause. The prior non-interactive SVG adjustment had already not solved the iPhone issue. The remaining Habits-only animated entering wrapper was a credible iOS interaction-risk layer, so it was removed only around each interactive row in `src/app/(tabs)/habits.tsx`; the screen's normal visual design and all other animations remain intact.

`startInteraction`/`markInteraction` at `src/core/perf.ts:25-34` and the primary controls at `src/app/(tabs)/habits.tsx:168-185,429-431` trace press-in, press, handler, optimistic update, and SQLite success/failure without habit content. This distinguishes a missed touch from a handler/database/UI failure. Automated type/full-suite validation passed, but no physical iPhone validation was possible. No deployment or native rebuild is required.

### 4. Immediate bottom-navbar selection — **FIXED IN CODE — DEVICE RETEST REQUIRED**

Root cause: the custom tab bar rendered its selected appearance from the committed navigator index alone, while the physical symptom shows that commit can lag destination preparation. `src/app/(tabs)/_layout.tsx:92` now uses a transient pending tab key; `src/core/tabSelection.ts:6-12` reconciles it when navigator state commits and clears a failed/stuck intent after 1.5 seconds. This preserves navigator authority and handles rapid taps rather than leaving a permanent cosmetic mismatch. The state-transition regression tests passed. No backend or native rebuild is required.

### 5. General route and button correctness — **NOT TESTED**

The inventory above is a complete route-source audit, not a claim of physical parity. The only current runtime evidence is the supplied iPhone results: auth providers, onboarding, libraries, Free restrictions, test ads, and Google deletion working; Habits, selection feedback, purchase activation, and Apple deletion failing/incomplete. No broad changes were made without a demonstrated defect. The third test checklist is required before asserting parity.

### 6. Apple account deletion verification — **DEVELOPMENT DEPLOYMENT REQUIRED**

**Confirmed root cause:** `sendCode` relies on Clerk's email-code reverification, and server-side deletion preparation required a fresh-factor (`fva`) email-authenticated session. For an Apple Hide My Email/private relay user whose code is not delivered, there was no supported way to reach the already-secure Apple authorization challenge.

`convex/accountDeletionActions.ts:108-116` adds a narrowly scoped `prepareAppleReverification` action. It accepts a current authenticated session but does **not** create a deletion job; it obtains the linked Apple provider subject and creates the normal owner-bound, expiring, one-use nonce challenge. `src/app/delete-account.tsx:110-118,166` offers iOS "Verify with Apple" when email delivery fails. Final deletion still verifies the signed Apple identity token's issuer/audience/nonce/provider subject, exchanges the fresh authorization code, revokes the Apple token, and then starts the existing resumable job. If fresh Apple verification is cancelled or fails, the account is explicitly not deleted and no manual fallback is offered. The existing email flow and working Google flow remain unchanged.

This requires deployment to the **development** Convex deployment because it adds a backend action. It does not require an iOS rebuild: the installed client already contains Apple Authentication and receives the UI over Metro. Configure the existing development-only Apple revocation secrets before disposable-account testing. Do not set the production revocation-verification flag true until a real supported end-to-end revocation test succeeds. Existing deletion security tests and the full suite passed; an actual deletion was not performed.

### 7. Reanimated warnings — **PARTIAL**

Source inspection found `.value` reads only in effects, worklets, animated styles/props, gesture callbacks, or event callbacks in the primary app animation paths; it did not establish a render-phase shared-value read. The physical warning is real, but no Metro stack trace was supplied, so naming a component/package would be speculation. Reanimated strict mode and animations were not disabled or hidden with LogBox. Capture the first warning with a component stack during the next test, particularly when entering Habits, switching tabs, viewing progress/nutrition, and using Motivation. No native rebuild is justified from current evidence.

The continuation removed one verified cross-thread read in `SwipeDeck`: queued direction is now read/cleared in the UI worklet and passed to JavaScript as a plain number. This is a targeted warning reduction, not a claim that the reported render-phase warning has been eliminated; retain strict mode and capture any remaining first warning stack.

### 8. Performance and unnecessary activity — **NOT TESTED**

No contemporaneous Metro logs were available to prove repeated nutrition queries, subscription refreshes, or ad-eligibility work. Existing nutrition debounce/cache/stale-request protection was retained. Performance logging is now explicitly opt-in through `EXPO_PUBLIC_CUBYFIT_PERF_LOGGING=true`; touch tracing has a separate opt-in flag. Measure before changing behavior. No deployment or rebuild is required.

## Third physical iOS test procedure

1. In the development environment set `EXPO_PUBLIC_CUBYFIT_INTERACTION_LOGGING=true` and `EXPO_PUBLIC_CUBYFIT_PERF_LOGGING=true`, then restart Metro with the existing development client. A Metro reload is sufficient for all client changes in this report. Do not enable a production key or make a new EAS build.
2. Before any purchase, sign in normally and verify all five tabs. Tap each tab while the destination skeleton is visible, then rapidly switch tabs. Expected: the tapped item highlights immediately and remains correct through loading. Expected timing lines are `[perf] tab <route> selection feedback`, followed by route/skeleton/content phases where implemented. Capture a screen recording and Metro lines if a highlight lags or sticks.
3. On Habits, test Add Habit, save, open detail, edit, change schedule, complete/uncomplete, amount progress, date navigation, calendar/history, sheet dismissal, delete confirmation, and normal scrolling. For a primary control the expected trace is `[Cubyfit interaction]` phases `press-in`, `press`, `handler-started`, then `optimistic-state-updated` or `sqlite-write-completed`. If it fails, capture the complete trace from its operation ID: no `press-in` means hit testing; no `press` means cancellation; no handler means control wiring; SQLite failure means persistence; completed write without UI change means refresh/render.
4. Verify Home shortcuts, workouts/routines/timers/history, nutrition search/log/edit/delete/goals/history, progress CRUD/ranges, profile/language/theme, reminders/permissions, cloud-sync recovery, logout and all back/modal/keyboard paths. Record route, action, account type, whether a skeleton was visible, and the first error/warning only. Do not infer success from absence of console output.
5. Confirm Free limits, ad display, and restore-purchases behavior before purchasing. Do not initiate another purchase automatically; use only the tester-authorized Test Store action.
6. Perform one authorized Test Store purchase. The expected sanitized RevenueCat sequence is `purchase-started`, `purchase-completed`, `purchase-cache-invalidated`, and `purchase-refreshed`. The latter must report `expectedEntitlementActive: true` and active identifiers containing `cubyfit_pro`. Immediately verify paywall state, every Pro gate, and that ads are suppressed. If false, capture the full sanitized operation sequence and inspect RevenueCat Test Store entitlement propagation for that test user—do not unlock Pro manually.
7. Before Apple deletion testing, deploy the new Convex action to the **development** deployment and verify the development Apple revocation configuration. Use a disposable Apple-linked account only. Type `DELETE`, try email code once, then choose Verify with Apple if it does not arrive. Expected: native Apple sheet; cancel/failure leaves the account intact; success begins normal deletion progress and final cleanup. Capture only sanitized error names/stages, never token/code/email values. Do not test this against the existing tester account.
8. Reproduce a Reanimated warning while recording the first warning and component stack, along with the exact screen/action. This is required to turn bug 7 from PARTIAL into a component-level fix.

## Native/build conclusion

No modified code needs a new native iOS development build. The current installed development client remains usable through Metro. The Apple deletion fallback needs only a deployment to the development Convex backend; production remains untouched. A native rebuild is warranted only if a future captured stack proves a native dependency/configuration incompatibility.
