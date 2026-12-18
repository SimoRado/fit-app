import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();

describe('iOS release configuration', () => {
  it('has explicit, stable iOS metadata without changing the established identifier', () => {
    const config = JSON.parse(readFileSync(join(root, 'app.json'), 'utf8')).expo;
    expect(config.name).toBe('Cubyfit');
    expect(config.ios).toMatchObject({
      bundleIdentifier: 'com.bettereveryday.fitness',
      buildNumber: '1',
      deploymentTarget: '16.4',
      usesAppleSignIn: true,
      associatedDomains: ['webcredentials:clerk.cubyfit.app'],
      config: { usesNonExemptEncryption: false },
    });
    expect(config.ios.privacyManifests.NSPrivacyAccessedAPITypes).toEqual(expect.arrayContaining([
      expect.objectContaining({ NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryUserDefaults' }),
      expect.objectContaining({ NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryFileTimestamp' }),
      expect.objectContaining({ NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryDiskSpace' }),
      expect.objectContaining({ NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategorySystemBootTime' }),
    ]));
  });

  it('defines development, internal, TestFlight, and store build paths', () => {
    const eas = JSON.parse(readFileSync(join(root, 'eas.json'), 'utf8')).build;
    expect(eas.development).toMatchObject({ developmentClient: true, distribution: 'internal', environment: 'development' });
    expect(eas.preview).toMatchObject({ distribution: 'internal', environment: 'development' });
    expect(eas.testflight).toMatchObject({ distribution: 'store', environment: 'production', autoIncrement: true });
    expect(eas.production).toMatchObject({ environment: 'production', autoIncrement: true });
    for (const profile of [eas.testflight, eas.production]) {
      expect(profile.env).toMatchObject({
        GOOGLE_ADMOB_IOS_APP_ID: 'ca-app-pub-4601139935761110~4928754315',
        GOOGLE_ADMOB_IOS_AD_UNIT_ID: 'ca-app-pub-4601139935761110/3652552853',
        EXPO_PUBLIC_REVENUECAT_IOS_API_KEY: 'appl_bIITOXMZIvQrahwfbzvLcjdtdcy',
      });
    }
    for (const profile of [eas.development, eas.preview]) {
      expect(profile.env?.GOOGLE_ADMOB_IOS_APP_ID).toBeUndefined();
      expect(profile.env?.GOOGLE_ADMOB_IOS_AD_UNIT_ID).toBeUndefined();
      expect(profile.env?.EXPO_PUBLIC_REVENUECAT_IOS_API_KEY).toBeUndefined();
    }
    expect(eas['production-smoke'].env).toMatchObject({
      CUBYFIT_ADMOB_INTERNAL_TEST_BUILD: 'true',
      EXPO_PUBLIC_ADMOB_PRODUCTION_ADS_ENABLED: 'false',
    });
    expect(eas['production-smoke'].env?.GOOGLE_ADMOB_IOS_APP_ID).toBeUndefined();
  });

  it('uses test AdMob values outside production and rejects missing iOS production values', () => {
    const appConfig = readFileSync(join(root, 'app.config.js'), 'utf8');
    expect(appConfig).toContain("const IOS_SAMPLE_APP_ID = 'ca-app-pub-3940256099942544~1458002511'");
    expect(appConfig).toContain("process.env.EAS_BUILD_PLATFORM === 'ios'");
    expect(appConfig).toContain('GOOGLE_ADMOB_IOS_APP_ID');
    expect(appConfig).toContain('GOOGLE_ADMOB_IOS_AD_UNIT_ID');
    expect(appConfig).toContain('userTrackingUsageDescription');
    expect(appConfig).toContain('IOS_SKAD_NETWORK_IDENTIFIERS');
    expect(appConfig).toContain('skAdNetworkItems: IOS_SKAD_NETWORK_IDENTIFIERS');
    expect(appConfig).toContain('EXPO_PUBLIC_CLERK_APPLE_IOS_DELETION_REVOCATION_VERIFIED');
    expect(appConfig).toContain('iOS production builds cannot enable Apple sign-in until its account-deletion token-revocation path is verified.');
  });

  it('uses the Clerk plugin with Apple Sign In explicitly enabled', () => {
    const config = JSON.parse(readFileSync(join(root, 'app.json'), 'utf8')).expo;
    expect(config.plugins).toContainEqual(['@clerk/expo', { appleSignIn: true }]);
  });
});
