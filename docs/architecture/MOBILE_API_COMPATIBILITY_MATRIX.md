# Mobile API Compatibility Matrix (Phase 02B)
Generated: 2026-12-13 17:43:15

## Zero Breaking UI Changes
- **Hirer App (`AppHirer.js`):** Preserves `Ride`, `Hire`, `Account` bottom tabs.
- **Partner App (`AppDriver.js`):** Preserves `Home`, `Jobs`, `Earnings`, `Profile` bottom tabs and 3-stage onboarding.
- All new eligibility/error fields (`error_code`, `blocking_reasons`, `wallet_available_kobo`) are additive JSON keys compatible with existing mobile clients.
