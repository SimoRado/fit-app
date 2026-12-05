# Cubyfit — iOS Nutrition widget design implementation

**Scope:** the Nutrition widget family only, in the small (2×2) and medium (4×2) sizes. There is no large size and no lock-screen widget.

- **Unchanged:** the Habits, Workout and Motivation layouts.
- **Shared code:** the only change is seven new colour tokens. Habits does not read them, and its tests still pass.
- **Not done:** no build, deploy, commit or push.

**Status:** implemented and covered by automated tests. **It has not been rendered on a physical iPhone.** This environment is Windows with no Xcode or simulator, so no native preview exists. Statements about on-device appearance describe design intent, backed by stub-runtime tests, not screenshots.

## 1. Implemented layouts

| Size | Content | Tap target |
| --- | --- | --- |
| `systemSmall` | Top row: fork-and-knife icon, localized "Nutrition", round accent ＋ button. Below: large remaining-calorie number with a smaller "kcal left" on the same baseline, a rounded calorie bar, then **1,411** of 2,300 kcal | Whole widget → the existing **Add food** sheet (`betterday:///nutrition?add=food`) |
| `systemMedium` | Left: icon, heading, large remaining calories and "kcal left". Right: three vertical macro bars (grams on top, label underneath). Bottom: a full-width calorie bar, **1,411** of 2,300 kcal, and the subtle CUBYFIT wordmark on the right | Whole widget → the Nutrition tab |

The small size has no macros, meals, water or wordmark, and the medium size has no ＋ button, as specified.

## 2. Comparison with the four references

| Reference element | Implementation |
| --- | --- |
| Diagonal background, strongest at the top-right | Native `containerBackground` linear gradient from `(1,0)` to `(0,1)`, built from the same palette as Habits |
| Very discreet texture | Same single-`Chart` dot grid as Habits (point size 3), drawn only in full-colour mode |
| Bold calorie hero | 42 pt (small) and 46 pt (medium), heavy rounded. The label sits on the same baseline. The number may shrink to 50 % before anything is clipped |
| Round ＋ button | 30 pt circle. Volt: lime with a navy ＋. Lotus light: violet with a white ＋. Lotus dark: orchid with a deep ink ＋ |
| Vertical macro pills | 12 × 44 pt rounded tracks, filled from the bottom, grams above and the macro label below |
| Full-width calorie bar | 8 pt (small) and 9 pt (medium) capsule inside the content margins |
| Bold / light "1,411 of 2,300 kcal" | Bold rounded consumed number followed by a muted "of 2,300 kcal" |
| Medium has no wordmark | **Difference:** the brief allows the wordmark "if space remains". The bottom line has room, so it is drawn small and muted on the right |

## 3. Calorie number and bar

- **Number shown:** the remaining calories, using the same `calorieBalance` rules as the Nutrition screen. It is never negative.
  - Over target: the number is the overage and the label reads "kcal over".
  - No target set: the number is the calories eaten today and the label reads "kcal today".
- **Bar fill:** `progressRatio(consumed, target)`, which is consumed divided by target, capped at 100 %. The reference day of 1,411 / 2,300 kcal fills about 61 %.
- **How the fill is drawn:** WidgetKit widgets have no geometry reader, so a single `Capsule` is painted with a 64-stop hard-edged horizontal gradient. The share of filled stops is `round(ratio × 64)`, which is accurate to about 1.5 %.
  - Volt fills with one colour.
  - On Lotus, the theme gradient (purple → pink on light, pink → purple on dark) is spread across the filled part only.
  - The end of the fill is straight, not rounded. This is the only visible difference from the references, and it is a WidgetKit limitation.
- **RTL:** the fill direction is reversed.

## 4. Vertical macro bars

- Each bar's height is that macro's own consumed ÷ target, clamped to 0–1 and applied to a fixed 44 pt track. Reference numbers: 114 / 140 g → 81 %, 188 / 280 g → 67 %, 24 / 70 g → 34 %. Bars are never sized relative to each other.
- The fixed track height makes the fill exact, with rounded ends.
- The gram values above each bar always show the true amount, even when the bar is full or the target is missing.
- A macro with no target shows the muted track only. No percentage is invented.

## 5. Macronutrient colours

Colours come from the app's own macro tokens (`mb1`–`mb3`) and brand tokens. One exception: Volt light's app palette paints protein **and** carbs the same navy (`mb1 = mb2`), so the widget uses the brand's light blue for carbs to keep the three bars distinct.

| Variant | Protein | Carbs | Fat | Calorie bar | ＋ button |
| --- | --- | --- | --- | --- | --- |
| Volt light | `#1D2E8F` navy | `#9CCBFF` light blue | `#DFFF1F` lime | `#1D2E8F` | lime / navy |
| Volt dark | `#DFFF1F` lime | `#9CCBFF` light blue | `#C9E3FF` ice | `#DFFF1F` | lime / navy |
| Lotus light | `#7E30E1` violet | `#E26EE5` orchid | `#B98AF0` lavender | `#7E30E1 → #E26EE5` | violet / white |
| Lotus dark | `#E26EE5` orchid | `#B98AF0` lavender | `#E6D6FA` pale lilac | `#E26EE5 → #B98AF0` | orchid / ink |

These are new `WidgetPalette` tokens: `protein`, `carbs`, `fat`, `kcalStart`, `kcalEnd`, `plus`, `plusInk`. They are validated as native-safe hex, and the gallery's initial theme is still checked against the real one.

## 6. Small widget ＋ button behaviour

- **One tap target:** WidgetKit treats a `systemSmall` widget as a single tap area. `Link` is not supported there, only `widgetURL`. The ＋ is therefore a visual cue, and **tapping anywhere on the small widget** opens `betterday:///nutrition?add=food`.
- **What the app does with that link** (`src/app/(tabs)/nutrition.tsx`): once the screen has finished its normal load, it
  - selects today;
  - opens the **existing** Add food sheet (`FoodSheet`) for the meal of the current hour, using the same `mealForHour` rule as Home's add-food card (moved into `core/nutrition.ts` so both share it);
  - clears the parameter, so the sheet does not reopen when you come back to the screen.
- **What it does not do:** there is no logging inside the widget, no App Intent, no action queue and no new write path.
- **Guards:** the link goes through Expo Router, so the existing sign-in and onboarding checks still apply.
- **Allow-list:** the URL allow-list (`validWidgetUrl`) accepts exactly this one extra URL. Any other query string is rejected.
- **Medium widget:** it has no ＋, and tapping it opens the Nutrition tab.

## 7. Theme and gradient

- This reuses the Habits setup unchanged: the Volt/Lotus family comes from the app, and light or dark comes from `environment.colorScheme`, falling back to the app setting only if iOS reports nothing.
- All eight combinations are tested, comparing the resolved palette to the expected colours.
- The gradient and dots use the shared `palette()` recipe.

## 8. Native glass and tint compatibility

- **Background:** the native, removable `containerBackground`. There is no baked image and no custom blur.
- **When colours switch to system ones:** accented/tinted rendering, clear/Liquid Glass, or `showsContainerBackground == false`.
  - Text uses `label` and `secondaryLabel`.
  - Tracks use `tertiaryLabel`.
  - Fills use `label`.
  - Dots are hidden.
- **What still conveys meaning:** labels, gram values, kcal numbers and bar lengths, all tested.
- **＋ button:** in tinted mode it becomes an outline circle, because a filled disc would flatten into the tint and hide the ＋.
- **Limitation:** `@expo/ui` 58.1 does not expose `widgetAccentable()`, so the macro colours cannot survive iOS tinting. This is WidgetKit's own behaviour.

## 9. Responsive layout

- Content margins come from `widgetContentMargins`, with fallbacks of 14 pt (small) and 16 pt (medium).
- Vertical space is distributed with flexible spacers that have minimum lengths, so smaller widgets compress spacing before text.
- **Hero line:** the number can shrink (`minimumScaleFactor 0.5`), while the "kcal left" label keeps priority. Long French ("kcal restantes") and Arabic labels therefore stay readable, and four-digit values such as "2,300" still fit a 148 pt small widget.
- **Macro columns:** fixed bars with 14 pt spacing. Labels can scale down to 65 %.
- **RTL (Arabic):** rows are mirrored and the calorie-bar fill direction is reversed. Arabic-Indic digits come from the snapshot.

## 10. Special states

| State | Display |
| --- | --- |
| Nothing logged (target set) | Full allowance ("2,300 kcal left"), empty bar and macros |
| Target reached | "0 kcal left", full bar |
| Target exceeded | "200 kcal over", bar capped at full, "2,500 of 2,300 kcal" |
| No calorie target | Calories eaten today ("kcal today"), no bar, "Set your calorie target in Cubyfit". No default target is invented |
| Missing macro target | True grams, muted empty track |
| Macro over target | True grams, bar capped at full |
| Daily data hidden / signed out / stale / new day | Neutral notice. No numbers are published. Yesterday's food is excluded by day |
| Other account | Food and targets are filtered by `owner_id` |

## 11. Modified files (this task)

- `src/widgets/NutritionWidget.tsx`: new small and medium layouts.
- `src/widgets/model.ts`: new Nutrition snapshot fields (`calories`, `left`, `leftLabel`, `of`, `goalHint`, `addUrl`, and per-macro `amount` / `hasTarget`), EN/FR/AR strings, `NUTRITION_ADD_URL`, URL allow-list and validation.
- `src/widgets/widgetDesign.ts`: the seven Nutrition colour tokens.
- `src/widgets/initialTheme.ts`: the same tokens in the gallery literal.
- `src/core/nutrition.ts`: `mealForHour` exported here (moved from Home).
- `src/app/(tabs)/index.tsx`: imports the shared `mealForHour`. No behaviour change.
- `src/app/(tabs)/nutrition.tsx`: handles `?add=food` by opening the existing Add food sheet.
- Tests:
  - `tests/nutrition-widget-design.test.ts` (new).
  - `tests/widgets-render.test.ts`: four Nutrition render cases.
  - `tests/widget-design.test.ts`: the URL check now accepts the Nutrition shortcut.

No changes were made to the Nutrition screen's design, the food catalogue, calculation rules, schemas, sign-in, RevenueCat, AdMob, Convex, sync, the App Group or app icons.

## 12. Performance

- No new requests, polling or animations.
- The snapshot reuses the publisher's existing reads and `sumNutrients` / `calorieBalance` / `progressRatio`.
- View count is small:
  - small: one bar capsule;
  - medium: one bar capsule plus six macro capsules;
  - both: one `Chart` for the dots.

## 13. Automated validation (2026-12-05)

| Check | Result |
| --- | --- |
| App TypeScript | pass |
| Convex TypeScript | pass |
| ESLint | pass |
| Full Vitest suite | **89 files, 884 passed, 1 skipped** |
| `nutrition-widget-design`, `widgets-render`, `widget-design`, `widgets` | pass |
| `expo config` (public, introspect) | pass |
| iOS JS bundle | pass |
| Android JS bundle | pass |
| `git diff --check` | pass |

The render tests compile `NutritionWidget.tsx` the way Metro does and evaluate it in a stub of the widget runtime. They check:

- every layout's text, its colours, the 61 % calorie fill and the three bar heights;
- the tap URL for each size;
- the no-target and tinted / removed-background states;
- that the layout uses no unknown runtime globals.

## 14. Physical-device checks still needed

1. Small and medium in all four variants, on a compact iPhone (SE / mini), a standard one and a Pro Max:
   - the hero number fits;
   - the ＋ does not crowd the heading;
   - the macro columns are balanced.
2. Fill-edge quality of the gradient calorie bar, especially the Lotus gradients.
3. Tinted, clear and Liquid Glass home screens.
4. Tapping the small widget, both cold-start and with the app in the background: it should land on Nutrition with the Add food sheet open, after sign-in if needed. Also check that the medium widget opens the Nutrition tab.
5. French and Arabic text fitting, and RTL mirroring.
6. Midnight rollover.

## 15. Native build requirements

**No new native build is needed for this task.** The Nutrition widget's sizes (small, medium) are unchanged. The layout is JavaScript: the app writes it to the shared widget storage, and the existing extension evaluates it from there. A development client or a JS update is therefore enough. The new deep link uses the existing `betterday` scheme.

One exception: the gallery placeholder (`initialLayout`) is compiled into the extension, so it keeps the old look until the next native build.

However, the **Habits** changes from the previous task (large and lock-screen sizes) still need a new build. When that build is made, it will include these Nutrition changes too.
