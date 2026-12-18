import { describe, expect, it } from 'vitest';
import { submitPendingSyncWithdrawal } from '../src/services/pendingSyncWithdrawal';

describe('offline account-data withdrawal delivery', () => {
  it('keeps the saved request pending when sending fails and confirms before any later sync work', async () => {
    let marker: number | null = 100;
    const order: string[] = [];
    await expect(submitPendingSyncWithdrawal(marker, async () => {
      order.push('send withdrawal');
      throw new Error('offline');
    }, async () => {
      order.push('clear marker');
      marker = null;
    })).rejects.toThrow('offline');
    expect(order).toEqual(['send withdrawal']);
    expect(marker).toBe(100);

    const sent = await submitPendingSyncWithdrawal(marker, async () => {
      order.push('send withdrawal');
      return { withdrawn: true };
    }, async () => {
      order.push('clear marker');
      marker = null;
    });
    expect(sent).toMatchObject({ handled: true, result: { withdrawn: true } });
    expect(marker).toBeNull();
    expect(order).toEqual(['send withdrawal', 'send withdrawal', 'clear marker']);
  });

  it('does not send or clear when no local withdrawal request exists', async () => {
    const order: string[] = [];
    const result = await submitPendingSyncWithdrawal(null, async () => { order.push('send'); }, async () => { order.push('clear'); });
    expect(result).toEqual({ handled: false });
    expect(order).toEqual([]);
  });
});
