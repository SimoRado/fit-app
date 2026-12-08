import { internal } from './_generated/api';
import { internalMutation, internalQuery, query } from './_generated/server';
import { paginationOptsValidator } from 'convex/server';
import { v } from 'convex/values';

const privateTables = ['ageRejections', 'eligibility', 'profiles', 'habits', 'habitCompletions', 'missions', 'missionCompletions', 'exercises', 'routines', 'workouts', 'weights', 'measurements', 'restDays', 'favorites', 'preferences', 'syncRecords', 'syncOperations', 'syncState', 'securityRateLimits', 'appleDeletionChallenges'] as const;
const workStage = v.union(v.literal('cloud_pending'), v.literal('revenuecat_pending'), v.literal('clerk_pending'));
const appleRevocation = v.union(v.literal('not_applicable'), v.literal('revoked'), v.literal('manual_required'));
// RevenueCat can require four sequential requests at 15 seconds each; allow ample
// mutation/scheduler overhead before another worker may touch the same provider.
const LEASE_MS = 180_000;
const COMPLETION_EVIDENCE_MS = 180 * 24 * 60 * 60 * 1000;
const JOB_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_AUTO_RETRIES = 5;
const MAX_RETRY_AFTER_MS = 7 * 24 * 60 * 60 * 1000;

async function hashReceipt(receipt: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(receipt));
  return [...new Uint8Array(digest)].map(value => value.toString(16).padStart(2, '0')).join('');
}
async function scheduleWorker(ctx: any, jobId: any, generation: number, delay = 0) {
  await ctx.scheduler.runAfter(delay, internal.accountDeletionActions.processJob, { jobId, generation });
}

export const begin = internalMutation({ args: { owner: v.string(), clerkUserId: v.string(), receipt: v.string(), appleRevocation }, handler: async (ctx, { owner, clerkUserId, receipt, appleRevocation }) => {
  if (!/^[0-9a-f-]{72}$/.test(receipt)) throw Error('Invalid deletion receipt');
  const existing = await ctx.db.query('deletionJobs').withIndex('by_owner', q => q.eq('owner', owner)).first();
  if (existing) {
    if (existing.clerkUserId !== clerkUserId) throw Error('Deletion target mismatch');
    return { receipt: existing.receipt, stage: existing.stage };
  }
  const receiptHash = await hashReceipt(receipt);
  const collision = await ctx.db.query('deletionJobs').withIndex('by_receipt_hash', q => q.eq('receiptHash', receiptHash)).unique();
  const legacyCollision = await ctx.db.query('deletionJobs').withIndex('by_receipt', q => q.eq('receipt', receipt)).first();
  const evidence = await ctx.db.query('deletionReceiptEvidence').withIndex('by_receipt_hash', q => q.eq('receiptHash', receiptHash)).unique();
  const receiptUse = await ctx.db.query('deletionReceiptHashes').withIndex('by_receipt_hash', q => q.eq('receiptHash', receiptHash)).unique();
  if (collision || legacyCollision || evidence || receiptUse) throw Error('Deletion receipt already used');
  const now = Date.now();
  await ctx.db.insert('deletionReceiptHashes', { receiptHash, createdAt: now });
  const id = await ctx.db.insert('deletionJobs', { owner, clerkUserId, receipt, receiptHash, appleRevocation, stage: 'cloud_pending', attempts: 0, generation: 0, createdAt: now, updatedAt: now });
  await scheduleWorker(ctx, id, 0);
  return { receipt, stage: 'cloud_pending' as const };
} });

/** Five provider-backed deletion actions may start per minute for one account. */
export const takeActionRateToken = internalMutation({ args: { owner: v.string() }, handler: async (ctx, { owner }) => {
  const now = Date.now();
  const bucket = await ctx.db.query('securityRateLimits').withIndex('by_owner_bucket', q => q.eq('owner', owner).eq('bucket', 'account_deletion')).unique();
  const capacity = 5, refillPerMs = 1 / 12_000;
  if (!bucket) {
    await ctx.db.insert('securityRateLimits', { owner, bucket: 'account_deletion', tokens: capacity - 1, updatedAt: now });
    return { allowed: true as const, retryAfterMs: 0 };
  }
  const tokens = Math.min(capacity, bucket.tokens + Math.max(0, now - bucket.updatedAt) * refillPerMs);
  if (tokens < 1) return { allowed: false as const, retryAfterMs: Math.max(50, Math.ceil((1 - tokens) / refillPerMs)) };
  await ctx.db.patch(bucket._id, { tokens: tokens - 1, updatedAt: now });
  return { allowed: true as const, retryAfterMs: 0 };
} });

/** Apple challenges are owner-bound, one-use and cleaned with the owner deletion job. */
export const createAppleChallenge = internalMutation({ args: { owner: v.string(), clerkUserId: v.string(), receipt: v.string(), appleSubject: v.string(), nonceHash: v.string() }, handler: async (ctx, args) => {
  const now = Date.now();
  const recent = await ctx.db.query('appleDeletionChallenges').withIndex('by_owner', q => q.eq('owner', args.owner)).order('desc').take(5);
  if (recent.filter(challenge => challenge.createdAt > now - 60 * 60 * 1000).length >= 5) throw Error('Apple authorization is temporarily rate limited');
  const id = await ctx.db.insert('appleDeletionChallenges', { ...args, expiresAt: now + 10 * 60 * 1000, createdAt: now });
  await ctx.scheduler.runAfter(10 * 60 * 1000, internal.accountDeletion.expireAppleChallenge, { challengeId: id });
  return { challengeId: id, nonce: args.nonceHash, expiresAt: now + 10 * 60 * 1000 };
} });

export const consumeAppleChallenge = internalMutation({ args: { challengeId: v.id('appleDeletionChallenges'), owner: v.string(), clerkUserId: v.string(), receipt: v.string() }, handler: async (ctx, args) => {
  const challenge = await ctx.db.get(args.challengeId);
  const now = Date.now();
  if (!challenge || challenge.owner !== args.owner || challenge.clerkUserId !== args.clerkUserId || challenge.receipt !== args.receipt) throw Error('Apple authorization challenge is invalid');
  if (challenge.consumedAt || challenge.expiresAt <= now) throw Error('Apple authorization challenge has expired');
  await ctx.db.patch(challenge._id, { consumedAt: now });
  return challenge;
} });
export const discardAppleChallenges = internalMutation({ args: { owner: v.string(), receipt: v.string() }, handler: async (ctx, { owner, receipt }) => {
  const rows = await ctx.db.query('appleDeletionChallenges').withIndex('by_receipt', q => q.eq('receipt', receipt)).collect();
  for (const row of rows) if (row.owner === owner) await ctx.db.delete(row._id);
} });
export const expireAppleChallenge = internalMutation({ args: { challengeId: v.id('appleDeletionChallenges') }, handler: async (ctx, { challengeId }) => {
  const challenge = await ctx.db.get(challengeId);
  if (challenge && challenge.expiresAt <= Date.now()) await ctx.db.delete(challengeId);
} });

export const job = internalQuery({ args: { jobId: v.id('deletionJobs') }, handler: (ctx, { jobId }) => ctx.db.get(jobId) });
export const claim = internalMutation({ args: { jobId: v.id('deletionJobs'), generation: v.number(), leaseToken: v.string() }, handler: async (ctx, { jobId, generation, leaseToken }) => {
  const job = await ctx.db.get(jobId);
  if (!job || job.stage === 'completed' || job.stage === 'needs_support' || job.stage === 'retry_required' || (job.generation ?? 0) !== generation) return null;
  const now = Date.now();
  if (job.leaseUntil && job.leaseUntil > now) return null;
  const leaseUntil = now + LEASE_MS;
  await ctx.db.patch(jobId, { leaseToken, leaseUntil, updatedAt: now });
  await ctx.scheduler.runAfter(LEASE_MS, internal.accountDeletion.recoverWorker, { jobId, generation, leaseToken });
  return { stage: job.stage, clerkUserId: job.clerkUserId, owner: job.owner };
} });

/** Delete one owner-indexed batch and atomically enqueue exactly one next generation. */
export const cleanBatch = internalMutation({ args: { jobId: v.id('deletionJobs'), generation: v.number(), leaseToken: v.string() }, handler: async (ctx, { jobId, generation, leaseToken }) => {
  const job = await ctx.db.get(jobId);
  if (!job || job.stage !== 'cloud_pending' || (job.generation ?? 0) !== generation || job.leaseToken !== leaseToken) return null;
  for (const table of privateTables) {
    const rows = await ctx.db.query(table as 'profiles').withIndex('by_owner', q => q.eq('owner', job.owner)).take(50);
    if (!rows.length) continue;
    for (const row of rows) await ctx.db.delete(row._id);
    const nextGeneration = generation + 1;
    await ctx.db.patch(jobId, { generation: nextGeneration, leaseToken: undefined, leaseUntil: undefined, updatedAt: Date.now() });
    await scheduleWorker(ctx, jobId, nextGeneration);
    return { scheduled: true as const };
  }
  const nextGeneration = generation + 1;
  await ctx.db.patch(jobId, { stage: 'revenuecat_pending', generation: nextGeneration, leaseToken: undefined, leaseUntil: undefined, attempts: 0, errorCategory: undefined, updatedAt: Date.now() });
  await scheduleWorker(ctx, jobId, nextGeneration);
  return { scheduled: true as const };
} });

export const advance = internalMutation({ args: { jobId: v.id('deletionJobs'), generation: v.number(), leaseToken: v.string(), from: workStage, to: workStage }, handler: async (ctx, { jobId, generation, leaseToken, from, to }) => {
  const job = await ctx.db.get(jobId);
  if (!job || job.stage !== from || (job.generation ?? 0) !== generation || job.leaseToken !== leaseToken) return false;
  const nextGeneration = generation + 1;
  await ctx.db.patch(jobId, { stage: to, attempts: 0, errorCategory: undefined, nextAttemptAt: undefined, generation: nextGeneration, leaseToken: undefined, leaseUntil: undefined, updatedAt: Date.now() });
  await scheduleWorker(ctx, jobId, nextGeneration);
  return true;
} });

export const complete = internalMutation({ args: { jobId: v.id('deletionJobs'), generation: v.number(), leaseToken: v.string() }, handler: async (ctx, { jobId, generation, leaseToken }) => {
  const job = await ctx.db.get(jobId);
  if (!job || job.stage !== 'clerk_pending' || (job.generation ?? 0) !== generation || job.leaseToken !== leaseToken) return false;
  const now = Date.now();
  const receiptHash = job.receiptHash ?? await hashReceipt(job.receipt);
  const receiptUse = await ctx.db.query('deletionReceiptHashes').withIndex('by_receipt_hash', q => q.eq('receiptHash', receiptHash)).unique();
  if (!receiptUse) await ctx.db.insert('deletionReceiptHashes', { receiptHash, createdAt: job.createdAt });
  const evidence = await ctx.db.query('deletionReceiptEvidence').withIndex('by_receipt_hash', q => q.eq('receiptHash', receiptHash)).unique();
  if (!evidence) await ctx.db.insert('deletionReceiptEvidence', { receiptHash, completedAt: now, expiresAt: now + COMPLETION_EVIDENCE_MS });
  await ctx.db.patch(jobId, { stage: 'completed', receiptHash, completedAt: now, updatedAt: now, errorCategory: undefined, generation: generation + 1, leaseToken: undefined, leaseUntil: undefined });
  await ctx.scheduler.runAfter(JOB_RETENTION_MS, internal.accountDeletion.expire, { jobId });
  await ctx.scheduler.runAfter(COMPLETION_EVIDENCE_MS, internal.accountDeletion.expireReceiptEvidence, { receiptHash });
  return true;
} });

/** Permanent cause or exhaustion enters a durable support state. Transient failures schedule one generation. */
export const fail = internalMutation({ args: { jobId: v.id('deletionJobs'), generation: v.number(), leaseToken: v.string(), retryStage: workStage, errorCategory: v.string(), retryable: v.boolean(), retryAfterMs: v.optional(v.number()) }, handler: async (ctx, args) => {
  const job = await ctx.db.get(args.jobId);
  if (!job || job.stage === 'completed' || (job.generation ?? 0) !== args.generation || job.leaseToken !== args.leaseToken) return false;
  const attempts = job.attempts + 1;
  const invalidRetryAfter = args.retryAfterMs !== undefined && (!Number.isFinite(args.retryAfterMs) || args.retryAfterMs < 0 || args.retryAfterMs > MAX_RETRY_AFTER_MS);
  const nextGeneration = args.generation + 1;
  if (!args.retryable || invalidRetryAfter || attempts > MAX_AUTO_RETRIES) {
    await ctx.db.patch(args.jobId, { stage: 'needs_support', retryStage: args.retryStage, attempts, errorCategory: args.errorCategory, nextAttemptAt: undefined, generation: nextGeneration, leaseToken: undefined, leaseUntil: undefined, updatedAt: Date.now() });
    return true;
  }
  const baseSchedule = [30_000, 120_000, 480_000, 1_800_000, 7_200_000];
  const base = baseSchedule[attempts - 1];
  const jittered = Math.round(base * (0.8 + Math.random() * 0.4));
  const delay = Math.max(jittered, args.retryAfterMs ?? 0);
  const now = Date.now();
  await ctx.db.patch(args.jobId, { stage: 'retry_required', retryStage: args.retryStage, errorCategory: args.errorCategory, attempts, nextAttemptAt: now + delay, generation: nextGeneration, leaseToken: undefined, leaseUntil: undefined, updatedAt: now });
  await ctx.scheduler.runAfter(delay, internal.accountDeletion.resume, { jobId: args.jobId, generation: nextGeneration });
  return true;
} });

export const resume = internalMutation({ args: { jobId: v.id('deletionJobs'), generation: v.optional(v.number()) }, handler: async (ctx, { jobId, generation: scheduledGeneration }) => {
  const job = await ctx.db.get(jobId);
  const generation = scheduledGeneration ?? job?.generation ?? 0;
  if (!job || job.stage !== 'retry_required' || (job.generation ?? 0) !== generation) return false;
  const nextGeneration = generation + 1;
  await ctx.db.patch(jobId, { stage: job.retryStage ?? 'cloud_pending', generation: nextGeneration, nextAttemptAt: undefined, leaseToken: undefined, leaseUntil: undefined, updatedAt: Date.now() });
  await scheduleWorker(ctx, jobId, nextGeneration);
  return true;
} });

export const recoverWorker = internalMutation({ args: { jobId: v.id('deletionJobs'), generation: v.number(), leaseToken: v.string() }, handler: async (ctx, { jobId, generation, leaseToken }) => {
  const job = await ctx.db.get(jobId);
  if (!job || (job.generation ?? 0) !== generation || job.leaseToken !== leaseToken || !['cloud_pending', 'revenuecat_pending', 'clerk_pending'].includes(job.stage)) return false;
  const retryStage = job.stage as 'cloud_pending' | 'revenuecat_pending' | 'clerk_pending';
  const remaining = (job.leaseUntil ?? 0) - Date.now();
  if (remaining > 0) { await ctx.scheduler.runAfter(remaining, internal.accountDeletion.recoverWorker, { jobId, generation, leaseToken }); return false; }
  const nextGeneration = generation + 1;
  const attempts = job.attempts + 1;
  const now = Date.now();
  if (attempts > MAX_AUTO_RETRIES) {
    await ctx.db.patch(jobId, { stage: 'needs_support', retryStage, errorCategory: 'worker_interrupted', attempts, nextAttemptAt: undefined, generation: nextGeneration, leaseToken: undefined, leaseUntil: undefined, updatedAt: now });
    return true;
  }
  const base = [30_000, 120_000, 480_000, 1_800_000, 7_200_000][attempts - 1];
  const delay = Math.round(base * (0.8 + Math.random() * 0.4));
  await ctx.db.patch(jobId, { stage: 'retry_required', retryStage, errorCategory: 'worker_interrupted', attempts, nextAttemptAt: now + delay, generation: nextGeneration, leaseToken: undefined, leaseUntil: undefined, updatedAt: now });
  await ctx.scheduler.runAfter(delay, internal.accountDeletion.resume, { jobId, generation: nextGeneration });
  return true;
} });

/** CLI/dashboard-only: this function is internal and inaccessible to ordinary app clients. */
export const operatorNeedsSupport = internalQuery({ args: { paginationOpts: paginationOptsValidator }, handler: async (ctx, { paginationOpts }) => {
  const jobs = await ctx.db.query('deletionJobs').withIndex('by_stage', q => q.eq('stage', 'needs_support')).order('desc').paginate(paginationOpts);
  return { ...jobs, page: jobs.page.map(job => ({ jobId: job._id, stage: job.stage, errorCategory: job.errorCategory ?? 'unknown', attempts: job.attempts, updatedAt: job.updatedAt, generation: job.generation ?? 0 })) };
} });
export const operatorRecover = internalMutation({ args: { jobId: v.id('deletionJobs'), expectedGeneration: v.number() }, handler: async (ctx, { jobId, expectedGeneration }) => {
  const job = await ctx.db.get(jobId);
  if (!job || job.stage !== 'needs_support' || (job.generation ?? 0) !== expectedGeneration) throw Error('Deletion job changed or is not awaiting support');
  const generation = expectedGeneration + 1;
  const now = Date.now();
  await ctx.db.patch(jobId, { stage: job.retryStage ?? 'revenuecat_pending', attempts: 0, errorCategory: undefined, nextAttemptAt: undefined, generation, leaseToken: undefined, leaseUntil: undefined, operatorRecoveryCount: (job.operatorRecoveryCount ?? 0) + 1, lastOperatorRecoveryAt: now, updatedAt: now });
  await scheduleWorker(ctx, jobId, generation);
  return { scheduled: true as const, generation };
} });

export const current = query({ args: {}, handler: async ctx => {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) return null;
  const job = await ctx.db.query('deletionJobs').withIndex('by_owner', q => q.eq('owner', identity.tokenIdentifier)).first();
  return job ? { receipt: job.receipt, stage: job.stage } : null;
} });
export const status = query({ args: { receipt: v.string() }, handler: async (ctx, { receipt }) => {
  if (receipt.length < 60 || receipt.length > 100) return null;
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) return null;
  const job = await ctx.db.query('deletionJobs').withIndex('by_receipt', q => q.eq('receipt', receipt)).first();
  if (!job || job.owner !== identity.tokenIdentifier) return null;
  return { stage: job.stage, attempts: job.attempts, nextAttemptAt: job.nextAttemptAt ?? null, completedAt: job.completedAt ?? null };
} });

/** Receipt possession reveals only completion/pending/unknown, never account identity or provider detail. */
export const completionStatus = query({ args: { receipt: v.string() }, handler: async (ctx, { receipt }) => {
  if (!/^[0-9a-f-]{72}$/.test(receipt)) return { status: 'unknown' as const };
  const hash = await hashReceipt(receipt);
  const job = await ctx.db.query('deletionJobs').withIndex('by_receipt_hash', q => q.eq('receiptHash', hash)).unique();
  if (job) return { status: job.stage === 'completed' ? 'completed' as const : 'pending' as const };
  const legacyJobs = await ctx.db.query('deletionJobs').withIndex('by_receipt', q => q.eq('receipt', receipt)).take(2);
  // Older deployments accepted duplicates. Ambiguous legacy capabilities must not prove success.
  if (legacyJobs.length > 1) return { status: 'unknown' as const };
  const legacyJob = legacyJobs[0];
  if (legacyJob) return { status: legacyJob.stage === 'completed' ? 'completed' as const : 'pending' as const };
  const evidence = await ctx.db.query('deletionReceiptEvidence').withIndex('by_receipt_hash', q => q.eq('receiptHash', hash)).unique();
  return evidence && evidence.expiresAt > Date.now() ? { status: 'completed' as const } : { status: 'unknown' as const };
} });

export const expire = internalMutation({ args: { jobId: v.id('deletionJobs') }, handler: async (ctx, { jobId }) => {
  const job = await ctx.db.get(jobId);
  if (job?.stage !== 'completed' || !job.completedAt) return;
  const remaining = JOB_RETENTION_MS - (Date.now() - job.completedAt);
  if (remaining <= 0) {
    const receiptHash = job.receiptHash ?? await hashReceipt(job.receipt);
    const receiptUse = await ctx.db.query('deletionReceiptHashes').withIndex('by_receipt_hash', q => q.eq('receiptHash', receiptHash)).unique();
    if (!receiptUse) await ctx.db.insert('deletionReceiptHashes', { receiptHash, createdAt: job.createdAt });
    await ctx.db.delete(jobId);
  } else await ctx.scheduler.runAfter(remaining, internal.accountDeletion.expire, { jobId });
} });
export const expireReceiptEvidence = internalMutation({ args: { receiptHash: v.string() }, handler: async (ctx, { receiptHash }) => {
  const row = await ctx.db.query('deletionReceiptEvidence').withIndex('by_receipt_hash', q => q.eq('receiptHash', receiptHash)).unique();
  if (!row) return;
  const remaining = row.expiresAt - Date.now();
  if (remaining <= 0) await ctx.db.delete(row._id);
  else await ctx.scheduler.runAfter(remaining, internal.accountDeletion.expireReceiptEvidence, { receiptHash });
} });
