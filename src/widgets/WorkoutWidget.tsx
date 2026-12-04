import { HStack, Image, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import { accessibilityLabel, containerBackground, font, foregroundStyle, lineLimit, minimumScaleFactor, padding, privacySensitive, widgetURL } from '@expo/ui/swift-ui/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';
import { PlatformColor } from 'react-native';
import type { WorkoutSnapshot } from './model';

const WorkoutView = (props: WorkoutSnapshot, environment: WidgetEnvironment) => {
  'widget';
  const date = environment.date;
  const today = date ? `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}` : props.day;
  const ready = props.state === 'ready' && props.day === today;
  const small = environment.widgetFamily === 'systemSmall';
  const tinted = environment.widgetRenderingMode === 'accented';
  const fg = tinted ? PlatformColor('label') : props.theme.foreground;
  const muted = tinted ? PlatformColor('secondaryLabel') : props.theme.muted;
  const accent = tinted ? PlatformColor('label') : props.theme.accent;
  return <VStack spacing={small ? 6 : 8} alignment={props.rtl ? 'trailing' : 'leading'} modifiers={[containerBackground(tinted ? PlatformColor('systemBackground') : props.theme.background, 'widget'), widgetURL(props.url), padding({ all: small ? 12 : 16 }), accessibilityLabel(ready ? props.accessibility : `${props.title}. ${props.day === today ? props.message : props.refreshMessage}`)]}>
    {props.rtl ? <HStack spacing={5}><Text modifiers={[font({ size: 9 }), foregroundStyle(muted), lineLimit(1)]}>{props.dayLabel}</Text><Spacer/><Text modifiers={[font({ size: 12, weight: 'bold' }), foregroundStyle(fg), lineLimit(1)]}>{props.title}</Text><Image systemName="figure.strengthtraining.traditional" size={13} color={accent}/></HStack>
      : <HStack spacing={5}><Image systemName="figure.strengthtraining.traditional" size={13} color={accent}/><Text modifiers={[font({ size: 12, weight: 'bold' }), foregroundStyle(fg), lineLimit(1)]}>{props.title}</Text><Spacer/><Text modifiers={[font({ size: 9 }), foregroundStyle(muted), lineLimit(1)]}>{props.dayLabel}</Text></HStack>}
    {ready ? <>
      <Text modifiers={[font({ size: small ? 19 : 24, weight: 'heavy', design: 'rounded' }), foregroundStyle(fg), privacySensitive(), lineLimit(2), minimumScaleFactor(0.8)]}>{props.name}</Text>
      <Text modifiers={[font({ size: 12, weight: 'semibold' }), foregroundStyle(accent), privacySensitive()]}>{props.status}</Text>
      {!!props.count && <Text modifiers={[font({ size: 11 }), foregroundStyle(muted), privacySensitive()]}>{props.count}</Text>}
      {!small && props.exercises.map((name, index) => <Text key={`${index}-${name}`} modifiers={[font({ size: 11 }), foregroundStyle(muted), privacySensitive(), lineLimit(1)]}>{props.rtl ? `${name} •` : `• ${name}`}</Text>)}
      <Spacer/>
      {!small && <Text modifiers={[font({ size: 11, weight: 'bold' }), foregroundStyle(accent)]}>{props.action} →</Text>}
    </> : <Text modifiers={[font({ size: 14, weight: 'semibold' }), foregroundStyle(muted), lineLimit(3)]}>{props.day === today ? props.message : props.refreshMessage}</Text>}
  </VStack>;
};

export default createWidget('CubyfitWorkout', WorkoutView, {
  state: 'unavailable', day: '', dayLabel: '', title: 'Cubyfit Workout', message: 'Open Cubyfit to see today', refreshMessage: 'Open Cubyfit to refresh', accessibility: 'Cubyfit Workout',
  theme: { background: '#F5F9FF', foreground: '#0B1446', muted: '#4A5679', accent: '#1D2E8F', track: '#CCDAEE', style: 'volt', dark: false }, rtl: false,
  url: 'betterday:///workouts', name: '', status: '', count: '', exercises: [], action: '',
} satisfies WorkoutSnapshot);
