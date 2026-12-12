import { habitHistorySyncTables, habitProgressSyncTables, nutritionSyncTables, syncDeletionIntentMigration, syncMigration, syncTriggers } from './syncSchema';

export const migrations = [
  `CREATE TABLE IF NOT EXISTS profile (id TEXT PRIMARY KEY, name TEXT NOT NULL, birth_date TEXT NOT NULL, height_cm REAL NOT NULL, start_weight REAL NOT NULL, target_weight REAL, experience TEXT NOT NULL, fitness_goal TEXT NOT NULL, growth_goals TEXT NOT NULL, language TEXT NOT NULL, completed_at TEXT NOT NULL);
   CREATE TABLE IF NOT EXISTS habits (id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES profile(id) ON DELETE CASCADE, name TEXT NOT NULL, description TEXT NOT NULL, category TEXT NOT NULL, icon TEXT NOT NULL, frequency TEXT NOT NULL, days TEXT NOT NULL, weekly_target INTEGER NOT NULL, start_date TEXT NOT NULL, archived INTEGER NOT NULL DEFAULT 0, reminder_time TEXT, created_at TEXT NOT NULL);
   CREATE TABLE IF NOT EXISTS habit_completions (id TEXT PRIMARY KEY, habit_id TEXT NOT NULL REFERENCES habits(id) ON DELETE CASCADE, day TEXT NOT NULL, created_at TEXT NOT NULL, UNIQUE(habit_id,day));
   CREATE TABLE IF NOT EXISTS missions (id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES profile(id) ON DELETE CASCADE, title TEXT NOT NULL, type TEXT NOT NULL, target INTEGER NOT NULL, period TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL);
   CREATE TABLE IF NOT EXISTS mission_completions (id TEXT PRIMARY KEY, mission_id TEXT NOT NULL REFERENCES missions(id) ON DELETE CASCADE, day TEXT NOT NULL, UNIQUE(mission_id,day));
   CREATE TABLE IF NOT EXISTS weights (id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES profile(id) ON DELETE CASCADE, day TEXT NOT NULL, kg REAL NOT NULL, note TEXT NOT NULL, created_at TEXT NOT NULL);
   CREATE TABLE IF NOT EXISTS measurements (id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES profile(id) ON DELETE CASCADE, day TEXT NOT NULL, type TEXT NOT NULL, value REAL NOT NULL, unit TEXT NOT NULL);
   CREATE TABLE IF NOT EXISTS exercises (id TEXT PRIMARY KEY, name TEXT NOT NULL, metric TEXT NOT NULL, custom INTEGER NOT NULL DEFAULT 0);
   CREATE TABLE IF NOT EXISTS workouts (id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES profile(id) ON DELETE CASCADE, name TEXT NOT NULL, day TEXT NOT NULL, started_at TEXT NOT NULL, duration_min INTEGER, notes TEXT NOT NULL, completed INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL);
   CREATE TABLE IF NOT EXISTS workout_exercises (id TEXT PRIMARY KEY, workout_id TEXT NOT NULL REFERENCES workouts(id) ON DELETE CASCADE, exercise_id TEXT NOT NULL REFERENCES exercises(id), position INTEGER NOT NULL);
   CREATE TABLE IF NOT EXISTS workout_sets (id TEXT PRIMARY KEY, workout_exercise_id TEXT NOT NULL REFERENCES workout_exercises(id) ON DELETE CASCADE, set_number INTEGER NOT NULL, reps INTEGER, weight_kg REAL, duration_sec INTEGER, note TEXT NOT NULL);
   CREATE TABLE IF NOT EXISTS routines (id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES profile(id) ON DELETE CASCADE, name TEXT NOT NULL, created_at TEXT NOT NULL);
   CREATE TABLE IF NOT EXISTS routine_exercises (id TEXT PRIMARY KEY, routine_id TEXT NOT NULL REFERENCES routines(id) ON DELETE CASCADE, exercise_id TEXT NOT NULL REFERENCES exercises(id), position INTEGER NOT NULL);
   CREATE TABLE IF NOT EXISTS rest_days (owner_id TEXT NOT NULL REFERENCES profile(id) ON DELETE CASCADE, day TEXT NOT NULL, PRIMARY KEY(owner_id,day));
   CREATE TABLE IF NOT EXISTS favorites (card_id TEXT NOT NULL, owner_id TEXT NOT NULL REFERENCES profile(id) ON DELETE CASCADE, PRIMARY KEY(card_id,owner_id));
   CREATE TABLE IF NOT EXISTS preferences (key TEXT PRIMARY KEY, value TEXT NOT NULL);
   CREATE TABLE IF NOT EXISTS notification_schedules (key TEXT PRIMARY KEY, notification_id TEXT NOT NULL);`,
  `ALTER TABLE notification_schedules ADD COLUMN config TEXT NOT NULL DEFAULT '';`,
  `ALTER TABLE workout_sets ADD COLUMN completed INTEGER NOT NULL DEFAULT 1;`,
  syncMigration,
  `CREATE TABLE IF NOT EXISTS nutrition_preferences (owner_id TEXT PRIMARY KEY REFERENCES profile(id) ON DELETE CASCADE, enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0,1)));
   CREATE TABLE IF NOT EXISTS nutrition_targets (id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES profile(id) ON DELETE CASCADE, effective_day TEXT NOT NULL, kcal REAL NOT NULL CHECK(kcal>0 AND kcal<=10000), protein REAL NOT NULL CHECK(protein>=0 AND protein<=2000), carbs REAL NOT NULL CHECK(carbs>=0 AND carbs<=2000), fat REAL NOT NULL CHECK(fat>=0 AND fat<=2000), created_at TEXT NOT NULL);
   CREATE UNIQUE INDEX IF NOT EXISTS nutrition_targets_day ON nutrition_targets(owner_id,effective_day);
   CREATE TABLE IF NOT EXISTS custom_foods (id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES profile(id) ON DELETE CASCADE, name TEXT NOT NULL, kcal_100 REAL NOT NULL CHECK(kcal_100>=0 AND kcal_100<=10000), protein_100 REAL NOT NULL CHECK(protein_100>=0 AND protein_100<=2000), carbs_100 REAL NOT NULL CHECK(carbs_100>=0 AND carbs_100<=2000), fat_100 REAL NOT NULL CHECK(fat_100>=0 AND fat_100<=2000), created_at TEXT NOT NULL);
   CREATE INDEX IF NOT EXISTS custom_foods_name ON custom_foods(owner_id,name);
   CREATE TABLE IF NOT EXISTS food_entries (id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES profile(id) ON DELETE CASCADE, food_id TEXT REFERENCES custom_foods(id) ON DELETE SET NULL, day TEXT NOT NULL, meal TEXT NOT NULL CHECK(meal IN ('breakfast','lunch','dinner','snacks')), name TEXT NOT NULL, grams REAL, kcal REAL NOT NULL CHECK(kcal>=0 AND kcal<=10000), protein REAL NOT NULL CHECK(protein>=0 AND protein<=2000), carbs REAL NOT NULL CHECK(carbs>=0 AND carbs<=2000), fat REAL NOT NULL CHECK(fat>=0 AND fat<=2000), kcal_100 REAL, protein_100 REAL, carbs_100 REAL, fat_100 REAL, created_at TEXT NOT NULL);
   CREATE INDEX IF NOT EXISTS food_entries_day ON food_entries(owner_id,day);
   ${syncTriggers(nutritionSyncTables)}`,
  `ALTER TABLE workouts ADD COLUMN session_status TEXT NOT NULL DEFAULT 'draft' CHECK(session_status IN ('draft','running','paused','completed'));
   ALTER TABLE workouts ADD COLUMN elapsed_seconds INTEGER NOT NULL DEFAULT 0 CHECK(elapsed_seconds>=0);
   ALTER TABLE workouts ADD COLUMN running_since_ms INTEGER;
   ALTER TABLE workouts ADD COLUMN paused_since_ms INTEGER;
   ALTER TABLE workouts ADD COLUMN paused_seconds INTEGER NOT NULL DEFAULT 0 CHECK(paused_seconds>=0);
   ALTER TABLE workouts ADD COLUMN finished_at_ms INTEGER;
   UPDATE workouts SET session_status='completed', elapsed_seconds=max(0,COALESCE(duration_min,0))*60 WHERE completed=1;
   CREATE UNIQUE INDEX IF NOT EXISTS one_open_workout_per_owner ON workouts(owner_id) WHERE session_status IN ('running','paused');`,
  `ALTER TABLE habits ADD COLUMN habit_type TEXT NOT NULL DEFAULT 'boolean' CHECK(habit_type IN ('boolean','quantity'));
   ALTER TABLE habits ADD COLUMN target_value REAL NOT NULL DEFAULT 1 CHECK(target_value>0 AND target_value<=1000000);
   ALTER TABLE habits ADD COLUMN unit TEXT NOT NULL DEFAULT '';
   ALTER TABLE habits ADD COLUMN increment REAL NOT NULL DEFAULT 1 CHECK(increment>0 AND increment<=1000000);
   ALTER TABLE habits ADD COLUMN reminder_enabled INTEGER NOT NULL DEFAULT 0 CHECK(reminder_enabled IN (0,1));
   ALTER TABLE habits ADD COLUMN reminder_times TEXT NOT NULL DEFAULT '[]';
   ALTER TABLE habits ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0;
   UPDATE habits SET reminder_enabled=1,reminder_times=json_array(reminder_time) WHERE reminder_time IS NOT NULL AND reminder_time<>'';
   UPDATE habits SET category='Other' WHERE trim(category)='';
   UPDATE habits SET sort_order=(SELECT count(*) FROM habits AS older WHERE older.owner_id=habits.owner_id AND (older.created_at>habits.created_at OR (older.created_at=habits.created_at AND older.id>habits.id)));
   CREATE TABLE habit_progress (id TEXT PRIMARY KEY,habit_id TEXT NOT NULL REFERENCES habits(id) ON DELETE CASCADE,day TEXT NOT NULL,amount REAL NOT NULL CHECK(amount>=0 AND amount<=100000000),target_snapshot REAL NOT NULL CHECK(target_snapshot>0),unit_snapshot TEXT NOT NULL,updated_at TEXT NOT NULL,UNIQUE(habit_id,day));
   CREATE INDEX habit_progress_day ON habit_progress(habit_id,day);
   ${syncTriggers(habitProgressSyncTables)}`,
  `CREATE TABLE IF NOT EXISTS exercise_catalog (exercise_id TEXT PRIMARY KEY REFERENCES exercises(id), source_id TEXT NOT NULL UNIQUE, category TEXT NOT NULL, body_part TEXT NOT NULL, equipment TEXT NOT NULL, equipment_key TEXT NOT NULL, muscle_group TEXT NOT NULL, muscle_group_key TEXT NOT NULL, target_muscle TEXT NOT NULL, secondary_muscles TEXT NOT NULL, instructions TEXT NOT NULL, instruction_steps TEXT NOT NULL, search_text TEXT NOT NULL, media_uri TEXT);
   CREATE INDEX IF NOT EXISTS exercise_catalog_muscle ON exercise_catalog(muscle_group_key);
   CREATE INDEX IF NOT EXISTS exercise_catalog_equipment ON exercise_catalog(equipment_key);
   CREATE INDEX IF NOT EXISTS exercise_catalog_category ON exercise_catalog(category);
   CREATE TABLE IF NOT EXISTS exercise_catalog_sources (source_id TEXT PRIMARY KEY, exercise_id TEXT NOT NULL REFERENCES exercises(id));
   CREATE TABLE IF NOT EXISTS exercise_catalog_imports (source TEXT PRIMARY KEY, version TEXT NOT NULL);`,
  `ALTER TABLE food_entries ADD COLUMN catalog_food_id TEXT;`,
  `CREATE TABLE IF NOT EXISTS sync_failures (kind TEXT NOT NULL, record_id TEXT NOT NULL, operation_id TEXT NOT NULL, category TEXT NOT NULL, detail TEXT NOT NULL, attempts INTEGER NOT NULL, next_retry_at INTEGER NOT NULL, PRIMARY KEY(kind,record_id,operation_id));
   CREATE TABLE IF NOT EXISTS sync_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);`,
  // Habits History: one compact, frozen snapshot per local day (see core/habitHistory.ts).
  // Additive only — existing habits, completions and progress are untouched.
  `CREATE TABLE IF NOT EXISTS habit_days (id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES profile(id) ON DELETE CASCADE, day TEXT NOT NULL,
     status TEXT NOT NULL CHECK(status IN ('open','final')), source TEXT NOT NULL CHECK(source IN ('tracked','reconstructed')),
     eligible INTEGER NOT NULL CHECK(eligible>=0), completed INTEGER NOT NULL CHECK(completed>=0 AND completed<=eligible),
     percent REAL NOT NULL CHECK(percent>=0 AND percent<=100), items TEXT NOT NULL, updated_at TEXT NOT NULL, UNIQUE(owner_id,day));
   ${syncTriggers(habitHistorySyncTables)}`,
  `CREATE TABLE IF NOT EXISTS sync_conflicts (kind TEXT NOT NULL, record_id TEXT NOT NULL, payload TEXT, revision INTEGER NOT NULL, deleted INTEGER NOT NULL, updated_at INTEGER NOT NULL, PRIMARY KEY(kind,record_id));`,
  syncDeletionIntentMigration,
  `CREATE TABLE workout_rest_timers (workout_id TEXT PRIMARY KEY REFERENCES workouts(id) ON DELETE CASCADE, owner_id TEXT NOT NULL REFERENCES profile(id) ON DELETE CASCADE, ends_at_ms INTEGER NOT NULL CHECK(ends_at_ms>0));`,
  // Overall calendar and existing completed-workout reads need indexed day and set lookups.
  `CREATE INDEX IF NOT EXISTS workouts_owner_day ON workouts(owner_id,day);
   CREATE INDEX IF NOT EXISTS workout_exercises_workout ON workout_exercises(workout_id);
   CREATE INDEX IF NOT EXISTS workout_sets_exercise_completed ON workout_sets(workout_exercise_id,completed);`,
  // Record the prior device choice once. A prior explicit local-only choice needs a
  // separate privacy transition; later app launches must never reinterpret it.
  `INSERT OR IGNORE INTO sync_meta(key,value) SELECT 'automatic_sync_legacy_choice',choice FROM sync_control WHERE id=1;
   INSERT OR IGNORE INTO sync_meta(key,value) VALUES ('automatic_sync_migration_version','1');`,
] as const;

/**
 * Every table holding this account's personal records or sync bookkeeping, children before
 * parents. "Delete this account's local data" removes all of them explicitly: the serialized
 * writer connection runs with foreign keys OFF, so ON DELETE CASCADE never fires there.
 * Custom exercises are deleted separately (the built-in seeds stay).
 * Kept on purpose: exercise catalog tables, built-in exercises, `sync_control` and transaction context.
 * tests/local-data-clear.test.ts fails if a new table is added to neither list.
 */
export const accountDataTables = [
  'habit_progress', 'habit_completions', 'habit_days', 'habits',
  'mission_completions', 'missions',
  'workout_sets', 'workout_exercises', 'workout_rest_timers', 'workouts',
  'routine_exercises', 'routines',
  'weights', 'measurements', 'rest_days', 'favorites',
  'food_entries', 'custom_foods', 'nutrition_targets', 'nutrition_preferences',
  'notification_schedules', 'preferences', 'profile',
  'sync_outbox', 'sync_versions', 'sync_failures', 'sync_conflicts', 'sync_meta', 'sync_delete_intents',
] as const;
export const retainedLocalTables = ['exercises', 'exercise_catalog', 'exercise_catalog_imports', 'exercise_catalog_sources', 'sync_control', 'sync_operation_context'] as const;

export const exerciseSeeds: readonly [string, string][] = [
  ['bench', 'Bench Press'], ['squat', 'Squat'], ['deadlift', 'Deadlift'],
  ['shoulder', 'Shoulder Press'], ['curl', 'Biceps Curl'], ['pullup', 'Pull-Up'],
  ['lat', 'Lat Pulldown'], ['legpress', 'Leg Press'], ['plank', 'Plank'], ['running', 'Running'],
];
