# Booking and Contract Lifecycles (Phase 03)
Generated: 2026-12-13 17:58:25

- Separate state machines for Immediate Ride, Scheduled Ride, Open Ride Bidding, Direct Hire, Open Professional Job, Long-Term Employment, Recurring Assignment, and Corporate Assignment.
- `DriverEligibilityService::hasActiveAssignment()` checks `accepted`, `funded`, `in_progress`, `active`, and `started` bookings to prevent conflicting dispatch without blocking future job discovery.
