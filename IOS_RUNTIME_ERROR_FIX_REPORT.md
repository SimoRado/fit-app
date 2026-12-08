# Cubyfit iOS runtime error fixes

Date: 2026-12-05. Workspace: `C:\Fit`. Branch: `working`. Starting HEAD: `c958505` (Widgets design). The working tree was clean at the start. Existing designs, application data, authentication gates and service environments were preserved.

## 1. Outcome and verification scope

The Motivation initialization failure, Reanimated render-time reads and Sentry's obsolete Expo Router import have been addressed in JavaScript/TypeScript. After the final animation correction, the user reloaded the existing physical iPhone development client and reported **“everything is working.”** This confirms the reported application runtime scenario on that device; it is not a claim that every widget size, cached privacy transition, entitlement transition or lock-screen appearance has been exhaustively retested.

No EAS build was started. No dependency versions, native plugin configuration, identifiers, Apple credentials, database schemas, subscription rules, backend records or deployment were changed. No commit or push was made.

## 2. Motivation exception: evidence and failure mechanism

The failing implementation was the module-level `createWidget('CubyfitMotivation', MotivationView, initialProps)` call in `src/widgets/MotivationWidget.tsx`. The redesign added `background: { square: null, landscape: null }` to its initial props. It also uses those null values in signed-out/hidden/stale model snapshots.

The installed `expo-widgets` 58.0.31 JavaScript passes all three arguments to `new ExpoWidgetsModule.Widget(name, layout, initialProps)`. Its Swift `WidgetsModule` constructor takes a string layout and a dictionary. `WidgetObject.init` immediately writes the layout and initial props using `WidgetsStorage.set`; that implementation calls `UserDefaults.set` directly. It does **not** render SwiftUI, evaluate the widget layout, load the scenic images or read an old timeline in that constructor.

`null` can survive JSON serialization but becomes an unsupported null value in a Foundation property-list dictionary. Apple documents UserDefaults values as property-list types, including arrays and dictionaries recursively; null is not one of those types. This directly explains why the redesigned Motivation widget could fail at initialization while other widget constructors completed. See [Apple UserDefaults](https://developer.apple.com/documentation/foundation/userdefaults).

Evidence levels:

- **Verified in source/history:** the new null fields, the direct constructor/storage path, and the absence of those fields in commit `6b69767`'s earlier widget.
- **Automated contract reproduction:** the actual Babel-transformed `c958505` Motivation module fails a recursively enforced UserDefaults-compatible property-list contract. The fixed module passes. This is a storage-contract test, not an execution of Swift or Objective-C.
- **Device evidence:** the user's intermediate iPhone log after the storage fix reaches onboarding/dashboard without the former HostFunction exception; after the animation fix the user reports everything working on the existing client.
- **Not captured:** an Objective-C exception reason/backtrace from Xcode. The original Metro message only exposed `<unknown>`. The source and device evidence strongly identify the null storage values as the mechanism; no unsupported SwiftUI API was established as the constructor cause.

The layout was also compiled with the installed Babel widget transform and executed in Expo's actual bundled widget JavaScript runtime. Complete phrases, nested text emphasis, image references and all registered families remained intact. None of the evidence required removing scenic backgrounds, text emphasis, lock-screen layouts or the redesign.

## 3. Storage fix and fault isolation

New `src/widgets/storageProps.ts` prepares property-list-safe values at every native constructor, snapshot and timeline boundary. It omits null/undefined dictionary entries, preserves the surrounding object (so an absent background becomes `{}`), and rejects functions, cycles, non-finite numbers and non-plain objects. App-side models can retain their existing null semantics. Layouts already treat a missing background as the gradient fallback.

New `src/widgets/registration.tsx` supplies a protected `defineWidget` registration for all four layouts. The official `createWidget` still registers each layout when Expo's initial-layout registry bundles it. The wrapper verifies that Babel supplied a serialized layout string before calling the native constructor, catches constructor failure within the module, retains the original layout/props for controlled recovery, and returns a usable adapter instead of throwing during module import.

Previously, `nativeWidgets()` constructed one object literal inside a single try/catch. Motivation's exception discarded the object containing the three successfully constructed siblings, and importing a throwing Metro module could also produce a logged initialization error. It now loads and caches each family separately. A failure in one family does not discard the others or propagate into authentication/navigation. Imports remain behind the iOS/Expo Go guard.

Recovery is explicit on foreground/calendar checks, with a one-minute cooldown and at most three original-constructor attempts per module lifetime. Normal app revisions and publications do not retry initialization. Failed publications throw only inside the isolated publishing promise, so deduplication does not mistakenly record an undelivered timeline as successful. Successful SQLite saves remain independent of widget publication.

`src/widgets/diagnostics.ts` emits concise, rate-limited kind/event diagnostics without exception text, account identifiers or snapshot content: initialization, publication, cleanup and recovery failures remain observable.

## 4. Account-switch, logout and deletion safety

The existing account generation checks, selected-database/profile validation and serialized timeline controller are retained. Pending old-account reads still cannot publish after invalidation. Existing logout and deletion entry points are unchanged and continue to request neutral snapshots before/while removing account access.

A failed original widget constructor uses a minimal, serialized neutral recovery layout under the **same widget kind** when cleanup is requested. An unimportable layout module also gets a neutral cleanup adapter. Every healthy sibling still receives neutral snapshots. If the native module or shared container cannot perform even that recovery write, an explicit `cleanup-failed` or `cleanup-unavailable` diagnostic is emitted. Native failure cannot guarantee removal of a system-cached render: WidgetKit may retain earlier renders temporarily, and this remains a physical-device privacy test requirement.

Tests cover constructor failure with continued sibling operation, explicit cleanup failure diagnostics, neutral recovery, switch/logout/deletion invalidation, cooldown recovery, existing stale-publish prevention and supported/unsupported runtime behavior. No real account was deleted or database reset.

## 5. Reanimated warnings: identified source and correction

The first code inspection found shared-value reads inside legitimate `useAnimatedStyle`/`useAnimatedProps`, effect and gesture callbacks, not direct application JSX reads. A temporary development-only console stack diagnostic preserved every original warning and kept strict mode enabled. The user's iPhone then supplied these exact caller paths:

```text
checkInvalidReadDuringRender → mutables.native.ts value.get
→ PageReveal.tsx style updater (opacity / translateY)
→ initialUpdaterRun → PropsFilter.tsx styles.map

checkInvalidReadDuringRender → mutables.native.ts value.get
→ MotionPressable.tsx style updater (scale)
→ initialUpdaterRun → PropsFilter.tsx styles.map
```

This is the installed **Reanimated 4.7.1 native `PropsFilter` initialization path** re-executing a style updater during React rendering. The app's animation callbacks were being invoked in that React-side pass as well as on the UI runtime. It was not evidence that the dashboard should stop animating or that strict logging should be disabled.

New `src/ui/animationValue.ts` uses Worklets' supported `isUIRuntime()` check: the native React-side initialization pass receives a plain initial value from React props/state; the UI mapper reads the live shared value. It adds no UI-to-JS messages or synchronous thread round trips. The web JS animation runtime retains its previous value-read behavior. Timings, easing, animation setters, gestures and visual geometry are unchanged.

Corrected callers:

- `PageReveal`, `MotionPressable`, `TapPressable`, the floating tab bar.
- Habit progress bars, capsules and SVG progress/check visuals.
- Progress bars and the shared square rings, nutrition horseshoe, percent badge and mini bars in `voltKit`.
- Segmented controls, habit-history thumb, nutrition drawer, shared collapse/week bars and switch.
- Skeleton opacity, saved-card pop animation and motivation swipe-deck layers. Deck layers use the existing React deck index for their initial pose.

Regression tests repeat the updater's React-side initialization calls with a shared-value getter that throws if accessed there, then check that the UI execution still reads live values. After these corrections, the user reloaded and reported **“everything is working.”** The temporary stack instrumentation was removed; Reanimated strict mode and normal logging remain enabled.

A separate genuine warning in the supplied logs concerned entering animations overwriting `opacity`. `workout-form.tsx` applied FadeIn/FadeOut and the finished/upcoming opacity on the same view. The persistent dimming now lives on an inner view while the outer view keeps the entering/exiting/layout animation.

## 6. Expo Router warning

The installed Router is 58.0.33. Its generic `./build/*` package export resolves the requested old path to `build/global-state/router-store.js`, which does not exist in SDK 58's reorganized package. The actual importer is **`@sentry/react-native` 8.28.1**, `dist/js/tracing/expoRouterStore.js`, used by its Expo Router integration and wrapped route error boundary. Application screens do not import that internal file. The installed package contains the newer Router store/navigation modules; there is no evidence of an incomplete installation.

`metro.config.js` now redirects only that obsolete import **when it originates inside Sentry** to `src/core/sentryRouterCompat.ts`. `MonitoringRouterBridge` populates this adapter with the public `useNavigationContainerRef`, `usePathname` and `useSegments` hooks. Navigation tracing and route error context remain available; query parameters are not copied. The normal Expo Router resolver and existing Sentry resolver behavior remain in place. No fake package file, package edit or dependency upgrade was introduced. See the [SDK 58 Router API](https://docs.expo.dev/versions/v58.0.0/sdk/router/).

The user's post-restart log no longer contains the Router resolution warning. JavaScript exports also resolve this dependency without that warning.

## 7. Authentication, onboarding and services

The provided logs show successful Clerk session activation and local account preparation. Different account sessions resolve to onboarding or tabs according to their stored profile and eligibility. The widget bridge is still mounted only inside the allowed protected app branch after local account hydration. No security/onboarding bypass or separate navigation race was established, so those guards and databases were preserved.

RevenueCat's Test Store configuration and inactive-entitlement behavior remain unchanged. Historical purchased IDs do not grant Pro. AdMob remains on the development/test configuration. The Clerk development-key and Expo Go notification warnings in the original logs are expected environment messages, not the widget failure.

## 8. Build metadata and whether a rebuild is needed

Read-only EAS metadata identifies development build **`c0e2649d-36ae-4e67-8896-5b614668018c`**, created 2026-12-05 at 20:46:34 Casablanca time, status FINISHED, app version 1.0.0/build 1, from commit `c95850522fa80c53bc92fa4d79d39d2f0c414c6f`. Its build logs explicitly show ExpoUI 58.1.0 and ExpoWidgets 58.0.31 installed, and `ExpoWidgetsTarget.appex` linked, signed and created. The previous finished iOS development build was from commit `1300e99` on December 4.

The original runtime logs do not contain a unique installed EAS build ID, so metadata alone cannot prove which build is installed. They do prove the device exposes the ExpoWidgets native constructor. The source of the completed `c958505` build includes the 18-family configuration and 17-image background plugin. This task did not inspect the IPA's compiled asset catalog or device installation receipt.

**All fixes here are JavaScript/TypeScript/Metro changes. No new native build is required to deliver them to the compatible existing development client**, as the user's successful Metro retest demonstrates. Native configuration changes: none. Native dependency changes: none. Identifiers remain:

- App: `com.bettereveryday.fitness`.
- Extension: `com.bettereveryday.fitness.ExpoWidgetsTarget`.
- App Group: `group.com.bettereveryday.fitness`.

If an older client without the redesigned extension families/assets is installed, those native features still require the already-produced `c958505` build to be installed. A JavaScript update cannot add missing native assets or widget-family registrations. No additional build was initiated.

## 9. Validation

Starting reported baseline: 91 files, 933 passing tests and one skipped test. New tests are behavioral constructor/storage, failure-isolation, animation-runtime and Router compatibility tests; two older source assertions were updated to recognize the safe animated-value helper while retaining their geometry/spacing requirements.

| Check | Result |
| --- | --- |
| Application TypeScript | Passed: `npx tsc --noEmit --incremental false`. |
| Convex TypeScript | Passed. No Convex source changes. |
| ESLint | Passed: `npx expo lint`, no warnings. |
| Focused runtime regression tests | 12 passed across native contract, animation runtime, Router adapter and Metro resolver files. |
| Full Vitest suite | **94 files, 943 passed / one skipped (944 total)**. Ten additional tests above the 933-pass baseline. |
| Expo public config | Passed: four widget kinds, 18 family registrations, original identifiers. |
| Expo introspected config | Passed: matching App Group on application/extension, existing Apple sign-in, associated-domain and notification entitlements retained. |
| Motivation background validation | Passed: all nine scenic images, about 1,000 KB optimized. Existing background/plugin tests preserve all 17 image assets. |
| Official Expo layout-registry bundler | Passed for four widgets. Motivation initial background becomes an empty dictionary instead of nested nulls. |
| Actual Expo widget JS runtime | Its own Metro-built runtime executed 432 registered-family combinations: EN/FR/AR, Volt/Lotus, ready/signed-out, full-color/tinted. Passed. This executes the real Expo UI JS normalization, not SwiftUI rendering. |
| iOS / Android app JS export | Both passed: `npx expo export --platform ios --output-dir .expo-runtime-fix-ios-export` and the matching Android command. No obsolete Router import warning. One earlier export recovered automatically from a stale Metro disk-cache read; the final exports completed successfully. |
| `git diff --check` | Passed. |
| Physical iPhone | User reports everything working after the final animation correction. Gallery/privacy matrix remains below. |

An earlier full run had one unrelated `catalogGateway` token test failure; that test passed in isolation and in the next full run. Its future-`nbf` fixture is only 31 seconds ahead, making its boundary timing sensitive under load. No catalog gateway code or token verification rule was changed. Two source assertions initially failed solely because they expected the old `progress.value` spelling; their safe-value expressions were updated without removing coverage.

No new Swift compilation, provisioning or signing was performed or claimed. Windows validation was limited to JS bundling, configuration introspection and the JS widget runtime; the EAS native build evidence above is from the existing completed build.

## 10. Files

New files under `C:\Fit`:

- `src/widgets/storageProps.ts`, `registration.tsx`, `diagnostics.ts`.
- `src/ui/animationValue.ts`, `MonitoringRouterBridge.tsx`, `src/core/sentryRouterCompat.ts`.
- `tests/widget-native-contract.test.ts`, `animation-render-runtime.test.tsx`, `sentry-router-compat.test.ts`.
- `IOS_RUNTIME_ERROR_FIX_REPORT.md`.

Modified:

- `metro.config.js`, `src/app/_layout.tsx` (monitoring bridge only).
- `src/widgets/MotivationWidget.tsx`, `NutritionWidget.tsx`, `HabitsWidget.tsx`, `WorkoutWidget.tsx`, `publisher.ts`, `WidgetBridge.tsx`.
- `src/app/(tabs)/_layout.tsx`, `habits.tsx`, `progress.tsx`; `src/app/workout-form.tsx`.
- `src/ui/PageReveal.tsx`, `MotionPressable.tsx`, `Skeleton.tsx`, `MotionBlocks.tsx`, `NutritionSheets.tsx`, `HabitHistorySheet.tsx`, `segmentMotion.ts`, `voltKit.tsx`, `motivation/SwipeDeck.tsx`, `motivation/SavedLibrary.tsx`.
- `tests/metro-sentry-resolver.test.ts`, `ui-responsive-polish.test.ts`, `polish-workouts-onboarding.test.ts`.

`app.json`, `app.config.js`, native plugins, background assets, package manifests/lockfile, snapshot business logic, authentication/subscription state and design-handoff files are unchanged. Temporary animation stack instrumentation was removed after the device supplied the caller and confirmed the correction.

## 11. Restart and remaining physical checks

Stop the existing Metro process, then use:

```powershell
cd C:\Fit
npx expo start --dev-client --clear
```

Open the installed Cubyfit development client and reconnect to that Metro session. No EAS build command is needed for these fixes.

The reported runtime launch/navigation now has user confirmation. Before release, still test all 18 actual widget layouts and 17 image assets on the intended installed build; full phrases/highlights in all three languages; tint/clear/light/dark; Free/Pro deck selection; widget taps from terminated/background states; and signed-out, account-switch and deletion neutralization including WidgetKit cached renders. Use disposable accounts for destructive deletion testing only with separate authorization. No such destructive physical test was performed here.

The exact installed EAS build identity and exhaustive widget/privacy matrix remain unverified. No unresolved blocker is established for the user's tested app runtime scenario.
