import { describe, expect, it } from 'vitest';
import app from '../app.json';
import { setOrientation } from '@expo/config-plugins/build/ios/Orientation';
import { setRequiresFullScreen } from '@expo/config-plugins/build/ios/RequiresFullScreen';
import { canExposeAdMobTesting } from '../src/services/adTestingPolicy';

describe('store release configuration', () => {
  it('keeps iPhone portrait and generates all iPad orientations for multitasking', () => {
    const config = app.expo;
    expect(config.orientation).toBe('portrait');
    expect(config.ios.supportsTablet).toBe(true);
    expect('requireFullScreen' in config.ios && config.ios.requireFullScreen).not.toBe(true);
    const plist = setRequiresFullScreen(config as never, setOrientation(config as never, {}));
    expect(plist.UISupportedInterfaceOrientations).toEqual([
      'UIInterfaceOrientationPortrait', 'UIInterfaceOrientationPortraitUpsideDown',
    ]);
    expect(plist['UISupportedInterfaceOrientations~ipad']).toEqual([
      'UIInterfaceOrientationPortrait', 'UIInterfaceOrientationPortraitUpsideDown',
      'UIInterfaceOrientationLandscapeLeft', 'UIInterfaceOrientationLandscapeRight',
    ]);
    expect(plist.UIRequiresFullScreen).toBe(false);
  });

  it('does not expose AdMob diagnostics in a production binary even through a deep link', () => {
    expect(canExposeAdMobTesting({ debugBuild: false, internalBuild: false, productionAdsEnabled: 'true', productionBuild: true })).toBe(false);
    expect(canExposeAdMobTesting({ debugBuild: false, internalBuild: true, productionAdsEnabled: undefined, productionBuild: true })).toBe(false);
    expect(canExposeAdMobTesting({ debugBuild: false, internalBuild: true, productionAdsEnabled: undefined, productionBuild: false })).toBe(true);
  });
});
