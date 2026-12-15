# Database Architecture Findings (Phase 02B Consolidation Proposal)

- **Authoritative Store:** Laravel MySQL schema (147 migrations, 83 tables, 64 models).
- **Schema Drift:** `supabase_schema_setup.sql` defines a separate PostgreSQL UUID schema not aligned with MySQL migrations.
- **Overlapping Tables (Do Not Delete in Phase 02A):** `pre_drive_handover_checklists` vs `handover_checklists`; `blacklists` vs `driver_blacklist`; `subscriptions` vs `hirer_subscriptions`.
- **Schema Overload:** `VipFleetSeeder.php` / `CorporateFleetController.php` store JSON vehicle features in `driver_vehicles.rejection_reason`.
