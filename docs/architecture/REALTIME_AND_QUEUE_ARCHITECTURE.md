# Realtime and Queue Architecture (Phase 02B)
Generated: 2026-12-13 17:43:15

## Channels & Resilience
- Laravel Reverb (`v1.10.2`) for booking/job broadcast events.
- Redis geo-indexing (`DriverLocationService`) with graceful `try/catch` degradation in `JobController::getNearbyJobs()` (MySQL Haversine fallback) and `DriverController::toggleOnline()` (Phase 02B fix preventing 500 errors when `phpredis` is absent).
