/**
 * The navigator's selected route is authoritative. A pending key exists only
 * from a user tab press until that navigator state commits, so the tab bar can
 * acknowledge a tap without pretending that an unrelated route is selected.
 */
export function visualTabKey(committedKey: string | undefined, pendingKey: string | null) {
  return pendingKey ?? committedKey ?? '';
}

export function reconcilePendingTabKey(committedKey: string | undefined, pendingKey: string | null) {
  if (!pendingKey || pendingKey === committedKey) return null;
  return pendingKey;
}
