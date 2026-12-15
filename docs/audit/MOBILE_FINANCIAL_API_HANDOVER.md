# Mobile Financial API Handover Contract (Phase 06.2A.2 Verified)
Generated: 2026-12-14 08:26:54

## 1. Issue Authoritative Quote
- **Route:** `POST /api/commercial/quotes` (Auth: `auth:sanctum`)
- **Request:** `{ "activity": "open_job_application" | "direct_contract_acceptance" | "daily_ride_access", "opportunity_id": "123" }`
- **Success (`201`):** `quote_id`, `account_id`, `opportunity_id`, `currency: "NGN"`, `fee_kobo`, `charge_kobo`, `wallet_balance_kobo`, `min_deposit_kobo`, `eligible`, `fee_enabled`, `already_active`, `policy_version: "2026.06.2a"`, `issued_at`, `expires_at`.
- **Errors:** `422 UNSUPPORTED_ACTIVITY`, `422 OPPORTUNITY_ID_REQUIRED`, `404 OPPORTUNITY_NOT_FOUND`.

## 2. Submit Professional Job Application
- **Route:** `POST /api/jobs/{id}/apply` (Auth: `auth:sanctum`, Header: `Idempotency-Key`)
- **Request:** `{ "quote_id": "QT_...", "proposed_amount": 200000, "cover_letter": "..." }`
- **Success (`201`):** `data` (JobApplication), `transaction_reference`, `charged_kobo`, `wallet_balance_kobo`.
- **Errors:** `402 INSUFFICIENT_WALLET_BALANCE`, `403 HIRE_ELIGIBILITY_REQUIRED`, `409 IDEMPOTENCY_CONFLICT`, `409 QUOTE_POLICY_MISMATCH`, `409 QUOTE_CHARGE_CHANGED`, `422 QUOTE_REQUIRED`, `422 IDEMPOTENCY_KEY_REQUIRED`.
