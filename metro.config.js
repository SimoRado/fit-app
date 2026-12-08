const { getSentryExpoConfig } = require('@sentry/react-native/metro');
const path = require('node:path');

const config = getSentryExpoConfig(__dirname, {
  includeWebReplay: false,
  includeWebFeedback: false,
  enableSourceContextInDevelopment: false,
});

// Limit parallel asset transforms only for local APK builds. The full bundled
// food catalog is retained; everyday Metro development keeps its normal pool.
if (process.env.CUBYFIT_LOCAL_APK_BUILD === 'true') config.maxWorkers = 1;

// The complete OpenNutrition catalog is a verified gzip archive. Treat it as
// a static Expo asset so standalone binaries can initialize the local SQLite
// file without requiring Metro or a network request.
if (!config.resolver.assetExts.includes('gz')) config.resolver.assetExts.push('gz');

// Metro passes Windows paths with backslashes to custom resolvers. Sentry's
// feedback resolver checks these paths using POSIX separators, so it can stub
// @sentry/feedback while leaving the browser wrapper that calls it in the
// bundle. That wrapper then crashes during module loading because its import
// is undefined. Apply the same exclusion to the wrappers after normalizing
// separators, while keeping Sentry's resolver for every other module.
const sentryResolver = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform, oldMetroModuleName) => {
  const origin = String(context.originModulePath ?? '').replace(/\\/g, '/');
  const request = String(oldMetroModuleName ?? moduleName).replace(/\\/g, '/');
  const isBrowserFeedbackWrapper = origin.includes('/@sentry/browser/') &&
    /(?:^|\/)feedback(?:Sync|Async)(?:\.js)?$/i.test(request);

  if (isBrowserFeedbackWrapper) return { type: 'empty' };
  // Sentry 8.28.1 still requests the pre-SDK-58 Router store. Keep route tracing/error context
  // through an app adapter populated by documented Router hooks; no package edits or fake module.
  if (origin.includes('/@sentry/react-native/') && request === 'expo-router/build/global-state/router-store') {
    return { type: 'sourceFile', filePath: path.join(__dirname, 'src/core/sentryRouterCompat.ts') };
  }
  return sentryResolver(context, moduleName, platform, oldMetroModuleName);
};

module.exports = config;
