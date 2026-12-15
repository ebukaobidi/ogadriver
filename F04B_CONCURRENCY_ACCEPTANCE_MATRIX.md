# F04-B Concurrency Acceptance Matrix

| Item | Status | Evidence |
|---|---|---|
| FIN-01 competing payouts | PASS | Restricted MariaDB harness |
| FIN-02 duplicate funding callback | PASS | Restricted MariaDB harness |
| FIN-03 duplicate professional application | PASS | F04-B feature test B15 and existing application handler |
| FIN-04 competing applications | PASS | Existing MariaDB and PHPUnit coverage |
| FIN-05 direct contract duplicate | PASS | Existing MariaDB and PHPUnit coverage |
| FIN-06 overlapping assignments | PASS | Existing MariaDB FIN-06 |
| FIN-07 duplicate subscription | PASS | Restricted MariaDB harness |
| FIN-08 competing subscriptions | PASS | Restricted MariaDB harness |
| FIN-09 concurrent refunds | PASS | Restricted MariaDB harness |
| FIN-10 rollback | PASS | F04-A/F04-B rollback tests |
| FIN-11 provider timeout/reconciliation | PASS | Restricted MariaDB harness |
| FIN-12 conflicting idempotency | PASS | Restricted MariaDB harness with conflicting payout destinations |

## F04-B feature tests
B01-B22: 22 passed, 36 assertions.

## Complete PHPUnit
- Complete available suite: 150 passed, 635 assertions.

## MariaDB
- Engine: MariaDB 10.4.32
- Restricted account: `ogadriver_test_runner@127.0.0.1`
- Status: `RESTRICTED_CONCURRENCY_STATUS=PASS`
