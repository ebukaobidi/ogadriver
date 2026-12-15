# Payment Webhook Architecture (Phase 02B)
Generated: 2026-12-13 17:43:15

## Security Controls (`WebhookController`)
- HMAC-SHA512 signature verification against raw request body using `hash_equals()`.
- Strict currency validation (`NGN`) and amount matching against expected transaction totals.
- Idempotency check preventing duplicate wallet credits on replayed webhooks.
- Row-level locking (`lockForUpdate()`) inside `DB::transaction()`.
- Verified by `Phase02A1VerificationTest::test_webhook_rejects_invalid_signature_unsupported_currency_and_amount_mismatch`.
