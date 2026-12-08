import type { SQLiteDatabase } from 'expo-sqlite';
import { syncTables } from './syncSchema';

/**
 * Marks only the enclosed SQL transaction as a user requested deletion. Trigger-driven intent
 * capture is disabled by default, so reset, remote apply, migration and cleanup remain silent.
 */
export async function withUserRequestedDeletion<T>(tx: SQLiteDatabase, operation: () => Promise<T>): Promise<T> {
  await tx.runAsync("UPDATE sync_operation_context SET mode='user_delete' WHERE id=1");
  try { return await operation(); }
  finally { await tx.runAsync("UPDATE sync_operation_context SET mode='maintenance' WHERE id=1"); }
}

/** Converts captured paused-backup deletes into stable outbox work inside the consent transaction. */
export async function materializePausedDeletionIntents(tx: Pick<SQLiteDatabase, 'getAllAsync' | 'getFirstAsync' | 'runAsync'>) {
  const intents = await tx.getAllAsync<{ kind: string; record_id: string; operation_id: string }>('SELECT kind,record_id,operation_id FROM sync_delete_intents ORDER BY created_at');
  for (const intent of intents) {
    const descriptor = syncTables.find(table => table.name === intent.kind);
    if (!descriptor) continue;
    const key = descriptor.key.replaceAll('NEW.', '');
    const record = await tx.getFirstAsync(`SELECT 1 AS present FROM ${intent.kind} WHERE ${key}=?`, intent.record_id);
    if (record) {
      // A recreated local row supersedes the captured delete and will be in the upsert scan.
      await tx.runAsync('DELETE FROM sync_delete_intents WHERE kind=? AND record_id=?', intent.kind, intent.record_id);
      continue;
    }
    const conflict = await tx.getFirstAsync(
      'SELECT 1 AS present FROM sync_conflicts WHERE kind=? AND record_id=? UNION SELECT 1 AS present FROM sync_outbox WHERE kind=? AND record_id=? AND conflict=1 LIMIT 1',
      intent.kind, intent.record_id, intent.kind, intent.record_id,
    );
    if (conflict) continue;
    await tx.runAsync(
      "INSERT INTO sync_outbox(kind,record_id,action,operation_id,conflict) VALUES (?,?,'delete',?,0) ON CONFLICT(kind,record_id) DO UPDATE SET action='delete',operation_id=excluded.operation_id,conflict=0 WHERE sync_outbox.conflict=0",
      intent.kind, intent.record_id, intent.operation_id,
    );
    await tx.runAsync('DELETE FROM sync_delete_intents WHERE kind=? AND record_id=?', intent.kind, intent.record_id);
  }
}
