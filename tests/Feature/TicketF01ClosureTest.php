<?php

namespace Tests\Feature;

use App\Models\Booking;
use App\Models\Driver;
use App\Models\DriverDocument;
use App\Models\Guarantor;
use App\Models\Hirer;
use App\Models\Role;
use App\Models\Transaction;
use App\Models\User;
use App\Models\Wallet;
use App\Services\CommercialTransactionService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/**
 * Ticket F01-C — Direct Contract Closure Tests (F01-13 Revoked Qualification,
 * F01-15 Inactive Wallet, Positive Allowlist, Unassigned Offer Rejection, Post-Commit Side Effects).
 */
class TicketF01ClosureTest extends TestCase
{
    use RefreshDatabase;

    protected function makeQualifiedDriver(float $totalNgn = 3000, float $availNgn = 1500, string $walletStatus = 'active'): array
    {
        $role = Role::firstOrCreate(['slug' => 'driver'], ['name' => 'Driver', 'description' => 'Driver']);
        $user = User::create([
            'name' => 'F01C Driver',
            'email' => uniqid('f01c_drv_') . '@example.test',
            'phone' => '+23480' . random_int(10000000, 99999999),
            'password' => bcrypt('password'),
            'role_id' => $role->id,
            'is_active' => true,
        ]);
        $driver = Driver::create(['user_id' => $user->id, 'status' => 'active', 'has_vehicle' => false, 'is_available' => true]);
        $driver->forceFill([
            'biometric_verified' => true,
            'operative_preferences' => json_encode(['service_category' => 'professional_hire']),
        ])->save();

        $licence = DriverDocument::create([
            'driver_id' => $driver->id, 'document_type' => 'drivers_license', 'file_path' => 'driver-documents/lic.pdf',
            'status' => 'approved', 'is_verified' => true, 'expiry_date' => now()->addYear(),
        ]);
        Guarantor::create([
            'driver_id' => $driver->id, 'full_name' => 'G', 'phone_number' => '+2348099999999', 'email' => 'g@example.test',
            'employment_type' => 'corporate_employee', 'id_type' => 'nin', 'id_number' => '12345678901', 'is_verified' => true,
        ]);
        $wallet = Wallet::create([
            'user_id' => $user->id, 'balance' => $totalNgn, 'available_balance' => $availNgn,
            'currency' => 'NGN',
        ]);
        if ($walletStatus !== 'active') {
            $wallet->delete();
        }

        return [$user->fresh(), $driver->fresh(), $wallet->fresh(), $licence];
    }

    protected function makeOffer(?int $driverId, string $mode = 'direct'): Booking
    {
        $hRole = Role::firstOrCreate(['slug' => 'hirer'], ['name' => 'Hirer', 'description' => 'Hirer']);
        $hUser = User::create([
            'name' => 'F01C Hirer', 'email' => uniqid('f01c_h_') . '@example.test',
            'phone' => '+23480' . random_int(10000000, 99999999), 'password' => bcrypt('password'),
            'role_id' => $hRole->id, 'is_active' => true,
        ]);
        $hirer = Hirer::create(['user_id' => $hUser->id]);

        return Booking::create([
            'hirer_id' => $hirer->id, 'driver_id' => $driverId,
            'title' => 'F01C Direct Contract', 'vehicle_type' => 'sedan',
            'booking_mode' => $mode, 'status' => 'pending', 'pickup_location' => 'VI',
            'pickup_latitude' => 6.42, 'pickup_longitude' => 3.42, 'dropoff_location' => 'Ikoyi',
            'dropoff_latitude' => 6.45, 'dropoff_longitude' => 3.43,
            'pickup_time' => now()->addDays(2), 'start_date' => now()->addDays(2),
            'end_date' => now()->addDays(3), 'agreed_rate' => 150000,
        ]);
    }

    public function test_f01_13_revoked_qualification_after_quote_rejects_and_preserves_wallet_booking_and_quote(): void
    {
        config(['commercial.gates.direct_contract_fee_enabled' => true]);
        [$user, $driver, $wallet, $licence] = $this->makeQualifiedDriver(3000, 1500);
        $offer = $this->makeOffer($driver->id);
        $svc = app(CommercialTransactionService::class);

        // 1. Issue valid quote while qualified
        $quote = $svc->issueQuote($user, 'direct_contract_acceptance', (string) $offer->id);
        $this->assertTrue($quote['success']);

        // 2. Revoke mandatory driver's licence
        $licence->update(['status' => 'revoked', 'is_verified' => false]);

        // 3. Attempt contract acceptance via HTTP -> rejected 403
        $this->actingAs($user->fresh(), 'sanctum')
            ->withHeader('Idempotency-Key', 'F01_13_REVOKED')
            ->postJson("/api/bookings/{$offer->id}/accept", ['quote_id' => $quote['quote_id']])
            ->assertStatus(403)
            ->assertJsonPath('error_code', 'CONTRACT_ELIGIBILITY_REQUIRED');

        // 4. Verify balances unchanged, 0 transactions, booking still pending, quote unconsumed
        $this->assertSame('3000.00', number_format((float) $wallet->fresh()->balance, 2, '.', ''));
        $this->assertSame('1500.00', number_format((float) $wallet->fresh()->available_balance, 2, '.', ''));
        $this->assertSame(0, Transaction::count());
        $this->assertSame('pending', $offer->fresh()->status);
        $this->assertNull(DB::table('commercial_quotes')->where('quote_id', $quote['quote_id'])->value('consumed_at'));
    }

    public function test_f01_15_inactive_wallet_is_rejected_for_chargeable_contract(): void
    {
        config(['commercial.gates.direct_contract_fee_enabled' => true]);
        [$user, $driver] = $this->makeQualifiedDriver(3000, 1500, 'suspended');
        $offer = $this->makeOffer($driver->id);
        $quote = app(CommercialTransactionService::class)->issueQuote($user, 'direct_contract_acceptance', (string) $offer->id);

        $this->actingAs($user, 'sanctum')
            ->withHeader('Idempotency-Key', 'F01_15_INACTIVE')
            ->postJson("/api/bookings/{$offer->id}/accept", ['quote_id' => $quote['quote_id']])
            ->assertStatus(422)
            ->assertJsonPath('error_code', 'INVALID_WALLET');
    }

    public function test_unassigned_private_contract_and_unsupported_booking_mode_are_rejected(): void
    {
        config(['commercial.gates.direct_contract_fee_enabled' => true]);
        [$user, $driver] = $this->makeQualifiedDriver(3000, 1500);
        $svc = app(CommercialTransactionService::class);

        // Unassigned private contract (driver_id = null) -> 403 OFFER_RECIPIENT_REQUIRED
        $unassigned = $this->makeOffer(null, 'direct');
        $q1 = $svc->issueQuote($user, 'direct_contract_acceptance', (string) $unassigned->id);
        $this->assertFalse($q1['success']);
        $this->assertSame('OFFER_RECIPIENT_REQUIRED', $q1['error_code']);

        // Unsupported booking mode -> 422 NOT_A_DIRECT_CONTRACT
        $unsupported = $this->makeOffer($driver->id, 'school_bus_charter');
        $q2 = $svc->issueQuote($user, 'direct_contract_acceptance', (string) $unsupported->id);
        $this->assertFalse($q2['success']);
        $this->assertSame('NOT_A_DIRECT_CONTRACT', $q2['error_code']);
    }

    public function test_post_commit_side_effects_update_driver_status_and_do_not_duplicate_on_replay(): void
    {
        \Illuminate\Support\Facades\Event::fake([\App\Events\BookingStatusUpdated::class]);
        config(['commercial.gates.direct_contract_fee_enabled' => true]);
        [$user, $driver] = $this->makeQualifiedDriver(3000, 1500);
        $offer = $this->makeOffer($driver->id);
        $quote = app(CommercialTransactionService::class)->issueQuote($user, 'direct_contract_acceptance', (string) $offer->id);

        $first = $this->actingAs($user, 'sanctum')
            ->withHeader('Idempotency-Key', 'F01C_SIDE_1')
            ->postJson("/api/bookings/{$offer->id}/accept", ['quote_id' => $quote['quote_id']]);
        $first->assertStatus(200)->assertJsonPath('idempotent_replay', false);

        $driver->refresh();
        $this->assertSame('hired', $driver->job_status);

        // Replay returns idempotent_replay: true and MUST NOT dispatch BookingStatusUpdated again
        $replay = $this->actingAs($user, 'sanctum')
            ->withHeader('Idempotency-Key', 'F01C_SIDE_1')
            ->postJson("/api/bookings/{$offer->id}/accept", ['quote_id' => $quote['quote_id']]);
        $replay->assertStatus(200)->assertJsonPath('idempotent_replay', true);

        \Illuminate\Support\Facades\Event::assertDispatchedTimes(\App\Events\BookingStatusUpdated::class, 1);
    }
}
