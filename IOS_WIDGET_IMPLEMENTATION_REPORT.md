# Cubyfit native iOS widget implementation

**Date:** 2026-12-04  
**Workspace / branch:** `C:\Fit`, `working`  
**Scope:** Four iOS home-screen widgets. No EAS build, deployment, Apple portal change, credential operation, purchase, account deletion, commit, or push was performed.

## 1. Delivery status

| Capability | Status | Evidence / remaining gate |
| --- | --- | --- |
| Four independently selectable kinds, each in small and medium sizes | **Implemented — native build required** | Four `createWidget` modules and four plugin registrations with `systemSmall` and `systemMedium`. |
| Nutrition, habits, workout, and motivation data mapping | **Implemented and automated-test verified** | Snapshot tests use the existing core scheduling, nutrition, quantity, workout plan, and deck functions. |
| Account-scoped publication, neutral logout/deletion cleanup, deduplication, date rollover | **Implemented and automated-test verified** | The timeline controller and snapshot tests cover these transitions. WidgetKit delivery timing remains a device question. |
| Theme, language, native tinted mode, VoiceOver labels, layout | **Implemented — physical-device verification required** | Source and TypeScript verified; visual fit, Arabic shaping, Dynamic Type, VoiceOver, lock state, and tint have not been checked on an iPhone. |
| App Group and extension credentials declaration | **Implemented — native build required** | `expo config --type introspect` shows the app entitlement and EAS extension declaration. Windows could not generate the Xcode project. |
| Apple identifier, App Group capability, and provisioning | **Manual configuration required** | Confirm or create the identifiers and profiles in the Apple Developer account when the build is authorized. |
| Native Swift compilation, signing, widget gallery, live links, physical privacy behavior | **Not implemented as verification** | No Mac build or physical iPhone test was performed. |
| Android widgets | **Not implemented** | iOS-only plugin setting and guarded publisher; Android JS bundle passed. |

There are no genuine widget screenshots or development previews yet. The existing iOS development client has no widget extension according to the readiness audit. This source change cannot add a native target to an installed binary; **a new EAS development build is required** to run these widgets.

## 2. Implemented widgets

| Gallery name / kind | Small | Medium | Tap destination |
| --- | --- | --- | --- |
| Cubyfit Nutrition / `CubyfitNutrition` | Calories consumed and target, calorie progress, protein, carbs, fat | Adds remaining/over-target wording, available macro goals and individual progress | `betterday:///nutrition` → existing `/nutrition` tab |
| Cubyfit Habits / `CubyfitHabits` | Completed/scheduled count, measured progress gauge, encouragement | Adds up to three scheduled names and quantity values when the name privacy toggle is on | `betterday:///habits` → existing `/habits` tab |
| Cubyfit Workout / `CubyfitWorkout` | Today's plan or workout name, status, available planned exercise count | Adds up to three planned exercise names when allowed and an open-app label | `betterday:///workouts` → existing `/workouts` tab |
| Cubyfit Motivation / `CubyfitMotivation` | Daily phrase and Cubyfit branding | Larger phrase and existing attribution where present | `betterday:///motivation` → existing `/motivation` route |

Layouts contain only `@expo/ui/swift-ui` components and supported modifiers plus `PlatformColor`. They start with the required `'widget'` directive and consume prepared props and widget environment only. They do not use React hooks, Clerk, Convex, SQLite, or app modules in the isolated widget function. All four have neutral initial props. They are display-and-open widgets: no direct habit completion or workout start is simulated.

## 3. Dependencies and changed files

Installed through `npx expo install expo-widgets @expo/ui`, following the installed SDK 58 recommendations. Lockfile resolutions are **`expo-widgets` 58.0.31** and **`@expo/ui` 58.1.0**. The Expo SDK remains 58 (`expo` installed at 58.1.0); React Native and other native dependencies were not upgraded. The official [SDK 58 widgets](https://docs.expo.dev/versions/v58.0.0/sdk/widgets/) and [SDK 58 Expo UI](https://docs.expo.dev/versions/v58.0.0/sdk/ui/) pages recommend these ranges. `expo-widgets` itself declares `@expo/ui` `~58.1.0`.

New: `src/widgets/model.ts`, `publishGate.ts`, `publisher.ts`, `WidgetBridge.tsx`, `WidgetPrivacySheet.tsx`, `NutritionWidget.tsx`, `HabitsWidget.tsx`, `WorkoutWidget.tsx`, `MotivationWidget.tsx`, `tests/widgets.test.ts`, `tests/widgets-runtime.test.ts`, and this report.

Modified: `app.json`, `package.json`, `package-lock.json`, `src/app/_layout.tsx`, `src/app/account.tsx`, `src/app/(tabs)/profile.tsx`, and `tsconfig.json`. The design-handoff project was not changed. The branch and working tree were clean before this implementation; existing functionality and configuration were preserved.

## 4. Snapshot and data architecture

`WidgetBridge` mounts only after the protected app destination is allowed by the existing Clerk, Convex authentication, adult eligibility, terms, and profile gates. The existing `LocalAccount` has selected the account SQLite database before that point. The bridge passes Clerk user ID and the hydrated profile ID to one publisher. The widget extension receives **no account identifier**.

`publisher.ts` reads local SQLite data for the selected account, builds four small props with `model.ts`, validates them, and writes changed timelines through `WidgetTimelineController`. The model reuses `scheduled`, `dayTarget`, `quantityDone`, `habitRatio`, `sumNutrients`, `progressRatio`, `calorieBalance`, `resolveDayPlan`, `resolveDeck`, and `visibleIds`. Nutrition totals include only today's food rows for the profile. Habits include only currently scheduled, non-archived habits; quantity progress uses the day's saved target snapshot. Workout selection respects one-day rest, overrides, weekly plan, missing/deleted routines, completed workouts, and active/paused sessions. Motivation picks one stable card from the existing account/day deck within the current Free or Pro visible slice. The publisher derives the deck from the already-read preference without writing it; the app's existing motivation screen remains responsible for persisting the daily deck.

Only display fields, localized labels, bounded habit/exercise names when explicitly enabled, and a fixed deep-link URL are stored in widget props. No food or meal names, email, birth date, Clerk token, RevenueCat credential, Apple token, or backend credential is stored or transmitted. The native library stores timeline props in the shared App Group container; no separate widget SQLite database or independent completion/subscription state exists. No widget data is sent to a third party.

The native adapter loads lazily only on iOS outside Expo Go. Missing native support (including an older development client) is caught, and publish failures cannot fail successful application database writes. Android and Expo Go remain usable. A 220 ms coalescing timer and per-kind serialized signature deduplication avoid redundant native timeline reloads. The bridge reacts to the app's existing revision, account hydration, style, appearance, language, entitlement, foreground, and local day/timezone changes. It does not add a network poll or Convex request. The existing sync reconciliation calls app `refresh()`, which increments revision and causes a new local snapshot read. Unrelated revisions may cause local reads, but unchanged kinds are not reloaded natively.

## 5. Offline, date, and entitlement behavior

The app publishes current entries and a **neutral stale entry at the next local midnight** for every kind. The current entry includes a localized short date, so a delayed WidgetKit transition has an explicit date label. If the app is closed for days, the neutral entry persists instead of presenting yesterday's nutrition or habit data as current. Foregrounding or an in-process midnight timer republishes the new local day when the app's protected account gate is available. Local `Date` construction avoids assuming a 24-hour day across daylight-saving changes. Timezone changes are checked on foreground; WidgetKit may defer a system timeline transition, and immediate midnight updates are not guaranteed. Snapshots remain readable without network access, but a cold offline launch may not republish if the existing remote eligibility gate has no cached result; this preserves the application's security gate.

All four widgets are available to Free and Pro users. Habits and routines are not truncated or hidden on entitlement loss. Motivation uses the existing three-card Free slice and ten-card Pro slice; unresolved entitlement is treated as Free. No subscription price, identifier, or purchase flow changed.

## 6. Privacy, account isolation, and navigation

The Profile screen now has a small localized **Home Screen Widgets** privacy sheet. **Show daily data** defaults on and replaces all four widgets with neutral content when off. **Show habit and exercise names** defaults off and gates the medium lists. Sensitive values also carry the SwiftUI `privacySensitive` marker. Per the [Expo UI modifier docs](https://docs.expo.dev/versions/v58.0.0/sdk/ui/swift-ui/modifiers/), that marker alone does not auto-redact screenshots; the explicit privacy setting is the user control.

Each asynchronous publish captures an account generation and rechecks the active Clerk account, selected local database, profile ID, and local day after reads and before native writes. Switching accounts invalidates queued work and serializes neutral timelines before any new account timeline. Sign-out paths call neutralization before the Clerk session ends. Deletion blocking and completed deletion cleanup also invalidate and neutralize. A publish error is isolated from normal app operation. WidgetKit can retain cached rendered content temporarily; neither source code nor `updateSnapshot` can guarantee instant removal of every system-held render. Physical lock-screen and account-switch privacy testing is required.

Deep links contain **no routine ID**. `validWidgetUrl` accepts only four fixed destinations, so an invalid routine target cannot be generated by a widget. The existing protected Expo Router stack continues to enforce signed-out, onboarding, adult eligibility, terms, and account gates. `betterday://oauth-callback` is untouched. Navigation must still be exercised on device for foreground, background, terminated, signed-out, onboarding, and switched-account cases.

## 7. Theme and localization

Snapshots use the existing Volt/Lotus palette and selected Shore/Deep/Abyss appearance. Tinted rendering uses native system colors when `widgetRenderingMode` is `accented`. The layouts use native widget backgrounds, system type, bounded text, line limits, and VoiceOver labels. English, French, and Arabic copy, locale-formatted numbers, dates, and existing motivation translations are prepared by the app. Arabic layouts explicitly mirror the header and relevant progress/list order; physical verification is still required for shaping and long text. No WebView, remote HTML, screenshot rendering, or unsupported animation was added.

The current `expo-widgets` plugin writes `displayName` and `description` as fixed Swift strings. Its SDK 58 config type has no localization map for gallery names/descriptions. The gallery entries are therefore English; fully localized gallery metadata is **not implemented** without additional supported native resources or a future library feature.

## 8. Native configuration and Apple steps

`app.json` registers four widgets with initial layouts and both families. `npx expo config --type introspect --json` confirms:

- Main bundle: `com.bettereveryday.fitness`, deployment target **16.4**, URL scheme `betterday`.
- Widget target: `ExpoWidgetsTarget`; bundle: `com.bettereveryday.fitness.ExpoWidgetsTarget`.
- App Group: `group.com.bettereveryday.fitness` on the application entitlement and extension declaration.
- EAS CNG extension declaration: `extra.eas.build.experimental.ios.appExtensions` with the target, bundle, and App Group entitlement. The plugin supplies this; `eas.json` did not need an additional entry.
- Existing Apple sign-in, associated domain, and notification entitlements remain present in the introspected app config. AdMob and RevenueCat build profiles are unchanged.

The installed plugin uses the app deployment target for the extension. Its Swift widget background modifier checks iOS 17 availability and falls back on iOS 16; the chosen display-only widgets avoid iOS 17 interactive controls. Tinted rendering needs an iOS version that supports that system appearance. Actual Swift compilation on iOS 16.4 still requires a Mac/EAS build.

**When a build is authorized**, in Apple Developer Certificates, Identifiers & Profiles (or through EAS-managed credentials if the account permits):

1. Confirm/create the explicit widget extension App ID `com.bettereveryday.fitness.ExpoWidgetsTarget` under the same Apple team as the app.
2. Confirm/create App Group `group.com.bettereveryday.fitness` and enable/associate it on **both** the existing app App ID and widget extension App ID.
3. Ensure development/internal, Ad Hoc if used, and App Store provisioning profiles include the updated App Group capability and that the extension has its own profile. Refresh profiles after capability changes. EAS may generate or update them during an authorized build; inspect what it proposes before accepting credential changes.
4. Verify the generated target and signed entitlements in the build artifact before TestFlight or production use.

No Apple identifier, group, profile, or credential was created or changed during this task. The [Expo iOS app extensions guide](https://docs.expo.dev/build-reference/app-extensions/) explains the CNG declaration and credential handling.

## 9. Validation performed

| Check | Result |
| --- | --- |
| Application TypeScript, `npx tsc --noEmit --incremental false` | Pass. |
| Convex TypeScript, `npx tsc --noEmit -p convex/tsconfig.json` | Pass. |
| ESLint, `npx expo lint` | Pass, no warnings after cleanup. |
| Focused widget tests | 16 passed in two files. |
| Full Vitest suite | **84 files passed; 756 tests passed, one skipped (757 total).** |
| Expo public config | Pass; four kinds and two families, main bundle and deployment target verified. |
| Expo config introspection | Pass; App Group and EAS extension declaration verified. |
| Expo Doctor | 19/20 checks passed. Four unrelated SDK 58 patch mismatches remain: `expo` expected ~58.1.1 vs installed 58.1.0; `expo-file-system` expected ~58.0.16 vs 58.0.15; `expo-notifications` expected ~58.1.11 vs 58.1.10; `expo-router` expected ~58.0.34 vs 58.0.33. These were not upgraded under this task's scope. |
| iOS and Android JavaScript exports | Both passed after the final layout refinements. Metro emitted an existing `expo-router` package export warning. |
| `git diff --check` | Pass. Git status contains only the implementation files listed above; no commit was made. |
| iOS native project generation | **Blocked on Windows**. `npx expo prebuild --platform ios --no-install --skip-dependency-update expo,react-native` returned “Run npx expo prebuild again from macOS or Linux.” No Xcode project, Swift compile, pod install, native signing, or physical-widget test was claimed. |

`tsconfig.json` now excludes only `design-handoff` from the application TypeScript project. This resolves the four pre-existing import-extension errors in separate generated `.mts` design utilities without changing those files. The handoff has no own `tsconfig.json`; its Python/Node build validation remains separate and was not run or changed in this implementation.

## 10. Future build commands and iPhone procedure

**Do not run until a build and Apple credential work are authorized.** From `C:\Fit`:

```powershell
npx expo config --type introspect
npx eas-cli@latest build --platform ios --profile development
npx expo start --dev-client
```

The existing `development` EAS profile creates an internal development client. For later distribution, use the existing `testflight` or `production` profiles only after the development build and iPhone tests pass, with a separate explicit build request. Any change to `app.json` plugin options or native packages needs another native build; an OTA update cannot install an extension into the current client.

Physical iPhone test checklist:

1. Install the newly signed development build on iOS 16.4 and a current iOS release if available. Confirm all four gallery entries, small and medium sizes, neutral first-run placeholders, and non-English gallery-name limitation.
2. Sign in to an adult, onboarded test account. Add each size. Verify live nutrition totals/target/macros, empty/no-target/over-target states; habits Boolean/quantity/partial/rest-day/edit/delete; weekly workout/routine override/rest/completed/active/paused/deleted routine; and daily motivation Free/Pro/expired/unresolved entitlement. Compare each against the app on the same local day.
3. Switch Volt/Lotus, light/dark, tinted Home Screen mode; change English/French/Arabic. Check small-size French clipping, Arabic order and shaping, localized digits/units/dates, VoiceOver, large text, contrast, and lock-screen behavior. Capture actual screenshots only after device review.
4. Tap each widget with the app foregrounded, backgrounded, and terminated. Repeat while signed out, onboarding, eligibility-gated, and after switching accounts. Verify protected routing and that OAuth callback navigation still works. No widget should start a session or complete a habit.
5. Turn off daily widget data, then optionally turn names on/off; inspect all four timelines and any cached Home Screen render. With disposable test accounts, switch and sign out, then exercise the app's deletion flow separately under explicit authorization. Ensure no prior-account data reappears. Remember that WidgetKit may retain cached renders temporarily.
6. Force quit the app, go offline, and cross local midnight and a timezone change. Confirm a neutral stale entry appears when the OS advances the timeline and real new-day values return after reopening. Test daylight-saving transition where practical; do not assume exact refresh timing.
7. Inspect build logs, extension entitlements and provisioning, Swift build warnings, widget extension memory/crashes, and on-device system logs before TestFlight. Retest Apple sign-in, associated domains, notifications, AdMob, RevenueCat, and Android app startup because the next build changes native composition.

## 11. Remaining limits

- Native configuration was introspected, but Windows could not generate or compile the iOS extension. An EAS build and physical iPhone test remain required before calling the widgets production-ready.
- WidgetKit chooses refresh timing. The neutral future entry limits stale-data presentation but cannot guarantee an exact midnight switch, immediate privacy cleanup, or instant account-switch render eviction.
- A cold offline app launch may not refresh widgets until the existing remote eligibility gate resolves from cache or network. Previous widget snapshots remain available offline, and the next-day entry is neutral. No widget-specific bypass of adult eligibility was added.
- `privacySensitive` is a marker, not a guarantee of lock-screen redaction. The explicit neutral-data preference is the reliable app-level control to test.
- Gallery display names/descriptions are fixed English strings with the current plugin configuration.
- Native text fit, Arabic shaping, tint, VoiceOver, and deep-link behavior are implemented in source but unverified on a device.
- Exercise counts for active/completed sessions are omitted when the existing planned-routine count is not applicable; the widget never guesses an actual count.

## References

- [Expo SDK 58 widgets](https://docs.expo.dev/versions/v58.0.0/sdk/widgets/)
- [Expo SDK 58 Expo UI](https://docs.expo.dev/versions/v58.0.0/sdk/ui/)
- [Expo UI SwiftUI modifiers](https://docs.expo.dev/versions/v58.0.0/sdk/ui/swift-ui/modifiers/)
- [Expo iOS app extensions](https://docs.expo.dev/build-reference/app-extensions/)
