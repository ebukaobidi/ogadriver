# Legacy `without_car` Subscription Transition Plan

- **Existing Plans Preserved:** Daily ₦300, Weekly ₦1,500, Monthly ₦5,000, Quarterly ₦12,000 in `SubscriptionPlanSeeder.php` were **not** deleted or cancelled.
- **Transition Steps (Pending Owner Approval):**
  1. Grandfather all active `without_car` subscribers through their `ends_at` date with full purchased benefits.
  2. Disable new purchases of `without_car` passes via feature flag once pay-as-you-go Hire fees receive legal/owner approval.
  3. Notify affected drivers 14 days prior to sunsetting renewals.
