const APP_ID = /^ca-app-pub-\d+~\d+$/;
const UNIT_ID = /^ca-app-pub-\d+\/\d+$/;
const ANDROID_SAMPLE_APP_ID = 'ca-app-pub-3940256099942544~3347511713';
const ANDROID_SAMPLE_INTERSTITIAL_UNIT_ID = 'ca-app-pub-3940256099942544/1033173712';
const IOS_SAMPLE_APP_ID = 'ca-app-pub-3940256099942544~1458002511';
// Google's current iOS Mobile Ads SDK list. Keep this in one place and
// refresh it from Google's iOS quick-start when upgrading the native SDK or
// adding mediation. The Expo plugin adds these to Info.plist as
// SKAdNetworkItems; they do not enable ATT or access the IDFA by themselves.
const IOS_SKAD_NETWORK_IDENTIFIERS = `
  cstr6suwn9.skadnetwork 4fzdc2evr5.skadnetwork 2fnua5tdw4.skadnetwork
  ydx93a7ass.skadnetwork p78axxw29g.skadnetwork v72qych5uu.skadnetwork
  ludvb6z3bs.skadnetwork cp8zw746q7.skadnetwork 3sh42y64q3.skadnetwork
  c6k4g5qg8m.skadnetwork s39g8k73mm.skadnetwork wg4vff78zm.skadnetwork
  3qy4746246.skadnetwork f38h382jlk.skadnetwork hs6bdukanm.skadnetwork
  mlmmfzh3r3.skadnetwork v4nxqhlyqp.skadnetwork wzmmz9fp6w.skadnetwork
  su67r6k2v3.skadnetwork yclnxrl5pm.skadnetwork t38b2kh725.skadnetwork
  7ug5zh24hu.skadnetwork gta9lk7p23.skadnetwork vutu7akeur.skadnetwork
  y5ghdn5j9k.skadnetwork v9wttpbfk9.skadnetwork n38lu8286q.skadnetwork
  47vhws6wlr.skadnetwork kbd757ywx3.skadnetwork 9t245vhmpl.skadnetwork
  a2p9lx4jpn.skadnetwork 22mmun2rn5.skadnetwork 44jx6755aq.skadnetwork
  k674qkevps.skadnetwork 4468km3ulz.skadnetwork 2u9pt9hc89.skadnetwork
  8s468mfl3y.skadnetwork klf5c3l5u5.skadnetwork ppxm28t8ap.skadnetwork
  kbmxgpxpgc.skadnetwork uw77j35x4d.skadnetwork 578prtvx9j.skadnetwork
  4dzt52r2t5.skadnetwork tl55sbb4fm.skadnetwork c3frkrj4fj.skadnetwork
  e5fvkxwrpn.skadnetwork 8c4e2ghe7u.skadnetwork 3rd42ekr43.skadnetwork
  97r2b46745.skadnetwork 3qcr597p9d.skadnetwork
`.trim().split(/\s+/);
const withLocalAndroidBuildSettings = require('./plugins/withLocalAndroidBuildSettings');
const withAndroidWorkManagerRoomKeepRule = require('./plugins/withAndroidWorkManagerRoomKeepRule');
const withAndroidDevVariant = require('./plugins/withAndroidDevVariant');
const withWidgetBackgrounds = require('./plugins/withWidgetBackgrounds');

module.exports = ({ config }) => {
  const androidAppId = process.env.GOOGLE_ADMOB_APP_ID;
  const androidInterstitialUnitId = process.env.GOOGLE_ADMOB_AD_UNIT_ID;
  const iosAppId = process.env.GOOGLE_ADMOB_IOS_APP_ID;
  const iosInterstitialUnitId = process.env.GOOGLE_ADMOB_IOS_AD_UNIT_ID;
  // EAS resolves dynamic config on the submitting machine before it has
  // loaded the selected EAS environment. Requiring Android native values at
  // that discovery step rejects otherwise valid administrative commands.
  // A real native build is still strict; local config inspection receives
  // Google's published test inventory only, never a production fallback.
  const requiresNativeAdMobConfig = process.env.EAS_BUILD === 'true'
    || process.env.CUBYFIT_VALIDATE_NATIVE_CONFIG === 'true';
  // This is written into the native Expo manifest during prebuild. It is
  // deliberately not inferred from __DEV__ or a user-controlled setting so a
  // distributed production binary cannot expose diagnostic controls.
  const buildChannel = process.env.CUBYFIT_ADMOB_BUILD_CHANNEL;
  const internalBuild = buildChannel === 'local-dev' || buildChannel === 'local-preview' || buildChannel === 'eas-internal';
  // `production-smoke` deliberately uses the production backend but remains
  // an internally distributed test build. Keep its native App ID and JS unit
  // on Google's test inventory without treating it as a dev backend build.
  const internalAdMobTestBuild = internalBuild || process.env.CUBYFIT_ADMOB_INTERNAL_TEST_BUILD === 'true';
  const productionProfile = ['production', 'testflight', 'production-smoke'].includes(process.env.EAS_BUILD_PROFILE);
  const productionBuild = buildChannel === 'production'
    || (process.env.EAS_BUILD === 'true' && productionProfile);
  // EAS exposes the build platform on the worker. The optional local switch
  // makes it possible to preflight the iOS production guard without starting
  // a cloud build. Android releases remain independent of iOS AdMob setup.
  const validatingIos = process.env.EAS_BUILD_PLATFORM === 'ios'
    || (!process.env.EAS_BUILD_PLATFORM && process.env.CUBYFIT_VALIDATE_IOS_CONFIG === 'true');
  // The EAS CLI resolves this dynamic config locally to discover the project
  // before it can load the selected EAS environment. The actual Expo Build
  // worker exposes EAS_BUILD=true and has the production environment loaded.
  // Keep the fail-closed check on that worker; CUBYFIT_VALIDATE_PRODUCTION_CONFIG
  // enables the same check for an intentional local preflight.
  const validateProductionConfig = (productionBuild && process.env.EAS_BUILD === 'true')
    || process.env.CUBYFIT_VALIDATE_PRODUCTION_CONFIG === 'true';
  const convexUrl = process.env.EXPO_PUBLIC_CONVEX_URL?.trim().replace(/\/+$/, '');
  const clerkPublishableKey = process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY ?? '';
  const appleIosNativeEnabled = process.env.EXPO_PUBLIC_CLERK_APPLE_IOS_NATIVE_ENABLED === 'true';
  const appleIosDeletionRevocationVerified = process.env.EXPO_PUBLIC_CLERK_APPLE_IOS_DELETION_REVOCATION_VERIFIED === 'true';
  if (validateProductionConfig) {
    if (convexUrl !== 'https://different-cat-438.convex.cloud') throw new Error('Production builds require EXPO_PUBLIC_CONVEX_URL to target different-cat-438.');
    if (!clerkPublishableKey.startsWith('pk_live_')) throw new Error('Production builds require the matching Clerk production publishable key.');
    // These EXPO_PUBLIC_ values are statically referenced by the subscription module.
    // Reject development credentials even when release runtime selection would ignore them.
    if (process.env.EXPO_PUBLIC_REVENUECAT_TEST_KEY?.trim() || process.env.EXPO_PUBLIC_REVENUECAT_IOS_DEVELOPMENT_API_KEY?.trim()) {
      throw new Error('Production builds must not include RevenueCat Test Store or development API keys. Remove EXPO_PUBLIC_REVENUECAT_TEST_KEY and EXPO_PUBLIC_REVENUECAT_IOS_DEVELOPMENT_API_KEY from the production environment.');
    }
    const revenueCatIosKey = process.env.EXPO_PUBLIC_REVENUECAT_IOS_API_KEY?.trim();
    const revenueCatAndroidKey = process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY?.trim();
    // EAS's worker platform is authoritative. A platformless local preflight validates both.
    const requireIosKey = validatingIos || !process.env.EAS_BUILD_PLATFORM;
    const requireAndroidKey = !validatingIos;
    if (requireIosKey && !revenueCatIosKey) throw new Error('Production iOS builds require EXPO_PUBLIC_REVENUECAT_IOS_API_KEY.');
    if (requireAndroidKey && !revenueCatAndroidKey) throw new Error('Production Android builds require EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY.');
    if (revenueCatIosKey && !revenueCatIosKey.startsWith('appl_')) throw new Error('Production builds require an App Store RevenueCat public key (appl_) in EXPO_PUBLIC_REVENUECAT_IOS_API_KEY.');
    if (revenueCatAndroidKey && !revenueCatAndroidKey.startsWith('goog_')) throw new Error('Production builds require a Google Play RevenueCat public key (goog_) in EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY.');
  }
  if (internalBuild) {
    if (convexUrl !== 'https://greedy-scorpion-117.convex.cloud') throw new Error('Internal Cubyfit builds must target the development Convex deployment.');
    if (!clerkPublishableKey.startsWith('pk_test_')) throw new Error('Internal Cubyfit builds must use the development Clerk instance.');
    if (process.env.EAS_BUILD === 'true' && !process.env.EXPO_PUBLIC_REVENUECAT_TEST_KEY?.trim().startsWith('test_')) {
      throw new Error('Internal Cubyfit builds require the RevenueCat Test Store public key.');
    }
  }
  if (requiresNativeAdMobConfig && !APP_ID.test(androidAppId ?? '')) throw new Error('GOOGLE_ADMOB_APP_ID must be a valid Android AdMob App ID (with ~).');
  if (requiresNativeAdMobConfig && !UNIT_ID.test(androidInterstitialUnitId ?? '')) throw new Error('GOOGLE_ADMOB_AD_UNIT_ID must be a valid Android interstitial unit ID (with /).');
  if (productionBuild && validatingIos && !internalAdMobTestBuild) {
    if (!APP_ID.test(iosAppId ?? '')) throw new Error('iOS production builds require GOOGLE_ADMOB_IOS_APP_ID to be a valid iOS AdMob App ID (with ~).');
    if (!UNIT_ID.test(iosInterstitialUnitId ?? '')) throw new Error('iOS production builds require GOOGLE_ADMOB_IOS_AD_UNIT_ID to be a valid iOS interstitial ad unit ID (with /).');
    if (appleIosNativeEnabled && !appleIosDeletionRevocationVerified) throw new Error('iOS production builds cannot enable Apple sign-in until its account-deletion token-revocation path is verified.');
  }

  return {
    ...config,
    plugins: [
      // Before expo-widgets: its Xcode mod must create ExpoWidgetsTarget before this one adds the artwork.
      withWidgetBackgrounds,
      ...(config.plugins ?? []),
      withLocalAndroidBuildSettings,
      withAndroidWorkManagerRoomKeepRule,
      withAndroidDevVariant,
      ['react-native-google-mobile-ads', {
        androidAppId: APP_ID.test(androidAppId ?? '') ? androidAppId : ANDROID_SAMPLE_APP_ID,
        // Development and internal iOS builds use Google's published sample
        // App ID. A production iOS worker fails above unless the real iOS App
        // ID is supplied, so a sample identifier cannot reach the App Store.
        iosAppId: internalAdMobTestBuild ? IOS_SAMPLE_APP_ID : iosAppId || IOS_SAMPLE_APP_ID,
        delayAppMeasurementInit: true,
        skAdNetworkItems: IOS_SKAD_NETWORK_IDENTIFIERS,
        // UMP automatically presents the ATT alert only when an IDFA message
        // is published in AdMob Privacy & messaging. This is the iOS purpose
        // description used for that system prompt; declining does not block
        // UMP-permitted non-IDFA ad requests.
        userTrackingUsageDescription: 'Cubyfit uses this device identifier to help deliver and measure ads. You can still use Cubyfit if you choose not to allow tracking.',
      }],
    ],
    extra: {
      ...config.extra,
      admob: {
        androidInterstitialUnitId: UNIT_ID.test(androidInterstitialUnitId ?? '') ? androidInterstitialUnitId : ANDROID_SAMPLE_INTERSTITIAL_UNIT_ID,
        iosInterstitialUnitId,
        internalBuild,
        internalAdMobTestBuild,
        // A release JS bundle must opt in separately before using live units.
        productionBuild,
      },
    },
  };
};
