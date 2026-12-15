# Legacy Hire Subscription Transition Plan (Phase 02B)
Generated: 2026-12-13 17:43:15

## Protection of Existing Subscribers
- Legacy `without_car` plans (Daily NGN 300, Weekly NGN 1,500, Monthly NGN 5,000, Quarterly NGN 12,000) are preserved intact in database history.
- Active subscribers retain all purchased benefits until natural expiry.
- Retirement is gated behind `config('commercial.gates.legacy_hire_subscription_retirement_enabled')` (default `false`) pending owner approval and driver communication.
