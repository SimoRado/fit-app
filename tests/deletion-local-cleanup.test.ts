import { describe, expect, it, vi } from 'vitest';

const sqlite = vi.hoisted(() => ({ deleteDatabaseAsync: vi.fn(async (_name: string) => {}) }));
vi.mock('expo-sqlite', () => ({ deleteDatabaseAsync: sqlite.deleteDatabaseAsync }));
vi.mock('../src/core/monitoring', () => ({ reportFailure: vi.fn() }));
import { removeLocalAccountData, setLocalAccount } from '../src/data/db';
import { cleanCompletedDeletion } from '../src/data/deletionCleanup';

describe('completed account local cleanup', () => {
  it('deletes only the matching account database, which contains its offline queue', async () => {
    setLocalAccount('user_A');
    await removeLocalAccountData('user_A');
    expect(sqlite.deleteDatabaseAsync).toHaveBeenCalledExactlyOnceWith('better-day-user_A.db');
    expect(sqlite.deleteDatabaseAsync).not.toHaveBeenCalledWith('better-day-user_B.db');
    expect(sqlite.deleteDatabaseAsync).not.toHaveBeenCalledWith('better-day.db');
  });
  it('treats an already-missing account database as an idempotently completed step', async () => {
    sqlite.deleteDatabaseAsync.mockRejectedValueOnce(new Error("DatabaseNotFoundException: Database 'better-day-user_A.db' not found"));
    await expect(removeLocalAccountData('user_A')).resolves.toBeUndefined();
  });
  it.each(['widget', 'reminders', 'database', 'signout', 'receipt'] as const)('retries safely after interruption during %s cleanup', async failedStep => {
    let failed = false;
    const calls: string[] = [];
    const current = { userId: 'user_A' as string | null, signedIn: true };
    const step = async (name: string) => {
      calls.push(name);
      if (name === failedStep && !failed) { failed = true; throw Error(`interrupted:${name}`); }
    };
    const dependencies = {
      isActive: () => true,
      currentUser: () => current.userId,
      isSignedIn: () => current.signedIn,
      invalidateWidget: () => step('widget'),
      clearReminders: () => step('reminders'),
      removeDatabase: () => step('database'),
      signOut: async () => { await step('signout'); current.userId = null; current.signedIn = false; },
      forgetReceipt: () => step('receipt'),
    };
    await expect(cleanCompletedDeletion('user_A', dependencies)).rejects.toThrow(`interrupted:${failedStep}`);
    await expect(cleanCompletedDeletion('user_A', dependencies)).resolves.toBeUndefined();
    expect(calls).toContain('database');
    expect(calls[calls.length - 1]).toBe('receipt');
  });
  it('cleans account A without cancelling account B reminders or signing out B', async () => {
    const calls: string[] = [];
    await cleanCompletedDeletion('user_A', {
      isActive: () => true,
      currentUser: () => 'user_B',
      isSignedIn: () => true,
      invalidateWidget: async user => { calls.push(`widget:${user}`); },
      clearReminders: async user => { calls.push(`reminders:${user}`); },
      removeDatabase: async user => { calls.push(`database:${user}`); },
      signOut: async () => { calls.push('signout'); },
      forgetReceipt: async user => { calls.push(`receipt:${user}`); },
    });
    expect(calls).toEqual(['database:user_A', 'receipt:user_A']);
  });
  it('rechecks account identity after awaited database cleanup', async () => {
    let userId = 'user_A';
    const calls: string[] = [];
    await cleanCompletedDeletion('user_A', {
      isActive: () => true,
      currentUser: () => userId,
      isSignedIn: () => true,
      invalidateWidget: async () => { calls.push('widget'); },
      clearReminders: async () => { calls.push('reminders'); },
      removeDatabase: async () => { calls.push('database-A'); userId = 'user_B'; },
      signOut: async () => { calls.push('signout'); },
      forgetReceipt: async () => { calls.push('receipt-A'); },
    });
    expect(calls).toEqual(['widget', 'reminders', 'database-A', 'receipt-A']);
    expect(calls).not.toContain('signout');
  });
});
