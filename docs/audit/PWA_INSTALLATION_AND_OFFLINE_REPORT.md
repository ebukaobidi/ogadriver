# PWA Installation and Offline Report (Phase 05)
Generated: 2026-12-13 18:45:15

- Hardened `backend/frontend/public/sw.js` (`CACHE_NAME = 'ogadriver-v2'`):
  - Explicitly bypasses caching for `/api`, `/sanctum`, `/admin`, `/storage/driver-documents`, `/wallet`, `/payments`, and any request carrying an `Authorization` header.
  - Added `CLEAR_PRIVATE_CACHE` message handler to purge caches on logout.
- Verified `vite-plugin-pwa v1.3.0` (`generateSW`, `174` precache entries, `2548.50 KiB`).
