// The opt-in SQLite export entry is restricted to Metro development sessions and loads no app
// authentication, subscription, sync, or database migration code. The normal Expo Router entry
// remains unchanged when the task-specific flag is absent.
if (__DEV__ && process.env.EXPO_PUBLIC_CUBYFIT_SQLITE_EXPORT_ONLY === '1') {
  const { registerRootComponent } = require('expo');
  const SQLiteExportOnly = require('./src/dev/SQLiteExportOnly').default;
  registerRootComponent(SQLiteExportOnly);
} else {
  // Initialize monitoring before Expo Router loads application modules.
  require('./src/core/monitoring');
  require('expo-router/entry');
}
