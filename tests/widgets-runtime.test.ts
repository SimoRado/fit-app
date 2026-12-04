import { describe, expect, it, vi } from 'vitest';

const dbReads = vi.hoisted(() => ({ profile: vi.fn() }));
const runtime = vi.hoisted(() => ({ os: 'android', ownership: 'standalone' }));
vi.mock('react-native', () => ({ Platform: { get OS() { return runtime.os; } } }));
vi.mock('expo-constants', () => ({ default: { get appOwnership() { return runtime.ownership; } } }));
vi.mock('../src/data/db', () => ({ getLocalAccount: () => 'clerk-one', repo: { profile: dbReads.profile } }));
vi.mock('../src/data/nutrition', () => ({ foodEntries: vi.fn(), nutritionTarget: vi.fn() }));
vi.mock('../src/data/motivationStore', () => ({ motivationStore: { deck: vi.fn() } }));

import { activateWidgetAccount, invalidateWidgetAccount, nativeWidgets, publishNow } from '../src/widgets/publisher';

describe('unsupported widget runtime', () => {
  it('keeps Android publishing inert without querying local data or loading a native module', async () => {
    activateWidgetAccount('clerk-one');
    expect(nativeWidgets()).toBeNull();
    await publishNow({ userId: 'clerk-one', profileId: 'profile-one', language: 'en', style: 'volt', appearance: 'shore', isPremium: false });
    await invalidateWidgetAccount('clerk-one');
    expect(dbReads.profile).not.toHaveBeenCalled();
  });

  it('treats iOS Expo Go as unsupported without attempting data reads', async () => {
    runtime.os = 'ios'; runtime.ownership = 'expo';
    activateWidgetAccount('clerk-one');
    expect(nativeWidgets()).toBeNull();
    await publishNow({ userId: 'clerk-one', profileId: 'profile-one', language: 'en', style: 'volt', appearance: 'shore', isPremium: false });
    await invalidateWidgetAccount('clerk-one');
    expect(dbReads.profile).not.toHaveBeenCalled();
  });
});
