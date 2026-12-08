# Cubyfit Security: Executive Summary

**Audit date:** 2026-12-05
**Scope:**
- the Cubyfit mobile app
- the Convex backend
- the Cloudflare catalog gateway
- the iOS widgets
- the legal website

**Method:** source-code and architecture review, existing tests, and isolated local reproductions. No production systems were contacted or changed.

> **Phase 3 update, 6 December 2026:** The original audit findings below predate remediation. Phase 3 implements source fixes for F-03, F-04, F-05, F-07 and F-08; see `CUBYFIT_SECURITY_PHASE3_DELETION_REPORT.md` for current code-level status and validation. RevenueCat project/key dashboard verification, operator monitoring, Apple/device recovery checks and provider end-to-end verification remain release gates.

## Release recommendation: **CONDITIONAL GO**

Cubyfit's core security model is sound. We found **no Critical or High vulnerabilities**: no way for one user to read, change or delete another user's data, no authentication bypass, and no exposed server secrets.

Launch is reasonable once the four P0 items below are complete. All of them are small: a dashboard setting, a small code fix, a privacy-policy correction, and a build guard plus configuration checks.

## Findings at a glance

| Severity | Confirmed | Examples |
|---|---|---|
| Critical | 0 | |
| High | 0 | |
| Medium | 2 | "Delete local data" leaves health history on the phone. There are no server-side usage limits, so abusers could run up hosting costs. |
| Low | 5 | Deletion jobs can retry forever. The app can get stuck on the deletion screen, including when cleanup is interrupted. Deletes made while backup is paused don't reach the cloud. Every sync re-downloads all data. |
| Informational | 2 | Deletion receipts are chosen by the app rather than the server. An outside link can start an empty workout. |

There are also **8 unverified items**. Each one depends on a dashboard setting or a physical-device test that can't be checked from source. These are not confirmed problems, but two of them are launch gates:
- **NV-01:** production account deletion may be pointed at the RevenueCat *Test Store* project. If so, it silently skips deleting the real subscription customer.
- **NV-02:** nothing stops a RevenueCat test key from being bundled into a production build.

The other unverified items:
- whether a subscription can move between two accounts that share one Apple ID
- a narrow chance that, on a shared phone, one account's pending upload lands in the next account's backup
- widgets keeping old data visible during a deletion after the app restarts
- Sentry performance data not being cleaned
- whether the website sends security headers
- whether the catalog download limits can be bypassed through Cloudflare settings

One reported issue was investigated and ruled out.

## Release blockers (P0)

1. **Confirm RevenueCat deletion targets production** (NV-01). This is a Convex environment setting. Then test-delete a disposable production account.
2. **Fix "Delete this account's local data"** (F-01). It currently removes only the profile, while weights, food logs, workouts and habits stay on the phone, even though the screen says they are removed.
3. **Correct the privacy policy.** It says ads are Android-only, but the iOS app shows AdMob ads with an App Tracking Transparency prompt. Also mention the Apple path on the deletion page.
4. **Add a production build guard** against RevenueCat test keys (NV-02), and complete the dashboard checklist:
   - EAS production environment
   - RevenueCat project layout
   - Clerk bot and rate-limit settings
   - Cloudflare R2 public access

## Existing security strengths

- **Backend authorization is correct by design.** Every Convex function identifies the user from the verified sign-in token, never from app-supplied IDs. Synced records must match an exact field list with size and range checks, and requests can be safely retried without creating duplicates.
- **Age and Terms are enforced on the server**, not only in the app.
- **Account deletion requires recent re-authentication** or a fresh, single-use Apple authorization. It removes cloud data, the RevenueCat customer and the Clerk account in order, plus local data, widgets and reminders. Apple token revocation is implemented properly, and the existing safeguard keeping Apple sign-in off in production until on-device verification is preserved.
- **Production builds fail closed** if they point at development Clerk or Convex, or lack real ad IDs. Debug screens are unreachable in production.
- **Ads load only after consent** and only for eligible adult free users. Pro suppresses ads.
- **Crash reporting is tightly sanitized** for errors. No personal data, emails or fitness values are sent.
- **Widgets respect privacy settings.** Names are hidden by default. The Workout "Start" shortcut only opens routine details. Motivation widgets can't exceed Free or Pro card limits. Background images come from a fixed list.
- **No secrets were found** in source code, git history or app bundles. All 943 existing tests pass.

## Key risks after launch, if not addressed

- **Cost abuse.** One scripted account could write unlimited data to Convex (F-02), and normal sync re-downloads everything every 20 seconds (F-06). Both raise hosting bills as usage grows.
- **Deletion completeness.** Without the P1 deletion fixes, a rare permanent provider error leaves a deletion unfinished with no alert, and a device can get stuck on the deletion screen.
- **Privacy expectations.** Deletes made while backup is paused stay in the cloud (F-05). Sentry performance samples are not cleaned (NV-07).

## Remediation complexity

| Priority | Work packages | Effort | Ships via |
|---|---|---|---|
| P0 | 4 | **Small**, roughly 1–2 developer-days plus dashboard checks | Dashboard, app build, website deploy |
| P1 | 8 (limits, deletion robustness, sync deletes, account-bound sync, widgets, Sentry, deep link, dependency audit) | **Medium**, roughly 1–2 weeks | Convex deploy plus app update |
| P2 | 7 (incremental sync, website headers, gateway hardening, catalog signing, on-device data protection, restore policy, guest data) | Medium | Mixed. Data protection needs a native rebuild. |
| P3 | Hygiene items | Small | |

Almost every fix is a JavaScript or Convex change. Only the on-device file-protection and backup settings (P2-E) need a native rebuild.

## Still needs a person or a device

Some checks can't be done from source and need a physical iPhone:
- end-to-end Apple account deletion
- lock-screen and StandBy redaction of widgets
- widget state after a restart during deletion
- the workout deep link

Others need dashboard access to Convex, EAS, RevenueCat, Clerk, Cloudflare, Vercel, AdMob and Sentry. Section 10 of the full report lists every item.

Dependency vulnerability scanning (`npm audit`) wasn't run because it sends the dependency list to npm, and the audit rules prohibited that. It should be run as part of P1-H.

**Full details:** `CUBYFIT_SECURITY_AUDIT_REPORT.md` · **Fix plan:** `CUBYFIT_SECURITY_REMEDIATION_PLAN.md`
