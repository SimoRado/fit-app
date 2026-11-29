# Cubyfit — Codebase Audit and Refactor Report

Date: 2026-11-27 · Branch: `working` · Baseline commit: `911a782` (clean working tree at start)
Scope: repository-wide audit with local, non-destructive fixes. Nothing was deployed, built, committed or pushed.

---

## A. Executive summary

The codebase is in good health for release testing. Every automated check passed before any change. All public Convex functions apart from two deliberate exceptions (both below) take the owner from the verified identity. Sync is idempotent and owner-scoped. Timers and listeners clean up correctly, and development diagnostics are already gated behind `__DEV__`.

**Repaired**

1. **Root layout failed by throwing at module scope.** On an invalid or mismatched configuration, `src/app/_layout.tsx` threw during module evaluation. When a route module fails to load, Expo Router warns `Route "./…" is missing the required default export` and then crashes in `fromImport` reading `ErrorBoundary` of `undefined`. That fits error groups A and B from the testing logs. The layout now fails closed without throwing: the same checks and messages, no Clerk or Convex client created, a static error screen, and a Sentry event.
2. **Dead code.** I removed code proven unreachable: one orphaned UI component and eight unused exports, 126 lines in total.
3. **Tests.** I added regression tests for both changes.

**Remaining**

- **Upgrades:** seven Expo patch-version upgrades (owner approval).
- **Server-side Pro limits:** not enforced (product decision).
- **Remote catalog download path:** now unreferenced (owner decision).
- **Device checks:** the log-dependent items below.

**Note on evidence.** The Metro log mentioned in the request was not attached and is not in the repository. The log error groups were therefore investigated from source and library code. Where a conclusion depends on the log, this report says so.

---

## B. Baseline (before any change, commit `911a782`)

| Check | Result |
|---|---|
| `git status` | Clean working tree on `working`; one older stash (`safety snapshot before Working-to-master merge`) left untouched |
| `npx tsc --noEmit` | Pass |
| `npx tsc --noEmit -p convex/tsconfig.json` | Pass |
| `npx expo lint` | Pass (0 errors, 0 warnings) |
| `npx vitest run` | 78 files · **701 passed, 1 skipped, 0 failed** |
| `npm ci --dry-run --ignore-scripts` | Pass (lockfile consistent) |
| `npx expo install --check` | Fails: 7 packages one patch behind the SDK 58 expected range (section H) |
| `npx expo-doctor` | 19/20; the failure is the same version check |

---

## C. Bugs and error groups

### C1. Root layout threw from module scope during configuration checks — **High (dev clarity) / Medium (release UX)** — fixed

- **Root cause.** `src/app/_layout.tsx` ran `throw new Error(...)` at module scope for:
  - missing configuration;
  - a Clerk/Convex environment mismatch;
  - a test Clerk key in a production build;
  - the wrong Convex deployment for production or internal builds.

  A root route that throws while loading leaves Expo Router with an undefined route module. In development, `validateRouteTreeExports` warns `missing the required default export`. `useScreens.fromImport` then destructures `{ ErrorBoundary }` from `undefined`, giving `Cannot read property 'ErrorBoundary' of undefined`. I confirmed this in `node_modules/expo-router/build/getRoutesCore.js` and `useScreens.js`. In a release build the same condition crashes on launch with no message.
- **Fix.** The checks moved into `configurationError()`. The messages and checks are unchanged, including `validateCubyfitAuthConfiguration`. On failure:
  - no `ConvexReactClient` or `ConvexHttpClient` is constructed;
  - no `ClerkProvider` mounts;
  - `Root` renders a static *"Cubyfit cannot start"* screen, with the detail shown only in development;
  - the error is sent to Sentry.

  The app still fails closed. `ErrorBoundary` is still exported.
- **Files.** `src/app/_layout.tsx`.
- **Evidence and validation.** Typecheck, lint and the suite pass. The new `tests/audit-regressions.test.ts` asserts no module-scope throw, all four messages kept, no client created before the guard, and the boundary still exported.
- **Pending.** Confirm against the original log. If the cascade appeared while the configuration was valid, the trigger was something else; see C2.

### C2. Many routes "missing default export" plus "ExpoContext … is closed" (SQLite, Application) — **diagnosed, not reproducible without the log**

- **What the code shows.** Expo Router reports every route this way whenever a module shared by the route tree fails to load, or when it re-evaluates route modules in a JS runtime that is being torn down. "The ExpoContext of … is closed" is raised when JavaScript from a previous runtime calls a native module after a reload or Fast Refresh, or after a fatal error. These are **secondary symptoms**, not storage bugs.
- **Checked and found correct:**
  - every `setInterval` (Home/Habits clock, workout timers, sync loop, deletion reconcile loop, AdMob test screen) and every `AppState` listener is cleared on unmount;
  - the exercise catalog warm-up is deferred 1.5 s and tied to the active account (`src/data/db.ts`);
  - AdMob is loaded with a dynamic `import()`;
  - no native module does work at import time apart from `Notifications.setNotificationHandler`, which is the documented pattern.
- **Not changed.** The SQLite storage layer. Nothing points to it as a primary failure.
- **Next step.** Reproduce with the log. If the cascade happens on Expo Go only, check the Expo Go limitations in C4. In a Development APK, capture the **first** red-box error before the cascade.

### C3. Reanimated "Reading from `value` during component render" — **not located in app code**

- **Search.** I statically checked every `.value` read in `src/`. All of them sit inside `useAnimatedStyle` or `useAnimatedProps` worklets, `useEffect` bodies, gesture worklets or event callbacks:
  - the tab bar, `SwipeDeck`, `PageReveal`, the horseshoe ring;
  - `MotionPressable` and `TapPressable`, the segment thumbs, `BottomSheet`.

  No JSX or render-body reads were found, and no animated style is passed to a component that flattens styles during render.
- **Action.** No change; the warning was not suppressed. To locate it, reproduce in a Development APK with a JS debugger attached and read the warning's stack. It may come from a library.

### C4. Expo Go limitations (expected, not bugs)

These are environment limits, not bugs, so they are not treated as defects:
- RevenueCat Browser Mode;
- Google and Apple OAuth unavailable (the UI already explains this);
- expo-notifications warnings;
- "Reload with no connected app" from Metro.

---

## D. Refactoring

This round added no new abstractions. The shared-utility work from the preceding UI tasks already covers the main duplication:
- `MOTION` timings, `useSegmentThumb`, `TapPressable`;
- `progressAccess`, `homeWeek`, `onboardingProfile`.

Reviewed and kept as they are:
- **Premium checks:** `calendarAccess` and `progressAccess` share the same calendar-month model, but their APIs differ: a month for calendars, a period/offset for Progress. Merging them adds coupling for no behaviour gain.
- **Date helpers:** `core/date`, `dateInput` and `ui/dates` serve different layers (storage keys, form parts, locale formatting).

Interfaces, storage keys, schemas and data formats are unchanged.

---

## E. Cleanup

Method: a scripted scan of every module and exported name in `src/`, `shared/` and `cloudflare/`, against all source, tests, scripts, plugins and config files. Each hit was then checked by hand for routes, dynamic imports, docs and tests.

**Confirmed unused, removed** (non-destructive; git history keeps them)

| Item | Evidence |
|---|---|
| `src/ui/CatalogManagerSheet.tsx` (whole file) | Not imported anywhere and not a route. `tests/foodCatalog.test.ts` asserts the Nutrition screen does *not* use it; it was superseded by the bundled offline catalog (commit `9812733`) |
| `formatDayMonthYear` (`core/dateInput.ts`) | 0 references |
| `HABIT_CATEGORIES` (`core/habitExtras.ts`) | 0 references |
| `nutritionEnabled`, `setNutritionEnabled` (`data/nutrition.ts`) | 0 references. **The `nutrition_preferences` table and its data are untouched** |
| `dateFieldValid` (`ui/DateField.tsx`) | 0 references |
| `LegalLinks` (`ui/LegalAgreements.tsx`) | 0 references; legal links are rendered by the acknowledgment components |
| `getActiveAppearance`, `shadows` (`ui/theme.ts`) | 0 references |
| `sendDevelopmentTestEvent` (`core/monitoring.ts`) | 0 references; a dev-only Sentry test helper not mentioned in `SENTRY_SETUP.md` |

Imports orphaned by these removals were also removed: `isoFromParts`, `Link` and `linkStyle`.

**Potentially unused — owner decision**

- **Remote food-catalog update path.** In `src/data/foodCatalog.ts`: `fetchCatalogManifest`, `installFullCatalog`, `removeFullCatalog`, `cancelCatalogDownload`, `catalogStatus`. In `catalogProtection.ts`: `catalogVersionNumber` and `needsLargeDownloadConfirmation`. Since the sheet was removed, nothing in the app calls them. They are the client side of the Cloudflare catalog gateway and contain auth and checksum logic. Keep them if remote catalog updates are planned; otherwise remove them together with the gateway.
- **`@edge-runtime/vm` (devDependency).** Unused: there is no Vitest config or environment pragma. It is kept because convex-test recommends the edge-runtime environment; switching the Convex tests to it is optional.
- **Tracked QA screenshots** in `qa-screenshots/` and `home-polish-device-screenshots/` (9 files, ~2.7 MB): candidates to move out of the repo.
- **About 110 exports used only inside their own file**, mostly types and constants. The `export` keyword is harmless, and removing it would only add churn, so they were left.

**Must preserve**

- **Native and peer dependencies:** `@react-native-masked-view/masked-view` (expo-router native dependency, needs to be direct for autolinking); `react-dom` and `react-native-web` (the `web` script); `expo-linking` (expo-router peer).
- **Generated and native output (ignored):** `android/` (1.5 GB, generated), `builds/` (2.0 GB, ignored), `build/catalog` (311 MB, ignored catalog build output), `dist-android/` and `dist-ios/`. All are ignored by git and regenerable; **none were deleted**.

---

## F. Performance

- **No measurements this round.** No before/after numbers are claimed; the timing log was not available.
- **Static review.**
  - The heavy catalog work is already deferred (exercise catalog 1.5 s after the account opens; food catalog opened on first use).
  - Tabs are preloaded after Home's first content.
  - Skeletons pulse once per screen on the UI thread.
  - Search runs locally, without a debounce.
- **Next step.** Repeat cold and warm starts on the Redmi device using the existing `[perf]` markers (dev builds only), and compare tab first-frame times.

---

## G. Security (no secrets read or printed)

- **Convex authorization.** I scanned all 32 functions. Every public query, mutation and action derives the owner from `ctx.auth` (`requireOwner`, `requireAuthenticatedOwner` or `getUserIdentity`). The deliberate exceptions:
  - `health.ping` returns a constant;
  - `accountDeletion.completionStatus` needs a 72-character unguessable receipt and returns only `{ completed: true }`.
- **Sync** (`convex/sync.ts`) is safe:
  - operation IDs are idempotent, and a reused ID with different data is rejected;
  - parent, custom-food and exercise ownership is verified;
  - the profile birth date is locked to the eligibility record.
- **Eligibility.** 18+ and the current Terms/Privacy versions are enforced on the server; an earlier age rejection blocks acceptance.
- **Credentials.** Existing tests keep server-only secret names out of client source and `.env.example`. A scan of this diff for keys, JWTs and bearer tokens found nothing.
- **Configuration.** The Development/Production pairing (Convex URL ↔ Clerk key prefix and issuer) is still enforced before any client exists (C1).
- **Gap, reported not changed: server-side Pro enforcement.** Free/Pro limits (habit and routine counts, history visibility) are enforced only on the client from RevenueCat state. Convex does not check entitlements, so a modified client could sync more records than the Free plan allows. This affects plan limits only, not other users' data. Closing it would need a RevenueCat webhook or entitlement mirror in Convex. That is a product and architecture decision and needs a Development deployment.

---

## H. Dependencies

- **No packages added, removed or upgraded.** The lockfile is unchanged; `npm ci --dry-run` passes.
- **Expected by SDK 58 but behind (patch versions):**

| Package | Installed | Expected |
|---|---|---|
| `expo` | 58.0.26 | ~58.1.0 |
| `expo-router` | 58.0.32 | ~58.0.33 |
| `expo-auth-session` | 58.0.19 | ~58.0.20 |
| `expo-crypto` | 58.0.8 | ~58.0.9 |
| `expo-dev-client` | 58.0.21 | ~58.0.22 |
| `expo-file-system` | 58.0.14 | ~58.0.15 |
| `@sentry/react-native` | 8.28.0 | ~8.28.1 |

  `npx expo install --fix` would align them. Several have native code, so **a new Development APK is needed afterwards**. They were left for your approval as a separate step.
- **Native rebuild for this round's changes:** not required (JavaScript only).

---

## I. Testing (after changes)

| Check | Result |
|---|---|
| `npx tsc --noEmit` | Pass |
| `npx tsc --noEmit -p convex/tsconfig.json` | Pass |
| `npx expo lint` | Pass (0 errors, 0 warnings) |
| `npx vitest run` | 79 files · **707 passed, 1 skipped, 0 failed** (+6 new tests in `tests/audit-regressions.test.ts`) |
| `npm ci --dry-run --ignore-scripts` | Pass |
| `git diff --check` | Pass (only Git's informational LF→CRLF notices) |
| `npx expo install --check` / `expo-doctor` | Same pre-existing patch-version gap (19/20) |
| Device smoke tests | **Not performed**; no device or Development Client was connected to this session |

**Changed files:** `src/app/_layout.tsx`, `src/core/dateInput.ts`, `src/core/habitExtras.ts`, `src/core/monitoring.ts`, `src/data/nutrition.ts`, `src/ui/DateField.tsx`, `src/ui/LegalAgreements.tsx`, `src/ui/theme.ts`; deleted `src/ui/CatalogManagerSheet.tsx`; added `tests/audit-regressions.test.ts` and this report. Net change: +42 / −126 lines in source.

---

## J. Remaining work (ranked)

**High**
1. **Reproduce the Metro log groups** (C2, C3) in a Development APK and capture the first fatal error and the Reanimated warning's stack. *Needs: device verification.*
2. **Server-side Pro enforcement gap** (G). *Needs: owner approval, design, a Development Convex deployment.*

**Medium**
3. **Align the seven SDK patch versions** (H). *Needs: owner approval, then a new Development APK and device verification.*
4. **Decide on the remote catalog update path** (E). *Needs: owner decision; if removed, also retire the Cloudflare gateway route.*
5. **Device check of the C1 error screen.** Test it with a deliberately mismatched local `.env` in a dev build. *Needs: device verification; do not ship a misconfigured build.*

**Low**
6. **QA screenshots in git**: move them out of the repository (E).
7. **Edge-runtime environment for Convex tests**: optionally switch to it, or remove `@edge-runtime/vm` (E).
8. **Cold/warm startup timings** on the Redmi device for a performance baseline (F).

**Account deletion and notifications** were reviewed only for lifecycle hygiene: interval cleanup, the reconcile loop and the receipt-gated completion query. Their logic was not modified, and no deletion request was made. A live end-to-end deletion run still requires the Development deployment and a test account.
