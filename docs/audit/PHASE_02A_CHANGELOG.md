# Phase 02A Changelog

### Modified Files
- `app/Models/User.php` — Implemented `FilamentUser::canAccessPanel()` restricting `/admin` to active admins.
- `app/Services/NINVerificationService.php` — Removed simulated sandbox verification fallback; fails closed (`provider_unavailable`).
- `app/Services/PaystackTransferService.php` — Removed `'VERIFIED PARTNER HOLDER'` fallback; returns `null` when unconfigured.
- `app/Http/Controllers/Api/DriverVerificationController.php` — Fail closed (`422 provider_unavailable`) when bank resolution returns `null`.
- `app/Http/Controllers/Api/WalletController.php` — Wrapped `requestPayout()` in `DB::transaction()` + `lockForUpdate()` with atomic rollback.
- `app/Services/LoyaltyService.php` — Wrapped `awardPoints()` and `redeemPoints()` in `DB::transaction()` + `lockForUpdate()`.
- `app/Http/Controllers/Api/DriverController.php` — Added `government_id`, `nin_slip`, `profile_photo` to `uploadDocument()` whitelist.
- `app/Http/Controllers/Api/EmergencySosController.php` — Removed hardcoded ops phone, added real SMS delivery status tracking, added 4-digit duress PIN validation.
- `app/Services/LocationIqService.php`, `app/Services/StayportBridgeService.php`, `app/Http/Controllers/Api/Partner/StayportPartnerController.php`, `config/services.php`, `app/Console/Commands/TestLoginCommand.php` — Removed hardcoded fallback keys/secrets/passwords.
- `routes/api.php` — Fixed `POST /api/v1/user/verify-identity` stub, protected `/api/v1/verify/*` and `/api/v1/bank/resolve` with `auth:sanctum` + `throttle:10,1`, removed duplicate conflicting `POST /api/drivers/sos/reverse`.
- `deploy_frontend_vps.py`, `deploy_frontend_zip.py`, `upload_to_vps.bat` — Replaced hardcoded VPS IP & root password with environment variables.
- `mobile/src/screens/driver/DriverApplicationReviewScreen.js` — Fixed `identityCard` and `profilePhoto` `document_type` mappings.

### New Files Created
- `app/Services/DriverEligibilityService.php` — Centralized independent capability & cross-service fairness engine.
- `tests/Feature/Phase02AStabilizationTest.php` — 9-test Phase 02A regression test suite.
- `docs/audit/*.md` — 25 Phase 02A audit & stabilization reports.
