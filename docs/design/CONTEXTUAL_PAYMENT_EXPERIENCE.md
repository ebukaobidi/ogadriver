# Contextual Payment Experience (Phase 04)
Generated: 2026-12-13 18:08:28

- Implemented `mobile/src/components/ContextualPaymentSheet.js` driven dynamically by `GET /api/drivers/{id}/eligibility` quotes:
  - Open Job Application: NGN 150 (`15000` kobo, gate disabled in production).
  - Direct Contract Acceptance: NGN 1,000 (`100000` kobo, gate disabled in production).
  - Daily Ride Access: NGN 300 (`30000` kobo).
  - Minimum Partner Wallet Deposit: NGN 5,000 (`500000` kobo) — never forced when available balance is already sufficient.
