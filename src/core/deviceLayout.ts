/** Geometry in logical window units. No device model or screen-size cache is involved. */
export type WindowClass = 'extraCompact' | 'compact' | 'medium' | 'expanded' | 'large';

export function windowClass(width: number): WindowClass {
  const safe = Number.isFinite(width) ? Math.max(0, width) : 0;
  if (safe < 360) return 'extraCompact';
  if (safe < 600) return 'compact';
  if (safe < 840) return 'medium';
  if (safe < 1200) return 'expanded';
  return 'large';
}

/** Leave the sheet header and dismiss control visible in short or resized windows. */
export function sheetMaximumHeight(windowHeight: number, topInset: number): number {
  const height = Number.isFinite(windowHeight) ? Math.max(0, windowHeight) : 0;
  const top = Number.isFinite(topInset) ? Math.max(0, topInset) : 0;
  return Math.max(0, height - top - 24);
}

/** The paywall image must fit inside its padded, centered scroll content. */
export function paywallLayout(windowWidth: number, fontScale: number) {
  const width = Math.max(0, Number.isFinite(windowWidth) ? windowWidth : 0);
  const contentWidth = Math.min(width, 560);
  return {
    heroWidth: Math.max(0, Math.min(contentWidth - 40, 440)),
    stackBenefits: width < 360 || fontScale >= 1.4,
  };
}

/** Keeps the three-column time wheel inside a compact sheet. */
export function habitPickerWidth(windowWidth: number): number {
  return Math.max(0, Math.min(260, windowWidth - 40));
}

export function compactHabitPicker(sheetHeight: number, fullPickerHeight: number): boolean {
  return sheetHeight > 0 && sheetHeight < fullPickerHeight + 16;
}

export function wheelColumnWidth(popoverWidth: number, hour12: boolean): number {
  return Math.max(32, Math.min(64, Math.floor((popoverWidth - 40) / (hour12 ? 3 : 2))));
}
