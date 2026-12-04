# Cubyfit iOS release readiness

Prepared 2026-11-29. This is a code and configuration readiness audit from Windows. It does **not** claim that an iOS native build, StoreKit transaction, Apple authentication, signing, or physical-device experience has been verified.

## Apple Sign In finalization update — 2026-11-29

The project owner has now confirmed that the Apple Developer membership is active and that the following production dashboard configuration is complete: the App Store Connect app, bundle ID `com.bettereveryday.fitness`, App ID Prefix/Team ID `TA9D227XR9`, primary-App-ID Sign in with Apple capability, Services ID `com.bettereveryday.fitness.auth`, Clerk domain `clerk.cubyfit.app`, return URL `https://clerk.cubyfit.app/v1/oauth_callback`, custom Apple credentials in Clerk, and Private Email Relay. No private key or secret was read, copied, or added to this repository.

### Finalization implemented locally

- Kept the installed, SDK-58-compatible Clerk native integration: `useSignInWithApple()` from `@clerk/expo/apple`. It owns nonce generation and returns the Clerk-created session, which the existing `activateClerkSession()` activates. The existing email, Google, Android browser-Apple, onboarding, age/terms gates, account isolation, and session handling are unchanged.
- Added the explicit Clerk Expo plugin option `appleSignIn: true`, while retaining `ios.usesAppleSignIn`; both cause the required Apple entitlement to be generated during prebuild.
- Added `webcredentials:clerk.cubyfit.app` to `ios.associatedDomains`. This is Clerk's Frontend API shared-web-credentials association; it is **not** a universal-link declaration. Enable the Associated Domains capability for the App ID in Apple Developer and confirm the Clerk-hosted association file during the first signed build.
- Added a fail-closed `EXPO_PUBLIC_CLERK_APPLE_IOS_DELETION_REVOCATION_VERIFIED` release gate. Even when the native Apple flag is true, the iOS button remains disabled and an iOS production config validation fails if this confirmation is not true. It is intentionally false by default. This public boolean contains no credential and is not evidence by itself; set it only after the server-side path below has been implemented, tested, and approved.
- Added regression coverage for the entitlement/configuration and for the deletion-revocation gate. No dependency was added.

### Account-deletion token revocation: implemented locally; production validation still blocked

Apple requires apps that create accounts with Sign in with Apple to revoke the associated provider token when the user deletes the account. Apple documents `POST https://appleid.apple.com/auth/revoke` as the programmatic mechanism and requires a valid Apple access/refresh token plus a signed client secret. The current Clerk native flow exchanges the Apple credential inside Clerk; Cubyfit's client and Convex deletion action do not receive or store an Apple provider access/refresh token. The existing `DELETE /v1/users/{id}` Clerk step therefore cannot be assumed to revoke Apple authorization.

Current Clerk documentation shows how a backend can retrieve an OAuth provider access token and how to delete a Clerk user, but it does not document that deleting the Clerk user automatically revokes Apple authorization. Clerk's native Apple troubleshooting guidance instead tells a tester to separately revoke authorization in iOS Settings. This is not sufficient evidence for automatic revocation.

Clerk support subsequently confirmed that the native hook does not exchange the authorization code or expose a revocable Apple token. The implemented path therefore requests a separate fresh native Apple authorization at deletion time, verifies the Apple ID token and the trusted Clerk Apple `provider_user_id` in a Convex Node action, exchanges the one-time authorization code using the native Bundle ID `com.bettereveryday.fitness`, revokes the returned refresh/access token, and only then starts the existing resumable deletion job. It never replaces the Clerk sign-in architecture or stores provider tokens.

The implementation has a one-use, 10-minute challenge; RS256 Apple JWK verification; issuer, audience, expiry, nonce, and subject checks; backend-only ES256 five-minute client-secret JWTs; no code-exchange retries; and a mandatory TN3194 manual-revocation fallback. The fallback allows the confirmed account deletion to proceed while accurately directing the user to iPhone Settings > their name > Sign in with Apple > Cubyfit > Stop Using Apple ID. See [APPLE_TOKEN_REVOCATION_SETUP.md](APPLE_TOKEN_REVOCATION_SETUP.md) for exact secret setup, recovery behavior, and physical-device checklist.

The release gate remains false. Do not set `EXPO_PUBLIC_CLERK_APPLE_IOS_DELETION_REVOCATION_VERIFIED=true` until real Apple authorization, exchange, revocation, and end-to-end deletion have passed using the deployed target backend and a signed physical iPhone build.

### Development-client Apple test switch

For the first physical-device test only, a Metro-served iOS development client may set `EXPO_PUBLIC_CLERK_APPLE_IOS_NATIVE_ENABLED=true` and `EXPO_PUBLIC_CLERK_APPLE_IOS_DEVELOPMENT_TESTING_ENABLED=true` in its local `.env.local`. This permits native Apple sign-in only when `__DEV__` is true and the runtime is classified as `development-client`. It is ignored by standalone and release runtimes, does not set `EXPO_PUBLIC_CLERK_APPLE_IOS_DELETION_REVOCATION_VERIFIED`, and must be removed or set false when the test session ends. The current physical-device pass still must prove Apple's acceptance of the authorization code and the later deletion/revocation flow.

Local implementation verification on 2026-12-01: focused Apple/deletion tests passed; the full suite passed **733 tests with 1 skipped**; `tsc --noEmit`, `expo lint`, and `expo-doctor` passed; and Android/iOS JavaScript exports passed. Both exports reported the pre-existing Expo Router package-exports fallback warning. These results do not validate an iOS binary, Apple credentials, or Apple endpoints.

Development backend deployment update — 2026-12-01: the new functions and additive schema deployed to the existing `fitapp` Convex development deployment. Convex correctly rejected the first attempt because a historical deletion job lacked the new metadata field; the field was made optional for historical jobs, while all new jobs write it. No data was migrated, deleted, or changed. The four Apple environment variables were subsequently confirmed by name in that exact development deployment. A temporary internal-only diagnostic imported the configured key, generated and verified an ES256 five-minute client-secret JWT with the expected Key ID, Team ID, native Bundle ID subject, and Apple audience; it logged only a safe PASS marker, then was removed and the permanent backend redeployed. Focused tests passed 28/28, including challenge replay/cross-account/expiry rejection and safe ephemeral-key verification of the generated ES256 client-secret JWT header and claims. This is cryptographic validation only: Apple server acceptance, real authorization-code exchange/revocation, and physical-device testing remain blocked. The iOS release gate remains false.

Official basis: [Clerk native Apple configuration and first-time-data behavior](https://clerk.com/docs/ios/guides/configure/auth-strategies/sign-in-with-apple), [Clerk OAuth token retrieval](https://clerk.com/docs/reference/backend/user/get-user-oauth-access-token), [Apple TN3194](https://developer.apple.com/documentation/technotes/tn3194-handling-account-deletions-and-revoking-tokens-for-sign-in-with-apple), and [Apple token revocation](https://developer.apple.com/documentation/SigninwithAppleRESTAPI/Revoke-tokens).

## iOS AdMob finalization update — 2026-11-29

The owner supplied the public iOS AdMob identifiers. `testflight` and `production` EAS profiles now supply App ID `ca-app-pub-4601139935761110~4928754315` and interstitial unit `ca-app-pub-4601139935761110/3652552853`. This keeps the existing environment-variable architecture while ensuring Store-channel iOS builds get the exact native App ID and runtime unit. Development, preview, and the internally distributed `production-smoke` profile have no live iOS identifier and continue to use Google's sample App ID plus official iOS test interstitial.

The existing UMP flow already calls `AdsConsent.gatherConsent()` before Mobile Ads initialization or an ad request, refreshes on foreground return, persists/reads the UMP state, fails closed on a refresh error, and exposes the existing Data & Privacy advertising-options entry point only when UMP requires it. Subscription state is resolved before any request; any active entitlement, loading/error/mismatch state, under-18/ineligible account, unsafe route, background state, or frequency-storage failure suppresses ads. The dashboard's 10-minute cap is additional to—not a replacement for—the existing local five-minute launch delay, eight-minute display interval, and three-per-24-hour cap.

ATT is needed only to access the IDFA/perform Apple-defined tracking; it is not required merely to request non-IDFA ads. For the intended Google Mobile Ads configuration, the supported UMP integration is already present: when an **IDFA message** is published in AdMob Privacy & messaging, UMP presents its explainer and the one-time ATT alert using the configured purpose description. Denial leaves normal Cubyfit functionality and UMP-permitted non-IDFA ads available. No separate manual ATT package or repeated system prompt was added.

The Mobile Ads Expo plugin did not add SKAdNetwork entries unless explicitly given them, so `app.config.js` now passes Google's current official list to the plugin. This adds `SKAdNetworkItems` during native prebuild and does not itself access the IDFA or enable tracking. Reassess the list when upgrading Google Mobile Ads or adding mediation.

Remaining external checks: publish the applicable UMP consent message and, if using personalized/IDFA advertising, the AdMob IDFA message; verify no mediation source adds its own requirements; complete App Store privacy labels from Google's current disclosure guide; and test consent, privacy options, ATT allow/deny, test-ad labeling, live-production identifiers, Pro suppression, and the 10-minute AdMob cap on an iPhone. No cloud build, dashboard mutation, or device test was performed here.

Official basis: [Google Mobile Ads iOS setup and SKAdNetwork list](https://developers.google.com/admob/ios/quick-start), [Google UMP iOS setup](https://developers.google.com/admob/ios/privacy), [Google IDFA/ATT guidance](https://developers.google.com/admob/ios/privacy/idfa), and [the installed React Native bridge's UMP/ATT guidance](https://docs.page/invertase/react-native-google-mobile-ads/european-user-consent).

## RevenueCat iOS finalization update — 2026-11-29

The owner confirmed that Cubyfit's existing RevenueCat project now has an iOS app for `com.bettereveryday.fitness`, Apple in-app-purchase and App Store Connect API credentials, Version 2 production and sandbox server-to-server notifications, and the Apple products `cubyfit_pro_monthly` and `cubyfit_pro_annual`. Both are attached to the existing `cubyfit_pro` entitlement in the `default` offering through the standard `$rc_monthly` and `$rc_annual` packages. The supplied iOS **public** SDK key is now embedded only by the store-channel `testflight` and `production` EAS profiles. No RevenueCat secret or Apple server credential is present in the app.

The existing provider already configures RevenueCat once with the authenticated Clerk user ID, calls `logIn` only after an account switch, hides `CustomerInfo` during identity transitions, refreshes it on foreground return, and uses only the verified `cubyfit_pro` entitlement to grant Pro access. A purchase never grants access from a pressed button: it refreshes `CustomerInfo`; cancellation is distinct; restore uses the SDK; unavailable offerings disable the paywall CTA; and unresolved/active entitlement state continues to suppress advertising. The UI gets the current offering's annual/monthly packages and StoreKit's localized `priceString`/duration rather than a hardcoded USD price. It checks iOS introductory-price eligibility before showing a trial, so it never promises an unverified trial.

The local finalization adds platform-prefix validation: non-debug iOS builds accept only an `appl_` public key and Android builds only a `goog_` key; any Test Store key in a release build or cross-platform key leaves RevenueCat unresolved before configuration. Debug development builds retain the existing `test_` Test Store path. RevenueCat documents that Test Store keys deliberately crash Release binaries (including TestFlight and internal Release builds), so preview/TestFlight StoreKit checks must use the corresponding platform key and sandbox—not Test Store. The `testflight` profile is therefore explicitly verified to contain the Apple `appl_` key.

The agreed US prices are $6.99 monthly and $69.99 annually. They were updated only in representative regression fixtures and documentation examples; production UI still displays Apple/RevenueCat-provided localized product strings. No free trial is advertised unless the returned product contains a free introductory phase and the iOS eligibility API confirms it. Account deletion remains explicitly separate from cancelling an App Store subscription, and existing Apple-authentication deletion-token-revocation gating remains unchanged.

Remaining external work: Apple banking is pending because the CIH branch is absent from Apple's database; US tax information is pending; the Paid Apps Agreement is signed but not fully active; App Store subscription localization, review screenshot/metadata, availability, and review requirements remain incomplete; and no native iOS build or StoreKit purchase has been run. Validate sandbox/TestFlight purchase, cancellation, pending state, restore, renewal/expiry, account switching, `managementURL`, localized price/currency, and RevenueCat server-notification delivery on an iPhone before release.

Official basis: [RevenueCat SDK configuration](https://www.revenuecat.com/docs/getting-started/configuring-sdk), [RevenueCat Test Store release-build guard](https://www.revenuecat.com/docs/test-and-launch/sandbox/test-store), [Apple sandbox and TestFlight testing](https://www.revenuecat.com/docs/test-and-launch/sandbox/apple-app-store), [Offerings/packages](https://www.revenuecat.com/docs/offerings/overview), and [subscription management URLs](https://www.revenuecat.com/docs/subscription-guidance/managing-subscriptions).

## A. Implementation summary

### Scope inspected

- Expo SDK 58.1 / React Native 0.88.1 configuration, dependencies, config plugins, EAS profiles, environment examples, resolved public Expo config, and native privacy manifests present in `node_modules`.
- Expo Router stacks, deep-link scheme, safe areas, status bar, keyboard avoidance, modals/bottom sheets, date/time controls, fonts, Arabic/RTL layout settings, image assets, lifecycle listeners, notifications, local SQLite/filesystem storage, SecureStore use, Clerk/Convex authentication and onboarding gates.
- RevenueCat identity, offering, purchase, restore, expiry/foreground refresh, entitlement, account-switch, paywall, and account-deletion paths.
- Google Mobile Ads/UMP consent and ad eligibility/placement implementation; Sentry initialization/sanitization; generated Android-only plugins; Convex deletion actions.

Existing uncommitted changes were present before this audit and were preserved. No account, production data, dashboard, build, credential, subscription, or Apple resource was changed.

### Changes made

| File | Change | Why |
| --- | --- | --- |
| `app.json` | Changed only the display name to `Cubyfit`; retained `com.bettereveryday.fitness`, `betterday`, slug, and Android package. Added iOS `buildNumber: "1"`, deployment target `16.4`, Apple-sign-in flag, an exempt-encryption declaration, and an application privacy manifest for required-reason APIs. | Makes the user-visible app name correct without silently changing established permanent identifiers. SDK 58 supports iOS 16.4+. Apple’s standard OS TLS/SecureStore path and the app’s SHA-256 hashing do not introduce known non-exempt encryption. |
| `app.config.js` | Added separate iOS AdMob App ID/unit variables, published-sample IDs only for non-production iOS builds, and an iOS-production guard that fails on the EAS iOS worker when real values are absent. Added an accurate ATT usage string for the Google Mobile Ads config plugin. | Allows internal iOS UMP/test-ad validation but prevents a sample or missing AdMob configuration from producing a TestFlight/App Store iOS build. Android identifiers and behavior remain unchanged. |
| `eas.json` | Added `preview` (internal distribution) and `testflight` (store distribution with auto-increment) profiles. Kept current Android-specific profile settings intact. | Makes development, internal iOS testing, TestFlight, and store build paths explicit without invoking a build. |
| `.env.example` | Documented pending iOS AdMob variables and the local-only iOS config preflight flag. | Keeps identifiers out of source and clarifies production prerequisites. |
| `src/services/adRuntime.ts`, `adUnit.ts`, `adMobNative.ts`, `adMob.ts` | Generalized the existing guarded AdMob/UMP manager to support iOS as well as Android. Internal/development iOS uses Google’s official test interstitial; production needs the configured iOS unit. | Preserves the current consent gate, free-only rule, Premium suppression, foreground check, cooldowns, and failure-closed behavior across both platforms. |
| `tests/ad-manager.test.ts`, `tests/ios-release-config.test.ts` | Added iOS AdMob and iOS release-configuration regression assertions. | Prevents accidental loss of the safety gates or metadata. |
| `app.json` | Added Clerk's `webcredentials:clerk.cubyfit.app` associated domain and made the existing Clerk plugin's Apple entitlement explicit. | Matches Clerk's production native-app requirements without changing the bundle ID, scheme, or Android metadata. |
| `app.config.js` | Added a production iOS guard that rejects native Apple sign-in when deletion token revocation is not explicitly verified. | Prevents accidental TestFlight/App Store enablement of an unresolved account-deletion flow. |
| `src/core/appleAuth.ts`, `src/ui/SocialAuth.tsx` | Added the public, non-secret deletion-revocation gate to native iOS Apple availability and diagnostics. | Keeps the existing supported Clerk flow intact while rendering the iOS button safely unavailable until release criteria are met. Android Apple browser OAuth is unchanged. |
| `.env.example`, `tests/apple-auth.test.ts`, `tests/ios-release-config.test.ts` | Documented the new gate and added regression coverage for it, the associated domain, and plugin. | Makes the release precondition explicit and prevents configuration drift. |
| `APPLE_AUTH_SETUP.md`, `IOS_RELEASE_READINESS.md` | Recorded the owner-completed dashboard configuration, official Apple/Clerk findings, validation evidence, and remaining revocation/design steps. | Replaces stale membership-pending instructions without recording a private key or secret. |
| `eas.json` | Added the supplied public iOS App ID and interstitial unit to TestFlight and App Store profiles only; marked `production-smoke` as an internal AdMob test build. | Store-channel iOS builds receive real values, while every internally distributed profile is forced onto test inventory. |
| `app.config.js` | Added Google's current official `SKAdNetworkItems` list to the existing Mobile Ads plugin. | The plugin otherwise omitted the iOS attribution identifiers required by Google's setup guidance. |
| `src/services/adTestingPolicy.ts`, `interstitialManager.ts`, `adMob.ts` | Made the internal diagnostic controls recognize the official iOS test interstitial as well as Android's. | Lets internal iOS testing remain on Google test inventory; it cannot switch to the live unit. |
| `tests/ad-manager.test.ts`, `tests/ios-release-config.test.ts`, `docs/admob-interstitials.md`, `.env.example` | Added iOS internal-test/config regression coverage and recorded ATT, UMP, SKAdNetwork, and public-profile behavior. | Preserves consent/entitlement safeguards and gives release operators the exact remaining checks. |
| `eas.json` | Added the supplied iOS RevenueCat public SDK key to the store-channel `testflight` and `production` profiles only. | TestFlight and App Store builds use Apple/StoreKit sandbox or production; development retains Test Store and no release build can silently use it. |
| `src/services/subscriptionLogic.ts`, `tests/subscription-logic.test.ts`, `tests/ios-release-config.test.ts` | Added fail-closed platform-prefix validation and profile regression coverage. | Prevents a cross-platform public key or Test Store key from initializing RevenueCat in a Release build. |
| `tests/paywall.test.ts`, `src/services/paywallLogic.ts` | Replaced stale price fixture/example references with the agreed $6.99/$69.99 values. | Production prices remain localized StoreKit values, while tests/docs no longer imply obsolete pricing. |

No dependencies were added. The existing SDK-58-compatible `expo-apple-authentication`, `expo-crypto`, `react-native-purchases`, `react-native-google-mobile-ads`, `expo-notifications`, `expo-sqlite`, `expo-secure-store`, and Sentry packages were retained.

### Configuration decisions

- The established bundle identifier is `com.bettereveryday.fitness`; do **not** change it after registration. Its matching Android package is intentionally unchanged. `com.cubyfit.app` would be a reasonable new identifier in a new, unrelated project, but it must not replace the established identifier without an explicit Apple/Clerk/RevenueCat migration plan.
- The established `betterday://` scheme is retained because Clerk browser callbacks and Android development variants depend on it. The iOS build now adds only `webcredentials:clerk.cubyfit.app` for Clerk shared web credentials; it does not add `applinks:` or change existing deep-link behavior.
- iOS build numbers start at `1`; EAS `autoIncrement` is enabled on `testflight` and `production`. Increment the semantic `expo.version` deliberately for each App Store release.
- Portrait, current icon/splash assets, tablet support, light appearance, and current UI styling are preserved.
- `ios.config.usesNonExemptEncryption=false` is based on the present code: standard OS HTTPS/Keychain encryption and SHA-256 hashing only. Reassess before adding custom cryptography or an SDK with non-exempt encryption.

## B. Compatibility status

| Area | Status | Evidence / remaining condition |
| --- | --- | --- |
| Expo and EAS configuration | **PARTIAL** | Resolved config contains name, identifier, scheme, iOS 16.4 target, build number, Apple Sign In, Clerk shared-web-credentials entitlement, privacy reasons, and EAS development/preview/TestFlight/production profiles. Apple signing and store profiles remain untested. |
| iOS native dependencies | **PARTIAL** | All selected libraries are SDK-58-compatible and the iOS JS export succeeds. CocoaPods resolution and compilation require an EAS iOS build. |
| Clerk email/password, verification, recovery, sessions | **PASS (code)** | Existing custom Clerk UI preserves email/password, resend code, MFA email code, recovery, session cache, sign-out, and protected routing. Native-device/Clerk dashboard flow remains untested. |
| Sign in with Apple | **BLOCKED** | Native Clerk hook, nonce handling, entitlement/plugin, `webcredentials:clerk.cubyfit.app`, availability/cancellation handling, Clerk session activation, and onboarding fallback are implemented. Apple dashboard values and hosted credentials are reported complete; confirm Native API/production native-app registration and Associated Domains capability. The release gate remains blocked on verified account-deletion token revocation and physical-iPhone testing. |
| Google authentication | **PARTIAL** | Existing browser SSO path and scheme are cross-platform. iOS requires the matching Clerk native application/redirect configuration and an iPhone test; no native-Google rewrite was made. |
| RevenueCat | **PARTIAL** | The iOS app, Apple products, `default` offering, `$rc_monthly`/`$rc_annual`, `cubyfit_pro` entitlement, public `appl_` key, App Store credentials, and Version 2 notification URLs are reported configured. Store-channel profiles now inject only the iOS key; provider/paywall identity, entitlement, restore, cancellation/pending/error, account-switch, foreground refresh, ad-free Pro, and localized-price code paths are covered. Banking/tax/agreement activation, subscription review metadata, iOS build, sandbox/TestFlight StoreKit validation, and webhook-delivery verification remain. |
| AdMob | **PARTIAL** | Supplied production iOS App ID/unit are bound to all production-channel EAS profiles; non-production iOS remains on Google's sample/test inventory. Existing adult/free-only placement and Pro suppression are unchanged. A native iPhone test is still required. |
| UMP consent | **PARTIAL** | Existing UMP launch/foreground refresh, privacy-options entry point, no-request-before-`canRequestAds`, persistence/cached-state handling, and consent failure gates apply on iOS. Publish/verify the applicable AdMob privacy messages on an iPhone. |
| App Tracking Transparency | **PARTIAL** | ATT is required for IDFA access/tracking, not for non-IDFA ads. The native config has an accurate purpose string and UMP handles the one-time prompt when an AdMob IDFA message is published. Validate both allow/deny behavior and the App Privacy label on a physical iPhone. |
| Apple privacy manifests | **PARTIAL** | Required-reason APIs from installed Expo/React Native manifests were aggregated; the Mobile Ads plugin now adds Google's SKAdNetwork list. RevenueCat, Google Mobile Ads/UMP, Clerk, and Sentry pod manifests must be inspected in the first generated iOS build. |
| SQLite/filesystem | **PASS (code)** | Expo SQLite async APIs, account-scoped filenames, serialized writes/WAL/migrations, deletion, and `expo-file-system` paths are cross-platform. iOS persistence/backup behavior needs device verification. |
| Convex synchronization | **PASS (code)** | Clerk-token authentication, account ownership, sync, and conflict handling are platform-neutral. Network/offline/device lifecycle testing remains needed. |
| Notifications | **PARTIAL** | Local notification permission handling correctly recognizes iOS authorization/provisional status; Android channels remain guarded by `Platform.OS`. Daily/weekly local schedules require iPhone validation. No remote push configuration was added. |
| Account deletion | **PARTIAL / BLOCKED for Apple** | In-app entry, typed confirmation, email reauthentication, Convex deletion, RevenueCat deletion, SQLite/reminder cleanup, session termination, SecureStore receipt cleanup, retries, and subscription-cancellation disclosure are implemented. A new fail-closed Apple release gate exists, but the trusted token-revocation action and live verification must be completed before enabling native Apple sign-in. |
| Sentry | **PARTIAL** | Expo config plugin, native/JS initialization, PII filtering, release/dist, source-map configuration, and environment split exist. An iOS release build must verify dSYM/source-map upload and real crash symbolication. |
| UI compatibility | **PARTIAL** | Existing `SafeAreaProvider`, safe-area insets, iOS keyboard avoidance, scrollable forms, modal keyboard handling, iOS wheel-settling, dynamic sizing, local font assets, and RTL direction were verified in source. Notch, home indicator, keyboard, and small/large iPhone visual checks require hardware/simulator. |
| Android regression testing | **PASS** | Full test suite passes. Android package, profiles, plugins, ad IDs, channels, OAuth scheme, and production conditions were not replaced. |

## C. External configuration checklist after Apple activation

Complete these in order. “Windows” means configuration can be completed from Windows; an iPhone column means a physical device is required to validate the step, not merely to enter dashboard data.

| # | Action / dashboard | Enter or verify | Code dependency | iPhone | Windows |
| --- | --- | --- | --- | --- | --- |
| 1 | Apple Developer — Account / Membership | **Completed per owner:** membership active; Team ID/App ID Prefix is `TA9D227XR9`. Keep it out of Expo public variables. | EAS will select credentials after login. | No | Yes |
| 2 | Apple Developer — Certificates, IDs & Profiles → Identifiers | **Completed per owner:** `com.bettereveryday.fitness` registered with Sign in with Apple as primary App ID. Reconfirm its displayed Prefix is `TA9D227XR9`. | `app.json` already declares the identifier and `usesAppleSignIn`; no code identifier change. | No | Yes |
| 3 | Apple Developer — Identifier capabilities | Enable **Associated Domains** in addition to the already-completed Sign in with Apple capability; do not enable unrelated capabilities. | `app.json` emits `webcredentials:clerk.cubyfit.app`. | No | Yes |
| 4 | App Store Connect — Apps | Create the Cubyfit app using the registered bundle ID, SKU (choose and retain one), primary language/category/age rating. | Required before store/TestFlight distribution; not represented in source. | No | Yes |
| 5 | Clerk — Native applications + SSO connections | Confirm the **production** instance has Native API enabled and an iOS native app registered with App ID Prefix `TA9D227XR9` plus `com.bettereveryday.fitness`; confirm Apple is enabled for both sign-up and sign-in. The owner reports custom Apple credentials, Services ID `com.bettereveryday.fitness.auth`, domain, and return URL are complete. | Existing `useSignInWithApple()` flow needs the native registration; hosted credentials alone do not prove native setup. | Yes | Yes |
| 6 | Apple Developer — Private Email Relay; Clerk — Email source | **Completed per owner.** Verify delivery to a first-time Hide My Email identity; never place Team ID, Key ID, `.p8`, or client secret in Expo variables. | Required if Clerk emails private relay addresses. | Test recommended | Yes |
| 7 | Apple / Clerk / Convex — Apple deletion revocation design | Get Clerk's written confirmation for revocable native-Apple provider token retrieval and matching client-ID selection. Then implement/test the ordered Convex server action using only Convex secrets and Apple `/auth/revoke`; validate with a real test user before setting the two iOS Apple gates true. | **Do not enable iOS Apple sign-in until this is resolved.** The current UI/config gate enforces this. | Yes, final validation | Partly |
| 8 | App Store Connect — Agreements, Tax, and Banking | **Pending:** the Paid Apps Agreement is signed but not fully active; add US tax information and resolve Apple’s missing CIH bank-branch entry before banking is accepted. | Required before paid subscriptions can be sold. | No | Yes |
| 9 | App Store Connect — Subscriptions | **Products exist:** `cubyfit_pro_monthly` ($6.99 US) and `cubyfit_pro_annual` ($69.99 US). Complete subscription group/localizations, availability, review screenshot, required metadata, and any configured introductory offer details; do not claim a trial unless Apple actually supplies it. | Current paywall reads localized store price/duration and only advertises a verified eligible free introductory phase. | Sandbox test | Yes |
| 10 | RevenueCat — Project / Apps / Products / Offerings | **Configured per owner:** the iOS app, Apple IAP/App Store Connect API credentials, Version 2 production/sandbox server notifications, products, `default` offering, standard monthly/annual packages, and `cubyfit_pro` entitlement. The `testflight`/`production` profiles embed the supplied public iOS key. Confirm product mappings, customer-transfer behavior for Clerk IDs, and webhook events with a sandbox purchase. | `SubscriptionProvider` selects the platform key and all entitlement access remains failure-closed until CustomerInfo confirms it. | Yes | Yes |
| 11 | AdMob — Apps; Privacy & messaging | **Completed in code:** iOS App ID/unit are set in TestFlight/App Store EAS profiles and AdMob frequency cap is 1 impression/10 minutes. Publish/verify UMP messages; publish an IDFA message if using personalized/IDFA ads; add test devices and verify any mediation configuration. | Store iOS config fails without both IDs; every internally distributed build remains on sample/test inventory. | Yes | Yes |
| 12 | Sentry — Project / EAS environment | Add Sentry DSN to production environment if not already there; use sensitive `SENTRY_AUTH_TOKEN`, plus `SENTRY_ORG`/`SENTRY_PROJECT`, only in EAS. Verify privacy scrubbing and symbol uploads. | Existing plugin reads source-map credentials only at build time. | Yes | Yes |
| 13 | Expo/EAS — Credentials and environments | Configure separate `development`, `preview`, and `production` environment values, log into the correct Expo account, and allow EAS to create/select iOS certificates/profiles. Keep public vs sensitive visibility correct. | `eas.json` development/preview/testflight/production profiles are ready. | Registered device for internal install | Yes |
| 14 | EAS — First iOS development build | Run `npx eas-cli@latest build --profile development --platform ios`; install only on registered tester device. Then use `npx expo start --dev-client`. | Verifies pods, Info.plist, entitlement, native modules, Clerk/RevenueCat/AdMob linking. | Yes | Yes |
| 15 | EAS / App Store Connect — TestFlight | Run `npx eas-cli@latest build --profile testflight --platform ios`; submit only after internal checks. Add internal testers first, then external testers/review if needed. | Uses production channel and build-number auto-increment; requires real iOS AdMob/RevenueCat values. | Yes | Yes |
| 16 | Physical-device test matrix | Test a new and returning email/Google/Apple user, Hide My Email, cancelled auth, onboarding/18+ and legal gates, deletion/retry, subscription/restore/cancel/pending/expiry, ad consent/ATT denial, reminders/time zones, account switching, offline sync, dark/light/system settings, small/large/notched devices, French/English/Arabic/RTL. | Required evidence before release; no code substitute. | Yes | No |
| 17 | App Store Connect — App Privacy and listing | Complete privacy labels from the inventory below, privacy policy/terms URLs, subscription disclosures, screenshots, support URL, review notes/test account, age rating, and export-compliance confirmation. | Paywall already surfaces actual localized price, billing cadence, auto-renewal, restore, and legal links once real URLs are configured. | Screenshot capture | Yes |
| 18 | App Store review submission | Submit only after TestFlight/device results are signed off; answer export compliance and provide reviewer steps. | No code change. | No | Yes |

Official references: [Expo SDK 58 support matrix](https://docs.expo.dev/versions/v58.0.0/), [Expo app configuration](https://docs.expo.dev/versions/v58.0.0/config/app/), [Clerk native Apple for Expo](https://clerk.com/docs/expo/guides/configure/auth-strategies/sign-in-with-apple), [RevenueCat Expo setup](https://www.revenuecat.com/docs/getting-started/installation/expo), [Google iOS UMP](https://developers.google.com/admob/ios/privacy), and [Apple account/token revocation guidance](https://developer.apple.com/documentation/technotes/tn3194-handling-account-deletions-and-revoking-tokens-for-sign-in-with-apple).

## D. Environment variable inventory

Values are intentionally omitted. “Public” means bundled into the JavaScript/native configuration and must never contain a secret.

| Variable | Scope | Public/secret | Source | State |
| --- | --- | --- | --- | --- |
| `EXPO_PUBLIC_CONVEX_URL` | Shared | Public deployment URL | Convex | Existing; development/production are validated against known deployments. |
| `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY` | Shared | Public | Clerk | Existing; build fails closed on mismatched environment. |
| `EXPO_PUBLIC_CLERK_APPLE_ANDROID_OAUTH_ENABLED` | Android | Public feature gate | Clerk configuration | Existing. |
| `EXPO_PUBLIC_CLERK_APPLE_IOS_NATIVE_ENABLED` | iOS | Public feature gate | Clerk native Apple configuration | Keep false until production Native API registration, Associated Domains capability, and real-device validation are complete. |
| `EXPO_PUBLIC_CLERK_APPLE_IOS_DELETION_REVOCATION_VERIFIED` | iOS | Public release gate, not a secret | Release owner after a tested Convex/Apple revocation workflow | New; false by default. Required alongside the native flag; production config fails if native Apple is enabled without it. |
| `EXPO_PUBLIC_CLERK_APPLE_IOS_DEVELOPMENT_TESTING_ENABLED` | Local Metro dev client only | Public temporary test switch, not a secret | Developer operating the development client | Effective only with `__DEV__` and the `development-client` runtime; ignored by standalone/release binaries and never substitutes for revocation verification. |
| `EXPO_PUBLIC_REVENUECAT_TEST_KEY` | Development | Public SDK key | RevenueCat Test Store | Existing development-only value. |
| `EXPO_PUBLIC_REVENUECAT_IOS_DEVELOPMENT_API_KEY` | iOS development client | Public SDK key | A separate RevenueCat development iOS app/project | Optional. When present and `appl_`-prefixed it is used instead of Test Store for Apple sandbox tests; it must never be the TestFlight/production key. |
| `EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY` | Android production | Public SDK key | RevenueCat | Existing/pending dashboard verification. |
| `EXPO_PUBLIC_REVENUECAT_IOS_API_KEY` | iOS store-channel release | Public SDK key | RevenueCat iOS app | Configured directly in `testflight` and `production` EAS profiles; use the supplied `appl_` value only. Debug development uses the Test Store key. |
| `EXPO_PUBLIC_REVENUECAT_ENTITLEMENT_ID` | Shared | Public config | RevenueCat | Optional only when equal to established `cubyfit_pro`; code has safe default. |
| `GOOGLE_ADMOB_APP_ID` | Android native build | Public identifier | AdMob | Existing required configuration. |
| `GOOGLE_ADMOB_AD_UNIT_ID` | Android | Public identifier | AdMob | Existing required configuration. |
| `GOOGLE_ADMOB_IOS_APP_ID` | iOS native Store build | Public identifier | AdMob | Configured in `testflight` and `production` EAS profiles; internal profiles force Google's sample App ID. |
| `GOOGLE_ADMOB_IOS_AD_UNIT_ID` | iOS Store build | Public identifier | AdMob | Configured in `testflight` and `production` EAS profiles; internal profiles use Google's official test interstitial. |
| `CUBYFIT_ADMOB_BUILD_CHANNEL` | Shared build-time | Non-secret build flag | EAS profile | Existing; `production` protects release path. |
| `EXPO_PUBLIC_ADMOB_PRODUCTION_ADS_ENABLED` | Shared | Public switch | EAS environment | Keep false except verified production release. |
| `EXPO_PUBLIC_CUBYFIT_ADMOB_TESTING` | Internal/dev | Public switch | EAS profile | Existing. |
| `EXPO_PUBLIC_UMP_DEBUG_EEA`, `EXPO_PUBLIC_UMP_TEST_DEVICE_ID` | Internal/dev | Public test-only config | AdMob test device | Optional; do not ship as production behavior. |
| `EXPO_PUBLIC_SENTRY_DSN` | Shared | Public ingestion DSN | Sentry | Existing. |
| `SENTRY_ORG`, `SENTRY_PROJECT` | Build-time | Non-secret IDs | Sentry | Existing/pending production environment review. |
| `SENTRY_AUTH_TOKEN` | Build-time | **Secret** | Sentry | Store sensitive in EAS only; never prefix `EXPO_PUBLIC_`. |
| `EXPO_PUBLIC_TERMS_URL`, `EXPO_PUBLIC_PRIVACY_URL` | Shared | Public URLs | Production website/legal team | Required before release; paywall hides unset placeholders. |
| `CUBYFIT_VALIDATE_PRODUCTION_CONFIG`, `CUBYFIT_VALIDATE_IOS_CONFIG` | Local preflight | Non-secret local flags | Developer | Never commit/set in a distributable runtime. |

No Apple Team ID, App ID Prefix, Services ID, Key ID, private key, Apple client secret, App Store Connect key, RevenueCat secret key, Cloudflare secret, Clerk secret, or Sentry auth token belongs in an `EXPO_PUBLIC_` variable or source file.

## E. Privacy and required-reason API inventory

### Required-reason APIs

The installed manifests found locally were inspected. The app-level manifest now aggregates:

| Category | Reasons | Evidence |
| --- | --- | --- |
| UserDefaults | `CA92.1` | `expo-constants` / `expo-notifications` privacy manifests. |
| File timestamps | `C617.1`, `0A2A.1`, `3B52.1` | React Native, Expo Application, Expo FileSystem manifests; app uses local food-catalog files and assets. |
| Disk space | `E174.1`, `85F4.1` | Expo FileSystem manifest; `foodCatalog.ts` checks available space before downloads/install. |
| System boot time | `35F9.1` | React Native timing/Boost manifest. |

This aggregation is needed because static CocoaPods are not always fully recognized in Apple’s report. It is not a claim that third-party pod manifests are complete. Inspect the generated `PrivacyInfo.xcprivacy` and Xcode privacy report from the first iOS build, especially for Clerk, RevenueCat, Google Mobile Ads/UMP, and Sentry.

### Preliminary App Store privacy disclosure inventory

| Component | Data / destination | Linked to identity? | Tracking? | Disclosure verification needed |
| --- | --- | --- | --- | --- |
| Cubyfit + Convex | Clerk user ID, profile name/date of birth/language/legal acceptance, habits, workouts, nutrition, weight/measurements, routines, goals, preferences, sync records; sent to Convex for app functionality. | Yes | No app-side tracking observed. | Confirm retention, backups, and exact deployed Convex logging. |
| Clerk | Email/password/authentication factors, provider identity, session/device/security metadata; sent to Clerk. | Yes | Not observed as advertising tracking. | Confirm enabled Clerk telemetry, social providers, and Apple relay behavior. |
| RevenueCat | Clerk ID as App User ID, store purchase/subscription/entitlement metadata; sent to RevenueCat. | Yes | No app-side advertising tracking observed. | Confirm RevenueCat analytics/integrations and configured data use. |
| Google Mobile Ads + UMP | SDK can collect device identifiers, IP/device diagnostics, consent choices, and ad interaction data; ad requests are only after UMP permits and only for adult/free users. | Potentially | **Potentially yes** under Apple’s third-party advertising SDK definition. | Final AdMob configuration, mediation, privacy message, ATT outcome, and Google’s current App Privacy guidance. |
| Sentry | Sanitized error area/release/environment; SDK may collect crash/device/runtime metadata. `sendDefaultPii` false, screenshot/view hierarchy off, navigation data removed. | Not intentionally, but inspect SDK defaults. | Not observed as ad tracking. | Confirm Sentry project settings, sampling, IP handling, and final SDK manifest. |
| SQLite / bundled food catalog | Profile-associated local database, offline fitness/nutrition data, catalog files. | Local identity scope only. | No. | Device-only storage; assess iOS backup behavior on real device. |
| SecureStore / Clerk token cache | Session credentials and short pending-deletion receipt in iOS Keychain. | Yes, local. | No. | Keychain can survive uninstall/reinstall with same bundle ID; server deletion/sign-out must remain authoritative. |
| Expo notifications | Reminder schedule/content stored locally and delivered locally. | Local account scope. | No. | No remote push token collection in current code. |
| Cloudflare catalog gateway | Authenticated full-food-catalog download request and normal network metadata. | Potentially through auth. | No observed advertising tracking. | Confirm gateway logs/retention and authentication headers. |

The App Privacy label must be completed from actual dashboard settings and current vendor disclosures, not this source-only inventory.

## F. Account deletion and subscription notes

- The app has a visible in-app deletion entry, a permanent confirmation phrase, recent email-code reauthentication, Convex job tracking/retry, RevenueCat customer cleanup, Clerk deletion, SQLite cleanup, reminder cancellation, sign-out, and persistent cleanup receipts.
- Account deletion is clearly distinct from store subscription cancellation. The app links to the store management URL when supplied and states that deletion does not cancel an App Store or Google Play subscription.
- There is an unresolved App Store risk for Sign in with Apple: Apple expects associated tokens to be revoked during account deletion. The present Clerk native flow owns the token exchange and this codebase does not retain Apple refresh/access tokens. Do not add a client-side revocation attempt or Apple private key. The UI and production configuration now fail closed until a supported, tested Convex/Clerk/Apple workflow is verified.

## G. Validation performed

| Check | Result | Notes |
| --- | --- | --- |
| Resolved Expo native config | **PASS** | Production iOS resolution contains the supplied App ID, embedded interstitial unit, delayed app measurement, ATT purpose text, and 50 Google SKAdNetwork identifiers. Internal iOS resolution substitutes Google's sample App ID even when production identifiers are present. |
| iOS production configuration guard | **PASS** | Production iOS remains fail-closed without required IDs; TestFlight/App Store profiles supply the real public IDs. `production-smoke` is explicitly an internal-test profile and cannot use live iOS inventory. The Apple deletion-revocation guard remains enforced. No cloud build was started. |
| Focused AdMob/UMP/config tests | **PASS** | `ad-manager`, iOS release-config, and social/AdMob-build tests: 3 files, 30 tests passed. This includes official iOS test inventory, Pro suppression, UMP/privacy choices, production profile values, and the internal-smoke test guard. |
| Focused RevenueCat/paywall/deletion/config tests | **PASS** | 5 files; 57 tests passed. Covers Test Store vs iOS/Android release-key selection, cross-platform key rejection, entitlement/account isolation and expiry, offering-package mapping, localized-price disclosure logic, cancellation/pending/error messaging, account deletion, Pro ad suppression, and TestFlight/production EAS profile values. |
| Full automated suite | **PASS** | 81 files; 729 passed, 1 skipped. |
| Expo Doctor | **PASS** | 20/20 checks passed. |
| TypeScript | **PASS** | `npm run typecheck` / `tsc --noEmit` completed with confirmed exit code 0 and no diagnostics (the result-file-backed invocation was needed because the foreground command host does not return its exit code). |
| Lint | **PASS** | `expo lint` completed with exit code 0. |
| EAS RevenueCat iOS profile resolution | **PASS** | A direct profile-resolution check confirms `testflight` and `production` use the supplied `appl_` key with production/store settings; development, preview, catalog-offline, and production-smoke profiles omit it. A client credential-boundary check found no RevenueCat secret or Apple server credential in mobile configuration. |
| iOS JavaScript export | **PASS with warnings** | `expo export --platform ios --output-dir .expo/ios-revenuecat-final` generated a Hermes iOS bundle using the TestFlight iOS public-key path. Metro repeated Expo Router’s existing package-export fallback warning; export succeeded. This is not an iOS native build or StoreKit test. |
| Android JavaScript export | **PASS with warnings** | `expo export --platform android --output-dir .expo/android-revenuecat-final` generated an Android JavaScript bundle with the same existing Expo Router package-export fallback warning. This is not Android native compilation. |
| EAS/Apple signing/build | **BLOCKED** | Not started by instruction. Apple membership is active, but an EAS iOS build, credentials/provisioning selection, and StoreKit sandbox validation remain deliberately unperformed. |
| Native iOS compile/CocoaPods | **BLOCKED** | Requires an EAS iOS build. |
| Physical iPhone, Apple auth, StoreKit, ATT, UMP, local notifications | **BLOCKED** | Requires device and dashboard setup. |

The temporary successful exports and the confirmed TypeScript result are retained under `.expo/` (including `ios-export-validation`, `ios-apple-finalization`, `android-apple-finalization`, `ios-admob-final`, `android-admob-final`, `ios-revenuecat-final`, `android-revenuecat-final`, and `validation/`) because the execution environment blocked cleanup of generated files. They are ignored validation artifacts, not release deliverables.

## H. Remaining risks and release gate

### Resolved locally

- iOS-specific EAS profile coverage, build-number strategy, iOS deployment target, display name, encryption declaration, required-reason API aggregation.
- iOS test/production AdMob separation with a production fail-closed guard.
- Existing source audit found no Android-only SQLite/filesystem path, notification channel, keyboard, safe-area, lifecycle, font, or deep-link behavior that requires an iOS rewrite.

### Must be resolved before enabling Apple authentication or shipping

1. Confirm production Clerk Native API/iOS app registration and enable Apple Associated Domains capability, then create the first signed development build and perform physical-device verification.
2. Apple Sign In token revocation on account deletion: obtain Clerk confirmation, implement and live-test the trusted server responsibility, then enable both iOS Apple gates.
3. Complete the outstanding Paid Apps Agreement activation, US tax/banking resolution, subscription localization/review metadata/availability, then verify Apple product-to-`cubyfit_pro` behavior, restore/transfer policy, pending purchase, expiry, localized disclosures, and Version 2 server-notification delivery on an iPhone.
4. Publish/verify iOS UMP message(s), an IDFA message if using personalized ads, final App Privacy declaration, and an iPhone test of test ads, live-production identifiers, ATT, privacy options, Pro suppression, and frequency caps.
5. First EAS iOS build’s pod/privacy report, Sentry dSYM/source-map upload, and crash symbolication.
6. iPhone UI/notification/offline/sync/account-switch/deletion/RTL test matrix and TestFlight review.

### Potential App Review risks

- Enabling Sign in with Apple without a verified deletion-token revocation path.
- Incomplete App Privacy label or third-party privacy manifest report.
- Missing subscription product review metadata, legal URLs, restored purchase validation, or pricing/trial disclosure evidence.
- Enabling live ads without completed UMP/ATT and age-appropriate AdMob settings.
- Treating a JS export as native iOS compatibility evidence.

