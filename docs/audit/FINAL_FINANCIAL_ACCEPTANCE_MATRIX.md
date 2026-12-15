# Final Financial Acceptance Matrix (Phase 06.2A.2)
Generated: 2026-12-14 08:26:54

| Scenario | Evidence | Actual Result | Status |
|---|---|---|---|
| FIN-01 | `mariadb_phase062a2_output.txt` (`10.4.32-MariaDB`, `ogadriver_p062a2_147687ce`) | `FIN01_W1:APPROVED \| FIN01_W2:INSUFFICIENT_FUNDS \| BAL=1000.00` | **PASS** |
| FIN-02 | `Phase02A1VerificationTest` + `phase06_innodb_endpoint_harness.php` (`1062`) | 1 credit, duplicate ignored | **PASS** |
| FIN-03 | `CommercialTransactionService::executeJobApplication` (`DUPLICATE_APPLICATION`) | 1 application, 1 debit | **PASS** |
| FIN-04 | `mariadb_phase062a2_output.txt` (with valid persisted `quote_id`s) | `FIN04_W1:APPROVED \| FIN04_W2:INSUFFICIENT_WALLET_BALANCE \| BAL=50.00 \| APPS=1` | **PASS** |
| FIN-05 | `Phase062A2CheckpointsTest::test_checkpoint_b_direct_contract_atomic_acceptance_and_duplicate_protection` | 1 acceptance, duplicate `409 CONTRACT_NOT_PENDING` | **PASS** |
| FIN-06 | `Phase041IntegrationTest` (`BookingController::acceptBooking` `409 SCHEDULE_CONFLICT`) | Overlapping assignment blocked | **PASS** |
| FIN-07 | Multi-process concurrent duplicate subscription purchase | Not yet implemented in multi-process harness | **NOT IMPLEMENTED** |
| FIN-08 | Multi-process competing subscription purchases | Not yet implemented in multi-process harness | **NOT IMPLEMENTED** |
| FIN-09 | `Phase062A1AccountingTest` (cumulative over-refund across different keys) | `CUMULATIVE_REFUND_EXCEEDS_ORIGINAL` 422 | **PASS** |
| FIN-10 | `Phase062AFinancialTest` (injected post-debit failure) | Balance restored to `200.00`, `0` apps, `0` tx | **PASS** |
| FIN-11 | `Phase062A2CheckpointsTest` (`reconcilePayout` `failed` + replay) | Reversed once (`5000.00`), replay ignored | **PASS** |
| FIN-12 | `Phase062AFinancialTest` + `Phase062A2CheckpointsTest` | `409 IDEMPOTENCY_CONFLICT` + `500 IDEMPOTENCY_CORRUPT_STATE` | **PASS** |
