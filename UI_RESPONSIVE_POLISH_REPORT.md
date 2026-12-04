# Cubyfit — iOS & Android responsive UI polish report

Date: 2026-12-04 · Branch: `working` · Nothing committed, pushed, deployed or rebuilt.

## Before → after at a glance

| # | Area | Before | After |
|---|------|--------|-------|
| 1 | Age onboarding keyboard | The whole page jumped up whenever the keyboard opened | The page stays still. It scrolls the minimum distance, and only when the focused field would be hidden. The footer rides on top of the keyboard. |
| 2 | Motivation deck | A left-to-right swipe could trigger iOS back and leave the screen | Swipe-back is disabled on this screen only. Cards still swipe both ways, and the back button works. |
| 3 | Google / Apple buttons | Different heights (54 / 56), different radii, Apple title much larger | Both buttons share one height (50), a capsule radius and full width. Apple stays the native, compliant button (limitation documented below). |
| 4 | Bottom tab bar | Fixed 12 pt inset, fixed 54 pt height, active pill fixed at 2.7× | Geometry comes from the window width and the labels. The bar is slightly wider and taller on bigger phones, the active pill is sized to its label, and touch targets are ≥ 44 pt. |
| 5 | Progress "100%" | The last "0" was clipped | The full numeral renders at the same 78 pt display size. A status-bar scrim fades in when the page is scrolled. |
| 6 | Rest timer | Sat at the end of the scroll content | Docked directly above **+ Exercise / Complete** and visible at every scroll position. It animates in and out and dismisses itself after "Rest over". |
| 7 | Finish Workout sheet | Four large stacked pill buttons | Structured action rows from the Habit sheet with primary, secondary, destructive and neutral styles. The same four actions are kept. |

**Can everything be tested with the existing iOS development client?** Yes. Every change is JavaScript/TypeScript and uses only modules already in the build (React Native core, Reanimated, expo-router, expo-apple-authentication). There are no new dependencies, no native or config-plugin changes and no `app.json` edits. Reload Metro on the installed dev client. No EAS build is needed.

---

## 1. Age onboarding — conditional keyboard avoidance

- **Problem:** Opening the keyboard on step 1 (name and date of birth) pushed the entire page upward, even when the field was already visible.
- **Root cause:** The shared `Page` (`src/ui/components.tsx`) avoided the keyboard twice. It wrapped everything in `KeyboardAvoidingView behavior="padding"`, which shrinks the page by the keyboard height and lifts the docked footer. Its `ScrollView` also had `automaticallyAdjustKeyboardInsets`, which adds a keyboard-sized inset that is computed before the shrink. On Android (edge-to-edge in SDK 58, where the window no longer resizes) `behavior="height"` shrank the page in the same way.
- **Files:** `src/ui/components.tsx`, new `src/ui/useKeyboardAvoidance.ts`, new `src/core/keyboardLayout.ts`.
- **Implementation:**
  - The page container is now a plain `View`, so it is never resized or moved.
  - `useKeyboardAvoidance` listens to `keyboardWillShow/Hide` on iOS and `keyboardDidShow/Hide` on Android. It measures the page container in window coordinates and computes the area the keyboard **actually** covers (`keyboardOverlap`). The result is 0 if the window already resized.
  - The scroll content gets a spacer of exactly that height, so every remaining field and action stays reachable. Adding the spacer does not change the scroll offset, so nothing moves.
  - The docked footer is translated up by the same amount on the native driver, with iOS keyboard timing and curve.
  - After that commit, the focused input (`TextInput.State.currentlyFocusedInput()`) is measured. `revealScrollDelta` returns **0 when it is already visible** above the keyboard and footer. Otherwise it returns the minimum scroll distance and never pushes the field's top edge off screen. Only then is `scrollTo` called.
  - With the keyboard open, the footer drops its home-indicator padding, because that area sits under the keyboard.
  - Background screens (preloaded tabs, a screen under a pushed form) ignore keyboard events through `navigation.isFocused()`. This costs no re-render.
  - Age validation, the date format, the onboarding flow and the 18+ rule are untouched.
- **Responsive / platforms:** Works with any keyboard height (QuickType bar, number pad, Arabic keyboard) and any screen size, because everything is measured. On Android it works both with and without window resizing.
- **Note:** The fix lives in the shared `Page`, so every `Page` screen with inputs (habit, weight and workout forms) gets the same conditional behavior. Bottom sheets keep their own `KeyboardAvoidingView`.

## 2. Motivation — no accidental swipe-back

- **Root cause:** The native-stack iOS interactive pop gesture was enabled on `motivation`. A left-to-right drag that started near the edge was claimed by the navigator before the deck's `PanResponder`.
- **Files:** new `src/ui/screenOptions.ts` (`motivationScreenOptions = { gestureEnabled: false, fullScreenGestureEnabled: false }`) and `src/app/_layout.tsx` (applied to the `motivation` screen in both stacks; nothing else changed there).
- **Behavior:** Only this screen loses swipe-back. Card swipes, physics, daily selection and Free/Pro limits are unchanged. The top-left back button still calls `router.back()`. Android's system back is unaffected. Every other screen keeps swipe-back.

## 3. Google and Apple button harmony

- **Root cause:** The Google button is a custom pill (54 pt, 15.5 pt Cubyfit bold). The Apple button is Apple's native `ASAuthorizationAppleIDButton` at 56 pt with radius 28. Apple draws its own localized title in the system font at **43% of the button height** (about 24 pt at 56 pt high).
- **Apple guidelines checked (HIG, Sign in with Apple):**
  - The system button's title font cannot be changed.
  - Custom Apple buttons are allowed, but they must keep the 43% title-to-height proportion, use **Apple's official logo artwork**, use black or white only, and are reviewed by App Review.
  - The Apple button must be "no smaller than other sign-in buttons."
  - `expo-apple-authentication` forbids `backgroundColor` and `borderRadius` in `style`. Use `buttonStyle` and `cornerRadius` instead.
- **Decision:** Keep the native button. Cubyfit's font cannot be used on it in a compliant way, and the app does not ship Apple's logo asset. Both buttons now share `socialButtonMetrics` (`src/ui/SocialAuth.tsx`): 50 pt height, 25 pt capsule radius, full width, 20 pt icons, 10 pt icon gap and a 16 pt Google label.
  - Lowering the shared height from 54/56 to 50 shrinks Apple's title to about 21.5 pt. That is as close to Google's label as the rules allow while staying above Apple's 44 pt recommendation and a comfortable touch target.
  - The Android/browser Apple fallback (`SocialButton`) uses the same metrics.
- **Remaining limitation:** Apple's title is still larger and uses SF Pro rather than Cubyfit's font. This is required by Apple, not a bug.
- **Unchanged:** All auth flows, `start('google' | 'apple')`, Clerk session activation and OAuth configuration. The change applies to both login and sign-up, which share `SocialAuth`.

## 4. Responsive bottom navigation bar

- **Root cause:** The values were fixed (`left/right: 12`, `height: 54`, active pill `width × 2.7`). On wider phones the four inactive icons crowded together while the active pill took far more width than its label needed.
- **Files:** new `src/core/tabBarLayout.ts` and `src/app/(tabs)/_layout.tsx`.
- **Implementation:** `tabBarLayout(windowWidth, labels)` returns centred geometry:
  - Margins are 2.5% of the width, clamped to 8–16 pt.
  - Height is 14.2% of the width, clamped to 54–60 pt, with a capsule radius of height ÷ 2.
  - The maximum width is 560 pt (tablets).
  - The active pill width fits the **longest label in the current language**. All tabs share it, so widths always add up exactly during the selection animation. It has a floor so it always reads as a pill.
  - Inactive tabs never go below 44 pt. On very narrow screens the label truncates instead.
  - The 1 pt border is included in the maths.
  - The bottom safe area, z-order, immediate selection feedback, pending-tab logic and animations are unchanged.

| Width (pt) | Side margin | Height | EN active / inactive | FR active / inactive |
|---|---|---|---|---|
| 320 | 8 | 54 | 100 / 44 | 100 / 44 (label truncates) |
| 375 | 9 | 54 | 122 / 51.8 | 152 / 44.3 |
| 390 | 10 | 55 | 122 / 55.0 | 152 / 47.5 |
| 414 | 10 | 59 | 123 / 60.8 | 153 / 53.3 |
| 430 | 11 | 60 | 123 / 64.3 | 153 / 56.8 |
| 440 | 11 | 60 | 123 / 66.8 | 153 / 59.3 |

Previously at 390 pt: a 12 pt margin, inactive tabs at 50.7 and the active pill at 137. Tab-page content already has 96 pt of bottom clearance, which stays above the tallest bar (60 + 12 offset).

**Broader responsiveness review:** Shared components already use flexible widths and `maxWidth: 620` content with fixed paddings, which is appropriate. No other changes were justified, and nothing else was rescaled.

## 5. Progress — clipped percentage

- **Root cause:** The 78 pt display numeral uses `letterSpacing: -4.6`. iOS applies tracking **after the final glyph** as well, so the measured text box ended about 4.6 pt before the last digit's ink. The text layer then cut off the right edge of the final "0". Any value ending in a wide glyph (0%, 50%, 100%) was affected.
- **File:** `src/app/(tabs)/progress.tsx`.
- **Fix:** The number gets `paddingRight: heroInkOverhang` (|tracking| rounded up + 3 = 8 pt) and a matching `marginRight: -8`. The box now contains the ink, and the "%" stays exactly where the design puts it. The number column is `flexShrink: 0`, so the caption wraps instead of squeezing the numeral. `maxFontSizeMultiplier` stops accessibility sizes from overflowing the row. Font size and tracking are unchanged.
- **Status-bar safe area:** `Page` now has a plain-colour scrim over the status bar. It is invisible at rest and fades to 94% `colors.bg` within the first `insets.top` pt of scrolling (native-driver `Animated.event`, no per-frame JS). Scrolled content no longer collides with the clock, and the resting design is unchanged.

## 6. Persistent rest timer

- **Root cause:** `RestTimer` was rendered as the last child of the scrollable exercise content.
- **Files:** `src/ui/components.tsx` (new `footerAccessory` slot), `src/app/workout-form.tsx` and `src/core/restTimer.ts` (`REST_OVER_HOLD_MS`).
- **Implementation:**
  - `Page` renders `footerAccessory` inside the docked footer, directly above the footer buttons. The scroll content's bottom padding follows the footer's **measured** height (`footerSpace + 20`), so the last set is never hidden. The padding change does not move the current scroll offset.
  - The workout screen passes the existing `RestTimer` there. `restEndsAt` remains the **single source of truth**: same start on set check, same −15/+15 (`adjustRestEndsAt`), same Skip, same saved default, same absolute end-time countdown (correct after backgrounding). Checking another set restarts it exactly as before.
  - **Animation:** Reanimated `FadeInDown` (240 ms) on appear and `FadeOutDown` (200 ms) on dismiss. Both are disabled with Reduce Motion. The slot's wrapper stays mounted, so the exit animation actually plays.
  - **At zero:** "Rest over" and OK are still shown, then the timer dismisses itself after 4 s (`REST_OVER_HOLD_MS`), as requested. There was no sound or vibration before, and none was added.
  - With the keyboard open, the footer (timer included) sits on the keyboard, and the reveal logic subtracts the footer's real height.
  - Bottom sheets are modals and still cover the footer correctly.
- **Unchanged:** Leaving and resuming a workout behaves as before. `restEndsAt` is screen state and was never persisted.

## 7. Finish Workout sheet redesign

- **Files:** `src/ui/voltKit.tsx` (the Habit sheet's `ActionItem` moved here as a shared export), `src/app/(tabs)/habits.tsx` (now imports it, with identical rendering) and `src/app/workout-form.tsx`.
- **Structure:** The existing `BottomSheet` keeps its rounded top, drag handle, title, close button, safe-area handling, internal scrolling and open/dismiss motion. Inside it:
  - the existing `StatTrio`;
  - a quiet "Active time" row with a clock icon;
  - an ⓘ line explaining that unchecked sets don't count;
  - the action rows.

| Action | Row | Handler (unchanged) |
|---|---|---|
| Finish workout | `checkmark-done`; **primary**: whole row in the theme primary (`g1`) with `plInk` text and a glow | `finishLiveWorkout(close)` / `saveManual()` |
| Save and Exit | `exit-outline` blue tile, "Keep this session to resume later" | `close(() => saveAndExit())` |
| Discard workout | `trash-outline` on a `danger` tile, label in `danger` | `close(discardWorkout)`, which still asks "Discard workout?" before discarding |
| Keep training | `play`, neutral | `close()` |

- **Theming:** All colours come from the active palette (Volt and Lotus, light and dark). Dark Lotus gets dark rows, not the Android screenshot's light background. Rows are at least 60 pt tall. Manual (non-live) logging still shows only "Save workout" and "Keep training".
- **Unchanged:** Workout calculations, persistence and history.

---

## Automated validation

| Check | Result |
|---|---|
| App TypeScript (`tsc --noEmit`) | ✅ clean |
| Convex TypeScript (`tsc --noEmit -p convex`) | ✅ clean |
| ESLint (`expo lint`) | ✅ 0 errors, 0 warnings |
| Full Vitest suite | ✅ **794 passed, 1 skipped** (85 files). The previous baseline was 756 + 1 skipped; the existing widget tests plus 38 new tests account for the difference. |
| New regression tests | `tests/ui-responsive-polish.test.ts`, 38 tests: keyboard geometry, Page wiring, Motivation options, social metrics and Apple compliance, tab bar at 320/375/390/414/430/440 pt × EN/FR/AR, hero overhang, scrim, docked timer, and finish-sheet actions and hierarchy |
| Updated test | `tests/ui-polish-release.test.ts`: the pill radius is now `layout.radius` instead of the literal `28` |
| iOS JS bundle (`expo export --platform ios`) | ✅ bundled (3,164 modules), exported to a scratch directory |
| Android JS bundle (`expo export --platform android`) | ✅ bundled (3,235 modules), exported to a scratch directory |
| `git diff --check` | ✅ clean |

## Still needs physical-device verification (not claimed as fixed until then)

1. **Onboarding step 1 on iPhone:** focus Day → Month → Year. The page must not move while the fields are visible, and the footer must sit on the keyboard. Repeat on step 2 (decimal pad) and on Android.
2. **Motivation:** edge swipe from the left on the first, a middle and the last card. The deck must change card and never pop. The back button must work.
3. **Auth screen:** check the visual balance of Google and Apple in light and dark, login and sign-up, EN/FR/AR (the Apple title localizes itself).
4. **Tab bar:** on the iPhone and an Android phone, check all five tabs and the FR/AR labels.
5. **Progress:** 0/9/25/50/99/100% in Volt and Lotus. Scroll and confirm the status-bar scrim.
6. **Workout:** check sets in the first, middle and last exercise; check a second set during rest; use −15/+15, Skip and auto-dismiss; scroll while resting; edit kg/reps with the timer visible; background and return; Save and Exit, then resume.
7. **Finish sheet:** all four actions on a compact phone and a large phone. Discard must still confirm.
