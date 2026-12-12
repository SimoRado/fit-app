import { useEffect } from 'react';
import { Redirect } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';
import { useApp } from '../state/app';
import { colors } from '../ui/theme';
import { authDiagnostic } from '../core/runtime';
import { accessDestination, offlineAccessDestination } from '../core/accessGate';
import { dayKey } from '../core/date';
import { useConvexAuth, useQuery } from 'convex/react';
import { api } from '../../convex/_generated/api';
import { TERMS_VERSION } from '../../shared/legalVersions';
export default function Index() {
  const { ready, profile, legalAccepted, ageRejected } = useApp();
  const { isAuthenticated } = useConvexAuth();
  const remote = useQuery(api.eligibility.current, isAuthenticated ? {} : 'skip');
  const localDestination = offlineAccessDestination({ birthDate: profile?.birth_date, hasProfile: Boolean(profile), ageRejected, legalAccepted, today: dayKey() });
  const remoteReady = isAuthenticated && remote !== undefined;
  const destination = remoteReady
    ? accessDestination({ birthDate: profile?.birth_date, hasProfile: Boolean(profile), ageRejected, legalAccepted, serverRecorded: remote.acceptedAt != null, serverAdult: remote.adult, serverTermsAccepted: remote.termsVersion === TERMS_VERSION && remote.healthSyncAuthorized, serverRejected: remote.rejected, today: dayKey() })
    : localDestination;
  const allowedOffline = localDestination === '/(tabs)';
  useEffect(() => { authDiagnostic('profile decision', { ready, destination: ready && (remoteReady || allowedOffline) ? destination : 'waiting' }, 'NAVIGATION'); }, [ready, remoteReady, allowedOffline, destination]);
  if (!ready || (!remoteReady && !allowedOffline)) return <View style={{ flex: 1, justifyContent: 'center' }}><ActivityIndicator color={colors.accent}/></View>;
  return <Redirect href={destination}/>;
}
