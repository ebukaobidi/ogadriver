# Subscription Lifecycle Architecture (Phase 02B)
Generated: 2026-12-13 17:43:15

## Authoritative Ride Entitlement (`DriverEligibilityService::hasActiveRideSubscription`)
- Enforces: `user_id` ownership, `status = 'active'`, `ends_at > now()`, `starts_at` not in future, `revoked_at` empty, `payment_status` not in `['failed', 'refunded', 'cancelled', 'pending']`, and strict inclusion in `RIDE_SUBSCRIPTION_TYPES` (explicitly excluding `NON_RIDE_SUBSCRIPTION_TYPES` such as `without_car`, `hire_*`, `hirer`, `corporate`).
- Active in-progress rides are NEVER interrupted mid-trip if a subscription expires; subsequent ride acceptance is blocked.
