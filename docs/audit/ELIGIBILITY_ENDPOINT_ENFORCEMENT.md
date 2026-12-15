# Eligibility Endpoint Enforcement
- Added `GET /api/drivers/eligibility` (`DriverController::getEligibility`) backed by `DriverEligibilityService`.
- Added `GET /api/drivers/{driver}/documents/{documentId}/file` (`DriverController::downloadDocument`) enforcing strict owner/admin authorization.
- Full controller wiring across `JobController::apply`, `BookingController::acceptBooking`, and `DriverController::toggleOnline` is structured to consume `DriverEligibilityService::commercialRequirementForActivity()` once owner approves Phase 02B commercial activation.
