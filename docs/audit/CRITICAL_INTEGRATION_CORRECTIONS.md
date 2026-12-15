# Critical Integration Corrections (Phase 06)
Generated: 2026-12-14 07:07:56

1. **Contextual Payment Entry Points (`DriverJobsScreen.js`):** Wired `handleAcceptOffer(id)` -> `openContextualPayment('direct_contract_acceptance', ...)` -> `validateCommercialQuote(quote)`.
2. **Free-Action Continuation:** When `validateCommercialQuote(quote).reason === 'NO_CHARGE_REQUIRED'` (fee gate disabled or `charge_kobo === 0`), `openContextualPayment()` closes the sheet and **immediately executes** `executeCommercialAction(ctx)` (`bookingService.acceptProposal` or `jobService.apply`) instead of dropping the action.
3. **Strict Account Scoping (`eligibilityService.js`):** `savePendingCommercialAction(ctx, accountId)` and `getPendingCommercialAction(accountId)` reject missing/empty `accountId` and isolate keys per account (`ogadriver_pending_commercial_action_${accountId}`).
4. **Actual Logout Cleanup (`mobile/src/api/api.js`):** `authService.logout()` deletes both `ogadriver_pending_commercial_active_account` and the account-scoped pending-action key.
5. **Authoritative Service Worker (`backend/frontend/vite.config.js`):** Updated `VitePWA` `workbox.navigateFallbackDenylist` and `runtimeCaching` so `/api`, `/sanctum`, `/admin`, `/storage/driver-documents`, `/wallet`, and `/payments` are strictly `NetworkOnly` in the generated `dist/sw.js` (`✓ built in 9.10s`), with `manifest.theme_color = '#008751'`.
