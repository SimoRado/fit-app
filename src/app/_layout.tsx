import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Pressable, Text, View } from 'react-native';
import { ClerkProvider, useAuth } from '@clerk/expo';
import { tokenCache } from '@clerk/expo/token-cache';
import { ConvexProviderWithClerk } from 'convex/react-clerk';
import { ConvexHttpClient } from 'convex/browser';
import { ConvexReactClient, useConvexAuth, useMutation, useQuery } from 'convex/react';
import { Stack } from 'expo-router';
import Constants from 'expo-constants';
import * as Sentry from '@sentry/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppProvider, useApp } from '../state/app';
import { adoptAccountSyncGeneration, getLocalAccount, localSyncGeneration, removeLocalAccountData, setLocalAccount } from '../data/db';
import { setActiveLanguage } from '../core/i18n';
import { AppFonts } from '../ui/fonts';
import { MotionProvider, useFormScreenAnimation, useStackAnimation } from '../ui/motion';
import { SubscriptionProvider } from '../state/subscriptions';
import { motivationScreenOptions } from '../ui/screenOptions';
import { AdEligibilityBridge } from '../state/AdEligibilityBridge';
import { SyncProvider, useSync } from '../state/sync';
import { clearAccountReminders } from '../services/reminders';
import { useVoltTheme, VoltThemeProvider } from '../ui/VoltThemeProvider';
import { authDiagnostic } from '../core/runtime';
import { clerkGateState } from '../core/googleSession';
import { api } from '../../convex/_generated/api';
import { pendingDeletions, forgetDeletion, replaceDeletion } from '../data/pendingDeletion';
import { cleanCompletedDeletion, type DeletionCleanupStep } from '../data/deletionCleanup';
import { accountDeletionView, blockAccountForDeletion, unblockAccountAfterRejectedDeletion, useAccountDeletionBlocked } from '../data/deletionLifecycle';
import { DeletionProgress } from '../ui/DeletionProgress';
import { clearMonitoringUser, reportFailure } from '../core/monitoring';
import { accessDestination, offlineAccessDestination } from '../core/accessGate';
import { allowsClerkPublishableKey, usesExpectedConvexDeployment, validateCubyfitAuthConfiguration } from '../core/productionConfig';
import { dayKey } from '../core/date';
import { PRIVACY_VERSION, TERMS_VERSION } from '../../shared/legalVersions';
import { WidgetBridge } from '../widgets/WidgetBridge';
import { invalidateWidgetAccount, retryFailedWidgetCleanup } from '../widgets/publisher';
import { MonitoringRouterBridge } from '../ui/MonitoringRouterBridge';
import { HealthDataSyncChoice, LegalAgreementChoice } from '../ui/LegalAgreements';
import { Text as LocalizedText } from '../ui/LocalizedText';
import { AppDialogHost } from '../ui/AppDialog';

function RenderError({ retry }: { error: Error; retry: () => Promise<void> }) {
  const { palette } = useVoltTheme();
  return <View style={{ flex: 1, backgroundColor: palette.bg, justifyContent: 'center', padding: 24, gap: 16 }}>
    <Text style={{ color: palette.text, fontSize: 28, fontWeight: '700' }}>Something went wrong</Text>
    <Text style={{ color: palette.muted }}>Your data is still on this device. Please try this screen again.</Text>
    <Pressable accessibilityRole="button" onPress={() => { void retry(); }} style={{ alignSelf: 'flex-start', backgroundColor: palette.accent, padding: 16, borderRadius: 18 }}>
      <Text style={{ color: palette.accentText, fontWeight: '700' }}>Try again</Text>
    </Pressable>
  </View>;
}
export const ErrorBoundary = Sentry.wrapExpoRouterErrorBoundary(RenderError);

const convexUrl = process.env.EXPO_PUBLIC_CONVEX_URL;
const publishableKey = process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY;
// Internal development/preview binaries may intentionally use Clerk's test
// instance. A distributable production binary must fail closed instead of
// silently authenticating against that instance.
const internalBuild = Constants.expoConfig?.extra?.admob?.internalBuild === true;
const productionBuild = Constants.expoConfig?.extra?.admob?.productionBuild === true;
/**
 * Every configuration check runs before any Clerk session or Convex request exists. A failure
 * fails closed: no auth or data client is created and only a static error screen renders.
 * It is not thrown at module scope, because a root route that throws while loading makes Expo
 * Router report every route as "missing the required default export" and then crash reading
 * `ErrorBoundary` of an undefined module, hiding the real cause.
 */
function configurationError(): Error | null {
  try {
    if (!convexUrl || !publishableKey) throw new Error('Missing Clerk or Convex configuration');
    // A development Convex deployment with a production Clerk key (or the reverse) must never
    // look like a recoverable auth failure.
    validateCubyfitAuthConfiguration(convexUrl, publishableKey);
    if (!allowsClerkPublishableKey(publishableKey, __DEV__, internalBuild)) {
      throw new Error('Production builds require a live Clerk publishable key');
    }
    if (productionBuild && !usesExpectedConvexDeployment(convexUrl, 'production')) {
      throw new Error('Production builds must use the existing Cubyfit production Convex deployment');
    }
    if (internalBuild && !usesExpectedConvexDeployment(convexUrl, 'development')) {
      throw new Error('Cubyfit internal builds must use the development Convex deployment');
    }
    return null;
  } catch (cause) {
    return cause instanceof Error ? cause : new Error('Invalid Cubyfit configuration');
  }
}
const configError = configurationError();
if (configError) reportFailure('configuration', configError);
const convex = configError ? null : new ConvexReactClient(convexUrl!, { unsavedChangesWarning: false });
// The Clerk identity is deleted before the device can observe completion.
// This client sends no Clerk token and calls only the minimal completion query.
const deletionCompletionClient = configError ? null : new ConvexHttpClient(convexUrl!);

function Loading() { const { palette } = useVoltTheme(); return <View style={{ flex: 1, backgroundColor: palette.bg, justifyContent: 'center' }}><ActivityIndicator color={palette.accent}/></View>; }

function AccountDataAuthorization() {
  const { palette } = useVoltTheme();
  const { signOut } = useAuth();
  const authorize = useMutation(api.eligibility.authorizeHealthSync);
  const sync = useSync();
  const [checked, setChecked] = useState(false);
  const [legalChecked, setLegalChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  return <View style={{ flex: 1, backgroundColor: palette.bg, justifyContent: 'center', padding: 24, gap: 18 }}>
    <LocalizedText style={{ color: palette.text, fontSize: 24, fontWeight: '700' }}>Account data authorization</LocalizedText>
    <LocalizedText style={{ color: palette.muted }}>Your existing fitness data is saved with your account. Cubyfit will restore it to this device and keep it synchronized when connected.</LocalizedText>
    <LegalAgreementChoice checked={legalChecked} onChange={setLegalChecked}/>
    <HealthDataSyncChoice checked={checked} onChange={setChecked}/>
    <Pressable accessibilityRole="button" accessibilityState={{ disabled: !checked || !legalChecked || busy }} disabled={!checked || !legalChecked || busy} onPress={() => { setBusy(true); setError(false); void authorize({ authorized: true, agreed: true, termsVersion: TERMS_VERSION, privacyVersion: PRIVACY_VERSION }).then(() => sync.authorizationRestored()).catch(() => setError(true)).finally(() => setBusy(false)); }} style={{ backgroundColor: palette.accent, borderRadius: 16, padding: 14, opacity: checked && legalChecked ? 1 : 0.5 }}><LocalizedText style={{ color: palette.accentText, textAlign: 'center', fontWeight: '700' }}>{busy ? 'Saving…' : 'Continue'}</LocalizedText></Pressable>
    {error && <LocalizedText style={{ color: palette.muted }}>Authorization could not be saved. Please try again when connected.</LocalizedText>}
    <Pressable accessibilityRole="button" onPress={() => { void signOut(); }}><LocalizedText style={{ color: palette.muted, textAlign: 'center' }}>Sign out</LocalizedText></Pressable>
  </View>;
}

function LocalAccount({ userId, children }: { userId: string; children: React.ReactNode }) {
  const { palette } = useVoltTheme();
  const { isAuthenticated } = useConvexAuth();
  const resetTarget = __DEV__ && process.env.EXPO_PUBLIC_CUBYFIT_DEV_RESET_SUBJECT === userId;
  const remoteGeneration = useQuery(api.sync.accountResetGeneration, resetTarget && isAuthenticated ? { expectedSubject: userId } : 'skip');
  const authReady = !resetTarget || isAuthenticated;
  const [ready, setReady] = useState(false);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    setLocalAccount(userId); setReady(false); setError(false);
    authDiagnostic('local account preparation started', {}, 'NAVIGATION');
    void (async () => {
      await clearAccountReminders();
      if (resetTarget) {
        const localGeneration = await localSyncGeneration();
        if (!localGeneration) {
          if (!authReady || remoteGeneration === undefined) return;
          if (!remoteGeneration) throw Error('Development clean start marker is unavailable');
          await adoptAccountSyncGeneration(userId, remoteGeneration);
        } else if (remoteGeneration && remoteGeneration !== localGeneration) {
          await adoptAccountSyncGeneration(userId, remoteGeneration);
        }
      }
      if (active) { authDiagnostic('local account preparation complete', {}, 'NAVIGATION'); setReady(true); }
    })().catch(cause => { if (active) { reportFailure('account-preparation', cause); authDiagnostic('local account preparation failed', {}, 'NAVIGATION'); setError(true); } });
    return () => { active = false; setLocalAccount(null); };
  }, [userId, retry, authReady, resetTarget, remoteGeneration]);
  if (error) return <View style={{ flex: 1, backgroundColor: palette.bg, justifyContent: 'center', alignItems: 'center', gap: 20, padding: 24 }}><Text style={{ color: palette.text, textAlign: 'center' }}>Could not prepare this account. Check the connection and retry.</Text><Pressable accessibilityRole="button" onPress={() => setRetry(value => value + 1)}><Text style={{ color: palette.accent }}>Retry</Text></Pressable></View>;
  return ready ? <AppProvider key={userId}><SyncProvider><AdEligibilityBridge>{children}</AdEligibilityBridge></SyncProvider></AppProvider> : <Loading/>;
}

function AuthenticatedStack({ signedIn }: { signedIn: boolean }) {
  const { userId } = useAuth();
  const stackAnimation = useStackAnimation();
  const formAnimation = useFormScreenAnimation();
  const { palette } = useVoltTheme();
  const { ready, profile, legalAccepted, ageRejected } = useApp();
  const { isAuthenticated } = useConvexAuth();
  const sync = useSync();
  const remoteEligibility = useQuery(api.eligibility.current, isAuthenticated ? {} : 'skip');
  const remoteProfile = useQuery(api.sync.profileIdentity, isAuthenticated && userId && !profile ? { expectedSubject: userId } : 'skip');
  if (!ready) return <Loading/>;
  const eligibilityBlocked = Boolean(remoteEligibility && (remoteEligibility.rejected || (remoteEligibility.acceptedAt && !remoteEligibility.adult)));
  if (!eligibilityBlocked && !profile && !sync.baseline && remoteEligibility?.healthSyncAuthorizationState === 'withdrawn') return <AccountDataAuthorization/>;
  if (!eligibilityBlocked && !profile && !sync.baseline && remoteProfile?.profileId && remoteEligibility && !remoteEligibility.healthSyncAuthorized) return <AccountDataAuthorization/>;
  if (!eligibilityBlocked && !profile && !sync.baseline && remoteProfile && !remoteProfile.profileId && remoteEligibility) {
    // The authenticated server has confirmed there is no existing profile.
    // New onboarding can collect the required authorization before any upload.
  } else if (!eligibilityBlocked && !profile && !sync.baseline) return <View style={{ flex: 1, backgroundColor: palette.bg, justifyContent: 'center', padding: 24, gap: 14 }}>
    <ActivityIndicator color={palette.accent}/>
    <LocalizedText style={{ color: palette.text, fontSize: 20, fontWeight: '700' }}>{sync.phase === 'offline' || sync.phase === 'error' ? 'Connection needed to open your account' : 'Checking and restoring your account…'}</LocalizedText>
    <LocalizedText style={{ color: palette.muted }}>{sync.phase === 'offline' || sync.phase === 'error' ? 'Your data remains saved on this device. Cubyfit will continue automatically when the connection returns.' : 'Your data remains saved on this device while we check your account.'}</LocalizedText>
  </View>;
  const localDestination = offlineAccessDestination({ birthDate: profile?.birth_date, hasProfile: Boolean(profile), ageRejected, legalAccepted, today: dayKey() });
  if ((!isAuthenticated || remoteEligibility === undefined) && localDestination !== '/(tabs)') return <Loading/>;
  const baseDestination = isAuthenticated && remoteEligibility !== undefined
    ? accessDestination({ birthDate: profile?.birth_date, hasProfile: Boolean(profile), ageRejected, legalAccepted, serverRecorded: remoteEligibility.acceptedAt !== null, serverAdult: remoteEligibility.adult, serverTermsAccepted: remoteEligibility.termsVersion === TERMS_VERSION, serverRejected: remoteEligibility.rejected, today: dayKey() })
    : localDestination;
  const destination = baseDestination;
  const hold = destination === '/age-hold';
  const needsAgreement = destination === '/legal-agreements';
  const appAllowed = destination === '/(tabs)';
  return <>{appAllowed && userId && <WidgetBridge userId={userId}/>}<Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: palette.bg }, ...stackAnimation }}>
    <Stack.Protected guard={false}><Stack.Screen name="(auth)"/></Stack.Protected>
    <Stack.Protected guard={signedIn}><Stack.Screen name="index"/><Stack.Screen name="cloud-sync"/><Stack.Screen name="delete-account"/></Stack.Protected>
    <Stack.Protected guard={destination === '/onboarding'} redirectTo={destination}><Stack.Screen name="onboarding"/></Stack.Protected>
    <Stack.Protected guard={hold} redirectTo={destination}><Stack.Screen name="age-hold"/></Stack.Protected>
    <Stack.Protected guard={needsAgreement} redirectTo={destination}><Stack.Screen name="legal-agreements"/></Stack.Protected>
    <Stack.Protected guard={appAllowed} redirectTo={destination}>
      <Stack.Screen name="(tabs)"/>
      <Stack.Screen name="reauthorize-sync"/>
      <Stack.Screen name="habit-form" options={formAnimation}/><Stack.Screen name="habit-history"/><Stack.Screen name="workout-form" options={formAnimation}/>
      <Stack.Screen name="routine-form" options={formAnimation}/><Stack.Screen name="weight"/><Stack.Screen name="weight-form" options={formAnimation}/>
      <Stack.Screen name="measurement-form" options={formAnimation}/><Stack.Screen name="mission-form" options={formAnimation}/><Stack.Screen name="missions"/>
      <Stack.Screen name="motivation" options={motivationScreenOptions}/><Stack.Screen name="reminders"/><Stack.Screen name="account"/><Stack.Screen name="premium-test"/><Stack.Screen name="paywall" options={{ presentation: 'fullScreenModal', animation: 'slide_from_bottom' }}/><Stack.Screen name="admob-testing"/>
    </Stack.Protected>
  </Stack></>;
}

function AuthStack() {
  const stackAnimation = useStackAnimation();
  const { palette } = useVoltTheme();
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: palette.bg }, ...stackAnimation }}>
    <Stack.Protected guard><Stack.Screen name="(auth)"/></Stack.Protected>
    <Stack.Protected guard={false} redirectTo="/(auth)/welcome">
      <Stack.Screen name="index"/><Stack.Screen name="(tabs)"/><Stack.Screen name="onboarding"/><Stack.Screen name="age-hold"/><Stack.Screen name="legal-agreements"/>
      <Stack.Screen name="habit-form"/><Stack.Screen name="habit-history"/><Stack.Screen name="workout-form"/>
      <Stack.Screen name="routine-form"/><Stack.Screen name="weight"/><Stack.Screen name="weight-form"/>
      <Stack.Screen name="measurement-form"/><Stack.Screen name="mission-form"/><Stack.Screen name="missions"/>
      <Stack.Screen name="motivation" options={motivationScreenOptions}/><Stack.Screen name="reminders"/><Stack.Screen name="account"/><Stack.Screen name="premium-test"/><Stack.Screen name="paywall" options={{ presentation: 'fullScreenModal', animation: 'slide_from_bottom' }}/><Stack.Screen name="cloud-sync"/><Stack.Screen name="delete-account"/><Stack.Screen name="admob-testing"/>
    </Stack.Protected>
  </Stack>;
}

function Navigator() {
  const { isLoaded, isSignedIn, userId, signOut } = useAuth();
  const authState = useRef({ userId, isSignedIn });
  useEffect(() => { authState.current = { userId, isSignedIn }; }, [userId, isSignedIn]);
  const { isAuthenticated } = useConvexAuth();
  const blocked = useAccountDeletionBlocked(userId);
  const [pending, setPending] = useState<Awaited<ReturnType<typeof pendingDeletions>> | null>(null);
  const [cleanupError, setCleanupError] = useState<string | null>(null);
  const [pendingDismissed, setPendingDismissed] = useState(false);
  const cleanupBusy = useRef(false);
  const currentDeletion = useQuery(api.accountDeletion.current, isLoaded && isSignedIn && isAuthenticated && userId && pending !== null && !blocked ? {} : 'skip');
  useEffect(() => {
    if (blocked && userId) { void invalidateWidgetAccount(userId).catch(cause => reportFailure('deletion-widget', cause)); void clearAccountReminders().catch(cause => reportFailure('deletion-reminders', cause)); }
  }, [blocked, userId]);
  useEffect(() => {
    void pendingDeletions().then(setPending).catch(() => { setCleanupError('Could not read the saved deletion receipt. Restart the app and try again.'); setPending([]); });
  }, [blocked, userId]);
  useEffect(() => {
    if (!userId || !currentDeletion?.receipt) return;
    blockAccountForDeletion(userId);
    void replaceDeletion({ userId, receipt: currentDeletion.receipt, createdAt: Date.now() }).then(() => pendingDeletions()).then(setPending).catch(() => setCleanupError('Could not save the deletion receipt on this device.'));
  }, [userId, currentDeletion?.receipt]);
  useEffect(() => {
    if (pending === null) return;
    let active = true;
    const reconcile = async () => {
      if (cleanupBusy.current) return;
      cleanupBusy.current = true;
      let step: 'receipt' | 'completion' | DeletionCleanupStep = 'receipt';
      try {
        const saved = await pendingDeletions();
        for (const pending of saved) {
          if (!active) return;
          step = 'completion';
          const state = await deletionCompletionClient!.query(api.accountDeletion.completionStatus, { receipt: pending.receipt });
          if (!active) return;
          // Unknown is never success. Keep the local database and receipt until the server proves completion.
          if (state.status !== 'completed') continue;
          await cleanCompletedDeletion(pending.userId, {
            isActive: () => active,
            currentUser: () => authState.current.userId,
            isSignedIn: () => Boolean(authState.current.isSignedIn),
            invalidateWidget: async account => { step = 'reminders'; await invalidateWidgetAccount(account); },
            clearReminders: async account => { if (getLocalAccount() === account) await clearAccountReminders(undefined, account); },
            removeDatabase: async account => { step = 'sqlite'; await removeLocalAccountData(account); },
            signOut: async () => { step = 'signout'; await signOut(); },
            forgetReceipt: async account => { step = 'securestore'; await forgetDeletion(account); },
            onStep: next => { step = next; },
          });
          if (!active) return;
          if (authState.current.userId !== pending.userId) unblockAccountAfterRejectedDeletion(pending.userId);
          setPending(await pendingDeletions());
          setCleanupError(null);
        }
        if (saved.length) setCleanupError(null);
      } catch (cause) {
        reportFailure(`deletion-${step}`, cause);
        if (__DEV__) console.warn('Deletion cleanup retry', step, cause instanceof Error ? cause.name : typeof cause);
        setCleanupError(step === 'completion' ? 'Could not check deletion completion. This device will retry when connected.'
          : step === 'receipt' || step === 'securestore' ? 'Could not read or update the saved deletion receipt on this device. This device will retry.'
            : step === 'reminders' ? 'Cloud deletion is complete. This device could not cancel reminders yet and will retry.'
              : step === 'sqlite' ? 'Cloud deletion is complete. This device could not remove local account data yet and will retry.'
                : 'Cloud deletion and local data removal are complete. Sign-out needs another attempt.');
      }
      finally { cleanupBusy.current = false; }
    };
    void reconcile();
    const timer = setInterval(() => { void reconcile(); }, 20000);
    return () => { active = false; clearInterval(timer); };
  }, [userId, isSignedIn, signOut, pending]);
  useEffect(() => { authDiagnostic('Clerk auth state', { loaded: isLoaded, signedIn: Boolean(isSignedIn), hasUser: Boolean(userId) }, 'NAVIGATION'); }, [isLoaded, isSignedIn, userId]);
  // Keep the root appearance alive across Clerk transitions. The signed-in
  // AppProvider restores the account's persisted selection after local data is
  // ready; resetting here used to race that hydration and flash a different UI.
  useEffect(() => { if (isLoaded && !isSignedIn) { void invalidateWidgetAccount().catch(cause => reportFailure('signout-widget', cause)); clearMonitoringUser(); setLocalAccount(null); setActiveLanguage('en'); clearAccountReminders().catch(() => undefined); } }, [isLoaded, isSignedIn]);
  useEffect(() => {
    const listener = AppState.addEventListener('change', state => {
      if (state === 'active') void retryFailedWidgetCleanup().catch(cause => reportFailure('widget-cleanup-retry', cause));
    });
    return () => listener.remove();
  }, []);
  const gate = clerkGateState(isLoaded, isSignedIn, userId);
  useEffect(() => { authDiagnostic('protected route gate', { gate }, 'NAVIGATION'); }, [gate]);
  if (gate === 'loading') return <Loading/>;
  const signedIn = gate === 'signed-in';
  const visiblePending = pendingDismissed ? [] : pending;
  const view = accountDeletionView({ signedIn, userId, authenticated: isAuthenticated, pending: visiblePending, current: currentDeletion, blocked });
  if (view === 'loading') return <Loading/>;
  const currentPending = pending?.find(item => item.userId === userId);
  const accountReceipt = currentPending?.receipt ?? currentDeletion?.receipt ?? null;
  if (view === 'progress') return <DeletionProgress receipt={signedIn ? accountReceipt : pending?.[0]?.receipt ?? null} signedIn={signedIn} cleanupError={cleanupError} language={currentPending?.language ?? pending?.[0]?.language ?? 'en'} onContinue={() => setPendingDismissed(true)}/>;
  return signedIn && userId ? <LocalAccount key={userId} userId={userId}><AuthenticatedStack signedIn={signedIn}/></LocalAccount> : <AuthStack/>;
}

/** Fail-closed screen for an invalid build configuration: no Clerk, Convex or local data. */
function ConfigurationError({ error }: { error: Error }) {
  return <View style={{ flex: 1, backgroundColor: '#0B1446', justifyContent: 'center', padding: 24, gap: 12 }}>
    <Text accessibilityRole="header" style={{ color: '#FFFFFF', fontSize: 20, fontWeight: '700' }}>Cubyfit cannot start</Text>
    <Text style={{ color: '#C9E3FF', fontSize: 14, lineHeight: 20 }}>This build is not configured correctly, so sign-in is disabled to protect your account. Please install the latest version.</Text>
    {__DEV__ && <Text selectable style={{ color: '#FFFFFF', fontSize: 12, lineHeight: 18 }}>{error.message}</Text>}
  </View>;
}

export default function Root() {
  if (configError || !convex) return <ConfigurationError error={configError ?? new Error('Invalid Cubyfit configuration')}/>;
  return <SafeAreaProvider><MonitoringRouterBridge/><VoltThemeProvider><AppFonts><MotionProvider><ClerkProvider publishableKey={publishableKey!} tokenCache={tokenCache}>
    <ConvexProviderWithClerk client={convex} useAuth={useAuth}><SubscriptionProvider><Navigator/><AppDialogHost/></SubscriptionProvider></ConvexProviderWithClerk>
  </ClerkProvider></MotionProvider></AppFonts></VoltThemeProvider></SafeAreaProvider>;
}
