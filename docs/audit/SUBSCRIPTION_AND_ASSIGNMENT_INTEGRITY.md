# Subscription and Assignment Integrity (Phase 06)
Generated: 2026-12-14 07:07:56

- Verified by `Phase02A1VerificationTest`, `Phase03FoundationsTest`, `Phase04DesignAndTechnicalClosureTest`, and `Phase041IntegrationTest` (`32/32` PHPUnit tests passing):
  - Legacy Hire-only, Hirer, future-dated, and unverified payment-method subscriptions cannot grant Ride access.
  - Schedule-aware `hasActiveAssignment()` allows non-conflicting future work while blocking overlapping acceptance with `409 SCHEDULE_CONFLICT`.
