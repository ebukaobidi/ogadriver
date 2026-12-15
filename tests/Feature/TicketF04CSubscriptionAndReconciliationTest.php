<?php

namespace Tests\Feature;

use App\Models\Role;
use App\Models\SubscriptionPlan;
use App\Models\Transaction;
use App\Models\User;
use App\Models\Wallet;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Tests\TestCase;

class TicketF04CSubscriptionAndReconciliationTest extends TestCase
{
    use RefreshDatabase;

    public function test_plan_listing_is_ngn_and_savings_are_calculated(): void
    {
        $role = Role::firstOrCreate(['slug' => 'driver'], ['name' => 'Driver', 'description' => 'Driver']);
        $user = User::create([
            'name' => 'F04C User',
            'email' => uniqid('f04c_') . '@example.test',
            'phone' => '+23480' . random_int(10000000, 99999999),
            'password' => bcrypt('password'),
            'role_id' => $role->id,
            'is_active' => true,
            'country' => 'United States',
        ]);
        SubscriptionPlan::create([
            'target_role' => 'operative', 'driver_category' => 'with_car',
            'name' => 'Daily', 'price' => '₦300', 'period' => 'Daily',
            'status' => 'active', 'features' => [],
        ]);
        SubscriptionPlan::create([
            'target_role' => 'operative', 'driver_category' => 'with_car',
            'name' => 'Monthly', 'price' => '₦6000', 'period' => 'Monthly',
            'status' => 'active', 'features' => [],
        ]);

        $response = $this->actingAs($user, 'sanctum')->getJson('/api/subscription/plans');
        $response->assertStatus(200);
        foreach ($response->json('plans_with_car') as $plan) {
            $this->assertSame('NGN', $plan['currency']);
        }
        $monthly = collect($response->json('plans_with_car'))->firstWhere('slug', 'monthly');
        $this->assertNotNull($monthly);
        $this->assertGreaterThan(0, $monthly['savings_kobo']);
        $this->assertArrayHasKey('daily_equivalent_kobo', $monthly);
    }

    public function test_read_only_reconciliation_requires_owner_confirmation(): void
    {
        $exit = Artisan::call('app:reconcile-financial-history');
        $this->assertSame(1, $exit);
    }

    public function test_read_only_reconciliation_reports_synthetic_inconsistency(): void
    {
        $role = Role::firstOrCreate(['slug' => 'driver'], ['name' => 'Driver', 'description' => 'Driver']);
        $user = User::create([
            'name' => 'F04C Reconcile',
            'email' => uniqid('f04c_reconcile_') . '@example.test',
            'phone' => '+23480' . random_int(10000000, 99999999),
            'password' => bcrypt('password'),
            'role_id' => $role->id,
            'is_active' => true,
        ]);
        Wallet::create([
            'user_id' => $user->id,
            'balance' => '-1.00',
            'available_balance' => '-1.00',
            'currency' => 'NGN',
            'reserved_balance' => '0.00',
            'restricted_balance' => '0.00',
        ]);
        $exit = Artisan::call('app:reconcile-financial-history', [
            '--owner-confirm' => 'approved',
            '--json' => true,
        ]);
        $this->assertSame(0, $exit);
        $output = Artisan::output();
        $this->assertStringContainsString('wallet_accounting_inconsistencies', $output);
    }
}
