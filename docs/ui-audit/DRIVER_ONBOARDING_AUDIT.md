# Driver Onboarding Audit (Phase 01B)

**Preserved 3-Stage Visual Architecture:**
1. **Stage 1 — Registration:** `mobile/src/screens/driver/DriverRegisterScreen.js` (475 lines)
2. **Stage 2 — Driver & Vehicle Profile:** `mobile/src/screens/driver/DriverStatusScreen.js` (1,329 lines)
3. **Stage 3 — Vetting & Documents:** `mobile/src/screens/driver/DriverApplicationReviewScreen.js` (491 lines)
- **Shared Header:** `mobile/src/components/OnboardingHeader.js`

---

## 1. Critical Defects Discovered

### Defect 1 (CRITICAL): Wrong `document_type` Mappings in `DriverApplicationReviewScreen.js`
At `mobile/src/screens/driver/DriverApplicationReviewScreen.js:L30-34`:
```js
{ id: 'driversLicense', type: 'drivers_license', title: "FRSC Driver's Licence", ... },
{ id: 'identityCard',   type: 'police_clearance', title: 'Government ID / NIN Slip', ... }, // DEFECTIVE
{ id: 'profilePhoto',   type: 'drivers_license',  title: 'Profile Photo', ... },            // DEFECTIVE
```
- **Root Cause:** `app/Http/Controllers/Api/DriverController.php` (`uploadDocument`) validates `document_type` against a strict whitelist (`drivers_license, medical_certificate, police_clearance, insurance, vehicle_registration, guarantor_form_a, guarantor_form_b, guarantor_a_id, ...`) that omits `government_id` / `nin_slip` and `profile_photo`.
- **Impact:**
  1. Uploading a Government ID / NIN Slip stores it as `police_clearance`, corrupting compliance audits and admin review queues.
  2. Uploading a Profile Photo stores it as `drivers_license`, colliding with or overwriting the actual FRSC Driver's Licence record.
- **Recommended Fix (Phase 02):** Extend the backend `document_type` whitelist in `DriverController::uploadDocument` (and `DriverDocument` enum/string column) to include `government_id` (or `nin_slip`) and `profile_photo`, then map `identityCard -> 'government_id'` and `profilePhoto -> 'profile_photo'`.

### Defect 2 (HIGH): Hard-Block on Supplementary Documents at Onboarding Step 3
- `DriverApplicationReviewScreen.js:L152-159` blocks `handleFinalSubmit()` if *any* required doc is missing, preventing preliminary partner admission when a driver has a valid FRSC licence but lacks supplementary documents or a guarantor at signup time.
- **Recommended Fix:** Require **valid FRSC Driver's Licence** for preliminary admission, allow deferring supplementary/guarantor documents into the post-admission verification checklist, and enforce full verification server-side before restricted paid assignments.

### Defect 3 (MEDIUM): No Save-and-Resume Draft Persistence
- All 3 onboarding screens keep form state only in React `useState`. App backgrounding or network loss discards entered vehicle/licence data.
- **Recommended Fix:** Persist non-sensitive onboarding draft fields to `SecureStore`/`AsyncStorage` keyed by user/session and clear on completion.

### Defect 4 (MEDIUM): Forced Light Theme Override
- All 3 onboarding screens hardcode `const isDark = false;` (lines 25, 23, 20), ignoring the user's dark theme preference. Documented as intentional in code comments (*"Onboarding is intentionally ALWAYS light"*); classify as **Preserve or Minor Visual Refinement** pending owner preference.

### Defect 5 (MEDIUM): No Document-Level Resubmission Flow
- When an admin rejects a single document, the driver should resubmit only that specific document from `DriverDocumentsScreen.js` with the admin's `rejection_reason` displayed—never restarting the entire 3-stage onboarding.

---

## 2. Internal State Separation (Without Adding Onboarding Screens)
Preserve the 3 visual screens while separating internal backend states:
1. Account Registration (`users` created)
2. Preliminary Partner Admission (`drivers` created + valid FRSC licence submitted)
3. Service Participation Preferences (`professional_hire`, `ride`, `dual_service`)
4. Professional Qualification (Identity + Guarantor + Mandatory Docs verified)
5. Vehicle Qualification (Vehicle registration, insurance, exterior/interior photos verified)
6. Wallet Funding & Commercial Access (triggered contextually, never during onboarding)
