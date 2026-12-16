# Cubyfit physical TestFlight checklist — 15 December 2026

Status: planned native evidence. The 15 December local run passed 1,125 Vitest tests (1 skipped), TypeScript and ESLint; none proves StoreKit, Clerk redirects, ATT, UMP, notification delivery or iPhone restoration. Owner has physically verified Redmi offline upload on Development. Use new disposable Production Clerk accounts and Apple sandbox testers; never use real charges or customer data. Record device model, iOS version, app build number, tester account alias, time, expected/actual result, and a redacted screenshot for each failure.

## Before distributing to friends

- [ ] Production Convex schema/functions deployed after separate approval and verified; live legal text published after legal review; production Apple sign in/revocation gate resolved; Expo Doctor drift assessed; RevenueCat and Clerk dashboard mappings checked.
- [ ] Inspect final TestFlight IPA configuration: `com.bettereveryday.fitness`, `betterday`, Production Clerk/Convex, iOS RevenueCat `appl_` key, no Test Store key, correct Sentry environment/build, official test ads, permissions and privacy manifests.
- [ ] Create at least two dedicated Production test identities. Confirm both can receive verification/recovery messages and that no tester shares the owner's email or phone. Use separate Apple sandbox tester IDs where needed. TestFlight sandbox transactions still map to Production RevenueCat App User IDs.
- [ ] Confirm monthly/annual offers and prices are from the Apple sandbox storefront. Do not claim a trial or localized price without seeing it. Confirm AdMob test inventory and UMP configuration before exercising ads; never tap a live ad.

## One iPhone — critical

- [ ] Install, launch and complete adult onboarding and separate account-data authorization; force quit and reopen. Verify no permanent loading state.
- [ ] Create an email/password account; test email verification, wrong/expired OTP, interrupted sign in, recovery code and password reset. Sign out, restart, sign back in and confirm session persistence or clean renewal.
- [ ] Google sign in: accept/cancel browser, background during callback, sign in again; verify the correct Production Clerk account and Convex identity.
- [ ] Sign in with Apple after its release gate is enabled: native sheet, hide-email flow, cancellation, restart, reauthentication and correct account linkage. Do not mark passed while production flags are false.
- [ ] Save workout, food, habit and weight records offline; force quit, reopen offline, edit again, reconnect and wait for automatic Up to date. Check aggregate cloud counts without payloads. Repeat after interrupted upload and network flapping.
- [ ] Open Account → Cubyfit Pro. Test monthly and annual sandbox purchase separately on disposable accounts, rapid double tap, cancellation, pending/interrupted transaction, delayed confirmation and restart. Verify no second charge attempt and Pro only after verified CustomerInfo.
- [ ] Restore Purchases on the original account; test expired subscription and no-offering state. Verify account switch never transfers Pro or an ad to the wrong user. Test RevenueCat transfer policy with disposable accounts only after dashboard policy is confirmed.
- [ ] For Free adult account, verify UMP consent/Privacy Options and any ATT prompt on first use, denial and later choice changes. Confirm no ad request before permitted consent, no ad flash while entitlement is unknown, and immediate suppression of preloaded ads when Pro activates. Use official test ads only.
- [ ] Exercise account deletion with a disposable account: explicit phrase, fresh email OTP or Apple authorization, provider job progress, local cleanup, reinstall/reconnect, stale-client rejection and subscription cancellation warning. Verify Apple authorization revocation or manual fallback accurately. Confirm no other test account changes.

## Two iPhones — critical

- [ ] Sign into the same disposable account on both devices. On device A create all key record types; on fresh device B verify automatic cloud restoration before onboarding and no duplicate outgoing queue. Compare counts and representative non-sensitive test values.
- [ ] Edit a record on A while B is offline, then edit the same record on B; reconnect both. A general same-record conflict must remain visible and must never say Up to date until resolved. Record which local and cloud values survive. Habit-day summaries follow their documented deterministic rule.
- [ ] Delete a record on A while B is offline; reconnect B. Verify tombstone handling and no resurrection. Repeat after force quit during pull and after a paginated restore.
- [ ] Switch device B to a second test account and back. Verify account-specific SQLite, reminders/widgets, RevenueCat entitlement, pending operations and cloud data do not cross accounts.
- [ ] Delete the first account on A while B is offline; reconnect B and verify its old queue cannot recreate deleted cloud records. Follow the displayed local cleanup guidance.

## General quality on actual devices

- [ ] Workout start, save, rest timer, background/resume, nonsequential exercise logging and navigation selection/animation.
- [ ] Food search, measured foods, Add Food sheet alignment, diary reopening, habit completion, weight/progress history, motivation and Pro limits.
- [ ] Local notification permission, scheduling and delivery; widgets if supported; lock-screen privacy.
- [ ] Light/dark themes, accent controls, English/French/Arabic including RTL, large text, VoiceOver, small iPhone, supported iPad portrait/landscape/multitasking.
- [ ] App cold/warm start, offline startup, empty/error states, skeleton completion, memory/scroll performance, repeated background/foreground, no unexpected Sentry event spike.

## Evidence and stop rules

For each critical failure, capture redacted device steps and app build, then stop external expansion until fixed. Do not inspect or share OTPs, tokens, receipts or real fitness data. Check Sentry for a single test event from a naturally occurring disposable-account failure; do not force a Production crash. Check Convex and RevenueCat dashboard aggregates for the disposable identity only. A mocked test pass is not physical proof.
