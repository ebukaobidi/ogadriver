# Wallet Reconciliation & Ledger Separation Plan

- **Current State:** `wallets.balance` and `wallets.available_balance` combine deposits, earnings, and payouts.
- **Proposed Phase 02B Migration (Reversible, Not Executed):** Introduce explicit sub-ledger columns (`deposited_credit`, `withdrawable_earnings`, `promotional_credit`) backed by immutable `wallet_ledger_entries`.
- **Reconciliation Rule:** Never guess historical classifications where transaction history is absent; flag unreconciled accounts for finance review.
