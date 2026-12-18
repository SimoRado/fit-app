import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AppState, useWindowDimensions, View } from 'react-native';
import { router, useIsFocused } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Animated from 'react-native-reanimated';
import { Text } from '../../ui/LocalizedText';
import { addDays, dayKey, daysBetween, fromDay } from '../../core/date';
import { clampHomeDay, homeDaySelectable } from '../../core/homeWeek';
import { localize } from '../../core/i18n';
import { habitStreak } from '../../core/logic';
import { Habit, HabitCompletion, HabitProgress, Routine, RoutineExercise, WeightEntry, Workout, type Language } from '../../core/types';
import { repo } from '../../data/db';
import { useApp } from '../../state/app';
import { useScreenRevision } from '../../state/useScreenRevision';
import { useLoadState } from '../../state/useLoadState';
import { Page, message } from '../../ui/components';
import { fonts, spacing, type Palette } from '../../ui/theme';
import { gymOverridesPreferenceKey, gymPlanHistoryPreferenceKey, gymSchedulePreferenceKey, parseGymOverrides, parseGymPlanHistory, parseGymSchedule, type GymDayOverride, type GymDayPlan, type GymPlanEra } from '../../core/gymSchedule';
import { workoutCalendarData } from '../../core/workoutCalendar';
import { dailyProgressPercent } from '../../core/voltGeometry';
import { foodEntries, nutritionTarget, type FoodEntry, type NutritionTarget } from '../../data/nutrition';
import { sumNutrients, type Meal, type Nutrients } from '../../core/nutrition';
import { MotionPressable, TapPressable as Pressable } from '../../ui/MotionPressable';
import { CubyMark } from '../../ui/CubyMark';
import { HeroNumber, MiniBar, RoundedSquareProgress, SectionLink, SquareRings, VCard, VChip, cardShadow, useEntering, usePalette, type VoltIcon } from '../../ui/voltKit';
import { candyStyle } from '../../ui/LotusArt';
import { LoadError, SkeletonBlock, SkeletonCard, SkeletonScreen, SkeletonText } from '../../ui/Skeleton';
import type { OpenWorkout } from '../../data/db';
import { performanceDiagnosticsEnabled } from '../../core/perf';
import { calendarAccess, canSeeDay } from '../../core/calendarAccess';
import { lastOfMonth } from '../../core/habitHistory';
import { overallDay } from '../../core/overallProgress';
import { overallProgressRange, type OverallRange } from '../../data/overallProgress';
import { firstFoodDay } from '../../data/nutrition';
import { useSubscription } from '../../state/subscriptions';
import { CalendarButtons, MonthCalendarSheet, YearCalendarSheet, useCalendarMonth } from '../../ui/ProgressCalendar';
import { dayLabel, type CalendarCell, type MiniCell } from '../../ui/HistoryCalendar';
import { startOfWeek, weekRangeLabel } from '../../core/weekCalendar';
import {
  HOME_WEEK_STARTS_ON, calorieSummary, daysTrackedText, exercisesText, formatCount, goalsMet, goalsMetText, habitItemsFor, habitsState, sessionsDoneText, streakText,
  weekSummary, weightSummary, workoutCardState, type HabitItem, type WeekDaySummary, type WeekSummary, type WorkoutCardState,
} from '../../core/homeSummary';

/** Background tab preloading after Home's first content (see Home). */
const TAB_PRELOAD_ORDER = ['/(tabs)/workouts', '/(tabs)/nutrition', '/(tabs)/habits', '/(tabs)/progress'] as const;
const TAB_PRELOAD_DELAY_MS = 900;
const TAB_PRELOAD_GAP_MS = 700;
/**
 * Vertical rhythm between Home sections: the reference gap (≈12.5 pt) plus ~10%, on the 2 pt grid.
 * Content inside a card keeps its own tighter spacing.
 */
export const HOME_SECTION_GAP = spacing.md + 2;
/** Rows in the "Your habits" preview. */
const HABIT_PREVIEW_LIMIT = 3;

const localeFor = (language: string) => language === 'fr' ? 'fr-FR' : language === 'ar' ? 'ar-u-nu-arab' : 'en-US';
const mealTitle: Record<Meal, string> = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snacks: 'Snacks' };
const mealColor = (p: Readonly<Palette>, meal: Meal) => meal === 'breakfast' ? p.mealBreakfast : meal === 'lunch' ? p.mealLunch : meal === 'dinner' ? p.mealDinner : p.mealSnacks;

export default function Home() {
  const { profile, language, changed } = useApp();
  const focused = useIsFocused();
  // Reloads only while this tab is focused (see useScreenRevision).
  const revision = useScreenRevision();
  const p = usePalette();
  const { width, fontScale } = useWindowDimensions();
  const [habits, setHabits] = useState<Habit[]>([]);
  const [completions, setCompletions] = useState<HabitCompletion[]>([]);
  const [habitProgress, setHabitProgress] = useState<HabitProgress[]>([]);
  const [training, setTraining] = useState<Workout[]>([]);
  const [routines, setRoutines] = useState<Routine[]>([]);
  const [routineLinks, setRoutineLinks] = useState<RoutineExercise[]>([]);
  const [weeklyPlan, setWeeklyPlan] = useState<GymDayPlan[]>([]);
  const [dayOverrides, setDayOverrides] = useState<Map<string, GymDayOverride>>(new Map());
  const [planHistory, setPlanHistory] = useState<GymPlanEra[]>([]);
  const [restDays, setRestDays] = useState<string[]>([]);
  const [weights, setWeights] = useState<WeightEntry[]>([]);
  const [openWorkout, setOpenWorkout] = useState<OpenWorkout | null>(null);
  const [selectedDay, setSelectedDay] = useState(dayKey());
  // Tagged with its day: a read for a previously selected date can never be shown under the current one.
  const [nutrition, setNutrition] = useState<{ day: string; target: NutritionTarget | null; consumed: Nutrients; entries: FoodEntry[] } | null>(null);
  // First-load state: skeletons only until each read has completed once; refreshes keep content.
  const dataLoad = useLoadState('index');
  const nutritionLoad = useLoadState();
  const weekLoad = useLoadState();
  const { attempt: dataAttempt, succeed: dataReady, fail: dataFailed } = dataLoad;
  const { attempt: nutritionAttempt, succeed: nutritionReady, fail: nutritionFailed } = nutritionLoad;
  const { attempt: weekAttempt, succeed: weekReady, fail: weekFailed } = weekLoad;

  // SQLite is the immediate source. Cloud sync only bumps `revision` when it lands, so it never blocks this read.
  useEffect(() => {
    if (!profile?.id) return;
    let active = true;
    Promise.all([repo.habits(), repo.completions(), repo.habitProgress(), repo.trainingWorkouts(), repo.routines(), repo.routineExercises(), repo.openWorkoutSession(profile.id), repo.preferences(), repo.restDays(), repo.weights()])
      .then(([h, c, hp, w, r, re, open, prefs, rd, wt]) => {
        if (!active) return;
        const pref = (key: string) => prefs.find(item => item.key === key)?.value;
        setHabits(h); setCompletions(c); setHabitProgress(hp); setTraining(w); setRoutines(r); setRoutineLinks(re); setOpenWorkout(open); setRestDays(rd.map(row => row.day)); setWeights(wt);
        // The Train screen's planning model: weekly plan, one-date exceptions and the plan history in force for past days.
        setWeeklyPlan(parseGymSchedule(pref(gymSchedulePreferenceKey))); setDayOverrides(parseGymOverrides(pref(gymOverridesPreferenceKey))); setPlanHistory(parseGymPlanHistory(pref(gymPlanHistoryPreferenceKey)));
        dataReady();
      }).catch(error => { if (active && !dataFailed()) message(error); });
    return () => { active = false; };
  }, [revision, profile?.id, dataAttempt, dataReady, dataFailed]);

  useEffect(() => {
    let active = true;
    Promise.all([nutritionTarget(selectedDay), foodEntries(selectedDay, selectedDay)])
      .then(([target, entries]) => { if (active) { setNutrition({ day: selectedDay, target, consumed: sumNutrients(entries), entries }); nutritionReady(); } })
      .catch(error => { if (active && !nutritionFailed()) message(error); });
    return () => { active = false; };
  }, [revision, selectedDay, nutritionAttempt, nutritionReady, nutritionFailed]);

  const [today, setToday] = useState(dayKey);
  const lastDay = useRef(today);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const checkDay = () => {
      const current = dayKey();
      if (current !== lastDay.current) {
        lastDay.current = current;
        setToday(current);
        void repo.reconcileHabitHistory().then(() => changed()).catch(message);
      }
      const now = new Date();
      const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 2).getTime();
      clearTimeout(timer);
      timer = setTimeout(checkDay, Math.max(1000, nextMidnight - now.getTime()));
    };
    checkDay();
    const listener = AppState.addEventListener('change', state => { if (state === 'active') checkDay(); });
    return () => { clearTimeout(timer); listener.remove(); };
  }, [changed]);

  const locale = localeFor(language);
  const subscription = useSubscription();
  const access = useMemo(() => calendarAccess(subscription.isPremium, today), [subscription.isPremium, today]);
  const calendar = useCalendarMonth(access);
  const [monthOpen, setMonthOpen] = useState(false);
  const [yearOpen, setYearOpen] = useState(false);
  const [calendarDay, setCalendarDay] = useState(today);
  const [year, setYear] = useState(Number(today.slice(0, 4)));
  const [firstRecord, setFirstRecord] = useState<{ owner: string; day: string } | null>(null);
  const [monthRange, setMonthRange] = useState<{ owner: string; month: string; revision: number; data: OverallRange } | null>(null);
  const [yearRange, setYearRange] = useState<{ owner: string; year: number; revision: number; data: OverallRange } | null>(null);
  const account = profile?.id ?? '';
  const profileStart = profile?.completed_at && Number.isFinite(new Date(profile.completed_at).getTime()) ? dayKey(new Date(profile.completed_at)) : today;
  const firstDay = firstRecord?.owner === account ? firstRecord.day : profileStart;

  // Week calendar: the same overall-progress rows as the month calendar, for the week of the selected day.
  const weekStart = startOfWeek(selectedDay, HOME_WEEK_STARTS_ON);
  const [weekRange, setWeekRange] = useState<{ owner: string; start: string; data: OverallRange } | null>(null);
  useEffect(() => {
    if (!account) return;
    let active = true;
    const end = addDays(weekStart, 6);
    Promise.all([overallProgressRange(account, weekStart, end), firstFoodDay(), repo.habitHistoryFirstDay()]).then(([data, food, habit]) => {
      if (!active) return;
      const first = [profileStart, food, habit].filter((day): day is string => !!day).sort()[0];
      setFirstRecord({ owner: account, day: first });
      setWeekRange({ owner: account, start: weekStart, data });
      weekReady();
    }).catch(error => { if (active && !weekFailed()) message(error); });
    return () => { active = false; };
  }, [account, weekStart, revision, profileStart, weekAttempt, weekReady, weekFailed]);

  const homeStatus = dataLoad.status === 'error' || nutritionLoad.status === 'error' || weekLoad.status === 'error' ? 'error'
    : dataLoad.status === 'ready' && nutritionLoad.status === 'ready' && weekLoad.status === 'ready' ? 'ready' : 'loading';
  // Prefetch idle destinations after Home has content. Pause the queue as soon as Home loses
  // focus so first-load rendering cannot compete with background route initialization.
  const preloadIndex = useRef(0);
  useEffect(() => {
    if (!focused || homeStatus !== 'ready' || preloadIndex.current >= TAB_PRELOAD_ORDER.length) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const next = (delay: number) => {
      timer = setTimeout(() => {
        const href = TAB_PRELOAD_ORDER[preloadIndex.current++];
        if (!href) return;
        try { router.prefetch(href); if (performanceDiagnosticsEnabled()) console.info(`[perf] preload ${href}`); } catch (error) { if (performanceDiagnosticsEnabled()) console.warn('[perf] preload failed', href, error); }
        if (preloadIndex.current < TAB_PRELOAD_ORDER.length) next(TAB_PRELOAD_GAP_MS);
      }, delay);
    };
    next(TAB_PRELOAD_DELAY_MS);
    return () => { if (timer) clearTimeout(timer); };
  }, [focused, homeStatus]);
  const retryHome = () => { if (dataLoad.status === 'error') dataLoad.retry(); if (nutritionLoad.status === 'error') nutritionLoad.retry(); if (weekLoad.status === 'error') weekLoad.retry(); };

  useEffect(() => {
    if (!monthOpen || !account || !access.canBrowseMonth(calendar.month)) return;
    let active = true;
    setMonthRange(null);
    const [y, m] = calendar.month.split('-').map(Number);
    overallProgressRange(account, `${calendar.month}-01`, lastOfMonth(y, m - 1))
      .then(data => { if (active) setMonthRange({ owner: account, month: calendar.month, revision, data }); })
      .catch(error => { if (active) message(error); });
    return () => { active = false; };
  }, [monthOpen, account, calendar.month, access, revision]);
  useEffect(() => {
    if (!yearOpen || !access.canOpenYear || !account) return;
    let active = true;
    setYearRange(null);
    overallProgressRange(account, `${year}-01-01`, `${year}-12-31`)
      .then(data => { if (active) setYearRange({ owner: account, year, revision, data }); })
      .catch(error => { if (active) message(error); });
    return () => { active = false; };
  }, [yearOpen, access.canOpenYear, account, year, revision]);
  const monthData = access.canBrowseMonth(calendar.month) && monthRange?.owner === account && monthRange.month === calendar.month && monthRange.revision === revision ? monthRange.data : null;
  const yearData = access.canOpenYear && yearRange?.owner === account && yearRange.year === year && yearRange.revision === revision ? yearRange.data : null;
  const monthDay = (day: string) => monthData ? overallDay(day, today, firstDay, monthData) : null;
  const cellFor = useMemo(() => monthData ? (day: string): CalendarCell => {
    const value = overallDay(day, today, firstDay, monthData);
    const date = dayLabel(day, locale);
    return value ? { shade: value.shade, label: `${date}, ${new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(value.percent)}% ${localize('overall progress', language)}` }
      : { shade: null, tone: day > today ? 'future' : 'empty', disabled: day > today, label: `${date}, ${localize(day > today ? 'upcoming' : 'no record', language)}` };
  } : null, [monthData, today, firstDay, locale, language]);
  const miniFor = useMemo(() => yearData ? (day: string): MiniCell => ({ shade: overallDay(day, today, firstDay, yearData)?.shade ?? null }) : null,
    [yearData, today, firstDay]);
  const yearSummaries = useMemo(() => {
    const summaries = new Map<string, string>();
    if (!yearData) return summaries;
    for (let month = 1; month <= 12; month++) {
      const key = `${year}-${String(month).padStart(2, '0')}`;
      let sum = 0, count = 0;
      for (const day of daysBetween(`${key}-01`, lastOfMonth(year, month - 1))) {
        const value = overallDay(day, today, firstDay, yearData);
        if (value) { sum += value.percent; count++; }
      }
      summaries.set(key, count ? `${new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(sum / count)}% ${localize('average', language)}` : localize('no record', language));
    }
    return summaries;
  }, [yearData, year, today, firstDay, locale, language]);
  const openMonth = () => { calendar.focus(selectedDay); setCalendarDay(selectedDay); setMonthOpen(true); };
  const openYear = () => { setYear(Number(today.slice(0, 4))); setYearOpen(true); };
  // Keep the dashboard selection inside its existing 30-day data window after midnight.
  useEffect(() => {
    const clamped = clampHomeDay(selectedDay, today);
    if (clamped !== selectedDay) setSelectedDay(clamped);
  }, [selectedDay, today]);
  const firstName = profile?.name?.trim().split(/\s+/)[0] || 'friend';
  const initials = profile?.name?.trim().slice(0, 1).toLocaleUpperCase() || 'C';

  // ---- Summaries (memoised: recomputed only when their rows change, never on unrelated renders) ----
  const week = useMemo(() => weekSummary(weekStart, today, firstDay, weekRange?.owner === account && weekRange.start === weekStart ? weekRange.data : null, day => canSeeDay(access, day)),
    [weekStart, today, firstDay, weekRange, account, access]);
  const habitItems = useMemo(() => habitItemsFor(habits, completions, habitProgress, selectedDay), [habits, completions, habitProgress, selectedDay]);
  const activeHabitCount = useMemo(() => habits.filter(habit => !habit.archived).length, [habits]);
  const habitsDone = habitItems.filter(item => item.complete).length;
  // Existing streak rule: the best current streak among active fixed-schedule habits (quota habits excluded).
  const streak = useMemo(() => Math.max(0, ...habits.filter(habit => !habit.archived && habit.frequency !== 'quota').map(habit => habitStreak(habit, completions, today).current)), [habits, completions, today]);
  const selectedWorkout = training.find(workout => workout.day === selectedDay);
  // Only the selected day's nutrition is ever shown. Right after a date change (one local read)
  // the calorie values wait for that day instead of showing the previous day's numbers.
  const dayNutrition = nutrition?.day === selectedDay ? nutrition : null;
  const caloriesOn = !!(dayNutrition ?? nutrition)?.target?.kcal;
  const calories = useMemo(() => dayNutrition ? calorieSummary(dayNutrition.entries, dayNutrition.target?.kcal ?? null) : null, [dayNutrition]);

  // Daily progress tracks only active release features: calories, habits and workout (unchanged calculation).
  const firstRing = caloriesOn && dayNutrition?.target?.kcal ? dayNutrition.consumed.kcal / dayNutrition.target.kcal : null;
  const habitRing = habitItems.length ? habitsDone / habitItems.length : null;
  const workoutRing = selectedWorkout ? 1 : routines.length ? 0 : null;
  const ringValues = [firstRing ?? 0, habitRing ?? 0, workoutRing ?? 0];
  const percent = dailyProgressPercent([firstRing, habitRing, workoutRing]);
  const goals = goalsMet([firstRing, habitRing, workoutRing]);

  // Workout card: the Train calendar's own status rules, from the same rows.
  const routineIds = useMemo(() => new Set(routines.map(item => item.id)), [routines]);
  const trainingData = useMemo(() => workoutCalendarData(training, restDays, weeklyPlan, routineIds, dayOverrides, planHistory), [training, restDays, weeklyPlan, routineIds, dayOverrides, planHistory]);
  const workoutState = useMemo(() => workoutCardState(selectedDay, today, trainingData, training, openWorkout), [selectedDay, today, trainingData, training, openWorkout]);
  const weight = useMemo(() => weightSummary(weights, profile?.start_weight), [weights, profile?.start_weight]);

  const advanceHabit = async (habit: Habit, current: HabitProgress | undefined) => {
    try {
      if (habit.habit_type === 'quantity') {
        const amount = current?.amount ?? 0;
        await repo.setHabitAmount(habit.id, selectedDay, Math.round((amount + (habit.increment ?? 1)) * 10000) / 10000);
      }
      else await repo.setHabitCompletion(habit.id, selectedDay, true);
      changed();
    } catch (error) { message(error); }
  };
  const cardEntering = useEntering(0);
  const stackDuo = width < 340 || fontScale > 1.3;
  const forward: VoltIcon = language === 'ar' ? 'chevron-back' : 'chevron-forward';

  return <Page title="">
    {/* .top8 — logo, greeting, date and utility actions */}
    <View style={{ minHeight: 50, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <View style={{ width: 40, height: 40, borderRadius: 12, overflow: 'hidden' }}>
        <CubyMark size={40} variant="brand"/>
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} accessibilityRole="header" style={{ color: p.text, fontFamily: fonts.displayHeavy, fontSize: 19, letterSpacing: -0.4 }}>Hi {firstName}</Text>
        <Text numberOfLines={1} style={{ color: p.muted, fontFamily: fonts.medium, fontSize: 12.5 }}>{new Intl.DateTimeFormat(locale, { weekday: 'long', month: 'short', day: 'numeric' }).format(fromDay(selectedDay))}</Text>
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}><CalendarButtons onYear={openYear} onMonth={openMonth} yearLocked={!access.canOpenYear}/></View>
      <Pressable accessibilityRole="button" accessibilityLabel="Profile" hitSlop={8} onPress={() => router.navigate('/profile')} style={{ width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', backgroundColor: p.light ? p.soft1 : p.c8, borderWidth: 1.5, borderColor: p.borderStrong }}>
        <Text style={{ color: p.accent, fontFamily: fonts.displayHeavy, fontSize: 15 }}>{initials}</Text>
      </Pressable>
    </View>

    <View style={{ gap: HOME_SECTION_GAP, marginTop: 2 }}>
    {homeStatus === 'error' && <LoadError text="Could not load today's progress." onRetry={retryHome}/>}
    {homeStatus === 'loading' && <HomeSkeleton stackDuo={stackDuo}/>}
    {homeStatus === 'ready' && <>
    {/* This week — overall progress per day and the latest weigh-in */}
    <Animated.View entering={cardEntering}>
      <WeekCard week={week} today={today} selectedDay={selectedDay} locale={locale} language={language} width={width} weight={weight}
        onSelect={day => { if (homeDaySelectable(day, today)) setSelectedDay(day); }}/>
    </Animated.View>

    {/* Daily progress — percent, goals, status, line and the three-track graphic */}
    <VCard>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: 10, rowGap: 8 }}>
        <Text accessibilityRole="header" style={{ flexShrink: 1, color: p.text, fontFamily: fonts.displayHeavy, fontSize: 17, letterSpacing: -0.3 }}>Daily progress</Text>
        <VChip icon="flame" text={streakText(streak, language)}/>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 12 }}>
        <View style={{ flex: 1, minWidth: 0, gap: 10 }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 12, rowGap: 4 }}>
            <HeroNumber value={percent === null ? '—' : formatCount(percent, language)} sup={percent === null ? undefined : '%'} size={44}/>
            <View style={{ flexShrink: 1, minWidth: 96 }}>
              <Text style={{ color: p.text, fontFamily: fonts.bold, fontSize: 14 }}>{goals.total ? goalsMetText(goals.met, goals.total, language) : localize('No goals yet', language)}</Text>
              <Text style={{ color: p.muted, fontFamily: fonts.medium, fontSize: 13 }}>{percent === null ? 'Nothing to track for this day' : percent >= 100 ? 'All goals met' : percent === 0 ? 'Not started yet' : 'In progress'}</Text>
            </View>
          </View>
          <MiniBar value={(percent ?? 0) / 100} color={p.light ? p.accent : p.q1} track={p.light ? p.soft1 : p.qTrack} height={8}/>
        </View>
        <SquareRings values={ringValues} size={88} accessibilityLabel={ringsLabel(language, locale, firstRing, habitRing, workoutRing, percent)}/>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 6, marginTop: 12 }}>
        <TrackKey color={p.q1} label="Calories" value={caloriesOn && dayNutrition?.target?.kcal ? `${formatCount(Math.round(dayNutrition.consumed.kcal), language)} / ${formatCount(dayNutrition.target.kcal, language)}` : localize('Not set', language)}/>
        <TrackKey color={p.q2} label="Habits" value={habitItems.length ? `${formatCount(habitsDone, language)} / ${formatCount(habitItems.length, language)}` : localize('None due', language)}/>
        <TrackKey color={p.q3} label="Workout" value={localize(workoutShort(workoutState), language)}/>
      </View>
    </VCard>

    {/* Workout + Habits */}
    <View style={{ flexDirection: stackDuo ? 'column' : 'row', gap: HOME_SECTION_GAP - 2 }}>
      <WorkoutCard state={workoutState} isToday={selectedDay === today} routines={routines} links={routineLinks} language={language}/>
      <HabitsCard items={habitItems} activeHabits={activeHabitCount} done={habitsDone} language={language}/>
    </View>

    {/* Nutrition summary (details, macros and meals live on the Nutrition tab) */}
    <NutritionCard summary={calories} language={language}/>

    {/* Motivation entry */}
    <MotionPressable pressScale={0.97} accessibilityRole="button" accessibilityLabel={localize('Motivation', language)} onPress={() => router.push('/motivation')}
      style={{ minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 18, paddingVertical: 14, borderRadius: 24, backgroundColor: p.navBackground, borderWidth: 1, borderColor: p.navLine }}>
      <Ionicons name="sparkles-outline" size={20} color={p.navOn}/>
      <Text numberOfLines={1} style={{ flex: 1, color: p.navOn, fontFamily: fonts.displayHeavy, fontSize: 17 }}>Motivation</Text>
      <Ionicons name={forward} size={18} color={p.navOn}/>
    </MotionPressable>

    {/* Your habits */}
    <View>
      <SectionLink title="Your habits" action="All" onPress={() => router.push('/(tabs)/habits')}/>
      <HabitPreview items={habitItems} activeHabits={activeHabitCount} language={language} onAdvance={advanceHabit}/>
    </View>
    </>}
    </View>

    <View style={{ height: 8 }}/>
    <MonthCalendarSheet visible={monthOpen} onClose={() => setMonthOpen(false)} title="Overall progress" state={calendar} access={access}
      firstMonth={firstDay.slice(0, 7)} today={today} selected={calendarDay.startsWith(calendar.month) ? calendarDay : null} locale={locale}
      cellFor={cellFor} onSelect={day => { setCalendarDay(day); if (homeDaySelectable(day, today)) setSelectedDay(day); }} checking={!subscription.ready && !subscription.error} onUpgrade={() => router.push('/paywall')}
      details={() => calendarDay.startsWith(calendar.month) && monthData && <OverallDayCard day={calendarDay} today={today} locale={locale} value={monthDay(calendarDay)} language={language}/>}/>
    <YearCalendarSheet visible={yearOpen} onClose={() => setYearOpen(false)} access={access} year={year} onYear={setYear} firstYear={Number(firstDay.slice(0, 4))}
      today={today} locale={locale} miniFor={miniFor} summaryFor={month => yearSummaries.get(month) ?? 'no record'}
      onMonth={month => { calendar.go(month); setCalendarDay(`${month}-01`); setMonthOpen(true); }} checking={!subscription.ready && !subscription.error} onUpgrade={() => router.push('/paywall')}/>
  </Page>;
}


function ringsLabel(language: Language, locale: string, calories: number | null, habits: number | null, workout: number | null, percent: number | null) {
  if (percent === null) return localize('No goals to track for this day', language);
  const pct = (value: number | null) => value === null ? localize('no goal', language) : `${new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(Math.min(1, Math.max(0, value)) * 100)}%`;
  return `${localize('Daily progress', language)} ${new Intl.NumberFormat(locale).format(percent)}%. ${localize('Outer ring', language)}: ${localize('Calories', language)} ${pct(calories)}. ${localize('Middle ring', language)}: ${localize('Habits', language)} ${pct(habits)}. ${localize('Inner ring', language)}: ${localize('Workout', language)} ${pct(workout)}.`;
}

function workoutShort(state: WorkoutCardState) {
  switch (state.kind) {
    case 'active': return state.paused ? 'Paused' : 'In progress';
    case 'done': return 'Done';
    case 'planned': return 'Planned';
    case 'rest': return 'Rest day';
    case 'missed': return 'Not logged';
    default: return 'Not planned';
  }
}

/** Colour key for one track of the daily graphic. */
function TrackKey({ color, label, value }: { color: string; label: string; value: string }) {
  const p = usePalette();
  return <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 }}>
    <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color, borderWidth: p.light && color === p.q3 ? 1 : 0, borderColor: p.borderStrong }}/>
    <Text numberOfLines={1} style={{ color: p.muted, fontFamily: fonts.semibold, fontSize: 12 }}>{label}</Text>
    <Text numberOfLines={1} style={{ flexShrink: 1, color: p.text, fontFamily: fonts.bold, fontSize: 12 }}>{value}</Text>
  </View>;
}

/** "This week": weekly average, latest weight and seven rounded-square day outlines with empty centres. */
function WeekCard({ week, today, selectedDay, locale, language, width, weight, onSelect }: { week: WeekSummary; today: string; selectedDay: string; locale: string; language: Language; width: number; weight: ReturnType<typeof weightSummary>; onSelect: (day: string) => void }) {
  const p = usePalette();
  const isCurrent = week.days.some(day => day.day === today);
  const gap = width < 360 ? 5 : 8;
  // Card inner width: page (max 620) minus the 18 pt page gutters and 16 pt card padding on each side.
  const inner = Math.min(width, 620) - 36 - 32;
  const size = Math.max(28, Math.min(50, Math.floor((inner - gap * 6) / 7)));
  return <VCard>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'space-between', columnGap: 10, rowGap: 8 }}>
      <View style={{ flexShrink: 1 }}>
        <Text accessibilityRole="header" style={{ color: p.text, fontFamily: fonts.displayHeavy, fontSize: 20, letterSpacing: -0.4 }}>{isCurrent ? 'This week' : weekRangeLabel(week.days[0].day, locale, HOME_WEEK_STARTS_ON, today)}</Text>
      </View>
      <WeightPill weight={weight} language={language}/>
    </View>
    <View style={{ marginTop: 6 }}>
      <HeroNumber value={week.average === null ? '—' : formatCount(Math.round(week.average * 100), language)} sup={week.average === null ? undefined : '%'} size={42}/>
      <Text style={{ color: p.muted, fontFamily: fonts.medium, fontSize: 13.5, marginTop: 2 }}>{week.counted ? daysTrackedText(week.counted, language) : localize('No progress recorded yet', language)}</Text>
    </View>
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 14 }}>
      {week.days.map(day => <WeekDay key={day.day} day={day} size={size} today={today} selected={day.day === selectedDay} locale={locale} language={language} onSelect={onSelect}/>)}
    </View>
  </VCard>;
}

function WeekDay({ day, size, today, selected, locale, language, onSelect }: { day: WeekDaySummary; size: number; today: string; selected: boolean; locale: string; language: Language; onSelect: (day: string) => void }) {
  const p = usePalette();
  const isToday = day.day === today;
  const selectable = homeDaySelectable(day.day, today);
  const weekday = new Intl.DateTimeFormat(locale, { weekday: 'narrow' }).format(fromDay(day.day));
  const stroke = isToday ? (p.style === 'volt' && p.light ? p.brightButtonBorder : p.lime) : p.light ? p.text : p.accent;
  const track = p.light ? p.border : p.borderStrong;
  const state = day.value !== null ? `${new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(day.value * 100)}% ${localize('overall progress', language)}`
    : localize(day.future ? 'upcoming' : day.locked ? 'Cubyfit Pro' : 'no record', language);
  const label = `${dayLabel(day.day, locale)}${isToday ? `, ${localize('Today', language)}` : ''}, ${state}`;
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected, disabled: !selectable }} disabled={!selectable} hitSlop={4}
    onPress={() => onSelect(day.day)} style={{ alignItems: 'center', gap: 6, opacity: day.future ? 0.55 : 1 }}>
    <RoundedSquareProgress value={day.value} size={size} stroke={Math.max(3, Math.round(size * 0.085 * 2) / 2)} radius={size * 0.3} color={stroke} track={track}/>
    <Text style={{ color: selected ? p.text : p.muted, fontFamily: selected ? fonts.displayHeavy : fonts.bold, fontSize: 13 }}>{weekday}</Text>
    <View style={{ width: 4, height: 4, borderRadius: 2, marginTop: -3, backgroundColor: selected && !isToday ? p.accent : 'transparent' }}/>
  </Pressable>;
}

function WeightPill({ weight, language }: { weight: ReturnType<typeof weightSummary>; language: Language }) {
  const p = usePalette();
  const locale = localeFor(language);
  const kg = weight ? new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(weight.latestKg) : null;
  const change = weight?.changeKg != null ? new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1, signDisplay: 'exceptZero' }).format(weight.changeKg) : null;
  const label = !weight ? localize('No weigh-ins yet. Add weight', language)
    : `${localize('Latest weight', language)} ${kg} ${localize('kg', language)}${change ? `, ${change} ${localize('kg since start', language)}` : ''}. ${localize('Open weight details', language)}`;
  return <MotionPressable pressScale={0.95} accessibilityRole="button" accessibilityLabel={label} onPress={() => router.push('/weight')}
    style={{ minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 18, backgroundColor: p.soft1 }}>
    <Ionicons name="scale-outline" size={16} color={p.text}/>
    {weight ? <>
      <Text style={{ color: p.text, fontFamily: fonts.displayHeavy, fontSize: 15 }}>{kg} <Text style={{ color: p.muted, fontFamily: fonts.bold, fontSize: 13 }}>kg</Text></Text>
      {change && <Text style={{ color: p.text, fontFamily: fonts.bold, fontSize: 13.5 }}>{change}</Text>}
    </> : <Text style={{ color: p.accent, fontFamily: fonts.bold, fontSize: 13 }}>Add weight</Text>}
  </MotionPressable>;
}

function CardHeading({ icon, title }: { icon: VoltIcon; title: string }) {
  const p = usePalette();
  return <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
    <Ionicons name={icon} size={19} color={p.text}/>
    <Text numberOfLines={1} style={{ flexShrink: 1, color: p.muted, fontFamily: fonts.bold, fontSize: 14 }}>{title}</Text>
  </View>;
}

/** Workout card: follows the Train plan for the selected day. Tapping only opens Train. */
function WorkoutCard({ state, isToday, routines, links, language }: { state: WorkoutCardState; isToday: boolean; routines: Routine[]; links: RoutineExercise[]; language: Language }) {
  const p = usePalette();
  const routineName = (id: string | null) => (id && routines.find(item => item.id === id)?.name) || null;
  const exerciseCount = (id: string) => links.filter(link => link.routine_id === id).length;
  let icon: VoltIcon = 'barbell-outline', title: string, detail: string;
  switch (state.kind) {
    case 'active':
      icon = state.paused ? 'pause-circle-outline' : 'play-circle-outline';
      title = state.name || localize('Workout session', language);
      detail = `${localize(state.paused ? 'Paused' : 'In progress', language)} · ${formatCount(state.completedSets, language)}/${formatCount(state.totalSets, language)} ${localize('sets', language)}`;
      break;
    case 'done':
      icon = 'checkmark-circle-outline';
      title = state.names.length > 1 ? sessionsDoneText(state.names.length, language) : state.names[0] || localize('Workout', language);
      detail = `${localize('Completed', language)}${state.durationMin ? ` · ${formatCount(state.durationMin, language)} min` : ''}`;
      break;
    case 'planned':
      title = routineName(state.routineId) ?? localize('Workout', language);
      detail = `${localize(isToday ? 'Planned today' : 'Planned', language)} · ${exercisesText(exerciseCount(state.routineId), language)}`;
      break;
    case 'rest':
      icon = 'moon-outline';
      title = localize('Rest day', language);
      detail = localize('Recovery counts', language);
      break;
    case 'missed':
      title = routineName(state.routineId) ?? localize('No workout logged', language);
      detail = localize('Not logged', language);
      break;
    default:
      title = localize('No workout planned', language);
      detail = localize(routines.length ? 'Plan one in Train' : 'Create a routine in Train', language);
  }
  const label = `${localize('Workout', language)}: ${title}. ${detail}. ${localize('Open Train', language)}`;
  return <VCard tone={state.kind === 'rest' ? 'soft2' : 'card'} raised onPress={() => router.push('/(tabs)/workouts')} accessibilityLabel={label} style={{ flex: 1, minHeight: 148, padding: 16 }}>
    <CardHeading icon={icon} title="Workout"/>
    <View style={{ marginTop: 'auto', paddingTop: 14, gap: 2 }}>
      <Text numberOfLines={2} style={{ color: p.text, fontFamily: fonts.displayHeavy, fontSize: 21, letterSpacing: -0.4 }}>{title}</Text>
      <Text numberOfLines={2} style={{ color: p.muted, fontFamily: fonts.medium, fontSize: 13 }}>{detail}</Text>
    </View>
  </VCard>;
}

/** Habits summary card: today's due habits and completion. */
function HabitsCard({ items, activeHabits, done, language }: { items: HabitItem[]; activeHabits: number; done: number; language: Language }) {
  const p = usePalette();
  const state = habitsState(activeHabits, items);
  const next = items.filter(item => !item.complete).sort((a, b) => (a.habit.reminder_time ?? '99:99').localeCompare(b.habit.reminder_time ?? '99:99'))[0];
  const detail = state === 'none' ? localize('Add your first habit', language) : state === 'none-due' ? localize('None due today', language)
    : state === 'all-done' ? localize('All done today', language) : `${localize('Next:', language)} ${next?.habit.name ?? ''}`;
  const label = `${localize('Habits', language)}: ${formatCount(done, language)} / ${formatCount(items.length, language)} ${localize('done', language)}. ${detail}. ${localize('Open Habits', language)}`;
  return <VCard onPress={() => router.push('/(tabs)/habits')} accessibilityLabel={label} style={{ flex: 1, minHeight: 148, padding: 16 }}>
    <CardHeading icon="checkmark-circle-outline" title="Habits"/>
    <View style={{ marginTop: 'auto', paddingTop: 14, gap: 2 }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', columnGap: 6 }}>
        <Text style={{ color: p.text, fontFamily: fonts.displayHeavy, fontSize: 30, letterSpacing: -0.8 }}>{formatCount(done, language)}</Text>
        <Text style={{ color: p.text, fontFamily: fonts.bold, fontSize: 14 }}>{`/ ${formatCount(items.length, language)} ${localize('done', language)}`}</Text>
      </View>
      <Text numberOfLines={2} style={{ color: p.muted, fontFamily: fonts.medium, fontSize: 13 }}>{detail}</Text>
    </View>
  </VCard>;
}

/** Compact calorie summary: left / eaten / target, one meal-segmented line and the meal legend. No macros here. */
function NutritionCard({ summary, language }: { summary: ReturnType<typeof calorieSummary> | null; language: Language }) {
  const p = usePalette();
  const target = summary?.target ?? null;
  const consumed = Math.round(summary?.consumed ?? 0);
  const headline = summary?.headline;
  const over = !!headline?.over;
  // When over the target the bar is scaled to what was eaten, and a marker shows where the target sits.
  const targetMark = target && over && consumed > 0 ? Math.min(1, target / consumed) : null;
  const label = `${localize('Nutrition', language)}: ${headline ? `${formatCount(Math.round(headline.value), language)} ${localize(headline.label, language)}` : ''}. ${localize('Eaten', language)} ${formatCount(consumed, language)}${target ? `, ${localize('Target', language)} ${formatCount(target, language)}` : ''}. ${localize('Open Nutrition', language)}`;
  return <VCard onPress={() => router.push('/(tabs)/nutrition')} accessibilityLabel={label}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <Ionicons name="restaurant-outline" size={20} color={p.text}/>
      <Text style={{ color: p.text, fontFamily: fonts.displayHeavy, fontSize: 19, letterSpacing: -0.3 }}>Nutrition</Text>
    </View>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', columnGap: 12, rowGap: 8, marginTop: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', flexShrink: 1, gap: 6 }}>
        <Text style={{ color: over ? p.danger : p.text, fontFamily: fonts.displayHeavy, fontSize: 40, letterSpacing: -1.6, includeFontPadding: false }}>{headline ? formatCount(Math.round(headline.value), language) : '—'}</Text>
        <Text style={{ color: p.muted, fontFamily: fonts.bold, fontSize: 13.5 }}>{headline?.label ?? 'kcal left'}</Text>
      </View>
      <View style={{ flexDirection: 'row', gap: 18 }}>
        <Stat label="Eaten" value={formatCount(consumed, language)}/>
        <Stat label="Target" value={target ? formatCount(target, language) : '—'}/>
      </View>
    </View>
    {target ? <View style={{ marginTop: 14 }}>
      <View accessible={false} importantForAccessibility="no-hide-descendants" style={{ height: 14, borderRadius: 7, overflow: 'hidden', flexDirection: 'row', backgroundColor: p.light ? p.soft1 : p.qTrack }}>
        {summary!.segments.filter(segment => segment.share > 0).map(segment => <View key={segment.meal} style={{ width: `${Math.min(100, segment.share * 100)}%`, backgroundColor: mealColor(p, segment.meal), borderEndWidth: 2, borderColor: p.c8 }}/>)}
        {targetMark !== null && <View style={{ position: 'absolute', top: 0, bottom: 0, start: `${targetMark * 100}%`, width: 2, marginStart: -1, backgroundColor: p.text }}/>}
      </View>
    </View> : <Text style={{ color: p.accent, fontFamily: fonts.bold, fontSize: 12.5, marginTop: 10 }}>Set a calorie target on the Nutrition tab</Text>}
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 8, marginTop: 12 }}>
      {(summary?.segments ?? []).map(segment => <View key={segment.meal} style={{ width: '50%', flexDirection: 'row', alignItems: 'center', gap: 8, paddingEnd: 8 }}>
        <View style={{ width: 12, height: 12, borderRadius: 3, backgroundColor: mealColor(p, segment.meal) }}/>
        <Text numberOfLines={1} style={{ flexShrink: 1, color: p.muted, fontFamily: fonts.semibold, fontSize: 13.5 }}>{mealTitle[segment.meal]}</Text>
        <Text style={{ color: p.text, fontFamily: fonts.bold, fontSize: 13.5 }}>{segment.kcal > 0 ? formatCount(Math.round(segment.kcal), language) : '—'}</Text>
      </View>)}
    </View>
  </VCard>;
}

function Stat({ label, value }: { label: string; value: string }) {
  const p = usePalette();
  return <View style={{ alignItems: 'flex-end' }}>
    <Text style={{ color: p.muted, fontFamily: fonts.bold, fontSize: 11, letterSpacing: 0.6, textTransform: 'uppercase' }}>{label}</Text>
    <Text style={{ color: p.text, fontFamily: fonts.displayHeavy, fontSize: 19 }}>{value}</Text>
  </View>;
}

/**
 * Today's habits, open ones first. The row body opens Habits; the round button beside it (a sibling,
 * never nested) completes a check habit or adds one step to a quantity habit.
 */
function HabitPreview({ items, activeHabits, language, onAdvance }: { items: HabitItem[]; activeHabits: number; language: Language; onAdvance: (habit: Habit, progress: HabitProgress | undefined) => Promise<void> }) {
  const p = usePalette();
  const forward: VoltIcon = language === 'ar' ? 'chevron-back' : 'chevron-forward';
  const surface = { borderRadius: 22, backgroundColor: p.c8, borderWidth: 1, borderColor: p.light && p.style === 'lotus' ? 'transparent' : p.c8Line, ...cardShadow(p) } as const;
  const state = habitsState(activeHabits, items);
  if (state === 'none' || state === 'none-due') {
    return <View style={[surface, { marginTop: 8, minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 10, paddingStart: 16, paddingEnd: 8 }]}>
      <Text style={{ flex: 1, color: p.muted, fontFamily: fonts.medium, fontSize: 14 }}>{state === 'none' ? 'No habits yet.' : 'No habits due today.'}</Text>
      {state === 'none' && <Pressable accessibilityRole="button" onPress={() => router.push('/habit-form')} hitSlop={6} style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8 }}>
        <Text style={{ color: p.accent, fontFamily: fonts.displayHeavy, fontSize: 15 }}>Add habits</Text>
        <Ionicons name={forward} size={16} color={p.accent}/>
      </Pressable>}
    </View>;
  }
  const ordered = [...items].sort((a, b) => Number(a.complete) - Number(b.complete) || (a.habit.reminder_time ?? '99:99').localeCompare(b.habit.reminder_time ?? '99:99'));
  const shown = ordered.slice(0, HABIT_PREVIEW_LIMIT);
  return <View style={{ marginTop: 8, gap: 8 }}>
    {shown.map(({ habit, complete, progress }) => {
      const quantity = habit.habit_type === 'quantity';
      const detail = quantity ? `${formatCount(progress?.amount ?? 0, language, 0)} / ${formatCount(progress?.target_snapshot ?? habit.target_value ?? 1, language, 0)} ${habit.unit ?? ''}`.trim()
        : habit.reminder_time ?? (complete ? localize('Done', language) : localize('To do', language));
      return <View key={habit.id} style={[surface, { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, paddingStart: 14, paddingEnd: 8 }]}>
        <Pressable accessibilityRole="button" accessibilityLabel={`${habit.name}, ${complete ? localize('Done', language) : detail}. ${localize('Open Habits', language)}`} onPress={() => router.push('/(tabs)/habits')} style={{ flex: 1, minWidth: 0, minHeight: 44, justifyContent: 'center' }}>
          <Text numberOfLines={1} style={{ color: p.text, fontFamily: fonts.displayHeavy, fontSize: 15 }}>{habit.name}</Text>
          <Text numberOfLines={1} style={{ color: p.muted, fontFamily: fonts.semibold, fontSize: 12 }}>{detail}</Text>
        </Pressable>
        {complete
          ? <View accessible accessibilityLabel={localize('Done', language)} style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: p.soft1 }}><Ionicons name="checkmark" size={19} color={p.accent}/></View>
          : <MotionPressable pressScale={0.86} accessibilityRole="button" accessibilityLabel={`${localize(quantity ? 'Add progress to' : 'Complete', language)} ${habit.name}`} onPress={() => { void onAdvance(habit, progress); }}
            style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', ...candyStyle(p), borderWidth: 1, borderColor: p.accentButtonBorder }}><Ionicons name={quantity ? 'add' : 'checkmark'} size={20} color={p.candyInk}/></MotionPressable>}
      </View>;
    })}
  </View>;
}

function OverallDayCard({ day, today, locale, value, language }: { day: string; today: string; locale: string; value: ReturnType<typeof overallDay>; language: Language }) {
  const p = usePalette();
  const date = dayLabel(day, locale);
  const title = day === today ? `${localize('Today', language)} · ${date}` : date;
  const number = (score: number | null) => score === null ? '—' : `${new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(score)}%`;
  return <View style={{ gap: 10, padding: 14, borderRadius: 24, backgroundColor: p.light ? p.c8 : p.card2, borderWidth: 1, borderColor: p.c8Line }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <View style={{ width: 52, height: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: p.light ? p.soft1 : p.card }}>
        <Text style={{ color: p.text, fontFamily: fonts.displayHeavy, fontSize: 15 }}>{number(value?.percent ?? null)}</Text>
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={2} style={{ color: p.text, fontFamily: fonts.displayHeavy, fontSize: 15.5 }}>{title}</Text>
        {!value && <Text style={{ color: p.muted, fontFamily: fonts.medium, fontSize: 12.5 }}>{day > today ? 'Upcoming' : 'No record'}</Text>}
      </View>
    </View>
    {value && <View style={{ gap: 5 }}>
      {([['Nutrition', value.nutrition], ['Habits', value.habits], ['Training', value.training]] as const).map(([label, score]) => <View key={label} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
        <Text style={{ color: p.muted, fontFamily: fonts.semibold, fontSize: 12.5 }}>{localize(label, language)}</Text>
        <Text style={{ color: p.text, fontFamily: fonts.bold, fontSize: 12.5 }}>{score === null ? `${number(0)} · ${localize(label === 'Nutrition' ? 'No target' : 'None due', language)}` : number(score)}</Text>
      </View>)}
    </View>}
  </View>;
}

/** Placeholder in the new order: week card (pill, number, seven squares), daily card, workout/habits duo, nutrition. */
function HomeSkeleton({ stackDuo }: { stackDuo: boolean }) {
  return <SkeletonScreen label="Loading today's progress">
    <View style={{ gap: HOME_SECTION_GAP }}>
      <SkeletonCard>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}><SkeletonText size={20} width={112}/><SkeletonBlock width={116} height={38} radius={18}/></View>
        <SkeletonBlock width={92} height={40} radius={12}/>
        <SkeletonBlock width="52%" height={11} radius={6}/>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 }}>{Array.from({ length: 7 }, (_, index) => <SkeletonBlock key={index} width={36} height={36} radius={11}/>)}</View>
      </SkeletonCard>
      <SkeletonCard>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}><SkeletonText size={17} width={124}/><SkeletonBlock width={110} height={28} radius={14}/></View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <View style={{ flex: 1, gap: 10 }}><SkeletonBlock width={110} height={40} radius={12}/><SkeletonBlock height={8} radius={4}/></View>
          <SkeletonBlock width={88} height={88} radius={26}/>
        </View>
      </SkeletonCard>
      <View style={{ flexDirection: stackDuo ? 'column' : 'row', gap: HOME_SECTION_GAP - 2 }}>
        {[0, 1].map(card => <SkeletonCard key={card} style={{ flex: 1, minHeight: 148, padding: 16 }}>
          <SkeletonBlock width="50%" height={13} radius={7}/>
          <View style={{ marginTop: 'auto', gap: 7 }}><SkeletonBlock width="70%" height={18} radius={8}/><SkeletonBlock width="80%" height={10} radius={5}/></View>
        </SkeletonCard>)}
      </View>
      <SkeletonCard>
        <SkeletonText size={19} width={110}/>
        <SkeletonBlock width="48%" height={36} radius={10}/>
        <SkeletonBlock height={14} radius={7}/>
      </SkeletonCard>
    </View>
  </SkeletonScreen>;
}
