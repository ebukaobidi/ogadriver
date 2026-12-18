<?php

namespace Tests\Feature;

use App\Models\Driver;
use App\Models\DriverDocument;
use App\Models\Guarantor;
use App\Models\Hirer;
use App\Models\JobApplication;
use App\Models\Role;
use App\Models\Transaction;
use App\Models\TransportJob;
use App\Models\User;
use App\Models\Wallet;
use App\Models\PayoutDestination;
use App\Services\CommercialTransactionService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use RuntimeException;
use Tests\TestCase;

/**
 * Phase 06.2A Actual Production Financial Transaction & Quote Verification Suite.
 */
class Phase062AFinancialTest extends TestCase
{
    use RefreshDatabase;

    protected function makeQualifiedHireDriver(float $balanceNgn): array
    {
        $role = Role::firstOrCreate(['slug' => 'driver'], ['name' => 'Driver', 'description' => 'Driver']);
        $user = User::create([
            'name' => 'Qualified Hire Driver',
            'email' => uniqid('fin_drv_') . '@example.test',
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
            'status' => 'verified',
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

    protected function makePublishedJob(): TransportJob
    {
        $role = Role::firstOrCreate(['slug' => 'hirer'], ['name' => 'Hirer', 'description' => 'Hirer']);
        $hirerUser = User::create([
            'name' => 'Job Hirer',
            'email' => uniqid('fin_hirer_') . '@example.test',
            'phone' => '+23480' . random_int(10000000, 99999999),
            'password' => bcrypt('password'),
            'role_id' => $role->id,
            'is_active' => true,
        ]);
        $hirer = Hirer::create(['user_id' => $hirerUser->id]);

        return TransportJob::create([
            'hirer_id' => $hirer->id,
            'title' => 'Corporate Executive Driver',
            'description' => 'Full-time Lagos chauffeur',
            'vehicle_type' => 'sedan',
            'pickup_location' => 'VI, Lagos',
            'pickup_latitude' => 6.4281,
            'pickup_longitude' => 3.4219,
            'pickup_time' => now()->addDay(),
            'dropoff_location' => 'Ikoyi, Lagos',
            'dropoff_latitude' => 6.4541,
            'dropoff_longitude' => 3.4346,
            'amount' => 200000,
            'status' => 'published',
        ]);
    }

    public function test_persisted_quote_validates_ownership_opportunity_and_expiry(): void
    {
        [$user] = $this->makeQualifiedHireDriver(200);
        [$otherUser] = $this->makeQualifiedHireDriver(200);
        $job = $this->makePublishedJob();
        $jobIdStr = (string) $job->id;
        $svc = app(CommercialTransactionService::class);

        $quote = $svc->issueQuote($user, 'open_job_application', $jobIdStr);
        $this->assertStringStartsWith('QT_', $quote['quote_id']);

        // Wrong account rejected
        $wrongAcct = $svc->validatePersistedQuote($quote['quote_id'], $otherUser, 'open_job_application', $jobIdStr);
        $this->assertFalse($wrongAcct['valid']);
        $this->assertSame('QUOTE_ACCOUNT_MISMATCH', $wrongAcct['code']);

        // Wrong opportunity rejected
        $wrongOpp = $svc->validatePersistedQuote($quote['quote_id'], $user, 'open_job_application', '99999');
        $this->assertFalse($wrongOpp['valid']);
        $this->assertSame('QUOTE_OPPORTUNITY_MISMATCH', $wrongOpp['code']);

        // Expired quote rejected
        DB::table('commercial_quotes')->where('quote_id', $quote['quote_id'])->update(['expires_at' => now()->subMinute()]);
        $expired = $svc->validatePersistedQuote($quote['quote_id'], $user, 'open_job_application', $jobIdStr);
        $this->assertFalse($expired['valid']);
        $this->assertSame('QUOTE_EXPIRED', $expired['code']);
    }

    public function test_atomic_job_application_debit_rollback_and_idempotency_conflict(): void
    {
        config(['commercial.gates.hire_application_fee_enabled' => true]);

        [$user, $driver, $wallet] = $this->makeQualifiedHireDriver(200); // NGN 200 (20,000 kobo)
        $job = $this->makePublishedJob();
        $svc = app(CommercialTransactionService::class);

        // FIN-10: Injected failure after debit rolls back BOTH wallet debit and JobApplication
        $rollbackQuote = $svc->issueQuote($user, 'open_job_application', (string) $job->id);
        try {
            $svc->executeJobApplication($user, $job, 'IDEM_ROLLBACK_1', $rollbackQuote['quote_id'], [], function () {
                throw new RuntimeException('Simulated post-debit failure');
            });
            $this->fail('Expected RuntimeException was not thrown.');
        } catch (RuntimeException $e) {
            $this->assertSame('Simulated post-debit failure', $e->getMessage());
        }
        $this->assertSame('200.00', number_format((float) $wallet->fresh()->available_balance, 2, '.', ''));
        $this->assertSame(0, JobApplication::count());
        $this->assertSame(0, Transaction::count());

        // Successful atomic NGN 150 debit -> remaining NGN 50 (5,000 kobo)
        $quote = $svc->issueQuote($user, 'open_job_application', (string) $job->id);
        $res = $svc->executeJobApplication($user, $job, 'IDEM_APP_1', $quote['quote_id'], ['proposed_amount' => 200000]);
        $this->assertTrue($res['success']);
        $this->assertSame(15000, $res['charged_kobo']);
        $this->assertSame(5000, $res['wallet_balance_kobo']);
        $this->assertSame(1, JobApplication::count());
        $this->assertSame(1, Transaction::count());

        // FIN-12: Reusing same idempotency key with conflicting payload -> 409 IDEMPOTENCY_CONFLICT
        $conflict = $svc->executeJobApplication($user, $job, 'IDEM_APP_1', null, ['proposed_amount' => 999999]);
        $this->assertFalse($conflict['success']);
        $this->assertSame(409, $conflict['status']);
        $this->assertSame('IDEMPOTENCY_CONFLICT', $conflict['error_code']);
    }

    public function test_payout_reservation_and_idempotent_compensating_refund(): void
    {
        [$user, , $wallet] = $this->makeQualifiedHireDriver(5000); // NGN 5,000
        $svc = app(CommercialTransactionService::class);

        // FIN-11: Payout reservation leaves funds reserved in pending_reconciliation
        $p1 = $svc->executePayoutReservation($user, 400000, 'IDEM_PAYOUT_1');
        $this->assertTrue($p1['success']);
        $this->assertSame('pending_reconciliation', $p1['payout_status']);
        $this->assertSame(100000, $p1['wallet_balance_kobo']);

        // Second NGN 4,000 payout blocked (insufficient available balance)
        $p2 = $svc->executePayoutReservation($user, 400000, 'IDEM_PAYOUT_2');
        $this->assertFalse($p2['success']);
        $this->assertSame('INSUFFICIENT_FUNDS', $p2['error_code']);

        // FIN-11: Authoritative payout failure reverses the reservation exactly once.
        $r1 = $svc->reconcilePayout(
            $p1['transaction_reference'],
            'failed',
            $p1['transaction_reference'],
            400000,
            'NGN'
        );
        $this->assertTrue($r1['success']);
        $this->assertSame(500000, $r1['wallet_balance_kobo']);

        // Replay the failure notification -> no duplicate credit.
        $r2 = $svc->reconcilePayout($p1['transaction_reference'], 'failed', $p1['transaction_reference'], 400000, 'NGN');
        $this->assertTrue($r2['idempotent_replay'] ?? false);
        $this->assertSame('5000.00', number_format((float) $wallet->fresh()->available_balance, 2, '.', ''));
        $this->assertSame(2, Transaction::where('wallet_id', $wallet->id)->count());
    }
}
