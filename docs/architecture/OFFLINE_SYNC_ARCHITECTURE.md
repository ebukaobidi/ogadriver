# Offline Sync Architecture (Phase 02B)
Generated: 2026-12-13 17:43:15

## Idempotent Offline Synchronization
- `BookingController::syncOfflineBookings()` deduplicates by `sync_id` via `OfflineBooking::where('sync_id', $syncId)`.
- Server-side eligibility and pricing remain authoritative upon sync; client-queued mutations cannot bypass verification or wallet balance checks.
