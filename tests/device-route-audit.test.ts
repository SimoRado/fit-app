import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const root = join(process.cwd(), 'src', 'app');
function routes(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap(entry => {
    const path = join(folder, entry.name);
    return entry.isDirectory() ? routes(path) : entry.name.endsWith('.tsx') && entry.name !== '_layout.tsx'
      ? [relative(root, path).split(sep).join('/')]
      : [];
  });
}

const auditedRoutes = [
  '(auth)/forgot-password.tsx', '(auth)/oauth-callback.tsx', '(auth)/reset-password.tsx',
  '(auth)/sign-in.tsx', '(auth)/sign-up.tsx', '(auth)/verify-email.tsx', '(auth)/welcome.tsx',
  '(tabs)/habits.tsx', '(tabs)/index.tsx', '(tabs)/nutrition.tsx', '(tabs)/profile.tsx',
  '(tabs)/progress.tsx', '(tabs)/workouts.tsx',
  'account.tsx', 'admob-testing.tsx', 'age-hold.tsx', 'cloud-sync.tsx', 'delete-account.tsx', 'reauthorize-sync.tsx',
  'habit-form.tsx', 'habit-history.tsx', 'index.tsx', 'legal-agreements.tsx',
  'measurement-form.tsx', 'mission-form.tsx', 'missions.tsx', 'motivation.tsx',
  'onboarding.tsx', 'paywall.tsx', 'premium-test.tsx', 'reminders.tsx',
  'routine-form.tsx', 'weight-form.tsx', 'weight.tsx', 'workout-form.tsx',
];

describe('device compatibility route inventory', () => {
  it('covers every current screen and flags new screens for review', () => {
    expect(routes(root).sort()).toEqual(auditedRoutes.slice().sort());
  });

  it('keeps route layout reactive or delegates to a reviewed shared surface', () => {
    for (const name of auditedRoutes) {
      const source = readFileSync(join(root, name), 'utf8');
      expect(source, name).not.toMatch(/Dimensions\.get\(/);
      expect(source, name).toMatch(/<Page\b|<AuthPage\b|<Redirect\b|<Paywall\b|router\.replace\(/);
    }
  });
});
