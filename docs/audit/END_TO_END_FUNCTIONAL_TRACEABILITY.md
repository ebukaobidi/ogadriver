# End-to-End Functional Traceability Matrix (Phase 06)
Generated: 2026-12-14 07:07:56

| App | Screen | Action | Handler | API Method | Backend Route | Controller / Service | Test Evidence |
|---|---|---|---|---|---|---|---|
| Partner | `DriverStatusScreen.js` | Select pathway | `handleSelectServiceCategory` | `updateServicePreference` | `PUT /api/drivers/{id}/service-preference` | `DriverController::updateServicePreference` | `Phase041IntegrationTest` (PASS) |
| Partner | `DriverProfileScreen.js` | Update pathway | `handleUpdateServicePreference` | `updateServicePreference` | `PUT /api/drivers/{id}/service-preference` | `DriverController::updateServicePreference` | `Phase041IntegrationTest` (PASS) |
| Partner | `NaijaDriverHomeScreen.js` | View qualification | `loadDriverEligibility` | `getDriverEligibility` | `GET /api/drivers/eligibility` | `DriverEligibilityService::evaluate` | `phase041Components.test.mjs` (PASS) |
| Partner | `DriverJobsScreen.js` | Accept direct offer | `handleAcceptOffer` -> `openContextualPayment` -> `executeCommercialAction` | `bookingService.acceptProposal` | `POST /api/bookings/{id}/accept` | `BookingController::acceptBooking` | `phase06Integration.test.mjs` + `Phase041IntegrationTest` (PASS) |
| Partner | `DriverJobsScreen.js` | Fund Wallet | `onFundWallet` -> `savePendingCommercialAction(ctx, accountId)` | `Storage` (account-scoped) | Navigates to `Earnings` | `eligibilityService.js` | `phase06Integration.test.mjs` (PASS) |
| Partner | `api.js` | Logout | `authService.logout()` | `POST /api/auth/logout` | Clears token + pending commercial action | `api.js` | `phase06Integration.test.mjs` (PASS) |
