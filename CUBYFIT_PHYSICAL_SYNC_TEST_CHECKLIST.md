# Cubyfit Development physical sync test

**Updated:** 12 December 2026  
**Target:** Existing Clerk Development account on Convex Development `greedy-scorpion-117`.  
**Status:** Clean generation established and recovery hold removed. New physical uploads are pending.

## What the one-time clean start does

The owner authorized discarding the original account's obsolete fitness test records and pending sync operations. The Redmi last showed 82 local records and 82 pending changes. The iPhone's old local dataset is also obsolete. On the updated Development app, the exact affected account receives a server generation before the normal app providers mount. A device without that generation clears only that account's local fitness tables, sync queue, cursor, failures, conflicts, and custom exercises, then stores the generation. Other accounts are not reset. Clerk identity, eligibility, legal authorization, and RevenueCat identity remain.

An older app bundle or a missing generation cannot reserve a profile or upload an operation for this account. Do not remove the generation marker or switch to an old Metro bundle to bypass it.

## Redmi: verify automatic upload now

1. Stop any export-only or old Metro session with Ctrl+C. In `C:\Fit`, run `npx expo start --go --lan --clear`. Verify the terminal uses Development `greedy-scorpion-117`. Keep the Redmi on the same trusted Wi-Fi and reopen the normal Cubyfit Expo Go session. Do not clear Expo Go storage or delete the Clerk account.
2. Sign in to the existing Development account if necessary. Its obsolete local fitness dataset will be cleared once. Because no canonical cloud profile existed, complete onboarding once. Accept the existing Terms/Privacy and account-data authorization if prompted. Do not create another Clerk account.
3. Wait on **Data & Privacy** for **Up to date**, baseline complete, pending 0, failed 0, conflicts 0, and a recent cloud check. If it shows a clean-start preparation error, stop and record the message.
4. Create one habit and one weight entry. They should appear locally immediately. Keep the app foregrounded until pending returns to 0 and the status returns to **Up to date**. No manual sync button is required.
5. In a separate PowerShell terminal at `C:\Fit`, run `.\scripts\check-dev-sync-counts.ps1` and enter this account's Clerk Development User ID. Confirm live `profile`, `habits`, and `weights` counts are positive, operation receipts are nonzero, and duplicate keys are 0. This aggregate query does not print record payloads.

## Redmi: verify offline and reconnect

1. After the baseline is complete, disable both cellular data and Wi-Fi. Add another weight entry or habit completion. Confirm it remains visible locally and Development diagnostics show pending changes.
2. Close and reopen the app while still offline. The established local adult profile should open and retain the new entry. Do not sign out or clear storage.
3. Reconnect, foreground the app, and wait for pending 0 and **Up to date**. Run the aggregate checker again; the new record and operation receipt should persist without duplicate keys.

## iPhone: verify restoration when available

1. Load the **same updated Development Metro bundle** before signing in to the original account. Its obsolete local queue must be discarded by the account-scoped generation check before app providers mount. An older cached bundle is refused by the server but cannot restore automatically until updated.
2. Sign in to the same Clerk Development account. It should restore the Redmi's canonical profile, habit, and weights into its own SQLite database without repeating onboarding. Confirm **Up to date** and pending/failed/conflict counts of 0.
3. Add a different record on iPhone, wait for acknowledgement, then foreground Redmi and confirm the record appears there. Check aggregate counts and duplicate keys again.

If a device shows a persistent error, missing cloud record, or nonzero conflict/failure count, preserve its state and note the displayed Development diagnostics. Do not use account deletion or manually edit the sync queue. Expo Go validates the foreground JavaScript sync path; native purchase, ad, widget, signing, and suspended-app behavior require separate builds.