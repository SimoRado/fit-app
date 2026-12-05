import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { catalogIds, motivationCard } from '../src/core/motivationCatalog';
import { hashSeed, type DeckState } from '../src/core/motivationDeck';
import type { Habit, HabitCompletion, HabitProgress } from '../src/core/types';
import { buildWidgetSnapshots, neutralSnapshots, validateSnapshots, type WidgetInput } from '../src/widgets/model';
import { initialWidgetTheme } from '../src/widgets/initialTheme';
import {
  HABIT_CAPACITY, MOTIVATION_BOX, habitSymbol, largeHabitSelection, mediumHabitSelection, mix, motivationFit, orderTodayHabits,
  parseColor, pickMotivation, resolveWidgetPalette, smallHabitSelection, toHex, widgetTheme,
} from '../src/widgets/widgetDesign';

const read = (path: string) => readFileSync(path, 'utf8');
const day = '2026-12-04';
const owner = 'profile-one';
const habit = (id: string, partial: Partial<Habit> = {}): Habit => ({
  id, owner_id: owner, name: id, description: '', category: 'Body', icon: 'drop', frequency: 'daily', days: '', weekly_target: 7,
  start_date: '2026-01-01', archived: 0, reminder_time: null, created_at: '2026-01-01T00:00:00Z', sort_order: 0, ...partial,
});
const at = (time: string) => ({ reminder_times: JSON.stringify([time]) });
const done = (id: string): HabitCompletion => ({ id: `c-${id}`, habit_id: id, day, created_at: day });
const deck = (ids = catalogIds().slice(0, 10)): DeckState => ({ v: 1, day, ids, recent: [] });
const input = (changes: Partial<WidgetInput> = {}): WidgetInput => ({
  day, language: 'en', style: 'volt', appearance: 'shore', showData: true, showNames: true, ownerId: owner, isPremium: false,
  habits: [], completions: [], progress: [], foods: [], nutritionTarget: null, workouts: [], openWorkout: null, routines: [], routineLinks: [], exercises: [], preferences: [], restDays: [], deck: deck(),
  ...changes,
});
const names = (items: { name: string }[]) => items.map(item => item.name);

// ------------------------------------------------------------------ theme

describe('widget theme family and appearance', () => {
  it('publishes the app Volt/Lotus family with both a light and a dark palette', () => {
    const volt = widgetTheme('volt', 'shore');
    const lotus = widgetTheme('lotus', 'shore');
    expect(volt.style).toBe('volt');
    expect(lotus.style).toBe('lotus');
    expect(volt.light.fg).toBe('#0B1446');
    expect(lotus.light.fg).not.toBe(volt.light.fg);
    expect(volt.dark.end).not.toBe(volt.light.end);
    // Gradient runs from a coloured top-right wash to the plain card surface.
    expect(volt.light.start).not.toBe(volt.light.end);
    expect(volt.light.end).toBe('#FFFFFF');
  });

  it('iPhone appearance wins over the app light/dark setting (all four combinations)', () => {
    for (const style of ['volt', 'lotus'] as const) {
      const appLight = widgetTheme(style, 'shore');
      const appDark = widgetTheme(style, 'deep');
      expect(resolveWidgetPalette(appLight, 'dark')).toEqual(appLight.dark);
      expect(resolveWidgetPalette(appDark, 'light')).toEqual(appDark.light);
      expect(resolveWidgetPalette(appLight, 'light')).toEqual(appLight.light);
      expect(resolveWidgetPalette(appDark, 'dark')).toEqual(appDark.dark);
      // Only when iOS reports nothing does the app appearance decide.
      expect(resolveWidgetPalette(appDark)).toEqual(appDark.dark);
      expect(resolveWidgetPalette(appLight)).toEqual(appLight.light);
    }
  });

  it('keeps the user’s own dark choice (Abyss) for the dark variant', () => {
    expect(widgetTheme('volt', 'abyss').dark.end).not.toBe(widgetTheme('volt', 'deep').dark.end);
    expect(widgetTheme('volt', 'shore').dark).toEqual(widgetTheme('volt', 'deep').dark);
  });

  it('emits only native-safe hex colours and translucent dots', () => {
    const theme = widgetTheme('lotus', 'abyss');
    for (const palette of [theme.light, theme.dark]) {
      const all = [palette.start, palette.mid, palette.end, palette.dot, palette.fg, palette.muted, palette.accent, palette.onAccent, palette.track, palette.chip, palette.chipInk, ...Object.values(palette.groups).flatMap(g => Object.values(g))];
      for (const colour of all) expect(colour).toMatch(/^#[0-9A-F]{6}([0-9A-F]{2})?$/);
      expect(parseColor(palette.dot)[3]).toBeLessThan(0.25);
    }
    expect(toHex('rgba(255,138,138,0.12)')).toBe('#FF8A8A1F');
    expect(mix('#000000', '#FFFFFF', 0.5)).toBe('#808080');
  });

  it('every layout reads light/dark from the widget environment and yields to iOS tinting', () => {
    for (const file of ['HabitsWidget', 'NutritionWidget', 'WorkoutWidget', 'MotivationWidget']) {
      const source = read(`src/widgets/${file}.tsx`);
      expect(source).toContain("environment.colorScheme ? environment.colorScheme === 'dark' : props.theme.appDark");
      expect(source).toContain("environment.widgetRenderingMode !== 'fullColor'");
      expect(source).toContain("PlatformColor('label')");
      // Workout keeps its own artwork palette (wStart → wEnd); every widget runs top-right → bottom-left.
      expect(source).toMatch(file === 'WorkoutWidget' || file === 'MotivationWidget' ? /type: 'linearGradient', colors: \[c\.wStart, c\.wEnd\], startPoint: \{ x: 1, y: 0 \}, endPoint: \{ x: 0, y: 1 \}/ : /type: 'linearGradient', colors: \[c\.start, c\.mid, c\.end\], startPoint: \{ x: 1, y: 0 \}, endPoint: \{ x: 0, y: 1 \}/);
      // Dots: one native Chart covering the whole widget, hidden when tinted or luminance-reduced.
      // Workout uses its bundled artwork instead of the dotted texture.
      if (file === 'WorkoutWidget') expect(source).toContain('<Image assetName={artwork}'); else if (file === 'MotivationWidget') expect(source).toContain('<Image assetName={bg!.asset}'); else expect(source).toContain('<Chart type="point" data={dots} showGrid={false}');
      expect(source).toMatch(/const decorated = !(tinted|semantic) && !environment\.isLuminanceReduced;/);
      expect(source).toContain('environment.widgetContentMargins');
    }
  });

  it('the initial gallery theme literal matches the real Volt theme', () => {
    expect(initialWidgetTheme).toEqual(widgetTheme('volt', 'shore'));
  });
});

// ------------------------------------------------------------------ habits order and capacity

describe('habit ordering', () => {
  it('timed habits by time, then anytime habits, manual order for ties, overdue kept', () => {
    const list = [
      habit('anytime-b', { sort_order: 5 }),
      habit('late', { ...at('21:00'), sort_order: 0 }),
      habit('early-2', { ...at('07:00'), sort_order: 4 }),
      habit('anytime-a', { sort_order: 1 }),
      habit('early-1', { ...at('07:00'), sort_order: 2 }),
      habit('overdue', { ...at('05:30'), sort_order: 9 }),
    ];
    expect(orderTodayHabits(list).map(h => h.id)).toEqual(['overdue', 'early-1', 'early-2', 'late', 'anytime-a', 'anytime-b']);
  });

  it('identical times and anytime ties fall back to the stored manual order', () => {
    const list = [
      habit('b', { ...at('08:00'), sort_order: 1, created_at: '2026-01-02' }),
      habit('a', { ...at('08:00'), sort_order: 1, created_at: '2026-01-01' }),
      habit('newer', { sort_order: 3, created_at: '2026-03-01' }),
      habit('older', { sort_order: 3, created_at: '2026-02-01' }),
    ];
    expect(orderTodayHabits(list).map(h => h.id)).toEqual(['a', 'b', 'newer', 'older']);
  });

  it('only applicable habits are shown and counts cover all of them', () => {
    const out = buildWidgetSnapshots(input({ habits: [habit('daily'), habit('archived', { archived: 1 }), habit('foreign', { owner_id: 'other' })] })).habits;
    expect(out.total).toBe('1');
    expect(names(out.large.items)).toEqual(['daily']);
  });
});

describe('habit capacities per size', () => {
  const many = Array.from({ length: 10 }, (_, i) => ({ name: `h${i}`, done: i % 3 === 0 }));

  it('small shows only the next incomplete habit (first in the day’s order)', () => {
    expect(smallHabitSelection(many)).toEqual({ items: [many[1]], more: 5 });
    expect(smallHabitSelection(many.filter(item => item.done))).toEqual({ items: [], more: 0 });
  });

  it('medium shows the next four incomplete habits first and counts the remaining open ones', () => {
    const pick = mediumHabitSelection(many);
    expect(pick.items.every(item => !item.done)).toBe(true);
    expect(names(pick.items)).toEqual(['h1', 'h2', 'h4', 'h5']);
    expect(pick.more).toBe(2);
  });

  it('medium fills free positions with completed habits, incomplete ones keep priority', () => {
    // h0 done, h1 open, h2 open → open first, then completed in order.
    expect(mediumHabitSelection(many.slice(0, 3))).toEqual({ items: [many[1], many[2], many[0]], more: 0 });
    const six = Array.from({ length: 6 }, (_, i) => ({ name: `h${i}`, done: i < 4 }));
    expect(names(mediumHabitSelection(six).items)).toEqual(['h4', 'h5', 'h0', 'h1']);
    expect(mediumHabitSelection(six).items.slice(0, 2).every(item => !item.done)).toBe(true);
  });

  it('large keeps the first eight in place, completed included', () => {
    const pick = largeHabitSelection(many);
    expect(pick.items).toEqual(many.slice(0, HABIT_CAPACITY.large));
    expect(pick.items.some(item => item.done)).toBe(true);
    expect(pick.more).toBe(2);
  });

  it('completing a habit in the app moves the next incomplete one into the medium row', () => {
    const habits = Array.from({ length: 6 }, (_, i) => habit(`h${i}`, { sort_order: i }));
    const before = buildWidgetSnapshots(input({ habits })).habits;
    const after = buildWidgetSnapshots(input({ habits, completions: [done('h0')] })).habits;
    expect(names(before.medium.items)).toEqual(['h0', 'h1', 'h2', 'h3']);
    expect(names(after.medium.items)).toEqual(['h1', 'h2', 'h3', 'h4']);
    expect(after.medium.more).toBe('+1 more');
    expect(names(after.large.items).slice(0, 6)).toEqual(['h0', 'h1', 'h2', 'h3', 'h4', 'h5']);
    expect(after.large.items[0].done).toBe(true);
    expect([after.done, after.total]).toEqual(['1', '6']);
  });

  it('quantity habits report measured progress (1 L of 3 L ≈ 33 %, 2 L ≈ 67 %) and overall progress averages all', () => {
    const water = habit('water', { habit_type: 'quantity', target_value: 3, unit: 'L' });
    const walk = habit('walk', { icon: 'bolt' });
    const row = (amount: number): HabitProgress => ({ id: 'p', habit_id: 'water', day, amount, target_snapshot: 3, unit_snapshot: 'L', updated_at: day });
    const one = buildWidgetSnapshots(input({ habits: [water, walk], progress: [row(1)] })).habits;
    const two = buildWidgetSnapshots(input({ habits: [water, walk], progress: [row(2)], completions: [done('walk')] })).habits;
    expect(one.large.items[0].ratio).toBeCloseTo(1 / 3, 5);
    expect(one.large.items[0].progress).toBe('1 / 3 L');
    expect(two.large.items[0].ratio).toBeCloseTo(2 / 3, 5);
    expect(two.ratio).toBeCloseTo((2 / 3 + 1) / 2, 5);
    expect(two.percent).toBe('83%');
    const full = buildWidgetSnapshots(input({ habits: [water], progress: [row(3)] })).habits;
    expect(full.large.items[0]).toMatchObject({ done: true, ratio: 1 });
  });

  it('all-completed and empty states', () => {
    const habits = [habit('a'), habit('b')];
    const all = buildWidgetSnapshots(input({ habits, completions: [done('a'), done('b')] })).habits;
    expect(all.allDone).toBe(true);
    expect(names(all.medium.items)).toEqual(['a', 'b']);
    expect(all.medium.more).toBe('');
    expect(all.small.items).toEqual([]);
    expect(all.message).toBe('Great work today');
    expect(all.celebration).toBe('Every habit for today is complete');
    const none = buildWidgetSnapshots(input()).habits;
    expect([none.total, none.allDone, none.message]).toEqual(['0', false, 'Add your first habit in Cubyfit']);
    // Habits exist but none is scheduled today (weekday habit on another day).
    const offDay = String((new Date(`${day}T12:00:00`).getDay() + 1) % 7);
    const unscheduled = buildWidgetSnapshots(input({ habits: [habit('gym', { frequency: 'days', days: offDay })] })).habits;
    expect([unscheduled.total, unscheduled.message]).toEqual(['0', 'No habits scheduled']);
    expect(unscheduled.segments.wide).toEqual([]);
  });

  it('shows habit icons, times (12/24 h) and anytime as display data', () => {
    const out = buildWidgetSnapshots(input({ habits: [habit('bed', { ...at('23:00'), icon: 'moon', category: 'Routine' })], hour12: true })).habits;
    expect(out.large.items[0]).toMatchObject({ symbol: 'moon.fill', time: '11:00 PM', group: 'Routine' });
    expect(buildWidgetSnapshots(input({ habits: [habit('bed', at('23:00'))] })).habits.large.items[0].time).toBe('23:00');
    expect(habitSymbol('🍎', 'Mind')).toBe('book.fill');
  });

  it('French and Arabic counts are localized', () => {
    const habits = Array.from({ length: 6 }, (_, i) => habit(`h${i}`));
    expect(buildWidgetSnapshots(input({ habits, language: 'fr' })).habits.medium.more).toBe('+2 de plus');
    expect(buildWidgetSnapshots(input({ habits, language: 'ar' })).habits.medium.more).toBe('+٢ أخرى');
  });
});

describe('widget privacy', () => {
  it('without the names toggle no name, icon, time, quantity or category colour is published', () => {
    const habits = [habit('Private water', { ...at('07:00'), habit_type: 'quantity', target_value: 3, unit: 'L', icon: 'drop', category: 'Mind' })];
    const progress: HabitProgress[] = [{ id: 'p', habit_id: 'Private water', day, amount: 1, target_snapshot: 3, unit_snapshot: 'L', updated_at: day }];
    const out = buildWidgetSnapshots(input({ habits, progress, showNames: false })).habits;
    const serialized = JSON.stringify(out);
    expect(serialized).not.toContain('Private water');
    expect(out.large.items[0]).toMatchObject({ name: '', time: '', progress: '', symbol: '', group: 'Routine' });
    expect(out.large.items[0].ratio).toBeCloseTo(1 / 3, 5);
    expect(out.namesShown).toBe(false);
  });

  it('hidden daily data replaces every widget with neutral content', () => {
    const out = buildWidgetSnapshots(input({ habits: [habit('a')], showData: false }));
    expect(out.habits.state).toBe('hidden');
    expect(out.habits.large.items).toEqual([]);
    expect(out.motivation.small.text).toBe('');
  });

  it('neutral (signed-out / stale) snapshots stay valid with the new layout fields', () => {
    for (const state of ['signedOut', 'hidden', 'unavailable', 'stale'] as const) expect(validateSnapshots(neutralSnapshots(state, day, 'ar', 'lotus', 'abyss'))).toBe(true);
    expect(validateSnapshots(buildWidgetSnapshots(input({ habits: Array.from({ length: 12 }, (_, i) => habit(`h${i}`)) })))).toBe(true);
  });
});

// ------------------------------------------------------------------ motivation

describe('motivation phrases are always complete', () => {
  const languages = ['en', 'fr', 'ar'] as const;

  it('never truncates: the selected phrase is the full catalogue text', () => {
    for (const language of languages) {
      const out = buildWidgetSnapshots(input({ language, isPremium: true })).motivation;
      const texts = catalogIds().map(id => motivationCard(id)!.text[language]);
      expect(texts).toContain(out.small.text);
      expect(texts).toContain(out.medium.text);
      expect(out.small.text.endsWith('…')).toBe(false);
    }
  });

  it('every catalogue phrase fits the medium widget at a readable size in all three languages', () => {
    for (const language of languages) for (const id of catalogIds()) {
      const fit = motivationFit(motivationCard(id)!.text[language], language, 'medium');
      expect(fit.fits, `${language} ${id}`).toBe(true);
      expect(fit.fontSize).toBeGreaterThanOrEqual(MOTIVATION_BOX.medium.min);
    }
  });

  it('small phrases stay at least 12 pt; the category label is dropped before the phrase shrinks further', () => {
    let fitted = 0;
    for (const language of languages) for (const id of catalogIds()) {
      const fit = motivationFit(motivationCard(id)!.text[language], language, 'small');
      expect(fit.fontSize).toBeGreaterThanOrEqual(MOTIVATION_BOX.small.min);
      if (fit.fits) fitted++;
      if (fit.showCategory) expect(fit.fontSize).toBeGreaterThanOrEqual(14);
    }
    expect(fitted).toBeGreaterThan(catalogIds().length * 3 * 0.8);
  });

  it('long translated phrases and long words are measured (no mid-word breaks)', () => {
    const long = 'Persévérance inébranlable quotidiennement récompensée, même lorsque personne ne regarde jamais.';
    expect(motivationFit(long, 'fr', 'small').fontSize).toBeLessThan(MOTIVATION_BOX.small.max);
    expect(motivationFit('Short and sweet.', 'en', 'small')).toMatchObject({ fits: true, showCategory: true, fontSize: MOTIVATION_BOX.small.max });
  });

  it('swaps a phrase that cannot fit for another card from the permitted deck only', () => {
    const permitted = ['x'.repeat(400), 'Keep going.', 'Another short line.'];
    const pick = pickMotivation(permitted, 0, text => text, 'en', 'small');
    expect(pick?.card).toBe('Keep going.');
    expect(permitted).toContain(pick?.card);
    // Nothing fits → the shortest permitted phrase, still complete.
    expect(pickMotivation(['y'.repeat(500), 'z'.repeat(300)], 0, text => text, 'en', 'small')?.card).toBe('z'.repeat(300));
    expect(pickMotivation([], 0, text => text, 'en', 'small')).toBeNull();
  });

  it('keeps the stable daily card and the Free (3) / Pro (10) slices', () => {
    const ids = catalogIds().slice(0, 10);
    const freeIndex = hashSeed(`${owner}|${day}|widget`) % 3;
    const free = buildWidgetSnapshots(input({ deck: deck(ids) })).motivation;
    const pro = buildWidgetSnapshots(input({ deck: deck(ids), isPremium: true })).motivation;
    expect(free.medium.text).toBe(motivationCard(ids[freeIndex])!.text.en);
    const freeTexts = ids.slice(0, 3).map(id => motivationCard(id)!.text.en);
    expect(freeTexts).toContain(free.small.text);
    const proTexts = ids.map(id => motivationCard(id)!.text.en);
    expect(proTexts).toContain(pro.small.text);
    // Same day, same input → same phrase (stable).
    expect(buildWidgetSnapshots(input({ deck: deck(ids) })).motivation).toEqual(free);
  });

  it('Arabic stays right-to-left; widget phrases keep the card’s sentence case in every language', () => {
    const ar = buildWidgetSnapshots(input({ language: 'ar' })).motivation;
    expect(ar.rtl).toBe(true);
    expect(ar.medium.uppercase).toBe(false);
    expect(buildWidgetSnapshots(input({ language: 'fr' })).motivation.medium.uppercase).toBe(false);
    expect(buildWidgetSnapshots(input({ language: 'fr' })).motivation.category).not.toBe('');
  });

  it('the layout has no line limit or ellipsis on the phrase', () => {
    const source = read('src/widgets/MotivationWidget.tsx');
    const phrase = source.slice(source.indexOf('const Phrase = ('), source.indexOf('const Notice = ('));
    expect(phrase).toContain('font({ size: value.fontSize');
    expect(phrase).not.toContain('lineLimit');
    expect(phrase).not.toContain('truncationMode');
    expect(phrase).toContain('layoutPriority(2)');
  });
});

// ------------------------------------------------------------------ configuration

describe('native widget registration', () => {
  const config = JSON.parse(read('app.json')).expo.plugins.find((plugin: unknown) => Array.isArray(plugin) && plugin[0] === 'expo-widgets')[1];

  it('registers the home-screen layouts plus the Habits, Workout and Motivation lock-screen accessories (no small Workout, no circular Motivation)', () => {
    const families = Object.fromEntries(config.widgets.map((widget: { name: string; ios: { supportedFamilies: string[] } }) => [widget.name, widget.ios.supportedFamilies]));
    expect(families).toEqual({
      CubyfitNutrition: ['systemSmall', 'systemMedium'],
      CubyfitHabits: ['systemSmall', 'systemMedium', 'systemLarge', 'accessoryCircular', 'accessoryRectangular', 'accessoryInline'],
      CubyfitWorkout: ['systemMedium', 'systemLarge', 'accessoryCircular', 'accessoryRectangular', 'accessoryInline'],
      CubyfitMotivation: ['systemSmall', 'systemMedium', 'systemLarge', 'accessoryRectangular', 'accessoryInline'],
    });
    expect(Object.values(families).flat()).toHaveLength(18);
    expect(families.CubyfitMotivation).not.toContain('accessoryCircular');
    expect(families.CubyfitWorkout).not.toContain('systemSmall');
  });

  it('keeps identifiers and lets the layouts own their margins', () => {
    expect(config.bundleIdentifier).toBe('com.bettereveryday.fitness.ExpoWidgetsTarget');
    expect(config.groupIdentifier).toBe('group.com.bettereveryday.fitness');
    expect(config.widgets.every((widget: { ios: { contentMarginsDisabled?: boolean } }) => widget.ios.contentMarginsDisabled === true)).toBe(true);
  });

  it('widgets stay informational: no buttons, intents or mutations', () => {
    for (const file of ['HabitsWidget', 'NutritionWidget', 'WorkoutWidget', 'MotivationWidget']) {
      const source = read(`src/widgets/${file}.tsx`);
      expect(source).not.toMatch(/<Button|onButtonPress|AppIntent|onPress=|repo\.|setCompletion/);
      expect(source).toMatch(/widgetURL\((props\.url|url)\)/);
      if (file === 'NutritionWidget') expect(source).toContain('const url = small ? props.addUrl : props.url;');
    }
    const small = ['NutritionWidget', 'HabitsWidget', 'WorkoutWidget', 'MotivationWidget'].map(file => read(`src/widgets/${file}.tsx`));
    // Workout follows its references, which carry no wordmark.
    for (const source of small.slice(0, 2).concat(small.slice(3))) expect(source).toContain('CUBYFIT');
  });
});
