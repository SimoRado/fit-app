/**
 * Nutrition widget design data: remaining calories, calorie and macro fill, missing / exceeded
 * targets, colours for all four Volt/Lotus variants, the small widget's Add food shortcut, privacy,
 * account isolation and the deep link the Nutrition screen consumes. Layout rendering is covered in
 * widgets-render.test.ts.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { mealForHour } from '../src/core/nutrition';
import type { FoodEntry, NutritionTarget } from '../src/data/nutrition';
import { getAppearancePalette } from '../src/ui/theme';
import { NUTRITION_ADD_URL, buildWidgetSnapshots, neutralSnapshots, validWidgetUrl, validateSnapshots, type WidgetInput } from '../src/widgets/model';
import { resolveWidgetPalette, toHex, widgetTheme } from '../src/widgets/widgetDesign';

const day = '2026-12-04';
const owner = 'profile-one';
const food = (id: string, kcal: number, protein = 0, carbs = 0, fat = 0, ownerId = owner, on = day): FoodEntry => ({
  id, owner_id: ownerId, day: on, meal: 'lunch', name: 'Private food', kcal, protein, carbs, fat,
  food_id: null, catalog_food_id: null, grams: null, kcal_100: null, protein_100: null, carbs_100: null, fat_100: null, created_at: on,
});
const goal = (kcal: number, protein = 140, carbs = 280, fat = 70, ownerId = owner): NutritionTarget => ({ id: 't', owner_id: ownerId, effective_day: day, created_at: day, kcal, protein, carbs, fat });
const input = (changes: Partial<WidgetInput> = {}): WidgetInput => ({
  day, language: 'en', style: 'volt', appearance: 'shore', showData: true, showNames: false, ownerId: owner, isPremium: false,
  habits: [], completions: [], progress: [], foods: [], nutritionTarget: null, workouts: [], openWorkout: null, routines: [], routineLinks: [], exercises: [], preferences: [], restDays: [], deck: null,
  ...changes,
});
/** The reference day: 1,411 of 2,300 kcal, P 114 / 140, C 188 / 280, F 24 / 70. */
const reference = (changes: Partial<WidgetInput> = {}) => buildWidgetSnapshots(input({ foods: [food('a', 911, 74, 120, 14), food('b', 500, 40, 68, 10)], nutritionTarget: goal(2300), ...changes })).nutrition;

describe('calories', () => {
  it('remaining kcal, consumed ÷ target fill and the "of" line', () => {
    const out = reference();
    expect([out.left, out.leftLabel, out.calories]).toEqual(['889', 'kcal left', 'left']);
    expect([out.consumed, out.of]).toEqual(['1,411', 'of 2,300 kcal']);
    // Consumed, not remaining: ~61 %.
    expect(out.ratio).toBeCloseTo(1411 / 2300, 6);
  });

  it('nothing logged: full allowance and empty bars', () => {
    const out = buildWidgetSnapshots(input({ nutritionTarget: goal(2300) })).nutrition;
    expect([out.left, out.leftLabel, out.consumed, out.ratio]).toEqual(['2,300', 'kcal left', '0', 0]);
    expect(out.macros.map(m => [m.amount, m.ratio, m.hasTarget])).toEqual([['0', 0, true], ['0', 0, true], ['0', 0, true]]);
  });

  it('target reached shows 0 left; exceeded shows the overage, never a negative, with a bounded bar', () => {
    const reached = buildWidgetSnapshots(input({ foods: [food('a', 2300)], nutritionTarget: goal(2300) })).nutrition;
    expect([reached.calories, reached.left, reached.leftLabel, reached.ratio]).toEqual(['reached', '0', 'kcal left', 1]);
    const over = buildWidgetSnapshots(input({ foods: [food('a', 2500)], nutritionTarget: goal(2300) })).nutrition;
    expect([over.calories, over.left, over.leftLabel, over.ratio, over.of]).toEqual(['over', '200', 'kcal over', 1, 'of 2,300 kcal']);
    expect(over.left).not.toContain('-');
  });

  it('no calorie target: consumed today and a hint to set one; no invented target or fill', () => {
    const out = buildWidgetSnapshots(input({ foods: [food('a', 640, 30)] })).nutrition;
    expect([out.calories, out.left, out.leftLabel, out.ratio, out.of, out.goalHint]).toEqual(['noTarget', '640', 'kcal today', 0, '', 'Set your calorie target in Cubyfit']);
    expect(out.macros.every(m => !m.hasTarget && m.ratio === 0)).toBe(true);
    expect(out.macros[0].amount).toBe('30');
  });
});

describe('macros', () => {
  it('each bar is consumed ÷ its own target (not relative to the others)', () => {
    const [protein, carbs, fat] = reference().macros;
    expect(protein).toMatchObject({ label: 'Protein', amount: '114', hasTarget: true });
    expect(protein.ratio).toBeCloseTo(114 / 140, 6);
    expect(carbs.ratio).toBeCloseTo(188 / 280, 6);
    expect(fat.ratio).toBeCloseTo(24 / 70, 6);
  });

  it('missing macro target: real grams, neutral bar; exceeded: real grams, fill clamped', () => {
    const out = buildWidgetSnapshots(input({ foods: [food('a', 1000, 200, 50, 30)], nutritionTarget: goal(2000, 150, 0, 70) })).nutrition;
    expect(out.macros[0]).toMatchObject({ amount: '200', ratio: 1, hasTarget: true });
    expect(out.macros[1]).toMatchObject({ amount: '50', ratio: 0, hasTarget: false, target: '—' });
    expect(validateSnapshots(buildWidgetSnapshots(input({ foods: [food('a', 1000, 200, 50, 30)], nutritionTarget: goal(2000, 150, 0, 70) })))).toBe(true);
  });

  it('labels and numbers are localized (French, Arabic digits)', () => {
    expect(reference({ language: 'fr' }).macros.map(m => m.label)).toEqual(['Protéines', 'Glucides', 'Lipides']);
    const ar = reference({ language: 'ar' });
    expect([ar.left, ar.leftLabel, ar.macros[0].amount, ar.rtl]).toEqual(['٨٨٩', 'سعرة متبقية', '١١٤', true]);
    expect(reference({ language: 'fr' }).leftLabel).toBe('kcal restantes');
  });
});

describe('colours: Volt/Lotus family × iPhone appearance', () => {
  const expected = {
    volt: { light: { protein: '#1D2E8F', carbs: '#9CCBFF', fat: '#DFFF1F', kcal: ['#1D2E8F', '#1D2E8F'], plus: '#DFFF1F' }, dark: { protein: '#DFFF1F', carbs: '#9CCBFF', fat: '#C9E3FF', kcal: ['#DFFF1F', '#DFFF1F'], plus: '#DFFF1F' } },
    lotus: { light: { protein: '#7E30E1', carbs: '#E26EE5', fat: '#B98AF0', kcal: ['#7E30E1', '#E26EE5'], plus: '#7E30E1' }, dark: { protein: '#E26EE5', carbs: '#B98AF0', fat: '#E6D6FA', kcal: ['#E26EE5', '#B98AF0'], plus: '#E26EE5' } },
  } as const;
  for (const style of ['volt', 'lotus'] as const) for (const appearance of ['shore', 'deep'] as const) for (const scheme of ['light', 'dark'] as const) {
    it(`${style} app ${appearance === 'shore' ? 'light' : 'dark'} + iPhone ${scheme}`, () => {
      const palette = resolveWidgetPalette(reference({ style, appearance }).theme, scheme);
      const want = expected[style][scheme];
      expect([palette.protein, palette.carbs, palette.fat]).toEqual([want.protein, want.carbs, want.fat]);
      expect([palette.kcalStart, palette.kcalEnd, palette.plus]).toEqual([...want.kcal, want.plus]);
      expect(new Set([palette.protein, palette.carbs, palette.fat]).size).toBe(3);
      expect(palette.fg).toBe(toHex(getAppearancePalette(scheme === 'light' ? 'shore' : 'deep', style).text));
    });
  }
  it('Lotus calorie bar is a gradient, Volt a single colour', () => {
    expect(widgetTheme('volt', 'shore').light.kcalStart).toBe(widgetTheme('volt', 'shore').light.kcalEnd);
    expect(widgetTheme('lotus', 'shore').light.kcalStart).not.toBe(widgetTheme('lotus', 'shore').light.kcalEnd);
  });
});

describe('small widget Add food shortcut', () => {
  it('publishes the safe Add food deep link, accepted by the URL allow-list', () => {
    expect(reference().addUrl).toBe('betterday:///nutrition?add=food');
    expect(neutralSnapshots('signedOut', day).nutrition.addUrl).toBe(NUTRITION_ADD_URL);
    expect(validWidgetUrl(NUTRITION_ADD_URL)).toBe(true);
    expect(validWidgetUrl('betterday:///nutrition?add=other')).toBe(false);
  });

  it('the Nutrition screen opens its existing Add food sheet once loaded, then clears the parameter', () => {
    const screen = readFileSync('src/app/(tabs)/nutrition.tsx', 'utf8');
    expect(screen).toContain("useLocalSearchParams<{ add?: string }>()");
    expect(screen).toMatch(/if \(params\.add !== 'food' \|\| !ready\) return;[\s\S]*setSheet\('food'\);[\s\S]*router\.setParams\(\{ add: undefined \}\)/);
    expect([mealForHour(8), mealForHour(12), mealForHour(18), mealForHour(22)]).toEqual(['breakfast', 'lunch', 'dinner', 'snacks']);
  });
});

describe('privacy, isolation and rollover', () => {
  it('hidden daily data publishes no calories or macros', () => {
    const out = buildWidgetSnapshots(input({ foods: [food('a', 900, 50)], nutritionTarget: goal(2000), showData: false })).nutrition;
    expect([out.state, out.left, out.macros.length, out.ratio]).toEqual(['hidden', '—', 0, 0]);
    expect(JSON.stringify(out)).not.toContain('900');
  });

  it('another account’s food and target are ignored; yesterday’s food is not today’s', () => {
    const out = buildWidgetSnapshots(input({ foods: [food('mine', 100), food('theirs', 900, 0, 0, 0, 'other'), food('yesterday', 700, 0, 0, 0, owner, '2026-12-03')], nutritionTarget: goal(2000, 140, 280, 70, 'other') })).nutrition;
    expect([out.consumed, out.calories, out.left]).toEqual(['100', 'noTarget', '100']);
  });
});
