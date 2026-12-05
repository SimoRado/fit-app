/**
 * Workout widget data: Train-calendar week (Monday-first, done/planned/missed/rest, one count per
 * day), real exercise previews and set summaries, states, navigation-only links, privacy, account
 * isolation, the four Volt/Lotus palettes, and the asset-catalog plugin that bundles the artwork.
 */
import { mkdtempSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { encodeRoutineTargets, type TargetSet } from '../src/core/routineDraft';
import type { Exercise, Routine, RoutineExercise, Workout } from '../src/core/types';
import { buildWidgetSnapshots, neutralSnapshots, validWidgetUrl, validateSnapshots, type WidgetInput } from '../src/widgets/model';
import { resolveWidgetPalette, widgetTheme } from '../src/widgets/widgetDesign';
import { routineInitial, setSummary } from '../src/widgets/workoutDesign';

const req = createRequire(join(process.cwd(), 'package.json'));
const day = '2026-12-04'; // a Friday; its Monday-first week is 30 Nov – 6 Dec
const owner = 'profile-one';
const weekday = (d: string) => new Date(`${d}T12:00:00`).getDay();
const routine = (id: string, name: string, ownerId = owner): Routine => ({ id, owner_id: ownerId, name, created_at: '2026-01-01' });
const workout = (id: string, on: string, name: string, partial: Partial<Workout> = {}): Workout => ({ id, owner_id: owner, name, day: on, started_at: `${on}T08:00:00`, duration_min: 50, notes: '', completed: 1, created_at: on, session_status: 'completed', ...partial });
const ex = (id: string, name: string, metric: Exercise['metric']): Exercise => ({ id, name, metric, custom: 0 });
const t = (reps: number | null, kg: number | null = null, sec: number | null = null): TargetSet => ({ reps, weightKg: kg, durationSec: sec });

const exercises = [ex('bench', 'Bench Press', 'weight_reps'), ex('incline', 'Incline Dumbbell Press', 'weight_reps'), ex('plank', 'Plank', 'duration'), ex('pushup', 'Push-up', 'reps'), ex('triceps', 'Triceps Pushdown', 'weight_reps'), ex('squat', 'Squat', 'weight_reps')];
const push = routine('push', 'Push Day');
const legs = routine('legs', 'Legs');
const pushLinks: RoutineExercise[] = ['bench', 'incline', 'plank', 'pushup', 'triceps'].map((exercise_id, position) => ({ id: `p${position}`, routine_id: 'push', exercise_id, position }));
const legsLinks: RoutineExercise[] = [{ id: 'l0', routine_id: 'legs', exercise_id: 'squat', position: 0 }];
const pushTargets = encodeRoutineTargets([
  { exerciseId: 'bench', sets: [t(12, 40), t(12, 40), t(12, 40)] },
  { exerciseId: 'incline', sets: [t(8, 18), t(10, 20), t(12, 20)] },
  { exerciseId: 'plank', sets: [t(null, null, 45), t(null, null, 45), t(null, null, 45)] },
  { exerciseId: 'pushup', sets: [t(15), t(15), t(15)] },
  { exerciseId: 'triceps', sets: [] },
]);
// Mon push, Wed legs, Fri push, Sat rest (weekly plan).
const plan = [{ weekday: 1, kind: 'routine', routineId: 'push' }, { weekday: 3, kind: 'routine', routineId: 'legs' }, { weekday: 5, kind: 'routine', routineId: 'push' }, { weekday: 6, kind: 'rest' }];
const preferences = [{ key: 'training.weekly-plan.v1', value: JSON.stringify(plan) }, { key: 'training.routine-sets.v1:push', value: pushTargets }];
// Monday: two sessions (counts once). Tuesday: an unplanned session. Wednesday: missed. Earlier week: one session.
const history = [workout('m1', '2026-11-30', 'Push Day'), workout('m2', '2026-11-30', 'Push Day', { started_at: '2026-11-30T18:00:00' }), workout('tu', '2026-12-01', 'Cardio'), workout('old', '2026-11-25', 'Legs')];
const input = (changes: Partial<WidgetInput> = {}): WidgetInput => ({
  day, language: 'en', style: 'volt', appearance: 'shore', showData: true, showNames: true, ownerId: owner, isPremium: false,
  habits: [], completions: [], progress: [], foods: [], nutritionTarget: null, workouts: history, openWorkout: null,
  routines: [push, legs], routineLinks: [...pushLinks, ...legsLinks], exercises, preferences, restDays: [], deck: null,
  ...changes,
});
const snap = (changes: Partial<WidgetInput> = {}) => buildWidgetSnapshots(input(changes)).workout;

describe('this week (Train calendar rules)', () => {
  it('Monday-first days with done / missed / today / rest / open states and routine initials', () => {
    expect(weekday(day)).toBe(5);
    const out = snap();
    expect(out.week.map(d => d.label)).toEqual(['M', 'T', 'W', 'T', 'F', 'S', 'S']);
    expect(out.week.map(d => [d.mark, d.letter])).toEqual([['done', 'P'], ['done', 'C'], ['missed', 'L'], ['open', ''], ['today', 'P'], ['rest', ''], ['open', '']]);
  });

  it('counts planned days done once each, ignores unplanned extras in "of planned", never divides by zero', () => {
    const out = snap();
    expect([out.weekBold, out.weekRest, out.weekCount, out.weekRatio]).toEqual(['1 of 3', 'sessions', '1/3', 1 / 3]);
    const noPlan = snap({ preferences: [] });
    expect([noPlan.weekBold, noPlan.weekRest, noPlan.weekCount, noPlan.weekRatio]).toEqual(['2', 'sessions', '2', 0]);
  });

  it('rolls over with the local week: next Monday starts a fresh week', () => {
    const monday = buildWidgetSnapshots(input({ day: '2026-12-07' })).workout;
    expect(monday.week[0]).toMatchObject({ mark: 'today', letter: 'P' });
    expect(monday.week.slice(1).every(d => d.mark !== 'done')).toBe(true);
    expect(monday.weekBold).toBe('0 of 3');
  });

  it('localizes weekday labels (French, Arabic) and keeps a letter for custom names', () => {
    expect(snap({ language: 'fr' }).week.map(d => d.label)).toEqual(['L', 'M', 'M', 'J', 'V', 'S', 'D']);
    expect(snap({ language: 'ar' }).rtl).toBe(true);
    expect([routineInitial('élan matinal', 'fr'), routineInitial('💪 Upper', 'en'), routineInitial('💪', 'en'), routineInitial('ظهر', 'ar')]).toEqual(['É', 'U', '', 'ظ']);
  });
});

describe('today: planned routine, exercise preview and summaries', () => {
  it('shows the real routine, counts, four exercises in order and the overflow', () => {
    const out = snap();
    expect([out.phase, out.name, out.summary, out.action]).toEqual(['planned', 'Push Day', '5 exercises · 13 sets', 'Start']);
    expect(out.preview).toEqual([
      { n: '1', name: 'Bench Press', detail: '3 × 12 · 40 kg' },
      { n: '2', name: 'Incline Dumbbell Press', detail: '3 × 8–12 · 18–20 kg' },
      { n: '3', name: 'Plank', detail: '3 × 45 s' },
      { n: '4', name: 'Push-up', detail: '3 × 15' },
    ]);
    expect(out.more).toBe('+1 more · Triceps Pushdown');
    expect(out.last).toBe('last: Cardio, 3 days ago');
  });

  it('set summaries never invent values', () => {
    const f = (value: number, digits = 0) => new Intl.NumberFormat('en-US', { maximumFractionDigits: digits }).format(value);
    const words = { set: 'set', sets: 'sets' };
    expect(setSummary([], 'weight_reps', f, words)).toBe('');
    expect(setSummary([t(null), t(null)], 'weight_reps', f, words)).toBe('2 sets');
    expect(setSummary([t(10, 20), t(10, null)], 'weight_reps', f, words)).toBe('2 × 10');
    expect(setSummary([t(10, 0), t(10, 0)], 'weight_reps', f, words)).toBe('2 × 10');
    expect(setSummary([t(8, 22.5)], 'weight_reps', f, words)).toBe('1 × 8 · 22.5 kg');
    expect(setSummary([t(null, null, 90), t(null, null, 120)], 'duration', f, words)).toBe('2 × 1:30–2 min');
    expect(setSummary([t(12, 50)], 'reps', f, words)).toBe('1 × 12');
  });

  it('more than five exercises shows a count instead of a name', () => {
    const extra: RoutineExercise[] = [...pushLinks, { id: 'p5', routine_id: 'push', exercise_id: 'squat', position: 5 }];
    expect(snap({ routineLinks: [...extra, ...legsLinks] }).more).toBe('+2 more exercises');
  });
});

describe('states and navigation-only links', () => {
  it('planned → routine details link; never the session-starting workout form', () => {
    const out = snap();
    expect(out.url).toBe('betterday:///workouts?routine=push');
    for (const s of [out, snap({ workouts: [...history, workout('done', day, 'Push Day')] }), snap({ openWorkout: { ...workout('live', day, 'Push Day', { completed: 0, session_status: 'running' }) } })]) {
      expect(s.url).not.toContain('workout-form');
      expect(validWidgetUrl(s.url)).toBe(true);
    }
  });

  it('completed → View the finished workout; active / paused → Resume the same session', () => {
    const done = snap({ workouts: [...history, workout('done', day, 'Push Day')] });
    expect([done.phase, done.action, done.url, done.week[4].mark]).toEqual(['completed', 'View', 'betterday:///workouts?workout=done', 'done']);
    const live = snap({ openWorkout: workout('live', day, 'Push Day', { completed: 0, session_status: 'running' }) });
    expect([live.phase, live.action, live.url, live.week[4].mark]).toEqual(['active', 'Resume', 'betterday:///workouts?session=live', 'active']);
    expect(snap({ openWorkout: workout('live', day, 'Push Day', { completed: 0, session_status: 'paused' }) }).phase).toBe('paused');
  });

  it('rest day, nothing planned and no routines', () => {
    const rest = snap({ restDays: [day] });
    expect([rest.phase, rest.name, rest.action, rest.url, rest.preview]).toEqual(['rest', 'Rest day', '', 'betterday:///workouts', []]);
    expect(rest.week[4].mark).toBe('rest');
    const none = snap({ preferences: [{ key: 'training.weekly-plan.v1', value: JSON.stringify(plan.filter(p => p.weekday !== 5)) }] });
    expect([none.phase, none.name, none.action, none.url]).toEqual(['none', 'No workout planned', 'Open', 'betterday:///workouts']);
    const empty = snap({ routines: [], routineLinks: [], workouts: [], preferences: [] });
    expect([empty.phase, empty.name, empty.action, empty.url]).toEqual(['noRoutines', 'No routines yet', 'Create', 'betterday:///routine-form']);
  });

  it('a deleted, foreign or malformed routine falls back to the plain Train tab', () => {
    const foreign = snap({ routines: [routine('push', 'Push Day', 'someone-else'), legs] });
    expect(foreign.url).toBe('betterday:///workouts');
    expect(foreign.name).not.toBe('Push Day');
    const odd = routine('bad id/../x', 'Odd');
    const malformed = snap({ routines: [odd], preferences: [{ key: 'training.weekly-plan.v1', value: JSON.stringify([{ weekday: 5, kind: 'routine', routineId: odd.id }]) }] });
    expect(malformed.url).toBe('betterday:///workouts');
    expect(validateSnapshots(buildWidgetSnapshots(input({ routines: [odd], preferences: [{ key: 'training.weekly-plan.v1', value: JSON.stringify([{ weekday: 5, kind: 'routine', routineId: odd.id }]) }] })))).toBe(true);
    expect(validWidgetUrl('betterday:///workouts?routine=a&session=b')).toBe(false);
    expect(validWidgetUrl('betterday:///workout-form?routine=push')).toBe(false);
  });

  it('the Train tab only opens owned routine details or the same session; no session is created', () => {
    const screen = readFileSync('src/app/(tabs)/workouts.tsx', 'utf8');
    const handler = screen.slice(screen.indexOf('Workout widget links'), screen.indexOf('}, [loaded, linkRoutine'));
    expect(handler).toContain('routines.find(item => item.id === linkRoutine)');
    expect(handler).toContain('setRoutineDetails(found)');
    expect(handler).toContain("openWorkout?.id === linkSession");
    expect(handler).toContain("params: { session: linkSession }");
    expect(handler).toContain("params: { id: linkWorkout }");
    // Never the bare form (which begins a session) and never the routine-start param.
    expect(handler).not.toMatch(/params: \{ routine/);
    expect(handler).not.toContain('beginWorkoutSession');
  });

  it('the routine details sheet the widget opens offers the existing Start workout path', () => {
    const screen = readFileSync('src/app/(tabs)/workouts.tsx', 'utf8');
    const sheet = screen.slice(screen.indexOf('<BottomSheet visible={!!routineDetails}'), screen.indexOf('</BottomSheet>', screen.indexOf('<BottomSheet visible={!!routineDetails}')));
    // The session starts only when the user presses this button (same startRoutine as the Today card).
    expect(sheet).toContain('<Button title="Start workout" onPress={() => close(() => startRoutine(routineDetails))}/>');
    expect(sheet).toContain('linksOf(routineDetails.id).length > 0 &&');
  });
});

describe('privacy and isolation', () => {
  it('names hidden: no routine, exercise or session names, weights or initials', () => {
    const out = snap({ showNames: false });
    const json = JSON.stringify(out);
    for (const text of ['Push Day', 'Bench', 'Cardio', 'Legs', '40 kg']) expect(json).not.toContain(text);
    expect([out.name, out.preview, out.more, out.last]).toEqual(['Workout planned', [], '', 'last: 3 days ago']);
    expect(out.week.every(d => d.letter === '')).toBe(true);
    expect(out.summary).toBe('5 exercises · 13 sets');
  });

  it('hidden daily data, signed out and stale snapshots carry no workout data', () => {
    for (const out of [snap({ showData: false }), neutralSnapshots('signedOut', day).workout, neutralSnapshots('stale', day, 'ar').workout]) {
      expect([out.week, out.preview, out.weekBold, out.lockTitle, out.url]).toEqual([[], [], '', '', 'betterday:///workouts']);
    }
  });

  it('another account’s sessions and open workout are ignored', () => {
    const theirs = { ...workout('x', day, 'Secret'), owner_id: 'other' };
    const out = snap({ workouts: [...history, theirs], openWorkout: { ...workout('y', day, 'Secret', { completed: 0, session_status: 'running' }), owner_id: 'other' } });
    expect(out.phase).toBe('planned');
    expect(JSON.stringify(out)).not.toContain('Secret');
  });
});

describe('lock screen copy', () => {
  it('title, exercise count and weekly progress; rest and no-plan stay short', () => {
    const out = snap();
    expect([out.lockTitle, out.lockLine]).toEqual(['Push Day', '5 exercises · 1 of 3 done this week']);
    // A one-off rest day today removes it from the planned count.
    expect(snap({ restDays: [day] }).lockLine).toBe('1 of 2 done this week');
  });
});

describe('palettes and artwork', () => {
  it('four variants keep light text on a rich surface with the reference accents', () => {
    const want = { volt: { light: ['#DFFF1F', '#0B1446'], dark: ['#DFFF1F', '#0B1446'] }, lotus: { light: ['#FFFFFF', '#7E30E1'], dark: ['#E26EE5', '#FFFFFF'] } } as const;
    for (const style of ['volt', 'lotus'] as const) for (const appearance of ['shore', 'deep'] as const) for (const scheme of ['light', 'dark'] as const) {
      const palette = resolveWidgetPalette(widgetTheme(style, appearance), scheme);
      expect(palette.wFg).toBe('#FFFFFF');
      expect([palette.wAccent, palette.wOnAccent]).toEqual(want[style][scheme]);
      expect(palette.wStart).not.toBe('#FFFFFF');
    }
  });

  it('eight optimized backgrounds exist (2:1 medium, 1:1 large) and the originals are kept', () => {
    const optimized = readdirSync('assets/widgets/workout/optimized').sort();
    expect(optimized).toEqual(['Lotus', 'Volt'].flatMap(s => ['Dark', 'Light'].flatMap(a => ['Large', 'Medium'].map(f => `Workout${s}${a}${f}.jpg`))).sort());
    for (const file of optimized) expect(statSync(join('assets/widgets/workout/optimized', file)).size).toBeLessThan(120_000);
    expect(readdirSync('assets/widgets/workout/source')).toHaveLength(8);
  });

  it('the config plugin writes an asset catalog and adds it to the widget extension only', () => {
    const plugin = req('./plugins/withWidgetBackgrounds.js') as { writeCatalog: (root: string, ios: string) => string[]; addCatalogToTarget: (project: unknown) => void; CATALOG: string };
    const ios = mkdtempSync(join(tmpdir(), 'cubyfit-ios-'));
    expect(plugin.writeCatalog(process.cwd(), ios)).toHaveLength(17);
    expect(readdirSync(join(ios, 'ExpoWidgetsTarget', plugin.CATALOG)).filter(name => name.endsWith('.imageset'))).toHaveLength(17);
    expect(JSON.parse(readFileSync(join(ios, 'ExpoWidgetsTarget', plugin.CATALOG, 'WorkoutVoltLightMedium.imageset', 'Contents.json'), 'utf8')).images[0].filename).toBe('WorkoutVoltLightMedium.jpg');

    // Replay expo-widgets' own target setup on a minimal project, then apply the plugin twice.
    const xcode = req(req.resolve('xcode', { paths: [req.resolve('@expo/config-plugins')] }));
    const project = xcode.project(join(process.cwd(), 'tests/fixtures/minimal-ios.pbxproj')); project.parseSync();
    const b = (name: string) => req(`expo-widgets/plugin/build/ios/xcode/${name}`)[name];
    const list = b('addXCConfigurationList')(project, { targetName: 'ExpoWidgetsTarget', bundleIdentifier: 'com.bettereveryday.fitness.ExpoWidgetsTarget', deploymentTarget: '17.0', marketingVersion: '1', currentProjectVersion: '1' });
    const product = b('addProductFile')(project, { targetName: 'ExpoWidgetsTarget', groupName: 'Embed Foundation Extensions' });
    const target = b('addToPbxNativeTargetSection')(project, { targetName: 'ExpoWidgetsTarget', targetUuid: project.generateUuid(), productFile: product, xCConfigurationList: list });
    b('addToPbxProjectSection')(project, target);
    b('addBuildPhases')(project, { targetUuid: target.uuid, groupName: 'Embed Foundation Extensions', productFile: product, widgetFiles: ['index.swift'], resourceFileRefs: [] });
    b('addPbxGroup')(project, { targetName: 'ExpoWidgetsTarget', widgetFiles: ['index.swift'] });
    plugin.addCatalogToTarget(project);
    plugin.addCatalogToTarget(project);
    const objects = project.hash.project.objects;
    const phases = objects.PBXResourcesBuildPhase;
    const widgetPhase = target.pbxNativeTarget.buildPhases.map((p: { value: string }) => phases[p.value]).find(Boolean);
    const names = (phase: { files: { comment: string }[] }) => phase.files.map(f => f.comment);
    expect(names(widgetPhase)).toEqual([`${plugin.CATALOG} in Resources`]);
    expect(names(phases['13B07F8E1A680F5B00A75B9A'])).toEqual(['Images.xcassets in Resources']);
    const group = project.pbxGroupByName('ExpoWidgetsTarget');
    expect(group.children.map((c: { comment: string }) => c.comment)).toContain(plugin.CATALOG);
  });

  it('is applied before expo-widgets so it runs after the target exists', () => {
    const config = readFileSync('app.config.js', 'utf8');
    expect(config.indexOf('withWidgetBackgrounds,')).toBeLessThan(config.indexOf('...(config.plugins ?? [])'));
  });
});
