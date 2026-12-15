# Commercial Configuration Corrections (`config/commercial.php`)
- Replaced hardcoded floats in `DriverEligibilityService` with `config/commercial.php` integer minor units (**Kobo**):
  - `min_partner_wallet_deposit`: `500000` kobo (`₦5,000.00`)
  - `open_job_application_fee`: `15000` kobo (`₦150.00`)
  - `direct_contract_acceptance_fee`: `100000` kobo (`₦1,000.00`)
  - `daily_ride_access_fee`: `30000` kobo (`₦300.00`)
  - `monthly_ride_access_fee`: `600000` kobo (`₦6,000.00`)
