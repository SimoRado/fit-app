import { paginationOptsValidator } from 'convex/server';
import { v } from 'convex/values';
import { internal } from './_generated/api';
import { internalMutation, mutation, query, type MutationCtx, type QueryCtx } from './_generated/server';
import { day, requireAuthenticatedOwner, requireOwner, timestamp } from './security';
import { historySnapshotWins, kinds, syncRecordFields, type Kind } from './syncContract';
import { PRIVACY_VERSION } from '../shared/legalVersions';

const kind = v.union(...kinds.map(v.literal));
const parent: Partial<Record<Kind, { kind: Kind; field: string }>> = {
  habits: { kind: 'profile', field: 'owner_id' }, missions: { kind: 'profile', field: 'owner_id' }, routines: { kind: 'profile', field: 'owner_id' },
  workouts: { kind: 'profile', field: 'owner_id' }, weights: { kind: 'profile', field: 'owner_id' }, measurements: { kind: 'profile', field: 'owner_id' },
  rest_days: { kind: 'profile', field: 'owner_id' }, favorites: { kind: 'profile', field: 'owner_id' },
  habit_completions: { kind: 'habits', field: 'habit_id' }, habit_progress: { kind: 'habits', field: 'habit_id' }, mission_completions: { kind: 'missions', field: 'mission_id' },
  routine_exercises: { kind: 'routines', field: 'routine_id' }, workout_exercises: { kind: 'workouts', field: 'workout_id' },
  workout_sets: { kind: 'workout_exercises', field: 'workout_exercise_id' },
  nutrition_preferences: { kind: 'profile', field: 'owner_id' }, nutrition_targets: { kind: 'profile', field: 'owner_id' }, custom_foods: { kind: 'profile', field: 'owner_id' }, food_entries: { kind: 'profile', field: 'owner_id' },
  habit_days: { kind: 'profile', field: 'owner_id' },
};
const seedExercises = new Set(['bench','squat','deadlift','shoulder','curl','pullup','lat','legpress','plank','running']);
const numeric: Partial<Record<Kind, readonly string[]>> = {
  profile: ['height_cm','start_weight','target_weight'], exercises: ['custom'], habits: ['weekly_target','archived','target_value','increment','reminder_enabled','sort_order'], habit_progress: ['amount','target_snapshot'],
  missions: ['target','active'], routine_exercises: ['position'], workouts: ['duration_min','completed','elapsed_seconds','running_since_ms','paused_since_ms','paused_seconds','finished_at_ms'],
  workout_exercises: ['position'], workout_sets: ['set_number','reps','weight_kg','duration_sec','completed'],
  weights: ['kg'], measurements: ['value'],
  nutrition_preferences: ['enabled'], nutrition_targets: ['kcal','protein','carbs','fat'], custom_foods: ['kcal_100','protein_100','carbs_100','fat_100'], food_entries: ['grams','kcal','protein','carbs','fat','kcal_100','protein_100','carbs_100','fat_100'],
  habit_days: ['eligible','completed','percent'],
};
const nullable = new Set(['target_weight','reminder_time','duration_min','reps','weight_kg','duration_sec','food_id','catalog_food_id','grams','kcal_100','protein_100','carbs_100','fat_100','running_since_ms','paused_since_ms','finished_at_ms']);
const integral = new Set(['eligible','custom','weekly_target','archived','reminder_enabled','sort_order','target','active','position','duration_min','completed','set_number','reps','duration_sec','enabled','elapsed_seconds','running_since_ms','paused_since_ms','paused_seconds','finished_at_ms']);
const nonnegative = new Set(['eligible','percent','position','sort_order','amount','duration_min','reps','weight_kg','duration_sec','value','grams','kcal','protein','carbs','fat','kcal_100','protein_100','carbs_100','fat_100','elapsed_seconds','running_since_ms','paused_since_ms','paused_seconds','finished_at_ms']);
const booleanNumber = new Set(['custom','archived','reminder_enabled','active','completed','enabled']);

function parseRow(kind: Kind, id: string, payload: string) {
  if (payload.length > 20000) throw Error('Record too large');
  let raw: unknown;
  try { raw = JSON.parse(payload); } catch { throw Error('Invalid record'); }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw Error('Invalid record');
  const row = raw as Record<string, unknown>;
  const allowed = syncRecordFields[kind];
  const legacyHabit = kind === 'habits' && Object.keys(row).length === allowed.length - 7 && allowed.slice(0, -7).every(key => key in row);
  const legacyFoodEntry = kind === 'food_entries' && Object.keys(row).length === allowed.length - 1 && allowed.slice(0, -1).every(key => key in row);
  if (!legacyHabit && !legacyFoodEntry && (Object.keys(row).length !== allowed.length || allowed.some(key => !(key in row)))) throw Error('Invalid record fields');
  for (const [field, value] of Object.entries(row)) {
    if (value === null && nullable.has(field) && !(kind === 'custom_foods' && field.endsWith('_100'))) continue;
    if (numeric[kind]?.includes(field)) {
      const max = field.endsWith('_ms') ? 1e13 : 1e9;
      if (typeof value !== 'number' || !Number.isFinite(value) || Math.abs(value) > max || (integral.has(field) && !Number.isInteger(value)) || (nonnegative.has(field) && value < 0) || (booleanNumber.has(field) && kind !== 'habit_days' && value !== 0 && value !== 1)) throw Error('Invalid record value');
    } else if (typeof value !== 'string' || value.length > (field === 'notes' || field === 'description' ? 10000 : kind === 'habit_days' && field === 'items' ? 16000 : 2000) || (['id','owner_id','habit_id','mission_id','routine_id','workout_id','workout_exercise_id','exercise_id','key'].includes(field) && !value)) throw Error('Invalid record value');
  }
  for (const field of ['day','birth_date','start_date','effective_day']) if (typeof row[field] === 'string') day(row[field]);
  for (const field of ['created_at','completed_at','started_at','updated_at']) if (typeof row[field] === 'string') timestamp(row[field]);
  if (kind === 'weights' && (row.kg as number) <= 0) throw Error('Invalid weight');
  if (kind === 'profile' && ((row.height_cm as number) <= 0 || (row.start_weight as number) <= 0 || (row.target_weight !== null && (row.target_weight as number) <= 0))) throw Error('Invalid profile');
  if (kind === 'habits' && (!['daily','days','quota'].includes(String(row.frequency)) || (row.weekly_target as number) < 1 || (row.weekly_target as number) > 7)) throw Error('Invalid habit');
  if (kind === 'habits' && !legacyHabit) {
    if (!['boolean','quantity'].includes(String(row.habit_type)) || (row.target_value as number) <= 0 || (row.increment as number) <= 0 || (row.target_value as number) > 1000000 || (row.increment as number) > 1000000) throw Error('Invalid habit target');
    let times: unknown;
    try { times = JSON.parse(String(row.reminder_times)); } catch { throw Error('Invalid reminder times'); }
    if (!Array.isArray(times) || times.length > 6 || times.some(time => typeof time !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time))) throw Error('Invalid reminder times');
  }
  if (kind === 'habit_progress' && ((row.amount as number) > 100000000 || (row.target_snapshot as number) <= 0 || row.id !== `${row.habit_id}:${row.day}`)) throw Error('Invalid habit progress');
  if (kind === 'habit_days') validHistoryDay(row);
  if (kind === 'exercises' && !['weight_reps','reps','duration'].includes(String(row.metric))) throw Error('Invalid exercise');
  if (kind === 'profile' && !['en','fr','ar'].includes(String(row.language))) throw Error('Invalid language');
  if (kind === 'nutrition_targets' && (row.kcal as number) <= 0) throw Error('Invalid calorie target');
  if (kind === 'nutrition_targets' && row.id !== `${row.owner_id}:${row.effective_day}`) throw Error('Invalid target ID');
  if (kind === 'food_entries' && (!['breakfast','lunch','dinner','snacks'].includes(String(row.meal)) || (row.grams !== null && (row.grams as number) <= 0))) throw Error('Invalid food entry');
  if (kind === 'workouts' && !['draft','running','paused','completed'].includes(String(row.session_status))) throw Error('Invalid workout status');
  if ((kind === 'custom_foods' || kind === 'food_entries') && !(row.name as string).trim()) throw Error('Invalid food name');
  if ((kind === 'custom_foods' || kind === 'food_entries') && (row.name as string).length > 120) throw Error('Invalid food name');
  if (kind === 'food_entries' && row.grams !== null && (row.grams as number) > 10000) throw Error('Invalid portion');
  if (kind === 'food_entries' && row.catalog_food_id != null && !/^fd_[A-Za-z0-9]+$/.test(String(row.catalog_food_id))) throw Error('Invalid catalog food ID');
  if (kind === 'nutrition_targets' || kind === 'custom_foods' || kind === 'food_entries') {
    const limit = (field: string) => field === 'kcal' || field === 'kcal_100' ? 10000 : 2000;
    for (const [field, value] of Object.entries(row)) if (['kcal','protein','carbs','fat','kcal_100','protein_100','carbs_100','fat_100'].includes(field) && value !== null && (value as number) > limit(field)) throw Error('Invalid nutrition value');
  }
  const expected = kind === 'habit_completions' || kind === 'habit_progress' ? `${row.habit_id}:${row.day}`
    : kind === 'mission_completions' ? `${row.mission_id}:${row.day}`
    : kind === 'rest_days' ? `${row.owner_id}:${row.day}`
    : kind === 'favorites' ? `${row.owner_id}:${row.card_id}`
    : kind === 'preferences' ? row.key : kind === 'nutrition_preferences' ? row.owner_id : row.id;
  if (expected !== id) throw Error('Record ID mismatch');
  if (kind === 'exercises' && row.custom !== 1) throw Error('Only custom exercises may sync');
  return row;
}

/** A History day snapshot must be internally consistent: counts derive from its own items. */
function validHistoryDay(row: Record<string, unknown>) {
  if (!['open','final'].includes(String(row.status)) || !['tracked','reconstructed'].includes(String(row.source)) || row.id !== `${row.owner_id}:${row.day}`) throw Error('Invalid habit history');
  let items: unknown;
  try { items = JSON.parse(String(row.items)); } catch { throw Error('Invalid habit history'); }
  if (!Array.isArray(items) || items.length > 200) throw Error('Invalid habit history');
  for (const item of items as Record<string, unknown>[]) {
    if (!item || typeof item !== 'object' || typeof item.h !== 'string' || !item.h || item.h.length > 200 || typeof item.n !== 'string' || item.n.length > 200 || (item.d !== 0 && item.d !== 1) || (item.t !== 'b' && item.t !== 'q')) throw Error('Invalid habit history');
    for (const key of ['g','a'] as const) if (item[key] !== undefined && (typeof item[key] !== 'number' || !Number.isFinite(item[key]) || (item[key] as number) < 0 || (item[key] as number) > 100000000)) throw Error('Invalid habit history');
  }
  const done = (items as { d: number }[]).reduce((sum, item) => sum + item.d, 0);
  const eligible = row.eligible as number, completed = row.completed as number, percent = row.percent as number;
  if (eligible !== items.length || completed !== done || percent > 100 || Math.abs(percent - (eligible ? completed / eligible * 100 : 0)) > 0.001) throw Error('Invalid habit history');
}

async function ownedRecord(ctx: Pick<MutationCtx | QueryCtx, 'db'>, owner: string, kind: Kind, clientId: string) {
  return ctx.db.query('syncRecords').withIndex('by_owner_kind_id', q => q.eq('owner', owner).eq('kind', kind).eq('clientId', clientId)).unique();
}

const MAX_RECORDS = 100_000;
const MAX_LIVE_BYTES = 100 * 1024 * 1024;
const MAX_OPERATION_RECEIPTS = 500_000;
const MAX_PAYLOAD_CHARS = 20_000;
const RATE_BURST = 200;
const RATE_PER_MS = 20 / 1000;
const PAGE_LIMIT = 50;
const SYNC_PAUSE_RETRY_MS = 60_000;

function utf8Bytes(value: string) { return new TextEncoder().encode(value).length; }
function canonical(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  const object = value as Record<string, unknown>;
  return `{${Object.keys(object).sort().map(key => `${JSON.stringify(key)}:${canonical(object[key])}`).join(',')}}`;
}
async function operationFingerprint(kind: Kind, clientId: string, payload: string | null, expectedRevision: number) {
  const semanticPayload = payload === null ? null : JSON.parse(payload) as unknown;
  const input = new TextEncoder().encode(canonical([kind, clientId, semanticPayload, expectedRevision]));
  const digest = await crypto.subtle.digest('SHA-256', input);
  return [...new Uint8Array(digest)].map(value => value.toString(16).padStart(2, '0')).join('');
}
async function syncStateForOwner(ctx: MutationCtx, owner: string) {
  return ctx.db.query('syncState').withIndex('by_owner', q => q.eq('owner', owner)).unique();
}
async function ensureBoundOwner(ctx: Pick<QueryCtx | MutationCtx, 'auth' | 'db'>, expectedSubject: string) {
  if (!expectedSubject || expectedSubject.length > 255) throw Error('Sync protocol upgrade required');
  const owner = await requireOwner(ctx);
  const identity = await ctx.auth.getUserIdentity();
  if (!identity || identity.subject !== expectedSubject) throw Error('Sync account mismatch');
  return owner;
}
async function ensureAuthenticatedBoundOwner(ctx: Pick<QueryCtx | MutationCtx, 'auth' | 'db'>, expectedSubject: string) {
  if (!expectedSubject || expectedSubject.length > 255) throw Error('Sync protocol upgrade required');
  const owner = await requireAuthenticatedOwner(ctx);
  const identity = await ctx.auth.getUserIdentity();
  if (!identity || identity.subject !== expectedSubject) throw Error('Sync account mismatch');
  return owner;
}
async function requireSyncAuthorization(ctx: Pick<QueryCtx | MutationCtx, 'db'>, owner: string) {
  const eligibility = await ctx.db.query('eligibility').withIndex('by_owner', q => q.eq('owner', owner)).first();
  if (!eligibility?.healthSyncAuthorizedAt || eligibility.healthSyncAuthorizationState === 'withdrawn' || eligibility.privacyVersion !== PRIVACY_VERSION) throw Error('Current account data authorization required');
}
/** Reversible operator containment for a single development account during data recovery. */
function assertNotRecoveryHeld(subject: string) {
  if (isRecoveryHeld(subject)) throw Error('Sync recovery hold');
}
function isRecoveryHeld(subject: string) { return !!subject && process.env.CUBYFIT_SYNC_RECOVERY_HOLD_SUBJECT === subject; }
async function resetGeneration(ctx: Pick<QueryCtx | MutationCtx, 'db'>, owner: string) {
  return ctx.db.query('syncResetGenerations').withIndex('by_owner', q => q.eq('owner', owner)).unique();
}
async function requireCurrentGeneration(ctx: MutationCtx, owner: string, provided: string | undefined) {
  const reset = await resetGeneration(ctx, owner);
  if (reset && provided !== reset.generation) throw Error('Sync generation upgrade required');
}
/** Deployment-wide maintenance switch. It defers writes without touching queued client data. */
function syncIsPaused() { return process.env.CUBYFIT_SYNC_PAUSE_ALL === '1'; }
const initialState = (owner: string, now: number) => ({ owner, initialized: false, initializationCursor: null as string | null, initializingOperations: false, liveRecords: 0, liveBytes: 0, operationCount: 0, sequence: 0, rateTokens: RATE_BURST, rateUpdatedAt: now });

/** Existing cloud rows are counted once in bounded batches before writes can proceed. */
export const initializeUsageBatch = internalMutation({ args: { stateId: v.id('syncState') }, handler: async (ctx, { stateId }) => {
  const state = await ctx.db.get(stateId);
  if (!state || state.initialized) return;
  const deletion = await ctx.db.query('deletionJobs').withIndex('by_owner', q => q.eq('owner', state.owner)).first();
  if (deletion) return;
  if (!state.initializingOperations) {
    const page = await ctx.db.query('syncRecords').withIndex('by_owner', q => q.eq('owner', state.owner)).paginate({ cursor: state.initializationCursor ?? null, numItems: 100 });
    let liveRecords = 0, liveBytes = 0;
    for (const row of page.page) if (!row.deleted && typeof row.payload === 'string') { liveRecords++; liveBytes += utf8Bytes(row.payload); }
    await ctx.db.patch(stateId, {
      liveRecords: state.liveRecords + liveRecords, liveBytes: state.liveBytes + liveBytes,
      initialized: false, initializingOperations: page.isDone, initializationCursor: page.isDone ? null : page.continueCursor,
    });
    await ctx.scheduler.runAfter(0, internal.sync.initializeUsageBatch, { stateId });
    return;
  }
  const page = await ctx.db.query('syncOperations').withIndex('by_owner', q => q.eq('owner', state.owner)).paginate({ cursor: state.initializationCursor ?? null, numItems: 100 });
  await ctx.db.patch(stateId, {
    operationCount: (state.operationCount ?? 0) + page.page.length,
    initialized: page.isDone,
    initializationCursor: page.isDone ? undefined : page.continueCursor,
  });
  if (!page.isDone) await ctx.scheduler.runAfter(0, internal.sync.initializeUsageBatch, { stateId });
} });

export const ensureReady = mutation({ args: { expectedSubject: v.string(), expectedGeneration: v.optional(v.string()) }, handler: async (ctx, { expectedSubject, expectedGeneration }) => {
  const owner = await ensureBoundOwner(ctx, expectedSubject);
  if (isRecoveryHeld(expectedSubject)) return { ready: false as const, reason: 'recovery_hold' as const, retryAfterMs: SYNC_PAUSE_RETRY_MS };
  const reset = await resetGeneration(ctx, owner);
  if (reset && expectedGeneration !== reset.generation) return { ready: false as const, reason: 'reset_required' as const, retryAfterMs: SYNC_PAUSE_RETRY_MS };
  await requireSyncAuthorization(ctx, owner);
  if (syncIsPaused()) return { ready: false as const, retryAfterMs: SYNC_PAUSE_RETRY_MS };
  let state = await syncStateForOwner(ctx, owner);
  if (!state) {
    const [hasExistingRows, hasExistingOperations] = await Promise.all([
      ctx.db.query('syncRecords').withIndex('by_owner', q => q.eq('owner', owner)).first(),
      ctx.db.query('syncOperations').withIndex('by_owner', q => q.eq('owner', owner)).first(),
    ]);
    const hasExistingData = Boolean(hasExistingRows || hasExistingOperations);
    const stateId = await ctx.db.insert('syncState', { ...initialState(owner, Date.now()), initialized: !hasExistingData });
    if (hasExistingData) {
      await ctx.scheduler.runAfter(0, internal.sync.initializeUsageBatch, { stateId });
      return { ready: false as const, retryAfterMs: 2_000 };
    }
    state = await ctx.db.get(stateId);
  }
  if (!state) throw Error('Sync usage state is unavailable');
  if (!state.initialized) return { ready: false as const, retryAfterMs: 2_000 };
  return { ready: true as const };
} });

/** A one-time operator action, restricted to the held Development subject and an empty sync cloud. */
export const establishDevCleanStart = internalMutation({ args: { expectedSubject: v.string(), expectedOwner: v.string() }, handler: async (ctx, { expectedSubject, expectedOwner }) => {
  if (process.env.CUBYFIT_DEV_CLEAN_START_ALLOWED !== 'greedy-scorpion-117' || !isRecoveryHeld(expectedSubject) || expectedOwner !== `https://supreme-civet-424.clerk.accounts.dev|${expectedSubject}`) throw Error('Development clean start is not authorized');
  const existing = await resetGeneration(ctx, expectedOwner);
  if (existing) return { established: true as const, alreadyExisted: true as const };
  const [records, operations, state, reservation, eligibility] = await Promise.all([
    ctx.db.query('syncRecords').withIndex('by_owner', q => q.eq('owner', expectedOwner)).first(),
    ctx.db.query('syncOperations').withIndex('by_owner', q => q.eq('owner', expectedOwner)).first(),
    ctx.db.query('syncState').withIndex('by_owner', q => q.eq('owner', expectedOwner)).first(),
    ctx.db.query('syncProfileReservations').withIndex('by_owner', q => q.eq('owner', expectedOwner)).first(),
    ctx.db.query('eligibility').withIndex('by_owner', q => q.eq('owner', expectedOwner)).first(),
  ]);
  if (records || operations || state || reservation || !eligibility) throw Error('Development clean start requires an empty sync cloud and existing eligibility');
  await ctx.db.insert('syncResetGenerations', { owner: expectedOwner, generation: crypto.randomUUID(), createdAt: Date.now() });
  return { established: true as const, alreadyExisted: false as const };
} });

/** The generation is account-bound and contains no record payload. */
export const accountResetGeneration = query({ args: { expectedSubject: v.string() }, handler: async (ctx, { expectedSubject }) => {
  const owner = await ensureAuthenticatedBoundOwner(ctx, expectedSubject);
  const reset = await resetGeneration(ctx, owner);
  return reset?.generation ?? null;
} });

/** The profile record is authoritative; a reservation only coordinates new onboarding. */
export const profileIdentity = query({ args: { expectedSubject: v.string() }, handler: async (ctx, { expectedSubject }) => {
  const owner = await ensureAuthenticatedBoundOwner(ctx, expectedSubject);
  const profiles = await ctx.db.query('syncRecords').withIndex('by_owner_kind_id', q => q.eq('owner', owner).eq('kind', 'profile')).take(2);
  const active = profiles.filter(row => !row.deleted);
  if (active.length > 1) throw Error('Multiple cloud profiles require recovery');
  const reservation = await ctx.db.query('syncProfileReservations').withIndex('by_owner', q => q.eq('owner', owner)).unique();
  return { profileId: active[0]?.clientId ?? null, reservedId: reservation?.clientId ?? null };
} });

/** Convex mutations are serializable: concurrent new devices receive the same ID. */
export const reserveProfileIdentity = mutation({ args: { expectedSubject: v.string(), expectedGeneration: v.optional(v.string()) }, handler: async (ctx, { expectedSubject, expectedGeneration }) => {
  const owner = await ensureBoundOwner(ctx, expectedSubject);
  assertNotRecoveryHeld(expectedSubject);
  await requireCurrentGeneration(ctx, owner, expectedGeneration);
  await requireSyncAuthorization(ctx, owner);
  if (syncIsPaused()) throw Error('Cloud sync is paused for maintenance');
  const eligibility = await ctx.db.query('eligibility').withIndex('by_owner', q => q.eq('owner', owner)).first();
  if (!eligibility || !eligibility.acceptedAt) throw Error('Account eligibility must be completed first');
  const profiles = await ctx.db.query('syncRecords').withIndex('by_owner_kind_id', q => q.eq('owner', owner).eq('kind', 'profile')).take(2);
  const active = profiles.filter(row => !row.deleted);
  if (active.length > 1) throw Error('Multiple cloud profiles require recovery');
  if (active.length) return { profileId: active[0].clientId, existing: true as const };
  const prior = await ctx.db.query('syncProfileReservations').withIndex('by_owner', q => q.eq('owner', owner)).unique();
  if (prior) return { profileId: prior.clientId, existing: false as const };
  const profileId = crypto.randomUUID();
  await ctx.db.insert('syncProfileReservations', { owner, clientId: profileId, createdAt: Date.now() });
  return { profileId, existing: false as const };
} });

type ApplyArgs = { kind: Kind; clientId: string; payload: string | null; expectedRevision: number; operationId: string; expectedSubject?: string; expectedGeneration?: string };
export const apply = mutation({ args: { kind, clientId: v.string(), payload: v.union(v.string(), v.null()), expectedRevision: v.number(), operationId: v.string(), expectedSubject: v.optional(v.string()), expectedGeneration: v.optional(v.string()) }, handler: async (ctx, args: ApplyArgs) => {
  const owner = await requireOwner(ctx);
  // Old clients remain schema-compatible but cannot write under an unbound account context.
  if (!args.expectedSubject) throw Error('Sync protocol upgrade required');
  const identity = await ctx.auth.getUserIdentity();
  if (!identity || identity.subject !== args.expectedSubject) throw Error('Sync account mismatch');
  assertNotRecoveryHeld(identity.subject);
  await requireCurrentGeneration(ctx, owner, args.expectedGeneration);
  await requireSyncAuthorization(ctx, owner);
  if (syncIsPaused()) return { status: 'initializing' as const, retryAfterMs: SYNC_PAUSE_RETRY_MS };
  let state = await syncStateForOwner(ctx, owner);
  if (!state) {
    const [hasExistingRows, hasExistingOperations] = await Promise.all([
      ctx.db.query('syncRecords').withIndex('by_owner', q => q.eq('owner', owner)).first(),
      ctx.db.query('syncOperations').withIndex('by_owner', q => q.eq('owner', owner)).first(),
    ]);
    if (hasExistingRows || hasExistingOperations) {
      const stateId = await ctx.db.insert('syncState', initialState(owner, Date.now()));
      await ctx.scheduler.runAfter(0, internal.sync.initializeUsageBatch, { stateId });
      return { status: 'initializing' as const, retryAfterMs: 2_000 };
    }
    const stateId = await ctx.db.insert('syncState', { ...initialState(owner, Date.now()), initialized: true });
    state = await ctx.db.get(stateId);
  }
  if (!state) throw Error('Sync usage state is unavailable');
  if (!state.initialized) return { status: 'initializing' as const, retryAfterMs: 2_000 };

  const now = Date.now();
  const tokens = Math.min(RATE_BURST, state.rateTokens + Math.max(0, now - state.rateUpdatedAt) * RATE_PER_MS);
  if (tokens < 1) return { status: 'rate_limited' as const, retryAfterMs: Math.max(50, Math.ceil((1 - tokens) / RATE_PER_MS)) };
  const remainingTokens = tokens - 1;
  const chargeOnly = async () => ctx.db.patch(state!._id, { rateTokens: remainingTokens, rateUpdatedAt: now });
  const reject = async (code: string, message: string) => { await chargeOnly(); return { status: 'rejected' as const, code, message }; };

  if (!args.clientId || args.clientId.length > 200 || !/^[0-9a-f]{32}$/.test(args.operationId) || !Number.isSafeInteger(args.expectedRevision) || args.expectedRevision < 0) return reject('invalid_operation', 'Invalid sync operation');
  if (args.payload !== null && args.payload.length > MAX_PAYLOAD_CHARS) return reject('record_too_large', 'Record too large');
  let row: Record<string, unknown> | null;
  let fingerprint: string;
  try {
    row = args.payload === null ? null : parseRow(args.kind, args.clientId, args.payload);
    fingerprint = await operationFingerprint(args.kind, args.clientId, args.payload, args.expectedRevision);
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : 'Invalid record';
    return reject(message === 'Record too large' ? 'record_too_large' : 'invalid_record', message);
  }

  const prior = await ctx.db.query('syncOperations').withIndex('by_owner_operation', q => q.eq('owner', owner).eq('operationId', args.operationId)).unique();
  if (prior) {
    const same = prior.fingerprint ? prior.fingerprint === fingerprint : prior.kind === args.kind && prior.clientId === args.clientId && prior.payload === args.payload;
    if (!same) return reject('operation_id_reused', 'Operation ID reused with different data');
    await chargeOnly();
    return { status: 'applied' as const, revision: prior.revision };
  }

  const invalid = (code: string, message: string) => reject(code, message);
  if (row && args.kind === 'profile') {
    const eligibility = await ctx.db.query('eligibility').withIndex('by_owner', q => q.eq('owner', owner)).first();
    if (!eligibility || row.birth_date !== eligibility.birthDate) return invalid('invalid_record', 'Birth date correction requires support');
  }
  if (row) {
    const relation = parent[args.kind];
    if (relation) {
      const parentId = row[relation.field];
      if (typeof parentId !== 'string') return invalid('dependency', 'Parent record is not synchronized');
      const linked = await ownedRecord(ctx, owner, relation.kind, parentId);
      if (!linked || linked.deleted) return invalid('dependency', 'Parent record is not synchronized');
    }
    if (args.kind === 'food_entries' && row.food_id !== null) {
      const food = await ownedRecord(ctx, owner, 'custom_foods', String(row.food_id));
      if (!food || food.deleted) return invalid('dependency', 'Custom food is not synchronized');
    }
    if ((args.kind === 'routine_exercises' || args.kind === 'workout_exercises') && !seedExercises.has(String(row.exercise_id)) && !/^catalog:\d{4}$/.test(String(row.exercise_id))) {
      const exercise = await ownedRecord(ctx, owner, 'exercises', String(row.exercise_id));
      if (!exercise || exercise.deleted) return invalid('dependency', 'Exercise is not synchronized');
    }
  }

  const existing = await ownedRecord(ctx, owner, args.kind, args.clientId);
  const currentRevision = existing?.revision ?? 0;
  if (args.kind === 'profile' && !existing && args.payload !== null) {
    const profiles = await ctx.db.query('syncRecords').withIndex('by_owner_kind_id', q => q.eq('owner', owner).eq('kind', 'profile')).take(2);
    if (profiles.some(profile => !profile.deleted)) { await chargeOnly(); return { status: 'conflict' as const, revision: 0 }; }
    const reservation = await ctx.db.query('syncProfileReservations').withIndex('by_owner', q => q.eq('owner', owner)).unique();
    if (reservation && reservation.clientId !== args.clientId) { await chargeOnly(); return { status: 'conflict' as const, revision: 0 }; }
  }

  const operationCount = state.operationCount ?? 0;
  if (operationCount >= MAX_OPERATION_RECEIPTS && args.payload !== null) {
    await chargeOnly();
    return { status: 'quota_exceeded' as const, limit: 'operations' as const };
  }
  if (operationCount >= MAX_OPERATION_RECEIPTS && args.payload === null && existing?.deleted) {
    await chargeOnly();
    return { status: 'applied' as const, revision: currentRevision };
  }

  const appendOperation = async (revision: number, sequence: number, statePatch: { liveRecords?: number; liveBytes?: number } = {}) => {
    await ctx.db.patch(state!._id, { ...statePatch, operationCount: operationCount + 1, sequence, rateTokens: remainingTokens, rateUpdatedAt: now });
    await ctx.db.insert('syncOperations', { owner, operationId: args.operationId, kind: args.kind, clientId: args.clientId, fingerprint, revision, sequence });
  };
  if ((args.kind === 'habit_completions' || args.kind === 'mission_completions') && existing && !existing.deleted && args.payload !== null) {
    const sequence = state.sequence + 1;
    await appendOperation(currentRevision, sequence);
    return { status: 'applied' as const, revision: currentRevision };
  }

  let historyOverride = false;
  if (args.kind === 'habit_days' && existing && !existing.deleted && existing.payload && args.payload !== null && existing.payload !== args.payload && currentRevision !== args.expectedRevision) {
    if (!historySnapshotWins(row ?? {}, JSON.parse(existing.payload) as Record<string, unknown>)) { await chargeOnly(); return { status: 'conflict' as const, revision: currentRevision }; }
    historyOverride = true;
  }
  if (!existing && args.payload === null && args.expectedRevision === 0) {
    if (operationCount >= MAX_OPERATION_RECEIPTS) {
      await chargeOnly();
      return { status: 'applied' as const, revision: 0 };
    }
    const sequence = state.sequence + 1;
    await appendOperation(0, sequence);
    return { status: 'applied' as const, revision: 0 };
  }
  if (!historyOverride && currentRevision !== args.expectedRevision && !(existing && existing.payload === args.payload && existing.deleted === (args.payload === null))) {
    await chargeOnly();
    return { status: 'conflict' as const, revision: currentRevision };
  }

  const revision = historyOverride ? currentRevision + 1 : currentRevision === args.expectedRevision ? currentRevision + 1 : currentRevision;
  const shouldWriteRecord = historyOverride || (existing ? revision !== currentRevision : args.payload !== null);
  const oldLive = Boolean(existing && !existing.deleted && typeof existing.payload === 'string');
  const newLive = args.payload !== null;
  const recordDelta = Number(newLive) - Number(oldLive);
  const byteDelta = (newLive && args.payload !== null ? utf8Bytes(args.payload) : 0) - (oldLive && existing?.payload ? utf8Bytes(existing.payload) : 0);
  const nextCount = state.liveRecords + recordDelta;
  const nextBytes = state.liveBytes + byteDelta;
  if ((recordDelta > 0 && nextCount > MAX_RECORDS) || (byteDelta > 0 && nextBytes > MAX_LIVE_BYTES)) {
    await chargeOnly();
    return { status: 'quota_exceeded' as const, limit: nextCount > MAX_RECORDS ? 'records' as const : 'bytes' as const };
  }

  const sequence = state.sequence + 1;
  if (shouldWriteRecord && existing) await ctx.db.patch(existing._id, { payload: args.payload, deleted: args.payload === null, revision, updatedAt: now, sequence });
  else if (shouldWriteRecord && args.payload !== null) await ctx.db.insert('syncRecords', { owner, kind: args.kind, clientId: args.clientId, payload: args.payload, revision, deleted: false, updatedAt: now, sequence });
  await appendOperation(revision, sequence, { liveRecords: nextCount, liveBytes: nextBytes });
  return { status: 'applied' as const, revision };
} });

export const startSnapshot = query({ args: { expectedSubject: v.string() }, handler: async (ctx, { expectedSubject }) => {
  const owner = await ensureBoundOwner(ctx, expectedSubject);
  await requireSyncAuthorization(ctx, owner);
  const state = await ctx.db.query('syncState').withIndex('by_owner', q => q.eq('owner', owner)).unique();
  if (!state?.initialized) throw Error('Sync usage initialization is pending');
  return { watermark: state.sequence };
} });

export const snapshotPage = query({ args: { expectedSubject: v.string(), watermark: v.number(), paginationOpts: paginationOptsValidator }, handler: async (ctx, args) => {
  const owner = await ensureBoundOwner(ctx, args.expectedSubject);
  await requireSyncAuthorization(ctx, owner);
  const state = await ctx.db.query('syncState').withIndex('by_owner', q => q.eq('owner', owner)).unique();
  if (!state?.initialized || !Number.isSafeInteger(args.watermark) || args.watermark < 0 || args.watermark > state.sequence) throw Error('Sync snapshot cursor is invalid');
  if (args.paginationOpts.numItems > PAGE_LIMIT) throw Error('Page too large');
  return ctx.db.query('syncRecords').withIndex('by_owner', q => q.eq('owner', owner)).paginate(args.paginationOpts);
} });

export const changes = query({ args: { expectedSubject: v.string(), afterSequence: v.number(), watermark: v.number() }, handler: async (ctx, args) => {
  const owner = await ensureBoundOwner(ctx, args.expectedSubject);
  await requireSyncAuthorization(ctx, owner);
  const state = await ctx.db.query('syncState').withIndex('by_owner', q => q.eq('owner', owner)).unique();
  if (!state?.initialized || !Number.isSafeInteger(args.afterSequence) || !Number.isSafeInteger(args.watermark) || args.afterSequence < 0 || args.watermark < args.afterSequence || args.watermark > state.sequence) return { invalidCursor: true as const, events: [] as { kind: string; clientId: string; payload: string | null; revision: number; deleted: boolean }[], nextSequence: 0, done: true };
  const operations = await ctx.db.query('syncOperations').withIndex('by_owner_sequence', q => q.eq('owner', owner).gt('sequence', args.afterSequence).lte('sequence', args.watermark)).order('asc').take(PAGE_LIMIT + 1);
  const page = operations.slice(0, PAGE_LIMIT);
  const events = await Promise.all(page.map(async operation => {
    if (!operation.kind || !operation.clientId) return null;
    const record = await ownedRecord(ctx, owner, operation.kind as Kind, operation.clientId);
    return record
      ? { kind: record.kind, clientId: record.clientId, payload: record.payload, revision: record.revision, deleted: record.deleted }
      : { kind: operation.kind, clientId: operation.clientId, payload: null, revision: operation.revision, deleted: true };
  }));
  return { invalidCursor: false as const, events: events.filter((event): event is NonNullable<typeof event> => event !== null), nextSequence: operations.length > PAGE_LIMIT ? page[page.length - 1].sequence! : args.watermark, done: operations.length <= PAGE_LIMIT };
} });

/** Kept for older read-only clients; new clients use the bound snapshot and change cursors. */
export const page = query({ args: { paginationOpts: paginationOptsValidator }, handler: async (ctx, { paginationOpts }) => {
  const owner = await requireOwner(ctx);
  await requireSyncAuthorization(ctx, owner);
  if (paginationOpts.numItems > 100) throw Error('Page too large');
  return ctx.db.query('syncRecords').withIndex('by_owner', q => q.eq('owner', owner)).paginate(paginationOpts);
} });
