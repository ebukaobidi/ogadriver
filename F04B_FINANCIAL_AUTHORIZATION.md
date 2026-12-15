# F04-B Financial Authorization

## Baseline and checkpoint
- Branch: `feature/awesome-thing`
- Baseline HEAD: `6df7faa133930634f32a8343184dc66557e16162`
- Local checkpoint tag: `checkpoint/grok-build-baseline-6df7faa`
- F04-B focused commit: `056d953`

## Payout reconciliation
Payout reconciliation now rejects requests that do not supply:
- stable provider reference
- expected amount
- expected NGN currency

Forged provider references and contradictory terminal outcomes are rejected.
Repeated identical terminal evidence is replayed without changing balances.

## Provider submission
Provider submission is claimed atomically in a database transaction.
The claim changes the payout to `submission_pending`; only the subsequent process can submit.
The provider call occurs outside the database lock.
The stable transfer reference is retained.
Submission timestamps distinguish reservation, claim, attempt and provider acknowledgement.
Uncertain outcomes remain `reconciliation_required`.

## Refunds
Refund calls require an approved refund event:
- approved event type
- event reference
- approved policy

Refund events are bound to compensating transactions and reused events are rejected.
Ordinary credits, pending payouts and uncertain payouts remain unauthorized.

## Callback and DVA authorization
Signed Paystack callbacks retain mandatory HMAC verification and amount/currency checks.
DVA deposits require an authoritative dedicated account number and reject unmapped ownership.
