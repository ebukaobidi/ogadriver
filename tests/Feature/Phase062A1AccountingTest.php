<?php

namespace Tests\Feature;

use App\Models\Driver;
use App\Models\DriverDocument;
use App\Models\Guarantor;
use App\Models\Hirer;
use App\Models\Role;
use App\Models\Transaction;
use App\Models\TransportJob;
use App\Models\User;
use App\Models\Wallet;
use App\Models\PayoutDestination;
use App\Services\CommercialTransactionService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/**
 * Phase 06.2A.1 Financial Accounting Integrity, Refund Protection & HTTP API Integration Suite.
 */
class Phase062A1AccountingTest extends TestCase
{
    use RefreshDatabase;

    protected function makeQualifiedDriver(float $totalNgn, float $availableNgn): array
    {
        $role = Role::firstOrCreate(['slug' => 'driver'], ['name' => 'Driver', 'description' => 'Driver']);
        $user = User::create([
            'name' => 'Accounting Driver',
            'email' => uniqid('acct_drv_') . '@example.test',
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
            'full_name' => 'Verified Guarantor',
            'phone_number' => '+2348099999999',
            'email' => 'g@example.test',
            'employment_type' => 'corporate_employee',
            'id_type' => 'nin',
            'id_number' => '12345678901',
            'is_verified' => true,
        ]);
        $wallet = Wallet::create([
            'user_id' => $user->id,
            'balance' => $totalNgn,
            'available_balance' => $availableNgn,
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

    protected function makeJob(): TransportJob
    {
        $role = Role::firstOrCreate(['slug' => 'hirer'], ['name' => 'Hirer', 'description' => 'Hirer']);
        $hirerUser = User::create([
            'name' => 'Hirer',
            'email' => uniqid('acct_h_') . '@example.test',
            'phone' => '+23480' . random_int(10000000, 99999999),
            'password' => bcrypt('password'),
            'role_id' => $role->id,
            'is_active' => true,
        ]);
        $hirer = Hirer::create(['user_id' => $hirerUser->id]);

        return TransportJob::create([
            'hirer_id' => $hirer->id,
            'title' => 'Executive Chauffeur',
            'description' => 'Full-time',
            'vehicle_type' => 'sedan',
            'pickup_location' => 'VI',
            'pickup_latitude' => 6.4281,
            'pickup_longitude' => 3.4219,
            'pickup_time' => now()->addDay(),
            'dropoff_location' => 'Ikoyi',
            'dropoff_latitude' => 6.4541,
            'dropoff_longitude' => 3.4346,
            'amount' => 200000,
            'status' => 'published',
        ]);
    }

    public function test_unequal_total_and_available_balances_preserve_reserved_difference_on_application_debit(): void
    {
        config(['commercial.gates.hire_application_fee_enabled' => true]);

        // Total NGN 5,000, Available NGN 3,000, Reserved NGN 2,000
        [$user, , $wallet] = $this->makeQualifiedDriver(5000, 3000);
        $job = $this->makeJob();
        $svc = app(CommercialTransactionService::class);
        $quote = $svc->issueQuote($user, 'open_job_application', (string) $job->id);

        // Execute via actual HTTP POST /api/jobs/{id}/apply
        $res = $this->actingAs($user, 'sanctum')
            ->withHeader('Idempotency-Key', 'HTTP_APP_UNEQUAL_1')
            ->postJson("/api/jobs/{$job->id}/apply", [
                'quote_id' => $quote['quote_id'],
                'proposed_amount' => 200000,
            ]);

        $res->assertStatus(201)
            ->assertJsonPath('charged_kobo', 15000);

        $wallet->refresh();
        // Total: 4,850.00 | Available: 2,850.00 | Reserved difference: 2,000.00 preserved!
        $this->assertSame('4850.00', number_format((float) $wallet->balance, 2, '.', ''));
        $this->assertSame('2850.00', number_format((float) $wallet->available_balance, 2, '.', ''));
    }

    public function test_chargeable_application_rejects_missing_quote_missing_idempotency_and_policy_drift(): void
    {
        config(['commercial.gates.hire_application_fee_enabled' => true]);

        [$user] = $this->makeQualifiedDriver(5000, 5000);
        $job = $this->makeJob();
        $svc = app(CommercialTransactionService::class);

        // Missing idempotency key -> 422
        $this->actingAs($user, 'sanctum')
            ->postJson("/api/jobs/{$job->id}/apply", [])
            ->assertStatus(422)
            ->assertJsonPath('error_code', 'IDEMPOTENCY_KEY_REQUIRED');

        // Missing quote -> 422
        $this->actingAs($user, 'sanctum')
            ->withHeader('Idempotency-Key', 'HTTP_NO_QUOTE_1')
            ->postJson("/api/jobs/{$job->id}/apply", [])
            ->assertStatus(422)
            ->assertJsonPath('error_code', 'QUOTE_REQUIRED');

        // Changed policy version -> 409 QUOTE_POLICY_MISMATCH
        $quote = $svc->issueQuote($user, 'open_job_application', (string) $job->id);
        DB::table('commercial_quotes')->where('quote_id', $quote['quote_id'])->update(['policy_version' => '2025.01.old']);
        $this->actingAs($user, 'sanctum')
            ->withHeader('Idempotency-Key', 'HTTP_STALE_POLICY_1')
            ->postJson("/api/jobs/{$job->id}/apply", ['quote_id' => $quote['quote_id']])
            ->assertStatus(409)
            ->assertJsonPath('error_code', 'QUOTE_POLICY_MISMATCH');
    }

    public function test_cumulative_over_refund_with_different_idempotency_keys_and_credit_refund_are_rejected(): void
    {
        [$user, , $wallet] = $this->makeQualifiedDriver(5000, 5000);
        $svc = app(CommercialTransactionService::class);

        $payout = $svc->executePayoutReservation($user, 400000, 'PAYOUT_REFUND_TEST_1');
        $this->assertTrue($payout['success']);

        // Reconcile payout failure, then create an authorized refundable subscription debit scenario
        $reconciled = $svc->reconcilePayout(
            $payout['transaction_reference'],
            'failed',
            $payout['transaction_reference'],
            400000,
            'NGN'
        );
        $this->assertTrue($reconciled['success']);

        $wallet->refresh();
        $subscriptionDebit = Transaction::create([
            'wallet_id' => $wallet->id,
            'amount' => '40.00',
            'balance_before' => '5000.00',
            'balance_after' => '4960.00',
            'type' => 'debit',
            'status' => 'completed',
            'category' => 'subscription',
            'description' => 'Refundable synthetic subscription debit',
            'reference' => 'SUB_REFUND_ORIGINAL_1',
        ]);

        // First full NGN 400 refund succeeds
        $r1 = $svc->executeAuthorizedRefund($user, $subscriptionDebit->reference, 4000, 'REFUND_KEY_A', [
            'event_type' => 'approved_administrative_refund', 'event_reference' => 'PHASE_REFUND_A', 'policy' => 'approved',
        ]);
        $this->assertTrue($r1['success']);

        // Second refund using a DIFFERENT idempotency key -> rejected (CUMULATIVE_REFUND_EXCEEDS_ORIGINAL)
        $r2 = $svc->executeAuthorizedRefund($user, $subscriptionDebit->reference, 100, 'REFUND_KEY_B', [
            'event_type' => 'approved_administrative_refund', 'event_reference' => 'PHASE_REFUND_B', 'policy' => 'approved',
        ]);
        $this->assertFalse($r2['success']);
        $this->assertSame('CUMULATIVE_REFUND_EXCEEDS_ORIGINAL', $r2['error_code']);

        // Attempting to refund a credit transaction -> rejected (REFUND_INVALID_TRANSACTION_TYPE)
        $rCredit = $svc->executeAuthorizedRefund($user, $r1['refund_reference'], 100, 'REFUND_KEY_C', [
            'event_type' => 'approved_administrative_refund', 'event_reference' => 'PHASE_REFUND_C', 'policy' => 'approved',
        ]);
        $this->assertFalse($rCredit['success']);
        $this->assertSame('REFUND_INVALID_TRANSACTION_TYPE', $rCredit['error_code']);
    }
}
