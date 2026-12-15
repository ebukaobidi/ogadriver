# Security and Privacy Report (Phase 05)
Generated: 2026-12-13 18:45:15

- Hardened PWA service worker (`sw.js`) to never cache authenticated/sensitive endpoints (`/api`, `/sanctum`, `/admin`, `/storage/driver-documents`, `/wallet`, `/payments`, `Authorization` header) and to clear caches on logout (`CLEAR_PRIVATE_CACHE`).
- Account-scoped `pendingCommercialAction` storage prevents cross-account context leakage on shared devices.
