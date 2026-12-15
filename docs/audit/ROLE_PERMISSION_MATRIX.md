# Canonical Role & Permission Matrix

| Role Slug | Scope | Filament `/admin` (`canAccessPanel`) | `/api/admin/*` (`AdminMiddleware`) | Driver Portal | Hirer Portal |
| :--- | :--- | :---: | :---: | :---: | :---: |
| `super_admin` | Global | **Yes** (if `is_active`) | **Yes** | No | No |
| `admin` | Dept/Region (`admin_department`) | **Yes** (if `is_active`) | **Yes** | No | No |
| `state_manager` / `regional_admin` | Regional | No (`isAnyAdmin()` only) | **Yes** | No | No |
| `driver` | Partner | **Denied** | **Denied (403)** | **Yes** | No |
| `hirer` / `employer` | Hirer | **Denied** | **Denied (403)** | No | **Yes** |
