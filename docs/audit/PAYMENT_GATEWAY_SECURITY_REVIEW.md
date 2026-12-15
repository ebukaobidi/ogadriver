# Payment Gateway Security Review

- **Paystack:** Removed simulated `'VERIFIED PARTNER HOLDER'` fallback in `PaystackTransferService::resolveAccount()` and `'VERIFIED ACCOUNT HOLDER'` in `DriverVerificationController::verifyBankAccount()`.
- **OPay:** `OPayService.php` remains scaffolded and disabled unless `PAYMENT_PROVIDER=opay` and `OPAY_SECRET_KEY` are explicitly configured.
- **Webhooks:** `WebhookController` should enforce HMAC-SHA512 `x-paystack-signature` verification and idempotent reference locking in Phase 02B.
