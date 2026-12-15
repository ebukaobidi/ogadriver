# Wallet Context and Account Isolation (Phase 06)
Generated: 2026-12-14 07:07:56

- `savePendingCommercialAction(ctx, accountId)` rejects missing `accountId` (returns `false`) and stores under `ogadriver_pending_commercial_action_${accountId}` with 30-minute TTL.
- `authService.logout()` in `mobile/src/api/api.js` explicitly deletes both `ogadriver_pending_commercial_active_account` and the scoped action key.
