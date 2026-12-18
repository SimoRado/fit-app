import React, { useSyncExternalStore } from 'react';
import { Link, router } from 'expo-router';
import { Button, Card, Page, message, styles } from '../ui/components';
import { Text } from '../ui/LocalizedText';
import { useSync } from '../state/sync';
import { interstitialManager } from '../services/adMob';
import { privacyOptionsAvailable } from '../services/interstitialManager';
import { showAppDialog } from '../ui/appDialogState';

export default function DataPrivacy() {
  const sync = useSync();
  const ads = useSyncExternalStore(interstitialManager.subscribe, interstitialManager.getSnapshot, interstitialManager.getSnapshot);
  const status = sync.phase === 'synced' && sync.baseline && sync.pending === 0 && sync.conflicts === 0 && sync.failureCount === 0 ? 'Up to date'
    : sync.phase === 'syncing' ? 'Syncing…'
    : sync.phase === 'offline' ? 'Offline — changes saved on this device'
    : sync.phase === 'held' ? __DEV__ ? 'Account synchronization paused for recovery' : 'Sync temporarily unavailable'
    : sync.phase === 'conflict' ? 'Some changes need review'
    : sync.phase === 'error' ? 'Sync temporarily unavailable'
    : !sync.baseline ? 'Restoring your account…' : 'Changes saved on this device';
  const withdrawalDescription = sync.withdrawalStatus === 'pending'
    ? 'This device has stopped synchronization. The request is saved here but is not yet confirmed for your account. Until it is confirmed, another signed-in device may continue synchronizing. When connectivity returns, Cubyfit sends this request before any queued fitness operations. Your local records and pending edits remain saved.'
    : sync.withdrawalStatus === 'withdrawn'
      ? `Synchronization authorization is withdrawn for this account${sync.withdrawalAt ? ` (confirmed ${new Date(sync.withdrawalAt).toLocaleString()})` : ''}. Signed-in devices stop uploading and downloading. Local records and pending edits remain on each device.`
      : sync.withdrawalStatus === 'failed'
        ? 'This device paused synchronization for this session, but it could not save the withdrawal request. Account-wide withdrawal is not confirmed. Retry the request before leaving this device.'
        : 'This is a privacy action, not a daily backup setting. It stops future account uploads and downloads after the server confirms it. Your local records and pending edits stay on this device.';
  const canWithdraw = sync.withdrawalStatus === 'authorized' || sync.withdrawalStatus === 'failed';
  return <Page title="Data & Privacy">
    <Card><Text style={styles.label}>Account data</Text>
      <Text style={styles.text}>{status}</Text>
      <Text style={styles.muted}>Cubyfit saves your fitness data on this device and automatically synchronizes it with your account when connected.</Text>
      {!!sync.error && (sync.phase !== 'held' || __DEV__) && <Text style={styles.muted}>{sync.error}</Text>}
      {sync.conflicts > 0 && <Text style={styles.muted}>Some updates overlap with newer account data. Your local changes remain saved on this device; these items need review before the account can be marked up to date.</Text>}
      {__DEV__ && <Text style={styles.muted}>Local pending: {sync.pending} · Failed: {sync.failureCount} · Conflicts: {sync.conflicts} · Baseline: {sync.baseline ? 'complete' : 'pending'} · Last cloud check: {sync.lastCheck ?? 'none'}</Text>}
    </Card>
    <Card><Text style={styles.label}>Account data authorization</Text>
      <Text style={styles.muted}>{withdrawalDescription}</Text>
      <Text style={styles.muted}>Withdrawal does not erase fitness records already stored in your account. The retention and erasure rules for those cloud records are under owner and legal review; no retention period is promised here.</Text>
      {canWithdraw && <Button title={sync.withdrawalStatus === 'failed' ? 'Retry withdrawal request' : 'Withdraw data synchronization authorization'} kind="danger" onPress={() => { showAppDialog({
        title: 'Withdraw data synchronization authorization?',
        message: 'Cubyfit will stop sending new fitness changes to your account and stop restoring account data to signed-in devices once the server confirms this request. This device stops immediately. If offline, the request is saved and sent before pending fitness operations when connected. Your local records and pending edits will remain. Existing cloud records will not be deleted by this action; their retention or erasure is a separate decision.',
        variant: 'warning', dismissible: false,
        actions: [
          { label: 'Keep synchronization', tone: 'secondary' },
          { label: 'Withdraw authorization', tone: 'destructive', onPress: sync.withdrawDataSync },
        ],
      }); }}/>}
      {(sync.withdrawalStatus === 'withdrawn' || sync.withdrawalStatus === 'not_authorized') && <Button title="Reauthorize automatic synchronization" kind="ghost" onPress={() => router.push('/reauthorize-sync')}/>}
    </Card>
    <Card><Text style={styles.label}>Privacy and terms</Text><Link href="https://cubyfit.app/privacy" style={{ textDecorationLine: 'underline' }}><Text style={styles.muted}>Privacy Policy</Text></Link><Link href="https://cubyfit.app/terms" style={{ textDecorationLine: 'underline' }}><Text style={styles.muted}>Terms of Use</Text></Link></Card>
    {privacyOptionsAvailable(ads) && <Card><Text style={styles.label}>Advertising privacy choices</Text><Text style={styles.muted}>Review or change your advertising preferences.</Text><Button title="Advertising privacy choices" kind="ghost" onPress={async () => { if (!await interstitialManager.showPrivacyOptions()) message(new Error('Advertising privacy choices are temporarily unavailable. Please try again when connected.')); }}/></Card>}
    <Card><Text style={styles.label}>Delete Account</Text><Text style={styles.muted}>Permanently remove this account and its personal data. Subscription cancellation is handled separately by your app store.</Text><Button title="Delete Account" kind="danger" onPress={() => router.push('/delete-account')}/></Card>
  </Page>;
}
