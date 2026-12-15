<?php

return [
    /*
    |--------------------------------------------------------------------------
    | Authoritative OgaDriver Commercial Configuration (Minor Units: Kobo)
    |--------------------------------------------------------------------------
    | All new commercial charging policies remain DISABLED by default until
    | project owner approval and Nigerian legal/compliance sign-off.
    */
    'currency' => env('COMMERCIAL_CURRENCY', 'NGN'),

    'amounts_kobo' => [
        'min_partner_wallet_deposit' => (int) env('COMMERCIAL_MIN_DEPOSIT_KOBO', 500000),      // ₦5,000.00
        'open_job_application_fee' => (int) env('COMMERCIAL_JOB_APP_FEE_KOBO', 15000),         // ₦150.00
        'direct_contract_acceptance_fee' => (int) env('COMMERCIAL_CONTRACT_FEE_KOBO', 100000), // ₦1,000.00
        'daily_ride_access_fee' => (int) env('COMMERCIAL_DAILY_RIDE_FEE_KOBO', 30000),         // ₦300.00
        'monthly_ride_access_fee' => (int) env('COMMERCIAL_MONTHLY_RIDE_FEE_KOBO', 600000),    // ₦6,000.00
    ],

    /*
    |--------------------------------------------------------------------------
    | Verifiable Server-Enforced Feature Gates (ALL FALSE BY DEFAULT)
    |--------------------------------------------------------------------------
    */
    'gates' => [
        'hire_application_fee_enabled' => (bool) env('ENABLE_HIRE_APPLICATION_FEE', false),
        'direct_contract_fee_enabled' => (bool) env('ENABLE_DIRECT_CONTRACT_FEE', false),
        'new_min_deposit_policy_enabled' => (bool) env('ENABLE_NEW_MIN_DEPOSIT_POLICY', false),
        'hire_points_transition_enabled' => (bool) env('ENABLE_HIRE_POINTS_TRANSITION', false),
        'legacy_hire_subscription_retirement_enabled' => (bool) env('ENABLE_LEGACY_SUBSCRIPTION_RETIREMENT', false),
        'loyalty_redemption_discounts_enabled' => (bool) env('ENABLE_LOYALTY_REDEMPTION_DISCOUNTS', false),
    ],
];
