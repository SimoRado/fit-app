/// <reference types="vite/client" />
import { describe, expect, it } from 'vitest';
import { convexTest } from 'convex-test';
import schema from '../convex/schema';
import { api } from '../convex/_generated/api';
import { PRIVACY_VERSION, TERMS_VERSION } from '../shared/legalVersions';

const modules = import.meta.glob('../convex/**/*.{ts,js}');
const profile = { id: 'profile-1', name: 'Alice', birth_date: '1990-05-10', height_cm: 170, start_weight: 75, target_weight: null, experience: 'Beginner', fitness_goal: 'Health', growth_goals: '', language: 'en', completed_at: '2026-11-04T00:00:00.000Z' };
const weight = { id: 'entry-1', owner_id: profile.id, day: '2026-11-04', kg: 80, note: '', created_at: '2026-11-04T00:00:00.000Z' };
const op = (n: number) => n.toString(16).padStart(32, '0');
const pageArgs = { paginationOpts: { numItems: 50, cursor: null } };

describe('Convex ownership', () => {
  it('rejects private synchronization reads and writes without a verified identity', async () => {
    const t = convexTest(schema, modules);
    await expect(t.query(api.sync.page, pageArgs)).rejects.toThrow('Authentication required');
    await expect(t.query(api.identity.current, {})).rejects.toThrow('Authentication required');
    await expect(t.mutation(api.sync.apply, { kind: 'weights', clientId: weight.id, payload: JSON.stringify(weight), expectedRevision: 0, operationId: op(1), expectedSubject: 'user_A' })).rejects.toThrow('Authentication required');
  });

  it('isolates synchronized records by authenticated subject', async () => {
    const t = convexTest(schema, modules);
    const alice = t.withIdentity({ subject: 'user_A', issuer: 'https://clerk.example' });
    const bob = t.withIdentity({ subject: 'user_B', issuer: 'https://clerk.example' });
    const agreement = { birthDate: profile.birth_date, timeZone: 'Africa/Casablanca', termsVersion: TERMS_VERSION, privacyVersion: PRIVACY_VERSION, agreed: true, healthSyncAuthorized: true };
    await expect(alice.mutation(api.sync.apply, { kind: 'weights', clientId: weight.id, payload: JSON.stringify(weight), expectedRevision: 0, operationId: op(1), expectedSubject: 'user_A' })).rejects.toThrow('Adult eligibility and Terms acceptance required');
    await alice.mutation(api.eligibility.accept, agreement);
    await bob.mutation(api.eligibility.accept, agreement);
    expect(await alice.query(api.eligibility.current, {})).toMatchObject({ adult: true, termsVersion: TERMS_VERSION, privacyVersion: PRIVACY_VERSION });
    await alice.mutation(api.sync.apply, { kind: 'profile', clientId: profile.id, payload: JSON.stringify(profile), expectedRevision: 0, operationId: op(2), expectedSubject: 'user_A' });
    await alice.mutation(api.sync.apply, { kind: 'weights', clientId: weight.id, payload: JSON.stringify(weight), expectedRevision: 0, operationId: op(3), expectedSubject: 'user_A' });
    await bob.mutation(api.sync.apply, { kind: 'profile', clientId: profile.id, payload: JSON.stringify(profile), expectedRevision: 0, operationId: op(1), expectedSubject: 'user_B' });
    await bob.mutation(api.sync.apply, { kind: 'weights', clientId: weight.id, payload: JSON.stringify({ ...weight, kg: 75 }), expectedRevision: 0, operationId: op(2), expectedSubject: 'user_B' });
    expect((await alice.query(api.sync.page, pageArgs)).page).toHaveLength(2);
    expect((await bob.query(api.sync.page, pageArgs)).page).toHaveLength(2);
    await expect(bob.mutation(api.sync.apply, { kind: 'weights', clientId: weight.id, payload: JSON.stringify(weight), expectedRevision: 0, operationId: op(4), expectedSubject: 'user_A' })).rejects.toThrow('Sync account mismatch');
    expect((await alice.query(api.identity.current, {})).subject).toBe('user_A');
  });

  it('rejects underage, invalid and unagreed eligibility attempts on the server', async () => {
    const t = convexTest(schema, modules);
    const user = t.withIdentity({ subject: 'user_C', issuer: 'https://clerk.example' });
    const base = { birthDate: '1990-05-10', timeZone: 'UTC', termsVersion: TERMS_VERSION, privacyVersion: PRIVACY_VERSION, agreed: true, healthSyncAuthorized: true };
    await expect(user.mutation(api.eligibility.accept, { ...base, agreed: false })).rejects.toThrow('Terms acceptance');
    await expect(user.mutation(api.eligibility.accept, { ...base, termsVersion: 'old' })).rejects.toThrow('Terms acceptance');
    await expect(user.mutation(api.eligibility.accept, { ...base, birthDate: '2020-01-01' })).rejects.toThrow('18 and older');
    await expect(user.mutation(api.eligibility.accept, { ...base, birthDate: '2000-02-30' })).rejects.toThrow('Invalid birth date');
    await expect(user.mutation(api.eligibility.accept, { ...base, timeZone: 'Invalid/Zone' })).rejects.toThrow('Invalid time zone');
    await user.mutation(api.eligibility.reject, {});
    expect(await user.query(api.eligibility.current, {})).toMatchObject({ rejected: true, adult: false });
    await expect(user.mutation(api.eligibility.accept, base)).rejects.toThrow('not eligible');
    await expect(user.mutation(api.sync.apply, { kind: 'weights', clientId: weight.id, payload: JSON.stringify(weight), expectedRevision: 0, operationId: op(5), expectedSubject: 'user_C' })).rejects.toThrow('Adult eligibility and Terms acceptance required');
  });
});
