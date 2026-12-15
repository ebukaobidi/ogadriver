<?php

namespace Tests\Feature;

use App\Models\Booking;
use App\Models\Driver;
use App\Models\DriverDocument;
use App\Models\Guarantor;
use App\Models\Hirer;
use App\Models\Role;
use App\Models\TransportJob;
use App\Models\User;
use App\Models\Wallet;
use App\Models\PayoutDestination;
use App\Services\CommercialTransactionService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/**
 * Phase 06.2A.2 Checkpoints A, B & C Verification Suite.
 */
class Phase062A2CheckpointsTest extends TestCase
{
    use RefreshDatabase;

    protected function makeQualifiedDriver(float $balanceNgn): array
    {
        $role = Role::firstOrCreate(['slug' => 'driver'], ['name' => 'Driver', 'description' => 'Driver']);
        $user = User::create([
            'name' => 'CP Driver',
            'email' => uniqid('cp_drv_') . '@example.test',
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
            'driver_id' => $driver->id,
            'document_type' => 'drivers_license',
            'file_path' => 'driver-documents/lic.pdf',
            'status' => 'approved',
            'is_verified' => true,
            'expiry_date' => now()->addYear(),
        ]);
        Guarantor::create([
            'driver_id' => $driver->id,
            'full_name' => 'G',
            'phone_number' => '+2348099999999',
            'email' => 'g@example.test',
            'employment_type' => 'corporate_employee',
            'id_type' => 'nin',
            'id_number' => '12345678901',
            'is_verified' => true,
        ]);
        $wallet = Wallet::create([
            'user_id' => $user->id,
            'balance' => $balanceNgn,
            'available_balance' => $balanceNgn,
            'currency' => 'NGN',
            'status' => 'active',
        ]);

        PayoutDestination::create([
            'user_id' => $user->id, 'bank_code' => '058', 'bank_name' => 'GTBank',
            'account_number_last4' => '7890', 'account_number_hash' => hash('sha256', '1234567890|' . $user->id),
            'account_name_verified' => $user->name, 'verification_status' => 'verified',
            'provider' => 'paystack', 'provider_verification_reference' => 'NUBAN_TEST_' . $user->id,
            'recipient_code' => 'RCP_TEST_' . $user->id, 'verified_at' => now(), 'is_authorized' => true,
        ]);
        return [$user->fresh(), $driver->fresh(), $wallet->fresh()];
    }

    public function test_checkpoint_a_quote_http_api_and_corrupt_idempotency_state(): void
    {
        [$user] = $this->makeQualifiedDriver(2000);
        $hRole = Role::firstOrCreate(['slug' => 'hirer'], ['name' => 'Hirer', 'description' => 'Hirer']);
        $hUser = User::create([
            'name' => 'H', 'email' => uniqid('cp_h_') . '@example.test', 'phone' => '+23480' . random_int(10000000, 99999999),
            'password' => bcrypt('password'), 'role_id' => $hRole->id, 'is_active' => true,
        ]);
        $hirer = Hirer::create(['user_id' => $hUser->id]);
        $job = TransportJob::create([
            'hirer_id' => $hirer->id, 'title' => 'Executive', 'description' => 'D', 'vehicle_type' => 'sedan',
            'pickup_location' => 'VI', 'pickup_latitude' => 6.42, 'pickup_longitude' => 3.42, 'pickup_time' => now()->addDay(),
            'dropoff_location' => 'Ikoyi', 'dropoff_latitude' => 6.45, 'dropoff_longitude' => 3.43, 'amount' => 150000, 'status' => 'published',
        ]);

        // Missing opportunity_id -> 422
        $this->actingAs($user, 'sanctum')
            ->postJson('/api/commercial/quotes', ['activity' => 'open_job_application'])
            ->assertStatus(422)
            ->assertJsonPath('error_code', 'OPPORTUNITY_ID_REQUIRED');

        // Nonexistent opportunity -> 404
        $this->actingAs($user, 'sanctum')
            ->postJson('/api/commercial/quotes', ['activity' => 'open_job_application', 'opportunity_id' => '999999'])
            ->assertStatus(404)
            ->assertJsonPath('error_code', 'OPPORTUNITY_NOT_FOUND');

        // Valid quote -> 201 with persisted quote_id
        $this->actingAs($user, 'sanctum')
            ->postJson('/api/commercial/quotes', ['activity' => 'open_job_application', 'opportunity_id' => (string) $job->id])
            ->assertStatus(201)
            ->assertJsonPath('policy_version', CommercialTransactionService::POLICY_VERSION);

        // Corrupt stored idempotency payload must NOT return fallback success
        $fp = hash('sha256', json_encode(['user_id' => $user->id, 'job_id' => $job->id, 'proposed_amount' => null, 'cover_letter' => null]));
        DB::table('financial_idempotency_keys')->insert([
            'idempotency_key' => 'CORRUPT_KEY_1', 'user_id' => $user->id, 'action_type' => 'open_job_application',
            'opportunity_id' => (string) $job->id, 'request_fingerprint' => $fp, 'status' => 'completed',
            'response_payload' => '{malformed_json', 'created_at' => now(), 'updated_at' => now(),
        ]);
        $corrupt = app(CommercialTransactionService::class)->executeJobApplication($user, $job, 'CORRUPT_KEY_1');
        $this->assertFalse($corrupt['success']);
        $this->assertSame('IDEMPOTENCY_CORRUPT_STATE', $corrupt['error_code']);
    }

    public function test_checkpoint_b_direct_contract_atomic_acceptance_and_duplicate_protection(): void
    {
        config(['commercial.gates.direct_contract_fee_enabled' => true]);
        [$user, , $wallet] = $this->makeQualifiedDriver(1500); // NGN 1,500
        $hRole = Role::firstOrCreate(['slug' => 'hirer'], ['name' => 'Hirer', 'description' => 'Hirer']);
        $hUser = User::create([
            'name' => 'H', 'email' => uniqid('cp_h2_') . '@example.test', 'phone' => '+23480' . random_int(10000000, 99999999),
            'password' => bcrypt('password'), 'role_id' => $hRole->id, 'is_active' => true,
        ]);
        $hirer = Hirer::create(['user_id' => $hUser->id]);
        $booking = Booking::create([
            'hirer_id' => $hirer->id, 'driver_id' => $user->driver->id, 'title' => 'Direct Executive Contract', 'vehicle_type' => 'sedan',
            'booking_mode' => 'direct', 'status' => 'pending', 'pickup_location' => 'VI',
            'pickup_latitude' => 6.42, 'pickup_longitude' => 3.42, 'dropoff_location' => 'Ikoyi',
            'dropoff_latitude' => 6.45, 'dropoff_longitude' => 3.43, 'pickup_time' => now()->addDay(),
            'start_date' => now()->addDay(), 'end_date' => now()->addDays(2), 'agreed_rate' => 150000,
        ]);

        $svc = app(CommercialTransactionService::class);
        $quote = $svc->issueQuote($user, 'direct_contract_acceptance', (string) $booking->id);

        $res = $svc->executeDirectContractAcceptance($user, $booking, 'CTR_IDEM_1', $quote['quote_id']);
        $this->assertTrue($res['success']);
        $this->assertSame(100000, $res['charged_kobo']);
        $this->assertSame(50000, $res['wallet_balance_kobo']);
        $this->assertSame('accepted', $booking->fresh()->status);

        // Duplicate acceptance with different key -> 409 CONTRACT_NOT_PENDING
        $dup = $svc->executeDirectContractAcceptance($user, $booking, 'CTR_IDEM_2', $quote['quote_id']);
        $this->assertFalse($dup['success']);
        $this->assertSame('CONTRACT_NOT_PENDING', $dup['error_code']);
    }

    public function test_checkpoint_c_payout_reconciliation_reverses_failure_exactly_once(): void
    {
        [$user, , $wallet] = $this->makeQualifiedDriver(5000);
        $svc = app(CommercialTransactionService::class);

        $payout = $svc->executePayoutReservation($user, 400000, 'RECON_PAYOUT_1');
        $this->assertSame(100000, $payout['wallet_balance_kobo']);

        // Confirmed failure -> reverses NGN 4,000 back to NGN 5,000
        $fail1 = $svc->reconcilePayout($payout['transaction_reference'], 'failed', $payout['transaction_reference'], 400000, 'NGN');
        $this->assertTrue($fail1['success']);
        $this->assertSame('failed', $fail1['final_status']);
        $this->assertSame(500000, $fail1['wallet_balance_kobo']);

        // Repeated failure notification -> idempotent replay, NO double credit!
        $fail2 = $svc->reconcilePayout($payout['transaction_reference'], 'failed', $payout['transaction_reference'], 400000, 'NGN');
        $this->assertTrue($fail2['idempotent_replay'] ?? false);
        $this->assertSame('5000.00', number_format((float) $wallet->fresh()->available_balance, 2, '.', ''));
    }
}
