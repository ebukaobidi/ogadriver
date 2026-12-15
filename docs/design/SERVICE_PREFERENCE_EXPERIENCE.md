# Service Preference Experience (Phase 04)
Generated: 2026-12-13 18:08:28

- Implemented `mobile/src/components/ServicePreferenceSelector.js` supporting `professional_hire`, `ride`, and `dual_service`.
- Backed by `drivers.operative_preferences` additive migration and `DriverEligibilityService::resolveServicePreference()` (never infers `dual_service` solely from `has_vehicle`).
