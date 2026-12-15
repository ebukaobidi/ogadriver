<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use App\Models\User;
use App\Models\Wallet;
use App\Models\LoyaltyPoint;
use App\Models\Driver;
use App\Models\Hirer;
use Illuminate\Support\Str;

class BackfillUserDefaults extends Command
{
    protected $signature = 'users:backfill-defaults';
    protected $description = 'Backfills default fields, referral codes, wallets, loyalty points, and benefits for all existing users';

    public function handle()
    {
        $this->info('Starting user defaults backfill...');
        $users = User::with(['role', 'driver', 'hirer', 'wallet', 'loyaltyPoint'])->get();

        $count = 0;
        foreach ($users as $user) {
            $updated = false;

            // 1. Referral Code
            if (empty($user->referral_code)) {
                $ref = strtoupper('OGA' . Str::random(5));
                while (User::where('referral_code', $ref)->exists()) {
                    $ref = strtoupper('OGA' . Str::random(5));
                }
                $user->referral_code = $ref;
                $updated = true;
            }

            // 2. Terms & Completion
            if (!$user->terms_accepted) {
                $user->terms_accepted = true;
                $updated = true;
            }
            if (!$user->profile_completed) {
                $user->profile_completed = true;
                $updated = true;
            }

            // 3. Subscription Tier
            if (empty($user->subscription_tier)) {
                $user->subscription_tier = 'standard';
                $user->subscription_expires_at = now()->addDays(30);
                $updated = true;
            }

            if ($updated) {
                $user->save();
            }

            // 4. Wallet
            Wallet::firstOrCreate(
                ['user_id' => $user->id],
                ['balance' => 0.00, 'available_balance' => 0.00, 'currency' => 'NGN']
            );

            // 5. Loyalty Points (1,000 welcome OgaPoints)
            LoyaltyPoint::firstOrCreate(
                ['user_id' => $user->id],
                ['points' => 1000, 'expires_at' => now()->addMonths(6)]
            );

            // 6. Role-specific profiles
            $roleSlug = $user->role?->slug ?? '';

            if ($roleSlug === 'driver') {
                $driver = Driver::firstOrCreate(
                    ['user_id' => $user->id],
                    [
                        'rating' => 5.00,
                        'total_jobs' => 0,
                        'is_verified' => false,
                        'is_online' => false,
                        'status' => 'active',
                        'hire_points' => 100,
                        'subscription_tier' => 'starter',
                        'subscription_expires_at' => now()->addDays(30),
                    ]
                );

                $driverUpdated = false;
                if ($driver->rating === null || $driver->rating == 0) {
                    $driver->rating = 5.00;
                    $driverUpdated = true;
                }
                if ($driver->hire_points === null) {
                    $driver->hire_points = 100;
                    $driverUpdated = true;
                }
                if (empty($driver->status)) {
                    $driver->status = 'active';
                    $driverUpdated = true;
                }
                if ($driverUpdated) {
                    $driver->save();
                }
            } elseif (in_array($roleSlug, ['hirer', 'employer'])) {
                Hirer::firstOrCreate(
                    ['user_id' => $user->id],
                    [
                        'company_name' => $user->name,
                        'subscription_tier' => 'standard',
                        'max_concurrent_contracts' => 5,
                        'subscription_expires_at' => now()->addDays(30),
                    ]
                );
            }

            $count++;
        }

        $this->info("Successfully backfilled defaults for {$count} users.");
        return 0;
    }
}
