<?php

namespace Tests\Feature;

use App\Models\Driver;
use App\Models\DriverPayout;
use App\Models\PayoutDestination;
use App\Models\Role;
use App\Models\Transaction;
use App\Models\User;
use App\Models\Wallet;
use App\Services\CommercialTransactionService;
use App\Services\PaystackTransferService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class TicketF04APayoutLifecycleTest extends TestCase
{
    use RefreshDatabase;

    protected function makeDriver(string $name = 'F04 Driver', int $total = 5000, int $available = 5000): array
    {
        $role = Role::firstOrCreate(['slug' => 'driver'], ['name' => 'Driver', 'description' => 'Driver']);
        $user = User::create([
            'name' => $name,
            'email' => uniqid('f04_') . '@example.test',
            'phone' => '+23480' . random_int(10000000, 99999999),
            'password' => bcrypt('password'),
            'role_id' => $role->id,
            'is_active' => true,
        ]);
        $driver = Driver::create(['user_id' => $user->id, 'status' => 'active', 'has_vehicle' => false]);
        $wallet = Wallet::create([
            'user_id' => $user->id,
            'balance' => number_format($total, 2, '.', ''),
            'available_balance' => number_format($available, 2, '.', ''),
            'currency' => 'NGN',
            'status' => 'active',
        ]);
        return [$user->fresh(), $driver->fresh(), $wallet->fresh()];
    }

    protected function destination(User $user, bool $verified = true): PayoutDestination
    {
        return PayoutDestination::create([
            'user_id' => $user->id,
            'bank_code' => '058',
            'bank_name' => 'GTBank',
            'account_number_last4' => '7890',
            'account_number_hash' => hash('sha256', '1234567890|' . $user->id),
            'account_name_verified' => 'Verified Beneficiary',
            'verification_status' => $verified ? 'verified' : 'pending',
            'provider' => 'paystack',
            'provider_verification_reference' => $verified ? 'NUBAN_F04_' . $user->id : null,
            'recipient_code' => $verified ? 'RCP_F04_' . $user->id : null,
            'verified_at' => $verified ? now() : null,
            'is_authorized' => $verified,
        ]);
    }

    public function test_a01_unverified_destination_rejected(): void
    {
        [$user] = $this->makeDriver();
        $destination = $this->destination($user, false);
        $result = app(CommercialTransactionService::class)->executePayoutReservation($user, 400000, 'A01', $destination->id);
        $this->assertFalse($result['success']);
        $this->assertSame('PAYOUT_DESTINATION_NOT_VERIFIED', $result['error_code']);
    }

    public function test_a02_provider_unavailable_does_not_create_false_verification(): void
    {
        [$user] = $this->makeDriver();
        Http::fake([['*' => Http::response(['status' => false], 503)]]);
        $response = $this->actingAs($user, 'sanctum')->postJson('/api/drivers/payout/resolve', [
            'account_number' => '1234567890',
            'bank_code' => '058',
        ]);
        $response->assertStatus(422)->assertJsonPath('status', 'provider_unavailable');
        $this->assertSame(0, PayoutDestination::where('user_id', $user->id)->count());
    }

    public function test_a03_client_supplied_beneficiary_name_cannot_bypass_verification(): void
    {
        [$user] = $this->makeDriver();
        $response = $this->actingAs($user, 'sanctum')->postJson('/api/drivers/payout/save-bank', [
            'bank_code' => '058',
            'bank_name' => 'GTBank',
            'account_number' => '1234567890',
            'account_name' => 'Client Supplied Name',
        ]);
        $response->assertStatus(422)->assertJsonPath('status', 'verification_required');
    }

    public function test_a04_verified_destination_permits_authorized_payout(): void
    {
        [$user] = $this->makeDriver();
        $destination = $this->destination($user);
        $result = app(CommercialTransactionService::class)->executePayoutReservation($user, 400000, 'A04', $destination->id);
        $this->assertTrue($result['success']);
    }

    public function test_a05_destination_bound_to_idempotency_fingerprint(): void
    {
        [$user] = $this->makeDriver();
        $one = $this->destination($user);
        $two = PayoutDestination::create([
            'user_id' => $user->id, 'bank_code' => '057', 'bank_name' => 'Zenith',
            'account_number_last4' => '2222', 'account_number_hash' => hash('sha256', '2222222222'),
            'account_name_verified' => 'Second Beneficiary', 'verification_status' => 'verified',
            'provider' => 'paystack', 'provider_verification_reference' => 'NUBAN_A05',
            'recipient_code' => 'RCP_A05', 'verified_at' => now(), 'is_authorized' => true,
        ]);
        $service = app(CommercialTransactionService::class);
        $first = $service->executePayoutReservation($user, 400000, 'A05_KEY', $one->id);
        $conflict = $service->executePayoutReservation($user, 400000, 'A05_KEY', $two->id);
        $this->assertTrue($first['success']);
        $this->assertSame('IDEMPOTENCY_CONFLICT', $conflict['error_code']);
    }

    public function test_a06_payout_record_appears_in_authenticated_history(): void
    {
        [$user] = $this->makeDriver();
        $destination = $this->destination($user);
        $payout = app(CommercialTransactionService::class)->executePayoutReservation($user, 400000, 'A06', $destination->id);
        $response = $this->actingAs($user, 'sanctum')->getJson('/api/drivers/payout/history');
        $response->assertStatus(200)->assertJsonCount(1, 'data');
        $this->assertNotEmpty($payout['transaction_reference']);
    }

    public function test_a07_another_account_cannot_access_payout_record(): void
    {
        [$owner] = $this->makeDriver('Owner');
        [$other] = $this->makeDriver('Other');
        $destination = $this->destination($owner);
        app(CommercialTransactionService::class)->executePayoutReservation($owner, 400000, 'A07', $destination->id);
        $response = $this->actingAs($other, 'sanctum')->getJson('/api/drivers/payout/history');
        $response->assertStatus(200)->assertJsonCount(0, 'data');
    }

    public function test_a08_insufficient_withdrawable_funds_rejected(): void
    {
        [$user] = $this->makeDriver('Low', 1000, 1000);
        $destination = $this->destination($user);
        $result = app(CommercialTransactionService::class)->executePayoutReservation($user, 400000, 'A08', $destination->id);
        $this->assertFalse($result['success']);
        $this->assertSame('INSUFFICIENT_FUNDS', $result['error_code']);
    }

    public function test_a09_reserved_and_restricted_funds_not_withdrawable(): void
    {
        [$user, , $wallet] = $this->makeDriver('Restricted', 5000, 5000);
        $wallet->forceFill(['restricted_balance' => '2000.00'])->save();
        $destination = $this->destination($user);
        $result = app(CommercialTransactionService::class)->executePayoutReservation($user, 400000, 'A09', $destination->id);
        $this->assertSame('INSUFFICIENT_WITHDRAWABLE_FUNDS', $result['error_code']);
    }

    public function test_a10_successful_reservation_preserves_accounting_invariants(): void
    {
        [$user, , $wallet] = $this->makeDriver('Accounting', 5000, 5000);
        $destination = $this->destination($user);
        $result = app(CommercialTransactionService::class)->executePayoutReservation($user, 400000, 'A10', $destination->id);
        $fresh = $wallet->fresh();
        $this->assertTrue($result['success']);
        $this->assertSame(100000, \App\Support\Money::toKobo($fresh->available_balance));
        $this->assertSame(400000, \App\Support\Money::toKobo($fresh->reserved_balance));
    }

    public function test_a11_provider_submission_occurs_only_after_reservation_commits(): void
    {
        [$user] = $this->makeDriver();
        $destination = $this->destination($user);
        $this->mock(PaystackTransferService::class, function ($mock) {
            $mock->shouldReceive('initiateTransfer')->once()->andReturn([
                'success' => true,
                'status' => 'pending',
                'transfer_code' => 'TRF_A11',
                'message' => 'Transfer initiated',
            ]);
        });
        $reservation = app(CommercialTransactionService::class)->executePayoutReservation($user, 400000, 'A11', $destination->id);
        $this->assertTrue($reservation['success']);
        $submission = app(CommercialTransactionService::class)->submitReservedPayout($reservation['transaction_reference']);
        $this->assertSame('submitted', $submission['payout_status']);
    }

    public function test_a12_actual_provider_identifier_persisted(): void
    {
        [$user] = $this->makeDriver();
        $destination = $this->destination($user);
        $service = app(CommercialTransactionService::class);
        $reservation = $service->executePayoutReservation($user, 400000, 'A12', $destination->id);
        $payout = DriverPayout::where('transfer_reference', $reservation['transaction_reference'])->first();
        $payout->forceFill([
            'submission_status' => 'reserved',
            'status' => 'pending',
        ])->save();
        $this->mock(PaystackTransferService::class, function ($mock) {
            $mock->shouldReceive('initiateTransfer')->once()->andReturn([
                'success' => true,
                'status' => 'pending',
                'transfer_code' => 'TRF_A12',
                'message' => 'Transfer initiated',
            ]);
        });
        $submission = $service->submitReservedPayout($reservation['transaction_reference']);
        $this->assertSame('TRF_A12', $submission['provider_transfer_id']);
    }

    public function test_a13_identical_replay_no_duplicate_reservation_or_submission(): void
    {
        [$user] = $this->makeDriver();
        $destination = $this->destination($user);
        $service = app(CommercialTransactionService::class);
        $one = $service->executePayoutReservation($user, 400000, 'A13', $destination->id);
        $two = $service->executePayoutReservation($user, 400000, 'A13', $destination->id);
        $this->assertTrue($one['success']);
        $this->assertTrue($two['success']);
        $this->assertSame(1, Transaction::where('category', 'withdrawal')->count());
    }

    public function test_a14_mocked_provider_timeout_preserves_reservation(): void
    {
        [$user] = $this->makeDriver();
        $destination = $this->destination($user);
        $service = app(CommercialTransactionService::class);
        $reservation = $service->executePayoutReservation($user, 400000, 'A14', $destination->id);
        $this->mock(PaystackTransferService::class, function ($mock) {
            $mock->shouldReceive('initiateTransfer')->once()->andReturn([
                'success' => false,
                'uncertain' => true,
                'message' => 'Provider timeout',
            ]);
        });
        $submission = $service->submitReservedPayout($reservation['transaction_reference']);
        $this->assertSame('reconciliation_required', $submission['payout_status']);
    }

    public function test_a15_uncertain_payout_prevents_reserved_funds_reuse(): void
    {
        [$user, , $wallet] = $this->makeDriver();
        $destination = $this->destination($user);
        $service = app(CommercialTransactionService::class);
        $reservation = $service->executePayoutReservation($user, 400000, 'A15', $destination->id);
        $this->mock(PaystackTransferService::class, function ($mock) {
            $mock->shouldReceive('initiateTransfer')->once()->andReturn([
                'success' => false,
                'uncertain' => true,
                'message' => 'Provider timeout',
            ]);
        });
        $service->submitReservedPayout($reservation['transaction_reference']);
        $second = $service->executePayoutReservation($user, 400000, 'A15B', $destination->id);
        $this->assertSame('INSUFFICIENT_FUNDS', $second['error_code']);
        $this->assertSame(100000, \App\Support\Money::toKobo($wallet->fresh()->available_balance));
    }

    public function test_a16_authoritative_success_finalizes_exactly_once(): void
    {
        [$user] = $this->makeDriver();
        $destination = $this->destination($user);
        $service = app(CommercialTransactionService::class);
        $reservation = $service->executePayoutReservation($user, 400000, 'A16', $destination->id);
        $one = $service->reconcilePayout($reservation['transaction_reference'], 'settled', $reservation['transaction_reference'], 400000, 'NGN');
        $two = $service->reconcilePayout($reservation['transaction_reference'], 'settled', $reservation['transaction_reference'], 400000, 'NGN');
        $this->assertSame('completed', $one['final_status']);
        $this->assertTrue($two['idempotent_replay']);
    }

    public function test_a17_authoritative_failure_releases_exactly_once(): void
    {
        [$user, , $wallet] = $this->makeDriver();
        $destination = $this->destination($user);
        $service = app(CommercialTransactionService::class);
        $reservation = $service->executePayoutReservation($user, 400000, 'A17', $destination->id);
        $service->reconcilePayout($reservation['transaction_reference'], 'failed', $reservation['transaction_reference'], 400000, 'NGN');
        $repeat = $service->reconcilePayout($reservation['transaction_reference'], 'failed', $reservation['transaction_reference'], 400000, 'NGN');
        $this->assertTrue($repeat['idempotent_replay']);
        $this->assertSame(500000, \App\Support\Money::toKobo($wallet->fresh()->available_balance));
    }

    public function test_a18_forged_or_incomplete_settlement_evidence_rejected(): void
    {
        [$user] = $this->makeDriver();
        $destination = $this->destination($user);
        $service = app(CommercialTransactionService::class);
        $reservation = $service->executePayoutReservation($user, 400000, 'A18', $destination->id);
        $result = $service->reconcilePayout($reservation['transaction_reference'], 'settled', 'FORGED_PROVIDER_REF', 400000, 'NGN');
        $this->assertSame('PROVIDER_REFERENCE_MISMATCH', $result['error_code']);
    }

    public function test_a19_contradictory_terminal_outcome_rejected(): void
    {
        [$user] = $this->makeDriver();
        $destination = $this->destination($user);
        $service = app(CommercialTransactionService::class);
        $reservation = $service->executePayoutReservation($user, 400000, 'A19', $destination->id);
        $service->reconcilePayout($reservation['transaction_reference'], 'settled', $reservation['transaction_reference'], 400000, 'NGN');
        $contradictory = $service->reconcilePayout($reservation['transaction_reference'], 'failed', $reservation['transaction_reference'], 400000, 'NGN');
        $this->assertSame('CONTRADICTORY_TERMINAL_OUTCOME', $contradictory['error_code']);
    }

    public function test_a20_failure_after_mutation_before_commit_rolls_back(): void
    {
        [$user, , $wallet] = $this->makeDriver();
        $destination = $this->destination($user);
        $service = app(CommercialTransactionService::class);
        try {
            DB::transaction(function () use ($service, $user, $destination) {
                $service->executePayoutReservation($user, 400000, 'A20', $destination->id);
                throw new \RuntimeException('Injected commit failure');
            });
        } catch (\RuntimeException $e) {
            $this->assertSame('Injected commit failure', $e->getMessage());
        }
        $this->assertSame(500000, \App\Support\Money::toKobo($wallet->fresh()->balance));
        $this->assertSame(0, DriverPayout::count());
    }
}
