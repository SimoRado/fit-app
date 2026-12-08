import * as SecureStore from 'expo-secure-store';

const key = 'fitapp.pendingAccountDeletions';
export type PendingDeletion = { userId: string; receipt: string; createdAt: number; language?: 'en' | 'fr' | 'ar' };
let writeTail: Promise<void> = Promise.resolve();

async function readStored(): Promise<PendingDeletion[]> {
  const saved = await SecureStore.getItemAsync(key);
  if (!saved) return [];
  try {
    const values: unknown = JSON.parse(saved);
    return Array.isArray(values) ? values.flatMap((item): PendingDeletion[] => {
      if (!item || typeof item.userId !== 'string' || !/^user_[A-Za-z0-9]+$/.test(item.userId) || typeof item.receipt !== 'string' || item.receipt.length < 60 || item.receipt.length > 100) return [];
      return [{ userId: item.userId, receipt: item.receipt, createdAt: Number.isSafeInteger(item.createdAt) && item.createdAt >= 0 ? item.createdAt : 0, language: item.language === 'fr' || item.language === 'ar' ? item.language : 'en' }];
    }) : [];
  } catch { return []; }
}
function serializeWrite<T>(operation: () => Promise<T>): Promise<T> {
  const result = writeTail.catch(() => undefined).then(operation);
  writeTail = result.then(() => undefined, () => undefined);
  return result;
}
export async function pendingDeletions(): Promise<PendingDeletion[]> {
  await writeTail.catch(() => undefined);
  return readStored();
}
/** Persist the high-entropy receipt before sending a deletion request; never replace recovery data accidentally. */
export function rememberDeletion(item: PendingDeletion): Promise<PendingDeletion> {
  return serializeWrite(async () => {
    const current = await readStored();
    const prior = current.find(value => value.userId === item.userId);
    const stored = prior ?? item;
    if (!prior) await SecureStore.setItemAsync(key, JSON.stringify([...current, stored]));
    return stored;
  });
}
/** Replace a preflight receipt with the canonical server receipt without resetting its grace clock. */
export function replaceDeletion(item: PendingDeletion): Promise<void> {
  return serializeWrite(async () => {
    const current = await readStored();
    const prior = current.find(value => value.userId === item.userId);
    const stored = { ...item, createdAt: prior?.createdAt ?? item.createdAt };
    await SecureStore.setItemAsync(key, JSON.stringify([...current.filter(value => value.userId !== item.userId), stored]));
  });
}
export function forgetDeletion(userId: string): Promise<void> {
  return serializeWrite(async () => {
    const current = await readStored();
    await SecureStore.setItemAsync(key, JSON.stringify(current.filter(value => value.userId !== userId)));
  });
}
