import React, { useState } from 'react';
import { useAuth, useUser } from '@clerk/expo';
import { useConvexAuth, useQuery } from 'convex/react';
import { Link, router } from 'expo-router';
import { api } from '../../convex/_generated/api';
import { admobTestingEnabled } from '../services/adMob';
import { clearAccountReminders } from '../services/reminders';
import { useSync } from '../state/sync';
import { Button, Card, Field, message, Page, styles } from '../ui/components';
import { Text } from '../ui/LocalizedText';
import { invalidateWidgetAccount } from '../widgets/publisher';
import { reportFailure } from '../core/monitoring';

export default function Account() {
  const { user } = useUser();
  const { signOut } = useAuth();
  const { isAuthenticated, isLoading } = useConvexAuth();
  const sync = useSync();
  const identity = useQuery(api.identity.current, isAuthenticated ? {} : 'skip');
  const [name, setName] = useState(user?.firstName ?? '');
  const [lastName, setLastName] = useState(user?.lastName ?? '');
  async function save() { try { if (!user || !name.trim() || !lastName.trim()) throw new Error('Enter your first and last name.'); await user.update({ firstName: name.trim(), lastName: lastName.trim() }); } catch (error) { message(error); } }
  const connected = isAuthenticated && identity?.subject === user?.id;
  return <Page title="Account">
    <Card><Text style={styles.label}>Email</Text><Text style={styles.text}>{user?.primaryEmailAddress?.emailAddress ?? '—'}</Text>
      <Text style={styles.label}>Account name</Text><Field label="First name" value={name} onChangeText={setName}/><Field label="Last name" value={lastName} onChangeText={setLastName}/><Button title="Save account name" onPress={save}/>
    </Card>
    <Card><Text style={styles.label}>Cloud connection</Text><Text style={styles.text}>{connected ? 'Connected to your account' : isLoading ? 'Connecting…' : 'Offline or awaiting authentication'}</Text>
      <Text style={styles.muted}>Fitness data is saved on this device and automatically synchronized with your account when connected. {sync.phase === 'synced' && sync.baseline ? 'Up to date.' : sync.phase === 'offline' ? 'Offline changes remain saved here.' : sync.phase === 'held' && __DEV__ ? 'Account synchronization is paused for recovery.' : 'Synchronization is in progress or temporarily unavailable.'}</Text></Card>
    <Card><Text style={styles.label}>Account settings</Text>
      <Button title="Fitness profile" kind="ghost" onPress={() => router.navigate('/(tabs)/profile')}/>
      <Button title="Cubyfit Pro" kind="ghost" onPress={() => router.push('/paywall')}/>
      {admobTestingEnabled && <Button title="AdMob Testing" kind="ghost" onPress={() => router.push('/admob-testing')}/>}
      <Button title="Data & Privacy" kind="ghost" onPress={() => router.push('/cloud-sync')}/>
      <Button title="Sign out" kind="ghost" onPress={async () => { try { await invalidateWidgetAccount().catch(cause => reportFailure('signout-widget', cause)); await clearAccountReminders(); await signOut(); } catch (error) { message(error); } }}/>
    </Card>
    <Card><Text style={styles.label}>Food data attribution</Text>
      <Text style={styles.muted}>Food catalog by <Link href="https://www.opennutrition.app" style={{ textDecorationLine: 'underline' }}>OpenNutrition</Link>, shared under the <Link href="https://opendatacommons.org/licenses/odbl/1-0/" style={{ textDecorationLine: 'underline' }}>Open Database License</Link>. Portions include data © <Link href="https://world.openfoodfacts.org" style={{ textDecorationLine: 'underline' }}>Open Food Facts contributors</Link>.</Text>
    </Card>
  </Page>;
}
