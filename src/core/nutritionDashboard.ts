/**
 * Pure maths and copy for the Nutrition page (calorie summary, Macros card, Meals list) and the Add Food
 * quantity field. Nothing here reads storage or changes stored values, so it is unit-tested without SQLite.
 * Calorie segments come from `calorieSummary` (core/homeSummary), shared with Home.
 */
import { displayQuantity, normalizeDecimalText, toGrams, type FoodUnit, type ServingMeasure } from './foodUnits';
import { sumNutrients, type Meal, type Nutrients } from './nutrition';
import type { Language } from './types';

export { normalizeDecimalText };

/** Meal order everywhere on Home and Nutrition (legend, Meals list, Add Food meal picker). */
export const MEAL_ORDER: readonly Meal[] = ['breakfast', 'lunch', 'snacks', 'dinner'];
export const mealTitle: Record<Meal, string> = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snacks: 'Snacks' };

const finite = (value: number | null | undefined) => (typeof value === 'number' && Number.isFinite(value) ? value : 0);

export type MacroKey = 'protein' | 'carbs' | 'fat';
export const MACRO_ORDER: readonly MacroKey[] = ['protein', 'carbs', 'fat'];

export type MacroProgress = {
  key: MacroKey;
  /** Rounded grams eaten and target (what the row shows). */
  consumed: number;
  target: number | null;
  /** Bar fill 0–1 (never past full; the numbers show the real amount). */
  fraction: number;
  /** Grams left (> 0), 0 when exactly reached, or grams over (> 0) — from the rounded values shown. */
  state: { kind: 'no-target' } | { kind: 'left'; grams: number } | { kind: 'reached' } | { kind: 'over'; grams: number };
};

/** One macro row. A target of 0 / missing / non-finite counts as "no target" (the setup screen allows blank macros). */
export function macroProgress(key: MacroKey, eaten: number | null | undefined, goal: number | null | undefined): MacroProgress {
  const consumed = Math.max(0, Math.round(finite(eaten)));
  const target = goal != null && Number.isFinite(goal) && goal > 0 ? Math.round(goal) : null;
  if (!target) return { key, consumed, target: null, fraction: 0, state: { kind: 'no-target' } };
  const fraction = Math.min(1, consumed / target);
  const diff = target - consumed;
  return { key, consumed, target, fraction, state: diff > 0 ? { kind: 'left', grams: diff } : diff === 0 ? { kind: 'reached' } : { kind: 'over', grams: -diff } };
}

export function macroRows(totals: Nutrients, target: Nutrients | null): MacroProgress[] {
  return MACRO_ORDER.map(key => macroProgress(key, totals[key], target ? target[key] : null));
}

export type MealSection<T extends Nutrients & { meal: Meal }> = { meal: Meal; entries: T[]; kcal: number; protein: number };

/** Meals in display order with their entries and totals (no row is invented for an empty meal). */
export function mealSections<T extends Nutrients & { meal: Meal }>(entries: readonly T[]): MealSection<T>[] {
  return MEAL_ORDER.map(meal => {
    const rows = entries.filter(entry => entry.meal === meal);
    const total = sumNutrients(rows);
    return { meal, entries: rows, kcal: total.kcal, protein: total.protein };
  });
}

// ---------------------------------------------------------------------------
// Copy. Kept here (not in the phrase table) because it contains numbers and plural forms.

const localeOf = (language: Language) => language === 'fr' ? 'fr-FR' : language === 'ar' ? 'ar-u-nu-arab' : 'en-US';
const count = (value: number, language: Language, digits = 0) => new Intl.NumberFormat(localeOf(language), { maximumFractionDigits: digits }).format(value);
const plural = (language: Language, value: number) => new Intl.PluralRules(language === 'ar' ? 'ar' : language === 'fr' ? 'fr' : 'en').select(value);

export function macroStatusText(row: MacroProgress, language: Language) {
  const { state } = row;
  if (state.kind === 'no-target') return language === 'fr' ? 'Aucun objectif' : language === 'ar' ? 'لا يوجد هدف' : 'No target';
  if (state.kind === 'reached') return language === 'fr' ? 'Objectif atteint' : language === 'ar' ? 'تم بلوغ الهدف' : 'Target reached';
  const grams = count(state.grams, language);
  if (state.kind === 'left') return language === 'fr' ? `Encore ${grams} g` : language === 'ar' ? `متبقٍ ${grams} غ` : `${grams} g to go`;
  return language === 'fr' ? `${grams} g au-dessus` : language === 'ar' ? `${grams} غ فوق الهدف` : `${grams} g over`;
}

export function macroAmountText(row: MacroProgress, language: Language) {
  const unit = language === 'ar' ? 'غ' : 'g';
  return row.target ? `${count(row.consumed, language)} / ${count(row.target, language)} ${unit}` : `${count(row.consumed, language)} ${unit}`;
}

export function itemsCountText(value: number, language: Language) {
  const n = count(value, language);
  if (language === 'fr') return plural('fr', value) === 'one' ? `${n} ALIMENT` : `${n} ALIMENTS`;
  if (language === 'ar') {
    switch (plural('ar', value)) {
      case 'zero': return 'لا عناصر';
      case 'one': return 'عنصر واحد';
      case 'two': return 'عنصران';
      case 'few': return `${n} عناصر`;
      default: return `${n} عنصرًا`;
    }
  }
  return value === 1 ? '1 ITEM' : `${n} ITEMS`;
}

/** "Log lunch" — the empty meal's outlined action (also its accessibility label). */
export function logMealText(meal: Meal, language: Language) {
  const fr: Record<Meal, string> = { breakfast: 'Ajouter le petit-déjeuner', lunch: 'Ajouter le déjeuner', dinner: 'Ajouter le dîner', snacks: 'Ajouter une collation' };
  const ar: Record<Meal, string> = { breakfast: 'سجّل الفطور', lunch: 'سجّل الغداء', dinner: 'سجّل العشاء', snacks: 'سجّل وجبة خفيفة' };
  return language === 'fr' ? fr[meal] : language === 'ar' ? ar[meal] : `Log ${mealTitle[meal].toLowerCase()}`;
}

export function addToMealText(meal: Meal, language: Language) {
  const fr: Record<Meal, string> = { breakfast: 'au petit-déjeuner', lunch: 'au déjeuner', dinner: 'au dîner', snacks: 'aux collations' };
  const ar: Record<Meal, string> = { breakfast: 'إلى الفطور', lunch: 'إلى الغداء', dinner: 'إلى العشاء', snacks: 'إلى الوجبات الخفيفة' };
  return language === 'fr' ? `Ajouter un aliment ${fr[meal]}` : language === 'ar' ? `إضافة طعام ${ar[meal]}` : `Add food to ${mealTitle[meal].toLowerCase()}`;
}

const unitText: Partial<Record<FoodUnit, string>> = { 'US cup': 'cup', 'US tbsp': 'tbsp', 'US tsp': 'tsp', 'US fl oz': 'fl oz', mL: 'ml' };

/**
 * "60 g · 8 g protein": the logged quantity in the unit it was entered with (grams when no unit was
 * saved), then protein. Quantity is left out when the entry has none (e.g. a saved serving).
 */
export function entryDetailText(entry: { grams: number | null; protein: number }, unit: { unit: FoodUnit; quantity: number; servingName?: string | null } | null, language: Language) {
  const g = language === 'ar' ? 'غ' : 'g';
  let quantity: string | null = null;
  if (unit && Number.isFinite(unit.quantity) && unit.quantity > 0) {
    const label = unit.unit === 'serving' ? unit.servingName?.trim() || 'serving' : unit.unit === 'g' ? g : unitText[unit.unit] ?? unit.unit;
    quantity = `${count(Number(displayQuantity(unit.quantity, unit.unit)), language, 3)} ${label}`;
  } else if (entry.grams && Number.isFinite(entry.grams) && entry.grams > 0) quantity = `${count(Number(displayQuantity(entry.grams, 'g')), language, 1)} ${g}`;
  const protein = `${count(Math.round(finite(entry.protein)), language)} ${g} ${language === 'fr' ? 'de protéines' : language === 'ar' ? 'بروتين' : 'protein'}`;
  return quantity ? `${quantity} · ${protein}` : protein;
}

// ---------------------------------------------------------------------------
// Quantity field. The text the user types is kept exactly as typed; the number is derived from it.

/**
 * A positive, finite quantity from what is typed, or null while it is empty or incomplete
 * ("", ".", "1.", "1.2.3"). "1." is accepted (the user is still typing "1.5"), so the preview keeps up.
 */
export function quantityFromText(text: string): number | null {
  const normalized = normalizeDecimalText(text);
  if (!/^(?:\d+\.?\d*|\.\d+)$/.test(normalized)) return null;
  const value = Number(normalized);
  return Number.isFinite(value) && value > 0 ? value : null;
}

/**
 * Grams for the Add Food quantity field: the exact amount behind a value the sheet wrote itself (a rounded
 * unit conversion), otherwise the typed number in `unit`. Null while the text is empty, unfinished or the
 * unit has no verified conversion for this food — the sheet then refuses to save instead of guessing.
 */
export function portionGrams(text: string, unit: FoodUnit, measure: ServingMeasure | null, exact: { text: string; grams: number } | null): number | null {
  if (exact && exact.text === text && Number.isFinite(exact.grams) && exact.grams > 0) return exact.grams;
  const typed = quantityFromText(text);
  if (typed === null) return null;
  try { const grams = toGrams(typed, unit, measure); return Number.isFinite(grams) && grams > 0 ? grams : null; } catch { return null; }
}
