/**
 * Measurement controls for onboarding: a snapping ruler (horizontal for weight, vertical for height),
 * press-and-hold stepper buttons and the Metric / Imperial switch. Built on FlatList (virtualised, so a
 * 4,801-position kilogram ruler stays light on low-end Android) — no extra dependency.
 *
 * The ruler reports a value only while the user drags or flings it. A value changed from outside
 * (stepper buttons, unit switch, accessibility actions) scrolls the ruler without echoing it back.
 * Ticks are memoised, so scrolling re-renders only the screen's number, never the tick list.
 */
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, View, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from '../LocalizedText';
import { MotionPressable, TapPressable as Pressable } from '../MotionPressable';
import { usePalette } from '../voltKit';
import { useReducedMotion } from '../motion';
import { fonts } from '../theme';
import { scaleCount, scaleIndex, scaleValue, tickKind, type RulerScale, type UnitSystem } from '../../core/onboardingFlow';

const SPACING = { horizontal: 11, vertical: 9 } as const;

type TickProps = { kind: 'major' | 'mid' | 'minor'; label: string | null; vertical: boolean; spacing: number; strong: string; soft: string; text: string; cross: number };
const Tick = memo(function Tick({ kind, label, vertical, spacing, strong, soft, text, cross }: TickProps) {
  const length = kind === 'major' ? cross * 0.5 : kind === 'mid' ? cross * 0.34 : cross * 0.22;
  const color = kind === 'minor' ? soft : strong;
  const width = kind === 'minor' ? 1.5 : 2;
  if (vertical) {
    return <View style={{ height: spacing, width: cross, justifyContent: 'center', alignItems: 'flex-end' }}>
      <View style={{ height: width, width: length, borderRadius: 1, backgroundColor: color }}/>
      {label !== null && <Text numberOfLines={1} style={{ position: 'absolute', right: length + 10, width: 64, textAlign: 'right', color: text, fontFamily: fonts.bold, fontSize: 15 }}>{label}</Text>}
    </View>;
  }
  return <View style={{ width: spacing, height: cross, alignItems: 'center' }}>
    <View style={{ width, height: length, borderRadius: 1, backgroundColor: color }}/>
    {label !== null && <Text numberOfLines={1} style={{ position: 'absolute', top: cross * 0.5 + 12, width: 64, left: spacing / 2 - 32, textAlign: 'center', color: text, fontFamily: fonts.bold, fontSize: 14 }}>{label}</Text>}
  </View>;
});

export function Ruler({ scale, value, onChange, orientation, length, cross, formatLabel, accessibilityLabel, valueText }: {
  scale: RulerScale;
  /** Current value in display units. */
  value: number;
  onChange: (value: number) => void;
  orientation: 'horizontal' | 'vertical';
  /** Visible length along the scroll axis. */
  length: number;
  /** Size across the scroll axis (tick area). */
  cross: number;
  formatLabel: (value: number) => string;
  accessibilityLabel: string;
  valueText: string;
}) {
  const p = usePalette();
  const reduced = useReducedMotion();
  const vertical = orientation === 'vertical';
  const spacing = SPACING[orientation];
  const count = scaleCount(scale);
  // Vertical rulers read high → low from the top, like the reference.
  const positionOf = useCallback((index: number) => vertical ? count - 1 - index : index, [vertical, count]);
  const data = useMemo(() => Array.from({ length: count }, (_, position) => position), [count]);
  const pad = Math.max(0, length / 2 - spacing / 2);
  const list = useRef<FlatList<number>>(null);
  const active = useRef(false);
  const settledIndex = useRef(scaleIndex(scale, value));
  const ready = useRef(false);

  const scrollTo = useCallback((index: number, animated: boolean) => {
    list.current?.scrollToOffset({ offset: positionOf(index) * spacing, animated });
  }, [positionOf, spacing]);

  // Outside changes (buttons, unit switch, accessibility) move the ruler; the ruler's own changes do not loop back.
  useEffect(() => {
    const index = scaleIndex(scale, value);
    if (index === settledIndex.current || active.current) return;
    settledIndex.current = index;
    if (ready.current) scrollTo(index, !reduced);
  }, [scale, value, reduced, scrollTo]);

  const report = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (!active.current) return;
    const offset = vertical ? event.nativeEvent.contentOffset.y : event.nativeEvent.contentOffset.x;
    const position = Math.max(0, Math.min(count - 1, Math.round(offset / spacing)));
    const index = positionOf(position);
    if (index === settledIndex.current) return;
    settledIndex.current = index;
    onChange(scaleValue(scale, index));
  };
  const onLayout = (_: LayoutChangeEvent) => {
    if (ready.current) return;
    ready.current = true;
    requestAnimationFrame(() => scrollTo(settledIndex.current, false));
  };
  const step = (direction: 1 | -1) => {
    const index = Math.max(0, Math.min(count - 1, scaleIndex(scale, value) + direction));
    onChange(scaleValue(scale, index));
  };
  const renderItem = useCallback(({ item: position }: { item: number }) => {
    const index = positionOf(position);
    const kind = tickKind(scale, index);
    return <Tick kind={kind} label={kind === 'major' ? formatLabel(scaleValue(scale, index)) : null} vertical={vertical} spacing={spacing} strong={p.text} soft={p.line3} text={p.muted} cross={cross}/>;
  }, [positionOf, scale, formatLabel, vertical, spacing, p.text, p.line3, p.muted, cross]);
  // First render window only (the ruler is re-keyed when the unit changes).
  const [initial] = useState(() => Math.max(0, positionOf(scaleIndex(scale, value)) - Math.floor(pad / spacing)));
  const spacer = vertical ? { height: pad } : { width: pad };

  return <View accessible accessibilityRole="adjustable" accessibilityLabel={accessibilityLabel} accessibilityValue={{ text: valueText }}
    accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]} onAccessibilityAction={event => step(event.nativeEvent.actionName === 'increment' ? 1 : -1)}
    // Rulers read in measuring order in every language.
    style={{ direction: 'ltr', width: vertical ? cross : length, height: vertical ? length : cross + 40 }}>
    <FlatList ref={list} data={data} keyExtractor={String} renderItem={renderItem} horizontal={!vertical} onLayout={onLayout}
      getItemLayout={(_, index) => ({ length: spacing, offset: pad + index * spacing, index })} initialScrollIndex={initial}
      initialNumToRender={Math.ceil(length / spacing) + 6} maxToRenderPerBatch={40} windowSize={5} removeClippedSubviews
      ListHeaderComponent={<View style={spacer}/>} ListFooterComponent={<View style={spacer}/>}
      showsHorizontalScrollIndicator={false} showsVerticalScrollIndicator={false} snapToInterval={spacing} decelerationRate="fast" overScrollMode="never"
      scrollEventThrottle={16} onScroll={report}
      onScrollBeginDrag={() => { active.current = true; }}
      onMomentumScrollBegin={() => { active.current = true; }}
      onScrollEndDrag={event => { report(event); const velocity = vertical ? event.nativeEvent.velocity?.y : event.nativeEvent.velocity?.x; if (!velocity) active.current = false; }}
      onMomentumScrollEnd={event => { report(event); active.current = false; }}/>
    {/* Fixed centre indicator with the theme-coloured rounded endpoint. */}
    {vertical
      ? <View pointerEvents="none" style={{ position: 'absolute', top: length / 2 - 1.5, right: 0, width: cross + 10, height: 3, borderRadius: 2, backgroundColor: p.text }}>
          <View style={{ position: 'absolute', left: -8, top: -7, width: 17, height: 17, borderRadius: 9, backgroundColor: p.lime, borderWidth: 2.5, borderColor: p.text }}/>
        </View>
      : <View pointerEvents="none" style={{ position: 'absolute', left: length / 2 - 1.5, top: -6, width: 3, height: cross * 0.62 + 6, borderRadius: 2, backgroundColor: p.text }}>
          <View style={{ position: 'absolute', bottom: -8, left: -7, width: 17, height: 17, borderRadius: 9, backgroundColor: p.lime, borderWidth: 2.5, borderColor: p.text }}/>
        </View>}
  </View>;
}

/** Round +/− button. Tap for one step; hold for continuous steps that speed up. */
export function StepButton({ icon, label, onStep, size = 54 }: { icon: 'add' | 'remove'; label: string; onStep: () => void; size?: number }) {
  const p = usePalette();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef(onStep);
  useEffect(() => { latest.current = onStep; }, [onStep]);
  const stop = useCallback(() => { if (timer.current) clearTimeout(timer.current); timer.current = null; }, []);
  useEffect(() => stop, [stop]);
  // Screen readers activate with onPress only; a touch already stepped on press-in.
  const touched = useRef(false);
  const start = () => {
    stop();
    touched.current = true;
    latest.current();
    let delay = 380, repeats = 0;
    const tick = () => { latest.current(); repeats += 1; delay = repeats > 20 ? 35 : repeats > 6 ? 60 : 110; timer.current = setTimeout(tick, delay); };
    timer.current = setTimeout(tick, delay);
  };
  return <MotionPressable pressScale={0.9} accessibilityRole="button" accessibilityLabel={label} onPressIn={start} onPressOut={stop} onPress={() => { if (!touched.current) latest.current(); touched.current = false; }} hitSlop={6}
    style={{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: p.c8, borderWidth: p.light ? 0 : 1, borderColor: p.borderStrong, ...(p.light ? { boxShadow: '0px 8px 22px -10px rgba(11,20,70,0.30)' } : {}) }}>
    <Ionicons name={icon} size={size * 0.46} color={p.text}/>
  </MotionPressable>;
}

/** Metric / Imperial switch. Changing it never changes the stored measurement. */
export function UnitSwitch({ value, onChange }: { value: UnitSystem; onChange: (unit: UnitSystem) => void }) {
  const p = usePalette();
  return <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', alignSelf: 'flex-start', padding: 4, borderRadius: 999, backgroundColor: p.light ? p.soft1 : p.card2 }}>
    {(['metric', 'imperial'] as const).map(option => {
      const on = value === option;
      return <Pressable key={option} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => onChange(option)}
        style={{ minHeight: 40, minWidth: 92, paddingHorizontal: 16, borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? p.c8 : 'transparent', ...(on && p.light ? { boxShadow: '0px 2px 8px rgba(11,20,70,0.10)' } : {}) }}>
        <Text style={{ color: on ? p.text : p.muted, fontFamily: fonts.bold, fontSize: 14 }}>{option === 'metric' ? 'Metric' : 'Imperial'}</Text>
      </Pressable>;
    })}
  </View>;
}
