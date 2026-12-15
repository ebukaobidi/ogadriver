<?php

namespace App\Services;

use App\Models\LoyaltyPoint;
use App\Models\LoyaltyTransaction;
use App\Models\User;
use Illuminate\Support\Facades\DB;

class LoyaltyService
{
    /**
     * Award loyalty points to a user (atomic with row lock)
     */
    public function awardPoints(User $user, int $points, string $description): void
    {
        if ($points <= 0) return;

        DB::transaction(function () use ($user, $points, $description) {
            $loyalty = LoyaltyPoint::where('user_id', $user->id)->lockForUpdate()->first();
            if (!$loyalty) {
                $loyalty = LoyaltyPoint::create(['user_id' => $user->id, 'points' => 0]);
            }

            $loyalty->points += $points;
            $loyalty->save();

            LoyaltyTransaction::create([
                'user_id' => $user->id,
                'points' => $points,
                'type' => 'earned',
                'description' => $description,
            ]);
        });
    }

    /**
     * Redeem loyalty points (atomic with row lock)
     */
    public function redeemPoints(User $user, int $points, string $description): bool
    {
        if ($points <= 0) return false;

        return DB::transaction(function () use ($user, $points, $description) {
            $loyalty = LoyaltyPoint::where('user_id', $user->id)->lockForUpdate()->first();

            if (!$loyalty || $loyalty->points < $points) {
                return false;
            }

            $loyalty->points -= $points;
            $loyalty->save();

            LoyaltyTransaction::create([
                'user_id' => $user->id,
                'points' => $points,
                'type' => 'redeemed',
                'description' => $description,
            ]);

            return true;
        });
    }
}
