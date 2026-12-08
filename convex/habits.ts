import { mutation, query } from './_generated/server';
import { v } from 'convex/values';
import { clientId as validateClientId, requireOwner } from './security';

export const list = query({ args: {}, handler: async ctx => {
  const user = await requireOwner(ctx);
  const rows = await ctx.db.query('habits').withIndex('by_owner', q => q.eq('owner', user)).take(501);
  if (rows.length > 500) throw Error('Legacy habit list is too large');
  return rows;
} });

export const save = mutation({ args: { clientId: v.string(), name: v.string(), description: v.string(), category: v.string(), icon: v.string(), frequency: v.union(v.literal('daily'), v.literal('days'), v.literal('quota')), days: v.array(v.number()), weeklyTarget: v.number(), startDate: v.string(), archived: v.boolean(), reminderTime: v.optional(v.string()), createdAt: v.string() }, handler: async ctx => {
  await requireOwner(ctx);
  throw new Error('Legacy cloud writes are disabled; update the app to use versioned sync.');
} });

export const setCompletion = mutation({ args: { habitClientId: v.string(), day: v.string(), completed: v.boolean() }, handler: async ctx => {
  await requireOwner(ctx);
  throw new Error('Legacy cloud writes are disabled; update the app to use versioned sync.');
} });

export const completions = query({ args: { habitClientId: v.string() }, handler: async (ctx, { habitClientId }) => {
  const user = await requireOwner(ctx);
  validateClientId(habitClientId);
  const rows = await ctx.db.query('habitCompletions').withIndex('by_owner_habit', q => q.eq('owner', user).eq('habitClientId', habitClientId)).take(501);
  if (rows.length > 500) throw Error('Legacy completion list is too large');
  return rows;
} });
