import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { dayKey } from '../core/date';
import { deckPreferenceKey, parseDeck } from '../core/motivationDeck';
import { getLocalAccount, repo } from '../data/db';
import { foodEntries, nutritionTarget } from '../data/nutrition';
import type { Appearance, Style } from '../ui/theme';
import type { Language } from '../core/types';
import { buildWidgetSnapshots, nextLocalMidnight, staleForTomorrow, validateSnapshots } from './model';
import { WidgetTimelineController, type TimelineWidgets } from './publishGate';

let native: TimelineWidgets | null | undefined;

/** Same clock rule as the Habits screen (`WheelTimePicker.deviceUses12h`), kept local so this module stays light. */
function deviceUses12h() {
  try { return new Intl.DateTimeFormat(undefined, { hour: 'numeric' }).resolvedOptions().hour12 !== false; } catch { return true; }
}

/** Native imports stay behind this boundary for Android, web, Expo Go and older dev clients. */
export function nativeWidgets(): TimelineWidgets | null {
  if (Platform.OS !== 'ios' || Constants.appOwnership === 'expo') return null;
  if (native !== undefined) return native;
  try {
    // Metro must not evaluate native widget modules on Android, web, Expo Go or old dev clients.
    native = {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      nutrition: require('./NutritionWidget').default,
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      habits: require('./HabitsWidget').default,
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      workout: require('./WorkoutWidget').default,
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      motivation: require('./MotivationWidget').default,
    } as TimelineWidgets;
  } catch { native = null; }
  return native;
}

type AccountContext = { userId: string; profileId: string; language: Language; style: Style; appearance: Appearance; isPremium: boolean };
const controller = new WidgetTimelineController();
let pendingTimer: ReturnType<typeof setTimeout> | null = null;
let pendingContext: AccountContext | null = null;
/** Call before selecting another account or signing out. Invalidates every in-flight read. */
export function invalidateWidgetAccount(expectedUser?: string) {
  if (expectedUser && controller.gate.activeUser !== expectedUser) return Promise.resolve();
  pendingContext = null;
  if (pendingTimer) clearTimeout(pendingTimer);
  pendingTimer = null;
  return controller.invalidate(expectedUser, nativeWidgets()).catch(() => undefined);
}

export function activateWidgetAccount(userId: string) {
  if (controller.gate.activeUser === userId) return;
  pendingContext = null;
  if (pendingTimer) clearTimeout(pendingTimer);
  pendingTimer = null;
  controller.activate(userId, nativeWidgets());
}

export function scheduleWidgetPublish(context: AccountContext) {
  if (!controller.gate.accepts(context.userId, getLocalAccount(), controller.gate.epoch)) return;
  pendingContext = context;
  if (pendingTimer) clearTimeout(pendingTimer);
  pendingTimer = setTimeout(() => {
    pendingTimer = null;
    const next = pendingContext;
    pendingContext = null;
    if (next) void publishNow(next).catch(() => undefined);
  }, 220);
}

export async function publishNow(context: AccountContext) {
  const widgets = nativeWidgets();
  if (!widgets || !controller.gate.accepts(context.userId, getLocalAccount(), controller.gate.epoch)) return;
  const expectedEpoch = controller.gate.epoch;
  const today = dayKey();
  const [profile, habits, completions, progress, foods, target, workouts, openWorkout, routines, routineLinks, exercises, preferences, restDays] = await Promise.all([
    repo.profile(), repo.habits(), repo.completions(), repo.habitProgress(), foodEntries(today, today), nutritionTarget(today),
    repo.trainingWorkouts(), repo.openWorkoutSession(context.profileId), repo.routines(), repo.routineExercises(), repo.routineExerciseList(), repo.preferences(), repo.restDays(),
  ]);
  if (!controller.gate.accepts(context.userId, getLocalAccount(), expectedEpoch) || profile?.id !== context.profileId || dayKey() !== today) return;
  const pref = new Map(preferences.map(row => [row.key, row.value]));
  const current = buildWidgetSnapshots({
    day: today, language: context.language, style: context.style, appearance: context.appearance,
    showData: pref.get('widgets:show-data') !== 'false', showNames: pref.get('widgets:show-names') === 'true',
    ownerId: context.profileId, isPremium: context.isPremium, hour12: deviceUses12h(),
    habits, completions, progress, foods, nutritionTarget: target, workouts, openWorkout, routines, routineLinks, exercises, preferences, restDays: restDays.map(row => row.day), deck: parseDeck(pref.get(deckPreferenceKey)),
  });
  if (!validateSnapshots(current)) return;
  const tomorrow = staleForTomorrow(current, context.language, context.appearance);
  const midnight = nextLocalMidnight();
  if (dayKey() !== today) return;
  await controller.publish(context.userId, getLocalAccount, dayKey, expectedEpoch, today, current, tomorrow, midnight, widgets);
}

export function widgetAccountStatus() { return { activeUser: controller.gate.activeUser, epoch: controller.gate.epoch }; }
