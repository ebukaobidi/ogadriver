# Driver Document Mapping Review & Correction

- **Confirmed Defect:** `mobile/src/screens/driver/DriverApplicationReviewScreen.js` previously mapped `identityCard` -> `police_clearance` and `profilePhoto` -> `drivers_license`.
- **Correction Applied:**
  1. Extended `DriverController::uploadDocument()` whitelist (`app/Http/Controllers/Api/DriverController.php:L684-687`) to include `government_id`, `nin_slip`, and `profile_photo`.
  2. Updated `DriverApplicationReviewScreen.js:L30-34` to map `identityCard` -> `government_id` and `profilePhoto` -> `profile_photo`.
- **Historical Reconciliation Plan:** Do not auto-relabel existing `driver_documents` rows. Flag historical rows uploaded prior to Phase 02A where `document_type IN ('police_clearance', 'drivers_license')` with duplicate counts per driver for admin visual verification.
