import { animationValue } from '../../ui/animationValue';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, Text, useWindowDimensions, View } from 'react-native';
import { Tabs } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { Easing, interpolate, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { PRESS_IN_DURATION_MS, PRESS_OUT_DURATION_MS, TAB_SELECTION_DURATION_MS } from '../../core/pressMotion';
import { useApp } from '../../state/app';
import { Key, t } from '../../core/i18n';
import { fonts } from '../../ui/theme';
import { useVoltTheme } from '../../ui/VoltThemeProvider';
import { primaryTabRoutes, secondaryTabRoutes } from '../../core/voltNavigation';
import { markTabPhase, markTabPress } from '../../core/perf';
import { useReducedMotion } from '../../ui/motion';
import { TAB_BAR_BOTTOM_GAP, TAB_MIN_TOUCH, tabBarLayout, type TabBarLayout } from '../../core/tabBarLayout';
import { reconcileCoveredTab, selectedTabKey, shouldNavigateTab } from '../../core/tabSelection';
import { TabTransitionCover, type TabName } from '../../ui/TabTransitionCover';
import { setTabTransition, tabEntranceOffset } from '../../core/tabTransition';

const items: Record<string, { label: Key; icon: React.ComponentProps<typeof Ionicons>['name'] }> = {
  index: { label: 'home', icon: 'home-outline' },
  workouts: { label: 'workouts', icon: 'barbell-outline' },
  nutrition: { label: 'nutrition', icon: 'restaurant-outline' },
  habits: { label: 'habits', icon: 'checkmark-circle-outline' },
  progress: { label: 'progress', icon: 'bar-chart-outline' },
};

/**
 * One tab of the dark bar: icon above label, always visible. Selection is colour (bright vs muted) plus a
 * small accent dot under the label; the dot fades/scales in on the UI thread. Widths never animate, so a
 * tab press cannot shift its neighbours.
 */
function AnimatedTab({ title, icon, selected, layout, onColor, offColor, dotColor, onPress, onLongPress }: { title: string; icon: React.ComponentProps<typeof Ionicons>['name']; selected: boolean; layout: TabBarLayout; onColor: string; offColor: string; dotColor: string; onPress: () => void; onLongPress: () => void }) {
  const progress = useSharedValue(selected ? 1 : 0);
  const pressed = useSharedValue(1);
  const reduced = useReducedMotion();
  useEffect(() => {
    progress.value = reduced ? (selected ? 1 : 0) : withTiming(selected ? 1 : 0, { duration: TAB_SELECTION_DURATION_MS, easing: Easing.out(Easing.cubic) });
  }, [progress, reduced, selected]);
  const { tabWidth, labelMaxWidth, iconSize, fontSize } = layout;
  const tabStyle = useAnimatedStyle(() => ({ transform: [{ scale: animationValue(pressed, 1) }] }));
  const dotStyle = useAnimatedStyle(() => ({
    opacity: animationValue(progress, selected ? 1 : 0),
    transform: [{ scale: interpolate(animationValue(progress, selected ? 1 : 0), [0, 1], [0.4, 1]) }],
  }));
  const color = selected ? onColor : offColor;
  return <Animated.View style={[{ width: tabWidth, height: '100%' }, tabStyle]}>
    <Pressable accessibilityRole="tab" accessibilityState={{ selected }} accessibilityLabel={title} onPress={onPress} onLongPress={onLongPress}
      onPressIn={() => { pressed.set(reduced ? 1 : withTiming(0.96, { duration: PRESS_IN_DURATION_MS, easing: Easing.out(Easing.quad) })); }}
      onPressOut={() => { pressed.set(reduced ? 1 : withTiming(1, { duration: PRESS_OUT_DURATION_MS, easing: Easing.out(Easing.quad) })); }}
      style={{ width: '100%', height: '100%', minHeight: TAB_MIN_TOUCH, alignItems: 'center', justifyContent: 'center', gap: 3, paddingTop: 2 }}>
      <Ionicons name={icon} size={iconSize} color={color}/>
      <Text numberOfLines={1} maxFontSizeMultiplier={1.15} style={{ maxWidth: labelMaxWidth, color, fontFamily: fonts.bold, fontSize, lineHeight: Math.round(fontSize * 1.25), includeFontPadding: false, textAlign: 'center' }}>{title}</Text>
      <Animated.View pointerEvents="none" style={[{ width: 5, height: 5, borderRadius: 2.5, backgroundColor: dotColor }, dotStyle]}/>
    </Pressable>
  </Animated.View>;
}

function FloatingTabBar({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const { language } = useApp();
  const reducedMotion = useReducedMotion();
  const { palette, appearance } = useVoltTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const labels = useMemo(() => Object.values(items).map(item => t(language, item.label)), [language]);
  const layout = useMemo(() => tabBarLayout(width, labels), [width, labels]);
  const light = appearance === 'shore';
  const committedKey = state.routes[state.index]?.key;
  const [pending, setPending] = useState<{ key: string; name: TabName } | null>(null);
  const visited = useRef(new Set(committedKey ? [committedKey] : []));
  const navigationFrame = useRef<number | null>(null);
  const pendingTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const previousKey = useRef(committedKey);
  // The navigator owns selection. Record the commit without updating shared tab
  // context, which previously made every mounted page render during a tab press.
  useEffect(() => {
    if (previousKey.current === committedKey) return;
    previousKey.current = committedKey;
    const route = state.routes[state.index];
    if (route) {
      visited.current.add(route.key);
      markTabPhase(route.name, 'route committed');
    }
    setPending(current => reconcileCoveredTab(committedKey, current));
  }, [committedKey, state.index, state.routes]);
  useEffect(() => () => {
    if (navigationFrame.current !== null) cancelAnimationFrame(navigationFrame.current);
    if (pendingTimeout.current) clearTimeout(pendingTimeout.current);
  }, []);
  const covered = pending;
  useEffect(() => {
    if (!covered) return;
    markTabPhase(covered.name, 'skeleton committed');
    const frame = requestAnimationFrame(() => markTabPhase(covered.name, 'skeleton first frame'));
    return () => cancelAnimationFrame(frame);
  }, [covered]);
  // Prototype `.tabs` floating pill; geometry comes from `tabBarLayout` (window width, labels), never one device.
  // Keep the navigator chrome above tab-page ScrollViews and their animated
  // content. Explicit stacking is needed on iOS when a tab screen has a
  // transformed PageReveal ancestor; Android also uses elevation for parity.
  return <>
    {covered && <TabTransitionCover route={covered.name}/>}
    {/* Dark bar in every appearance (deep navy for Volt, deep purple for Lotus). Stationary: it sits on
        the bottom safe-area inset and never moves with scrolling or keyboard. */}
    <View style={{ position: 'absolute', zIndex: 20, elevation: 20, bottom: TAB_BAR_BOTTOM_GAP + insets.bottom, left: layout.left, width: layout.width, height: layout.height, padding: layout.padding, borderRadius: layout.radius, backgroundColor: palette.navBackground, borderWidth: 1, borderColor: palette.navLine,
    boxShadow: light ? (palette.style === 'volt' ? '0px 12px 28px rgba(11,20,70,0.28)' : '0px 12px 28px rgba(42,9,80,0.30)') : '0px 12px 30px rgba(0,0,0,0.6)' }}>
    <View style={{ flex: 1, flexDirection: language === 'ar' ? 'row-reverse' : 'row' }}>
      {state.routes.map((route, index) => {
        const item = items[route.name];
        if (!item) return null;
        const active = selectedTabKey(committedKey, covered?.key) === route.key || (!covered && state.routes[state.index]?.name === 'profile' && route.name === 'index');
        const title = t(language, item.label);
        return <AnimatedTab key={route.key} title={title} icon={item.icon} selected={active} layout={layout} onColor={palette.navOn} offColor={palette.navOff} dotColor={palette.navDot}
          onPress={() => {
            const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (event.defaultPrevented || pending?.key === route.key) return;
            if (navigationFrame.current !== null) { cancelAnimationFrame(navigationFrame.current); navigationFrame.current = null; }
            if (pendingTimeout.current) clearTimeout(pendingTimeout.current);
            if (!shouldNavigateTab(state.index, index, false)) { setPending(null); setTabTransition(route.name, 0); return; }
            markTabPress(route.name);
            if (!visited.current.has(route.key) && route.name in items) {
              setTabTransition(route.name, 0);
              // Let the lightweight destination skeleton paint before a cold route is evaluated.
              setPending({ key: route.key, name: route.name as TabName });
              navigationFrame.current = requestAnimationFrame(() => { navigationFrame.current = null; navigateToTab(route.key); });
              pendingTimeout.current = setTimeout(() => setPending(current => current?.key === route.key ? null : current), 4000);
            } else {
              const previous = pending?.name ?? state.routes[state.index]?.name ?? '';
              setTabTransition(route.name, tabEntranceOffset(previous, route.name, language === 'ar', reducedMotion));
              setPending(null);
              navigateToTab(route.key);
            }
          }}
          onLongPress={() => emitter.emit({ type: 'tabLongPress', target: route.key })}/>;
      })}
    </View>
    </View>
  </>;
}

export default function Layout() {
  // SDK 58 React Activity hides inactive tab content but preserves its component state. This keeps
  // cached data and scroll positions while avoiding a full hidden-tab paint on theme changes.
  return <Tabs activityEnabled tabBar={props => <FloatingTabBar {...props}/>} screenOptions={{ headerShown: false }}>
    {primaryTabRoutes.map(name => <Tabs.Screen key={name} name={name}/>)}
    {/* Secondary tabs stay navigable; the custom tab bar only draws routes listed in `items`. (`href: null` now hides AND redirects the route.) */}
    {secondaryTabRoutes.map(name => <Tabs.Screen key={name} name={name}/>)}
  </Tabs>;
}
