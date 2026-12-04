import { internal } from './_generated/api';
import { internalMutation, internalQuery, mutation, query } from './_generated/server';
import { v } from 'convex/values';

const privateTables = ['ageRejections', 'eligibility', 'profiles', 'habits', 'habitCompletions', 'missions', 'missionCompletions', 'exercises', 'routines', 'workouts', 'weights', 'measurements', 'restDays', 'favorites', 'preferences', 'syncRecords', 'syncOperations'] as const;
const stage = v.union(v.literal('cloud_pending'), v.literal('revenuecat_pending'), v.literal('clerk_pending'));
const appleRevocation = v.union(v.literal('not_applicable'), v.literal('revoked'), v.literal('manual_required'));

export const begin = internalMutation({ args: { owner: v.string(), clerkUserId: v.string(), receipt: v.string(), appleRevocation }, handler: async (ctx, { owner, clerkUserId, receipt, appleRevocation }) => {
  const existing = await ctx.db.query('deletionJobs').withIndex('by_owner', q => q.eq('owner', owner)).first();
  if (existing) {
    if (existing.clerkUserId !== clerkUserId) throw Error('Deletion target mismatch');
    return { receipt: existing.receipt, stage: existing.stage };
  }
  const now = Date.now();
  const id = await ctx.db.insert('deletionJobs', { owner, clerkUserId, receipt, appleRevocation, stage: 'cloud_pending', attempts: 0, createdAt: now, updatedAt: now });
  await ctx.scheduler.runAfter(0, internal.accountDeletionActions.processJob, { jobId: id });
  return { receipt, stage: 'cloud_pending' as const };
} });

/**
 * Issue an Apple nonce challenge only after Clerk's backend representation has
 * established the linked Apple subject. Challenges are intentionally private:
 * neither a query nor a client-supplied Apple subject can create one.
 */
export const createAppleChallenge = internalMutation({ args: { owner: v.string(), clerkUserId: v.string(), receipt: v.string(), appleSubject: v.string(), nonceHash: v.string() }, handler: async (ctx, args) => {
  const now = Date.now();
  const recent = await ctx.db.query('appleDeletionChallenges').withIndex('by_owner', q => q.eq('owner', args.owner)).order('desc').take(5);
  if (recent.filter(challenge => challenge.createdAt > now - 60 * 60 * 1000).length >= 5) throw Error('Apple authorization is temporarily rate limited');
  const id = await ctx.db.insert('appleDeletionChallenges', { ...args, expiresAt: now + 10 * 60 * 1000, createdAt: now });
  await ctx.scheduler.runAfter(10 * 60 * 1000, internal.accountDeletion.expireAppleChallenge, { challengeId: id });
  return { challengeId: id, nonce: args.nonceHash, expiresAt: now + 10 * 60 * 1000 };
} });

/** A failed validation also consumes the challenge, preventing token replay. */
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
export const current = query({ args: {}, handler: async ctx => {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) return null;
  const job = await ctx.db.query('deletionJobs').withIndex('by_owner', q => q.eq('owner', identity.tokenIdentifier)).first();
  return job ? { receipt: job.receipt, stage: job.stage } : null;
} });
export const status = query({ args: { receipt: v.string() }, handler: async (ctx, { receipt }) => {
  if (receipt.length < 60 || receipt.length > 100) return null;
  const identity = await ctx.auth.getUserIdentity();
  // Clerk may invalidate the session before the device sees completion.
  // Never expose stage or service detail without authenticated ownership.
  if (!identity) return null;
  const job = await ctx.db.query('deletionJobs').withIndex('by_receipt', q => q.eq('receipt', receipt)).first();
  if (!job || job.owner !== identity.tokenIdentifier) return null;
  return { stage: job.stage, errorCategory: job.errorCategory ?? null, completedAt: job.completedAt ?? null };
} });
/**
 * A deletion completes by removing the Clerk identity, so the device can no
 * longer authenticate to learn that it should clear its local database. The
 * receipt is a high-entropy, SecureStore-held cleanup capability; expose only
 * the completed bit here, never an in-progress stage or service error.
 */
export const completionStatus = query({ args: { receipt: v.string() }, handler: async (ctx, { receipt }) => {
  if (!/^[0-9a-f-]{72}$/.test(receipt)) return null;
  const job = await ctx.db.query('deletionJobs').withIndex('by_receipt', q => q.eq('receipt', receipt)).first();
  return job?.stage === 'completed' ? { completed: true } : null;
} });
export const retry = mutation({ args: {}, handler: async ctx => {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) throw Error('Authentication required');
  const job = await ctx.db.query('deletionJobs').withIndex('by_owner', q => q.eq('owner', identity.tokenIdentifier)).first();
  if (!job || job.stage !== 'retry_required') throw Error('No retry is required');
  await ctx.db.patch(job._id, { stage: job.retryStage ?? 'cloud_pending', errorCategory: undefined, updatedAt: Date.now() });
  await ctx.scheduler.runAfter(0, internal.accountDeletionActions.processJob, { jobId: job._id });
} });

export const cleanBatch = internalMutation({ args: { jobId: v.id('deletionJobs') }, handler: async (ctx, { jobId }) => {
  const job = await ctx.db.get(jobId);
  if (!job || job.stage !== 'cloud_pending') return false;
  for (const table of privateTables) {
    const rows = await ctx.db.query(table as 'profiles').withIndex('by_owner', q => q.eq('owner', job.owner)).take(50);
    if (!rows.length) continue;
    for (const row of rows) await ctx.db.delete(row._id);
    return true;
  }
  await ctx.db.patch(jobId, { stage: 'revenuecat_pending', updatedAt: Date.now() });
  return false;
} });
export const advance = internalMutation({ args: { jobId: v.id('deletionJobs'), from: stage, to: stage }, handler: async (ctx, { jobId, from, to }) => {
  const job = await ctx.db.get(jobId);
  if (job?.stage === from) await ctx.db.patch(jobId, { stage: to, attempts: 0, errorCategory: undefined, updatedAt: Date.now() });
} });
export const complete = internalMutation({ args: { jobId: v.id('deletionJobs') }, handler: async (ctx, { jobId }) => {
  const job = await ctx.db.get(jobId);
  if (job?.stage !== 'clerk_pending') return;
  const now = Date.now();
  await ctx.db.patch(jobId, { stage: 'completed', completedAt: now, updatedAt: now, errorCategory: undefined });
  await ctx.scheduler.runAfter(20 * 24 * 60 * 60 * 1000, internal.accountDeletion.expire, { jobId });
} });
export const fail = internalMutation({ args: { jobId: v.id('deletionJobs'), retryStage: stage, errorCategory: v.string() }, handler: async (ctx, { jobId, retryStage, errorCategory }) => {
  const job = await ctx.db.get(jobId);
  if (!job || job.stage === 'completed') return;
  const attempts = job.attempts + 1;
  await ctx.db.patch(jobId, { stage: 'retry_required', retryStage, errorCategory, attempts, updatedAt: Date.now() });
  const delay = Math.min(60 * 60 * 1000, 30_000 * 2 ** Math.min(attempts, 7));
  await ctx.scheduler.runAfter(delay, internal.accountDeletion.resume, { jobId });
} });
export const resume = internalMutation({ args: { jobId: v.id('deletionJobs') }, handler: async (ctx, { jobId }) => {
  const job = await ctx.db.get(jobId);
  if (!job || job.stage !== 'retry_required') return;
  await ctx.db.patch(jobId, { stage: job.retryStage ?? 'cloud_pending', updatedAt: Date.now() });
  await ctx.scheduler.runAfter(0, internal.accountDeletionActions.processJob, { jobId });
} });
export const expire = internalMutation({ args: { jobId: v.id('deletionJobs') }, handler: async (ctx, { jobId }) => {
  const job = await ctx.db.get(jobId);
  if (job?.stage !== 'completed' || !job.completedAt) return;
  const remaining = 30 * 24 * 60 * 60 * 1000 - (Date.now() - job.completedAt);
  if (remaining <= 0) await ctx.db.delete(jobId);
  else await ctx.scheduler.runAfter(Math.min(remaining, 20 * 24 * 60 * 60 * 1000), internal.accountDeletion.expire, { jobId });
} });
