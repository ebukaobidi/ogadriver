# Phase 03 Changelog
Generated: 2026-12-13 17:58:25

## Controlled Source Changes
1. `database/migrations/2026_12_13_180000_add_operative_preferences_to_drivers_table.php` — Additive, reversible nullable JSON column on `drivers` (NOT executed on production).
2. `app/Services/DriverEligibilityService.php` — JSON string decoding for `operative_preferences`, expanded `hasActiveAssignment()` (`accepted`, `funded`, `in_progress`, `active`, `started`), and tightened `hasActiveRideSubscription()` payment method/status validation.
3. `app/Console/Commands/MigratePrivateDriverDocuments.php` — Added simultaneous public+private dual-copy detection, SHA-256 verification, and safe `--execute --delete-source` cleanup.
4. `tests/Feature/Phase03FoundationsTest.php` — Added 4 new regression tests verifying all Phase 03 foundational fixes.
