/**
 * Responsive geometry for the floating dark bottom tab bar, derived from the real window width.
 *
 * Every tab shows its icon above its label at all times (Home reference design), so the five tabs share
 * the inner width equally; the active tab is shown by colour and a small accent dot, never by width.
 * - Side margins scale gently with the window (8–16 pt); the bar is centred and capped on tablets.
 * - The height grows slightly on larger phones (60–66 pt) for two-line content and touch comfort.
 * - One label size is shared by all tabs: as large as the longest label in the current language allows
 *   (11.5 pt), never below 9 pt. Anything still too long truncates on screen; the full title stays in
 *   the accessibility label.
 */
export type TabBarLayout = {
  left: number;
  width: number;
  height: number;
  radius: number;
  padding: number;
  /** Width of each tab's touch area. */
  tabWidth: number;
  iconSize: number;
  fontSize: number;
  /** Room for a label inside its tab. */
  labelMaxWidth: number;
};

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export const TAB_BAR_MAX_WIDTH = 560;
export const TAB_MIN_TOUCH = 44;
export const TAB_BAR_MIN_HEIGHT = 60;
export const TAB_BAR_MAX_HEIGHT = 66;
/** Distance from the bottom safe-area inset to the bar. */
export const TAB_BAR_BOTTOM_GAP = 12;
/**
 * Bottom padding a tab page's scroll content adds above `max(insets.bottom, 16)`, so the last card can
 * scroll fully above the fixed bar with breathing room (bar gap + tallest bar + 26 pt).
 */
export const TAB_BAR_SCROLL_CLEARANCE = TAB_BAR_BOTTOM_GAP + TAB_BAR_MAX_HEIGHT + 26;
const LABEL_SIDE_PADDING = 3;
const MAX_FONT = 11.5;
const MIN_FONT = 9;

/** Width estimate for a single-line bold label (no layout pass needed; deliberately generous). */
export function estimateLabelWidth(label: string, fontSize: number) {
  return Math.ceil(Array.from(label).length * fontSize * 0.62);
}

export function tabBarLayout(windowWidth: number, labels: readonly string[]): TabBarLayout {
  const count = Math.max(1, labels.length);
  const safeWidth = Math.max(0, Number.isFinite(windowWidth) ? windowWidth : 375);
  const margin = clamp(Math.round(safeWidth * 0.025), safeWidth < 280 ? 4 : 8, 16);
  const width = Math.min(safeWidth - margin * 2, TAB_BAR_MAX_WIDTH);
  const left = Math.round((safeWidth - width) / 2);
  const height = clamp(Math.round(safeWidth * 0.165), TAB_BAR_MIN_HEIGHT, TAB_BAR_MAX_HEIGHT);
  const padding = 6;
  const border = 1; // hairline drawn inside the bar
  const inner = Math.max(0, width - padding * 2 - border * 2);
  const tabWidth = inner / count;
  const labelMaxWidth = Math.max(0, tabWidth - LABEL_SIDE_PADDING * 2);
  const longest = Math.max(1, ...labels.map(label => Array.from(label).length));
  // 0.56 em is a realistic average advance for the bold UI font; `estimateLabelWidth` stays generous.
  const fitted = Math.floor((labelMaxWidth / (longest * 0.56)) * 2) / 2;
  const fontSize = clamp(fitted, MIN_FONT, MAX_FONT);
  const iconSize = height >= 64 ? 22 : 21;
  return { left, width, height, radius: Math.round(height * 0.44), padding, tabWidth, iconSize, fontSize, labelMaxWidth };
}
