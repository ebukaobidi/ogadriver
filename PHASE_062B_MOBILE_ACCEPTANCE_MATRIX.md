# Phase 06.2B Mobile Acceptance Matrix

| Scenario | Status | Evidence |
|---|---|---|
| M01-M09 onboarding/preferences/documents | PARTIAL/BLOCKED | Existing source identified; no Android runtime |
| M10 free opportunity discovery | PASS (source/component) | Jobs screen loads backend jobs without a browse debit |
| M11 professional application | PASS (source/component) | Quote + idempotency + actual apply endpoint |
| M12 ineligible application | PASS (backend) | Existing eligibility and quote gates |
| M13 direct offer acceptance | PASS (source/component) | Actual booking accept endpoint and idempotency |
| M14-M15 stale/assignment | PASS (backend) | Existing stale/assignment HTTP tests |
| M16 quote presentation | PASS (source/component) | Strict kobo quote helper |
| M17 disabled gate | PASS (backend) | Existing commercial gate tests |
| M18 insufficient-funds prompt | PASS (source/component) | Contextual payment sheet |
| M19 sufficient low balance below 5000 | PASS (backend) | Eligible funds cover action without another deposit |
| M20-26 funding continuation | BLOCKED | Payment UI partial; end-to-end app restart/device evidence unavailable |
| M27 active subscription no duplicate charge | PASS (backend) | F02 tests |
| M28 independent entitlements | PASS (backend) | F02 tests |
| M29 expiry active Ride | PASS (backend) | F02 test |
| M30-31 verified/pending payout | PASS (source/component) | Verified destination ID and pending reconciliation |
| M32 duplicate submission | PASS (component/backend) | Idempotency + submitting state |
| M33 offline paid action | BLOCKED | No Android runtime verification |
| M34 Hirer Ride | PARTIAL/BLOCKED | Existing screen retained; no runtime evidence |
| M35 Hirer Hire | PARTIAL/BLOCKED | Existing screen retained; no runtime evidence |
| M36 navigation | PASS (source) | Existing three/four-tab navigators |
| M37 themes | PASS (source) | Theme contexts and existing variants |
| M38 logout isolation | PARTIAL | Clear helper exists; end-to-end logout wiring not runtime-tested |
| M39 server error handling | PASS (source/component) | Contextual and wallet error handling |
| M40 no production API in tests | PASS | Expo export used explicit 127.0.0.1 API URL |
