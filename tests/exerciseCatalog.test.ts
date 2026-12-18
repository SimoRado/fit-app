import { describe, expect, it } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import type { SQLiteDatabase } from 'expo-sqlite';
import catalogRows from '../src/data/catalog/exercises.json';
import sourceAliases from '../src/data/catalog/source-aliases.json';
import { exerciseSearchStatement, fitExerciseId, importExerciseCatalog, normalizeExerciseText } from '../src/data/exerciseCatalog';
import { exerciseDisplayName, exercisePresentation } from '../src/data/exercisePresentation';
import { editorialExercises } from '../src/data/editorialExercises';
import { exerciseSeeds, migrations } from '../src/data/schema';
import version from '../src/data/catalog/version.json';

function database() {
  const sql = new DatabaseSync(':memory:');
  sql.exec('PRAGMA foreign_keys=ON');
  migrations.forEach(migration => sql.exec(migration));
  for (const [id, name] of exerciseSeeds) sql.prepare('INSERT INTO exercises VALUES (?,?,?,0)').run(id, name, id === 'pullup' ? 'reps' : 'weight_reps');
  const adapter = {
    getFirstAsync: async <T>(query: string, ...args: unknown[]) => sql.prepare(query).get(...args as []) as T | null,
    withExclusiveTransactionAsync: async <T>(callback: (transaction: { runAsync: (query: string, ...args: unknown[]) => Promise<unknown> }) => Promise<T>) => {
      sql.exec('BEGIN');
      try {
        const result = await callback({ runAsync: async (query, ...args) => sql.prepare(query).run(...args as []) });
        sql.exec('COMMIT'); return result;
      } catch (error) { sql.exec('ROLLBACK'); throw error; }
    },
  } as unknown as SQLiteDatabase;
  return { sql, adapter };
}
function count(sql: DatabaseSync, table: string) { return (sql.prepare(`SELECT count(*) AS n FROM ${table}`).get() as { n: number }).n; }
function search(sql: DatabaseSync, term = '', muscle = '', equipment = '', category = '') {
  const statement = exerciseSearchStatement(term, muscle, equipment, category);
  return sql.prepare(statement.sql).all(...statement.args as (string | number)[]) as { id: string; name: string; metric: string }[];
}

describe('offline exercise catalog', () => {
  it('imports the source and editorial catalogs without media, preserving IDs and saved references on repeat', async () => {
    const { sql, adapter } = database();
    sql.prepare('INSERT INTO profile VALUES (?,?,?,?,?,?,?,?,?,?,?)').run('owner', 'Alex', '1990-01-01', 175, 80, null, 'Beginner', 'Fitness', '', 'en', 'now');
    sql.prepare('INSERT INTO routines VALUES (?,?,?,?)').run('routine', 'owner', 'Upper', 'now');
    sql.prepare('INSERT INTO routine_exercises VALUES (?,?,?,?)').run('link', 'routine', 'pullup', 0);
    sql.prepare('INSERT INTO workouts (id,owner_id,name,day,started_at,notes,completed,created_at) VALUES (?,?,?,?,?,?,?,?)').run('workout', 'owner', 'Upper', '2026-11-01', '2026-11-01T12:00:00Z', '', 1, 'now');
    sql.prepare('INSERT INTO workout_exercises VALUES (?,?,?,?)').run('worked', 'workout', 'pullup', 0);
    sql.prepare('INSERT INTO workout_sets (id,workout_exercise_id,set_number,reps,weight_kg,duration_sec,note) VALUES (?,?,?,?,?,?,?)').run('set', 'worked', 1, 8, null, null, '');
    await importExerciseCatalog(adapter);
    expect(catalogRows).toHaveLength(1321);
    expect(sourceAliases).toHaveLength(3);
    expect(editorialExercises).toHaveLength(12);
    expect(new Set(editorialExercises.map(row => row.source_id)).size).toBe(12);
    expect(editorialExercises.every(row => !catalogRows.some(source => source.source_id === row.source_id))).toBe(true);
    expect(count(sql, 'exercise_catalog')).toBe(1333);
    expect(count(sql, 'exercise_catalog_sources')).toBe(1336);
    expect(count(sql, 'exercises')).toBe(1342);
    for (const id of exercisePresentation.keys()) expect(sql.prepare('SELECT id FROM exercises WHERE id=?').get(id), id).toBeTruthy();
    expect((sql.prepare('SELECT exercise_id FROM exercise_catalog_sources WHERE source_id=?').get('1628') as { exercise_id: string }).exercise_id).toBe('catalog:0454');
    expect((sql.prepare('SELECT exercise_id FROM exercise_catalog WHERE source_id=?').get('0652') as { exercise_id: string }).exercise_id).toBe('pullup');
    expect((sql.prepare('SELECT exercise_id FROM routine_exercises WHERE id=?').get('link') as { exercise_id: string }).exercise_id).toBe('pullup');
    expect((sql.prepare('SELECT exercise_id FROM workout_exercises WHERE id=?').get('worked') as { exercise_id: string }).exercise_id).toBe('pullup');
    expect(count(sql, 'workout_sets')).toBe(1);
    sql.prepare('INSERT INTO routine_exercises VALUES (?,?,?,?)').run('new-link', 'routine', 'catalog:0001', 1);
    sql.prepare('INSERT INTO workout_exercises VALUES (?,?,?,?)').run('new-worked', 'workout', 'catalog:0001', 1);
    expect((sql.prepare('SELECT exercise_id FROM routine_exercises WHERE id=?').get('new-link') as { exercise_id: string }).exercise_id).toBe('catalog:0001');
    expect((sql.prepare('SELECT exercise_id FROM workout_exercises WHERE id=?').get('new-worked') as { exercise_id: string }).exercise_id).toBe('catalog:0001');
    sql.prepare('UPDATE exercise_catalog_imports SET version=?').run(version.sha256);
    await importExerciseCatalog(adapter);
    expect(count(sql, 'exercise_catalog')).toBe(1333);
    expect(count(sql, 'exercises')).toBe(1342);
    expect(sql.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
    expect(catalogRows.every(row => !('image' in row) && !('gif_url' in row) && !('media_id' in row))).toBe(true);
    sql.close();
  });
  it('searches names, muscles, equipment and categories and retains translated instructions', async () => {
    const { sql, adapter } = database();
    await importExerciseCatalog(adapter);
    expect(search(sql, 'pull up').some(row => row.id === 'pullup')).toBe(true);
    expect(search(sql, 'biceps').length).toBeGreaterThan(0);
    expect(search(sql, 'dumbbell').length).toBeGreaterThan(0);
    expect(search(sql, 'chest').length).toBeGreaterThan(0);
    expect(search(sql, '', 'core').length).toBeGreaterThan(0);
    expect(search(sql, '', '', 'bodyweight').length).toBeGreaterThan(0);
    const detail = sql.prepare('SELECT instructions,instruction_steps,media_uri FROM exercise_catalog WHERE source_id=?').get('0001') as { instructions: string; instruction_steps: string; media_uri: null };
    expect(JSON.parse(detail.instructions).fr.length).toBeGreaterThan(0);
    expect(JSON.parse(detail.instruction_steps).en.length).toBeGreaterThan(0);
    expect(detail.media_uri).toBeNull();
    expect(fitExerciseId('0001', '3/4 sit-up')).toBe('catalog:0001');
    sql.close();
  });
  it('updates on one-character and multiword input with case, punctuation, accents, and name relevance', async () => {
    const { sql, adapter } = database();
    await importExerciseCatalog(adapter);
    const oneCharacter = search(sql, 'l');
    expect(oneCharacter.length).toBeGreaterThan(0);
    expect(exerciseDisplayName(oneCharacter[0]).toLowerCase().startsWith('l')).toBe(true);
    expect(search(sql, 'LAT PULLDOWN')[0].id).toBe('catalog:0198');
    expect(search(sql, 'lat-pulldown')[0].id).toBe('catalog:0198');
    expect(normalizeExerciseText('Crème-brûlée')).toBe('creme brulee');
    expect(search(sql, 'dumbbell press').length).toBeGreaterThan(0);
    sql.close();
  });
  it('combines name search with filters and keeps saved exercise identifiers', async () => {
    const { sql, adapter } = database();
    await importExerciseCatalog(adapter);
    const match = sql.prepare("SELECT muscle_group_key,equipment_key,category FROM exercise_catalog WHERE search_text LIKE 'dumbbell%' LIMIT 1").get() as { muscle_group_key: string; equipment_key: string; category: string };
    expect(match).toBeTruthy();
    const filtered = search(sql, 'dumbbell', match.muscle_group_key, match.equipment_key, match.category);
    expect(filtered.length).toBeGreaterThan(0);
    const saved = filtered[0];
    expect(saved.id).toMatch(/^catalog:\d{4}$/);
    expect(sql.prepare('SELECT id FROM exercises WHERE id=?').get(saved.id)).toBeTruthy();
    sql.close();
  });
  it('can show seed and custom matches before the full local catalog import finishes', () => {
    const { sql } = database();
    sql.prepare('INSERT INTO exercises VALUES (?,?,?,1)').run('user-row', 'Lat Raise Custom', 'weight_reps');
    const statement = exerciseSearchStatement('lat', '', '', '', 60, ['lat']);
    const rows = sql.prepare(statement.sql).all(...statement.args as (string | number)[]) as { id: string; name: string; custom: number }[];
    expect(rows.map(row => row.id)).toContain('lat');
    expect(rows.map(row => row.id)).toContain('user-row');
    expect(rows.every(row => row.id === 'lat' || row.custom === 1)).toBe(true);
    sql.close();
  });
  it('keeps catalog and custom exercises in separate per-account databases', async () => {
    const first = database(); const second = database();
    await importExerciseCatalog(first.adapter); await importExerciseCatalog(second.adapter);
    first.sql.prepare('INSERT INTO exercises VALUES (?,?,?,1)').run('user-exercise', 'My movement', 'reps');
    expect(count(first.sql, 'exercises')).toBe(1343);
    expect(count(second.sql, 'exercises')).toBe(1342);
    expect(second.sql.prepare('SELECT id FROM exercises WHERE id=?').get('user-exercise')).toBeUndefined();
    first.sql.close(); second.sql.close();
  });
  it('balances default browsing, keeps filtered priority and ranks specific searches by name', async () => {
    const { sql, adapter } = database();
    await importExerciseCatalog(adapter);
    const first = search(sql).slice(0, 12);
    expect(first.map(row => row.id)).toEqual(search(sql).slice(0, 12).map(row => row.id));
    expect(first.map(row => row.id)).toContain('catalog:0025');
    expect(first.map(row => row.id)).toContain('catalog:0198');
    expect(first.map(row => row.id)).toContain('catalog:0043');
    const chest = search(sql, '', 'triceps');
    expect(chest[0].id).toBe('catalog:0025');
    expect(chest.every(row => (sql.prepare('SELECT muscle_group_key FROM exercise_catalog WHERE exercise_id=?').get(row.id) as { muscle_group_key: string }).muscle_group_key === 'triceps')).toBe(true);
    expect(search(sql, 'smith decline bench press')[0].id).toBe('catalog:0753');
    expect(search(sql, 'incline dumbbell press')[0].id).toBe('catalog:0314');
    expect(search(sql, 'incline dumbbell bench press')[0].id).toBe('catalog:0314');
    expect(search(sql, 'tricep pushdown')[0].id).toBe('catalog:0200');
    expect(search(sql, 'triceps pushdown')[0].id).toBe('catalog:0200');
    expect(search(sql, 'preacher curl').slice(0, 10).map(row => row.id)).toContain('catalog:0592');
    expect(search(sql, 'lat pull down')[0].id).toBe('catalog:0198');
    expect(search(sql, 'DÉVELOPPÉ COUCHÉ À LA BARRE')[0].id).toBe('catalog:0025');
    expect(search(sql, 'سحب علوي')[0].id).toBe('catalog:0198');
    expect(search(sql, 'bench press', 'triceps', 'dumbbell')[0].id).toBe('catalog:0289');
    sql.close();
  });
  it('shortens labels without collapsing variants or changing saved names and IDs', async () => {
    const { sql, adapter } = database();
    await importExerciseCatalog(adapter);
    const curl = search(sql, 'standing dumbbell biceps curl')[0];
    expect(curl.id).toBe('catalog:0416');
    expect(exerciseDisplayName(curl)).toBe('Dumbbell Curl');
    expect(exerciseDisplayName(curl, 'fr')).toBe('Curl aux haltères');
    expect(exerciseDisplayName(curl, 'ar')).toBe('ثني الذراع بالدمبل');
    expect(exerciseDisplayName(search(sql, 'seated leg curl')[0])).toBe('Seated Leg Curl');
    expect(exerciseDisplayName(search(sql, 'lying leg curl')[0])).toBe('Lying Leg Curl');
    const labels = [...exercisePresentation.values()].map(entry => entry.name);
    expect(new Set(labels).size).toBe(labels.length);
    expect((sql.prepare('SELECT name FROM exercises WHERE id=?').get(curl.id) as { name: string }).name).toBe('dumbbell standing biceps curl');
    expect(exercisePresentation.has(curl.id)).toBe(true);
    sql.prepare('INSERT INTO exercises VALUES (?,?,?,1)').run('my-curl', 'My Curl', 'weight_reps');
    expect(search(sql, 'my curl')[0].id).toBe('my-curl');
    sql.close();
  });
  it('finds and selects all 15 requested movements through the shared picker query', async () => {
    const { sql, adapter } = database();
    await importExerciseCatalog(adapter);
    const requested = [
      ['Chest-Supported Dumbbell Row', 'catalog:0327'],
      ['Standing Barbell Overhead Press', 'catalog:9001'],
      ['Bent-Over Dumbbell Reverse Fly', 'catalog:0378'],
      ['Cable Face Pull', 'catalog:9002'],
      ['EZ-Bar Preacher Curl', 'catalog:9003'],
      ['Straight-Bar Triceps Pushdown', 'catalog:0201'],
      ['EZ-Bar Skull Crusher', 'catalog:9004'],
      ['Bulgarian Split Squat', 'catalog:9005'],
      ['Walking Dumbbell Lunge', 'catalog:9006'],
      ['Barbell Hip Thrust', 'catalog:9007'],
      ['Cable Glute Kickback', 'catalog:9008'],
      ['Hanging Knee Raise', 'catalog:9009'],
      ['Captain’s Chair Knee Raise', 'catalog:9010'],
      ['Side Plank', 'catalog:9011'],
      ['Cable Woodchop', 'catalog:9012'],
    ] as const;
    for (const [name, id] of requested) {
      const row = search(sql, name)[0];
      expect(row?.id, name).toBe(id);
      expect(exerciseDisplayName(row), id).toBe(name);
      expect(exerciseDisplayName(row, 'fr'), id).not.toBe(name);
      expect(exerciseDisplayName(row, 'ar'), id).not.toBe(name);
      expect(search(sql, exerciseDisplayName(row, 'fr')).some(result => result.id === id), id).toBe(true);
      expect(search(sql, exerciseDisplayName(row, 'ar')).some(result => result.id === id), id).toBe(true);
      const detail = sql.prepare('SELECT * FROM exercise_catalog WHERE exercise_id=?').get(id) as { equipment_key: string; muscle_group_key: string; target_muscle: string; secondary_muscles: string; instructions: string; instruction_steps: string; media_uri: null };
      expect(detail?.target_muscle, id).toBeTruthy();
      expect(JSON.parse(detail.secondary_muscles).length, id).toBeGreaterThan(0);
      expect(JSON.parse(detail.instructions).fr, id).toBeTruthy();
      if (Number(id.slice(-4)) >= 9001) expect(JSON.parse(detail.instruction_steps).ar?.length, id).toBeGreaterThan(0);
      expect(search(sql, name, detail.muscle_group_key, detail.equipment_key).some(result => result.id === id), id).toBe(true);
      expect(detail.media_uri, id).toBeNull();
    }
    expect(search(sql, 'side plank')[0].metric).toBe('duration');
    expect(search(sql, 'hanging knee raise')[0].id).not.toBe(search(sql, 'captains chair knee raise')[0].id);
    expect(search(sql, 'ez bar preacher curl')[0].id).not.toBe('catalog:0070');
    expect(search(sql, 'straight bar tricep push down')[0].id).toBe('catalog:0201');
    expect(search(sql, 'rope triceps pushdown')[0].id).toBe('catalog:0200');
    sql.close();
  });
});
