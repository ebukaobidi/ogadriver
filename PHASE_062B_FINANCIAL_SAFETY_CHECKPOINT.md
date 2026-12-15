# Phase 06.2B Financial Safety Checkpoint

## G01 Refund authorization
The low-level refund method now requires `authorization_id`.
An authorization must exist, be approved, not revoked/exhausted, match the original transaction and beneficiary wallet.

## G02 Payout settlement
Reconciliation requires provider reference, amount and NGN currency evidence.
Provider transfer ID is required when persisted.
Arbitrary outcome strings remain insufficient by themselves.

## G03 Payout recovery
Submission claims are stored in a database transaction.
Stable references remain unchanged.
Uncertain outcomes preserve reservation.
Independent MariaDB provider claim evidence passed.

## G04 Accounting reconciliation
The read-only command no longer uses `available + reserved + restricted > total`.
It compares reserved balance to pending payout transactions and also rejects negative balances.

## G05 Cross-service concurrency
Not independently proved with two Laravel workers against Ride/Hire HTTP handlers.
Blocked pending actual MariaDB cross-service workers.

## G06 FIN-07
Restricted MariaDB execution proves identical/different key subscription behavior and no duplicate entitlement.
The remaining exact quote/key matrix remains in the acceptance register.

## G07 Remaining evidence
The existing rollback, callback, quote and provider lifecycle suites remain retained but are not all live-provider evidence.
