/// <reference types="vite/client" />
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createSign, generateKeyPairSync } from 'node:crypto';
import { convexTest } from 'convex-test';
import schema from '../convex/schema';
import { api, internal } from '../convex/_generated/api';
import { classifyDeletionFailure, deleteClerkUser, deleteRevenueCatCustomer, exchangeAppleCode, providerFetch, providerSubject, recentFactor, revokeAppleToken, secureAppleNonce, verifyAppleIdentityToken } from '../convex/accountDeletionActions';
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
  it('limits repeated provider-backed deletion actions per owner', async () => {
    const t = convexTest(schema, modules);
    const results = [];
    for (let index = 0; index < 5; index++) results.push(await t.mutation(internal.accountDeletion.takeActionRateToken, { owner: 'owner-a' }));
    expect(results.every(result => result.allowed)).toBe(true);
    const limited = await t.mutation(internal.accountDeletion.takeActionRateToken, { owner: 'owner-a' });
    expect(limited.allowed).toBe(false);
    expect(limited.retryAfterMs).toBeGreaterThan(0);
    expect(limited.retryAfterMs).toBeLessThanOrEqual(12_000);
    expect(await t.run(async ctx => ctx.db.query('securityRateLimits').withIndex('by_owner', q => q.eq('owner', 'owner-a')).collect())).toHaveLength(1);
  });
  it('blocks stale clients immediately, deletes only the target owner, and deduplicates requests', async () => {
    vi.useFakeTimers();
    const t = convexTest(schema, modules);
    const alice = t.withIdentity({ subject: 'user_A', issuer: 'https://clerk.example' });
    const bob = t.withIdentity({ subject: 'user_B', issuer: 'https://clerk.example' });
    await alice.mutation(api.eligibility.accept, adultAgreement('1990-01-01'));
    await bob.mutation(api.eligibility.accept, adultAgreement('1995-01-01'));
    const owners = await t.run(async ctx => {
      const rows = await ctx.db.query('eligibility').collect();
      return { alice: rows.find(row => row.birthDate === '1990-01-01')!.owner, bob: rows.find(row => row.birthDate === '1995-01-01')!.owner };
    });
    const owner = owners.alice;
    await t.run(async ctx => {
      await ctx.db.insert('syncRecords', { owner, kind: 'weights', clientId: entry.clientId, payload: JSON.stringify(entry), revision: 1, deleted: false, updatedAt: Date.now() });
      await ctx.db.insert('syncRecords', { owner: owners.bob, kind: 'weights', clientId: entry.clientId, payload: JSON.stringify(entry), revision: 1, deleted: false, updatedAt: Date.now() });
      await ctx.db.insert('syncOperations', { owner, operationId: 'f'.repeat(32), kind: 'weights', clientId: entry.clientId, revision: 1 });
      await ctx.db.insert('syncState', { owner, initialized: true, liveRecords: 1, liveBytes: JSON.stringify(entry).length, sequence: 0, rateTokens: 10, rateUpdatedAt: Date.now() });
      await ctx.db.insert('syncResetGenerations', { owner, generation: '11111111-1111-4111-8111-111111111111', createdAt: Date.now() });
      await ctx.db.insert('securityRateLimits', { owner, bucket: 'account_deletion', tokens: 4, updatedAt: Date.now() });
      await ctx.db.insert('appleDeletionChallenges', { owner, clerkUserId: 'user_A', receipt, appleSubject: 'apple-subject', nonceHash: 'a'.repeat(43), expiresAt: Date.now() + 10_000, createdAt: Date.now() });
    });
    const started = await t.mutation(internal.accountDeletion.begin, { owner, clerkUserId: 'user_A', receipt, appleRevocation: 'not_applicable' });
    const repeated = await t.mutation(internal.accountDeletion.begin, { owner, clerkUserId: 'user_A', receipt: 'b'.repeat(72), appleRevocation: 'not_applicable' });
    expect(repeated).toEqual(started);
    await expect(t.mutation(internal.accountDeletion.begin, { owner, clerkUserId: 'user_B', receipt, appleRevocation: 'not_applicable' })).rejects.toThrow('Deletion target mismatch');
    await expect(alice.query(api.sync.page, { paginationOpts: { numItems: 50, cursor: null } })).rejects.toThrow('Account deletion in progress');
    await expect(alice.query(api.eligibility.current, {})).rejects.toThrow('Account deletion in progress');
    expect(await alice.query(api.accountDeletion.current, {})).toEqual(started);
    await expect(alice.mutation(api.sync.apply, { kind: 'weights', clientId: entry.clientId, payload: JSON.stringify(entry), expectedRevision: 1, operationId: 'e'.repeat(32), expectedSubject: 'user_A' })).rejects.toThrow('Account deletion in progress');
    expect((await bob.query(api.sync.page, { paginationOpts: { numItems: 50, cursor: null } })).page).toHaveLength(1);
    const jobId = await t.run(async ctx => (await ctx.db.query('deletionJobs').withIndex('by_owner', q => q.eq('owner', owner)).first())!._id);
    let job = await t.run(async ctx => (await ctx.db.get(jobId))!);
    while (job.stage === 'cloud_pending') {
      const generation = job.generation ?? 0, leaseToken = `test-lease-${generation}`;
      expect(await t.mutation(internal.accountDeletion.claim, { jobId, generation, leaseToken })).toBeTruthy();
      await t.mutation(internal.accountDeletion.cleanBatch, { jobId, generation, leaseToken });
      job = await t.run(async ctx => (await ctx.db.get(jobId))!);
    }
    expect(await t.run(async ctx => ctx.db.query('syncRecords').withIndex('by_owner', q => q.eq('owner', owner)).collect())).toEqual([]);
    expect(await t.run(async ctx => ctx.db.query('syncOperations').withIndex('by_owner', q => q.eq('owner', owner)).collect())).toEqual([]);
    expect(await t.run(async ctx => ctx.db.query('syncState').withIndex('by_owner', q => q.eq('owner', owner)).collect())).toEqual([]);
    expect(await t.run(async ctx => ctx.db.query('syncResetGenerations').withIndex('by_owner', q => q.eq('owner', owner)).collect())).toEqual([]);
    expect(await t.run(async ctx => ctx.db.query('securityRateLimits').withIndex('by_owner', q => q.eq('owner', owner)).collect())).toEqual([]);
    expect(await t.run(async ctx => ctx.db.query('eligibility').withIndex('by_owner', q => q.eq('owner', owner)).collect())).toEqual([]);
    expect(await t.run(async ctx => ctx.db.query('appleDeletionChallenges').withIndex('by_owner', q => q.eq('owner', owner)).collect())).toEqual([]);
    expect((await bob.query(api.sync.page, { paginationOpts: { numItems: 50, cursor: null } })).page).toHaveLength(1);
    expect((await alice.query(api.accountDeletion.status, { receipt }))?.stage).toBe('revenuecat_pending');
    expect(await alice.query(api.accountDeletion.status, { receipt: 'x'.repeat(72) })).toBeNull();
    expect(await bob.query(api.accountDeletion.status, { receipt })).toBeNull();
    expect(await t.query(api.accountDeletion.status, { receipt })).toBeNull();
    expect(await t.query(api.accountDeletion.current, {})).toBeNull();
    expect(await t.query(api.accountDeletion.completionStatus, { receipt })).toEqual({ status: 'pending' });
    expect(await t.query(api.accountDeletion.completionStatus, { receipt: 'not-a-receipt' })).toEqual({ status: 'unknown' });
    let generation = job.generation ?? 0, leaseToken = 'revenuecat-test-lease';
    expect(await t.mutation(internal.accountDeletion.claim, { jobId, generation, leaseToken })).toBeTruthy();
    await t.mutation(internal.accountDeletion.fail, { jobId, generation, leaseToken, retryStage: 'revenuecat_pending', errorCategory: 'revenuecat_rate_limit', retryable: true, retryAfterMs: 0 });
    expect((await alice.query(api.accountDeletion.status, { receipt }))?.stage).toBe('retry_required');
    job = await t.run(async ctx => (await ctx.db.get(jobId))!);
    await t.mutation(internal.accountDeletion.resume, { jobId, generation: job.generation! });
    expect((await alice.query(api.accountDeletion.status, { receipt }))?.stage).toBe('revenuecat_pending');
    job = await t.run(async ctx => (await ctx.db.get(jobId))!);
    generation = job.generation!; leaseToken = 'advance-test-lease';
    await t.mutation(internal.accountDeletion.claim, { jobId, generation, leaseToken });
    await t.mutation(internal.accountDeletion.advance, { jobId, generation, leaseToken, from: 'revenuecat_pending', to: 'clerk_pending' });
    job = await t.run(async ctx => (await ctx.db.get(jobId))!);
    generation = job.generation!; leaseToken = 'complete-test-lease';
    await t.mutation(internal.accountDeletion.claim, { jobId, generation, leaseToken });
    await t.mutation(internal.accountDeletion.complete, { jobId, generation, leaseToken });
    expect((await alice.query(api.accountDeletion.status, { receipt }))?.stage).toBe('completed');
    expect(await t.query(api.accountDeletion.completionStatus, { receipt })).toEqual({ status: 'completed' });
    const evidence = await t.run(async ctx => ctx.db.query('deletionReceiptEvidence').collect().then(rows => rows[0]));
    expect(evidence).toMatchObject({ receiptHash: expect.any(String), completedAt: expect.any(Number), expiresAt: expect.any(Number) });
    await t.run(async ctx => { await ctx.db.delete(jobId); await ctx.db.patch(evidence!._id, { expiresAt: Date.now() - 1 }); });
    await t.mutation(internal.accountDeletion.expireReceiptEvidence, { receiptHash: evidence!.receiptHash });
    expect(await t.query(api.accountDeletion.completionStatus, { receipt })).toEqual({ status: 'unknown' });
  });
  it('requires fresh factor evidence', () => {
    expect(recentFactor([0, -1])).toBe(true);
    expect(recentFactor([10, -1])).toBe(false);
    expect(recentFactor([99, 0])).toBe(true);
    expect(recentFactor('0')).toBe(false);
  });
  it('uniquely binds receipts across owners and safely returns the canonical receipt after concurrent lost responses', async () => {
    const t = convexTest(schema, modules);
    const [left, right] = await Promise.all([
      t.mutation(internal.accountDeletion.begin, { owner: 'owner-a', clerkUserId: 'user_A', receipt: 'a'.repeat(72), appleRevocation: 'not_applicable' }),
      t.mutation(internal.accountDeletion.begin, { owner: 'owner-a', clerkUserId: 'user_A', receipt: 'b'.repeat(72), appleRevocation: 'not_applicable' }),
    ]);
    expect(left.receipt).toBe(right.receipt);
    await expect(t.mutation(internal.accountDeletion.begin, { owner: 'owner-b', clerkUserId: 'user_B', receipt: left.receipt, appleRevocation: 'not_applicable' })).rejects.toThrow('Deletion receipt already used');
    const publicResult = await t.query(api.accountDeletion.completionStatus, { receipt: left.receipt });
    expect(publicResult).toEqual({ status: 'pending' });
    expect(JSON.stringify(publicResult)).not.toMatch(/user_A|owner-a|email|fitness/i);
    expect(await t.run(async ctx => ctx.db.query('deletionJobs').collect())).toHaveLength(1);
    const jobId = await t.run(async ctx => (await ctx.db.query('deletionJobs').first())!._id);
    await t.run(async ctx => { await ctx.db.delete(jobId); });
    expect(await t.query(api.accountDeletion.completionStatus, { receipt: left.receipt })).toEqual({ status: 'unknown' });
    await expect(t.mutation(internal.accountDeletion.begin, { owner: 'owner-c', clerkUserId: 'user_C', receipt: left.receipt, appleRevocation: 'not_applicable' })).rejects.toThrow('Deletion receipt already used');
  });
  it('does not treat a pre-existing duplicate legacy receipt as proof of completion', async () => {
    const t = convexTest(schema, modules);
    const receipt = 'c'.repeat(72), now = Date.now();
    await t.run(async ctx => {
      await ctx.db.insert('deletionJobs', { owner: 'owner-a', clerkUserId: 'user_A', receipt, stage: 'completed', attempts: 0, createdAt: now, updatedAt: now, completedAt: now });
      await ctx.db.insert('deletionJobs', { owner: 'owner-b', clerkUserId: 'user_B', receipt, stage: 'cloud_pending', attempts: 0, createdAt: now, updatedAt: now });
    });
    expect(await t.query(api.accountDeletion.completionStatus, { receipt })).toEqual({ status: 'unknown' });
  });
  it('allows account deletion to start when ordinary sync storage, receipt and rate limits are exhausted', async () => {
    const t = convexTest(schema, modules), owner = 'clerk-issuer|user_A', now = Date.now();
    await t.run(async ctx => {
      await ctx.db.insert('syncState', { owner, initialized: true, liveRecords: 100_000, liveBytes: 100 * 1024 * 1024, operationCount: 500_000, sequence: 500_000, rateTokens: 0, rateUpdatedAt: now });
      await ctx.db.insert('securityRateLimits', { owner, bucket: 'sync_apply', tokens: 0, updatedAt: now });
    });
    const job = await t.mutation(internal.accountDeletion.begin, { owner, clerkUserId: 'user_A', receipt: 'd'.repeat(72), appleRevocation: 'not_applicable' });
    expect(job.stage).toBe('cloud_pending');
    expect(await t.run(async ctx => ctx.db.query('deletionJobs').withIndex('by_owner', q => q.eq('owner', owner)).collect())).toHaveLength(1);
  });
  it('classifies permanent configuration and authorization errors separately from retryable provider failures', async () => {
    expect(classifyDeletionFailure(Error('revenuecat_project_mismatch'))).toMatchObject({ category: 'revenuecat_project_mismatch', retryable: false });
    expect(classifyDeletionFailure(Error('revenuecat_shared_customer'))).toMatchObject({ category: 'revenuecat_shared_customer', retryable: false });
    expect(classifyDeletionFailure(Error('revenuecat_permissions'))).toMatchObject({ category: 'revenuecat_permissions', retryable: false });
    expect(classifyDeletionFailure(Error('revenuecat_rate_limit'))).toMatchObject({ category: 'revenuecat_rate_limit', retryable: true });
    expect(classifyDeletionFailure(Error('clerk_unavailable'))).toMatchObject({ category: 'clerk_unavailable', retryable: true });
    vi.stubEnv('REVENUECAT_SECRET_KEY', 'test-secret'); vi.stubEnv('REVENUECAT_PROJECT_ID', 'proj_test'); vi.stubEnv('REVENUECAT_EXPECTED_PROJECT_ID', 'proj_test');
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 429, headers: { get: (name: string) => name === 'retry-after' ? '90' : null } })));
    let caught: unknown;
    try { await deleteRevenueCatCustomer('user_A'); } catch (cause) { caught = cause; }
    expect(classifyDeletionFailure(caught)).toMatchObject({ category: 'revenuecat_rate_limit', retryable: true, retryAfterMs: 90_000 });
  });
  it('uses one effective worker lease, ignores stale workers, bounds automatic retries, and permits internal recovery', async () => {
    const t = convexTest(schema, modules);
    const jobId = await t.run(async ctx => ctx.db.insert('deletionJobs', { owner: 'owner-a', clerkUserId: 'user_A', receipt, receiptHash: 'c'.repeat(64), stage: 'revenuecat_pending', attempts: 0, generation: 0, createdAt: Date.now(), updatedAt: Date.now() }));
    const claims = await Promise.all([
      t.mutation(internal.accountDeletion.claim, { jobId, generation: 0, leaseToken: 'worker-one' }),
      t.mutation(internal.accountDeletion.claim, { jobId, generation: 0, leaseToken: 'worker-two' }),
    ]);
    expect(claims.filter(Boolean)).toHaveLength(1);
    const activeToken = claims[0] ? 'worker-one' : 'worker-two';
    expect(await t.mutation(internal.accountDeletion.advance, { jobId, generation: 0, leaseToken: activeToken, from: 'revenuecat_pending', to: 'clerk_pending' })).toBe(true);
    expect(await t.mutation(internal.accountDeletion.fail, { jobId, generation: 0, leaseToken: activeToken, retryStage: 'revenuecat_pending', errorCategory: 'revenuecat_unavailable', retryable: true })).toBe(false);
    expect(await t.mutation(internal.accountDeletion.recoverWorker, { jobId, generation: 0, leaseToken: activeToken })).toBe(false);

    for (let attempt = 1; attempt <= 6; attempt++) {
      let job = await t.run(async ctx => (await ctx.db.get(jobId))!);
      if (job.stage === 'retry_required') {
        await t.mutation(internal.accountDeletion.resume, { jobId, generation: job.generation! });
        job = await t.run(async ctx => (await ctx.db.get(jobId))!);
      }
      const generation = job.generation ?? 0, leaseToken = `retry-${attempt}`;
      await t.mutation(internal.accountDeletion.claim, { jobId, generation, leaseToken });
      await t.mutation(internal.accountDeletion.fail, { jobId, generation, leaseToken, retryStage: job.stage as 'revenuecat_pending', errorCategory: 'revenuecat_unavailable', retryable: true, retryAfterMs: 0 });
      const failed = await t.run(async ctx => (await ctx.db.get(jobId))!);
      expect(failed.attempts).toBe(attempt);
      expect(failed.stage).toBe(attempt <= 5 ? 'retry_required' : 'needs_support');
      if (attempt <= 5) expect(failed.nextAttemptAt).toBeGreaterThan(failed.updatedAt);
    }
    let job = await t.run(async ctx => (await ctx.db.get(jobId))!);
    const supportJobs = await t.query(internal.accountDeletion.operatorNeedsSupport, { paginationOpts: { numItems: 100, cursor: null } });
    expect(supportJobs.page).toHaveLength(1);
    const recovered = await t.mutation(internal.accountDeletion.operatorRecover, { jobId, expectedGeneration: job.generation! });
    job = await t.run(async ctx => (await ctx.db.get(jobId))!);
    expect(recovered.scheduled).toBe(true);
    expect(job).toMatchObject({ stage: 'clerk_pending', attempts: 0, operatorRecoveryCount: 1 });
  });
  it('puts permanent provider failures directly into support-required state', async () => {
    const t = convexTest(schema, modules);
    const jobId = await t.run(async ctx => ctx.db.insert('deletionJobs', { owner: 'owner-a', clerkUserId: 'user_A', receipt, stage: 'revenuecat_pending', attempts: 0, generation: 0, createdAt: Date.now(), updatedAt: Date.now() }));
    await t.mutation(internal.accountDeletion.claim, { jobId, generation: 0, leaseToken: 'permanent-worker' });
    await t.mutation(internal.accountDeletion.fail, { jobId, generation: 0, leaseToken: 'permanent-worker', retryStage: 'revenuecat_pending', errorCategory: 'revenuecat_shared_customer', retryable: false });
    expect(await t.run(async ctx => ctx.db.get(jobId))).toMatchObject({ stage: 'needs_support', attempts: 1, errorCategory: 'revenuecat_shared_customer' });
    expect(await t.query(api.accountDeletion.completionStatus, { receipt })).toEqual({ status: 'pending' });
  });
  it('counts repeated worker interruptions toward the support-required ceiling', async () => {
    const t = convexTest(schema, modules);
    const jobId = await t.run(async ctx => ctx.db.insert('deletionJobs', { owner: 'owner-crash', clerkUserId: 'user_crash', receipt, stage: 'revenuecat_pending', attempts: 0, generation: 0, createdAt: Date.now(), updatedAt: Date.now() }));
    for (let attempt = 1; attempt <= 6; attempt++) {
      let job = (await t.run(async ctx => ctx.db.get(jobId)))!;
      if (job.stage === 'retry_required') {
        await t.mutation(internal.accountDeletion.resume, { jobId, generation: job.generation! });
        job = (await t.run(async ctx => ctx.db.get(jobId)))!;
      }
      const generation = job.generation ?? 0;
      const leaseToken = `crashed-${attempt}`;
      await t.mutation(internal.accountDeletion.claim, { jobId, generation, leaseToken });
      await t.run(async ctx => ctx.db.patch(jobId, { leaseUntil: Date.now() - 1 }));
      expect(await t.mutation(internal.accountDeletion.recoverWorker, { jobId, generation, leaseToken })).toBe(true);
      const recovered = (await t.run(async ctx => ctx.db.get(jobId)))!;
      expect(recovered.attempts).toBe(attempt);
      expect(recovered.stage).toBe(attempt <= 5 ? 'retry_required' : 'needs_support');
      expect(await t.mutation(internal.accountDeletion.recoverWorker, { jobId, generation, leaseToken })).toBe(false);
    }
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
  it('bounds provider connection timeouts and classifies them as transient', async () => {
    vi.stubGlobal('fetch', vi.fn(async (_url: string | URL | Request, init?: RequestInit) => new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => reject(Error('request aborted')), { once: true });
    })));
    await expect(providerFetch('https://provider.test', {}, 'revenuecat', 5)).rejects.toMatchObject({ deletionCategory: 'revenuecat_unavailable', retryable: true });
  });
  it('keeps the provider timeout active while reading a slow response body', async () => {
    let stream: ReadableStreamDefaultController<Uint8Array> | undefined;
    const response = new Response(new ReadableStream<Uint8Array>({ start(controller) { stream = controller; } }), { status: 200 });
    vi.stubGlobal('fetch', vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      init?.signal?.addEventListener('abort', () => stream?.error(Error('body aborted')), { once: true });
      return response;
    }));
    await expect(providerFetch('https://provider.test', {}, 'clerk', 5)).rejects.toMatchObject({ deletionCategory: 'clerk_unavailable', retryable: true });
  });
  it.each(['', 'proj_other'])('rejects missing or mismatched independently verified project (%s) before requests', async expected => {
    vi.stubEnv('REVENUECAT_SECRET_KEY', 'test-secret');
    vi.stubEnv('REVENUECAT_PROJECT_ID', 'proj_test');
    vi.stubEnv('REVENUECAT_EXPECTED_PROJECT_ID', expected);
    const fetcher = vi.fn(); vi.stubGlobal('fetch', fetcher);
    await expect(deleteRevenueCatCustomer('user_A')).rejects.toThrow(expected ? 'revenuecat_project_mismatch' : 'revenuecat_not_configured');
    expect(fetcher).not.toHaveBeenCalled();
  });
  it.each([{}, null, { items: null }, { items: [{}] }, { items: [], next_page: 42 }])('rejects malformed customer lists instead of reporting absence: %j', async body => {
    vi.stubEnv('REVENUECAT_SECRET_KEY', 'test-secret'); vi.stubEnv('REVENUECAT_PROJECT_ID', 'proj_test'); vi.stubEnv('REVENUECAT_EXPECTED_PROJECT_ID', 'proj_test');
    const fetcher = vi.fn(async () => ({ ok: true, status: 200, json: async () => body })); vi.stubGlobal('fetch', fetcher);
    await expect(deleteRevenueCatCustomer('user_A')).rejects.toThrow('revenuecat_request_failed');
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it('rejects a list endpoint 404 rather than treating the customer as deleted', async () => {
    vi.stubEnv('REVENUECAT_SECRET_KEY', 'test-secret'); vi.stubEnv('REVENUECAT_PROJECT_ID', 'proj_test'); vi.stubEnv('REVENUECAT_EXPECTED_PROJECT_ID', 'proj_test');
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 404 })));
    await expect(deleteRevenueCatCustomer('user_A')).rejects.toThrow('revenuecat_request_failed');
  });
  it('rejects an aliases endpoint 404 for a search result', async () => {
    vi.stubEnv('REVENUECAT_SECRET_KEY', 'test-secret'); vi.stubEnv('REVENUECAT_PROJECT_ID', 'proj_test'); vi.stubEnv('REVENUECAT_EXPECTED_PROJECT_ID', 'proj_test');
    const responses = [{ ok: true, status: 200, json: async () => ({ items: [{ id: 'customer_1' }] }) }, { ok: false, status: 404 }];
    const fetcher = vi.fn(async () => responses.shift()); vi.stubGlobal('fetch', fetcher);
    await expect(deleteRevenueCatCustomer('user_A')).rejects.toThrow('revenuecat_request_failed');
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
  it.each([{}, { items: [{ id: 7 }] }, { items: [{ id: 'user_A' }], next_page: '/next' }])('fails closed on malformed or incomplete aliases: %j', async aliases => {
    vi.stubEnv('REVENUECAT_SECRET_KEY', 'test-secret'); vi.stubEnv('REVENUECAT_PROJECT_ID', 'proj_test'); vi.stubEnv('REVENUECAT_EXPECTED_PROJECT_ID', 'proj_test');
    const responses = [{ items: [{ id: 'customer_1' }] }, aliases];
    const fetcher = vi.fn(async () => ({ ok: true, status: 200, json: async () => responses.shift() })); vi.stubGlobal('fetch', fetcher);
    await expect(deleteRevenueCatCustomer('user_A')).rejects.toThrow('next_page' in aliases ? 'revenuecat_ambiguous_customer' : 'revenuecat_request_failed');
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
  it.each(['cloud_pending', 'revenuecat_pending', 'clerk_pending'] as const)('blocks scheduled %s work when the project pin mismatches', async stage => {
    vi.useFakeTimers();
    vi.stubEnv('REVENUECAT_SECRET_KEY', 'test-secret'); vi.stubEnv('REVENUECAT_PROJECT_ID', 'proj_wrong'); vi.stubEnv('REVENUECAT_EXPECTED_PROJECT_ID', 'proj_test');
    const fetcher = vi.fn(); vi.stubGlobal('fetch', fetcher);
    const t = convexTest(schema, modules);
    const jobId = await t.run(async ctx => ctx.db.insert('deletionJobs', { owner: 'owner-a', clerkUserId: 'user_A', receipt, stage, attempts: 0, createdAt: Date.now(), updatedAt: Date.now() }));
    await t.action(internal.accountDeletionActions.processJob, { jobId, generation: 0 });
    expect(fetcher).not.toHaveBeenCalled();
    expect(await t.run(async ctx => ctx.db.get(jobId))).toMatchObject({ stage: 'needs_support', retryStage: stage, errorCategory: 'revenuecat_project_mismatch' });
    expect(await t.query(api.accountDeletion.completionStatus, { receipt })).toEqual({ status: 'pending' });
  });
  it('deletes a matching RevenueCat customer and confirms the asynchronous removal', async () => {
    vi.stubEnv('REVENUECAT_SECRET_KEY', 'test-secret'); vi.stubEnv('REVENUECAT_PROJECT_ID', 'proj_test'); vi.stubEnv('REVENUECAT_EXPECTED_PROJECT_ID', 'proj_test');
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
    vi.stubEnv('REVENUECAT_SECRET_KEY', 'test-secret'); vi.stubEnv('REVENUECAT_PROJECT_ID', 'proj_test'); vi.stubEnv('REVENUECAT_EXPECTED_PROJECT_ID', 'proj_test');
    const responses = [{ status: 200, body: { items: [{ id: 'customer_1' }] } }, { status: 200, body: { items: [{ id: 'user_A' }, { id: 'user_B' }] } }];
    vi.stubGlobal('fetch', vi.fn(async () => { const item = responses.shift()!; return { ok: true, status: item.status, json: async () => item.body }; }));
    await expect(deleteRevenueCatCustomer('user_A')).rejects.toThrow('revenuecat_shared_customer');
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 429 })));
    await expect(deleteRevenueCatCustomer('user_A')).rejects.toThrow('revenuecat_rate_limit');
  });
  it('accepts a missing RevenueCat customer and keeps a queued deletion pending', async () => {
    vi.stubEnv('REVENUECAT_SECRET_KEY', 'test-secret'); vi.stubEnv('REVENUECAT_PROJECT_ID', 'proj_test'); vi.stubEnv('REVENUECAT_EXPECTED_PROJECT_ID', 'proj_test');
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
  it.each(['prepare', 'prepareAppleReverification', 'useManualAppleRevocationFallback'] as const)('rejects project mismatch during %s before provider requests or job creation', async action => {
    vi.stubEnv('CLERK_FRONTEND_API_URL', 'https://clerk.example'); vi.stubEnv('CLERK_JWT_KEY', 'dummy'); vi.stubEnv('CLERK_SECRET_KEY', 'dummy');
    vi.stubEnv('REVENUECAT_SECRET_KEY', 'dummy'); vi.stubEnv('REVENUECAT_PROJECT_ID', 'proj_wrong'); vi.stubEnv('REVENUECAT_EXPECTED_PROJECT_ID', 'proj_test');
    const fetcher = vi.fn(); vi.stubGlobal('fetch', fetcher);
    const t = convexTest(schema, modules);
    const owner = t.withIdentity({ subject: 'user_A', issuer: 'https://clerk.example' });
    await expect(owner.action(api.accountDeletionActions[action], { confirmation: 'DELETE', sessionToken: 'invalid', receipt })).rejects.toThrow('Account deletion is not configured');
    expect(fetcher).not.toHaveBeenCalled();
    expect(await t.run(async ctx => ctx.db.query('deletionJobs').collect())).toEqual([]);
  });
  it('rejects an unauthenticated request before token verification', async () => {
    const t = convexTest(schema, modules);
    await expect(t.action(api.accountDeletionActions.prepare, { confirmation: 'DELETE', sessionToken: 'invalid', receipt })).rejects.toThrow('Authentication required');
    expect(await t.run(async ctx => ctx.db.query('deletionJobs').collect())).toEqual([]);
  });
  it('rejects an authenticated request with missing server settings without starting cleanup', async () => {
    for (const key of ['CLERK_FRONTEND_API_URL', 'CLERK_JWT_KEY', 'CLERK_SECRET_KEY', 'REVENUECAT_SECRET_KEY', 'REVENUECAT_PROJECT_ID', 'REVENUECAT_EXPECTED_PROJECT_ID']) vi.stubEnv(key, '');
    vi.stubEnv('CLERK_FRONTEND_API_URL', 'https://clerk.example');
    const t = convexTest(schema, modules);
    const owner = t.withIdentity({ subject: 'user_A', issuer: 'https://clerk.example' });
    await expect(owner.action(api.accountDeletionActions.prepare, { confirmation: 'DELETE', sessionToken: 'invalid', receipt })).rejects.toThrow(/Account deletion is not configured \(missing: CLERK_JWT_KEY, CLERK_SECRET_KEY, REVENUECAT_SECRET_KEY, REVENUECAT_PROJECT_ID, REVENUECAT_EXPECTED_PROJECT_ID\)/);
    expect(await t.run(async ctx => ctx.db.query('deletionJobs').collect())).toEqual([]);
  });
  it('treats an invalid fresh session token as failed reverification', async () => {
    vi.stubEnv('CLERK_FRONTEND_API_URL', 'https://clerk.example');
    vi.stubEnv('CLERK_JWT_KEY', 'invalid-test-public-key');
    vi.stubEnv('CLERK_SECRET_KEY', 'test-secret');
    vi.stubEnv('REVENUECAT_SECRET_KEY', 'test-secret');
    vi.stubEnv('REVENUECAT_PROJECT_ID', 'test-project'); vi.stubEnv('REVENUECAT_EXPECTED_PROJECT_ID', 'test-project');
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
    vi.stubEnv('REVENUECAT_PROJECT_ID', 'test-project'); vi.stubEnv('REVENUECAT_EXPECTED_PROJECT_ID', 'test-project');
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
    expect(missingDeletionConfig({ CLERK_FRONTEND_API_URL: 'https://x.clerk.accounts.dev' })).toEqual(['CLERK_JWT_KEY', 'CLERK_SECRET_KEY', 'REVENUECAT_SECRET_KEY', 'REVENUECAT_PROJECT_ID', 'REVENUECAT_EXPECTED_PROJECT_ID']);
    expect(missingDeletionConfig({ CLERK_FRONTEND_API_URL: 'a', CLERK_JWT_KEY: 'b', CLERK_SECRET_KEY: 'c', REVENUECAT_SECRET_KEY: 'd', REVENUECAT_PROJECT_ID: ' ', REVENUECAT_EXPECTED_PROJECT_ID: 'project' })).toEqual(['REVENUECAT_PROJECT_ID']);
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
