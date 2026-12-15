# Ticket F01 Final — Acceptance Matrix
Generated: 2026-12-14 14:18:13 | Branch: `feature/awesome‑thing` | Base HEAD: `fb766ec70389c14914bdcfad717c56812afa481a`

| Scenario | Execution Engine / Evidence | Actual Result | Status |
|---|---|---|---|
| Restricted DB Provisioning | `10.4.32-MariaDB` (`ogadriver_test_runner@127.0.0.1`) | `CREATE_DROP_TEST_DB=PASS`, `NON_TEST_DB_DENIED=PASS`, `.env.testing.local` gitignored | **PASS** |
| FIN-04 (Competing NGN 150 apps vs NGN 200) | Restricted MariaDB (`ogadriver_test_af3ade9d`), actual Laravel workers + valid quotes | `W1:APPROVED \| W2:INSUFFICIENT_WALLET_BALANCE \| BAL=50.00 \| APPS=1` | **PASS** |
| FIN-05 (Concurrent duplicate direct contract) | Restricted MariaDB (`ogadriver_test_af3ade9d`), actual Laravel workers + unequal balances | `W1:APPROVED \| W2:CONTRACT_NOT_PENDING \| TOTAL=2000.00 \| AVAIL=500.00` | **PASS** |
| FIN-06 (Concurrent overlapping direct contracts) | Restricted MariaDB (`ogadriver_test_af3ade9d`), InnoDB `lockForUpdate()` current-read | `W1:APPROVED \| W2:SCHEDULE_CONFLICT \| ACCEPTED_OVERLAP=1` | **PASS** |
| F01-01 to F01-20 (incl. F01-13, F01-15, allowlist, Event::fake replay guard) | PHPUnit (`phpunit_f01_final_output.txt`) | `OK (49 tests, 260 assertions, 24.124s)` (`0` failures, `0` errors) | **PASS** |
