# Payout and Escrow Lifecycle (Phase 02B)
Generated: 2026-12-13 17:43:15

## Concurrency-Safe Payout Flow
- `WalletController::requestPayout()` wraps balance check, deduction, and transaction logging inside `DB::transaction()` with `Wallet::lockForUpdate()`.
- Verified under real MariaDB/InnoDB (`10.4.32-MariaDB`) concurrent load: two simultaneous `400000` kobo payout workers against a `500000` kobo balance resulted in exactly 1 approval and 1 insufficient-balance rejection (`FINAL_BALANCE_KOBO=100000`).
- Ambiguous provider responses remain in `pending_reconciliation` rather than auto-refunding or double-paying.
