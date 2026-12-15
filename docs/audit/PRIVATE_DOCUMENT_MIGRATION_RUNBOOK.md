# Private Document Migration Runbook (Phase 02B)
Generated: 2026-12-13 17:43:15

## Command
`php artisan app:migrate-private-documents [--dry-run] [--execute] [--delete-source]`

## Safe Execution Sequence (Approved Maintenance Window Only)
1. Back up `storage/app/public/driver-documents` and `driver_documents` table.
2. Run `php artisan app:migrate-private-documents --dry-run` and review inventory.
3. Run `php artisan app:migrate-private-documents --execute` (copies to `local` disk with SHA-256 verification; keeps public source intact for rollback).
4. Verify authorized downloads via `/api/drivers/{id}/documents/{doc}/download`.
5. Only after verification, remove public copies via `--execute --delete-source` and restrict web server access to `public/storage/driver-documents`.
