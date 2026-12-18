/**
 * The six onboarding questions. Each step is presentational: values come in as props and every
 * change goes straight back to the onboarding screen, which owns the answers (so going Back never
 * loses them) and the canonical units.
 */
import React, { useMemo, useState } from 'react';
import { useWindowDimensions, View, type LayoutChangeEvent } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from '../LocalizedText';
import { MotionPressable, TapPressable as Pressable } from '../MotionPressable';
import { usePalette } from '../voltKit';
import { brandFor, fonts } from '../theme';
import { Wheel, WHEEL_ITEM, WHEEL_HEIGHT } from '../WheelTimePicker';
import { Ruler, StepButton, UnitSwitch } from './Ruler';
import { ONBOARDING_GUTTER } from './OnboardingLayout';
import { localize } from '../../core/i18n';
import { ageOnDay } from '../../../shared/ageEligibility';
import {
  BIRTH_MIN_YEAR, BMI_BANDS, EXPERIENCE_OPTIONS, GOAL_OPTIONS, birthKey, bmi, bmiBand, bmiPosition, daysInMonth, formatFeetInches, heightDisplay, heightFromDisplay, heightScale,
  nextBirthday, normalizeBirth, scaleIndex, scaleValue, weightDisplay, weightFromDisplay, weightScale,
  type BirthParts, type BodyChoice, type ExperienceKey, type GoalKey, type UnitSystem,
} from '../../core/onboardingFlow';
import type { Language } from '../../core/types';

const localeOf = (language: Language) => language === 'fr' ? 'fr-FR' : language === 'ar' ? 'ar-u-nu-arab' : 'en-GB';
const number = (value: number, language: Language, digits = 0) => new Intl.NumberFormat(localeOf(language), { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value);

// ---------------------------------------------------------------------------
// 1 · Body profile and initial look

export function BodyStep({ value, onChange, language }: { value: BodyChoice | null; onChange: (value: BodyChoice) => void; language: Language }) {
  const p = usePalette();
  const card = (choice: 'male' | 'female') => {
    const on = value === choice;
    const look = brandFor(choice === 'male' ? 'volt' : 'lotus');
    const title = choice === 'male' ? 'Male' : 'Female';
    const subtitle = choice === 'male' ? 'Volt look' : 'Lotus look';
    return <MotionPressable key={choice} pressScale={0.97} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={`${localize(title, language)}, ${localize(subtitle, language)}`} onPress={() => onChange(choice)}
      style={{ flex: 1, minWidth: 140, minHeight: 190, padding: 18, borderRadius: 24, backgroundColor: p.c8, borderWidth: 2, borderColor: on ? p.accent : p.light ? 'transparent' : p.c8Line, justifyContent: 'space-between', ...(p.light ? { boxShadow: '0px 10px 26px -16px rgba(11,20,70,0.30)' } : {}) }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        {[look.indigo, look.lavender, look.orchid].map((color, index) => <View key={color} style={{ width: 28, height: 28, borderRadius: 14, marginStart: index ? -8 : 0, backgroundColor: color, borderWidth: 2, borderColor: p.c8 }}/>)}
      </View>
      {on && <View style={{ position: 'absolute', top: 14, end: 14, width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: p.accent }}><Ionicons name="checkmark" size={16} color={p.accentText}/></View>}
      <View style={{ gap: 2 }}>
        <Text style={{ color: p.text, fontFamily: fonts.displayHeavy, fontSize: 26, letterSpacing: -0.5 }}>{title}</Text>
        <Text style={{ color: p.muted, fontFamily: fonts.semibold, fontSize: 13 }}>{subtitle}</Text>
      </View>
    </MotionPressable>;
  };
  const neutral = value === 'unspecified';
  return <View accessibilityRole="radiogroup" style={{ gap: 18 }}>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>{card('male')}{card('female')}</View>
    <Pressable accessibilityRole="radio" accessibilityState={{ checked: neutral }} onPress={() => onChange('unspecified')}
      style={{ alignSelf: 'center', minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, borderRadius: 22, backgroundColor: neutral ? p.soft1 : 'transparent', borderWidth: neutral ? 1.5 : 0, borderColor: p.accent }}>
      {neutral && <Ionicons name="checkmark" size={16} color={p.accent}/>}
      <Text style={{ color: neutral ? p.text : p.muted, fontFamily: fonts.bold, fontSize: 14 }}>Prefer not to say</Text>
    </Pressable>
  </View>;
}

// ---------------------------------------------------------------------------
// 2 · Birthday

export function BirthdayStep({ value, onChange, today, language }: { value: BirthParts; onChange: (value: BirthParts) => void; today: string; language: Language }) {
  const p = usePalette();
  const { width } = useWindowDimensions();
  const locale = localeOf(language);
  const thisYear = Number(today.slice(0, 4));
  const months = useMemo(() => Array.from({ length: 12 }, (_, index) => new Intl.DateTimeFormat(locale, { month: 'long' }).format(new Date(2000, index, 1, 12))), [locale]);
  const days = useMemo(() => Array.from({ length: daysInMonth(value.year, value.month) }, (_, index) => number(index + 1, language)), [value.year, value.month, language]);
  // Newest year at the top, like the reference.
  const years = useMemo(() => {
    const format = new Intl.NumberFormat(locale, { useGrouping: false });
    return Array.from({ length: thisYear - BIRTH_MIN_YEAR + 1 }, (_, index) => format.format(thisYear - index));
  }, [thisYear, locale]);
  const inner = Math.min(width, 560) - ONBOARDING_GUTTER * 2;
  const columns = { day: Math.floor(inner * 0.22), month: Math.floor(inner * 0.46), year: Math.floor(inner * 0.3) };
  const wheelFont = language === 'ar' ? fonts.arabicBold : fonts.displayHeavy;
  const set = (next: Partial<BirthParts>) => onChange(normalizeBirth({ ...value, ...next }, today));
  const iso = birthKey(value.year, value.month, value.day);
  const age = ageOnDay(iso, today);
  const next = nextBirthday(iso, today);
  const adult = age !== null && age >= 18;
  const header = (label: string, w: number) => <Text style={{ width: w, textAlign: 'center', color: p.muted, fontFamily: fonts.bold, fontSize: 11, letterSpacing: 0.9 }}>{label}</Text>;
  return <View style={{ gap: 18 }}>
    <View style={{ flexDirection: 'row', justifyContent: 'center' }}>{header('DAY', columns.day)}{header('MONTH', columns.month)}{header('YEAR', columns.year)}</View>
    <View style={{ height: WHEEL_HEIGHT, flexDirection: 'row', justifyContent: 'center' }}>
      {/* Shared highlighted selection row behind the three wheels. */}
      <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: WHEEL_ITEM * 2 - 4, height: WHEEL_ITEM + 8, borderRadius: 18, backgroundColor: p.c8, borderWidth: p.light ? 0 : 1, borderColor: p.c8Line, ...(p.light ? { boxShadow: '0px 10px 24px -14px rgba(11,20,70,0.35)' } : {}) }}/>
      <Wheel label={localize('Day', language)} items={days} index={value.day - 1} onChange={index => set({ day: index + 1 })} width={columns.day} compact={false} fontSize={21} rawFontFamily={wheelFont}/>
      <Wheel label={localize('Month', language)} items={months} index={value.month - 1} onChange={index => set({ month: index + 1 })} width={columns.month} compact={false} fontSize={21} rawFontFamily={wheelFont}/>
      <Wheel label={localize('Year', language)} items={years} index={thisYear - value.year} onChange={index => set({ year: thisYear - index })} width={columns.year} compact={false} fontSize={21} rawFontFamily={wheelFont}/>
    </View>
    <View accessible accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 18, borderRadius: 22, backgroundColor: p.c8, borderWidth: p.light ? 0 : 1, borderColor: p.c8Line }}>
      {age !== null && <Text style={{ color: adult ? p.text : p.danger, fontFamily: fonts.displayHeavy, fontSize: 36, letterSpacing: -1 }}>{number(age, language)}</Text>}
      <Text style={{ flex: 1, color: adult ? p.muted : p.danger, fontFamily: fonts.medium, fontSize: 14, lineHeight: 20 }}>
        {!adult ? localize('You must be at least 18 years old to continue.', language) : ageSentence(language, next, locale)}
      </Text>
    </View>
  </View>;
}

function ageSentence(language: Language, next: ReturnType<typeof nextBirthday>, locale: string) {
  if (!next) return '';
  if (next.isToday) return localize('years old. Happy birthday!', language);
  const [y, m, d] = next.day.split('-').map(Number);
  const date = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long' }).format(new Date(y, m - 1, d, 12));
  const turning = number(next.turning, language);
  if (language === 'fr') return `ans. Vous aurez ${turning} ans le ${date}.`;
  if (language === 'ar') return `سنة. ستبلغ ${turning} في ${date}.`;
  return `years old. You turn ${turning} on ${date}.`;
}

// ---------------------------------------------------------------------------
// 3 · Height (vertical ruler)

export function HeightStep({ heightCm, onChange, unit, onUnit, language }: { heightCm: number; onChange: (cm: number) => void; unit: UnitSystem; onUnit: (unit: UnitSystem) => void; language: Language }) {
  const p = usePalette();
  const [area, setArea] = useState(0);
  const scale = useMemo(() => heightScale(unit), [unit]);
  const shown = heightDisplay(heightCm, unit);
  const inches = heightDisplay(heightCm, 'imperial');
  const centimetres = heightDisplay(heightCm, 'metric');
  const primary = unit === 'metric' ? number(centimetres, language) : formatFeetInches(inches);
  const secondary = unit === 'metric' ? formatFeetInches(inches) : `${number(centimetres, language)} cm`;
  const valueText = unit === 'metric' ? `${number(centimetres, language)} ${localize('centimetres', language)}` : `${Math.floor(inches / 12)} ${localize('feet', language)} ${inches % 12} ${localize('inches', language)}`;
  const set = (display: number) => onChange(heightFromDisplay(display, unit));
  const step = (direction: 1 | -1) => set(scaleValue(scale, scaleIndex(scale, shown) + direction));
  const formatLabel = useMemo(() => unit === 'metric' ? (value: number) => number(value, language) : (value: number) => `${Math.round(value / 12)}′`, [unit, language]);
  return <View onLayout={(event: LayoutChangeEvent) => setArea(event.nativeEvent.layout.height)} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
    <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
      <Text adjustsFontSizeToFit numberOfLines={1} maxFontSizeMultiplier={1.2} style={{ color: p.text, fontFamily: fonts.displayHeavy, fontSize: unit === 'metric' ? 84 : 64, letterSpacing: -3, includeFontPadding: false }}>{primary}</Text>
      <Text style={{ color: p.muted, fontFamily: fonts.displayHeavy, fontSize: 22 }}>{unit === 'metric' ? 'cm' : 'ft / in'}</Text>
      <Text style={{ color: p.muted, fontFamily: fonts.semibold, fontSize: 16 }}>{secondary}</Text>
      <View style={{ flexDirection: 'row', gap: 12, marginTop: 22, marginBottom: 18 }}>
        <StepButton icon="add" label={localize('Increase height', language)} onStep={() => step(1)}/>
        <StepButton icon="remove" label={localize('Decrease height', language)} onStep={() => step(-1)}/>
      </View>
      <UnitSwitch value={unit} onChange={onUnit}/>
    </View>
    {area > 0 && <Ruler key={unit} scale={scale} value={shown} onChange={set} orientation="vertical" length={Math.min(area, 520)} cross={130}
      formatLabel={formatLabel} accessibilityLabel={localize('Height', language)} valueText={valueText}/>}
  </View>;
}

// ---------------------------------------------------------------------------
// 4 · Weight (horizontal ruler) and BMI

export function WeightStep({ weightKg, heightCm, onChange, unit, onUnit, language }: { weightKg: number; heightCm: number; onChange: (kg: number) => void; unit: UnitSystem; onUnit: (unit: UnitSystem) => void; language: Language }) {
  const p = usePalette();
  const { width } = useWindowDimensions();
  const scale = useMemo(() => weightScale(unit), [unit]);
  const shown = weightDisplay(weightKg, unit);
  const unitLabel = unit === 'metric' ? 'kg' : 'lb';
  const set = (display: number) => onChange(weightFromDisplay(display, unit));
  const step = (direction: 1 | -1) => set(scaleValue(scale, scaleIndex(scale, shown) + direction));
  const formatLabel = useMemo(() => (value: number) => number(value, language), [language]);
  // BMI uses the exact canonical values from the previous steps.
  const value = bmi(weightKg, heightCm);
  return <View style={{ flex: 1, gap: 14 }}>
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: 6 }}>
      <Text adjustsFontSizeToFit numberOfLines={1} maxFontSizeMultiplier={1.2} style={{ color: p.text, fontFamily: fonts.displayHeavy, fontSize: 76, letterSpacing: -3, includeFontPadding: false }}>{number(shown, language, 1)}</Text>
      <Text style={{ color: p.muted, fontFamily: fonts.displayHeavy, fontSize: 20, marginBottom: 12 }}>{unitLabel}</Text>
    </View>
    <View style={{ marginHorizontal: -ONBOARDING_GUTTER }}>
      <Ruler key={unit} scale={scale} value={shown} onChange={set} orientation="horizontal" length={Math.min(width, 620)} cross={52}
        formatLabel={formatLabel} accessibilityLabel={localize('Weight', language)} valueText={`${number(shown, language, 1)} ${localize(unit === 'metric' ? 'kilograms' : 'pounds', language)}`}/>
    </View>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <StepButton icon="remove" label={localize('Decrease weight', language)} onStep={() => step(-1)}/>
      <Text style={{ flex: 1, textAlign: 'center', color: p.muted, fontFamily: fonts.semibold, fontSize: 12.5 }}>Scroll the ruler or hold a button</Text>
      <StepButton icon="add" label={localize('Increase weight', language)} onStep={() => step(1)}/>
    </View>
    {value !== null && <BmiCard value={value} language={language}/>}
    <View style={{ alignItems: 'center' }}><UnitSwitch value={unit} onChange={onUnit}/></View>
  </View>;
}

function BmiCard({ value, language }: { value: number; language: Language }) {
  const p = usePalette();
  const band = bmiBand(value);
  const label = BMI_BANDS.find(item => item.band === band)!.label;
  const position = bmiPosition(value);
  return <View accessible accessibilityLabel={`BMI ${number(value, language, 1)}, ${localize(label, language)}. ${localize('A rough reference for height and weight, not a verdict on your health.', language)}`}
    style={{ gap: 8, padding: 16, borderRadius: 22, backgroundColor: p.c8, borderWidth: p.light ? 0 : 1, borderColor: p.c8Line }}>
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
      <Text style={{ color: p.muted, fontFamily: fonts.bold, fontSize: 11, letterSpacing: 0.9 }}>BMI</Text>
      <Text style={{ color: p.text, fontFamily: fonts.displayHeavy, fontSize: 20 }}>{number(value, language, 1)}</Text>
    </View>
    <View style={{ direction: 'ltr' }}>
      <View style={{ flexDirection: 'row', gap: 4, height: 8 }}>
        {BMI_BANDS.map(item => <View key={item.band} style={{ flex: 1, borderRadius: 4, backgroundColor: item.band === 'typical' ? (p.light ? p.paleBlue : p.soft1) : p.light ? p.soft1 : p.qTrack }}/>)}
      </View>
      <View style={{ position: 'absolute', top: -5, left: `${position * 100}%`, marginLeft: -9, width: 18, height: 18, borderRadius: 9, backgroundColor: p.text, borderWidth: 3, borderColor: p.c8 }}/>
      <View style={{ flexDirection: 'row', gap: 4, marginTop: 6 }}>
        {BMI_BANDS.map(item => <Text key={item.band} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ flex: 1, textAlign: 'center', color: item.band === band ? p.text : p.muted, fontFamily: item.band === band ? fonts.bold : fonts.medium, fontSize: 11 }}>{item.label}</Text>)}
      </View>
    </View>
    <Text style={{ color: p.muted, fontFamily: fonts.medium, fontSize: 12, lineHeight: 17 }}>A rough reference for height and weight, not a verdict on your health.</Text>
  </View>;
}

// ---------------------------------------------------------------------------
// 5 · Main goal

export function GoalStep({ value, onChange, language }: { value: GoalKey | null; onChange: (value: GoalKey) => void; language: Language }) {
  const p = usePalette();
  return <View accessibilityRole="radiogroup" style={{ gap: 12 }}>
    {GOAL_OPTIONS.map((option, index) => {
      const on = value === option.key;
      return <MotionPressable key={option.key} pressScale={0.98} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={`${localize(option.title, language)}. ${localize(option.detail, language)}`} onPress={() => onChange(option.key)}
        style={{ flexDirection: 'row', gap: 16, paddingVertical: 18, paddingHorizontal: 18, borderRadius: 22, backgroundColor: p.c8, borderWidth: 2, borderColor: on ? p.accent : p.light ? 'transparent' : p.c8Line, ...(p.light ? { boxShadow: '0px 8px 22px -16px rgba(11,20,70,0.30)' } : {}) }}>
        <Text style={{ color: on ? p.accent : p.muted, fontFamily: fonts.bold, fontSize: 12, marginTop: 6 }}>{`0${index + 1}`}</Text>
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={{ color: p.text, fontFamily: fonts.displayHeavy, fontSize: 20, letterSpacing: -0.3 }}>{option.title}</Text>
          <Text style={{ color: p.muted, fontFamily: fonts.medium, fontSize: 13.5, lineHeight: 19 }}>{option.detail}</Text>
        </View>
        {on && <Ionicons name="checkmark-circle" size={22} color={p.accent}/>}
      </MotionPressable>;
    })}
  </View>;
}

// ---------------------------------------------------------------------------
// 6 · Training experience (ascending blocks)

export function RhythmStep({ value, onChange, language }: { value: ExperienceKey | null; onChange: (value: ExperienceKey) => void; language: Language }) {
  const p = usePalette();
  const tallest = 210;
  const selected = EXPERIENCE_OPTIONS.find(option => option.key === value);
  return <View style={{ gap: 18 }}>
    <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, minHeight: tallest + 34 }}>
      {EXPERIENCE_OPTIONS.map(option => {
        const on = value === option.key;
        return <MotionPressable key={option.key} pressScale={0.97} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={`${localize(option.title, language)}. ${localize(option.detail, language)}`} onPress={() => onChange(option.key)}
          style={{ flex: 1, gap: 8, justifyContent: 'flex-end' }}>
          <Text numberOfLines={2} style={{ color: on ? p.text : p.muted, fontFamily: fonts.displayHeavy, fontSize: 15 }}>{option.title}</Text>
          <View style={{ height: Math.round(tallest * option.height), borderRadius: 18, backgroundColor: on ? p.accent : p.light ? p.soft1 : p.card2 }}/>
        </MotionPressable>;
      })}
    </View>
    <Text accessibilityLiveRegion="polite" style={{ color: p.muted, fontFamily: fonts.medium, fontSize: 15, lineHeight: 22 }}>{selected ? selected.detail : 'Pick the one that fits best.'}</Text>
  </View>;
}
