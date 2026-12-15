# Observability and Audit Logging (Phase 02B)
Generated: 2026-12-13 17:43:15

## Structured Security & Financial Logging
- Private document migration (`app:migrate-private-documents`) logs `document_id`, `driver_id`, `document_type`, `sha256`, and `source_deleted` without logging file bytes or PII.
- Redis fallback events in `toggleOnline` and `getNearbyJobs` emit structured `Log::warning` entries.
