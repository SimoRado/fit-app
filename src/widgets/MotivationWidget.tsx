import { Capsule, HStack, Image, Rectangle, Spacer, Text, VStack, ZStack } from '@expo/ui/swift-ui';
import { accessibilityHidden, accessibilityLabel, aspectRatio, bold, clipped, containerBackground, font, foregroundStyle, frame, italic, kerning, layoutPriority, lineLimit, minimumScaleFactor, multilineTextAlignment, padding, privacySensitive, resizable, widgetURL } from '@expo/ui/swift-ui/modifiers';
import { type WidgetEnvironment } from 'expo-widgets';
import { PlatformColor } from 'react-native';
import type { MotivationPhrase, MotivationSnapshot } from './model';
import type { MotivationBackground } from './motivationBackgrounds';
import { initialWidgetTheme } from './initialTheme';
import { defineWidget } from './registration';

/**
 * Cubyfit Motivation — a complete daily phrase over a scenic photo. Display only; tapping opens
 * the Motivation page.
 * - systemSmall / systemLarge: square photo; phrase at the bottom over a soft scrim; large adds
 *   "Daily quote · Fri 4 Dec" and a small CUBYFIT wordmark at the top.
 * - systemMedium: landscape photo; phrase in a column on the photo's quiet side.
 * - accessoryRectangular / accessoryInline: system-rendered text only.
 * The phrase NEVER has a line limit or ellipsis: the app picked, per size, a font size at which the
 * whole phrase fits that size's smallest iPhone box (or another permitted card that does).
 * Everything below runs inside the isolated widget runtime, so helpers live in this function.
 */
const MotivationView = (props: MotivationSnapshot, environment: WidgetEnvironment) => {
  'widget';
  const date = environment.date;
  const today = date ? `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}` : props.day;
  const ready = props.state === 'ready' && props.day === today;
  const notice = props.day === today ? props.message : props.refreshMessage;
  const family = environment.widgetFamily ?? 'systemSmall';
  const rtl = props.rtl;
  const lotus = props.theme.style === 'lotus';
  const label = ready ? props.accessibility : `${props.title}. ${notice}`;

  // ------------------------------------------------------------------ lock screen
  if (family === 'accessoryInline') {
    return <HStack modifiers={[widgetURL(props.url), accessibilityLabel(props.title), containerBackground('#00000000', 'widget')]}>
      <Image systemName="sparkle"/>
      <Text modifiers={[privacySensitive()]}>{ready ? props.inline : props.title}</Text>
    </HStack>;
  }
  if (family === 'accessoryRectangular') {
    const heading = ready && props.rect.category ? (lotus ? props.dailyLabel : `${props.dailyLabel} · ${props.rect.category}`) : props.dailyLabel;
    return <VStack spacing={1} alignment={rtl ? 'trailing' : 'leading'} modifiers={[widgetURL(props.url), accessibilityLabel(props.title), containerBackground('#00000000', 'widget'), frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: rtl ? 'topTrailing' : 'topLeading' })]}>
      <Text modifiers={[font({ size: 12, weight: 'medium' }), foregroundStyle({ type: 'hierarchical', style: 'secondary' }), lineLimit(1), minimumScaleFactor(0.8)]}>{heading}</Text>
      <Text modifiers={[font({ size: ready ? props.rect.fontSize : 13, weight: 'bold' }), multilineTextAlignment(rtl ? 'trailing' : 'leading'), minimumScaleFactor(0.85), layoutPriority(2), privacySensitive()]}>{ready ? props.rect.text : notice}</Text>
    </VStack>;
  }

  // ------------------------------------------------------------------ home screen
  const medium = family === 'systemMedium';
  const large = family === 'systemLarge';
  const small = !medium && !large;
  // Volt/Lotus from the app, light/dark from the iPhone (same rule as every Cubyfit widget).
  const dark = environment.colorScheme ? environment.colorScheme === 'dark' : props.theme.appDark;
  const c = dark ? props.theme.dark : props.theme.light;
  // Tinted / clear (Liquid Glass) or a background iOS removed: no photo, no scrim, semantic colours;
  // the phrase stays complete and readable. Emphasis survives as weight / italics.
  const tinted = !!environment.widgetRenderingMode && environment.widgetRenderingMode !== 'fullColor';
  const bare = (environment as { showsContainerBackground?: boolean }).showsContainerBackground === false;
  const semantic = tinted || bare;
  const decorated = !semantic && !environment.isLuminanceReduced;
  const fg = semantic ? PlatformColor('label') : '#FFFFFF';
  const muted = semantic ? PlatformColor('secondaryLabel') : '#FFFFFFD9';
  const accent = semantic ? PlatformColor('label') : c.mAccent;
  const bg: MotivationBackground | null = ready ? (medium ? props.background.landscape : props.background.square) : null;
  const photo = decorated && !!bg;
  // Text side: the photo's quiet side (registry `align`), mirrored for Arabic.
  const trailing = medium ? (bg?.align === 'trailing') !== rtl : rtl;
  const edge = trailing ? 'trailing' : 'leading';
  const margins = environment.widgetContentMargins;
  const side = (value: number | undefined) => small ? Math.min(value ?? 13, 13) : value ?? 16;
  const inset = { top: side(margins?.top), bottom: side(margins?.bottom), leading: side(margins?.leading), trailing: side(margins?.trailing) };
  const phrase: MotivationPhrase = small ? props.small : medium ? props.medium : props.large;

  /** Lightweight contrast: one gradient towards the text (bottom, or the text column's side). */
  const scrimAlpha = bg ? ({ light: 0.32, medium: 0.48, strong: 0.62 }[bg.scrim] + (dark ? 0.08 : 0)) : 0;
  const shade = `#000000${Math.round(scrimAlpha * 255).toString(16).padStart(2, '0').toUpperCase()}`;
  const scrim = medium
    ? { type: 'linearGradient' as const, colors: ['#00000000', shade], startPoint: { x: trailing ? 0.25 : 0.75, y: 0.5 }, endPoint: { x: trailing ? 1 : 0, y: 0.5 } }
    : { type: 'linearGradient' as const, colors: ['#00000000', '#00000000', shade], startPoint: { x: 0.5, y: 0 }, endPoint: { x: 0.5, y: 1 } };
  const focus = bg?.focus === 'top' ? 'top' : bg?.focus === 'bottom' ? 'bottom' : bg?.focus === 'leading' ? 'leading' : bg?.focus === 'trailing' ? 'trailing' : 'center';

  /** Category: Volt — short accent line + uppercase label; Lotus — flower symbol + sentence case. */
  const Category = ({ text }: { text: string }) => {
    const items = lotus
      ? [<Image key="i" systemName="camera.macro" size={small ? 9 : 10} color={muted}/>, <Text key="t" modifiers={[font({ size: small ? 10.5 : 11.5, weight: 'semibold' }), foregroundStyle(muted), lineLimit(1), minimumScaleFactor(0.75)]}>{text}</Text>]
      : [<Capsule key="i" modifiers={[foregroundStyle(accent), frame({ width: small ? 10 : 14, height: 2.5 })]}/>, <Text key="t" modifiers={[font({ size: small ? 9.5 : 10.5, weight: 'heavy' }), kerning(rtl ? 0 : 1.2), foregroundStyle(muted), lineLimit(1), minimumScaleFactor(0.75)]}>{rtl ? text : text.toUpperCase()}</Text>];
    return <HStack spacing={5} modifiers={[accessibilityHidden(true)]}>{trailing ? [...items].reverse() : items}</HStack>;
  };

  /** The complete phrase; the card's accent words in lime (Volt) or soft pink italics (Lotus). */
  const Phrase = ({ value }: { value: MotivationPhrase }) => {
    const at = value.accent ? value.text.indexOf(value.accent) : -1;
    const runs = at < 0 ? [{ text: value.text, accent: false }]
      : [{ text: value.text.slice(0, at), accent: false }, { text: value.accent, accent: true }, { text: value.text.slice(at + value.accent.length), accent: false }].filter(run => run.text.length > 0);
    const modifiers = [
      font({ size: value.fontSize, weight: lotus ? 'bold' : 'heavy' }),
      foregroundStyle(fg),
      privacySensitive(),
      multilineTextAlignment(trailing ? 'trailing' : 'leading'),
      minimumScaleFactor(0.82),
      layoutPriority(2),
      frame({ maxWidth: Infinity, alignment: trailing ? 'trailing' : 'leading' }),
    ];
    if (runs.length === 1) return <Text modifiers={modifiers}>{value.text}</Text>;
    return <Text modifiers={modifiers}>
      {runs.map((run, index) => run.accent
        ? <Text key={`r${index}`} modifiers={lotus ? [italic(), foregroundStyle(accent)] : semantic ? [bold()] : [foregroundStyle(accent)]}>{run.text}</Text>
        : <Text key={`r${index}`}>{run.text}</Text>)}
    </Text>;
  };

  const Notice = () => <VStack spacing={6} alignment={rtl ? 'trailing' : 'leading'} modifiers={[frame({ maxWidth: Infinity, alignment: rtl ? 'trailing' : 'leading' })]}>
    <Text modifiers={[font({ size: 13, weight: 'bold' }), foregroundStyle(fg), lineLimit(1)]}>{props.title}</Text>
    <Text modifiers={[font({ size: 12.5, weight: 'semibold' }), foregroundStyle(muted), lineLimit(3), multilineTextAlignment(rtl ? 'trailing' : 'leading')]}>{notice}</Text>
  </VStack>;

  let body;
  if (!ready) body = <VStack alignment={edge}><Spacer/><Notice/></VStack>;
  else if (medium) {
    const column = <VStack key="column" spacing={6} alignment={edge} modifiers={[frame({ width: 186, alignment: trailing ? 'topTrailing' : 'topLeading' }), frame({ maxHeight: Infinity, alignment: trailing ? 'topTrailing' : 'topLeading' })]}>
      {!!phrase.category && <Category text={phrase.category}/>}
      <Phrase value={phrase}/>
      <Spacer minLength={0}/>
    </VStack>;
    body = <HStack spacing={0}>{trailing ? [<Spacer key="s" minLength={0}/>, column] : [column, <Spacer key="s" minLength={0}/>]}</HStack>;
  } else if (large) body = <VStack spacing={8} alignment={edge}>
    <HStack spacing={6}>
      {((items: React.ReactNode[]) => rtl ? [...items].reverse() : items)([
        <Text key="d" modifiers={[font({ size: 11.5, weight: lotus ? 'semibold' : 'heavy' }), kerning(lotus || rtl ? 0 : 1.1), foregroundStyle(muted), lineLimit(1), minimumScaleFactor(0.75)]}>{`${lotus || rtl ? props.dailyLabel : props.dailyLabel.toUpperCase()} · ${lotus || rtl ? props.dateLabel : props.dateLabel.toUpperCase()}`}</Text>,
        <Spacer key="s"/>,
        <Text key="b" modifiers={[font({ size: 9, weight: 'bold' }), kerning(1.4), foregroundStyle(muted), lineLimit(1)]}>CUBYFIT</Text>,
      ])}
    </HStack>
    <Spacer minLength={40}/>
    <Phrase value={phrase}/>
    {!!phrase.category && <Category text={phrase.category}/>}
  </VStack>;
  else body = <VStack spacing={6} alignment={edge}>
    <Spacer minLength={0}/>
    {!lotus && phrase.showCategory && !!phrase.category && <Category text={phrase.category}/>}
    <Phrase value={phrase}/>
    {lotus && phrase.showCategory && !!phrase.category && <Category text={phrase.category}/>}
  </VStack>;

  return <ZStack modifiers={[
    // Removable native gradient (iOS may drop or re-tint it); it is also the fallback behind the phrase
    // when today's photo is not in this build's extension.
    containerBackground({ type: 'linearGradient', colors: [c.wStart, c.wEnd], startPoint: { x: 1, y: 0 }, endPoint: { x: 0, y: 1 } }, 'widget'),
    widgetURL(props.url),
    accessibilityLabel(label),
  ]}>
    {photo && <Image assetName={bg!.asset} modifiers={[resizable(), aspectRatio({ contentMode: 'fill' }), frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: focus }), clipped(), accessibilityHidden(true)]}/>}
    {photo && <Rectangle modifiers={[foregroundStyle(scrim), frame({ maxWidth: Infinity, maxHeight: Infinity }), accessibilityHidden(true)]}/>}
    <VStack alignment={edge} modifiers={[padding(inset), frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: trailing ? 'bottomTrailing' : 'bottomLeading' })]}>{body}</VStack>
  </ZStack>;
};

export default defineWidget('CubyfitMotivation', MotivationView, {
  state: 'unavailable', day: '', dayLabel: '', title: 'Motivation', message: 'Open Cubyfit to see today', refreshMessage: 'Open Cubyfit to refresh', accessibility: 'Cubyfit Motivation',
  theme: initialWidgetTheme, rtl: false, url: 'betterday:///motivation',
  phrase: '', attribution: '', category: '',
  small: { text: '', fontSize: 14, uppercase: false, showCategory: false, accent: '', category: '' },
  medium: { text: '', fontSize: 17, uppercase: false, showCategory: false, accent: '', category: '' },
  large: { text: '', fontSize: 22, uppercase: false, showCategory: false, accent: '', category: '' },
  rect: { text: '', fontSize: 13, uppercase: false, showCategory: false, accent: '', category: '' },
  inline: '', inlinePhrase: false, background: { square: null, landscape: null }, dailyLabel: 'Daily quote', dateLabel: '',
} satisfies MotivationSnapshot);
