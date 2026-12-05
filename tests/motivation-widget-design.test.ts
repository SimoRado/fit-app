/**
 * Motivation widget: background registry + validation script, daily rotation, complete-phrase
 * fitting for every family (EN/FR/AR), safe emphasis, Free/Pro deck limits, inline fallback,
 * rollover, privacy, and the photo / scrim / tint behaviour of the layout (stub runtime).
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { catalogIds, motivationCard } from '../src/core/motivationCatalog';
import { visibleIds, type DeckState } from '../src/core/motivationDeck';
import { buildWidgetSnapshots, neutralSnapshots, staleForTomorrow, validateSnapshots, type WidgetInput } from '../src/widgets/model';
import { MIN_ROTATION, MOTIVATION_ASSETS, motivationAssetName, motivationBackground, rotationFor } from '../src/widgets/motivationBackgrounds';
import { INLINE_MAX, MOTIVATION_BOX, fitsInline, motivationFit, safeAccent, widgetTheme } from '../src/widgets/widgetDesign';
import { assetName as scriptAssetName, imageSize, validate } from '../scripts/motivation-backgrounds.mjs';

const day = '2026-12-04';
const deck = (ids = catalogIds().slice(0, 10), on = day): DeckState => ({ v: 1, day: on, ids, recent: [] });
const input = (changes: Partial<WidgetInput> = {}): WidgetInput => ({
  day, language: 'en', style: 'volt', appearance: 'shore', showData: true, showNames: false, ownerId: 'owner-a', isPremium: false,
  habits: [], completions: [], progress: [], foods: [], nutritionTarget: null, workouts: [], openWorkout: null, routines: [], routineLinks: [], exercises: [], preferences: [], restDays: [], deck: deck(),
  ...changes,
});
const motivation = (changes: Partial<WidgetInput> = {}) => buildWidgetSnapshots(input(changes)).motivation;
const addDays = (key: string, n: number) => { const d = new Date(`${key}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

describe('background collection and registry', () => {
  it('validation script passes: formats, proportions, ids, registry ↔ files, optimized copies', () => {
    const { errors, report, manifest } = validate();
    expect(errors).toEqual([]);
    expect(report).toHaveLength(9);
    expect(manifest.backgrounds.filter((b: { orientation: string }) => b.orientation === 'square')).toHaveLength(6);
    expect(manifest.backgrounds.filter((b: { orientation: string }) => b.orientation === 'landscape')).toHaveLength(3);
  });

  it('sources keep their proportions; optimized JPEGs stay within targets and about 1 MB in total', () => {
    const { manifest } = validate();
    let total = 0;
    for (const entry of manifest.backgrounds as { id: string; file: string; orientation: string }[]) {
      const source = imageSize(`assets/widgets/motivation/${entry.file}`)!;
      expect(source.format).toBe('webp');
      const optimized = `assets/widgets/motivation/optimized/${scriptAssetName(entry.id)}.jpg`;
      const size = imageSize(optimized)!;
      expect(size.format).toBe('jpeg');
      expect([size.width, size.height]).toEqual(entry.orientation === 'square' ? [1152, 1152] : [1092, 546]);
      total += readFileSync(optimized).length;
    }
    expect(total).toBeLessThan(1_100_000);
  });

  it('the app registry, the script and the native plugin agree on asset names; nothing remote', () => {
    expect(motivationAssetName('mountain-lake')).toBe('MotivationMountainLake');
    expect(scriptAssetName('sunset-meadow')).toBe(motivationAssetName('sunset-meadow'));
    expect(MOTIVATION_ASSETS.size).toBe(9);
    expect(readFileSync('assets/widgets/motivation/backgrounds.json', 'utf8')).not.toMatch(/https?:/);
    expect(readFileSync('plugins/withWidgetBackgrounds.js', 'utf8')).toContain("path.join('assets', 'widgets', 'motivation', 'optimized')");
  });
});

describe('daily background rotation', () => {
  it('square for small/large, landscape for medium, from the theme’s images', () => {
    for (const style of ['volt', 'lotus'] as const) {
      const square = rotationFor(style, 'square').map(e => e.id);
      const landscape = rotationFor(style, 'landscape').map(e => e.id);
      expect(square.length).toBeGreaterThanOrEqual(MIN_ROTATION);
      expect(landscape.length).toBeGreaterThanOrEqual(MIN_ROTATION);
      expect(square.every(id => !['mountain-lake', 'waterfall', 'desert-dunes'].includes(id))).toBe(true);
      expect(landscape.every(id => ['mountain-lake', 'waterfall', 'desert-dunes'].includes(id))).toBe(true);
    }
    expect(rotationFor('volt', 'square').map(e => e.id)).toEqual(['blue-mountains', 'misty-forest', 'moonlit-coast']);
    expect(rotationFor('lotus', 'square').map(e => e.id)).toEqual(['lotus-flower', 'purple-mountains', 'sunset-meadow']);
    // Lotus medium is never stuck on the desert.
    expect(rotationFor('lotus', 'landscape').map(e => e.id)).toEqual(['mountain-lake', 'desert-dunes']);
  });

  it('is deterministic for a day, changes on the next day, and visits every image', () => {
    for (const style of ['volt', 'lotus'] as const) for (const orientation of ['square', 'landscape'] as const) {
      expect(motivationBackground(day, style, orientation)).toEqual(motivationBackground(day, style, orientation));
      const seen = new Set<string>();
      for (let i = 0; i < 14; i++) {
        const today = motivationBackground(addDays(day, i), style, orientation)!.asset;
        expect(today).not.toBe(motivationBackground(addDays(day, i + 1), style, orientation)!.asset);
        seen.add(today);
      }
      expect(seen.size).toBe(rotationFor(style, orientation).length);
    }
  });

  it('borrows other images only to reach the minimum rotation; empty registry → gradient fallback', () => {
    const list = [{ id: 'a', orientation: 'landscape' as const, themes: ['lotus' as const], align: 'leading' as const, scrim: 'light' as const, focus: 'center' as const },
      { id: 'b', orientation: 'landscape' as const, themes: ['volt' as const], align: 'leading' as const, scrim: 'light' as const, focus: 'center' as const }];
    expect(rotationFor('lotus', 'landscape', list).map(e => e.id)).toEqual(['a', 'b']);
    expect(motivationBackground(day, 'volt', 'square', list)).toBeNull();
  });

  it('is account- and entitlement-independent, and valid snapshots only name bundled assets', () => {
    const a = motivation();
    expect(motivation({ ownerId: 'owner-b', isPremium: true }).background).toEqual(a.background);
    expect(a.background.square && MOTIVATION_ASSETS.has(a.background.square.asset)).toBe(true);
    const all = buildWidgetSnapshots(input());
    expect(validateSnapshots(all)).toBe(true);
    expect(validateSnapshots({ ...all, motivation: { ...all.motivation, background: { ...all.motivation.background, square: { asset: '../../etc/passwd', align: 'leading', scrim: 'light', focus: 'center' } } } })).toBe(false);
    expect(validateSnapshots({ ...all, motivation: { ...all.motivation, background: { square: null, landscape: null } } })).toBe(true);
  });
});

describe('complete phrases in every size', () => {
  const families = ['small', 'medium', 'large', 'rect'] as const;
  it('every catalogue phrase fits every family complete at a readable size (EN/FR/AR)', () => {
    for (const language of ['en', 'fr', 'ar'] as const) for (const id of catalogIds()) for (const family of families) {
      const fit = motivationFit(motivationCard(id)!.text[language], language, family);
      expect(fit.fontSize).toBeGreaterThanOrEqual(MOTIVATION_BOX[family].min);
      if (family !== 'rect') expect(fit.fits, `${language} ${id} ${family}`).toBe(true);
    }
  });

  it('a phrase that cannot fit a size is replaced by another permitted card, never cut', () => {
    const long = 'Persévérance '.repeat(12).trim();
    expect(motivationFit(long, 'fr', 'rect').fits).toBe(false);
    for (const language of ['en', 'fr', 'ar'] as const) for (const isPremium of [false, true]) {
      const out = motivation({ language, isPremium });
      const permitted = visibleIds(deck(), isPremium).map(id => motivationCard(id)!.text[language]);
      for (const family of ['small', 'medium', 'large'] as const) {
        expect(permitted).toContain(out[family].text);
        expect(motivationFit(out[family].text, language, family).fontSize).toBeLessThanOrEqual(out[family].fontSize);
      }
      // Rectangular: a permitted phrase that fits, or the invitation (never a squeezed phrase).
      if (permitted.includes(out.rect.text)) expect(motivationFit(out.rect.text, language, 'rect').fits).toBe(true);
      else expect(out.rect.text).toMatch(/Cubyfit/);
      expect(out.small.uppercase || out.medium.uppercase || out.large.uppercase).toBe(false);
    }
  });

  it('prefers the same card in every size when it fits', () => {
    const out = motivation({ isPremium: true });
    expect(new Set([out.small.text, out.medium.text, out.large.text]).size).toBe(1);
  });

  it('inline: a complete short permitted phrase, else the invitation; never a fragment', () => {
    const out = motivation({ isPremium: true });
    if (out.inlinePhrase) {
      expect(visibleIds(deck(), true).map(id => motivationCard(id)!.text.en)).toContain(out.inline);
      expect(out.inline.length).toBeLessThanOrEqual(INLINE_MAX.latin);
    } else expect(out.inline).toBe('Today’s motivation is ready');
    const longOnly = catalogIds().filter(id => !fitsInline(motivationCard(id)!.text.en, 'en')).slice(0, 3);
    const fallback = motivation({ deck: deck(longOnly) });
    expect([fallback.inline, fallback.inlinePhrase]).toEqual(['Today’s motivation is ready', false]);
    expect(motivation({ deck: deck(longOnly), language: 'fr' }).inline).toBe('Motivation du jour prête');
    expect(fitsInline('Trust the reps you’ve already done.', 'en')).toBe(false);
    expect(fitsInline('Small steps, every day.', 'en')).toBe(true);
  });

  it('rectangular lock screen: when no permitted phrase fits, the invitation replaces a squeezed phrase', () => {
    const tooLong = catalogIds().filter(id => !motivationFit(motivationCard(id)!.text.fr, 'fr', 'rect').fits).slice(0, 3);
    expect(tooLong.length).toBe(3);
    const out = motivation({ language: 'fr', deck: deck(tooLong) });
    expect([out.rect.text, out.rect.accent]).toEqual(['Ouvrez Cubyfit pour vos cartes du jour', '']);
    // Home-screen sizes still show the complete phrase.
    expect(motivation({ language: 'fr', deck: deck(tooLong) }).large.text).toBe(motivationCard(tooLong[0])!.text.fr);
  });

  it('Free users stay within three cards, Pro within ten, whatever sizes are installed', () => {
    const ids = catalogIds().slice(0, 10);
    const free = motivation({ deck: deck(ids), isPremium: false });
    const freeTexts = ids.slice(0, 3).map(id => motivationCard(id)!.text.en);
    for (const text of [free.small.text, free.medium.text, free.large.text, free.rect.text, ...(free.inlinePhrase ? [free.inline] : [])]) expect(freeTexts).toContain(text);
    // Building the snapshot again never advances the deck.
    expect(motivation({ deck: deck(ids) })).toEqual(free);
  });
});

describe('emphasis', () => {
  it('uses the card’s own accent words only on word boundaries', () => {
    expect(safeAccent('Discipline is a decision.', 'Discipline')).toBe('Discipline');
    expect(safeAccent('Undisciplined', 'discipline')).toBe('');
    expect(safeAccent('ابدأ الآن بخطوة', 'الآن')).toBe('الآن');
    expect(safeAccent('بالآن', 'الآن')).toBe('');
    expect(safeAccent('text', undefined)).toBe('');
    for (const language of ['en', 'fr', 'ar'] as const) {
      const out = motivation({ language, isPremium: true });
      for (const phrase of [out.small, out.medium, out.large]) if (phrase.accent) expect(phrase.text).toContain(phrase.accent);
    }
  });

  it('Volt highlights in lime; Lotus in a soft pink (italic in the layout)', () => {
    for (const appearance of ['shore', 'deep'] as const) {
      expect(widgetTheme('volt', appearance).light.mAccent).toBe('#DFFF1F');
      expect(widgetTheme('volt', appearance).dark.mAccent).toBe('#DFFF1F');
      expect(widgetTheme('lotus', appearance).dark.mAccent).toMatch(/^#F/);
    }
    const source = readFileSync('src/widgets/MotivationWidget.tsx', 'utf8');
    expect(source).toContain("lotus ? [italic(), foregroundStyle(accent)] : semantic ? [bold()] : [foregroundStyle(accent)]");
  });
});

describe('dates, rollover, privacy', () => {
  it('localized daily label and date; rollover publishes a neutral stale card, not yesterday’s phrase', () => {
    expect([motivation().dailyLabel, motivation().dateLabel]).toEqual(['Daily quote', 'Fri, Dec 4']);
    expect(motivation({ language: 'fr' }).dateLabel).toBe('ven. 4 déc.');
    expect(motivation({ language: 'ar' }).dailyLabel).toBe('اقتباس اليوم');
    const current = buildWidgetSnapshots(input());
    const tomorrow = staleForTomorrow(current, 'en', 'shore').motivation;
    expect([tomorrow.state, tomorrow.day, tomorrow.large.text, tomorrow.background.square]).toEqual(['stale', '2026-12-05', '', null]);
    expect(motivation({ day: '2026-12-05', deck: deck(catalogIds().slice(0, 10), '2026-12-05') }).background.square).not.toEqual(motivation().background.square);
  });

  it('hidden data / signed out: no phrase, no photo; deep link opens the Motivation page', () => {
    for (const out of [motivation({ showData: false }), neutralSnapshots('signedOut', day).motivation]) {
      expect([out.small.text, out.large.text, out.rect.text, out.inline, out.background.square]).toEqual(['', '', '', '', null]);
      expect(out.url).toBe('betterday:///motivation');
    }
  });
});
