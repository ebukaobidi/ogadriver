<?php

namespace Tests\Feature;

use App\Models\Driver;
use App\Models\DriverDocument;
use App\Models\Guarantor;
use App\Models\Hirer;
use App\Models\Role;
use App\Models\Subscription;
use App\Models\User;
use App\Models\Wallet;
use App\Services\DriverEligibilityService;
use App\Services\LoyaltyService;
use App\Services\NINVerificationService;
use App\Services\PaystackTransferService;
use Filament\Panel;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class Phase02AStabilizationTest extends TestCase
{
    use RefreshDatabase;

    public function test_filament_panel_access_denied_for_ordinary_users_and_allowed_for_active_admins(): void
    {
        $driverRole = Role::create(['name' => 'Driver', 'slug' => 'driver']);
        $adminRole = Role::create(['name' => 'Admin', 'slug' => 'admin']);

        $driver = User::factory()->create(['role_id' => $driverRole->id, 'is_active' => true]);
        $admin = User::factory()->create(['role_id' => $adminRole->id, 'is_active' => true]);
        $inactiveAdmin = User::factory()->create(['role_id' => $adminRole->id, 'is_active' => false]);

        $panel = new Panel();

        $this->assertFalse($driver->canAccessPanel($panel));
        $this->assertTrue($admin->canAccessPanel($panel));
        $this->assertFalse($inactiveAdmin->canAccessPanel($panel));
    }

    public function test_ordinary_driver_cannot_access_admin_api_endpoints(): void
    {
        $driverRole = Role::create(['name' => 'Driver', 'slug' => 'driver']);
        $driver = User::factory()->create(['role_id' => $driverRole->id, 'is_active' => true]);

        $response = $this->actingAs($driver, 'sanctum')->getJson('/api/admin/dashboard/overview');

        $response->assertStatus(403);
    }

    public function test_sensitive_verification_endpoints_require_authentication(): void
    {
        $this->postJson('/api/v1/verify/nin', ['nin' => '12345678901'])->assertStatus(401);
        $this->postJson('/api/v1/verify/bank-account', ['account_number' => '0123456789', 'bank_code' => '058'])->assertStatus(401);
        $this->postJson('/api/v1/bank/resolve', ['account_number' => '0123456789', 'bank_code' => '058'])->assertStatus(401);
    }

    public function test_hirer_verify_identity_never_unconditionally_marks_verified(): void
    {
        $hirerRole = Role::create(['name' => 'Hirer', 'slug' => 'hirer']);
        $user = User::factory()->create(['role_id' => $hirerRole->id, 'is_active' => true]);
        $hirer = Hirer::factory()->create(['user_id' => $user->id, 'verification_status' => 'pending']);

        $response = $this->actingAs($user, 'sanctum')->postJson('/api/v1/user/verify-identity');

        $response->assertStatus(202)
            ->assertJson(['success' => true, 'status' => 'manual_review_required']);
        $this->assertEquals('pending', $hirer->fresh()->verification_status);
    }

    public function test_nin_and_bank_resolution_fail_closed_without_provider_keys(): void
    {
        config(['services.prembly.key' => null, 'services.verifyme.key' => null]);

        $ninService = new NINVerificationService();
        $ninRes = $ninService->verifyNIN('12345678901', 'Test', 'Driver');
        $this->assertFalse($ninRes['success']);
        $this->assertEquals('provider_unavailable', $ninRes['status']);

        $paystack = new PaystackTransferService();
        $this->assertNull($paystack->resolveAccount('0123456789', '058'));
    }

    public function test_active_ride_subscription_does_not_waive_hire_fees_or_bypass_guarantor(): void
    {
        $driverRole = Role::create(['name' => 'Driver', 'slug' => 'driver']);
        $user = User::factory()->create(['role_id' => $driverRole->id, 'is_active' => true]);
        $driver = Driver::factory()->create(['user_id' => $user->id, 'status' => 'active', 'biometric_verified' => true]);
        Wallet::factory()->create(['user_id' => $user->id, 'balance' => 10000, 'available_balance' => 10000]);

        DriverDocument::create([
            'driver_id' => $driver->id,
            'document_type' => 'drivers_license',
            'file_path' => 'docs/lic.jpg',
            'status' => 'approved',
            'is_verified' => true,
            'expiry_date' => now()->addYear(),
        ]);

        Subscription::create([
            'user_id' => $user->id,
            'type' => 'driver_daily',
            'amount' => 300,
            'status' => 'active',
            'starts_at' => now(),
            'ends_at' => now()->addDay(),
        ]);

        $service = new DriverEligibilityService();
        $eval = $service->evaluate($user);
        $hireReq = $service->commercialRequirementForActivity($user, 'open_job_application');
        $contractReq = $service->commercialRequirementForActivity($user, 'direct_contract_acceptance');

        $this->assertTrue($eval['capabilities']['can_access_dashboard']);
        $this->assertFalse($eval['capabilities']['can_apply_professional_hire']);
        $this->assertFalse($hireReq['eligible']);
        $this->assertFalse($hireReq['waived_by_ride_subscription']);
        $this->assertEquals(150.0, $hireReq['fee_ngn']);
        $this->assertEquals(1000.0, $contractReq['fee_ngn']);
    }

    public function test_expired_licence_restricts_paid_work_and_suspended_driver_cannot_bypass(): void
    {
        $driverRole = Role::create(['name' => 'Driver', 'slug' => 'driver']);
        $user = User::factory()->create(['role_id' => $driverRole->id, 'is_active' => true]);
        $driver = Driver::factory()->create(['user_id' => $user->id, 'status' => 'active', 'biometric_verified' => true]);
        Wallet::factory()->create(['user_id' => $user->id, 'balance' => 50000, 'available_balance' => 50000]);

        DriverDocument::create([
            'driver_id' => $driver->id,
            'document_type' => 'drivers_license',
            'file_path' => 'docs/expired.jpg',
            'status' => 'approved',
            'is_verified' => true,
            'expiry_date' => now()->subDay(),
        ]);

        $service = new DriverEligibilityService();
        $eval = $service->evaluate($user);
        $this->assertFalse($eval['capabilities']['can_apply_professional_hire']);
        $this->assertFalse($eval['capabilities']['can_accept_ride']);

        $driver->update(['status' => 'suspended']);
        $suspendedEval = $service->evaluate($user->fresh());
        $this->assertEquals('restricted_or_suspended', $suspendedEval['partner_stage']);
        $this->assertFalse($suspendedEval['capabilities']['can_access_dashboard']);
    }

    public function test_loyalty_service_prevents_overspending_and_tracks_ledger(): void
    {
        $user = User::factory()->create(['is_active' => true]);
        $loyalty = new LoyaltyService();

        $loyalty->awardPoints($user, 100, 'Completed assignment');
        $this->assertTrue($loyalty->redeemPoints($user, 60, 'Application credit'));
        $this->assertFalse($loyalty->redeemPoints($user, 50, 'Overspend attempt'));
        $this->assertEquals(40, $user->fresh()->loyaltyPoint->points);
    }

    public function test_covert_sos_rejects_invalid_duress_pin_format(): void
    {
        $user = User::factory()->create(['is_active' => true]);

        $response = $this->actingAs($user, 'sanctum')->postJson('/api/emergency/covert-alert', [
            'latitude' => 6.5244,
            'longitude' => 3.3792,
            'pin' => 'abc',
        ]);

        $response->assertStatus(422);
    }
}
