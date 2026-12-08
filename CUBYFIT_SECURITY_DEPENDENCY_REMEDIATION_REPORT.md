# Cubyfit security dependency remediation — Phase 5-A

**6 December 2026.** Local dependency remediation in `C:\Fit` (mobile) and `C:\fit-legal` (legal website). Existing uncommitted security, UI, widget, and legal work was preserved. No deployment, EAS build, source-map upload, credential change, commit, or push was performed. The security-audit skill informed the review; this report records verified dependency and local-tooling evidence, not production or physical-device validation.

## Findings, paths, and patched versions

The owner's audit counts were independently reproduced before editing. `npm audit` reports installed dependency trees, not proof that a package is reachable in the mobile or website runtime.

| Package | Vulnerable installed version and parent path | Official patched version; installed result | Execution context |
| --- | --- | --- | --- |
| `cross-spawn` | `7.0.6` at mobile and website root; pulled through ESLint and, on mobile, Expo/React Native process tooling | Three advisories require at least `7.1.1`; both now resolve `7.1.2` | Node development, Metro/Expo and EAS tooling. Windows process spawning made this a priority. No evidence of direct mobile-bundle or website-server use. |
| `ws` | Mobile root `7.5.13` via React Native/Metro/devtools and `isows`; `8.21.0` under `convex`, `@base-org/account`, and `@coinbase/wallet-sdk`. The wallet chain is `@clerk/expo@4.15.0` → `@clerk/clerk-js@6.42.2` → Base/Coinbase → `viem@2.57.16` → `ws@8.21.0`. Expo's own nested copy was already `8.23.1`. | Patched `7.5.14` and `8.23.0`; now `7.5.14` and `8.23.1`, respectively | Node WebSocket package used by tooling and potentially Convex's Node client. React Native normally has a platform WebSocket; dependency presence alone does not establish inclusion or invocation in a device bundle. Cubyfit has no identified wallet feature. That path was not removed or assumed safe. |
| `glob` | Mobile root `13.0.6` via `@sentry/react-native` → `@sentry/bundler-plugins@10.75.2` | The three advisories are fixed by `14.0.6`; now `14.0.6` | Sentry's Node bundler/release tooling, not an app UI dependency. Local `globFiles` API and pattern/ignore behavior passed. |
| `minimatch` | Mobile root `10.2.6` through Expo fingerprinting, Sentry glob and TypeScript ESLint. Website nested `10.2.6` under `@typescript-eslint/typescript-estree@8.72.2`. Older `3.1.5` ESLint copies are outside these advisory ranges. | Both advisories fixed by `11.0.8`; affected copies now `11.0.10` | Fingerprint, Sentry and ESLint in Node tooling. The Expo fingerprint generated a project hash; Expo, Metro and ESLint checks ran. No device-runtime use established. |
| `terser` | Mobile root `5.51.2` via Metro's minifier and Vite | Patched `5.51.3`; now `5.51.4` | Build/minification tooling. The advisory concerns source content from input source maps; this does not by itself show that Cubyfit published source maps. No tracked `.map` release artifact was found. |

Official advisories: `cross-spawn` [GHSA-ghv9-86vm-4v8m](https://github.com/advisories/GHSA-ghv9-86vm-4v8m), [GHSA-m6qr-m48x-3xhh](https://github.com/advisories/GHSA-m6qr-m48x-3xhh), [GHSA-w3gc-668g-rf8f](https://github.com/advisories/GHSA-w3gc-668g-rf8f); `ws` [GHSA-37g9-w4hg-h9qr](https://github.com/advisories/GHSA-37g9-w4hg-h9qr); `glob` [GHSA-3g3m-2fjr-6pw4](https://github.com/advisories/GHSA-3g3m-2fjr-6pw4), [GHSA-qxr8-q827-836c](https://github.com/advisories/GHSA-qxr8-q827-836c), [GHSA-c6wh-w8c3-cv3g](https://github.com/advisories/GHSA-c6wh-w8c3-cv3g); `minimatch` [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249), [GHSA-c859-jr93-m5j4](https://github.com/advisories/GHSA-c859-jr93-m5j4); `terser` [GHSA-6jpm-p5cq-9q44](https://github.com/advisories/GHSA-6jpm-p5cq-9q44).

## Changes and compatibility rationale

**Mobile** `package-lock.json` updates `cross-spawn` 7.0.6→7.1.2, `terser` 5.51.2→5.51.4, and wallet-tree `viem` 2.57.16→2.58.10 (with its compatible `ox` patch), which resolves its `ws` 8.21.0→8.23.1. The TypeScript ESLint family moved together from 8.72.1→8.74.0 so its supported `minimatch` 11.0.10 resolves. These remain within their existing parent dependency ranges. `path-scurry`, `lru-cache`, and `@isaacs/nonrecursive-glob-match` changed as dependencies of the patched glob/minimatch resolution.

**Mobile** `package.json` adds four scoped overrides, mirrored in `package-lock.json`:

- `ws@^7.0.0` → `7.5.14`: preserves major 7 for React Native/Metro-era consumers; a global override to major 8 would be unsafe.
- `convex` → `ws@8.23.1`: patches the exact nested version without changing Convex itself.
- `@sentry/bundler-plugins` → `glob@14.0.6`: Sentry 8.28.1 uses bundler plugin 10.75.2, which requests glob 13. The plugin calls `glob.glob`; the patched package exports that CommonJS API. A local invocation matched both expected files and respected an ignore pattern. This is a major transitive override and needs a release-bundling check before deployment.
- `@expo/fingerprint` → `minimatch@11.0.10`: fingerprint 0.22.0 requests minimatch 10.2.x. The patched package provides CommonJS exports on the current Node environment; `createFingerprintAsync` generated a real project hash. This remains a major transitive override and merits verification in the actual EAS environment.

**Website** only `package-lock.json` changed: `cross-spawn` 7.0.6→7.1.2 and `typescript-eslint`/`@typescript-eslint/*` 8.72.2→8.74.0, bringing nested `minimatch` 10.2.6→11.0.10. Associated `ignore`, `brace-expansion`, and `@isaacs/nonrecursive-glob-match` changes follow those parent updates. Website `package.json`, Next 16.4.6, React 19.3.0 and production dependencies were unchanged.

Expo remains **58.1.0**, React Native **0.88.1**, Convex **1.49.0**, and Sentry React Native **8.28.1**. No native package or API was intentionally changed. The current Node is 24.18.0; glob 14 and minimatch 11 require a supported modern Node runtime. EAS's actual Node version and production bundling have not been checked here. No `--force`, `--legacy-peer-deps`, broad SDK upgrade, or audit suppression was used.

## Audit results

| Project/tree | Before | After fresh audit |
| --- | ---: | ---: |
| Mobile complete | 16: 11 moderate, 4 high, 1 critical | 0 |
| Mobile production classification | 10: 6 moderate, 3 high, 1 critical | 0 |
| Website complete | 8: 7 moderate, 1 critical | 0 |
| Website production classification | 0 | 0 |

Both JSON audit runs and the final plain `npm audit` / `npm audit --omit=dev` runs confirmed the after counts. Zero current registry advisories is not a claim that all attack paths or future advisories are eliminated. Expo/Metro/Sentry/fingerprint transitive overrides, wallet-path behavior, and real release artifacts require subsequent release testing. The release source scanner checked 308 candidate source paths and found no credential patterns; it is **not** a deployed source-map exposure audit. Keep Sentry symbolication in place, and check access controls and publication paths for release maps before release.

## Validation performed

| Check | Result |
| --- | --- |
| Mobile and website `npm audit`, `npm audit --omit=dev` | Passed, zero findings in each tree |
| Mobile `npm ls --all --depth=2`; website `npm ls --all --depth=3` | Passed, no invalid resolution |
| Mobile application and Convex `tsc --noEmit` | Passed |
| Mobile `npx expo lint` | Passed |
| Complete mobile Vitest | 99 files, 1,039 passed, 1 skipped, 0 failed |
| Focused auth, Apple, sync, deletion, subscription and widget Vitest | 14 files, 150 passed, 0 failed |
| Expo public and introspected configuration | Passed |
| Expo fingerprint and Sentry bundler glob local calls | Passed |
| Expo dependency check and Expo Doctor | **Did not pass:** 4 pre-existing patch recommendations: `expo` 58.1.0→~58.1.1, `expo-file-system` 58.0.15→~58.0.16, `expo-notifications` 58.1.10→~58.1.11, `expo-router` 58.0.33→~58.0.34. These packages were unchanged by Phase 5-A; they were not expanded into this targeted advisory fix. Doctor passed 19/20 checks. |
| Website TypeScript, ESLint and security-header test | Passed; security-header test 1/1 |
| Mobile release credential scanner | Passed, 308 candidate paths |
| Both `git diff --check` | Passed; existing working-tree changes retained |

## Release and remaining work

These changes alter JavaScript packages and Node tooling, not native modules. A native rebuild is not required solely because of these lockfile updates; a new app release or authorized OTA update is needed for changes that are actually bundled into the app. A production release bundle and physical-device auth/sync/widget smoke test remain outstanding, as does an EAS build-environment check for the two major transitive overrides. No local bundle was made in this phase, and no source maps were uploaded.

The four Expo Doctor patch recommendations are separate SDK compatibility maintenance. Review them with the SDK 58 versioned guidance before a release; do not interpret the failed check as evidence that the dependency changes caused them. Re-run audits and compatibility checks after any later lockfile change. Inspect the actual release artifact and hosting access rules for source maps and embedded sources. The website's production runtime audit stayed clean; no design, legal page, or header source was changed in this phase.
