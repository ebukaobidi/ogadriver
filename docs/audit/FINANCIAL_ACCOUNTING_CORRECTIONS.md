# Financial Accounting Corrections (Phase 06.2A.1)
Generated: 2026-12-14 07:48:48

## Confirmed Accounting & Authorization Defects Closed
1. **Unequal Total vs. Available Wallet Balance Semantics (`CommercialTransactionService.php`):**
   - `balance` (total) and `available_balance` (spendable) are now computed and mutated independently in integer kobo via `App\Support\Money`.
   - Verified by `Phase062A1AccountingTest::test_unequal_total_and_available_balances_preserve_reserved_difference_on_application_debit`: `5000.00` total / `3000.00` available (`2000.00` reserved) minus `150.00` fee -> `4850.00` total / `2850.00` available (`2000.00` reserved preserved).
2. **Mandatory Quote & Idempotency Enforcement + In-Transaction Quote Locking:**
   - Chargeable applications (`chargeKobo > 0`) now strictly reject missing `Idempotency-Key` (`422 IDEMPOTENCY_KEY_REQUIRED`) and missing `quote_id` (`422 QUOTE_REQUIRED`).
   - Inside `DB::transaction()`, `commercial_quotes` is locked (`lockForUpdate()`) and checked for `policy_version === self::POLICY_VERSION` (`409 QUOTE_POLICY_MISMATCH`) and `effective_charge_kobo === chargeKobo` (`409 QUOTE_CHARGE_CHANGED`).
3. **Cumulative Over-Refund & Credit-Refund Protection (`executeRefund`):**
   - Rejects non-debit transactions (`422 REFUND_INVALID_TRANSACTION_TYPE`).
   - Locks original `Transaction` (`lockForUpdate()`) and sums all prior refunds linked to that reference, rejecting cumulative over-refunds even across **different** idempotency keys (`422 CUMULATIVE_REFUND_EXCEEDS_ORIGINAL`).
