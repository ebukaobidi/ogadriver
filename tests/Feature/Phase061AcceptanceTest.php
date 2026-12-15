<?php

namespace Tests\Feature;

use App\Models\Driver;
use App\Models\Role;
use App\Models\User;
use App\Models\Wallet;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * Phase 06.1 Acceptance Suite — Scenario L (Cross-Platform Account Continuation).
 */
class Phase061AcceptanceTest extends TestCase
{
    use RefreshDatabase;

    public function test_scenario_l_cross_platform_account_continuation_preserves_identity_preference_and_wallet(): void
    {
        $role = Role::firstOrCreate(['slug' => 'driver'], ['name' => 'Driver', 'description' => 'Driver']);
        $user = User::create([
            'name' => 'Cross Platform Driver',
            'email' => uniqid('xplat_') . '@example.test',
            'phone' => '+23480' . random_int(10000000, 99999999),
            'password' => bcrypt('password'),
            'role_id' => $role->id,
            'is_active' => true,
        ]);
        $driver = Driver::create(['user_id' => $user->id, 'status' => 'active', 'has_vehicle' => true]);
        Wallet::create([
            'user_id' => $user->id,
            'balance' => 5000,
            'available_balance' => 5000,
            'currency' => 'NGN',
            'status' => 'active',
        ]);

        // Step 1: Web client updates service preference via shared API
        $this->actingAs($user, 'sanctum')
            ->putJson("/api/drivers/{$driver->id}/service-preference", ['service_category' => 'professional_hire'])
            ->assertStatus(200)
            ->assertJsonPath('data.service_category', 'professional_hire');

        // Step 2: Mobile client fetches eligibility for the exact same account -> sees same preference & wallet
        $mobileRes = $this->actingAs($user->fresh(), 'sanctum')
            ->getJson('/api/drivers/eligibility');

        $mobileRes->assertStatus(200)
            ->assertJsonPath('data.category', 'professional_hire')
            ->assertJsonPath('data.wallet_available_kobo', 500000);
    }
}
