/**
 * Render smoke test for the isolated widget layouts.
 *
 * Each layout is compiled with babel-preset-expo exactly as Metro does, which turns the `'widget'`
 * function into a string. That string is then evaluated against a stub runtime modelled on
 * expo-widgets' own (`bundle/index.ts`): JSX → plain nodes, function components resolved, every
 * @expo/ui component/modifier a global. Unknown globals are reported, so a helper that silently
 * relies on app code (unavailable inside the widget extension) fails here instead of on a phone.
 *
 * This proves structure and data flow only; real SwiftUI rendering still needs an iPhone.
 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { catalogIds, motivationCard } from '../src/core/motivationCatalog';
import type { Habit, HabitProgress } from '../src/core/types';
import { buildWidgetSnapshots, neutralSnapshots, type WidgetInput } from '../src/widgets/model';

const root = process.cwd();
const req = createRequire(join(root, 'package.json'));
type Babel = { transformSync: (code: string, options: Record<string, unknown>) => { code?: string | null } | null };
const babel = req('@babel/core') as Babel;
const preset = req.resolve('babel-preset-expo');
const BUILTINS = new Set(['Math', 'String', 'Array', 'Object', 'Number', 'Infinity', 'undefined', 'JSON', 'Boolean', 'isFinite', 'parseInt']);

type Node = { type: unknown; key: string | null; props: Record<string, unknown> };
type Rendered = { type: string; props: Record<string, unknown>; children: Rendered[] } | string;

function compile(name: string) {
  const file = join(root, 'src', 'widgets', `${name}.tsx`);
  const source = readFileSync(file, 'utf8');
  const out = babel.transformSync(source, { filename: file, cwd: root, babelrc: false, configFile: false, presets: [preset], caller: { name: 'metro', platform: 'ios', bundler: 'metro', isDev: false } })!.code!;
  const tick = String.fromCharCode(96);
  const start = out.indexOf(`${tick}function(`);
  let end = start + 1;
  while (end < out.length && !(out[end] === tick && out[end - 1] !== '\\')) end++;
  const code = (0, eval)(out.slice(start, end + 1)) as string;
  // Names the layout imports from runtime modules are runtime globals (ui-globals re-exports them).
  const imported = new Set<string>();
  for (const match of source.matchAll(/import \{([^}]+)\} from '(@expo\/ui\/swift-ui(?:\/modifiers)?|react-native)'/g)) {
    for (const part of match[1].split(',')) imported.add(part.trim().replace(/^type\s+/, '').split(' as ')[0]);
  }
  return { code, imported };
}

function runtime(imported: Set<string>) {
  const unknown = new Set<string>();
  const jsx = (type: unknown, config: Record<string, unknown>, key?: string): Node => { const { key: k = key, ...props } = config ?? {}; return { type, key: k === undefined ? null : String(k), props }; };
  const modifier = (name: string) => (...args: unknown[]) => ({ $modifier: name, args });
  const known: Record<string, unknown> = {
    _jsx: jsx, _jsxs: jsx, jsx, jsxs: jsx, _Fragment: 'Fragment', Fragment: 'Fragment',
    PlatformColor: (...names: string[]) => ({ semantic: names }),
    shapes: { capsule: () => ({ shape: 'capsule' }), circle: () => ({ shape: 'circle' }), rectangle: () => ({ shape: 'rectangle' }), roundedRectangle: (p: unknown) => ({ shape: 'roundedRectangle', ...(p as object) }), ellipse: () => ({ shape: 'ellipse' }) },
  };
  const scope = new Proxy({}, {
    has: (_, name) => typeof name === 'string' && !BUILTINS.has(name),
    get: (_, name) => {
      if (typeof name !== 'string' || name === Symbol.unscopables as unknown) return undefined;
      if (name in known) return known[name];
      if (!imported.has(name)) unknown.add(name);
      // Components are uppercase, modifiers lowercase.
      return /^[A-Z]/.test(name) ? name : modifier(name);
    },
  });
  return { scope, unknown };
}

function render(node: unknown): Rendered[] {
  if (node === null || node === undefined || node === false || node === true) return [];
  if (Array.isArray(node)) return node.flatMap(render);
  if (typeof node === 'string' || typeof node === 'number') return [String(node)];
  const element = node as Node;
  if (typeof element.type === 'function') return render((element.type as (p: unknown) => unknown)(element.props));
  const { children, ...props } = element.props;
  if (element.type === 'Fragment') return render(children);
  return [{ type: String(element.type), props, children: render(children) }];
}

/** Visible strings; a Text with nested Text runs (styled emphasis) reads as one joined string. */
const textOf = (node: Rendered): string => typeof node === 'string' ? node : node.children.map(textOf).join('');
const texts = (nodes: Rendered[]): string[] => nodes.flatMap(n => typeof n === 'string' ? [n] : n.type === 'Text' ? [textOf(n)] : texts(n.children));
const count = (nodes: Rendered[], type: string): number => nodes.reduce((sum, n) => typeof n === 'string' ? sum : sum + (n.type === type ? 1 : 0) + count(n.children, type), 0);
const modifiersOf = (nodes: Rendered[], name: string): unknown[][] => nodes.flatMap(n => typeof n === 'string' ? [] : [...((n.props.modifiers as { $modifier: string; args: unknown[] }[] | undefined) ?? []).filter(m => m.$modifier === name).map(m => m.args), ...modifiersOf(n.children, name)]);

function layout(name: string) {
  const { code, imported } = compile(name);
  const { scope, unknown } = runtime(imported);
  const fn = new Function('scope', `with (scope) { return (${code}); }`)(scope) as (props: unknown, env: unknown) => unknown;
  return { draw: (props: unknown, env: Record<string, unknown>) => render(fn(props, env)), unknown };
}

const day = '2026-12-04';
const env = (family: string, extra: Record<string, unknown> = {}) => ({ widgetFamily: family, colorScheme: 'light', widgetRenderingMode: 'fullColor', date: new Date(`${day}T10:00:00`), widgetContentMargins: { top: 16, bottom: 16, leading: 16, trailing: 16 }, ...extra });
const habit = (id: string, partial: Partial<Habit> = {}): Habit => ({ id, owner_id: 'p', name: `Habit ${id}`, description: '', category: 'Body', icon: 'drop', frequency: 'daily', days: '', weekly_target: 7, start_date: '2026-01-01', archived: 0, reminder_time: null, created_at: '2026-01-01', sort_order: Number(id.replace(/\D/g, '')) || 0, ...partial });
const input = (changes: Partial<WidgetInput> = {}): WidgetInput => ({
  day, language: 'en', style: 'lotus', appearance: 'shore', showData: true, showNames: true, ownerId: 'p', isPremium: true,
  habits: [], completions: [], progress: [], foods: [], nutritionTarget: null, workouts: [], openWorkout: null, routines: [], routineLinks: [], exercises: [], preferences: [], restDays: [],
  deck: { v: 1, day, ids: catalogIds().slice(0, 10), recent: [] }, ...changes,
});

// Babel-compiling each layout is slow under a fully parallel suite.
describe('widget layouts render in a stub of the widget runtime', { timeout: 60_000 }, () => {
  const families = { NutritionWidget: ['systemSmall', 'systemMedium'], HabitsWidget: ['systemSmall', 'systemMedium', 'systemLarge'], WorkoutWidget: ['systemMedium', 'systemLarge'], MotivationWidget: ['systemSmall', 'systemMedium', 'systemLarge'] } as const;
  const kinds = { NutritionWidget: 'nutrition', HabitsWidget: 'habits', WorkoutWidget: 'workout', MotivationWidget: 'motivation' } as const;
  const habits = Array.from({ length: 10 }, (_, i) => habit(`h${i}`, i === 1 ? { habit_type: 'quantity', target_value: 3, unit: 'L' } : i === 2 ? { reminder_times: JSON.stringify(['07:30']) } : {}));
  const progress: HabitProgress[] = [{ id: 'q', habit_id: 'h1', day, amount: 1, target_snapshot: 3, unit_snapshot: 'L', updated_at: day }];

  for (const [name, list] of Object.entries(families)) {
    it(`${name}: every size, light/dark/tinted, ready and neutral, only runtime globals`, () => {
      const { draw, unknown } = layout(name);
      const kind = kinds[name as keyof typeof kinds];
      const snapshots = [
        buildWidgetSnapshots(input({ habits, progress, completions: [{ id: 'c', habit_id: 'h0', day, created_at: day }] }))[kind],
        buildWidgetSnapshots(input({ language: 'ar', style: 'volt', appearance: 'abyss', habits }))[kind],
        buildWidgetSnapshots(input({ showNames: false, habits }))[kind],
        neutralSnapshots('signedOut', day, 'fr', 'lotus', 'deep')[kind],
      ];
      for (const family of list) for (const extra of [{}, { colorScheme: 'dark' }, { widgetRenderingMode: 'accented' }, { isLuminanceReduced: true }, { widgetContentMargins: undefined, colorScheme: undefined }]) {
        for (const props of snapshots) {
          const tree = draw(props, env(family, extra));
          expect(tree.length).toBe(1);
          // Medium and large carry the brand; small never does.
          const brand = texts(tree).includes('CUBYFIT');
          if (family === 'systemSmall') expect(brand).toBe(false);
          // Decoration renders only in full colour: dots, or the bundled artwork for Workout.
          // Motivation draws today's photo only for a ready snapshot (neutral states have none).
          const decorated = name === 'WorkoutWidget' || name === 'MotivationWidget' ? JSON.stringify(tree).includes('"assetName"') : count(tree, 'Chart') === 1;
          expect(decorated).toBe(extra.widgetRenderingMode !== 'accented' && !extra.isLuminanceReduced && (name !== 'MotivationWidget' || props.state === 'ready'));
          if (name === 'WorkoutWidget' || name === 'MotivationWidget') expect(count(tree, 'Chart')).toBe(0);
          // Background gradient runs top-right → bottom-left.
          expect(modifiersOf(tree, 'containerBackground')[0][0]).toMatchObject({ type: 'linearGradient', startPoint: { x: 1, y: 0 }, endPoint: { x: 0, y: 1 } });
        }
        // Habits medium follows the reference without a wordmark (no room); Habits large keeps it.
        const branded = name !== 'WorkoutWidget' && (family === 'systemLarge' || (family === 'systemMedium' && name !== 'HabitsWidget' && name !== 'MotivationWidget'));
        if (branded) expect(texts(draw(snapshots[0], env(family, extra))).includes('CUBYFIT')).toBe(true);
      }
      expect([...unknown]).toEqual([]);
    });
  }

  it('picks the dark palette from the iPhone environment, not the app setting', () => {
    const { draw } = layout('NutritionWidget');
    const appLight = buildWidgetSnapshots(input({ appearance: 'shore' })).nutrition;
    const gradient = (scheme: string) => (modifiersOf(draw(appLight, env('systemSmall', { colorScheme: scheme })), 'containerBackground')[0][0] as { colors: string[] }).colors;
    expect(gradient('dark')).toEqual([appLight.theme.dark.start, appLight.theme.dark.mid, appLight.theme.dark.end]);
    expect(gradient('light')).toEqual([appLight.theme.light.start, appLight.theme.light.mid, appLight.theme.light.end]);
  });

  it('habits: medium shows four rings (open first), large shows two rows of four with completed habits kept', () => {
    const { draw } = layout('HabitsWidget');
    const habits = Array.from({ length: 10 }, (_, i) => habit(`h${i}`));
    const props = buildWidgetSnapshots(input({ habits, completions: [{ id: 'c', habit_id: 'h0', day, created_at: day }] })).habits;
    const medium = draw(props, env('systemMedium'));
    const large = draw(props, env('systemLarge'));
    expect(texts(medium)).toEqual(expect.arrayContaining(['Habit h1', 'Habit h4', '9 to go', '1', '/10']));
    expect(texts(medium)).not.toContain('Habit h0');
    expect(texts(large)).toEqual(expect.arrayContaining(['Habit h0', 'Habit h7', '+2 more', '9 to go today', 'CUBYFIT']));
    expect(texts(large)).not.toContain('Habit h8');
    // Progress arcs are dashed strokes rotated to start at 12 o'clock; no buttons anywhere.
    expect(modifiersOf(large, 'rotationEffect').every(args => args[0] === -90)).toBe(true);
    expect(count(large, 'Button')).toBe(0);
    const small = draw(props, env('systemSmall'));
    expect(texts(small)).toEqual(expect.arrayContaining(['Habits today', 'Next · 9 left', 'Habit h1']));
    expect(texts(small)).not.toContain('Habit h2');
  });

  it('habits: quantity ring arc is about a third of the circle at 1 L of 3 L', () => {
    const { draw } = layout('HabitsWidget');
    const props = buildWidgetSnapshots(input({ habits: [habit('h1', { habit_type: 'quantity', target_value: 3, unit: 'L' })], progress: [{ id: 'q', habit_id: 'h1', day, amount: 1, target_snapshot: 3, unit_snapshot: 'L', updated_at: day }] })).habits;
    const strokes = modifiersOf(draw(props, env('systemMedium')), 'strokeBorder').map(args => args[0] as { style: { dash?: number[] } }).filter(s => s.style.dash);
    expect(strokes).toHaveLength(1);
    const [arc, circumference] = strokes[0].style.dash!;
    expect(arc / circumference).toBeCloseTo(1 / 3, 5);
  });

  it('habits: segmented bar has one capsule per habit, category colours and a proportional quantity fill', () => {
    const { draw } = layout('HabitsWidget');
    const list = [
      habit('wake', { category: 'Routine', reminder_times: JSON.stringify(['07:00']) }),
      habit('water', { category: 'Body', habit_type: 'quantity', target_value: 2000, unit: 'ml' }),
      habit('read', { category: 'Mind' }),
    ];
    const props = buildWidgetSnapshots(input({ style: 'volt', habits: list, completions: [{ id: 'c', habit_id: 'wake', day, created_at: day }], progress: [{ id: 'q', habit_id: 'water', day, amount: 1500, target_snapshot: 2000, unit_snapshot: 'ml', updated_at: day }] })).habits;
    const palette = props.theme.light;
    const tree = draw(props, env('systemLarge'));
    const fills = modifiersOf(tree, 'foregroundStyle').map(args => args[0]);
    const capsules = (function walk(nodes: Rendered[]): Rendered[] { return nodes.flatMap(n => typeof n === 'string' ? [] : [...(n.type === 'Capsule' ? [n] : []), ...walk(n.children)]); })(tree);
    expect(capsules).toHaveLength(3);
    const styleOf = (node: Rendered) => ((node as unknown as { props: { modifiers: { $modifier: string; args: unknown[] }[] } }).props.modifiers.find(m => m.$modifier === 'foregroundStyle')!.args[0]);
    // Done Routine habit: full category colour. Water 1,500 / 2,000 ml: 75 % of the stops in Body colour. Read: muted track.
    expect(styleOf(capsules[0])).toBe(palette.groups.Routine.solid);
    const water = styleOf(capsules[1]) as { type: string; colors: string[] };
    expect(water.type).toBe('linearGradient');
    expect(water.colors.filter(colour => colour === palette.groups.Body.solid).length / water.colors.length).toBeCloseTo(0.75, 5);
    expect(styleOf(capsules[2])).toBe(palette.track);
    expect(fills.length).toBeGreaterThan(0);
    // Legend under the bar uses the real category names in order of appearance, plus the water quantity.
    expect(texts(tree)).toEqual(expect.arrayContaining(['Routine', 'Body', 'Mind', '1,500 / 2,000 ml', '07:00']));
  });

  it('habits: RTL reverses the bar and the partial fill direction', () => {
    const { draw } = layout('HabitsWidget');
    const list = [habit('a', { category: 'Routine' }), habit('b', { category: 'Body', habit_type: 'quantity', target_value: 4, unit: 'L' })];
    const props = buildWidgetSnapshots(input({ language: 'ar', habits: list, progress: [{ id: 'q', habit_id: 'b', day, amount: 1, target_snapshot: 4, unit_snapshot: 'L', updated_at: day }] })).habits;
    const gradients = modifiersOf(draw(props, env('systemMedium')), 'foregroundStyle').map(args => args[0] as { type?: string; startPoint?: { x: number } }).filter(style => style?.type === 'linearGradient');
    expect(gradients).toHaveLength(1);
    expect(gradients[0].startPoint!.x).toBe(1);
  });

  it('habits: tinted / clear rendering drops the palette but keeps fill, rings and checks readable', () => {
    const { draw } = layout('HabitsWidget');
    const list = [habit('a'), habit('b', { category: 'Mind' })];
    const props = buildWidgetSnapshots(input({ habits: list, completions: [{ id: 'c', habit_id: 'a', day, created_at: day }] })).habits;
    for (const extra of [{ widgetRenderingMode: 'accented' }, { widgetRenderingMode: 'vibrant' }, { showsContainerBackground: false }]) {
      const tree = draw(props, env('systemLarge', extra));
      const serialized = JSON.stringify(tree);
      for (const group of Object.values(props.theme.light.groups)) expect(serialized).not.toContain(group.solid);
      expect(serialized).toContain('"semantic":["label"]');
      expect(count(tree, 'Image')).toBeGreaterThanOrEqual(1); // completion check survives
      expect(count(tree, 'Chart')).toBe(0);
    }
  });

  it('habits: lock-screen accessories are native, informational and unbranded', () => {
    const { draw, unknown } = layout('HabitsWidget');
    const list = Array.from({ length: 6 }, (_, i) => habit(`h${i}`, { name: `Habit ${i}` }));
    const completions = ['h0', 'h1', 'h2'].map(id => ({ id: `c${id}`, habit_id: id, day, created_at: day }));
    const props = buildWidgetSnapshots(input({ habits: list, completions })).habits;
    const circular = draw(props, env('accessoryCircular', { widgetRenderingMode: 'vibrant' }));
    expect(count(circular, 'Gauge')).toBe(1);
    expect(count(circular, 'AccessoryWidgetBackground')).toBe(1);
    expect(modifiersOf(circular, 'gaugeStyle')[0][0]).toBe('circularCapacity');
    const gauge = JSON.stringify(circular);
    expect(gauge).toContain('3/6');
    expect((circular[0] as unknown as { children: { props: { value: number } }[] }).children[1].props.value).toBeCloseTo(0.5, 5);
    const rectangular = draw(props, env('accessoryRectangular', { widgetRenderingMode: 'vibrant' }));
    expect(texts(rectangular)).toEqual(['Next habit', 'Habit 3']);
    expect(count(rectangular, 'Capsule')).toBe(6);
    const inline = draw(props, env('accessoryInline', { widgetRenderingMode: 'vibrant' }));
    expect(texts(inline)).toEqual(['3 of 6 habits']);
    for (const tree of [circular, rectangular, inline]) {
      const serialized = JSON.stringify(tree);
      expect(serialized).not.toContain('CUBYFIT');
      expect(serialized).not.toContain('linearGradient');
      expect(count(tree, 'Chart')).toBe(0);
      expect(count(tree, 'Button')).toBe(0);
      expect(modifiersOf(tree, 'widgetURL')[0][0]).toBe('betterday:///habits');
    }
    // Private names: the lock screen falls back to a generic count.
    const hidden = buildWidgetSnapshots(input({ habits: list, completions, showNames: false })).habits;
    const privateRect = draw(hidden, env('accessoryRectangular'));
    expect(texts(privateRect)).toEqual(['Next habit', '3 to go']);
    expect(JSON.stringify(privateRect)).not.toContain('Habit 3');
    // Signed out / stale: no progress at all.
    const neutral = neutralSnapshots('signedOut', day, 'en').habits;
    expect(texts(draw(neutral, env('accessoryInline')))).toEqual(['Habits today']);
    expect(JSON.stringify(draw(neutral, env('accessoryCircular')))).toContain('—');
    expect([...unknown]).toEqual([]);
  });

  it('habits: empty, no-habit and all-done states never draw fake rings', () => {
    const { draw } = layout('HabitsWidget');
    const none = buildWidgetSnapshots(input()).habits;
    for (const family of ['systemSmall', 'systemMedium', 'systemLarge']) {
      const tree = draw(none, env(family));
      expect(texts(tree)).toContain('Add your first habit in Cubyfit');
      expect(count(tree, 'Circle')).toBe(0);
      expect(count(tree, 'Capsule')).toBe(0);
    }
    const two = [habit('a'), habit('b')];
    const all = buildWidgetSnapshots(input({ habits: two, completions: two.map(h => ({ id: `c${h.id}`, habit_id: h.id, day, created_at: day })) })).habits;
    expect(texts(draw(all, env('systemSmall')))).toContain('Great work today');
    expect(texts(draw(all, env('systemMedium')))).toEqual(expect.arrayContaining(['Great work today', 'Every habit for today is complete']));
    // Large keeps both completed habits in place.
    expect(texts(draw(all, env('systemLarge')))).toEqual(expect.arrayContaining(['Habit a', 'Habit b']));
  });

  it('habits: the streak chip shows the app streak in medium and large only', () => {
    const { draw } = layout('HabitsWidget');
    const walk = habit('walk', { start_date: '2026-11-20' });
    const completions = ['2026-12-01', '2026-12-02', '2026-12-03', day].map(d => ({ id: d, habit_id: 'walk', day: d, created_at: d }));
    const props = buildWidgetSnapshots(input({ habits: [walk], completions })).habits;
    expect(props.streak).toBe('4 days');
    expect(texts(draw(props, env('systemMedium')))).toContain('4 days');
    expect(texts(draw(props, env('systemLarge')))).toContain('4 days');
    expect(texts(draw(props, env('systemSmall')))).not.toContain('4 days');
  });

  it('nutrition: small = hero, add button, bar and totals; tap opens Add food', () => {
    const { draw, unknown } = layout('NutritionWidget');
    const foods = [{ id: 'f', owner_id: 'p', day, meal: 'lunch' as const, name: 'Meal', kcal: 1411, protein: 114, carbs: 188, fat: 24, food_id: null, catalog_food_id: null, grams: null, kcal_100: null, protein_100: null, carbs_100: null, fat_100: null, created_at: day }];
    const props = buildWidgetSnapshots(input({ style: 'volt', foods, nutritionTarget: { id: 't', owner_id: 'p', effective_day: day, created_at: day, kcal: 2300, protein: 140, carbs: 280, fat: 70 } })).nutrition;
    const small = draw(props, env('systemSmall'));
    expect(texts(small)).toEqual(expect.arrayContaining(['Nutrition', '889', 'kcal left', '1,411', 'of 2,300 kcal']));
    expect(texts(small)).not.toContain('Protein');
    expect(texts(small)).not.toContain('CUBYFIT');
    expect(modifiersOf(small, 'widgetURL')[0][0]).toBe('betterday:///nutrition?add=food');
    expect(JSON.stringify(small)).toContain('"systemName":"plus"');
    // Volt light calorie bar: 61 % of the stops in deep blue, the rest track.
    const bar = modifiersOf(small, 'foregroundStyle').map(args => args[0] as { type?: string; colors?: string[] }).find(style => style?.type === 'linearGradient')!;
    expect(bar.colors!.filter(colour => colour === props.theme.light.kcalStart).length / bar.colors!.length).toBeCloseTo(Math.round(1411 / 2300 * 64) / 64, 5);
    const medium = draw(props, env('systemMedium'));
    expect(texts(medium)).toEqual(expect.arrayContaining(['889', 'kcal left', '114', '188', '24', 'Protein', 'Carbs', 'Fat', 'CUBYFIT', '1,411', 'of 2,300 kcal']));
    expect(modifiersOf(medium, 'widgetURL')[0][0]).toBe('betterday:///nutrition');
    expect(JSON.stringify(medium)).not.toContain('"systemName":"plus"');
    expect(count(medium, 'Button')).toBe(0);
    expect([...unknown]).toEqual([]);
  });

  it('nutrition: vertical macro bars fill from the bottom to consumed ÷ own target, in macro colours', () => {
    const { draw } = layout('NutritionWidget');
    const foods = [{ id: 'f', owner_id: 'p', day, meal: 'lunch' as const, name: 'Meal', kcal: 1411, protein: 114, carbs: 188, fat: 24, food_id: null, catalog_food_id: null, grams: null, kcal_100: null, protein_100: null, carbs_100: null, fat_100: null, created_at: day }];
    for (const scheme of ['light', 'dark']) {
      const props = buildWidgetSnapshots(input({ foods, nutritionTarget: { id: 't', owner_id: 'p', effective_day: day, created_at: day, kcal: 2300, protein: 140, carbs: 280, fat: 70 } })).nutrition;
      const palette = scheme === 'dark' ? props.theme.dark : props.theme.light;
      const tree = draw(props, env('systemMedium', { colorScheme: scheme }));
      const stacks = (function walk(nodes: Rendered[]): { props: Record<string, unknown>; children: Rendered[] }[] { return nodes.flatMap(n => typeof n === 'string' ? [] : [...(n.type === 'ZStack' && n.props.alignment === 'bottom' ? [n] : []), ...walk(n.children)]); })(tree);
      expect(stacks).toHaveLength(3);
      const fills = stacks.map(stack => (stack.children[1] as unknown as { props: { modifiers: { $modifier: string; args: unknown[] }[] } }).props.modifiers);
      const heights = fills.map(mods => (mods.find(m => m.$modifier === 'frame')!.args[0] as { height: number }).height / 44);
      expect(heights[0]).toBeCloseTo(114 / 140, 5);
      expect(heights[1]).toBeCloseTo(188 / 280, 5);
      expect(heights[2]).toBeCloseTo(24 / 70, 5);
      expect(fills.map(mods => mods.find(m => m.$modifier === 'foregroundStyle')!.args[0])).toEqual([palette.protein, palette.carbs, palette.fat]);
    }
  });

  it('nutrition: no target and missing macro targets show real numbers with neutral bars', () => {
    const { draw } = layout('NutritionWidget');
    const foods = [{ id: 'f', owner_id: 'p', day, meal: 'lunch' as const, name: 'Meal', kcal: 640, protein: 30, carbs: 70, fat: 20, food_id: null, catalog_food_id: null, grams: null, kcal_100: null, protein_100: null, carbs_100: null, fat_100: null, created_at: day }];
    const props = buildWidgetSnapshots(input({ foods })).nutrition;
    for (const family of ['systemSmall', 'systemMedium']) {
      const tree = draw(props, env(family));
      expect(texts(tree)).toEqual(expect.arrayContaining(['640', 'kcal today', 'Set your calorie target in Cubyfit']));
      expect(texts(tree).some(text => text.startsWith('of '))).toBe(false);
      // No calorie bar, and macro tracks carry no fill.
      expect(modifiersOf(tree, 'foregroundStyle').some(args => (args[0] as { type?: string })?.type === 'linearGradient')).toBe(false);
    }
    expect(count(draw(props, env('systemMedium')), 'Capsule')).toBe(3);
  });

  it('nutrition: tinted / clear rendering keeps labels, numbers and lengths but drops the palette', () => {
    const { draw } = layout('NutritionWidget');
    const foods = [{ id: 'f', owner_id: 'p', day, meal: 'lunch' as const, name: 'Meal', kcal: 1411, protein: 114, carbs: 188, fat: 24, food_id: null, catalog_food_id: null, grams: null, kcal_100: null, protein_100: null, carbs_100: null, fat_100: null, created_at: day }];
    const props = buildWidgetSnapshots(input({ style: 'lotus', foods, nutritionTarget: { id: 't', owner_id: 'p', effective_day: day, created_at: day, kcal: 2300, protein: 140, carbs: 280, fat: 70 } })).nutrition;
    for (const extra of [{ widgetRenderingMode: 'accented' }, { showsContainerBackground: false }]) for (const family of ['systemSmall', 'systemMedium']) {
      const tree = draw(props, env(family, extra));
      const serialized = JSON.stringify(tree);
      for (const colour of [props.theme.light.protein, props.theme.light.carbs, props.theme.light.fat, props.theme.light.plus]) expect(serialized).not.toContain(`"${colour}"`);
      expect(texts(tree)).toEqual(expect.arrayContaining(['889', '1,411']));
      expect(count(tree, 'Chart')).toBe(0);
    }
  });

  describe('workout', () => {
    const wday = (on: string) => new Date(`${on}T12:00:00`).getDay();
    const plan = [{ weekday: wday(day), kind: 'routine', routineId: 'r' }];
    const ex = ['Bench Press', 'Incline Press', 'Overhead Press', 'Lateral Raise', 'Triceps Pushdown'].map((name, i) => ({ id: `e${i}`, name, metric: 'weight_reps' as const, custom: 0 }));
    const links = ex.map((e, i) => ({ id: `l${i}`, routine_id: 'r', exercise_id: e.id, position: i }));
    const targets = JSON.stringify({ v: 1, x: ex.map(e => [e.id, [[12, 40, null], [12, 40, null], [12, 40, null]]]) });
    const props = (changes: Partial<WidgetInput> = {}) => buildWidgetSnapshots(input({ style: 'volt', routines: [{ id: 'r', owner_id: 'p', name: 'Push Day', created_at: day }], routineLinks: links, exercises: ex,
      preferences: [{ key: 'training.weekly-plan.v1', value: JSON.stringify(plan) }, { key: 'training.routine-sets.v1:r', value: targets }], ...changes })).workout;

    it('medium: today + Start | this week; large: exercises, week, summary and Start', () => {
      const { draw, unknown } = layout('WorkoutWidget');
      const medium = draw(props(), env('systemMedium'));
      expect(texts(medium)).toEqual(expect.arrayContaining(['TODAY’S WORKOUT', 'Push Day', '5 exercises · 15 sets', 'Start', 'THIS WEEK', '0 of 1', 'sessions']));
      expect(texts(medium)).not.toContain('Bench Press');
      expect(count(medium, 'Capsule')).toBe(7);
      const large = draw(props(), env('systemLarge'));
      expect(texts(large)).toEqual(expect.arrayContaining(['Push Day', '1', 'Bench Press', '3 × 12 · 40 kg', '4', 'Lateral Raise', '+1 more · Triceps Pushdown', '0 of 1', 'this week', 'Start']));
      expect(texts(large)).not.toContain('Triceps Pushdown');
      for (const tree of [medium, large]) {
        expect(modifiersOf(tree, 'widgetURL')[0][0]).toBe('betterday:///workouts?routine=r');
        expect(count(tree, 'Button')).toBe(0);
        expect(texts(tree)).not.toContain('CUBYFIT');
      }
      expect([...unknown]).toEqual([]);
    });

    it('uses the matching artwork for each theme, appearance and size', () => {
      const { draw } = layout('WorkoutWidget');
      const assetOf = (tree: Rendered[]) => (JSON.stringify(tree).match(/"assetName":"(\w+)"/) ?? [])[1];
      for (const style of ['volt', 'lotus'] as const) for (const scheme of ['light', 'dark']) for (const family of ['systemMedium', 'systemLarge']) {
        const want = `Workout${style === 'volt' ? 'Volt' : 'Lotus'}${scheme === 'dark' ? 'Dark' : 'Light'}${family === 'systemLarge' ? 'Large' : 'Medium'}`;
        // App appearance is the opposite of the iPhone's: the iPhone decides.
        const tree = draw(props({ style, appearance: scheme === 'dark' ? 'shore' : 'deep' }), env(family, { colorScheme: scheme }));
        expect(assetOf(tree)).toBe(want);
        expect(modifiersOf(tree, 'aspectRatio')[0][0]).toEqual({ contentMode: 'fill' });
        expect(modifiersOf(tree, 'clipped')).toHaveLength(1);
      }
    });

    it('tinted, clear and removed backgrounds drop the artwork and keep states readable', () => {
      const { draw } = layout('WorkoutWidget');
      for (const extra of [{ widgetRenderingMode: 'accented' }, { showsContainerBackground: false }, { isLuminanceReduced: true }]) for (const family of ['systemMedium', 'systemLarge']) {
        const tree = draw(props({ workouts: [{ id: 'w', owner_id: 'p', name: 'Push Day', day, started_at: day, duration_min: 40, notes: '', completed: 1, created_at: day, session_status: 'completed' }] }), env(family, extra));
        expect(JSON.stringify(tree)).not.toContain('"assetName"');
        expect(texts(tree)).toEqual(expect.arrayContaining(['Push Day', 'View', '1 of 1']));
      }
    });

    it('lock screen: weekly gauge, Today card and inline name; no artwork, no Start', () => {
      const { draw } = layout('WorkoutWidget');
      const p = props();
      const circular = draw(p, env('accessoryCircular', { widgetRenderingMode: 'vibrant' }));
      expect(modifiersOf(circular, 'gaugeStyle')[0][0]).toBe('circularCapacity');
      expect(JSON.stringify(circular)).toContain('0/1');
      const rect = draw(p, env('accessoryRectangular', { widgetRenderingMode: 'vibrant' }));
      expect(texts(rect)).toEqual(['Today', 'Push Day', '5 exercises · 0 of 1 done this week']);
      expect(texts(draw(p, env('accessoryInline')))).toEqual(['Push Day']);
      for (const tree of [circular, rect]) {
        const json = JSON.stringify(tree);
        expect(json).not.toContain('assetName');
        expect(json).not.toContain('Start');
        expect(modifiersOf(tree, 'widgetURL')[0][0]).toBe('betterday:///workouts?routine=r');
      }
      const hidden = draw(props({ showNames: false }), env('accessoryRectangular'));
      expect(texts(hidden)).toEqual(['Today', 'Workout planned', '5 exercises · 0 of 1 done this week']);
    });

    it('Arabic mirrors the rows and never uppercases; rest day has no Start', () => {
      const { draw } = layout('WorkoutWidget');
      const ar = draw(props({ language: 'ar' }), env('systemMedium'));
      expect(texts(ar)).toEqual(expect.arrayContaining(['تمرين اليوم', 'ابدأ', 'هذا الأسبوع']));
      const rest = draw(props({ restDays: [day] }), env('systemLarge'));
      expect(texts(rest)).toEqual(expect.arrayContaining(['Rest day']));
      expect(texts(rest)).not.toContain('Start');
    });
  });

  describe('motivation', () => {
    const assetOf = (tree: Rendered[]) => (JSON.stringify(tree).match(/"assetName":"(\w+)"/) ?? [])[1];

    it('square photo for small/large, landscape for medium, with a scrim and the phrase on top', () => {
      const { draw, unknown } = layout('MotivationWidget');
      for (const style of ['volt', 'lotus'] as const) {
        const props = buildWidgetSnapshots(input({ style, isPremium: true })).motivation;
        expect(assetOf(draw(props, env('systemSmall')))).toBe(props.background.square!.asset);
        expect(assetOf(draw(props, env('systemLarge')))).toBe(props.background.square!.asset);
        expect(assetOf(draw(props, env('systemMedium')))).toBe(props.background.landscape!.asset);
        const large = draw(props, env('systemLarge'));
        expect(modifiersOf(large, 'aspectRatio')[0][0]).toEqual({ contentMode: 'fill' });
        expect(count(large, 'Rectangle')).toBe(1);
        expect(texts(large)).toEqual(expect.arrayContaining([props.large.text, 'CUBYFIT']));
        expect(texts(large).some(t => t.toLowerCase().includes(props.dateLabel.toLowerCase()))).toBe(true);
        expect(texts(draw(props, env('systemSmall')))).not.toContain('CUBYFIT');
        expect(texts(draw(props, env('systemMedium')))).not.toContain('CUBYFIT');
      }
      expect([...unknown]).toEqual([]);
    });

    it('highlights the accent words as a nested run (Volt colour, Lotus italic) without changing the phrase', () => {
      const { draw } = layout('MotivationWidget');
      const ids = catalogIds().filter(id => motivationCard(id)?.accent?.en);
      for (const style of ['volt', 'lotus'] as const) {
        const props = buildWidgetSnapshots(input({ style, deck: { v: 1, day, ids: ids.slice(0, 10), recent: [] } })).motivation;
        expect(props.large.accent).not.toBe('');
        const tree = draw(props, env('systemLarge', { colorScheme: 'dark' }));
        expect(texts(tree)).toContain(props.large.text);
        const runs = JSON.stringify(tree);
        if (style === 'lotus') expect(runs).toContain('"$modifier":"italic"');
        expect(runs).toContain(JSON.stringify(props.theme.dark.mAccent));
      }
    });

    it('medium puts the text column on the photo’s quiet side, mirrored for Arabic', () => {
      const { draw } = layout('MotivationWidget');
      const props = buildWidgetSnapshots(input({ style: 'volt' })).motivation;
      const align = (tree: Rendered[]) => (modifiersOf(tree, 'multilineTextAlignment')[0] ?? [])[0];
      expect(align(draw(props, env('systemMedium')))).toBe(props.background.landscape!.align);
      const ar = buildWidgetSnapshots(input({ style: 'volt', language: 'ar' })).motivation;
      expect(align(draw(ar, env('systemMedium')))).toBe(ar.background.landscape!.align === 'trailing' ? 'leading' : 'trailing');
    });

    it('tinted / clear / removed background: no photo or scrim, semantic colours, phrase complete', () => {
      const { draw } = layout('MotivationWidget');
      const props = buildWidgetSnapshots(input({ style: 'volt' })).motivation;
      for (const extra of [{ widgetRenderingMode: 'accented' }, { showsContainerBackground: false }, { isLuminanceReduced: true }]) for (const family of ['systemSmall', 'systemMedium', 'systemLarge']) {
        const tree = draw(props, env(family, extra));
        expect(assetOf(tree)).toBeUndefined();
        expect(count(tree, 'Rectangle')).toBe(0);
        expect(texts(tree).some(t => [props.small.text, props.medium.text, props.large.text].includes(t))).toBe(true);
      }
    });

    it('a photo missing from the registry falls back to the gradient with the full phrase', () => {
      const { draw } = layout('MotivationWidget');
      const props = { ...buildWidgetSnapshots(input()).motivation, background: { square: null, landscape: null } };
      const tree = draw(props, env('systemLarge'));
      expect(assetOf(tree)).toBeUndefined();
      expect(texts(tree)).toContain(props.large.text);
      expect(modifiersOf(tree, 'containerBackground')[0][0]).toMatchObject({ type: 'linearGradient' });
    });

    it('lock screen: rectangular heading + complete phrase, inline sparkle + short line; no photo', () => {
      const { draw } = layout('MotivationWidget');
      const props = buildWidgetSnapshots(input({ style: 'volt', isPremium: true })).motivation;
      const rect = draw(props, env('accessoryRectangular', { widgetRenderingMode: 'vibrant' }));
      expect(texts(rect)).toEqual([`Daily quote · ${props.rect.category}`, props.rect.text]);
      expect(modifiersOf(rect, 'lineLimit').length).toBe(1); // heading only; the phrase has none
      const inline = draw(props, env('accessoryInline'));
      expect(texts(inline)).toEqual([props.inline]);
      for (const tree of [rect, inline]) {
        expect(assetOf(tree)).toBeUndefined();
        expect(JSON.stringify(tree)).not.toContain('CUBYFIT');
        expect(modifiersOf(tree, 'widgetURL')[0][0]).toBe('betterday:///motivation');
      }
    });
  });

  it('motivation: the complete phrase is drawn in every size', () => {
    const { draw } = layout('MotivationWidget');
    for (const language of ['en', 'fr', 'ar'] as const) {
      const props = buildWidgetSnapshots(input({ language })).motivation;
      expect(texts(draw(props, env('systemSmall')))).toContain(props.small.text);
      expect(texts(draw(props, env('systemMedium')))).toContain(props.medium.text);
      expect(texts(draw(props, env('systemLarge')))).toContain(props.large.text);
      expect(texts(draw(props, env('accessoryRectangular')))).toContain(props.rect.text);
      expect(texts(draw(props, env('accessoryInline')))).toContain(props.inline);
    }
  });
});
