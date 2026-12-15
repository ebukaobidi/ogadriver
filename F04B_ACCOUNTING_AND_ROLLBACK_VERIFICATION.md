# F04-B Accounting and Rollback Verification

## Accounting semantics
- Total balance: total wallet value.
- Available balance: funds immediately available before restricted/reserved classification.
- Reserved balance: payout reservations pending settlement.
- Restricted balance: explicitly non-withdrawable funds.
- Withdrawable: available minus restricted funds.

Payout reservation preserves exact kobo values and creates one pending debit plus one connected payout record.
Confirmed settlement removes the reserved amount once and does not deduct funds again.
Confirmed failure restores total and available balances once and removes the reservation once.
Unknown timeout outcomes remain reserved.

## Rollback
F04-B verifies post-mutation payout rollback, including:
- wallet balance
- available balance
- payout record
- financial transaction
- idempotency record

No failure-injection control is exposed through production routes.

## Provider lifecycle
The provider submission claim is durable.
Provider acknowledgement, timeout and confirmed outcomes are tracked separately.
No unresolved payout generates a second provider transfer reference.
