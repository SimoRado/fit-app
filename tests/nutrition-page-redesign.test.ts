import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { calorieSummary } from '../src/core/homeSummary';
import { entryDetailText, itemsCountText, logMealText, macroAmountText, macroProgress, macroRows, macroStatusText, mealSections, portionGrams, quantityFromText, MEAL_ORDER } from '../src/core/nutritionDashboard';
import { parseQuantity } from '../src/core/foodUnits';
import { portionNutrients, type Meal } from '../src/core/nutrition';
import { sheetHeights } from '../src/core/sheetKeyboard';
import { keyboardOverlap } from '../src/core/keyboardLayout';
import { sheetMaximumHeight } from '../src/core/deviceLayout';

const read = (path: string) => readFileSync(path, 'utf8');
const entry = (meal: Meal, kcal: number, protein = 0) => ({ meal, kcal, protein, carbs: 0, fat: 0 });

describe('calorie summary shared by Home and Nutrition', () => {
  it('handles an empty day, a missing target and a zero target', () => {
    const empty = calorieSummary([], 2400);
    expect(empty.consumed).toBe(0);
    expect(empty.headline).toMatchObject({ value: 2400, label: 'kcal left', over: false });
    expect(empty.segments.every(segment => segment.share === 0)).toBe(true);
    expect(calorieSummary([entry('lunch', 500)], null)).toMatchObject({ target: null, headline: { value: 500, label: 'kcal consumed' } });
    expect(calorieSummary([entry('lunch', 500)], 0).target).toBeNull();
  });
  it('scales segments to the target, then to what was eaten when over (no misleading overflow)', () => {
    const under = calorieSummary([entry('breakfast', 600), entry('dinner', 600)], 2400);
    expect(under.segments.map(segment => segment.meal)).toEqual(['breakfast', 'lunch', 'snacks', 'dinner']);
    expect(under.segments.find(segment => segment.meal === 'breakfast')!.share).toBeCloseTo(0.25);
    const over = calorieSummary([entry('breakfast', 1500), entry('lunch', 1500)], 2400);
    expect(over.headline).toMatchObject({ value: 600, label: 'kcal over target', over: true });
    expect(over.segments.reduce((sum, segment) => sum + segment.share, 0)).toBeCloseTo(1);
  });
  it('honours the Nutrition display preference', () => {
    expect(calorieSummary([entry('lunch', 400)], 2000, 'consumed').headline).toMatchObject({ value: 400, label: 'kcal consumed' });
    expect(calorieSummary([entry('lunch', 400)], 2000).headline).toMatchObject({ value: 1600, label: 'kcal left' });
  });
  it('one implementation: Home and Nutrition render the same component', () => {
    expect(read('src/app/(tabs)/index.tsx')).toContain('<CalorieSummaryBlock');
    expect(read('src/app/(tabs)/nutrition.tsx')).toContain('<CalorieSummaryBlock');
    expect(read('src/app/(tabs)/index.tsx')).not.toContain('const mealColor');
    const block = read('src/ui/CalorieSummary.tsx');
    expect(block).toContain('barSegments(summary)');
    expect(block).toContain("filter(segment => segment.share > 0)");
  });
});

describe('macros', () => {
  it('covers empty, missing, reached, over and decimal values', () => {
    expect(macroProgress('protein', 0, 170)).toMatchObject({ consumed: 0, target: 170, fraction: 0, state: { kind: 'left', grams: 170 } });
    expect(macroProgress('fat', 25, null)).toMatchObject({ target: null, fraction: 0, state: { kind: 'no-target' } });
    expect(macroProgress('fat', 25, 0).state.kind).toBe('no-target');
    expect(macroProgress('carbs', 244.6, 245).state).toEqual({ kind: 'reached' });
    expect(macroProgress('carbs', 300, 245)).toMatchObject({ fraction: 1, state: { kind: 'over', grams: 55 } });
    expect(macroProgress('protein', 94.6, 170.2)).toMatchObject({ consumed: 95, target: 170, state: { kind: 'left', grams: 75 } });
    expect(macroProgress('protein', Number.NaN, 100).consumed).toBe(0);
  });
  it('writes the reference copy', () => {
    const [protein] = macroRows({ kcal: 0, protein: 95, carbs: 147, fat: 25 }, { kcal: 2400, protein: 170, carbs: 245, fat: 70 });
    expect(macroAmountText(protein, 'en')).toBe('95 / 170 g');
    expect(macroStatusText(protein, 'en')).toBe('75 g to go');
    expect(macroStatusText(macroProgress('fat', 80, 70), 'en')).toBe('10 g over');
    expect(macroStatusText(macroProgress('fat', 80, 70), 'fr')).toBe('10 g au-dessus');
    expect(macroStatusText(macroProgress('fat', 80, null), 'en')).toBe('No target');
  });
});

describe('meals', () => {
  it('lists the four meals in bar order with their own entries only', () => {
    const sections = mealSections([entry('snacks', 100, 18), entry('breakfast', 227, 8), entry('breakfast', 105, 1)]);
    expect(sections.map(section => section.meal)).toEqual([...MEAL_ORDER]);
    expect(sections[0]).toMatchObject({ meal: 'breakfast', kcal: 332, protein: 9 });
    expect(sections[1].entries).toHaveLength(0);
  });
  it('formats entries, counts and empty actions', () => {
    expect(entryDetailText({ grams: 60, protein: 8.2 }, null, 'en')).toBe('60 g · 8 g protein');
    expect(entryDetailText({ grams: 250, protein: 9 }, { unit: 'mL', quantity: 250 }, 'en')).toBe('250 ml · 9 g protein');
    expect(entryDetailText({ grams: null, protein: 3 }, null, 'en')).toBe('3 g protein');
    expect(itemsCountText(4, 'en')).toBe('4 ITEMS');
    expect(itemsCountText(1, 'en')).toBe('1 ITEM');
    expect(logMealText('lunch', 'en')).toBe('Log lunch');
  });
  it('shows no invented meal times', () => {
    const screen = read('src/app/(tabs)/nutrition.tsx') + read('src/ui/NutritionDashboard.tsx');
    expect(screen).not.toMatch(/12:00|14:30|18:30|21:00/);
  });
});

describe('Add Food quantity input', () => {
  it('keeps unfinished text editable and reads localized decimals', () => {
    expect(quantityFromText('')).toBeNull();
    expect(quantityFromText('.')).toBeNull();
    expect(quantityFromText('0')).toBeNull();
    expect(quantityFromText('1.2.3')).toBeNull();
    expect(quantityFromText('abc')).toBeNull();
    expect(quantityFromText('1.')).toBe(1);
    expect(quantityFromText('1,5')).toBe(1.5);
    expect(quantityFromText('١٫٥')).toBe(1.5);
    expect(quantityFromText(' 150 ')).toBe(150);
    expect(parseQuantity('٢٥٠')).toBe(250);
    expect(() => parseQuantity('Infinity')).toThrow();
  });
  it('uses the exact grams behind a converted value until the user types something else', () => {
    const cup = { name: 'cup', quantity: 1, grams: 240 };
    expect(portionGrams('0.33', 'US cup', cup, { text: '0.33', grams: 80 })).toBe(80);
    expect(portionGrams('0.5', 'US cup', cup, { text: '0.33', grams: 80 })).toBeCloseTo(120);
    expect(portionGrams('150', 'g', null, { text: '100', grams: 100 })).toBe(150);
    expect(portionGrams('', 'g', null, { text: '100', grams: 100 })).toBeNull();
    // A volume without a verified serving is never treated as grams.
    expect(portionGrams('100', 'mL', null, null)).toBeNull();
  });
  it('scales nutrients proportionally from per-100 g data', () => {
    const per100 = { kcal: 200, protein: 10, carbs: 30, fat: 4 };
    expect(portionNutrients(per100, 150)).toEqual({ kcal: 300, protein: 15, carbs: 45, fat: 6 });
  });
});

describe('Add Food sheet structure', () => {
  const sheet = read('src/ui/NutritionSheets.tsx');
  it('shows one meal picker, above the search field and food details', () => {
    expect(sheet.match(/<Text style=\{sectionLabel\}>MEAL<\/Text>/g)).toHaveLength(1);
    expect(sheet.indexOf('>MEAL</Text>')).toBeLessThan(sheet.indexOf('label="Search foods or barcode"'));
    expect(sheet.indexOf('>MEAL</Text>')).toBeLessThan(sheet.indexOf('<Field label="Food name"'));
    expect(sheet).toContain('options={MEAL_ORDER} value={meal} onChange={setMeal}');
  });
  it('switching Search / Manual keeps the meal; a successful save stays locked', () => {
    const switchMode = sheet.slice(sheet.indexOf('function switchMode'), sheet.indexOf('const manualMainUnits'));
    expect(switchMode).not.toContain('setMeal');
    expect(sheet).toContain('finally { if (!saved) { saving.current = false; setBusy(false); } }');
  });
  it('never rewrites the field while typing', () => {
    const change = sheet.slice(sheet.indexOf('function changeQuantity'), sheet.indexOf('function changeUnit'));
    expect(change).toContain('setQuantityText(text)');
    expect(change).not.toMatch(/displayQuantity|setExact/);
  });
});

describe('bottom sheet keyboard handling', () => {
  const max = sheetMaximumHeight;
  it('keeps its size when hidden and fits above the keyboard when shown', () => {
    expect(sheetHeights({ container: 800, overlap: 0, topInset: 40, fixedHeight: '90%', maximum: max })).toEqual({ height: 720, maxHeight: 720 });
    const open = sheetHeights({ container: 800, overlap: 320, topInset: 40, fixedHeight: '90%', maximum: max });
    expect(open.height).toBe(800 - 320 - 40 - 24);
    expect(sheetHeights({ container: 800, overlap: 320, topInset: 40, fixedHeight: null, maximum: max })).toEqual({ height: null, maxHeight: 416 });
  });
  it('never avoids the keyboard twice when the window already resized', () => {
    // Window shrank to 480 above a keyboard whose top is at 480: nothing left to cover.
    expect(keyboardOverlap(480, 480)).toBe(0);
    expect(keyboardOverlap(800, 480)).toBe(320);
    expect(keyboardOverlap(800, Infinity)).toBe(0);
  });
  it('uses one measured adjustment instead of KeyboardAvoidingView', () => {
    const bottom = read('src/ui/BottomSheet.tsx');
    expect(bottom).not.toContain('<KeyboardAvoidingView');
    expect(bottom).toContain('paddingBottom: overlap');
    expect(read('src/ui/NutritionSheets.tsx')).toContain('useSheetInputReveal(scroll)');
  });
});
