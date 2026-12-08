import type { AdEligibility } from './interstitialManager';

export function adEligibility(subscription: {
  ready: boolean;
  loading: boolean;
  busy: boolean;
  isPremium: boolean;
  refreshFailed: boolean;
  decision: 'unresolved' | 'verified-active' | 'verified-inactive' | 'verification-failed' | 'not-requested';
}): AdEligibility {
  if (subscription.isPremium) return 'premium';
  // Offerings and customer entitlement lookups are independent RevenueCat
  // operations. A missing Play Store Offering must not invalidate successful
  // CustomerInfo; failed CustomerInfo leaves `ready` false in the provider.
  if (!subscription.ready || subscription.loading || subscription.busy || subscription.refreshFailed || subscription.decision !== 'verified-inactive') return 'unresolved';
  return 'free';
}
