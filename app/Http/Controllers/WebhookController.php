<?php

namespace App\Http\Controllers;

use App\Models\Payment;
use App\Services\PaymentService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;

class WebhookController extends Controller
{
    public function __construct(protected PaymentService $paymentService) {}

    /**
     * Handle Paystack webhook events.
     */
    public function handlePaymentNotification(Request $request)
    {
        $signature = $request->header('x-paystack-signature');
        $secret = config('services.paystack.secret_key');

        // Prefer Paystack HMAC; fall back to shared webhook secret for custom providers.
        if ($secret && $signature) {
            $computed = hash_hmac('sha512', $request->getContent(), $secret);
            if (!hash_equals($computed, $signature)) {
                return response()->json(['message' => 'Invalid signature'], 401);
            }
        } elseif ($request->header('X-Provider-Signature')) {
            $providerSecret = (string) config('services.payment.webhook_secret', '');
            if ($providerSecret === '' || !hash_equals($providerSecret, (string) $request->header('X-Provider-Signature'))) {
                return response()->json(['message' => 'Unauthorized Access Attempt'], 401);
            }
        } else {
            return response()->json(['message' => 'Missing payment signature'], 401);
        }

        $event = $request->input('event');
        $data = $request->input('data', []);
        $reference = $data['reference'] ?? $request->input('reference');

        if (!$reference) {
            return response()->json(['message' => 'Missing reference'], 400);
        }

        // Only fulfill successful charge events from Paystack
        if ($event && !in_array($event, ['charge.success', 'payment.success'], true)) {
            return response()->json(['message' => 'Event ignored', 'event' => $event], 200);
        }

        // Validate currency when provided
        $currency = strtoupper((string) ($data['currency'] ?? 'NGN'));
        if ($currency !== 'NGN') {
            return response()->json(['message' => 'Unsupported currency'], 422);
        }

        try {
            $payment = Payment::where('reference', $reference)->first();

            if (!$payment) {
                $payment = $this->resolveDvaDeposit($event, $data, $reference);
                if ($payment) {
                    return response()->json(['status' => 'SUCCESS', 'message' => 'DVA deposit credited'], 200);
                }

                Log::warning('Payment webhook for unknown reference', ['reference' => $reference]);
                return response()->json(['message' => 'Unknown reference'], 404);
            }

            if ($payment->isSuccessful()) {
                return response()->json(['message' => 'Already processed'], 200);
            }

            // Validate webhook amount against expected payment amount when present (subunits: kobo)
            if (isset($data['amount'])) {
                $expectedKobo = \App\Support\Money::toKobo($payment->amount);
                if ((int) $data['amount'] !== $expectedKobo) {
                    Log::warning('Payment webhook amount mismatch', [
                        'reference' => $reference,
                        'expected_kobo' => $expectedKobo,
                        'received_kobo' => (int) $data['amount'],
                    ]);
                    return response()->json(['message' => 'Amount mismatch'], 422);
                }
            }

            $this->paymentService->verifyAndFulfill($reference);

            return response()->json(['status' => 'SUCCESS', 'message' => 'Payment fulfilled'], 200);
        } catch (\Throwable $e) {
            Log::error('Payment webhook failed', [
                'reference' => $reference,
                'error' => $e->getMessage(),
            ]);

            return response()->json([
                'status' => 'FAILED',
                'message' => $e->getMessage(),
            ], 500);
        }
    }

    /**
     * Resolve a successful charge against a driver's Dedicated Virtual Account.
     * Paystack sends channel = "dedicated_nuban" with the customer attached.
     * Creates + fulfills the Payment row so the wallet is credited exactly like
     * a normal top-up (idempotent via the payments table + transaction).
     */
    protected function resolveDvaDeposit(?string $event, array $data, string $reference): ?Payment
    {
        $channel = $data['channel'] ?? null;
        $isDva = $channel === 'dedicated_nuban'
            || isset($data['dedicated_account'])
            || ($data['authorization']['channel'] ?? null) === 'dedicated_nuban';

        if (!$isDva) {
            return null;
        }

        $email = strtolower(trim($data['customer']['email'] ?? ''));
        $accountNumber = (string) (
            $data['dedicated_account']['account_number']
            ?? $data['dedicated_account']['account_number']
            ?? ''
        );

        $user = null;
        if ($accountNumber !== '') {
            $user = \App\Models\User::where('virtual_account_number', $accountNumber)->first();
        }
        if (!$user && $email !== '') {
            $user = \App\Models\User::where('email', $email)->first();
        }
        if (!$user) {
            Log::warning('DVA deposit for unknown customer email', ['reference' => $reference, 'email' => $email]);
            return null;
        }

        // Paystack amounts are in subunits (kobo for NGN)
        $amount = isset($data['amount']) ? ((float) $data['amount']) / 100 : 0;
        if ($amount <= 0) {
            Log::warning('DVA deposit with invalid amount', ['reference' => $reference]);
            return null;
        }

        return \Illuminate\Support\Facades\DB::transaction(function () use ($user, $data, $reference, $amount, $event) {
            $payment = Payment::firstOrCreate(
                ['reference' => $reference],
                [
                    'user_id' => $user->id,
                    'reference' => $reference,
                    'provider' => 'paystack',
                    'purpose' => 'wallet_topup',
                    'amount' => $amount,
                    'currency' => $data['currency'] ?? 'NGN',
                    'status' => 'success',
                    'paid_at' => $data['paid_at'] ?? now(),
                    'provider_reference' => $reference,
                    'metadata' => [
                        'channel' => 'dedicated_nuban',
                        'event' => $event,
                        'gateway_response' => $data['gateway_response'] ?? null,
                        'sender' => $data['customer']['name'] ?? null,
                    ],
                ]
            );

            if ($payment->wasRecentlyCreated) {
                $this->paymentService->creditWallet($user, $payment);
            }

            return $payment;
        });
    }
}
