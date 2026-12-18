<?php

namespace Tests\Feature;

use App\Models\Booking;
use App\Models\Driver;
use App\Models\DriverDocument;
use App\Models\DriverVehicle;
use App\Models\Guarantor;
use App\Models\Hirer;
use App\Models\Role;
use App\Models\Subscription;
use App\Models\SubscriptionPlan;
use App\Models\Transaction;
use App\Models\TransportJob;
use App\Models\User;
use App\Models\Wallet;
use App\Services\CommercialTransactionService;
use App\Services\DriverEligibilityService;
use Carbon\Carbon;
use Database\Seeders\SubscriptionPlanSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use RuntimeException;
use Tests\TestCase;

/**
 * Ticket F02 — Ride Subscription and Entitlement Engineering (F02-01 through F02-25 + Section 23 Accounting).
 */
class TicketF02RideSubscriptionTest extends TestCase
{
    use RefreshDatabase;

    protected function tearDown(): void
    {
        Carbon::setTestNow();
        parent::tearDown();
    }

    protected function seedApprovedPlans(): array
    {
        $this->seed(SubscriptionPlanSeeder::class);

        return [
            'daily' => SubscriptionPlan::where('target_role', 'operative')->where('driver_category', 'with_car')->where('period', 'Daily')->firstOrFail(),
            'weekly' => SubscriptionPlan::where('target_role', 'operative')->where('driver_category', 'with_car')->where('period', 'Weekly')->firstOrFail(),
            'monthly' => SubscriptionPlan::where('target_role', 'operative')->where('driver_category', 'with_car')->where('period', 'Monthly')->firstOrFail(),
            'quarterly' => SubscriptionPlan::where('target_role', 'operative')->where('driver_category', 'with_car')->where('period', 'Quarterly')->firstOrFail(),
            'hire_daily' => SubscriptionPlan::where('target_role', 'operative')->where('driver_category', 'without_car')->where('period', 'Daily')->firstOrFail(),
            'employer' => SubscriptionPlan::where('target_role', 'employer')->firstOrFail(),
        ];
    }

    protected function makeRidePartner(
        float $totalNgn = 10000.00,
        float $availNgn = 8000.00,
        string $serviceCategory = 'ride',
        bool $withGuarantor = false,
        bool $withVehicle = true
    ): array {
        $role = Role::firstOrCreate(['slug' => 'driver'], ['name' => 'Driver', 'description' => 'Driver']);
        $user = User::create([
            'name' => 'F02 Partner Driver',
            'email' => uniqid('f02_drv_') . '@example.test',
            'phone' => '+23480' . random_int(10000000, 99999999),
            'password' => bcrypt('password'),
            'role_id' => $role->id,
            'is_active' => true,
        ]);

        $driver = Driver::create([
            'user_id' => $user->id,
            'status' => 'active',
            'has_vehicle' => $withVehicle,
            'is_available' => true,
            'hire_points' => 45,
        ]);
        $driver->forceFill([
            'biometric_verified' => true,
            'operative_preferences' => json_encode(['service_category' => $serviceCategory]),
        ])->save();

        DriverDocument::create([
            'driver_id' => $driver->id,
            'document_type' => 'drivers_license',
            'file_path' => 'driver-documents/f02_lic.pdf',
            'status' => 'approved',
            'is_verified' => true,
            'expiry_date' => now()->addYear(),
        ]);

        if ($withVehicle) {
            DriverVehicle::create([
                'driver_id' => $driver->id,
                'make' => 'Toyota',
                'model' => 'Corolla',
                'year' => 2021,
                'color' => 'Silver',
                'plate_number' => 'LAG-' . random_int(100, 999) . 'XY',
                'vehicle_type' => 'sedan',
                'ownership_type' => 'personal',
            ]);
            DriverDocument::create([
                'driver_id' => $driver->id,
                'document_type' => 'vehicle_registration',
                'file_path' => 'driver-documents/f02_veh.pdf',
                'status' => 'approved',
                'is_verified' => true,
                'expiry_date' => now()->addYear(),
            ]);
        }

        if ($withGuarantor) {
            Guarantor::create([
                'driver_id' => $driver->id,
                'full_name' => 'F02 Guarantor',
                'phone_number' => '+2348091234567',
                'email' => 'f02_g@example.test',
                'employment_type' => 'corporate_employee',
                'id_type' => 'nin',
                'id_number' => '12345678901',
                'is_verified' => true,
            ]);
        }

        $wallet = Wallet::create([
            'user_id' => $user->id,
            'balance' => number_format($totalNgn, 2, '.', ''),
            'available_balance' => number_format($availNgn, 2, '.', ''),
            'currency' => 'NGN',
        ]);

        return [$user->fresh(), $driver->fresh(), $wallet->fresh()];
    }

    protected function makeHirer(): array
    {
        $hRole = Role::firstOrCreate(['slug' => 'hirer'], ['name' => 'Hirer', 'description' => 'Hirer']);
        $hUser = User::create([
            'name' => 'F02 Hirer',
            'email' => uniqid('f02_h_') . '@example.test',
            'phone' => '+23480' . random_int(10000000, 99999999),
            'password' => bcrypt('password'),
            'role_id' => $hRole->id,
            'is_active' => true,
        ]);
        $hirer = Hirer::create(['user_id' => $hUser->id]);
        return [$hUser, $hirer];
    }

    protected function makeOpenRideBooking(Hirer $hirer): Booking
    {
        return Booking::create([
            'hirer_id' => $hirer->id,
            'driver_id' => null,
            'title' => 'F02 Street Ride',
            'vehicle_type' => 'sedan',
            'booking_mode' => 'open_ride',
            'status' => 'pending',
            'pickup_location' => 'Victoria Island',
            'pickup_latitude' => 6.4281,
            'pickup_longitude' => 3.4219,
            'dropoff_location' => 'Lekki Phase 1',
            'dropoff_latitude' => 6.4474,
            'dropoff_longitude' => 3.4702,
            'pickup_time' => now()->addMinutes(15),
            'agreed_rate' => 4500,
        ]);
    }

    public function test_f02_01_valid_authorized_subscription_plan(): void
    {
        $plans = $this->seedApprovedPlans();
        [$user] = $this->makeRidePartner(0, 0);

        // Plan browsing & discovery is free even with 0 wallet balance
        $listRes = $this->actingAs($user, 'sanctum')->getJson('/api/subscription/plans');
        $listRes->assertStatus(200)->assertJsonPath('success', true);

        $svc = app(CommercialTransactionService::class);
        $this->assertSame(30000, $svc->validateAuthoritativeRidePlan($plans['daily']->id)['price_kobo']);
        $this->assertSame(175000, $svc->validateAuthoritativeRidePlan($plans['weekly']->id)['price_kobo']);
        $this->assertSame(600000, $svc->validateAuthoritativeRidePlan($plans['monthly']->id)['price_kobo']);
        $this->assertSame(1350000, $svc->validateAuthoritativeRidePlan($plans['quarterly']->id)['price_kobo']);

        $quoteRes = $this->actingAs($user, 'sanctum')->postJson('/api/commercial/quotes', [
            'activity' => 'ride_subscription_purchase',
            'plan_id' => $plans['daily']->id,
        ]);

        $quoteRes->assertStatus(201)
            ->assertJsonPath('success', true)
            ->assertJsonPath('account_id', (string) $user->id)
            ->assertJsonPath('activity', 'ride_subscription_purchase')
            ->assertJsonPath('plan_id', $plans['daily']->id)
            ->assertJsonPath('service_category', 'ride')
            ->assertJsonPath('currency', 'NGN')
            ->assertJsonPath('nominal_fee_kobo', 30000)
            ->assertJsonPath('effective_charge_kobo', 30000)
            ->assertJsonPath('wallet_balance_kobo', 0)
            ->assertJsonPath('min_deposit_kobo', 500000)
            ->assertJsonPath('eligible', true)
            ->assertJsonPath('fee_enabled', true)
            ->assertJsonPath('already_active', false)
            ->assertJsonPath('policy_version', CommercialTransactionService::POLICY_VERSION);

        $this->assertNotEmpty($quoteRes->json('quote_id'));
        $this->assertNotEmpty($quoteRes->json('entitlement_start'));
        $this->assertNotEmpty($quoteRes->json('entitlement_expiry'));
        $this->assertNotEmpty($quoteRes->json('issued_at'));
        $this->assertNotEmpty($quoteRes->json('expires_at'));
    }

    public function test_f02_02_nonexistent_plan(): void
    {
        $this->seedApprovedPlans();
        [$user] = $this->makeRidePartner(5000, 5000);

        $this->actingAs($user, 'sanctum')->postJson('/api/commercial/quotes', [
            'activity' => 'ride_subscription_purchase',
            'plan_id' => 999999,
        ])->assertStatus(404)->assertJsonPath('error_code', 'PLAN_NOT_FOUND');

        $this->actingAs($user, 'sanctum')
            ->withHeader('Idempotency-Key', 'F02_02_KEY')
            ->postJson('/api/subscription/subscribe', ['plan_id' => 999999, 'quote_id' => 'QT_ANY'])
            ->assertStatus(404)
            ->assertJsonPath('error_code', 'PLAN_NOT_FOUND');

        $this->assertSame(0, Transaction::count());
        $this->assertSame(0, Subscription::count());
    }

    public function test_f02_03_inactive_plan(): void
    {
        $plans = $this->seedApprovedPlans();
        $plans['daily']->update(['status' => 'inactive']);
        [$user] = $this->makeRidePartner(5000, 5000);

        $this->actingAs($user, 'sanctum')->postJson('/api/commercial/quotes', [
            'activity' => 'ride_subscription_purchase',
            'plan_id' => $plans['daily']->id,
        ])->assertStatus(422)->assertJsonPath('error_code', 'PLAN_INACTIVE');

        $this->actingAs($user, 'sanctum')
            ->withHeader('Idempotency-Key', 'F02_03_KEY')
            ->postJson('/api/subscription/subscribe', ['plan_id' => $plans['daily']->id, 'quote_id' => 'QT_ANY'])
            ->assertStatus(422)
            ->assertJsonPath('error_code', 'PLAN_INACTIVE');
    }

    public function test_f02_04_incompatible_service_category(): void
    {
        $plans = $this->seedApprovedPlans();
        [$user] = $this->makeRidePartner(5000, 5000);

        // Hire-only (without_car) plan rejected for Ride subscription purchase
        $this->actingAs($user, 'sanctum')->postJson('/api/commercial/quotes', [
            'activity' => 'ride_subscription_purchase',
            'plan_id' => $plans['hire_daily']->id,
        ])->assertStatus(422)->assertJsonPath('error_code', 'PLAN_INCOMPATIBLE_SERVICE');

        $this->actingAs($user, 'sanctum')
            ->withHeader('Idempotency-Key', 'F02_04_HIRE_PLAN')
            ->postJson('/api/subscription/subscribe', ['plan_id' => $plans['hire_daily']->id, 'quote_id' => 'QT_ANY'])
            ->assertStatus(422)
            ->assertJsonPath('error_code', 'PLAN_INCOMPATIBLE_SERVICE');

        // Employer plan rejected for Partner driver
        $this->actingAs($user, 'sanctum')->postJson('/api/commercial/quotes', [
            'activity' => 'ride_subscription_purchase',
            'plan_id' => $plans['employer']->id,
        ])->assertStatus(422)->assertJsonPath('error_code', 'PLAN_INCOMPATIBLE_SERVICE');

        // Hire-only driver without Ride preference cannot bypass via client override
        [$hireOnlyUser] = $this->makeRidePartner(5000, 5000, 'professional_hire', true, true);
        $this->actingAs($hireOnlyUser, 'sanctum')->postJson('/api/commercial/quotes', [
            'activity' => 'ride_subscription_purchase',
            'plan_id' => $plans['daily']->id,
            'service_preference' => 'ride',
        ])->assertStatus(403)->assertJsonPath('error_code', 'RIDE_QUALIFICATION_REQUIRED');
    }

    public function test_f02_05_client_supplied_price_manipulation(): void
    {
        $plans = $this->seedApprovedPlans();
        [$user, , $wallet] = $this->makeRidePartner(10000, 10000);

        // Attempt price manipulation during quote issuance
        $this->actingAs($user, 'sanctum')->postJson('/api/commercial/quotes', [
            'activity' => 'ride_subscription_purchase',
            'plan_id' => $plans['monthly']->id,
            'amount' => 100,
        ])->assertStatus(422)->assertJsonPath('error_code', 'CLIENT_PRICE_MANIPULATION_REJECTED');

        // Issue valid quote, then attempt price manipulation during purchase
        $validQuote = $this->actingAs($user, 'sanctum')->postJson('/api/commercial/quotes', [
            'activity' => 'ride_subscription_purchase',
            'plan_id' => $plans['monthly']->id,
        ])->assertStatus(201)->json();

        $this->actingAs($user, 'sanctum')
            ->withHeader('Idempotency-Key', 'F02_05_TAMPER_1')
            ->postJson('/api/subscription/subscribe', [
                'plan_id' => $plans['monthly']->id,
                'quote_id' => $validQuote['quote_id'],
                'price' => '₦50',
            ])->assertStatus(422)->assertJsonPath('error_code', 'CLIENT_PRICE_MANIPULATION_REJECTED');

        $this->actingAs($user, 'sanctum')
            ->withHeader('Idempotency-Key', 'F02_05_TAMPER_2')
            ->postJson('/api/subscription/subscribe', [
                'plan_id' => $plans['monthly']->id,
                'quote_id' => $validQuote['quote_id'],
                'currency' => 'USD',
            ])->assertStatus(422)->assertJsonPath('error_code', 'CLIENT_PRICE_MANIPULATION_REJECTED');

        $this->assertSame('10000.00', number_format((float) $wallet->fresh()->available_balance, 2, '.', ''));
        $this->assertSame(0, Subscription::count());
    }

    public function test_f02_06_missing_required_quote(): void
    {
        $plans = $this->seedApprovedPlans();
        [$user] = $this->makeRidePartner(10000, 10000);

        $this->actingAs($user, 'sanctum')
            ->withHeader('Idempotency-Key', 'F02_06_NO_QUOTE')
            ->postJson('/api/subscription/subscribe', ['plan_id' => $plans['daily']->id])
            ->assertStatus(422)
            ->assertJsonPath('error_code', 'QUOTE_REQUIRED');

        // Plural alias & renew alias also enforce quote requirement (zero legacy bypass)
        $this->actingAs($user, 'sanctum')
            ->withHeader('Idempotency-Key', 'F02_06_PLURAL')
            ->postJson('/api/subscriptions/subscribe', ['plan_id' => $plans['daily']->id])
            ->assertStatus(422)
            ->assertJsonPath('error_code', 'QUOTE_REQUIRED');

        $this->actingAs($user, 'sanctum')
            ->postJson('/api/subscription/recurring-charge', [
                'authorization_code' => 'AUTH_123',
                'email' => $user->email,
                'amount' => 300,
            ])->assertStatus(403)->assertJsonPath('error_code', 'RECURRING_DIRECT_DEBIT_DISABLED');
    }

    public function test_f02_07_wrong_quote_account_or_plan(): void
    {
        $plans = $this->seedApprovedPlans();
        [$userA] = $this->makeRidePartner(10000, 10000);
        [$userB] = $this->makeRidePartner(10000, 10000);
        [, $hirer] = $this->makeHirer();
        $svc = app(CommercialTransactionService::class);

        // Quote belonging to User B used by User A -> 403 QUOTE_ACCOUNT_MISMATCH
        $quoteB = $svc->issueQuote($userB, 'ride_subscription_purchase', (string) $plans['daily']->id);
        $this->actingAs($userA, 'sanctum')
            ->withHeader('Idempotency-Key', 'F02_07_WRONG_ACCT')
            ->postJson('/api/subscription/subscribe', [
                'plan_id' => $plans['daily']->id,
                'quote_id' => $quoteB['quote_id'],
            ])->assertStatus(403)->assertJsonPath('error_code', 'QUOTE_ACCOUNT_MISMATCH');

        // Quote for Daily plan used to purchase Monthly plan -> 422 QUOTE_PLAN_MISMATCH
        $dailyQuoteA = $svc->issueQuote($userA, 'ride_subscription_purchase', (string) $plans['daily']->id);
        $this->actingAs($userA, 'sanctum')
            ->withHeader('Idempotency-Key', 'F02_07_WRONG_PLAN')
            ->postJson('/api/subscription/subscribe', [
                'plan_id' => $plans['monthly']->id,
                'quote_id' => $dailyQuoteA['quote_id'],
            ])->assertStatus(422)->assertJsonPath('error_code', 'QUOTE_PLAN_MISMATCH');

        // Quote for job application used for Ride subscription -> 422 QUOTE_ACTION_MISMATCH
        [$dualUser] = $this->makeRidePartner(10000, 10000, 'dual_service', true, true);
        $job = TransportJob::create([
            'hirer_id' => $hirer->id, 'title' => 'J', 'description' => 'D', 'vehicle_type' => 'sedan',
            'pickup_location' => 'VI', 'pickup_latitude' => 6.42, 'pickup_longitude' => 3.42, 'pickup_time' => now()->addDay(),
            'dropoff_location' => 'Ikoyi', 'dropoff_latitude' => 6.45, 'dropoff_longitude' => 3.43, 'amount' => 150000, 'status' => 'published',
        ]);
        $jobQuote = $svc->issueQuote($dualUser, 'open_job_application', (string) $job->id);
        $this->actingAs($dualUser, 'sanctum')
            ->withHeader('Idempotency-Key', 'F02_07_WRONG_ACT')
            ->postJson('/api/subscription/subscribe', [
                'plan_id' => $plans['daily']->id,
                'quote_id' => $jobQuote['quote_id'],
            ])->assertStatus(422)->assertJsonPath('error_code', 'QUOTE_ACTION_MISMATCH');
    }

    public function test_f02_08_expired_or_consumed_quote(): void
    {
        $plans = $this->seedApprovedPlans();
        [$user] = $this->makeRidePartner(10000, 10000);
        $svc = app(CommercialTransactionService::class);

        $expiredQuote = $svc->issueQuote($user, 'ride_subscription_purchase', (string) $plans['daily']->id);
        DB::table('commercial_quotes')->where('quote_id', $expiredQuote['quote_id'])->update(['expires_at' => now()->subMinute()]);

        $this->actingAs($user, 'sanctum')
            ->withHeader('Idempotency-Key', 'F02_08_EXP')
            ->postJson('/api/subscription/subscribe', [
                'plan_id' => $plans['daily']->id,
                'quote_id' => $expiredQuote['quote_id'],
            ])->assertStatus(422)->assertJsonPath('error_code', 'QUOTE_EXPIRED');

        $consumedQuote = $svc->issueQuote($user, 'ride_subscription_purchase', (string) $plans['daily']->id);
        DB::table('commercial_quotes')->where('quote_id', $consumedQuote['quote_id'])->update(['consumed_at' => now()]);

        $this->actingAs($user, 'sanctum')
            ->withHeader('Idempotency-Key', 'F02_08_CONS')
            ->postJson('/api/subscription/subscribe', [
                'plan_id' => $plans['daily']->id,
                'quote_id' => $consumedQuote['quote_id'],
            ])->assertStatus(409)->assertJsonPath('error_code', 'QUOTE_ALREADY_CONSUMED');
    }

    public function test_f02_09_changed_price_or_policy_version(): void
    {
        $plans = $this->seedApprovedPlans();
        [$user] = $this->makeRidePartner(10000, 10000);
        $svc = app(CommercialTransactionService::class);

        // Policy version drift
        $polQuote = $svc->issueQuote($user, 'ride_subscription_purchase', (string) $plans['monthly']->id);
        DB::table('commercial_quotes')->where('quote_id', $polQuote['quote_id'])->update(['policy_version' => '2025.01.stale']);

        $this->actingAs($user, 'sanctum')
            ->withHeader('Idempotency-Key', 'F02_09_POL')
            ->postJson('/api/subscription/subscribe', [
                'plan_id' => $plans['monthly']->id,
                'quote_id' => $polQuote['quote_id'],
            ])->assertStatus(409)->assertJsonPath('error_code', 'QUOTE_POLICY_MISMATCH');

        // Authoritative plan price changed after quote issuance -> require renewed consent
        $priceQuote = $svc->issueQuote($user, 'ride_subscription_purchase', (string) $plans['monthly']->id);
        $plans['monthly']->update(['price' => '₦6,500']);

        $this->actingAs($user, 'sanctum')
            ->withHeader('Idempotency-Key', 'F02_09_PRICE')
            ->postJson('/api/subscription/subscribe', [
                'plan_id' => $plans['monthly']->id,
                'quote_id' => $priceQuote['quote_id'],
            ])->assertStatus(409)->assertJsonPath('error_code', 'QUOTE_PRICE_CHANGED');

        $this->assertSame(0, Transaction::count());
        $this->assertSame(0, Subscription::count());
    }

    public function test_f02_10_insufficient_eligible_wallet_funds(): void
    {
        $plans = $this->seedApprovedPlans();
        // Total 7,000, Available 4,000 (3,000 reserved) -> insufficient for 6,000 Monthly plan
        [$user, , $wallet] = $this->makeRidePartner(7000, 4000);
        $svc = app(CommercialTransactionService::class);

        $quote = $svc->issueQuote($user, 'ride_subscription_purchase', (string) $plans['monthly']->id);
        $res = $this->actingAs($user, 'sanctum')
            ->withHeader('Idempotency-Key', 'F02_10_INSUFF')
            ->postJson('/api/subscription/subscribe', [
                'plan_id' => $plans['monthly']->id,
                'quote_id' => $quote['quote_id'],
            ]);

        $res->assertStatus(402)
            ->assertJsonPath('error_code', 'INSUFFICIENT_WALLET_BALANCE')
            ->assertJsonPath('required_kobo', 600000)
            ->assertJsonPath('available_kobo', 400000)
            ->assertJsonPath('shortfall_kobo', 200000)
            ->assertJsonPath('min_deposit_kobo', 500000);

        $this->assertSame('7000.00', number_format((float) $wallet->fresh()->balance, 2, '.', ''));
        $this->assertSame('4000.00', number_format((float) $wallet->fresh()->available_balance, 2, '.', ''));
        $this->assertNull(DB::table('commercial_quotes')->where('quote_id', $quote['quote_id'])->value('consumed_at'));

        // Section 17: NGN 5,000 is NOT a permanent balance floor — a driver with NGN 800 available CAN purchase NGN 300 Daily
        [$lowFloorUser, , $lowWallet] = $this->makeRidePartner(800, 800);
        $dailyQuote = $svc->issueQuote($lowFloorUser, 'ride_subscription_purchase', (string) $plans['daily']->id);
        $this->actingAs($lowFloorUser, 'sanctum')
            ->withHeader('Idempotency-Key', 'F02_10_LOW_FLOOR_OK')
            ->postJson('/api/subscription/subscribe', [
                'plan_id' => $plans['daily']->id,
                'quote_id' => $dailyQuote['quote_id'],
            ])->assertStatus(201)->assertJsonPath('charged_kobo', 30000);
        $this->assertSame('500.00', number_format((float) $lowWallet->fresh()->available_balance, 2, '.', ''));
    }

    public function test_f02_11_successful_atomic_subscription_purchase(): void
    {
        $plans = $this->seedApprovedPlans();
        [$user, , $wallet] = $this->makeRidePartner(0, 0);

        // Simulate original wallet deposit (category = 'deposit') so we verify subscription debit is distinct
        $wallet->credit(10000.00, 'credit', 'deposit', 'Initial wallet deposit', 'DEP_F02_11');

        $quote = $this->actingAs($user, 'sanctum')->postJson('/api/commercial/quotes', [
            'activity' => 'ride_subscription_purchase',
            'plan_id' => $plans['monthly']->id,
        ])->assertStatus(201)->json();

        $subRes = $this->actingAs($user, 'sanctum')
            ->withHeader('Idempotency-Key', 'F02_11_PURCHASE')
            ->postJson('/api/subscription/subscribe', [
                'plan_id' => $plans['monthly']->id,
                'quote_id' => $quote['quote_id'],
            ]);

        $subRes->assertStatus(201)
            ->assertJsonPath('success', true)
            ->assertJsonPath('entitlement_status', 'active')
            ->assertJsonPath('service_category', 'ride')
            ->assertJsonPath('charged_kobo', 600000)
            ->assertJsonPath('wallet_balance_kobo', 400000)
            ->assertJsonPath('wallet_total_kobo', 400000);

        $txRef = $subRes->json('transaction_reference');
        $subId = $subRes->json('subscription_id');
        $this->assertNotEmpty($txRef);
        $this->assertNotEmpty($subId);

        $sub = Subscription::findOrFail($subId);
        $tx = Transaction::where('reference', $txRef)->firstOrFail();
        $this->assertSame($tx->id, (int) $sub->transaction_id);
        $this->assertSame('debit', $tx->type);
        $this->assertSame('subscription', $tx->category);
        $this->assertSame('completed', $tx->status);
        $this->assertSame('6000.00', number_format((float) $tx->amount, 2, '.', ''));
        $this->assertSame(1, Transaction::where('category', 'deposit')->count());
        $this->assertSame(1, Transaction::where('category', 'subscription')->count());
        $this->assertNotNull(DB::table('commercial_quotes')->where('quote_id', $quote['quote_id'])->value('consumed_at'));

        // Status endpoint reflects active authoritative Ride entitlement
        $this->actingAs($user->fresh(), 'sanctum')->getJson('/api/subscription/status')
            ->assertStatus(200)
            ->assertJsonPath('entitlement_status', 'active')
            ->assertJsonPath('ride_entitlement_active', true);
    }

    public function test_f02_12_identical_idempotent_replay(): void
    {
        $plans = $this->seedApprovedPlans();
        [$user, , $wallet] = $this->makeRidePartner(5000, 5000);
        $quote = app(CommercialTransactionService::class)->issueQuote($user, 'ride_subscription_purchase', (string) $plans['weekly']->id);

        $first = $this->actingAs($user, 'sanctum')
            ->withHeader('Idempotency-Key', 'F02_12_IDEMP')
            ->postJson('/api/subscription/subscribe', [
                'plan_id' => $plans['weekly']->id,
                'quote_id' => $quote['quote_id'],
            ])->assertStatus(201);

        $replay = $this->actingAs($user, 'sanctum')
            ->withHeader('Idempotency-Key', 'F02_12_IDEMP')
            ->postJson('/api/subscription/subscribe', [
                'plan_id' => $plans['weekly']->id,
                'quote_id' => $quote['quote_id'],
            ])->assertStatus(201);

        $this->assertTrue($replay->json('idempotent_replay'));
        $this->assertSame($first->json('subscription_id'), $replay->json('subscription_id'));
        $this->assertSame($first->json('transaction_reference'), $replay->json('transaction_reference'));
        $this->assertSame(1, Subscription::count());
        $this->assertSame(1, Transaction::count());
        $this->assertSame('3250.00', number_format((float) $wallet->fresh()->available_balance, 2, '.', ''));
    }

    public function test_f02_13_conflicting_idempotency_payload(): void
    {
        $plans = $this->seedApprovedPlans();
        [$user] = $this->makeRidePartner(10000, 10000);
        $svc = app(CommercialTransactionService::class);
        $quote = $svc->issueQuote($user, 'ride_subscription_purchase', (string) $plans['daily']->id);

        $this->actingAs($user, 'sanctum')
            ->withHeader('Idempotency-Key', 'F02_13_CONFLICT')
            ->postJson('/api/subscription/subscribe', [
                'plan_id' => $plans['daily']->id,
                'quote_id' => $quote['quote_id'],
            ])->assertStatus(201);

        // Reuse same Idempotency-Key with a different plan_id -> 409 IDEMPOTENCY_CONFLICT
        $this->actingAs($user, 'sanctum')
            ->withHeader('Idempotency-Key', 'F02_13_CONFLICT')
            ->postJson('/api/subscription/subscribe', [
                'plan_id' => $plans['monthly']->id,
                'quote_id' => $quote['quote_id'],
            ])->assertStatus(409)->assertJsonPath('error_code', 'IDEMPOTENCY_CONFLICT');

        // Corrupt stored idempotency JSON -> 500 IDEMPOTENCY_CORRUPT_STATE (never fabricated success)
        DB::table('financial_idempotency_keys')->where('idempotency_key', 'F02_13_CONFLICT')->update(['response_payload' => '{corrupt']);
        $this->actingAs($user, 'sanctum')
            ->withHeader('Idempotency-Key', 'F02_13_CONFLICT')
            ->postJson('/api/subscription/subscribe', [
                'plan_id' => $plans['daily']->id,
                'quote_id' => $quote['quote_id'],
            ])->assertStatus(500)->assertJsonPath('error_code', 'IDEMPOTENCY_CORRUPT_STATE');

        $this->assertSame(1, Subscription::count());
        $this->assertSame(1, Transaction::count());
    }

    public function test_f02_14_existing_active_ride_entitlement_prevents_unnecessary_daily_charge(): void
    {
        $plans = $this->seedApprovedPlans();
        [$user, , $wallet] = $this->makeRidePartner(10000, 10000);
        $svc = app(CommercialTransactionService::class);

        // 1. Purchase 30-day Monthly Ride subscription (NGN 6,000 -> remaining NGN 4,000)
        $monthlyQuote = $svc->issueQuote($user, 'ride_subscription_purchase', (string) $plans['monthly']->id);
        $monthlyRes = $this->actingAs($user, 'sanctum')
            ->withHeader('Idempotency-Key', 'F02_14_MONTHLY')
            ->postJson('/api/subscription/subscribe', [
                'plan_id' => $plans['monthly']->id,
                'quote_id' => $monthlyQuote['quote_id'],
            ])->assertStatus(201);

        $monthlySub = Subscription::findOrFail($monthlyRes->json('subscription_id'));
        $originalEndsAt = $monthlySub->ends_at->toIso8601String();

        // 2. Attempt Daily Ride purchase while Monthly is active -> zero charge, existing entitlement returned, expiry NOT shortened
        $dailyQuote = $this->actingAs($user->fresh(), 'sanctum')->postJson('/api/commercial/quotes', [
            'activity' => 'daily_ride_access',
            'plan_id' => $plans['daily']->id,
        ])->assertStatus(201);
        $dailyQuote->assertJsonPath('already_active', true)->assertJsonPath('effective_charge_kobo', 0);

        $dailySubRes = $this->actingAs($user->fresh(), 'sanctum')
            ->withHeader('Idempotency-Key', 'F02_14_DAILY_NOOP')
            ->postJson('/api/subscription/subscribe', [
                'plan_id' => $plans['daily']->id,
                'quote_id' => $dailyQuote->json('quote_id'),
            ]);

        $dailySubRes->assertStatus(200)
            ->assertJsonPath('already_active', true)
            ->assertJsonPath('entitlement_status', 'already_active')
            ->assertJsonPath('charged_kobo', 0)
            ->assertJsonPath('subscription_id', $monthlySub->id)
            ->assertJsonPath('expires_at', $originalEndsAt);

        $this->assertSame('4000.00', number_format((float) $wallet->fresh()->available_balance, 2, '.', ''));
        $this->assertSame(1, Transaction::count());
        $this->assertSame(1, Subscription::count());
        $this->assertSame($originalEndsAt, $monthlySub->fresh()->ends_at->toIso8601String());

        // 3. Overlapping non-daily purchase attempt is blocked until owner approves stacking/upgrade rules
        $this->actingAs($user->fresh(), 'sanctum')->postJson('/api/commercial/quotes', [
            'activity' => 'ride_subscription_purchase',
            'plan_id' => $plans['weekly']->id,
        ])->assertStatus(409)->assertJsonPath('error_code', 'OVERLAPPING_SUBSCRIPTION_NOT_PERMITTED');
    }

    public function test_f02_15_missing_or_invalid_payment_evidence(): void
    {
        [$user] = $this->makeRidePartner(5000, 5000);
        $elig = app(DriverEligibilityService::class);

        // 1. Blank payment_status -> REJECTED
        $s1 = Subscription::create([
            'user_id' => $user->id, 'type' => 'ride_daily', 'service_category' => 'ride',
            'status' => 'active', 'amount' => 300, 'starts_at' => now()->subMinute(), 'ends_at' => now()->addDay(),
        ]);
        $this->assertFalse($elig->hasActiveRideSubscription($user));
        $s1->delete();

        // 2. Pending / Failed payment_status -> REJECTED
        foreach (['pending', 'failed'] as $badStatus) {
            $s = Subscription::create([
                'user_id' => $user->id, 'type' => 'ride_daily', 'service_category' => 'ride',
                'status' => 'active', 'amount' => 300, 'payment_method' => 'wallet', 'payment_status' => $badStatus,
                'starts_at' => now()->subMinute(), 'ends_at' => now()->addDay(),
            ]);
            $this->assertFalse($elig->hasActiveRideSubscription($user));
            $s->delete();
        }

        // 3. Wallet paid label with NO linked Transaction record -> REJECTED
        $sUnlinked = Subscription::create([
            'user_id' => $user->id, 'type' => 'ride_daily', 'service_category' => 'ride',
            'status' => 'active', 'amount' => 300, 'payment_method' => 'wallet', 'payment_status' => 'paid',
            'payment_reference' => 'SUB_NONEXISTENT_TX', 'entitlement_source' => 'wallet_debit',
            'starts_at' => now()->subMinute(), 'ends_at' => now()->addDay(),
        ]);
        $this->assertFalse($elig->hasActiveRideSubscription($user));
        $sUnlinked->delete();

        // 4. Arbitrary 'promotional' and 'legacy' labels without explicit grant/audit reference -> REJECTED
        foreach (['promotional', 'legacy'] as $arbLabel) {
            $sArb = Subscription::create([
                'user_id' => $user->id, 'type' => 'ride_daily', 'service_category' => 'ride',
                'status' => 'active', 'amount' => 300, 'payment_status' => $arbLabel,
                'starts_at' => now()->subMinute(), 'ends_at' => now()->addDay(),
            ]);
            $this->assertFalse($elig->hasActiveRideSubscription($user));
            $sArb->delete();
        }

        // 5. Explicit authorized promotional grant WITH verified reference -> ACCEPTED
        $sPromo = Subscription::create([
            'user_id' => $user->id, 'type' => 'ride_daily', 'service_category' => 'ride',
            'status' => 'active', 'amount' => 0, 'payment_status' => 'authorized_promo',
            'entitlement_source' => 'authorized_promo', 'authorization_reference' => 'PROMO_GRANT_2026_001',
            'starts_at' => now()->subMinute(), 'ends_at' => now()->addDay(),
        ]);
        $this->assertTrue($elig->hasActiveRideSubscription($user));
        $sPromo->delete();
    }

    public function test_f02_16_future_entitlement_not_yet_active(): void
    {
        $baseNow = Carbon::parse('2026-12-15 10:00:00');
        Carbon::setTestNow($baseNow);

        [$user] = $this->makeRidePartner(5000, 5000);
        $elig = app(DriverEligibilityService::class);

        $startsAt = $baseNow->copy()->addHour(); // 11:00:00
        $endsAt = $startsAt->copy()->addDay();   // next day 11:00:00

        Subscription::create([
            'user_id' => $user->id, 'type' => 'ride_daily', 'service_category' => 'ride',
            'status' => 'active', 'amount' => 0, 'payment_status' => 'authorized_promo',
            'entitlement_source' => 'authorized_promo', 'authorization_reference' => 'PROMO_GRANT_FUTURE_01',
            'starts_at' => $startsAt, 'ends_at' => $endsAt,
        ]);

        // Before entitlement start (10:59:59) -> NOT active
        Carbon::setTestNow($startsAt->copy()->subSecond());
        $this->assertFalse($elig->hasActiveRideSubscription($user));
        $this->actingAs($user, 'sanctum')->getJson('/api/subscription/status')
            ->assertJsonPath('entitlement_status', 'future')
            ->assertJsonPath('ride_entitlement_active', false);

        // Exact entitlement start (11:00:00) -> ACTIVE
        Carbon::setTestNow($startsAt->copy());
        $this->assertTrue($elig->hasActiveRideSubscription($user));
    }

    public function test_f02_17_expired_entitlement(): void
    {
        $startsAt = Carbon::parse('2026-12-15 08:00:00');
        $endsAt = Carbon::parse('2026-12-16 08:00:00');
        Carbon::setTestNow($startsAt);

        [$user] = $this->makeRidePartner(5000, 5000);
        $elig = app(DriverEligibilityService::class);

        Subscription::create([
            'user_id' => $user->id, 'type' => 'ride_daily', 'service_category' => 'ride',
            'status' => 'active', 'amount' => 0, 'payment_status' => 'authorized_promo',
            'entitlement_source' => 'authorized_promo', 'authorization_reference' => 'PROMO_GRANT_EXPIRY_01',
            'starts_at' => $startsAt, 'ends_at' => $endsAt,
        ]);

        // During validity (1 second before expiry) -> ACTIVE
        Carbon::setTestNow($endsAt->copy()->subSecond());
        $this->assertTrue($elig->hasActiveRideSubscription($user));

        // Exact expiry boundary (now == ends_at) -> EXPIRED
        Carbon::setTestNow($endsAt->copy());
        $this->assertFalse($elig->hasActiveRideSubscription($user));

        // After expiry (now > ends_at) -> EXPIRED
        Carbon::setTestNow($endsAt->copy()->addMinute());
        $this->assertFalse($elig->hasActiveRideSubscription($user));
        $this->actingAs($user, 'sanctum')->getJson('/api/subscription/status')
            ->assertJsonPath('entitlement_status', 'expired')
            ->assertJsonPath('ride_entitlement_active', false);
    }

    public function test_f02_18_refunded_or_revoked_entitlement(): void
    {
        $plans = $this->seedApprovedPlans();
        [$user] = $this->makeRidePartner(5000, 5000);
        $svc = app(CommercialTransactionService::class);
        $elig = app(DriverEligibilityService::class);

        $quote = $svc->issueQuote($user, 'ride_subscription_purchase', (string) $plans['daily']->id);
        $purchase = $svc->executeRideSubscriptionPurchase($user, $plans['daily']->id, 'F02_18_BUY', $quote['quote_id']);
        $this->assertTrue($purchase['success']);
        $this->assertTrue($elig->hasActiveRideSubscription($user));

        // Refund subscription debit -> immediately invalidates Ride entitlement
        $refund = $svc->executeAuthorizedRefund($user, $purchase['transaction_reference'], 30000, 'F02_18_REFUND', [
            'event_type' => 'approved_administrative_refund',
            'event_reference' => 'F02_18_EVENT',
            'policy' => 'approved',
        ]);
        $this->assertTrue($refund['success']);
        $this->assertFalse($elig->hasActiveRideSubscription($user->fresh()));
        $this->actingAs($user->fresh(), 'sanctum')->getJson('/api/subscription/status')
            ->assertJsonPath('entitlement_status', 'refunded')
            ->assertJsonPath('ride_entitlement_active', false);

        // Separately verify revoked entitlement is rejected
        [$user2] = $this->makeRidePartner(5000, 5000);
        $q2 = $svc->issueQuote($user2, 'ride_subscription_purchase', (string) $plans['daily']->id);
        $p2 = $svc->executeRideSubscriptionPurchase($user2, $plans['daily']->id, 'F02_18_BUY2', $q2['quote_id']);
        Subscription::where('id', $p2['subscription_id'])->update(['status' => 'revoked', 'revoked_at' => now()]);

        $this->assertFalse($elig->hasActiveRideSubscription($user2->fresh()));
        $this->actingAs($user2->fresh(), 'sanctum')->getJson('/api/subscription/status')
            ->assertJsonPath('entitlement_status', 'revoked');
    }

    public function test_f02_19_active_ride_entitlement_does_not_waive_hire_requirements(): void
    {
        $plans = $this->seedApprovedPlans();
        // Dual-service driver WITHOUT verified guarantor
        [$user, $driver] = $this->makeRidePartner(5000, 5000, 'dual_service', false, true);
        [, $hirer] = $this->makeHirer();
        $svc = app(CommercialTransactionService::class);
        $elig = app(DriverEligibilityService::class);

        $quote = $svc->issueQuote($user, 'ride_subscription_purchase', (string) $plans['daily']->id);
        $svc->executeRideSubscriptionPurchase($user, $plans['daily']->id, 'F02_19_RIDE', $quote['quote_id']);

        $eval = $elig->evaluate($user->fresh());
        $this->assertTrue($eval['capabilities']['can_accept_ride']);
        $this->assertFalse($eval['capabilities']['can_apply_professional_hire']);

        $job = TransportJob::create([
            'hirer_id' => $hirer->id, 'title' => 'Chauffeur Vacancy', 'description' => 'VIP', 'vehicle_type' => 'sedan',
            'pickup_location' => 'Ikoyi', 'pickup_latitude' => 6.45, 'pickup_longitude' => 3.43, 'pickup_time' => now()->addDay(),
            'dropoff_location' => 'VI', 'dropoff_latitude' => 6.42, 'dropoff_longitude' => 3.42, 'amount' => 200000, 'status' => 'published',
        ]);

        // Blocked from Hire application because guarantor requirement is NOT waived by Ride subscription
        $this->actingAs($user->fresh(), 'sanctum')
            ->postJson("/api/jobs/{$job->id}/apply", ['proposed_amount' => 200000])
            ->assertStatus(403);

        // Even after adding verified guarantor, Hire fees (when enabled in isolated test) are NOT waived by Ride subscription
        Guarantor::create([
            'driver_id' => $driver->id, 'full_name' => 'G', 'phone_number' => '+2348099998888', 'email' => 'g19@example.test',
            'employment_type' => 'corporate_employee', 'id_type' => 'nin', 'id_number' => '12345678901', 'is_verified' => true,
        ]);
        config([
            'commercial.gates.hire_application_fee_enabled' => true,
            'commercial.gates.direct_contract_fee_enabled' => true,
        ]);

        $hireQuote = $svc->issueQuote($user->fresh(), 'open_job_application', (string) $job->id);
        $this->assertTrue($hireQuote['success']);
        $this->assertSame(15000, $hireQuote['effective_charge_kobo']);
        $this->assertFalse($hireQuote['waived_by_ride_subscription']);
    }

    public function test_f02_20_hire_charges_do_not_activate_ride_access(): void
    {
        config([
            'commercial.gates.hire_application_fee_enabled' => true,
            'commercial.gates.direct_contract_fee_enabled' => true,
        ]);

        [$user, $driver] = $this->makeRidePartner(5000, 5000, 'dual_service', true, true);
        [, $hirer] = $this->makeHirer();
        $svc = app(CommercialTransactionService::class);
        $elig = app(DriverEligibilityService::class);

        // Pay NGN 150 Hire job application fee
        $job = TransportJob::create([
            'hirer_id' => $hirer->id, 'title' => 'Exec Job', 'description' => 'Exec', 'vehicle_type' => 'sedan',
            'pickup_location' => 'VI', 'pickup_latitude' => 6.42, 'pickup_longitude' => 3.42, 'pickup_time' => now()->addDay(),
            'dropoff_location' => 'Ikoyi', 'dropoff_latitude' => 6.45, 'dropoff_longitude' => 3.43, 'amount' => 180000, 'status' => 'published',
        ]);
        $jq = $svc->issueQuote($user, 'open_job_application', (string) $job->id);
        $appRes = $svc->executeJobApplication($user, $job, 'F02_20_JOB', $jq['quote_id']);
        $this->assertTrue($appRes['success']);

        // Also insert a legacy Hire-only subscription
        Subscription::create([
            'user_id' => $user->id, 'type' => '1-Day Job Hunter Pass', 'service_category' => 'professional_hire',
            'status' => 'active', 'amount' => 300, 'payment_status' => 'verified_legacy',
            'entitlement_source' => 'verified_legacy', 'authorization_reference' => 'LEGACY_VERIFIED_HIRE_01',
            'starts_at' => now()->subHour(), 'ends_at' => now()->addDay(),
        ]);

        // Neither Hire fee payment nor legacy Hire-only subscription grants Ride access
        $this->assertFalse($elig->hasActiveRideSubscription($user->fresh()));
        $ride = $this->makeOpenRideBooking($hirer);
        $this->actingAs($user->fresh(), 'sanctum')
            ->postJson("/api/bookings/{$ride->id}/accept")
            ->assertStatus(403)
            ->assertJsonPath('error_code', 'RIDE_ELIGIBILITY_REQUIRED');
    }

    public function test_f02_21_subscription_expiry_does_not_interrupt_an_active_ride(): void
    {
        $t0 = Carbon::parse('2026-12-15 09:00:00');
        Carbon::setTestNow($t0);

        $plans = $this->seedApprovedPlans();
        [$user, $driver, $wallet] = $this->makeRidePartner(5000, 5000, 'ride', false, true);
        [, $hirer] = $this->makeHirer();
        $svc = app(CommercialTransactionService::class);

        // 1. Purchase 1-Day Ride subscription & accept Ride while subscription is active
        $quote = $svc->issueQuote($user, 'ride_subscription_purchase', (string) $plans['daily']->id);
        $svc->executeRideSubscriptionPurchase($user, $plans['daily']->id, 'F02_21_SUB', $quote['quote_id']);
        $walletAfterSub = (string) $wallet->fresh()->available_balance; // 4700.00

        $ride = $this->makeOpenRideBooking($hirer);
        $this->actingAs($user->fresh(), 'sanctum')
            ->postJson("/api/bookings/{$ride->id}/accept")
            ->assertStatus(200);

        // 2. Advance server clock 26 hours -> Ride subscription is now EXPIRED during the accepted Ride!
        Carbon::setTestNow($t0->copy()->addHours(26));
        $this->assertFalse(app(DriverEligibilityService::class)->hasActiveRideSubscription($user->fresh()));

        // 3. Active Ride tracking, arrival, start, communication, SOS safety, and completion all succeed uninterrupted
        $this->actingAs($user->fresh(), 'sanctum')
            ->postJson("/api/bookings/{$ride->id}/arrived")
            ->assertStatus(200);

        $this->actingAs($user->fresh(), 'sanctum')
            ->postJson("/api/bookings/{$ride->id}/start")
            ->assertStatus(200);

        $this->actingAs($user->fresh(), 'sanctum')
            ->postJson("/api/drivers/{$driver->id}/location", [
                'latitude' => 6.4350,
                'longitude' => 3.4500,
                'status' => 'on_trip',
            ])->assertStatus(200);

        $convRes = $this->actingAs($user->fresh(), 'sanctum')
            ->postJson('/api/messages/start', ['hirer_id' => $hirer->id])
            ->assertStatus(200);
        $convId = $convRes->json('conversation_id');
        $this->actingAs($user->fresh(), 'sanctum')
            ->postJson("/api/messages/conversations/{$convId}", ['text' => 'Arriving at dropoff safely'])
            ->assertStatus(200);

        $this->actingAs($user->fresh(), 'sanctum')
            ->postJson('/api/drivers/sos/trigger', [
                'latitude' => 6.4350,
                'longitude' => 3.4500,
                'address' => 'Lekki Expressway',
            ])->assertStatus(200);

        $this->actingAs($user->fresh(), 'sanctum')
            ->postJson("/api/bookings/{$ride->id}/complete")
            ->assertStatus(200);

        $this->assertSame('completed', $ride->fresh()->status);
        // Zero automatic new subscription debit charged to finish the active trip
        $this->assertSame($walletAfterSub, number_format((float) $wallet->fresh()->available_balance, 2, '.', ''));
        $this->assertSame(1, Transaction::where('category', 'subscription')->count());
    }

    public function test_f02_22_new_ride_acceptance_is_restricted_after_applicable_expiry(): void
    {
        $t0 = Carbon::parse('2026-12-15 09:00:00');
        Carbon::setTestNow($t0);

        $plans = $this->seedApprovedPlans();
        [$user, $driver] = $this->makeRidePartner(5000, 5000, 'ride', false, true);
        [, $hirer] = $this->makeHirer();
        $svc = app(CommercialTransactionService::class);

        $quote = $svc->issueQuote($user, 'ride_subscription_purchase', (string) $plans['daily']->id);
        $svc->executeRideSubscriptionPurchase($user, $plans['daily']->id, 'F02_22_SUB', $quote['quote_id']);

        // Advance past expiry
        Carbon::setTestNow($t0->copy()->addHours(25));
        $driver->update(['is_online' => false]);

        $newRide = $this->makeOpenRideBooking($hirer);

        // 1. Direct Ride acceptance blocked
        $this->actingAs($user->fresh(), 'sanctum')
            ->postJson("/api/bookings/{$newRide->id}/accept")
            ->assertStatus(403)
            ->assertJsonPath('error_code', 'RIDE_ELIGIBILITY_REQUIRED');

        // 2. Ride bidding alias blocked
        $this->actingAs($user->fresh(), 'sanctum')
            ->postJson("/api/rides/{$newRide->id}/bid", ['amount' => 4500])
            ->assertStatus(403)
            ->assertJsonPath('error_code', 'RIDE_ELIGIBILITY_REQUIRED');

        // 3. Going online for Ride dispatch blocked
        $this->actingAs($user->fresh(), 'sanctum')
            ->postJson("/api/drivers/{$driver->id}/toggle-online", ['is_online' => true])
            ->assertStatus(403)
            ->assertJsonPath('error_code', 'RIDE_ELIGIBILITY_REQUIRED');
    }

    public function test_f02_23_atomic_rollback_after_debit_but_before_entitlement_creation(): void
    {
        $plans = $this->seedApprovedPlans();
        [$user, , $wallet] = $this->makeRidePartner(10000, 8000);
        $svc = app(CommercialTransactionService::class);

        $quote = $svc->issueQuote($user, 'ride_subscription_purchase', (string) $plans['monthly']->id);

        try {
            $svc->executeRideSubscriptionPurchase(
                user: $user,
                rawPlanId: $plans['monthly']->id,
                idempotencyKey: 'F02_23_ROLLBACK',
                quoteId: $quote['quote_id'],
                clientContext: [],
                beforeEntitlementCommitHook: function (Transaction $tx, Wallet $lockedWallet) {
                    // Confirm debit was written inside uncommitted transaction before failure
                    $this->assertSame('2000.00', number_format((float) $lockedWallet->available_balance, 2, '.', ''));
                    throw new RuntimeException('Simulated post-debit entitlement creation failure');
                }
            );
            $this->fail('Expected RuntimeException was not thrown.');
        } catch (RuntimeException $e) {
            $this->assertSame('Simulated post-debit entitlement creation failure', $e->getMessage());
        }

        // Atomic rollback verified: wallet balances untouched, zero debits retained, zero entitlements, quote unconsumed
        $this->assertSame('10000.00', number_format((float) $wallet->fresh()->balance, 2, '.', ''));
        $this->assertSame('8000.00', number_format((float) $wallet->fresh()->available_balance, 2, '.', ''));
        $this->assertSame(0, Transaction::count());
        $this->assertSame(0, Subscription::count());
        $this->assertNull(DB::table('commercial_quotes')->where('quote_id', $quote['quote_id'])->value('consumed_at'));
        $this->assertSame(0, DB::table('financial_idempotency_keys')->where('idempotency_key', 'F02_23_ROLLBACK')->count());
    }

    public function test_f02_24_disabled_commercial_feature_gates_preserve_approved_behaviour(): void
    {
        // Verify all 6 proposed commercial feature gates default to FALSE
        $gates = config('commercial.gates');
        $this->assertFalse($gates['hire_application_fee_enabled']);
        $this->assertFalse($gates['direct_contract_fee_enabled']);
        $this->assertFalse($gates['new_min_deposit_policy_enabled']);
        $this->assertFalse($gates['hire_points_transition_enabled']);
        $this->assertFalse($gates['legacy_hire_subscription_retirement_enabled']);
        $this->assertFalse($gates['loyalty_redemption_discounts_enabled']);

        $plans = $this->seedApprovedPlans();
        [$user, $driver, $wallet] = $this->makeRidePartner(1000, 1000, 'dual_service', true, true);
        [, $hirer] = $this->makeHirer();

        // With proposed Hire fee gates disabled, open job application charges NGN 0 without requiring a quote
        $job = TransportJob::create([
            'hirer_id' => $hirer->id, 'title' => 'Default Gate Job', 'description' => 'D', 'vehicle_type' => 'sedan',
            'pickup_location' => 'VI', 'pickup_latitude' => 6.42, 'pickup_longitude' => 3.42, 'pickup_time' => now()->addDay(),
            'dropoff_location' => 'Ikoyi', 'dropoff_latitude' => 6.45, 'dropoff_longitude' => 3.43, 'amount' => 150000, 'status' => 'published',
        ]);
        $this->actingAs($user, 'sanctum')
            ->postJson("/api/jobs/{$job->id}/apply", ['proposed_amount' => 150000])
            ->assertStatus(201);
        $this->assertSame('1000.00', number_format((float) $wallet->fresh()->available_balance, 2, '.', ''));

        // Meanwhile existing approved Ride subscription remains active & chargeable at approved NGN 300 price
        $quote = app(CommercialTransactionService::class)->issueQuote($user->fresh(), 'ride_subscription_purchase', (string) $plans['daily']->id);
        $this->actingAs($user->fresh(), 'sanctum')
            ->withHeader('Idempotency-Key', 'F02_24_RIDE_OK')
            ->postJson('/api/subscription/subscribe', [
                'plan_id' => $plans['daily']->id,
                'quote_id' => $quote['quote_id'],
            ])->assertStatus(201)->assertJsonPath('charged_kobo', 30000);

        $this->assertSame('700.00', number_format((float) $wallet->fresh()->available_balance, 2, '.', ''));
        // Existing Hire Points balance preserved untouched
        $this->assertSame(45, (int) $driver->fresh()->hire_points);
    }

    public function test_f02_25_unequal_total_and_available_wallet_balances_exact_accounting_scenario(): void
    {
        $plans = $this->seedApprovedPlans();
        // Confirm authorized Monthly plan is NGN 6,000 (600,000 kobo)
        $monthlyPlan = $plans['monthly'];
        $this->assertSame('₦6,000', $monthlyPlan->price);

        // Section 23 exact starting state: Total NGN 10,000 | Available NGN 8,000 | Reserved difference NGN 2,000
        [$user, , $wallet] = $this->makeRidePartner(10000.00, 8000.00);

        $quoteRes = $this->actingAs($user, 'sanctum')->postJson('/api/commercial/quotes', [
            'activity' => 'ride_subscription_purchase',
            'plan_id' => $monthlyPlan->id,
        ])->assertStatus(201);
        $quoteId = $quoteRes->json('quote_id');

        $purchaseRes = $this->actingAs($user, 'sanctum')
            ->withHeader('Idempotency-Key', 'F02_25_EXACT_SCENARIO')
            ->postJson('/api/subscription/subscribe', [
                'plan_id' => $monthlyPlan->id,
                'quote_id' => $quoteId,
            ]);

        $purchaseRes->assertStatus(201)
            ->assertJsonPath('charged_kobo', 600000)
            ->assertJsonPath('wallet_total_kobo', 400000)
            ->assertJsonPath('wallet_balance_kobo', 200000);

        $wallet->refresh();
        // Final Total = NGN 4,000.00 | Final Available = NGN 2,000.00 | Reserved difference = NGN 2,000.00
        $this->assertSame('4000.00', number_format((float) $wallet->balance, 2, '.', ''));
        $this->assertSame('2000.00', number_format((float) $wallet->available_balance, 2, '.', ''));
        $this->assertSame('2000.00', number_format((float) $wallet->balance - (float) $wallet->available_balance, 2, '.', ''));
        $this->assertSame(1, Transaction::where('category', 'subscription')->where('type', 'debit')->count());
        $this->assertSame(1, Subscription::where('user_id', $user->id)->where('status', 'active')->count());
        $this->assertSame(1, DB::table('commercial_quotes')->whereNotNull('consumed_at')->count());

        // Repeat the exact purchase request -> zero additional financial effect
        $repeatRes = $this->actingAs($user, 'sanctum')
            ->withHeader('Idempotency-Key', 'F02_25_EXACT_SCENARIO')
            ->postJson('/api/subscription/subscribe', [
                'plan_id' => $monthlyPlan->id,
                'quote_id' => $quoteId,
            ]);
        $repeatRes->assertStatus(201)->assertJsonPath('idempotent_replay', true);

        $wallet->refresh();
        $this->assertSame('4000.00', number_format((float) $wallet->balance, 2, '.', ''));
        $this->assertSame('2000.00', number_format((float) $wallet->available_balance, 2, '.', ''));
        $this->assertSame(1, Transaction::count());
        $this->assertSame(1, Subscription::count());
    }
}
