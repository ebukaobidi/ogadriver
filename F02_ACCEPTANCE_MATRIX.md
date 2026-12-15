# F02 Acceptance Matrix

| Requirement | Status | Evidence |
|---|---|---|
| F02-01 Authorized plan | PASS | `TicketF02RideSubscriptionTest` |
| F02-02 Nonexistent plan | PASS | `TicketF02RideSubscriptionTest` |
| F02-03 Inactive plan | PASS | `TicketF02RideSubscriptionTest` |
| F02-04 Incompatible category | PASS | `TicketF02RideSubscriptionTest` |
| F02-05 Client price manipulation | PASS | `TicketF02RideSubscriptionTest` |
| F02-06 Missing quote | PASS | `TicketF02RideSubscriptionTest` |
| F02-07 Wrong quote account/plan | PASS | `TicketF02RideSubscriptionTest` |
| F02-08 Expired/consumed quote | PASS | `TicketF02RideSubscriptionTest` |
| F02-09 Price/policy drift | PASS | `TicketF02RideSubscriptionTest` |
| F02-10 Insufficient funds | PASS | `TicketF02RideSubscriptionTest` |
| F02-11 Atomic purchase | PASS | `TicketF02RideSubscriptionTest` |
| F02-12 Idempotent replay | PASS | `TicketF02RideSubscriptionTest` |
| F02-13 Idempotency conflict | PASS | `TicketF02RideSubscriptionTest` |
| F02-14 Existing active entitlement | PASS | `TicketF02RideSubscriptionTest` |
| F02-15 Invalid payment evidence | PASS | `TicketF02RideSubscriptionTest` |
| F02-16 Future entitlement | PASS | `TicketF02RideSubscriptionTest` |
| F02-17 Expired entitlement | PASS | `TicketF02RideSubscriptionTest` |
| F02-18 Refunded/revoked entitlement | PASS | `TicketF02RideSubscriptionTest` |
| F02-19 Hire requirements preserved | PASS | `TicketF02RideSubscriptionTest` |
| F02-20 Hire charge does not grant Ride | PASS | `TicketF02RideSubscriptionTest` |
| F02-21 Active Ride lifecycle continuation | PASS | `TicketF02RideSubscriptionTest` |
| F02-22 Expired Ride acceptance blocked | PASS | `TicketF02RideSubscriptionTest` |
| F02-23 Debit rollback | PASS | `TicketF02RideSubscriptionTest` |
| F02-24 Disabled commercial gates | PASS | `TicketF02RideSubscriptionTest` |
| F02-25 Unequal wallet balances | PASS | `TicketF02RideSubscriptionTest` |
| FIN-07 Duplicate subscription concurrency | BLOCKED | MariaDB connection refused; harness added |
| FIN-08 Competing subscription concurrency | BLOCKED | MariaDB connection refused; harness added |

## Regression result
- Full backend Feature suite: **77 passed, 494 assertions**
- F02 suite: **25 passed, 229 assertions**
