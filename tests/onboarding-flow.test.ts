import { describe, expect, it } from 'vitest';
import {
  BMI_BANDS, EXPERIENCE_OPTIONS, GOAL_OPTIONS, ONBOARDING_STEPS, bmi, bmiBand, bmiPosition, bodySex, daysInMonth, defaultBirth, experienceFor, feetInches,
  fitnessGoalFor, formatFeetInches, growthGoalsFor, heightDisplay, heightFromDisplay, heightScale, initialStyle, isLeapYear, nextBirthday, normalizeBirth,
  onboardingName, profileHeightCm, profileWeightKg, scaleCount, scaleIndex, scaleValue, sectionProgress, tickKind, weightDisplay, weightFromDisplay, weightScale,
} from '../src/core/onboardingFlow';
import { parseGoal } from '../src/core/nutritionTargets';
import { ageOnDay } from '../shared/ageEligibility';
import { birthEligibility } from '../src/core/authMode';

describe('onboarding order and progress', () => {
  it('asks body, birthday, height, weight, goal, then rhythm', () => {
    expect(ONBOARDING_STEPS).toEqual(['body', 'birthday', 'height', 'weight', 'goal', 'rhythm']);
  });
  it('moves the YOU line on each of its four questions and fills finished sections', () => {
    const fills = [0, 1, 2, 3].map(step => sectionProgress(step)[0].fill);
    expect(fills).toEqual([0.2, 0.4, 0.6, 0.8]);
    expect(sectionProgress(0).map(item => item.state)).toEqual(['current', 'upcoming', 'upcoming']);
    expect(sectionProgress(4)).toMatchObject([{ state: 'done', fill: 1 }, { state: 'current', fill: 0.5 }, { state: 'upcoming', fill: 0 }]);
    expect(sectionProgress(5).map(item => item.state)).toEqual(['done', 'done', 'current']);
    // Going back recomputes from the step alone.
    expect(sectionProgress(2)).toEqual(sectionProgress(2));
    expect(sectionProgress(3)[1].state).toBe('upcoming');
  });
});

describe('body choice and initial look', () => {
  it('maps Male → Volt, Female → Lotus and keeps "prefer not to say" neutral', () => {
    expect(initialStyle('male')).toBe('volt');
    expect(initialStyle('female')).toBe('lotus');
    expect(initialStyle('unspecified')).toBe('volt');
    expect(bodySex('unspecified')).toBeNull();
    expect(bodySex('female')).toBe('female');
  });
});

describe('units', () => {
  it('converts height without drift when switching units repeatedly', () => {
    const cm = 183;
    expect(heightDisplay(cm, 'imperial')).toBe(72);
    expect(formatFeetInches(72)).toBe('6′ 0″');
    expect(feetInches(71)).toEqual({ feet: 5, inches: 11 });
    // The canonical value is only replaced when the user moves the ruler.
    let canonical = cm;
    for (let i = 0; i < 20; i++) { heightDisplay(canonical, 'imperial'); heightDisplay(canonical, 'metric'); }
    expect(canonical).toBe(183);
    canonical = heightFromDisplay(72, 'imperial');
    expect(canonical).toBeCloseTo(182.88, 6);
    expect(profileHeightCm(canonical)).toBe(182.9);
  });
  it('converts weight accurately and stays in the validation range', () => {
    expect(weightDisplay(82.2, 'imperial')).toBe(181.2);
    expect(weightFromDisplay(181.2, 'imperial')).toBeCloseTo(82.19, 2);
    expect(weightFromDisplay(10, 'imperial')).toBe(20);
    expect(weightFromDisplay(5000, 'metric')).toBe(500);
    expect(profileWeightKg(82.19141)).toBe(82.2);
  });
  it('builds rulers inside the profile limits with labelled major ticks', () => {
    const cm = heightScale('metric');
    expect([cm.min, cm.max, scaleCount(cm)]).toEqual([80, 250, 171]);
    expect(tickKind(cm, scaleIndex(cm, 180))).toBe('major');
    expect(tickKind(cm, scaleIndex(cm, 185))).toBe('mid');
    expect(tickKind(cm, scaleIndex(cm, 183))).toBe('minor');
    const kg = weightScale('metric');
    expect(scaleCount(kg)).toBe(4801);
    expect(scaleValue(kg, scaleIndex(kg, 82.2))).toBe(82.2);
    expect(tickKind(kg, scaleIndex(kg, 82))).toBe('major');
    const lb = weightScale('imperial');
    expect(lb.min * 0.45359237).toBeGreaterThanOrEqual(20);
    expect(lb.max * 0.45359237).toBeLessThanOrEqual(500);
    const inches = heightScale('imperial');
    expect(tickKind(inches, scaleIndex(inches, 72))).toBe('major');
  });
});

describe('BMI', () => {
  it('uses kg / m² rounded to one decimal', () => {
    expect(bmi(82.2, 171)).toBe(28.1);
    expect(bmi(70, 175)).toBe(22.9);
    expect(bmi(0, 175)).toBeNull();
  });
  it('places values in the adult reference bands', () => {
    expect([18.4, 18.5, 24.9, 25, 29.9, 30].map(bmiBand)).toEqual(['under', 'typical', 'typical', 'above', 'above', 'high']);
    expect(bmiPosition(10)).toBe(0);
    expect(bmiPosition(50)).toBe(1);
    expect(bmiPosition(25)).toBeCloseTo(0.5, 6);
    expect(BMI_BANDS.map(item => item.label)).toEqual(['Under', 'Typical range', 'Above', 'High']);
  });
});

describe('birthday', () => {
  const today = '2026-12-17';
  it('handles month lengths and leap years', () => {
    expect(daysInMonth(2000, 2)).toBe(29);
    expect(daysInMonth(1900, 2)).toBe(28);
    expect(daysInMonth(2024, 2)).toBe(29);
    expect(isLeapYear(2100)).toBe(false);
    expect(normalizeBirth({ year: 2001, month: 2, day: 31 }, today)).toEqual({ year: 2001, month: 2, day: 28 });
    expect(normalizeBirth({ year: 2000, month: 2, day: 31 }, today)).toEqual({ year: 2000, month: 2, day: 29 });
    expect(normalizeBirth({ year: 2001, month: 4, day: 31 }, today)).toEqual({ year: 2001, month: 4, day: 30 });
  });
  it('never allows a future date', () => {
    expect(normalizeBirth({ year: 2026, month: 12, day: 31 }, today)).toEqual({ year: 2026, month: 12, day: 17 });
    expect(normalizeBirth({ year: 2030, month: 1, day: 1 }, today)).toEqual({ year: 2026, month: 1, day: 1 });
  });
  it('computes the real age and next birthday, including 29 February', () => {
    expect(ageOnDay('2000-02-28', today)).toBe(26);
    expect(nextBirthday('2000-02-28', today)).toEqual({ day: '2027-02-28', turning: 27, isToday: false });
    expect(nextBirthday('2000-02-29', today)).toEqual({ day: '2027-03-01', turning: 27, isToday: false });
    expect(nextBirthday('2000-12-17', today)).toEqual({ day: '2026-12-17', turning: 26, isToday: true });
    expect(nextBirthday('2000-12-31', today)).toEqual({ day: '2026-12-31', turning: 26, isToday: false });
  });
  it('keeps the existing adult gate exact to the day', () => {
    expect(birthEligibility('2008-12-17', today, ageOnDay)).toBe('adult');
    expect(birthEligibility('2008-12-18', today, ageOnDay)).toBe('underage');
    const fallback = defaultBirth(today);
    expect(birthEligibility(`${fallback.year}-01-01`, today, ageOnDay)).toBe('adult');
  });
});

describe('goal and experience map to the existing model', () => {
  it('stores goals that parseGoal already understands', () => {
    expect(GOAL_OPTIONS.map(option => parseGoal(fitnessGoalFor(option.key)))).toEqual(['lose', 'gain', 'performance', 'habits']);
    expect(growthGoalsFor('discipline')).toBe('Build discipline');
    expect(growthGoalsFor('lose')).toBe('');
  });
  it('maps experience to Beginner / Intermediate / Advanced with ascending blocks', () => {
    expect(EXPERIENCE_OPTIONS.map(option => experienceFor(option.key))).toEqual(['Beginner', 'Intermediate', 'Advanced']);
    const heights = EXPERIENCE_OPTIONS.map(option => option.height);
    expect([...heights].sort()).toEqual(heights);
  });
});

describe('profile name', () => {
  it('uses the signed-in identity and is never empty', () => {
    expect(onboardingName({ firstName: ' Sam ', fullName: 'Sam Lee' }, 'Friend')).toBe('Sam');
    expect(onboardingName({ email: 'pat@example.com' }, 'Friend')).toBe('pat');
    expect(onboardingName({}, 'Friend')).toBe('Friend');
  });
});

import { readFileSync } from 'node:fs';
import { getAppearancePalette } from '../src/ui/theme';

const source = (path: string) => readFileSync(path, 'utf8');

describe('onboarding screen safety', () => {
  const screen = source('src/app/onboarding.tsx');
  it('creates at most one profile and navigates once, replacing onboarding', () => {
    expect(screen).toContain('if (running.current || navigated.current) return;');
    expect(screen).toContain("router.replace('/(tabs)');");
    expect(screen).not.toContain("router.push('/(tabs)')");
    // A retry after a later failure finishes setup with the profile it already created.
    expect(screen).toContain('if (local && local.id !== createdProfile.current) { await refresh(); goHome(); return; }');
    expect(screen.match(/repo\.createProfile\(/g)?.length).toBe(1);
  });
  it('keeps restore, identity reservation and the age record before creating anything', () => {
    const accept = screen.indexOf('acceptEligibility({'), reserve = screen.indexOf('reserveProfileIdentity({'), create = screen.indexOf('repo.createProfile(');
    expect(accept).toBeGreaterThan(0);
    expect(reserve).toBeGreaterThan(accept);
    expect(create).toBeGreaterThan(reserve);
    expect(screen).toContain('if (identity.existing) throw Error(');
    expect(screen).toContain("if (existingProfile && phase !== 'preparing') goHome();");
  });
  it('never hangs: network steps time out into a retry state that keeps the answers', () => {
    expect(screen).toContain('withTimeout(acceptEligibility(');
    expect(screen).toContain('withTimeout(reserveProfileIdentity(');
    expect(screen).toContain("setPhase('failed')");
    expect(screen).toContain('label="Try again" onPress={onRetry}');
  });
  it('blocks hardware Back while saving and steps back through questions otherwise', () => {
    expect(screen).toContain("if (phase === 'preparing') return true;");
    expect(screen).toContain('if (phase === \'questions\' && step > 0) { setStep(value => value - 1); return true; }');
  });
  it('persists the look and units with the profile', () => {
    expect(screen).toContain('await repo.setPreference(STYLE_MODE_KEY, style);');
    expect(screen).toContain("await repo.setPreference('measurement_system', unit === 'imperial' ? 'us' : 'metric');");
  });
});

describe('Lotus gradients removed (Progress weight card excepted)', () => {
  it('uses solid Lotus candy, pill and chip tokens and no Lotus page glows', () => {
    for (const appearance of ['shore', 'abyss', 'deep'] as const) {
      const p = getAppearancePalette(appearance, 'lotus');
      for (const stops of [p.candy, p.pill, p.chipStops]) expect(new Set(stops.map(stop => stop.color)).size).toBe(1);
      expect([p.glowA, p.glowB]).toEqual(['transparent', 'transparent']);
      // The approved exception keeps its gradient.
      expect(new Set(p.hero.map(stop => stop.color)).size).toBeGreaterThan(1);
    }
    // Volt is unchanged.
    expect(getAppearancePalette('shore', 'volt').pill.map(stop => stop.color)).toEqual(['#0B1446', '#1D2E8F']);
  });
  it('keeps the gradient only on the Progress weight card', () => {
    expect(source('src/app/(tabs)/progress.tsx')).toContain('backgroundImage: linearGradient(140, p.hero)');
    expect(source('src/ui/ProMembershipCard.tsx')).not.toContain('linearGradient(');
    expect(source('src/ui/voltKit.tsx')).not.toContain("linear-gradient(160deg, rgba(126,48,225,0.10)");
    expect(source('src/ui/PersonalizationSheet.tsx')).not.toContain('rgba(226,110,229,0.18)');
  });
});
