# Owner Release Actions Required (Phase 06.1)
Generated: 2026-12-14 07:25:52

1. Rotate previously exposed external credentials (VPS, Stayport, LocationIQ, Google Maps, Paystack, EAS).
2. Schedule an approved maintenance window to run `php artisan app:migrate-private-documents --dry-run` then `--execute`.
3. Obtain Nigerian legal & accounting sign-off before enabling any `config/commercial.php` fee gate.
4. Authorize interactive Android Emulator (`Medium_Phone_API_37.0`) and headless Playwright browser QA setup.
