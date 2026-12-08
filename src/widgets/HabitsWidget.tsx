import { AccessoryWidgetBackground, Capsule, Chart, Circle, Gauge, HStack, Image, Rectangle, Spacer, Text, VStack, ZStack } from '@expo/ui/swift-ui';
import { accessibilityHidden, accessibilityLabel, background, containerBackground, font, foregroundStyle, frame, gaugeStyle, kerning, layoutPriority, lineLimit, minimumScaleFactor, multilineTextAlignment, padding, privacySensitive, rotationEffect, shapes, strokeBorder, widgetURL } from '@expo/ui/swift-ui/modifiers';
import { type WidgetEnvironment } from 'expo-widgets';
import { defineWidget } from './registration';
import { PlatformColor } from 'react-native';
import type { HabitsSnapshot } from './model';
import type { WidgetHabitItem, WidgetSegment } from './widgetDesign';
import { initialWidgetTheme } from './initialTheme';

/**
 * Cubyfit Habits — display only (no buttons, no intents). Tapping opens the Habits screen.
 *
 * Home screen
 * - systemSmall: "Habits today", 3/6, category-coloured segmented bar, then the next incomplete habit.
 * - systemMedium: header with the streak chip, 3/6 · "3 to go", bar, one row of four rings
 *   (incomplete first, completed ones fill free positions).
 * - systemLarge: header, bar + category legend, two rows of four rings in the day's order
 *   (completed stay in place), "+N more" and the CUBYFIT wordmark.
 * Lock screen (system-rendered, no palette): circular gauge, rectangular "Next habit" + bar, inline text.
 *
 * Everything below runs inside the isolated widget runtime, so helpers live in this function.
 */
const HabitsView = (props: HabitsSnapshot, environment: WidgetEnvironment) => {
  'widget';
  const date = environment.date;
  const today = date ? `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}` : props.day;
  const ready = props.state === 'ready' && props.day === today;
  const notice = props.day === today ? props.message : props.refreshMessage;
  const family = environment.widgetFamily ?? 'systemSmall';
  const small = family === 'systemSmall';
  const large = family === 'systemLarge';
  const rtl = props.rtl;
  const edge = rtl ? 'trailing' : 'leading';
  const ordered = <T,>(items: T[]) => rtl ? [...items].reverse() : items;
  const label = ready ? props.accessibility : `${props.title}. ${notice}`;

  // ------------------------------------------------------------------ lock screen accessories
  // iOS renders these monochrome/vibrant over the wallpaper: semantic colours only, no gradient,
  // no category palette, no branding. Names appear only when the user allowed them, and are
  // marked privacy-sensitive so a locked iPhone can redact them.
  if (family === 'accessoryInline') {
    return <HStack modifiers={[widgetURL(props.url), accessibilityLabel(props.title), containerBackground('#00000000', 'widget')]}>
      <Image systemName="checkmark"/>
      <Text modifiers={[privacySensitive()]}>{ready ? props.inline : props.title}</Text>
    </HStack>;
  }
  if (family === 'accessoryCircular') {
    return <ZStack modifiers={[widgetURL(props.url), accessibilityLabel(props.title), containerBackground('#00000000', 'widget')]}>
      <AccessoryWidgetBackground/>
      <Gauge value={ready ? props.countRatio : 0} modifiers={[gaugeStyle('circularCapacity'), privacySensitive()]}
        currentValueLabel={<VStack spacing={0}>
          <Image systemName="checkmark" size={9}/>
          <Text modifiers={[font({ size: 15, weight: 'bold', design: 'rounded' }), lineLimit(1), minimumScaleFactor(0.6)]}>{ready ? `${props.done}/${props.total}` : '—'}</Text>
        </VStack>}>
        <Text>{props.title}</Text>
      </Gauge>
    </ZStack>;
  }
  if (family === 'accessoryRectangular') {
    const next = props.small.items[0];
    const headline = !ready ? props.title : props.allDone || props.total === '0' ? props.message : next?.name || props.toGo;
    const bar = ready ? props.segments.small : [];
    return <VStack spacing={4} alignment={edge} modifiers={[widgetURL(props.url), accessibilityLabel(props.title), containerBackground('#00000000', 'widget'), frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: rtl ? 'trailing' : 'leading' })]}>
      <Text modifiers={[font({ size: 13, weight: 'medium' }), foregroundStyle({ type: 'hierarchical', style: 'secondary' }), lineLimit(1)]}>{ready && !props.allDone ? props.nextHeading : props.title}</Text>
      <Text modifiers={[font({ size: 16, weight: 'bold' }), lineLimit(1), minimumScaleFactor(0.7), privacySensitive()]}>{ready ? headline : notice}</Text>
      {bar.length > 0 && <HStack spacing={3} modifiers={[accessibilityHidden(true), privacySensitive()]}>
        {ordered(bar.map((segment, index) => <Capsule key={`l${index}`} modifiers={[foregroundStyle({ type: 'hierarchical', style: segment.ratio >= 0.999 ? 'primary' : segment.ratio > 0.004 ? 'secondary' : 'tertiary' }), frame({ maxWidth: Infinity, minHeight: 4, maxHeight: 4 })]}/>))}
      </HStack>}
    </VStack>;
  }

  // ------------------------------------------------------------------ home screen
  // Light/dark follows the iPhone's widget environment; Volt/Lotus follows the app.
  const dark = environment.colorScheme ? environment.colorScheme === 'dark' : props.theme.appDark;
  const c = dark ? props.theme.dark : props.theme.light;
  // Tinted / clear (Liquid Glass) home screens: iOS owns the colours, so content switches to semantic
  // label colours and keeps meaning through opacity, lengths and check marks. The same applies when
  // iOS removes the container background (StandBy, some clear presentations).
  const tinted = !!environment.widgetRenderingMode && environment.widgetRenderingMode !== 'fullColor';
  const bare = (environment as { showsContainerBackground?: boolean }).showsContainerBackground === false;
  const semantic = tinted || bare;
  const decorated = !semantic && !environment.isLuminanceReduced;
  const fg = semantic ? PlatformColor('label') : c.fg;
  const muted = semantic ? PlatformColor('secondaryLabel') : c.muted;
  const track = semantic ? PlatformColor('tertiaryLabel') : c.track;
  const solid = (item: { group: WidgetHabitItem['group'] }) => semantic ? PlatformColor('label') : c.groups[item.group].solid;
  const margins = environment.widgetContentMargins;
  const fallback = small ? 14 : 16;
  const inset = { top: margins?.top ?? fallback, bottom: margins?.bottom ?? fallback, leading: margins?.leading ?? fallback, trailing: margins?.trailing ?? fallback };

  // Very subtle full-bleed dots (one native Chart view), far fainter than Motivation for a clean card.
  const columns = small ? 9 : 18;
  const rows = large ? 18 : 9;
  const dots: { x: number; y: number; color: string }[] = [];
  if (decorated) for (let y = 0; y <= rows; y++) for (let x = 0; x <= columns; x++) dots.push({ x, y, color: c.dot });

  /**
   * One rounded segment per habit. Partial (quantity) segments use a hard-stop horizontal gradient,
   * because widgets have no geometry reader: N equal colour stops give a ~1/N-precise fill edge.
   */
  const STEPS = 24;
  const segmentStyle = (segment: WidgetSegment) => {
    const fill = semantic ? PlatformColor('label') : c.groups[segment.group].solid;
    if (segment.ratio <= 0.004) return track;
    if (segment.ratio >= 0.999) return fill;
    const filled = Math.min(STEPS - 1, Math.max(1, Math.round(segment.ratio * STEPS)));
    const colors = Array.from({ length: STEPS }, (_, index) => index < filled ? fill : track);
    return { type: 'linearGradient' as const, colors, startPoint: { x: rtl ? 1 : 0, y: 0.5 }, endPoint: { x: rtl ? 0 : 1, y: 0.5 } };
  };
  const Bar = ({ segments, height }: { segments: WidgetSegment[]; height: number }) => {
    const spacing = segments.length > 16 ? 2 : segments.length > 8 ? 3 : 4;
    const list = segments.length ? segments : [{ group: 'Routine' as const, ratio: 0 }];
    return <HStack spacing={spacing} modifiers={[accessibilityHidden(true)]}>
      {ordered(list.map((segment, index) => <Capsule key={`s${index}`} modifiers={[foregroundStyle(segmentStyle(segment)), frame({ maxWidth: Infinity, minHeight: height, maxHeight: height })]}/>))}
    </HStack>;
  };

  /** Display-only indicator: thin outline (open), category arc (quantity), filled disc + check (done). */
  const Ring = ({ item, size }: { item: WidgetHabitItem; size: number }) => {
    const thin = Math.max(1.5, Math.round(size * 0.055 * 2) / 2);
    const thick = Math.max(3, Math.round(size * 0.1));
    const circumference = Math.PI * (size - thick);
    const arc = Math.max(0, Math.min(1, item.ratio));
    const check = <Image systemName="checkmark" size={Math.round(size * 0.38)} color={semantic ? PlatformColor('label') : c.groups[item.group].ink}/>;
    if (item.done) return <ZStack modifiers={[frame({ width: size, height: size })]}>
      {/* Tinted: a filled disc would flatten into the tint and swallow the check, so it stays an outline. */}
      {semantic
        ? <Rectangle modifiers={[foregroundStyle('#00000000'), frame({ width: size, height: size }), strokeBorder({ content: PlatformColor('label'), style: { lineWidth: thick }, shape: 'circle' })]}/>
        : <Circle modifiers={[foregroundStyle(solid(item)), frame({ width: size, height: size })]}/>}
      {check}
    </ZStack>;
    return <ZStack modifiers={[frame({ width: size, height: size })]}>
      <Rectangle modifiers={[foregroundStyle('#00000000'), frame({ width: size, height: size }), strokeBorder({ content: track, style: { lineWidth: arc > 0.004 ? thick : thin }, shape: 'circle' })]}/>
      {arc > 0.004 && <Rectangle modifiers={[foregroundStyle('#00000000'), frame({ width: size, height: size }), strokeBorder({ content: solid(item), style: { lineWidth: thick, lineCap: 'round', dash: [circumference * arc, circumference] }, shape: 'circle' }), rotationEffect(-90)]}/>}
    </ZStack>;
  };

  const Title = () => <Text modifiers={[font({ size: small ? 14 : 15, weight: 'semibold' }), foregroundStyle(fg), lineLimit(1), minimumScaleFactor(0.8), layoutPriority(1)]}>{props.title}</Text>;
  const Chip = () => <HStack spacing={3} modifiers={[padding({ horizontal: 8, vertical: 3 }), background(semantic ? PlatformColor('quaternaryLabel') : c.chip, shapes.capsule())]}>
    {ordered([
      <Image key="flame" systemName="flame" size={11} color={semantic ? PlatformColor('label') : c.chipInk}/>,
      <Text key="days" modifiers={[font({ size: 12, weight: 'bold', design: 'rounded' }), foregroundStyle(semantic ? PlatformColor('label') : c.chipInk), lineLimit(1)]}>{props.streak}</Text>,
    ])}
  </HStack>;
  const TitleRow = () => <HStack spacing={6}>
    {ordered([<Title key="title"/>, <Spacer key="space" minLength={4}/>, ...(!small && ready && props.streak ? [<Chip key="chip"/>] : [])])}
  </HStack>;
  /** Big "3" + muted "/6", optionally followed by "3 to go". */
  const Count = ({ size, note }: { size: number; note: string }) => <HStack spacing={0} alignment="firstTextBaseline">
    {ordered([
      <Text key="done" modifiers={[font({ size, weight: 'heavy', design: 'rounded' }), foregroundStyle(fg), privacySensitive(), lineLimit(1)]}>{props.done}</Text>,
      <Text key="total" modifiers={[font({ size: Math.round(size * 0.6), weight: 'bold', design: 'rounded' }), foregroundStyle(muted), privacySensitive(), lineLimit(1)]}>{`/${props.total}`}</Text>,
      ...(note ? [<Spacer key="gap" minLength={10} modifiers={[frame({ width: 10 })]}/>, <Text key="note" modifiers={[font({ size: 14, weight: 'medium' }), foregroundStyle(muted), privacySensitive(), lineLimit(1), minimumScaleFactor(0.8)]}>{note}</Text>] : []),
      <Spacer key="fill" minLength={0}/>,
    ])}
  </HStack>;

  /** Ring, name, then time or quantity (large only, where there is room for a third line). */
  const Cell = ({ item, size, detail }: { item: WidgetHabitItem; size: number; detail: boolean }) => <VStack spacing={3} alignment="center" modifiers={[frame({ maxWidth: Infinity })]}>
    <Ring item={item} size={size}/>
    <Text modifiers={[font({ size: large ? 13 : 12.5, weight: 'semibold' }), foregroundStyle(fg), privacySensitive(), lineLimit(1), minimumScaleFactor(0.7), multilineTextAlignment('center')]}>{item.name || props.privateName}</Text>
    {detail && !!(item.progress || item.time || item.name) && <Text modifiers={[font({ size: 11, weight: 'medium' }), foregroundStyle(muted), privacySensitive(), lineLimit(1), minimumScaleFactor(0.7)]}>{item.progress || item.time || props.anytime}</Text>}
  </VStack>;
  /** Four equal columns; unused positions stay empty (never a placeholder ring). */
  const Row = ({ items, size, detail }: { items: WidgetHabitItem[]; size: number; detail: boolean }) => {
    const slots = [...items.map((item, index) => <Cell key={`h${index}`} item={item} size={size} detail={detail}/>), ...Array.from({ length: Math.max(0, 4 - items.length) }, (_, index) => <Spacer key={`e${index}`} modifiers={[frame({ maxWidth: Infinity })]}/>)];
    return <HStack spacing={4} alignment="top">{ordered(slots)}</HStack>;
  };

  const Notice = ({ text }: { text: string }) => <Text modifiers={[font({ size: 13, weight: 'semibold' }), foregroundStyle(muted), lineLimit(3), minimumScaleFactor(0.85), multilineTextAlignment(rtl ? 'trailing' : 'leading')]}>{text}</Text>;
  const Celebration = ({ size }: { size: number }) => <HStack spacing={10}>
    {ordered([
      <Ring key="ring" item={{ name: '', time: '', progress: '', symbol: '', group: props.segments.wide[0]?.group ?? 'Routine', done: true, ratio: 1 }} size={size}/>,
      <VStack key="text" spacing={1} alignment={edge}>
        <Text modifiers={[font({ size: small ? 14 : 16, weight: 'bold', design: 'rounded' }), foregroundStyle(fg), lineLimit(1), minimumScaleFactor(0.75)]}>{props.message}</Text>
        {!small && <Text modifiers={[font({ size: 11.5, weight: 'medium' }), foregroundStyle(muted), lineLimit(2), minimumScaleFactor(0.85)]}>{props.celebration}</Text>}
      </VStack>,
      <Spacer key="fill" minLength={0}/>,
    ])}
  </HStack>;
  const Legend = () => <HStack spacing={10}>
    {ordered([
      ...props.legend.map(entry => <HStack key={entry.group} spacing={4}>
        {ordered([
          <Circle key="dot" modifiers={[foregroundStyle(semantic ? PlatformColor('secondaryLabel') : c.groups[entry.group].solid), frame({ width: 7, height: 7 })]}/>,
          <Text key="name" modifiers={[font({ size: 11.5, weight: 'medium' }), foregroundStyle(muted), lineLimit(1)]}>{entry.label}</Text>,
        ])}
      </HStack>),
      <Spacer key="fill" minLength={0}/>,
    ])}
  </HStack>;
  const Footer = ({ more }: { more: string }) => <HStack spacing={6}>
    {ordered([
      ...(more ? [<Text key="more" modifiers={[font({ size: 10.5, weight: 'semibold' }), foregroundStyle(muted), privacySensitive(), lineLimit(1)]}>{more}</Text>] : []),
      <Spacer key="space"/>,
      <Text key="brand" modifiers={[font({ size: 9, weight: 'bold' }), kerning(1.4), foregroundStyle(muted), lineLimit(1)]}>CUBYFIT</Text>,
    ])}
  </HStack>;

  const empty = props.total === '0';
  let body;
  if (!ready) body = <VStack spacing={6} alignment={edge}><TitleRow/><Spacer minLength={4}/><Notice text={notice}/></VStack>;
  else if (small) {
    const next = props.small.items[0];
    body = <VStack spacing={0} alignment={edge}>
      <TitleRow/>
      <Count size={36} note=""/>
      <Spacer minLength={4}/>
      {!empty && <Bar segments={props.segments.small} height={5}/>}
      <Spacer minLength={8}/>
      <Rectangle modifiers={[foregroundStyle(track), frame({ maxWidth: Infinity, minHeight: 1, maxHeight: 1 }), accessibilityHidden(true)]}/>
      <Spacer minLength={8}/>
      {empty ? <Notice text={props.message}/>
        : props.allDone || !next ? <Celebration size={26}/>
          : <HStack spacing={9}>
            {ordered([
              <Ring key="ring" item={next} size={28}/>,
              <VStack key="text" spacing={0} alignment={edge}>
                <Text modifiers={[font({ size: 11.5, weight: 'medium' }), foregroundStyle(muted), privacySensitive(), lineLimit(1), minimumScaleFactor(0.8)]}>{props.nextLabel}</Text>
                <Text modifiers={[font({ size: 15, weight: 'bold' }), foregroundStyle(fg), privacySensitive(), lineLimit(1), minimumScaleFactor(0.7)]}>{next.name || props.privateName}</Text>
              </VStack>,
              <Spacer key="fill" minLength={0}/>,
            ])}
          </HStack>}
    </VStack>;
  } else if (!large) body = <VStack spacing={0} alignment={edge}>
    <TitleRow/>
    <Count size={34} note={empty || props.allDone ? '' : props.toGo}/>
    <Spacer minLength={4}/>
    {!empty && <Bar segments={props.segments.wide} height={5}/>}
    <Spacer minLength={8}/>
    {empty ? <Notice text={props.message}/> : props.allDone ? <Celebration size={40}/> : <Row items={props.medium.items} size={38} detail={false}/>}
  </VStack>;
  else body = <VStack spacing={0} alignment={edge}>
    <TitleRow/>
    <Count size={46} note={empty || props.allDone ? '' : props.toGoToday}/>
    <Spacer minLength={6}/>
    {!empty && <VStack spacing={8} alignment={edge}><Bar segments={props.segments.wide} height={6}/>{props.legend.length > 0 && <Legend/>}</VStack>}
    <Spacer minLength={12}/>
    {empty ? <Notice text={props.message}/>
      : <VStack spacing={16}>
        <Row items={props.large.items.slice(0, 4)} size={46} detail/>
        {props.large.items.length > 4 && <Row items={props.large.items.slice(4, 8)} size={46} detail/>}
        {props.allDone && props.large.items.length <= 4 && <Celebration size={34}/>}
      </VStack>}
    <Spacer minLength={6}/>
    <Footer more={props.large.more}/>
  </VStack>;

  return <ZStack modifiers={[
    // Removable native container background: iOS may drop or re-tint it (clear / tinted / StandBy).
    containerBackground({ type: 'linearGradient', colors: [c.start, c.mid, c.end], startPoint: { x: 1, y: 0 }, endPoint: { x: 0, y: 1 } }, 'widget'),
    widgetURL(props.url),
    accessibilityLabel(label),
  ]}>
    {decorated && <Chart type="point" data={dots} showGrid={false} showLegend={false} animate={false} pointStyle={{ pointStyle: 'circle', pointSize: 3 }} modifiers={[frame({ maxWidth: Infinity, maxHeight: Infinity }), accessibilityHidden(true)]}/>}
    <VStack alignment={edge} modifiers={[padding(inset), frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: rtl ? 'topTrailing' : 'topLeading' })]}>{body}</VStack>
  </ZStack>;
};

export default defineWidget('CubyfitHabits', HabitsView, {
  state: 'unavailable', day: '', dayLabel: '', title: 'Habits today', message: 'Open Cubyfit to see today', refreshMessage: 'Open Cubyfit to refresh', accessibility: 'Cubyfit Habits',
  theme: initialWidgetTheme, rtl: false, url: 'betterday:///habits',
  done: '—', total: '—', ratio: 0, percent: '', heading: 'Habits today', anytime: 'Anytime', celebration: '', allDone: false, namesShown: false,
  small: { items: [], more: '' }, medium: { items: [], more: '' }, large: { items: [], more: '' },
  countRatio: 0, toGo: '', toGoToday: '', nextLabel: '', nextHeading: 'Next habit', inline: '', streak: '', privateName: 'Habit',
  segments: { small: [], wide: [] }, legend: [],
} satisfies HabitsSnapshot);
