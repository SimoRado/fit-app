/**
 * Responsive geometry for the floating bottom tab bar, derived from the real window width.
 *
 * Previously the bar used a fixed 12 pt inset, a fixed 54 pt height and an active pill fixed at 2.7×
 * the inactive tab, which on wide phones left the four inactive icons crowded together while the
 * active pill took far more room than its label needs. Now:
 * - side margins scale gently with the window (8–16 pt) so the bar is a little wider but never
 *   edge-to-edge, and it is centred with a maximum width on tablets;
 * - the height grows slightly on larger phones (54–60 pt) for proportion and touch comfort;
 * - the active pill is sized for the longest label in the current language (all tabs share one active
 *   width, so widths always sum exactly to the bar during the selection animation), and inactive tabs
 *   never drop below a 44 pt touch target. On very narrow screens the label truncates instead.
 */
export type TabBarLayout = {
  left: number;
  width: number;
  height: number;
  radius: number;
  padding: number;
  gap: number;
  inactiveWidth: number;
  activeWidth: number;
  iconSize: number;
  fontSize: number;
  /** Space left for the selected label inside the active pill. */
  labelMaxWidth: number;
};

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export const TAB_BAR_MAX_WIDTH = 560;
export const TAB_MIN_TOUCH = 44;
const LABEL_GAP = 7;
const PILL_PADDING = 14; // preferred per-side padding inside the active pill
const PILL_MIN_PADDING = 8; // what is left on compact screens before the label truncates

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
  const height = clamp(Math.round(safeWidth * 0.142), 54, 60);
  const padding = 5;
  const gap = 4;
  const iconSize = height >= 58 ? 21 : 20;
  const fontSize = 12;
  const border = 1; // hairline drawn inside the bar on most themes
  const inner = width - padding * 2 - border * 2 - gap * (count - 1);
  const longest = Math.max(0, ...labels.map(label => estimateLabelWidth(label, fontSize)));
  const desired = iconSize + LABEL_GAP + longest + PILL_PADDING * 2;
  const availableTouch = Math.max(0, inner / count);
  const minimumTouch = Math.min(TAB_MIN_TOUCH, availableTouch);
  const maxActive = inner - minimumTouch * (count - 1);
  // Never narrower than ~1.8 inactive tabs (keeps it a clear pill), never starving the inactive tabs.
  const floor = (inner / (count + 0.8)) * 1.8;
  const activeWidth = Math.floor(clamp(Math.max(desired, floor), Math.min(floor, maxActive), maxActive));
  const inactiveWidth = (inner - activeWidth) / Math.max(1, count - 1);
  return {
    left, width, height, radius: height / 2, padding, gap, inactiveWidth, activeWidth, iconSize, fontSize,
    labelMaxWidth: Math.max(0, activeWidth - iconSize - LABEL_GAP - PILL_MIN_PADDING * 2),
  };
}
