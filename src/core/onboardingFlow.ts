/**
 * Pure rules for the onboarding question flow (no React, no storage), unit-tested in isolation.
 *
 * Sequence (fixed): body profile → birthday → height → weight → main goal → training experience, then
 * profile preparation. Values are kept canonical (centimetres, kilograms) while the screens show
 * metric or imperial, so switching units never changes the physical measurement.
 */
import type { Sex } from './nutritionTargets';
import type { Style } from '../ui/theme';

export const ONBOARDING_STEPS = ['body', 'birthday', 'height', 'weight', 'goal', 'rhythm'] as const;
export type OnboardingStep = typeof ONBOARDING_STEPS[number];

export const ONBOARDING_SECTIONS = [
  { key: 'you', label: 'YOU', steps: ['body', 'birthday', 'height', 'weight'] },
  { key: 'goal', label: 'GOAL', steps: ['goal'] },
  { key: 'rhythm', label: 'RHYTHM', steps: ['rhythm'] },
] as const satisfies readonly { key: string; label: string; steps: readonly OnboardingStep[] }[];

export type SectionProgress = { key: string; label: string; fill: number; state: 'done' | 'current' | 'upcoming' };

/**
 * Line fill per section for the current question. Finished sections are full, upcoming ones empty;
 * the current one shows how far into it the user is ((position + 1) / (questions + 1)), so it moves
 * on each question and never looks finished before its last answer is given.
 */
export function sectionProgress(step: number): SectionProgress[] {
  const current = ONBOARDING_STEPS[Math.max(0, Math.min(ONBOARDING_STEPS.length - 1, step))];
  let passed = true;
  return ONBOARDING_SECTIONS.map(section => {
    const index = (section.steps as readonly OnboardingStep[]).indexOf(current);
    if (index >= 0) { passed = false; return { key: section.key, label: section.label, fill: (index + 1) / (section.steps.length + 1), state: 'current' as const }; }
    return passed ? { key: section.key, label: section.label, fill: 1, state: 'done' as const } : { key: section.key, label: section.label, fill: 0, state: 'upcoming' as const };
  });
}

// ---------------------------------------------------------------------------
// Body profile and initial look

/** "Prefer not to say" stores no `body.sex` value: estimates then use the existing neutral midpoint. */
export type BodyChoice = Sex | 'unspecified';
export const bodySex = (choice: BodyChoice | null): Sex | null => choice === 'male' || choice === 'female' ? choice : null;
/** Initial look only (changeable any time in Settings). The neutral choice keeps the default Volt look. */
export const initialStyle = (choice: BodyChoice | null): Style => choice === 'female' ? 'lotus' : 'volt';

// ---------------------------------------------------------------------------
// Units

export type UnitSystem = 'metric' | 'imperial';
export const KG_PER_LB = 0.45359237;
export const CM_PER_IN = 2.54;
/** Validation ranges, identical to `validateProfileValues`. */
export const HEIGHT_RANGE_CM = { min: 80, max: 250 } as const;
export const WEIGHT_RANGE_KG = { min: 20, max: 500 } as const;

const roundTo = (value: number, step: number) => Math.round(value / step) * step;
const clean = (value: number, digits = 4) => Number(value.toFixed(digits));
export const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** Ruler definition in display units: every position is `min + i * step`. */
export type RulerScale = { min: number; max: number; step: number; labelEvery: number; midEvery: number | null; decimals: number };

export function heightScale(unit: UnitSystem): RulerScale {
  return unit === 'metric'
    ? { min: HEIGHT_RANGE_CM.min, max: HEIGHT_RANGE_CM.max, step: 1, labelEvery: 10, midEvery: 5, decimals: 0 }
    : { min: Math.ceil(HEIGHT_RANGE_CM.min / CM_PER_IN), max: Math.floor(HEIGHT_RANGE_CM.max / CM_PER_IN), step: 1, labelEvery: 12, midEvery: 6, decimals: 0 };
}

export function weightScale(unit: UnitSystem): RulerScale {
  return unit === 'metric'
    ? { min: WEIGHT_RANGE_KG.min, max: WEIGHT_RANGE_KG.max, step: 0.1, labelEvery: 1, midEvery: 0.5, decimals: 1 }
    : { min: clean(Math.ceil(WEIGHT_RANGE_KG.min / KG_PER_LB / 0.2) * 0.2, 1), max: clean(Math.floor(WEIGHT_RANGE_KG.max / KG_PER_LB / 0.2) * 0.2, 1), step: 0.2, labelEvery: 5, midEvery: 1, decimals: 1 };
}

export const scaleCount = (scale: RulerScale) => Math.round((scale.max - scale.min) / scale.step) + 1;
export const scaleValue = (scale: RulerScale, index: number) => clean(scale.min + clamp(Math.round(index), 0, scaleCount(scale) - 1) * scale.step, scale.decimals + 2);
export const scaleIndex = (scale: RulerScale, display: number) => clamp(Math.round((display - scale.min) / scale.step), 0, scaleCount(scale) - 1);
/** Tick kind at a position: labelled major, mid or minor. */
export function tickKind(scale: RulerScale, index: number): 'major' | 'mid' | 'minor' {
  // Absolute multiples, so labels land on round values (…170, 180 cm; whole feet; whole kilos).
  const units = Math.round(scaleValue(scale, index) / scale.step);
  const every = (n: number) => Math.round(n / scale.step);
  if (units % every(scale.labelEvery) === 0) return 'major';
  if (scale.midEvery && units % every(scale.midEvery) === 0) return 'mid';
  return 'minor';
}

/** Canonical → display value snapped to the ruler (cm or inches / kg or lb). */
export const heightDisplay = (cm: number, unit: UnitSystem) => { const s = heightScale(unit); return scaleValue(s, scaleIndex(s, unit === 'metric' ? cm : cm / CM_PER_IN)); };
export const weightDisplay = (kg: number, unit: UnitSystem) => { const s = weightScale(unit); return scaleValue(s, scaleIndex(s, unit === 'metric' ? kg : kg / KG_PER_LB)); };
/** Display → canonical, kept inside the validation range. */
export const heightFromDisplay = (value: number, unit: UnitSystem) => clamp(unit === 'metric' ? value : value * CM_PER_IN, HEIGHT_RANGE_CM.min, HEIGHT_RANGE_CM.max);
export const weightFromDisplay = (value: number, unit: UnitSystem) => clamp(unit === 'metric' ? value : value * KG_PER_LB, WEIGHT_RANGE_KG.min, WEIGHT_RANGE_KG.max);

/** 72 in → { feet: 6, inches: 0 }. */
export function feetInches(totalInches: number) {
  const rounded = Math.round(totalInches);
  return { feet: Math.floor(rounded / 12), inches: rounded % 12 };
}
export const formatFeetInches = (totalInches: number) => { const { feet, inches } = feetInches(totalInches); return `${feet}′ ${inches}″`; };

/** Values saved to the profile: one decimal, like every other weight and height in the app. */
export const profileHeightCm = (cm: number) => clean(roundTo(clamp(cm, HEIGHT_RANGE_CM.min, HEIGHT_RANGE_CM.max), 0.1), 1);
export const profileWeightKg = (kg: number) => clean(roundTo(clamp(kg, WEIGHT_RANGE_KG.min, WEIGHT_RANGE_KG.max), 0.1), 1);

// ---------------------------------------------------------------------------
// BMI (adult screening reference only)

export type BmiBand = 'under' | 'typical' | 'above' | 'high';
export const BMI_BANDS: readonly { band: BmiBand; label: string; from: number; to: number }[] = [
  { band: 'under', label: 'Under', from: 15, to: 18.5 },
  { band: 'typical', label: 'Typical range', from: 18.5, to: 25 },
  { band: 'above', label: 'Above', from: 25, to: 30 },
  { band: 'high', label: 'High', from: 30, to: 40 },
];

/** BMI = kg / m², rounded to one decimal; null for unusable input. */
export function bmi(weightKg: number, heightCm: number): number | null {
  if (!(weightKg > 0) || !(heightCm > 0)) return null;
  const meters = heightCm / 100;
  return Math.round((weightKg / (meters * meters)) * 10) / 10;
}
export function bmiBand(value: number): BmiBand {
  return value < 18.5 ? 'under' : value < 25 ? 'typical' : value < 30 ? 'above' : 'high';
}
/** 0–1 position on the indicator, each band taking an equal share of the track (values outside 15–40 pin to the ends). */
export function bmiPosition(value: number) {
  const index = BMI_BANDS.findIndex(item => item.band === bmiBand(value));
  const band = BMI_BANDS[index];
  const within = clamp((value - band.from) / (band.to - band.from), 0, 1);
  return (index + within) / BMI_BANDS.length;
}

// ---------------------------------------------------------------------------
// Birthday

export const BIRTH_MIN_YEAR = 1900;
const pad = (value: number) => String(value).padStart(2, '0');
export const isLeapYear = (year: number) => (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
export const daysInMonth = (year: number, month: number) => [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1] ?? 31;
export const birthKey = (year: number, month: number, day: number) => `${year}-${pad(month)}-${pad(day)}`;

export type BirthParts = { year: number; month: number; day: number };
/**
 * Any wheel combination → a real date that is not in the future: the day is clamped to the month's
 * length (31 → 30/29/28, leap years included), then the date is clamped to today.
 */
export function normalizeBirth(parts: BirthParts, today: string): BirthParts {
  const [ty, tm, td] = today.split('-').map(Number);
  const year = clamp(Math.round(parts.year), BIRTH_MIN_YEAR, ty);
  let month = clamp(Math.round(parts.month), 1, 12);
  if (year === ty && month > tm) month = tm;
  let day = clamp(Math.round(parts.day), 1, daysInMonth(year, month));
  if (year === ty && month === tm && day > td) day = td;
  return { year, month, day };
}
export const parseBirth = (value: string): BirthParts | null => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return match ? { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) } : null;
};

/** Default wheel position: 1 January, 30 years ago (an adult date nobody is assumed to have). */
export const defaultBirth = (today: string): BirthParts => ({ year: Number(today.slice(0, 4)) - 30, month: 1, day: 1 });

/**
 * Next birthday on or after `today` (Feb 29 is celebrated on 1 March in non-leap years — the same rule
 * `ageOnDay` uses for maturity) and the age reached that day. `isToday` when it falls on `today`.
 */
export function nextBirthday(birth: string, today: string): { day: string; turning: number; isToday: boolean } | null {
  const b = parseBirth(birth), t = parseBirth(today);
  if (!b || !t || birth > today) return null;
  const on = (year: number) => b.month === 2 && b.day === 29 && !isLeapYear(year) ? birthKey(year, 3, 1) : birthKey(year, b.month, b.day);
  let year = t.year;
  if (on(year) < today) year += 1;
  return { day: on(year), turning: year - b.year, isToday: on(year) === today };
}

// ---------------------------------------------------------------------------
// Goal and experience → the existing profile values (no new goal system)

export const GOAL_OPTIONS = [
  { key: 'lose', title: 'Lose weight', detail: 'A gentle calorie deficit with steady training.', fitnessGoal: 'Lose weight' },
  { key: 'muscle', title: 'Build muscle', detail: 'A small calorie surplus and progressive strength work.', fitnessGoal: 'Gain muscle' },
  { key: 'fitter', title: 'Get fitter', detail: 'Train consistently and eat around maintenance.', fitnessGoal: 'Improve general fitness' },
  { key: 'discipline', title: 'Build discipline', detail: 'Daily habits first. Training and food follow.', fitnessGoal: 'Build healthy habits' },
] as const;
export type GoalKey = typeof GOAL_OPTIONS[number]['key'];
/** `profile.fitness_goal` text read by `parseGoal` (lose / gain / performance / habits). */
export const fitnessGoalFor = (key: GoalKey) => GOAL_OPTIONS.find(option => option.key === key)!.fitnessGoal;
/** `profile.growth_goals`: the discipline choice keeps its existing growth-goal label. */
export const growthGoalsFor = (key: GoalKey) => key === 'discipline' ? 'Build discipline' : '';

export const EXPERIENCE_OPTIONS = [
  { key: 'new', title: 'New to it', detail: 'Little or no regular training so far.', experience: 'Beginner', height: 0.46 },
  { key: 'consistent', title: 'Consistent', detail: 'Training regularly for about 6 months to 2 years.', experience: 'Intermediate', height: 0.74 },
  { key: 'experienced', title: 'Experienced', detail: 'Training regularly for more than 2 years.', experience: 'Advanced', height: 1 },
] as const;
export type ExperienceKey = typeof EXPERIENCE_OPTIONS[number]['key'];
/** `profile.experience`, the existing Beginner / Intermediate / Advanced model. */
export const experienceFor = (key: ExperienceKey) => EXPERIENCE_OPTIONS.find(option => option.key === key)!.experience;

// ---------------------------------------------------------------------------
// Profile name (the redesigned flow has no name question)

/** Display name from the signed-in identity; editable later in Profile. Never empty. */
export function onboardingName(identity: { firstName?: string | null; fullName?: string | null; username?: string | null; email?: string | null }, fallback: string) {
  const candidates = [identity.firstName, identity.fullName, identity.username, identity.email?.split('@')[0]];
  for (const candidate of candidates) {
    const value = candidate?.trim();
    if (value) return value.slice(0, 60);
  }
  return fallback;
}
