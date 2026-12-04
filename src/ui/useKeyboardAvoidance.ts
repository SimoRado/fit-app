import { useEffect, useRef, useState, type ComponentRef, type RefObject } from 'react';
import { Animated, Easing, Keyboard, Platform, TextInput, type KeyboardEvent, type ScrollView, type View } from 'react-native';
import { keyboardOverlap, revealScrollDelta } from '../core/keyboardLayout';

type Measured = { x: number; y: number; width: number; height: number };
type ScrollRef = ComponentRef<typeof ScrollView>;
type ViewRef = ComponentRef<typeof View>;
type Measurable = { measureInWindow: (callback: (x: number, y: number, width: number, height: number) => void) => void };

function measure(node: Measurable | null | undefined): Promise<Measured | null> {
  return new Promise(resolve => {
    if (!node?.measureInWindow) { resolve(null); return; }
    try { node.measureInWindow((x, y, width, height) => resolve({ x, y, width, height })); } catch { resolve(null); }
  });
}

/** iOS keyboard animation curve, so the docked footer travels with the keyboard. */
const keyboardEasing = Easing.bezier(0.17, 0.59, 0.4, 0.77);

/**
 * Conditional keyboard avoidance for a full-screen page with a scroll view and an optional docked footer.
 *
 * Replaces `KeyboardAvoidingView` + `automaticallyAdjustKeyboardInsets`, which together avoided the
 * keyboard twice on iOS (the page shrank *and* gained a keyboard-sized inset) and pushed the whole
 * screen up even when the focused field was already visible. Here:
 * - the page itself is never resized or moved;
 * - `inset` adds scrollable room equal to the area the keyboard really covers (0 if the window resized);
 * - the docked footer is translated (native driver) to sit on top of the keyboard;
 * - the scroll view moves only when the focused input would be hidden, and only by the minimum distance.
 *
 * `isActive` lets background screens (preloaded tabs, screens under a pushed form) ignore the event.
 */
export function useKeyboardAvoidance({ containerRef, scrollRef, footerHeight, isActive }: {
  containerRef: RefObject<ViewRef | null>;
  scrollRef: RefObject<ScrollRef | null>;
  footerHeight: RefObject<number>;
  isActive: () => boolean;
}) {
  const [state, setState] = useState({ inset: 0, keyboardTop: Infinity, request: 0 });
  const [footerShift] = useState(() => new Animated.Value(0));
  const activeRef = useRef(isActive);
  useEffect(() => { activeRef.current = isActive; });

  useEffect(() => {
    const ios = Platform.OS === 'ios';
    const slide = (toValue: number, duration: number | undefined) => {
      Animated.timing(footerShift, { toValue, duration: Math.max(0, duration ?? 220) || 220, easing: ios ? keyboardEasing : Easing.out(Easing.cubic), useNativeDriver: true }).start();
    };
    const onShow = (event: KeyboardEvent) => {
      if (!activeRef.current()) return;
      const keyboardTop = event.endCoordinates.screenY;
      void measure(containerRef.current).then(frame => {
        if (!frame) return;
        const inset = keyboardOverlap(frame.y + frame.height, keyboardTop);
        slide(-inset, event.duration);
        setState(current => ({ inset, keyboardTop, request: current.request + 1 }));
      });
    };
    const onHide = (event: KeyboardEvent) => {
      slide(0, event?.duration);
      setState(current => current.inset === 0 && current.keyboardTop === Infinity ? current : { inset: 0, keyboardTop: Infinity, request: current.request });
    };
    const subscriptions = [
      Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', onShow),
      Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', onHide),
    ];
    return () => subscriptions.forEach(subscription => subscription.remove());
  }, [containerRef, footerShift]);

  // After the extra room is committed, reveal the focused input only if it would otherwise be hidden.
  useEffect(() => {
    if (state.request === 0 || !Number.isFinite(state.keyboardTop)) return;
    let live = true;
    const scroll = scrollRef.current;
    const input = TextInput.State.currentlyFocusedInput() as unknown as Measurable | null;
    if (!scroll || !input) return;
    void Promise.all([measure(containerRef.current), measure(scroll as unknown as Measurable), measure(scroll.getInnerViewRef?.() as unknown as Measurable), measure(input)]).then(([page, viewport, content, field]) => {
      if (!live || !page || !viewport || !content || !field || field.height === 0) return;
      // Only inputs inside this page's scroll content are handled here (sheets and modals manage their own).
      if (field.y < content.y - 1 || field.y > content.y + content.height + 1) return;
      const visibleBottom = Math.min(page.y + page.height, state.keyboardTop) - (footerHeight.current ?? 0);
      const delta = revealScrollDelta({ inputTop: field.y, inputBottom: field.y + field.height, visibleTop: viewport.y, visibleBottom });
      if (delta <= 0) return;
      const offset = Math.max(0, viewport.y - content.y);
      scroll.scrollTo({ y: offset + delta, animated: true });
    });
    return () => { live = false; };
  }, [state.request, state.keyboardTop, scrollRef, containerRef, footerHeight]);

  return { inset: state.inset, footerShift };
}
