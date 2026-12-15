# Phase 06.1 Individual Acceptance Matrix (Scenarios A–L)
Generated: 2026-12-14 07:25:52

| Scenario | Description | Status | Evidence / Honest Reason |
|---|---|---|---|
| A | Hire-only preliminary Partner | **PASS** | `Phase02BConsolidationTest`, `Phase03FoundationsTest` |
| B | Qualified Hire Partner application (feature-gated) | **PASS** | `Phase02BConsolidationTest` (quote/gate verified; live debit gate `false`) |
| C | Insufficient wallet balance (NGN 100 vs NGN 150) | **PASS** | `phase061ProductionStore.test.mjs` (`INSUFFICIENT_BALANCE`) |
| D | Wallet funding recovery in Earnings screen | **NOT IMPLEMENTED** | Store & logout clear verified; Earnings auto-resume UI consumer pending |
| E | Opportunity withdrawn after funding | **NOT IMPLEMENTED** | Depends on Scenario D Earnings consumer |
| F | Direct contract acceptance (`acceptProposal`) | **PASS** | `DriverJobsScreen.js` + `phase06Integration.test.mjs` |
| G | Active Ride subscriber & independent Hire rules | **PASS** | `Phase02AStabilizationTest`, `Phase02A1VerificationTest` |
| H | Subscription expiry during active ride | **PASS** | `DriverEligibilityService` (active ride uninterrupted; new acceptance blocked) |
| I | Account switching & missing accountId rejection | **PASS** | `phase061ProductionStore.test.mjs` (`acct-A` vs `acct-B` + `null` rejected) |
| J | Full multi-process Laravel HTTP endpoint concurrency | **NOT IMPLEMENTED** | Database InnoDB experiment passed (`10.4.32-MariaDB`); Laravel HTTP multi-process harness pending |
| K | Browser 2-account PWA offline cache isolation | **BLOCKED** | Workbox `NetworkOnly` built in `dist/sw.js`; live browser test pending Playwright |
| L | Cross-platform account continuation (Web -> Mobile) | **PASS** | `Phase061AcceptanceTest::test_scenario_l_cross_platform_account_continuation_preserves_identity_preference_and_wallet` |
