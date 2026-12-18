/** Delivers a saved withdrawal and clears its durable marker only after server confirmation. */
export async function submitPendingSyncWithdrawal<T>(
  requestedAt: number | null,
  submit: () => Promise<T>,
  confirm: () => Promise<void>,
): Promise<{ handled: false } | { handled: true; result: T }> {
  if (requestedAt === null) return { handled: false };
  const result = await submit();
  await confirm();
  return { handled: true, result };
}
