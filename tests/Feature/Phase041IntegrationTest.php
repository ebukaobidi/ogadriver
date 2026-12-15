<?php

namespace Tests\Feature;

use App\Models\Booking;
use App\Models\Driver;
use App\Models\Hirer;
use App\Models\Role;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * Phase 04.1 Backend Integration & Schedule-Aware Endpoint Regression Suite.
 */
class Phase041IntegrationTest extends TestCase
{
    use RefreshDatabase;

    protected function makeUser(string $roleSlug): User
    {
        $role = Role::firstOrCreate(
            ['slug' => $roleSlug],
            ['name' => ucfirst($roleSlug), 'description' => $roleSlug]
        );

        return User::create([
            'name' => 'P041 ' . ucfirst($roleSlug),
            'email' => uniqid('p041_' . $roleSlug . '_') . '@example.test',
            'phone' => '+23480' . random_int(10000000, 99999999),
            'password' => bcrypt('password'),
            'role_id' => $role->id,
            'is_active' => true,
        ]);
    }

    public function test_update_service_preference_endpoint_persists_category_and_blocks_cross_account_access(): void
    {
        $owner = $this->makeUser('driver');
        $other = $this->makeUser('driver');
        $driver = Driver::create(['user_id' => $owner->id, 'status' => 'active', 'has_vehicle' => true]);
        Driver::create(['user_id' => $other->id, 'status' => 'active', 'has_vehicle' => false]);

        // Cross-account denied
        $this->actingAs($other, 'sanctum')
            ->putJson("/api/drivers/{$driver->id}/service-preference", ['service_category' => 'ride'])
            ->assertStatus(403);

        // Owner allowed and persisted
        $res = $this->actingAs($owner, 'sanctum')
            ->putJson("/api/drivers/{$driver->id}/service-preference", ['service_category' => 'dual_service']);

        $res->assertStatus(200)
            ->assertJsonPath('data.service_category', 'dual_service')
            ->assertJsonPath('data.eligibility.category', 'dual_service');
    }

    public function test_booking_accept_endpoint_returns_409_on_overlapping_schedule_conflict(): void
    {
        $driverUser = $this->makeUser('driver');
        $driver = Driver::create(['user_id' => $driverUser->id, 'status' => 'active', 'has_vehicle' => true]);
        $driver->forceFill(['has_vehicle' => true, 'service_mode' => 'both'])->save();

        $hirerUser = $this->makeUser('hirer');
        $hirer = Hirer::create(['user_id' => $hirerUser->id]);

        // Existing accepted booking overlapping [now+1h, now+3h]
        Booking::create([
            'hirer_id' => $hirer->id,
            'driver_id' => $driver->id,
            'title' => 'Existing Committed Trip',
            'vehicle_type' => 'sedan',
            'booking_mode' => 'open_ride',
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
            'agreed_rate' => 10000,
        ]);

        // Conflicting pending booking at now+2h
        $conflicting = Booking::create([
            'hirer_id' => $hirer->id,
            'title' => 'Overlapping Ride Request',
            'vehicle_type' => 'sedan',
            'booking_mode' => 'open_ride',
            'status' => 'pending',
            'pickup_location' => 'Lekki',
            'pickup_latitude' => 6.4474,
            'pickup_longitude' => 3.4723,
            'dropoff_location' => 'VI',
            'dropoff_latitude' => 6.4281,
            'dropoff_longitude' => 3.4219,
            'pickup_time' => now()->addHours(2),
            'start_date' => now()->addHours(2),
            'end_date' => now()->addHours(4),
            'agreed_rate' => 8000,
        ]);

        $this->actingAs($driverUser, 'sanctum')
            ->postJson("/api/bookings/{$conflicting->id}/accept")
            ->assertStatus(409)
            ->assertJsonPath('error_code', 'SCHEDULE_CONFLICT');
    }
}
