# Driver Eligibility Corrections (`app/Services/DriverEligibilityService.php`)
1. **Service-Specific Ride Entitlement:** `hasActiveRideSubscription()` explicitly whitelists Ride subscription types (`driver_daily`, `driver_weekly`, `driver_monthly`, `driver_quarterly`, `driver_pro`, `ride_*`, `with_car`) and explicitly rejects `without_car`, `hire_*`, `employer`, `hirer`, `corporate`, `enterprise`, and future-dated (`starts_at > now()`) subscriptions.
2. **Lifecycle vs Active Working Status:** `active_working_partner` now requires `hasActiveAssignment()` (`bookings.status = 'in_progress'`), never an active subscription alone.
3. **Assignment Conflict Prevention:** Active `in_progress` assignments block conflicting simultaneous ride/contract acceptance.
