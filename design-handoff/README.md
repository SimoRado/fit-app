# Cubyfit – Interactive HTML Prototype (design hand-off)

`Cubyfit-Interactive-Prototype.html` is a **standalone, interactive recreation of the current Cubyfit mobile frontend**
(Expo Router app in `C:\Fit\src`). It is an extraction of what exists today, **not a redesign**: tokens, spacing, radii,
shadows, gradients, copy, icons (Ionicons), fonts (Bricolage Grotesque + Figtree + IBM Plex Sans Arabic) and the Volt/Lotus ×
Light/Dark palettes are taken from the app source.

Nothing in the mobile app was modified. Everything lives in `C:\Fit\design-handoff`.

## 1. How to open

Double-click `Cubyfit-Interactive-Prototype.html` (Opera, Chrome, Edge, Safari, Firefox). No install, no terminal, no server,
no internet. Fonts, icons and images are embedded (≈1.6 MB). It makes **zero network requests**.

* **Desktop:** the app is shown in a centered phone frame; the left **Designer toolbar** is *not* part of Cubyfit.
* **Phone browser:** the app fills the screen; tap **⚙ Designer** (bottom right) to open the toolbar.
* Mock data and toolbar settings are kept in this browser's `localStorage` (optional – the file works without it).
  *Reset mock data* or *Clear saved prefs* in the toolbar start over.

## 2. Designer toolbar

| Section | What it does |
|---|---|
| **Viewport** | iPhone 390×844 · iPhone Plus/Max 430×932 · Android 360×800 · Responsive (fills the stage). Safe-area, status bar, Dynamic Island and home-indicator clearance are simulated. |
| **App state** | **Plan** Free/Pro · **User** Existing/New (New = empty data, back to Welcome → onboarding) · **Data** Populated/Empty · **Content** Ready/Loading (skeletons)/Error (load-error card) · **Auth errors** (shows the app's error states) · **Mock ads** (a fake interstitial after finishing a workout on Free) · **Animations** on/off. |
| **Look & language** | Style Volt/Lotus · Mode Light/Dark · Language EN/FR/AR (AR switches to RTL layout, Plex Arabic font). |
| **Actions** | Restart onboarding · Fill onboarding answers · Reset mock data · Sign out · Preview ad · Clear saved prefs. |
| **Screens** | Jump to **every** screen (auth, gates, onboarding steps 1-4, 6 tabs, 12 detail screens). |
| **Sheets, modals & dialogs** | Opens each bottom sheet / dialog directly (habit editor, calendars, exercise browser, food sheet, profile sheets, free-limit dialog …). |

## 3. Direct links (hash routing)

Routes mirror the Expo Router files and work from `file://`, e.g.
`…Prototype.html#/habits`, `#/workout-form?routine=r1`, `#/paywall`, `#/weight-form`, `#/habit-history?id=h1`.
Browser Back/Forward work as in the app. Opening any non-auth route signs in silently – designers never hit a login wall.

Routes: `/welcome /sign-in /sign-up /verify-email /forgot-password /reset-password /oauth-callback /age-hold /legal-agreements
/onboarding /home /workouts /nutrition /habits /progress /profile /habit-history /workout-form /routine-form /weight /weight-form
/measurement-form /motivation /reminders /account /cloud-sync /delete-account /paywall` (+ redirect-only `/habit-form`,
`/missions`, `/mission-form`, exactly like the app).

## 4. How to edit the design

The file is plain, un-minified code with numbered section banners (search for them):

1. **Embedded assets and fonts** – base64 `@font-face` + background art (leave alone).
2. **Global design tokens** – edit here:
   * Palettes: blocks `#vp[data-style="volt"|"lotus"][data-mode="light"|"dark"]` – colours (`--bg`, `--card`, `--text`, `--accent`,
     `--candy`/`--pill`/`--hero` gradients, `--c-8`, `--soft-1`, …).
   * Non-palette tokens in `:root`: `--font-*`, `--fs-*`, `--sp-*` (spacing), `--r-*` (radii), `--ease-*`/`--t-*` (motion), `--tabbar-h`, `--btn-h`, `--input-h`, `--card-pad`.
3. **Shared CSS components** – `.card8`, `.row8`, `.pill`, `.btn`, `.chip8`, `.seg`, `.utabs`, `.menuitem`, `#tabbar`, `.sheet`, `.dialog` …
4. **Screen-specific styles** – grouped per screen.
5–7. **Mock data / shared render functions / screen render functions** (`SCREENS.home`, `SCREENS.habits`, …).
8. **Routing**, 9. **Interaction handlers** (`A.*` actions, delegated `data-a="…"` clicks), 10. **Designer tools**.

Shadow styles are `--card-shadow-light/flat` (per style) and inline in the components. Send the edited HTML back – the CSS
variables and class names map 1-to-1 to the React Native kit (`voltKit.tsx`, `components.tsx`, `theme.ts`).

*Optional (developers):* the editable sources are in `parts/`; `python build/build.py` rebuilds the single file (needs Python 3 with
`fonttools`, `brotli`, `Pillow`, and Node 22+). Designers do not need this.

## 5. Screens recreated

**Auth & gates (9):** Welcome (Sign up / Log in, Google, Apple, email, legal checkbox, age note, language chip + sheet), Sign in
(+ "Confirm sign in" code state), Sign up (+ password requirements), Verify email (6-box code + "Complete your account"), Forgot
password, Reset password (code + new password), OAuth callback (transient), Age eligibility hold, Review our terms.
**Onboarding (4 steps):** About you · Starting point · Goals · Review (with Edit shortcuts and legal acknowledgement).
**Tabs (6):** Home, Train (Workouts), Nutrition (Today + Week views), Habits, Progress, Profile.
**Detail (12):** Habit history, Active workout / Log / Edit workout, Routine builder, Weight, Add weight, Add measurement,
Motivation (Discover deck + Saved), Reminders, Account, Data & Privacy, Delete account, Cubyfit Pro paywall (Free + Pro states).
**Bottom sheets (22 types):** language picker, new/edit habit, habit action menu, manage habits, month calendar (habits / workouts /
nutrition), year calendar (Free-locked + Pro), routine menu, routine details, rest timer, plan-a-day, exercise browser,
exercise options, finish workout, add food (search / serving / manual / edit), nutrition settings, add weight-or-measurement,
profile: edit / goals / notifications / language / personalization. **Dialogs:** confirm/alert (free-limit, sign out, delete, reset,
purchase welcome, permission prompt) and a mock interstitial ad.

## 6. Simulated features (all local, no backend)

Google / Apple sign-in (a "Connecting…" state, then straight into the app or onboarding – no external site opens) · email
sign-in/sign-up/verification/reset (any input passes; the first attempt shows the real validation message, the second proceeds) ·
purchase → Pro, restore purchases, manage subscription · cloud backup/sync status · account deletion (full confirmation flow, then back to
Welcome) · notification permission prompt and reminder toggles · profile / goals / nutrition-target / language / appearance edits ·
habit create/edit/complete/uncomplete/archive/delete/reorder with quantity habits · routines, sets add/remove, live workout timer,
pause/resume, rest countdown, finish/save/discard · food search, serving/gram selection, logging, custom foods ·
weight and measurement entry, charts · motivation save/share · free-plan limits (3 habits, 6 routines, locked Year view / 90D weight /
older history) and Pro unlock.

## 7. Known differences from the native app / limitations

Fidelity has been checked by inspecting the implemented React Native source and spot-checking the HTML in a browser. **No pixel-level
side-by-side comparison against a running device build was performed**, so do not treat this as pixel-perfect.

* Fonts are the app's own TTFs, but browser text rendering and line-breaking differ slightly from iOS/Android.
* Native-only behaviours are approximated: haptics, native date/time pickers (browser inputs are used), the wheel time picker (rest timer
  uses presets + stepper), gesture-driven sheet physics (drag-to-dismiss exists but is simplified), the swipe card deck (arrows are used;
  swipe is not implemented), keyboard avoidance, native alert styling, share-image generation, OS notification UI.
* Calendar sheets (month/year), habit-history, exercise browser filters and the day-planner were rebuilt from the component code but
  not every micro-detail of their markers/legends is guaranteed identical.
* The weight chart and ring/horseshoe graphics are re-drawn as SVG from the same geometry; animations use CSS transitions rather than Reanimated.
* The exercise library is a 47-item sample (real catalog entries) and the food catalog a 45-item representative sample, not the production databases.
  Motivation cards are the real bundled card library (36 cards, EN/FR/AR).
* Translations come from the app's own dictionary (`core/i18n.ts`); strings with dynamic values or that the app does not translate fall back to English.
  Arabic uses Latin digits in this prototype (the app formats dates with Arabic digits).
* Not included on purpose: `premium-test` and `admob-testing` (internal dev tools), and Missions (retired in the app – `/missions`
  only redirects to Progress). The Profile "Appearance" sheet and "Sign-in account, cloud backup & data" link inside Edit profile follow
  the app's component text; the placement of the latter row was inferred from the source.
* Dates are relative to the day you open the file ("today"), so streaks and charts always look current.
* No real ads are shown; the interstitial is a placeholder.

## 8. What is deliberately absent

No Clerk, Convex, RevenueCat, AdMob, Sentry, SQLite, Expo or React Native runtime, no Apple/Google auth, no external APIs, no CDN,
no keys/tokens/user ids/receipts/analytics. (The Data & Privacy screen reproduces the app's wording, which mentions "a separate SQLite file" – it is text only.)
