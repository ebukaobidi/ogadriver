# Driver Service Preference Transition Plan (Phase 03)
Generated: 2026-12-13 17:58:25

- Additive reversible migration `2026_12_13_180000_add_operative_preferences_to_drivers_table.php` adds nullable JSON `operative_preferences` (tested in isolation; NOT run on production).
- Legacy vehicle-owning drivers with `null` preference resolve to `'unconfigured'` rather than silently being classified as `dual_service`.
- Non-disruptive prompt in Phase 04 allows existing drivers to select `professional_hire`, `ride`, or `dual_service` in one tap while reusing all valid verification records and active subscriptions.
