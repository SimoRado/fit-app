# Motivation widget backgrounds

Scenic photographs drawn behind the Motivation widgets. The text is never part of the image; the
widget renders the phrase, category and date natively on top.

```
square/          small (2×2) and large (4×4) widgets — about 1:1 originals
landscape/       medium (4×2) widget — about 2:1 originals
optimized/       generated JPEGs bundled into the iOS widget extension (do not edit by hand)
backgrounds.json the registry: one entry per image
```

## Registry fields (`backgrounds.json`)

| Field | Meaning |
| --- | --- |
| `id` | Stable kebab-case id, equal to the file name. Never rename an id once shipped. |
| `file` | `square/<id>.webp` or `landscape/<id>.webp` (WebP, JPEG or PNG). |
| `orientation` | `square` or `landscape`. Must match the image proportions. |
| `themes` | `["volt"]`, `["lotus"]` or both. Daily rotation only picks from images listed for the active theme. |
| `align` | Where the phrase sits: `leading` or `trailing` (mirrored for Arabic). Pick the quiet side of the photo. |
| `scrim` | Contrast behind the text: `light` (dark photos), `medium`, `strong` (bright skies or sunsets). |
| `focus` | Which part of the photo stays visible when it is cropped to fill the widget: `center`, `top`, `bottom`, `leading`, `trailing`. |

## Adding a background

1. Put the image in `square/` (small and large) or `landscape/` (medium), named `<id>.webp`.
2. Add an entry to `backgrounds.json`. Running the validator without the entry prints a template.
3. Run `node scripts/motivation-backgrounds.mjs --optimize`. It writes `optimized/Motivation<Id>.jpg`
   using macOS `sips` or Python Pillow, whichever is available.
4. Run `node scripts/motivation-backgrounds.mjs`, then `npx vitest run tests/motivation-widget-design.test.ts`.
   The validator checks format, proportions, duplicate ids, the registry, the optimized copies, and reports sizes.
5. Ship it in a **native iOS build**. The images live in the widget extension's asset catalog
   (`plugins/withWidgetBackgrounds.js`), so a JavaScript-only update cannot add new images. An
   app update that publishes a background id the installed extension does not have yet simply
   shows the theme gradient behind the phrase.

The daily rotation (`src/widgets/motivationBackgrounds.ts`) reads the registry, so new entries
join the rotation automatically. No layout or selection code changes are needed.
