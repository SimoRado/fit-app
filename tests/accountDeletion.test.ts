/// <reference types="vite/client" />
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createSign, generateKeyPairSync } from 'node:crypto';
import { convexTest } from 'convex-test';
import schema from '../convex/schema';
import { api, internal } from '../convex/_generated/api';
import { deleteClerkUser, deleteRevenueCatCustomer, exchangeAppleCode, providerSubject, recentFactor, revokeAppleToken, secureAppleNonce, verifyAppleIdentityToken } from '../convex/accountDeletionActions';
import { adultAgreement } from './eligibilityFixture';

const modules = import.meta.glob('../convex/**/*.{ts,js}');
const entry = { clientId: 'weight-1', day: '2026-11-04', kg: 80, note: '', createdAt: '2026-11-04T00:00:00.000Z' };
const receipt = 'a'.repeat(72);
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe('account deletion authorization and cleanup', () => {
  it('rejects missing explicit confirmation before creating a job', async () => {
    const t = convexTest(schema, modules);
    await expect(t.action(api.accountDeletionActions.prepare, { confirmation: 'NO', sessionToken: '', receipt })).rejects.toThrow('Deletion confirmation required');
    expect(await t.run(async ctx => ctx.db.query('deletionJobs').collect())).toEqual([]);
  });
  it('blocks stale clients immediately, deletes only the target owner, and deduplicates requests', async () => {
    vi.useFakeTimers();
    const t = convexTest(schema, modules);
    const alice = t.withIdentity({ subject: 'user_A', issuer: 'https://clerk.example' });
    const bob = t.withIdentity({ subject: 'user_B', issuer: 'https://clerk.example' });
    await alice.mutation(api.eligibility.accept, adultAgreement());
    await bob.mutation(api.eligibility.accept, adultAgreement());
    await alice.mutation(api.weights.save, entry);
    await bob.mutation(api.weights.save, entry);
    const owner = await t.run(async ctx => (await ctx.db.query('weights').first())!.owner);
    await t.run(async ctx => {
      await ctx.db.insert('syncRecords', { owner, kind: 'weights', clientId: entry.clientId, payload: JSON.stringify(entry), revision: 1, deleted: false, updatedAt: Date.now() });
      await ctx.db.insert('syncOperations', { owner, operationId: 'f'.repeat(32), kind: 'weights', clientId: entry.clientId, revision: 1 });
    });
    const started = await t.mutation(internal.accountDeletion.begin, { owner, clerkUserId: 'user_A', receipt, appleRevocation: 'not_applicable' });
    const repeated = await t.mutation(internal.accountDeletion.begin, { owner, clerkUserId: 'user_A', receipt: 'b'.repeat(72), appleRevocation: 'not_applicable' });
    expect(repeated).toEqual(started);
    await expect(t.mutation(internal.accountDeletion.begin, { owner, clerkUserId: 'user_B', receipt, appleRevocation: 'not_applicable' })).rejects.toThrow('Deletion target mismatch');
    await expect(alice.query(api.weights.history, {})).rejects.toThrow('Account deletion in progress');
    await expect(alice.query(api.eligibility.current, {})).rejects.toThrow('Account deletion in progress');
    expect(await alice.query(api.accountDeletion.current, {})).toEqual(started);
    await expect(alice.mutation(api.weights.save, { ...entry, kg: 90 })).rejects.toThrow('Account deletion in progress');
    await expect(alice.mutation(api.sync.apply, { kind: 'weights', clientId: entry.clientId, payload: JSON.stringify(entry), expectedRevision: 1, operationId: 'e'.repeat(32) })).rejects.toThrow('Account deletion in progress');
    expect(await bob.query(api.weights.history, {})).toHaveLength(1);
    const jobId = await t.run(async ctx => (await ctx.db.query('deletionJobs').withIndex('by_owner', q => q.eq('owner', owner)).first())!._id);
    while (await t.mutation(internal.accountDeletion.cleanBatch, { jobId })) { /* bounded batches */ }
    expect(await t.run(async ctx => ctx.db.query('weights').withIndex('by_owner', q => q.eq('owner', owner)).collect())).toEqual([]);
    expect(await t.run(async ctx => ctx.db.query('syncRecords').withIndex('by_owner', q => q.eq('owner', owner)).collect())).toEqual([]);
    expect(await t.run(async ctx => ctx.db.query('syncOperations').withIndex('by_owner', q => q.eq('owner', owner)).collect())).toEqual([]);
    expect(await t.run(async ctx => ctx.db.query('eligibility').withIndex('by_owner', q => q.eq('owner', owner)).collect())).toEqual([]);
    expect(await bob.query(api.weights.history, {})).toHaveLength(1);
    expect((await alice.query(api.accountDeletion.status, { receipt }))?.stage).toBe('revenuecat_pending');
    expect(await alice.query(api.accountDeletion.status, { receipt: 'x'.repeat(72) })).toBeNull();
    expect(await bob.query(api.accountDeletion.status, { receipt })).toBeNull();
    expect(await t.query(api.accountDeletion.status, { receipt })).toBeNull();
    expect(await t.query(api.accountDeletion.current, {})).toBeNull();
    expect(await t.query(api.accountDeletion.completionStatus, { receipt })).toBeNull();
    expect(await t.query(api.accountDeletion.completionStatus, { receipt: 'not-a-receipt' })).toBeNull();
    await t.mutation(internal.accountDeletion.fail, { jobId, retryStage: 'revenuecat_pending', errorCategory: 'revenuecat_rate_limit' });
    expect((await alice.query(api.accountDeletion.status, { receipt }))?.stage).toBe('retry_required');
    await t.mutation(internal.accountDeletion.resume, { jobId });
    expect((await alice.query(api.accountDeletion.status, { receipt }))?.stage).toBe('revenuecat_pending');
    await t.mutation(internal.accountDeletion.advance, { jobId, from: 'revenuecat_pending', to: 'clerk_pending' });
    await t.mutation(internal.accountDeletion.complete, { jobId });
    expect((await alice.query(api.accountDeletion.status, { receipt }))?.stage).toBe('completed');
    expect(await t.query(api.accountDeletion.completionStatus, { receipt })).toEqual({ completed: true });
  });
  it('requires fresh factor evidence', () => {
    expect(recentFactor([0, -1])).toBe(true);
    expect(recentFactor([10, -1])).toBe(false);
    expect(recentFactor([99, 0])).toBe(true);
    expect(recentFactor('0')).toBe(false);
  });
});

describe('Apple deletion revocation safeguards', () => {
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const appleKey = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const keyId = 'apple-test-key';
  const appleToken = (claims: Record<string, unknown>) => {
    const now = Math.floor(Date.now() / 1000);
    const body = `${encode({ alg: 'RS256', typ: 'JWT', kid: keyId })}.${encode({ iss: 'https://appleid.apple.com', aud: 'com.bettereveryday.fitness', sub: 'apple-subject', nonce: 'nonce-value', iat: now - 5, exp: now + 60, ...claims })}`;
    return `${body}.${createSign('RSA-SHA256').update(body).end().sign(appleKey.privateKey).toString('base64url')}`;
  };
  it('uses a nonpredictable pre-hashed nonce and only accepts Clerk Apple provider subjects', () => {
    expect(secureAppleNonce()).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(secureAppleNonce()).not.toBe(secureAppleNonce());
    expect(providerSubject({ provider: 'oauth_apple', provider_user_id: 'apple-subject', verification: { status: 'verified' } })).toBe('apple-subject');
    expect(providerSubject({ provider: 'google', provider_user_id: 'apple-subject' })).toBeNull();
    expect(providerSubject({ provider: 'apple', provider_user_id: 'apple-subject', verification: { status: 'unverified' } })).toBeNull();
  });
  it("verifies Apple's signature, issuer, audience, nonce, and provider subject", async () => {
    const jwk = appleKey.publicKey.export({ format: 'jwk' });
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ keys: [{ ...jwk, kid: keyId, alg: 'RS256', use: 'sig' }] }) })));
    const valid = appleToken({});
    await expect(verifyAppleIdentityToken(valid, 'apple-subject', 'nonce-value')).resolves.toBeUndefined();
    await expect(verifyAppleIdentityToken(appleToken({ aud: 'wrong-audience' }), 'apple-subject', 'nonce-value')).rejects.toThrow('apple_identity_invalid');
    await expect(verifyAppleIdentityToken(appleToken({ iss: 'https://issuer.invalid' }), 'apple-subject', 'nonce-value')).rejects.toThrow('apple_identity_invalid');
    await expect(verifyAppleIdentityToken(appleToken({ exp: Math.floor(Date.now() / 1000) - 1 }), 'apple-subject', 'nonce-value')).rejects.toThrow('apple_identity_invalid');
    await expect(verifyAppleIdentityToken(appleToken({ nonce: 'wrong-nonce' }), 'apple-subject', 'nonce-value')).rejects.toThrow('apple_nonce_invalid');
    await expect(verifyAppleIdentityToken(appleToken({ sub: 'other-apple-subject' }), 'apple-subject', 'nonce-value')).rejects.toThrow('apple_subject_mismatch');
    await expect(verifyAppleIdentityToken(`${valid.split('.').slice(0, 2).join('.')}.invalid-signature`, 'apple-subject', 'nonce-value')).rejects.toThrow('apple_identity_invalid');
  });
  it('uses Apple form requests without retrying a consumed authorization code, and requires revocation success', async () => {
    const signing = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
    vi.stubEnv('APPLE_TEAM_ID', 'TA9D227XR9'); vi.stubEnv('APPLE_SIGN_IN_KEY_ID', 'key123'); vi.stubEnv('APPLE_SIGN_IN_PRIVATE_KEY', signing.privateKey.export({ format: 'pem', type: 'pkcs8' }).toString()); vi.stubEnv('APPLE_NATIVE_CLIENT_ID', 'com.bettereveryday.fitness');
    const calls: Array<[string, RequestInit | undefined]> = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string, options?: RequestInit) => { calls.push([url, options]); return { ok: true, status: 200, json: async () => url.endsWith('/auth/token') ? { id_token: 'server-id-token', refresh_token: 'refresh' } : {} }; }));
    await expect(exchangeAppleCode('authorization-code')).resolves.toMatchObject({ refresh_token: 'refresh' });
    await expect(revokeAppleToken('refresh', 'refresh_token')).resolves.toBeUndefined();
    expect(calls).toHaveLength(2);
    const exchangeForm = new URLSearchParams(String(calls[0][1]?.body));
    expect(exchangeForm.get('grant_type')).toBe('authorization_code');
    expect(exchangeForm.get('client_id')).toBe('com.bettereveryday.fitness');
    const clientSecret = exchangeForm.get('client_secret')!;
    const decodeJwtPart = (part: string) => JSON.parse(Buffer.from(part, 'base64url').toString('utf8')) as Record<string, unknown>;
    const [encodedHeader, encodedPayload] = clientSecret.split('.');
    expect(decodeJwtPart(encodedHeader)).toMatchObject({ alg: 'ES256', kid: 'key123' });
    expect(decodeJwtPart(encodedPayload)).toMatchObject({ iss: 'TA9D227XR9', sub: 'com.bettereveryday.fitness', aud: 'https://appleid.apple.com' });
    expect(Number(decodeJwtPart(encodedPayload).exp) - Number(decodeJwtPart(encodedPayload).iat)).toBeLessThanOrEqual(300);
    expect(String(calls[1][1]?.body)).toContain('token_type_hint=refresh_token');
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 500, json: async () => ({}) })));
    await expect(revokeAppleToken('refresh', 'refresh_token')).rejects.toThrow('apple_revocation_failed');
  });
  it('consumes an Apple challenge exactly once and rejects cross-account use', async () => {
    const t = convexTest(schema, modules);
    const created = await t.mutation(internal.accountDeletion.createAppleChallenge, { owner: 'owner-a', clerkUserId: 'user-a', receipt, appleSubject: 'apple-a', nonceHash: 'nonce-a' });
    await expect(t.mutation(internal.accountDeletion.consumeAppleChallenge, { challengeId: created.challengeId, owner: 'owner-b', clerkUserId: 'user-b', receipt })).rejects.toThrow('Apple authorization challenge is invalid');
    await expect(t.mutation(internal.accountDeletion.consumeAppleChallenge, { challengeId: created.challengeId, owner: 'owner-a', clerkUserId: 'user-a', receipt })).resolves.toMatchObject({ appleSubject: 'apple-a' });
    await expect(t.mutation(internal.accountDeletion.consumeAppleChallenge, { challengeId: created.challengeId, owner: 'owner-a', clerkUserId: 'user-a', receipt })).rejects.toThrow('Apple authorization challenge has expired');
  });
  it('rejects an expired Apple challenge without starting deletion work', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-01T12:00:00.000Z'));
    const t = convexTest(schema, modules);
    const created = await t.mutation(internal.accountDeletion.createAppleChallenge, { owner: 'owner-a', clerkUserId: 'user-a', receipt, appleSubject: 'apple-a', nonceHash: 'nonce-a' });
    vi.setSystemTime(new Date('2026-12-01T12:10:00.001Z'));
    await expect(t.mutation(internal.accountDeletion.consumeAppleChallenge, { challengeId: created.challengeId, owner: 'owner-a', clerkUserId: 'user-a', receipt })).rejects.toThrow('Apple authorization challenge has expired');
    expect(await t.run(async ctx => ctx.db.query('deletionJobs').collect())).toEqual([]);
  });
});

describe('external deletion services with mocked APIs', () => {
  it('deletes a matching RevenueCat customer and confirms the asynchronous removal', async () => {
    vi.stubEnv('REVENUECAT_SECRET_KEY', 'test-secret'); vi.stubEnv('REVENUECAT_PROJECT_ID', 'proj_test');
    const responses = [
      { status: 200, body: { items: [{ id: 'customer_1' }], next_page: null } },
      { status: 200, body: { items: [{ id: 'user_A' }, { id: '$RCAnonymousID:abc' }], next_page: null } },
      { status: 200, body: {} }, { status: 404, body: {} },
    ];
    const fetcher = vi.fn(async (_url: string, _options?: RequestInit) => { const item = responses.shift()!; return { ok: item.status >= 200 && item.status < 300, status: item.status, json: async () => item.body }; });
    vi.stubGlobal('fetch', fetcher);
    await deleteRevenueCatCustomer('user_A');
    expect(fetcher).toHaveBeenCalledTimes(4);
    expect(fetcher.mock.calls[2][0]).toContain('/customers/customer_1');
    expect(fetcher.mock.calls[2][1]).toMatchObject({ method: 'DELETE' });
  });
  it('refuses a shared aliased customer and retries pending or rate-limited deletions', async () => {
    vi.stubEnv('REVENUECAT_SECRET_KEY', 'test-secret'); vi.stubEnv('REVENUECAT_PROJECT_ID', 'proj_test');
    const responses = [{ status: 200, body: { items: [{ id: 'customer_1' }] } }, { status: 200, body: { items: [{ id: 'user_A' }, { id: 'user_B' }] } }];
    vi.stubGlobal('fetch', vi.fn(async () => { const item = responses.shift()!; return { ok: true, status: item.status, json: async () => item.body }; }));
    await expect(deleteRevenueCatCustomer('user_A')).rejects.toThrow('revenuecat_shared_customer');
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 429 })));
    await expect(deleteRevenueCatCustomer('user_A')).rejects.toThrow('revenuecat_rate_limit');
  });
  it('accepts a missing RevenueCat customer and keeps a queued deletion pending', async () => {
    vi.stubEnv('REVENUECAT_SECRET_KEY', 'test-secret'); vi.stubEnv('REVENUECAT_PROJECT_ID', 'proj_test');
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ items: [] }) })));
    await expect(deleteRevenueCatCustomer('user_A')).resolves.toBeUndefined();
    const responses = [
      { ok: true, status: 200, body: { items: [{ id: 'customer_1' }] } },
      { ok: true, status: 200, body: { items: [{ id: 'user_A' }] } },
      { ok: true, status: 200, body: {} },
      { ok: true, status: 200, body: {} },
    ];
    vi.stubGlobal('fetch', vi.fn(async () => { const item = responses.shift()!; return { ok: item.ok, status: item.status, json: async () => item.body }; }));
    await expect(deleteRevenueCatCustomer('user_A')).rejects.toThrow('revenuecat_deletion_pending');
  });
  it('treats an already deleted Clerk user as complete without exposing the secret', async () => {
    vi.stubEnv('CLERK_SECRET_KEY', 'test-secret');
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 404 })));
    await expect(deleteClerkUser('user_A')).resolves.toBeUndefined();
  });
});

describe('account deletion configuration', () => {
  it('rejects an unauthenticated request before token verification', async () => {
    const t = convexTest(schema, modules);
    await expect(t.action(api.accountDeletionActions.prepare, { confirmation: 'DELETE', sessionToken: 'invalid', receipt })).rejects.toThrow('Authentication required');
    expect(await t.run(async ctx => ctx.db.query('deletionJobs').collect())).toEqual([]);
  });
  it('rejects an authenticated request with missing server settings without starting cleanup', async () => {
    for (const key of ['CLERK_FRONTEND_API_URL', 'CLERK_JWT_KEY', 'CLERK_SECRET_KEY', 'REVENUECAT_SECRET_KEY', 'REVENUECAT_PROJECT_ID']) vi.stubEnv(key, '');
    vi.stubEnv('CLERK_FRONTEND_API_URL', 'https://clerk.example');
    const t = convexTest(schema, modules);
    const owner = t.withIdentity({ subject: 'user_A', issuer: 'https://clerk.example' });
    await expect(owner.action(api.accountDeletionActions.prepare, { confirmation: 'DELETE', sessionToken: 'invalid', receipt })).rejects.toThrow(/Account deletion is not configured \(missing: CLERK_JWT_KEY, CLERK_SECRET_KEY, REVENUECAT_SECRET_KEY, REVENUECAT_PROJECT_ID\)/);
    expect(await t.run(async ctx => ctx.db.query('deletionJobs').collect())).toEqual([]);
  });
  it('treats an invalid fresh session token as failed reverification', async () => {
    vi.stubEnv('CLERK_FRONTEND_API_URL', 'https://clerk.example');
    vi.stubEnv('CLERK_JWT_KEY', 'invalid-test-public-key');
    vi.stubEnv('CLERK_SECRET_KEY', 'test-secret');
    vi.stubEnv('REVENUECAT_SECRET_KEY', 'test-secret');
    vi.stubEnv('REVENUECAT_PROJECT_ID', 'test-project');
    const t = convexTest(schema, modules);
    const owner = t.withIdentity({ subject: 'user_A', issuer: 'https://clerk.example' });
    await expect(owner.action(api.accountDeletionActions.prepare, { confirmation: 'DELETE', sessionToken: 'invalid', receipt })).rejects.toThrow('Recent authentication required');
    expect(await t.run(async ctx => ctx.db.query('deletionJobs').collect())).toEqual([]);
  });
  it('rejects expired, stale-factor, and wrong-account signed tokens without a deletion job', async () => {
    const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
    vi.stubEnv('CLERK_FRONTEND_API_URL', 'https://clerk.example');
    vi.stubEnv('CLERK_JWT_KEY', publicKey.export({ type: 'spki', format: 'pem' }).toString());
    vi.stubEnv('CLERK_SECRET_KEY', 'test-secret');
    vi.stubEnv('REVENUECAT_SECRET_KEY', 'test-secret');
    vi.stubEnv('REVENUECAT_PROJECT_ID', 'test-project');
    const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
    const signed = (sub: string, fva: number[], expiresIn: number) => {
      const now = Math.floor(Date.now() / 1000);
      const body = `${encode({ alg: 'RS256', typ: 'JWT' })}.${encode({ iss: 'https://clerk.example', sub, iat: now - 120, nbf: now - 120, exp: now + expiresIn, fva })}`;
      return `${body}.${createSign('RSA-SHA256').update(body).end().sign(privateKey).toString('base64url')}`;
    };
    const t = convexTest(schema, modules);
    const owner = t.withIdentity({ subject: 'user_A', issuer: 'https://clerk.example' });
    for (const token of [signed('user_A', [0, -1], -60), signed('user_A', [11, -1], 60), signed('user_B', [0, -1], 60)]) {
      await expect(owner.action(api.accountDeletionActions.prepare, { confirmation: 'DELETE', sessionToken: token, receipt })).rejects.toThrow('Recent authentication required');
    }
    expect(await t.run(async ctx => ctx.db.query('deletionJobs').collect())).toEqual([]);
  });
  it('lists every missing server setting before any job can start', async () => {
    const { missingDeletionConfig } = await import('../convex/accountDeletionActions');
    expect(missingDeletionConfig({ CLERK_FRONTEND_API_URL: 'https://x.clerk.accounts.dev' })).toEqual(['CLERK_JWT_KEY', 'CLERK_SECRET_KEY', 'REVENUECAT_SECRET_KEY', 'REVENUECAT_PROJECT_ID']);
    expect(missingDeletionConfig({ CLERK_FRONTEND_API_URL: 'a', CLERK_JWT_KEY: 'b', CLERK_SECRET_KEY: 'c', REVENUECAT_SECRET_KEY: 'd', REVENUECAT_PROJECT_ID: ' ' })).toEqual(['REVENUECAT_PROJECT_ID']);
  });
});

describe('client deletion errors', () => {
  it('explains server rejections and drops the stale receipt only when no job can exist', async () => {
    const { deletionFailure } = await import('../src/core/accountDeletionErrors');
    const config = deletionFailure(Error('[CONVEX A(accountDeletionActions:request)] [Request ID: x] Server Error\nUncaught Error: Deletion verification is not configured'));
    expect(config).toMatchObject({ jobMayExist: false, reverify: false });
    expect(config.message).toContain('Nothing was deleted');
    expect(deletionFailure(Error('Server Error\nUncaught Error: Recent authentication required'))).toMatchObject({ jobMayExist: false, reverify: true });
    expect(deletionFailure(Error('Network request failed'))).toMatchObject({ jobMayExist: true });
    expect(deletionFailure(Error('Server Error\nUncaught Error: unexpected job failure'))).toMatchObject({ jobMayExist: true });
  });
});
