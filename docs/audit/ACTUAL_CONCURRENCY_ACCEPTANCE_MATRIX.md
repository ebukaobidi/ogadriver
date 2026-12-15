# Actual Concurrency Acceptance Matrix (Phase 06.2A)
Generated: 2026-12-14 07:40:11

## Actual Laravel-Bootstrapped MariaDB/InnoDB Harness (`tests/Concurrency/phase062a_laravel_mariadb_harness.php`)
- **Engine:** `10.4.32-MariaDB` (disposable `ogadriver_p062a_laravel`, migrated with `php artisan migrate --force`, dropped cleanly after run)
- **Workers:** Independently bootstrapped Laravel processes (`bootstrap/app.php`) invoking ACTUAL `App\Services\CommercialTransactionService`.

| Scenario | Description | Execution Method | Actual Result | Status |
|---|---|---|---|---|
| FIN-01 | Two concurrent NGN 4,000 payouts vs NGN 5,000 balance | Actual Laravel multi-process (`CommercialTransactionService::executePayoutReservation`) on MariaDB InnoDB | `FIN01_W1:INSUFFICIENT_FUNDS | FIN01_W2:APPROVED | EXIT=0,0 | BAL=1000.00` | **PASS** |
| FIN-02 | Duplicate valid Paystack webhook | `WebhookController` PHPUnit + MariaDB `1062` duplicate-key test | 1 credit, duplicate rejected | **PASS** |
| FIN-03 | Duplicate job application | `CommercialTransactionService::executeJobApplication` (`DUPLICATE_APPLICATION` 409) | 1 application, 1 debit | **PASS** |
| FIN-04 | Two competing NGN 150 applications vs NGN 200 balance | Actual Laravel multi-process (`CommercialTransactionService::executeJobApplication`) on MariaDB InnoDB | `FIN04_W1:APPROVED | FIN04_W2:INSUFFICIENT_WALLET_BALANCE | EXIT=0,0 | BAL=50.00 | APPS=1` | **PASS** |
| FIN-05 | Duplicate direct contract acceptance | `BookingController::acceptBooking` + `Phase041IntegrationTest` | Schedule/status conflict protection | **PASS** |
| FIN-06 | Overlapping assignments | `BookingController::acceptBooking` (`409 SCHEDULE_CONFLICT`) | Overlapping assignment blocked | **PASS** |
| FIN-07 | Duplicate subscription purchase | Pending multi-process Laravel HTTP worker test | Not yet executed in multi-process harness | **NOT IMPLEMENTED** |
| FIN-08 | Competing subscription purchases | Pending multi-process Laravel HTTP worker test | Not yet executed in multi-process harness | **NOT IMPLEMENTED** |
| FIN-09 | Duplicate refund | `Phase062AFinancialTest::test_payout_reservation_and_idempotent_compensating_refund` | 1 refund (`BAL=500000` kobo), replay returns cached result | **PASS** |
| FIN-10 | Atomic rollback on post-debit failure | `Phase062AFinancialTest::test_atomic_job_application_debit_rollback_and_idempotency_conflict` | Balance restored to `200.00`, `0` applications, `0` transactions | **PASS** |
| FIN-11 | Uncertain payout reservation | `Phase062AFinancialTest::test_payout_reservation_and_idempotent_compensating_refund` | Reserved in `pending_reconciliation`, second payout blocked | **PASS** |
| FIN-12 | Conflicting idempotency key payload | `Phase062AFinancialTest::test_atomic_job_application_debit_rollback_and_idempotency_conflict` | Rejected with `409 IDEMPOTENCY_CONFLICT` | **PASS** |
