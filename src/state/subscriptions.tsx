import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useAuth } from '@clerk/expo';
import { AppState, Platform } from 'react-native';
import Constants from 'expo-constants';
import Purchases, { type CustomerInfo, type PurchasesOffering, type PurchasesPackage } from 'react-native-purchases';
import { reportFailure } from '../core/monitoring';
import { activeEntitlements, customerInfoEntitlementSnapshot, hasPremium, isPurchaseCancelled, premiumDecision, resolveCubyfitEntitlementId, resolveRevenueCatApiKey, subscriptionPackages, usesRevenueCatTestStore, visibleCustomerInfo, type PremiumDecision } from '../services/subscriptionLogic';
import { runtimeSignals } from '../core/runtime';
import { purchaseErrorMessage } from '../services/paywallLogic';
import { isAccountDeletionBlocked, useAccountDeletionBlocked } from '../data/deletionLifecycle';
import { purchaseFlight } from '../services/purchaseFlight';

const revenueCatKey = resolveRevenueCatApiKey({
  development: usesRevenueCatTestStore(__DEV__, Constants.expoConfig?.extra?.admob?.internalBuild === true),
  platform: Platform.OS === 'android' ? 'android' : 'ios',
  testKey: process.env.EXPO_PUBLIC_REVENUECAT_TEST_KEY,
  developmentIosKey: process.env.EXPO_PUBLIC_REVENUECAT_IOS_DEVELOPMENT_API_KEY,
  androidKey: process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY,
  iosKey: process.env.EXPO_PUBLIC_REVENUECAT_IOS_API_KEY,
});
const apiKey = revenueCatKey.apiKey;
const entitlement = resolveCubyfitEntitlementId(process.env.EXPO_PUBLIC_REVENUECAT_ENTITLEMENT_ID);
const entitlementId = entitlement.id;
const preview = runtimeSignals().kind === 'expo-go';
let configured = false;
let loggingConfigured = false;
let identityQueue: Promise<void> = Promise.resolve();
let purchaseSequence = 0;

function sdkEnvironment() {
  if (apiKey?.startsWith('test_')) return 'test-store';
  return Platform.OS === 'ios' ? 'ios-store' : 'android-store';
}

/** Development-only, deliberately excluding App User IDs, keys, receipts and billing data. */
function subscriptionDiagnostic(event: string, info: CustomerInfo | null, extra: Record<string, boolean | string | number> = {}) {
  if (!__DEV__) return;
  console.info('[Cubyfit RevenueCat]', event, {
    sdkEnvironment: sdkEnvironment(),
    entitlementConfigured: entitlement.source !== 'default',
    entitlementConfigurationValid: !entitlement.error,
    ...customerInfoEntitlementSnapshot(info, entitlementId),
    ...extra,
  });
}
function alignIdentity(userId: string) {
  const next = identityQueue.catch(() => undefined).then(async () => {
    // Take the same lock as a purchase, including after waiting for a previous
    // operation. A new tap cannot slip between the wait and the identity change.
    let release: (() => void) | null = null;
    while (!release) { await purchaseFlight.waitForIdle(); release = purchaseFlight.acquire(); }
    try {
      if (isAccountDeletionBlocked(userId)) return;
      if (!loggingConfigured) {
        loggingConfigured = true;
        await Purchases.setLogLevel(__DEV__ ? Purchases.LOG_LEVEL.DEBUG : Purchases.LOG_LEVEL.WARN)
          .catch(cause => reportFailure('subscriptions-log-level', cause));
      }
      if (!configured) { Purchases.configure({ apiKey: apiKey!, appUserID: userId, entitlementVerificationMode: Purchases.ENTITLEMENT_VERIFICATION_MODE.INFORMATIONAL }); configured = true; }
      else if (await Purchases.getAppUserID() !== userId && !isAccountDeletionBlocked(userId)) await Purchases.logIn(userId);
    } finally { release(); }
  });
  identityQueue = next;
  return next;
}

type State = {
  ready: boolean; loading: boolean; busy: boolean; error: string | null;
  offering: PurchasesOffering | null; info: CustomerInfo | null;
  activeIds: string[]; isPremium: boolean; decision: PremiumDecision; refreshFailed: boolean; entitlementId?: string;
  refresh: () => Promise<void>;
  /** `premium` is read from the CustomerInfo returned after the purchase, never from the button press. */
  purchase: (item: PurchasesPackage) => Promise<{ outcome: 'success' | 'cancelled'; premium: boolean }>;
  restore: () => Promise<{ premium: boolean }>;
};
const Context = createContext<State | null>(null);
function errorText(error: unknown) { return purchaseErrorMessage(error); }

export function SubscriptionProvider({ children }: { children: React.ReactNode }) {
  const { isLoaded, userId } = useAuth();
  const deleting = useAccountDeletionBlocked(userId);
  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [retry, setRetry] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [refreshFailed, setRefreshFailed] = useState(false);
  const [offering, setOffering] = useState<PurchasesOffering | null>(null);
  const [info, setInfo] = useState<CustomerInfo | null>(null);
  const [identifiedUser, setIdentifiedUser] = useState<string | null>(null);
  const currentUser = useRef<string | null>(null);
  const generation = useRef(0);
  const customerInfoSequence = useRef(0);
  const busyRef = useRef(false);

  const assertIdentity = useCallback(async () => {
    if (!ready || !userId || currentUser.current !== userId || await Purchases.getAppUserID() !== userId) throw Object.assign(new Error('Subscription account is still changing.'), { code: '40' });
  }, [ready, userId]);

  const refresh = useCallback(async () => {
    if (!ready) { setRetry(value => value + 1); return; }
    await assertIdentity(); setLoading(true); setError(null);
    const requestSequence = ++customerInfoSequence.current;
    try {
      const nextInfo = await Purchases.getCustomerInfo();
      await assertIdentity();
      if (requestSequence !== customerInfoSequence.current) return;
      setInfo(nextInfo);
      setRefreshFailed(false);
      subscriptionDiagnostic('customer-info-refreshed', nextInfo, { foreground: AppState.currentState === 'active' });
      try {
        const offers = await Purchases.getOfferings();
        await assertIdentity();
        setOffering(offers.current);
        setError(null);
      } catch (cause) {
        setOffering(null);
        setError(errorText(cause));
        reportFailure('subscriptions-offerings', cause);
      }
    } catch (cause) { if (currentUser.current === userId) { setRefreshFailed(true); setError(errorText(cause)); } throw cause; }
    finally { if (currentUser.current === userId) setLoading(false); }
  }, [assertIdentity, ready, userId]);

  useEffect(() => {
    const seq = ++generation.current;
    setReady(false); setInfo(null); setOffering(null); setError(null); setRefreshFailed(false); setIdentifiedUser(null);
    if (!isLoaded || !userId || deleting) { currentUser.current = null; return; }
    if (entitlement.error) { setError(errorText({ code: '23' })); return; }
    if (revenueCatKey.error) { setError(errorText({ code: '23' })); return; }
    if (preview) { setError('Purchases require a development build. Expo Go only previews this screen.'); return; }
    let listener: ((info: CustomerInfo) => void) | null = null;
    const start = async () => {
      setLoading(true);
      try {
        await alignIdentity(userId);
        if (seq !== generation.current) return;
        if (await Purchases.getAppUserID() !== userId) throw Error('Subscription account is still changing. Please retry.');
        currentUser.current = userId;
        listener = next => {
          if (busyRef.current) return;
          const listenerSequence = ++customerInfoSequence.current;
          void Purchases.getAppUserID().then(id => {
          if (!busyRef.current && listenerSequence === customerInfoSequence.current && id === userId && seq === generation.current && currentUser.current === userId) {
            setInfo(next);
            setRefreshFailed(false);
            subscriptionDiagnostic('customer-info-listener', next, { identityAligned: true });
          }
        }).catch(() => undefined); };
        Purchases.addCustomerInfoUpdateListener(listener);
        // CustomerInfo is the entitlement source of truth. Offerings are only
        // needed to sell plans and may be absent (for example, before Play
        // products are attached in RevenueCat). Do not let that failure make
        // a successfully identified customer's entitlement unresolved.
        const initialInfoSequence = ++customerInfoSequence.current;
        const nextInfo = await Purchases.getCustomerInfo();
        if (seq !== generation.current) return;
        if (await Purchases.getAppUserID() !== userId) throw Error('Subscription account is still changing. Please retry.');
        if (initialInfoSequence === customerInfoSequence.current) { setInfo(nextInfo); setRefreshFailed(false); }
        setIdentifiedUser(userId); setReady(true);
        subscriptionDiagnostic('customer-info-initialized', nextInfo, { identityAligned: true });
        try {
          const offers = await Purchases.getOfferings();
          if (seq !== generation.current) return;
          setOffering(offers.current);
        } catch (cause) {
          if (seq !== generation.current) return;
          setOffering(null);
          setError(errorText(cause));
          reportFailure('subscriptions-offerings', cause);
        }
      } catch (cause) { if (seq === generation.current) { reportFailure('subscriptions-initialization', cause); setError(errorText(cause)); } }
      finally { if (seq === generation.current) setLoading(false); }
    };
    void start();
    return () => { generation.current = seq + 1; currentUser.current = null; if (listener) Purchases.removeCustomerInfoUpdateListener(listener); };
  }, [isLoaded, userId, retry, deleting]);

  // RevenueCat caches CustomerInfo, but it only checks for fresher data when
  // asked. Refresh on a foreground return so expiry, restores and dashboard
  // changes reach every premium consumer without an app restart.
  useEffect(() => {
    if (!ready || !userId || currentUser.current !== userId) return;
    const listener = AppState.addEventListener('change', state => {
      if (state === 'active') void refresh().catch(() => undefined);
    });
    return () => listener.remove();
  }, [ready, userId, refresh]);
  // RevenueCat serves cached CustomerInfo and performs its own five-minute network refresh.
  // A foreground session still asks periodically so revocations reach an open premium screen.
  useEffect(() => {
    if (!ready || !userId) return;
    const timer = setInterval(() => {
      if (AppState.currentState === 'active' && !busyRef.current)
        void refresh().catch(() => undefined);
    }, 5 * 60_000);
    return () => clearInterval(timer);
  }, [ready, userId, refresh]);
  async function purchase(item: PurchasesPackage): Promise<{ outcome: 'success' | 'cancelled'; premium: boolean }> {
    const release = purchaseFlight.acquire();
    if (!release) throw Object.assign(new Error('Another purchase operation is running.'), { code: '15' });
    busyRef.current = true; setBusy(true); setError(null);
    const operation = `purchase-${++purchaseSequence}`;
    const previousPremium = hasPremium(info, entitlementId);
    let nativeStarted = false;
    let resultReceived = false;
    try {
      await assertIdentity();
      if (previousPremium) throw Object.assign(new Error('Pro is already active.'), { code: '6' });
      if (!Object.values(subscriptionPackages(offering)).some(candidate => candidate === item)) throw Error('This plan is no longer available. Refresh plans.');
      subscriptionDiagnostic('purchase-started', info, { operation, packageIdentifier: item.identifier, productIdentifier: item.product.identifier, previousPremium });
      nativeStarted = true;
      const result = await Purchases.purchasePackage(item);
      resultReceived = true;
      await assertIdentity();
      // The purchase callback is diagnostic only. A same-account verified refresh decides access.
      subscriptionDiagnostic('purchase-completed', result.customerInfo, { operation, purchaseResultReceived: true, packageIdentifier: item.identifier, productIdentifier: result.productIdentifier, identityAligned: true, previousPremium, newPremium: hasPremium(result.customerInfo, entitlementId) });
      // iOS may still have older cached CustomerInfo when a listener/foreground refresh
      // races the Test Store update. Invalidate once and fetch for this identified account.
      await Purchases.invalidateCustomerInfoCache();
      await assertIdentity();
      subscriptionDiagnostic('purchase-cache-invalidated', result.customerInfo, { operation, identityAligned: true });
      const updated = await Purchases.getCustomerInfo();
      await assertIdentity(); customerInfoSequence.current++; setInfo(updated);
      setRefreshFailed(false);
      subscriptionDiagnostic('purchase-refreshed', updated, { operation, purchaseResultReceived: true, identityAligned: true, previousPremium, newPremium: hasPremium(updated, entitlementId) });
      return { outcome: 'success', premium: hasPremium(updated, entitlementId) };
    } catch (cause) {
      if (isPurchaseCancelled(cause)) { subscriptionDiagnostic('purchase-cancelled', info, { operation, previousPremium }); return { outcome: 'cancelled', premium: hasPremium(info, entitlementId) }; }
      // A native transaction may have succeeded even if its response was lost.
      // Only reconcile CustomerInfo; never retry the monetary operation here.
      if (nativeStarted && currentUser.current === userId && ready) {
        try {
          await assertIdentity();
          await Purchases.invalidateCustomerInfoCache();
          const reconciled = await Purchases.getCustomerInfo();
          await assertIdentity();
          customerInfoSequence.current++; setInfo(reconciled); setRefreshFailed(false);
          if (hasPremium(reconciled, entitlementId)) {
            subscriptionDiagnostic('purchase-reconciled', reconciled, { operation });
            return { outcome: 'success', premium: true };
          }
        } catch { /* Keep the original outcome uncertain; foreground/restore can reconcile later. */ }
      }
      subscriptionDiagnostic('purchase-failed', info, { operation, previousPremium, errorKind: cause instanceof Error ? cause.name : 'unknown' });
      const code = cause && typeof cause === 'object' && 'code' in cause ? String(cause.code) : '';
      const uncertain = resultReceived || (nativeStarted && ['0', '10', '12', '16', '29', '32', '35'].includes(code));
      const finalCause = uncertain ? Object.assign(new Error('Purchase outcome requires reconciliation.'), { code: 'purchase-uncertain' }) : cause;
      setError(errorText(finalCause)); throw finalCause;
    }
    finally { busyRef.current = false; setBusy(false); release(); }
  }
  async function restore(): Promise<{ premium: boolean }> {
    const release = purchaseFlight.acquire();
    if (!release) throw Object.assign(new Error('Another purchase operation is running.'), { code: '15' });
    busyRef.current = true; setBusy(true); setError(null);
    try {
      await assertIdentity();
      const restored = await Purchases.restorePurchases();
      await assertIdentity();
      subscriptionDiagnostic('restore-customer-info', restored, { restoreResultReceived: true });
      await Purchases.invalidateCustomerInfoCache();
      await assertIdentity();
      const updated = await Purchases.getCustomerInfo();
      await assertIdentity(); customerInfoSequence.current++; setInfo(updated); setRefreshFailed(false);
      return { premium: hasPremium(updated, entitlementId) };
    }
    catch (cause) { setError(errorText(cause)); throw cause; }
    finally { busyRef.current = false; setBusy(false); release(); }
  }
  const safeInfo = visibleCustomerInfo(info, userId, identifiedUser);
  const safeReady = ready && !!safeInfo;
  const activeIds = activeEntitlements(safeInfo, entitlementId);
  const value: State = { ready: safeReady, loading, busy, error, refreshFailed, offering: safeReady ? offering : null, info: safeInfo, activeIds, isPremium: safeReady && hasPremium(safeInfo, entitlementId), decision: safeReady ? premiumDecision(safeInfo, entitlementId) : 'unresolved', entitlementId, refresh, purchase, restore };
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
export function useSubscription() { const value = useContext(Context); if (!value) throw Error('SubscriptionProvider is missing'); return value; }
