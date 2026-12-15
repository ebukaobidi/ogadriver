# Commercial Feature Gate Review (`config/commercial.php`)
- All new commercial charging gates default to `false`:
  - `hire_application_fee_enabled = false`
  - `direct_contract_fee_enabled = false`
  - `new_min_deposit_policy_enabled = false`
  - `hire_points_transition_enabled = false`
  - `legacy_hire_subscription_retirement_enabled = false`
  - `loyalty_redemption_discounts_enabled = false`
- Verified by PHPUnit (`test_commercial_feature_gates_are_disabled_by_default_and_use_kobo_precision`): disabled gates return `charge_kobo = 0`.
