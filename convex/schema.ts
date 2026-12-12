import { defineSchema, defineTable } from 'convex/server';
import { v } from 'convex/values';

export default defineSchema({
  eligibility: defineTable({ owner: v.string(), birthDate: v.string(), timeZone: v.string(), termsVersion: v.string(), privacyVersion: v.string(), acceptedAt: v.number(), healthSyncAuthorizedAt: v.optional(v.number()) }).index('by_owner', ['owner']),
  ageRejections: defineTable({ owner: v.string(), rejectedAt: v.number() }).index('by_owner', ['owner']),
  syncRecords: defineTable({ owner: v.string(), kind: v.string(), clientId: v.string(), payload: v.union(v.string(), v.null()), revision: v.number(), deleted: v.boolean(), updatedAt: v.number(), sequence: v.optional(v.number()) }).index('by_owner', ['owner']).index('by_owner_kind_id', ['owner', 'kind', 'clientId']),
  // Legacy payloads are optional so existing documents remain valid. New receipts store only a
  // server-computed fingerprint and sequence; keeping them indefinitely preserves long-offline dedup.
  syncOperations: defineTable({ owner: v.string(), operationId: v.string(), kind: v.optional(v.string()), clientId: v.optional(v.string()), payload: v.optional(v.union(v.string(), v.null())), fingerprint: v.optional(v.string()), revision: v.number(), sequence: v.optional(v.number()) }).index('by_owner', ['owner']).index('by_owner_operation', ['owner', 'operationId']).index('by_owner_sequence', ['owner', 'sequence']),
  syncState: defineTable({ owner: v.string(), initialized: v.boolean(), initializationCursor: v.optional(v.union(v.string(), v.null())), initializingOperations: v.optional(v.boolean()), liveRecords: v.number(), liveBytes: v.number(), operationCount: v.optional(v.number()), sequence: v.number(), rateTokens: v.number(), rateUpdatedAt: v.number() }).index('by_owner', ['owner']),
  syncProfileReservations: defineTable({ owner: v.string(), clientId: v.string(), createdAt: v.number() }).index('by_owner', ['owner']),
  syncResetGenerations: defineTable({ owner: v.string(), generation: v.string(), createdAt: v.number() }).index('by_owner', ['owner']),
  securityRateLimits: defineTable({ owner: v.string(), bucket: v.string(), tokens: v.number(), updatedAt: v.number() }).index('by_owner_bucket', ['owner', 'bucket']).index('by_owner', ['owner']),
  // Optional for deletion jobs created before Apple revocation metadata existed.
  // All new jobs are written with a concrete outcome by accountDeletion.begin.
   deletionJobs: defineTable({ owner: v.string(), clerkUserId: v.string(), receipt: v.string(), receiptHash: v.optional(v.string()), appleRevocation: v.optional(v.union(v.literal('not_applicable'), v.literal('revoked'), v.literal('manual_required'))), stage: v.union(v.literal('cloud_pending'), v.literal('revenuecat_pending'), v.literal('clerk_pending'), v.literal('completed'), v.literal('retry_required'), v.literal('needs_support')), retryStage: v.optional(v.union(v.literal('cloud_pending'), v.literal('revenuecat_pending'), v.literal('clerk_pending'))), attempts: v.number(), errorCategory: v.optional(v.string()), generation: v.optional(v.number()), leaseToken: v.optional(v.string()), leaseUntil: v.optional(v.number()), nextAttemptAt: v.optional(v.number()), operatorRecoveryCount: v.optional(v.number()), lastOperatorRecoveryAt: v.optional(v.number()), createdAt: v.number(), updatedAt: v.number(), completedAt: v.optional(v.number()) }).index('by_owner', ['owner']).index('by_receipt', ['receipt']).index('by_receipt_hash', ['receiptHash']).index('by_stage', ['stage']),
   // Minimal capability-hash evidence lets an offline device distinguish an old completion
   // from an unknown receipt after the full deletion job has been purged.
   deletionReceiptEvidence: defineTable({ receiptHash: v.string(), completedAt: v.number(), expiresAt: v.number() }).index('by_receipt_hash', ['receiptHash']).index('by_expiry', ['expiresAt']),
  // Ownerless, irreversible capability hashes prevent a receipt from ever being rebound to another job.
  deletionReceiptHashes: defineTable({ receiptHash: v.string(), createdAt: v.number() }).index('by_receipt_hash', ['receiptHash']),
  // The nonce is already a SHA-256 value supplied to Apple's native request.
  // Do not store authorization codes, identity tokens, or provider tokens.
  appleDeletionChallenges: defineTable({ owner: v.string(), clerkUserId: v.string(), receipt: v.string(), appleSubject: v.string(), nonceHash: v.string(), expiresAt: v.number(), createdAt: v.number(), consumedAt: v.optional(v.number()) }).index('by_owner', ['owner']).index('by_receipt', ['receipt']),
});
