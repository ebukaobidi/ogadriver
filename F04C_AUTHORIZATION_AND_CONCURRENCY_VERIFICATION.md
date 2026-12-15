# F04-C Authorization and Concurrency Verification

## Payout settlement
Reconciliation requires the provider reference, expected amount and NGN currency.
Replay calls also validate evidence before terminal replay.
Provider transfer identifiers are required when the payout has one.
Contradictory terminal outcomes are rejected.

## Payout submission
Submission claim is enclosed in `DB::transaction()` and uses payout lock plus conditional `submission_status`.
The provider call is outside unnecessary database locks.
The local stable transfer reference remains unchanged for recovery.

## Refund authorization
New persisted `refund_authorizations` and transaction relationship fields support approved events.
The compensating refund transaction records `original_transaction_id` and `refund_authorization_id`.
Cumulative refunds use exact original links and retain historical description matching only as a compatibility fallback.

## Idempotency
Malformed refund and payout stored responses return `IDEMPOTENCY_CORRUPT_STATE` rather than fabricated success.
Database uniqueness races are resolved as replay or conflict.

## Concurrency
FIN-03, FIN-07, FIN-08, FIN-09, FIN-11, FIN-12 and provider submission claims passed on restricted MariaDB.
