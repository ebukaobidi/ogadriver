# End-to-End Acceptance Matrix (Phase 06)
Generated: 2026-12-14 07:16:37

| Req | Journey / Invariant | Source / Endpoint | Test / Evidence | Status |
|---|---|---|---|---|
| A–B | Hire-only preliminary & qualified Partner | `DriverEligibilityService`, `JobController::apply` | `Phase02BConsolidationTest`, `Phase03FoundationsTest` | **PASS** |
| C–E | Contextual quote validation, expiry, eligibility, insufficient balance | `mobile/src/utils/commercialHelpers.js`, `DriverJobsScreen.js` | `phase05MobileHelpers.test.mjs`, `phase06Integration.test.mjs` | **PASS** |
| F | Direct contract acceptance & free-action continuation | `DriverJobsScreen.js` -> `bookingService.acceptProposal` | `phase06Integration.test.mjs`, `Phase041IntegrationTest` | **PASS** |
| G–H | Active Ride subscriber fairness & schedule-aware conflicts | `DriverEligibilityService`, `BookingController::acceptBooking` | `Phase02A1VerificationTest`, `Phase04DesignAndTechnicalClosureTest` | **PASS** |
| I | Account-scoped pending action & logout cleanup | `eligibilityService.js`, `mobile/src/api/api.js` | `phase06Integration.test.mjs` | **PASS** |
| J | Concurrent payout, duplicate webhook, concurrent booking (InnoDB) | `tests/Concurrency/phase06_innodb_endpoint_harness.php` | `10.4.32-MariaDB` (`HARNESS_STATUS=PASS`) | **PASS** |
| K | PWA Workbox `NetworkOnly` for sensitive endpoints | `backend/frontend/vite.config.js`, `dist/sw.js` | `npx vite build` (`8.41s`) + `phase06Integration.test.mjs` | **PASS** |
| Visual | Live browser multi-viewport & Android Emulator screenshots | `Home.jsx`, `AppHirer.js`, `AppDriver.js` | Pending interactive GUI session (zero screenshots fabricated) | **BLOCKED** |
