# Dual-Service Partner Model — Category C (Phase 01B)

## 1. Core Architecture
A Category C partner participates in **both** Professional Hire and Ride services using **one account**, **one Partner app (`Home`, `Jobs`, `Earnings`, `Profile`)**, and **one unified wallet**.

## 2. Strict Activity-Based Commercial Rules
| Activity | Fee / Entitlement | Cross-Subsidization Allowed? |
| :--- | :--- | :--- |
| Open Professional Job Application | **₦150** | Active Ride Pass does **NOT** waive ₦150. |
| Direct Professional Contract Acceptance | **₦1,000** | Active Ride Pass does **NOT** waive ₦1,000. |
| Daily Ride Access Activation | **₦300** (24h) | Paying ₦150 or ₦1,000 does **NOT** activate Ride Access. |
| Monthly Ride Access Activation | **₦6,000** (30d) | Paying ₦150 or ₦1,000 does **NOT** activate Ride Access. |
| Ordinary Ride Acceptance (with active pass) | **₦0** | Never triggers ₦150 or ₦1,000 hire fees. |

## 3. Independent Qualification Resilience
- If a Dual-Service partner's **vehicle insurance or vehicle licence expires**, `DriverEligibilityService` sets `can_accept_ride = false` while keeping `can_apply_professional_hire = true` (provided personal FRSC licence, ID, and guarantor remain valid).
- Conversely, if guarantor renewal is pending, professional hire applications pause while ride eligibility follows the ride-specific policy.
- **UI Presentation:** Display a compact 2-pill status header on `Home` (`Ride: Active/Needs Pass` | `Hire: Qualified/Action Needed`) with zero extra bottom tabs.

---

## 4. Mandatory Cross-Service Commercial Fairness & Record Reuse Policy

**Governing Principle:** *One account. One wallet. Multiple services. Independent commercial entitlements.*

- **Zero Unfair Vehicle Advantage:** Vehicle ownership or an active daily/monthly Ride subscription must **never** waive the ₦150 open job application fee, waive the ₦1,000 direct contract acceptance fee, grant Professional Hire qualification, or override guarantor/document/assessment requirements.
- **Free Cross-Service Activation:** Existing Ride Partners can enable Professional Hire, and existing Hire Partners who obtain an eligible vehicle can enable Ride services, **on the same account with ₦0 activation fee**.
- **Verification Record Reuse:** Reuse existing valid identity verification, FRSC driver's licence, profile, guarantor verification, assessments, documents, wallet balance, and transaction history—requesting **only** the delta requirements for the newly added service.
- **Contextual Cross-Service Flow (Ride Partner -> Hire Opportunity):**
  1. Check Hire eligibility (`DriverEligibilityService`).
  2. Reuse valid existing verification records.
  3. Surface only outstanding Hire requirements (e.g., guarantor) and guide directly to completion.
  4. Verify wallet balance (`>= ₦150` for open job / `>= ₦1,000` for direct contract); prompt contextual ₦5,000 min wallet funding if needed.
  5. Deduct fee only after eligibility succeeds and driver explicitly confirms. Existing Ride subscriptions remain completely unaffected.

---

## 5. Future Subscription Expansion Evaluation (Do Not Implement or Price in Phase 01B)
Evaluated for future owner approval (no prices invented or activated in Phase 01B):
- **Hire Pro Subscription** & **Professional Job Application Credit Bundles** (equitable volume discounts for active Category A & C hire seekers).
- **Combined Ride + Hire Membership** (must preserve parity so Category A drivers without vehicles receive comparable value pathways).
- **Corporate-Sponsored Partner Subscriptions** & **Universal Partner Membership Benefits**.

