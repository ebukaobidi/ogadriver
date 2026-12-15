# Administrative Authorization Verification
- Verified `User::canAccessPanel(Panel $panel)` via PHPUnit: ordinary drivers (`false`), inactive admins (`false`), active admins (`true`).
- Verified `/api/admin/dashboard/overview` returns `403` for ordinary drivers.
