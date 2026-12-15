# API Route Conflicts & Stabilization

- **Authoritative Runtime Route Count:** 503 routes exported to `artifacts/runtime_routes.json`.
- **Resolved in Phase 02A:**
  - Removed conflicting duplicate `POST /api/drivers/sos/reverse` (`routes/api.php:L203` -> kept `SosController@triggerReverseSos` at L376).
  - Removed duplicate unauthenticated `POST /api/v1/bank/resolve` at L91; consolidated under `auth:sanctum` + `throttle:10,1`.
  - Protected `POST /api/v1/verify/nin` and `POST /api/v1/verify/bank-account` with `auth:sanctum` + `throttle:10,1`.
- **Remaining Compatibility Aliases (Documented for Phase 02B Cleanup):** Duplicate Stayport `/partner/stayport/*` & `/v1/partner/stayport/*` and duplicate `/admin/subscriptions/*` routes preserved temporarily for client compatibility.
