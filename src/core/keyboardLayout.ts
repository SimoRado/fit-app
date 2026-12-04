/**
 * Pure geometry for conditional keyboard avoidance (all values are window coordinates in points).
 *
 * The screen never moves just because the keyboard opened: the only reactions are
 * 1. extra scrollable room equal to the part of the page the keyboard actually covers, and
 * 2. a scroll of the minimum distance needed when the focused input would end up hidden.
 */

/** Height of the page the keyboard covers. Zero when the window already resized above it. */
export function keyboardOverlap(containerBottom: number, keyboardTop: number): number {
  if (!Number.isFinite(containerBottom) || !Number.isFinite(keyboardTop)) return 0;
  return Math.max(0, Math.round(containerBottom - keyboardTop));
}

export type RevealInput = {
  /** Focused input's top and bottom edges. */
  inputTop: number;
  inputBottom: number;
  /** Top edge of the visible scroll area (e.g. the scroll view's top). */
  visibleTop: number;
  /** Lowest visible point: keyboard top, minus anything docked above it (sticky footer). */
  visibleBottom: number;
  /** Breathing room kept between the input and the obstruction. */
  margin?: number;
};

/**
 * Distance to scroll content up so the focused input clears the keyboard (and any docked footer).
 * Returns 0 when the input is already fully visible, so a visible input never moves. When the input
 * is taller than the remaining space, its top edge is kept visible instead of its bottom.
 */
export function revealScrollDelta({ inputTop, inputBottom, visibleTop, visibleBottom, margin = 12 }: RevealInput): number {
  if (![inputTop, inputBottom, visibleTop, visibleBottom].every(Number.isFinite)) return 0;
  const hiddenBelow = inputBottom + margin - visibleBottom;
  if (hiddenBelow <= 0) return 0;
  const roomAbove = Math.max(0, inputTop - margin - visibleTop);
  return Math.round(Math.min(hiddenBelow, roomAbove));
}
