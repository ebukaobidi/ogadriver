# Document Verification Integrity
- `DriverEligibilityService::hasValidDocument()` now enforces ALL of:
  1. `driver_id === $driver->id` (ownership)
  2. `status` NOT in `['rejected', 'revoked', 'pending', 'expired']`
  3. `status` IN `['approved', 'verified']` **AND** `is_verified === true` (contradictory stale flags rejected)
  4. Non-null future `expiry_date` where expiry is required (`drivers_license`, `vehicle_registration`).
