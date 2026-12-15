# Endpoint Eligibility Enforcement Audit (Phase 02B)
Generated: 2026-12-13 17:43:15

- `JobController::apply()`: Enforces `can_apply_professional_hire` via `DriverEligibilityService::evaluate()`, returning `403 HIRE_ELIGIBILITY_REQUIRED` when unqualified.
- `BookingController::acceptBooking()`: Enforces `can_accept_ride` (rides) and `can_accept_direct_contract` (hire), returning `403 RIDE_ELIGIBILITY_REQUIRED` / `CONTRACT_ELIGIBILITY_REQUIRED`.
- `DriverController::toggleOnline()`: Enforces `can_accept_ride` when `is_online = true`; going offline always succeeds and gracefully degrades when Redis is unavailable.
