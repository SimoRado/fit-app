# Cubyfit App Review technical handoff — draft, no credentials invented

This handoff is for the first iOS App Store submission after the release gates in `CUBYFIT_PRODUCTION_READINESS_AUDIT.md` are closed. It does not submit a build or change App Store Connect.

## Dedicated reviewer account procedure

1. Create a new adult account in **Clerk Production** using a team-controlled inbox that can receive email verification and password recovery throughout Apple's review window. Do not use an owner's personal email or phone. Use a unique strong password stored in the team's credential manager; never place it in Git or this file.
2. Accept current Terms and account-data authorization in the same Production app/backend the submitted binary uses. Seed a small set of synthetic workouts, food, habits and progress entries and confirm they restore after reinstall. Keep the account active and avoid automated cleanup until review ends.
3. Verify sign in from the exact submitted TestFlight/IPA build. Confirm the account reaches `different-cat-438` after the approved backend deploy, and that no OTP challenge requires an inaccessible mailbox. If Clerk enforces email codes or MFA on each login, provide Apple a sustainable access route approved by the identity provider, such as a managed review inbox/workflow. Do not add OTP bypasses or hardcoded passwords.
4. For subscription review, supply a separate demo account with an **expired** sandbox subscription if Apple requests the complete first-purchase flow, and keep the ordinary free reviewer account able to open the paywall. Verify actual Apple sandbox product availability. Do not manufacture an entitlement.
5. Enter the current credentials securely in App Store Connect **App Review Information** immediately before submission and test them again. Replace them if expired or compromised. Apple's [complete review guidance](https://developer.apple.com/help/app-review/before-submitting-for-review/complete-review/) asks for working credentials and an expired-subscription demo account for auto-renewable subscriptions.

## Reviewer navigation notes (paste after native verification)

> Cubyfit is an adult fitness, nutrition and habit app. Sign in with the dedicated review account in App Review Information; the account has synthetic sample data. Core areas are Home, Training, Nutrition, Habits, Progress and Motivation. To find subscriptions, open Profile → Account → **Cubyfit Pro**, or tap the Pro membership card on Profile. The paywall displays current Apple storefront monthly and annual offers and **Restore Purchases**. To delete an account, open Profile → Account → **Data & Privacy** → **Delete Account**; this requires a confirmation phrase and fresh email or Apple verification. Deleting the app account does not cancel an App Store subscription. Fitness records save locally and automatically sync with the account after explicit authorization. Notification permission supports reminders; advertising consent and any tracking prompt apply to eligible Free users. No HealthKit access is required.

Check this text against the submitted build before pasting. Add the working reviewer email/password only in the secure App Store Connect fields, not here. Describe any unavailable social sign-in or regional limitation truthfully; production Apple sign in is currently disabled and must be resolved before submission. Do not assert physical verification until completed.

## App Store Connect final-build checks

- First-time monthly and annual subscriptions plus their subscription group must be included in the same draft submission as the app version for review. Confirm product IDs `cubyfit_pro_monthly` and `cubyfit_pro_annual`, offering/package mapping, price/period/trial disclosures and status. [Apple first IAP submission](https://developer.apple.com/help/app-store-connect/manage-submissions-to-app-review/submit-an-in-app-purchase).
- Verify final IPA SDK/Xcode requirement, iPad compatibility, privacy manifests, export-compliance response, 18+ age questions, App Privacy answers, ATT/AdMob declarations, support/privacy URLs, and rights to shipped assets. [Apple upcoming requirements](https://developer.apple.com/support/upcoming-requirements/).
- Keep the Production backend and legal site available for the entire review. Verify reviewer mailbox and any test account remain operational; monitor deletion jobs and Sentry without sharing customer data.
- Apple Login Services guideline 4.8 applies to apps using Google social login for primary accounts. Confirm the enabled iOS alternative meets the current rule before submission. [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/).

Suggested authorized commands, **do not run until gates close and the owner approves the build/upload**:

```powershell
npx eas-cli@latest build --platform ios --profile testflight
npx eas-cli@latest submit --platform ios --latest
```

The `testflight` profile is a store distribution build using the EAS production environment. Expo says TestFlight accepts store distribution builds: [Expo TestFlight guide](https://docs.expo.dev/submit/testflight/). `submit` uploads to App Store Connect/TestFlight; it does not itself submit the app for public App Review.
