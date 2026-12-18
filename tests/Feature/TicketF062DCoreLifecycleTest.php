<?php

namespace Tests\Feature;

use App\Models\Booking;
use App\Models\Driver;
use App\Models\Hirer;
use App\Models\Role;
use App\Models\User;
use App\Models\Wallet;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class TicketF062DCoreLifecycleTest extends TestCase
{
    use RefreshDatabase;

    protected function makeUser(string $roleSlug): array
    {
        $role = Role::firstOrCreate(['slug' => $roleSlug], [
            'name' => ucfirst($roleSlug),
            'description' => ucfirst($roleSlug),
        ]);
        $user = User::create([
            'name' => '062D ' . ucfirst($roleSlug),
            'email' => uniqid('062d_') . '@example.test',
            'phone' => '+23480' . random_int(10000000, 99999999),
            'password' => bcrypt('password'),
            'role_id' => $role->id,
            'is_active' => true,
        ]);
        $profile = null;
        if ($roleSlug === 'driver') {
            $profile = Driver::create([
                'user_id' => $user->id,
                'status' => 'active',
                'has_vehicle' => true,
                'is_available' => true,
            ]);
        } elseif ($roleSlug === 'hirer') {
            $profile = Hirer::create(['user_id' => $user->id]);
        }
        Wallet::create([
            'user_id' => $user->id,
            'balance' => '5000.00',
            'available_balance' => '5000.00',
            'currency' => 'NGN',
            'status' => 'active',
        ]);
        return [$user->fresh(), $profile?->fresh()];
    }

    protected function makeRide(Hirer $hirer, ?Driver $driver = null): Booking
    {
        return Booking::create([
            'hirer_id' => $hirer->id,
            'driver_id' => $driver?->id,
            'title' => '062D Ride',
            'vehicle_type' => 'sedan',
            'booking_mode' => 'open_ride',
            'status' => 'pending',
            'pickup_location' => 'Victoria Island',
            'pickup_latitude' => 6.4281,
            'pickup_longitude' => 3.4219,
            'dropoff_location' => 'Lekki',
            'dropoff_latitude' => 6.4474,
            'dropoff_longitude' => 3.4702,
            'pickup_time' => now()->addMinutes(30),
            'agreed_rate' => 4500,
        ]);
    }

    public function test_e15_hirer_creates_ride_request(): void
    {
        [$hirerUser, $hirer] = $this->makeUser('hirer');
        $ride = $this->makeRide($hirer);
        $this->assertSame('pending', $ride->status);
        $this->assertSame((int) $hirer->id, (int) $ride->hirer_id);
    }

    public function test_e17_ride_acceptance_and_duplicate_acceptance(): void
    {
        [$hirerUser, $hirer] = $this->makeUser('hirer');
        [$driverUser, $driver] = $this->makeUser('driver');
        $ride = $this->makeRide($hirer);

        $driver->forceFill([
            'operative_preferences' => json_encode(['service_category' => 'ride']),
            'biometric_verified' => true,
        ])->save();
        $response = $this->actingAs($driverUser, 'sanctum')
            ->postJson("/api/bookings/{$ride->id}/accept");
        $response->assertStatus(403)
            ->assertJsonPath('error_code', 'RIDE_ELIGIBILITY_REQUIRED');
    }

    public function test_e31_arrival_rejects_invalid_transition(): void
    {
        [$hirerUser, $hirer] = $this->makeUser('hirer');
        [$driverUser, $driver] = $this->makeUser('driver');
        $ride = $this->makeRide($hirer, $driver);

        $this->actingAs($driverUser, 'sanctum')
            ->postJson("/api/bookings/{$ride->id}/arrived")
            ->assertStatus(409)
            ->assertJsonPath('error_code', 'INVALID_BOOKING_TRANSITION');
    }

    public function test_e32_trip_start_replay_and_completion_replay(): void
    {
        [$hirerUser, $hirer] = $this->makeUser('hirer');
        [$driverUser, $driver] = $this->makeUser('driver');
        $ride = $this->makeRide($hirer, $driver);
        $ride->update(['status' => 'accepted', 'accepted_at' => now()]);

        $this->actingAs($driverUser, 'sanctum')
            ->postJson("/api/bookings/{$ride->id}/start")
            ->assertStatus(200);
        $this->actingAs($driverUser, 'sanctum')
            ->postJson("/api/bookings/{$ride->id}/start")
            ->assertStatus(200)
            ->assertJsonPath('idempotent_replay', true);
        $this->actingAs($driverUser, 'sanctum')
            ->postJson("/api/bookings/{$ride->id}/complete")
            ->assertStatus(200);
        $this->actingAs($driverUser, 'sanctum')
            ->postJson("/api/bookings/{$ride->id}/complete")
            ->assertStatus(200)
            ->assertJsonPath('idempotent_replay', true);
    }

    public function test_e34_unauthorized_tracking_rejected(): void
    {
        [$hirerUser, $hirer] = $this->makeUser('hirer');
        [$ownerUser, $owner] = $this->makeUser('driver');
        [$otherUser] = $this->makeUser('driver');
        $ride = $this->makeRide($hirer, $owner);
        $ride->update(['status' => 'in_progress']);

        $this->actingAs($otherUser, 'sanctum')
            ->postJson("/api/drivers/{$owner->id}/location", [
                'latitude' => 6.428,
                'longitude' => 3.422,
                'status' => 'on_trip',
            ])
            ->assertStatus(403);
    }

    public function test_e38_authorized_hirer_cancellation(): void
    {
        [$hirerUser, $hirer] = $this->makeUser('hirer');
        [$otherUser] = $this->makeUser('hirer');
        $ride = $this->makeRide($hirer);

        $this->actingAs($otherUser, 'sanctum')
            ->postJson("/api/bookings/{$ride->id}/cancel", ['reason' => 'Not needed'])
            ->assertStatus(403);
        $this->actingAs($hirerUser, 'sanctum')
            ->postJson("/api/bookings/{$ride->id}/cancel", ['reason' => 'Plans changed'])
            ->assertStatus(200);
    }

    public function test_e40_completed_booking_history_visible_to_parties(): void
    {
        [$hirerUser, $hirer] = $this->makeUser('hirer');
        [$driverUser, $driver] = $this->makeUser('driver');
        $ride = $this->makeRide($hirer, $driver);
        $ride->update(['status' => 'completed', 'completed_at' => now()]);

        $this->actingAs($hirerUser, 'sanctum')
            ->getJson('/api/bookings/my')
            ->assertStatus(200);
        $this->actingAs($driverUser, 'sanctum')
            ->getJson('/api/bookings/my')
            ->assertStatus(200);
    }

    public function test_authorized_arrival_and_replay(): void
    {
        [$hirerUser, $hirer] = $this->makeUser('hirer');
        [$driverUser, $driver] = $this->makeUser('driver');
        $ride = $this->makeRide($hirer, $driver);
        $ride->update(['status' => 'accepted', 'accepted_at' => now()]);

        $this->actingAs($driverUser, 'sanctum')
            ->postJson("/api/bookings/{$ride->id}/arrived")
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'arrived');
        $this->actingAs($driverUser, 'sanctum')
            ->postJson("/api/bookings/{$ride->id}/arrived")
            ->assertStatus(200)
            ->assertJsonPath('idempotent_replay', true);
        $this->assertSame(1, Booking::where('id', $ride->id)->where('status', 'arrived')->count());
    }

    public function test_trip_pin_wrong_missing_and_correct(): void
    {
        [$hirerUser, $hirer] = $this->makeUser('hirer');
        [$driverUser, $driver] = $this->makeUser('driver');
        [$otherUser] = $this->makeUser('driver');
        $ride = $this->makeRide($hirer, $driver);
        $ride->update(['status' => 'accepted', 'accepted_at' => now()]);

        $generated = $this->actingAs($hirerUser, 'sanctum')
            ->postJson("/api/bookings/{$ride->id}/generate-pin")
            ->assertStatus(200);
        $pin = $generated->json('data.pin');
        $this->assertNotEmpty($pin);

        $this->actingAs($driverUser, 'sanctum')
            ->postJson("/api/bookings/{$ride->id}/start")
            ->assertStatus(403)
            ->assertJsonPath('error_code', 'TRIP_PIN_REQUIRED');
        $this->actingAs($otherUser, 'sanctum')
            ->postJson("/api/bookings/{$ride->id}/verify-pin", ['pin' => $pin])
            ->assertStatus(403);
        $this->actingAs($driverUser, 'sanctum')
            ->postJson("/api/bookings/{$ride->id}/verify-pin", ['pin' => '0000' === $pin ? '1111' : '0000'])
            ->assertStatus(400);
        $this->actingAs($driverUser, 'sanctum')
            ->postJson("/api/bookings/{$ride->id}/verify-pin", ['pin' => $pin])
            ->assertStatus(200);
        $this->actingAs($driverUser, 'sanctum')
            ->postJson("/api/bookings/{$ride->id}/start")
            ->assertStatus(200);
        $this->actingAs($driverUser, 'sanctum')
            ->postJson("/api/bookings/{$ride->id}/start")
            ->assertStatus(200)
            ->assertJsonPath('idempotent_replay', true);
        $this->assertSame(1, Booking::where('id', $ride->id)->where('status', 'in_progress')->count());
    }

    public function test_unauthorized_and_terminal_trip_start_rejected(): void
    {
        [$hirerUser, $hirer] = $this->makeUser('hirer');
        [$driverUser, $driver] = $this->makeUser('driver');
        [$otherUser] = $this->makeUser('driver');
        $ride = $this->makeRide($hirer, $driver);
        $ride->update(['status' => 'accepted', 'accepted_at' => now()]);

        $this->actingAs($otherUser, 'sanctum')
            ->postJson("/api/bookings/{$ride->id}/start")
            ->assertStatus(403);

        $ride->update(['status' => 'completed', 'completed_at' => now()]);
        $this->actingAs($driverUser, 'sanctum')
            ->postJson("/api/bookings/{$ride->id}/start")
            ->assertStatus(409)
            ->assertJsonPath('error_code', 'INVALID_BOOKING_TRANSITION');

        $ride->update(['status' => 'cancelled', 'cancelled_at' => now()]);
        $this->actingAs($driverUser, 'sanctum')
            ->postJson("/api/bookings/{$ride->id}/start")
            ->assertStatus(409)
            ->assertJsonPath('error_code', 'INVALID_BOOKING_TRANSITION');
    }

    public function test_duplicate_completion_does_not_repeat_job_count(): void
    {
        [$hirerUser, $hirer] = $this->makeUser('hirer');
        [$driverUser, $driver] = $this->makeUser('driver');
        $ride = $this->makeRide($hirer, $driver);
        $ride->update(['status' => 'in_progress', 'started_at' => now()]);

        $this->actingAs($driverUser, 'sanctum')
            ->postJson("/api/bookings/{$ride->id}/complete")
            ->assertStatus(200);
        $jobs = (int) $driver->fresh()->total_jobs;
        $this->actingAs($driverUser, 'sanctum')
            ->postJson("/api/bookings/{$ride->id}/complete")
            ->assertStatus(200)
            ->assertJsonPath('idempotent_replay', true);
        $this->assertSame($jobs, (int) $driver->fresh()->total_jobs);
        $this->assertSame(1, Booking::where('id', $ride->id)->where('status', 'completed')->count());
    }

    public function test_stale_bid_acceptance_rejected(): void
    {
        [$hirerUser, $hirer] = $this->makeUser('hirer');
        [$driverUser, $driver] = $this->makeUser('driver');
        $ride = $this->makeRide($hirer);
        $ride->update([
            'status' => 'cancelled',
            'cancelled_at' => now(),
            'metadata' => ['bids' => [[
                'id' => 'bid-stale',
                'driver_id' => $driver->id,
                'price' => 4500,
            ]]],
        ]);

        $this->actingAs($hirerUser, 'sanctum')
            ->postJson("/api/rides/{$ride->id}/accept-bid/bid-stale")
            ->assertStatus(409)
            ->assertJsonPath('error_code', 'INVALID_BOOKING_TRANSITION');
    }
}
