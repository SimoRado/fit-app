/**
 * Per-screen native-stack options that must stay identical in every navigator that declares the route.
 *
 * Motivation: the card deck owns horizontal swipes (right = previous card, left = next card). iOS's
 * interactive pop gesture (edge swipe, and full-screen swipe where enabled) would otherwise claim a
 * left-to-right drag and leave the screen. Back navigation stays available through the screen's own
 * back button (and the Android system back action, which is not a swipe on the card).
 */
export const motivationScreenOptions = { gestureEnabled: false, fullScreenGestureEnabled: false } as const;
