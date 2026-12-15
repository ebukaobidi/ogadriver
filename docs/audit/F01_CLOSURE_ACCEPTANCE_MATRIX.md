# Ticket F01-C — Direct Contract Closure Acceptance Matrix
Generated: 2026-12-14 13:18:15 | Branch: `feature/awesome‑thing` | Base HEAD: `fb766ec70389c14914bdcfad717c56812afa481a`

| Requirement | Description | Evidence | Status |
|---|---|---|---|
| SEC-03 | Positive allowlist (`DIRECT_CONTRACT_BOOKING_MODES`) & mandatory recipient (`OFFER_RECIPIENT_REQUIRED`) | `TicketF01ClosureTest::test_unassigned_private_contract_and_unsupported_booking_mode_are_rejected` | **PASS** |
| SEC-04 | Shared driver-level `Driver::lockForUpdate()` serialization before schedule check | `CommercialTransactionService::executeDirectContractAcceptance` | **PASS** |
| SEC-05 | Post-commit side effects (`job_status = 'hired'`, broadcast) without replay duplication | `TicketF01ClosureTest::test_post_commit_side_effects_update_driver_status_and_do_not_duplicate_on_replay` | **PASS** |
| SEC-06 | Authoritative persisted service preferences (no arbitrary client override) | `CommercialTransactionService::issueQuote` (`null` override) | **PASS** |
| F01-13 | Revoked qualification after quote issuance rejects (`403`) & leaves quote unconsumed | `TicketF01ClosureTest::test_f01_13_revoked_qualification_after_quote_rejects_and_preserves_wallet_booking_and_quote` | **PASS** |
| F01-15 | Missing/invalid wallet rejected (`422 INVALID_WALLET`) | `TicketF01ClosureTest::test_f01_15_inactive_wallet_is_rejected_for_chargeable_contract` | **PASS** |
| REG-49 | Full backend PHPUnit regression suite | `phpunit_f01c_output.txt`: `OK (49 tests, 259 assertions, 25.124s)` | **PASS** |
| DB-PROV | Restricted non-root MariaDB test user provisioning & multi-process `FIN-03/04/05/06/12` | Owner one-time provisioning required (see `F01_CLOSURE_REPORT.md`); did NOT fall back to `root` | **BLOCKED (OWNER PROVISIONING)** |
