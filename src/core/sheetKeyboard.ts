/**
 * Bottom-sheet sizing with the keyboard (pure, unit-tested). The sheet is laid out in the space above the
 * keyboard: `overlap` is only the part of the sheet's own frame the keyboard still covers (0 when the OS
 * already resized the window — see `keyboardOverlap`), so the keyboard is never avoided twice.
 */
export type SheetPercent = '60%' | '82%' | '88%' | '90%';

export function sheetHeights({ container, overlap, topInset, fixedHeight, maximum }: {
  /** Height of the sheet's modal frame (window height until measured). */
  container: number;
  /** Part of that frame covered by the keyboard (0 when hidden). */
  overlap: number;
  topInset: number;
  /** Fixed / stable layouts: the sheet's share of the frame; null for content-sized sheets. */
  fixedHeight: SheetPercent | null;
  /** Tallest a sheet may be in a space of this height (`sheetMaximumHeight`). */
  maximum: (available: number, topInset: number) => number;
}): { height: number | null; maxHeight: number } {
  const frame = Number.isFinite(container) ? Math.max(0, container) : 0;
  const covered = Number.isFinite(overlap) ? Math.min(frame, Math.max(0, overlap)) : 0;
  const available = frame - covered;
  const tallest = maximum(available, topInset);
  if (fixedHeight) {
    // The share is of the whole frame, so the sheet keeps its size and only shrinks when the keyboard
    // leaves less room than that: it then fills the space above the keyboard (minus the top margin).
    const preferred = frame * Number(fixedHeight.slice(0, -1)) / 100;
    const height = Math.round(Math.min(preferred, tallest));
    return { height, maxHeight: height };
  }
  return { height: null, maxHeight: Math.round(Math.min(frame * 0.88, tallest)) };
}
