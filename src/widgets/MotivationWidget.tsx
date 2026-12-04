import { HStack, Image, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import { accessibilityLabel, containerBackground, font, foregroundStyle, lineLimit, minimumScaleFactor, padding, privacySensitive, widgetURL } from '@expo/ui/swift-ui/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';
import { PlatformColor } from 'react-native';
import type { MotivationSnapshot } from './model';

const MotivationView = (props: MotivationSnapshot, environment: WidgetEnvironment) => {
  'widget';
  const date = environment.date;
  const today = date ? `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}` : props.day;
  const ready = props.state === 'ready' && props.day === today;
  const small = environment.widgetFamily === 'systemSmall';
  const tinted = environment.widgetRenderingMode === 'accented';
  const fg = tinted ? PlatformColor('label') : props.theme.foreground;
  const muted = tinted ? PlatformColor('secondaryLabel') : props.theme.muted;
  const accent = tinted ? PlatformColor('label') : props.theme.accent;
  return <VStack spacing={small ? 8 : 12} alignment={props.rtl ? 'trailing' : 'leading'} modifiers={[containerBackground(tinted ? PlatformColor('systemBackground') : props.theme.background, 'widget'), widgetURL(props.url), padding({ all: small ? 12 : 18 }), accessibilityLabel(ready ? props.accessibility : `${props.title}. ${props.day === today ? props.message : props.refreshMessage}`)]}>
    {props.rtl ? <HStack spacing={5}><Text modifiers={[font({ size: 9 }), foregroundStyle(muted), lineLimit(1)]}>{props.dayLabel}</Text><Spacer/><Text modifiers={[font({ size: 12, weight: 'bold' }), foregroundStyle(accent)]}>CUBYFIT</Text><Image systemName="sparkles" size={12} color={accent}/></HStack>
      : <HStack spacing={5}><Image systemName="sparkles" size={12} color={accent}/><Text modifiers={[font({ size: 12, weight: 'bold' }), foregroundStyle(accent)]}>CUBYFIT</Text><Spacer/><Text modifiers={[font({ size: 9 }), foregroundStyle(muted), lineLimit(1)]}>{props.dayLabel}</Text></HStack>}
    <Spacer/>
    <Text modifiers={[font({ size: small ? 16 : 23, weight: 'bold', design: 'rounded' }), foregroundStyle(fg), privacySensitive(), lineLimit(small ? 4 : 5), minimumScaleFactor(0.78)]}>{ready ? props.phrase : props.day === today ? props.message : props.refreshMessage}</Text>
    <Spacer/>
    {!small && ready && !!props.attribution && <Text modifiers={[font({ size: 10 }), foregroundStyle(muted), lineLimit(1)]}>{props.attribution}</Text>}
    <Text modifiers={[font({ size: 10, weight: 'semibold' }), foregroundStyle(muted)]}>{props.title}</Text>
  </VStack>;
};

export default createWidget('CubyfitMotivation', MotivationView, {
  state: 'unavailable', day: '', dayLabel: '', title: 'Cubyfit Motivation', message: 'Open Cubyfit to see today', refreshMessage: 'Open Cubyfit to refresh', accessibility: 'Cubyfit Motivation',
  theme: { background: '#F5F9FF', foreground: '#0B1446', muted: '#4A5679', accent: '#1D2E8F', track: '#CCDAEE', style: 'volt', dark: false }, rtl: false,
  url: 'betterday:///motivation', phrase: '', attribution: '',
} satisfies MotivationSnapshot);
