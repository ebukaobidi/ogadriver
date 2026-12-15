<?php

namespace Tests\Feature;

use App\Models\Booking;
use App\Models\Driver;
use App\Models\DriverDocument;
use App\Models\Hirer;
use App\Models\Role;
use App\Models\Subscription;
use App\Models\TransportJob;
use App\Models\User;
use App\Models\Wallet;
use App\Services\DriverEligibilityService;
use App\Support\Money;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

/**
 * Phase 02B Consolidation & Commercial Acceptance Regression Suite.
 */
class Phase02BConsolidationTest extends TestCase
{
    use RefreshDatabase;

    protected function makeRole(string $slug): Role
    {
        return Role::firstOrCreate(
            ['slug' => $slug],
            ['name' => ucfirst($slug), 'description' => $slug]
        );
    }

    protected function makeDriver(array $overrides = []): array
    {
        $role = $this->makeRole('driver');
        $user = User::create([
            'name' => $overrides['name'] ?? 'Phase02B Driver',
            'email' => $overrides['email'] ?? uniqid('p02b_drv_') . '@example.test',
            'phone' => $overrides['phone'] ?? ('+23480' . random_int(10000000, 99999999)),
            'password' => bcrypt('password'),
            'role_id' => $role->id,
            'is_active' => $overrides['is_active'] ?? true,
        ]);

        $driver = Driver::create(array_merge([
            'user_id' => $user->id,
            'status' => 'active',
            'has_vehicle' => false,
            'is_verified' => false,
            'is_online' => false,
        ], $overrides['driver'] ?? []));

        $wallet = Wallet::create([
            'user_id' => $user->id,
            'balance' => $overrides['balance'] ?? 0,
            'available_balance' => $overrides['balance'] ?? 0,
            'currency' => 'NGN',
            'status' => 'active',
        ]);

        return [$user, $driver, $wallet];
    }

    public function test_money_helper_exact_kobo_precision_without_float_drift(): void
    {
        $this->assertSame(0, Money::toKobo(0));
        $this->assertSame(15000, Money::toKobo('150.00'));
        $this->assertSame(100000, Money::toKobo('1,000.00'));
        $this->assertSame(500000, Money::toKobo(5000));
        $this->assertSame(1999, Money::toKobo('19.99'));
        $this->assertSame(1235, Money::toKobo('12.345')); // half-up
        $this->assertSame('150.00', Money::koboToDecimalString(15000));
        $this->assertSame('₦5,000.00', Money::formatNgn(500000));
    }

    public function test_vehicle_ownership_alone_never_infers_dual_service_preference(): void
    {
        [$user, $driver] = $this->makeDriver([
            'driver' => ['has_vehicle' => true, 'operative_preferences' => null],
        ]);

        $eval = app(DriverEligibilityService::class)->evaluate($user);

        $this->assertSame('unconfigured', $eval['category']);
        $this->assertFalse($eval['capabilities']['can_apply_professional_hire']);
        $this->assertFalse($eval['capabilities']['can_accept_ride']);
    }

    public function test_job_apply_endpoint_enforces_backend_hire_eligibility(): void
    {
        [$driverUser] = $this->makeDriver(['driver' => ['has_vehicle' => false]]);
        $hirerRole = $this->makeRole('hirer');
        $hirerUser = User::create([
            'name' => 'Test Hirer',
            'email' => uniqid('hirer_') . '@example.test',
            'phone' => '+23480' . random_int(10000000, 99999999),
            'password' => bcrypt('password'),
            'role_id' => $hirerRole->id,
            'is_active' => true,
        ]);
        $hirer = Hirer::create(['user_id' => $hirerUser->id]);
        $job = TransportJob::create([
            'hirer_id' => $hirer->id,
            'title' => 'Executive Driver Needed',
            'description' => 'Full-time executive chauffeur',
            'vehicle_type' => 'sedan',
            'pickup_location' => 'Victoria Island, Lagos',
            'pickup_latitude' => 6.4281,
            'pickup_longitude' => 3.4219,
            'pickup_time' => now()->addDay(),
            'dropoff_location' => 'Ikoyi, Lagos',
            'dropoff_latitude' => 6.4541,
            'dropoff_longitude' => 3.4346,
            'start_date' => now()->addDay(),
            'amount' => 150000,
            'budget' => 150000,
            'status' => 'published',
        ]);

        $response = $this->actingAs($driverUser, 'sanctum')
            ->postJson("/api/jobs/{$job->id}/apply", []);

        $response->assertStatus(403)
            ->assertJsonPath('error_code', 'HIRE_ELIGIBILITY_REQUIRED');
    }

    public function test_booking_accept_and_toggle_online_enforce_ride_eligibility(): void
    {
        [$driverUser, $driver] = $this->makeDriver();
        $driver->forceFill(['has_vehicle' => true, 'service_mode' => 'both'])->save();
        $hirerRole = $this->makeRole('hirer');
        $hirerUser = User::create([
            'name' => 'Ride Hirer',
            'email' => uniqid('rhirer_') . '@example.test',
            'phone' => '+23480' . random_int(10000000, 99999999),
            'password' => bcrypt('password'),
            'role_id' => $hirerRole->id,
            'is_active' => true,
        ]);
        $hirer = Hirer::create(['user_id' => $hirerUser->id]);
        $booking = Booking::create([
            'hirer_id' => $hirer->id,
            'title' => 'Lekki to VI Ride',
            'vehicle_type' => 'sedan',
            'booking_mode' => 'open_ride',
            'booking_type' => 'hourly',
            'status' => 'pending',
            'pickup_location' => 'Lekki Phase 1',
            'pickup_latitude' => 6.4474,
            'pickup_longitude' => 3.4723,
            'dropoff_location' => 'VI',
            'dropoff_latitude' => 6.4281,
            'dropoff_longitude' => 3.4219,
            'pickup_time' => now(),
            'start_date' => now(),
            'end_date' => now()->addHour(),
            'amount' => 4500,
            'agreed_rate' => 4500,
            'agreed_price' => 4500,
            'rate' => 4500,
            'total_amount' => 4500,
        ]);

        $acceptRes = $this->actingAs($driverUser, 'sanctum')
            ->postJson("/api/bookings/{$booking->id}/accept");
        $acceptRes->assertStatus(403);
        $this->assertSame('RIDE_ELIGIBILITY_REQUIRED', $acceptRes->json('error_code'), $acceptRes->getContent());

        $onlineRes = $this->actingAs($driverUser, 'sanctum')
            ->postJson("/api/drivers/{$driver->id}/toggle-online", ['is_online' => true]);
        $onlineRes->assertStatus(403)
            ->assertJsonPath('error_code', 'RIDE_ELIGIBILITY_REQUIRED');

        // Going offline must remain allowed
        $offlineRes = $this->actingAs($driverUser, 'sanctum')
            ->postJson("/api/drivers/{$driver->id}/toggle-online", ['is_online' => false]);
        $offlineRes->assertStatus(200);
    }

    public function test_commercial_acceptance_scenarios_a_through_h_and_cross_service_fairness(): void
    {
        [$user, $driver] = $this->makeDriver([
            'balance' => 200, // NGN 200 (20,000 kobo)
        ]);
        $driver->forceFill([
            'has_vehicle' => true,
            'biometric_verified' => true,
        ])->save();

        \App\Models\Guarantor::create([
            'driver_id' => $driver->id,
            'full_name' => 'Verified Guarantor',
            'phone_number' => '+2348099999999',
            'email' => 'guarantor@example.test',
            'employment_type' => 'corporate_employee',
            'id_type' => 'nin',
            'id_number' => '12345678901',
            'relationship' => 'Uncle',
            'occupation' => 'Engineer',
            'address' => '10 Adeola Odeku, VI, Lagos',
            'residential_address' => '10 Adeola Odeku, VI, Lagos',
            'is_verified' => true,
        ]);

        DriverDocument::create([
            'driver_id' => $driver->id,
            'document_type' => 'drivers_license',
            'file_path' => 'driver-documents/lic.jpg',
            'status' => 'verified',
            'is_verified' => true,
            'expiry_date' => now()->addYear(),
        ]);
        DriverDocument::create([
            'driver_id' => $driver->id,
            'document_type' => 'vehicle_registration',
            'file_path' => 'driver-documents/veh.jpg',
            'status' => 'verified',
            'is_verified' => true,
            'expiry_date' => now()->addYear(),
        ]);
        Subscription::create([
            'user_id' => $user->id,
            'type' => 'driver_monthly',
            'status' => 'active',
            'starts_at' => now()->subDay(),
            'ends_at' => now()->addDays(29),
            'amount' => 6000,
        ]);

        $svc = app(DriverEligibilityService::class);

        // Gates disabled by default -> zero effective charge in production until owner approves
        $hireQuote = $svc->commercialRequirementForActivity($user, 'open_job_application', 'dual_service');
        $this->assertTrue($hireQuote['eligible']);
        $this->assertSame(15000, $hireQuote['fee_kobo']);
        $this->assertSame(0, $hireQuote['charge_kobo']);
        $this->assertFalse($hireQuote['fee_enabled']);
        // Cross-service fairness: Active Ride subscription NEVER waives Hire fees
        $this->assertFalse($hireQuote['waived_by_ride_subscription']);
        $this->assertSame(500000, $hireQuote['min_deposit_kobo']);

        // Direct contract quote: NGN 1,000 (100,000 kobo), not waived by Ride sub
        $contractQuote = $svc->commercialRequirementForActivity($user, 'direct_contract_acceptance', 'dual_service');
        $this->assertSame(100000, $contractQuote['fee_kobo']);
        $this->assertFalse($contractQuote['waived_by_ride_subscription']);

        // Daily ride access: already covered by active monthly Ride subscription -> 0 charge
        $rideQuote = $svc->commercialRequirementForActivity($user, 'daily_ride_access', 'dual_service');
        $this->assertTrue($rideQuote['already_active']);
        $this->assertSame(0, $rideQuote['charge_kobo']);
    }

    public function test_sensitive_document_upload_uses_private_local_disk_and_dry_run_migration(): void
    {
        Storage::fake('local');
        Storage::fake('public');

        [$user, $driver] = $this->makeDriver();
        $file = UploadedFile::fake()->create('id_card.pdf', 12, 'application/pdf');

        $res = $this->actingAs($user, 'sanctum')
            ->postJson("/api/drivers/{$driver->id}/documents", [
                'document_type' => 'drivers_license',
                'expiry_date' => now()->addYear()->toDateString(),
                'file' => $file,
            ]);

        $this->assertSame(201, $res->status(), $res->getContent());
        $doc = DriverDocument::where('driver_id', $driver->id)->where('document_type', 'drivers_license')->firstOrFail();
        Storage::disk('local')->assertExists($doc->file_path);
        Storage::disk('public')->assertMissing($doc->file_path);
        $this->assertStringContainsString("/api/drivers/{$driver->id}/documents/{$doc->id}/download", (string) $res->json('data.file_url'));

        // Synthetic historical public file dry-run migration test
        Storage::disk('public')->put('driver-documents/legacy_nin.jpg', 'synthetic-nin-bytes');
        DriverDocument::create([
            'driver_id' => $driver->id,
            'document_type' => 'nin_slip',
            'file_path' => 'driver-documents/legacy_nin.jpg',
            'expiry_date' => now()->addYear(),
            'status' => 'pending',
        ]);

        $exitCode = Artisan::call('app:migrate-private-documents', ['--dry-run' => true]);
        $this->assertSame(0, $exitCode);
        Storage::disk('local')->assertMissing('driver-documents/legacy_nin.jpg');
        Storage::disk('public')->assertExists('driver-documents/legacy_nin.jpg');
    }
}
