# Mobile Component Integration Matrix (Phase 04.1)
Generated: 2026-12-13 18:35:22

| Component | Importing Screen | Source Path | Data Source | Action Handler | Navigation Destination | Test Evidence |
|---|---|---|---|---|---|---|
| `ServicePreferenceSelector` | `DriverStatusScreen` | `mobile/src/screens/driver/DriverStatusScreen.js` | `serviceCategory` state | `handleSelectServiceCategory` -> `PUT /api/drivers/{id}/service-preference` | Stage 2 -> Stage 3 onboarding | `phase041Components.test.mjs` + `Phase041IntegrationTest` |
| `ServicePreferenceSelector` | `DriverProfileScreen` | `mobile/src/screens/driver/DriverProfileScreen.js` | `serviceCategory` state | `handleUpdateServicePreference` -> `PUT /api/drivers/{id}/service-preference` | Partner Profile modal | `phase041Components.test.mjs` + `Phase041IntegrationTest` |
| `QualificationProgressCard` | `NaijaDriverHomeScreen` | `mobile/src/screens/driver/NaijaDriverHomeScreen.js` | `GET /api/drivers/eligibility` (`loadDriverEligibility`) | `onCompleteNextRequirement` | `DriverApplicationReview` | `phase041Components.test.mjs` |
| `ContextualPaymentSheet` | `DriverJobsScreen` | `mobile/src/screens/driver/DriverJobsScreen.js` | `GET /api/drivers/eligibility?activity=...` | `onFundWallet` (`savePendingCommercialAction`) / `onConfirmAction` | `Earnings` (with `pendingCommercialAction`) | `phase041Components.test.mjs` |
