# Financial Ledger and Reconciliation (Phase 06.2A)
Generated: 2026-12-14 07:40:11

- Every debit/credit in `CommercialTransactionService` writes an attributable `Transaction` row with exact `amount`, `balance_before`, `balance_after`, `reference` (`APP_*`, `PAYOUT_*`, `REFUND_*`), and schema-compliant `category` (`job_payment`, `withdrawal`, `refund`).
- Historical production wallet balances, Hire Points, and subscriptions are untouched.
- Deposited wallet funds are never counted as earned platform revenue.
