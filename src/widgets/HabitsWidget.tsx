import { Gauge, HStack, Image, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import { accessibilityLabel, containerBackground, font, foregroundStyle, gaugeStyle, lineLimit, minimumScaleFactor, padding, privacySensitive, tint, widgetURL } from '@expo/ui/swift-ui/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';
import { PlatformColor } from 'react-native';
import type { HabitsSnapshot } from './model';

const HabitsView = (props: HabitsSnapshot, environment: WidgetEnvironment) => {
  'widget';
  const date = environment.date;
  const today = date ? `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}` : props.day;
  const ready = props.state === 'ready' && props.day === today;
  const small = environment.widgetFamily === 'systemSmall';
  const tinted = environment.widgetRenderingMode === 'accented';
  const fg = tinted ? PlatformColor('label') : props.theme.foreground;
  const muted = tinted ? PlatformColor('secondaryLabel') : props.theme.muted;
  const accent = tinted ? PlatformColor('label') : props.theme.accent;
  return <VStack spacing={8} alignment={props.rtl ? 'trailing' : 'leading'} modifiers={[containerBackground(tinted ? PlatformColor('systemBackground') : props.theme.background, 'widget'), widgetURL(props.url), padding({ all: small ? 12 : 16 }), accessibilityLabel(ready ? props.accessibility : `${props.title}. ${props.day === today ? props.message : props.refreshMessage}`)]}>
    {props.rtl ? <HStack spacing={5}><Text modifiers={[font({ size: 9 }), foregroundStyle(muted), lineLimit(1)]}>{props.dayLabel}</Text><Spacer/><Text modifiers={[font({ size: 12, weight: 'bold' }), foregroundStyle(fg), lineLimit(1)]}>{props.title}</Text><Image systemName="checkmark.circle.fill" size={12} color={accent}/></HStack>
      : <HStack spacing={5}><Image systemName="checkmark.circle.fill" size={12} color={accent}/><Text modifiers={[font({ size: 12, weight: 'bold' }), foregroundStyle(fg), lineLimit(1)]}>{props.title}</Text><Spacer/><Text modifiers={[font({ size: 9 }), foregroundStyle(muted), lineLimit(1)]}>{props.dayLabel}</Text></HStack>}
    {ready ? <>
      {props.rtl ? <HStack spacing={8} alignment="center"><Gauge value={props.ratio} modifiers={[tint(accent), gaugeStyle('circularCapacity'), accessibilityLabel(props.accessibility)]}><Text>{props.done}</Text></Gauge><Spacer/><Text modifiers={[font({ size: small ? 28 : 32, weight: 'heavy', design: 'rounded' }), foregroundStyle(fg), privacySensitive()]}>{props.done} / {props.total}</Text></HStack>
        : <HStack spacing={8} alignment="center"><Text modifiers={[font({ size: small ? 28 : 32, weight: 'heavy', design: 'rounded' }), foregroundStyle(fg), privacySensitive()]}>{props.done} / {props.total}</Text><Spacer/><Gauge value={props.ratio} modifiers={[tint(accent), gaugeStyle('circularCapacity'), accessibilityLabel(props.accessibility)]}><Text>{props.done}</Text></Gauge></HStack>}
      <Text modifiers={[font({ size: 11, weight: 'medium' }), foregroundStyle(muted), lineLimit(2)]}>{props.message}</Text>
      {!small && props.items.map((item, index) => item.name ? (props.rtl ? <HStack key={`${index}-${item.name}`} spacing={6}>
        {!!item.progress && <Text modifiers={[font({ size: 10 }), foregroundStyle(muted), privacySensitive(), lineLimit(1)]}>{item.progress}</Text>}
        <Spacer/>
        <Text modifiers={[font({ size: 11 }), foregroundStyle(fg), privacySensitive(), lineLimit(1), minimumScaleFactor(0.8)]}>{item.name}</Text>
        <Image systemName={item.done ? 'checkmark.circle.fill' : 'circle'} size={11} color={accent}/>
      </HStack> : <HStack key={`${index}-${item.name}`} spacing={6}>
        <Image systemName={item.done ? 'checkmark.circle.fill' : 'circle'} size={11} color={accent}/>
        <Text modifiers={[font({ size: 11 }), foregroundStyle(fg), privacySensitive(), lineLimit(1), minimumScaleFactor(0.8)]}>{item.name}</Text>
        <Spacer/>
        {!!item.progress && <Text modifiers={[font({ size: 10 }), foregroundStyle(muted), privacySensitive(), lineLimit(1)]}>{item.progress}</Text>}
      </HStack>) : null)}
    </> : <Text modifiers={[font({ size: 14, weight: 'semibold' }), foregroundStyle(muted), lineLimit(3)]}>{props.day === today ? props.message : props.refreshMessage}</Text>}
  </VStack>;
};

export default createWidget('CubyfitHabits', HabitsView, {
  state: 'unavailable', day: '', dayLabel: '', title: 'Cubyfit Habits', message: 'Open Cubyfit to see today', refreshMessage: 'Open Cubyfit to refresh', accessibility: 'Cubyfit Habits',
  theme: { background: '#F5F9FF', foreground: '#0B1446', muted: '#4A5679', accent: '#1D2E8F', track: '#CCDAEE', style: 'volt', dark: false }, rtl: false,
  url: 'betterday:///habits', done: '—', total: '—', ratio: 0, items: [],
} satisfies HabitsSnapshot);
