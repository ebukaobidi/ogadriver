# Service Preference & Entitlement Matrix
- Vehicle ownership (`has_vehicle`) is decoupled from service preference (`professional_hire` | `ride` | `dual_service`, read from `drivers.operative_preferences['service_category']` or override).
- A driver with a vehicle can select Hire-only (`can_apply_professional_hire=true`, `can_activate_ride_access=false`), Ride-only (`can_apply_professional_hire=false`, `can_activate_ride_access=true`), or Dual-service (both independent).
