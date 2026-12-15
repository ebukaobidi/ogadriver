# Safety & Duress Verification Report
- Updated `EmergencySosController::triggerSos()` to report `provider_accepted` (never `confirmed_delivered`) when Termii accepts an SMS request.
- Updated `EmergencySosController::covertAlert()` to return `duress_pin_verified: false` when no duress PIN is configured (never falsely claiming PIN verification) while still recording the emergency alert.
- Verified by PHPUnit (`test_covert_sos_rejects_invalid_duress_pin_format` and `test_covert_sos_does_not_falsely_claim_pin_verified_when_unconfigured`).
