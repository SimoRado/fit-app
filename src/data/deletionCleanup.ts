const queues = new Map<string, Promise<void>>();
export type DeletionCleanupStep = 'reminders' | 'sqlite' | 'signout' | 'securestore';

/** Serializes all local cleanup stages for the same account across mounted navigators. */
export function serializeDeletionCleanup<T>(userId: string, operation: () => Promise<T>): Promise<T> {
  const prior = queues.get(userId) ?? Promise.resolve();
  const result = prior.catch(() => undefined).then(operation);
  const queued = result.then(() => undefined, () => undefined);
  queues.set(userId, queued);
  void queued.then(() => { if (queues.get(userId) === queued) queues.delete(userId); });
  return result;
}

export async function cleanCompletedDeletion(userId: string, ops: {
  isActive: () => boolean;
  currentUser: () => string | null | undefined;
  isSignedIn: () => boolean;
  invalidateWidget: (userId: string) => Promise<void>;
  clearReminders: (userId: string) => Promise<void>;
  removeDatabase: (userId: string) => Promise<void>;
  signOut: () => Promise<void>;
  forgetReceipt: (userId: string) => Promise<void>;
  onStep?: (step: DeletionCleanupStep) => void;
}) {
  await serializeDeletionCleanup(userId, async () => {
    if (!ops.isActive()) return;
    if (ops.currentUser() === userId) {
      ops.onStep?.('reminders');
      await ops.invalidateWidget(userId);
      if (!ops.isActive()) return;
      // Clearing app-wide notifications is safe only while the deleting account is still current.
      if (ops.currentUser() === userId) await ops.clearReminders(userId);
    }
    if (!ops.isActive()) return;
    ops.onStep?.('sqlite');
    await ops.removeDatabase(userId);
    if (!ops.isActive()) return;
    ops.onStep?.('signout');
    // Never sign out a session that changed while local cleanup was awaiting I/O.
    if (ops.currentUser() === userId && ops.isSignedIn()) await ops.signOut();
    if (!ops.isActive()) return;
    ops.onStep?.('securestore');
    await ops.forgetReceipt(userId);
  });
}
