# Cross-Service Entitlement Architecture (Phase 02B)
Generated: 2026-12-13 17:43:15

## Governing Principle
**One account. One wallet. Multiple services. Independent commercial entitlements.**
- An active Ride subscription NEVER waives the NGN 150 open job application fee or NGN 1,000 direct contract acceptance fee (`waived_by_ride_subscription: false`).
- Professional Hire fees NEVER activate Ride access.
- Vehicle ownership alone NEVER infers `dual_service` preference (`DriverEligibilityService::resolveServicePreference()` returns `'unconfigured'` until explicitly selected).
- Existing valid verification records (licence, identity, guarantor) are reused across services without duplicate accounts or registration fees.
