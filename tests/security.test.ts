/// <reference types="vite/client" />
import { describe, expect, it } from 'vitest';
import { convexTest } from 'convex-test';
import schema from '../convex/schema';
import { api } from '../convex/_generated/api';
import { visibleCustomerInfo } from '../src/services/subscriptionLogic';
import { adultAgreement } from './eligibilityFixture';

const modules = import.meta.glob('../convex/**/*.{ts,js}');
const date = '2026-11-04';
const createdAt = `${date}T12:00:00.000Z`;
const profile = { id: 'profile-1', name: 'Alice', birth_date: '1995-01-02', height_cm: 170, start_weight: 75, target_weight: null, experience: 'Beginner', fitness_goal: 'Health', growth_goals: '', language: 'en', completed_at: createdAt };
const habit = { id: 'habit-1', owner_id: profile.id, name: 'Walk', description: '', category: 'Fitness', icon: '✓', frequency: 'daily', days: '', weekly_target: 3, start_date: date, archived: 0, reminder_time: null, created_at: createdAt };
const weight = { id: 'weight-1', owner_id: profile.id, day: date, kg: 75, note: '', created_at: createdAt };
const op = (n: number) => n.toString(16).padStart(32, '0');
const setup = () => convexTest(schema, modules);

describe('public Convex function security', () => {
  it('rejects private reads and writes without an identity', async () => {
    const t = setup();
    const calls = [
      () => t.query(api.identity.current, {}), () => t.query(api.profile.current, {}), () => t.mutation(api.profile.save, { clientId: 'p', name: 'A', birthDate: '1990-01-01', heightCm: 170, startWeight: 70, experience: 'Beginner', fitnessGoal: 'Health', growthGoals: '', language: 'en', completedAt: createdAt }),
      () => t.query(api.habits.list, {}), () => t.mutation(api.habits.save, { clientId: 'h', name: 'Walk', description: '', category: 'Fitness', icon: '✓', frequency: 'daily' as const, days: [], weeklyTarget: 3, startDate: date, archived: false, createdAt }),
      () => t.mutation(api.habits.setCompletion, { habitClientId: 'h', day: date, completed: true }),
      () => t.query(api.habits.completions, { habitClientId: 'h' }), () => t.query(api.weights.history, {}),
      () => t.mutation(api.weights.save, { clientId: 'w', day: date, kg: 75, note: '', createdAt }), () => t.mutation(api.weights.remove, { clientId: 'w' }),
      () => t.query(api.records.list, { table: 'workouts' }), () => t.query(api.records.get, { table: 'profiles', clientId: 'p' }),
    ];
    for (const call of calls) await expect(call()).rejects.toThrow('Authentication required');
    expect(await t.query(api.health.ping, {})).toEqual({ ok: true });
  });

  it('isolates versioned sync records across authenticated owners', async () => {
    const t = setup();
    const a = t.withIdentity({ subject: 'user_A', issuer: 'https://clerk.example' });
    const b = t.withIdentity({ subject: 'user_B', issuer: 'https://clerk.example' });
    await a.mutation(api.eligibility.accept, adultAgreement(profile.birth_date));
    await b.mutation(api.eligibility.accept, adultAgreement(profile.birth_date));
    const push = (kind: 'profile' | 'habits' | 'habit_completions', clientId: string, value: object, n: number) => a.mutation(api.sync.apply, { kind, clientId, payload: JSON.stringify(value), expectedRevision: 0, operationId: op(n), expectedSubject: 'user_A' });
    await push('profile', profile.id, profile, 1);
    await push('habits', habit.id, habit, 2);
    const completion = { id: `${habit.id}:${date}`, habit_id: habit.id, day: date, created_at: createdAt };
    await push('habit_completions', completion.id, completion, 3);
    expect(await b.query(api.profile.current, {})).toBeNull();
    expect(await b.query(api.habits.list, {})).toEqual([]);
    expect(await b.query(api.records.get, { table: 'profiles', clientId: profile.id })).toBeNull();
    expect((await b.query(api.sync.page, { paginationOpts: { numItems: 50, cursor: null } })).page).toEqual([]);
    expect((await a.query(api.sync.page, { paginationOpts: { numItems: 50, cursor: null } })).page).toHaveLength(3);
    await expect(b.mutation(api.sync.apply, { kind: 'habits', clientId: 'another', payload: JSON.stringify(habit), expectedRevision: 0, operationId: op(4), expectedSubject: 'user_A' })).rejects.toThrow('Sync account mismatch');
  });

  it('returns validation and quota outcomes without losing the outbox operation', async () => {
    const t = setup();
    const a = t.withIdentity({ subject: 'user_A', issuer: 'https://clerk.example' });
    await a.mutation(api.eligibility.accept, adultAgreement(profile.birth_date));
    const invalid = { ...weight, kg: -1 };
    expect(await a.mutation(api.sync.apply, { kind: 'weights', clientId: invalid.id, payload: JSON.stringify(invalid), expectedRevision: 0, operationId: op(5), expectedSubject: 'user_A' })).toMatchObject({ status: 'rejected', code: 'invalid_record' });
    expect(await a.query(api.sync.page, { paginationOpts: { numItems: 50, cursor: null } })).toMatchObject({ page: [] });
    await expect(a.mutation(api.profile.save, { clientId: 'p', name: 'A', birthDate: '1990-01-01', heightCm: 170, startWeight: 70, experience: 'Beginner', fitnessGoal: 'Health', growthGoals: '', language: 'en', completedAt: createdAt })).rejects.toThrow('Legacy cloud writes are disabled');
    await expect(a.mutation(api.habits.save, { clientId: 'h', name: 'Walk', description: '', category: 'Fitness', icon: '✓', frequency: 'daily', days: [], weeklyTarget: 3, startDate: date, archived: false, createdAt })).rejects.toThrow('Legacy cloud writes are disabled');
    await expect(a.mutation(api.weights.save, { clientId: 'w', day: date, kg: 75, note: '', createdAt })).rejects.toThrow('Legacy cloud writes are disabled');
  });

  it('bounds the unused legacy record list while preserving small historic reads', async () => {
    const t = setup();
    const a = t.withIdentity({ subject: 'user_A', issuer: 'https://clerk.example' });
    await a.mutation(api.eligibility.accept, adultAgreement(profile.birth_date));
    const owner = await t.run(async ctx => (await ctx.db.query('eligibility').first())!.owner);
    await t.run(async ctx => {
      await ctx.db.insert('weights', { clientId: weight.id, owner, day: date, kg: 75, note: '', createdAt, updatedAt: Date.now() });
      for (let i = 0; i < 500; i++) await ctx.db.insert('weights', { clientId: `extra-${i}`, owner, day: date, kg: 75, note: '', createdAt, updatedAt: Date.now() });
    });
    await expect(a.query(api.records.list, { table: 'weights' })).rejects.toThrow('Legacy record list is too large');
    await expect(a.query(api.weights.history, {})).rejects.toThrow('Legacy weight history is too large');
  });
});

describe('account switch presentation', () => {
  it('suppresses old CustomerInfo immediately when Clerk changes or signs out', () => {
    const aliceInfo = { entitlements: { active: { premium: {} } } };
    expect(visibleCustomerInfo(aliceInfo, 'user_B', 'user_A')).toBeNull();
    expect(visibleCustomerInfo(aliceInfo, null, 'user_A')).toBeNull();
    expect(visibleCustomerInfo(aliceInfo, 'user_A', 'user_A')).toBe(aliceInfo);
  });
});
