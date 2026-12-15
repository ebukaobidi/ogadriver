# F04-C Final Financial Acceptance Matrix

## Baseline
- HEAD: `fe5d78be40e7535e95b3851b82f634e62c006b6f`
- Branch: `feature/awesome-thing`
- Restricted MariaDB: 10.4.32-MariaDB

## Acceptance
| FIN | Status | Evidence |
|---|---|---|
| FIN-01 | PASS | Restricted MariaDB, one payout reservation, NGN 1,000 available |
| FIN-02 | PASS | Restricted MariaDB duplicate callback, one deposit |
| FIN-03 | PASS | Independent workers, same key/quote, one application and debit |
| FIN-04 | PASS | Existing restricted harness, one application |
| FIN-05 | PASS | Existing restricted harness, one contract acceptance |
| FIN-06 | PASS | Existing MariaDB schedule-conflict scenario |
| FIN-06 Ride/Hire | BLOCKED | Feature-level active-assignment detection passed; no independent Ride/Hire MariaDB workers |
| FIN-07 | PASS | Same and different keys, one debit and entitlement |
| FIN-08 | PASS | Competing purchases, no overspend or duplicate entitlement |
| FIN-09 | PASS | Concurrent refund, one refund and one over-refund rejection |
| FIN-10 | PASS | PHPUnit mutation-before-commit rollback |
| FIN-11 | PASS | Restricted MariaDB success/failure replay |
| FIN-12 | PASS | Conflicting payout destination, one approved, one conflict |
| Concurrent provider claim | PASS | One claim, stable reference, replayed worker |
| Concurrent quote consumption | PASS | Same job quote replay was executed in feature and MariaDB workers |

## Regression
- Complete PHPUnit: 153 passed, 644 assertions.
- Unit: 1 passed.
- Feature: 152 passed, 643 assertions.
