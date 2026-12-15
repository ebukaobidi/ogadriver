# Canonical Financial Ledger Design (Phase 02B)
Generated: 2026-12-13 17:43:15

## Unified Partner Wallet & Ledger Separation
- **User-Facing Experience:** Single unified Partner wallet (`wallets` table).
- **Accounting Sub-Buckets (Logical & Auditable):**
  - Deposited Funds (minimum top-up NGN 5,000 / `500000` kobo).
  - Driver Earnings & Withdrawable Funds (`available_balance`).
  - Reserved / Pending Payout Funds (locked via InnoDB `SELECT ... FOR UPDATE` in `WalletController::requestPayout()`).
  - Escrow Funds, Promotional Credits, Purchased Hire Points (legacy preserved), Application Fees (NGN 150), Direct Contract Fees (NGN 1,000), Subscription Revenue (NGN 300 daily / NGN 6,000 monthly).
- **Integrity Rule:** Every balance mutation requires an attributable `transactions` ledger entry with unique reference and idempotency key. Historical balances are NOT rewritten.
