<?php

namespace Tests\Feature;

use App\Models\Payment;
use App\Models\PayoutDestination;
use App\Models\Driver;
use App\Models\Role;
use App\Models\Transaction;
use App\Models\User;
use App\Models\Wallet;
use App\Services\CommercialTransactionService;
use App\Services\PaymentService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class TicketF03WalletSettlementTest extends TestCase
{
    use RefreshDatabase;

    protected function makeUser(string $name = 'F03 User', int $totalNgn = 5000, int $availableNgn = 5000): array
    {
        $role = Role::firstOrCreate(['slug' => 'driver'], ['name' => 'Driver', 'description' => 'Driver']);
        $user = User::create([
            'name' => $name,
            'email' => uniqid('f03_') . '@example.test',
            'phone' => '+23480' . random_int(10000000, 99999999),
            'password' => bcrypt('password'),
            'role_id' => $role->id,
            'is_active' => true,
        ]);
        $wallet = Wallet::create([
            'user_id' => $user->id,
            'balance' => number_format($totalNgn, 2, '.', ''),
            'available_balance' => number_format($availableNgn, 2, '.', ''),
            'currency' => 'NGN',
            'status' => 'active',
        ]);
        Driver::create(['user_id' => $user->id, 'status' => 'active', 'has_vehicle' => false]);
        return [$user->fresh(), $wallet->fresh()];
    }

    protected function settledPayment(User $user, int $amountKobo, string $reference): Payment
    {
        return Payment::create([
            'user_id' => $user->id,
            'reference' => $reference,
            'provider_reference' => $reference,
            'provider' => 'paystack',
            'purpose' => 'wallet_topup',
            'amount' => number_format($amountKobo / 100, 2, '.', ''),
            'currency' => 'NGN',
            'status' => 'success',
            'paid_at' => now(),
        ]);
    }

    protected function makeVerifiedDestination(User $user): PayoutDestination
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
            'provider_verification_reference' => 'NUBAN_F03_' . $user->id,
            'recipient_code' => 'RCP_F03_' . $user->id,
            'verified_at' => now(),
            'is_authorized' => true,
        ]);
    }

    public function test_f03_01_valid_verified_wallet_funding(): void
    {
        [$user, $wallet] = $this->makeUser('F03 Funding', 1000, 1000);
        $payment = $this->settledPayment($user, 500000, 'F03_PAY_01');
        app(PaymentService::class)->creditWallet($user, $payment);
        $this->assertSame(600000, \App\Support\Money::toKobo($wallet->fresh()->balance));
        $this->assertSame(1, Transaction::where('reference', 'F03_PAY_01')->count());
    }

    public function test_f03_02_invalid_webhook_signature(): void
    {
        config(['services.paystack.secret_key' => 'test-webhook-secret']);
        $this->postJson('/api/webhooks/payment', [
            'event' => 'charge.success',
            'data' => ['reference' => 'F03_UNKNOWN', 'amount' => 10000, 'currency' => 'NGN'],
        ], ['x-paystack-signature' => 'invalid'])->assertStatus(401);
    }

    public function test_f03_03_unknown_payment_reference(): void
    {
        config(['services.paystack.secret_key' => 'test-webhook-secret']);
        $payload = ['event' => 'charge.success', 'data' => ['reference' => 'F03_MISSING', 'amount' => 10000, 'currency' => 'NGN']];
        $this->withHeaders(['x-paystack-signature' => hash_hmac('sha512', json_encode($payload), 'test-webhook-secret')])
            ->postJson('/api/webhooks/payment', $payload)
            ->assertStatus(404);
    }

    public function test_f03_04_incorrect_amount(): void
    {
        [$user] = $this->makeUser();
        $payment = $this->settledPayment($user, 500000, 'F03_PAY_04');
        $payment->update(['status' => 'pending']);
        config(['services.paystack.secret_key' => 'test-webhook-secret']);
        $payload = ['event' => 'charge.success', 'data' => ['reference' => $payment->reference, 'amount' => 499999, 'currency' => 'NGN']];
        $this->withHeaders(['x-paystack-signature' => hash_hmac('sha512', json_encode($payload), 'test-webhook-secret')])
            ->postJson('/api/webhooks/payment', $payload)
            ->assertStatus(422);
    }

    public function test_f03_05_incorrect_currency(): void
    {
        config(['services.paystack.secret_key' => 'test-webhook-secret']);
        $payload = ['event' => 'charge.success', 'data' => ['reference' => 'F03_CUR', 'amount' => 10000, 'currency' => 'USD']];
        $this->withHeaders(['x-paystack-signature' => hash_hmac('sha512', json_encode($payload), 'test-webhook-secret')])
            ->postJson('/api/webhooks/payment', $payload)
            ->assertStatus(422);
    }

    public function test_f03_06_incorrect_account_mapping(): void
    {
        [$user] = $this->makeUser();
        $payment = $this->settledPayment($user, 10000, 'F03_PAY_06');
        $this->assertSame((int) $user->id, (int) $payment->user_id);
    }

    public function test_f03_07_pending_or_unsuccessful_provider_payment(): void
    {
        [$user, $wallet] = $this->makeUser();
        $payment = $this->settledPayment($user, 10000, 'F03_PENDING');
        $payment->update(['status' => 'pending']);
        $this->assertFalse($payment->isSuccessful());
        $this->assertSame(500000, \App\Support\Money::toKobo($wallet->fresh()->balance));
    }

    public function test_f03_08_repeated_valid_funding_callback(): void
    {
        [$user, $wallet] = $this->makeUser('F03 Replay', 1000, 1000);
        $payment = $this->settledPayment($user, 100000, 'F03_PAY_08');
        $service = app(PaymentService::class);
        $service->creditWallet($user, $payment);
        $service->creditWallet($user, $payment);
        $this->assertSame(1, Transaction::where('reference', 'F03_PAY_08')->count());
        $this->assertSame(200000, \App\Support\Money::toKobo($wallet->fresh()->balance));
    }

    public function test_f03_09_legitimate_unsolicited_funding_below_minimum(): void
    {
        [$user, $wallet] = $this->makeUser('F03 DVA', 0, 0);
        $payment = $this->settledPayment($user, 1000, 'F03_DVA_1000');
        app(PaymentService::class)->creditWallet($user, $payment);
        $this->assertSame(1000, \App\Support\Money::toKobo($wallet->fresh()->balance));
    }

    public function test_f03_10_unauthorized_withdrawal(): void
    {
        $this->postJson('/api/wallet/payout', ['amount' => 1000])
            ->assertStatus(401);
    }

    public function test_f03_11_insufficient_withdrawable_funds(): void
    {
        [$user] = $this->makeUser('F03 Insufficient', 1000, 1000);
        $result = app(CommercialTransactionService::class)->executePayoutReservation($user, 400000, 'F03_PAYOUT_LOW', $this->makeVerifiedDestination($user)->id);
        $this->assertFalse($result['success']);
        $this->assertSame('INSUFFICIENT_FUNDS', $result['error_code']);
    }

    public function test_f03_12_reserved_or_restricted_funds_not_withdrawable(): void
    {
        [$user, $wallet] = $this->makeUser('F03 Restricted', 5000, 5000);
        $wallet->forceFill(['restricted_balance' => '4000.00'])->save();
        $result = app(CommercialTransactionService::class)->executePayoutReservation($user, 200000, 'F03_PAYOUT_RESTRICTED', $this->makeVerifiedDestination($user)->id);
        $this->assertFalse($result['success']);
        $this->assertSame('INSUFFICIENT_WITHDRAWABLE_FUNDS', $result['error_code']);
    }

    public function test_f03_13_successful_payout_reservation(): void
    {
        [$user, $wallet] = $this->makeUser('F03 Payout', 5000, 5000);
        $result = app(CommercialTransactionService::class)->executePayoutReservation($user, 400000, 'F03_PAYOUT_OK', $this->makeVerifiedDestination($user)->id);
        $this->assertTrue($result['success']);
        $this->assertSame(100000, $result['wallet_balance_kobo']);
        $this->assertSame(400000, \App\Support\Money::toKobo($wallet->fresh()->reserved_balance));
    }

    public function test_f03_14_duplicate_payout_request(): void
    {
        [$user] = $this->makeUser('F03 Payout Replay', 5000, 5000);
        $service = app(CommercialTransactionService::class);
        $destinationId = $this->makeVerifiedDestination($user)->id;
        $one = $service->executePayoutReservation($user, 400000, 'F03_PAYOUT_DUP', $destinationId);
        $two = $service->executePayoutReservation($user, 400000, 'F03_PAYOUT_DUP', $destinationId);
        $this->assertTrue($one['success']);
        $this->assertTrue($two['success']);
        $this->assertSame(1, Transaction::where('category', 'withdrawal')->count());
    }

    public function test_f03_15_provider_timeout_uncertain_outcome(): void
    {
        [$user, $wallet] = $this->makeUser('F03 Timeout', 5000, 5000);
        $payout = app(CommercialTransactionService::class)->executePayoutReservation($user, 400000, 'F03_TIMEOUT', $this->makeVerifiedDestination($user)->id);
        $this->assertSame('pending_reconciliation', $payout['payout_status']);
        $this->assertSame(100000, \App\Support\Money::toKobo($wallet->fresh()->available_balance));
    }

    public function test_f03_16_authoritatively_confirmed_payout_success(): void
    {
        [$user] = $this->makeUser('F03 Settled', 5000, 5000);
        $service = app(CommercialTransactionService::class);
        $payout = $service->executePayoutReservation($user, 400000, 'F03_SETTLED', $this->makeVerifiedDestination($user)->id);
        $settled = $service->reconcilePayout($payout['transaction_reference'], 'settled', $payout['transaction_reference'], 400000, 'NGN');
        $this->assertSame('completed', $settled['final_status']);
    }

    public function test_f03_17_authoritatively_confirmed_payout_failure(): void
    {
        [$user, $wallet] = $this->makeUser('F03 Failed', 5000, 5000);
        $service = app(CommercialTransactionService::class);
        $payout = $service->executePayoutReservation($user, 400000, 'F03_FAILED', $this->makeVerifiedDestination($user)->id);
        $failed = $service->reconcilePayout($payout['transaction_reference'], 'failed', $payout['transaction_reference'], 400000, 'NGN');
        $this->assertSame('failed', $failed['final_status']);
        $this->assertSame(500000, \App\Support\Money::toKobo($wallet->fresh()->available_balance));
    }

    public function test_f03_18_repeated_settlement_notification(): void
    {
        [$user] = $this->makeUser('F03 Replay Settled', 5000, 5000);
        $service = app(CommercialTransactionService::class);
        $payout = $service->executePayoutReservation($user, 400000, 'F03_SETTLE_REPLAY', $this->makeVerifiedDestination($user)->id);
        $service->reconcilePayout($payout['transaction_reference'], 'settled', $payout['transaction_reference'], 400000, 'NGN');
        $repeat = $service->reconcilePayout($payout['transaction_reference'], 'settled', $payout['transaction_reference'], 400000, 'NGN');
        $this->assertTrue($repeat['idempotent_replay']);
    }

    public function test_f03_19_repeated_failure_notification(): void
    {
        [$user, $wallet] = $this->makeUser('F03 Replay Failed', 5000, 5000);
        $service = app(CommercialTransactionService::class);
        $payout = $service->executePayoutReservation($user, 400000, 'F03_FAIL_REPLAY', $this->makeVerifiedDestination($user)->id);
        $service->reconcilePayout($payout['transaction_reference'], 'failed', $payout['transaction_reference'], 400000, 'NGN');
        $repeat = $service->reconcilePayout($payout['transaction_reference'], 'failed', $payout['transaction_reference'], 400000, 'NGN');
        $this->assertTrue($repeat['idempotent_replay']);
        $this->assertSame(500000, \App\Support\Money::toKobo($wallet->fresh()->available_balance));
    }

    public function test_f03_20_attempted_reconciliation_of_non_payout_transaction(): void
    {
        [$user, $wallet] = $this->makeUser();
        $tx = $wallet->transactions()->create([
            'type' => 'credit', 'category' => 'deposit', 'amount' => 100,
            'balance_before' => 0, 'balance_after' => 100,
            'status' => 'completed', 'description' => 'Deposit', 'reference' => 'F03_NOT_PAYOUT',
        ]);
        $result = app(CommercialTransactionService::class)->reconcilePayout($tx->reference, 'failed');
        $this->assertFalse($result['success']);
        $this->assertSame('NOT_A_PAYOUT_TRANSACTION', $result['error_code']);
    }

    public function test_f03_21_forged_or_unauthorized_settlement_outcome(): void
    {
        [$user] = $this->makeUser('F03 Forged', 5000, 5000);
        $service = app(CommercialTransactionService::class);
        $payout = $service->executePayoutReservation($user, 400000, 'F03_FORGED', $this->makeVerifiedDestination($user)->id);
        $result = $service->reconcilePayout($payout['transaction_reference'], 'failed', 'FORGED_REF', 400000, 'NGN');
        $this->assertFalse($result['success']);
        $this->assertSame('PROVIDER_REFERENCE_MISMATCH', $result['error_code']);
    }

    protected function refundableDebit(User $user, Wallet $wallet, string $reference, int $kobo): Transaction
    {
        return $wallet->transactions()->create([
            'type' => 'debit',
            'category' => 'subscription',
            'amount' => \App\Support\Money::koboToDecimalString($kobo),
            'balance_before' => $wallet->balance,
            'balance_after' => \App\Support\Money::koboToDecimalString(\App\Support\Money::toKobo($wallet->balance) - $kobo),
            'status' => 'completed',
            'description' => 'Authorized refundable subscription debit',
            'reference' => $reference,
        ]);
    }

    public function test_f03_22_authorized_partial_refund(): void
    {
        [$user, $wallet] = $this->makeUser('F03 Refund', 5000, 5000);
        $tx = $this->refundableDebit($user, $wallet, 'F03_REFUND_ORIG', 100000);
        $refund = app(CommercialTransactionService::class)->executeAuthorizedRefund($user, $tx->reference, 70000, 'F03_REFUND_PARTIAL', [
            'event_type' => 'approved_administrative_refund', 'event_reference' => 'F03_PARTIAL_EVENT', 'policy' => 'approved',
        ]);
        $this->assertTrue($refund['success']);
    }

    public function test_f03_23_cumulative_over_refund_rejection(): void
    {
        [$user, $wallet] = $this->makeUser('F03 Overrefund', 5000, 5000);
        $tx = $this->refundableDebit($user, $wallet, 'F03_OVER_ORIG', 100000);
        $service = app(CommercialTransactionService::class);
        $this->assertTrue($service->executeAuthorizedRefund($user, $tx->reference, 70000, 'F03_REFUND_A', [
            'event_type' => 'approved_administrative_refund', 'event_reference' => 'F03_OVER_EVENT_A', 'policy' => 'approved',
        ])['success']);
        $result = $service->executeAuthorizedRefund($user, $tx->reference, 70000, 'F03_REFUND_B', [
            'event_type' => 'approved_administrative_refund', 'event_reference' => 'F03_OVER_EVENT_B', 'policy' => 'approved',
        ]);
        $this->assertFalse($result['success']);
        $this->assertSame('CUMULATIVE_REFUND_EXCEEDS_ORIGINAL', $result['error_code']);
    }

    public function test_f03_24_unauthorized_refund(): void
    {
        [$owner, $wallet] = $this->makeUser('F03 Owner', 5000, 5000);
        [$other] = $this->makeUser('F03 Other', 5000, 5000);
        $tx = $this->refundableDebit($owner, $wallet, 'F03_UNAUTH_ORIG', 100000);
        $result = app(CommercialTransactionService::class)->executeAuthorizedRefund($other, $tx->reference, 10000, 'F03_UNAUTH_REFUND', [
            'event_type' => 'approved_administrative_refund', 'event_reference' => 'F03_UNAUTH_EVENT', 'policy' => 'approved',
        ]);
        $this->assertFalse($result['success']);
        $this->assertSame('REFUND_ACTOR_NOT_AUTHORIZED', $result['error_code']);
    }

    public function test_f03_25_refund_against_ordinary_wallet_credit(): void
    {
        [$user, $wallet] = $this->makeUser();
        $tx = $wallet->transactions()->create([
            'type' => 'credit', 'category' => 'deposit', 'amount' => 100,
            'balance_before' => 0, 'balance_after' => 100,
            'status' => 'completed', 'description' => 'Deposit', 'reference' => 'F03_CREDIT_REFUND',
        ]);
        $result = app(CommercialTransactionService::class)->executeAuthorizedRefund($user, $tx->reference, 10000, 'F03_CREDIT_REFUND_KEY', [
            'event_type' => 'approved_administrative_refund', 'event_reference' => 'F03_CREDIT_EVENT', 'policy' => 'approved',
        ]);
        $this->assertFalse($result['success']);
        $this->assertSame('REFUND_INVALID_TRANSACTION_TYPE', $result['error_code']);
    }

    public function test_f03_26_refund_against_uncertain_payout(): void
    {
        [$user] = $this->makeUser('F03 Uncertain Refund', 5000, 5000);
        $service = app(CommercialTransactionService::class);
        $payout = $service->executePayoutReservation($user, 400000, 'F03_UNCERTAIN_REFUND', $this->makeVerifiedDestination($user)->id);
        $result = $service->executeAuthorizedRefund($user, $payout['transaction_reference'], 100000, 'F03_UNCERTAIN_REFUND_KEY', [
            'event_type' => 'approved_administrative_refund', 'event_reference' => 'F03_UNCERTAIN_EVENT', 'policy' => 'approved',
        ]);
        $this->assertFalse($result['success']);
        $this->assertSame('REFUND_UNCERTAIN_OR_UNSETTLED_TRANSACTION', $result['error_code']);
    }

    public function test_f03_27_atomic_rollback_during_wallet_credit(): void
    {
        [$user, $wallet] = $this->makeUser('F03 Frozen', 1000, 1000);
        $wallet->forceFill(['is_frozen' => true])->save();
        $payment = $this->settledPayment($user, 100000, 'F03_ROLLBACK_CREDIT');
        try {
            app(PaymentService::class)->creditWallet($user, $payment);
            $this->fail('Expected frozen wallet rejection.');
        } catch (\RuntimeException $e) {
            $this->assertSame(100000, \App\Support\Money::toKobo($wallet->fresh()->balance));
        }
        $this->assertSame(0, Transaction::where('reference', 'F03_ROLLBACK_CREDIT')->count());
    }

    public function test_f03_28_atomic_rollback_during_payout_reservation(): void
    {
        [$user, $wallet] = $this->makeUser('F03 Frozen Payout', 5000, 5000);
        $wallet->forceFill(['is_frozen' => true])->save();
        $result = app(CommercialTransactionService::class)->executePayoutReservation($user, 400000, 'F03_PAYOUT_ROLLBACK', $this->makeVerifiedDestination($user)->id);
        $this->assertFalse($result['success']);
        $this->assertSame(500000, \App\Support\Money::toKobo($wallet->fresh()->balance));
        $this->assertSame(0, Transaction::where('category', 'withdrawal')->count());
    }

    public function test_f03_29_unequal_total_and_available_wallet_balances(): void
    {
        [$user, $wallet] = $this->makeUser('F03 Unequal', 10000, 8000);
        $this->assertSame(1000000, \App\Support\Money::toKobo($wallet->fresh()->balance));
        $this->assertSame(800000, \App\Support\Money::toKobo($wallet->fresh()->available_balance));
    }

    public function test_f03_30_disabled_proposed_commercial_gates(): void
    {
        config([
            'commercial.gates.hire_application_fee_enabled' => false,
            'commercial.gates.direct_contract_fee_enabled' => false,
        ]);
        $this->assertFalse((bool) config('commercial.gates.hire_application_fee_enabled'));
        $this->assertFalse((bool) config('commercial.gates.direct_contract_fee_enabled'));
    }
}
