# Cross-Service Entitlement Review

- Implemented in `DriverEligibilityService::commercialRequirementForActivity()`:
  - `open_job_application`: `fee_ngn: 150.0`, `waived_by_ride_subscription: false`
  - `direct_contract_acceptance`: `fee_ngn: 1000.0`, `waived_by_ride_subscription: false`
  - `daily_ride_access`: `fee_ngn: 300.0`, checks `active_ride_subscription`
- Verified by unit/feature test `test_active_ride_subscription_does_not_waive_hire_fees_or_bypass_guarantor` in `tests/Feature/Phase02AStabilizationTest.php`.
