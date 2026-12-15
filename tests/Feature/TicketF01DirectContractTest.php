<?php

namespace Tests\Feature;

use App\Models\Booking;
use App\Models\Driver;
use App\Models\DriverDocument;
use App\Models\Guarantor;
use App\Models\Hirer;
use App\Models\Role;
use App\Models\Transaction;
use App\Models\TransportJob;
use App\Models\User;
use App\Models\Wallet;
use App\Services\CommercialTransactionService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use RuntimeException;
use Tests\TestCase;

/**
 * Ticket F01 — Direct Contract & Commercial Quote Authorization (F01-01 through F01-20).
 */
class TicketF01DirectContractTest extends TestCase
{
    use RefreshDatabase;

    protected function makeQualifiedDriver(float $totalNgn = 3000, float $availNgn = 1500, string $currency = 'NGN', string $walletStatus = 'active'): array
    {
        $role = Role::firstOrCreate(['slug' => 'driver'], ['name' => 'Driver', 'description' => 'Driver']);
        $user = User::create([
            'name' => 'F01 Driver',
            'email' => uniqid('f01_drv_') . '@example.test',
            'phone' => '+23480' . random_int(10000000, 99999999),
            'password' => bcrypt('password'),
            'role_id' => $role->id,
            'is_active' => true,
        ]);
        $driver = Driver::create(['user_id' => $user->id, 'status' => 'active', 'has_vehicle' => false]);
        $driver->forceFill([
            'biometric_verified' => true,
            'operative_preferences' => json_encode(['service_category' => 'professional_hire']),
        ])->save();

        DriverDocument::create([
            'driver_id' => $driver->id, 'document_type' => 'drivers_license', 'file_path' => 'driver-documents/lic.pdf',
            'status' => 'approved', 'is_verified' => true, 'expiry_date' => now()->addYear(),
        ]);
        Guarantor::create([
            'driver_id' => $driver->id, 'full_name' => 'G', 'phone_number' => '+2348099999999', 'email' => 'g@example.test',
            'employment_type' => 'corporate_employee', 'id_type' => 'nin', 'id_number' => '12345678901', 'is_verified' => true,
        ]);
        $wallet = Wallet::create([
            'user_id' => $user->id, 'balance' => $totalNgn, 'available_balance' => $availNgn,
            'currency' => $currency, 'status' => $walletStatus,
        ]);

        return [$user->fresh(), $driver->fresh(), $wallet->fresh()];
    }

    protected function makeDirectOffer(?int $recipientDriverId = null, string $mode = 'direct', string $status = 'pending'): Booking
    {
        $hRole = Role::firstOrCreate(['slug' => 'hirer'], ['name' => 'Hirer', 'description' => 'Hirer']);
        $hUser = User::create([
            'name' => 'F01 Hirer', 'email' => uniqid('f01_h_') . '@example.test',
            'phone' => '+23480' . random_int(10000000, 99999999), 'password' => bcrypt('password'),
            'role_id' => $hRole->id, 'is_active' => true,
        ]);
        $hirer = Hirer::create(['user_id' => $hUser->id]);

        return Booking::create([
            'hirer_id' => $hirer->id, 'driver_id' => $recipientDriverId,
            'title' => 'Executive Direct Contract', 'vehicle_type' => 'sedan',
            'booking_mode' => $mode, 'status' => $status, 'pickup_location' => 'VI',
            'pickup_latitude' => 6.42, 'pickup_longitude' => 3.42, 'dropoff_location' => 'Ikoyi',
            'dropoff_latitude' => 6.45, 'dropoff_longitude' => 3.43,
            'pickup_time' => now()->addDays(2), 'start_date' => now()->addDays(2),
            'end_date' => now()->addDays(3), 'agreed_rate' => 150000,
        ]);
    }

    public function test_f01_01_to_f01_09_quote_validation_rejections_via_http_endpoint(): void
    {
        config(['commercial.gates.direct_contract_fee_enabled' => true]);
        [$user, $driver] = $this->makeQualifiedDriver(3000, 1500);
        [$otherUser] = $this->makeQualifiedDriver(3000, 1500);
        $offer = $this->makeDirectOffer($driver->id);
        $otherOffer = $this->makeDirectOffer($driver->id);
        $svc = app(CommercialTransactionService::class);

        // F01-01: Missing quote
        $this->actingAs($user, 'sanctum')->withHeader('Idempotency-Key', 'F01_01')
            ->postJson("/api/bookings/{$offer->id}/accept", [])->assertStatus(422)->assertJsonPath('error_code', 'QUOTE_REQUIRED');

        // F01-02: Fabricated quote
        $this->actingAs($user, 'sanctum')->withHeader('Idempotency-Key', 'F01_02')
            ->postJson("/api/bookings/{$offer->id}/accept", ['quote_id' => 'QT_FAKE_999'])->assertStatus(422)->assertJsonPath('error_code', 'QUOTE_NOT_FOUND');

        // F01-03: Quote belonging to another account
        $otherOfferForOther = $this->makeDirectOffer($otherUser->driver->id);
        $otherQuote = $svc->issueQuote($otherUser, 'direct_contract_acceptance', (string) $otherOfferForOther->id);
        $this->actingAs($user, 'sanctum')->withHeader('Idempotency-Key', 'F01_03')
            ->postJson("/api/bookings/{$offer->id}/accept", ['quote_id' => $otherQuote['quote_id']])->assertStatus(403)->assertJsonPath('error_code', 'QUOTE_ACCOUNT_MISMATCH');

        // F01-04: Quote for a different contract
        $diffQuote = $svc->issueQuote($user, 'direct_contract_acceptance', (string) $otherOffer->id);
        $this->actingAs($user, 'sanctum')->withHeader('Idempotency-Key', 'F01_04')
            ->postJson("/api/bookings/{$offer->id}/accept", ['quote_id' => $diffQuote['quote_id']])->assertStatus(422)->assertJsonPath('error_code', 'QUOTE_OPPORTUNITY_MISMATCH');

        // F01-05: Quote for a different activity
        $job = TransportJob::create([
            'hirer_id' => $offer->hirer_id, 'title' => 'J', 'description' => 'D', 'vehicle_type' => 'sedan',
            'pickup_location' => 'VI', 'pickup_latitude' => 6.42, 'pickup_longitude' => 3.42, 'pickup_time' => now()->addDay(),
            'dropoff_location' => 'Ikoyi', 'dropoff_latitude' => 6.45, 'dropoff_longitude' => 3.43, 'amount' => 150000, 'status' => 'published',
        ]);
        $jobQuote = $svc->issueQuote($user, 'open_job_application', (string) $job->id);
        $this->actingAs($user, 'sanctum')->withHeader('Idempotency-Key', 'F01_05')
            ->postJson("/api/bookings/{$offer->id}/accept", ['quote_id' => $jobQuote['quote_id']])->assertStatus(422)->assertJsonPath('error_code', 'QUOTE_ACTION_MISMATCH');

        // F01-06: Expired quote
        $expQuote = $svc->issueQuote($user, 'direct_contract_acceptance', (string) $offer->id);
        DB::table('commercial_quotes')->where('quote_id', $expQuote['quote_id'])->update(['expires_at' => now()->subMinute()]);
        $this->actingAs($user, 'sanctum')->withHeader('Idempotency-Key', 'F01_06')
            ->postJson("/api/bookings/{$offer->id}/accept", ['quote_id' => $expQuote['quote_id']])->assertStatus(422)->assertJsonPath('error_code', 'QUOTE_EXPIRED');

        // F01-07: Previously consumed quote
        $consQuote = $svc->issueQuote($user, 'direct_contract_acceptance', (string) $offer->id);
        DB::table('commercial_quotes')->where('quote_id', $consQuote['quote_id'])->update(['consumed_at' => now()]);
        $this->actingAs($user, 'sanctum')->withHeader('Idempotency-Key', 'F01_07')
            ->postJson("/api/bookings/{$offer->id}/accept", ['quote_id' => $consQuote['quote_id']])->assertStatus(409)->assertJsonPath('error_code', 'QUOTE_ALREADY_CONSUMED');

        // F01-08: Changed commercial policy
        $polQuote = $svc->issueQuote($user, 'direct_contract_acceptance', (string) $offer->id);
        DB::table('commercial_quotes')->where('quote_id', $polQuote['quote_id'])->update(['policy_version' => '2025.00.old']);
        $this->actingAs($user, 'sanctum')->withHeader('Idempotency-Key', 'F01_08')
            ->postJson("/api/bookings/{$offer->id}/accept", ['quote_id' => $polQuote['quote_id']])->assertStatus(409)->assertJsonPath('error_code', 'QUOTE_POLICY_MISMATCH');

        // F01-09: Changed effective charge
        $chgQuote = $svc->issueQuote($user, 'direct_contract_acceptance', (string) $offer->id);
        DB::table('commercial_quotes')->where('quote_id', $chgQuote['quote_id'])->update(['effective_charge_kobo' => 50000]);
        $this->actingAs($user, 'sanctum')->withHeader('Idempotency-Key', 'F01_09')
            ->postJson("/api/bookings/{$offer->id}/accept", ['quote_id' => $chgQuote['quote_id']])->assertStatus(409)->assertJsonPath('error_code', 'QUOTE_CHARGE_CHANGED');

        $this->assertSame(0, Transaction::count());
        $this->assertSame('pending', $offer->fresh()->status);
    }

    public function test_f01_10_to_f01_15_authorization_and_wallet_guard_rejections(): void
    {
        config(['commercial.gates.direct_contract_fee_enabled' => true]);
        [$user, $driver] = $this->makeQualifiedDriver(3000, 1500);
        [$otherUser, $otherDriver] = $this->makeQualifiedDriver(3000, 1500);
        $svc = app(CommercialTransactionService::class);

        // F01-10: Offer intended for another driver
        $privateOffer = $this->makeDirectOffer($otherDriver->id);
        $q10 = $svc->issueQuote($user, 'direct_contract_acceptance', (string) $privateOffer->id);
        $this->assertFalse($q10['success']);
        $this->assertSame('OFFER_RECIPIENT_MISMATCH', $q10['error_code']);

        // F01-11: Ordinary Ride booking submitted as direct contract
        $rideBooking = $this->makeDirectOffer(null, 'open_ride', 'pending');
        $q11 = $svc->issueQuote($user, 'direct_contract_acceptance', (string) $rideBooking->id);
        $this->assertFalse($q11['success']);
        $this->assertSame('NOT_A_DIRECT_CONTRACT', $q11['error_code']);

        // F01-12: Withdrawn/cancelled offer
        $cancelled = $this->makeDirectOffer($driver->id, 'direct', 'cancelled');
        $q12 = $svc->issueQuote($user, 'direct_contract_acceptance', (string) $cancelled->id);
        $this->assertFalse($q12['success']);
        $this->assertSame('OPPORTUNITY_UNAVAILABLE', $q12['error_code']);

        // F01-14: Insufficient available balance (NGN 500 < NGN 1,000)
        [$poorUser, $poorDriver] = $this->makeQualifiedDriver(2000, 500);
        $poorOffer = $this->makeDirectOffer($poorDriver->id);
        $q14 = $svc->issueQuote($poorUser, 'direct_contract_acceptance', (string) $poorOffer->id);
        $this->actingAs($poorUser, 'sanctum')->withHeader('Idempotency-Key', 'F01_14')
            ->postJson("/api/bookings/{$poorOffer->id}/accept", ['quote_id' => $q14['quote_id']])
            ->assertStatus(402)->assertJsonPath('error_code', 'INSUFFICIENT_WALLET_BALANCE');

        // F01-15: Invalid wallet currency
        [$usdUser, $usdDriver] = $this->makeQualifiedDriver(3000, 1500, 'USD', 'active');
        $usdOffer = $this->makeDirectOffer($usdDriver->id);
        $q15 = $svc->issueQuote($usdUser, 'direct_contract_acceptance', (string) $usdOffer->id);
        $this->actingAs($usdUser, 'sanctum')->withHeader('Idempotency-Key', 'F01_15')
            ->postJson("/api/bookings/{$usdOffer->id}/accept", ['quote_id' => $q15['quote_id']])
            ->assertStatus(422)->assertJsonPath('error_code', 'INVALID_WALLET');
    }

    public function test_f01_16_to_f01_20_exact_unequal_balance_replay_rollback_and_disabled_gate(): void
    {
        config(['commercial.gates.direct_contract_fee_enabled' => true]);
        // Section 12 exact financial assertion: Total 3,000 | Available 1,500 | Fee 1,000 -> Total 2,000 | Available 500
        [$user, $driver, $wallet] = $this->makeQualifiedDriver(3000, 1500);
        $offer = $this->makeDirectOffer($driver->id);
        $svc = app(CommercialTransactionService::class);
        $quote = $svc->issueQuote($user, 'direct_contract_acceptance', (string) $offer->id);

        // F01-19: Atomic rollback on injected post-debit failure leaves balances & booking untouched
        try {
            $svc->executeDirectContractAcceptance($user, $offer, 'F01_19_RB', $quote['quote_id'], function () {
                throw new RuntimeException('Simulated contract failure');
            });
            $this->fail('Expected exception');
        } catch (RuntimeException $e) {
            $this->assertSame('Simulated contract failure', $e->getMessage());
        }
        $this->assertSame('3000.00', number_format((float) $wallet->fresh()->balance, 2, '.', ''));
        $this->assertSame('1500.00', number_format((float) $wallet->fresh()->available_balance, 2, '.', ''));
        $this->assertSame('pending', $offer->fresh()->status);

        // F01-16: Valid authorized acceptance via HTTP POST /api/bookings/{id}/accept
        $res = $this->actingAs($user, 'sanctum')->withHeader('Idempotency-Key', 'F01_16_OK')
            ->postJson("/api/bookings/{$offer->id}/accept", ['quote_id' => $quote['quote_id']]);
        $res->assertStatus(200)
            ->assertJsonPath('charged_kobo', 100000)
            ->assertJsonPath('wallet_total_kobo', 200000)
            ->assertJsonPath('wallet_balance_kobo', 50000);

        $wallet->refresh();
        $this->assertSame('2000.00', number_format((float) $wallet->balance, 2, '.', ''));
        $this->assertSame('500.00', number_format((float) $wallet->available_balance, 2, '.', ''));
        $this->assertSame('accepted', $offer->fresh()->status);
        $this->assertSame(1, Transaction::where('wallet_id', $wallet->id)->count());
        $this->assertNotNull(DB::table('commercial_quotes')->where('quote_id', $quote['quote_id'])->value('consumed_at'));

        // F01-17: Replay same idempotency key -> no additional debit
        $this->actingAs($user, 'sanctum')->withHeader('Idempotency-Key', 'F01_16_OK')
            ->postJson("/api/bookings/{$offer->id}/accept", ['quote_id' => $quote['quote_id']])
            ->assertStatus(200);
        $this->assertSame(1, Transaction::where('wallet_id', $wallet->id)->count());

        // F01-18: Conflicting idempotency key payload -> 409
        $this->actingAs($user, 'sanctum')->withHeader('Idempotency-Key', 'F01_16_OK')
            ->postJson("/api/bookings/{$offer->id}/accept", ['quote_id' => 'QT_DIFFERENT'])
            ->assertStatus(409)->assertJsonPath('error_code', 'IDEMPOTENCY_CONFLICT');

        // F01-20: Disabled commercial fee gate -> 0 charge, accepted cleanly
        config(['commercial.gates.direct_contract_fee_enabled' => false]);
        [$freeUser, $freeDriver, $freeWallet] = $this->makeQualifiedDriver(100, 100);
        $freeOffer = $this->makeDirectOffer($freeDriver->id);
        $this->actingAs($freeUser, 'sanctum')->withHeader('Idempotency-Key', 'F01_20_FREE')
            ->postJson("/api/bookings/{$freeOffer->id}/accept", [])
            ->assertStatus(200)
            ->assertJsonPath('charged_kobo', 0);
        $this->assertSame('100.00', number_format((float) $freeWallet->fresh()->available_balance, 2, '.', ''));
    }
}
