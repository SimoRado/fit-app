export const ANDROID_TEST_INTERSTITIAL = 'ca-app-pub-3940256099942544/1033173712';
export const IOS_TEST_INTERSTITIAL = 'ca-app-pub-3940256099942544/4411468910';

export function interstitialUnit(platform: 'android' | 'ios', configuredUnit: unknown, development: boolean, productionEnabled: boolean, productionBuild: boolean): string | null {
  const testUnit = platform === 'ios' ? IOS_TEST_INTERSTITIAL : ANDROID_TEST_INTERSTITIAL;
  if (development || !productionEnabled || !productionBuild) return testUnit;
  return typeof configuredUnit === 'string' && /^ca-app-pub-\d+\/\d+$/.test(configuredUnit)
    ? configuredUnit : null;
}

export function androidInterstitialUnit(configuredUnit: unknown, development: boolean, productionEnabled: boolean, productionBuild: boolean): string | null {
  return interstitialUnit('android', configuredUnit, development, productionEnabled, productionBuild);
}
