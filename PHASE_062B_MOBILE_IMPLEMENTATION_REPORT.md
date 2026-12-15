# Phase 06.2B Mobile Implementation

## Changes
- Mobile API configuration now requires `EXPO_PUBLIC_API_URL`; no silent production fallback.
- Wallet top-up uses `POST /wallet/deposit` and discloses the NGN 5,000 initiated minimum.
- Driver job/direct actions use server-issued quotes and stable idempotency keys.
- Ride subscriptions use `/commercial/quotes` before wallet purchase.
- Subscription UI no longer offers a card bypass for the wallet-funded purchase.
- Earnings bank resolution uses the verified payout destination ID and masked account data.
- Payout requests use `payout_destination_id` and `Idempotency-Key`.
- Pending commercial actions include account scope, continuation ID and origin screen.
- Partner and Hirer navigation remain at four and three main tabs respectively.

## Runtime
- Expo web export succeeded with an explicit isolated API URL.
- Mobile acceptance source checks passed: 14 assertions.
- ADB found no attached device or emulator.
