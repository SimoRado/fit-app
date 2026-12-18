import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { keyboardOverlap, revealScrollDelta } from '../src/core/keyboardLayout';
import { TAB_BAR_BOTTOM_GAP, TAB_BAR_MAX_HEIGHT, TAB_BAR_MAX_WIDTH, TAB_BAR_MIN_HEIGHT, TAB_BAR_SCROLL_CLEARANCE, TAB_MIN_TOUCH, estimateLabelWidth, tabBarLayout } from '../src/core/tabBarLayout';
import { REST_OVER_HOLD_MS } from '../src/core/restTimer';
import { motivationScreenOptions } from '../src/ui/screenOptions';

const read = (path: string) => readFileSync(path, 'utf8');
const WIDTHS = [320, 375, 390, 414, 430, 440] as const;
const LABELS = {
  en: ['Home', 'Workouts', 'Nutrition', 'Habits', 'Progress'],
  fr: ['Accueil', 'Entraînements', 'Nutrition', 'Habitudes', 'Progrès'],
  ar: ['الرئيسية', 'التمارين', 'التغذية', 'العادات', 'التقدم'],
} as const;

describe('conditional keyboard avoidance', () => {
  it('measures only the part of the page the keyboard really covers', () => {
    expect(keyboardOverlap(844, 508)).toBe(336);
    // Window already resized above the keyboard (or keyboard hidden): nothing to avoid.
    expect(keyboardOverlap(508, 508)).toBe(0);
    expect(keyboardOverlap(500, 844)).toBe(0);
    expect(keyboardOverlap(Number.NaN, 500)).toBe(0);
  });

  it('never moves an input that is already visible above the keyboard and footer', () => {
    expect(revealScrollDelta({ inputTop: 300, inputBottom: 352, visibleTop: 0, visibleBottom: 420 })).toBe(0);
    expect(revealScrollDelta({ inputTop: 350, inputBottom: 402, visibleTop: 0, visibleBottom: 420, margin: 12 })).toBe(0);
  });

  it('scrolls only the minimum distance when the input would be hidden', () => {
    expect(revealScrollDelta({ inputTop: 600, inputBottom: 652, visibleTop: 0, visibleBottom: 420, margin: 12 })).toBe(244);
    expect(revealScrollDelta({ inputTop: 410, inputBottom: 462, visibleTop: 0, visibleBottom: 420, margin: 12 })).toBe(54);
  });

  it('keeps the top of a tall input visible instead of over-scrolling', () => {
    expect(revealScrollDelta({ inputTop: 120, inputBottom: 700, visibleTop: 100, visibleBottom: 420, margin: 12 })).toBe(8);
  });

  it('Page no longer double-avoids (KeyboardAvoidingView + automatic scroll insets) and docks the footer above the keyboard', () => {
    const page = read('src/ui/components.tsx');
    expect(page).not.toContain('KeyboardAvoidingView');
    expect(page).not.toContain('automaticallyAdjustKeyboardInsets');
    expect(page).toContain('useKeyboardAvoidance({ containerRef, scrollRef, footerHeight');
    expect(page).toContain('transform: [{ translateY: keyboard.footerShift }]');
    const hook = read('src/ui/useKeyboardAvoidance.ts');
    expect(hook).toContain("ios ? 'keyboardWillShow' : 'keyboardDidShow'");
    expect(hook).toContain('if (delta <= 0) return;');
    expect(hook).toContain('useNativeDriver: true');
  });

  it('age onboarding keeps its validation, format and 18+ rule untouched', () => {
    const onboarding = read('src/app/onboarding.tsx');
    expect(onboarding).toContain("const adult = birthEligibility(birthIso, today, ageOnDay) === 'adult';");
    expect(onboarding).toContain('const answered = [body !== null, adult,');
    expect(onboarding).toContain('validateProfileValues({ name, birth_date: birthIso,');
  });
});

describe('Motivation swipe-back', () => {
  it('disables the iOS interactive pop gesture (edge and full-screen) only on Motivation', () => {
    expect(motivationScreenOptions).toEqual({ gestureEnabled: false, fullScreenGestureEnabled: false });
    const layout = read('src/app/_layout.tsx');
    expect(layout.match(/<Stack\.Screen name="motivation" options=\{motivationScreenOptions\}\/>/g)).toHaveLength(2);
    expect(layout.match(/gestureEnabled/g) ?? []).toHaveLength(0);
    expect(read('src/ui/motion.ts')).not.toContain('gestureEnabled: false');
  });

  it('keeps the deck gestures and the back button', () => {
    const deck = read('src/ui/motivation/SwipeDeck.tsx');
    expect(deck).toContain('onPanResponderTerminationRequest: () => false');
    expect(read('src/ui/components.tsx')).toContain("onPress={() => onBack ? onBack() : router.canGoBack() ? router.back() : router.replace('/(tabs)')}");
  });
});

describe('social sign-in buttons', () => {
  const social = read('src/ui/SocialAuth.tsx');
  const metrics = /socialButtonMetrics = \{ height: (\d+), radius: (\d+), iconSize: (\d+), iconGap: (\d+), fontSize: (\d+) \}/.exec(social);

  it('share one height and capsule radius, and Apple is never smaller than Google', () => {
    expect(metrics).not.toBeNull();
    const [height, radius] = [Number(metrics![1]), Number(metrics![2])];
    expect(radius).toBe(height / 2);
    expect(height).toBeGreaterThanOrEqual(44); // Apple HIG recommended height / touch target
    expect(social).toContain('minHeight: m.height');
    expect(social).toContain('cornerRadius={socialButtonMetrics.radius} style={{ height: socialButtonMetrics.height, width: \'100%\'');
  });

  it('keeps the native, compliant Apple button (no custom font, colour or logo hacks)', () => {
    expect(social).toContain('<AppleAuthentication.AppleAuthenticationButton buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE} buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}');
    const native = social.slice(social.indexOf('<AppleAuthentication.AppleAuthenticationButton'));
    const nativeStyle = native.slice(0, native.indexOf('/>'));
    expect(nativeStyle).not.toMatch(/backgroundColor|borderRadius|fontFamily/);
    expect(social).toContain("onPress={() => void start('apple')}");
  });
});

describe('responsive floating tab bar', () => {
  for (const width of WIDTHS) {
    for (const [language, labels] of Object.entries(LABELS)) {
      it(`${width} pt · ${language}: centred, never edge-to-edge, equal tabs, touch targets kept`, () => {
        const layout = tabBarLayout(width, labels);
        const margin = (width - layout.width) / 2;
        expect(margin).toBeGreaterThanOrEqual(8);
        expect(margin).toBeLessThanOrEqual(16);
        expect(layout.left).toBe(Math.round(margin));
        expect(layout.height).toBeGreaterThanOrEqual(TAB_BAR_MIN_HEIGHT);
        expect(layout.height).toBeLessThanOrEqual(TAB_BAR_MAX_HEIGHT);
        expect(layout.radius).toBeLessThanOrEqual(layout.height / 2);
        expect(layout.tabWidth).toBeGreaterThanOrEqual(TAB_MIN_TOUCH);
        const inner = layout.width - layout.padding * 2 - 2;
        expect(layout.tabWidth * labels.length).toBeCloseTo(inner, 5);
        // One shared label size: readable floor, and the reference size when the language allows it.
        expect(layout.fontSize).toBeGreaterThanOrEqual(9);
        expect(layout.fontSize).toBeLessThanOrEqual(11.5);
      });
    }
  }

  it('is a little wider than the old fixed 12 pt inset on standard phones', () => {
    for (const width of [375, 390, 414]) expect(tabBarLayout(width, LABELS.en).width).toBeGreaterThan(width - 24);
  });

  it('gives English labels their full width from 375 pt up, and caps the bar on tablets', () => {
    for (const width of [375, 390, 414, 430, 440]) {
      const layout = tabBarLayout(width, LABELS.en);
      expect(layout.fontSize).toBe(11.5);
      // Realistic bold advance (0.56 em): every English label fits its tab at full size.
      expect(layout.labelMaxWidth).toBeGreaterThanOrEqual(Math.max(...LABELS.en.map(label => Array.from(label).length * layout.fontSize * 0.56)));
    }
    // The generous estimator is still exported for callers that want a safety margin.
    expect(estimateLabelWidth('Home', 10)).toBeGreaterThan(0);
    // Tab pages keep their last card clear of the tallest bar.
    expect(TAB_BAR_SCROLL_CLEARANCE).toBeGreaterThanOrEqual(TAB_BAR_BOTTOM_GAP + TAB_BAR_MAX_HEIGHT + 20);
    expect(read('src/ui/components.tsx')).toContain('(tabRoute ? TAB_BAR_SCROLL_CLEARANCE : footer ? 104 : 42)');
    const tablet = tabBarLayout(1024, LABELS.en);
    expect(tablet.width).toBe(TAB_BAR_MAX_WIDTH);
    expect(tablet.left).toBe((1024 - TAB_BAR_MAX_WIDTH) / 2);
  });

  it('the bar reads its geometry from tabBarLayout and selects the committed route', () => {
    const tabs = read('src/app/(tabs)/_layout.tsx');
    expect(tabs).toContain('const layout = useMemo(() => tabBarLayout(width, labels), [width, labels]);');
    expect(tabs).toContain('style={[{ width: tabWidth, height: \'100%\' }, tabStyle]}');
    expect(tabs).toContain('bottom: TAB_BAR_BOTTOM_GAP + insets.bottom');
    expect(tabs).not.toContain('width * 2.7');
    expect(tabs).toContain('selectedTabKey(committedKey, covered?.key) === route.key');
    expect(tabs).not.toContain('setPendingKey');
  });
});

describe('Progress hero percentage', () => {
  it('widens the text box by the trailing tracking so the last digit is never clipped', () => {
    const progress = read('src/app/(tabs)/progress.tsx');
    const tracking = Number(/const HERO_TRACKING = (-?[\d.]+);/.exec(progress)?.[1]);
    expect(tracking).toBeLessThan(0);
    expect(progress).toContain('const heroInkOverhang = Math.ceil(Math.abs(HERO_TRACKING)) + 3;');
    expect(progress).toContain('paddingRight: heroInkOverhang, marginRight: -heroInkOverhang');
    expect(progress).toContain("const HERO_FONT_SIZE = 78;"); // expressive size kept
    expect(progress).toContain("alignItems: 'flex-start', flexShrink: 0");
  });

  it('pages fade in a status-bar scrim once scrolled (native driver, invisible at rest)', () => {
    const page = read('src/ui/components.tsx');
    expect(page).toContain('Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: true })');
    expect(page).toContain('outputRange: [0, 0.94]');
  });
});

describe('docked workout rest timer', () => {
  const workout = read('src/app/workout-form.tsx');

  it('renders above the footer buttons through the Page accessory slot, not in the scroll content', () => {
    expect(workout).toContain('footerAccessory={ready && live ? restEndsAt !== null ? <RestTimer endsAt={restEndsAt}');
    expect(workout.match(/<RestTimer /g)).toHaveLength(1);
    const page = read('src/ui/components.tsx');
    expect(page.indexOf('{footerAccessory}')).toBeLessThan(page.indexOf('{footer}</View>'));
    expect(page).toContain('footer ? footerSpace + 20 : 0');
  });

  it('keeps one timer state and its −15 / +15 / Skip controls', () => {
    expect(workout).toContain('const [restEndsAt, setRestEndsAt] = useState<number | null>(null);');
    expect(workout).toContain('adjustRestEndsAt(value, delta, currentTimestamp())');
    expect(workout).toContain('accessibilityLabel="Rest 15 seconds less"');
    expect(workout).toContain('accessibilityLabel="Rest 15 seconds more"');
    expect(workout).toContain("accessibilityLabel={done ? 'Dismiss rest timer' : 'Skip rest'}");
  });

  it('animates in and out, and dismisses itself shortly after reaching zero', () => {
    expect(workout).toContain('entering={reduced ? undefined : FadeInDown.duration(240)} exiting={reduced ? undefined : FadeOutDown.duration(200)}');
    expect(workout).toContain('setTimeout(() => skipRef.current(), Math.max(0, endsAt + REST_OVER_HOLD_MS - currentTimestamp()))');
    expect(REST_OVER_HOLD_MS).toBeGreaterThanOrEqual(2000);
    expect(REST_OVER_HOLD_MS).toBeLessThanOrEqual(6000);
  });
});

describe('Finish workout sheet', () => {
  const workout = read('src/app/workout-form.tsx');
  const sheet = workout.slice(workout.indexOf('<BottomSheet visible={finishing}'), workout.indexOf('}}</BottomSheet>', workout.indexOf('<BottomSheet visible={finishing}')));

  it('keeps all four actions with their original handlers', () => {
    expect(sheet).toContain("live ? 'Finish workout' : 'Save workout'");
    expect(sheet).toContain('label="Save and Exit"');
    expect(sheet).toContain('onPress={() => close(() => { void saveAndExit(); })}');
    expect(sheet).toContain('label="Discard workout"');
    expect(sheet).toContain('onPress={() => close(discardWorkout)}');
    expect(sheet).toContain('label="Keep training" onPress={() => close()}');
    expect(sheet).toContain('await finishLiveWorkout(close)');
    // The destructive confirmation is unchanged.
    expect(workout).toContain("confirm('Discard workout?', async () => {");
  });

  it('uses the Habit sheet action rows with a clear primary / destructive hierarchy', () => {
    expect(sheet).not.toContain('<Button ');
    expect(sheet).toContain('<ActionItem icon="checkmark-done" emphasis="primary"');
    expect(sheet).toContain('<ActionItem icon="trash-outline" tone="danger"');
    expect(sheet).toContain('<ActionItem icon="exit-outline" tone="ed"');
    expect(sheet).toContain('<ActionItem icon="play" label="Keep training"');
    expect(sheet).toContain('<StatTrio');
    expect(sheet).toContain('Active time');
    const habits = read('src/app/(tabs)/habits.tsx');
    expect(habits).not.toContain('function ActionItem(');
    expect(habits).toContain("import { ActionItem, CircleButton");
    expect(read('src/ui/voltKit.tsx')).toContain("export function ActionItem({ icon, label, detail, onPress, tone, emphasis, disabled = false }");
  });
});
