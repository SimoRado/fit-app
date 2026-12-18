import React from 'react';
import { View } from 'react-native';
import type { CalorieSummary as Summary } from '../core/homeSummary';
import { formatCount } from '../core/homeSummary';
import { mealTitle } from '../core/nutritionDashboard';
import type { Meal } from '../core/nutrition';
import type { Language } from '../core/types';
import type { Palette } from './theme';
import { fonts } from './theme';
import { Text } from './LocalizedText';
import { usePalette } from './voltKit';

/** One colour per meal, shared by the calorie bar, its legend and the Nutrition meal sections. */
export const mealColor = (p: Readonly<Palette>, meal: Meal) => meal === 'breakfast' ? p.mealBreakfast : meal === 'lunch' ? p.mealLunch : meal === 'dinner' ? p.mealDinner : p.mealSnacks;

/** Visible bar pieces: empty meals draw nothing; a separator only between pieces, never at a filled end. */
export function barSegments(summary: Pick<Summary, 'segments'>) {
  const visible = summary.segments.filter(segment => segment.share > 0);
  const filled = visible.reduce((sum, segment) => sum + segment.share, 0) >= 0.999;
  return visible.map((segment, index) => ({ ...segment, width: Math.min(1, segment.share), separator: !(filled && index === visible.length - 1) }));
}

/**
 * Calorie headline (left / eaten / target), the meal-segmented bar and the four-meal legend. Home and
 * Nutrition render this same component from the same `calorieSummary` maths.
 * - Over the target the bar is scaled to what was eaten and a marker shows where the target sits.
 * - Without a target the bar is replaced by `missingTarget` (Home: a hint; Nutrition: a button).
 */
export function CalorieSummaryBlock({ summary, language, missingTarget }: { summary: Summary | null; language: Language; missingTarget: React.ReactNode }) {
  const p = usePalette();
  const target = summary?.target ?? null;
  const consumed = Math.round(summary?.consumed ?? 0);
  const headline = summary?.headline;
  const over = !!headline?.over;
  const targetMark = target && over && consumed > 0 ? Math.min(1, target / consumed) : null;
  const segments = summary ? barSegments(summary) : [];
  return <View>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', columnGap: 12, rowGap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', flexShrink: 1, gap: 6 }}>
        <Text style={{ color: p.text, fontFamily: fonts.displayHeavy, fontSize: 40, letterSpacing: -1.6, includeFontPadding: false }}>{headline ? formatCount(Math.round(headline.value), language) : '—'}</Text>
        <Text style={{ color: p.muted, fontFamily: fonts.bold, fontSize: 13.5 }}>{headline?.label ?? 'kcal left'}</Text>
      </View>
      <View style={{ flexDirection: 'row', gap: 18 }}>
        <Stat label="Eaten" value={formatCount(consumed, language)}/>
        <Stat label="Target" value={target ? formatCount(target, language) : '—'}/>
      </View>
    </View>
    {target ? <View style={{ marginTop: 14 }}>
      <View accessible={false} importantForAccessibility="no-hide-descendants" style={{ height: 14, borderRadius: 7, overflow: 'hidden', flexDirection: 'row', backgroundColor: p.light ? p.soft1 : p.qTrack }}>
        {segments.map(segment => <View key={segment.meal} style={{ width: `${segment.width * 100}%`, backgroundColor: mealColor(p, segment.meal), borderEndWidth: segment.separator ? 2 : 0, borderColor: p.c8 }}/>)}
        {targetMark !== null && <View style={{ position: 'absolute', top: 0, bottom: 0, start: `${targetMark * 100}%`, width: 2, marginStart: -1, backgroundColor: p.text }}/>}
      </View>
    </View> : missingTarget}
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 8, marginTop: 12 }}>
      {(summary?.segments ?? []).map(segment => <View key={segment.meal} style={{ width: '50%', flexDirection: 'row', alignItems: 'center', gap: 8, paddingEnd: 8 }}>
        <View style={{ width: 12, height: 12, borderRadius: 3, backgroundColor: mealColor(p, segment.meal) }}/>
        <Text numberOfLines={1} style={{ flexShrink: 1, color: p.muted, fontFamily: fonts.semibold, fontSize: 13.5 }}>{mealTitle[segment.meal]}</Text>
        <Text style={{ color: p.text, fontFamily: fonts.bold, fontSize: 13.5 }}>{segment.kcal > 0 ? formatCount(Math.round(segment.kcal), language) : '—'}</Text>
      </View>)}
    </View>
  </View>;
}

function Stat({ label, value }: { label: string; value: string }) {
  const p = usePalette();
  return <View style={{ alignItems: 'flex-end' }}>
    <Text style={{ color: p.muted, fontFamily: fonts.bold, fontSize: 11, letterSpacing: 0.6, textTransform: 'uppercase' }}>{label}</Text>
    <Text style={{ color: p.text, fontFamily: fonts.displayHeavy, fontSize: 19 }}>{value}</Text>
  </View>;
}
