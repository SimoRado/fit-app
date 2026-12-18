# Cubyfit release environment matrix — updated 18 December 2026

Source: `eas.json`, `app.config.js`, `app.json`, `src/state/subscriptions.tsx`, and read-only `eas env:list` for development, preview and production. Values below are classified, not printed. EAS dashboard settings can change after this audit.

| Build profile | Distribution / EAS environment | Clerk / Convex | RevenueCat | AdMob | Sentry | Legal URLs | App ID / diagnostics |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `development` | Internal dev client / development | Development `pk_test_` / `greedy-scorpion-117` | Test Store `test_` | Official test inventory; internal test controls | DSN present; internal environment | `cubyfit.app/privacy`, `/terms` | iOS/Android `com.bettereveryday.fitness`; development diagnostics gated |
| `preview` | Internal / development | Development `pk_test_` / `greedy-scorpion-117` | Test Store `test_` through the Development EAS environment, including release JS bundles | Official test inventory; live ads disabled | DSN present; internal environment | Same URLs | Same ID; internal controls available |
| `testflight` | Store / production | Production `pk_live_` / `different-cat-438` | iOS `appl_` supplied by profile; Apple sandbox transactions under the production RevenueCat app | Production native iOS App ID; JS live ads disabled by production environment, official test ad unit selected | Production DSN present; production environment | Same URLs, currently stale live text | Same iOS ID; no development controls |
| `production` | Store / production | Production `pk_live_` / `different-cat-438` | iOS `appl_` supplied by profile; Android `goog_` present in EAS environment | Production native IDs; JS live ads currently disabled | Production DSN present; production environment | Same URLs | Same IDs; no development controls |
| `production-smoke` | Internal / production | Production `pk_live_` / `different-cat-438` | Production platform key from EAS environment/profile | Explicit internal test inventory and live ads disabled | Production DSN; production environment | Same URLs | Same ID; internal smoke only |

`preview` now uses Development Clerk, Convex and RevenueCat Test Store together. It is not proof of Production account or billing behavior. `production-smoke` intentionally connects to production customer systems, so use only dedicated disposable accounts. TestFlight uses real Production Clerk/Convex identities and data; Apple sandbox billing is a transaction environment, not a separate customer database. Keep tester accounts isolated from owner/customer accounts.

Production EAS has `EXPO_PUBLIC_CLERK_APPLE_IOS_NATIVE_ENABLED=false` and `EXPO_PUBLIC_CLERK_APPLE_IOS_DELETION_REVOCATION_VERIFIED=false`. `src/ui/SocialAuth.tsx` therefore does not offer working native Apple sign in in a release build. Enable only after the Apple deletion token-revocation path and native flow are verified. The production iOS RevenueCat key comes from `eas.json`, rather than the EAS production variable list. Both are public SDK keys.

`app.config.js` rejects a Production Clerk/Development Convex mix on the build worker, rejects Test Store or development iOS RevenueCat keys in production, validates platform key prefixes, and validates required native AdMob IDs. `src/app/_layout.tsx` repeats Clerk/Convex pairing checks at runtime. A local `.env.local` uses Development settings and is Git ignored; EAS production build variables must be checked on the actual worker/final IPA. Production private Convex variables and provider dashboard mappings were not visible through EAS environment listing.

## Read-only verification still required

1. Inspect the resolved worker configuration and final IPA for each release profile, including URL scheme `betterday`, associated domain `webcredentials:clerk.cubyfit.app`, capabilities, privacy manifests, image assets and no Test Store key. Never print private values.
2. Confirm Clerk Production issuer matches Convex Production `CLERK_FRONTEND_API_URL`, its JWT template has application ID `convex`, and OAuth callback domains/URLs match the installed bundle.
3. Confirm RevenueCat project/app mapping, Apple product attachments, sandbox transfer override, restore behavior and Apple credentials. TestFlight testers share the production RevenueCat customer namespace keyed by Clerk user ID.
4. Confirm Sentry project, alerting, quota and source-map upload for the build version/build number; `SENTRY_AUTH_TOKEN` is present in the EAS production variable inventory as a secret.
5. Confirm AdMob UMP/ATT messaging and test-device strategy on actual iPhones. The current TestFlight config uses official test ads while JS live ads remain disabled.
