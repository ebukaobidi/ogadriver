# F03 Acceptance Matrix

| Requirement | Status | Evidence |
|---|---|---|
| F03-01 Valid verified funding | PASS | `TicketF03WalletSettlementTest::test_f03_01` |
| F03-02 Invalid webhook signature | PASS | `TicketF03WalletSettlementTest::test_f03_02` |
| F03-03 Unknown reference | PASS | `TicketF03WalletSettlementTest::test_f03_03` |
| F03-04 Incorrect amount | PASS | `TicketF03WalletSettlementTest::test_f03_04` |
| F03-05 Incorrect currency | PASS | `TicketF03WalletSettlementTest::test_f03_05` |
| F03-06 Account mapping | PASS | `TicketF03WalletSettlementTest::test_f03_06` |
| F03-07 Pending payment | PASS | `TicketF03WalletSettlementTest::test_f03_07` |
| F03-08 Repeated callback | PASS | `TicketF03WalletSettlementTest::test_f03_08` |
| F03-09 Unsolicited low-value funding | PASS | `TicketF03WalletSettlementTest::test_f03_09` |
| F03-10 Unauthorized withdrawal | PASS | `TicketF03WalletSettlementTest::test_f03_10` |
| F03-11 Insufficient withdrawable funds | PASS | `TicketF03WalletSettlementTest::test_f03_11` |
| F03-12 Restricted/reserved funds | PASS | `TicketF03WalletSettlementTest::test_f03_12` |
| F03-13 Payout reservation | PASS | `TicketF03WalletSettlementTest::test_f03_13` |
| F03-14 Duplicate payout | PASS | `TicketF03WalletSettlementTest::test_f03_14` |
| F03-15 Provider timeout | PASS | `TicketF03WalletSettlementTest::test_f03_15` |
| F03-16 Payout success | PASS | `TicketF03WalletSettlementTest::test_f03_16` |
| F03-17 Payout failure | PASS | `TicketF03WalletSettlementTest::test_f03_17` |
| F03-18 Repeated success | PASS | `TicketF03WalletSettlementTest::test_f03_18` |
| F03-19 Repeated failure | PASS | `TicketF03WalletSettlementTest::test_f03_19` |
| F03-20 Non-payout reconciliation | PASS | `TicketF03WalletSettlementTest::test_f03_20` |
| F03-21 Forged reconciliation | PASS | `TicketF03WalletSettlementTest::test_f03_21` |
| F03-22 Partial refund | PASS | `TicketF03WalletSettlementTest::test_f03_22` |
| F03-23 Over-refund | PASS | `TicketF03WalletSettlementTest::test_f03_23` |
| F03-24 Unauthorized refund | PASS | `TicketF03WalletSettlementTest::test_f03_24` |
| F03-25 Refund wallet credit | PASS | `TicketF03WalletSettlementTest::test_f03_25` |
| F03-26 Refund uncertain payout | PASS | `TicketF03WalletSettlementTest::test_f03_26` |
| F03-27 Funding rollback | PASS | `TicketF03WalletSettlementTest::test_f03_27` |
| F03-28 Payout rollback | PASS | `TicketF03WalletSettlementTest::test_f03_28` |
| F03-29 Unequal balances | PASS | `TicketF03WalletSettlementTest::test_f03_29` |
| F03-30 Disabled gates | PASS | `TicketF03WalletSettlementTest::test_f03_30` |

## MariaDB concurrency
The restricted real MariaDB harness returned `RESTRICTED_CONCURRENCY_STATUS=PASS`:
- FIN-01: one successful NGN 4,000 payout reservation, 1,000 NGN remaining.
- FIN-02: one deposit from concurrent duplicate callbacks.
- FIN-07: at most one subscription debit/entitlement for identical and different keys.
- FIN-08: no overspend; at most one competing subscription purchase.
- FIN-09: one partial refund succeeds and the competing 700 NGN refund is rejected.
- FIN-11: success and failure reconciliation finalize once; failure replay restores the wallet once.

## Regression
- Full Feature suite: 107 passed, 549 assertions.
- F03 suite: 30 passed, 54 assertions.
