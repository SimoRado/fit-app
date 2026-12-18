import React from 'react';
import { View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { Meal, Nutrients } from '../core/nutrition';
import type { Language } from '../core/types';
import { addToMealText, entryDetailText, itemsCountText, logMealText, macroAmountText, macroRows, macroStatusText, mealSections, mealTitle, type MacroKey } from '../core/nutritionDashboard';
import type { FoodEntry, SavedFoodUnit } from '../data/nutrition';
import { formatCount } from '../core/homeSummary';
import { localize } from '../core/i18n';
import { Text } from './LocalizedText';
import { MotionPressable, TapPressable as Pressable } from './MotionPressable';
import { mealColor } from './CalorieSummary';
import { fonts, type Palette } from './theme';
import { VCard, usePalette } from './voltKit';

/** Macro hues reuse the meal palette so each theme keeps one family: Volt protein deep blue, carbs lime, fat bright blue. */
export const macroColor = (p: Readonly<Palette>, key: MacroKey) => key === 'protein' ? p.mealBreakfast : key === 'carbs' ? p.mealSnacks : p.mealLunch;
const macroTitle: Record<MacroKey, string> = { protein: 'Protein', carbs: 'Carbs', fat: 'Fat' };
const track = (p: Readonly<Palette>) => p.light ? p.soft1 : p.qTrack;

/** Macros: protein, carbs and fat in one card — eaten / target, a thin bar and what is left (or over). */
export function MacrosCard({ totals, target, language, onTargets }: { totals: Nutrients; target: Nutrients | null; language: Language; onTargets: () => void }) {
  const p = usePalette();
  const rows = macroRows(totals, target);
  return <View style={{ gap: 12 }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
      <Text accessibilityRole="header" style={{ color: p.text, fontFamily: fonts.displayHeavy, fontSize: 22, letterSpacing: -0.4 }}>Macros</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={localize('Nutrition targets', language)} hitSlop={8} onPress={onTargets} style={{ minHeight: 36, justifyContent: 'center' }}>
        <Text style={{ color: p.accent, fontFamily: fonts.bold, fontSize: 13.5 }}>Targets</Text>
      </Pressable>
    </View>
    <VCard style={{ paddingVertical: 6 }}>
      {rows.map((row, index) => {
        const amount = macroAmountText(row, language);
        const status = macroStatusText(row, language);
        return <View key={row.key} accessible accessibilityLabel={`${localize(macroTitle[row.key], language)}: ${amount}, ${status}`}
          style={{ paddingVertical: 12, borderTopWidth: index ? 1 : 0, borderTopColor: p.border, gap: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: macroColor(p, row.key) }}/>
            <Text numberOfLines={1} style={{ flex: 1, color: p.text, fontFamily: fonts.bold, fontSize: 15 }}>{macroTitle[row.key]}</Text>
            <Text style={{ color: p.text, fontFamily: fonts.bold, fontSize: 15 }}>{amount}</Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <View style={{ flex: 1, height: 8, borderRadius: 4, overflow: 'hidden', backgroundColor: track(p) }}>
              <View style={{ width: `${row.fraction * 100}%`, height: '100%', borderRadius: 4, backgroundColor: macroColor(p, row.key) }}/>
            </View>
            <Text style={{ minWidth: 84, textAlign: language === 'ar' ? 'left' : 'right', color: p.muted, fontFamily: fonts.semibold, fontSize: 12.5 }}>{status}</Text>
          </View>
        </View>;
      })}
    </VCard>
  </View>;
}

/**
 * Meals: one rounded container with Breakfast, Lunch, Snacks and Dinner, in the calorie bar's colours.
 * Each entry opens the existing edit sheet (where it can be changed or deleted); the plus button and the
 * empty meal's "Log …" action open Add Food for that meal on the shown day.
 */
export function MealsSection({ entries, units, language, onAdd, onOpen }: { entries: FoodEntry[]; units: ReadonlyMap<string, SavedFoodUnit>; language: Language; onAdd: (meal: Meal) => void; onOpen: (entry: FoodEntry) => void }) {
  const p = usePalette();
  const sections = mealSections(entries);
  return <View style={{ gap: 12 }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
      <Text accessibilityRole="header" style={{ color: p.text, fontFamily: fonts.displayHeavy, fontSize: 22, letterSpacing: -0.4 }}>Meals</Text>
      <Text style={{ color: p.muted, fontFamily: fonts.bold, fontSize: 11.5, letterSpacing: 0.8 }}>{itemsCountText(entries.length, language)}</Text>
    </View>
    <VCard style={{ paddingVertical: 0, paddingHorizontal: 0 }}>
      {sections.map((section, index) => <MealBlock key={section.meal} meal={section.meal} rows={section.entries} kcal={section.kcal} first={index === 0} units={units} language={language} onAdd={() => onAdd(section.meal)} onOpen={onOpen}/>)}
    </VCard>
  </View>;
}

function MealBlock({ meal, rows, kcal, first, units, language, onAdd, onOpen }: { meal: Meal; rows: FoodEntry[]; kcal: number; first: boolean; units: ReadonlyMap<string, SavedFoodUnit>; language: Language; onAdd: () => void; onOpen: (entry: FoodEntry) => void }) {
  const p = usePalette();
  const empty = rows.length === 0;
  return <View style={{ paddingHorizontal: 16, paddingVertical: 14, gap: 10, borderTopWidth: first ? 0 : 1, borderTopColor: p.border }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: mealColor(p, meal) }}/>
      <Text accessibilityRole="header" numberOfLines={1} style={{ flex: 1, color: p.text, fontFamily: fonts.bold, fontSize: 15.5 }}>{mealTitle[meal]}</Text>
      {!empty && <Text style={{ color: p.muted, fontFamily: fonts.semibold, fontSize: 13 }}>{`${formatCount(Math.round(kcal), language)} kcal`}</Text>}
      <MotionPressable pressScale={0.94} accessibilityRole="button" accessibilityLabel={addToMealText(meal, language)} hitSlop={4} onPress={onAdd}
        style={{ width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: empty ? p.text : p.light ? p.soft1 : p.card2 }}>
        <Ionicons name="add" size={20} color={empty ? p.card : p.text}/>
      </MotionPressable>
    </View>
    {empty ? <Pressable accessibilityRole="button" accessibilityLabel={logMealText(meal, language)} onPress={onAdd}
      style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 14, borderWidth: 1, borderStyle: 'dashed', borderColor: p.borderStrong }}>
      <Text style={{ color: p.muted, fontFamily: fonts.bold, fontSize: 13.5 }}>{logMealText(meal, language)}</Text>
    </Pressable> : <View>
      {rows.map(entry => <MotionPressable key={entry.id} pressScale={0.985} accessibilityRole="button" accessibilityLabel={`${localize('Edit', language)} ${entry.name}, ${formatCount(Math.round(entry.kcal), language)} kcal`} onPress={() => onOpen(entry)}
        style={{ minHeight: 50, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 5 }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={1} style={{ color: p.text, fontFamily: fonts.semibold, fontSize: 14 }}>{entry.name}</Text>
          <Text numberOfLines={1} style={{ color: p.muted, fontSize: 12 }}>{entryDetailText(entry, units.get(entry.id) ?? null, language)}</Text>
        </View>
        <Text style={{ color: p.text, fontFamily: fonts.bold, fontSize: 15 }}>{formatCount(Math.round(entry.kcal), language)}</Text>
      </MotionPressable>)}
    </View>}
  </View>;
}
