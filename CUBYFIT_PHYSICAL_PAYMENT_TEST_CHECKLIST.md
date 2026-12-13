# Cubyfit native payment test checklist

Use dedicated non-production accounts and supported test environments. Record device, OS, build profile, RevenueCat project, store test account, Clerk account, observed CustomerInfo entitlement and result for each case. Do not make a live charge or modify a real customer's entitlement. Expo Go is not a native billing test.

## Automated baseline (completed)

- [x] `npx vitest run`: 107 files passed, 1113 tests passed, 1 skipped.
- [x] `npx tsc --noEmit` and `npx expo lint` passed.
- [x] Twenty synchronous purchase attempts contend for one shared lock; restore and identity transition contend too.
- [ ] Native SDK operation sequencing, pending purchase and uncertain confirmation verified on a device.

## RevenueCat Test Store (unverified)

- [ ] Use a development build with `test_` public key and a test Clerk account. Confirm the intended RevenueCat Test Store project and `cubyfit_pro` mapping.
- [ ] Inspect monthly and annual package IDs/prices shown, select each in separate clean test accounts, and confirm the purchased package matches the selection.
- [ ] Tap purchase 20 times and alternate plans rapidly; confirm one native initiation and one entitlement update. Tap Restore while purchase runs and confirm it is blocked.
- [ ] Cancel, simulate pending/failure where supported, disconnect before/after confirmation, background and force-close, reopen and confirm only verified active entitlement unlocks Pro without another purchase prompt.
- [ ] Switch Clerk A → B while A purchase is unresolved; B must remain Free. Restore while signed in as B only under the intended dashboard policy.
- [ ] Verify a purchased Pro account suppresses preloaded and new ads; expiration restores Free ads only after verified inactive status and valid consent.

## Google Play license testing (unverified)

- [ ] Install a development/closed-test Android build delivered through the supported Play track with a license tester. Confirm the **actual** product and base-plan IDs and the RevenueCat Google public key/project.
- [ ] Buy monthly and annual with separate testers; verify localized storefront price, trial/offer eligibility, `cubyfit_pro`, restoration after reinstall/storage clear and cross-device same Clerk login.
- [ ] Exercise pending cash payment, cancellation, decline, lost network before/while/after store confirmation, background, lock, process death and restart. Confirm no automatic second `purchasePackage` call.
- [ ] Verify monthly/annual plan change through Google subscription management and intended replacement mode/base-plan behavior, with no overlapping independent subscription.
- [ ] Test renewal, grace/billing retry, cancellation while still active, expiry, pause, refund/revocation using test controls. Confirm access changes only with authoritative entitlement and fitness data remains.
- [ ] Test wrong Google account and wrong Clerk account restore; inspect RevenueCat ownership/transfer events for the chosen dashboard policy.

## Apple sandbox / TestFlight (unverified; iPhone availability unknown)

- [ ] On an available iPhone, use an Apple sandbox tester or TestFlight build. Confirm both approved iOS product IDs, prices, trial eligibility and a shared subscription group.
- [ ] Buy and restore on separate sandbox accounts. Verify Ask to Buy/deferred state where supported, cancellation, interruption, force-close, restart and CustomerInfo reconciliation.
- [ ] Check same-account access on a second iPhone and after reinstall. Check Apple management UI, group upgrade/downgrade/crossgrade and cancellation without immediate loss of paid access.
- [ ] Simulate renewal, billing retry/grace, expiration, refund/revocation in sandbox. Confirm ad suppression follows verified entitlement.
- [ ] Test wrong Apple account and wrong Clerk account restore with RevenueCat dashboard transfer behavior; never change live customer ownership during the audit.

## Cross-platform and production configuration (unverified)

- [ ] With a valid sandbox entitlement in one platform's RevenueCat project, sign into the **same** Clerk ID on the other platform/project mapping and confirm Pro access through the shared entitlement without buying twice. Confirm production and development project separation.
- [ ] Verify RevenueCat Project settings → General → Handling multiple app user IDs, including sandbox override; document the customer recovery process before choosing strict original-ID ownership.
- [ ] Verify Production and TestFlight EAS resolved configuration, platform-specific `appl_`/`goog_` keys, absence of `test_` and development keys, matching Clerk/Convex environment, legal URLs and store management links. Do not print keys or deploy.
- [ ] Verify Apple and Google credentials and server notifications in RevenueCat, active products and base plans, offering/package attachment and subscription group/replacement policy.
- [ ] Inspect Sentry diagnostics for sanitized purchase failures and absence of receipts, tokens, full customer IDs and expected cancellation alerts.

For every failed or interrupted test, record whether the result was confirmed success, cancelled, confirmed failure, pending or unknown. For **unknown**, inspect RevenueCat CustomerInfo/transaction history and Restore before any new test purchase.
