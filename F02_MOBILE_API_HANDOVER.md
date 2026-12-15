# F02 Mobile API Handover

## Plan listing
- `GET /api/subscription/plans`
- `GET /api/subscriptions/plans`
- No wallet purchase is made while browsing.

## Authoritative quote
- `POST /api/commercial/quotes`
- Request:

```json
{
  "activity": "ride_subscription_purchase",
  "plan_id": 123
}
```

The server ignores client supplied prices and persists authoritative fee, plan, wallet, eligibility and expiry terms.

## Purchase
- `POST /api/subscription/subscribe`
- `POST /api/subscriptions/subscribe`
- Header: `Idempotency-Key`
- Request:

```json
{
  "plan_id": 123,
  "quote_id": "QT..."
}
```

## Status
- `GET /api/subscription/status`
- `GET /api/subscriptions/status`

## Client state mapping
- `entitlement_status: active`, or `ride_entitlement_active: true`: active subscription
- `entitlement_status: none` / expired status: no active subscription
- `error_code: INSUFFICIENT_WALLET_BALANCE`: insufficient eligible funds
- `entitlement_status: rejected_purchase`: rejected
- `entitlement_status: already_active`: active entitlement prevents an additional charge
- `idempotent_replay: true`: identical replay
- `RIDE_ELIGIBILITY_REQUIRED`: Ride qualification or active entitlement missing
- `QUOTE_EXPIRED` / `QUOTE_ALREADY_CONSUMED`: renew the quote

## Wallet funding
The minimum proposed partner top-up is NGN 5,000. It is not a registration fee or permanent balance floor. Funding does not automatically create a subscription.
