import { HStack, Image, ProgressView, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import { accessibilityLabel, containerBackground, font, foregroundStyle, lineLimit, minimumScaleFactor, padding, privacySensitive, tint, widgetURL } from '@expo/ui/swift-ui/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';
import { PlatformColor } from 'react-native';
import type { NutritionSnapshot } from './model';

const NutritionView = (props: NutritionSnapshot, environment: WidgetEnvironment) => {
  'widget';
  const date = environment.date;
  const today = date ? `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}` : props.day;
  const ready = props.state === 'ready' && props.day === today;
  const small = environment.widgetFamily === 'systemSmall';
  const tinted = environment.widgetRenderingMode === 'accented';
  const fg = tinted ? PlatformColor('label') : props.theme.foreground;
  const muted = tinted ? PlatformColor('secondaryLabel') : props.theme.muted;
  const accent = tinted ? PlatformColor('label') : props.theme.accent;
  return (
    <VStack spacing={small ? 5 : 8} alignment={props.rtl ? 'trailing' : 'leading'} modifiers={[containerBackground(tinted ? PlatformColor('systemBackground') : props.theme.background, 'widget'), widgetURL(props.url), padding({ all: small ? 12 : 16 }), accessibilityLabel(ready ? props.accessibility : `${props.title}. ${props.day === today ? props.message : props.refreshMessage}`)]}>
      {props.rtl ? <HStack spacing={5}><Text modifiers={[font({ size: 9 }), foregroundStyle(muted), lineLimit(1)]}>{props.dayLabel}</Text><Spacer/><Text modifiers={[font({ size: 12, weight: 'bold' }), foregroundStyle(fg), lineLimit(1)]}>{props.title}</Text><Image systemName="fork.knife" size={12} color={accent}/></HStack>
        : <HStack spacing={5}><Image systemName="fork.knife" size={12} color={accent}/><Text modifiers={[font({ size: 12, weight: 'bold' }), foregroundStyle(fg), lineLimit(1)]}>{props.title}</Text><Spacer/><Text modifiers={[font({ size: 9 }), foregroundStyle(muted), lineLimit(1)]}>{props.dayLabel}</Text></HStack>}
      {ready ? <>
        <HStack spacing={4} alignment="firstTextBaseline"><Text modifiers={[font({ size: small ? 25 : 30, weight: 'heavy', design: 'rounded' }), foregroundStyle(fg), privacySensitive()]}>{props.consumed}</Text><Text modifiers={[font({ size: 11 }), foregroundStyle(muted)]}>/ {props.target} {props.kcalLabel}</Text></HStack>
        <ProgressView value={props.ratio} modifiers={[tint(accent), accessibilityLabel(props.accessibility)]}/>
        {!small && <Text modifiers={[font({ size: 11, weight: 'semibold' }), foregroundStyle(muted), privacySensitive()]}>{props.balanceLabel}: {props.balance} {props.kcalLabel}</Text>}
        <Spacer/>
        <HStack spacing={small ? 5 : 14}>
          {(props.rtl ? [...props.macros].reverse() : props.macros).map(m => <VStack key={m.label} spacing={2} alignment={props.rtl ? 'trailing' : 'leading'}>
            <Text modifiers={[font({ size: 10, weight: 'medium' }), foregroundStyle(muted), lineLimit(1), minimumScaleFactor(0.75)]}>{m.label}</Text>
            <Text modifiers={[font({ size: small ? 11 : 14, weight: 'bold' }), foregroundStyle(fg), privacySensitive(), lineLimit(1), minimumScaleFactor(0.75)]}>{m.value}</Text>
            {!small && <><Text modifiers={[font({ size: 9 }), foregroundStyle(muted)]}>/ {m.target}</Text><ProgressView value={m.ratio} modifiers={[tint(accent)]}/></>}
          </VStack>)}
        </HStack>
      </> : <Text modifiers={[font({ size: 14, weight: 'semibold' }), foregroundStyle(muted), lineLimit(3)]}>{props.day === today ? props.message : props.refreshMessage}</Text>}
    </VStack>
  );
};

export default createWidget('CubyfitNutrition', NutritionView, {
  state: 'unavailable', day: '', dayLabel: '', title: 'Cubyfit Nutrition', message: 'Open Cubyfit to see today', refreshMessage: 'Open Cubyfit to refresh', accessibility: 'Cubyfit Nutrition',
  theme: { background: '#F5F9FF', foreground: '#0B1446', muted: '#4A5679', accent: '#1D2E8F', track: '#CCDAEE', style: 'volt', dark: false }, rtl: false,
  url: 'betterday:///nutrition', consumed: '—', target: '—', balance: '—', balanceLabel: '', ratio: 0, macros: [], kcalLabel: 'kcal',
} satisfies NutritionSnapshot);
