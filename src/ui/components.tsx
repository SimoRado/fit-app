import React, { useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Animated, ScrollView, StyleSheet, TextInput, useWindowDimensions, View } from 'react-native';
import { router, useFocusEffect, useNavigation, usePathname, useRoute } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getActiveLanguage, localize } from '../core/i18n';
import { storageErrorMessage } from '../core/errors';
import { markTabPhase } from '../core/perf';
import { colors, fonts, spacing, radii } from './theme';
import { useApp } from '../state/app';
import { Text } from './LocalizedText';
import { MotionPressable } from './MotionPressable';
import { PageBackground, candyStyle } from './LotusArt';
import { useKeyboardAvoidance } from './useKeyboardAvoidance';
import { showAppDialog } from './appDialogState';
import Reanimated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { takeTabTransition } from '../core/tabTransition';
import { TAB_BAR_SCROLL_CLEARANCE } from '../core/tabBarLayout';
import { useReducedMotion } from './motion';

export const styles = {
  get page() { return { flex: 1 as const, backgroundColor: colors.bg }; },
  content: { width: '100%' as const, maxWidth: 620, alignSelf: 'center' as const, gap: spacing.md },
  get title() { return { fontSize: 41, lineHeight: 45, fontFamily: fonts.displayHeavy, color: colors.text, letterSpacing: -1.2, includeFontPadding: false as const }; },
  get subtitle() { return { fontSize: 17, lineHeight: 22, fontFamily: fonts.displayHeavy, color: colors.text, marginTop: spacing.sm, letterSpacing: -.35 }; },
  get card() { return { padding: spacing.card, gap: spacing.md, position: 'relative' as const, borderRadius: radii.card, backgroundColor: colors.c8, borderWidth: 1, borderColor: colors.c8Line, ...(!colors.light ? {} : colors.style === 'volt' ? { boxShadow: '0px 3px 12px rgba(11,20,70,0.06)' } : { borderColor: 'transparent', boxShadow: '0px 1px 2px rgba(73,16,139,0.04), 0px 12px 30px -14px rgba(73,16,139,0.16)' }) }; },
  get text() { return { color: colors.text, fontSize: 16, lineHeight: 23 }; },
  get muted() { return { color: colors.muted, fontSize: 14, lineHeight: 21 }; },
  row: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, alignItems: 'center' as const, justifyContent: 'space-between' as const, gap: 10 },
  get input() { return { backgroundColor: colors.card, borderColor: colors.borderStrong, borderWidth: 1.5, borderRadius: radii.input, minHeight: 52, paddingHorizontal: 16, paddingVertical: 12, color: colors.text, fontFamily: fonts.semibold, fontSize: 16 }; },
  get label() { return { color: colors.muted, fontFamily: fonts.bold, fontSize: 11, letterSpacing: .77, textTransform: 'uppercase' as const, marginBottom: 7 }; },
  button: { minHeight: 50, paddingHorizontal: 20, paddingVertical: 10, alignItems: 'center' as const, justifyContent: 'center' as const, position: 'relative' as const, overflow: 'hidden' as const, borderRadius: radii.pill },
  get buttonText() { return { color: colors.accentText, fontFamily: fonts.bold, fontSize: 15, textAlign: 'center' as const, includeFontPadding: false as const }; },
  ghost: { backgroundColor: 'transparent' },
  get ghostText() { return { color: colors.text }; },
  danger: { backgroundColor: 'transparent' },
};

export function AngularBackground({ color = colors.card, border = colors.border, cut = 14 }: { color?: string; border?: string; cut?: number }) {
  return <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: color, borderColor: border, borderWidth: 1, borderRadius: cut >= 30 ? radii.large : radii.card }]}/>;
}

const tabRouteNames: ReadonlySet<string> = new Set(['index', 'workouts', 'nutrition', 'habits', 'progress', 'profile']);

/**
 * `footerAccessory` renders inside the docked footer, directly above the footer buttons (e.g. the live
 * workout rest timer). It stays visible at every scroll position, and the scroll content's bottom
 * padding follows the footer's measured height so the last item is never hidden behind it.
 */
export function Page({ title, children, headerAction, eyebrow, headerContent, footer, footerAccessory, onBack }: { title: string; children: React.ReactNode; headerAction?: React.ReactNode; eyebrow?: string; headerContent?: React.ReactNode; footer?: React.ReactNode; footerAccessory?: React.ReactNode; onBack?: () => void }) {
  const { language } = useApp();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  // The app-wide path changes when another screen (a form, the paywall) is pushed
  // over this one. Keep the route this Page was opened on so its layout — and its
  // ScrollView, with the user's scroll position — is not rebuilt underneath.
  const currentPath = usePathname();
  const [pathname] = useState(currentPath);
  // A tab screen identifies itself by its own route, not by the app-wide path at mount: tabs are
  // preloaded in the background while another screen is showing (see Home), so the path then
  // belongs to that other screen.
  const route = useRoute();
  const ownTab = tabRouteNames.has(route.name);
  const tabRoute = ownTab || ['/', '/nutrition', '/habits', '/workouts', '/progress', '/profile'].includes(pathname);
  const tabName = ownTab ? route.name : pathname === '/' ? 'index' : pathname.slice(1).split('/')[0];
  const reducedMotion = useReducedMotion();
  const entranceOffset = useSharedValue(0);
  const entranceStyle = useAnimatedStyle(() => ({ transform: [{ translateX: entranceOffset.value }] }));
  // Development-only timing: first visible frame for the focused destination.
  useFocusEffect(useCallback(() => {
    if (!tabRoute) return;
    const offset = takeTabTransition(tabName);
    cancelAnimation(entranceOffset);
    entranceOffset.set(reducedMotion ? 0 : offset);
    if (offset && !reducedMotion) entranceOffset.set(withTiming(0, { duration: 200, easing: Easing.out(Easing.cubic) }));
    const frame = requestAnimationFrame(() => markTabPhase(tabName, 'first frame'));
    return () => { cancelAnimationFrame(frame); cancelAnimation(entranceOffset); entranceOffset.set(0); };
  }, [tabRoute, tabName, reducedMotion, entranceOffset]));
  const showBack = !tabRoute && pathname !== '/onboarding';
  const compactHeader = !tabRoute && pathname !== '/onboarding';
  // Volt prototype: tab screens use a 44px `.top` row (eyebrow + actions) above a 41px
  // `.page-t` title; secondary screens use a back circle with an inline 22px `.bar-t` title.
  const titleSize = language === 'ar' ? 34 : compactHeader ? 22.4 : pathname === '/onboarding' ? 34 : width < 360 ? 36 : 41;
  const back = showBack && <MotionPressable pressScale={0.9} accessibilityRole="button" accessibilityLabel={localize('Back', language)} hitSlop={6} onPress={() => onBack ? onBack() : router.canGoBack() ? router.back() : router.replace('/(tabs)')} style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.c8, ...(colors.light ? { shadowColor: colors.navShadow, shadowOpacity: .12, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 2 } : { borderWidth: 1, borderColor: colors.borderStrong }) }}>
    <Ionicons name={language === 'ar' ? 'chevron-forward' : 'chevron-back'} size={18} color={colors.text}/>
  </MotionPressable>;
  const titleNode = !!title && <Text accessibilityRole="header" style={[styles.title, { fontSize: titleSize, lineHeight: language === 'ar' ? titleSize + 14 : Math.round(titleSize * 1.1), letterSpacing: -titleSize * .03, flexShrink: 1 }]}>{title}<Text style={{ color: colors.titleAccent }}>.</Text></Text>;
  const header = compactHeader
    ? <View style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 2 }}>{back}<View style={{ flex: 1, minWidth: 0 }}>{headerContent ?? titleNode}</View>{headerAction}</View>
    : <View>
      {(eyebrow !== undefined || headerAction) && <View style={{ height: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text numberOfLines={1} style={{ flex: 1, color: colors.muted, fontFamily: fonts.bold, fontSize: 11, letterSpacing: .8, textTransform: 'uppercase' }}>{eyebrow ?? ''}</Text>
        {headerAction && <View style={{ flexDirection: 'row', gap: 8 }}>{headerAction}</View>}
      </View>}
      {titleNode}
    </View>;
  // Conditional keyboard avoidance: the page is never resized or shifted when the keyboard opens.
  // The scroll content only gains room for the covered area and scrolls the minimum distance when the
  // focused input would be hidden; the docked footer rides on top of the keyboard.
  const navigation = useNavigation();
  const containerRef = useRef<React.ComponentRef<typeof View>>(null);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const footerHeight = useRef(0);
  const [footerSpace, setFooterSpace] = useState(0);
  const keyboard = useKeyboardAvoidance({ containerRef, scrollRef, footerHeight, isActive: () => navigation.isFocused() });
  // Status-bar scrim: invisible at rest (the page background shows through as before) and faded in by
  // the native driver once content scrolls under the status bar, so scrolled text never collides with it.
  const [scrollY] = useState(() => new Animated.Value(0));
  const onScroll = useMemo(() => Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: true }), [scrollY]);
  const scrimOpacity = useMemo(() => scrollY.interpolate({ inputRange: [0, Math.max(8, insets.top)], outputRange: [0, 0.94], extrapolate: 'clamp' }), [scrollY, insets.top]);
  // Transparent so the fixed graffiti layer shows through, like the prototype's `.screen` over `.viewport::before`.
  const pageContent = <Animated.ScrollView ref={scrollRef} onScroll={onScroll} scrollEventThrottle={16} style={[styles.page, { backgroundColor: 'transparent' }]} contentContainerStyle={[styles.content, { paddingHorizontal: spacing.screen, paddingTop: insets.top + 4, paddingBottom: Math.max(Math.max(insets.bottom, 16) + (tabRoute ? TAB_BAR_SCROLL_CLEARANCE : footer ? 104 : 42), footer ? footerSpace + 20 : 0), direction: language === 'ar' ? 'rtl' : 'ltr' }]} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
        {(!!title || showBack || headerAction || headerContent) && header}
        {children}
        {keyboard.inset > 0 && <View pointerEvents="none" style={{ height: keyboard.inset }}/>}
      </Animated.ScrollView>;
  return <View ref={containerRef} style={{ flex: 1, backgroundColor: colors.bg }}>
    <PageBackground fade={pathname !== '/onboarding'}/>
    <Reanimated.View style={[{ flex: 1 }, entranceStyle]}>
      {pageContent}
    </Reanimated.View>
    {/* Plain-colour status-bar scrim (fades in only after scrolling). Keeping a second SVG scene here
        made every mounted tab paint its decoration twice on a palette change. */}
    <Animated.View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: insets.top, overflow: 'hidden', backgroundColor: colors.bg, opacity: scrimOpacity }}/>
    {/* Prototype `.dock`: sticky bottom actions above the system navigation area (and above the keyboard). */}
    {footer && <Animated.View onLayout={event => { const height = event.nativeEvent.layout.height; footerHeight.current = height; setFooterSpace(current => Math.abs(current - height) < 1 ? current : height); }} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, transform: [{ translateY: keyboard.footerShift }] }}>
      <View pointerEvents="none" style={{ height: 22, opacity: 0.9 }}><View style={{ flex: 1, backgroundColor: colors.bg, opacity: 0.35 }}/></View>
      {/* Kept mounted while the screen offers an accessory slot, so its content can play exit animations. */}
      {footerAccessory !== undefined ? <View style={{ width: '100%', maxWidth: 620, alignSelf: 'center', paddingHorizontal: spacing.screen, backgroundColor: colors.bg, direction: language === 'ar' ? 'rtl' : 'ltr' }}>{footerAccessory}</View> : null}
      {/* With the keyboard open the home-indicator inset is under the keyboard, so it is not reserved. */}
      <View style={{ width: '100%', maxWidth: 620, alignSelf: 'center', flexDirection: 'row', gap: 10, paddingHorizontal: spacing.screen, paddingTop: 8, paddingBottom: keyboard.inset > 0 ? 10 : Math.max(insets.bottom, 12) + 4, backgroundColor: colors.bg, direction: language === 'ar' ? 'rtl' : 'ltr' }}>{footer}</View>
    </Animated.View>}
  </View>;
}

export function Card({ children, accent = false }: { children: React.ReactNode; accent?: boolean }) {
  const { language } = useApp();
  return <View style={[styles.card, { direction: language === 'ar' ? 'rtl' : 'ltr', borderWidth: accent ? 2 : 1, borderColor: accent ? colors.g1 : colors.c8Line }]}>{children}</View>;
}

export function Button({ title, onPress, kind = 'primary', disabled = false, size = 'default' }: { title: string; onPress: () => void | Promise<void>; kind?: 'primary' | 'ghost' | 'danger'; disabled?: boolean; size?: 'default' | 'hero' }) {
  const [pending, setPending] = useState(false);
  const pendingRef = useRef(false);
  const { language } = useApp();
  function press() {
    if (disabled || pendingRef.current) return;
    try {
      const result = onPress();
      if (result && typeof result.then === 'function') {
        pendingRef.current = true; setPending(true);
        void Promise.resolve(result).catch(message).finally(() => { pendingRef.current = false; setPending(false); });
      }
    } catch (error) { message(error); }
  }
  const inactive = disabled || pending;
  // Volt: primary actions use the gradient-anchor colour (navy on Shore, lime on Abyss).
  const color = kind === 'primary' ? colors.g1 : kind === 'danger' ? colors.danger : colors.c8;
  const textColor = kind === 'primary' ? colors.candyInk : kind === 'danger' ? colors.dangerText : colors.text;
  return <View style={{ flexShrink: 1 }}>
    <MotionPressable accessibilityRole="button" accessibilityState={{ disabled: inactive }} disabled={inactive} onPress={press}
      style={[styles.button, size === 'hero' && { minHeight: 58, paddingHorizontal: 24 }, kind === 'primary' && !inactive && { overflow: 'visible', boxShadow: '0px 10px 22px -8px ' + colors.candyGlow }, { direction: language === 'ar' ? 'rtl' : 'ltr', opacity: disabled ? .45 : pending ? .8 : 1 }]}>
      {kind === 'primary' ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: radii.pill }, candyStyle(colors, 'none')]}/> : <AngularBackground color={color} border={kind === 'ghost' ? colors.borderStrong : color}/>}
      {kind === 'primary' && <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: radii.pill, borderWidth: 1, borderColor: colors.accentButtonBorder }]}/>}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minWidth: 0, flexShrink: 1 }}>
        {pending && <ActivityIndicator size="small" color={textColor}/>}
        <Text style={[styles.buttonText, { color: textColor, flexShrink: 1 }, size === 'hero' && { fontFamily: fonts.displayHeavy, fontSize: 17 }]}>{title}</Text>
      </View>
    </MotionPressable>
  </View>;
}

export function Field({ label, value, onChangeText, keyboardType = 'default', placeholder, multiline = false }: { label: string; value: string; onChangeText: (x: string) => void; keyboardType?: 'default' | 'numeric' | 'decimal-pad'; placeholder?: string; multiline?: boolean }) {
  const { language } = useApp();
  return <View style={{ direction: language === 'ar' ? 'rtl' : 'ltr', minWidth: 0 }}>
    <Text style={styles.label}>{label}</Text>
    <TextInput accessibilityLabel={localize(label, language)} style={[styles.input, { textAlign: language === 'ar' ? 'right' : 'left', writingDirection: language === 'ar' ? 'rtl' : 'ltr' }, multiline && { minHeight: 90, textAlignVertical: 'top' }]} value={value} onChangeText={onChangeText} keyboardType={keyboardType === 'numeric' ? 'decimal-pad' : keyboardType} placeholder={placeholder ? localize(placeholder, language) : undefined} placeholderTextColor={colors.subtle} multiline={multiline} returnKeyType={multiline ? 'default' : 'done'} />
  </View>;
}

export function Choices<T extends string>({ label, options, value, onChange, compact = false, pill = false, equalRow = false }: { label: string; options: readonly T[]; value: T; onChange: (x: T) => void; compact?: boolean; pill?: boolean; equalRow?: boolean }) {
  const { language } = useApp();
  if (compact && options.length === 3 && options.every(option => ['7', '30', '90'].includes(option))) return <View style={{ flexDirection: 'row', backgroundColor: colors.card2, borderRadius: radii.pill, padding: 4, gap: 4 }}>
    {options.map(option => <MotionPressable key={option} selected={option === value} pressScale={0.97} accessibilityRole="radio" accessibilityLabel={localize('Last ' + option + ' days', language)} accessibilityState={{ selected: option === value }} onPress={() => onChange(option)} style={{ flex: 1, minHeight: 42, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: option === value ? colors.card : 'transparent' }}><Text style={{ color: option === value ? colors.ink : colors.muted, fontFamily: fonts.bold, fontSize: 12 }}>{option + (language === 'fr' ? ' J' : language === 'ar' ? ' ي' : 'D')}</Text></MotionPressable>)}
  </View>;
  return <View style={{ gap: 8, direction: language === 'ar' ? 'rtl' : 'ltr' }}><Text style={styles.label}>{label}</Text>
    <View style={{ flexDirection: 'row', flexWrap: equalRow ? 'nowrap' : 'wrap', gap: equalRow ? 6 : 8 }}>{options.map(option => {
      const display = ['7', '30', '90'].includes(option) ? (compact ? option + (language === 'fr' ? ' J' : language === 'ar' ? ' ي' : ' D') : 'Last ' + option + ' days') : option;
      const selected = option === value;
      return <MotionPressable selected={selected} pressScale={0.97} accessibilityRole="radio" accessibilityLabel={localize(['7', '30', '90'].includes(option) ? 'Last ' + option + ' days' : option, language)} accessibilityState={{ selected }} key={option} onPress={() => onChange(option)} style={{ minHeight: equalRow ? 54 : 44, justifyContent: 'center', flex: equalRow ? 1 : undefined, minWidth: 0 }}><View style={{ minHeight: equalRow ? 54 : pill ? 36 : 44, paddingHorizontal: equalRow ? 4 : 16, paddingVertical: pill ? 6 : 10, backgroundColor: selected ? colors.accent : colors.card, borderWidth: 1.5, borderColor: selected ? colors.accentChipBorder : colors.borderStrong, borderRadius: radii.pill, justifyContent: 'center', alignItems: equalRow ? 'center' : undefined }}><Text style={{ color: selected ? colors.accentText : colors.text, fontWeight: selected ? '700' : '600', fontSize: equalRow ? 12.5 : undefined, textAlign: equalRow ? 'center' : undefined }}>{display}</Text></View></MotionPressable>;
    })}</View>
  </View>;
}
export function MultiChoices<T extends string>({ label, options, value, onChange, columns = false }: { label: string; options: readonly T[]; value: readonly T[]; onChange: (x: T[]) => void; columns?: boolean }) {
  const { language } = useApp();
  return <View style={{ gap: 8, direction: language === 'ar' ? 'rtl' : 'ltr' }}><Text style={styles.label}>{label}</Text>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{options.map(option => {
      const selected = value.includes(option);
      return <MotionPressable selected={selected} pressScale={0.97} accessibilityRole="checkbox" accessibilityState={{ checked: selected }} key={option} onPress={() => onChange(selected ? value.filter(item => item !== option) : [...value, option])} style={{ minHeight: columns ? 62 : 44, paddingHorizontal: columns ? 8 : 16, paddingVertical: 10, backgroundColor: selected ? colors.accent : colors.card, borderWidth: 1.5, borderColor: selected ? colors.accentChipBorder : colors.borderStrong, borderRadius: radii.pill, justifyContent: 'center', alignItems: columns ? 'center' : undefined, width: columns ? '48%' : undefined, flexGrow: columns ? 1 : undefined }}><Text style={{ color: selected ? colors.accentText : colors.text, fontWeight: selected ? '700' : '600', fontSize: columns ? 12.5 : undefined, textAlign: columns ? 'center' : undefined }}>{option}</Text></MotionPressable>;
    })}</View>
  </View>;
}
export function Empty({ text = 'Nothing recorded yet' }: { text?: string }) { return <Text style={styles.muted}>{text}</Text>; }
export function confirm(title: string, action: () => void | Promise<void>, body = 'This cannot be undone.', actionLabel = 'Delete') {
  const language = getActiveLanguage();
  const destructive = /^(delete|remove|discard|reset)/i.test(actionLabel);
  showAppDialog({ title: localize(title, language), message: localize(body, language), variant: destructive ? 'destructive' : 'info', dismissible: false, actions: [
    { label: localize('Cancel', language), tone: 'secondary' },
    { label: localize(actionLabel, language), tone: destructive ? 'destructive' : 'primary', onPress: action },
  ] });
}
export function notify(title: string, body: string) { const language = getActiveLanguage(); showAppDialog({ title: localize(title, language), message: localize(body, language), variant: 'info' }); }
export function message(error: unknown) { const language = getActiveLanguage(); const issues = error && typeof error === 'object' && 'issues' in error && Array.isArray(error.issues); const detail = issues ? 'Please enter valid values in all required fields.' : storageErrorMessage(error); showAppDialog({ title: localize('Please check your entry', language), message: localize(detail, language), variant: 'error' }); }
