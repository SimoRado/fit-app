/**
 * Pure presentation rules shared by the four home-screen widgets (no React Native, no native
 * modules). The isolated widget layouts only receive the results of these functions as props.
 *
 * - Theme: the app publishes the Volt/Lotus family with BOTH a light and a dark palette; the widget
 *   chooses one from the iPhone's own widget colour scheme (never the app's light/dark choice).
 * - Habits: one predictable order (timed by time, then anytime) and per-size visible capacities.
 * - Motivation: complete phrases only; font size is chosen to fit the smallest supported widget, and
 *   a phrase that cannot fit a size at a readable size is swapped for another permitted card.
 */
import { brandFor, getAppearancePalette, type Appearance, type Palette, type Style } from '../ui/theme';
import { groupColors } from '../ui/habitGroupColors';
import { displayTime, habitGroup, isHabitIconId, type HabitGroup, type HabitIconId } from '../core/habitDesign';
import { reminderTimes } from '../core/habitExtras';
import { fitPhrase } from '../core/motivationDeck';
import type { Habit, Language } from '../core/types';

// ---------------------------------------------------------------- colour helpers

const clampByte = (value: number) => Math.max(0, Math.min(255, Math.round(value)));
const hex2 = (value: number) => clampByte(value).toString(16).padStart(2, '0').toUpperCase();

/** Parses #rgb, #rrggbb, #rrggbbaa and rgb()/rgba() into [r, g, b, a(0..1)]. */
export function parseColor(color: string): [number, number, number, number] {
  const value = color.trim();
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(value);
  if (hex) {
    const raw = hex[1].length === 3 ? hex[1].split('').map(c => c + c).join('') : hex[1];
    return [parseInt(raw.slice(0, 2), 16), parseInt(raw.slice(2, 4), 16), parseInt(raw.slice(4, 6), 16), raw.length === 8 ? parseInt(raw.slice(6, 8), 16) / 255 : 1];
  }
  const rgb = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)$/i.exec(value);
  if (rgb) return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3]), rgb[4] === undefined ? 1 : Math.max(0, Math.min(1, Number(rgb[4])))];
  return [0, 0, 0, 1];
}

/** Normalised native-safe colour: `#RRGGBB`, or `#RRGGBBAA` when translucent. */
export function toHex(color: string, alpha?: number) {
  const [r, g, b, a] = parseColor(color);
  const finalAlpha = alpha ?? a;
  return `#${hex2(r)}${hex2(g)}${hex2(b)}${finalAlpha >= 1 ? '' : hex2(finalAlpha * 255)}`;
}

/** Opaque blend of `top` over `base` (both opaque inputs), `amount` 0..1 of `top`. */
export function mix(base: string, top: string, amount: number) {
  const [r1, g1, b1] = parseColor(base);
  const [r2, g2, b2] = parseColor(top);
  const t = Math.max(0, Math.min(1, amount));
  return `#${hex2(r1 + (r2 - r1) * t)}${hex2(g1 + (g2 - g1) * t)}${hex2(b1 + (b2 - b1) * t)}`;
}

// ---------------------------------------------------------------- theme

export type WidgetGroupColors = { solid: string; ink: string; soft: string; softInk: string };
export type WidgetPalette = {
  /** Diagonal background gradient: top-right → bottom-left. */
  start: string; mid: string; end: string;
  /** Background dot colour (translucent). */
  dot: string;
  fg: string; muted: string; accent: string; onAccent: string; track: string;
  /** Small status chip (Habits streak): background and its text colour. */
  chip: string; chipInk: string;
  /** Nutrition: macro bar fills, calorie bar (gradient start → end; equal on Volt) and the add button. */
  protein: string; carbs: string; fat: string; kcalStart: string; kcalEnd: string; plus: string; plusInk: string;
  /**
   * Workout: its own expressive surface (the supplied artwork; these colours are the gradient behind
   * it and the fallback when the artwork is unavailable), light text, accent pills and day capsules.
   */
  wStart: string; wEnd: string; wFg: string; wMuted: string; wAccent: string; wOnAccent: string; wTrack: string; wLine: string;
  /** Motivation: highlighted words over photographs (Volt lime; Lotus soft pink, shown in italics). */
  mAccent: string;
  groups: Record<HabitGroup, WidgetGroupColors>;
};
export type WidgetTheme = { style: Style; /** App appearance, used only if iOS reports no colour scheme. */ appDark: boolean; light: WidgetPalette; dark: WidgetPalette };

function palette(p: Readonly<Palette>): WidgetPalette {
  const brand = brandFor(p.style);
  // Same recipe as the in-app Motivation card backdrop (CardBackdrop): lilac/mist wash fading to the
  // card surface on light; a faint lavender wash over the card surface on dark.
  const start = p.light ? mix(p.card, brand.lilac, 0.95) : mix(p.card, brand.lavender, 0.2);
  const mid = p.light ? mix(p.card, brand.mist, 0.6) : mix(p.card, brand.lavender, 0.06);
  const end = p.light ? toHex(p.card) : toHex(p.card);
  const dot = p.light ? toHex(p.style === 'lotus' ? brand.violet : p.accent, 0.15) : toHex(brand.lavender, 0.16);
  const group = (id: HabitGroup) => {
    const c = groupColors(p, id);
    // Translucent soft fills are flattened onto the card so rings stay crisp on the gradient.
    return { solid: toHex(c.solid), ink: toHex(c.ink), soft: parseColor(c.soft)[3] < 1 ? mix(p.card, toHex(c.soft, 1), parseColor(c.soft)[3]) : toHex(c.soft), softInk: toHex(c.softInk) };
  };
  return {
    start, mid, end, dot,
    fg: toHex(p.text), muted: toHex(p.muted),
    accent: toHex(p.light ? p.accent : p.g1), onAccent: toHex(p.light ? p.accentText : p.plInk),
    track: p.light ? mix(p.card, p.borderStrong, 0.85) : mix(p.card, p.borderStrong.startsWith('#') ? p.borderStrong : '#FFFFFF', p.borderStrong.startsWith('#') ? 0.9 : 0.16),
    // Volt light: the volt-lime pill with navy ink; Lotus light: lilac pill with violet ink; dark: a
    // translucent wash (white on Volt, purple on Lotus) under the primary text colour.
    chip: p.light ? toHex(p.style === 'lotus' ? brand.lilac : brand.orchid) : toHex(p.style === 'lotus' ? brand.purple : '#FFFFFF', p.style === 'lotus' ? 0.3 : 0.12),
    chipInk: p.light ? toHex(p.style === 'lotus' ? brand.violet : brand.ink) : toHex(p.text),
    // Nutrition, from the app's macro bar tokens (mb1–mb3) and brand colours. The in-app light Volt
    // palette paints protein and carbs the same navy, so the widget takes the brand's light blue and
    // volt lime there to keep the three bars distinguishable.
    //   Volt light: navy / light blue / lime · Volt dark: lime / light blue / ice
    //   Lotus light: violet / orchid / lavender · Lotus dark: orchid / lavender / pale pink
    protein: toHex(p.light ? p.mb1 : p.mb2),
    carbs: toHex(p.light ? (p.style === 'lotus' ? brand.orchid : brand.lavender) : p.mb1),
    fat: toHex(p.light ? (p.style === 'lotus' ? p.mb3 : brand.orchid) : p.mb3),
    kcalStart: toHex(p.g1),
    kcalEnd: toHex(p.style === 'lotus' ? (p.light ? brand.orchid : p.g2) : p.g1),
    plus: toHex(p.style === 'lotus' ? p.g1 : brand.orchid),
    plusInk: toHex(p.style === 'lotus' ? p.plInk : brand.ink),
    // Workout (all four variants keep light text on a rich background, as in the references):
    //   Volt light: navy → blue, lime accent · Volt dark: near-black → navy, lime accent
    //   Lotus light: violet → orchid, white pill with violet text · Lotus dark: night → indigo, orchid accent
    wStart: toHex(p.style === 'lotus' ? (p.light ? brand.orchid : brand.indigo) : (p.light ? brand.violet : brand.nightRaised)),
    wEnd: toHex(p.style === 'lotus' ? (p.light ? brand.indigo : brand.night) : (p.light ? brand.ink : brand.night)),
    wFg: '#FFFFFF',
    wMuted: toHex(p.style === 'lotus' ? brand.lilac : (p.light ? brand.lilac : brand.lavender)),
    wAccent: toHex(p.style === 'lotus' ? (p.light ? '#FFFFFF' : brand.orchid) : brand.orchid),
    wOnAccent: toHex(p.style === 'lotus' ? (p.light ? brand.violet : '#FFFFFF') : brand.ink),
    wTrack: toHex('#FFFFFF', p.light ? 0.2 : 0.12),
    wLine: toHex('#FFFFFF', p.light ? 0.22 : 0.14),
    mAccent: p.style === 'lotus' ? mix('#FFFFFF', brand.orchid, 0.4) : toHex(brand.orchid),
    groups: { Body: group('Body'), Mind: group('Mind'), Routine: group('Routine') },
  };
}

/**
 * Volt or Lotus family from the app, both appearances prepared. The dark variant follows the user's
 * own dark choice (Deep or Abyss) when the app is dark, otherwise Deep.
 */
export function widgetTheme(style: Style, appearance: Appearance): WidgetTheme {
  const darkAppearance: Appearance = appearance === 'shore' ? 'deep' : appearance;
  return { style, appDark: appearance !== 'shore', light: palette(getAppearancePalette('shore', style)), dark: palette(getAppearancePalette(darkAppearance, style)) };
}

/** Mirrors the widget's own choice: the iPhone's widget colour scheme wins over the app setting. */
export function resolveWidgetPalette(theme: WidgetTheme, colorScheme?: 'light' | 'dark') {
  const dark = colorScheme ? colorScheme === 'dark' : theme.appDark;
  return dark ? theme.dark : theme.light;
}

// ---------------------------------------------------------------- habits

/**
 * Today's order, identical to the Habits screen: timed habits by their first time (ties keep the
 * manual order), then anytime habits in their manual order. Overdue habits are never dropped.
 * `habits` must already be the day's applicable habits.
 */
export function orderTodayHabits<T extends Pick<Habit, 'reminder_time' | 'reminder_times' | 'sort_order' | 'created_at'>>(habits: readonly T[]): T[] {
  const manual = (a: T, b: T) => (a.sort_order ?? 0) - (b.sort_order ?? 0);
  const timed = habits.filter(habit => reminderTimes(habit as unknown as Habit).length)
    .map(habit => ({ habit, time: reminderTimes(habit as unknown as Habit)[0] }))
    .sort((a, b) => a.time.localeCompare(b.time) || manual(a.habit, b.habit) || a.habit.created_at.localeCompare(b.habit.created_at))
    .map(entry => entry.habit);
  // Anytime: the stored manual order (`ORDER BY sort_order, created_at DESC`).
  const anytime = habits.filter(habit => !reminderTimes(habit as unknown as Habit).length)
    .sort((a, b) => manual(a, b) || b.created_at.localeCompare(a.created_at));
  return [...timed, ...anytime];
}

export const HABIT_CAPACITY = { small: 1, medium: 4, large: 8 } as const;

export type WidgetHabitItem = {
  /** Display-only; empty when names are private. */
  name: string; time: string; progress: string; symbol: string;
  group: HabitGroup; done: boolean; ratio: number;
};

/** Small: the next incomplete habit only (first in the day's order), or nothing when all are done. */
export function smallHabitSelection<T extends { done: boolean }>(ordered: readonly T[]) {
  const open = ordered.filter(item => !item.done);
  const items = open.slice(0, HABIT_CAPACITY.small);
  return { items, more: open.length - items.length };
}

/**
 * Medium row: incomplete habits first (in order); when fewer than four remain, completed habits fill
 * the free positions (in order) so the row stays full. `more` counts incomplete habits not shown.
 */
export function mediumHabitSelection<T extends { done: boolean }>(ordered: readonly T[]) {
  const open = ordered.filter(item => !item.done);
  const shownOpen = open.slice(0, HABIT_CAPACITY.medium);
  const filler = ordered.filter(item => item.done).slice(0, HABIT_CAPACITY.medium - shownOpen.length);
  return { items: [...shownOpen, ...filler], more: open.length - shownOpen.length };
}

/** Large grid: the day's first eight in order, completed habits kept in place. */
export function largeHabitSelection<T>(ordered: readonly T[]) {
  const items = ordered.slice(0, HABIT_CAPACITY.large);
  return { items, more: ordered.length - items.length };
}

/** One segment of the daily bar: the habit's category colour and its fill (0..1, partial for quantities). */
export type WidgetSegment = { group: HabitGroup; ratio: number };
/**
 * Readable segment limits. Small widgets are ~120 pt wide inside their margins, medium/large ~300 pt;
 * below ~6 pt a segment stops reading as a separate pill.
 */
export const SEGMENT_LIMIT = { small: 12, wide: 24 } as const;

/**
 * One segment per scheduled habit, in the day's order. Beyond `max` habits the bar switches to a
 * compact fallback: consecutive habits are grouped into `max` equal buckets; a bucket's fill is the
 * mean of its habits' progress and its colour is its most common category (first one on a tie).
 * Counts shown as text are never derived from this bar.
 */
export function segmentBar(items: readonly { group: HabitGroup; ratio: number }[], max: number): WidgetSegment[] {
  const clamp = (value: number) => Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
  if (items.length <= max) return items.map(item => ({ group: item.group, ratio: clamp(item.ratio) }));
  const buckets: WidgetSegment[] = [];
  for (let index = 0; index < max; index++) {
    const slice = items.slice(Math.floor(index * items.length / max), Math.floor((index + 1) * items.length / max));
    const tally = new Map<HabitGroup, number>();
    for (const item of slice) tally.set(item.group, (tally.get(item.group) ?? 0) + 1);
    let group = slice[0].group, best = 0;
    for (const [id, n] of tally) if (n > best) { group = id; best = n; }
    buckets.push({ group, ratio: clamp(slice.reduce((sum, item) => sum + clamp(item.ratio), 0) / slice.length) });
  }
  return buckets;
}

/** Categories present today, in order of first appearance (the order the bar shows them). */
export function habitLegend(items: readonly { group: HabitGroup }[]): HabitGroup[] {
  return [...new Set(items.map(item => item.group))];
}

const SYMBOLS: Record<HabitIconId, string> = {
  bolt: 'bolt.fill', flame: 'flame.fill', book: 'book.fill', sun: 'sun.max.fill', moon: 'moon.fill', drop: 'drop.fill', target: 'target', dumbbell: 'dumbbell.fill',
};
const GROUP_SYMBOL: Record<HabitGroup, string> = { Body: 'bolt.fill', Mind: 'book.fill', Routine: 'sun.max.fill' };
/** The habit's own icon as an SF Symbol (legacy emoji icons fall back to their category symbol). */
export function habitSymbol(icon: string | null | undefined, category: string | null | undefined) {
  return isHabitIconId(icon) ? SYMBOLS[icon] : GROUP_SYMBOL[habitGroup(category)];
}

export function habitTimeLabel(habit: Habit, hour12: boolean) {
  const time = reminderTimes(habit)[0];
  return time ? displayTime(time, hour12) : '';
}

// ---------------------------------------------------------------- motivation

export type MotivationFamily = 'small' | 'medium' | 'large' | 'rect';
/**
 * Conservative phrase boxes for the smallest supported iPhone widget sizes, minus margins and the
 * labels around the phrase. Larger phones have more room, so a phrase that fits here fits everywhere.
 *  - small 141 × 141 pt (category label kept only while the phrase stays ≥ 14 pt)
 *  - medium 292 × 141 pt, phrase in a 186-pt text column on the quiet side of the landscape photo
 *  - large 292 × 311 pt, phrase in the lower part; at least ~70 pt of photo stays clear above it
 *  - rect (lock screen, rectangular) about 153 × 64 pt with one heading line
 */
export const MOTIVATION_BOX = {
  small: { width: 141 - 2 * 13, heightWithLabel: 141 - 2 * 13 - 26, heightBare: 141 - 2 * 13 - 12, max: 17, min: 12 },
  medium: { width: 186, height: 141 - 2 * 14 - 20, max: 20, min: 13 },
  large: { width: 292 - 2 * 16, height: 311 - 2 * 16 - 24 - 22 - 70, max: 30, min: 18 },
  rect: { width: 150, height: 64 - 17, max: 14, min: 12 },
} as const;
/** Inline lock-screen accessory: one short line next to the date; longer phrases are never cut there. */
export const INLINE_MAX = { latin: 32, arabic: 28 } as const;

type FitResult = { fontSize: number; fits: boolean; showCategory: boolean };
const metrics = (language: Language, family: MotivationFamily) => language === 'ar'
  ? { charWidth: 0.52, lineHeight: 1.4 }
  : family === 'rect' ? { charWidth: 0.56, lineHeight: 1.2 } : family === 'large' ? { charWidth: 0.57, lineHeight: 1.12 } : family === 'medium' ? { charWidth: 0.6, lineHeight: 1.12 } : { charWidth: 0.58, lineHeight: 1.12 };

/** Widgets never uppercase phrases (the redesigned cards use sentence case); kept for compatibility. */
export const motivationUppercase = (_language: Language, _family: MotivationFamily) => false;

/** Same greedy wrap as `fitPhrase`, used to confirm a size really fits (no mid-word breaks). */
function fitsAt(text: string, width: number, height: number, size: number, charWidth: number, lineHeight: number) {
  const perLine = Math.max(1, Math.floor(width / (size * charWidth)));
  const words = text.split(/\s+/).filter(Boolean);
  if (words.some(word => word.length > perLine)) return false;
  let lines = 1, used = 0;
  for (const word of words) {
    if (used === 0) used = word.length;
    else if (used + 1 + word.length <= perLine) used += 1 + word.length;
    else { lines++; used = word.length; }
  }
  return lines * size * lineHeight <= height;
}

/** Largest size in [min, max] at which the complete phrase fits, using the in-app `fitPhrase`. */
function largestFit(text: string, width: number, height: number, max: number, min: number, charWidth: number, lineHeight: number) {
  const size = fitPhrase(text, width, height, { max, min, charWidth, lineHeight }).fontSize;
  return fitsAt(text, width, height, size, charWidth, lineHeight) ? size : null;
}

/** Largest readable size at which the complete phrase fits the family's box (or `fits: false`). */
export function motivationFit(phrase: string, language: Language, family: MotivationFamily): FitResult {
  const text = phrase;
  const { charWidth, lineHeight } = metrics(language, family);
  if (family !== 'small') {
    const box = MOTIVATION_BOX[family];
    const size = largestFit(text, box.width, box.height, box.max, box.min, charWidth, lineHeight);
    return size === null ? { fontSize: box.min, fits: false, showCategory: true } : { fontSize: size, fits: true, showCategory: true };
  }
  const box = MOTIVATION_BOX.small;
  // Keep the category label while the phrase stays comfortably large; drop it before shrinking further.
  const labelled = largestFit(text, box.width, box.heightWithLabel, box.max, 14, charWidth, lineHeight);
  if (labelled !== null) return { fontSize: labelled, fits: true, showCategory: true };
  const bare = largestFit(text, box.width, box.heightBare, box.max, box.min, charWidth, lineHeight);
  return bare === null ? { fontSize: box.min, fits: false, showCategory: false } : { fontSize: bare, fits: true, showCategory: false };
}

/** A complete phrase short enough for the inline accessory (one line beside the lock-screen date). */
export const fitsInline = (phrase: string, language: Language) => phrase.length <= (language === 'ar' ? INLINE_MAX.arabic : INLINE_MAX.latin);

/**
 * The card's highlighted words when they can be styled safely: an exact substring that starts and
 * ends on word boundaries (never inside an Arabic or Latin word). Otherwise '' (plain phrase).
 */
export function safeAccent(text: string, accent: string | undefined) {
  if (!accent) return '';
  const at = text.indexOf(accent);
  if (at < 0) return '';
  const boundary = (char: string | undefined) => char === undefined || /[\s.,!?;:،؛—–'"’«»()-]/u.test(char);
  return boundary(text[at - 1]) && boundary(text[at + accent.length]) ? accent : '';
}

/**
 * Chooses the phrase for one widget size from the user's permitted cards (already limited to the
 * Free/Pro daily slice), starting at the stable daily card and moving through the permitted deck in
 * order until a complete phrase fits. Never reaches outside `permitted`.
 */
export function pickMotivation<T>(permitted: readonly T[], start: number, text: (card: T) => string, language: Language, family: MotivationFamily) {
  if (!permitted.length) return null;
  const count = permitted.length;
  let shortest: { card: T; fit: FitResult } | null = null;
  for (let step = 0; step < count; step++) {
    const card = permitted[(start + step) % count];
    const fit = motivationFit(text(card), language, family);
    if (fit.fits) return { card, fit };
    if (!shortest || text(card).length < text(shortest.card).length) shortest = { card, fit };
  }
  // Nothing fits the conservative box: keep the shortest complete phrase; the native layout's
  // minimum scale factor absorbs the rest. The phrase is never cut.
  return shortest;
}
