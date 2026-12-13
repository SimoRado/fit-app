import React, { useState } from 'react';
import { Linking, Platform, TextInput, View } from 'react-native';
import { showAppDialog } from '../ui/appDialogState';
import { Ionicons } from '@expo/vector-icons';
import { useAuth, useSession } from '@clerk/expo';
import * as Crypto from 'expo-crypto';
import * as AppleAuthentication from 'expo-apple-authentication';
import { useAction } from 'convex/react';
import { router } from 'expo-router';
import { api } from '../../convex/_generated/api';
import { forgetDeletion, pendingDeletions, rememberDeletion, replaceDeletion } from '../data/pendingDeletion';
import { blockAccountForDeletion, unblockAccountAfterRejectedDeletion } from '../data/deletionLifecycle';
import { deletionFailure } from '../core/accountDeletionErrors';
import { localize } from '../core/i18n';
import { useApp } from '../state/app';
import { useSubscription } from '../state/subscriptions';
import { purchaseFlight } from '../services/purchaseFlight';
import { Button, Card, Field, message, Page, styles } from '../ui/components';
import { Text } from '../ui/LocalizedText';
import { colors, fonts } from '../ui/theme';

/** What the person must type. The server keeps its own fixed confirmation token. */
const DELETE_PHRASE = 'DELETE-ACCOUNT';
const SERVER_CONFIRMATION = 'DELETE';

export default function DeleteAccount() {
  const { userId, getToken } = useAuth();
  const { session } = useSession();
  const { language } = useApp();
  const subscription = useSubscription();
  const prepare = useAction(api.accountDeletionActions.prepare);
  const prepareAppleReverification = useAction(api.accountDeletionActions.prepareAppleReverification);
  const submitAppleAuthorization = useAction(api.accountDeletionActions.submitAppleAuthorization);
  const manualAppleFallbackAction = useAction(api.accountDeletionActions.useManualAppleRevocationFallback);
  const [confirmation, setConfirmation] = useState('');
  const [code, setCode] = useState('');
  const [verificationReady, setVerificationReady] = useState(false);
  const [verified, setVerified] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  type AppleChallenge = { challengeId: string; nonce: string; expiresAt: number };
  const tr = (value: string) => localize(value, language);
  async function sendCode() {
    if (!session) throw Error('Sign in again before deleting your account.');
    setBusy(true); setNotice('');
    try {
      const verification = await session.startVerification({ level: 'first_factor' });
      const factor = verification.supportedFirstFactors?.find(item => item.strategy === 'email_code');
      if (!factor || factor.strategy !== 'email_code') throw Error('Email code verification is unavailable for this account.');
      await session.prepareFirstFactorVerification({ strategy: 'email_code', emailAddressId: factor.emailAddressId });
      setVerificationReady(true);
      setNotice('A verification code was sent to your account email.');
    } catch (error) { message(error); }
    finally { setBusy(false); }
  }
  async function verifyCode() {
    if (!session || !code.trim()) return;
    setBusy(true);
    try {
      const result = await session.attemptFirstFactorVerification({ strategy: 'email_code', code: code.trim() });
      if (result.status !== 'complete') throw Error('Verification is not complete.');
      setVerified(true); setNotice('Identity verified. You can submit the deletion request.');
    } catch (error) { message(error); }
    finally { setBusy(false); }
  }
  async function startDeletion(job: { receipt: string }) {
    if (!userId) return;
    const prior = (await pendingDeletions()).find(item => item.userId === userId);
    await replaceDeletion({ userId, receipt: job.receipt, createdAt: prior?.createdAt ?? Date.now(), language });
    // The backend has now created the deletion job, so normal local sync must stop.
    blockAccountForDeletion(userId);
  }
  async function getOrCreateReceipt() {
    if (!userId) throw Error('Sign in again before deleting your account.');
    const prior = (await pendingDeletions()).find(item => item.userId === userId);
    const receipt = prior?.receipt ?? Crypto.randomUUID() + Crypto.randomUUID();
    const saved = await rememberDeletion({ userId, receipt, createdAt: prior?.createdAt ?? Date.now(), language });
    return saved.receipt;
  }
  async function manualAppleFallback(receipt: string) {
    if (!userId) return;
    setBusy(true);
    try {
      const sessionToken = await getToken({ skipCache: true });
      if (!sessionToken) throw Error('Sign in again before deleting your account.');
      const job = await manualAppleFallbackAction({ confirmation: SERVER_CONFIRMATION, sessionToken, receipt });
      await startDeletion(job);
      setNotice('Your Cubyfit account deletion has started. Apple authorization was not revoked automatically. In iPhone Settings, open your name, then Sign in with Apple, choose Cubyfit, and tap Stop Using Apple ID.');
    } catch (error) { setNotice(deletionFailure(error).message); message(error); }
    finally { setBusy(false); }
  }
  function offerManualFallback(receipt: string, detail: string) {
    setNotice(detail);
    showAppDialog({ title: tr('Apple authorization could not be revoked automatically'), message: tr('You can still delete your Cubyfit account. After deletion, manually remove Cubyfit in iPhone Settings: your name, Sign in with Apple, Cubyfit, Stop Using Apple ID.'), variant: 'destructive', dismissible: false, actions: [
      { label: tr('Cancel'), tone: 'secondary' },
      { label: tr('Delete and show manual Apple steps'), tone: 'destructive', onPress: () => manualAppleFallback(receipt) },
    ] });
  }
  async function authorizeApple(challenge: AppleChallenge, receipt: string, allowManualFallback: boolean) {
    if (Platform.OS !== 'ios' || !(await AppleAuthentication.isAvailableAsync())) {
      if (allowManualFallback) offerManualFallback(receipt, 'Apple authorization is unavailable on this device. You can still delete your account and revoke Apple authorization manually.');
      else { if (userId) await forgetDeletion(userId); setNotice('Apple verification is unavailable on this device. Your account was not deleted. Use email verification or try again on a supported iPhone.'); }
      return;
    }
    setBusy(true); setNotice('Confirming Apple authorization before deletion…');
    try {
      // SDK 58 passes this exact pre-hashed value to ASAuthorization; do not hash it again.
      const credential = await AppleAuthentication.signInAsync({ nonce: challenge.nonce, state: challenge.challengeId, requestedScopes: [] });
      if (credential.state !== challenge.challengeId || !credential.authorizationCode || !credential.identityToken) throw Error('Apple authorization did not return the required credentials.');
      const job = await submitAppleAuthorization({ challengeId: challenge.challengeId as never, receipt, authorizationCode: credential.authorizationCode, identityToken: credential.identityToken });
      await startDeletion(job); setNotice('Apple authorization was revoked. Your Cubyfit account deletion has started.');
    } catch (error) {
      const code = (error as { code?: string }).code;
      if (code === 'ERR_REQUEST_CANCELED' && userId) { await forgetDeletion(userId).catch(() => undefined); unblockAccountAfterRejectedDeletion(userId); }
      if (!allowManualFallback) {
        setNotice(code === 'ERR_REQUEST_CANCELED' ? 'Apple verification was cancelled. Your account was not deleted.' : 'Apple verification could not be completed. Your account was not deleted. Try again or use email verification.');
      } else if (code === 'ERR_REQUEST_CANCELED') offerManualFallback(receipt, 'Apple authorization was cancelled. Automatic revocation did not occur.');
      else offerManualFallback(receipt, 'Apple authorization could not be completed. Automatic revocation did not occur.');
    } finally { setBusy(false); }
  }
  async function verifyWithApple() {
    if (!userId || confirmation !== DELETE_PHRASE) return;
    setBusy(true); setNotice('Preparing secure Apple verification…');
    try {
      const sessionToken = await getToken({ skipCache: true });
      if (!sessionToken) throw Error('Sign in again before deleting your account.');
      const requestReceipt = await getOrCreateReceipt();
      const challenge = await prepareAppleReverification({ confirmation: SERVER_CONFIRMATION, sessionToken, receipt: requestReceipt });
      await authorizeApple(challenge, requestReceipt, false);
    } catch (error) {
      const failure = deletionFailure(error);
      if (!failure.jobMayExist && userId) { await forgetDeletion(userId).catch(() => undefined); unblockAccountAfterRejectedDeletion(userId); }
      setNotice(failure.reverify ? 'Apple verification could not be prepared. Your account was not deleted. Sign in again and retry.' : failure.message);
    } finally { setBusy(false); }
  }
  async function submit() {
    if (!userId || !verified || confirmation !== DELETE_PHRASE) return;
    if (purchaseFlight.busy) { setNotice('Wait for the current purchase or restore to finish before deleting your account.'); return; }
    setBusy(true);
    try {
      const sessionToken = await getToken({ skipCache: true });
      if (!sessionToken) throw Error('Sign in again before deleting your account.');
      const requestReceipt = await getOrCreateReceipt();
      if (purchaseFlight.busy) { setNotice('Wait for the current purchase or restore to finish before deleting your account.'); return; }
      // The SecureStore receipt is durable before the server can accept deletion. A lost action
      // response therefore still leaves the device with the completion capability it needs.
      const result = await prepare({ confirmation: SERVER_CONFIRMATION, sessionToken, receipt: requestReceipt });
      if (result.kind === 'ready') await startDeletion(result);
      else { const challenge = { challengeId: result.challengeId, nonce: result.nonce, expiresAt: result.expiresAt }; await authorizeApple(challenge, requestReceipt, true); }
    } catch (error) {
      const failure = deletionFailure(error);
      // A receipt is stored only after a backend deletion job exists.
      if (!failure.jobMayExist) { await forgetDeletion(userId).catch(() => undefined); unblockAccountAfterRejectedDeletion(userId); }
      if (failure.reverify) { setVerified(false); setVerificationReady(false); setCode(''); }
      setNotice(failure.message);
      showAppDialog({ title: failure.title, message: failure.message, variant: 'error' });
    }
    finally { setBusy(false); }
  }
  const phraseOk = confirmation === DELETE_PHRASE;
  const managementURL = subscription.info?.managementURL;
  return <Page title="Delete Account">
    <View style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start', padding: 16, borderRadius: 22, backgroundColor: colors.light ? '#FDECEA' : 'rgba(255,138,138,0.12)', borderWidth: 1, borderColor: colors.danger }}>
      <Ionicons name="warning-outline" size={22} color={colors.danger}/>
      <Text style={{ flex: 1, color: colors.danger, fontFamily: fonts.bold, fontSize: 13.5, lineHeight: 19 }}>Permanently delete your account? This action cannot be undone.</Text>
    </View>
    <Card><Text style={styles.text}>Deleting your account permanently removes your Cubyfit profile and account-associated personal data from our active systems, including saved habits and historical progress, workouts and routines, nutrition logs and saved foods, weight and body measurements, goals, preferences, and account-linked fitness statistics. We do not keep identifiable fitness statistics solely for our own analytics after deletion.</Text>
      <Text style={styles.muted}>Cleanup runs after you confirm and may take time. Data for this account on this device is removed when the process completes. Offline devices cannot be erased remotely and may retain a copy that requires local removal, especially if they reconnect after deletion tracking expires. Separately saved guest data is not part of this account.</Text>
      <Text style={styles.muted}>A limited deletion-status record is kept temporarily to finish device cleanup. Diagnostic and advertising records held by third parties, app-store billing records, and backups may remain under their retention rules or legal obligations.</Text>
      <Text style={styles.muted}>Deleting your account does not cancel an App Store or Google Play subscription. Cancel any active subscription through your store.</Text>
      {!!managementURL && <Button title="Manage subscription" kind="ghost" onPress={() => { if (managementURL.startsWith('https://')) void Linking.openURL(managementURL).catch(message); }}/>}
    </Card>
    <Card>
      <Text style={styles.label}>1 · Type the confirmation phrase</Text>
      <Text style={styles.muted}>{`To continue, type ${DELETE_PHRASE} exactly as shown, in capital letters.`}</Text>
      <TextInput accessibilityLabel={`Type ${DELETE_PHRASE} to confirm`} value={confirmation} onChangeText={setConfirmation} autoCapitalize="characters" autoCorrect={false} autoComplete="off" spellCheck={false} placeholder={DELETE_PHRASE} placeholderTextColor={colors.line3}
        style={{ minHeight: 52, paddingHorizontal: 14, borderRadius: 16, borderWidth: 1.5, borderColor: phraseOk ? colors.danger : colors.borderStrong, color: colors.text, backgroundColor: colors.c8, fontFamily: fonts.bold, fontSize: 16, letterSpacing: 1 }}/>
      {confirmation.length > 0 && !phraseOk && <Text style={[styles.muted, { color: colors.danger }]}>{`The phrase must match ${DELETE_PHRASE} exactly.`}</Text>}
      <Text style={[styles.label, { marginTop: 8 }]}>2 · Confirm it is you</Text>
      {!verified && <Button title={busy ? 'Please wait…' : verificationReady ? 'Send a new code' : 'Send verification code'} disabled={busy || !phraseOk} onPress={sendCode}/>}
      {verificationReady && !verified && <><Field label="Email verification code" value={code} onChangeText={setCode} keyboardType="numeric"/><Button title="Verify code" disabled={busy || !code.trim()} onPress={verifyCode}/></>}
      {!verified && Platform.OS === 'ios' && <><Text style={[styles.muted, { marginTop: 6 }]}>If you use Sign in with Apple and the email code does not arrive, verify with Apple instead.</Text><Button title="Verify with Apple" kind="ghost" disabled={busy || !phraseOk} onPress={verifyWithApple}/></>}
      {verified && <Text style={styles.muted}>Identity verified.</Text>}
      <Text style={[styles.label, { marginTop: 8 }]}>3 · Delete</Text>
      <Button title="Permanently delete account" kind="danger" disabled={busy || subscription.busy || !verified || !phraseOk} onPress={submit}/>
    </Card>
    {!!notice && <Text style={styles.muted}>{notice}</Text>}
    <View><Button title="Keep my account" kind="ghost" onPress={() => router.back()}/></View>
  </Page>;
}
