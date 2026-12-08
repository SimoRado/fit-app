import { createRequire } from 'node:module';
import { afterEach, describe, expect, it } from 'vitest';
import { resolveRevenueCatApiKey } from '../src/services/subscriptionLogic';

const require = createRequire(import.meta.url);
const appJson = require('../app.json') as { expo: Record<string, unknown> };
const loadConfig = () => {
  delete require.cache[require.resolve('../app.config.js')];
  return (require('../app.config.js') as (input: { config: Record<string, unknown> }) => unknown)({ config: appJson.expo });
};

const managed = [
  'CUBYFIT_ADMOB_BUILD_CHANNEL', 'CUBYFIT_VALIDATE_PRODUCTION_CONFIG', 'EAS_BUILD', 'EAS_BUILD_PROFILE', 'EAS_BUILD_PLATFORM', 'CUBYFIT_VALIDATE_IOS_CONFIG', 'CUBYFIT_VALIDATE_NATIVE_CONFIG',
  'EXPO_PUBLIC_CONVEX_URL', 'EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY', 'EXPO_PUBLIC_REVENUECAT_TEST_KEY', 'EXPO_PUBLIC_REVENUECAT_IOS_DEVELOPMENT_API_KEY',
  'EXPO_PUBLIC_REVENUECAT_IOS_API_KEY', 'EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY',
  'GOOGLE_ADMOB_APP_ID', 'GOOGLE_ADMOB_AD_UNIT_ID', 'GOOGLE_ADMOB_IOS_APP_ID', 'GOOGLE_ADMOB_IOS_AD_UNIT_ID',
  'CUBYFIT_ADMOB_INTERNAL_TEST_BUILD', 'EXPO_PUBLIC_CLERK_APPLE_IOS_NATIVE_ENABLED', 'EXPO_PUBLIC_CLERK_APPLE_IOS_DELETION_REVOCATION_VERIFIED',
  'EXPO_PUBLIC_CUBYFIT_ADMOB_TESTING', 'EXPO_PUBLIC_ADMOB_PRODUCTION_ADS_ENABLED', 'EXPO_PUBLIC_CLERK_APPLE_ANDROID_OAUTH_ENABLED',
];
const saved = Object.fromEntries(managed.map(key => [key, process.env[key]]));
afterEach(() => { for (const key of managed) { if (saved[key] === undefined) delete process.env[key]; else process.env[key] = saved[key]; } });

/** A production build preflight that passes every other existing guard. */
function production(extra: Record<string, string> = {}) {
  for (const key of managed) delete process.env[key];
  Object.assign(process.env, {
    CUBYFIT_ADMOB_BUILD_CHANNEL: 'production',
    CUBYFIT_VALIDATE_PRODUCTION_CONFIG: 'true',
    EXPO_PUBLIC_CONVEX_URL: 'https://different-cat-438.convex.cloud',
    EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY: 'pk_live_example',
    EXPO_PUBLIC_REVENUECAT_IOS_API_KEY: 'appl_example',
    EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY: 'goog_example',
    ...extra,
  });
}

describe('release builds never bundle RevenueCat test credentials', () => {
  it('accepts a production build with only store public keys', () => {
    production({ EXPO_PUBLIC_REVENUECAT_IOS_API_KEY: 'appl_example', EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY: 'goog_example' });
    expect(() => loadConfig()).not.toThrow();
  });

  it('fails a production build that would inline the Test Store key', () => {
    production({ EXPO_PUBLIC_REVENUECAT_TEST_KEY: 'test_example' });
    expect(() => loadConfig()).toThrow(/must not include RevenueCat Test Store/);
  });

  it('fails a production build that would inline the iOS development key', () => {
    production({ EXPO_PUBLIC_REVENUECAT_IOS_DEVELOPMENT_API_KEY: 'appl_development' });
    expect(() => loadConfig()).toThrow(/must not include RevenueCat Test Store or development/);
  });

  it('fails a production build whose platform keys are not store keys', () => {
    production({ EXPO_PUBLIC_REVENUECAT_IOS_API_KEY: 'test_example' });
    expect(() => loadConfig()).toThrow(/appl_/);
    production({ EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY: 'test_example' });
    expect(() => loadConfig()).toThrow(/goog_/);
  });

  it('leaves internal and local development configuration unchanged', () => {
    for (const key of managed) delete process.env[key];
    process.env.EXPO_PUBLIC_REVENUECAT_TEST_KEY = 'test_example';
    expect(() => loadConfig()).not.toThrow();
  });

  it.each(['android', 'ios'])('requires the %s production key without accepting an alternate key', platform => {
    const variable = platform === 'ios' ? 'EXPO_PUBLIC_REVENUECAT_IOS_API_KEY' : 'EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY';
    for (const missing of ['', '   ']) {
      production({ EAS_BUILD_PLATFORM: platform, [variable]: missing });
      expect(() => loadConfig()).toThrow(variable);
    }
  });

  it('does not let the local iOS switch override an Android worker', () => {
    production({ EAS_BUILD_PLATFORM: 'android', CUBYFIT_VALIDATE_IOS_CONFIG: 'true', EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY: '' });
    expect(() => loadConfig()).toThrow('EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY');
  });

  it('makes explicit production validation independent of the advertising channel', () => {
    production({ CUBYFIT_ADMOB_BUILD_CHANNEL: '', EXPO_PUBLIC_REVENUECAT_TEST_KEY: 'test_example' });
    expect(() => loadConfig()).toThrow(/must not include RevenueCat Test Store/);
  });

  it.each(['production', 'testflight', 'production-smoke'])('cannot disable the %s worker guard by omitting the channel', profile => {
    production({ EAS_BUILD: 'true', EAS_BUILD_PROFILE: profile, CUBYFIT_ADMOB_BUILD_CHANNEL: '', CUBYFIT_VALIDATE_PRODUCTION_CONFIG: '', EXPO_PUBLIC_REVENUECAT_TEST_KEY: 'test_example' });
    expect(() => loadConfig()).toThrow(/must not include RevenueCat Test Store/);
  });

  it('still allows local EAS project discovery before the selected environment is loaded', () => {
    for (const key of managed) delete process.env[key];
    process.env.CUBYFIT_ADMOB_BUILD_CHANNEL = 'production';
    expect(() => loadConfig()).not.toThrow();
  });

  it.each([
    ['development', 'android'], ['development', 'ios'], ['preview', 'android'], ['preview', 'ios'],
    ['testflight', 'ios'], ['production', 'android'], ['production', 'ios'],
  ])('resolves the actual %s profile for %s with synthetic environment values', (profile, platform) => {
    const profiles = require('../eas.json').build as Record<string, { env: Record<string, string> }>;
    for (const key of managed) delete process.env[key];
    // Keep the profile's control flags, but replace all provider identifiers with fixtures.
    const storeBuild = profile === 'testflight' || profile === 'production';
    Object.assign(process.env, profiles[profile].env, {
      EAS_BUILD: 'true', EAS_BUILD_PROFILE: profile, EAS_BUILD_PLATFORM: platform,
      EXPO_PUBLIC_CONVEX_URL: storeBuild ? 'https://different-cat-438.convex.cloud' : 'https://greedy-scorpion-117.convex.cloud',
      EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY: storeBuild ? 'pk_live_example' : 'pk_test_example',
      GOOGLE_ADMOB_APP_ID: 'ca-app-pub-1111111111111111~1111111111',
      GOOGLE_ADMOB_AD_UNIT_ID: 'ca-app-pub-1111111111111111/1111111111',
      GOOGLE_ADMOB_IOS_APP_ID: 'ca-app-pub-2222222222222222~2222222222',
      GOOGLE_ADMOB_IOS_AD_UNIT_ID: 'ca-app-pub-2222222222222222/2222222222',
      EXPO_PUBLIC_REVENUECAT_IOS_API_KEY: 'appl_example', EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY: 'goog_example',
    });
    if (!storeBuild) process.env.EXPO_PUBLIC_REVENUECAT_TEST_KEY = 'test_example';
    expect(() => loadConfig()).not.toThrow();
    const result = resolveRevenueCatApiKey({
      development: profile === 'development', platform: platform as 'ios' | 'android',
      testKey: process.env.EXPO_PUBLIC_REVENUECAT_TEST_KEY,
      iosKey: process.env.EXPO_PUBLIC_REVENUECAT_IOS_API_KEY, androidKey: process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY,
    });
    expect(result.error).toBeNull();
    expect(result.apiKey).toBe(profile === 'development' ? 'test_example' : platform === 'ios' ? 'appl_example' : 'goog_example');
  });

  it('retains backend, Clerk, Apple and native AdMob rejection paths', () => {
    production({ EXPO_PUBLIC_CONVEX_URL: 'https://wrong.convex.cloud' });
    expect(() => loadConfig()).toThrow(/Convex|different-cat/);
    production({ EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY: 'pk_test_example' });
    expect(() => loadConfig()).toThrow(/Clerk/);
    production({ EAS_BUILD: 'true' });
    expect(() => loadConfig()).toThrow(/GOOGLE_ADMOB_APP_ID/);
    production({ EAS_BUILD_PLATFORM: 'ios' });
    expect(() => loadConfig()).toThrow(/GOOGLE_ADMOB_IOS_APP_ID/);
    production({ EAS_BUILD_PLATFORM: 'ios', GOOGLE_ADMOB_IOS_APP_ID: 'ca-app-pub-2222222222222222~2222222222', GOOGLE_ADMOB_IOS_AD_UNIT_ID: 'ca-app-pub-2222222222222222/2222222222', EXPO_PUBLIC_CLERK_APPLE_IOS_NATIVE_ENABLED: 'true' });
    expect(() => loadConfig()).toThrow(/token-revocation/);
  });
});
