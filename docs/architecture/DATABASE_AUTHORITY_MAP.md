# Database Authority Map (Phase 02B)
Generated: 2026-12-13 17:43:15

## Authoritative Transactional Store
- **Primary RDBMS:** MySQL / MariaDB (`config/database.php`, default connection `mysql`).
- **Operational Domains Owned by MySQL:** `users`, `drivers`, `hirers`, `vehicles`, `driver_documents`, `guarantors`, `transport_jobs`, `job_applications`, `bookings`, `wallets`, `transactions`, `payments`, `subscriptions`, `subscription_plans`, `hire_point_transactions`, `loyalty_points`, `loyalty_transactions`, `emergency_alerts`, `corporate_accounts`.
- **External / Auxiliary Stores:** Redis (ephemeral geo-indexing via `DriverLocationService` with graceful MySQL Haversine fallback when Redis is unavailable); Supabase (non-authoritative / auxiliary where referenced; NOT the transactional source of truth for financial or eligibility state).
