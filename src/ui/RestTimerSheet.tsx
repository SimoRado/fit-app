import React, { useState } from 'react';
import { View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from './LocalizedText';
import { Button, message } from './components';
import { MotionPressable } from './MotionPressable';
import { fonts } from './theme';
import { usePalette } from './voltKit';
import { MAX_REST_SECONDS, MIN_REST_SECONDS, REST_PRESETS, clampRestSeconds, formatRestSeconds } from '../core/restTimer';

/** Body of the "Default rest time" sheet: presets plus a 15-second custom stepper, saved on Apply. */
export function RestTimerSheet({ initial, onSave, close }: { initial: number; onSave: (seconds: number) => Promise<void>; close: (after?: () => void) => void }) {
  const p = usePalette();
  const [seconds, setSeconds] = useState(initial);
  const custom = !REST_PRESETS.includes(seconds as typeof REST_PRESETS[number]);
  const step = (delta: number) => setSeconds(value => clampRestSeconds(value + delta));
  const chip = (on: boolean) => ({ width: '31%' as const, flexGrow: 1, minHeight: 48, borderRadius: 999, alignItems: 'center' as const, justifyContent: 'center' as const, borderWidth: 1.5, borderColor: on ? p.accent : p.borderStrong, backgroundColor: on ? p.accent : p.c8 });
  return <View style={{ gap: 14 }}>
    <Text style={{ color: p.muted, fontSize: 13.5, lineHeight: 20 }}>Choose how long you want to rest between sets.</Text>
    <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {REST_PRESETS.map(value => {
        const on = seconds === value;
        return <MotionPressable key={value} selected={on} pressScale={0.97} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={formatRestSeconds(value)} onPress={() => setSeconds(value)} style={chip(on)}>
          <Text style={{ color: on ? p.accentText : p.text, fontFamily: fonts.bold, fontSize: 14 }}>{formatRestSeconds(value)}</Text>
        </MotionPressable>;
      })}
    </View>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 22, backgroundColor: p.light ? p.soft1 : p.card2, borderWidth: custom ? 1.5 : 0, borderColor: p.accent }}>
      <View style={{ flex: 1 }}>
        <Text style={{ color: p.muted, fontFamily: fonts.bold, fontSize: 11, letterSpacing: 0.8, textTransform: 'uppercase' }}>Custom</Text>
        <Text accessibilityLiveRegion="polite" style={{ color: p.text, fontFamily: fonts.displayHeavy, fontSize: 22, fontVariant: ['tabular-nums'] }}>{formatRestSeconds(seconds)}</Text>
      </View>
      <MotionPressable pressScale={0.92} accessibilityRole="button" accessibilityLabel="15 seconds less" accessibilityState={{ disabled: seconds <= MIN_REST_SECONDS }} disabled={seconds <= MIN_REST_SECONDS} onPress={() => step(-15)}
        style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: p.c8, opacity: seconds <= MIN_REST_SECONDS ? 0.4 : 1 }}><Ionicons name="remove" size={20} color={p.text}/></MotionPressable>
      <MotionPressable pressScale={0.92} accessibilityRole="button" accessibilityLabel="15 seconds more" accessibilityState={{ disabled: seconds >= MAX_REST_SECONDS }} disabled={seconds >= MAX_REST_SECONDS} onPress={() => step(15)}
        style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: p.c8, opacity: seconds >= MAX_REST_SECONDS ? 0.4 : 1 }}><Ionicons name="add" size={20} color={p.text}/></MotionPressable>
    </View>
    <Button title="Save" disabled={seconds === initial} onPress={async () => {
      try { await onSave(seconds); close(); } catch (error) { message(error); }
    }}/>
  </View>;
}
