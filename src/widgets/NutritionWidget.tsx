import { Capsule, Chart, Circle, HStack, Image, Rectangle, Spacer, Text, VStack, ZStack } from '@expo/ui/swift-ui';
import { accessibilityHidden, accessibilityLabel, containerBackground, font, foregroundStyle, frame, kerning, layoutPriority, lineLimit, minimumScaleFactor, multilineTextAlignment, padding, privacySensitive, strokeBorder, widgetURL } from '@expo/ui/swift-ui/modifiers';
import { type WidgetEnvironment } from 'expo-widgets';
import { defineWidget } from './registration';
import { PlatformColor } from 'react-native';
import type { NutritionMacro, NutritionSnapshot } from './model';
import { initialWidgetTheme } from './initialTheme';

/**
 * Cubyfit Nutrition — display only.
 * - systemSmall: fork-and-knife + "Nutrition" and the add button, big remaining kcal, calorie bar,
 *   "1,411 of 2,300 kcal". Small widgets are a single tap target in WidgetKit, so the whole widget
 *   opens the app's existing Add food sheet (`addUrl`); the button is its visual cue.
 * - systemMedium: remaining kcal on the left, three vertical macro bars on the right, full-width
 *   calorie bar and "1,411 of 2,300 kcal" with the CUBYFIT wordmark. Opens the Nutrition tab.
 * Everything below runs inside the isolated widget runtime, so helpers live in this function.
 */
const NutritionView = (props: NutritionSnapshot, environment: WidgetEnvironment) => {
  'widget';
  const date = environment.date;
  const today = date ? `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}` : props.day;
  const ready = props.state === 'ready' && props.day === today;
  const notice = props.day === today ? props.message : props.refreshMessage;
  const small = (environment.widgetFamily ?? 'systemSmall') === 'systemSmall';
  // Light/dark follows the iPhone's widget environment; Volt/Lotus follows the app.
  const dark = environment.colorScheme ? environment.colorScheme === 'dark' : props.theme.appDark;
  const c = dark ? props.theme.dark : props.theme.light;
  // Tinted / clear (Liquid Glass) home screens, or a background iOS removed: semantic colours only;
  // meaning stays in the labels, numbers and bar lengths.
  const tinted = !!environment.widgetRenderingMode && environment.widgetRenderingMode !== 'fullColor';
  const bare = (environment as { showsContainerBackground?: boolean }).showsContainerBackground === false;
  const semantic = tinted || bare;
  const decorated = !semantic && !environment.isLuminanceReduced;
  const fg = semantic ? PlatformColor('label') : c.fg;
  const muted = semantic ? PlatformColor('secondaryLabel') : c.muted;
  const track = semantic ? PlatformColor('tertiaryLabel') : c.track;
  const icon = semantic ? PlatformColor('secondaryLabel') : c.muted;
  const margins = environment.widgetContentMargins;
  const fallback = small ? 14 : 16;
  const inset = { top: margins?.top ?? fallback, bottom: margins?.bottom ?? fallback, leading: margins?.leading ?? fallback, trailing: margins?.trailing ?? fallback };
  const rtl = props.rtl;
  const edge = rtl ? 'trailing' : 'leading';
  const ordered = <T,>(items: T[]) => rtl ? [...items].reverse() : items;
  const url = small ? props.addUrl : props.url;

  // Very subtle full-bleed dots (one native Chart view), as on Habits.
  const columns = small ? 9 : 18;
  const rows = 9;
  const dots: { x: number; y: number; color: string }[] = [];
  if (decorated) for (let y = 0; y <= rows; y++) for (let x = 0; x <= columns; x++) dots.push({ x, y, color: c.dot });

  /** "#RRGGBB" blend, used to spread the Lotus calorie gradient over the filled part only. */
  const blend = (a: string, b: string, t: number) => `#${[1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('').toUpperCase()}`;
  /**
   * Horizontal calorie bar: one Capsule. Widgets have no geometry reader, so the fill is a hard-stop
   * horizontal gradient of STEPS equal stops (consumed ÷ target, ~1.5 % precision). Volt fills with one
   * colour; Lotus runs purple → pink (light) or pink → purple (dark) across the filled part.
   */
  const STEPS = 64;
  const CalorieBar = ({ ratio, height }: { ratio: number; height: number }) => {
    const value = Math.max(0, Math.min(1, ratio));
    let style;
    if (semantic) style = value <= 0.004 ? track : value >= 0.999 ? PlatformColor('label') : null;
    else style = value <= 0.004 ? track : value >= 0.999 && c.kcalStart === c.kcalEnd ? c.kcalStart : null;
    if (!style) {
      const filled = Math.min(STEPS, Math.max(1, Math.round(value * STEPS)));
      const colors = Array.from({ length: STEPS }, (_, index) => index >= filled ? track : semantic ? PlatformColor('label') : c.kcalStart === c.kcalEnd ? c.kcalStart : blend(c.kcalStart, c.kcalEnd, filled > 1 ? index / (filled - 1) : 0));
      style = { type: 'linearGradient' as const, colors, startPoint: { x: rtl ? 1 : 0, y: 0.5 }, endPoint: { x: rtl ? 0 : 1, y: 0.5 } };
    }
    return <Capsule modifiers={[foregroundStyle(style), frame({ maxWidth: Infinity, minHeight: height, maxHeight: height }), accessibilityHidden(true)]}/>;
  };

  /** Vertical macro bar: fixed-height track, fill grows from the bottom (exact, rounded). */
  const BAR = { width: 12, height: 44 };
  const MacroColumn = ({ macro, colour }: { macro: NutritionMacro; colour: string }) => {
    const fill = macro.hasTarget ? Math.max(0, Math.min(1, macro.ratio)) * BAR.height : 0;
    return <VStack spacing={4} alignment="center">
      <HStack spacing={1} alignment="firstTextBaseline">
        {ordered([
          <Text key="n" modifiers={[font({ size: 15, weight: 'heavy', design: 'rounded' }), foregroundStyle(fg), privacySensitive(), lineLimit(1), minimumScaleFactor(0.7)]}>{macro.amount}</Text>,
          <Text key="g" modifiers={[font({ size: 11, weight: 'semibold', design: 'rounded' }), foregroundStyle(muted), lineLimit(1)]}>g</Text>,
        ])}
      </HStack>
      <ZStack alignment="bottom" modifiers={[frame({ width: BAR.width, height: BAR.height }), accessibilityHidden(true)]}>
        <Capsule modifiers={[foregroundStyle(track), frame({ width: BAR.width, height: BAR.height })]}/>
        {fill > 0.5 && <Capsule modifiers={[foregroundStyle(semantic ? PlatformColor('label') : colour), frame({ width: BAR.width, height: fill })]}/>}
      </ZStack>
      <Text modifiers={[font({ size: 11, weight: 'semibold' }), foregroundStyle(muted), lineLimit(1), minimumScaleFactor(0.65)]}>{macro.label}</Text>
    </VStack>;
  };

  const Title = () => <HStack spacing={6}>
    {ordered([
      <Image key="icon" systemName="fork.knife" size={12} color={icon}/>,
      <Text key="title" modifiers={[font({ size: 14, weight: 'semibold' }), foregroundStyle(fg), lineLimit(1), minimumScaleFactor(0.75), layoutPriority(1)]}>{props.title}</Text>,
    ])}
  </HStack>;
  /** Visual cue for the small widget's Add food shortcut (the whole small widget is the tap target). */
  const Plus = () => <ZStack modifiers={[frame({ width: 30, height: 30 }), accessibilityHidden(true)]}>
    {semantic
      // A filled disc would flatten into the tint and swallow the glyph, so tinted mode uses an outline.
      ? <Rectangle modifiers={[foregroundStyle('#00000000'), frame({ width: 30, height: 30 }), strokeBorder({ content: PlatformColor('label'), style: { lineWidth: 2 }, shape: 'circle' })]}/>
      : <Circle modifiers={[foregroundStyle(c.plus), frame({ width: 30, height: 30 })]}/>}
    <Image systemName="plus" size={14} color={semantic ? PlatformColor('label') : c.plusInk}/>
  </ZStack>;
  /** Big remaining (or over / consumed) number with its smaller label on the same baseline. */
  const Hero = ({ size }: { size: number }) => <HStack spacing={5} alignment="firstTextBaseline">
    {ordered([
      <Text key="n" modifiers={[font({ size, weight: 'heavy', design: 'rounded' }), foregroundStyle(fg), privacySensitive(), lineLimit(1), minimumScaleFactor(0.5), layoutPriority(1)]}>{props.left}</Text>,
      <Text key="l" modifiers={[font({ size: 13, weight: 'semibold' }), foregroundStyle(muted), lineLimit(1), minimumScaleFactor(0.7), layoutPriority(2)]}>{props.leftLabel}</Text>,
      <Spacer key="fill" minLength={0}/>,
    ])}
  </HStack>;
  /** "1,411 of 2,300 kcal", or the target hint when no calorie target is set. */
  const Totals = ({ brand }: { brand: boolean }) => <HStack spacing={4} alignment="firstTextBaseline">
    {ordered([
      ...(props.calories === 'noTarget'
        ? [<Text key="hint" modifiers={[font({ size: 12, weight: 'semibold' }), foregroundStyle(muted), lineLimit(2), minimumScaleFactor(0.8), multilineTextAlignment(rtl ? 'trailing' : 'leading')]}>{props.goalHint}</Text>]
        : [
          <Text key="c" modifiers={[font({ size: 13, weight: 'bold', design: 'rounded' }), foregroundStyle(fg), privacySensitive(), lineLimit(1)]}>{props.consumed}</Text>,
          <Text key="o" modifiers={[font({ size: 13, weight: 'medium' }), foregroundStyle(muted), privacySensitive(), lineLimit(1), minimumScaleFactor(0.7)]}>{props.of}</Text>,
        ]),
      <Spacer key="fill" minLength={4}/>,
      ...(brand ? [<Text key="brand" modifiers={[font({ size: 9, weight: 'bold' }), kerning(1.4), foregroundStyle(muted), lineLimit(1)]}>CUBYFIT</Text>] : []),
    ])}
  </HStack>;

  let body;
  if (!ready) body = <VStack spacing={8} alignment={edge}>
    <HStack>{ordered([<Title key="t"/>, <Spacer key="s"/>])}</HStack>
    <Spacer minLength={4}/>
    <Text modifiers={[font({ size: 13, weight: 'semibold' }), foregroundStyle(muted), lineLimit(3), multilineTextAlignment(rtl ? 'trailing' : 'leading')]}>{notice}</Text>
  </VStack>;
  else if (small) body = <VStack spacing={0} alignment={edge}>
    <HStack spacing={6}>{ordered([<Title key="t"/>, <Spacer key="s" minLength={4}/>, <Plus key="p"/>])}</HStack>
    <Spacer minLength={4}/>
    <Hero size={42}/>
    <Spacer minLength={6}/>
    {props.calories !== 'noTarget' && <CalorieBar ratio={props.ratio} height={8}/>}
    {props.calories !== 'noTarget' && <Spacer minLength={6} modifiers={[frame({ maxHeight: 6 })]}/>}
    <Totals brand={false}/>
  </VStack>;
  else body = <VStack spacing={0} alignment={edge}>
    <HStack spacing={10} alignment="top">
      {ordered([
        <VStack key="cal" spacing={0} alignment={edge} modifiers={[frame({ maxWidth: Infinity, alignment: rtl ? 'trailing' : 'leading' })]}>
          <Title/>
          <Spacer minLength={6}/>
          <Hero size={46}/>
        </VStack>,
        <HStack key="macros" spacing={14} alignment="bottom">
          {ordered(props.macros.map((macro, index) => <MacroColumn key={macro.label} macro={macro} colour={[c.protein, c.carbs, c.fat][index] ?? c.accent}/>))}
        </HStack>,
      ])}
    </HStack>
    <Spacer minLength={8}/>
    {props.calories !== 'noTarget' && <CalorieBar ratio={props.ratio} height={9}/>}
    {props.calories !== 'noTarget' && <Spacer minLength={6} modifiers={[frame({ maxHeight: 6 })]}/>}
    <Totals brand/>
  </VStack>;

  return <ZStack modifiers={[
    // Removable native container background: iOS may drop or re-tint it (clear / tinted / StandBy).
    containerBackground({ type: 'linearGradient', colors: [c.start, c.mid, c.end], startPoint: { x: 1, y: 0 }, endPoint: { x: 0, y: 1 } }, 'widget'),
    widgetURL(url),
    accessibilityLabel(ready ? props.accessibility : `${props.title}. ${notice}`),
  ]}>
    {decorated && <Chart type="point" data={dots} showGrid={false} showLegend={false} animate={false} pointStyle={{ pointStyle: 'circle', pointSize: 3 }} modifiers={[frame({ maxWidth: Infinity, maxHeight: Infinity }), accessibilityHidden(true)]}/>}
    <VStack alignment={edge} modifiers={[padding(inset), frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: rtl ? 'topTrailing' : 'topLeading' })]}>{body}</VStack>
  </ZStack>;
};

export default defineWidget('CubyfitNutrition', NutritionView, {
  state: 'unavailable', day: '', dayLabel: '', title: 'Nutrition', message: 'Open Cubyfit to see today', refreshMessage: 'Open Cubyfit to refresh', accessibility: 'Cubyfit Nutrition',
  theme: initialWidgetTheme, rtl: false, url: 'betterday:///nutrition',
  consumed: '—', target: '—', balance: '—', balanceLabel: '', ratio: 0, macros: [], kcalLabel: 'kcal',
  calories: 'noTarget', left: '—', leftLabel: '', of: '', goalHint: '', addUrl: 'betterday:///nutrition?add=food',
} satisfies NutritionSnapshot);
