/**
 * Shared onboarding frame: back arrow + YOU / GOAL / RHYTHM progress, a large question heading with a
 * short description, the step's content, and a fixed Continue button above the bottom safe area.
 * Every colour comes from the active palette, so switching Volt ↔ Lotus on the first question recolours
 * the whole screen immediately.
 */
import React from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import Animated, { LinearTransition } from 'react-native-reanimated';
import { Text } from '../LocalizedText';
import { MotionPressable } from '../MotionPressable';
import { usePalette } from '../voltKit';
import { useReducedMotion } from '../motion';
import { brandFor, fonts, type Palette } from '../theme';
import { localize } from '../../core/i18n';
import { sectionProgress } from '../../core/onboardingFlow';
import type { Language } from '../../core/types';

export const ONBOARDING_GUTTER = 22;
const FOOTER_HEIGHT = 60;

/** Continue colours: deep brand surface with the bright accent circle in Light; the accent surface in Dark. */
export function continueColors(p: Readonly<Palette>) {
  const brand = brandFor(p.style);
  return p.light
    ? { surface: brand.indigo, label: '#FFFFFF', circle: p.lime, arrow: brand.ink }
    : { surface: p.accent, label: p.accentText, circle: p.accentText, arrow: p.accent };
}

function ProgressLine({ fill, track, color, reduced }: { fill: number; track: string; color: string; reduced: boolean }) {
  return <View style={{ height: 3, borderRadius: 2, overflow: 'hidden', backgroundColor: track }}>
    <Animated.View layout={reduced ? undefined : LinearTransition.duration(320)} style={{ width: `${fill * 100}%`, height: '100%', borderRadius: 2, backgroundColor: color }}/>
  </View>;
}

export function OnboardingProgress({ step, language }: { step: number; language: Language }) {
  const p = usePalette();
  const reduced = useReducedMotion();
  const sections = sectionProgress(step);
  const flex = [2, 1, 1.5];
  const current = sections.find(section => section.state === 'current');
  return <View accessible accessibilityRole="progressbar" accessibilityLabel={`${localize('Onboarding progress', language)}: ${current ? localize(current.label, language) : ''}`}
    accessibilityValue={{ min: 1, max: 6, now: step + 1 }} style={{ flex: 1, flexDirection: 'row', gap: 8 }}>
    {sections.map((section, index) => <View key={section.key} style={{ flex: flex[index], gap: 6 }}>
      <Text numberOfLines={1} style={{ color: section.state === 'upcoming' ? p.muted : p.text, fontFamily: fonts.bold, fontSize: 11, letterSpacing: 0.9 }}>{section.label}</Text>
      <ProgressLine fill={section.fill} track={p.light ? p.border : p.borderStrong} color={p.accent} reduced={reduced}/>
    </View>)}
  </View>;
}

export function ContinueButton({ label = 'Continue', onPress, disabled = false, language }: { label?: string; onPress: () => void; disabled?: boolean; language: Language }) {
  const p = usePalette();
  const c = continueColors(p);
  const forward = language === 'ar' ? 'arrow-back' : 'arrow-forward';
  return <MotionPressable pressScale={0.98} accessibilityRole="button" accessibilityLabel={localize(label, language)} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
    style={{ minHeight: FOOTER_HEIGHT, borderRadius: FOOTER_HEIGHT / 2, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12, paddingHorizontal: 24, backgroundColor: c.surface, opacity: disabled ? 0.42 : 1 }}>
    <Text numberOfLines={1} maxFontSizeMultiplier={1.4} style={{ color: c.label, fontFamily: fonts.displayHeavy, fontSize: 17 }}>{label}</Text>
    <View style={{ width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: c.circle }}>
      <Ionicons name={forward} size={17} color={c.arrow}/>
    </View>
  </MotionPressable>;
}

/**
 * `scroll` for list-like steps; measurement steps pass `scroll={false}` so their own rulers and wheels
 * own the gestures (no nested vertical scrolling).
 */
export function OnboardingLayout({ step, language, title, description, onBack, onContinue, continueDisabled, continueLabel, scroll = true, children }: {
  step: number; language: Language; title: string; description?: string; onBack?: () => void; onContinue: () => void; continueDisabled?: boolean; continueLabel?: string; scroll?: boolean; children: React.ReactNode;
}) {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const footerSpace = FOOTER_HEIGHT + Math.max(insets.bottom, 16) + 24;
  const heading = <View style={{ gap: 10, marginBottom: 22 }}>
    <Text accessibilityRole="header" maxFontSizeMultiplier={1.35} style={{ color: p.text, fontFamily: fonts.displayHeavy, fontSize: 30, lineHeight: language === 'ar' ? 44 : 35, letterSpacing: -0.6 }}>{title}</Text>
    {!!description && <Text maxFontSizeMultiplier={1.5} style={{ color: p.muted, fontFamily: fonts.medium, fontSize: 15, lineHeight: 22 }}>{description}</Text>}
  </View>;
  return <View style={{ flex: 1, backgroundColor: p.bg, direction: language === 'ar' ? 'rtl' : 'ltr' }}>
    <View style={{ paddingTop: insets.top + 10, paddingHorizontal: ONBOARDING_GUTTER, paddingBottom: 18, flexDirection: 'row', alignItems: 'center', gap: 14 }}>
      <View style={{ width: 36 }}>
        {onBack && <MotionPressable pressScale={0.9} accessibilityRole="button" accessibilityLabel={localize('Back', language)} hitSlop={8} onPress={onBack}
          style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name={language === 'ar' ? 'chevron-forward' : 'chevron-back'} size={22} color={p.text}/>
        </MotionPressable>}
      </View>
      <OnboardingProgress step={step} language={language}/>
    </View>
    {scroll
      ? <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: ONBOARDING_GUTTER, paddingTop: 6, paddingBottom: footerSpace }} showsVerticalScrollIndicator={false}>{heading}{children}</ScrollView>
      : <View style={{ flex: 1, paddingHorizontal: ONBOARDING_GUTTER, paddingTop: 6, paddingBottom: footerSpace }}>{heading}{children}</View>}
    <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: ONBOARDING_GUTTER, paddingTop: 12, paddingBottom: Math.max(insets.bottom, 16) + 8, backgroundColor: p.bg }}>
      <View style={{ width: '100%', maxWidth: 560, alignSelf: 'center' }}>
        <ContinueButton label={continueLabel} onPress={onContinue} disabled={continueDisabled} language={language}/>
      </View>
    </View>
  </View>;
}
