# Hire Points and Loyalty Architecture (Phase 02B)
Generated: 2026-12-13 17:43:15

## Unified Rewards Governance
- Existing `HirePointTransaction` and `LoyaltyPoint` / `LoyaltyTransaction` ledgers are preserved without modifying historical balances.
- `LoyaltyService` enforces non-negative balance checks and atomic ledger entries (verified by `Phase02AStabilizationTest::test_loyalty_service_prevents_overspending_and_tracks_ledger`).
- Loyalty rewards can never bypass mandatory safety, licence, identity, or guarantor verification.
