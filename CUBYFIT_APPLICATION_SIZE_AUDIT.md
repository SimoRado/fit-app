# Cubyfit application size audit — investigation only

**Date:** 7 December 2026. **Project:** `C:\Fit`. **Units:** MB means 1,000,000 bytes; MiB means 1,048,576 bytes. The working tree contains pre-existing uncommitted security, payment, catalog, and UI work. This audit did not change application code, assets, dependencies, or build settings.

## Executive findings

1. The current EAS **archive-stage file set** is 517,280,513 bytes (517.3 MB). A local gzip tar of that exact set is 429,695,463 bytes (429.7 MB, 409.8 MiB). This is an upload/archive measurement, **not an APK, AAB, IPA, or store download**. The reported prior “approximately 404 MB” is consistent with this archive class of measurement, but no original upload log or artifact was supplied, so its exact identity cannot be proved retrospectively.
2. The archive unexpectedly includes `work/` (264,919,905 bytes of prior Android/iOS exports) and `.git/` (118,731,677 bytes in the inspected copy). The exported assets include two more copies of the 85,427,860-byte full food archive. These copies inflate the upload but are not additional app payloads. A **local simulation** excluding `work/`, `.git/`, prototypes, and review screenshots produced a 100,875,073-byte gzip tar; this is not a tested replacement EAS upload.
3. An existing **local Android preview APK** is 147,046,645 bytes (147.0 MB), already below the preferred 150 MB number as a standalone APK. It is dated before some current source changes and is not a production EAS AAB or a Google Play per-device download. Its largest component is the **single bundled full food gzip** at 85,427,860 bytes (58.1% of APK bytes). The starter database is also bundled, compressed inside the APK to 1,700,716 bytes. The 313,692,160-byte uncompressed full database is **not** in that APK.
4. No AAB or IPA exists in the inspected workspace. A current production store download size, iOS binary size, iOS app thinning result, and measured installed storage therefore remain unknown. Do not infer them from the 306,329,070-byte multi-ABI development APK.

## Measurement baseline and provenance

| Measurement | Bytes | Interpretation |
|---|---:|---|
| Entire local `C:\Fit` tree, including Git, dependencies, native build intermediates, exports and old APKs | 9,410,731,506 | Disk file-length sum; excludes filesystem allocation overhead. Not upload or application size. |
| EAS `build:inspect -p android -s archive -e production` copied file set | 517,280,513 (583 files) | Actual current archive-stage contents; output held outside project in `%LOCALAPPDATA%\Temp\cubyfit-size-audit-archive`. |
| Gzip tar made locally from that inspected set | 429,695,463 | Compression proxy for EAS upload size; EAS's actual upload byte count was not observed. |
| Gzip tar of a **simulated** exclusion set | 100,875,073 | Excluded `work/`, `.git/`, `design-handoff/`, and the two screenshot folders; prospective upload reduction **328,820,390 bytes**. Must re-run EAS inspection after any approved ignore change. |
| Existing local preview APK `builds/local/cubyfit-preview.apk` | 147,046,645 | Older Android release-style local APK, one ABI (`arm64-v8a`), minified JS and native libraries. Not a current EAS production build. |
| APK ZIP entry uncompressed sum | 167,265,258 | ZIP payload sum; **not installed storage**. |
| Existing multi-ABI development APK `builds/cubyfit-development-latest.apk` | 306,329,070 | Debug/development client with four ABIs; not a production size forecast. |
| Existing single-ABI development APK `builds/local/cubyfit-development.apk` | 109,563,339 | Dev client without embedded production assets; not a production size forecast. |
| Existing Android production-mode Hermes export `work/android-js-bundle-validation/.../*.hbc` | 23,767,537 | Exported bytecode; not the same revision as the older preview APK's 21,170,956-byte `assets/index.android.bundle`. |
| Existing iOS production-mode Hermes export `work/ios-js-bundle-validation/.../*.hbc` | 23,776,956 | JS bytecode only; not an IPA. |
| AAB / IPA / per-device Play delivery / App Store thinned download | Not available | Requires an actual production artifact or store size report. |

The archive inspection used the installed EAS CLI's `build:inspect` **archive** stage without initiating a remote build. Its copied tree contains `.git`, `work`, source, and assets; it excludes `android/`, `build/`, `builds/`, `node_modules/`, and `.env.local` as intended. The prior 404 MB report should be checked against its original EAS log before giving it a firmer label. A 404 MB production binary would contradict the 147 MB preview APK, but the two may reflect different dates and configurations.

### APK composition

The 147.0 MB preview APK contains `res/_C.gz` (85,427,860 bytes, exact SHA-256 match to `assets/foods-full-v4.sqlite.gz`), `res/Ay.db` (11,898,880 bytes uncompressed; 1,700,716 compressed inside APK, exact source match), `assets/index.android.bundle` (21,170,956 bytes), and 26,706,392 bytes of `arm64-v8a` native `.so` files. The APK ZIP `res/` entries occupy 90,667,219 compressed bytes; DEX entries occupy about 6.26 MB compressed. Top release native entries include `libreactnative.so` 7.05 MB, `libhermesvm.so` 2.71 MB, `libappmodules.so` 2.02 MB, `libexpo-sqlite.so` 1.72 MB, `libreanimated.so` 1.67 MB, `libexpo-modules-core.so` 1.59 MB, `libworklets.so` 1.29 MB, `libreact_codegen_rnscreens.so` 1.23 MB, and `libsentry.so` 0.85 MB. No duplicate ABI appears in this APK.

The 306.3 MB development APK contains 270,678,636 bytes of native libraries across `arm64-v8a` (74.69 MB), `armeabi-v7a` (45.10 MB), `x86` (76.42 MB), and `x86_64` (74.47 MB). Its uncompressed ZIP entry sum is 353,733,064 bytes. It does not contain the current full catalog asset and must not be used to project production download size.

### Installed and downloaded data

At first launch, `src/data/foodCatalog.ts` copies the 11,898,880-byte starter database to `Paths.document/cubyfit-food-catalog`, then decompresses the bundled 85,427,860-byte full archive to a staged file and moves the verified 313,692,160-byte SQLite file into that directory. Thus **325,591,040 bytes** of catalog SQLite may reside in app documents after successful full installation, in addition to the packaged app. A planning allowance using the old 147.0 MB APK plus these document copies is **at least approximately 472.6 MB**; if `Asset.downloadAsync()` retains a separate full-archive cache, allow **another 85.4 MB**, or roughly **558.1 MB**, before user data and OS install overhead. These are capacity budgets, not measured installed storage. The code does not delete the starter after switching to full. It deletes the staging file on failure and before retry; the bundled asset cache returned by `Asset.downloadAsync()` is not explicitly deleted. Whether that cache occupies a separate 85.4 MB on a specific OS/device needs device measurement. A network update can transiently hold a `.pending.gz` archive (85.4 MB), a `.pending.sqlite` file (313.7 MB), and the current full database concurrently; successful completion deletes the pending files, while pause/failure may retain resumable data. The app reserves `compressed + sqlite + 32 MiB` for update. User meal and sync databases are separate and grow with use. **Do not call these budgets measured installed storage**; OS extraction, native library placement, cache retention and app data require an on-device measurement.

## Food catalog packaging and options

`src/data/foodCatalog.ts:32` statically requires `assets/foods-full-v4.sqlite.gz`; `metro.config.js` registers `gz` as a Metro asset extension. `src/data/foodCatalog.ts:86` requires `assets/foods-starter-v4.db`. Both are present in the production-mode export metadata for Android and iOS, and exact full/starter bytes are present in the preview APK. `build/catalog/foods-full-v4.sqlite` is 313,692,160 bytes locally but is excluded from the archive and was not found in the APK. The archive's two extra full `.gz` copies are under `work/` and are not separately resolved by Metro into a production bundle. No compressed **and** uncompressed full catalog copies are accidentally packaged in the observed APK. Historical statements that the full catalog is not bundled are contradicted by code, export, and APK evidence.

The full catalog contains 326,759 foods; the starter contains 2,224. The full database is already `VACUUM`ed by `scripts/build-food-catalog.py`, has zero freelist pages, and is gzip level 9 compressed. The manifest reports 63,619,072 bytes of full-text search index in the uncompressed database. Removing this index would sacrifice search and is not a valid simple saving. The dataset and notices carry OpenNutrition / Open Food Facts licensing obligations; exercise media has separate Gym visual terms. No food records or nutrient fields should be removed to meet a byte target.

| Option | Download effect | Offline / risk | Gate before implementation |
|---|---|---|---|
| **A. Keep bundled full catalog, remove duplicates** | No reduction to the real app payload; about 329 MB potential reduction to the local compressed upload proxy from excluding `work`, Git metadata, and review files. | Full catalog remains available offline. Lowest functional risk. | Re-run archive inspection; verify widget resources, assets, plugins, and release export remain included. |
| **B. Starter only, authenticated gateway download** | Removes the 85,427,860-byte embedded gzip from the observed APK; naive APK arithmetic yields ~61.6 MB before changed code/compression. Install then requires an ~85.4 MB data download and 313.7 MB extracted storage. | Full offline catalog unavailable until authenticated download completes. Sign-in, network, resume, retry and low-storage behavior become critical. | End-to-end device tests through `catalog.cubyfit.app`: signed-in fresh install, interrupted/resumed transfer, expired/invalid token, checksum, low storage, account switch, offline launch, and gateway outage. **Do not cut over yet.** |
| **C. Optimize SQLite layout/compression** | Unknown without a new verified catalog build; current database has no freelist waste and already uses gzip level 9. | Can preserve offline use, but schema/index/decoder changes could hurt search, nutrition accuracy, compatibility, or startup. | Rebuild immutable version, compare all 326,759 records and nutrient fields, run integrity/benchmark/license checks, then measure APK/IPA. Do not claim a saving before a candidate exists. |

## Images, fonts, widgets, and exercise data

`assets/` totals 108,958,506 bytes: full food gzip 85,427,860; starter DB 11,898,880; ten PNGs 6,459,715; fifteen TTFs 2,107,972; nineteen WebPs 1,688,930; and seventeen widget JPEGs 1,344,153. No exercise image or animation files are in the current `assets/` tree; `src/data/catalog/exercises.json` is **15,952,563 bytes of exercise text/metadata**, dynamically imported by `src/data/exerciseCatalog.ts`, and is part of the JS delivery path. Its attribution and multilingual instructions must be preserved. Review screenshots and `design-handoff/` are present in the EAS archive but not referenced by Metro.

The four paywall PNGs are 5,947,061 bytes together. The three dark/lotus images are 1485×1122 RGBA and the light volt image is 585×442 RGBA. Alpha ranges 0–255, so transparency is real. An in-memory Pillow encoding experiment (not a visual approval) yielded 4,094,640 bytes total with **lossless** WebP (1.85 MB reduction) or 479,192 bytes with quality-90 **lossy** WebP (5.47 MB reduction). Android/iOS rendering and appearance on light/dark backgrounds must be visually compared before choosing either; do not replace all PNGs blindly. Icon, adaptive icon, splash, and monochrome assets serve native roles and are small relative to the catalog.

The widget config declares **18 family layouts** across Nutrition (2), Habits (6), Workout (5), Motivation (5). `plugins/withWidgetBackgrounds.js` copies all **17 optimized JPEG backgrounds** (8 workout + 9 motivation; 1,344,153 bytes) into the iOS extension asset catalog. Preserve them and the layouts. The 8 workout source WebPs (152,722 bytes) and 9 scenic square/landscape WebPs (1,353,758 bytes) are EAS source files; the plugin reads the optimized JPEGs, so these source WebPs appear to be build-unneeded unless another undiscovered reference exists. They are upload-only candidates, **not** an iOS widget-size saving. Exact iOS extension resources and any app/extension duplication require an IPA.

## Native and JavaScript findings

Expo SDK 58.1, React Native 0.88.1, Hermes, Clerk, RevenueCat, Sentry, AdMob, SQLite, and widgets are functional requirements in this repository. The preview APK proves native library size by `.so` file, but its DEX does not cleanly attribute Java/Kotlin bytes to each SDK; iOS framework size is unknown without an IPA. No required SDK is recommended for removal. `@clerk/backend` and `jose` appear in Convex server code, while `@expo/ui` appears in iOS widgets; package presence alone does not prove native app bloat. `@noble/hashes` and `fflate` are used for catalog integrity and decompression. Wallet-related Clerk dependencies and polyfills need an Atlas module graph before assigning savings; the `node_modules` directory size is not a binary-size metric. Existing security overrides in `package.json` must remain.

The checked-in generated Android `gradle.properties` has `android.enableMinifyInReleaseBuilds=true`, and `android/app/build.gradle` wires that to `minifyEnabled`. `android.enableShrinkResourcesInReleaseBuilds` is absent, so the generated build script defaults `shrinkResources` to false. Any change must be made through supported Expo configuration/plugin paths, then tested in a native release build; do not hand-edit generated native folders. Production `eas.json` requests Android `app-bundle`, so Google Play can deliver ABI/density/language splits rather than the four-ABI development APK. The observed preview APK is already arm64-only. iOS app thinning, framework duplication, debug symbols, and extension allocation are unmeasured.

The recent existing production-mode Hermes exports are 23.77 MB Android and 23.78 MB iOS. Expo Atlas was attempted for module attribution, but SDK 58's CLI began an automatic `expo-atlas` dependency installation, which conflicts with this phase's no-dependency-change rule. The process was stopped and the pre-attempt `package.json` and `package-lock.json` were restored byte-for-byte from the archive inspection snapshot. No Atlas graph was produced. A future approved audit can install the SDK-compatible Atlas tool and inspect the graph locally; its output contains inlined public environment values and should be handled as source material. Existing exports show both catalog assets and paywall images; they do not by themselves isolate the byte contribution of Clerk wallet paths, individual polyfills, or `exercises.json` within Hermes. Production tree shaking is optional/experimental in current Expo documentation and is not a safe size assumption without a measured export and regression tests.

## EAS archive diagnosis

`.easignore` repeats `.gitignore` rules and additionally excludes tests, Cloudflare, build output, reports and logs. The actual archive-stage copy confirms that ignored native build output, local databases under `build/`, and old APKs under `builds/` are absent. It also reveals omissions: `work/` (264.9 MB), `.git/` (118.7 MB), `design-handoff/` (2.93 MB), `home-polish-device-screenshots/` (1.53 MB), `qa-screenshots/` (1.15 MB), and `.audit-device-screen.png` (0.37 MB). The `.git` pack observed in the archive copy is 118,682,430 bytes; the much larger `.git` directory in the original local tree reflects other local objects and transient pack material. The `work/` exports repeat both food assets and paywall art for two platforms. These are the clear first targets for **future** `.easignore` edits, after confirming no build script depends on them. The source `assets/` folder, config plugins, widget JPEGs, manifest/licenses, and exercise JSON must remain.

## Prioritized plan (proposals, not implemented)

All byte estimates below are marginal and **must not be added across different baselines without remeasurement**. “After” refers to the affected file group, not a promised final binary. Complexity: low / medium / high.

| Rank | Exact affected paths; current → proposed size; estimated reduction | Affects | Complexity; quality; offline; security; rebuild; regression gate |
|---|---|---|---|
| 1 | Archive input `C:\Fit\work\` **264,919,905 → 0 bytes**; `.easignore` rule after approval. | EAS upload only; compressed marginal reduction not separately measured. | Low; none; none; none; no native rebuild for ignore-only change; re-run `build:inspect archive`, confirm production export/build inputs. |
| 2 | Archive input `C:\Fit\.git\` **118,731,677 → 0 bytes** in inspected copy, subject to EAS/versioning check. | EAS upload only. | Medium; none; none; verify build version/Git metadata requirements; no app rebuild solely for ignore rule; compare EAS archive and build version resolution. |
| 3 | `C:\Fit\design-handoff\` **2,931,650 → 0**, `C:\Fit\home-polish-device-screenshots\` **1,526,280 → 0**, `C:\Fit\qa-screenshots\` **1,148,268 → 0**, `C:\Fit\.audit-device-screen.png` **367,361 → 0** in upload. | EAS upload only; 5,973,559 raw bytes combined. | Low; none; none; none; no native rebuild; archive inspection and UI reference search. The measured five-folder simulation omitted the first three directories but not the root PNG. |
| 4 | `C:\Fit\assets\paywall\paywall-*.png` **5,947,061 → 4,094,640 bytes** with lossless WebP candidate; **1,852,421 bytes** source/asset reduction. Quality-90 candidate 479,192 bytes, **5,467,869 bytes** reduction, only if visually accepted. | EAS upload and Android/iOS app download, likely near asset byte delta; installed app. | Medium; lossless none expected, lossy requires visual review; none; none; native rebuild needed for embedded assets; inspect all four themes/platforms and transparency. |
| 5 | `C:\Fit\assets\foods-full-v4.sqlite.gz` **85,427,860 → 0 embedded bytes** only after verified authenticated starter-only cutover; app savings up to 85.4 MB before other changes, with 85.4 MB subsequent download. | App initial download/EAS upload decrease; installed data still includes full SQLite after download. | High; none; full offline catalog delayed until download; high auth/integrity stakes; native rebuild; gateway/resume/checksum/offline/account regression matrix above. **Deferred.** |
| 6 | `C:\Fit\assets\foods-full-v4.sqlite.gz` / `C:\Fit\build\catalog\foods-full-v4.sqlite`: currently **85,427,860 / 313,692,160 bytes**; optimized version unknown. | Could affect app download and installed storage. | High; none; preserve full offline use; preserve checksums/license; native rebuild; immutable v5 full-record, nutrient, search, latency and integrity comparison. No supported saving yet. |
| 7 | `C:\Fit\src\data\catalog\exercises.json` **15,952,563 bytes raw**; compact representation size unknown. | Hermes/app download and post-import storage, perhaps archive. | High; no media change; preserve offline text, languages, search and attributions; no security weakening; rebuild; measure Atlas/Hermes delta and compare every row/language. Do not remove records or instructions. |
| 8 | Android generated release resource shrink flag, currently **off** (`android/gradle.properties`, `android/app/build.gradle`); after size unknown. Configure only via supported Expo app config/plugin after approval. | Android AAB/device download only; possible small savings. | Medium; possible resource loss, especially widget/native assets; none; ensure no security effect; native rebuild; test every screen, icon, fonts, notification, and APK/AAB resource inventory. |
| 9 | `C:\Fit\assets\widgets\workout\source\` **152,722 → 0** and `C:\Fit\assets\widgets\motivation\{square,landscape}\` **1,353,758 → 0** from EAS input only if confirmed build-unneeded. | EAS upload only, about 1.51 MB raw. | Low/medium; no quality change if optimized JPEGs remain; full widget offline behavior preserved; none; no native rebuild for ignore-only change; compare all 17 extension backgrounds and 18 family layouts. |

**Path to under 200 MB:** the observed preview APK is already below 200 MB. First fix archive-only duplication to stop misreading upload size as download size; retain the bundled full catalog and measure a **current production** Android AAB/per-device APK and iOS IPA/thinned download. If either true download exceeds 200 MB, evaluate paywall image optimization and measured Android shrink behavior, then the authenticated catalog option only after its device/security gates pass. **Below 150 MB is plausible on Android** because the older preview APK is 147.0 MB, but it is not a current store result and leaves little margin for code growth. iOS below 150 MB cannot be judged without an IPA and app-thinning report.

## Validation and remaining measurements

`npx expo lint` and `npx tsc --noEmit` both passed after the investigation. No remote EAS build, catalog download, deployment, Sentry upload, deletion, commit, or push was performed. The local Atlas auto-install attempt was cancelled, and the two dependency manifests were restored to their pre-attempt bytes. The only project file created for this audit is this report.

For a release decision, obtain a **current** production Android AAB, generated per-device APK sizes (arm64 and representative lower-end device), a signed production iOS IPA, and App Store thinning sizes. Inspect native framework/dSYM and widget extension contents in the IPA; collect Android/iOS app storage after fresh install, after starter/full catalog initialization, after an interrupted download, and after successful update. Record the exact EAS upload byte count from a fresh build log if an owner later authorizes a build. Keep download, binary, extracted payload, and installed-data numbers as separate measurements.

Sources for tooling behavior: [Expo SDK 58 reference](https://docs.expo.dev/versions/v58.0.0/), [Expo EAS archive ignore/inspection](https://docs.expo.dev/build-reference/easignore/), [Expo Atlas analysis](https://docs.expo.dev/guides/analyzing-bundles/), [Expo production tree shaking](https://docs.expo.dev/guides/tree-shaking/), [Android App Bundle delivery](https://developer.android.com/topic/performance/reduce-apk-size), [Android resource shrinking](https://developer.android.com/topic/performance/app-optimization/customize-which-resources-to-keep).

## Appendix: 50 largest files in the current EAS archive-stage copy

The table below is sorted by **exact file length** and is followed by the largest local directories. `G` = tracked by Git; `E` = in inspected EAS archive; `M` = Metro production payload or asset; `A` = Android release payload; `I` = iOS release payload; `D` = installed app data. `Y` means observed or proved by static resolution; `N` means no; `P` means predicted from Android source/Metro or iOS config but unverified in a current production artifact; `?` means not measurable. `D=Y` denotes the catalog copied/extracted into documents, not simply part of the installed app package. Generated `work/` exports and `.git/` are upload inputs only; their assets are **not extra copies in the app**. For directories, membership refers to their contents, not a directory inode.

| # | Exact path under `C:\Fit` | Bytes | Purpose | G | E | M | A | I | D |
|---:|---|---:|---|:---:|:---:|:---:|:---:|:---:|:---:|
| 1 | `.git/objects/pack/pack-09a6b7189723b5e835a4a28a17e78f669c5ed73f.pack` | 118,682,430 | Git object pack; upload-only metadata | N | Y | N | N | N | N |
| 2 | `work/ios-js-bundle-validation/assets/d43b0d9d16dbff11409b551aa347e892` | 85,427,860 | Prior platform export asset copy | Y | Y | N | N | N | N |
| 3 | `work/android-js-bundle-validation/assets/d43b0d9d16dbff11409b551aa347e892` | 85,427,860 | Prior platform export asset copy | Y | Y | N | N | N | N |
| 4 | `assets/foods-full-v4.sqlite.gz` | 85,427,860 | Bundled full food gzip | Y | Y | Y | Y | P | Y |
| 5 | `work/ios-js-bundle-validation/_expo/static/js/ios/index-efddf6256fb4b56b1cce59eb6b9d74f1.hbc` | 23,776,956 | Prior platform Hermes export | Y | Y | N | N | N | N |
| 6 | `work/android-js-bundle-validation/_expo/static/js/android/index-710951f4dd2214c7e0cfea5c17378e8e.hbc` | 23,767,537 | Prior platform Hermes export | Y | Y | N | N | N | N |
| 7 | `src/data/catalog/exercises.json` | 15,952,563 | Exercise metadata and instructions | Y | Y | Y | P | P | Y |
| 8 | `work/ios-js-bundle-validation/assets/6fbf1fd2ef91846d1c03f7521c0db1ce` | 11,898,880 | Prior platform export asset copy | Y | Y | N | N | N | N |
| 9 | `work/android-js-bundle-validation/assets/6fbf1fd2ef91846d1c03f7521c0db1ce` | 11,898,880 | Prior platform export asset copy | Y | Y | N | N | N | N |
| 10 | `assets/foods-starter-v4.db` | 11,898,880 | Bundled starter SQLite | Y | Y | Y | Y | P | Y |
| 11 | `work/ios-js-bundle-validation/assets/7dbe362ea5b3c22d82b7485d004d9aec` | 1,952,343 | Prior platform export asset copy | Y | Y | N | N | N | N |
| 12 | `work/android-js-bundle-validation/assets/7dbe362ea5b3c22d82b7485d004d9aec` | 1,952,343 | Prior platform export asset copy | Y | Y | N | N | N | N |
| 13 | `assets/paywall/paywall-volt-dark.png` | 1,952,343 | Paywall illustration | Y | Y | Y | P | P | N |
| 14 | `work/ios-js-bundle-validation/assets/c298d10826f7418a73c220073e3d912e` | 1,916,388 | Prior platform export asset copy | Y | Y | N | N | N | N |
| 15 | `work/android-js-bundle-validation/assets/c298d10826f7418a73c220073e3d912e` | 1,916,388 | Prior platform export asset copy | Y | Y | N | N | N | N |
| 16 | `assets/paywall/paywall-lotus-dark.png` | 1,916,388 | Paywall illustration | Y | Y | Y | P | P | N |
| 17 | `work/ios-js-bundle-validation/assets/390c6ef7bc66307a85fe9598e69cef9c` | 1,781,171 | Prior platform export asset copy | Y | Y | N | N | N | N |
| 18 | `work/android-js-bundle-validation/assets/390c6ef7bc66307a85fe9598e69cef9c` | 1,781,171 | Prior platform export asset copy | Y | Y | N | N | N | N |
| 19 | `assets/paywall/paywall-lotus-light.png` | 1,781,171 | Paywall illustration | Y | Y | Y | P | P | N |
| 20 | `design-handoff/Cubyfit-Interactive-Prototype.html` | 1,629,305 | Design prototype/build output | Y | Y | N | N | N | N |
| 21 | `work/ios-js-bundle-validation/assets/6e435534bd35da5fef04168860a9b8fa` | 1,307,660 | Prior platform export asset copy | Y | Y | N | N | N | N |
| 22 | `work/android-js-bundle-validation/assets/6e435534bd35da5fef04168860a9b8fa` | 1,307,660 | Prior platform export asset copy | Y | Y | N | N | N | N |
| 23 | `package-lock.json` | 531,155 | Project source/support file | Y | Y | N | N | N | N |
| 24 | `work/ios-js-bundle-validation/assets/adec7d6f310bc577f05e8fe06a5daccf` | 423,676 | Prior platform export asset copy | Y | Y | N | N | N | N |
| 25 | `work/android-js-bundle-validation/assets/adec7d6f310bc577f05e8fe06a5daccf` | 423,676 | Prior platform export asset copy | Y | Y | N | N | N | N |
| 26 | `assets/fonts/BricolageGrotesque-Variable.ttf` | 408,496 | App font | Y | Y | N | N | N | N |
| 27 | `assets/icon.png` | 393,493 | App visual/native asset | Y | Y | N | P | P | N |
| 28 | `work/ios-js-bundle-validation/assets/b4eb097d35f44ed943676fd56f6bdc51` | 389,724 | Prior platform export asset copy | Y | Y | N | N | N | N |
| 29 | `work/android-js-bundle-validation/assets/b4eb097d35f44ed943676fd56f6bdc51` | 389,724 | Prior platform export asset copy | Y | Y | N | N | N | N |
| 30 | `.audit-device-screen.png` | 367,361 | Review screenshot | Y | Y | N | N | N | N |
| 31 | `qa-screenshots/train-volt-light.png` | 363,063 | Review screenshot | Y | Y | N | N | N | N |
| 32 | `work/ios-js-bundle-validation/assets/4e85bc9ebe07e0340c9c4fc2f6c38908` | 356,840 | Prior platform export asset copy | Y | Y | N | N | N | N |
| 33 | `work/android-js-bundle-validation/assets/4e85bc9ebe07e0340c9c4fc2f6c38908` | 356,840 | Prior platform export asset copy | Y | Y | N | N | N | N |
| 34 | `assets/widgets/motivation/landscape/waterfall.webp` | 328,570 | Widget source artwork | Y | Y | N | N | N | N |
| 35 | `home-polish-device-screenshots/volt-dark.png` | 327,511 | Review screenshot | Y | Y | N | N | N | N |
| 36 | `home-polish-device-screenshots/volt-light.png` | 324,862 | Review screenshot | Y | Y | N | N | N | N |
| 37 | `assets/widgets/motivation/square/misty-forest.webp` | 324,394 | Widget source artwork | Y | Y | N | N | N | N |
| 38 | `qa-screenshots/train-volt-dark.png` | 324,052 | Review screenshot | Y | Y | N | N | N | N |
| 39 | `home-polish-device-screenshots/volt-light-bottom.png` | 315,157 | Review screenshot | Y | Y | N | N | N | N |
| 40 | `work/ios-js-bundle-validation/assets/b49ae8ab2dbccb02c4d11caaacf09eab` | 313,528 | Prior platform export asset copy | Y | Y | N | N | N | N |
| 41 | `work/android-js-bundle-validation/assets/b49ae8ab2dbccb02c4d11caaacf09eab` | 313,528 | Prior platform export asset copy | Y | Y | N | N | N | N |
| 42 | `work/ios-js-bundle-validation/assets/14b271bf85b0be013f470dde1d52ddc0` | 297,159 | Prior platform export asset copy | Y | Y | N | N | N | N |
| 43 | `work/android-js-bundle-validation/assets/14b271bf85b0be013f470dde1d52ddc0` | 297,159 | Prior platform export asset copy | Y | Y | N | N | N | N |
| 44 | `assets/paywall/paywall-volt-light.png` | 297,159 | Paywall illustration | Y | Y | Y | P | P | N |
| 45 | `home-polish-device-screenshots/lotus-dark.png` | 290,172 | Review screenshot | Y | Y | N | N | N | N |
| 46 | `work/ios-js-bundle-validation/assets/df7dd7adc4fa62381b103177e1a15eb6` | 271,876 | Prior platform export asset copy | Y | Y | N | N | N | N |
| 47 | `work/android-js-bundle-validation/assets/df7dd7adc4fa62381b103177e1a15eb6` | 271,876 | Prior platform export asset copy | Y | Y | N | N | N | N |
| 48 | `assets/fonts/BricolageGrotesque-700.ttf` | 271,876 | App font | Y | Y | Y | P | P | N |
| 49 | `home-polish-device-screenshots/lotus-light.png` | 268,578 | Review screenshot | Y | Y | N | N | N | N |
| 50 | `work/ios-js-bundle-validation/assets/0bdc32db7be7226aacbc46ed29699db1` | 258,484 | Prior platform export asset copy | Y | Y | N | N | N | N |

### Largest relevant local directories (raw file-length sums)

| Exact path under `C:\Fit` | Bytes | Purpose and inclusion |
|---|---:|---|
| `builds/` | 2,445,120,291 | Old APKs, audit DB/logs; Git/EAS/Metro/release: no |
| `.expo/` | 1,777,901,809 | Generated exports/cache; Git/EAS/Metro/release: no |
| `android/` | 1,561,729,425 | Generated native build tree; Git/EAS: no; compiled input only |
| `node_modules/` | 878,972,142 | Dependencies; EAS archive: no, worker installs; selected modules compile into app |
| `.git/` | 786,759,502 | Local Git metadata; inspected EAS copy includes 118,731,677 bytes |
| `build/catalog/` | 325,591,040 | Uncompressed full + starter databases; Git/EAS/Metro/release: no |
| `work/` | 264,919,905 | Two prior JS/asset exports; EAS yes, app payload no |
| `assets/` | 108,958,506 | Tracked app assets; EAS yes; selected files delivered to app/widget |
| `src/data/catalog/` | 15,987,757 | Exercise metadata, manifest, notices; EAS yes; JSON enters Hermes |
| `design-handoff/` | 2,931,650 | Prototype; EAS yes; app payload no |
| `home-polish-device-screenshots/` | 1,526,280 | Review shots; EAS yes; app payload no |
| `qa-screenshots/` | 1,148,268 | Review shots; EAS yes; app payload no |

The local directory totals above overlap: for example `android/app/build` is inside `android/`. They must not be summed. The archive-stage table is the reproducible answer to what EAS currently sees; binary membership for the current revision is marked `P` wherever only source/export evidence exists.
