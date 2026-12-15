# Identity Verification Remediation

- **Removed Unconditional Success:** `POST /api/v1/user/verify-identity` (`routes/api.php`) no longer marks hirers `verified`; returns `202` with `status: manual_review_required`.
- **Fail-Closed Providers:** `NINVerificationService::verifyNIN()` returns `success: false, status: 'provider_unavailable'` when Prembly/VerifyMe keys are unset. `PaystackTransferService::resolveAccount()` returns `null` (and `DriverVerificationController::verifyBankAccount()` returns `422 provider_unavailable`).
- **Historical Records Preserved:** No historical `drivers.is_verified` or `hirers.verification_status` records were automatically revoked. Recommend an admin audit query in Phase 02B to flag records verified without a provider reference for manual review.
