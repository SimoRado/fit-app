import React, { useState } from 'react';
import { router } from 'expo-router';
import { useMutation } from 'convex/react';
import { api } from '../../convex/_generated/api';
import { PRIVACY_VERSION, TERMS_VERSION } from '../../shared/legalVersions';
import { useSync } from '../state/sync';
import { Button, Card, message, Page, styles } from '../ui/components';
import { HealthDataSyncChoice, LegalAgreementChoice } from '../ui/LegalAgreements';
import { Text } from '../ui/LocalizedText';

export default function ReauthorizeSync() {
  const authorize = useMutation(api.eligibility.authorizeHealthSync);
  const sync = useSync();
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [dataAuthorized, setDataAuthorized] = useState(false);
  const [busy, setBusy] = useState(false);

  async function reauthorize() {
    if (!termsAccepted || !dataAuthorized || busy) return;
    setBusy(true);
    try {
      await authorize({ authorized: true, agreed: true, termsVersion: TERMS_VERSION, privacyVersion: PRIVACY_VERSION });
      sync.authorizationRestored();
      router.back();
    } catch (error) { message(error); }
    finally { setBusy(false); }
  }

  return <Page title="Authorize account synchronization">
    <Text style={styles.muted}>Automatic account synchronization is currently not authorized. Reauthorization records a new confirmation for your account. Once the server accepts it, automatic synchronization resumes on signed-in devices.</Text>
    <Card>
      <LegalAgreementChoice checked={termsAccepted} onChange={setTermsAccepted}/>
      <HealthDataSyncChoice checked={dataAuthorized} onChange={setDataAuthorized}/>
    </Card>
    <Text style={styles.muted}>This restores synchronization; it does not change subscription access or erase local records.</Text>
    <Button title={busy ? 'Saving…' : 'Authorize and resume automatic synchronization'} disabled={!termsAccepted || !dataAuthorized || busy} onPress={reauthorize}/>
  </Page>;
}
