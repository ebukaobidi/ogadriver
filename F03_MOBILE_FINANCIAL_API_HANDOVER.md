# F03 Mobile Financial API Handover

## Wallet balance
- `GET /api/wallet`
- `GET /api/wallet/status` where routed
- Response includes total `balance`, `available_balance`, currency and transactions.

## Funding initialization
- `POST /api/wallet/deposit`
- Request:

```json
{
  "amount": 5000,
  "currency": "NGN"
}
```

The server initializes a provider checkout and returns `authorization_url`, `reference`, amount and pending status. A client success message is not settlement evidence.

## Funding verification
- `GET /api/payments/callback?reference=...`
- `POST /api/payments/verify`
- Request:

```json
{
  "reference": "og_..."
}
```

## Payout initiation
- `POST /api/drivers/payout/request`
- `POST /api/wallet/payout`
- `POST /api/wallet/withdraw`
- Header: `Idempotency-Key`
- Request:

```json
{
  "amount": 4000,
  "bank_code": "058",
  "bank_name": "GTBank",
  "account_number": "1234567890",
  "account_name": "Account Holder"
}
```

Successful initiation returns HTTP 202 with `payout_status: pending_reconciliation`, `transaction_reference`, reserved balance and total balance.

## Payout status
- `GET /api/drivers/payout/history`
- `GET /api/wallet/payout/history` where routed

Mobile clients should distinguish:
- `pending_reconciliation`: reserved and waiting for authoritative provider outcome.
- `completed`: final confirmed settlement.
- `failed`: confirmed provider failure; reservation released exactly once.
- `insufficient_funds`: available funds insufficient.
- `insufficient_withdrawable_funds`: available or restricted classification prevents withdrawal.

Do not resubmit a payout while the same stable provider reference remains pending. Reuse the original idempotency key for replay.
