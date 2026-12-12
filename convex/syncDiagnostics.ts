import { v } from 'convex/values';
import { internalQuery } from './_generated/server';

/** Read-only, exact-owner Development summary. Returns no row payloads or record IDs. */
export const ownerSummary = internalQuery({ args: { owner: v.string() }, handler: async (ctx, { owner }) => {
  if (process.env.CUBYFIT_DEV_DIAGNOSTICS !== 'enabled') throw Error('Development diagnostics are disabled');
  if (!/^https:\/\/supreme-civet-424\.clerk\.accounts\.dev\|(?:user_[A-Za-z0-9]+|user_codex_matrix_[a-f0-9]{16})$/.test(owner)) throw Error('Expected a Development owner');
  const [rows, operations, state, reservation, reset, eligibility] = await Promise.all([
    ctx.db.query('syncRecords').withIndex('by_owner', q => q.eq('owner', owner)).collect(),
    ctx.db.query('syncOperations').withIndex('by_owner', q => q.eq('owner', owner)).collect(),
    ctx.db.query('syncState').withIndex('by_owner', q => q.eq('owner', owner)).unique(),
    ctx.db.query('syncProfileReservations').withIndex('by_owner', q => q.eq('owner', owner)).unique(),
    ctx.db.query('syncResetGenerations').withIndex('by_owner', q => q.eq('owner', owner)).unique(),
    ctx.db.query('eligibility').withIndex('by_owner', q => q.eq('owner', owner)).unique(),
  ]);
  const live = rows.filter(row => !row.deleted);
  const profiles = live.filter(row => row.kind === 'profile');
  const profileId = profiles.length === 1 ? profiles[0].clientId : null;
  const counts: Record<string, number> = {};
  for (const row of live) counts[row.kind] = (counts[row.kind] ?? 0) + 1;
  const uniqueKeys = new Set(rows.map(row => `${row.kind}|${row.clientId}`));
  const withProfileParent = live.filter(row => row.payload && ['habits','missions','routines','workouts','weights','measurements','rest_days','favorites','nutrition_preferences','nutrition_targets','custom_foods','food_entries','habit_days'].includes(row.kind));
  const profileReferencesConsistent = profileId !== null && withProfileParent.every(row => {
    try { return (JSON.parse(row.payload!) as { owner_id?: unknown }).owner_id === profileId; }
    catch { return false; }
  });
  const latest = rows.reduce((value, row) => Math.max(value, row.updatedAt), 0);
  return {
    identityType: owner.split('|')[1].startsWith('user_codex_matrix_') ? 'synthetic_matrix' as const : 'clerk_subject_unverified' as const,
    eligibilityPresent: !!eligibility,
    profileExists: profileId !== null,
    profileCount: profiles.length,
    canonicalProfileConsistent: profileId === null ? null : (!reservation || reservation.clientId === profileId) && profileReferencesConsistent,
    resetGenerationPresent: !!reset,
    totalRows: rows.length,
    liveRows: live.length,
    tombstones: rows.length - live.length,
    duplicateKeys: rows.length - uniqueKeys.size,
    operationReceipts: operations.length,
    latestUpdate: latest ? new Date(latest).toISOString() : null,
    state: state ? { initialized: state.initialized, sequence: state.sequence, liveRecords: state.liveRecords, operationCount: state.operationCount ?? 0 } : null,
    kindCounts: counts,
  };
} });
