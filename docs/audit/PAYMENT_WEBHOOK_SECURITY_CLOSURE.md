# Payment Webhook Security Closure (`app/Http/Controllers/WebhookController.php`)
- Enforced constant-time `hash_equals` on both Paystack HMAC-SHA512 (`x-paystack-signature`) and fallback `X-Provider-Signature` (rejecting empty secrets with `401`).
- Added currency validation (`NGN` only -> `422` otherwise) and subunit amount match validation (`422` on mismatch).
- Verified by PHPUnit (`test_webhook_rejects_invalid_signature_unsupported_currency_and_amount_mismatch`).
