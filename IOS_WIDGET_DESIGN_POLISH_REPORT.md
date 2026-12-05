# Cubyfit — native iOS widget design polish (pre-launch)

Date: 2026-12-04 · Branch: `working` · Nothing was committed, pushed, deployed or built with EAS. No credentials, identifiers, Convex data or App Group settings were touched.

> **Status in one line.** All nine layouts are implemented and pass automated checks, including a render smoke test of the compiled widget code. **None of this has been seen on an iPhone yet**, and a **new native build is required** (see §12) because the large Habits size and the margin setting are widget-extension registration changes.
>
> The two reference screenshots described in the brief were not attached to the message. The in-app Motivation card source (`src/ui/motivation/MotivationCardFace.tsx`, `CardBackdrop`) was used as the design reference instead.

---

## 1. The nine layouts

| Widget | Small (2×2) | Medium (2×4) | Large (4×4) |
|---|---|---|---|
| **Nutrition** | Kcal consumed (heavy) / target, kcal bar, three compact macro columns (protein, carbs, fat) | Left: kcal hero, bar, "Remaining" or "Over target". Right: macro rows with `value / target` and a mini bar when a goal exists. Date top-right, **CUBYFIT** bottom-right | — |
| **Habits** | "Habits" + done/scheduled + bar, then up to 4 ordered habits with mini status rings (3 rows + "+N more" when there are more) | "Today's habits" + count + bar, then **4 circular rings side by side** for the next incomplete habits, "+N more", **CUBYFIT** | Header + count + **percentage** + bar, then **two rows of four rings** (first 8 in order, completed kept in place), "+N more", **CUBYFIT** |
| **Workout** | Phase badge, routine or state name, status pill, exercise count | Name, status pill, count, a one-line state hint, then up to 3 exercises (or a large state badge when there are none), "Open workout ›", **CUBYFIT** | — |
| **Motivation** | Category (when it fits), short accent rule, **complete phrase** | Category + date, accent rule, **complete phrase** in the card's uppercase style, attribution, **CUBYFIT** | — |

- Small widgets never show CUBYFIT. No widget shows the logo.
- Every widget is display-only. Tapping keeps the existing `widgetURL` deep links (`betterday:///nutrition|habits|workouts|motivation`).
- There are no buttons, App Intents, quantity increments, offline queues or data writes. A test asserts this.

**Workout states:**

| Phase | Badge symbol | Hint line |
|---|---|---|
| Planned | dumbbell | (none) |
| In progress | timer, filled accent badge | "Your session is running" |
| Paused | pause | "Pick up where you left off" |
| Completed | check, filled accent badge | "Session logged today" |
| Rest day | leaf | "Recovery is part of the plan" |
| Nothing planned | calendar | "Plan a session in Cubyfit" |

On the medium size, a completed or empty day shows a large badge in the right column instead of leaving blank space.

## 2. Shared dotted-gradient design

Every layout uses the same wrapper inside its widget function:

- **Gradient:** `containerBackground({ type: 'linearGradient', … startPoint {x:1,y:0} → endPoint {x:0,y:1} })`, from top-right to bottom-left. The three stops use the in-app `CardBackdrop` recipe:
  - **Light:** brand *lilac* (soft blue in Volt, soft lavender in Lotus) → *mist* → card white.
  - **Dark:** a faint brand-*lavender* wash (blue in Volt, purple in Lotus) over the dark card surface.
- **Dots:** a **single native Swift Charts view** (`<Chart type="point" showGrid={false}>`) renders an evenly spaced grid across the full widget:
  - 11×11 dots on small, 21×11 on medium, 21×21 on large.
  - One view instead of hundreds. The chart stretches to the real widget size, so spacing adapts to every iPhone.
  - Dot colour is the card's own dot tint: about 15% violet or navy on light, 16% lavender on dark.
  - Swift Charts is iOS 16+ and already part of `@expo/ui`.
- **Margins:** the widgets now set `contentMarginsDisabled: true` and pad themselves using `environment.widgetContentMargins`, which reports the system's default margins (16 pt fallback on iOS 16). This lets the gradient and dots reach every edge and removes the **double margin** described in §8.
- **Typography:** Cubyfit's custom display font is not bundled into the widget extension; widgets can only use fonts embedded in the extension. The layouts use the closest native equivalent: SF Pro Rounded **heavy** for numbers, names and phrases, bold or semibold for labels, and small tracked uppercase for category and CUBYFIT labels, as on the card.

## 3. Volt / Lotus theme family

- The app already publishes `style` through the existing snapshot path.
- `widgetTheme(style, appearance)` in `src/widgets/widgetDesign.ts` now produces **both** a light palette (from the Shore tokens) and a dark palette:
  - The dark palette uses the user's own dark appearance (Deep or Abyss) if the app is dark, otherwise Deep.
  - All colours come from the existing tokens: `getAppearancePalette`, `brandFor` and the habit category colours from `groupColors`.
  - `groupColors` was moved unchanged into the pure `src/ui/habitGroupColors.ts` (re-exported by `HabitVisuals`) so the snapshot builder can use it outside React Native.
- Colours are normalised to `#RRGGBB` or `#RRGGBBAA`. The native colour parser in expo-modules-core accepts both; I checked the Swift source.

## 4. Native iPhone appearance

Each widget picks its palette with:

`environment.colorScheme ? colorScheme === 'dark' : theme.appDark`

So the iPhone's widget appearance always wins (Volt Light app + dark iPhone → Volt Dark widget, and so on). The app's own light/dark setting is used only if iOS reports nothing. Tests cover all four combinations.

## 5. Tinted rendering and its limits

- When `widgetRenderingMode` is anything other than `fullColor` (the tinted or clear home-screen styles):
  - the dots are removed;
  - text and rings use semantic colours (`label`, `secondaryLabel`, `tertiaryLabel`);
  - iOS replaces the container background with its own treatment.
- The gradient is still declared, but iOS intentionally ignores or desaturates container backgrounds in these modes. **Gradient and dots are not visible in tinted or clear styles, by design.**
- Dots are also hidden when `isLuminanceReduced` (StandBy / always-on dimming).
- No colours are forced over the system tint.

## 6. Habits layouts

- **Rings** are drawn with native `strokeBorder` on a circle: a full-circle track, then a dashed stroke whose dash equals `circumference × ratio`, rotated −90° so it starts at 12 o'clock with round caps. This gives an exact arc for any percentage:
  - 1 L of 3 L → ⅓ arc; 2 L → ⅔ arc. Both are tested.
  - Completed habits become a filled disc in their category colour with a check, like the in-app rows.
  - Incomplete habits show their own icon (mapped to SF Symbols: drop, bolt, book, sun, moon, flame, target, dumbbell; legacy emoji fall back to the category symbol).
  - Arcs use the theme accent so they read well on the light gradient.
- **Cells:** ring, short name, then quantity, time or "Anytime" (`displayTime`, honouring the device's 12/24-hour setting). Rows always have **four equal slots**, so one to three habits keep their natural size instead of stretching.
- **Completion state (medium):** a filled check ring with "Great work today" and "Every habit for today is complete". Large keeps all rings and adds the same message.
- **Privacy:** if "Show habit and exercise names" is off, the snapshot contains no name, icon, time, quantity or category colour. Only the anonymous ring ratio remains. The small list is replaced by a neutral line. "Show daily data" off still neutralises every widget, as before.

## 7. Ordering and capacity

`orderTodayHabits` is the same rule the Habits screen uses:

- timed habits first, by their first time (ties: manual `sort_order`, then oldest first);
- then anytime habits in stored manual order;
- only habits applicable today by the existing `scheduled()` rule;
- overdue habits are never dropped.

| Size | Shows | Extra count |
|---|---|---|
| Small | All of them if ≤ 4, otherwise the first 3 | "+N more" |
| Medium | The next **4 incomplete** habits in order. Completing one in the app moves the next into view after the normal snapshot refresh | "+N more" open habits |
| Large | The first **8** in order, completed ones kept in place | "+N more" |

Done/scheduled counts and the overall ratio always cover **all** applicable habits. The ratio is the existing measured average, so a half-done quantity counts as half. "+N more" is localized: "+2 de plus", "+٢ أخرى".

## 8. Motivation clipping: root cause and fix

**Root causes:**
1. **Double margins.** On iOS 17+ the system already insets widget content by about 16 pt, and the old layouts added another 12–18 pt of padding. A small widget lost about 60 pt of width.
2. **Hard line limits.** `lineLimit(4)` on small and `lineLimit(5)` on medium, at 16 / 23 pt, with only `minimumScaleFactor(0.78)`. On a small widget about 11 characters fit per line, so roughly 44 characters were shown. Catalogue phrases are 21–71 characters, so many were cut.
3. Header and footer labels and two flexible spacers also competed with the phrase for height.

**Fix:**
- Margins are now owned by the layout (§2), with slightly tighter margins on small Motivation only.
- The phrase has **no line limit and no ellipsis**, the highest layout priority, and `minimumScaleFactor(0.82)` only as a last safety net.
- The snapshot builder picks the font size with the existing `fitPhrase` greedy wrap, re-checked so no word breaks mid-word, against **conservative boxes for the smallest supported widgets** (141 × 141 and 292 × 141 pt, i.e. 320-pt screens or Display Zoom). Arabic uses its own width and line-height metrics and is never uppercased; medium Latin text uses the card's uppercase style.
- On small, the category label is dropped before the phrase shrinks below 14 pt.
- If a phrase can't fit a size at a readable size (≥ 12 pt small, ≥ 13 pt medium), `pickMotivation` moves to the next card **within the user's permitted Free (3) / Pro (10) daily slice**, keeping the stable daily card first. It never goes outside that slice.

**Measured on the full catalogue (36 cards × EN/FR/AR):** every phrase fits **both** sizes complete at a readable size, so substitution never triggers today. It remains as a guard for future cards.

| Language | Small size | Small with category | Medium size |
|---|---|---|---|
| EN | 14–17 pt | 34 / 36 | 17–22 pt |
| FR | 12–17 pt | 24 / 36 | 15–20 pt |
| AR | 15–17 pt | 36 / 36 | 17–22 pt |

The old 220-character safety cap remains, but every phrase is 71 characters or fewer.

## 9. Performance

- No new dependencies, services, polling, timers, animations, Convex requests or image assets.
- The existing publisher, coalescing timer, per-kind deduplication, account gate and midnight timeline are unchanged. The only addition is the device 12/24-hour flag.
- Snapshot work is pure arithmetic over data already read.
- Widget views: one Chart for the dots, at most 8 rings (2–3 shapes each) and simple stacks. The compiled widget functions are 4–9 KB.

## 10. Files

- **New:**
  - `src/widgets/widgetDesign.ts` (palettes, ordering, capacities, phrase fitting and selection)
  - `src/widgets/initialTheme.ts` (gallery placeholder theme literal, tested equal to the real Volt theme)
  - `src/ui/habitGroupColors.ts`
  - `tests/widget-design.test.ts` (31 tests)
  - `tests/widgets-render.test.ts` (8 tests)
- **Modified:**
  - `src/widgets/{Habits,Nutrition,Workout,Motivation}Widget.tsx` (redesigned layouts)
  - `src/widgets/model.ts` (snapshot shape: dual-palette theme, habit selections, workout phase and hint, per-size phrases, localized copy, validator)
  - `src/widgets/publisher.ts` (12/24-hour flag)
  - `src/ui/HabitVisuals.tsx` (re-export only)
  - `app.json` (widget families and margins)
  - `tests/widgets.test.ts` and `tests/habit-theme-colors.test.ts` (updated to the new shape and location)
- **Untouched:** Clerk, RevenueCat, Convex, schemas, habit, workout and nutrition logic, deletion, sync, AdMob, identifiers, App Group, deployment target (still 16.4), and the design-handoff project.

## 11. Automated validation

| Check | Result |
|---|---|
| App TypeScript (`tsc --noEmit`) | ✅ clean |
| Convex TypeScript (`tsc --noEmit -p convex`) | ✅ clean |
| ESLint (`expo lint`) | ✅ 0 errors, 0 warnings |
| Full Vitest | ✅ **833 passed, 1 skipped** (87 files) |
| Widget tests | ✅ `widgets` 14, `widgets-runtime` 2, `widget-design` 31, `widgets-render` 8 |
| Render smoke test | Each layout compiled with `babel-preset-expo` (as Metro does). The serialized `'widget'` function is evaluated in a stub of the expo-widgets runtime for every size × light/dark/tinted/reduced-luminance/no-margins × ready/Arabic/private/neutral snapshots. Checks: one root view; no CUBYFIT on small; dots only in full colour; gradient direction; ring arc proportions; complete phrases. It also fails on any identifier the widget runtime doesn't provide. |
| Expo public config | ✅ Nutrition, Workout and Motivation `small/medium`; Habits `small/medium/large`; all `contentMarginsDisabled`; main bundle `com.bettereveryday.fitness` |
| Expo introspection | ✅ App Group `group.com.bettereveryday.fitness`; extension `ExpoWidgetsTarget` / `com.bettereveryday.fitness.ExpoWidgetsTarget` with the same group |
| iOS JS bundle | ✅ 3,167 modules |
| Android JS bundle | ✅ 3,238 modules |
| `git diff --check` | ✅ clean |

## 12. Native build requirements

- **A new iOS development build is required.** Metro cannot add the `systemLarge` family or `contentMarginsDisabled` to the installed widget extension; both live in the generated Swift `WidgetConfiguration`.
- The new layout code is also delivered through the extension's own layout registry, so the extension must be rebuilt to pick it up.
- Snapshot-shape changes sent by an old extension/app pair would not match. Install app and extension together.
- **No EAS build was started.** When authorized:

  ```bash
  npx eas-cli@latest build --platform ios --profile development
  ```

- `contentMarginsDisabled()` is emitted by the expo-widgets plugin. Apple documents it back to iOS 15, so the 16.4 target should compile, but **Swift compilation has not been verified** (no Mac/EAS build in this task). On iOS 16 there are no system margins; the layouts fall back to 16 pt padding.

## 13. Still to verify on a physical iPhone

1. Add all nine layouts from the gallery. Habits must be the only widget offering a large size.
2. **Dots and gradient:** check that the Chart-based dot grid covers the full widget and looks subtle in Volt and Lotus, light and dark. This is the main native unknown; see §14 if it doesn't render as intended.
3. iPhone light/dark switching against each app theme (four combinations), then the tinted and clear home-screen styles.
4. **Habit rings:** quantity arcs at 0/33/67/100%, completed discs, 1–8 habits, more than 8, all done, no habits, names hidden. Complete a habit in the app and watch the medium widget advance after refresh.
5. **Motivation:** the longest French phrases on the smallest phone available, Arabic shaping and right-to-left order, and Dynamic Type. Explicit point sizes don't scale with Dynamic Type, which favours fitting.
6. Nutrition and Workout in every state: empty, partial, over target; planned, active, paused, completed, rest, nothing planned.
7. Deep links, account switch, sign-out and midnight rollover still behave as before.

No native renders or screenshots exist. All descriptions here come from code and automated tests, not device output.

## 14. Unsupported features and alternatives chosen

| Wanted | Limitation | Chosen alternative |
|---|---|---|
| Cubyfit display font | Custom fonts aren't embedded in the widget extension by `expo-widgets` | SF Pro Rounded heavy for headlines and numbers, matching weights and tracked uppercase labels |
| Pattern fill (an SVG pattern in the app) | No Canvas, pattern or tiled-image support without writing image files into the App Group | One Swift Charts point grid. Fallback if it looks wrong on device: a tiny dot PNG written once to `widgetsDirectory` and tiled with `resizable(resizingMode: 'tile')` |
| Arbitrary arc progress (`trim`) | `trim` isn't exposed by `@expo/ui` | `strokeBorder` with a dash pattern equal to the arc length, rotated −90° |
| Measuring text in the widget | Widgets can't measure text or adapt after layout | Pre-computed fit against the smallest widget sizes plus a size-specific permitted-card fallback; `minimumScaleFactor` as a safety net only |
| Coloured gradient and dots in tinted or clear styles | iOS deliberately replaces backgrounds in these modes | Decoration hidden; semantic colours used |
| Accent-coloured words in the phrase | Nested styled text runs are not used in the widget renderer | The accent rule above the phrase carries the accent colour |
| Localized gallery names | The plugin writes fixed Swift strings (unchanged from before) | English gallery names, as before |
