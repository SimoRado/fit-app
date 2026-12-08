# Account deletion security

## Ownership and access controls

Convex data belongs to the authenticated Clerk identity's `tokenIdentifier` (`issuer` plus `subject`). Private public queries and mutations reject access once a deletion job exists for that owner. Starting deletion therefore blocks private reads, writes, and synchronization immediately, and automatic retry exhaustion never restores normal access. `health.ping` contains no personal data. Detailed `accountDeletion.status` requires both an authenticated owner and the high-entropy receipt; it returns stage, attempt count and timing, but no provider response. The unauthenticated `completionStatus` endpoint accepts a receipt capability and returns only `pending`, `completed`, or `unknown`.

## Data removed and retained

The owner-indexed deletion inventory is `ageRejections`, `eligibility`, `profiles`, `habits`, `habitCompletions`, `missions`, `missionCompletions`, custom `exercises`, `routines`, `workouts` (including nested exercises and sets), `weights`, `measurements`, `restDays`, `favorites`, `preferences`, `syncRecords`, `syncOperations`, `syncState` (usage, sequence and sync rate state), `securityRateLimits` (including deletion rate buckets), and `appleDeletionChallenges`. Cloud rows are removed in batches of at most 50 from one owner index at a time. The shared exercise catalog is not owner data and is not deleted. There are no current Convex storage-file references.

Local cleanup removes the exact account-specific SQLite database, its cursors, conflicts and outbox, the matching widget snapshot and that account's reminders, then signs out only if the same account remains active. An already-missing database is treated as a completed step. Cleanup stages are repeatable and serialized per account; the pending receipt is removed last. If account B is active while account A's confirmed cleanup resumes, A's database can be removed, but B's session, database, reminders and widget state are not cleared.

Deletion jobs retain the owner binding and raw receipt for 30 days after confirmed completion to support returning devices. Incomplete and `needs_support` jobs are retained until resolved. A separate table retains only SHA-256 receipt hash, completion timestamp and expiry timestamp for **180 days from confirmed completion**, including the first 30 days while the full job remains. This small, ownerless capability-hash record lets an offline device distinguish a previously confirmed deletion from an unknown receipt after the full job is purged. It does not retain email or fitness records. Evidence is deleted after that 180-day window; beyond it an offline receipt is `unknown`, not proof of success. A second ownerless table retains the SHA-256 hash alone indefinitely to prevent a high-entropy receipt from ever being rebound to a different deletion job. This hash is not a completion record and is never accepted as proof of deletion. A hash may be associated with other information; we do not characterize it as legally anonymous. This narrow anti-replay record is the only unbounded deletion-receipt retention. These are application retention policies, not provider retention guarantees. Do not add age-based pruning to sync operation receipts: the 500,000 receipt ceiling is a lifetime limit and is documented in the Phase 2 report.

## Request and provider sequence

The client requires typing `DELETE-ACCOUNT`, obtains recent Clerk email-code reverification or fresh native Apple authorization, and persists a high-entropy receipt in SecureStore before making a deletion request. The receipt is two UUIDs (72 hexadecimal/hyphen characters). A server transaction creates one job per owner, enforces receipt-hash uniqueness, binds the job to that owner, and returns the canonical receipt. If a response is lost, the saved receipt can recover the same job through the minimal completion endpoint. Repeating a request for the same owner returns that owner's existing job and receipt; another owner cannot claim a used receipt. Detailed status is authenticated and owner-bound.

For Apple accounts, fresh native authorization must match the owner-bound server challenge, one-time nonce, Apple subject, identity token and exchanged authorization code. The server revokes Apple's token before creating the deletion job. The manual fallback is still explicit and records that Apple revocation was not completed; it does not turn a failed automated revocation into success. Clerk email reverification continues to require a current signed session with a factor verified within 10 minutes. The production feature gate for Apple deletion remains closed until the Apple server configuration is verified.

After the job is created, the server removes cloud records, confirms RevenueCat customer deletion, deletes the Clerk identity, then marks the job complete. RevenueCat search responses must be well formed and unpaginated; a matching customer must include the Clerk ID and no other identified account. Missing individual customers and Clerk users are idempotent; a missing project/list or alias route is a configuration/API failure, not evidence the customer is gone. A shared customer is preserved for operator review. `REVENUECAT_PROJECT_ID` must equal the independently configured `REVENUECAT_EXPECTED_PROJECT_ID` before a job begins and before each worker stage; this safeguard is preserved.

## Failure classification and retries

Provider status and response semantics determine classification. Network failures and 15-second request timeouts, HTTP 408/425/423, 429, and 5xx responses are transient; provider `Retry-After` seconds or HTTP-date is honored. Rate limits without a valid `Retry-After` use the local schedule. A still-present RevenueCat customer after a successful delete request is treated as transient pending confirmation. HTTP 401/403, missing credentials, a project mismatch, invalid/malformed or paginated responses, missing project/list or alias endpoints, unexpected non-retryable 4xx errors, ambiguous customers, and customers shared with another identified account require intervention. A missing RevenueCat customer or Clerk user is idempotent success.

There are at most five automatic retries after the first failed attempt. Delays are 30 seconds, 2 minutes, 8 minutes, 30 minutes and 2 hours, each with ±20% jitter. A valid provider delay takes precedence when longer. An invalid or greater-than-seven-day provider delay enters `needs_support` instead of creating a long or unbounded schedule. Permanent errors go directly to `needs_support`. In that state the server keeps all private access blocked, stops automatic processing and does not represent the account as deleted.

Convex mutations atomically claim a worker lease and advance a job generation. Each generation has one effective scheduled worker; a duplicate or stale generation cannot claim, advance or fail the job. A three-minute lease exceeds the four sequential 15-second RevenueCat request deadlines and leaves processing overhead. A recovery job counts an interrupted worker toward the same five-retry ceiling; repeated crashes enter `needs_support` rather than looping forever. Provider calls have a 15-second timeout. Stale retry jobs and stale operator recovery requests are guarded by generation checks.

## Operator support procedure

There is no configured email or Sentry alert for this state, so no delivery is claimed. The durable `needs_support` state is available to authorized project operators through the internal, paginated `accountDeletion.operatorNeedsSupport` query. Review it as part of the Convex operational queue. It exposes only the job ID, safe category, stage, attempts, update time and generation; it does not include raw provider messages or credentials.

1. Use an authenticated Convex operator session to inspect the support queue and the specific job's safe `errorCategory`.
2. Resolve the underlying project, credential, permission, ambiguous-customer, or provider issue. For a shared RevenueCat customer, establish ownership safely before changing any customer data; do not delete that shared customer as a shortcut.
3. Re-check the expected RevenueCat project pin and provider configuration through the approved owner dashboard procedure below. Do not copy secret values into the job, logs, or user-facing messages.
4. Invoke the internal `accountDeletion.operatorRecover` mutation only for the reviewed job ID and current generation shown by the support query. This resets the automatic attempt counter and schedules one new worker generation; it is unavailable to ordinary clients.
5. Verify authenticated status and the minimal public completion result. If the issue remains, the job returns to `needs_support`; the account remains blocked. Contact the user through the existing verified support address, `privacy@cubyfit.app`, without sending provider details.

## Device recovery and user-visible states

The app stores the receipt and account identifier in SecureStore before network submission. It can recover a lost response by polling with the same receipt. A confirmed completion permits idempotent local cleanup. A `pending` result leaves account deletion in progress. An `unknown` or expired receipt never triggers local database deletion or a cloud-deleted message. The user can return to sign-in while preserving the unresolved receipt and local data; a subsequent account's local data remains independent. If cleanup has been confirmed, each device-local cleanup step can safely resume after interruption.

The UI distinguishes ordinary processing, transient retry, intervention required, confirmed cloud completion and unknown status in English, French and Arabic. The support state tells the user deletion is pending and needs assistance, says the account remains blocked, and links to the existing support address. Provider response bodies, secrets, email, and fitness data are never included in public status or UI messages.

## Development configuration

Only the development Convex deployment `greedy-scorpion-117` was previously identified for development. Before exercising provider deletion there, verify trusted environment values for `CLERK_JWT_KEY`, `CLERK_SECRET_KEY`, `REVENUECAT_SECRET_KEY`, `REVENUECAT_PROJECT_ID`, and the independently verified `REVENUECAT_EXPECTED_PROJECT_ID`, all belonging to the matching development Clerk and RevenueCat project. No environment variables were changed in Phase 3.

## Production configuration and deployment gate

The production Convex deployment `different-cat-438` needs values from the production Clerk instance and the RevenueCat project that contains the shipped App Store and Google Play apps:

- `CLERK_FRONTEND_API_URL`, `CLERK_JWT_KEY`, and `CLERK_SECRET_KEY` from the same production Clerk instance.
- `REVENUECAT_PROJECT_ID` and `REVENUECAT_EXPECTED_PROJECT_ID`, where the latter is independently verified from the actual app records, not derived automatically from the former.
- `REVENUECAT_SECRET_KEY`, a v2 secret with customer read and read/write permissions for that project.
- `APPLE_TEAM_ID`, `APPLE_SIGN_IN_KEY_ID`, `APPLE_SIGN_IN_PRIVATE_KEY`, and `APPLE_NATIVE_CLIENT_ID` before production Apple sign-in/deletion can be enabled.

Before deploying the updated backend, verify in RevenueCat that the iOS and Android shipped bundle/package identifiers and public SDK keys map to the configured project. If platform apps are in different projects, the current single-project deletion implementation is insufficient. Confirm the independent project ID and the secret's scope in Convex without exposing secret values. `REVENUECAT_EXPECTED_PROJECT_ID` must be verified and configured before deploying this backend; Phase 3 did not change dashboard settings or deploy Convex.

A safe end-to-end provider check requires separately authorized disposable accounts and a sandbox purchase in the intended project. No real customer data was deleted or tested. RevenueCat customer deletion does not cancel an App Store or Google Play subscription. Users must manage active subscriptions through the relevant store; when available, the app shows `CustomerInfo.managementURL`.

The RevenueCat API v2 response model and customer endpoints were checked against the [official customer API reference](https://www.revenuecat.com/docs/api-v2/customer). The project pin is a local consistency check: it detects disagreement between the two configured IDs but cannot prove that both are correct or inspect dashboard app mappings.

## Remaining risks and release checks

The account-specific SQLite files are not encrypted with SQLCipher. A compromised or rooted device may read them. No Clerk `user.deleted` webhook is configured; the durable scheduled job is the cleanup mechanism. Clerk email reverification requires an email-code factor available to the account. Operators must monitor the durable support queue because no external notification path is configured. Physical-device Apple authorization, app termination during cleanup, store subscription management, and provider deletion still need release testing. No legal or third-party retention guarantee is implied by this application policy.
