/// <reference types="vite/client" />
import { describe, expect, it } from 'vitest';
import { convexTest } from 'convex-test';
import schema from '../convex/schema';
import { api } from '../convex/_generated/api';
import { visibleCustomerInfo } from '../src/services/subscriptionLogic';
import { adultAgreement } from './eligibilityFixture';

const modules = import.meta.glob('../convex/**/*.{ts,js}');
const profileA = { id: 'profile-a', name: 'Alice', birth_date: '1995-01-02', height_cm: 170, start_weight: 75, target_weight: null, experience: 'Beginner', fitness_goal: 'Health', growth_goals: '', language: 'en', completed_at: '2026-11-04T12:00:00.000Z' };
const profileB = { ...profileA, id: 'profile-b', name: 'Bob' };
const weightA = { id: 'weight-a', owner_id: profileA.id, day: '2026-11-04', kg: 75, note: '', created_at: '2026-11-04T12:00:00.000Z' };
const weightB = { ...weightA, id: 'weight-b', owner_id: profileB.id, kg: 65 };
const op = (n: number) => n.toString(16).padStart(32, '0');
const pageArgs = { paginationOpts: { numItems: 50, cursor: null } };
const setup = () => convexTest(schema, modules);

describe('public Convex function security', () => {
  it('rejects private synchronization reads and writes without an identity', async () => {
    const t = setup();
    const calls = [
      () => t.query(api.identity.current, {}),
      () => t.query(api.eligibility.current, {}),
      () => t.query(api.sync.page, pageArgs),
      () => t.mutation(api.sync.apply, { kind: 'weights', clientId: weightA.id, payload: JSON.stringify(weightA), expectedRevision: 0, operationId: op(1), expectedSubject: 'user_A' }),
    ];
    for (const call of calls) await expect(call()).rejects.toThrow('Authentication required');
    expect(await t.query(api.health.ping, {})).toEqual({ ok: true });
  });

  it('isolates versioned sync records across authenticated owners', async () => {
    const t = setup();
    const a = t.withIdentity({ subject: 'user_A', issuer: 'https://clerk.example' });
    const b = t.withIdentity({ subject: 'user_B', issuer: 'https://clerk.example' });
    await a.mutation(api.eligibility.accept, adultAgreement(profileA.birth_date));
    await b.mutation(api.eligibility.accept, adultAgreement(profileB.birth_date));
    await a.mutation(api.sync.apply, { kind: 'profile', clientId: profileA.id, payload: JSON.stringify(profileA), expectedRevision: 0, operationId: op(1), expectedSubject: 'user_A' });
    await a.mutation(api.sync.apply, { kind: 'weights', clientId: weightA.id, payload: JSON.stringify(weightA), expectedRevision: 0, operationId: op(2), expectedSubject: 'user_A' });
    await b.mutation(api.sync.apply, { kind: 'profile', clientId: profileB.id, payload: JSON.stringify(profileB), expectedRevision: 0, operationId: op(1), expectedSubject: 'user_B' });
    await b.mutation(api.sync.apply, { kind: 'weights', clientId: weightB.id, payload: JSON.stringify(weightB), expectedRevision: 0, operationId: op(2), expectedSubject: 'user_B' });
    const pageA = await a.query(api.sync.page, pageArgs);
    const pageB = await b.query(api.sync.page, pageArgs);
    expect(pageA.page.map(row => row.clientId)).toEqual([profileA.id, weightA.id]);
    expect(pageB.page.map(row => row.clientId)).toEqual([profileB.id, weightB.id]);
    await expect(b.mutation(api.sync.apply, { kind: 'weights', clientId: weightA.id, payload: JSON.stringify(weightA), expectedRevision: 0, operationId: op(3), expectedSubject: 'user_A' })).rejects.toThrow('Sync account mismatch');
    expect((await a.query(api.identity.current, {})).subject).toBe('user_A');
  });

  it('rejects malformed sync payloads without writing records', async () => {
    const t = setup();
    const a = t.withIdentity({ subject: 'user_A', issuer: 'https://clerk.example' });
    await a.mutation(api.eligibility.accept, adultAgreement(profileA.birth_date));
    const invalid = { ...weightA, kg: -1 };
    expect(await a.mutation(api.sync.apply, { kind: 'weights', clientId: invalid.id, payload: JSON.stringify(invalid), expectedRevision: 0, operationId: op(5), expectedSubject: 'user_A' })).toMatchObject({ status: 'rejected', code: 'invalid_record' });
    expect((await a.query(api.sync.page, pageArgs)).page).toEqual([]);
  });

  it('bounds page sizes for synchronized records', async () => {
    const t = setup();
    const a = t.withIdentity({ subject: 'user_A', issuer: 'https://clerk.example' });
    await a.mutation(api.eligibility.accept, adultAgreement(profileA.birth_date));
    await expect(a.query(api.sync.page, { paginationOpts: { numItems: 101, cursor: null } })).rejects.toThrow('Page too large');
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
