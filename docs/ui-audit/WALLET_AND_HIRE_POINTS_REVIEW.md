# Wallet & Hire Points Architecture Review (Phase 01B)

## 1. Existing Infrastructure Audited
- **Controller:** `app/Http/Controllers/Api/WalletController.php` (561 lines)
- **Models:** `Wallet`, `Transaction`, `Payment`, `HirePointTransaction`
- **Mobile UI:** `mobile/src/screens/driver/DriverWalletScreen.js` (1,134 lines)

### What Already Works (Reuse, Do Not Rebuild)
1. **₦5,000 Minimum Deposit Logic:** `WalletController::getMinimumCreditRequirement()` (lines 138–150) already enforces `min_amount: 5000.0` for `NGN` / `NG`. `DriverWalletScreen.js:L52` already defaults to `PRESET_TOPUP_AMOUNTS = [5000, 10000, 20000, 50000]`.
2. **Paystack Dedicated Virtual Account (DVA) & WebView Top-up:** `WalletController::virtualAccount()` lazily provisions a Wema Bank DVA via `PaystackTransferService`; fallback opens Paystack checkout.
3. **Atomic Debit Helper:** `WalletController::purchaseHirePoints()` wraps wallet debit in `DB::transaction()`.

---

## 2. Critical Gaps & Hire Points Reconciliation

1. **Conflicting Hire Points Pricing:** `WalletController::getHirePointsStatus()` (lines 541–556) currently defaults to `points_per_hire_application = 2` and `cost_per_hire_point = 150.0` (= **₦300** per job application), conflicting with the approved **₦150** open job application fee.
   - **Recommendation:** Treat **NGN Wallet Credit** (`wallets.available_balance`) as the single authoritative balance for ₦150 applications, ₦1,000 contract acceptances, and ₦300/₦6,000 ride passes. Either retire Hire Points into promotional credits or lock `1 Hire Point = ₦150` and `points_per_hire_application = 1` if Hire Points are retained for backward compatibility—never force drivers to manually convert Naira into points before applying.
2. **Accounting Ledger Separation:** Currently `wallets.balance` mixes deposits, trip earnings, and payouts in one column, and `WalletController::requestPayout()` (lines 420–447) decrements `balance` outside a `DB::transaction()` with `lockForUpdate()`.
   - **Recommendation:** Separate ledger buckets cleanly:
     - `available_credit` (deposited wallet funding — liability until spent on earned fees)
     - `withdrawable_earnings` (completed trip/contract earnings)
     - `escrow_balance` (held funds)
     - `promotional_credit` (non-withdrawable bonuses)
   - Recognize platform revenue **only** when a chargeable fee (₦150, ₦1,000, ₦300, ₦6,000) is earned—never when a ₦5,000 deposit arrives.
3. **Concurrency & Idempotency:** Enforce `DB::transaction()` + `Wallet::where('id', $id)->lockForUpdate()->first()` + `Idempotency-Key` header on all debit, payout, and webhook credit endpoints to prevent double deductions, race conditions, and negative balances.
4. **Central Configuration:** Move `min_wallet_deposit_ngn` (5000), `open_job_application_fee_ngn` (150), `direct_contract_acceptance_fee_ngn` (1000), and `daily_ride_access_fee_ngn` (300) into `ApiSetting` (backed by DB + cached config) so backend, mobile UI, and admin panel stay 100% synchronized.

---

## 3. Universal Partner Loyalty & Rewards Infrastructure Audit

### Existing Infrastructure Reused (Do Not Duplicate)
- **`LoyaltyPoint` & `LoyaltyTransaction`** (`app/Services/LoyaltyService.php`, `app/Http/Controllers/Api/LoyaltyController.php`): Already user-scoped (`user_id`), supporting `awardPoints()` and `redeemPoints()` for all partner categories.
- **Complementary Modules:** `ReferralController` (`referrals`), `DriverPerksController` (`driver_perks`, `perk_redemptions`), `WeeklySprintController` (`weekly_sprints`, `sprint_leaderboards`), and `HirePointTransaction`.

### Recommended Universal Rewards Model (Fairness-Preserving)
- **Qualifying Earn Pathways (Equal Access for Category A, B, and C):** Completed professional assignments, completed rides, high performance ratings, timely document compliance, approved training/simulator assessments, verified referrals, subscription loyalty, and sustained participation.
- **Redemption Benefits (Configurable & Owner-Approved):** Professional job application credits, direct contract acceptance discounts, ride subscription discounts, training/verification discounts, and authorized partner perks.
- **Strict Safeguards:**
  - Never auto-award Professional Hire fee exemptions solely for vehicle ownership or holding a Ride subscription.
  - Loyalty rewards can **never** bypass mandatory safety, identity, guarantor, or document verification requirements.
  - Wrap `LoyaltyService::awardPoints()` and `redeemPoints()` in `DB::transaction()` + `lockForUpdate()` for auditability and concurrency safety.

