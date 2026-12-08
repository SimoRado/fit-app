import { beforeEach, describe, expect, it, vi } from 'vitest';

const sentry = vi.hoisted(() => ({ init: vi.fn(), expoRouterIntegration: vi.fn(() => ({})) }));
vi.mock('@sentry/react-native', () => sentry);
vi.mock('expo-constants', () => ({ default: { expoConfig: { version: '1.0', android: { versionCode: 1 }, extra: { admob: { internalBuild: true, productionBuild: false } } } } }));

describe('monitoring policy', () => {
  beforeEach(() => {
    vi.resetModules();
    sentry.init.mockClear();
    vi.stubEnv('EXPO_PUBLIC_SENTRY_DSN', 'https://synthetic@example.invalid/1');
    vi.stubGlobal('__DEV__', false);
  });
  it('separates internal releases and disables traces, profiles, breadcrumbs and propagation', async () => {
    await import('../src/core/monitoring');
    const config = sentry.init.mock.calls[0]?.[0];
    expect(config).toMatchObject({ environment: 'internal', tracesSampleRate: 0, profilesSampleRate: 0, tracePropagationTargets: [], maxBreadcrumbs: 0 });
    expect(config.beforeBreadcrumb({ category: 'http', data: { token: 'synthetic-secret' } })).toBeNull();
    expect(config.beforeSendTransaction({ transaction: 'synthetic-secret' })).toBeNull();
    expect(sentry.init).toHaveBeenCalledTimes(1);
  });
});
