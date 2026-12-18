import type { CustomerInfo, PurchasesOffering, PurchasesPackage } from 'react-native-purchases';

/**
 * RevenueCat entitlement identifiers are public product configuration, not
 * credentials. Cubyfit uses the same entitlement in its Test Store and store
 * projects, so a missing optional Expo public variable must not turn every
 * verified Pro customer into Free.
 */
export const CUBYFIT_PRO_ENTITLEMENT_ID = 'cubyfit_pro';

export type EntitlementConfiguration = {
  id: typeof CUBYFIT_PRO_ENTITLEMENT_ID;
  source: 'default' | 'environment' | 'invalid';
  error: string | null;
};

/**
 * Keep a single entitlement name across Development and Production. An empty
 * environment value uses the established public identifier; a different value
 * fails closed instead of silently checking a second entitlement name.
 */
export function resolveCubyfitEntitlementId(value: string | undefined): EntitlementConfiguration {
  const configured = value?.trim();
  if (!configured) return { id: CUBYFIT_PRO_ENTITLEMENT_ID, source: 'default', error: null };
  if (configured === CUBYFIT_PRO_ENTITLEMENT_ID) return { id: CUBYFIT_PRO_ENTITLEMENT_ID, source: 'environment', error: null };
  return {
    id: CUBYFIT_PRO_ENTITLEMENT_ID,
    source: 'invalid',
    error: `RevenueCat entitlement configuration must be ${CUBYFIT_PRO_ENTITLEMENT_ID}.`,
  };
}

export type RevenueCatKeyConfiguration = {
  apiKey: string | undefined;
  error: string | null;
};

/** Internal preview builds use the Development EAS environment even with a release JS bundle. */
export function usesRevenueCatTestStore(debugBuild: boolean, internalBuild: boolean): boolean {
  return debugBuild || internalBuild;
}

/** Select and validate the public SDK key without ever exposing its value. */
export function resolveRevenueCatApiKey(input: {
  development: boolean;
  platform: 'android' | 'ios';
  testKey: string | undefined;
  /** A separate RevenueCat development-project iOS key for Apple sandbox tests. */
  developmentIosKey?: string | undefined;
  androidKey: string | undefined;
  iosKey: string | undefined;
}): RevenueCatKeyConfiguration {
  const developmentIosKey = input.developmentIosKey?.trim();
  const usesDevelopmentIosKey = input.development && input.platform === 'ios' && !!developmentIosKey;
  const apiKey = (input.development
    ? usesDevelopmentIosKey ? developmentIosKey : input.testKey
    : input.platform === 'android' ? input.androidKey : input.iosKey)?.trim();
  if (!apiKey) return { apiKey: undefined, error: input.development ? 'RevenueCat Test Store key is missing.' : 'RevenueCat production key is missing.' };
  if (usesDevelopmentIosKey && !apiKey.startsWith('appl_')) return { apiKey, error: 'RevenueCat development iOS key is invalid.' };
  if (input.development && !usesDevelopmentIosKey && !apiKey.startsWith('test_')) return { apiKey, error: 'Only a RevenueCat Test Store public key is allowed here.' };
  if (!input.development && apiKey.startsWith('test_')) return { apiKey, error: 'RevenueCat Test Store is disabled in release builds.' };
  // RevenueCat issues app-specific public keys. Validating the public prefix
  // prevents a cross-platform key from turning a StoreKit build into a
  // confusing, unresolved entitlement state.
  const expectedPrefix = input.platform === 'ios' ? 'appl_' : 'goog_';
  if (!input.development && !apiKey.startsWith(expectedPrefix)) {
    return { apiKey, error: `RevenueCat ${input.platform === 'ios' ? 'iOS' : 'Android'} public SDK key is invalid.` };
  }
  return { apiKey, error: null };
}

export function subscriptionPackages(offering: PurchasesOffering | null): { annual: PurchasesPackage | null; monthly: PurchasesPackage | null; weekly: PurchasesPackage | null } {
  return { annual: offering?.annual ?? null, monthly: offering?.monthly ?? null, weekly: offering?.weekly ?? null };
}

/** Pro is active only when the verified entitlement ID is active in CustomerInfo. */
export type PremiumDecision = 'unresolved' | 'verified-active' | 'verified-inactive' | 'verification-failed' | 'not-requested';

/** The SDK owns cache expiry and offline grace. Only its verified entitlement can authorize Pro. */
export function premiumDecision(info: CustomerInfo | null, entitlementId?: string): PremiumDecision {
  if (!info || !entitlementId) return 'unresolved';
  const verification = info.entitlements.verification;
  if (verification === 'FAILED') return 'verification-failed';
  if (verification !== 'VERIFIED' && verification !== 'VERIFIED_ON_DEVICE') return 'not-requested';
  const item = info.entitlements.active[entitlementId];
  return item?.isActive === true && (item.verification === 'VERIFIED' || item.verification === 'VERIFIED_ON_DEVICE')
    ? 'verified-active' : 'verified-inactive';
}

export function hasPremium(info: CustomerInfo | null, entitlementId?: string): boolean {
  return premiumDecision(info, entitlementId) === 'verified-active';
}

export function activeEntitlements(info: CustomerInfo | null, entitlementId?: string): string[] {
  if (!info) return [];
  const ids = Object.keys(info.entitlements.active);
  return entitlementId ? (hasPremium(info, entitlementId) ? [entitlementId] : []) : ids;
}

/**
 * Public, development-safe evidence for an entitlement investigation. Product
 * and entitlement identifiers describe dashboard configuration; this never
 * contains a customer identifier, receipt, purchase date, or SDK key.
 */
export function customerInfoEntitlementSnapshot(info: CustomerInfo | null, entitlementId: string) {
  return {
    expectedEntitlementActive: hasPremium(info, entitlementId),
    verification: info?.entitlements.verification ?? 'UNKNOWN',
    activeEntitlementIds: Object.keys(info?.entitlements.active ?? {}),
    knownEntitlementIds: Object.keys(info?.entitlements.all ?? {}),
    activeSubscriptionProductIds: info?.activeSubscriptions ?? [],
    purchasedProductIds: info?.allPurchasedProductIdentifiers ?? [],
  };
}

export function isPurchaseCancelled(error: unknown): boolean {
  return !!error && typeof error === 'object' && 'userCancelled' in error && error.userCancelled === true;
}

export function visibleCustomerInfo<T>(info: T | null, clerkUserId: string | null | undefined, revenueCatUserId: string | null): T | null {
  return clerkUserId && clerkUserId === revenueCatUserId ? info : null;
}
