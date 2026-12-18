import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { clampHomeDay, homeDaySelectable, homeEarliestDay } from '../src/core/homeWeek';
import { birthEligibility } from '../src/core/authMode';
import { ageOnDay } from '../shared/ageEligibility';

const read = (path: string) => readFileSync(path, 'utf8');
const today = '2026-11-27';

describe('Home calendar selection', () => {
  it('keeps the dashboard within its recent-day data window', () => {
    expect(homeEarliestDay(today)).toBe('2026-10-28');
    expect(homeDaySelectable('2026-10-28', today)).toBe(true);
    expect(homeDaySelectable('2026-10-27', today)).toBe(false);
    expect(homeDaySelectable('2026-11-28', today)).toBe(false);
    expect(clampHomeDay('2026-09-01', today)).toBe('2026-10-28');
    expect(clampHomeDay('2027-01-01', today)).toBe(today);
  });
  it('replaces the week strip with shared month and year entry points', () => {
    const home = read('src/app/(tabs)/index.tsx');
    expect(home).toContain('<CalendarButtons onYear={openYear} onMonth={openMonth}');
    expect(home).toContain('<MonthCalendarSheet');
    expect(home).toContain('<YearCalendarSheet');
    expect(home).not.toContain('<WeekArrow');
    expect(home).not.toContain('<DayPills');
    expect(home).toContain('homeDaySelectable(day, today)');
  });
});

describe('small UI refinements', () => {
  it('outlines the pale Volt Light workout key so it stays visible on white', () => {
    expect(read('src/app/(tabs)/index.tsx')).toContain('borderWidth: p.light && color === p.q3 ? 1 : 0');
  });
  it('outlines unselected habit category cards with a softer border', () => {
    expect(read('src/ui/HabitEditor.tsx')).toContain('borderColor: on ? p.text : p.borderStrong, backgroundColor: p.c8');
  });
  it('slides the Sign up / Log in pill instead of jumping', () => {
    const auth = read('src/ui/auth.tsx');
    expect(auth).toContain('useSegmentThumb(mode === ');
    expect(auth).toContain('thumbStyle: thumb');
  });
});

describe('onboarding step 1', () => {
  const onboarding = read('src/app/onboarding.tsx');
  it('shows exactly one age message', () => {
    const steps = read('src/ui/onboarding/steps.tsx');
    expect(steps).toContain("{!adult ? localize('You must be at least 18 years old to continue.', language) : ageSentence(language, next, locale)}");
    expect(onboarding).toContain('continueDisabled={!answered}');
    expect(birthEligibility('2010-02-02', '2026-11-27', ageOnDay)).toBe('underage');
    expect(birthEligibility('2000-02-02', '2026-11-27', ageOnDay)).toBe('adult');
  });
  it('drops the guest-data pill and banner but keeps one restore entry (the only pre-profile path)', () => {
    expect(onboarding).not.toContain('Guest data');
    expect(onboarding).not.toContain('History from before sign-in');
    expect(onboarding).not.toContain('/cloud-sync');
    expect(read('src/app/cloud-sync.tsx')).not.toContain('Restore your data');
  });
});
