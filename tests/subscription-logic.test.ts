import { describe, expect, it } from 'vitest';
import type { CustomerInfo, PurchasesOffering, PurchasesPackage } from 'react-native-purchases';
import { activeEntitlements, CUBYFIT_PRO_ENTITLEMENT_ID, customerInfoEntitlementSnapshot, hasPremium, isPurchaseCancelled, resolveCubyfitEntitlementId, resolveRevenueCatApiKey, subscriptionPackages, visibleCustomerInfo } from '../src/services/subscriptionLogic';

describe('subscription logic', () => {
  it('uses only the annual, monthly and weekly packages returned by the current Offering', () => {
    const annual = { identifier: '$rc_annual' } as PurchasesPackage;
    const weekly = { identifier: '$rc_weekly' } as PurchasesPackage;
    const monthly = { identifier: '$rc_monthly' } as PurchasesPackage;
    expect(subscriptionPackages({ annual, weekly, monthly } as PurchasesOffering)).toEqual({ annual, weekly, monthly });
    expect(subscriptionPackages({ weekly, monthly } as PurchasesOffering)).toEqual({ annual: null, weekly, monthly });
    expect(subscriptionPackages(null)).toEqual({ annual: null, weekly: null, monthly: null });
  });
  it('derives access from RevenueCat CustomerInfo and honors a configured entitlement', () => {
    const info = { entitlements: { active: { premium: {}, unrelated: {} } } } as unknown as CustomerInfo;
    expect(activeEntitlements(null, 'premium')).toEqual([]);
    expect(activeEntitlements(info, 'premium')).toEqual(['premium']);
    expect(activeEntitlements(info, 'missing')).toEqual([]);
  });
  it('uses the established Cubyfit Pro entitlement when the optional public variable is missing', () => {
    const info = { entitlements: { active: { cubyfit_pro: {} } } } as unknown as CustomerInfo;
    expect(resolveCubyfitEntitlementId(undefined)).toEqual({ id: CUBYFIT_PRO_ENTITLEMENT_ID, source: 'default', error: null });
    expect(resolveCubyfitEntitlementId(' cubyfit_pro ')).toEqual({ id: CUBYFIT_PRO_ENTITLEMENT_ID, source: 'environment', error: null });
    expect(hasPremium(info, resolveCubyfitEntitlementId(undefined).id)).toBe(true);
  });
  it('fails closed on a conflicting entitlement identifier', () => {
    const info = { entitlements: { active: { cubyfit_pro: {} } } } as unknown as CustomerInfo;
    const config = resolveCubyfitEntitlementId('another_entitlement');
    expect(config.source).toBe('invalid');
    expect(config.error).toMatch(/cubyfit_pro/);
    expect(hasPremium(info, config.id)).toBe(true);
  });
  it('keeps entitlement state account-scoped through listener updates and expiry', () => {
    const pro = { entitlements: { active: { cubyfit_pro: {} } } } as unknown as CustomerInfo;
    const expired = { entitlements: { active: {} } } as unknown as CustomerInfo;
    expect(visibleCustomerInfo(pro, 'clerk_a', 'clerk_a')).toBe(pro);
    expect(hasPremium(pro, CUBYFIT_PRO_ENTITLEMENT_ID)).toBe(true);
    expect(hasPremium(expired, CUBYFIT_PRO_ENTITLEMENT_ID)).toBe(false);
    expect(visibleCustomerInfo(pro, 'clerk_b', 'clerk_a')).toBeNull();
  });
  it('keeps Development Test Store and Production SDK-key selection separate', () => {
    expect(resolveRevenueCatApiKey({ development: true, platform: 'android', testKey: 'test_development', androidKey: 'goog_production', iosKey: 'appl_production' })).toEqual({ apiKey: 'test_development', error: null });
    expect(resolveRevenueCatApiKey({ development: true, platform: 'ios', testKey: 'test_development', developmentIosKey: 'appl_development_ios', androidKey: 'goog_production', iosKey: 'appl_production' })).toEqual({ apiKey: 'appl_development_ios', error: null });
    expect(resolveRevenueCatApiKey({ development: true, platform: 'ios', testKey: 'test_development', androidKey: 'goog_production', iosKey: 'appl_production' })).toEqual({ apiKey: 'test_development', error: null });
    expect(resolveRevenueCatApiKey({ development: true, platform: 'ios', testKey: 'test_development', developmentIosKey: 'test_wrong_store', androidKey: 'goog_production', iosKey: 'appl_production' }).error).toMatch(/development iOS/);
    expect(resolveRevenueCatApiKey({ development: false, platform: 'android', testKey: 'test_development', androidKey: 'goog_production', iosKey: 'appl_production' })).toEqual({ apiKey: 'goog_production', error: null });
    expect(resolveRevenueCatApiKey({ development: false, platform: 'ios', testKey: 'test_development', androidKey: 'goog_production', iosKey: 'appl_production' })).toEqual({ apiKey: 'appl_production', error: null });
    expect(resolveRevenueCatApiKey({ development: false, platform: 'ios', testKey: 'test_development', androidKey: 'goog_production', iosKey: 'test_wrong_store' }).error).toMatch(/Test Store/);
    expect(resolveRevenueCatApiKey({ development: false, platform: 'ios', testKey: 'test_development', androidKey: 'goog_production', iosKey: 'goog_wrong_platform' }).error).toMatch(/iOS public SDK key/);
    expect(resolveRevenueCatApiKey({ development: false, platform: 'android', testKey: 'test_development', androidKey: 'appl_wrong_platform', iosKey: 'appl_production' }).error).toMatch(/Android public SDK key/);
    expect(resolveRevenueCatApiKey({ development: true, platform: 'android', testKey: undefined, androidKey: 'goog_production', iosKey: undefined }).error).toMatch(/missing/);
  });
  it('recognizes a successful empty CustomerInfo entitlement map', () => {
    const info = { entitlements: { active: {} } } as unknown as CustomerInfo;
    expect(activeEntitlements(info, 'premium')).toEqual([]);
    expect(activeEntitlements(info)).toEqual([]);
  });
  it('keeps enough non-sensitive purchase evidence to identify an unmapped dashboard product', () => {
    const info = {
      entitlements: { active: {}, all: { legacy_pro: {} } },
      activeSubscriptions: ['com.cubyfit.monthly'],
      allPurchasedProductIdentifiers: ['com.cubyfit.monthly'],
    } as unknown as CustomerInfo;
    expect(customerInfoEntitlementSnapshot(info, CUBYFIT_PRO_ENTITLEMENT_ID)).toEqual({
      expectedEntitlementActive: false,
      activeEntitlementIds: [],
      knownEntitlementIds: ['legacy_pro'],
      activeSubscriptionProductIds: ['com.cubyfit.monthly'],
      purchasedProductIds: ['com.cubyfit.monthly'],
    });
  });
  it('distinguishes cancellation from failures', () => {
    expect(isPurchaseCancelled({ userCancelled: true })).toBe(true);
    expect(isPurchaseCancelled(new Error('Network unavailable'))).toBe(false);
  });
});
