# MySQL/InnoDB Concurrency Test Report (Phase 02B)
Generated: 2026-12-13 17:43:15

- **Engine:** `10.4.32-MariaDB` (InnoDB)
- **Isolated Schema:** `ogadriver_test_isolated_02b` (created and dropped cleanly; `ogadriver` untouched)
- **Scenario:** Two concurrent PHP worker processes executing `SELECT balance_kobo FROM wallets_lock_test WHERE id = 1 FOR UPDATE` (150ms hold) each attempting a `400000` kobo (NGN 4,000) payout from a `500000` kobo (NGN 5,000) wallet.
- **Actual Output:**
  - `RESULT_1=WORKER_1:REJECTED_INSUFFICIENT`
  - `RESULT_2=WORKER_2:APPROVED`
  - `FINAL_BALANCE_KOBO=100000`
  - `CONCURRENCY_STATUS=PASS`
