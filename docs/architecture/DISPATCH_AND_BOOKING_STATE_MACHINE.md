# Dispatch and Booking State Machine (Phase 02B)
Generated: 2026-12-13 17:43:15

## States & Transitions
- `pending` -> `accepted` (requires authoritative `can_accept_ride` / `can_accept_direct_contract`) -> `funded` -> `in_progress` -> `completed` | `cancelled`.
- Active `in_progress` assignments set `has_active_assignment = true`, blocking conflicting ride acceptance while preserving active trip completion and emergency SOS access.
