import { describe, expect, it, vi } from 'vitest';
const runtime = vi.hoisted(() => ({ ui: false, reads: 0, callbacks: [] as (() => unknown)[] }));
vi.mock('react-native', () => ({ Platform: { OS: 'ios' }, Pressable: 'Pressable' }));
vi.mock('react-native-worklets', () => ({ isUIRuntime: () => runtime.ui }));
vi.mock('../src/ui/motion', () => ({ useReducedMotion: () => false }));
vi.mock('react', () => ({ default: {}, useRef: (v: unknown) => ({ current: v }), useEffect: () => undefined, useCallback: (f: unknown) => f }));
vi.mock('react-native-reanimated', () => ({
  default: { View: 'AnimatedView', createAnimatedComponent: (v: unknown) => v },
  useSharedValue: (initial: number) => ({
    get value() { runtime.reads++; if (!runtime.ui) throw Error('Shared value read while React renders'); return initial; },
    set: () => undefined,
  }),
  // Reproduce the two JS call sites: the hook initial value and PropsFilter's render-time rerun.
  useAnimatedStyle: (cb: () => unknown) => { runtime.callbacks.push(cb); cb(); return cb(); },
  Easing: {}, withTiming: (v: unknown) => v,
}));
import { PageReveal } from '../src/ui/PageReveal';
import { MotionPressable, TapPressable } from '../src/ui/MotionPressable';
import { animationValue } from '../src/ui/animationValue';

describe('native animation updater initialization', () => {
  it('renders page and press feedback without reading shared values on either React-side pass', () => {
    runtime.ui = false; runtime.reads = 0; runtime.callbacks = [];
    expect(() => PageReveal({ sequence: 0, children: null })).not.toThrow();
    expect(() => MotionPressable({ children: null })).not.toThrow();
    expect(() => TapPressable({ children: null })).not.toThrow();
    expect(runtime.reads).toBe(0);
    runtime.ui = true;
    for (const callback of runtime.callbacks) expect(() => callback()).not.toThrow();
    expect(runtime.reads).toBeGreaterThan(0);
  });

  it('keeps live UI values and React initial values independent without a thread round trip', () => {
    runtime.ui = false;
    const shared = { get value() { if (!runtime.ui) throw Error('Render read'); return 0.4; } };
    expect(animationValue(shared, 1)).toBe(1);
    runtime.ui = true;
    expect(animationValue(shared, 1)).toBe(0.4);
  });
});
