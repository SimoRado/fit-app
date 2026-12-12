import { localDatabaseName } from '../data/account';

/** SQLite exposes a native path; Expo FileSystem's File requires an absolute file URI. */
export function sqliteDirectoryFileUri(directory: string): string {
  if (typeof directory !== 'string' || !directory) throw new Error('SQLite database directory is unavailable. No database was opened.');

  const isFileUri = directory.startsWith('file:///');
  const path = isFileUri ? directory.slice('file://'.length) : directory;
  if (!path.startsWith('/') || path.startsWith('//') || /[?#\\\u0000-\u001f\u007f]/.test(path)) {
    throw new Error('SQLite database directory is not a valid absolute file path. No database was opened.');
  }

  const segments = path.replace(/\/+$/, '').slice(1).split('/');
  if (segments.some(segment => !segment)) {
    throw new Error('SQLite database directory is malformed. No database was opened.');
  }
  const encoded = segments.map(segment => {
    let decoded: string;
    try { decoded = isFileUri ? decodeURIComponent(segment) : segment; }
    catch { throw new Error('SQLite database directory has a malformed file URI. No database was opened.'); }
    if (decoded === '.' || decoded === '..' || /[/\\\u0000-\u001f\u007f]/.test(decoded)) {
      throw new Error('SQLite database directory is malformed. No database was opened.');
    }
    return isFileUri ? segment : encodeURIComponent(segment);
  });

  return `file:///${encoded.join('/')}`;
}

/** Resolve only an existing account database; never create a file for a mistyped account ID. */
export function existingAccountDatabaseName(subject: string, sqliteDirectory: string, fileExists: (uri: string) => boolean) {
  const name = localDatabaseName(subject.trim());
  const fileUri = `${sqliteDirectoryFileUri(sqliteDirectory)}/${name}`;
  let exists: boolean;
  try { exists = fileExists(fileUri); }
  catch { throw new Error('Could not verify the existing database file. No database was opened.'); }
  if (!exists) throw new Error('No existing database found for that account. No database was opened.');
  return name;
}
