<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

class AppConfigController extends Controller
{
    /**
     * Get public mobile app configuration.
     * This endpoint should be called when the mobile app starts.
     */
    public function index()
    {
        $config = Cache::remember('mobile_app_config', 3600, function () {
            $baseConfig = DB::table('mobile_configs')->first() ?? (object) [
                'force_update' => false,
                'maintenance_mode' => false,
                'min_version' => '1.0.0',
                'latest_version' => '1.0.0',
                'maintenance_message' => 'We are undergoing scheduled maintenance. Please check back later.',
                'force_update_message' => 'A new version of the app is available. Please update to continue.',
            ];

            $configData = (array) $baseConfig;

            // Merge dynamic settings from ApiSetting
            $loyaltySettings = \App\Models\ApiSetting::getByCategory('loyalty')->toArray();
            $generalSettings = \App\Models\ApiSetting::getByCategory('general')->toArray();
            $mobileSettings = \App\Models\ApiSetting::getByCategory('mobile_features')->toArray();

            return (object) array_merge($configData, [
                // Loyalty & Rewards
                'points_earn_per_100' => (int) ($loyaltySettings['pointsEarnRatePer100'] ?? 1),
                'trip_completion_bonus_points' => (int) ($loyaltySettings['tripCompletionBonusPoints'] ?? 50),
                'weekly_hire_bonus_points' => (int) ($loyaltySettings['weeklyHireBonusPoints'] ?? 200),
                'referral_bonus_points' => (int) ($loyaltySettings['referralBonusPoints'] ?? 500),
                'max_discount_cap_percent' => (int) ($loyaltySettings['maxPointsDiscountPercentPerRide'] ?? 20),
                'min_points_to_redeem' => (int) ($loyaltySettings['minPointsToRedeem'] ?? 500),
                'max_daily_points_redeem' => (int) ($loyaltySettings['maxPointsRedeemPerDay'] ?? 5000),
                'points_to_naira_ratio' => (float) ($loyaltySettings['pointsToNairaRatio'] ?? 1.0),

                // Mobile Hotlines & Governance
                'concierge_hotline' => $generalSettings['mobileConciergeHotline'] ?? '+234 800 642 3748',
                'emergency_sos_hotline' => $generalSettings['mobileSosEmergencyHotline'] ?? '112 / +234 800 767 9111',
                'gift_funds_enabled' => (bool) ($generalSettings['mobileGiftFundsEnabled'] ?? true),
                'max_gift_transfer_daily' => (int) ($generalSettings['mobileMaxGiftTransferPerDay'] ?? 50000),

                // Ride Preferences
                'enable_ac_preference' => filter_var($mobileSettings['enable_ac_preference'] ?? true, FILTER_VALIDATE_BOOLEAN),
                'enable_quiet_ride_preference' => filter_var($mobileSettings['enable_quiet_ride_preference'] ?? true, FILTER_VALIDATE_BOOLEAN),
                'enable_pet_friendly_preference' => filter_var($mobileSettings['enable_pet_friendly_preference'] ?? true, FILTER_VALIDATE_BOOLEAN),
                'enable_female_driver_preference' => filter_var($mobileSettings['enable_female_driver_preference'] ?? true, FILTER_VALIDATE_BOOLEAN),
                'enable_corporate_account_preference' => filter_var($mobileSettings['enable_corporate_account_preference'] ?? true, FILTER_VALIDATE_BOOLEAN),

                // Driver Features
                'instant_cashout_enabled' => filter_var($mobileSettings['instant_cashout_enabled'] ?? true, FILTER_VALIDATE_BOOLEAN),
                'fuel_loan_enabled' => filter_var($mobileSettings['fuel_loan_enabled'] ?? true, FILTER_VALIDATE_BOOLEAN),
                'driver_copilot_enabled' => filter_var($mobileSettings['driver_copilot_enabled'] ?? true, FILTER_VALIDATE_BOOLEAN),
                'weekly_sprints_enabled' => filter_var($mobileSettings['weekly_sprints_enabled'] ?? true, FILTER_VALIDATE_BOOLEAN),
                'vehicle_inspection_enabled' => filter_var($mobileSettings['vehicle_inspection_enabled'] ?? true, FILTER_VALIDATE_BOOLEAN),
                'road_simulator_enabled' => filter_var($mobileSettings['road_simulator_enabled'] ?? true, FILTER_VALIDATE_BOOLEAN),
                'perk_qr_enabled' => filter_var($mobileSettings['perk_qr_enabled'] ?? true, FILTER_VALIDATE_BOOLEAN),

                // Hirer / Passenger Features
                'fare_negotiation_enabled' => filter_var($mobileSettings['fare_negotiation_enabled'] ?? true, FILTER_VALIDATE_BOOLEAN),
                'intermediate_stops_enabled' => filter_var($mobileSettings['intermediate_stops_enabled'] ?? true, FILTER_VALIDATE_BOOLEAN),
                'beneficiary_booking_enabled' => filter_var($mobileSettings['beneficiary_booking_enabled'] ?? true, FILTER_VALIDATE_BOOLEAN),
                'vip_fleet_hire_enabled' => filter_var($mobileSettings['vip_fleet_hire_enabled'] ?? true, FILTER_VALIDATE_BOOLEAN),
                'enable_hire_marketplace' => filter_var($mobileSettings['enable_hire_marketplace'] ?? true, FILTER_VALIDATE_BOOLEAN),
                'enable_trip_preferences' => filter_var($mobileSettings['enable_trip_preferences'] ?? true, FILTER_VALIDATE_BOOLEAN),
                'enable_driver_radio' => filter_var($mobileSettings['enable_driver_radio'] ?? true, FILTER_VALIDATE_BOOLEAN),
                'enable_in_app_wallet' => filter_var($mobileSettings['enable_in_app_wallet'] ?? false, FILTER_VALIDATE_BOOLEAN),
            ]);
        });

        return response()->json([
            'success' => true,
            'data' => $config
        ]);
    }
}
