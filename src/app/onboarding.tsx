import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, View } from 'react-native';
import { router } from 'expo-router';
import { useMutation } from 'convex/react';
import { useAuth, useUser } from '@clerk/expo';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { Easing, FadeIn, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { api } from '../../convex/_generated/api';
import { dayKey } from '../core/date';
import { ageOnDay } from '../../shared/ageEligibility';
import { PRIVACY_VERSION, TERMS_VERSION } from '../../shared/legalVersions';
import { validateProfileValues } from '../core/validation';
import { Profile } from '../core/types';
import { getLocalAccount, localSyncGeneration, repo } from '../data/db';
import { STYLE_MODE_KEY, useApp } from '../state/app';
import { prefKeys } from '../core/nutritionTargets';
import { birthEligibility, canBeginProfile } from '../core/authMode';
import { localize } from '../core/i18n';
import {
  ONBOARDING_STEPS, birthKey, bodySex, defaultBirth, experienceFor, fitnessGoalFor, growthGoalsFor, initialStyle, onboardingName, profileHeightCm, profileWeightKg,
  type BirthParts, type BodyChoice, type ExperienceKey, type GoalKey, type UnitSystem,
} from '../core/onboardingFlow';
import { useVoltTheme } from '../ui/VoltThemeProvider';
import { usePalette } from '../ui/voltKit';
import { useReducedMotion } from '../ui/motion';
import { Text } from '../ui/LocalizedText';
import { fonts } from '../ui/theme';
import { CubyMark } from '../ui/CubyMark';
import { BottomSheet } from '../ui/BottomSheet';
import { TapPressable as Pressable } from '../ui/MotionPressable';
import { HealthDataSyncChoice, LegalAgreementChoice } from '../ui/LegalAgreements';
import { ContinueButton, OnboardingLayout } from '../ui/onboarding/OnboardingLayout';
import { BirthdayStep, BodyStep, GoalStep, HeightStep, RhythmStep, WeightStep } from '../ui/onboarding/steps';

/** Network steps (eligibility record, profile identity reservation) give up after this, so preparation never hangs. */
const NETWORK_TIMEOUT_MS = 20000;
/** The setup screen stays at least this long, so it reads as a step rather than a flash. */
const MIN_SETUP_MS = 900;

const withTimeout = <T,>(promise: Promise<T>, ms: number) => new Promise<T>((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('timeout')), ms);
  promise.then(value => { clearTimeout(timer); resolve(value); }, error => { clearTimeout(timer); reject(error); });
});

type Phase = 'questions' | 'preparing' | 'failed';
const TITLES = ['Which body should we plan around?', 'When were you born?', 'How tall are you?', 'What do you weigh today?', 'What matters most right now?', 'How much have you trained before?'] as const;
const DESCRIPTIONS = [
  'This sets calorie estimates and the body model. It also picks your look — both can be changed later.',
  'Your age changes how much energy your body uses at rest.',
  'Drag the line, or use the buttons.',
  'Roughly is fine — you can log your real weight any morning.',
  'Pick one. Everything else still counts — this just sets the priority.',
  undefined,
] as const;

export default function Onboarding() {
  const { userId } = useAuth();
  const { user } = useUser();
  const { refresh, profile: existingProfile, language, measurementSystem } = useApp();
  const { style, setStyle } = useVoltTheme();
  const acceptEligibility = useMutation(api.eligibility.accept);
  const reserveProfileIdentity = useMutation(api.sync.reserveProfileIdentity);
  const [today] = useState(dayKey);

  // Answers live here for the whole flow, so Back never loses them.
  const [step, setStep] = useState(0);
  const [body, setBody] = useState<BodyChoice | null>(null);
  const [birth, setBirth] = useState<BirthParts>(() => defaultBirth(today));
  const [heightCm, setHeightCm] = useState(170);
  const [weightKg, setWeightKg] = useState(70);
  const [unit, setUnit] = useState<UnitSystem>(measurementSystem === 'us' ? 'imperial' : 'metric');
  const [goal, setGoal] = useState<GoalKey | null>(null);
  const [experience, setExperience] = useState<ExperienceKey | null>(null);
  const [legalAccepted, setLegalAccepted] = useState(false);
  const [healthSyncAuthorized, setHealthSyncAuthorized] = useState(false);
  const [agreementsOpen, setAgreementsOpen] = useState(false);
  const [phase, setPhase] = useState<Phase>('questions');
  const [failure, setFailure] = useState<string | null>(null);

  const running = useRef(false);
  const navigated = useRef(false);
  /** Profile id created by this screen: a retry after a later failure finishes setup instead of creating another one. */
  const createdProfile = useRef<string | null>(null);

  const goHome = useCallback(() => {
    if (navigated.current) return;
    navigated.current = true;
    // `replace`: Back from Home can never return to onboarding.
    router.replace('/(tabs)');
  }, []);
  // A profile restored from the cloud (or created on another device) wins over the questions.
  useEffect(() => { if (existingProfile && phase !== 'preparing') goHome(); }, [existingProfile, phase, goHome]);

  const back = useCallback(() => { if (phase === 'questions' && step > 0) setStep(value => value - 1); }, [phase, step]);
  useEffect(() => {
    const listener = BackHandler.addEventListener('hardwareBackPress', () => {
      if (phase === 'preparing') return true;
      if (phase === 'questions' && step > 0) { setStep(value => value - 1); return true; }
      return false;
    });
    return () => listener.remove();
  }, [phase, step]);

  const chooseBody = (choice: BodyChoice) => {
    setBody(choice);
    // Initial look only: applied at once, saved with the profile, changeable later in Settings.
    setStyle(initialStyle(choice));
  };

  const birthIso = birthKey(birth.year, birth.month, birth.day);
  const adult = birthEligibility(birthIso, today, ageOnDay) === 'adult';
  const answered = [body !== null, adult, true, true, goal !== null, experience !== null][step];

  const next = () => {
    if (!answered) return;
    if (step < ONBOARDING_STEPS.length - 1) { setStep(value => value + 1); return; }
    setAgreementsOpen(true);
  };

  const prepare = useCallback(async () => {
    if (running.current || navigated.current) return;
    running.current = true;
    setFailure(null);
    setPhase('preparing');
    const started = Date.now();
    try {
      if (!canBeginProfile(legalAccepted, false) || !healthSyncAuthorized) throw Error('Accept the Terms and authorize account data synchronization before continuing.');
      if (!body || !goal || !experience) throw Error('Answer every question before continuing.');
      const name = onboardingName({ firstName: user?.firstName, fullName: user?.fullName, username: user?.username, email: user?.primaryEmailAddress?.emailAddress }, localize('Cubyfit member', language));
      const valid = validateProfileValues({ name, birth_date: birthIso, height_cm: profileHeightCm(heightCm), start_weight: profileWeightKg(weightKg), target_weight: null });

      const local = await repo.profile();
      if (local && local.id !== createdProfile.current) { await refresh(); goHome(); return; }
      if (!local) {
        // Unchanged protections: server-side 18+ record, then a per-account profile identity reservation.
        await withTimeout(acceptEligibility({ birthDate: valid.birth_date, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC', termsVersion: TERMS_VERSION, privacyVersion: PRIVACY_VERSION, agreed: true, healthSyncAuthorized }), NETWORK_TIMEOUT_MS);
        if (!userId || getLocalAccount() !== userId) throw Error('Account changed during onboarding');
        const identity = await withTimeout(reserveProfileIdentity({ expectedSubject: userId, expectedGeneration: await localSyncGeneration() }), NETWORK_TIMEOUT_MS);
        if (getLocalAccount() !== userId) throw Error('Account changed during onboarding');
        // A fresh device whose account already has a cloud profile restores it — never a competing profile.
        if (identity.existing) throw Error('This account already has a fitness profile. Cubyfit is restoring it automatically.');
        if (await repo.profile()) { await refresh(); goHome(); return; }
        const profile: Profile = {
          id: identity.profileId, ...valid, experience: experienceFor(experience), fitness_goal: fitnessGoalFor(goal),
          growth_goals: growthGoalsFor(goal), language, completed_at: new Date().toISOString(),
        };
        // One transaction: the profile and its single starting-weight record.
        await repo.createProfile(profile);
        createdProfile.current = profile.id;
      }
      // Settings are idempotent, so a retry after a failure here rewrites them without duplicating records.
      await repo.setPreference('terms_accepted_version', TERMS_VERSION);
      const sex = bodySex(body);
      if (sex) await repo.setPreference(prefKeys.sex, sex);
      await repo.setPreference(STYLE_MODE_KEY, style);
      await repo.setPreference('measurement_system', unit === 'imperial' ? 'us' : 'metric');
      // SQLite is now complete; local changes queue for automatic sync. Home opens on its own skeleton.
      await refresh();
      const wait = MIN_SETUP_MS - (Date.now() - started);
      if (wait > 0) await new Promise(resolve => setTimeout(resolve, wait));
      goHome();
    } catch (error) {
      const text = error instanceof Error ? error.message : '';
      const known = ['Account changed during onboarding', 'This account already has a fitness profile. Cubyfit is restoring it automatically.', 'Accept the Terms and authorize account data synchronization before continuing.', 'Answer every question before continuing.', 'Cubyfit is for adults aged 18 and older.'];
      setFailure(known.includes(text) ? text : 'We couldn’t finish setting up. Check your connection and try again — your answers are kept.');
      setPhase('failed');
    } finally {
      running.current = false;
    }
  }, [legalAccepted, healthSyncAuthorized, body, goal, experience, user, language, birthIso, heightCm, weightKg, refresh, goHome, acceptEligibility, userId, reserveProfileIdentity, style, unit]);

  if (phase !== 'questions') return <SetupScreen failure={phase === 'failed' ? failure : null} onRetry={prepare} onBack={() => { setPhase('questions'); setFailure(null); }} language={language}/>;

  const stepView = [
    <BodyStep key="body" value={body} onChange={chooseBody} language={language}/>,
    <BirthdayStep key="birthday" value={birth} onChange={setBirth} today={today} language={language}/>,
    <HeightStep key="height" heightCm={heightCm} onChange={setHeightCm} unit={unit} onUnit={setUnit} language={language}/>,
    <WeightStep key="weight" weightKg={weightKg} heightCm={heightCm} onChange={setWeightKg} unit={unit} onUnit={setUnit} language={language}/>,
    <GoalStep key="goal" value={goal} onChange={setGoal} language={language}/>,
    <RhythmStep key="rhythm" value={experience} onChange={setExperience} language={language}/>,
  ][step];
  const ready = canBeginProfile(legalAccepted, false) && healthSyncAuthorized;

  return <>
    <OnboardingLayout step={step} language={language} title={localize(TITLES[step], language)} description={DESCRIPTIONS[step] && localize(DESCRIPTIONS[step], language)}
      onBack={step > 0 ? back : undefined} onContinue={next} continueDisabled={!answered} scroll={step !== 2 && step !== 3}>
      {stepView}
    </OnboardingLayout>
    {/* Mandatory before any profile is created (unchanged requirements, now shown on the final answer). */}
    <BottomSheet visible={agreementsOpen} title={localize('Before we set things up', language)} onClose={() => setAgreementsOpen(false)}>{close => <View style={{ gap: 14 }}>
      <LegalAgreementChoice checked={legalAccepted} onChange={setLegalAccepted}/>
      <HealthDataSyncChoice checked={healthSyncAuthorized} onChange={setHealthSyncAuthorized}/>
      <ContinueButton label="Set up Cubyfit" disabled={!ready} language={language} onPress={() => close(() => { void prepare(); })}/>
    </View>}</BottomSheet>
  </>;
}

/** Themed setup state: logo with a soft pulse while the profile is saved; a retry state that keeps every answer. */
function SetupScreen({ failure, onRetry, onBack, language }: { failure: string | null; onRetry: () => void; onBack: () => void; language: 'en' | 'fr' | 'ar' }) {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const pulse = useSharedValue(1);
  useEffect(() => {
    if (reduced || failure) { pulse.set(1); return; }
    pulse.set(withRepeat(withSequence(withTiming(1.07, { duration: 700, easing: Easing.inOut(Easing.quad) }), withTiming(1, { duration: 700, easing: Easing.inOut(Easing.quad) })), -1));
  }, [reduced, failure, pulse]);
  const logoStyle = useAnimatedStyle(() => ({ transform: [{ scale: pulse.value }] }));
  return <View style={{ flex: 1, backgroundColor: p.bg, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 28, paddingTop: insets.top, paddingBottom: insets.bottom + 16, direction: language === 'ar' ? 'rtl' : 'ltr' }}>
    <Animated.View style={logoStyle}><CubyMark size={84} variant="brand"/></Animated.View>
    {failure ? <Animated.View entering={reduced ? undefined : FadeIn.duration(220)} style={{ alignSelf: 'stretch', alignItems: 'center', gap: 14, marginTop: 28 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Ionicons name="alert-circle-outline" size={20} color={p.danger}/><Text accessibilityRole="header" style={{ color: p.text, fontFamily: fonts.displayHeavy, fontSize: 22 }}>Setup paused</Text></View>
      <Text accessibilityRole="alert" style={{ color: p.muted, fontFamily: fonts.medium, fontSize: 15, lineHeight: 22, textAlign: 'center' }}>{failure}</Text>
      <View style={{ alignSelf: 'stretch', marginTop: 10 }}><ContinueButton label="Try again" onPress={onRetry} language={language}/></View>
      <Pressable accessibilityRole="button" onPress={onBack} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 16 }}><Text style={{ color: p.accent, fontFamily: fonts.bold, fontSize: 14 }}>Review my answers</Text></Pressable>
    </Animated.View> : <View accessible accessibilityRole="progressbar" accessibilityLabel={localize('Setting up your Cubyfit', language)} style={{ alignItems: 'center', gap: 8, marginTop: 28 }}>
      <Text style={{ color: p.text, fontFamily: fonts.displayHeavy, fontSize: 22 }}>Setting up your Cubyfit</Text>
      <Text style={{ color: p.muted, fontFamily: fonts.medium, fontSize: 14 }}>Saving your profile on this device</Text>
    </View>}
  </View>;
}
