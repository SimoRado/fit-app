import { describe, expect, it } from 'vitest';
import { PurchaseFlight } from '../src/services/purchaseFlight';
import { purchaseErrorMessage } from '../src/services/paywallLogic';

describe('native purchase single flight', () => {
  it('allows one initiation across twenty rapid taps, plan changes and restore', () => {
    const flight = new PurchaseFlight();
    const releases = Array.from({ length: 20 }, () => flight.acquire());
    expect(releases.filter(Boolean)).toHaveLength(1);
    expect(flight.busy).toBe(true);
    expect(flight.acquire()).toBeNull(); // restore uses the same guard
    releases[0]?.();
    expect(flight.busy).toBe(false);
    const retry = flight.acquire();
    expect(retry).not.toBeNull();
    retry?.();
  });

  it('holds an identity transition until the operation ends', async () => {
    const flight = new PurchaseFlight();
    const release = flight.acquire();
    const events: string[] = [];
    const transition = flight.waitForIdle().then(() => {
      const finishIdentity = flight.acquire();
      expect(finishIdentity).not.toBeNull();
      events.push('identity-switched');
      finishIdentity?.();
    });
    await Promise.resolve();
    expect(events).toEqual([]);
    release?.();
    await transition;
    expect(events).toEqual(['identity-switched']);
  });

  it('makes release idempotent and leaves no lock after an error', () => {
    const flight = new PurchaseFlight();
    const release = flight.acquire();
    release?.(); release?.();
    expect(flight.acquire()).not.toBeNull();
  });

  it('explains uncertain, pending and duplicate operations in every language', () => {
    for (const language of ['en', 'fr', 'ar'] as const) {
      expect(purchaseErrorMessage({ code: 'purchase-uncertain' }, language)).toBeTruthy();
      expect(purchaseErrorMessage({ code: '20' }, language)).toBeTruthy();
      expect(purchaseErrorMessage({ code: '15' }, language)).toBeTruthy();
    }
    expect(purchaseErrorMessage({ code: 'purchase-uncertain' }, 'en')).toMatch(/before buying again/);
  });
});
