# Cubyfit: iOS Workout widget design implementation

**Scope:** the Workout widget family only. The Habits, Nutrition and Motivation layouts are unchanged; the only shared changes are new palette tokens and new URL patterns, both covered by their tests. Nothing was built, deployed, committed or pushed.

**Status:** implemented and covered by automated tests. **It has not been rendered on a physical iPhone, and no native preview exists.** This environment is Windows: there is no Xcode, no simulator, and `expo prebuild` refuses to generate the iOS project here. Three kinds of evidence are kept apart in this report:

- **Stub-runtime tests:** the layout is compiled as Metro compiles it and evaluated against a stub of the widget runtime. These check structure, text, colours and URLs.
- **Fixture Xcode-project tests:** the artwork plugin is checked against a minimal project file.
- **Native rendering:** artwork drawing, image loading, tap navigation and Liquid Glass. None of these has been verified.

## 1. Implemented widget families

| Family | Content |
| --- | --- |
| `systemMedium` | Today's workout (icon, heading, routine name, "5 exercises · 18 sets", Start pill) │ This week (seven day capsules, weekday letters, "3 of 4 sessions") |
| `systemLarge` | Heading, routine name, summary; up to four planned exercises with number, name and planned sets; overflow line; week strip; "3 of 4 this week", last session, Start pill |
| `accessoryCircular` | Native `Gauge` (`.accessoryCircularCapacity`) for the week, dumbbell symbol and "3/4" |
| `accessoryRectangular` | "Today", routine name, then "5 exercises · 3 of 4 done this week" |
| `accessoryInline` | Dumbbell symbol and routine name |

The widget kind `CubyfitWorkout` is unchanged, as are the extension (`com.bettereveryday.fitness.ExpoWidgetsTarget`) and the App Group (`group.com.bettereveryday.fitness`).

## 2. Removal of the small Workout widget

`systemSmall` is no longer listed in `CubyfitWorkout.supportedFamilies` in `app.json`. Nutrition, Habits and Motivation still offer it.

**Expected behaviour on iPhones that already have a small Workout widget:**

- **Until the new build is installed:** nothing changes. The old extension still registers small.
- **After the new build:** WidgetKit stops offering that size. It removes, or shows as unavailable, any placed instance of a size that is no longer supported. People have to re-add the widget as medium or large, so this should be mentioned in release notes.
- **Safety net:** if iOS still renders a leftover small instance, the layout draws the compact "Today's workout" column instead of crashing.

## 3. Comparison with the four references

| Reference element | Implementation |
| --- | --- |
| Expressive background in all four themes (no white cards) | The supplied artwork, drawn over a matching native gradient |
| Volt: uppercase spaced heading ("TODAY'S WORKOUT") / Lotus: sentence case | As in the references. Arabic is never uppercased |
| Large bold routine name | 26 pt (medium) and 32 pt (large), heavy rounded, up to two lines, shrinks before truncating |
| "Upper body · 52 min" | **Different, on purpose:** the app has no reliable routine category or duration estimate (see §13). The widget shows the Train screen's real summary instead, "5 exercises · 18 sets" |
| Start pill (lime / white with purple / pink) | Same colours. It carries a play symbol, or a check for View, a calendar for Open, or ＋ for Create |
| Day capsules with routine initials, outlined today | Filled = done, outlined accent = planned today, dashed = missed, muted = rest, faint outline = nothing planned |
| Thin divider, bottom-aligned week block (medium) | Same layout |
| Numbered exercise rows with separators (large) | Numbers in the accent colour, semibold names, muted set details, hairline separators |
| "+1 more · Triceps Pushdown" | Same wording. With two or more hidden exercises: "+N more exercises" |
| No wordmark | No CUBYFIT wordmark: none of the references has one, and it would crowd the layout |

## 4. Background asset mapping

| Theme | Medium (2:1) | Large (1:1) |
| --- | --- | --- |
| Volt Light | `1by2 volt light.webp` → `WorkoutVoltLightMedium` | `1by1 volt light.webp` → `WorkoutVoltLightLarge` |
| Volt Dark | `1by2 volt darrk.webp` → `WorkoutVoltDarkMedium` | `1by1 volt dark.webp` → `WorkoutVoltDarkLarge` |
| Lotus Light | `1by2 lotus light.webp` → `WorkoutLotusLightMedium` | `2by2 lotus light(2).webp` → `WorkoutLotusLightLarge` |
| Lotus Dark | `1by2 lotus dark.webp` → `WorkoutLotusDarkMedium` | `2by2 lotus dark(1).webp` → `WorkoutLotusDarkLarge` |

- **How the images were matched:** by their actual proportions (1774×887 is the rectangle, 1254×1254 the square) and by their colours.
- **Which copies were used:** the copies attached to this conversation. They were saved under the requested filenames in `assets/widgets/workout/source/`.
- **Action needed:** if the original exports are higher quality, drop them into that folder and re-run the resize step (§5).

## 5. Asset optimization

The optimized copies are in `assets/widgets/workout/optimized/`. They were resized with Lanczos to iPhone @3x widget dimensions and saved as JPEG at quality 86 with 4:4:4 colour, because the asset catalog needs PNG or JPEG and the artwork has no transparency.

| File | Source (size, bytes) | Optimized |
| --- | --- | --- |
| WorkoutLotusLightMedium.jpg | 1774×887, 29 KB | 1092×546, 32 KB |
| WorkoutVoltDarkMedium.jpg | 1774×887, 18 KB | 1092×546, 22 KB |
| WorkoutVoltLightMedium.jpg | 1774×887, 9 KB | 1092×546, 24 KB |
| WorkoutLotusDarkMedium.jpg | 1774×887, 11 KB | 1092×546, 26 KB |
| WorkoutLotusDarkLarge.jpg | 1254×1254, 24 KB | 1152×1152, 53 KB |
| WorkoutLotusLightLarge.jpg | 1254×1254, 12 KB | 1152×1152, 57 KB |
| WorkoutVoltDarkLarge.jpg | 1254×1254, 19 KB | 1152×1152, 44 KB |
| WorkoutVoltLightLarge.jpg | 1254×1254, 22 KB | 1152×1152, 50 KB |

- **Bundle size:** about 308 KB in total. The JPEGs are larger in bytes than the WebP sources, but they are what the asset catalog accepts.
- **Memory:** a large image decodes to about 5.3 MB, well within the widget extension's memory budget.
- **Snapshots:** no image data is included. The snapshot names nothing; the layout derives the asset name from the theme, appearance and size.

## 6. Native background-loading mechanism

- `@expo/ui`'s `Image(assetName:)` calls SwiftUI `Image(name)`. Inside the extension this reads the **extension's own bundle**, so it works offline, with the app closed, and without App Group file copies or downloads.
- `expo-widgets` 58 has no option for adding images to its target, so a small project plugin, `plugins/withWidgetBackgrounds.js`, does it:
  1. **When the native project is generated:** it writes `ios/ExpoWidgetsTarget/WidgetBackgrounds.xcassets` with eight single-scale image sets (the Motivation task later renamed the plugin and catalog and added the Motivation backgrounds to the same catalog).
  2. **In the Xcode project:** it adds that catalog to **only** the `ExpoWidgetsTarget` Resources build phase, creating the phase when the widget target has none, and does nothing if the catalog is already there.
- **Plugin order:** it is listed **before** `expo-widgets` in `app.config.js`. Expo runs the Xcode-project steps in reverse order of the plugin list, which I confirmed in `withMod`, so this one runs after the widget target exists. If that ever changes, the build stops with a clear message.
- **Verified:** a fixture test replays `expo-widgets`' own target setup on a minimal Xcode project, applies the plugin twice, and checks that the catalog is in the widget's Resources phase, that the app's Resources phase is untouched, and that the file sits in the `ExpoWidgetsTarget` group.
- **Not verified:** a real `prebuild` and Xcode build. Both need macOS or EAS.
- **Drawing:** `resizable()` + `aspectRatio(.fill)` + full-bleed `frame(topTrailing)` + `clipped()`. Proportions are kept: medium images are cropped slightly top and bottom, large images slightly at the sides, and the top-right decoration stays in view. The artwork covers the whole widget, because the layout owns its margins (`contentMarginsDisabled`).

## 7. Volt/Lotus and native appearance

- **Same rule as the other widgets:** Volt or Lotus comes from the app, and light or dark from `environment.colorScheme`. The artwork name follows that resolved appearance.
- **Tested:** all four app × iPhone combinations, for both sizes.
- **New palette tokens** (`wStart`, `wEnd`, `wFg`, `wMuted`, `wAccent`, `wOnAccent`, `wTrack`, `wLine`) come from the brand colours:
  - **Volt:** lime accent with navy ink.
  - **Lotus light:** white pill with violet text.
  - **Lotus dark:** orchid pill with white text.
  - **All four:** white primary text, with lilac or light-blue secondary text.
- **No dotted texture** is drawn over the artwork.

## 8. Liquid Glass, clear and tinted behaviour

- **Removable background:** the native `containerBackground` gradient stays removable.
- **When the artwork is hidden:** whenever `widgetRenderingMode != fullColor` (tinted, clear or Liquid Glass), when `showsContainerBackground == false`, or when `isLuminanceReduced` is set.
- **In those modes:** content switches to the system label colours.
  - A completed day becomes an outlined capsule with a ✓ symbol.
  - The Start pill uses a translucent system fill with label-coloured text.
  - Missed, today and planned days stay distinct through dashed versus solid outlines and symbols. Counts and text are unchanged.
- **Not used:** no blur and no simulated glass.
- **Limitation:** `@expo/ui` 58.1 does not offer `widgetAccentable()`, so Volt/Lotus accents cannot survive iOS tinting. No dependency was added to work around this.

## 9. Medium layout

- **Left column, flexible width:** heading, routine name, summary, and a Start pill at the bottom.
- **Divider:** one point wide.
- **Right column, fixed at 122 pt:** "This week" at the top, then the 14 × 20 pt day capsules with weekday letters, then "**3 of 4** sessions", all aligned to the bottom so the artwork shows above.
- **Arabic:** the column order is reversed.

## 10. Large layout

- **Header:** heading, 32 pt name and summary.
- **Exercise list:** up to four rows plus the overflow line.
- **Bottom:** the week strip (capsules sharing the width, 22 pt tall), then "**3 of 4** this week" with "last: Pull Day, 2 days ago" underneath, and the Start pill on the right.
- **Space priorities:** the spacers have maximum heights, so on a compact iPhone they shrink first. The last-session line is the first text to give way, through scaling.

## 11. Weekly calendar and completion rules

All of this comes from the Train screen's own logic (`workoutCalendarData`, `workoutDayStatus` and `weekStart`). No second calendar was written.

- **Week:** **Monday-first**, the app's `weekStart`. Weekday letters are localized (M T W T F S S, L M M J V S D, and Arabic). Past days use the weekly plan that applied at the time (`planInForce` with the plan history), and one-off rest days and per-day overrides are respected.
- **Day states:**

  | State | Meaning |
  | --- | --- |
  | `done` | A completed session that day |
  | `today` | Planned today, not done yet |
  | `active` | Today, with a session running or paused |
  | `planned` | A future planned day |
  | `missed` | A past planned day with no session |
  | `rest` | A rest day |
  | `open` | Nothing planned |

- **Initials:** the first letter or digit of the real routine name, or of the completed session's name on an unplanned day. When there is no usable character (for example an emoji-only name), or names are hidden, a symbol is shown instead (✓, ▶, •, −).
- **Count:** "done of planned" counts **planned days with at least one completed session**. Two sessions on Monday count once. An unplanned session is shown on its day but never added to the planned count.
- **Weeks with no planned days:** the summary shows the honest session count ("2 sessions"). The lock-screen gauge then reads 0 rather than dividing by zero.

## 12. Exercise preview

- **Data:** the routine's exercises in their stored `position` order, with planned sets from the existing `training.routine-sets.v1:<id>` preference (`decodeRoutineTargets`, the same data the Train screen's "Routine details" sheet uses).
- **Set details (`setSummary`):**
  - Equal values are shown once ("3 × 12 · 40 kg").
  - Differing values are shown as a range ("3 × 8–12 · 18–20 kg").
  - Timed exercises show "3 × 45 s" or "3 × 1:30–2 min".
  - Bodyweight and reps-only exercises show no weight. A weight of 0 is also omitted.
  - A value is shown only when every set has it; otherwise the widget falls back to "3 sets". With no planned sets, the detail is empty.
- **Units:** weights are in kg, the only unit training data uses in Cubyfit (there is no kg/lb setting for workouts). Numbers are localized.

## 13. Duration and muscle-group sources

I checked the routine, exercise and workout tables and the Train screen:

- **Duration:** there is no estimate. Only past sessions have a `duration_min`. Showing a previous session's time as today's duration would be misleading, so **no duration is shown**.
- **Category:** routines have no category. Catalogue exercises carry muscle groups, but turning those into "Upper body" would be a new classification the app does not make, so **no category is shown**.
- **What is shown instead:** the app's own summary, "N exercises · N sets" (the same text as on the Train screen).
- **References:** wherever they say "52 min", the widget shows real exercise and set counts.

## 14. Start shortcut and routine navigation

Opening `/workout-form` without an id **starts a session** (`beginWorkoutSession`), so the widget never links there. Every widget link goes to the Train tab, which checks the id against the signed-in account's already-loaded data:

| State | Widget URL | What the app does (`(tabs)/workouts.tsx`) |
| --- | --- | --- |
| Planned | `betterday:///workouts?routine=<id>` | Opens that routine's existing **details sheet** (exercises and planned sets) if the routine belongs to this account |
| Active or paused | `…/workouts?session=<id>` | Resumes **that** session only if it is this account's open workout |
| Completed | `…/workouts?workout=<id>` | Opens that completed workout only if it is in this account's training history |
| Rest / nothing planned | `betterday:///workouts` | The Train tab |
| No routines | `betterday:///routine-form` | The existing create-routine form |

- **Unknown, deleted, other-account or malformed ids:** the Train tab simply stays open.
- **Before publishing:** the model only puts an id into a URL when it matches `[A-Za-z0-9_-]{1,64}`. Anything else falls back to the plain Train URL instead of being rejected by the URL allow-list.
- **One tap target:** the whole widget carries the URL, and the Start pill is a visual cue. This matches the references and avoids relying on per-region `Link` support in the widget runtime.
- **Checks kept:** sign-in, onboarding and eligibility checks still apply through Expo Router. Free/Pro limits and active-workout safeguards stay in the existing screens.

**Starting from the details sheet:** the routine details sheet now has a primary **Start workout** button above "Edit routine", added at your request after the first pass. It is shown when the routine has at least one exercise. It calls the same `startRoutine` as the Today card's ▶ and the routine menu, so the workout form's existing "workout already in progress" guard still applies. The flow is now: widget Start → details sheet (exercises and planned sets) → **Start workout** → session begins.

## 15. The shortcut never starts a workout

- **What the widget can do:** it only produces URLs. It has no buttons, App Intents or writes.
- **What the app does with them:** the Train-tab handler opens a details sheet, or navigates to an *existing* session or completed workout by id. It never calls `beginWorkoutSession` and never passes `routine=` to the workout form.
- **Tests:** the render tests check that no widget URL points at `workout-form`. The source checks confirm the handler's behaviour.
- **The only way a session starts** is still an in-app button: **Start workout** in the details sheet, or ▶ on the Today card or in the routine menu.

## 16. Special states

| State | Widget |
| --- | --- |
| Planned | Routine, summary, preview (large), Start |
| Completed today | "Completed" session name, **View** (✓), today's capsule filled |
| Active / paused | Session name, **Resume**, today's capsule outlined with ▶ |
| Rest day | "Rest day", "Recovery is part of the plan", week kept, no Start pill |
| Nothing planned | "No workout planned", **Open** → Train |
| No routines | "No routines yet", **Create** → create routine |
| Signed out / stale / data hidden / new day | Neutral notice, no week or names. The midnight-rollover snapshot is unchanged |

## 17. Lock-screen accessories

- **Circular:** `AccessoryWidgetBackground` and a native `Gauge` (circular capacity) showing **weekly** progress, with a dumbbell symbol and "3/4" (or the session count when nothing is planned). It does not show exercises or sets.
- **Rectangular:** "Today" (or the session status when it is not a planned day), the routine name, and "5 exercises · 3 of 4 done this week".
- **Inline:** dumbbell symbol and routine name, or "Rest day" / "No workout planned".
- **Common to all three:** system colours only, no artwork and no Start. Names are marked `privacySensitive()`, and the tap opens the same safe destination.

## 18. Privacy and account isolation

- **"Show habit and exercise names" off (the default):** the widget shows "Workout planned" instead of the routine name. There are no exercise names, weights, session names or day initials; symbols replace the initials. The last session shows only "last: 3 days ago". Counts remain.
- **Daily data hidden, signed out, unavailable or stale:** neutral snapshots with an empty week and preview, and the plain Train URL.
- **Account isolation:**
  - Routines, completed sessions and the open workout are filtered by `owner_id`, so another account's routine is treated as not planned.
  - The Train tab checks every link id against the signed-in account's data again.
  - The publish gate and logout / account-switch / deletion cleanup are unchanged.
- **What the snapshot contains:** routine and session ids (inside URLs only), at most four exercise rows and seven day entries. No catalogue, no full history, no credentials.

## 19. Modified files (this task)

- `src/widgets/WorkoutWidget.tsx`: new medium, large and accessory layouts, artwork drawing, appearance handling.
- `src/widgets/workoutDesign.ts` (new): week states and counts, initials, set summaries.
- `src/widgets/model.ts`: new Workout snapshot fields, EN/FR/AR strings, safe action URLs, URL allow-list and validation.
- `src/widgets/widgetDesign.ts`, `src/widgets/initialTheme.ts`: Workout palette tokens.
- `src/app/(tabs)/workouts.tsx`: widget link handling (details sheet, existing session, completed workout), plus the **Start workout** button in the routine details sheet.
- `plugins/withWidgetBackgrounds.js` (new) and `app.config.js` (plugin registered before `expo-widgets`).
- `app.json`: Workout families are now medium, large and the three accessories.
- `assets/widgets/workout/source/*` (8 source images), `assets/widgets/workout/optimized/*` (8 JPEGs).
- Tests:
  - `tests/workout-widget-design.test.ts` (new).
  - `tests/widgets-render.test.ts`: Workout layouts, artwork mapping, tint, accessories, RTL.
  - `tests/widget-design.test.ts`, `tests/widgets.test.ts`: family registration, Workout palette and wordmark rules, the no-routines state.
  - `tests/fixtures/minimal-ios.pbxproj`: the fixture Xcode project for the plugin test.

**Line endings:** Python-based edits in this session and the previous one had saved some files with CRLF line endings, which broke an exact-text test. They were converted back to the repository's LF. Git sees no content change from that conversion.

## 20. Performance

- No new requests, polling, timers or animations.
- The week is computed in one pass from data the publisher already reads (training workouts, rest days, preferences), and the preview needs at most five exercise lookups.
- The artwork is one image per widget, decoded by WidgetKit from the extension bundle. No image data goes into snapshots.
- View count: up to 7 day capsules, 4 rows and a few labels.

## 21. Automated validation (2026-12-05)

| Check | Result |
| --- | --- |
| App TypeScript | pass |
| Convex TypeScript | pass |
| ESLint | pass |
| Full Vitest suite | **90 files, 909 passed, 1 skipped** (baseline: 884 passed) |
| `workout-widget-design` (20 tests) and Workout render cases | pass |
| `expo config --type public` | pass. Workout: medium, large, three accessories. Habits, Nutrition and Motivation unchanged |
| `expo config --type introspect` | pass |
| iOS / Android JS bundles | pass |
| `git diff --check` | pass |
| `expo prebuild --platform ios` | **not possible on Windows.** The Xcode wiring is covered by the fixture test above |

## 22. Native rebuild requirements

A **new native iOS build is required** for:

- the Workout family changes (removing small, adding large and the three accessories);
- the bundled artwork asset catalog (the `WidgetBackgrounds.xcassets` resource in the extension);
- the Habits family additions from the earlier task.

Metro cannot update either the family list or the bundled images.

JavaScript-only (works with a dev client or a JS update on an existing build):

- the layout code (stored as layout strings);
- snapshot fields;
- the Train-tab deep-link handling.

On the current build, the existing medium Workout widget would show the new layout over the gradient fallback, because the artwork asset does not exist there yet. No EAS build was started.

## 23. Remaining physical-device testing

1. Artwork in all eight variants: crisp edges, no distortion, top-right decoration visible, crop behaviour on compact and Pro Max phones.
2. Tinted, clear and Liquid Glass home screens; StandBy (background removed).
3. Medium and large text fitting with long routine names, French and Arabic; the bottom row of large on small phones.
4. Tapping each state:
   - planned → details sheet;
   - active → the same session, resumed without a new one;
   - completed → read-only view;
   - stale or deleted routine → Train tab.
   
   Test this cold-start and from the background, and confirm sign-in is required first when signed out.
5. Lock-screen accessories in vibrant mode and while locked (privacy redaction).
6. What happens to existing small Workout widgets after upgrading.

## 24. Unsupported capabilities and alternatives chosen

| Capability | Status | Alternative |
| --- | --- | --- |
| `widgetAccentable()` | Not exposed by `@expo/ui` 58.1 | Semantic colours, outlines and symbols in tinted modes |
| Image as `containerBackground` | Not exposed (it takes a shape style only) | Artwork drawn as full-bleed content only in full colour, over a removable native gradient |
| Images in the `expo-widgets` target | No built-in option | Local config plugin that adds an asset catalog |
| Separate tap regions | Not relied on | The whole widget opens the same safe destination |
| Routine duration and category | Not in app data | Real exercise and set counts |
| Start button inside the routine details sheet | Was missing | Added (**Start workout**, same start path as ▶) |
