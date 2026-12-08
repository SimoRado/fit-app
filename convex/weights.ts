import { mutation, query } from './_generated/server';
import { v } from 'convex/values';
import { requireOwner } from './security';

export const history = query({ args: {}, handler: async ctx => {
  const user = await requireOwner(ctx);
  const rows = await ctx.db.query('weights').withIndex('by_owner_day', q => q.eq('owner', user)).order('desc').take(501);
  if (rows.length > 500) throw Error('Legacy weight history is too large');
  return rows;
} });

export const save = mutation({ args: { clientId: v.string(), day: v.string(), kg: v.number(), note: v.string(), createdAt: v.string() }, handler: async ctx => {
  await requireOwner(ctx);
  throw new Error('Legacy cloud writes are disabled; update the app to use versioned sync.');
} });

export const remove = mutation({ args: { clientId: v.string() }, handler: async ctx => {
  await requireOwner(ctx);
  throw new Error('Legacy cloud writes are disabled; update the app to use versioned sync.');
} });
