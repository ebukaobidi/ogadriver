# Financial API Integration Matrix (Phase 06.2A.1)
Generated: 2026-12-14 07:48:48

| Endpoint | Method | Controller | Authoritative Service | Status |
|---|---|---|---|---|
| `/api/jobs/{id}/apply` | `POST` | `JobController::apply` | `CommercialTransactionService::executeJobApplication` | **INTEGRATED & TESTED (HTTP)** |
| `/api/drivers/eligibility` | `GET` | `DriverController::getEligibility` | `DriverEligibilityService::evaluate` | **INTEGRATED & TESTED (HTTP)** |
| `/api/drivers/{id}/service-preference` | `PUT` | `DriverController::updateServicePreference` | `DriverEligibilityService::evaluate` | **INTEGRATED & TESTED (HTTP)** |
| `/api/bookings/{id}/accept` | `POST` | `BookingController::acceptBooking` | `DriverEligibilityService` (schedule-aware `409`) | **INTEGRATED & TESTED (HTTP)** |
| `/api/webhooks/paystack` | `POST` | `WebhookController` | HMAC-SHA512 + currency/amount checks | **INTEGRATED & TESTED (HTTP)** |
