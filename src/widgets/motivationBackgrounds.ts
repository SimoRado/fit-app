/**
 * Motivation widget background registry and daily rotation (pure; no React Native).
 *
 * The registry is `assets/widgets/motivation/backgrounds.json`, the same file the validation script
 * (`scripts/motivation-backgrounds.mjs`) and the native asset plugin (`plugins/withWidgetBackgrounds.js`)
 * read. Adding an image there makes it part of the rotation with no code change here.
 *
 * Rotation: deterministic per local day, theme and orientation; stable all day; consecutive days
 * differ whenever two or more images qualify. Backgrounds are public, decorative, account-independent
 * and identical for Free and Pro.
 */
import registry from '../../assets/widgets/motivation/backgrounds.json';
import { hashSeed } from '../core/motivationDeck';
import type { Style } from '../ui/theme';

export type BackgroundOrientation = 'square' | 'landscape';
export type MotivationBackground = {
  /** Asset-catalog name inside the widget extension, e.g. "MotivationMountainLake". */
  asset: string;
  align: 'leading' | 'trailing';
  scrim: 'light' | 'medium' | 'strong';
  focus: 'center' | 'top' | 'bottom' | 'leading' | 'trailing';
};
type Entry = { id: string; orientation: BackgroundOrientation; themes: Style[]; align: MotivationBackground['align']; scrim: MotivationBackground['scrim']; focus: MotivationBackground['focus'] };

const entries = registry.backgrounds as Entry[];
/** Minimum rotation size before images from the other theme are borrowed (avoids one image every day). */
export const MIN_ROTATION = 2;

/** "mountain-lake" → "MotivationMountainLake" (same rule as the validation script). */
export const motivationAssetName = (id: string) => `Motivation${id.split('-').map(part => part[0].toUpperCase() + part.slice(1)).join('')}`;
/** Every asset name the extension can contain; snapshots may only reference these. */
export const MOTIVATION_ASSETS: ReadonlySet<string> = new Set(entries.map(entry => motivationAssetName(entry.id)));

/** Images in rotation for a theme and orientation (registry order; other themes only to reach MIN_ROTATION). */
export function rotationFor(style: Style, orientation: BackgroundOrientation, list: readonly Entry[] = entries) {
  const fitting = list.filter(entry => entry.orientation === orientation);
  const preferred = fitting.filter(entry => entry.themes.includes(style));
  return preferred.length >= MIN_ROTATION ? preferred : [...preferred, ...fitting.filter(entry => !preferred.includes(entry))].slice(0, Math.max(MIN_ROTATION, preferred.length));
}

/** Whole days since 1970-01-01 for a local "YYYY-MM-DD" key (calendar arithmetic, no time zone). */
const dayNumber = (day: string) => Math.floor(Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10))) / 86_400_000);

/** Today's background for one orientation, or null when the registry has none (the widget then uses its gradient). */
export function motivationBackground(day: string, style: Style, orientation: BackgroundOrientation, list: readonly Entry[] = entries): MotivationBackground | null {
  const rotation = rotationFor(style, orientation, list);
  if (!rotation.length || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const entry = rotation[(dayNumber(day) + hashSeed(`${style}|${orientation}`)) % rotation.length];
  return { asset: motivationAssetName(entry.id), align: entry.align, scrim: entry.scrim, focus: entry.focus };
}
