# F04-C Consolidated Mobile API Contract

All routes require Sanctum authentication unless listed otherwise.

## Authentication and preference
- `POST /api/register`
- `POST /api/login`
- `PUT /api/drivers/{id}/service-preference`

## Eligibility and commercial quotes
- `GET /api/drivers/eligibility`
- `POST /api/commercial/quotes`

Quote requests use exact server-identified activity and target. Quote responses use Kobo and include expiry and policy version.

## Professional work
- `POST /api/jobs/{job}/apply`
- `POST /api/bookings/{booking}/accept`

Both require active quotes and idempotency keys for chargeable operations.

## Ride subscriptions
- `GET /api/subscription/plans`
- `POST /api/subscription/subscribe`
- `GET /api/subscription/status`

Currency is NGN. Approved seed prices are Daily 300, Weekly 1,750, Monthly 6,000 and Quarterly 13,500 NGN.

## Wallet and payout
- `GET /api/wallet`
- `POST /api/wallet/deposit`
- `GET /api/payments/verify`
- `POST /api/drivers/payout/resolve`
- `POST /api/drivers/payout/save-bank`
- `POST /api/drivers/payout/request`
- `GET /api/drivers/payout/history`
- `POST /api/wallet/payout`
- `POST /api/wallet/withdraw`

Payout initiation requires a verified `payout_destination_id` and `Idempotency-Key`.
`200` generally means replay or confirmed read/status; `202` means reservation or provider reconciliation pending; `422` means validation/rejected financial state.
Provider callbacks are server-to-server and require signature verification.
