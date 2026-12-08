import { AccessoryWidgetBackground, Capsule, Gauge, HStack, Image, Rectangle, Spacer, Text, VStack, ZStack } from '@expo/ui/swift-ui';
import { accessibilityHidden, accessibilityLabel, aspectRatio, background, clipped, containerBackground, font, foregroundStyle, frame, gaugeStyle, kerning, layoutPriority, lineLimit, minimumScaleFactor, multilineTextAlignment, padding, privacySensitive, resizable, shapes, strokeBorder, widgetURL } from '@expo/ui/swift-ui/modifiers';
import { type WidgetEnvironment } from 'expo-widgets';
import { defineWidget } from './registration';
import { PlatformColor } from 'react-native';
import type { WorkoutSnapshot } from './model';
import type { WorkoutWeekDay } from './workoutDesign';
import { initialWidgetTheme } from './initialTheme';

/**
 * Cubyfit Workout — display only; every tap is navigation (`url`), never a session start.
 * - systemMedium: today's workout + Start | this week (seven day capsules, "3 of 4 sessions").
 * - systemLarge: today's workout, up to four planned exercises, the week, summary and Start.
 * - Lock screen: weekly gauge, "Today" card, inline routine name (system colours, no artwork).
 * Full-colour home-screen widgets draw the bundled artwork (`Workout<Style><Light|Dark><Medium|Large>`
 * in the extension's asset catalog) over a removable native gradient.
 * Everything below runs inside the isolated widget runtime, so helpers live in this function.
 */
const WorkoutView = (props: WorkoutSnapshot, environment: WidgetEnvironment) => {
  'widget';
  const date = environment.date;
  const today = date ? `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}` : props.day;
  const ready = props.state === 'ready' && props.day === today;
  const notice = props.day === today ? props.message : props.refreshMessage;
  const family = environment.widgetFamily ?? 'systemMedium';
  const large = family === 'systemLarge';
  const rtl = props.rtl;
  const edge = rtl ? 'trailing' : 'leading';
  const ordered = <T,>(items: T[]) => rtl ? [...items].reverse() : items;
  const label = ready ? props.accessibility : `${props.title}. ${notice}`;
  const url = ready ? props.url : 'betterday:///workouts';

  // ------------------------------------------------------------------ lock screen accessories
  // System-rendered (vibrant): semantic colours, no artwork, no Start button. Names only when the
  // user allowed them, marked privacy-sensitive for a locked iPhone.
  if (family === 'accessoryInline') {
    return <HStack modifiers={[widgetURL(url), accessibilityLabel(props.title), containerBackground('#00000000', 'widget')]}>
      <Image systemName="dumbbell.fill"/>
      <Text modifiers={[privacySensitive()]}>{ready ? props.lockTitle : props.title}</Text>
    </HStack>;
  }
  if (family === 'accessoryCircular') {
    return <ZStack modifiers={[widgetURL(url), accessibilityLabel(props.title), containerBackground('#00000000', 'widget')]}>
      <AccessoryWidgetBackground/>
      <Gauge value={ready ? props.weekRatio : 0} modifiers={[gaugeStyle('circularCapacity'), privacySensitive()]}
        currentValueLabel={<VStack spacing={0}>
          <Image systemName="dumbbell.fill" size={9}/>
          <Text modifiers={[font({ size: 15, weight: 'bold', design: 'rounded' }), lineLimit(1), minimumScaleFactor(0.6)]}>{ready ? props.weekCount : '—'}</Text>
        </VStack>}>
        <Text>{props.weekTitle}</Text>
      </Gauge>
    </ZStack>;
  }
  if (family === 'accessoryRectangular') {
    return <VStack spacing={1} alignment={edge} modifiers={[widgetURL(url), accessibilityLabel(props.title), containerBackground('#00000000', 'widget'), frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: rtl ? 'trailing' : 'leading' })]}>
      <Text modifiers={[font({ size: 13, weight: 'medium' }), foregroundStyle({ type: 'hierarchical', style: 'secondary' }), lineLimit(1)]}>{props.status && ready && props.phase !== 'planned' ? props.status : props.today}</Text>
      <Text modifiers={[font({ size: 16, weight: 'bold' }), lineLimit(1), minimumScaleFactor(0.7), privacySensitive()]}>{ready ? props.lockTitle : notice}</Text>
      {ready && !!props.lockLine && <Text modifiers={[font({ size: 12, weight: 'medium' }), foregroundStyle({ type: 'hierarchical', style: 'secondary' }), lineLimit(1), minimumScaleFactor(0.75), privacySensitive()]}>{props.lockLine}</Text>}
    </VStack>;
  }

  // ------------------------------------------------------------------ home screen
  // Volt/Lotus from the app, light/dark from the iPhone (same rule as every Cubyfit widget).
  const dark = environment.colorScheme ? environment.colorScheme === 'dark' : props.theme.appDark;
  const c = dark ? props.theme.dark : props.theme.light;
  // Tinted / clear (Liquid Glass) or a background iOS removed: no artwork, semantic colours;
  // states stay readable through text, outlines, symbols and counts.
  const tinted = !!environment.widgetRenderingMode && environment.widgetRenderingMode !== 'fullColor';
  const bare = (environment as { showsContainerBackground?: boolean }).showsContainerBackground === false;
  const semantic = tinted || bare;
  const decorated = !semantic && !environment.isLuminanceReduced;
  const fg = semantic ? PlatformColor('label') : c.wFg;
  const muted = semantic ? PlatformColor('secondaryLabel') : c.wMuted;
  const accent = semantic ? PlatformColor('label') : c.wAccent;
  const onAccent = semantic ? PlatformColor('label') : c.wOnAccent;
  const track = semantic ? PlatformColor('quaternaryLabel') : c.wTrack;
  const line = semantic ? PlatformColor('tertiaryLabel') : c.wLine;
  const margins = environment.widgetContentMargins;
  const inset = { top: margins?.top ?? 16, bottom: margins?.bottom ?? 16, leading: margins?.leading ?? 16, trailing: margins?.trailing ?? 16 };
  const lotus = props.theme.style === 'lotus';
  // Volt labels are small caps-style uppercase (never for Arabic); Lotus keeps sentence case.
  const caps = (text: string) => !lotus && !rtl ? text.toUpperCase() : text;
  const artwork = `Workout${lotus ? 'Lotus' : 'Volt'}${dark ? 'Dark' : 'Light'}${large ? 'Large' : 'Medium'}`;

  const Kicker = ({ text, icon }: { text: string; icon: boolean }) => <HStack spacing={6}>
    {ordered([
      ...(icon ? [<Image key="i" systemName="dumbbell.fill" size={11} color={muted}/>] : []),
      <Text key="t" modifiers={[font({ size: 11.5, weight: lotus ? 'medium' : 'bold' }), ...(lotus ? [] : [kerning(1.1)]), foregroundStyle(muted), lineLimit(1), minimumScaleFactor(0.75)]}>{caps(text)}</Text>,
    ])}
  </HStack>;

  /** Navigation-only shortcut (the whole widget carries the same URL). */
  const Action = () => {
    const symbol = props.phase === 'completed' ? 'checkmark' : props.phase === 'none' ? 'calendar' : props.phase === 'noRoutines' ? 'plus' : 'play.fill';
    return <HStack spacing={6} modifiers={[padding({ horizontal: 15, vertical: 8 }), background(semantic ? PlatformColor('quaternaryLabel') : accent, shapes.capsule()), accessibilityHidden(true)]}>
      {ordered([
        <Image key="i" systemName={symbol as never} size={10} color={onAccent}/>,
        <Text key="t" modifiers={[font({ size: 14, weight: 'bold' }), foregroundStyle(onAccent), lineLimit(1), minimumScaleFactor(0.8)]}>{props.action}</Text>,
      ])}
    </HStack>;
  };

  /** One day of the week strip: filled = done, outlined = planned today, dashed = missed, muted = rest. */
  const Day = ({ day, width, height }: { day: WorkoutWeekDay; width: number; height: number }) => {
    const done = day.mark === 'done';
    const fill = done ? (semantic ? '#00000000' : accent) : day.mark === 'open' ? '#00000000' : track;
    const stroke = done && semantic ? { content: PlatformColor('label'), style: { lineWidth: 2 } }
      : day.mark === 'today' || day.mark === 'active' ? { content: accent, style: { lineWidth: 1.5 } }
        : day.mark === 'missed' ? { content: muted, style: { lineWidth: 1, dash: [2, 2] } }
          : day.mark === 'open' ? { content: line, style: { lineWidth: 1 } } : null;
    const ink = done ? (semantic ? PlatformColor('label') : c.wOnAccent) : day.mark === 'today' || day.mark === 'active' ? fg : muted;
    const symbol = done ? 'checkmark' : day.mark === 'active' ? 'play.fill' : day.mark === 'missed' ? 'minus' : day.mark === 'today' || day.mark === 'planned' ? 'circle.fill' : '';
    // Large: capsules share the width; medium: fixed narrow pills.
    const size = large ? frame({ maxWidth: Infinity, minHeight: height, maxHeight: height }) : frame({ width, height });
    return <ZStack modifiers={[size, accessibilityHidden(true)]}>
      <Capsule modifiers={[foregroundStyle(fill), size, ...(stroke ? [strokeBorder({ ...stroke, shape: 'capsule' })] : [])]}/>
      {day.letter
        ? <Text modifiers={[font({ size: large ? 11 : 9.5, weight: 'heavy', design: 'rounded' }), foregroundStyle(ink), lineLimit(1), minimumScaleFactor(0.6), privacySensitive()]}>{day.letter}</Text>
        : symbol ? <Image systemName={symbol as never} size={symbol === 'circle.fill' ? 4 : large ? 9 : 7} color={ink}/> : null}
    </ZStack>;
  };
  const Week = ({ width, height }: { width: number; height: number }) => <HStack spacing={large ? 6 : 4} alignment="top">
    {ordered(props.week.map((day, index) => <VStack key={`d${index}`} spacing={4} alignment="center" modifiers={large ? [frame({ maxWidth: Infinity })] : []}>
      <Day day={day} width={width} height={height}/>
      <Text modifiers={[font({ size: large ? 11 : 9.5, weight: 'semibold' }), foregroundStyle(muted), lineLimit(1), minimumScaleFactor(0.7)]}>{day.label}</Text>
    </VStack>))}
  </HStack>;
  const WeekLine = ({ rest, size }: { rest: string; size: number }) => <HStack spacing={4} alignment="firstTextBaseline">
    {ordered([
      <Text key="b" modifiers={[font({ size, weight: 'bold' }), foregroundStyle(fg), lineLimit(1)]}>{props.weekBold}</Text>,
      <Text key="r" modifiers={[font({ size, weight: 'medium' }), foregroundStyle(muted), lineLimit(1), minimumScaleFactor(0.75)]}>{rest}</Text>,
    ])}
  </HStack>;
  const Title = ({ size }: { size: number }) => <Text modifiers={[font({ size, weight: 'heavy', design: 'rounded' }), foregroundStyle(fg), lineLimit(2), minimumScaleFactor(0.55), privacySensitive(), multilineTextAlignment(rtl ? 'trailing' : 'leading')]}>{props.name}</Text>;
  const Summary = ({ size }: { size: number }) => props.summary ? <Text modifiers={[font({ size, weight: 'medium' }), foregroundStyle(muted), lineLimit(1), minimumScaleFactor(0.75), privacySensitive()]}>{props.summary}</Text> : null;
  const Notice = () => <VStack spacing={6} alignment={edge}>
    <Kicker text={props.kicker} icon/>
    <Spacer minLength={4}/>
    <Text modifiers={[font({ size: 13, weight: 'semibold' }), foregroundStyle(muted), lineLimit(3), multilineTextAlignment(rtl ? 'trailing' : 'leading')]}>{notice}</Text>
  </VStack>;

  let body;
  if (!ready) body = <Notice/>;
  else if (large) body = <VStack spacing={0} alignment={edge}>
    <Kicker text={props.kicker} icon/>
    <Spacer minLength={4} modifiers={[frame({ maxHeight: 6 })]}/>
    <Title size={32}/>
    <Summary size={13.5}/>
    <Spacer minLength={8} modifiers={[frame({ maxHeight: 14 })]}/>
    {props.preview.length > 0
      ? <VStack spacing={0} alignment={edge}>
        {props.preview.map((row, index) => <VStack key={`r${index}`} spacing={0} alignment={edge}>
          <HStack spacing={8} modifiers={[padding({ vertical: 5 })]}>
            {ordered([
              <Text key="n" modifiers={[font({ size: 14, weight: 'bold', design: 'rounded' }), foregroundStyle(semantic ? fg : lotus ? (dark ? c.wAccent : c.wFg) : c.wAccent), frame({ width: 18, alignment: rtl ? 'trailing' : 'leading' })]}>{row.n}</Text>,
              <Text key="m" modifiers={[font({ size: 14.5, weight: 'semibold' }), foregroundStyle(fg), lineLimit(1), minimumScaleFactor(0.8), layoutPriority(1), privacySensitive()]}>{row.name}</Text>,
              <Spacer key="s" minLength={6}/>,
              <Text key="d" modifiers={[font({ size: 12.5, weight: 'medium' }), foregroundStyle(muted), lineLimit(1), minimumScaleFactor(0.75), privacySensitive()]}>{row.detail}</Text>,
            ])}
          </HStack>
          {index < props.preview.length - 1 && <Rectangle modifiers={[foregroundStyle(line), frame({ maxWidth: Infinity, minHeight: 0.5, maxHeight: 0.5 })]}/>}
        </VStack>)}
        {!!props.more && <Text modifiers={[font({ size: 12.5, weight: 'medium' }), foregroundStyle(muted), lineLimit(1), minimumScaleFactor(0.8), privacySensitive(), padding({ top: 6 })]}>{props.more}</Text>}
      </VStack>
      : props.detail && props.summary !== props.detail ? <Text modifiers={[font({ size: 13, weight: 'medium' }), foregroundStyle(muted), lineLimit(2)]}>{props.detail}</Text> : null}
    <Spacer minLength={8}/>
    <Week width={0} height={22}/>
    <Spacer minLength={8} modifiers={[frame({ maxHeight: 12 })]}/>
    <HStack spacing={10} alignment="bottom">
      {ordered([
        <VStack key="w" spacing={2} alignment={edge} modifiers={[layoutPriority(1)]}>
          <WeekLine rest={props.weekLarge} size={12.5}/>
          {!!props.last && <Text modifiers={[font({ size: 11.5, weight: 'medium' }), foregroundStyle(muted), lineLimit(1), minimumScaleFactor(0.75), privacySensitive()]}>{props.last}</Text>}
        </VStack>,
        <Spacer key="s" minLength={4}/>,
        ...(props.action ? [<Action key="a"/>] : []),
      ])}
    </HStack>
  </VStack>;
  else body = <HStack spacing={0} alignment="top">
    {ordered([
      <VStack key="today" spacing={0} alignment={edge} modifiers={[frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: rtl ? 'topTrailing' : 'topLeading' })]}>
        <Kicker text={props.kicker} icon/>
        <Spacer minLength={3} modifiers={[frame({ maxHeight: 5 })]}/>
        <Title size={family === 'systemSmall' ? 22 : 26}/>
        <Summary size={12.5}/>
        <Spacer minLength={6}/>
        {!!props.action && <Action/>}
      </VStack>,
      <Rectangle key="divider" modifiers={[foregroundStyle(line), frame({ width: 1 }), padding({ horizontal: 12 }), accessibilityHidden(true)]}/>,
      <VStack key="week" spacing={0} alignment={edge} modifiers={[frame({ width: 122, alignment: rtl ? 'trailing' : 'leading' }), frame({ maxHeight: Infinity, alignment: rtl ? 'topTrailing' : 'topLeading' })]}>
        <Kicker text={props.weekTitle} icon={false}/>
        <Spacer minLength={6}/>
        <Week width={14} height={20}/>
        <Spacer minLength={6} modifiers={[frame({ maxHeight: 8 })]}/>
        <WeekLine rest={props.weekRest} size={12}/>
      </VStack>,
    ])}
  </HStack>;

  return <ZStack modifiers={[
    // Removable native gradient (iOS may drop or re-tint it); the artwork sits above it only in full colour.
    containerBackground({ type: 'linearGradient', colors: [c.wStart, c.wEnd], startPoint: { x: 1, y: 0 }, endPoint: { x: 0, y: 1 } }, 'widget'),
    widgetURL(url),
    accessibilityLabel(label),
  ]}>
    {decorated && <Image assetName={artwork} modifiers={[resizable(), aspectRatio({ contentMode: 'fill' }), frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: 'topTrailing' }), clipped(), accessibilityHidden(true)]}/>}
    <VStack alignment={edge} modifiers={[padding(inset), frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: rtl ? 'topTrailing' : 'topLeading' })]}>{body}</VStack>
  </ZStack>;
};

export default defineWidget('CubyfitWorkout', WorkoutView, {
  state: 'unavailable', day: '', dayLabel: '', title: 'Workout', message: 'Open Cubyfit to see today', refreshMessage: 'Open Cubyfit to refresh', accessibility: 'Cubyfit Workout',
  theme: initialWidgetTheme, rtl: false, url: 'betterday:///workouts',
  phase: 'none', name: '', status: '', count: '', exercises: [], detail: '', action: '',
  kicker: 'Today’s workout', summary: '', weekTitle: 'This week', week: [], weekBold: '', weekRest: '', weekLarge: '', weekRatio: 0, weekCount: '',
  last: '', preview: [], more: '', actionUrl: '', lockTitle: '', lockLine: '', namesShown: false, today: 'Today',
} satisfies WorkoutSnapshot);
