<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Cache;
use App\Models\User;
use Spatie\Activitylog\Models\Activity;

class AdminMobileConfigController extends Controller
{
    /**
     * Get the current mobile app configuration.
     */
    public function getConfig()
    {
        $config = DB::table('mobile_configs')->first();
        $configData = $config ? (array) $config : [
            'force_update' => false,
            'maintenance_mode' => false,
            'min_version' => '1.0.0',
            'latest_version' => '1.0.0',
            'maintenance_message' => 'System is under maintenance. Please check back shortly.',
            'force_update_message' => 'Please update to the latest version to continue.',
        ];

        // Merge OgaPoints, Ride Preferences & Mobile Features from ApiSetting
        $loyaltySettings = \App\Models\ApiSetting::getByCategory('loyalty')->toArray();
        $generalSettings = \App\Models\ApiSetting::getByCategory('general')->toArray();
        $mobileSettings = \App\Models\ApiSetting::getByCategory('mobile_features')->toArray();

        $merged = array_merge($configData, [
            // Loyalty & Rewards
            'points_earn_per_100' => (int) ($loyaltySettings['pointsEarnRatePer100'] ?? 1),
            'trip_completion_bonus_points' => (int) ($loyaltySettings['tripCompletionBonusPoints'] ?? 50),
            'max_discount_cap_percent' => (int) ($loyaltySettings['maxPointsDiscountPercentPerRide'] ?? 20),
            'min_points_to_redeem' => (int) ($loyaltySettings['minPointsToRedeem'] ?? 500),
            'max_daily_points_redeem' => (int) ($loyaltySettings['maxPointsRedeemPerDay'] ?? 5000),

            // Emergency & Hotlines
            'concierge_hotline' => $generalSettings['mobileConciergeHotline'] ?? '+234 800 642 3748',
            'emergency_sos_hotline' => $generalSettings['mobileSosEmergencyHotline'] ?? '112 / +234 800 767 9111',
            'gift_funds_enabled' => (bool) ($generalSettings['mobileGiftFundsEnabled'] ?? true),
            'max_gift_transfer_daily' => (int) ($generalSettings['mobileMaxGiftTransferPerDay'] ?? 50000),

            // Ride Preferences (System-wide switches)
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

        return response()->json(['success' => true, 'data' => $merged]);
    }

    /**
     * Update the mobile app configuration.
     */
    public function updateConfig(Request $request)
    {
        $validated = $request->validate([
            'force_update' => 'sometimes|boolean',
            'maintenance_mode' => 'sometimes|boolean',
            'min_version' => 'sometimes|string|max:50',
            'latest_version' => 'sometimes|string|max:50',
            'maintenance_message' => 'sometimes|string|max:255',
            'force_update_message' => 'sometimes|string|max:255',
        ]);

        if (!empty($validated)) {
            DB::table('mobile_configs')->update($validated);
        }

        // Save OgaPoints settings to ApiSetting
        $loyaltyKeys = [
            'points_earn_per_100' => 'pointsEarnRatePer100',
            'trip_completion_bonus_points' => 'tripCompletionBonusPoints',
            'max_discount_cap_percent' => 'maxPointsDiscountPercentPerRide',
            'min_points_to_redeem' => 'minPointsToRedeem',
            'max_daily_points_redeem' => 'maxPointsRedeemPerDay',
        ];

        foreach ($loyaltyKeys as $reqKey => $settingKey) {
            if ($request->has($reqKey)) {
                \App\Models\ApiSetting::setValue($settingKey, (string) $request->input($reqKey), 'loyalty', false, 'OgaPoints Setting');
            }
        }

        // Save mobile controls to ApiSetting
        $featureKeys = [
            'concierge_hotline' => 'mobileConciergeHotline',
            'emergency_sos_hotline' => 'mobileSosEmergencyHotline',
            'gift_funds_enabled' => 'mobileGiftFundsEnabled',
            'max_gift_transfer_daily' => 'mobileMaxGiftTransferPerDay',
        ];

        foreach ($featureKeys as $reqKey => $settingKey) {
            if ($request->has($reqKey)) {
                \App\Models\ApiSetting::setValue($settingKey, (string) $request->input($reqKey), 'general', false, 'Mobile Control');
            }
        }

        // Save Ride Preferences & App Feature switches
        $mobileFeatureKeys = [
            'enable_ac_preference',
            'enable_quiet_ride_preference',
            'enable_pet_friendly_preference',
            'enable_female_driver_preference',
            'enable_corporate_account_preference',
            'instant_cashout_enabled',
            'fuel_loan_enabled',
            'driver_copilot_enabled',
            'weekly_sprints_enabled',
            'vehicle_inspection_enabled',
            'road_simulator_enabled',
            'perk_qr_enabled',
            'fare_negotiation_enabled',
            'intermediate_stops_enabled',
            'beneficiary_booking_enabled',
            'vip_fleet_hire_enabled',
            'enable_hire_marketplace',
            'enable_trip_preferences',
            'enable_driver_radio',
            'enable_in_app_wallet',
        ];

        foreach ($mobileFeatureKeys as $key) {
            if ($request->has($key)) {
                $val = filter_var($request->input($key), FILTER_VALIDATE_BOOLEAN) ? 'true' : 'false';
                \App\Models\ApiSetting::setValue($key, $val, 'mobile_features', false, 'Mobile Feature Switch');
            }
        }
        
        // Clear caches
        Cache::forget('mobile_app_config');
        Cache::forget('admin_global_settings');

        return $this->getConfig();
    }

    /**
     * Retrieve users and their FCM Device Tokens for inspection
     */
    public function getFcmTokens(Request $request)
    {
        $users = User::whereNotNull('fcm_token')
            ->select('id', 'name', 'email', 'role', 'fcm_token', 'updated_at')
            ->orderBy('updated_at', 'desc')
            ->paginate(50);
            
        return response()->json([
            'success' => true,
            'data' => $users
        ]);
    }

    /**
     * Retrieve Mobile Activity Logs for security auditing
     */
    public function getMobileLogs(Request $request)
    {
        try {
            if (class_exists(\Spatie\Activitylog\Models\Activity::class) && \Illuminate\Support\Facades\Schema::hasTable('activity_log')) {
                $query = \Spatie\Activitylog\Models\Activity::with('causer');
                
                if ($request->has('event')) {
                    $query->where('event', $request->event);
                }
                
                if ($request->has('causer_id')) {
                    $query->where('causer_id', $request->causer_id);
                }

                $logs = $query->orderBy('created_at', 'desc')->paginate(50);

                return response()->json([
                    'success' => true,
                    'data' => $logs
                ]);
            }
        } catch (\Throwable $e) {
            \Log::warning("Activity log query error: " . $e->getMessage());
        }

        // Return empty paginated structure safely
        return response()->json([
            'success' => true,
            'data' => [
                'data' => [],
                'total' => 0,
                'current_page' => 1,
                'last_page' => 1,
            ]
        ]);
    }
}
