# Cubyfit — iOS Motivation widget design

**Scope:** the Motivation widget family only.

- Habits, Nutrition and Workout keep their layouts and registered widget sizes.
- Two shared files changed:
  - the image plugin was renamed and now bundles both image collections;
  - one palette colour, `mAccent`, was added, and only Motivation uses it.
- Nothing was built, deployed, committed or pushed.

**Status:** implemented and covered by automated tests. **Nothing has been rendered on an iPhone, and there are no previews of any kind.** This report keeps three levels of evidence apart:

- **Stub-runtime tests:** they compile each widget layout the way Metro does and run it in a simulated widget runtime. They check the structure, the text and the colours the layout produces.
- **Fitting estimates:** whether a phrase fits is estimated from character widths. This is not native text measurement.
- **Native rendering:** photos, text fit, Liquid Glass and lock-screen behaviour have **not** been checked on a device.

## 1. The five layouts

| Family | Content |
| --- | --- |
| `systemSmall` | Square photo with a soft scrim at the bottom and the complete phrase. Volt: lime line and uppercase category above the phrase. Lotus: flower symbol and category below it. No date or branding. |
| `systemMedium` | Landscape photo. Category and phrase sit in a 186 pt column on the photo's quiet side, with a scrim on that side only. No wordmark. |
| `systemLarge` | Square photo, "Daily quote · Fri, Dec 4" (localized), and a small CUBYFIT wordmark at the top. The photo stays open in the middle; a large phrase and the category sit in the lower part. |
| `accessoryRectangular` | Heading ("Daily quote · Discipline" for Volt, "Daily quote" for Lotus) and a complete short phrase, in system colours. |
| `accessoryInline` | ✦ symbol and one complete short phrase, or a localized invitation. |

- There is no `accessoryCircular`.
- The widget kind `CubyfitMotivation` is unchanged.
- Registered families: `systemSmall`, `systemMedium`, `systemLarge`, `accessoryRectangular`, `accessoryInline`.

## 2. Comparison with the prototypes

| Prototype element | Implementation |
| --- | --- |
| Scenic photo behind the text | The nine supplied photos, rotated daily. The prototype screenshots are not bundled. |
| Volt: lime line, uppercase category, lime key words | Same, using the card's existing `accent` words. |
| Lotus: lotus symbol, softer type, pink *italic* key words | `camera.macro` symbol (the closest flower SF Symbol), bold rather than heavy text, and accent words in soft pink italics. |
| Small: label and phrase | Same. The label is dropped before the phrase would shrink below 14 pt. |
| Medium: right-aligned text | The text column goes to the side named for each photo in the registry. For the three current landscapes that is the right; it mirrors in Arabic. |
| Large: date at the top, big phrase near the bottom, category below | Same. A small CUBYFIT wordmark takes the place of the prototype's app icon. |
| Prototype case | Phrases keep the card's own sentence case. The old medium widget uppercased them; the new design does not. |

## 3. Background asset directory

```
assets/widgets/motivation/
  square/      lotus-flower, blue-mountains, purple-mountains, misty-forest, moonlit-coast, sunset-meadow (.webp)
  landscape/   mountain-lake, waterfall, desert-dunes (.webp)
  optimized/   Motivation<Name>.jpg  (generated; bundled)
  backgrounds.json   registry
  README.md          workflow
```

- **Where the files came from:** they are the images attached to this conversation. I matched each one to your filename table by its content and its real pixel size, and confirmed that each lines up with your table.
- **Proportions:** square images are 1254 × 1254; landscape images are 1774 × 887.
- **Not bundled:** the two prototype screenshots.

## 4. Sizes

| | Size |
| --- | --- |
| Original WebP collection | **1,322 KB** (not about 0.5 MB as estimated). Misty forest and waterfall are about 320 KB each. |
| Bundled optimized collection | **1,000 KB**. Nine JPEGs at quality 82 with 4:4:4 colour; square images at 1152 × 1152, landscape at 1092 × 546. |
| Per file | 50–238 KB. Largest: misty forest 238 KB and sunset meadow 180 KB, which have fine detail. |
| Additional packaged resources | None. The registry is about 1.5 KB of JSON in the app bundle. |
| App Group copies | None. |
| Decoded memory per rendered widget | One image: about 5.3 MB (square) or 2.4 MB (landscape). Only the selected image is ever loaded, never the whole collection. |

**Why JPEG and not WebP:** the extension loads images through an Xcode asset catalog, whose image sets officially accept PNG, JPEG and PDF. WebP support there is not documented, so JPEG was the safe choice, as for Workout. Small and large share the same square images.

## 5. Background registry

`assets/widgets/motivation/backgrounds.json` is the single source. Three things read it:

- the app snapshot, for the daily rotation (`src/widgets/motivationBackgrounds.ts`);
- the validation and optimization script (`scripts/motivation-backgrounds.mjs`);
- the native plugin, which packages every optimized image (`plugins/withWidgetBackgrounds.js`).

Each entry has:

| Field | Purpose |
| --- | --- |
| `id` | Stable identifier, matching the filename |
| `file` | Path to the source image |
| `orientation` | `square` or `landscape` |
| `themes` | Volt, Lotus, or both |
| `align` | Which side the text goes on |
| `scrim` | Contrast strength: light, medium or strong |
| `focus` | Which part of the photo stays visible when cropped |

## 6. Adding a background later

Full steps are in `assets/widgets/motivation/README.md`. In short:

1. Drop `<id>.webp` into `square/` or `landscape/`.
2. Add a registry entry. Running the validator prints a ready-made template.
3. Run `node scripts/motivation-backgrounds.mjs --optimize`. It uses macOS `sips` or Python Pillow; no npm dependency is needed.
4. Run `node scripts/motivation-backgrounds.mjs` and the Motivation tests.
5. Ship it in a native build.

No layout or selection code changes are needed. The validator checks:

- formats (read from file headers);
- proportions and orientation;
- duplicate or badly formed ids;
- that every file has an entry and every entry has a file;
- the values of theme, side, scrim and focus;
- that the optimized copies exist and are within the target size;
- that each theme has at least one image per orientation.

It also reports file sizes.

## 7. How the widget loads the images

- It uses the same mechanism as Workout. The plugin, renamed from `withWorkoutWidgetBackgrounds.js` to `withWidgetBackgrounds.js`, writes one `WidgetBackgrounds.xcassets` catalog into the **widget extension** (`ExpoWidgetsTarget`).
- That catalog now holds 8 Workout images and 9 Motivation images, 17 image sets in total. A test checks this against a sample Xcode project.
- The widget draws `Image(assetName: "MotivationMountainLake")`, which loads from the extension's own bundle.
- The snapshot carries only the asset name and its placement settings. Validation rejects any name that is not in the registry, so there are no file paths and no image data in snapshots.

## 8. Offline behaviour

- The photos are inside the extension, so they work when Cubyfit is open, in the background or closed, and with no network.
- There is no download, no Convex upload, no hosting service and no Base64 data.
- **Fallback:** if an image is missing (for example on a build made before this change, or an asset name the installed extension doesn't have), the phrase is drawn over the native theme gradient and the widget is never empty. This is tested.

## 9. Daily background rotation

- **Deterministic:** the image depends only on the local day, the Volt or Lotus theme, and the orientation. It stays the same all day and changes the next day.
- **Never the same two days running:** the rotation steps through the eligible images in order from a fixed offset, so when two or more images qualify, consecutive days always differ and every image comes up. Tested over 14 days.
- **Account-independent:** the same for Free and Pro, and unaffected by which account is signed in.
- **Eligible images per theme:**

  | Theme | Square (small and large) | Landscape (medium) |
  | --- | --- | --- |
  | Volt | blue mountains, misty forest, moonlit coast | mountain lake, waterfall |
  | Lotus | lotus flower, purple mountains, sunset meadow | **mountain lake** (shared, for its pink sunset) and desert dunes |

  Sharing the mountain lake means Lotus medium is never stuck on the desert.
- **If a theme has too few images:** with fewer than two for an orientation, images from the other theme fill the gap automatically.

## 10. Volt and Lotus styling

| | Volt | Lotus |
| --- | --- | --- |
| Phrase | Heavy weight, white | Bold weight, white |
| Accent words | Lime `#DFFF1F` | Soft pink (`mAccent`, a mix of white and orchid) in *italics* |
| Category | Short lime line and uppercase, letter-spaced label | Flower symbol and sentence-case label |
| Large header | "DAILY QUOTE · FRI, DEC 4" | "Daily quote · Fri, Dec 4" |

- **How emphasis is drawn:** as nested SwiftUI `Text` runs. `@expo/ui` 58.1 supports styled nested runs (font, colour, italic, bold).
- **Accent words come from the catalogue:** the existing `accent` field, which must be an exact substring of the phrase. The widget uses it only when it starts and ends on word boundaries, so an Arabic or Latin word is never split; otherwise the phrase is drawn in one style.
- **Measured:** all 36 cards in each of EN, FR and AR have usable accents.
- **Fallback:** if nested runs ever failed to render on a device, the safe option is a single-style phrase. This must be checked on an iPhone.

## 11. Native iPhone appearance

- Volt or Lotus comes from the app; light or dark comes from the iPhone.
- On photos, text is always white, and dark mode adds about 8 % more scrim.
- The fallback gradient uses the theme's rich `wStart`/`wEnd` colours, so white text stays readable.
- No separate light and dark copies of the images are needed.

## 12. Liquid Glass, tinted and clear modes

In tinted mode, clear or Liquid Glass (`widgetRenderingMode` is not full colour), when iOS removes the background (`showsContainerBackground == false`), or when luminance is reduced:

- the photo and scrim are not drawn;
- text uses the system label colours;
- Volt accents become bold, and Lotus accents stay italic;
- the phrase is unchanged.

The photo is never baked into the text and no blur is used.

**Limitations:**

- iOS controls the colours in these modes, and `widgetAccentable()` is not available in `@expo/ui` 58.1, so the scenic photo and the theme accent colours cannot be kept there.
- The photo is drawn as content inside the widget, not as the system container background, because `containerBackground` only accepts a colour or gradient. That is why it is hidden whenever iOS asks for a clear or removed background.

## 13. Complete phrase fitting

- **Earlier clipping fix (still in place):** the earlier polish pass found the causes of the clipped phrases on the iPhone (double margins, hard line limits, competing labels) and fixed them.
- **What this redesign keeps:** the phrase has **no line limit and no ellipsis**, takes layout priority, and has only a small `minimumScaleFactor(0.82)` safety net.
- **What is new:** each size now gets its own conservative box, based on the smallest supported widget size, and its own fitting rule.

| Box | Size | Font range |
| --- | --- | --- |
| Small | 115 × 89 pt with label, 115 × 103 pt without | 12–17 pt |
| Medium | 186 × 93 pt column | 13–20 pt |
| Large | 260 × 163 pt; at least about 70 pt of photo stays open above the phrase | 18–30 pt |
| Rectangular (lock screen) | 150 × 47 pt | 12–14 pt |
| Inline (lock screen) | at most 32 characters (28 for Arabic), one line | — |

Measured over the whole catalogue (36 cards):

| Language | Small | Medium | Large | Rectangular | Inline |
| --- | --- | --- | --- | --- | --- |
| EN | 36/36 fit (14–17 pt) | 36/36 (17–20 pt) | 36/36 (29–30 pt) | 36/36 (12–14 pt) | 1 phrase |
| FR | 36/36 (12–17 pt) | 36/36 (16–20 pt) | 36/36 (24–30 pt) | 24/36 | 0 |
| AR | 36/36 (15–17 pt) | 36/36 (17–20 pt) | 36/36 (29–30 pt) | 31/36 | 5 |

**When a phrase doesn't fit a size:**

1. Another card from **the user's own permitted daily selection** is tried, starting from today's card.
2. If none fits:
   - **Rectangular:** shows "Open Cubyfit for today's cards" (localized) instead of a squeezed phrase.
   - **Inline:** shows "Today's motivation is ready" (localized) instead of a fragment.

Phrases are never cut, rewritten or uppercased.

**Not proven:** these are character-width estimates. The real line breaks have to be checked on an iPhone.

## 14. Free/Pro content selection

- Content comes only from the existing catalogue and the existing daily selection (`resolveDeck` and `visibleIds`): 3 cards for Free and 10 for Pro.
- Every size, plus the inline card, chooses only from that slice, preferring the same card in every size. This is tested for Free and Pro in EN, FR and AR.
- Building the snapshot never moves the deck forward, so installing several sizes cannot unlock extra cards (tested).
- When entitlement is unknown, the existing Free-safe path (`isPremium` false) applies.
- Backgrounds are the same for Free and Pro.

## 15. Lock-screen layouts

- **Rectangular:** heading (Volt shows the category), then the complete phrase at its fitted size with no line limit.
- **Inline:** ✦ symbol and a short complete phrase.
- **Both:** system colours, no photo, no branding, `privacySensitive()`, and they open `betterday:///motivation`.

## 16. Privacy and account isolation

- The snapshot architecture is unchanged.
- The daily card comes from the account's own deck.
- If daily data is hidden, or the user is signed out or the snapshot is stale, the snapshot has no phrase and no background.
- Backgrounds are public, contain no personal data, and are not stored per account.
- No identifiers or tokens are added.

## 17. Performance

- No new requests, polling, animations, blur or image copying.
- One image per rendered widget.
- The registry is parsed once with the app bundle; no image work happens at runtime in the app.
- The phrase choice reuses the existing deck: three more size checks for each snapshot build.

## 18. Modified files (this task)

- `src/widgets/MotivationWidget.tsx`: five layouts, photo and scrim, emphasis runs, appearance handling.
- `src/widgets/motivationBackgrounds.ts` (new): registry access, daily rotation, allowed asset names.
- `src/widgets/widgetDesign.ts`: size boxes for large and rectangular, `fitsInline`, `safeAccent`, the `mAccent` colour; phrases are no longer uppercased.
- `src/widgets/model.ts`: new Motivation snapshot fields (`large`, `rect`, `inline`, `inlinePhrase`, `background`, `dailyLabel`, `dateLabel`, plus `accent` and `category` for each phrase), EN/FR/AR strings, validation.
- `src/widgets/initialTheme.ts`: `mAccent`.
- `assets/widgets/motivation/**` (new): sources, optimized images, registry, README.
- `scripts/motivation-backgrounds.mjs` (new).
- `plugins/withWorkoutWidgetBackgrounds.js` → `plugins/withWidgetBackgrounds.js` (renamed; now includes Motivation). Updated `app.config.js` and `IOS_WORKOUT_WIDGET_DESIGN_REPORT.md` to match.
- `app.json`: Motivation families.
- Tests:
  - `tests/motivation-widget-design.test.ts` (new, 17 tests).
  - `tests/widgets-render.test.ts`: 6 Motivation layout tests; the text helper now reads nested runs.
  - `tests/widget-design.test.ts` and `tests/workout-widget-design.test.ts`: updated for the families, sentence case, the renamed plugin and 17 images.

## 19. Automated results (2026-12-05)

| Check | Result |
| --- | --- |
| App TypeScript / Convex TypeScript / ESLint | pass / pass / pass |
| Full Vitest suite | **91 files, 933 passed, 1 skipped** (previous baseline 910 passed) |
| Motivation suites | pass |
| Background registry validation (`node scripts/motivation-backgrounds.mjs`) | pass (9 images, 1,000 KB optimized) |
| `expo config` public / introspect | pass. Motivation: small, medium, large, rectangular, inline. Others unchanged. |
| iOS / Android JS bundles | pass |
| `git diff --check` | pass |

Line endings in the files edited this session were normalized back to the repository's LF.

## 20. Native build requirements

The next combined iOS development build is **required** for two reasons:

- the new Motivation large, rectangular and inline sizes;
- the asset catalog that contains the photos. Metro cannot add native widget sizes or images.

Without a native build, these JavaScript changes still take effect on the existing medium and small widgets, but over the gradient (no photo), because the old extension has no Motivation images.

No EAS build was started.

## 21. Physical-device checks still needed

1. All nine photos in every size: crop, focus and how clearly the text reads over the bright ones (sunset meadow, misty forest, mountain lake sky).
2. The longest French phrases in small, medium and large on an iPhone SE or mini, and Arabic shaping and right-to-left layout, including the accent runs.
3. Nested accent runs actually render on the device (lime in Volt; italic pink in Lotus).
4. The rectangular and inline lock-screen widgets: line breaks, the invitation fallback, and privacy redaction when locked.
5. Tinted, clear and Liquid Glass home screens, and StandBy.
6. Midnight rollover: the neutral "Open Cubyfit for today" card appears until the app publishes the new day, and the next day's photo differs.
7. Tapping opens the Motivation page, and sign-in is required first when signed out.
