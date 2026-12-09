# Cubyfit device compatibility report

Date: 2026-12-09. Scope: source audit and local validation on Windows. **This is not a certification of native device compatibility.**

## 1. Executive summary and launch assessment

The existing Expo Router app already uses reactive window measurements in its shared navigation, background art, charts, and several sheets. Shared pages, authentication forms, paywall, and sheets center their content within 560–620 logical units on wide windows. This pass fixes narrow-window tab overflow, sheet height, OTP width, paywall art/benefits, long shared button labels, and the habit time picker. No account, payment, catalog, widget asset, or generated native source was modified by hand.

**Launch readiness: conditional, not yet verified for the requested device range.** Feasible shared-layout P1 issues identified in this pass were fixed. Physical hinge spanning, rotation and multitasking, large-text accessibility, current native builds, and purchase/authentication flows still require runtime tests. Expo Doctor also reports an SDK package-version mismatch. A passing JavaScript export cannot clear these gates.

## 2. Current architecture and supported OS versions

- Expo SDK 58.1.0 installed; React Native 0.88.1; React 19.3.0; Expo Router 58.0.33; Hermes is the Expo default. Expo SDK 58 specifies **Android 7+ (API 24+), compile SDK 37, target SDK 36, and iOS 16.4+**. Android Gradle configuration confirmed min SDK 24/compile 37/target 36 before the local build was stopped. The app explicitly sets iOS deployment target 16.4. See [Expo SDK 58 reference](https://docs.expo.dev/versions/v58.0.0/).
- `app.json` sets `orientation: portrait`, `ios.supportsTablet: true`, and does not set `ios.requireFullScreen`. Android large-screen windows can override orientation and resizability restrictions at target API 36; see [Android adaptive orientation guidance](https://developer.android.com/develop/adaptive-apps/guides/app-orientation-aspect-ratio-resizability). This lock limits intended phone landscape and may limit older tablets/foldables before the override; changing it could alter the existing phone experience. Keep it pending native rotation and multitasking tests. Tablet landscape must be tested in the next planned build.
- Root `SafeAreaProvider` surrounds Expo Router; shared `Page`, auth, paywall, tab bar, and sheets consume insets locally. `Page` owns scroll and keyboard avoidance. `BottomSheet` owns modal and keyboard avoidance. No `Dimensions.get` call was found in application source; responsive components use `useWindowDimensions`, which [React Native documents as reactive to window size and font scale](https://reactnative.dev/docs/usewindowdimensions). The account-keyed `AppProvider`, sync, subscriptions, and navigator live above page geometry, so a normal React resize does not intentionally remount them.
- `android/` exists and is generated native output. `ios/` is absent. Neither was edited by hand. The generated Android manifest includes orientation and `screenSize`/`smallestScreenSize` in `configChanges`, `adjustResize` for the keyboard, and an AdMob App ID. EAS profiles cover development, preview, TestFlight, production and internal smoke builds. No remote build or deployment was started.
- Native dependencies include Clerk, RevenueCat, Google Mobile Ads, Sentry, SQLite, SecureStore, Notifications, Reanimated/Worklets, safe-area-context, and iOS Expo Widgets. Package declarations and config plugins were inspected, but their vendor-specific minimum OS and architecture support were **not individually certified**. No custom ABI filter was found in app config; native ABI output still needs build inspection.

## 3. Complete Expo Router route inventory

All 33 screen routes plus three navigator layouts under `src/app/` were inventoried:

| Area | Routes |
| --- | --- |
| Root/navigation | `index`; `_layout` (root Stack); `(tabs)/_layout` (custom Tabs); `(auth)/_layout` (auth Stack) |
| Authentication | `(auth)/welcome`, `sign-in`, `sign-up`, `verify-email`, `forgot-password`, `reset-password`, `oauth-callback` |
| Eligibility/onboarding | `onboarding`, `age-hold`, `legal-agreements` |
| Main tabs | `(tabs)/index`, `workouts`, `nutrition`, `habits`, `progress`, `profile` |
| Training | `workout-form`, `routine-form` |
| Habits/missions | `habit-form`, `habit-history`, `mission-form`, `missions` |
| Nutrition | Food search, detail, quantity, custom-food and target flows are sheets within the nutrition and home tabs, not separate routes. |
| Progress/motivation | `weight`, `weight-form`, `measurement-form`, `motivation` |
| Settings/account | `account`, `reminders`, `cloud-sync`, `delete-account`, `paywall` |
| Internal diagnostics | `premium-test`, `admob-testing` |

Reusable overlays inspected in the source audit include `BottomSheet`, `FoodSheet`, `TargetsSheet`, `TargetSetup`, `HabitEditor`, `HabitHistorySheet`, `ProgressCalendar` month/year sheets, `SavedLibrary`, paywall, and shared page footer. This is a source inventory, not a claim that every route was visually exercised.

**Per-route source audit:** The seven `(auth)` routes use `AuthPage` for scroll, top/bottom insets and keyboard avoidance; `verify-email` additionally uses the OTP input. The six `(tabs)` routes use shared `Page` scroll/safe-area behavior; Home and Nutrition open food sheets; Workouts opens active-session/routine flows; Habits opens habit editor/history; Progress opens chart/calendar/history; Profile links settings and account flows. `onboarding`, `age-hold`, `legal-agreements`, `account`, `cloud-sync`, `delete-account`, `reminders`, `measurement-form`, `weight-form`, `weight`, `habit-history`, `routine-form`, `workout-form`, `motivation`, and `admob-testing` use `Page`. `paywall` delegates to the separately audited full-screen `Paywall`. `habit-form` redirects to the Habits editor; `mission-form` and `missions` redirect to Progress; `premium-test` redirects to Paywall; root `index` redirects through the access gate. This accounts for every route in the table. The route audit test asserts this inventory and forbids cached `Dimensions.get` reads in route files. Layout/sheet source review also covered fixed widths, scroll endings, modal headers, input placement and responsive effects; actual visual behavior remains unverified.

## 4. Identified issues, severity, and disposition

| Severity | Finding | Disposition |
| --- | --- | --- |
| P1 | Floating tab bar treated windows below 280 logical units as 280, allowing negative left offset in a narrow split or outer-screen window. | Fixed using the actual window width and available per-tab space. Geometry tests cover 260–1440 widths. Real touch usability below 320 remains a native test. |
| P1 | Shared fixed-height sheets reserved a minimum backdrop height even when keyboard or short window left insufficient room; the fixed sheet could lose reachable header/content. | Removed backdrop minimum and capped sheet height below top inset. Tested as pure geometry; keyboard and native modal behavior need runtime verification. |
| P1 | Six fixed-minimum OTP cells needed 246 units before form padding, overflowing a 260-unit split window. | Cells can shrink within the available row; the single actual `TextInput` and code state are unchanged. |
| P1 | Paywall hero used 24 units less than window width while its scroll content reserves 40 units, creating 16 units of horizontal overflow on compact phones. The two-column benefits had too little text width below 360 or at large font scale. | Hero now fits padded content; benefits stack for narrow/large-font windows. Normal wider-phone layout remains two columns. Purchase flow is untouched. |
| P1 | Habit time popover was fixed at 260 units wide and its five-row wheel exceeded short fixed sheets. | Width follows window; three-row wheel is used when the measured sheet is short, with top position clamped on resize. Selected time stays in the same component state. Native short-window interaction remains to be tested. |
| P2 | Shared button label row could retain its intrinsic long translated width rather than shrink within the button. | Inner row and text now shrink/wrap. |
| P2 | Motivation deck grouped accessibility announced only generic navigation instructions, while poster text uses fixed visual font sizing. | The accessible deck label now includes the full current phrase in its selected language. Screen-reader behavior still needs VoiceOver/TalkBack validation. |
| P2 | Expo Doctor reports `react-native-screens` 4.30.1 versus expected ~4.31.0 and eight Expo package patch mismatches (`@expo/ui`, `expo`, file-system, notifications, router, secure-store, status-bar, widgets). | Not upgraded in this compatibility pass. Run `npx expo install --check`, review changelogs and overrides, then align with SDK 58 before native release validation. |
| P2 | Dashboard tabs remain centered single-column at a 620-unit maximum on tablets. This keeps content readable, but does not use tablet width for multiple dashboard panels. | No untested dashboard redesign introduced. Assess with real tablet screenshots; widen only layouts that benefit. |
| P2 | The phone portrait configuration and actual iPad/Android large-screen behavior have not been exercised together. | Native rotation, split-screen and Stage Manager matrix required. |
| P1 | Rest countdown end time was component state only. A remount or process restart could lose it. | Fixed at source level: absolute deadline in a local account-scoped session table; restore, expiry, cancellation and completion covered by tests. Native folding and process-death behavior remain unverified. |
| P1 unverified | Physical dual-screen hinges can occlude centered content because no hinge bounds are exposed to JavaScript. | Native integration and spanning tests required before claiming support. Keep single-panel use as current fallback. |
| P3 | Specialized flip cover-screen and advanced posture-specific layouts are absent. | Optional; no cover-screen support claimed. |

No source evidence of a new P0 issue was found; this does **not** establish that none exists on devices.

## 5. Files changed and responsive decisions

| File | Reason |
| --- | --- |
| `src/core/deviceLayout.ts` | Pure logical-window categories and sheet height cap. No device-name detection. |
| `src/core/tabBarLayout.ts` | Keep floating navigation within the actual application window, including narrow split windows. Preserve existing geometry at normal phone widths. |
| `src/ui/BottomSheet.tsx` | Keep a dismiss region and cap modal height in short windows without changing sheet content or flows. |
| `src/ui/OtpField.tsx` | Allow six code cells to shrink in narrow application windows. |
| `src/ui/components.tsx` | Allow shared button text to wrap/shrink under long translations and large fonts. |
| `src/ui/Paywall.tsx` | Fit art within scroll padding and stack benefit rows in compact/large-font windows. |
| `src/ui/HabitEditor.tsx`, `src/ui/WheelTimePicker.tsx` | Fit and shorten the habit time picker in narrow/short sheets; retain its state during resize. |
| `src/app/motivation.tsx` | Read the current motivation phrase to assistive technology. |
| `tests/device-compatibility.test.ts` | Reproducible geometry, language-label and resize-transition checks. |
| `tests/device-route-audit.test.ts` | Enumerates all 33 screen routes and flags new routes or nonreactive screen-size reads for future review. |
| This report | Findings and next-build verification plan. |

The categories are `<360`, `360–599`, `600–839`, `840–1199`, and `1200+` logical units. They are window classes, not hardware labels. Shared pages remain centered on larger windows; forms and paywall already have bounded widths. Typography and controls were not globally scaled or font scaling disabled. No stateful provider is keyed by window width.

## 6. Tablet, foldable, dual-screen, and state findings

- Tablet forms, settings, paywall and most dashboards are bounded rather than stretched. Tab navigation is capped at 560 units. Charts in progress use layout measurements; nutrition and other graphic components use reactive window size or flex layout. Native landscape visual quality is unverified.
- Fold/flip transitions use `useWindowDimensions` in navigation and key art/overlays; no model-name logic was found. A resize in the same process preserves React state above the changing layout. Activity recreation and process death are separate cases and need native tests.
- Active workout data is persisted through `repo.persistWorkoutSession`; its elapsed timer derives from stored timestamps, and the account ID keys local ownership. The rest countdown now stores an absolute deadline in `workout_rest_timers`, keyed by workout and owner, and restores only for an unfinished session before the expiration hold ends. Start, adjustment, dismissal and stale-value clearing write only on actions; UI ticks never write to SQLite. Completion removes the deadline in the same transaction as the workout update. The table is local only and excluded from the strict cloud workout payload; account deletion clears it. Normal resize preserves React state, while activity recreation and process-death recovery still need native tests.
- A wide window alone does not identify a hinge. Android [Jetpack WindowManager `FoldingFeature`](https://developer.android.com/codelabs/android-window-manager-dual-screen-foldables) exposes bounds, occlusion and separation, but this app has no verified bridge. Do not claim Surface Duo spanning support or add an unverified native package. Single-panel mode is the safe fallback until a compatible config-plugin/native module and hardware test are available.
- There is no supported Apple foldable category established from the current app/platform configuration; no Apple foldable behavior is claimed.

## 7. Widgets, accessibility, themes, languages, and performance

- `expo-widgets` is configured for **iOS only** (`enableAndroid: false`). Nutrition supports systemSmall/Medium; Habits supports systemSmall/Medium/Large and circular/rectangular/inline accessories; Workout supports systemMedium/Large and the three accessories; Motivation supports systemSmall/Medium/Large and rectangular/inline accessories. No unsupported family was added.
- All **17 optimized widget backgrounds** were preserved: nine motivation assets and eight workout theme/size assets. Widget renderers branch on `environment.widgetFamily`, use widget URLs, and publish signed-out/stale states. Account invalidation and publisher logic were not altered. iPad family sizing, launcher containers, timeline refresh and real taps need native verification. Android widgets are **not implemented**.
- Existing Volt/Lotus light/dark palettes and English/French/Arabic translation/RTL paths were retained. The geometry tests include long French and Arabic tab labels. Actual large accessibility text, VoiceOver, TalkBack, external keyboard, and reduced-motion navigation still need device runs. Some compact controls rely on `hitSlop`; inspect effective targets in runtime accessibility tools.
- Changes add no dependency, asset, catalog record, or runtime polling. Resize calculations are small pure functions. No measured FPS, RAM, startup, or binary-size result is claimed. The food catalog remains intact.

## 8. Validation results and device evidence

The baseline before the earlier responsive changes had 99 passing test files, one widget asset-catalog test timeout at 5 seconds, 1,044 passing tests, and one skipped test. That earlier compatibility pass ended with 102 files, 1,053 passing tests and one skipped at a 15-second timeout. The final cleanup results are in section 10.

| Check | Result |
| --- | --- |
| TypeScript (`npm run typecheck`) | Passed in the earlier compatibility pass; final cleanup rerun passed (section 10). |
| ESLint (`npm run lint`) | Passed in the earlier compatibility pass; final cleanup rerun passed (section 10). |
| Full Vitest suite | Earlier pass: 102 files, 1,053 passed, one skipped. Final cleanup: 102 files, 1,058 passed, one skipped (section 10). |
| Expo Doctor | 19/20 checks passed; SDK version alignment check failed as listed above. |
| Public Expo config | Parsed; SDK 58, portrait, iOS 16.4/tablet true, 16 plugins. |
| Release source scan | Passed: 309 candidate paths, no private credential patterns. |
| Widget background validator | Passed; nine motivation optimized assets validated. Eight workout optimized assets retained. |
| Android/iOS JS exports | Both passed. Android: 3,251 modules, 24 MB Hermes bundle; iOS: 3,180 modules, 24 MB Hermes bundle. These are JS/asset exports, not native builds. |
| Export artifacts | `.compatibility-export-android/` and `.compatibility-export-ios/` remain as untracked local validation outputs. Automatic command review rejected their recursive removal; they are not part of the app source changes. |
| Android emulator/physical device | Pixel_8 AVD (Android 15, x86_64, 1080×2400 physical pixels at density 420) booted locally. A current local Gradle debug build was started and **cancelled at the user's request before completion/install** because of resource use. The emulator was stopped; `adb devices` is empty. No app screen was tested, no physical device connected. An old debug APK dated 2026-11-15 cannot validate current source. |
| iOS simulator/physical device | Not available/connected on this Windows workstation. |
| Screenshots | Existing repository screenshots predate this change; no before/after native screenshots were captured. |

**Device-category evidence:** Android small, standard, tall, large, older and OEM phones; iPhone SE/standard/Plus/Pro/Pro Max; iPad Mini/standard/Air/Pro; Android tablets; fold/flip devices: source implementation inspected and geometry tests passed, **no current app verification on emulator or physical hardware**. Surface Duo and Duo 2: single-panel fallback only, **spanning unsupported/unverified**. Android widgets: known unsupported. Apple foldable/flip cover displays: no supported capability claimed. The emulator boot proves only that the virtual OS ran, not that Cubyfit ran on it.

| Category | Source implementation | Automated evidence | Current app on emulator | Physical device | Remaining status |
| --- | --- | --- | --- | --- | --- |
| Small/standard/large Android phones, including Galaxy A/S, Xiaomi/Redmi/Poco, Pixel, OnePlus/Oppo/Realme/Honor | Shared compact layout fixes complete; OEM cutouts/nav still unverified | Logical widths, routes, suite pass | Not tested | Not tested | Device-specific UI/keyboard checks required |
| iPhone SE, standard, Plus, Pro/Pro Max | Shared iOS inset/auth/paywall source reviewed | Logical widths, routes, suite pass | Not tested | Not tested | Notch, Dynamic Island and home indicator checks required |
| iPad Mini, standard, Air, Pro | Centered readable source layout; landscape/multitasking unverified | Medium/expanded fixtures pass | Not tested | Not tested | Tablet UX and Stage Manager checks required |
| Android tablets (Galaxy Tab, Pixel Tablet, Lenovo, Xiaomi/Redmi) | Bounded content and responsive tab source present | Medium/large fixtures pass | Not tested | Not tested | Rotation, split-screen, system bars required |
| Fold-style inner/outer Android screens (Galaxy Z Fold, Pixel Fold, OnePlus Open, Honor Magic V) | Window resizing path present; no hinge-aware layout | Narrow/expanded and transition geometry pass | Not tested | Not tested | Fold transition, activity recreation, hinge required |
| Flip-style main displays (Galaxy Z Flip, Razr) | Tall/narrow layout and short sheet source fixes present | Tall/reduced-height fixtures pass | Not tested | Not tested | Tabletop posture and keyboard required; cover screen optional/unsupported |
| Surface Duo/Duo 2 and other dual-screen spanning | Single-panel fallback only | Window fixtures only | Not tested | Not tested | Physical hinge spanning unsupported until native feature data and tests |
| iOS widgets | Existing supported-family source retained | Widget unit/render tests pass | Not tested | Not tested | Native family/refresh/tap/account tests required |
| Android widgets | Disabled in config | Config assertion only | Not tested | Not tested | Known unsupported capability |
| Apple foldable category | No specific supported hardware target established | Not applicable | Not tested | Not tested | No compatibility claim |

## 9. Reproducible window matrix and next-build manual checklist

Use logical application-window fixtures `320×568`, `360×640`, `360×800`, `390×844`, `430×932`, `360×960`, `568×320`, `600×960`, `768×1024`, `820×1180`, `1024×768`, `1024×1366`, `1200×800`, `1440×900`, plus 260/280-wide split windows and 400×300 reduced height. These are test fixtures, not exact device specifications. For every fixture, check all four theme combinations and EN/FR/AR at default and large font scale.

1. On a **current development build**, traverse every route in section 3. Check horizontal overflow, full scrolling, safe areas, tab/header actions, charts, images, dialogs and empty/error states. Test notch, Dynamic Island, Android cutout, gesture and three-button navigation.
2. Open every input flow with numeric, software and external keyboards. Confirm focused fields and submit/delete controls stay reachable in 320-wide and landscape/short windows. Dismiss and reopen each sheet with the keyboard visible.
3. On Android tablets and foldables, rotate and resize in split screen while home, a form, a food sheet, an active workout and paywall are open. Fold/unfold in both directions. Start rest, adjust it, background/foreground, fold/unfold, recreate the activity, then kill/restart the process; verify the countdown uses the original deadline, expires once, and does not return after skip, workout completion, or account switching. Confirm pause/resume leaves rest behavior unchanged. Verify navigation stack, form text, elapsed timer, completed sets, habit and nutrition data, catalog download, sync, sign-in and account identity.
4. On actual dual-screen spanning hardware, place important controls on both sides of the hinge, including dialogs and text fields. Until this succeeds with hinge-aware native layout, classify spanning as unsupported.
5. Exercise Google/Apple/email auth, purchase/restore, consent/ad display, notifications, deep links, widgets and account deletion on release-candidate native builds without production-side mutations. Check signed-out and account-switch widget states.
6. Use VoiceOver/TalkBack, large fonts, reduced motion and hardware keyboard focus. Capture screenshots per device/window/theme/language and compare with existing phone references.
7. Run `npm run typecheck`, `npm run lint`, `npm test -- --testTimeout=15000`, `npx expo-doctor`, release/archive checks, and Android/iOS JS exports. Align SDK-compatible package versions in a separate reviewed dependency update before final native builds.

The manual matrix is required because pure geometry tests and Metro exports do not validate OS insets, fold posture, widget rendering, keyboard behavior, native SDKs, purchases, or data restoration on actual devices.

## 10. Final source-level cleanup (2026-12-09)

### Rest persistence and regression coverage

`src/data/schema.ts` adds the local `workout_rest_timers` migration and account-deletion classification. `src/data/db.ts` restores the deadline through an owner-scoped join, writes it only for the owner's unfinished running or paused workout, and removes it on completion or discard. `src/core/types.ts` describes the local joined field; `src/core/restTimer.ts` rejects expired, malformed, or completed-session deadlines. `src/app/workout-form.tsx` restores the deadline on hydration, clears it on account change, serializes rest actions with existing workout writes, and preserves the four-second "Rest over" hold using the absolute deadline. The existing workout pause/resume state does not pause the rest countdown; that behavior is preserved. No cloud schema, auth, payment, theme, translation, widget, or native orientation code was changed. `tests/workout-finish-and-rest.test.ts`, `tests/local-data-clear.test.ts` and `tests/ui-responsive-polish.test.ts` cover calculation, restoration, expiration, cancellation, storage, account isolation, completion, and the updated hold behavior. Source-level pass; activity recreation and process death need a current native build.

### EAS upload exclusions

`.easignore` now excludes `.compatibility-export-android/`, `.compatibility-export-ios/`, `work/`, `design-handoff/`, `home-polish-device-screenshots/`, `qa-screenshots/`, `.audit-device-screen.png`, and `.git/` from future uploads. These are archive-only rules; no local directory or file was deleted. A local `ignore`-parser check confirms all eight targets are excluded while `assets/foods-full-v4.sqlite.gz`, `assets/foods-starter-v4.db`, `src/data/catalog/exercises.json`, widget assets, `app.json`, `package.json`, and config plugins remain included. This is a lightweight rule check, **not** a fresh EAS archive-stage copy. The application-size audit measured about 264.9 MB in `work/`, 118.7 MB in shallow archive Git metadata, and 6.0 MB in review artifacts; actual compressed upload savings are unmeasured. [Expo's project-upload documentation](https://docs.expo.dev/build-reference/project-upload/) says the default archive carries shallow Git metadata but EAS CLI reads repository metadata before archiving. [Expo's `.easignore` guidance](https://docs.expo.dev/build-reference/easignore/) explicitly permits excluding `.git`. No project build script reads Git on the worker; version/build-number resolution remains with EAS CLI and `eas.json`. Recheck the final archive and version metadata at the next planned build.

### Controlled SDK dependency plan

The installed versions below were read from `node_modules`; recommendations are the exact Expo Doctor SDK 58 expectations from the last local diagnostic. No package or lockfile was changed.

| Package | Installed | Expo Doctor recommendation |
| --- | --- | --- |
| `react-native-screens` | 4.30.1 | `~4.31.0` |
| `@expo/ui` | 58.1.0 | `~58.1.1` |
| `expo` | 58.1.0 | `~58.1.2` |
| `expo-file-system` | 58.0.15 | `~58.0.17` |
| `expo-notifications` | 58.1.10 | `~58.1.11` |
| `expo-router` | 58.0.33 | `~58.0.35` |
| `expo-secure-store` | 58.0.3 | `~58.0.4` |
| `expo-status-bar` | 58.0.5 | `~58.0.6` |
| `expo-widgets` | 58.0.31 | `~58.0.32` |

These are direct SDK version mismatches. Existing npm security overrides target transitive `ws`, Convex's `ws`, Sentry's `glob`, and Expo Fingerprint's `minimatch`; none directly pins these nine packages. `npm ls ws glob minimatch --all --depth=5` passed locally: the overridden `ws` versions resolve to 7.5.14/8.23.1, Sentry's `glob` to 14.0.6, and Expo Fingerprint's `minimatch` to 11.0.10. A controlled dependency update should use `npx expo install --check`, review SDK 58 patch changelogs and `npm ls` override resolution, align all nine together with `npx expo install` in a separate approved task, then rerun Doctor, security/lockfile checks, full tests and current native build verification. Do not assume the transitive override tree stays identical after an upgrade.

### Final local validation and limits

The final source pass used only TypeScript, ESLint, Vitest and a local ignore-rule parser. The 15-second focused run passed 82 tests across the rest, sync, layout and account-cleanup suites; the dedicated database-backed rest storage test also passed. The 15-second full suite initially exposed three regressions: the first database design violated the strict cloud workout schema in two sync tests, and a source assertion expected the old timeout expression. The design was corrected to a separate local table and the assertion updated. **Final rerun: TypeScript passed; ESLint passed with zero warnings; 102 test files passed, 1,058 tests passed, one skipped.** No emulator, simulator, Metro server, Gradle/Xcode/EAS build, deployment, dependency install, commit, or push was started in this cleanup. Actual phone, tablet, foldable, Surface Duo hinge, iOS widget, native rotation, split-screen, keyboard, accessibility, auth and purchase behavior remain unverified as described in sections 8–9. The source fixes are ready for the next planned device matrix, but physical compatibility is not yet certified.
