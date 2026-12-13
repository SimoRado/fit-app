/** Highlight a pending destination only while its matching skeleton covers old content. */
export function selectedTabKey(committedKey: string | undefined, coveredKey?: string | null) {
  return coveredKey ?? committedKey ?? '';
}

/** Repeated taps and prevented tab presses must not add navigation entries. */
export function shouldNavigateTab(currentIndex: number, targetIndex: number, prevented: boolean) {
  return currentIndex !== targetIndex && !prevented;
}

/** An earlier navigation commit must not uncover a later pressed destination. */
export function reconcileCoveredTab<T extends { key: string }>(committedKey: string | undefined, pending: T | null): T | null {
  return pending?.key === committedKey ? null : pending;
}
