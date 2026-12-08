'use node';

import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { verifyToken } from '@clerk/backend';
import { importPKCS8, jwtVerify, createRemoteJWKSet, SignJWT } from 'jose';
import { v } from 'convex/values';
import { internal } from './_generated/api';
import { action, internalAction } from './_generated/server';

const APPLE_ISSUER = 'https://appleid.apple.com';
const APPLE_KEYS_URL = new URL(`${APPLE_ISSUER}/auth/keys`);
const APPLE_TOKEN_URL = `${APPLE_ISSUER}/auth/token`;
const APPLE_REVOKE_URL = `${APPLE_ISSUER}/auth/revoke`;
const APPLE_NATIVE_CLIENT_ID = 'com.bettereveryday.fitness';
const appleKeys = createRemoteJWKSet(APPLE_KEYS_URL, { cooldownDuration: 30_000, timeoutDuration: 10_000 });

type AppleExternalAccount = { provider?: unknown; provider_user_id?: unknown; providerUserId?: unknown; verification?: { status?: unknown } | null };
type ClerkUser = { external_accounts?: AppleExternalAccount[] };
type AppleTokenResponse = { access_token?: string; refresh_token?: string; id_token?: string; error?: string };

export function recentFactor(value: unknown) { return Array.isArray(value) && value.some(age => typeof age === 'number' && age >= 0 && age < 10); }
export const deletionConfigKeys = ['CLERK_FRONTEND_API_URL', 'CLERK_JWT_KEY', 'CLERK_SECRET_KEY', 'REVENUECAT_SECRET_KEY', 'REVENUECAT_PROJECT_ID', 'REVENUECAT_EXPECTED_PROJECT_ID'] as const;
export const appleRevocationConfigKeys = ['APPLE_TEAM_ID', 'APPLE_SIGN_IN_KEY_ID', 'APPLE_SIGN_IN_PRIVATE_KEY', 'APPLE_NATIVE_CLIENT_ID'] as const;
export function missingDeletionConfig(env: Record<string, string | undefined>) { return deletionConfigKeys.filter(key => !env[key]?.trim()); }
// Independent owner attestation, never a fallback for the request target.
// Both values still require dashboard verification.
export function revenueCatDeletionConfig(env: Record<string, string | undefined>) {
  const key = env.REVENUECAT_SECRET_KEY?.trim();
  const project = env.REVENUECAT_PROJECT_ID?.trim();
  const expected = env.REVENUECAT_EXPECTED_PROJECT_ID?.trim();
  if (!key || !project || !expected) throw Error('revenuecat_not_configured');
  if (project !== expected) throw Error('revenuecat_project_mismatch');
  return { key, project };
}
function verifyDeletionProject() {
  try { revenueCatDeletionConfig(process.env); }
  catch { throw Error('Account deletion is not configured (RevenueCat project identity must be verified)'); }
}
export function missingAppleRevocationConfig(env: Record<string, string | undefined>) {
  const missing = appleRevocationConfigKeys.filter(key => !env[key]?.trim());
  if (env.APPLE_NATIVE_CLIENT_ID && env.APPLE_NATIVE_CLIENT_ID !== APPLE_NATIVE_CLIENT_ID) missing.push('APPLE_NATIVE_CLIENT_ID (must be com.bettereveryday.fitness)' as never);
  return missing;
}
function formBody(values: Record<string, string>) { return new URLSearchParams(values).toString(); }
export function secureAppleNonce() { return createHash('sha256').update(randomBytes(32)).digest('base64url'); }
function sameValue(left: string, right: string) { const a = Buffer.from(left); const b = Buffer.from(right); return a.length === b.length && timingSafeEqual(a, b); }
export function providerSubject(account: AppleExternalAccount) {
  if (account.provider !== 'apple' && account.provider !== 'oauth_apple') return null;
  const subject = typeof account.provider_user_id === 'string' ? account.provider_user_id : account.providerUserId;
  if (account.verification && account.verification.status !== undefined && account.verification.status !== 'verified') return null;
  return typeof subject === 'string' && subject.length > 0 ? subject : null;
}
async function boundedFetch(url: string, init: RequestInit, timeoutMs = 10_000) {
  const controller = new AbortController(); const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try { return await fetch(url, { ...init, signal: controller.signal }); } catch { throw Error('apple_network'); } finally { clearTimeout(timeout); }
}
type ClassifiedDeletionError = Error & { deletionCategory?: string; retryable?: boolean; retryAfterMs?: number };
function deletionError(category: string, retryable: boolean, retryAfterMs?: number): ClassifiedDeletionError {
  const error = Error(category) as ClassifiedDeletionError;
  error.deletionCategory = category; error.retryable = retryable; error.retryAfterMs = retryAfterMs;
  return error;
}
function retryAfterMs(response: Response) {
  const value = response.headers?.get?.('retry-after');
  if (!value) return undefined;
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) return Math.ceil(seconds * 1000);
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) ? Math.max(0, timestamp - Date.now()) : undefined;
}
export async function providerFetch(url: string, init: RequestInit, provider: 'revenuecat' | 'clerk', timeoutMs = 15_000) {
  const controller = new AbortController(); const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { ...init, signal: controller.signal });
    if (!response.body) return response;
    const body = await response.arrayBuffer();
    if (body && body.byteLength > 1_000_000) throw deletionError(`${provider}_request_failed`, false);
    const headers = new Headers(response.headers);
    headers.delete('content-length'); headers.delete('content-encoding'); headers.delete('transfer-encoding');
    const responseBody = body.byteLength && ![204, 205, 304].includes(response.status) ? body : null;
    return new Response(responseBody, { status: response.status, statusText: response.statusText, headers });
  }
  catch (cause) {
    const known = cause as Partial<ClassifiedDeletionError>;
    if (typeof known.deletionCategory === 'string') throw cause;
    throw deletionError(`${provider}_unavailable`, true);
  }
  finally { clearTimeout(timeout); }
}
async function clerkAppleSubject(clerkUserId: string) {
  const secret = process.env.CLERK_SECRET_KEY; if (!secret) throw Error('clerk_not_configured');
  let response: Response;
  try { response = await boundedFetch(`https://api.clerk.com/v1/users/${encodeURIComponent(clerkUserId)}`, { headers: { Authorization: `Bearer ${secret}` } }); } catch { throw Error('clerk_unavailable'); }
  if (response.status === 404) throw Error('clerk_user_not_found');
  if (response.status === 429) throw Error('clerk_rate_limit');
  if (response.status === 401 || response.status === 403) throw Error('clerk_permissions');
  if (!response.ok) throw Error('clerk_unavailable');
  const user = await response.json() as ClerkUser;
  const subjects = (user.external_accounts ?? []).map(providerSubject).filter((value): value is string => !!value);
  if (subjects.length > 1) throw Error('apple_identity_ambiguous');
  return subjects[0] ?? null;
}
async function verifyDeletionSession(ctx: any, args: { confirmation: string; sessionToken: string; receipt: string }, requireRecentFactor = true) {
  if (args.confirmation !== 'DELETE' || args.sessionToken.length > 8000 || !/^[0-9a-f-]{72}$/.test(args.receipt)) throw Error('Deletion confirmation required');
  const identity = await ctx.auth.getUserIdentity(); if (!identity) throw Error('Authentication required');
  const missing = missingDeletionConfig(process.env); if (missing.length) throw Error(`Account deletion is not configured (missing: ${missing.join(', ')})`);
  verifyDeletionProject();
  const token = await verifyToken(args.sessionToken, { jwtKey: process.env.CLERK_JWT_KEY! }).catch(() => { throw Error('Recent authentication required'); });
  if (token.sub !== identity.subject || token.iss !== identity.issuer || token.iss !== process.env.CLERK_FRONTEND_API_URL || (requireRecentFactor && !recentFactor((token as { fva?: unknown }).fva))) throw Error('Recent authentication required');
  return identity;
}
async function takeDeletionActionToken(ctx: any, owner: string) {
  const result = await ctx.runMutation(internal.accountDeletion.takeActionRateToken, { owner });
  if (!result.allowed) throw Error(`account_deletion_rate_limited:${result.retryAfterMs}`);
}
async function clientSecret() {
  if (missingAppleRevocationConfig(process.env).length) throw Error('apple_provider_not_configured');
  const key = await importPKCS8(process.env.APPLE_SIGN_IN_PRIVATE_KEY!.replace(/\\n/g, '\n'), 'ES256').catch(() => { throw Error('apple_provider_not_configured'); });
  return new SignJWT({}).setProtectedHeader({ alg: 'ES256', kid: process.env.APPLE_SIGN_IN_KEY_ID! }).setIssuer(process.env.APPLE_TEAM_ID!).setSubject(APPLE_NATIVE_CLIENT_ID).setAudience(APPLE_ISSUER).setIssuedAt().setExpirationTime('5m').sign(key);
}
export async function verifyAppleIdentityToken(token: string, expectedSubject: string, expectedNonce?: string) {
  let payload: Record<string, unknown>;
  try { ({ payload } = await jwtVerify(token, appleKeys, { issuer: APPLE_ISSUER, audience: APPLE_NATIVE_CLIENT_ID, algorithms: ['RS256'] })); } catch { throw Error('apple_identity_invalid'); }
  const subject = typeof payload.sub === 'string' ? payload.sub : ''; const nonce = typeof payload.nonce === 'string' ? payload.nonce : undefined;
  if (!sameValue(subject, expectedSubject)) throw Error('apple_subject_mismatch');
  if (expectedNonce && (!nonce || !sameValue(nonce, expectedNonce))) throw Error('apple_nonce_invalid');
}
export async function exchangeAppleCode(code: string) {
  const secret = await clientSecret();
  const response = await boundedFetch(APPLE_TOKEN_URL, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: formBody({ grant_type: 'authorization_code', client_id: APPLE_NATIVE_CLIENT_ID, client_secret: secret, code }) });
  const body = await response.json().catch(() => ({})) as AppleTokenResponse;
  if (!response.ok) { if (body.error === 'invalid_grant') throw Error('apple_code_invalid'); if (body.error === 'invalid_client') throw Error('apple_provider_not_configured'); throw Error('apple_exchange_failed'); }
  if (!body.id_token || (!body.refresh_token && !body.access_token)) throw Error('apple_exchange_failed');
  return body;
}
export async function revokeAppleToken(token: string, type: 'refresh_token' | 'access_token') {
  const secret = await clientSecret();
  const response = await boundedFetch(APPLE_REVOKE_URL, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: formBody({ client_id: APPLE_NATIVE_CLIENT_ID, client_secret: secret, token, token_type_hint: type }) });
  if (response.status === 200) return;
  const body = await response.json().catch(() => ({})) as { error?: string };
  if (body.error === 'invalid_client') throw Error('apple_provider_not_configured');
  throw Error('apple_revocation_failed');
}

const deletionArgs = { confirmation: v.string(), sessionToken: v.string(), receipt: v.string() };
/** Starts normal deletion or returns a private, one-use Apple authorization challenge. */
export const prepare = action({ args: deletionArgs, handler: async (ctx, args): Promise<{ kind: 'ready'; receipt: string; stage: string } | { kind: 'apple_authorization_required'; challengeId: string; nonce: string; expiresAt: number }> => {
  const identity = await verifyDeletionSession(ctx, args); await takeDeletionActionToken(ctx, identity.tokenIdentifier); const subject = await clerkAppleSubject(identity.subject);
  if (!subject) { const job = await ctx.runMutation(internal.accountDeletion.begin, { owner: identity.tokenIdentifier, clerkUserId: identity.subject, receipt: args.receipt, appleRevocation: 'not_applicable' }); return { kind: 'ready' as const, ...job }; }
  const challenge = await ctx.runMutation(internal.accountDeletion.createAppleChallenge, { owner: identity.tokenIdentifier, clerkUserId: identity.subject, receipt: args.receipt, appleSubject: subject, nonceHash: secureAppleNonce() });
  return { kind: 'apple_authorization_required', challengeId: challenge.challengeId, nonce: challenge.nonce, expiresAt: challenge.expiresAt };
} });
/**
 * Apple private-relay addresses can make Clerk email-code reverification unavailable to an
 * otherwise authenticated Apple account. A current signed Clerk session alone is not enough:
 * this creates the same short-lived, owner-bound challenge as the normal flow and deletion can
 * start only after submitAppleAuthorization verifies a fresh native Apple identity token,
 * matching provider subject, nonce, code exchange and revocation.
 */
export const prepareAppleReverification = action({ args: deletionArgs, handler: async (ctx, args): Promise<{ kind: 'apple_authorization_required'; challengeId: string; nonce: string; expiresAt: number }> => {
  const identity = await verifyDeletionSession(ctx, args, false); await takeDeletionActionToken(ctx, identity.tokenIdentifier); const subject = await clerkAppleSubject(identity.subject);
  if (!subject) throw Error('Apple reauthentication is not available for this account');
  const challenge = await ctx.runMutation(internal.accountDeletion.createAppleChallenge, { owner: identity.tokenIdentifier, clerkUserId: identity.subject, receipt: args.receipt, appleSubject: subject, nonceHash: secureAppleNonce() });
  return { kind: 'apple_authorization_required', challengeId: challenge.challengeId, nonce: challenge.nonce, expiresAt: challenge.expiresAt };
} });
/** Prevent old or web callers from silently bypassing Apple revocation. */
export const request = action({ args: deletionArgs, handler: async () => { throw Error('Use the account deletion preparation flow'); } });
export const submitAppleAuthorization = action({ args: { challengeId: v.id('appleDeletionChallenges'), receipt: v.string(), authorizationCode: v.string(), identityToken: v.string() }, handler: async (ctx, args): Promise<{ receipt: string; stage: string }> => {
  if (!/^[0-9a-f-]{72}$/.test(args.receipt) || args.authorizationCode.length < 8 || args.authorizationCode.length > 8_000 || args.identityToken.length < 32 || args.identityToken.length > 16_000) throw Error('Apple authorization is invalid');
  const identity = await ctx.auth.getUserIdentity(); if (!identity) throw Error('Authentication required');
  verifyDeletionProject();
  await takeDeletionActionToken(ctx, identity.tokenIdentifier);
  const challenge = await ctx.runMutation(internal.accountDeletion.consumeAppleChallenge, { challengeId: args.challengeId, owner: identity.tokenIdentifier, clerkUserId: identity.subject, receipt: args.receipt });
  await verifyAppleIdentityToken(args.identityToken, challenge.appleSubject, challenge.nonceHash);
  const tokens = await exchangeAppleCode(args.authorizationCode);
  await verifyAppleIdentityToken(tokens.id_token!, challenge.appleSubject, challenge.nonceHash);
  await revokeAppleToken(tokens.refresh_token ?? tokens.access_token!, tokens.refresh_token ? 'refresh_token' : 'access_token');
  await ctx.runMutation(internal.accountDeletion.discardAppleChallenges, { owner: identity.tokenIdentifier, receipt: args.receipt });
  return ctx.runMutation(internal.accountDeletion.begin, { owner: identity.tokenIdentifier, clerkUserId: identity.subject, receipt: args.receipt, appleRevocation: 'revoked' });
} });
/** TN3194 fallback: deletion proceeds and records that Apple revocation was manual. */
export const useManualAppleRevocationFallback = action({ args: deletionArgs, handler: async (ctx, args): Promise<{ receipt: string; stage: string }> => {
  const identity = await verifyDeletionSession(ctx, args); await takeDeletionActionToken(ctx, identity.tokenIdentifier); const subject = await clerkAppleSubject(identity.subject);
  if (!subject) throw Error('Apple authorization is not linked to this account');
  await ctx.runMutation(internal.accountDeletion.discardAppleChallenges, { owner: identity.tokenIdentifier, receipt: args.receipt });
  return ctx.runMutation(internal.accountDeletion.begin, { owner: identity.tokenIdentifier, clerkUserId: identity.subject, receipt: args.receipt, appleRevocation: 'manual_required' });
} });

type Customer = { id: string };
async function rcList(response: Response): Promise<Customer[]> {
  const body: unknown = await response.json().catch(() => { throw deletionError('revenuecat_request_failed', false); });
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw deletionError('revenuecat_request_failed', false);
  const { items, next_page: next } = body as { items?: unknown; next_page?: unknown };
  if (!Array.isArray(items) || items.some(item => !item || typeof item !== 'object' || typeof item.id !== 'string' || !item.id || item.id.length > 1500)) throw deletionError('revenuecat_request_failed', false);
  if (next !== undefined && next !== null && typeof next !== 'string') throw deletionError('revenuecat_request_failed', false);
  if (next) throw deletionError('revenuecat_ambiguous_customer', false);
  return items as Customer[];
}
async function rcRequest(path: string, method: 'GET' | 'DELETE', key: string) {
  const response = await providerFetch(`https://api.revenuecat.com${path}`, { method, headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' } }, 'revenuecat');
  if (response.status === 429) throw deletionError('revenuecat_rate_limit', true, retryAfterMs(response));
  if (response.status === 408 || response.status === 425 || response.status === 423 || response.status >= 500) throw deletionError('revenuecat_unavailable', true, retryAfterMs(response));
  if (response.status === 401 || response.status === 403) throw deletionError('revenuecat_permissions', false);
  // 404 is interpreted by each caller: a missing customer can be idempotent, while a missing
  // project/list route or aliases route is a permanent configuration/API failure.
  if (!response.ok && response.status !== 404) throw deletionError('revenuecat_request_failed', false);
  return response;
}
export async function deleteRevenueCatCustomer(clerkUserId: string) {
  const { key, project } = revenueCatDeletionConfig(process.env);
  const base = `/v2/projects/${encodeURIComponent(project)}/customers`;
  const search = await rcRequest(`${base}?search=${encodeURIComponent(clerkUserId)}&limit=100`, 'GET', key);
  // A missing project/list route is not evidence that this customer is absent.
  if (search.status === 404) throw deletionError('revenuecat_request_failed', false);
  const customers = await rcList(search);
  if (customers.length > 1) throw deletionError('revenuecat_ambiguous_customer', false);
  for (const customer of customers) {
    if (!/^[A-Za-z0-9_-]{1,1500}$/.test(customer.id)) throw Error('revenuecat_ambiguous_customer');
    const path = `${base}/${encodeURIComponent(customer.id)}`;
    const aliasesResponse = await rcRequest(`${path}/aliases?limit=100`, 'GET', key);
    // A customer found by search but missing an aliases endpoint is ambiguous.
    if (aliasesResponse.status === 404) throw deletionError('revenuecat_request_failed', false);
    const identifiers = (await rcList(aliasesResponse)).map(item => item.id);
    if (!identifiers.includes(clerkUserId)) throw deletionError('revenuecat_ambiguous_customer', false);
    if (identifiers.some(id => id !== clerkUserId && !id.startsWith('$RCAnonymousID:'))) throw deletionError('revenuecat_shared_customer', false);
    const deletion = await rcRequest(path, 'DELETE', key);
    if (deletion.status === 404) continue;
    if ((await rcRequest(path, 'GET', key)).status !== 404) throw deletionError('revenuecat_deletion_pending', true);
  }
}
export async function deleteClerkUser(clerkUserId: string) {
  const secret = process.env.CLERK_SECRET_KEY; if (!secret) throw deletionError('clerk_not_configured', false);
  const response = await providerFetch(`https://api.clerk.com/v1/users/${encodeURIComponent(clerkUserId)}`, { method: 'DELETE', headers: { Authorization: `Bearer ${secret}` } }, 'clerk');
  if (response.status === 404) return;
  if (response.status === 429) throw deletionError('clerk_rate_limit', true, retryAfterMs(response));
  if (response.status === 408 || response.status === 425 || response.status === 423 || response.status >= 500) throw deletionError('clerk_unavailable', true, retryAfterMs(response));
  if (response.status === 401 || response.status === 403) throw deletionError('clerk_permissions', false);
  if (!response.ok) throw deletionError('clerk_request_failed', false);
}
export function classifyDeletionFailure(cause: unknown) {
  const known = cause as Partial<ClassifiedDeletionError>;
  const category = typeof known.deletionCategory === 'string' ? known.deletionCategory
    : cause instanceof Error && /^[a-z_]+$/.test(cause.message) ? cause.message : 'deletion_unavailable';
  const permanent = new Set(['revenuecat_permissions', 'revenuecat_request_failed', 'revenuecat_not_configured', 'revenuecat_project_mismatch', 'revenuecat_ambiguous_customer', 'revenuecat_shared_customer', 'clerk_not_configured', 'clerk_permissions', 'clerk_request_failed', 'clerk_user_not_found']);
  const explicitlyTransient = known.retryable === true || new Set(['revenuecat_rate_limit', 'revenuecat_unavailable', 'revenuecat_deletion_pending', 'clerk_rate_limit', 'clerk_unavailable', 'apple_network']).has(category);
  return { category, retryable: explicitlyTransient || !permanent.has(category), retryAfterMs: typeof known.retryAfterMs === 'number' ? known.retryAfterMs : undefined };
}
export const processJob = internalAction({ args: { jobId: v.id('deletionJobs'), generation: v.optional(v.number()) }, handler: async (ctx, { jobId, generation: scheduledGeneration }) => {
  const generation = scheduledGeneration ?? 0;
  const leaseToken = randomBytes(16).toString('hex');
  const job = await ctx.runMutation(internal.accountDeletion.claim, { jobId, generation, leaseToken });
  if (!job) return;
  try {
    revenueCatDeletionConfig(process.env);
    if (job.stage === 'cloud_pending') await ctx.runMutation(internal.accountDeletion.cleanBatch, { jobId, generation, leaseToken });
    else if (job.stage === 'revenuecat_pending') { await deleteRevenueCatCustomer(job.clerkUserId); await ctx.runMutation(internal.accountDeletion.advance, { jobId, generation, leaseToken, from: 'revenuecat_pending', to: 'clerk_pending' }); }
    else if (job.stage === 'clerk_pending') { await deleteClerkUser(job.clerkUserId); await ctx.runMutation(internal.accountDeletion.complete, { jobId, generation, leaseToken }); }
  } catch (cause) {
    const failure = classifyDeletionFailure(cause);
    await ctx.runMutation(internal.accountDeletion.fail, { jobId, generation, leaseToken, retryStage: job.stage, errorCategory: failure.category, retryable: failure.retryable, ...(failure.retryAfterMs === undefined ? {} : { retryAfterMs: failure.retryAfterMs }) });
  }
} });
