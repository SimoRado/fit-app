import { animationValue } from '../../ui/animationValue';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';
import { Tabs } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { Easing, interpolate, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { PRESS_IN_DURATION_MS, PRESS_OUT_DURATION_MS, TAB_SELECTION_DURATION_MS } from '../../core/pressMotion';
import { useApp } from '../../state/app';
import { Key, t } from '../../core/i18n';
import { fonts, radii } from '../../ui/theme';
import { useVoltTheme } from '../../ui/VoltThemeProvider';
import { primaryTabRoutes, secondaryTabRoutes } from '../../core/voltNavigation';
import { markTabPhase, markTabPress } from '../../core/perf';
import { useReducedMotion } from '../../ui/motion';
import { candyStyle } from '../../ui/LotusArt';
import type { Palette } from '../../ui/theme';
import { tabBarLayout, type TabBarLayout } from '../../core/tabBarLayout';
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

function AnimatedTab({ title, icon, selected, layout, palette, activeText, activeIcon, inactiveText, onPress, onLongPress }: { title: string; icon: React.ComponentProps<typeof Ionicons>['name']; selected: boolean; layout: TabBarLayout; palette: Readonly<Palette>; activeText: string; activeIcon: string; inactiveText: string; onPress: () => void; onLongPress: () => void }) {
  const progress = useSharedValue(selected ? 1 : 0);
  const pressed = useSharedValue(1);
  const reduced = useReducedMotion();
  useEffect(() => {
    progress.value = reduced ? (selected ? 1 : 0) : withTiming(selected ? 1 : 0, { duration: TAB_SELECTION_DURATION_MS, easing: Easing.out(Easing.cubic) });
  }, [progress, reduced, selected]);
  const { inactiveWidth, activeWidth, labelMaxWidth, iconSize, fontSize } = layout;
  const tabStyle = useAnimatedStyle(() => ({
    width: interpolate(animationValue(progress, selected ? 1 : 0), [0, 1], [inactiveWidth, activeWidth]),
    gap: interpolate(animationValue(progress, selected ? 1 : 0), [0, 1], [0, 6]),
    transform: [{ scale: animationValue(pressed, 1) }],
  }));
  // Lotus `.tabs .tab.on`: the candy gradient pill fades in under the icon and label.
  const fillStyle = useAnimatedStyle(() => ({ opacity: animationValue(progress, selected ? 1 : 0) }));
  const labelStyle = useAnimatedStyle(() => ({
    opacity: animationValue(progress, selected ? 1 : 0),
    maxWidth: interpolate(animationValue(progress, selected ? 1 : 0), [0, 1], [0, labelMaxWidth]),
    // Space between the icon and the selected label; collapses with the label.
    marginStart: interpolate(animationValue(progress, selected ? 1 : 0), [0, 1], [0, 7]),
    transform: [{ translateX: interpolate(animationValue(progress, selected ? 1 : 0), [0, 1], [-5, 0]) }],
  }));
  return <Animated.View style={[{ height: '100%', borderRadius: radii.pill, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }, selected ? { boxShadow: `0px 8px 20px -6px ${palette.candyGlow}` } : null, tabStyle]}>
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, borderRadius: radii.pill }, candyStyle(palette, 'none'), fillStyle]}/>
    <Pressable accessibilityRole="tab" accessibilityState={{ selected }} accessibilityLabel={title} onPress={onPress} onLongPress={onLongPress}
      onPressIn={() => { pressed.set(reduced ? 1 : withTiming(0.98, { duration: PRESS_IN_DURATION_MS, easing: Easing.out(Easing.quad) })); }}
      onPressOut={() => { pressed.set(reduced ? 1 : withTiming(1, { duration: PRESS_OUT_DURATION_MS, easing: Easing.out(Easing.quad) })); }}
      style={{ width: '100%', height: '100%', flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name={icon} size={iconSize} color={selected ? activeIcon : inactiveText}/>
      <Animated.Text numberOfLines={1} style={[{ color: selected ? activeText : inactiveText, fontFamily: fonts.bold, fontSize, includeFontPadding: false, overflow: 'hidden' }, labelStyle]}>{title}</Animated.Text>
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
    <View style={{ position: 'absolute', zIndex: 20, elevation: 20, bottom: 12 + insets.bottom, left: layout.left, width: layout.width, height: layout.height, padding: layout.padding, borderRadius: layout.radius, backgroundColor: palette.navBackground, borderWidth: light && palette.style === 'lotus' ? 0 : 1,  borderColor: light ? 'rgba(11,20,70,0.05)' : 'rgba(255,255,255,0.07)',
    // Lotus `.tabs`: 0 12px 32px rgba(42,9,80,.14), 0 0 0 1px rgba(42,9,80,.04), 0 22px 46px -10px rgba(185,138,240,.55)
    boxShadow: palette.style === 'volt' ? (light ? '0px 10px 26px rgba(11,20,70,0.14)' : '0px 10px 26px rgba(0,0,0,0.55)') : light ? '0px 12px 32px rgba(42,9,80,0.14), 0px 0px 0px 1px rgba(42,9,80,0.04), 0px 22px 46px -10px rgba(185,138,240,0.55)' : '0px 12px 32px rgba(0,0,0,0.55), 0px 18px 40px -14px rgba(226,110,229,0.25)' }}>
    <View style={{ flex: 1, flexDirection: language === 'ar' ? 'row-reverse' : 'row', gap: layout.gap }}>
      {state.routes.map((route, index) => {
        const item = items[route.name];
        if (!item) return null;
        const active = selectedTabKey(committedKey, covered?.key) === route.key || (!covered && state.routes[state.index]?.name === 'profile' && route.name === 'index');
        const title = t(language, item.label);
        return <AnimatedTab key={route.key} title={title} icon={item.icon} selected={active} layout={layout} palette={palette} activeText={palette.navActiveText} activeIcon={palette.navActiveIcon} inactiveText={palette.muted}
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
