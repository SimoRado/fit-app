import { readFileSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { describe, expect, it, vi } from 'vitest';
import { neutralSnapshots } from '../src/widgets/model';
import { widgetStorageProps } from '../src/widgets/storageProps';
import { WidgetTimelineController } from '../src/widgets/publishGate';
import type { TimelineWidget } from '../src/widgets/publishGate';

const req = createRequire(import.meta.url);
const babel = req('@babel/core');
type Stored = { name: string; layout: string; props: object | undefined; updates: object[] };
/** This tests the actual transformed app module and constructor arguments, not Swift execution. */
function modules(failName = '', oldMotivation = false) {
  let failing = failName;
  const calls: Stored[] = [];
  const cache = new Map<string, unknown>();
  const compile = (file: string) => {
    if (cache.has(file)) return cache.get(file);
    const source = oldMotivation && file.endsWith('MotivationWidget.tsx')
      ? execFileSync('git', ['show', 'c958505:src/widgets/MotivationWidget.tsx'], { encoding: 'utf8' })
      : readFileSync(file, 'utf8');
    const code = babel.transformSync(source, { filename: file, babelrc: false, configFile: false, presets: ['babel-preset-expo'], caller: { name: 'metro', platform: 'ios', bundler: 'metro', isDev: true } }).code;
    const exports: Record<string, unknown> = {};
    const load = (name: string): unknown => {
      if (name === 'expo-widgets') return { createWidget: (name: string, layout: unknown, props?: object) => {
        expect(typeof layout).toBe('string');
        expect(() => new Function(`return (${layout})`)).not.toThrow();
        // A JSON round-trip accepts null. UserDefaults does not. Reject it recursively here.
        const propertyList = (v: unknown): void => {
          if (v === null || v === undefined || typeof v === 'function' || typeof v === 'number' && !Number.isFinite(v)) throw Error('Invalid property-list value');
          if (typeof v === 'object') Object.values(v).forEach(propertyList);
        };
        if (props) propertyList(props);
        if (name === failing) throw Error('Injected native constructor failure');
        const row: Stored = { name, layout: layout as string, props, updates: [] };
        calls.push(row);
        return { updateSnapshot: (p: object) => { propertyList(p); row.updates.push(p); }, updateTimeline: (entries: object[]) => { propertyList(entries); row.updates.push(entries); } };
      } };
      if (name.startsWith('@expo/ui/') || name === 'react-native') return {};
      if (name.startsWith('.')) {
        const base = resolve(dirname(file), name);
        for (const ext of ['.ts', '.tsx']) {
          try { readFileSync(base + ext); } catch { continue; }
          return compile(base + ext);
        }
      }
      return req(name);
    };
    new Function('require', 'exports', code)(load, exports);
    cache.set(file, exports);
    return exports;
  };
  return { calls, recover: () => { failing = ''; }, load: (name: string) => compile(join(process.cwd(), 'src/widgets', `${name}.tsx`)) as { default: { retry: () => void; updateSnapshot: (p: object) => void; updateTimeline: (p: { date: Date; props: object }[]) => void } } };
}

describe('widget native storage and constructor contract', { timeout: 60_000 }, () => {
  it('keeps lock-screen accessory accessibility labels free of detailed account values', () => {
    for (const name of ['Habits', 'Workout', 'Motivation']) {
      const source = readFileSync(join(process.cwd(), 'src/widgets', `${name}Widget.tsx`), 'utf8');
      const accessories = source.split('// ------------------------------------------------------------------ home screen')[0];
      expect(accessories).not.toContain('accessibilityLabel(label)');
      expect(accessories).toContain('accessibilityLabel(props.title)');
    }
  });
  it('reproduces the old Motivation initial-props incompatibility under the stricter storage contract', () => {
    expect(() => modules('', true).load('MotivationWidget')).toThrow('Invalid property-list value');
  });

  it('initializes all four real Babel-transformed layouts with safe property-list props', () => {
    const runtime = modules();
    for (const name of ['Motivation', 'Habits', 'Nutrition', 'Workout']) runtime.load(`${name}Widget`);
    expect(runtime.calls.map(c => c.name)).toEqual(['CubyfitMotivation', 'CubyfitHabits', 'CubyfitNutrition', 'CubyfitWorkout']);
    const m = runtime.calls[0];
    expect(m.props).toMatchObject({ background: {}, theme: { style: 'volt' } });
    expect(m.layout).toContain('assetName');
    expect(m.layout).toContain('accessoryRectangular');
    expect(m.layout).toContain('accessoryInline');
  });

  it('keeps startup and other families usable after a constructor failure, and clears on switch/logout/deletion', async () => {
    const warning = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    try {
      const runtime = modules('CubyfitMotivation');
      const widgets = { motivation: runtime.load('MotivationWidget').default, habits: runtime.load('HabitsWidget').default, nutrition: runtime.load('NutritionWidget').default, workout: runtime.load('WorkoutWidget').default };
      expect(runtime.calls).toHaveLength(3);
      const controller = new WidgetTimelineController();
      controller.activate('first', widgets);
      await expect(controller.invalidate('first', widgets)).rejects.toThrow('Injected native constructor failure');
      controller.activate('second', widgets);
      await expect(controller.invalidate('second', widgets)).rejects.toThrow('Injected native constructor failure');
      expect(controller.gate.activeUser).toBeNull();
      expect(warning).toHaveBeenCalledWith('[Cubyfit widgets] CubyfitMotivation: initialization-failed');
      expect(warning).toHaveBeenCalledWith('[Cubyfit widgets] CubyfitMotivation: cleanup-failed');
      // Every healthy family still receives neutral snapshots despite the injected native failure.
      for (const call of runtime.calls) expect(call.updates.length).toBeGreaterThanOrEqual(4);
      expect(() => widgets.motivation.retry()).not.toThrow();
      expect(runtime.calls).toHaveLength(3);
    } finally { warning.mockRestore(); }
  });

  it('serializes neutral snapshots safely and rejects functions, cycles and non-finite numbers', () => {
    expect(widgetStorageProps(neutralSnapshots('signedOut')).motivation.background).toEqual({});
    expect(() => widgetStorageProps({ value: NaN })).toThrow();
    expect(() => widgetStorageProps({ value: () => 1 })).toThrow();
    const cyclic: { child?: object } = {}; cyclic.child = cyclic;
    expect(() => widgetStorageProps(cyclic)).toThrow();
  });

  it('can replace an unimportable layout with a neutral native widget without publishing account data', () => {
    const runtime = modules();
    const registration = runtime.load('registration') as unknown as { neutralWidget: (name: string) => TimelineWidget };
    const recovery = registration.neutralWidget('CubyfitMotivation');
    recovery.updateSnapshot(neutralSnapshots('signedOut').motivation);
    expect(runtime.calls).toHaveLength(1);
    expect(runtime.calls[0].updates[0]).toMatchObject({ state: 'signedOut', background: {} });
    expect(runtime.calls[0].layout).toContain('Open Cubyfit to refresh');
    expect(() => recovery.updateTimeline([])).toThrow('Widget layout unavailable');
  });

  it('does not retry during publication and recovers only after the explicit cooldown', () => {
    vi.useFakeTimers();
    const warning = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    try {
      const runtime = modules('CubyfitMotivation');
      const widget = runtime.load('MotivationWidget').default;
      runtime.recover();
      for (let i = 0; i < 8; i++) {
        widget.retry();
        expect(() => widget.updateTimeline([])).toThrow('Widget initialization unavailable');
      }
      expect(runtime.calls).toHaveLength(0);
      vi.advanceTimersByTime(60_000);
      widget.retry();
      expect(runtime.calls).toHaveLength(1);
      expect(() => widget.updateTimeline([])).not.toThrow();
    } finally { warning.mockRestore(); vi.useRealTimers(); }
  });
});
