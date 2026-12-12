import { describe, expect, it, vi } from 'vitest';
import { existingAccountDatabaseName, sqliteDirectoryFileUri } from '../src/dev/sqliteExportTarget';

describe('isolated SQLite export target', () => {
  it.each([
    ['/data/user/0/host.exp.exponent/files/SQLite', 'file:///data/user/0/host.exp.exponent/files/SQLite'],
    ['/var/mobile/Containers/Data/Application/ABC/Documents/SQLite', 'file:///var/mobile/Containers/Data/Application/ABC/Documents/SQLite'],
    ['file:///data/user/0/host.exp.exponent/files/SQLite', 'file:///data/user/0/host.exp.exponent/files/SQLite'],
    ['file:///var/mobile/Containers/Data/Application/ABC/Documents/SQLite', 'file:///var/mobile/Containers/Data/Application/ABC/Documents/SQLite'],
    ['/data/user/0/host.exp.exponent/files/SQLite///', 'file:///data/user/0/host.exp.exponent/files/SQLite'],
    ['file:///var/mobile/Containers/Data/Application/ABC/Documents/SQLite/', 'file:///var/mobile/Containers/Data/Application/ABC/Documents/SQLite'],
    ['/var/mobile/Some Folder/SQLite', 'file:///var/mobile/Some%20Folder/SQLite'],
  ])('converts SQLite directory %s into FileSystem URI %s', (directory, expected) => {
    expect(sqliteDirectoryFileUri(directory)).toBe(expected);
  });

  it.each([
    '', 'SQLite', 'data/user/SQLite', '../SQLite', '//server/share/SQLite',
    'content://provider/SQLite', 'https://example.com/SQLite', 'file://host/SQLite',
    'file:////data/SQLite', 'file:///data/%ZZ/SQLite', 'file:///data/%2F/SQLite',
    'file:///data/../SQLite', '/data/./SQLite', '/data//SQLite', '/data/SQLite?query',
  ])('rejects relative, malformed, or unsupported directory %s', directory => {
    expect(() => sqliteDirectoryFileUri(directory)).toThrow(/No database was opened/);
  });

  it('checks only the exact account filename in the SQLite default directory', () => {
    const exists = vi.fn((uri: string) => uri === 'file:///data/user/0/app/files/SQLite/better-day-user_AbC123.db');
    expect(existingAccountDatabaseName(' user_AbC123 ', '/data/user/0/app/files/SQLite', exists)).toBe('better-day-user_AbC123.db');
    expect(exists).toHaveBeenCalledExactlyOnceWith('file:///data/user/0/app/files/SQLite/better-day-user_AbC123.db');
  });

  it('rejects invalid account IDs before checking the filesystem', () => {
    const exists = vi.fn(() => true);
    expect(() => existingAccountDatabaseName('../other-account', '/data/SQLite', exists)).toThrow('Invalid account identifier');
    expect(exists).not.toHaveBeenCalled();
  });

  it('rejects an invalid SQLite directory before checking the filesystem', () => {
    const exists = vi.fn(() => true);
    expect(() => existingAccountDatabaseName('user_A1', 'file:////data/SQLite', exists)).toThrow(/No database was opened/);
    expect(exists).not.toHaveBeenCalled();
  });

  it('refuses a missing database before SQLite can open and create it', () => {
    const exists = vi.fn(() => false);
    expect(() => existingAccountDatabaseName('user_A1', '/data/SQLite', exists)).toThrow('No existing database found');
    expect(exists).toHaveBeenCalledExactlyOnceWith('file:///data/SQLite/better-day-user_A1.db');
  });

  it('refuses to open when the native existence check throws', () => {
    const exists = vi.fn(() => { throw new Error('Exception in HostFunction: URI is not absolute'); });
    expect(() => existingAccountDatabaseName('user_A1', '/data/SQLite', exists)).toThrow('Could not verify the existing database file. No database was opened.');
    expect(exists).toHaveBeenCalledOnce();
  });
});
