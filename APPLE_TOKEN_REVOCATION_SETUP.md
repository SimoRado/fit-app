# Apple token revocation during account deletion

## Status

Implemented locally on 2026-12-01. This is not production validation. The iOS Apple-sign-in release gate remains false until the environment is configured, Convex is deployed to a test environment, and the real-device checklist below passes.

### Development deployment validation — 2026-12-01

The updated functions and additive schema were deployed successfully to the existing Convex development deployment `radouanmohammed654:fitapp:dev/radouanmohammed654` (`greedy-scorpion-117`). An initial deploy was safely rejected because a historical `deletionJobs` document predated the new `appleRevocation` field. The field is now optional for historical jobs and always populated for new jobs; no existing document was changed or deleted. The new `appleDeletionChallenges` table is additive and has no new index backfill.

The initial development-environment check found the four Apple variables missing because they had been configured only in production. On 2026-12-01, a name-only recheck of this exact development deployment confirmed `APPLE_TEAM_ID`, `APPLE_SIGN_IN_KEY_ID`, `APPLE_SIGN_IN_PRIVATE_KEY`, and `APPLE_NATIVE_CLIENT_ID` are all present. Their values were never requested or displayed.

A temporary internal-only Node action was deployed only to this development backend and invoked by a one-minute temporary internal cron. It imported the configured PKCS#8 private key for ES256, generated a five-minute client-secret JWT, derived the public key, verified the JWT signature, and checked the header/claims. It emitted only the safe marker `APPLE_CLIENT_SECRET_VALIDATION_OK` twice; it did not log or return a key, JWT, token, or claim value. The action and cron were then removed and the permanent backend was redeployed. A direct lookup confirms the temporary diagnostic is no longer registered.

This validates cryptographic use of the configured development credentials, not Apple server acceptance. It does not exercise `/auth/token`, `/auth/revoke`, a real Apple identity token, an authorization code, or a physical iPhone.

Safe deployed checks confirmed the new preparation action rejects an unauthenticated synthetic request before any user, challenge, Apple, RevenueCat, or Clerk operation. A public status query with an invalid receipt returned no data. Focused local Apple/deletion tests passed 28/28 after the compatibility adjustment, including one-use/replay, cross-account, and expiry rejection plus an ephemeral-key assertion that the generated client-secret JWT uses ES256, the configured Key ID/Team ID, Apple issuer audience, native Bundle ID subject, and a five-minute maximum lifetime.

Clerk support confirmed that Cubyfit's native `useSignInWithApple()` flow submits an Apple identity token to Clerk but does not expose an Apple authorization code or revocable refresh token. Deleting the Clerk user therefore does not itself revoke Apple authorization. This implementation keeps that sign-in architecture unchanged and uses a separate, deletion-only native Apple authorization.

## Architecture

1. After the existing DELETE-ACCOUNT and recent first-factor verification, Convex validates the current Clerk session.
2. Convex retrieves the authenticated Clerk user through the Backend API. It reads only the verified Apple external account's `provider_user_id`; it never uses an email address or the Clerk user ID as an Apple subject.
3. For an Apple-linked account, Convex creates a 10-minute, one-use, account- and receipt-bound challenge and schedules its deletion at expiry. A cryptographic random value is SHA-256 encoded once and stored only as the value sent to Apple. The installed Expo SDK 58 implementation passes `signInAsync({ nonce })` directly to `ASAuthorizationAppleIDRequest`; the client must not hash it again.
4. On supported iOS, the app requests a fresh Apple authorization with no profile scopes. It sends the ephemeral authorization code and identity token directly to Convex; neither is written to SQLite, AsyncStorage, SecureStore, logs, or a Convex table.
5. Convex verifies the identity token with Apple's current signing keys using `jose`: RS256 signature, issuer, native Bundle ID audience, expiry, nonce, and the trusted Clerk Apple subject. It consumes the challenge before verification, so a failed attempt cannot be replayed.
6. Convex creates a five-minute ES256 client-secret JWT, exchanges the code at `/auth/token`, validates the returned ID token against the same subject and nonce, and revokes the returned refresh token (or access token) at `/auth/revoke`.
7. Only after a successful `200` revocation does the existing resumable job clear Convex data, RevenueCat data, and finally the Clerk user. It does not retry an authorization-code exchange, because a timed-out request may have consumed the code.
8. If automatic revocation is unavailable, cancelled, misconfigured, or fails, a separately confirmed manual fallback starts the same deletion job. It records `manual_required` internally and tells the user that automatic Apple revocation did not occur.

Apple documents `200 OK` from revocation as success even for a previously invalidated token. Other network and HTTP failures are not treated as successful revocation.

## Convex secrets

Set the following only in the target Convex deployment. Never add them to `.env`, `.env.local`, `eas.json`, source control, or an `EXPO_PUBLIC_*` variable.

```powershell
npx convex env set APPLE_TEAM_ID TA9D227XR9
npx convex env set APPLE_SIGN_IN_KEY_ID YOUR_APPLE_SIGN_IN_KEY_ID
npx convex env set APPLE_NATIVE_CLIENT_ID com.bettereveryday.fitness
```

For the Apple Sign In `.p8` private key, use a secure terminal input or the Convex dashboard's encrypted secret field; do not paste it into a command history. Store the full PKCS#8 value, including its BEGIN/END lines, in `APPLE_SIGN_IN_PRIVATE_KEY`. If the UI stores escaped line breaks, the backend safely normalizes `\n` when importing it.

The existing required deletion secrets remain `CLERK_FRONTEND_API_URL`, `CLERK_JWT_KEY`, `CLERK_SECRET_KEY`, `REVENUECAT_SECRET_KEY`, and `REVENUECAT_PROJECT_ID`.

The native identifier is exactly `com.bettereveryday.fitness`, without a Team ID prefix. Do not use `com.bettereveryday.fitness.auth` (the browser Services ID) for this native revocation flow. Do not substitute RevenueCat, In-App Purchase, or App Store Connect keys for the Apple Sign In key.

## Recovery and manual fallback

An exchange/revocation crash or timeout cannot safely be retried using the same authorization code. The app lets the user request a fresh authorization by restarting the deletion action, or proceed with deletion using the fallback. For the fallback, tell the user to open iPhone **Settings** > **their name** > **Sign in with Apple** > **Cubyfit** > **Stop Using Apple ID**. The UI explicitly says automatic revocation did not occur.

No provider access, refresh, authorization, or identity token is persisted. Therefore an interrupted exchange cannot be resumed automatically; this intentionally favors no secret retention and the documented manual fallback. Existing deletion jobs continue to use their pre-existing retry behavior for Convex, RevenueCat, and Clerk cleanup.

## Required validation before enabling iOS Apple sign-in

1. Deploy the Convex schema/actions to a non-production deployment with test-only Clerk, RevenueCat, and Apple credentials.
2. Install a signed iOS development build on a physical iPhone. Simulator and JavaScript export do not validate this flow.
3. Create an Apple-only test user; repeat for Apple plus Google and Apple plus email/password. Confirm Clerk's backend external account contains the expected `provider_user_id`.
4. Confirm automatic deletion verifies the identity, exchanges a fresh code, receives `200` from revocation, and only then starts the deletion job.
5. Repeat with a previously revoked token, a cancelled Apple sheet, unavailable Apple auth, Android/web deletion, missing provider configuration, a code exchange failure, revocation failure, and a network timeout. Confirm fallback deletes the Cubyfit account and accurately explains the manual Apple step.
6. Confirm Google-only and email-only deletion skip the Apple challenge, account switching cannot use another account's challenge, no offline/sync data is resurrected, and subscription cancellation disclosure remains unchanged.
7. Run the automated suite, TypeScript, lint, Expo Doctor, Android JavaScript export, and iOS JavaScript export on the intended revision.
8. Only after the above has passed in the production backend and a signed iPhone build, set `EXPO_PUBLIC_CLERK_APPLE_IOS_DELETION_REVOCATION_VERIFIED=true` for the corresponding build environment. Keep it false otherwise.

## Modified implementation files

- `convex/accountDeletionActions.ts`: trusted Clerk lookup, challenge, Apple verification/exchange/revocation, manual fallback.
- `convex/accountDeletion.ts` and `convex/schema.ts`: one-use challenge persistence and internal revocation outcome for the existing deletion job.
- `src/app/delete-account.tsx`: minimal iOS authorization/progress/fallback UI.
- `src/core/i18n.ts`: English/French/Arabic Apple deletion messaging.
- `tests/accountDeletion.test.ts`: mocked security and provider endpoint coverage.

The added `jose` dependency performs standard JWT/JWK verification and ES256 signing in Convex's Node action runtime.
