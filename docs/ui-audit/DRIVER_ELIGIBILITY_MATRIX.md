# Driver Eligibility Matrix & Centralized Engine Architecture (Phase 01B)

## 1. Centralized Backend Service: `App\Services\DriverEligibilityService`
Currently, eligibility checks are scattered across `DriverController`, `JobController`, `BookingController`, `DriverQualificationService`, and mobile UI conditionals. Phase 02 should introduce a single authoritative `DriverEligibilityService` returning structured, machine-readable and human-readable results:

```json
{
  "partner_stage": "preliminary_admitted",
  "category": "professional_hire",
  "capabilities": {
    "can_register": true,
    "can_access_dashboard": true,
    "can_explore_opportunities": true,
    "can_apply_professional_hire": false,
    "can_accept_direct_contract": false,
    "can_activate_ride_access": false,
    "can_accept_ride": false,
    "can_commence_assignment": false
  },
  "blocking_reasons": [
    {
      "code": "GUARANTOR_REQUIRED",
      "message": "Complete guarantor verification before applying for paid professional driving jobs.",
      "action_screen": "DriverDocuments",
      "action_label": "Complete Verification"
    }
  ]
}
```

---

## 2. Eligibility State Diagram

```mermaid
stateDiagram-v2
    [*] --> RegisteredApplicant: Free Account Created
    RegisteredApplicant --> PreliminaryAdmitted: Valid FRSC Licence Submitted
    PreliminaryAdmitted --> VerificationIncomplete: Deferred Guarantor / Docs
    VerificationIncomplete --> UnderReview: All Mandatory Docs Submitted
    UnderReview --> QualifiedProfessionalHire: Pro Docs + Guarantor Approved
    UnderReview --> QualifiedRidePartner: Pro Docs + Vehicle Docs Approved
    UnderReview --> DualQualifiedPartner: Pro + Guarantor + Vehicle Approved
    QualifiedProfessionalHire --> ActiveWorkingPartner: Paid App / Contract Accepted
    QualifiedRidePartner --> ActiveWorkingPartner: Active Daily/Monthly Ride Pass
    DualQualifiedPartner --> ActiveWorkingPartner: Activity-Specific Requirement Met
    ActiveWorkingPartner --> RestrictedOrSuspended: Expired Doc / Admin Suspend / Blacklist
    RestrictedOrSuspended --> UnderReview: Remediation / Resubmission
```

---

## 3. Capability Matrix by Partner State

| Partner State | Dashboard & Explore | Review Direct Offers | Voluntary Wallet Fund | Apply Open Job (₦150) | Accept Direct Contract (₦1,000) | Activate Ride Pass (₦300/Mo) | Accept Ordinary Ride |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| 1. Registered Applicant | Limited (Onboarding) | No | No | No | No | No | No |
| 2. Preliminary Admitted | **Yes** | **Yes** | **Yes** | No | No | No | No |
| 3. Verification-Incomplete | **Yes** | **Yes** | **Yes** | No | No | No | No |
| 4. Partner Under Review | **Yes** | **Yes** | **Yes** | No | No | No | No |
| 5. Qualified Professional Hire | **Yes** | **Yes** | **Yes** | **Yes** | **Yes** | No (no vehicle) | No |
| 6. Qualified Ride Partner | **Yes** | **Yes** | **Yes** | Only if guarantor verified | Only if guarantor verified | **Yes** | **Yes** (with active pass) |
| 7. Dual-Qualified Partner | **Yes** | **Yes** | **Yes** | **Yes** | **Yes** | **Yes** | **Yes** (with active pass) |
| 8. Active Working Partner | **Yes** | **Yes** | **Yes** | **Yes** | **Yes** | **Yes** | **Yes** |
| 9. Restricted / Suspended | View-only | View-only | **No** (or blocked from paid actions) | **No** | **No** | **No** | **No** |

**Authoritative Enforcement:** Frontend UI gates are advisory only. Every chargeable API endpoint (`POST /api/jobs/{job}/apply`, `POST /api/bookings/{booking}/accept`, `POST /api/subscription/subscribe`, `POST /api/drivers/{driver}/toggle-online`) must invoke `DriverEligibilityService` server-side before deducting any funds.
