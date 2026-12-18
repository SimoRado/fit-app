import React, { createContext, useContext, useEffect, useRef, useState, type ComponentRef, type RefObject } from 'react';
import { Animated, Easing, Keyboard, LayoutAnimation, Modal, PanResponder, Platform, ScrollView, TextInput, useWindowDimensions, View, type KeyboardEvent } from 'react-native';
import { TapPressable as Pressable } from './MotionPressable';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../state/app';
import { localize } from '../core/i18n';
import { sheetDragOffset, sheetShouldClaim, sheetShouldDismiss } from '../core/sheetGesture';
import { MOTION } from '../core/pressMotion';
import { Text } from './LocalizedText';
import { useReducedMotion } from './motion';
import { colors, fonts } from './theme';
import { sheetMaximumHeight } from '../core/deviceLayout';
import { keyboardOverlap, revealScrollDelta } from '../core/keyboardLayout';
import { sheetHeights } from '../core/sheetKeyboard';

type ScrollRef = ComponentRef<typeof ScrollView>;
type Measurable = { measureInWindow: (callback: (x: number, y: number, width: number, height: number) => void) => void };
type Frame = { y: number; height: number };
function measure(node: unknown): Promise<Frame | null> {
  return new Promise(resolve => {
    const target = node as Measurable | null | undefined;
    if (!target?.measureInWindow) { resolve(null); return; }
    try { target.measureInWindow((_x, y, _w, height) => resolve({ y, height })); } catch { resolve(null); }
  });
}

/** Bumped after the sheet has settled above a newly shown (or resized) keyboard. */
const SheetKeyboardContext = createContext(0);

/**
 * Inside a sheet: once the sheet has settled above the keyboard, scroll `scrollRef` by the minimum
 * distance that shows the focused input (nothing moves when it is already visible).
 * The fixed-layout children own their scroll view, so they call this; the scroll layout does it itself.
 */
export function useSheetInputReveal(scrollRef: RefObject<ScrollRef | null>) {
  const request = useContext(SheetKeyboardContext);
  useEffect(() => {
    if (!request) return;
    let live = true;
    const scroll = scrollRef.current;
    const input = TextInput.State.currentlyFocusedInput();
    if (!scroll || !input) return;
    void Promise.all([measure(scroll), measure(scroll.getInnerViewRef?.()), measure(input)]).then(([viewport, content, field]) => {
      if (!live || !viewport || !content || !field || field.height === 0) return;
      // Only inputs inside this scroll view's content.
      if (field.y < content.y - 1 || field.y > content.y + content.height + 1) return;
      const delta = revealScrollDelta({ inputTop: field.y, inputBottom: field.y + field.height, visibleTop: viewport.y, visibleBottom: viewport.y + viewport.height });
      if (delta > 0) scroll.scrollTo({ y: Math.max(0, viewport.y - content.y) + delta, animated: true });
    });
    return () => { live = false; };
  }, [request, scrollRef]);
}

type CloseSheet = (after?: () => void) => void;

/**
 * Shared bottom sheet. In both layouts the drag handle, title and close button
 * sit in a fixed header outside any scroll view, so they stay visible at every
 * scroll position; dragging that header (handle, title row) down dismisses the
 * sheet. The drag follows the finger, closes past a distance or on a downward
 * flick (`core/sheetGesture`), and springs back otherwise. It runs the very same
 * `close()` as the X button, so any dismissal guard a screen puts in `onClose`
 * applies to both.
 *
 * `layout="scroll"` (default): the content below the header scrolls.
 * `layout="fixed"`: the child owns the remaining height and provides its own
 * scroll area and footer.
 */
export function BottomSheet({ visible, title, onClose, children, layout = 'scroll', fixedHeight = '90%', stableHeight }: { visible: boolean; title: string; onClose: () => void; children: (close: CloseSheet) => React.ReactNode; layout?: 'scroll' | 'fixed'; fixedHeight?: '60%' | '82%' | '90%'; /** Scroll layout at a fixed height, so loading and loaded content never resize the sheet. */ stableHeight?: '88%' }) {
  const { language } = useApp();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const reduced = useReducedMotion();
  // Keyboard: one measured adjustment instead of KeyboardAvoidingView. `frameHeight` is the modal's own
  // height (it shrinks if the OS already resized the window); the overlap is only the part the keyboard
  // still covers, so the inset can never be applied twice.
  const [frameHeight, setFrameHeight] = useState(0);
  const [keyboardTop, setKeyboardTop] = useState(Infinity);
  const [keyboardRequest, setKeyboardRequest] = useState(0);
  const [progress] = useState(() => new Animated.Value(0));
  const [drag] = useState(() => new Animated.Value(0));
  const [closing, setClosing] = useState(false);
  // `mounted` keeps the Modal on screen after `visible` turns false until the slide-down finishes,
  // so screens that close a sheet by flipping their own state still get the exit animation.
  // Once hidden, the Modal is unmounted: nothing invisible is left to block touches.
  const [mounted, setMounted] = useState(visible);
  const lowered = useRef(false); // true while the sheet sits fully off-screen (progress 0)
  const visibleRef = useRef(visible);
  useEffect(() => { visibleRef.current = visible; }, [visible]);
  useEffect(() => {
    if (visible) {
      lowered.current = false;
      setMounted(true);
      drag.setValue(0);
      progress.setValue(reduced ? 1 : 0);
      if (!reduced) Animated.timing(progress, { toValue: 1, duration: MOTION.sheetOpen, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
      return;
    }
    // Already slid down by close(), or reduced motion: unmount now.
    if (reduced || lowered.current) { setMounted(false); setClosing(false); return; }
    // Closed from outside (e.g. after a save): play the same exit, then unmount.
    Animated.timing(progress, { toValue: 0, duration: MOTION.sheetClose, easing: Easing.in(Easing.cubic), useNativeDriver: true }).start(() => { if (!visibleRef.current) { setMounted(false); setClosing(false); } });
  }, [visible, reduced, progress, drag]);
  useEffect(() => {
    if (!mounted) { setKeyboardTop(Infinity); return; }
    const ios = Platform.OS === 'ios';
    let timer: ReturnType<typeof setTimeout> | undefined;
    const animate = (event: KeyboardEvent | undefined) => {
      if (ios && event?.duration) LayoutAnimation.configureNext({ duration: Math.max(10, event.duration), update: { type: LayoutAnimation.Types.keyboard } });
    };
    const onFrame = (event: KeyboardEvent) => {
      animate(event);
      setKeyboardTop(event.endCoordinates.screenY);
      // Reveal the focused input once the sheet has its new height.
      clearTimeout(timer);
      timer = setTimeout(() => setKeyboardRequest(value => value + 1), (ios ? event.duration ?? 250 : 0) + 60);
    };
    const onHide = (event: KeyboardEvent) => { animate(event); clearTimeout(timer); setKeyboardTop(Infinity); };
    const subscriptions = ios
      ? [Keyboard.addListener('keyboardWillShow', onFrame), Keyboard.addListener('keyboardWillChangeFrame', onFrame), Keyboard.addListener('keyboardWillHide', onHide)]
      : [Keyboard.addListener('keyboardDidShow', onFrame), Keyboard.addListener('keyboardDidHide', onHide)];
    return () => { clearTimeout(timer); subscriptions.forEach(subscription => subscription.remove()); };
  }, [mounted]);
  // After close(): if the screen's dismissal guard (e.g. "Discard changes?") kept `visible` true,
  // bring the sheet back up. Runs after commit, so it sees the parent's final `visible`.
  const [closeRequest, setCloseRequest] = useState(0);
  useEffect(() => {
    if (!closeRequest || !visible || !lowered.current) return;
    lowered.current = false; setClosing(false);
    // A drag that was refused by the guard returns to the resting position, not to the finger's offset.
    if (reduced) drag.setValue(0); else Animated.spring(drag, { toValue: 0, useNativeDriver: true, bounciness: 4 }).start();
    if (reduced) progress.setValue(1); else Animated.timing(progress, { toValue: 1, duration: MOTION.sheetOpen, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [closeRequest, visible, reduced, progress, drag]);
  function close(after?: () => void) {
    if (closing) return;
    setClosing(true);
    // Drag, X, backdrop and Android back all close the same way; the keyboard goes with the sheet.
    if (Keyboard.isVisible()) Keyboard.dismiss();
    const finish = () => { lowered.current = true; setCloseRequest(value => value + 1); onClose(); after?.(); };
    if (reduced) { finish(); return; }
    Animated.timing(progress, { toValue: 0, duration: MOTION.sheetClose, easing: Easing.in(Easing.cubic), useNativeDriver: true }).start(({ finished }) => { if (finished) finish(); });
  }
  // Drag-to-dismiss on the fixed header only, so it never competes with the content's scrolling,
  // calendar taps or buttons. Created once; `closeRef` always calls the latest `close`.
  const closeRef = useRef(close);
  useEffect(() => { closeRef.current = close; });
  // The ref is only read inside the gesture callbacks (never during render); one responder must
  // survive re-renders, or a re-render mid-drag would reset its gesture state.
  // eslint-disable-next-line react-hooks/refs
  const [pan] = useState(() => {
    const settle = () => Animated.spring(drag, { toValue: 0, useNativeDriver: true, bounciness: 4 }).start();
    return PanResponder.create({
      // Capture phase: the title text and X button must not swallow a downward drag. A plain tap
      // never moves past the claim distance, so the X button still receives its press.
      onMoveShouldSetPanResponderCapture: (_, g) => sheetShouldClaim(g.dx, g.dy),
      onMoveShouldSetPanResponder: (_, g) => sheetShouldClaim(g.dx, g.dy),
      // Once dragging, keep the gesture (Android would otherwise hand it to a parent mid-drag).
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_, g) => { drag.setValue(sheetDragOffset(g.dy)); },
      onPanResponderRelease: (_, g) => { if (sheetShouldDismiss(g.dy, g.vy)) closeRef.current(); else settle(); },
      onPanResponderTerminate: settle,
    });
  });
  const fixed = layout === 'fixed';
  const container = frameHeight || height;
  const overlap = keyboardOverlap(container, keyboardTop);
  const sizes = sheetHeights({ container, overlap, topInset: insets.top, fixedHeight: fixed ? fixedHeight : stableHeight ?? null, maximum: sheetMaximumHeight });
  const scrollRef = useRef<ScrollRef>(null);
  const light = colors.light;
  // `collapsable={false}`: both views are layout-only, so React Native would flatten them away. A touch
  // beside the thin bar then hit the sheet container — the header's parent — and the drag never started:
  // the handle looked decorative. Keeping them as real views makes the whole zone grab the sheet.
  const header = <View {...pan.panHandlers} collapsable={false} style={{ paddingHorizontal: 20, paddingTop: 0, paddingBottom: fixed ? 6 : 8, gap: 2 }}>
    {/* Handle: the visible bar stays 40×4; its touch area spans the header width and 28 px tall. */}
    <View accessible={false} collapsable={false} style={{ alignSelf: 'stretch', height: 28, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: colors.line3, opacity: 0.55 }}/>
    </View>
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
      <Text accessibilityRole="header" style={{ flex: 1, color: colors.text, fontFamily: fonts.displayHeavy, fontSize: 26, lineHeight: 31, letterSpacing: -0.7 }}>{title}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={localize('Cancel', language)} hitSlop={6} onPress={() => close()}
        style={{ width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 19, backgroundColor: light ? colors.c8 : colors.card2, ...(light ? { boxShadow: '0px 2px 10px rgba(11,20,70,0.10)' } : {}) }}>
        <Ionicons name="close" size={20} color={colors.text}/>
      </Pressable>
    </View>
  </View>;
  if (!mounted && !visible) return null;
  return <Modal visible transparent animationType="none" onRequestClose={() => close()} statusBarTranslucent navigationBarTranslucent={fixed}>
    <View style={{ flex: 1, justifyContent: 'flex-end', paddingBottom: overlap }} onLayout={event => { const next = event.nativeEvent.layout.height; if (Math.abs(next - frameHeight) > 0.5) setFrameHeight(next); }}>
      <Animated.View style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: colors.accentInk, opacity: progress.interpolate({ inputRange: [0, 1], outputRange: [0, .42] }) }}/>
      <Pressable accessibilityRole="button" accessibilityLabel={localize('Cancel', language)} onPress={() => close()} style={{ flex: 1, minHeight: 0 }}/>
      <Animated.View pointerEvents={closing ? 'none' : 'auto'} style={{ ...(sizes.height !== null ? { height: sizes.height } : {}), maxHeight: sizes.maxHeight, width: '100%', maxWidth: 620, alignSelf: 'center', backgroundColor: light ? colors.bg : colors.card, borderTopLeftRadius: 30, borderTopRightRadius: 30, overflow: 'hidden', transform: [{ translateY: Animated.add(progress.interpolate({ inputRange: [0, 1], outputRange: [height, 0] }), drag) }] }}>
        <View style={{ flexShrink: 1, ...(fixed || stableHeight ? { flex: 1 } : {}), direction: language === 'ar' ? 'rtl' : 'ltr' }}>
          {header}
          <SheetKeyboardContext.Provider value={keyboardRequest}>
          {/* `close` is only invoked from presses and gestures, never during render. */}
          {/* eslint-disable-next-line react-hooks/refs */}
          {fixed ? <View style={{ flex: 1 }}>{children(close)}</View>
            : <ScrollReveal scrollRef={scrollRef}><ScrollView ref={scrollRef} style={stableHeight ? { flex: 1 } : { flexShrink: 1 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 4, paddingBottom: Math.max(24, insets.bottom + 12), gap: 12 }}>
              {/* eslint-disable-next-line react-hooks/refs */}
              {children(close)}
            </ScrollView></ScrollReveal>}
          </SheetKeyboardContext.Provider>
        </View>
      </Animated.View>
    </View>
  </Modal>;
}

/** Scroll layout: the sheet's own scroll view reveals the focused input like fixed-layout children do. */
function ScrollReveal({ scrollRef, children }: { scrollRef: RefObject<ScrollRef | null>; children: React.ReactNode }) {
  useSheetInputReveal(scrollRef);
  return <>{children}</>;
}
