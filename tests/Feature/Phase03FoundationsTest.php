<?php

namespace Tests\Feature;

use App\Models\Booking;
use App\Models\Driver;
use App\Models\DriverDocument;
use App\Models\Hirer;
use App\Models\Role;
use App\Models\Subscription;
use App\Models\User;
use App\Services\DriverEligibilityService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

/**
 * Phase 03 Foundational Corrections Regression Suite.
 */
class Phase03FoundationsTest extends TestCase
{
    use RefreshDatabase;

    protected function makeUser(string $roleSlug): User
    {
        $role = Role::firstOrCreate(
            ['slug' => $roleSlug],
            ['name' => ucfirst($roleSlug), 'description' => $roleSlug]
        );

        return User::create([
            'name' => 'P03 ' . ucfirst($roleSlug),
            'email' => uniqid('p03_' . $roleSlug . '_') . '@example.test',
            'phone' => '+23480' . random_int(10000000, 99999999),
            'password' => bcrypt('password'),
            'role_id' => $role->id,
            'is_active' => true,
        ]);
    }

    public function test_operative_preferences_column_persists_service_category_without_vehicle_inference(): void
    {
        $user = $this->makeUser('driver');
        $driver = Driver::create([
            'user_id' => $user->id,
            'status' => 'active',
            'has_vehicle' => true,
        ]);

        // Persisted nullable JSON column
        $driver->forceFill([
            'operative_preferences' => ['service_category' => 'professional_hire'],
        ])->save();

        $driver->refresh();
        $eval = app(DriverEligibilityService::class)->evaluate($user->fresh());

        $this->assertSame('professional_hire', $eval['category']);
        $this->assertFalse($eval['capabilities']['can_activate_ride_access']);
    }

    public function test_expanded_assignment_conflict_blocks_accepted_and_funded_bookings(): void
    {
        $driverUser = $this->makeUser('driver');
        $driver = Driver::create(['user_id' => $driverUser->id, 'status' => 'active', 'has_vehicle' => true]);
        $hirerUser = $this->makeUser('hirer');
        $hirer = Hirer::create(['user_id' => $hirerUser->id]);

        Booking::create([
            'hirer_id' => $hirer->id,
            'driver_id' => $driver->id,
            'title' => 'Committed Executive Booking',
            'vehicle_type' => 'sedan',
            'booking_mode' => 'direct',
            'status' => 'accepted',
            'pickup_location' => 'VI',
            'pickup_latitude' => 6.4281,
            'pickup_longitude' => 3.4219,
            'dropoff_location' => 'Ikoyi',
            'dropoff_latitude' => 6.4541,
            'dropoff_longitude' => 3.4346,
            'pickup_time' => now()->addHour(),
            'start_date' => now()->addHour(),
            'end_date' => now()->addHours(3),
            'agreed_rate' => 15000,
        ]);

        $svc = app(DriverEligibilityService::class);
        $this->assertTrue($svc->hasActiveAssignment($driver->id));
    }

    public function test_subscription_rejects_unrecognized_payment_status(): void
    {
        $user = $this->makeUser('driver');
        Subscription::create([
            'user_id' => $user->id,
            'type' => 'driver_monthly',
            'status' => 'active',
            'payment_method' => 'unverified',
            'starts_at' => now()->subDay(),
            'ends_at' => now()->addDays(29),
            'amount' => 6000,
        ]);

        $this->assertFalse(app(DriverEligibilityService::class)->hasActiveRideSubscription($user));
    }

    public function test_private_document_migration_execute_and_dual_copy_cleanup_on_synthetic_files(): void
    {
        Storage::fake('local');
        Storage::fake('public');

        $user = $this->makeUser('driver');
        $driver = Driver::create(['user_id' => $user->id, 'status' => 'active']);

        // Case 1: Only on public disk -> execute copies to local and verifies SHA-256
        Storage::disk('public')->put('driver-documents/p03_lic.pdf', 'synthetic-license-bytes');
        DriverDocument::create([
            'driver_id' => $driver->id,
            'document_type' => 'drivers_license',
            'file_path' => 'driver-documents/p03_lic.pdf',
            'expiry_date' => now()->addYear(),
            'status' => 'pending',
        ]);

        // Case 2: Dual copy (both public and local with identical bytes) -> execute --delete-source cleans public
        Storage::disk('public')->put('driver-documents/p03_nin.pdf', 'synthetic-nin-bytes');
        Storage::disk('local')->put('driver-documents/p03_nin.pdf', 'synthetic-nin-bytes');
        DriverDocument::create([
            'driver_id' => $driver->id,
            'document_type' => 'nin_slip',
            'file_path' => 'driver-documents/p03_nin.pdf',
            'expiry_date' => now()->addYear(),
            'status' => 'pending',
        ]);

        $exitCode = Artisan::call('app:migrate-private-documents', [
            '--execute' => true,
            '--delete-source' => true,
        ]);

        $this->assertSame(0, $exitCode);
        Storage::disk('local')->assertExists('driver-documents/p03_lic.pdf');
        Storage::disk('public')->assertMissing('driver-documents/p03_lic.pdf');
        Storage::disk('local')->assertExists('driver-documents/p03_nin.pdf');
        Storage::disk('public')->assertMissing('driver-documents/p03_nin.pdf');
    }
}
