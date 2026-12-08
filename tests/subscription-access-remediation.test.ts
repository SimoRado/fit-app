import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import type { CustomerInfo } from 'react-native-purchases';
import { visibleHabitCompletions } from '../src/core/habitHistory';
import { canUseProgressWeightRange, effectiveProgressWeightRange } from '../src/core/proAccess';
import { adEligibility } from '../src/services/adEligibility';
import { hasPremium, premiumDecision, visibleCustomerInfo } from '../src/services/subscriptionLogic';
import { purchaseErrorMessage } from '../src/services/paywallLogic';

const entitlement = (state: string, active = true) => ({ entitlements: { verification: state, active: active ? { cubyfit_pro: { isActive: true, verification: state } } : {} } }) as unknown as CustomerInfo;
const dates = [{ day: '2026-10-03' }, { day: '2026-11-01' }, { day: '2026-11-18' }, { day: '2026-11-30' }];
const today = '2026-11-18';

describe('subscription access across alternate surfaces', () => {
  it('configures the installed SDK verification mode and waits for refresh after callbacks', () => {
    const provider = readFileSync(new URL('../src/state/subscriptions.tsx', import.meta.url), 'utf8');
    expect(provider).toContain('entitlementVerificationMode: Purchases.ENTITLEMENT_VERIFICATION_MODE.INFORMATIONAL');
    expect(provider).not.toContain('setInfo(result.customerInfo)');
    expect(provider).not.toContain('setInfo(restored)');
    expect(provider).toContain('await Purchases.invalidateCustomerInfoCache()');
  });
  it('restricts direct habit-history detail to this month for Free and restores it on repurchase', () => {
    const route = readFileSync(new URL('../src/app/habit-history.tsx', import.meta.url), 'utf8');
    expect(route).toContain('visibleHabitCompletions(records, subscription.isPremium, dayKey())');
    const pro = entitlement('VERIFIED');
    const old = entitlement('VERIFIED', false);
    const session = (info: CustomerInfo) => visibleHabitCompletions(dates, hasPremium(info, 'cubyfit_pro'), today).map(row => row.day);
    expect(session(old)).toEqual(['2026-11-01', '2026-11-18']);
    expect(session(pro)).toEqual(['2026-10-03', '2026-11-01', '2026-11-18']);
    expect(session(old)).toEqual(['2026-11-01', '2026-11-18']);
    expect(session(pro)).toHaveLength(3);
    expect(visibleCustomerInfo(pro, 'account_b', 'account_a')).toBeNull();
  });

  it('keeps Progress All chart locked after downgrade or account switching while retaining short ranges', () => {
    const progress = readFileSync(new URL('../src/app/(tabs)/progress.tsx', import.meta.url), 'utf8');
    expect(progress).toContain('effectiveProgressWeightRange(requestedRange, subscription)');
    expect(progress).toContain('canUseProgressWeightRange(tab, subscription)');
    const free = { ready: true, isPremium: false, error: null };
    const pro = { ready: true, isPremium: true, error: null };
    expect(canUseProgressWeightRange('Week', free)).toBe(true);
    expect(canUseProgressWeightRange('Month', free)).toBe(true);
    expect(canUseProgressWeightRange('All', free)).toBe(false);
    expect(effectiveProgressWeightRange('All', free)).toBe('Month');
    expect(effectiveProgressWeightRange('All', pro)).toBe('All');
    expect(effectiveProgressWeightRange('All', { ready: false, isPremium: false, error: null })).toBe('Month');
    expect(effectiveProgressWeightRange('All', free)).toBe('Month');
    expect(effectiveProgressWeightRange('All', pro)).toBe('All');
  });

  it('never uses an unrelated entitlement or unverified Pro to suppress ads', () => {
    const unrelated = { entitlements: { verification: 'VERIFIED', active: { other: { isActive: true, verification: 'VERIFIED' } } } } as unknown as CustomerInfo;
    const base = { ready: true, loading: false, busy: false, refreshFailed: false };
    expect(hasPremium(unrelated, 'cubyfit_pro')).toBe(false);
    expect(adEligibility({ ...base, isPremium: false, decision: premiumDecision(unrelated, 'cubyfit_pro') })).toBe('free');
    expect(adEligibility({ ...base, isPremium: false, decision: premiumDecision(entitlement('FAILED'), 'cubyfit_pro') })).toBe('unresolved');
    expect(adEligibility({ ...base, isPremium: true, decision: 'verified-active', refreshFailed: true })).toBe('premium');
    expect(adEligibility({ ...base, isPremium: false, decision: 'verified-inactive', refreshFailed: true })).toBe('unresolved');
  });

  it('uses safe localized payment text without exposing provider response contents', () => {
    const secret = 'receipt_customer_123';
    for (const language of ['en', 'fr', 'ar'] as const) {
      expect(purchaseErrorMessage(new Error(secret), language)).not.toContain(secret);
      expect(purchaseErrorMessage({ code: '20', message: secret }, language)).not.toContain(secret);
      expect(purchaseErrorMessage({ code: '37' }, language).length).toBeGreaterThan(15);
    }
  });
});
