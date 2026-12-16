# Cubyfit Production deployment plan — approval required

No production deployment was performed during the 15 December 2026 audit.

## Current verified state

- Read-only `npx convex data --prod` selected `different-cat-438` and listed 18 physical tables: `ageRejections`, `deletionJobs`, `eligibility`, 13 legacy fitness tables, `syncOperations`, and `syncRecords`. Table contents and indexes were not exported. Do not infer emptiness.
- Read-only `npx convex function-spec --prod` targeted `https://different-cat-438.convex.cloud`. It still exposes old public `profile`, `habits`, `weights`, and `records` functions, plus old `sync.apply` and `sync.page`. It lacks current readiness, reservation, snapshot, and change-feed functions.
- Current `convex/schema.ts` declares 12 essential tables and the current mobile client calls the new automatic sync API. A release binary pointed at the current Production deployment cannot complete that sync lifecycle.
- `npx convex codegen --dry-run --typecheck enable` passed locally. `npx convex deploy --dry-run --codegen disable --typecheck enable` correctly identified `different-cat-438` but stopped at Convex's pre-push confirmation prompt before producing a change set. No push occurred. Do not bypass this prompt merely to obtain a dry run without confirming current CLI behavior.

## Read-only pre-deployment gate

1. In Convex Dashboard, select project `fitapp`, Production deployment `different-cat-438`. Record schema, each table's document count and indexes, deployed functions, auth provider domain, environment variable **names/presence only**, recent usage, quotas and active clients. Inspect whether any other published binary or integration still invokes the legacy endpoints. Do not print payloads or customer identifiers.
2. Compare Production's real tables with the 12 declared tables and Development's current schema. Preserve any Production data. Do not physically delete legacy tables in this deployment. Identify any index backfill or schema validator risk, especially for nonempty legacy and current tables.
3. Confirm the Production Clerk issuer/JWT template and backend-only deletion credentials, including the expected RevenueCat project ID. Verify provider mapping in the respective dashboards without changing settings.
4. Capture a safe rollback/forward-recovery plan. Old clients may remain installed: verify compatibility and whether a prior client could still write through legacy endpoints. If old clients require those endpoints, stage a compatible forward release instead of removing them immediately.
5. Use a secure untracked Production deployment key/env file for an authenticated CLI dry run. The prior report proposed `npx convex deploy --dry-run --env-file <secure-prod-env-file> --codegen enable --typecheck enable`; verify the CLI's current confirmation behavior first. Require an output that states `different-cat-438` and lists the exact schema, index and function changes. Stop if the CLI cannot give a trustworthy dry run or if the diff is broader than approved. Do not put secrets in shell history or reports.

## Approval package and execution

After the owner reviews the captured Production inventory, client-dependency check, exact dry-run diff, and provider readiness, request **separate explicit authorization** to deploy the named schema/functions. The authorized operator then runs the reviewed `npx convex deploy --env-file <secure-prod-env-file> --codegen enable --typecheck enable` against the verified Production key, with a versioned release message. This command is **not authorized by this audit**.

Post-deploy: re-read function inventory and schema; run only approved aggregate/read-only checks; use a dedicated disposable Production Clerk account to test eligibility, canonical profile reservation, all-kind sync, idempotency, two-device restore, conflict visibility, tombstone, and deletion only when explicitly authorized. Keep `CUBYFIT_SYNC_PAUSE_ALL` available as a reversible emergency stop. Do not roll back to an old client protocol; pause and ship a compatible forward fix if necessary. Preserve reset-generation protection. Never delete Production tables without a separate data-retention and client-compatibility decision.

## Other separate approvals

- Publish the reviewed local `C:\fit-legal` legal copy only after qualified legal review and approval. The live 18 November pages still describe optional backup; local 12 December copy describes automatic synchronization and updated deletion retention. Do not deploy the website as part of the Convex change.
- Any Vercel plan purchase, provider dashboard policy change, EAS paid build, App Store Connect upload, or credential rotation requires its own decision. The owner should first verify the site's current Vercel plan because Vercel restricts Hobby to noncommercial use: [Vercel Hobby](https://vercel.com/docs/plans/hobby).
