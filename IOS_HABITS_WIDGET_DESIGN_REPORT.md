# Cubyfit — iOS Habits widget design implementation

Scope: the Habits widget family only. Nutrition, Workout and Motivation layouts were not touched by this task. Nothing was built, deployed, committed or pushed.

Status: implemented and validated with automated tests. **Not yet rendered on a physical iPhone.** This environment is Windows with no Xcode or simulator, so no native preview exists. Every statement below about how the widgets look on a device is a design intent backed by stub-runtime tests, not a screenshot.

## 1. Implemented widget families

| Family | Registered | Content |
| --- | --- | --- |
| `systemSmall` (2×2) | yes | "Habits today", large count `3` + muted `/6`, category-coloured segmented bar, divider, then a ring for the next incomplete habit with "Next · 3 left" and its name |
| `systemMedium` (4×2) | yes | Heading and streak chip, `3/6 · 3 to go`, segmented bar, one row of four rings with names |
| `systemLarge` (4×4) | yes | Heading and streak chip, `3/6 · 3 to go today`, segmented bar, category legend, two rows of four rings (name plus time or quantity), "+N more", CUBYFIT wordmark |
| `accessoryCircular` | yes (new) | Native `Gauge` (`.accessoryCircularCapacity`) on `AccessoryWidgetBackground`, with a check mark and `3/6` |
| `accessoryRectangular` | yes (new) | "Next habit", the next habit's name (or "3 to go" when names are private) and a compact segmented bar |
| `accessoryInline` | yes (new) | ✓ `3 of 6 habits` |

All six families are supported by the installed packages:

- `expo-widgets` 58.0.x: `WidgetFamily` includes the accessory families, and the config plugin writes them into `.supportedFamilies([...])`.
- `@expo/ui` 58.1: `Gauge`, `gaugeStyle('circularCapacity')` → `.accessoryCircularCapacity`, `AccessoryWidgetBackground` and `Capsule` are available.

No new dependencies were added.

## 2. Comparison with the four references

| Reference element | Implementation |
| --- | --- |
| Diagonal background, accent wash at the top right | `containerBackground` linear gradient from `(1,0)` to `(0,1)` built from the app palette (`start → mid → end`) |
| Big count with smaller muted total | `Count`: heavy rounded numeral (36 / 34 / 46 pt) and a 60 %-size muted `/N`, aligned on the text baseline |
| Segmented bar coloured by category | One `Capsule` per habit, in the category's `solid` colour; partial segments for quantities |
| Legend under the bar (large) | Coloured dots plus localized category names, in order of first appearance |
| Streak pill at the top right | Flame symbol and "12 days". Volt light uses a lime pill with navy text, Lotus light a lilac pill with violet text, and dark themes a translucent wash |
| Rings: open outline, partial arc, filled + check | `Ring`: thin muted outline, thick round-capped category arc, filled category disc with an ink check mark |
| Small: "Next · 3 left" row under a divider | Matches the reference |
| Faint empty rings in unused large slots | **Intentional difference.** The brief says to leave unused positions empty, so they are spacers |
| Medium has no wordmark | Followed the reference (see §6). The wordmark stays in large only |
| Lock screen: ring 3/6, "Next habit" card with bar, inline ✓ text | Native gauge, rectangular card and inline text, all system-tinted |

## 3. Theme and gradient

- The Volt/Lotus family comes from the app. Both palettes are published in the snapshot: `theme.light` from Shore and `theme.dark` from Deep, or from the user's own dark choice (Abyss).
- Light or dark comes from the iPhone: `environment.colorScheme`. The app's own light/dark choice is used only if iOS reports no scheme. This covers all eight combinations in the brief, and all four are tested.
- All colours are extracted from `getAppearancePalette` and `groupColors` (the same category palette the Habits screen uses). `palette()` gained only two derived tokens, `chip` and `chipInk`, built from the existing brand tokens. No separate widget palette was invented.
- The dotted texture is very faint here: point size 3 instead of the Motivation card's 4, with a sparser grid. It is drawn as a single native `Chart` view, and only in full-colour mode.

## 4. Category-coloured segmented progress bar

- `segmentBar()` (in `widgetDesign.ts`) creates one segment `{ group, ratio }` per scheduled habit, in the day's order.
  - Binary habits: `ratio` is 0 or 1.
  - Quantity habits: `ratio` is the real `habitRatio` (1,500 / 2,000 ml → 0.75) and is capped at 1.
  - Completion still uses `quantityDone`: 75 % does not count as done.
- **Partial fill without geometry.** WidgetKit has no geometry reader, so a partial segment is painted with a hard-stop horizontal gradient of 24 equal colour stops (`round(ratio × 24)` in the category colour, the rest in the track colour). The fill edge is accurate to about 4 %. Segments at 0 % and 100 % are plain colours.
- RTL: segment order and the fill direction are both reversed.
- Readability limits: 12 segments in small, 24 in medium and large. Spacing tightens from 4 pt to 3 pt to 2 pt as the count grows.
- **Compact fallback** above those limits:
  - Consecutive habits are grouped into equal buckets.
  - A bucket's fill is the average progress of its habits.
  - Its colour is the most common category in the bucket.
  - The `3/6` text and every other count still come from the full list, never from the bar.
- Zero habits: no bar is drawn and the empty-state message is shown instead.

## 5. Quantity rings

The open track stays visible underneath. The arc is a dashed `strokeBorder` circle rotated to 12 o'clock, with a dash length of `circumference × ratio`. The arc uses the habit's category colour, as the brief asks; the previous version used the theme accent. A habit at its target becomes the filled disc with a check mark.

## 6. Ordering and selection

- **Ordering:** `orderTodayHabits` is unchanged. Timed habits come first, earliest to latest, with ties broken by manual order. Anytime habits follow in manual order. Overdue habits are kept. Only habits where `scheduled(habit, day)` is true are included.
- **Small:** the first incomplete habit (`smallHabitSelection`, capacity 1). When everything is done, a completion row is shown instead.
- **Medium:** incomplete habits first. If fewer than four remain, completed habits fill the free positions in order. All done → a completion state. The CUBYFIT wordmark and the "+N more" text were removed from medium because there is no room for them in the reference layout; "3 to go" already gives the remaining count.
- **Large:** the first eight habits in order. Completed habits stay in place. "+N more" appears when there are more than eight. Unused slots are left empty.
- **Streak:** the same metric as the dashboard chip: `max(habitStreak(h).current)` over active, non-quota habits owned by the account. No new streak logic was written. The chip is hidden when the streak is 0. Text is localized: "12 days", "12 jours", and Arabic dual/plural forms.

## 7. Liquid Glass, clear and tinted compatibility

- The background is the native `containerBackground(..., 'widget')`, which iOS can remove (StandBy, clear and glass presentations). It is never baked into an image, and there is no custom blur.
- When `widgetRenderingMode` is not `fullColor` (accented/tinted, clear/glass, vibrant), or iOS reports `showsContainerBackground == false`, the layout switches to semantic colours:
  - Text uses `label` and `secondaryLabel`.
  - Tracks use `tertiaryLabel`.
  - Fills use `label`.
- Progress meaning survives because it relies on opacity, segment length and arc length rather than on colour. A completed ring becomes a thick outline with a check mark, because a filled disc would flatten into the tint and hide the check.
- Dots are dropped in non-full-colour modes and when `isLuminanceReduced` is true.
- Margins: `contentMarginsDisabled` is kept, and the layout pads by the system's `widgetContentMargins`.

## 8. Native API limitations

- **No `widgetAccentable()`:** `@expo/ui` 58.1 does not expose it, so everything in accented mode belongs to the default (primary) group. Category colours cannot survive tinting; this is WidgetKit's own behaviour.
- **No geometry:** partial segments use the gradient technique described in §4.
- **Undocumented background flag:** `showsContainerBackground` is sent by the native `getWidgetEnvironment` but missing from the TypeScript type. It is read defensively and treated as true when absent.
- **Gauge styling:** the circular accessory relies on the system gauge style for its ring thickness and colour, which keeps it native and vibrant-safe.

## 9. Privacy

- **Names toggle off (the default):**
  - Items publish no name, time, quantity or icon, and every category is the neutral group, so the segments and legend reveal nothing. The legend is omitted.
  - Rings and segments still show progress.
  - The small widget shows the generic "Habit".
  - The rectangular lock-screen widget shows "Next habit / 3 to go".
- **Lock screen:** the habit name appears only when names are allowed. All accessory text is marked `privacySensitive()`, so a locked iPhone can redact it. There is no streak or branding on the lock screen.
- **Neutral states:** daily data hidden, signed out, unavailable and stale all publish empty segments, an empty legend, no inline text and no streak.
- **Account isolation:** habits, completions and the streak are filtered by `owner_id`. The existing publish gate (epoch / active user) is unchanged.

## 10. Performance

- No new requests, polling, background work or animations.
- The snapshot is still built once per publish from data the publisher already loads (`repo.completions()` already provided the full history needed for the streak).
- One `Chart` for the dots. The bar is at most 24 `Capsule`s and each ring is at most 2 shapes.

## 11. Modified files (this task)

- `src/widgets/HabitsWidget.tsx`: new small, medium and large layouts; three lock-screen layouts; segment bar, rings, legend, streak chip; tinted and removed-background handling.
- `src/widgets/model.ts`: new Habits snapshot fields (`countRatio`, `toGo`, `toGoToday`, `nextLabel`, `nextHeading`, `inline`, `streak`, `privateName`, `segments`, `legend`), FR/AR strings, a "no habits yet" vs "none scheduled" distinction, and validation.
- `src/widgets/widgetDesign.ts`: `chip` and `chipInk` tokens, `segmentBar`, `SEGMENT_LIMIT`, `habitLegend`, the new small and medium selections.
- `src/widgets/initialTheme.ts`: chip tokens in the gallery literal (still checked against the real theme).
- `app.json`: accessory families added to `CubyfitHabits` only.
- Tests:
  - `tests/habits-widget-design.test.ts` (new).
  - `tests/widgets-render.test.ts`: new Habits render cases.
  - `tests/widget-design.test.ts` and `tests/widgets.test.ts`: expectations updated for the new selections, family registration and copy.

The other widget files and the other uncommitted changes from the earlier polish pass were left as they were.

## 12. Automated results (run on 2026-12-05)

| Check | Result |
| --- | --- |
| App TypeScript (`tsc --noEmit`) | pass |
| Convex TypeScript (`tsc -p convex`) | pass |
| ESLint (`expo lint`) | pass |
| Full Vitest suite | **88 files, 860 passed, 1 skipped** |
| Widget suites (habits-widget-design, widget-design, widgets, widgets-render) | pass |
| `expo config --type public` | pass; Habits families = small, medium, large, accessoryCircular, accessoryRectangular, accessoryInline |
| `expo config --type introspect` | pass |
| iOS JS bundle (`expo export -p ios`) | pass |
| Android JS bundle (`expo export -p android`) | pass |
| `git diff --check` | pass |

The render tests compile `HabitsWidget.tsx` with babel-preset-expo the same way Metro does, then evaluate it in a stub of the widget runtime. They cover:

- every family in light, dark, tinted, vibrant, luminance-reduced and removed-background modes;
- RTL;
- segment colours and the 75 % gradient fill;
- arc fractions;
- lock-screen structure and privacy;
- empty and all-done states;
- the streak chip;
- unknown runtime globals.

## 13. Physical-device verification still required

1. All three home-screen sizes in Volt and Lotus, light and dark, on a compact iPhone (SE / mini), a standard iPhone and a Pro Max. Check that large has enough vertical room on 148 pt / 321 pt-wide devices.
2. Tinted, clear and Liquid Glass home screens (iOS 18 / 26): legibility of segments, rings and check marks.
3. The edge quality of the partial-segment gradient.
4. Lock screen: the circular gauge's centre label and check, the rectangular bar, inline truncation, and redaction when locked.
5. Arabic: mirrored order and text fitting.
6. Tapping opens `betterday:///habits`.
7. Completing a habit in the app refreshes all sizes.
8. Midnight rollover shows "Open Cubyfit for today".

## 14. Is a new EAS build required?

**Yes.** Adding `systemLarge` and the three accessory families changes the generated Swift `supportedFamilies` in the widget extension, and that only takes effect after a native rebuild (`eas build`, or `npx expo run:ios` locally). The new layouts are JavaScript (stored as layout strings), so on an existing build with the same families they would update with the app bundle. The new families will not appear in the widget gallery until the extension is rebuilt. No build was started.
