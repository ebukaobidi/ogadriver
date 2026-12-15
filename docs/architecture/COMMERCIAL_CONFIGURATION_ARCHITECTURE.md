# Authoritative Commercial Configuration Architecture (Phase 02B)
Generated: 2026-12-13 17:43:15

## Single Source of Truth
- **File:** `config/commercial.php`.
- **Approved Reference Amounts (Integer Kobo):**
  - Registration / Opportunity Discovery / Cross-Service Activation: `0` (Free).
  - Minimum Partner Wallet Deposit: `500000` (NGN 5,000).
  - Open Professional Job Application: `15000` (NGN 150).
  - Direct Professional Contract Acceptance: `100000` (NGN 1,000).
  - Daily Ride Access: `30000` (NGN 300).
  - Monthly Ride Access: `600000` (NGN 6,000 — existing seeded discounted plan).
- **Feature Gates (All `false` by default in production):**
  - `hire_application_fee_enabled`, `direct_contract_fee_enabled`, `min_wallet_deposit_enforcement_enabled`, `hire_points_transition_enabled`, `legacy_hire_subscription_retirement_enabled`, `loyalty_redemption_enabled`.
- **Dynamic Quotes:** Mobile apps fetch quotes from `GET /api/drivers/{id}/eligibility` without requiring an APK rebuild to update approved prices.
