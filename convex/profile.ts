import { mutation, query } from './_generated/server';
import { v } from 'convex/values';
import { requireOwner } from './security';

export const current = query({ args: {}, handler: async ctx => {
  const user = await requireOwner(ctx);
  return ctx.db.query('profiles').withIndex('by_owner', q => q.eq('owner', user)).first();
} });

export const save = mutation({ args: {
  clientId: v.string(), name: v.string(), birthDate: v.string(), heightCm: v.number(), startWeight: v.number(), targetWeight: v.optional(v.number()), experience: v.string(), fitnessGoal: v.string(), growthGoals: v.string(), language: v.string(), completedAt: v.string(),
}, handler: async ctx => {
  await requireOwner(ctx);
  throw new Error('Legacy cloud writes are disabled; update the app to use versioned sync.');
} });
