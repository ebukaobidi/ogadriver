# Progressive Verification & Preliminary Partner Admission Model (Phase 01B)

## 1. Core Policy
- **Registration:** Free, no guarantor or wallet deposit required.
- **Preliminary Partner Admission:** Granted once the driver provides a **valid FRSC Driver's Licence** (and completes basic profile). Allows dashboard access, job exploration, direct offer review, profile management, and voluntary wallet funding—**never** represented as "Verified".
- **Mandatory Full Verification:** Deferred documents (Government ID/NIN, Profile Photo, Guarantor verification, and Vehicle documents for Ride/Dual partners) remain **mandatory** before undertaking restricted paid assignments.

---

## 2. Document Requirement Matrix (Grounded in Existing Backend Whitelist)

| Document | Backend `document_type` | Preliminary Admission | Qualified Professional Hire | Qualified Ride Partner | Expiry Required? |
| :--- | :--- | :---: | :---: | :---: | :---: |
| **FRSC Driver's Licence** | `drivers_license` | **Required** | **Required** | **Required** | Yes (future date) |
| **Government ID / NIN Slip** | `government_id` *(fix from `police_clearance`)* | Deferrable | **Required** | **Required** | No |
| **Profile Photo (Selfie)** | `profile_photo` *(fix from `drivers_license`)* | Deferrable | **Required** | **Required** | No |
| **Guarantor Verification (Form + ID)** | `guarantor_form_a` / `guarantor_a_id` (+ B per policy) | Deferrable | **Required** | Per policy (recommended) | Renewal tracked (`CheckGuarantorRenewal`) |
| **Vehicle License / Registration** | `vehicle_registration` | N/A | N/A | **Required** | Yes |
| **Vehicle Insurance** | `insurance` | N/A | N/A | **Required** (currently `required: false` in UI; align with policy) | Yes |
| **Vehicle Exterior & Interior Photos** | `vehicle_exterior`, `vehicle_interior` | N/A | N/A | **Required** | No |
| **Police Clearance / Medical / LASDRI** | `police_clearance`, `medical_certificate`, `lasdri_card` | Deferrable | Tier/Role-specific (Executive/Lagos) | Tier/Role-specific | Yes where applicable |

---

## 3. Non-Coercive Completion & Protection Rules
- Never display a "Verified" badge for preliminary-admitted drivers; use **"Preliminary Access — Complete Verification to Work"**.
- Never allow wallet funding to bypass verification restrictions.
- Never charge ₦150, ₦1,000, or ₦300 to an ineligible driver.
- Never withhold lawful refund access to deposited wallet funds as a mechanism to force document submission.
