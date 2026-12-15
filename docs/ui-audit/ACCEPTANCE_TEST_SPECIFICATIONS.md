# Acceptance Test Specifications — 50 Scenarios (Phase 01B)

**Test Data Policy:** All tests MUST execute against isolated SQLite `:memory:` or dedicated local staging test databases using synthetic test accounts (`@example.test`) and mocked Paystack/SMS gateways. Never run against production.

---

## A. Registration & Onboarding (Scenarios 1–9)
1. **Free Registration:** Driver completes `DriverRegisterScreen` -> account created, **no** payment/deposit prompt shown.
2. **Deferred Guarantor:** Driver registers without guarantor details -> succeeds without blocking registration.
3. **Deferred Supplementary Docs:** Driver submits valid FRSC licence without police clearance/NIN -> enters `preliminary_admitted` state.
4. **Licence Gate:** Driver without valid FRSC licence cannot obtain preliminary professional admission (`can_access_dashboard` limited to onboarding).
5. **Category A Pathway:** Driver selects `no_car` -> classified as `professional_hire`; no vehicle docs requested.
6. **Category B Pathway:** Driver selects `with_car` + ride preference -> classified as `ride`; vehicle docs requested.
7. **Category C Pathway:** Driver selects `with_car` + both ride and hire preferences -> classified as `dual_service`.
8. **Interrupted Onboarding Resume:** Force-closing app on Step 2 restores entered licence/vehicle fields on reopen.
9. **Single Rejected Document Correction:** Admin rejects `vehicle_registration` -> driver resubmits only `vehicle_registration` without restarting onboarding.

## B. Professional Hire Commercial Model (Scenarios 10–23)
10. **Free Job Exploration:** Qualified driver browses open jobs and views full details -> ₦0 charged.
11. **Insufficient Balance (₦150):** Qualified driver with ₦0 balance taps Apply -> backend returns `422 insufficient_balance`, no application created.
12. **Contextual Funding Prompt:** Mobile UI displays *"You need ₦150 to apply for this job"* with current balance, ₦150 fee, ₦5,000 minimum deposit, `Fund Wallet`, and `Not Now`.
13. **Minimum Deposit Enforced:** Wallet funding UI & `POST /api/wallet/topup` reject `< ₦5,000` and accept `>= ₦5,000`.
14. **Action Recovery (Job):** After server-confirmed ₦5,000 funding, app returns driver to the exact job screen with refreshed balance.
15. **Sufficient Balance Apply (₦150):** Driver with ₦200 confirms Apply -> ₦150 deducted (balance becomes ₦50), application created, transaction reference returned.
16. **Duplicate Application Idempotency:** Submitting two concurrent Apply requests for the same `job_id` creates 1 application and deducts ₦150 once.
17. **Incomplete Verification Block (Job):** Preliminary driver without verified guarantor taps Apply -> blocked with verification guidance, **₦0 deducted**.
18. **Free Direct Contract Review:** Driver opens, reads, and/or declines a direct contract offer -> **₦0 charged**.
19. **Insufficient Balance (₦1,000):** Qualified driver with ₦500 taps Accept Contract -> contextual prompt (*"You need ₦1,000 to accept this contract"*), **₦0 deducted**.
20. **Action Recovery (Contract):** After server-confirmed ₦5,000 funding, app returns driver to the exact direct contract offer.
21. **Sufficient Balance Accept (₦1,000):** Qualified driver with ₦1,200 confirms Accept -> ₦1,000 deducted (balance becomes ₦200), contract status -> `accepted`, transaction reference returned.
22. **Incomplete Verification Block (Contract):** Unverified/missing-guarantor driver taps Accept -> blocked, **₦0 deducted**.
23. **Expired/Withdrawn Opportunity:** Attempting to apply/accept an expired or withdrawn job/contract returns `409/410` and deducts **₦0**.

## C. Ride Subscription Model (Scenarios 24–36)
24. **No Compulsory Signup Subscription:** Ride Partner registers and opens dashboard without forced subscription checkout.
25. **Unentitled Ride Attempt:** Qualified Ride Partner with no active pass attempts to go online / accept a ride -> blocked with `RIDE_SUBSCRIPTION_REQUIRED`.
26. **Subscription Options Prompt:** UI presents Daily (`₦300`) and Monthly (`₦6,000`, Save 33%) options + wallet balance + `Not Now`.
27. **Daily Access Activation (₦300):** Driver with ₦400 confirms Daily Access -> ₦300 deducted (balance ₦100), 24h rolling pass activated.
28. **Unlimited Rides Within Daily Period:** Accepting 5 ordinary rides during the active 24h daily pass results in **₦0 additional deductions**.
29. **Active Monthly Pass Ride Acceptance:** Driver with active ₦6,000 monthly pass accepts rides freely.
30. **No Daily Charge During Monthly Pass:** Active monthly pass prevents any ₦300 daily deduction.
31. **Insufficient Balance for Ride Pass:** Driver with ₦100 selecting ₦300 Daily triggers contextual ₦5,000 min wallet funding prompt.
32. **Expired Pass Blocks New Rides:** After server `ends_at` passes, attempting to accept a new ride is blocked until renewed.
33. **Active Ride Non-Interruption:** Pass expiring mid-trip does **not** terminate the active ride, tracking, or SOS; next ride is blocked after completion.
34. **Category A Exempt from Ride Pass:** Professional Hire-only partner applies for open job with no ride pass -> succeeds for ₦150.
35. **Category C Activity-Based Charging:** Dual-Service partner pays ₦150 for job app, ₦1,000 for direct contract, and ₦300/₦6,000 for ride access independently.
36. **No Hire Fees on Ordinary Rides:** Accepting an ordinary ride never triggers ₦150 or ₦1,000 charges.

## D. Financial Integrity (Scenarios 37–50)
37. **Below-Minimum Top-Up Rejected:** `POST /api/wallet/topup` with `amount: 4999` returns `422`.
38. **Existing Balance Usable Without Re-Deposit:** Driver with ₦200 (app), ₦1,200 (contract), or ₦400 (daily pass) completes transaction without being forced to deposit ₦5,000.
39. **Failed Payment = Zero Credit:** Failed/abandoned Paystack transaction leaves wallet balance unchanged.
40. **Duplicate Webhook Idempotency:** Replaying the same Paystack `charge.success` webhook credits wallet **once**.
41. **Rollback on Failed Application:** Simulated DB exception during `JobApplication::create` rolls back ₦150 debit.
42. **Rollback on Failed Contract Accept:** Simulated failure during contract state update rolls back ₦1,000 debit.
43. **Rollback on Failed Subscription:** Simulated failure during `Subscription::create` rolls back ₦300/₦6,000 debit.
44. **Deposit vs Revenue Accounting:** ₦5,000 deposit increases `wallet_liabilities`, **not** `earned_platform_revenue`; ₦150/₦1,000/₦300/₦6,000 fees increase `earned_platform_revenue`.
45. **Hire Points & Wallet Consistency:** Wallet balance and Hire Points ledger remain consistent with zero silent drift.
46. **Suspended Driver Bypass Prevention:** Suspended/blacklisted driver funding wallet still receives `403` on all paid work actions.
47. **Interrupted Funding Context Preserved:** Backing out of Paystack WebView preserves `pendingAction` and shows payment-cancelled state.
48. **Withdrawn Opportunity During Funding:** Opportunity closed while driver funds ₦5,000 -> ₦5,000 stays in wallet, **₦0** fee deducted.
49. **No Auto-Deduction After Funding:** Completing a ₦5,000 top-up never auto-deducts ₦150/₦1,000/₦300 without explicit user confirmation.
50. **Cross-Surface Price Consistency:** Backend `ApiSetting`, mobile UI prompts, and admin settings display identical commercial amounts (`₦5,000`, `₦150`, `₦1,000`, `₦300`, `₦6,000`).

## E. Cross-Service Commercial Fairness & Entitlement Policy (Scenarios 51–62)
51. **Ride Pass Does Not Waive ₦150 Hire Application Fee:** Active daily/monthly Ride Partner applying for an open professional job is still charged ₦150 after confirmation.
52. **Ride Pass Does Not Waive ₦1,000 Direct Contract Fee:** Active Ride Partner accepting a direct professional contract is still charged ₦1,000 after confirmation.
53. **Ride Pass Does Not Bypass Hire Verification:** Active Ride Partner missing guarantor or Hire-mandatory docs is blocked from applying/accepting Hire work with ₦0 charged.
54. **Verification Record Reuse:** Ride Partner enabling Hire (or Hire Partner adding a vehicle for Ride) reuses valid existing FRSC licence, ID, and profile without duplicate uploads or verification fees.
55. **Single-Account Ride -> Hire Activation:** Existing Ride Partner enables Professional Hire participation on the same account without creating a second account.
56. **Single-Account Hire -> Ride Activation:** Existing Hire Partner who obtains an eligible vehicle enables Ride participation on the same account.
57. **Zero Cross-Service Activation Fee:** Enabling a second service category generates **₦0** registration/activation charge.
58. **Unified Wallet Architecture:** Both Professional Hire and Ride transactions debit/credit the driver's single existing wallet cleanly.
59. **Fair Universal Loyalty Pathways:** Category A (no-vehicle) and Category B/C partners can both earn and redeem loyalty rewards via legitimate platform participation.
60. **Rewards Cannot Bypass Safety/Verification:** Holding redeemable loyalty points/credits never allows an unverified or missing-guarantor driver to bypass mandatory verification.
61. **Activity-Based Commercial Charging:** Every charge is strictly determined by the activity performed (₦150 open job, ₦1,000 direct contract, ₦300 daily / ₦6,000 monthly ride access).
62. **Ride Subscription Integrity:** Applying for or accepting Professional Hire work leaves an active Ride subscription's validity and remaining duration completely unaffected.

