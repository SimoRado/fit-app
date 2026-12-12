import React, { useState } from 'react';
import { Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { File } from 'expo-file-system';
import * as SQLite from 'expo-sqlite';
import type { SQLiteDatabase } from 'expo-sqlite';
import { existingAccountDatabaseName } from './sqliteExportTarget';

const styles = {
  page: { flex: 1, backgroundColor: '#10151b', padding: 24, justifyContent: 'center' as const },
  content: { gap: 16, maxWidth: 620, width: '100%' as const, alignSelf: 'center' as const },
  title: { color: '#f6f8fa', fontSize: 24, fontWeight: '700' as const },
  body: { color: '#d3dbe3', fontSize: 15, lineHeight: 22 },
  field: { color: '#f6f8fa', borderColor: '#526171', borderWidth: 1, borderRadius: 10, padding: 12, fontSize: 16 },
  button: { backgroundColor: '#4d91ff', borderRadius: 10, padding: 14, alignItems: 'center' as const },
  buttonText: { color: '#08121d', fontWeight: '700' as const },
  status: { color: '#b9e3c5', fontSize: 14 },
  warning: { color: '#ffd48a', fontSize: 14, lineHeight: 21 },
};

/** Minimal Metro-only entry used to expose one existing SQLite handle to Expo's local inspector. */
export default function SQLiteExportOnly() {
  const [subject, setSubject] = useState('');
  const [databaseName, setDatabaseName] = useState<string | null>(null);
  const [connection, setConnection] = useState<SQLiteDatabase | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  async function openExistingDatabase() {
    if (!__DEV__ || Platform.OS !== 'android' && Platform.OS !== 'ios') {
      setMessage('This export screen is available only in Expo Go development sessions on Android or iOS.');
      return;
    }
    if (connection || busy) return;
    setBusy(true);
    setMessage('');
    try {
      const directory = SQLite.defaultDatabaseDirectory;
      const name = existingAccountDatabaseName(subject, directory, fileUri => new File(fileUri).exists);
      // Normal Cubyfit also passes only the filename, so SQLite resolves its own native default directory.
      const opened = await SQLite.openDatabaseAsync(name);
      setDatabaseName(name);
      setConnection(opened);
      setMessage('Existing account database opened for DevTools export. No app startup, migration, query, or write was run.');
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : 'The existing database could not be opened.');
    } finally {
      setBusy(false);
    }
  }

  return <View style={styles.page}>
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Text style={styles.title}>Cubyfit local database export</Text>
      <Text style={styles.body}>Export-only session. This entry does not load Clerk, Convex, subscriptions, account startup, sync, or Cubyfit migrations. It opens one existing account database only after checking that its exact file is present.</Text>
      <Text style={styles.warning}>Keep the Cubyfit app closed on this phone. Enter the exact Clerk User ID for this phone’s account. If it is wrong or the database file is missing, this screen stops without opening or creating a database.</Text>
      <TextInput value={subject} onChangeText={setSubject} autoCapitalize="none" autoCorrect={false} editable={!connection && !busy} placeholder="user_…" placeholderTextColor="#8a98a7" style={styles.field} accessibilityLabel="Clerk User ID for this phone’s local database"/>
      {!connection && <Pressable onPress={() => { void openExistingDatabase(); }} disabled={busy || subject.trim().length === 0} style={[styles.button, (busy || subject.trim().length === 0) && { opacity: 0.5 }]}><Text style={styles.buttonText}>{busy ? 'Opening…' : 'Open this existing database'}</Text></Pressable>}
      {databaseName && <Text selectable style={styles.status}>Selected file: {databaseName}</Text>}
      {message ? <Text selectable style={styles.body}>{message}</Text> : null}
      {connection && <Text style={styles.warning}>On the Windows computer, press Shift+M in the Expo CLI and choose Open expo-sqlite. Export only the selected database. Do not use the inspector’s edit, delete, or SQL controls. Keep this screen open until the export is downloaded and verified.</Text>}
      <Text style={styles.body}>The selected Clerk ID is used only to form the database filename. Nothing is uploaded to a backend or third-party service.</Text>
    </ScrollView>
  </View>;
}
