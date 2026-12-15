# Centralized Driver Eligibility Implementation

- **New Authoritative Service:** `app/Services/DriverEligibilityService.php`
- **Capabilities Evaluated Independently:** `can_access_dashboard`, `can_explore_opportunities`, `can_apply_professional_hire`, `can_accept_direct_contract`, `can_activate_ride_access`, `can_accept_ride`, `can_commence_hire_assignment`, `can_commence_ride_assignment`.
- **Structured Blocking Reasons:** Returns `ACCOUNT_RESTRICTED`, `VALID_LICENCE_REQUIRED`, `IDENTITY_VERIFICATION_REQUIRED`, `GUARANTOR_REQUIRED`, `VEHICLE_DOCUMENTS_REQUIRED`.
- **Production Fee Gate:** Commercial fee activation remains disabled pending owner & legal compliance approval.
