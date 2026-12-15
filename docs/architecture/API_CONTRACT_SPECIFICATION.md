# API Contract Specification (Phase 02B)
Generated: 2026-12-13 17:43:15

## Hardened Eligibility & Document Endpoints
- `GET /api/drivers/{id}/eligibility`: Returns `partner_stage`, `category`, `active_ride_subscription`, `has_active_assignment`, `wallet_available_balance` (exact decimal string), `wallet_available_kobo` (int), `capabilities`, and `blocking_reasons`.
- `POST /api/jobs/{id}/apply`: Enforces `can_apply_professional_hire`; returns `403 HIRE_ELIGIBILITY_REQUIRED` with `blocking_reasons` when unqualified.
- `POST /api/bookings/{id}/accept`: Enforces `can_accept_ride` (rides) or `can_accept_direct_contract` (hire); returns `403 RIDE_ELIGIBILITY_REQUIRED` / `CONTRACT_ELIGIBILITY_REQUIRED`.
- `POST /api/drivers/{id}/toggle-online`: Enforces `can_accept_ride` when going online; going offline always succeeds (with graceful Redis fallback).
- `POST /api/drivers/{id}/documents`: Stores sensitive identity/vetting documents on private `local` disk and returns `/api/drivers/{id}/documents/{doc}/download`.
- `GET /api/drivers/{id}/documents/{doc}/download`: Owner or admin only; `403` for cross-account access.
