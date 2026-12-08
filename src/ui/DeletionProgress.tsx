import React from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { useConvexAuth, useQuery } from 'convex/react';
import { api } from '../../convex/_generated/api';
import { localize } from '../core/i18n';
import { useVoltTheme } from './VoltThemeProvider';

export function DeletionProgress({ receipt, signedIn, cleanupError, language = 'en', onContinue }: {
  receipt: string | null;
  signedIn: boolean;
  cleanupError: string | null;
  language?: 'en' | 'fr' | 'ar';
  onContinue: () => void;
}) {
  const { palette } = useVoltTheme();
  const { isAuthenticated } = useConvexAuth();
  const [clerkStageSeen, setClerkStageSeen] = React.useState(false);
  const [lastStage, setLastStage] = React.useState<string | null>(null);
  const detailed = useQuery(api.accountDeletion.status, signedIn && isAuthenticated && receipt && !clerkStageSeen ? { receipt } : 'skip');
  const completion = useQuery(api.accountDeletion.completionStatus, receipt ? { receipt } : 'skip');
  React.useEffect(() => {
    if (detailed?.stage === 'clerk_pending' || detailed?.stage === 'completed') {
      setLastStage(detailed.stage); setClerkStageSeen(true);
    } else if (detailed?.stage) setLastStage(detailed.stage);
  }, [detailed?.stage]);
  const stage = detailed?.stage ?? (clerkStageSeen ? lastStage : null);
  const t = (value: string) => localize(value, language);
  const detail = cleanupError ?? (completion?.status === 'completed'
    ? t('Cloud deletion is complete. Finishing cleanup on this device.')
    : stage === 'needs_support'
      ? t('Deletion is pending and needs assistance. Your account remains blocked; this does not mean deletion succeeded. Contact privacy@cubyfit.app.')
      : stage === 'retry_required'
        ? t('A temporary provider issue delayed deletion. The server will retry automatically. Your account remains blocked during deletion.')
        : stage === 'revenuecat_pending'
          ? t('Cloud data was removed. Waiting for subscription provider confirmation.')
          : stage === 'clerk_pending'
            ? t('Subscription provider confirmed removal. Removing sign-in identity.')
            : stage === 'cloud_pending'
              ? t('Removing account data from the cloud.')
              : completion?.status === 'unknown'
                ? t('Deletion status is unknown for this receipt. Cloud deletion is not verified, and local account data has been kept. You can return to sign in or contact privacy@cubyfit.app.')
                : !signedIn
                  ? t('A deletion receipt is saved on this device. You may sign in to another account; this does not confirm cloud deletion.')
                  : detailed === null
                    ? t('The saved receipt is not associated with a known deletion. Cloud deletion is not verified, and local account data has not been removed.')
                    : t('Checking deletion status. Keep this device connected; the server continues processing if you close the app.'));
  return <View style={{ flex: 1, backgroundColor: palette.bg, justifyContent: 'center', padding: 28, gap: 18 }}>
    {stage === 'needs_support' || completion?.status === 'unknown' ? null : <ActivityIndicator color={palette.accent}/>}
    <Text accessibilityRole="header" style={{ color: palette.text, fontSize: 25, fontWeight: '700' }}>{t('Account deletion in progress')}</Text>
    <Text style={{ color: palette.muted, fontSize: 16, lineHeight: 24 }}>{detail}</Text>
    {(stage === 'needs_support' || completion?.status === 'unknown') && <Text selectable style={{ color: palette.muted }}>{t('Contact privacy support: privacy@cubyfit.app')}</Text>}
    {!signedIn && <Pressable accessibilityRole="button" onPress={onContinue} style={{ padding: 14, backgroundColor: palette.accent, borderRadius: 14, alignSelf: 'flex-start' }}><Text style={{ color: palette.accentText, fontWeight: '700' }}>{t('Continue to sign in')}</Text></Pressable>}
    {signedIn && completion?.status === 'unknown' && <Pressable accessibilityRole="button" onPress={onContinue} style={{ padding: 14, backgroundColor: palette.accent, borderRadius: 14, alignSelf: 'flex-start' }}><Text style={{ color: palette.accentText, fontWeight: '700' }}>{t('Continue')}</Text></Pressable>}
  </View>;
}
