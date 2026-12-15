# Phase 06.2B API Integration Contract

## Commercial quote
- `POST /api/commercial/quotes`
- Request: `activity`, `opportunity_id` or `plan_id`
- Response fields: `quote_id`, `account_id`, `activity`, `opportunity_id`/`plan_id`, `currency`, `nominal_fee_kobo`, `effective_charge_kobo`, `wallet_balance_kobo`, `min_deposit_kobo`, `eligible`, `fee_enabled`, `already_active`, `policy_version`, `issued_at`, `expires_at`

## Professional application
- `POST /api/jobs/{job}/apply`
- Request includes `quote_id`, `idempotency_key` or `Idempotency-Key`.

## Direct contract
- `POST /api/bookings/{booking}/accept`
- Request includes `quote_id`, `idempotency_key` or `Idempotency-Key`.

## Subscription
- `GET /api/subscription/plans`
- `POST /api/commercial/quotes`
- `POST /api/subscription/subscribe`
- `GET /api/subscription/status`
- Purchase requires quote ID and idempotency key.

## Wallet
- `GET /api/wallet`
- `POST /api/wallet/deposit`
- `POST /api/payments/verify`
- `GET /api/wallet/virtual-account`

## Payout
- `POST /api/drivers/payout/resolve`
- `POST /api/drivers/payout/request`
- `GET /api/drivers/payout/history`

Payout request requires `payout_destination_id` and idempotency key.
