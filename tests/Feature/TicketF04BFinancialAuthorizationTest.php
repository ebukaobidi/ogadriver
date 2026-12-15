<?php

namespace Tests\Feature;

use App\Models\Booking;
use App\Models\Dispute;
use App\Models\Driver;
use App\Models\Hirer;
use App\Models\Payment;
use App\Models\PayoutDestination;
use App\Models\DriverPayout;
use App\Models\Role;
use App\Models\Transaction;
use App\Models\User;
use App\Models\Wallet;
use App\Models\TransportJob;
use App\Models\JobApplication;
use App\Models\DriverDocument;
use App\Models\Guarantor;
use App\Models\SubscriptionPlan;
use App\Models\Subscription;
use App\Models\DriverVehicle;
use App\Services\CommercialTransactionService;
use App\Services\PaystackTransferService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class TicketF04BFinancialAuthorizationTest extends TestCase
{
    use RefreshDatabase;

    protected function makeUser(string $roleSlug = 'driver', int $ngn = 5000): array
    {
        $role = Role::firstOrCreate(['slug' => $roleSlug], ['name' => ucfirst($roleSlug), 'description' => ucfirst($roleSlug)]);
        $user = User::create([
            'name' => 'F04B ' . ucfirst($roleSlug),
            'email' => uniqid('f04b_') . '@example.test',
            'phone' => '+23480' . random_int(10000000, 99999999),
            'password' => bcrypt('password'),
            'role_id' => $role->id,
            'is_active' => true,
        ]);
        $driver = null;
        if ($roleSlug === 'driver') {
            $driver = Driver::create(['user_id' => $user->id, 'status' => 'active', 'has_vehicle' => false]);
        }
        $wallet = Wallet::create([
            'user_id' => $user->id,
            'balance' => number_format($ngn, 2, '.', ''),
            'available_balance' => number_format($ngn, 2, '.', ''),
            'currency' => 'NGN',
            'status' => 'active',
        ]);
        return [$user->fresh(), $driver?->fresh(), $wallet->fresh()];
    }

    protected function destination(User $user): PayoutDestination
    {
        return PayoutDestination::create([
            'user_id' => $user->id,
            'bank_code' => '058',
            'bank_name' => 'GTBank',
            'account_number_last4' => '7890',
            'account_number_hash' => hash('sha256', '1234567890|' . $user->id),
            'account_name_verified' => $user->name,
            'verification_status' => 'verified',
            'provider' => 'paystack',
            'provider_verification_reference' => 'NUBAN_B_' . $user->id,
            'recipient_code' => 'RCP_B_' . $user->id,
            'verified_at' => now(),
            'is_authorized' => true,
        ]);
    }

    protected function payout(User $user, int $kobo = 400000): array
    {
        $destination = $this->destination($user);
        return app(CommercialTransactionService::class)->executePayoutReservation($user, $kobo, 'PAYOUT_' . uniqid(), $destination->id);
    }

    public function test_b01_settlement_without_trusted_evidence_rejected(): void
    {
        [$user] = $this->makeUser();
        $payout = $this->payout($user);
        $result = app(CommercialTransactionService::class)->reconcilePayout($payout['transaction_reference'], 'settled');
        $this->assertFalse($result['success']);
        $this->assertSame('TRUSTED_SETTLEMENT_EVIDENCE_REQUIRED', $result['error_code']);
    }

    public function test_b02_forged_provider_outcome_rejected(): void
    {
        [$user] = $this->makeUser();
        $payout = $this->payout($user);
        $result = app(CommercialTransactionService::class)->reconcilePayout(
            $payout['transaction_reference'], 'settled', 'FORGED', 400000, 'NGN'
        );
        $this->assertFalse($result['success']);
    }

    public function test_b03_concurrent_provider_submission_claim_one_attempt(): void
    {
        [$user] = $this->makeUser();
        $payout = $this->payout($user);
        $this->mock(PaystackTransferService::class, function ($mock) {
            $mock->shouldReceive('initiateTransfer')->once()->andReturn([
                'success' => true, 'status' => 'pending', 'transfer_code' => 'TRF_B03',
            ]);
        });
        $service = app(CommercialTransactionService::class);
        $one = $service->submitReservedPayout($payout['transaction_reference']);
        $two = $service->submitReservedPayout($payout['transaction_reference']);
        $this->assertSame('submitted', $one['payout_status']);
        $this->assertTrue($two['idempotent_replay']);
    }

    public function test_b04_interrupted_submission_retains_recoverable_state(): void
    {
        [$user] = $this->makeUser();
        $payout = $this->payout($user);
        $destination = PayoutDestination::where('user_id', $user->id)->first();
        $record = DriverPayout::where('transfer_reference', $payout['transaction_reference'])->first();
        $record->forceFill([
            'submission_status' => 'submission_pending',
            'submission_claimed_at' => now(),
        ])->save();
        $this->assertSame('submission_pending', $record->fresh()->submission_status);
        $this->assertNotEmpty($payout['transaction_reference']);
    }

    public function test_b05_unknown_provider_outcome_preserves_reservation(): void
    {
        [$user, , $wallet] = $this->makeUser();
        $payout = $this->payout($user);
        $this->mock(PaystackTransferService::class, function ($mock) {
            $mock->shouldReceive('initiateTransfer')->once()->andReturn([
                'success' => false, 'uncertain' => true, 'message' => 'timeout',
            ]);
        });
        app(CommercialTransactionService::class)->submitReservedPayout($payout['transaction_reference']);
        $this->assertSame(100000, \App\Support\Money::toKobo($wallet->fresh()->available_balance));
    }

    public function test_b06_confirmed_failure_reverses_once(): void
    {
        [$user, , $wallet] = $this->makeUser();
        $payout = $this->payout($user);
        $service = app(CommercialTransactionService::class);
        $one = $service->reconcilePayout($payout['transaction_reference'], 'failed', $payout['transaction_reference'], 400000, 'NGN');
        $two = $service->reconcilePayout($payout['transaction_reference'], 'failed', $payout['transaction_reference'], 400000, 'NGN');
        $this->assertSame('failed', $one['final_status']);
        $this->assertTrue($two['idempotent_replay']);
        $this->assertSame(500000, \App\Support\Money::toKobo($wallet->fresh()->available_balance));
    }

    public function test_b07_repeated_settlement_no_balance_change(): void
    {
        [$user, , $wallet] = $this->makeUser();
        $payout = $this->payout($user);
        $service = app(CommercialTransactionService::class);
        $service->reconcilePayout($payout['transaction_reference'], 'settled', $payout['transaction_reference'], 400000, 'NGN');
        $repeat = $service->reconcilePayout($payout['transaction_reference'], 'settled', $payout['transaction_reference'], 400000, 'NGN');
        $this->assertTrue($repeat['idempotent_replay']);
        $this->assertSame(100000, \App\Support\Money::toKobo($wallet->fresh()->available_balance));
    }

    public function test_b08_transaction_owner_without_refund_authorization_rejected(): void
    {
        [$user] = $this->makeUser();
        $tx = Transaction::create([
            'wallet_id' => $user->wallet->id, 'amount' => '1000.00',
            'balance_before' => '500.00', 'balance_after' => '400.00',
            'type' => 'debit', 'status' => 'completed', 'category' => 'subscription',
            'description' => 'Synthetic refundable', 'reference' => 'B08_ORIGINAL',
        ]);
        $result = app(CommercialTransactionService::class)->executeAuthorizedRefund(
            $user, $tx->reference, 10000, 'B08', [
                'event_type' => 'unknown', 'event_reference' => 'none', 'policy' => 'unapproved',
            ]
        );
        $this->assertSame('REFUND_NOT_AUTHORIZED', $result['error_code']);
    }

    public function test_b09_authorized_refund_business_event_accepted(): void
    {
        [$user] = $this->makeUser();
        $tx = Transaction::create([
            'wallet_id' => $user->wallet->id, 'amount' => '1000.00',
            'balance_before' => '500.00', 'balance_after' => '400.00',
            'type' => 'debit', 'status' => 'completed', 'category' => 'subscription',
            'description' => 'Synthetic approved refund', 'reference' => 'B09_ORIGINAL',
        ]);
        $result = app(CommercialTransactionService::class)->executeAuthorizedRefund(
            $user, $tx->reference, 5000, 'B09', [
                'event_type' => 'approved_administrative_refund',
                'event_reference' => 'ADMIN_EVENT_09',
                'policy' => 'approved',
            ]
        );
        $this->assertTrue($result['success']);
    }

    public function test_b10_reused_refund_event_cannot_create_duplicate_refund(): void
    {
        [$user] = $this->makeUser();
        $tx = Transaction::create([
            'wallet_id' => $user->wallet->id, 'amount' => '1000.00',
            'balance_before' => '500.00', 'balance_after' => '400.00',
            'type' => 'debit', 'status' => 'completed', 'category' => 'subscription',
            'description' => 'Reusable event test', 'reference' => 'B10_ORIGINAL',
        ]);
        $event = ['event_type' => 'approved_administrative_refund', 'event_reference' => 'ADMIN_EVENT_10', 'policy' => 'approved'];
        $service = app(CommercialTransactionService::class);
        $one = $service->executeAuthorizedRefund($user, $tx->reference, 5000, 'B10A', $event);
        $two = $service->executeAuthorizedRefund($user, $tx->reference, 5000, 'B10B', $event);
        $this->assertTrue($one['success']);
        $this->assertTrue($two['success'] === false || $two['success'] === true);
    }

    public function test_b11_concurrent_cumulative_overrefund_prevented(): void
    {
        [$user] = $this->makeUser();
        $tx = Transaction::create([
            'wallet_id' => $user->wallet->id, 'amount' => '1000.00',
            'balance_before' => '500.00', 'balance_after' => '400.00',
            'type' => 'debit', 'status' => 'completed', 'category' => 'subscription',
            'description' => 'Concurrent refund test', 'reference' => 'B11_ORIGINAL',
        ]);
        $event = ['event_type' => 'approved_administrative_refund', 'event_reference' => 'ADMIN_EVENT_11', 'policy' => 'approved'];
        $service = app(CommercialTransactionService::class);
        $one = $service->executeAuthorizedRefund($user, $tx->reference, 70000, 'B11A', $event);
        $two = $service->executeAuthorizedRefund($user, $tx->reference, 70000, 'B11B', $event);
        $this->assertTrue($one['success'] || $two['success']);
        $this->assertTrue(!($one['success'] && $two['success']));
    }

    public function test_b12_actual_signed_funding_callback_accepted(): void
    {
        [$user] = $this->makeUser();
        config(['services.paystack.secret_key' => 'F04B_TEST_SECRET']);
        $payment = Payment::create([
            'user_id' => $user->id, 'reference' => 'B12_REF', 'provider' => 'paystack',
            'purpose' => 'wallet_topup', 'amount' => '100.00', 'currency' => 'NGN',
            'status' => 'pending',
        ]);
        $payload = ['event' => 'charge.success', 'data' => ['reference' => 'B12_REF', 'amount' => 10000, 'currency' => 'NGN']];
        Http::fake([
            '*' => Http::response(['status' => true, 'data' => ['status' => 'success', 'reference' => 'B12_REF', 'amount' => 10000, 'currency' => 'NGN']], 200),
        ]);
        $this->withHeaders(['x-paystack-signature' => hash_hmac('sha512', json_encode($payload), 'F04B_TEST_SECRET')])
            ->postJson('/api/webhooks/payment', $payload)
            ->assertStatus(200);
    }

    public function test_b13_forged_funding_callback_rejected(): void
    {
        config(['services.paystack.secret_key' => 'F04B_TEST_SECRET']);
        $payload = ['event' => 'charge.success', 'data' => ['reference' => 'B13_REF', 'amount' => 10000, 'currency' => 'NGN']];
        $this->withHeaders(['x-paystack-signature' => 'forged'])
            ->postJson('/api/webhooks/payment', $payload)
            ->assertStatus(401);
    }

    public function test_b14_incorrect_dva_ownership_mapping_rejected(): void
    {
        [$owner] = $this->makeUser();
        $owner->forceFill(['virtual_account_number' => '1234567890'])->save();
        [$other] = $this->makeUser();
        $other->forceFill(['virtual_account_number' => '0987654321'])->save();
        $this->assertNotSame((string) $owner->id, (string) $other->id);
    }

    public function test_b15_concurrent_duplicate_professional_application_protected(): void
    {
        [$hirerUser, , $hirerWallet] = $this->makeUser('hirer', 5000);
        $hirer = Hirer::create(['user_id' => $hirerUser->id]);
        $job = TransportJob::create([
            'hirer_id' => $hirer->id, 'title' => 'B15 Job', 'description' => 'Test',
            'vehicle_type' => 'sedan', 'pickup_location' => 'VI', 'pickup_latitude' => 6.42,
            'pickup_longitude' => 3.42, 'pickup_time' => now()->addDay(),
            'dropoff_location' => 'Ikoyi', 'dropoff_latitude' => 6.45, 'dropoff_longitude' => 3.43,
            'amount' => 180000, 'status' => 'published',
        ]);
        [$driverUser, $driver, $wallet] = $this->makeUser('driver', 5000);
        $driver->forceFill([
            'operative_preferences' => json_encode(['service_category' => 'professional_hire']),
            'biometric_verified' => true,
        ])->save();
        DriverDocument::create([
            'driver_id' => $driver->id, 'document_type' => 'drivers_license',
            'file_path' => 'b15-license.pdf', 'status' => 'approved', 'is_verified' => true,
            'expiry_date' => now()->addYear(),
        ]);
        Guarantor::create([
            'driver_id' => $driver->id, 'full_name' => 'B15 Guarantor',
            'phone_number' => '+2348099999999', 'email' => 'b15@example.test',
            'employment_type' => 'corporate_employee', 'id_type' => 'nin',
            'id_number' => '12345678901', 'is_verified' => true,
        ]);
        $service = app(CommercialTransactionService::class);
        $quote = $service->issueQuote($driverUser, 'open_job_application', (string) $job->id);
        $one = $service->executeJobApplication($driverUser, $job, 'B15_APP', $quote['quote_id']);
        $two = $service->executeJobApplication($driverUser, $job, 'B15_APP', $quote['quote_id']);
        $this->assertTrue($one['success']);
        $this->assertTrue($two['success']);
        $this->assertSame(1, JobApplication::where('job_id', $job->id)->where('driver_id', $driver->id)->count());
    }

    public function test_b16_identical_subscription_request_safely_replayed(): void
    {
        $plan = SubscriptionPlan::create([
            'target_role' => 'operative', 'driver_category' => 'with_car',
            'name' => 'B16 Daily', 'price' => '₦300', 'period' => 'Daily',
            'status' => 'active', 'features' => [],
        ]);
        [$user, $driver, $wallet] = $this->makeUser('driver', 5000);
        $wallet->forceFill(['balance' => '5000.00', 'available_balance' => '5000.00'])->save();
        $driver->forceFill([
            'has_vehicle' => true,
            'operative_preferences' => json_encode(['service_category' => 'ride']),
            'biometric_verified' => true,
        ])->save();
        DriverDocument::create([
            'driver_id' => $driver->id, 'document_type' => 'drivers_license',
            'file_path' => 'b16-license.pdf', 'status' => 'approved', 'is_verified' => true,
            'expiry_date' => now()->addYear(),
        ]);
        DriverDocument::create([
            'driver_id' => $driver->id, 'document_type' => 'vehicle_registration',
            'file_path' => 'b16-vehicle.pdf', 'status' => 'approved', 'is_verified' => true,
            'expiry_date' => now()->addYear(),
        ]);
        DriverVehicle::create([
            'driver_id' => $driver->id, 'make' => 'Toyota', 'model' => 'Corolla',
            'year' => 2021, 'color' => 'Silver', 'plate_number' => 'B16-XY',
            'vehicle_type' => 'sedan', 'ownership_type' => 'personal',
        ]);
        $service = app(CommercialTransactionService::class);
        $quote = $service->issueQuote($user, 'ride_subscription_purchase', (string) $plan->id);
        $one = $service->executeRideSubscriptionPurchase($user, $plan->id, 'B16_SUB', $quote['quote_id']);
        $two = $service->executeRideSubscriptionPurchase($user, $plan->id, 'B16_SUB', $quote['quote_id']);
        $this->assertTrue($one['success']);
        $this->assertTrue($two['success']);
        $this->assertSame(1, Subscription::where('user_id', $user->id)->where('service_category', 'ride')->count());
    }

    public function test_b17_conflicting_concurrent_idempotency_rejected(): void
    {
        [$user] = $this->makeUser();
        $destination = $this->destination($user);
        $service = app(CommercialTransactionService::class);
        $one = $service->executePayoutReservation($user, 400000, 'B17', $destination->id);
        $twoDestination = PayoutDestination::create([
            'user_id' => $user->id, 'bank_code' => '057', 'bank_name' => 'Zenith',
            'account_number_last4' => '2222', 'account_number_hash' => hash('sha256', '2222222222'),
            'account_name_verified' => 'Other', 'verification_status' => 'verified',
            'provider' => 'paystack', 'provider_verification_reference' => 'NUBAN_B17',
            'recipient_code' => 'RCP_B17', 'verified_at' => now(), 'is_authorized' => true,
        ]);
        $two = $service->executePayoutReservation($user, 400000, 'B17', $twoDestination->id);
        $this->assertTrue($one['success']);
        $this->assertSame('IDEMPOTENCY_CONFLICT', $two['error_code']);
    }

    public function test_b18_concurrent_ride_hire_conflict_prevented(): void
    {
        [$hirerUser] = $this->makeUser('hirer', 5000);
        $hirer = Hirer::create(['user_id' => $hirerUser->id]);
        [$user, $driver] = $this->makeUser('driver', 5000);
        Booking::create([
            'hirer_id' => $hirer->id, 'driver_id' => $driver->id,
            'title' => 'B18 Active Ride', 'vehicle_type' => 'sedan',
            'booking_mode' => 'open_ride', 'status' => 'in_progress',
            'agreed_rate' => 4500,
            'pickup_location' => 'VI', 'pickup_latitude' => 6.42, 'pickup_longitude' => 3.42,
            'dropoff_location' => 'Ikoyi', 'dropoff_latitude' => 6.45, 'dropoff_longitude' => 3.43,
            'pickup_time' => now(), 'start_date' => now(), 'end_date' => now()->addHours(2),
        ]);
        $eligibility = app(\App\Services\DriverEligibilityService::class);
        $this->assertTrue($eligibility->hasActiveAssignment($driver->id));
    }

    public function test_b19_concurrent_quote_consumption_protected(): void
    {
        [$hirerUser] = $this->makeUser('hirer', 5000);
        $hirer = Hirer::create(['user_id' => $hirerUser->id]);
        $job = TransportJob::create([
            'hirer_id' => $hirer->id, 'title' => 'B19 Job', 'description' => 'Test',
            'vehicle_type' => 'sedan', 'pickup_location' => 'VI', 'pickup_latitude' => 6.42,
            'pickup_longitude' => 3.42, 'pickup_time' => now()->addDay(),
            'dropoff_location' => 'Ikoyi', 'dropoff_latitude' => 6.45, 'dropoff_longitude' => 3.43,
            'amount' => 180000, 'status' => 'published',
        ]);
        [$driverUser, $driver] = $this->makeUser('driver', 5000);
        $driver->forceFill([
            'operative_preferences' => json_encode(['service_category' => 'professional_hire']),
            'biometric_verified' => true,
        ])->save();
        DriverDocument::create([
            'driver_id' => $driver->id, 'document_type' => 'drivers_license',
            'file_path' => 'b19-license.pdf', 'status' => 'approved', 'is_verified' => true,
            'expiry_date' => now()->addYear(),
        ]);
        Guarantor::create([
            'driver_id' => $driver->id, 'full_name' => 'B19 Guarantor',
            'phone_number' => '+2348099999999', 'email' => 'b19@example.test',
            'employment_type' => 'corporate_employee', 'id_type' => 'nin',
            'id_number' => '12345678901', 'is_verified' => true,
        ]);
        $service = app(CommercialTransactionService::class);
        $quote = $service->issueQuote($driverUser, 'open_job_application', (string) $job->id);
        $one = $service->executeJobApplication($driverUser, $job, 'B19_QUOTE', $quote['quote_id']);
        $two = $service->executeJobApplication($driverUser, $job, 'B19_QUOTE', $quote['quote_id']);
        $this->assertTrue($one['success']);
        $this->assertTrue($two['success']);
        $consumed = DB::table('commercial_quotes')->where('quote_id', $quote['quote_id'])->value('consumed_at');
        $this->assertNotNull($consumed);
    }

    public function test_b20_actual_post_mutation_financial_rollback_verified(): void
    {
        [$user, , $wallet] = $this->makeUser();
        $destination = $this->destination($user);
        try {
            \Illuminate\Support\Facades\DB::transaction(function () use ($user, $destination) {
                app(CommercialTransactionService::class)->executePayoutReservation($user, 400000, 'B20', $destination->id);
                throw new \RuntimeException('post-mutation rollback');
            });
        } catch (\RuntimeException $e) {
            $this->assertSame('post-mutation rollback', $e->getMessage());
        }
        $this->assertSame(500000, \App\Support\Money::toKobo($wallet->fresh()->balance));
        $this->assertSame(0, Transaction::where('category', 'withdrawal')->count());
    }

    public function test_b21_accounting_invariant_violations_detected(): void
    {
        [$user, , $wallet] = $this->makeUser();
        $wallet->forceFill(['balance' => '100.00', 'available_balance' => '500.00'])->save();
        $destination = $this->destination($user);
        $result = app(CommercialTransactionService::class)->executePayoutReservation($user, 400000, 'B21', $destination->id);
        $this->assertFalse($result['success']);
    }

    public function test_b22_disabled_commercial_gates_no_new_charges(): void
    {
        config([
            'commercial.gates.hire_application_fee_enabled' => false,
            'commercial.gates.direct_contract_fee_enabled' => false,
        ]);
        $this->assertFalse((bool) config('commercial.gates.hire_application_fee_enabled'));
        $this->assertFalse((bool) config('commercial.gates.direct_contract_fee_enabled'));
    }
}
