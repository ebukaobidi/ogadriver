<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Validator;
use App\Models\User;
use App\Models\Role;
use App\Models\Blacklist;
use Illuminate\Support\Str;

class RegisterController extends Controller
{
    /**
     * Register a new user manually
     */
    public function register(Request $request)
    {
        $validator = Validator::make($request->all(), [
            'name' => 'required|string|max:255',
            'email' => 'required|string|email|max:255|unique:users',
            'password' => 'nullable|string|min:6',
            'phone' => 'required|string|max:20|unique:users',
            'role' => 'nullable|in:driver,hirer',
            'referral_code' => 'nullable|string|max:20',
        ]);

        if ($validator->fails()) {
            return response()->json([
                'success' => false,
                'message' => $validator->errors()->first(),
                'errors' => $validator->errors(),
            ], 422);
        }

        $roleSlug = $request->input('role', 'hirer');

        if (Blacklist::isBlacklisted('email', $request->email)) {
            return response()->json([
                'success' => false,
                'message' => 'This email has been permanently banned from the platform',
            ], 403);
        }

        if (Blacklist::isBlacklisted('phone', $request->phone)) {
            return response()->json([
                'success' => false,
                'message' => 'This phone number has been permanently banned from the platform',
            ], 403);
        }

        $role = Role::where('slug', $roleSlug)->first();
        if (!$role) {
            return response()->json([
                'success' => false,
                'message' => 'Invalid role specified',
            ], 400);
        }

        $verificationCode = strval(random_int(100000, 999999));
        $password = $request->password ?: \Illuminate\Support\Str::random(16);

        $referralCode = strtoupper('OGA' . Str::random(5));
        while (User::where('referral_code', $referralCode)->exists()) {
            $referralCode = strtoupper('OGA' . Str::random(5));
        }

        $user = User::create([
            'name' => trim($request->name),
            'email' => strtolower(trim($request->email)),
            'password' => Hash::make($password),
            'phone' => trim($request->phone),
            'role_id' => $role->id,
            'is_active' => true,
            'email_verified_at' => now(),
            'phone_verified_at' => now(),
            'verification_code' => $verificationCode,
            'verification_expires_at' => now()->addMinutes(15),
            'referral_code' => $referralCode,
            'referral_balance' => 0,
            'referral_pending_balance' => 0,
            'referral_rewarded' => false,
            'terms_accepted' => true,
            'profile_completed' => true,
            'subscription_tier' => 'basic',
            'subscription_expires_at' => null,
        ]);

        // Dynamic Currency Detection (defaults to NGN or country currency)
        $countryCode = strtoupper((string) ($request->input('country', 'NG')));
        $currencyMap = [
            'NG' => 'NGN', 'NIGERIA' => 'NGN',
            'GH' => 'GHS', 'GHANA' => 'GHS',
            'KE' => 'KES', 'KENYA' => 'KES',
            'ZA' => 'ZAR', 'SOUTH AFRICA' => 'ZAR',
            'GB' => 'GBP', 'UNITED KINGDOM' => 'GBP', 'UK' => 'GBP',
            'US' => 'USD', 'UNITED STATES' => 'USD', 'USA' => 'USD',
        ];
        $userCurrency = strtoupper((string) ($request->input('currency') ?: ($request->header('X-App-Currency') ?: ($currencyMap[$countryCode] ?? 'NGN'))));

        // Default Wallet Provisioning with user currency
        $wallet = \App\Models\Wallet::firstOrCreate(
            ['user_id' => $user->id],
            ['balance' => 0.00, 'available_balance' => 0.00, 'currency' => $userCurrency]
        );

        // Safe Welcome Loyalty Points (100 OgaPoints = ₦100, protecting startup from debt)
        $loyalty = \App\Models\LoyaltyPoint::firstOrCreate(
            ['user_id' => $user->id],
            ['points' => 100, 'expires_at' => now()->addMonths(6)]
        );

        if ($request->filled('referral_code')) {
            $referrer = User::where('referral_code', trim($request->referral_code))->first();
            if ($referrer) {
                $user->referred_by_user_id = $referrer->id;
                $user->save();
                $referrer->referral_pending_balance = ($referrer->referral_pending_balance ?? 0) + 1000;
                $referrer->save();

                \App\Models\Referral::firstOrCreate(
                    ['referrer_id' => $referrer->id, 'referred_id' => $user->id],
                    [
                        'referrer_role' => $referrer->role?->slug ?? 'hirer',
                        'referred_role' => $role->slug ?? 'hirer',
                        'status' => 'pending',
                        'reward_amount' => 1000.00,
                        'notes' => 'Registered via referral code ' . $request->referral_code,
                    ]
                );
            }
        }

        if ($role->slug === 'driver') {
            \App\Models\Driver::firstOrCreate(
                ['user_id' => $user->id],
                [
                    'rating' => 0.00,
                    'total_jobs' => 0,
                    'is_verified' => false,
                    'is_online' => false,
                    'status' => 'active',
                    'hire_points' => 100,
                    'subscription_tier' => null,
                    'subscription_expires_at' => null,
                ]
            );

            try {
                $admins = \App\Models\User::whereHas('role', function ($q) {
                    $q->whereIn('slug', ['admin', 'super_admin']);
                })->get();

                foreach ($admins as $admin) {
                    $admin->notify(new \App\Notifications\SystemAlertNotification(
                        'New Driver Registration',
                        "A new driver, {$user->name}, has registered.",
                        'driver',
                        '/admin/drivers'
                    ));
                }
            } catch (\Exception $e) {
                \Illuminate\Support\Facades\Log::error('Admin registration notification failed: ' . $e->getMessage());
            }
        } elseif ($role->slug === 'hirer') {
            \App\Models\Hirer::firstOrCreate(
                ['user_id' => $user->id],
                [
                    'company_name' => $user->name,
                    'subscription_tier' => 'standard',
                    'max_concurrent_contracts' => 5,
                    'subscription_expires_at' => now()->addDays(30),
                ]
            );
        }

        $user->load(['driver', 'hirer', 'wallet', 'loyaltyPoint']);
        $apiToken = $user->createToken('auth_token')->plainTextToken;

        return response()->json([
            'success' => true,
            'message' => 'Registration successful!',
            'email' => $user->email,
            'phone' => $user->phone,
            'token' => $apiToken,
            'user' => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'phone' => $user->phone,
                'role' => $role->slug,
                'is_active' => true,
                'referral_code' => $user->referral_code,
                'referral_link' => 'https://ogadriver.ng/register?ref=' . $user->referral_code,
                'referral_balance' => (float) ($user->referral_balance ?? 0),
                'referral_pending_balance' => (float) ($user->referral_pending_balance ?? 0),
                'loyalty_points' => (int) ($user->loyaltyPoint?->points ?? 1000),
                'subscription_tier' => $user->subscription_tier ?? 'standard',
                'driver_id' => $user->driver ? $user->driver->id : null,
                'hirer_id' => $user->hirer ? $user->hirer->id : null,
                'wallet' => [
                    'balance' => (float) ($user->wallet?->balance ?? 0),
                    'available_balance' => (float) ($user->wallet?->available_balance ?? 0),
                    'currency' => $user->wallet?->currency ?? 'NGN',
                ],
                'benefits' => [
                    'welcome_bonus_claimed' => true,
                    'welcome_points' => 1000,
                    'discount_per_1000_pts' => 1000,
                    'instant_cashout_eligible' => true,
                    'referral_reward_naira' => 1000,
                ],
            ],
        ], 201);
    }

    /**
     * Register with device information (for mobile app)
     */
    public function registerWithDevice(Request $request)
    {
        return $this->register($request);
    }

    /**
     * Verify user email and phone with code
     */
    public function verify(Request $request)
    {
        $validator = Validator::make($request->all(), [
            'identity' => 'required|string',
            'code' => 'required|string',
        ]);

        if ($validator->fails()) {
            return response()->json([
                'success' => false,
                'errors' => $validator->errors(),
            ], 422);
        }

        $user = User::where('email', $request->identity)
            ->orWhere('phone', $request->identity)
            ->first();

        if (!$user) {
            return response()->json([
                'success' => false,
                'message' => 'User not found',
            ], 404);
        }

        if ($user->verification_code !== $request->code) {
            return response()->json([
                'success' => false,
                'message' => 'Invalid verification code',
            ], 400);
        }

        if ($user->verification_expires_at && $user->verification_expires_at->isPast()) {
            return response()->json([
                'success' => false,
                'message' => 'Verification code has expired',
            ], 400);
        }

        $user->update([
            'is_active' => true,
            'email_verified_at' => now(),
            'phone_verified_at' => now(),
            'verification_code' => null,
            'verification_expires_at' => null,
        ]);

        try {
            $user->notify(new \App\Notifications\WelcomeLoginNotification());
        } catch (\Exception $e) {
            \Log::error('Welcome email failed: ' . $e->getMessage());
        }

        $apiToken = $user->createToken('auth_token')->plainTextToken;

        return response()->json([
            'success' => true,
            'message' => 'Verification successful! Your account is now active.',
            'user' => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'phone' => $user->phone,
                'avatar' => $user->avatar ? (str_starts_with($user->avatar, 'http') ? $user->avatar : asset('storage/' . $user->avatar)) : null,
                'avatar_secondary' => $user->avatar_secondary ? (str_starts_with($user->avatar_secondary, 'http') ? $user->avatar_secondary : asset('storage/' . $user->avatar_secondary)) : null,
                'avatar_tertiary' => $user->avatar_tertiary ? (str_starts_with($user->avatar_tertiary, 'http') ? $user->avatar_tertiary : asset('storage/' . $user->avatar_tertiary)) : null,
                'role' => $user->role ? $user->role->slug : null,
                'is_active' => $user->is_active,
                'last_login_at' => $user->last_login_at,
                'driver_id' => $user->driver ? $user->driver->id : null,
                'formatted_driver_id' => $user->driver ? $user->driver->formatted_id : null,
                'hirer_id' => $user->hirer ? $user->hirer->id : null,
            ],
            'token' => $apiToken,
        ], 200);
    }

    /**
     * Resend verification code
     */
    public function resendVerification(Request $request)
    {
        $validator = Validator::make($request->all(), [
            'identity' => 'required|string',
        ]);

        if ($validator->fails()) {
            return response()->json([
                'success' => false,
                'errors' => $validator->errors(),
            ], 422);
        }

        $user = User::where('email', $request->identity)
            ->orWhere('phone', $request->identity)
            ->first();

        if (!$user) {
            return response()->json([
                'success' => false,
                'message' => 'User not found',
            ], 404);
        }

        $verificationCode = strval(random_int(100000, 999999));
        $user->update([
            'verification_code' => $verificationCode,
            'verification_expires_at' => now()->addMinutes(15),
        ]);

        try {
            $user->notify(new \App\Notifications\VerificationCodeNotification($verificationCode));

            $smsService = new \App\Services\NotificationService();
            $smsService->sendVerificationCode($user->phone, $verificationCode);
        } catch (\Exception $e) {
            \Illuminate\Support\Facades\Log::error('Resend verification code failed: ' . $e->getMessage());
        }

        return response()->json([
            'success' => true,
            'message' => 'A new verification code has been sent to your email and phone number.',
        ], 200);
    }
}
