# Backend Corrective Engineering Report (Phase 04.1)
Generated: 2026-12-13 18:35:22

- Added `PUT /api/drivers/{id}/service-preference` (`DriverController::updateServicePreference`) with owner/admin authorization and `operative_preferences` JSON persistence.
- Integrated schedule-aware conflict checking into `BookingController::acceptBooking()` returning `409 SCHEDULE_CONFLICT` when overlapping an existing active/committed booking (fixing date-only `end_date <= pickup_time` window handling).
- **PHPUnit Suite:** **`OK (32 tests, 120 assertions, 15.993s)`** (`0` failures, `0` errors).
