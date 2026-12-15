# Partner Commercial Model & Analytics Specification (Phase 01B)

## 1. Approved Commercial Reference Table

| Commercial Item | Approved Amount | Trigger / Applicability | Existing Backend State |
| :--- | :--- | :--- | :--- |
| **Account Registration** | **Free (₦0)** | All partner categories | Implemented (`RegisterController`) |
| **Minimum Wallet Deposit** | **₦5,000** | Only when driver initiates wallet funding (sufficient existing balance is never forced to top up) | Implemented in `WalletController::getMinimumCreditRequirement()` |
| **Open Professional Job Application** | **₦150** | Per eligible application after explicit confirmation | Currently uses Hire Points (`2 pts × ₦150 = ₦300`); needs alignment to ₦150 |
| **Direct Professional Contract Acceptance** | **₦1,000** | Per eligible direct contract acceptance after explicit confirmation | Not yet wired as ₦1,000 wallet fee |
| **Daily Ride Access** | **₦300** | Per daily ride access period (unlimited rides during active period) | Seeded in `SubscriptionPlanSeeder` (`1-Day Shift Pass`, ₦300) |
| **Monthly Ride Access** | **₦6,000** *(existing approved)* | 30-day ride access (saves 33% vs 30 × ₦300 = ₦9,000) | Seeded in `SubscriptionPlanSeeder` (`30-Day Executive Fleet Pass`, ₦6,000) |

---

## 2. Activity-Based Commercial Decision Table

| Partner Category | Action Attempted | Required Entitlement / Fee | Charge Applied? |
| :--- | :--- | :--- | :--- |
| Any | Register / Browse Jobs / Review Direct Offer | None | **₦0** |
| Category A or C | Apply for Open Professional Job | Qualified + ₦150 wallet credit | **₦150** on confirmation |
| Category A or C | Accept Direct Professional Contract | Qualified + ₦1,000 wallet credit | **₦1,000** on confirmation |
| Category B or C | Go Online / Accept Ride (no active pass) | Qualified + Vehicle + Ride Pass | **₦300** (Daily) or **₦6,000** (Monthly) |
| Category B or C | Accept 2nd..Nth Ride (active pass) | Active Daily or Monthly Pass | **₦0** |
| Category A (No Vehicle) | Apply for Open Job | **No Ride Pass required** | **₦150** only |

---

## 3. Commercial Intelligence & Operational Analytics KPIs (Section 29)
Separate **Wallet Deposits (Customer Liability)** from **Earned Platform Revenue** in `AdminFinancialController` & `RevenueOverviewWidget`:
- **Funnel:** Total Registered -> Preliminary Admitted -> Category A/B/C split -> Fully Qualified -> Verification Completion Rate -> Outstanding Guarantor Rate -> Onboarding Abandonment by Step.
- **Wallet & Liability:** Total Wallet Deposits, Outstanding Wallet Liabilities (unspent user credit), Wallet Funding Conversion Rate, Refunds & Reversals.
- **Earned Revenue:** Open Job Application Revenue (₦150 × count), Direct Contract Acceptance Revenue (₦1,000 × count), Daily Ride Pass Revenue (₦300 × count), Monthly Ride Pass Revenue (₦6,000 × count), Daily-to-Monthly Conversion Rate.
- **Outcomes:** Successful Placements, Completed Rides, Driver Earnings, 30/90-day Retention, Regional Distribution, Infrastructure Cost per Active Partner.
