# Phase 02A Security Findings & Remediations

| Severity | Finding | Status | Evidence / Remediation |
| :--- | :--- | :--- | :--- |
| **Critical** | Hardcoded VPS IP & root password in `deploy_frontend_vps.py`, `deploy_frontend_zip.py`, `upload_to_vps.bat` | **Corrected** | Replaced with `OGADRIVER_VPS_HOST` / `OGADRIVER_VPS_PASS` env vars |
| **Critical** | Hardcoded Stayport partner secret & LocationIQ API key fallbacks in `config/services.php`, `StayportBridgeService.php`, `StayportPartnerController.php`, `LocationIqService.php` | **Corrected** | Removed hardcoded fallbacks; fail closed when unset |
| **Critical** | Hardcoded admin test password in `TestLoginCommand.php` | **Corrected** | Replaced with `TEST_LOGIN_PASSWORD` env var |
| **Critical** | `User` model missing Filament `FilamentUser::canAccessPanel()` gate | **Corrected** | Implemented `FilamentUser` restricting `/admin` to active admins (`isAnyAdmin()`) |
| **Critical** | Unconditional Hirer self-verify stub on `POST /api/v1/user/verify-identity` | **Corrected** | Changed to return `202 manual_review_required` and keep `verification_status = pending` |
| **Critical** | Unauthenticated `/api/v1/verify/nin`, `/api/v1/verify/bank-account`, `/api/v1/bank/resolve` | **Corrected** | Moved behind `auth:sanctum` + `throttle:10,1` |
| **High** | Simulated NIN & bank resolution fallbacks (`VERIFIED PARTNER HOLDER`) when keys unset | **Corrected** | Fail closed (`provider_unavailable` / `null` / `422`) |
| **High** | Hardcoded Google Maps / Paystack / LocationIQ keys in `mobile/eas.json`, `mobile/app*.json`, `mobile/src/utils/maps.js` | **Pending Rotation** | Documented in `CREDENTIAL_ROTATION_CHECKLIST.md`; requires EAS Secrets migration |
