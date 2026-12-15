# F03 Payment and Payout Lifecycle

## Payment funding
1. A payment is initialized for a known authenticated account.
2. Paystack callback or verification supplies the provider reference.
3. Settlement status, amount and currency are checked.
4. The payment and wallet are locked inside the database transaction.
5. The wallet receives exactly one deposit transaction.
6. Repeated callbacks reuse the existing deposit reference and produce no duplicate credit.

## Paystack webhook
The webhook requires a valid `x-paystack-signature` HMAC-SHA512 over the raw request body when the Paystack secret is configured.

The webhook rejects:
- Invalid or missing signatures.
- Unsupported currencies.
- Unknown references.
- Incorrect settled amounts.
- Pending or unsuccessful provider payments.

Dedicated Virtual Account deposits are mapped first by authoritative DVA account number and then by the provider customer email.

## Payout states
- `pending` / `pending_reconciliation`: reservation awaiting provider outcome.
- `processing`: provider submission in progress.
- `successful` / `completed`: authoritative settlement confirmed.
- `failed`: confirmed provider failure and one-time reservation reversal.
- Unknown outcomes remain pending and require reconciliation.

## Payout initiation
Actual endpoint aliases:
- `POST /api/drivers/payout/request`
- `POST /api/wallet/payout`
- `POST /api/wallet/withdraw`

The endpoints require an idempotency key and reserve funds through the production commercial transaction service. They do not call the external transfer provider while holding a database lock.

## Payout reconciliation
`reconcilePayout()` accepts an internal/authorized reconciliation call and validates:
- Payout transaction category and debit type.
- Stable provider reference.
- Expected payout amount.
- Expected NGN currency.
- Current permitted state.

Arbitrary public settlement outcomes are not exposed as unrestricted APIs.
