<?php

namespace Tests\Feature;

use App\Models\Booking;
use App\Models\Driver;
use App\Models\DriverDocument;
use App\Models\Guarantor;
use App\Models\Hirer;
use App\Models\Payment;
use App\Models\Role;
use App\Models\Subscription;
use App\Models\User;
use App\Models\Wallet;
use App\Services\DriverEligibilityService;
use App\Services\OgaCopilotService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class Phase02A1VerificationTest extends TestCase
{
    use RefreshDatabase;

    private function makeDriverWithDocs(array $driverOverrides = [], array $docs = [], bool $verifiedGuarantor = false): array
    {
        $role = Role::firstOrCreate(['slug' => 'driver'], ['name' => 'Driver']);
        $user = User::factory()->create(['role_id' => $role->id, 'is_active' => true]);
        $driver = Driver::factory()->create(array_merge([
            'user_id' => $user->id,
            'status' => 'active',
            'biometric_verified' => true,
        ], $driverOverrides));
        $wallet = Wallet::factory()->create(['user_id' => $user->id, 'balance' => 10000, 'available_balance' => 10000]);

        foreach ($docs as $d) {
            DriverDocument::create(array_merge([
                'driver_id' => $driver->id,
                'file_path' => 'docs/sample.jpg',
                'status' => 'approved',
                'is_verified' => true,
                'expiry_date' => now()->addYear(),
            ], $d));
        }

        if ($verifiedGuarantor) {
            Guarantor::create([
                'driver_id' => $driver->id,
                'full_name' => 'Test Guarantor',
                'phone_number' => '+2348000000001',
                'email' => 'guarantor@example.test',
                'employment_type' => 'corporate_employee',
                'id_type' => 'national_id',
                'id_number' => 'ID-12345',
                'is_verified' => true,
                'acknowledges_liability' => true,
            ]);
        }

        return [$user, $driver, $wallet];
    }

    public function test_legacy_hire_only_and_hirer_and_future_subscriptions_do_not_grant_ride_access(): void
    {
        [$user] = $this->makeDriverWithDocs(
            ['has_vehicle' => true],
            [['document_type' => 'drivers_license'], ['document_type' => 'vehicle_registration']],
            true
        );

        $service = new DriverEligibilityService();

        // Legacy Hire-only subscription
        Subscription::create([
            'user_id' => $user->id, 'type' => 'without_car', 'amount' => 5000,
            'status' => 'active', 'starts_at' => now()->subDay(), 'ends_at' => now()->addDays(29),
        ]);
        $this->assertFalse($service->hasActiveRideSubscription($user));

        // Hirer corporate subscription
        Subscription::create([
            'user_id' => $user->id, 'type' => 'corporate', 'amount' => 25000,
            'status' => 'active', 'starts_at' => now()->subDay(), 'ends_at' => now()->addDays(29),
        ]);
        $this->assertFalse($service->hasActiveRideSubscription($user));

        // Future-dated Ride subscription
        Subscription::create([
            'user_id' => $user->id, 'type' => 'driver_daily', 'amount' => 300,
            'status' => 'active', 'starts_at' => now()->addHour(), 'ends_at' => now()->addDay(),
        ]);
        $this->assertFalse($service->hasActiveRideSubscription($user));

        // Valid active Ride subscription
        Subscription::create([
            'user_id' => $user->id, 'type' => 'driver_daily', 'amount' => 300,
            'status' => 'active', 'starts_at' => now()->subMinute(), 'ends_at' => now()->addDay(),
        ]);
        $this->assertTrue($service->hasActiveRideSubscription($user));

        // Active subscription alone must NOT mark driver as active_working_partner
        $eval = $service->evaluate($user->fresh());
        $this->assertNotEquals('active_working_partner', $eval['partner_stage']);
        $this->assertFalse($eval['has_active_assignment']);
    }

    public function test_driver_with_vehicle_can_select_hire_only_or_ride_only_or_dual_service(): void
    {
        [$user] = $this->makeDriverWithDocs(
            ['has_vehicle' => true],
            [['document_type' => 'drivers_license'], ['document_type' => 'vehicle_registration']],
            true
        );

        $service = new DriverEligibilityService();

        $hireOnly = $service->evaluate($user, 'professional_hire');
        $this->assertEquals('professional_hire', $hireOnly['category']);
        $this->assertTrue($hireOnly['capabilities']['can_apply_professional_hire']);
        $this->assertFalse($hireOnly['capabilities']['can_activate_ride_access']);

        $rideOnly = $service->evaluate($user, 'ride');
        $this->assertEquals('ride', $rideOnly['category']);
        $this->assertFalse($rideOnly['capabilities']['can_apply_professional_hire']);
        $this->assertTrue($rideOnly['capabilities']['can_activate_ride_access']);

        $dual = $service->evaluate($user, 'dual_service');
        $this->assertEquals('dual_service', $dual['category']);
        $this->assertTrue($dual['capabilities']['can_apply_professional_hire']);
        $this->assertTrue($dual['capabilities']['can_activate_ride_access']);
    }

    public function test_rejected_document_with_stale_is_verified_flag_is_rejected(): void
    {
        [$user] = $this->makeDriverWithDocs(
            ['has_vehicle' => false],
            [['document_type' => 'drivers_license', 'status' => 'rejected', 'is_verified' => true]],
            true
        );

        $eval = (new DriverEligibilityService())->evaluate($user);
        $this->assertFalse($eval['capabilities']['can_access_dashboard']);
        $this->assertFalse($eval['capabilities']['can_apply_professional_hire']);
    }

    public function test_commercial_feature_gates_are_disabled_by_default_and_use_kobo_precision(): void
    {
        [$user] = $this->makeDriverWithDocs(
            ['has_vehicle' => false],
            [['document_type' => 'drivers_license']],
            true
        );

        $service = new DriverEligibilityService();
        $appQuote = $service->commercialRequirementForActivity($user, 'open_job_application');
        $contractQuote = $service->commercialRequirementForActivity($user, 'direct_contract_acceptance');

        $this->assertFalse($appQuote['fee_enabled']);
        $this->assertEquals(15000, $appQuote['fee_kobo']);
        $this->assertEquals(0, $appQuote['charge_kobo']);
        $this->assertFalse($appQuote['waived_by_ride_subscription']);

        $this->assertFalse($contractQuote['fee_enabled']);
        $this->assertEquals(100000, $contractQuote['fee_kobo']);
        $this->assertEquals(0, $contractQuote['charge_kobo']);
    }

    public function test_webhook_rejects_invalid_signature_unsupported_currency_and_amount_mismatch(): void
    {
        config(['services.paystack.secret_key' => 'test_secret_key_123']);

        $payload = json_encode([
            'event' => 'charge.success',
            'data' => ['reference' => 'ref_123', 'currency' => 'NGN', 'amount' => 500000],
        ]);

        // Invalid signature -> 401
        $this->call('POST', '/api/webhooks/payment', [], [], [], [
            'CONTENT_TYPE' => 'application/json',
            'HTTP_X_PAYSTACK_SIGNATURE' => 'bad_sig',
        ], $payload)->assertStatus(401);

        // Unsupported currency -> 422
        $usdPayload = json_encode([
            'event' => 'charge.success',
            'data' => ['reference' => 'ref_123', 'currency' => 'USD', 'amount' => 500000],
        ]);
        $usdSig = hash_hmac('sha512', $usdPayload, 'test_secret_key_123');
        $this->call('POST', '/api/webhooks/payment', [], [], [], [
            'CONTENT_TYPE' => 'application/json',
            'HTTP_X_PAYSTACK_SIGNATURE' => $usdSig,
        ], $usdPayload)->assertStatus(422);

        // Amount mismatch -> 422
        $user = User::factory()->create();
        Payment::create([
            'user_id' => $user->id,
            'reference' => 'ref_mismatch',
            'provider' => 'paystack',
            'purpose' => 'wallet_topup',
            'amount' => 5000,
            'currency' => 'NGN',
            'status' => 'pending',
        ]);
        $badAmtPayload = json_encode([
            'event' => 'charge.success',
            'data' => ['reference' => 'ref_mismatch', 'currency' => 'NGN', 'amount' => 100000],
        ]);
        $badAmtSig = hash_hmac('sha512', $badAmtPayload, 'test_secret_key_123');
        $this->call('POST', '/api/webhooks/payment', [], [], [], [
            'CONTENT_TYPE' => 'application/json',
            'HTTP_X_PAYSTACK_SIGNATURE' => $badAmtSig,
        ], $badAmtPayload)->assertStatus(422);
    }

    public function test_private_document_access_denies_other_users_and_allows_owner_and_admin(): void
    {
        Storage::fake('local');
        Storage::disk('local')->put('docs/private_id.jpg', 'fake-image-bytes');

        [$ownerUser, $ownerDriver] = $this->makeDriverWithDocs([], [
            ['document_type' => 'government_id', 'file_path' => 'docs/private_id.jpg'],
        ]);
        $doc = $ownerDriver->documents()->first();

        [$otherUser] = $this->makeDriverWithDocs();
        $adminRole = Role::firstOrCreate(['slug' => 'admin'], ['name' => 'Admin']);
        $admin = User::factory()->create(['role_id' => $adminRole->id, 'is_active' => true]);

        $url = "/api/drivers/{$ownerDriver->id}/documents/{$doc->id}/file";

        $this->actingAs($otherUser, 'sanctum')->get($url)->assertStatus(403);
        $this->actingAs($ownerUser, 'sanctum')->get($url)->assertStatus(200);
        $this->actingAs($admin, 'sanctum')->get($url)->assertStatus(200);
    }

    public function test_covert_sos_does_not_falsely_claim_pin_verified_when_unconfigured(): void
    {
        [$user] = $this->makeDriverWithDocs();

        $res = $this->actingAs($user, 'sanctum')->postJson('/api/emergency/covert-alert', [
            'latitude' => 6.5244,
            'longitude' => 3.3792,
            'pin' => '1234',
        ]);

        $res->assertStatus(200)
            ->assertJson([
                'success' => true,
                'delivery_status' => 'recorded',
                'duress_pin_verified' => false,
            ]);
    }

    public function test_simulated_copilot_demand_radar_is_explicitly_marked_experimental(): void
    {
        $radar = (new OgaCopilotService())->getDemandRadar();
        $this->assertTrue($radar['is_simulated']);
        $this->assertEquals('experimental_static', $radar['mode']);
    }
}
