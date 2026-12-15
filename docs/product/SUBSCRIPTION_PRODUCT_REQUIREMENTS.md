# Subscription Product Requirements (Phase 03)
Generated: 2026-12-13 17:58:25

- Preserves existing approved Ride plans: Daily NGN 300, Weekly NGN 1,750, Monthly NGN 6,000, Quarterly NGN 13,500.
- Legacy `without_car` Hire plans preserved intact for existing subscribers until controlled, owner-approved transition.
- `DriverEligibilityService::hasActiveRideSubscription()` enforces ownership, active status, start/end dates, non-revoked status, and rejects unverified/failed/refunded payment methods.
