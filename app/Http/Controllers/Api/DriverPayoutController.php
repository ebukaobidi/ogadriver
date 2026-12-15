<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use App\Models\Driver;
use App\Models\Wallet;
use App\Models\DriverPayout;
use App\Models\PayoutDestination;
use App\Services\PaystackTransferService;
use Illuminate\Support\Str;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Database\Schema\Blueprint;

class DriverPayoutController extends Controller
{
    protected $paystackService;

    public function __construct(PaystackTransferService $paystackService)
    {
        $this->paystackService = $paystackService;
    }

    /**
     * Ensure bank columns exist on users table
     */
    protected function ensureUserBankColumns(): void
    {
        try {
            if (!Schema::hasColumn('users', 'bank_name')) {
                Schema::table('users', function (Blueprint $table) {
                    if (!Schema::hasColumn('users', 'bank_name')) {
                        $table->string('bank_name', 120)->nullable();
                    }
                    if (!Schema::hasColumn('users', 'bank_code')) {
                        $table->string('bank_code', 30)->nullable();
                    }
                    if (!Schema::hasColumn('users', 'account_number')) {
                        $table->string('account_number', 30)->nullable();
                    }
                    if (!Schema::hasColumn('users', 'account_name')) {
                        $table->string('account_name', 150)->nullable();
                    }
                });
            } elseif (!Schema::hasColumn('users', 'account_name')) {
                Schema::table('users', function (Blueprint $table) {
                    $table->string('account_name', 150)->nullable();
                });
            }
        } catch (\Throwable $e) {
            \Log::warning('ensureUserBankColumns notice: ' . $e->getMessage());
        }
    }

    /**
     * Get list of supported banks for instant cashout based on active country
     */
    public function getBanks(Request $request)
    {
        $country = strtolower($request->get('country', 'nigeria'));
        $banks = $this->paystackService->getBanks($country);

        if (empty($banks)) {
            $countryBanks = [
                'nigeria' => [
                    ['code' => '058', 'name' => 'Guaranty Trust Bank (GTBank)', 'currency' => 'NGN'],
                    ['code' => '044', 'name' => 'Access Bank', 'currency' => 'NGN'],
                    ['code' => '057', 'name' => 'Zenith Bank', 'currency' => 'NGN'],
                    ['code' => '033', 'name' => 'United Bank For Africa (UBA)', 'currency' => 'NGN'],
                    ['code' => '011', 'name' => 'First Bank of Nigeria', 'currency' => 'NGN'],
                    ['code' => '035', 'name' => 'Wema Bank', 'currency' => 'NGN'],
                    ['code' => '50515', 'name' => 'Moniepoint MFB', 'currency' => 'NGN'],
                    ['code' => '999991', 'name' => 'OPay Digital Services', 'currency' => 'NGN'],
                    ['code' => '999992', 'name' => 'Palmpay Limited', 'currency' => 'NGN'],
                    ['code' => '50211', 'name' => 'Kuda Microfinance Bank', 'currency' => 'NGN'],
                    ['code' => '221', 'name' => 'Stanbic IBTC Bank', 'currency' => 'NGN'],
                    ['code' => '070', 'name' => 'Fidelity Bank', 'currency' => 'NGN'],
                    ['code' => '032', 'name' => 'Union Bank of Nigeria', 'currency' => 'NGN'],
                    ['code' => '232', 'name' => 'Sterling Bank', 'currency' => 'NGN'],
                    ['code' => '214', 'name' => 'First City Monument Bank (FCMB)', 'currency' => 'NGN'],
                    ['code' => '076', 'name' => 'Polaris Bank', 'currency' => 'NGN'],
                    ['code' => '050', 'name' => 'Ecobank Nigeria', 'currency' => 'NGN'],
                    ['code' => '082', 'name' => 'Keystone Bank', 'currency' => 'NGN'],
                    ['code' => '101', 'name' => 'Providus Bank', 'currency' => 'NGN'],
                ],
                'ghana' => [
                    ['code' => 'MTN', 'name' => 'MTN Mobile Money', 'currency' => 'GHS'],
                    ['code' => 'VOD', 'name' => 'Vodafone Cash', 'currency' => 'GHS'],
                    ['code' => 'ATL', 'name' => 'AirtelTigo Money', 'currency' => 'GHS'],
                    ['code' => 'GH280100', 'name' => 'Ecobank Ghana', 'currency' => 'GHS'],
                    ['code' => 'GH040100', 'name' => 'GCB Bank Limited', 'currency' => 'GHS'],
                    ['code' => 'GH190100', 'name' => 'Stanbic Bank Ghana', 'currency' => 'GHS'],
                    ['code' => 'GH240100', 'name' => 'Fidelity Bank Ghana', 'currency' => 'GHS'],
                ],
                'kenya' => [
                    ['code' => 'MPESA', 'name' => 'M-Pesa Safaricom', 'currency' => 'KES'],
                    ['code' => 'KE68', 'name' => 'Equity Bank Kenya', 'currency' => 'KES'],
                    ['code' => 'KE01', 'name' => 'KCB Bank Kenya', 'currency' => 'KES'],
                    ['code' => 'KE11', 'name' => 'Co-operative Bank of Kenya', 'currency' => 'KES'],
                    ['code' => 'KE07', 'name' => 'NCBA Bank Kenya', 'currency' => 'KES'],
                    ['code' => 'KE03', 'name' => 'Absa Bank Kenya', 'currency' => 'KES'],
                ],
                'south_africa' => [
                    ['code' => 'ZA470010', 'name' => 'Capitec Bank', 'currency' => 'ZAR'],
                    ['code' => 'ZA250655', 'name' => 'First National Bank (FNB)', 'currency' => 'ZAR'],
                    ['code' => 'ZA051001', 'name' => 'Standard Bank South Africa', 'currency' => 'ZAR'],
                    ['code' => 'ZA198765', 'name' => 'Nedbank', 'currency' => 'ZAR'],
                    ['code' => 'ZA632005', 'name' => 'Absa Bank', 'currency' => 'ZAR'],
                    ['code' => 'ZA678910', 'name' => 'TymeBank', 'currency' => 'ZAR'],
                ],
            ];

            $banks = $countryBanks[$country] ?? $countryBanks['nigeria'];
        }

        return response()->json([
            'success' => true,
            'country' => $country,
            'data' => $banks,
        ]);
    }

    /**
     * Resolve account number via Paystack NUBAN API and optionally auto-save
     */
    public function resolveAccount(Request $request)
    {
        $request->validate([
            'account_number' => 'required|string|min:8|max:20',
            'bank_code' => 'required|string',
        ]);

        $country = strtolower($request->get('country', 'nigeria'));
        $resolved = null;

        if ($country === 'nigeria') {
            $resolved = $this->paystackService->resolveAccount($request->account_number, $request->bank_code);
        }

        if (!$resolved || empty($resolved['account_name'])) {
            return response()->json([
                'success' => false,
                'status' => 'provider_unavailable',
                'message' => 'Bank account verification provider is unavailable or rejected the account.',
            ], 422);
        }

        $user = auth()->user();
        $accountName = (string) $resolved['account_name'];
        $accountNumber = (string) $request->account_number;
        $hash = hash('sha256', $accountNumber);
        $destination = PayoutDestination::updateOrCreate(
            ['user_id' => $user->id, 'account_number_hash' => $hash],
            [
                'bank_code' => (string) $request->bank_code,
                'bank_name' => (string) ($resolved['bank_name'] ?? $request->bank_name ?? ''),
                'account_number_last4' => substr($accountNumber, -4),
                'account_name_verified' => $accountName,
                'verification_status' => 'verified',
                'provider' => 'paystack',
                'provider_verification_reference' => 'NUBAN_' . strtoupper(hash('sha256', $accountNumber . '|' . $request->bank_code)),
                'verified_at' => now(),
                'is_authorized' => true,
            ]
        );
        $recipientCode = $this->paystackService->createRecipient(
            $accountName,
            $accountNumber,
            (string) $request->bank_code
        );
        if (!$recipientCode) {
            return response()->json([
                'success' => false,
                'status' => 'provider_unavailable',
                'message' => 'Provider verification succeeded but payout beneficiary creation failed.',
            ], 422);
        }
        $destination->forceFill([
            'recipient_code' => $recipientCode,
        ])->save();

        return response()->json([
            'success' => true,
            'data' => [
                'payout_destination_id' => $destination->id,
                'account_number_last4' => $destination->account_number_last4,
                'bank_code' => $destination->bank_code,
                'account_name' => $destination->account_name_verified,
                'verified' => true,
            ],
        ]);
    }

    /**
     * Save/Link verified bank account to driver's profile in database
     */
    public function saveBankAccount(Request $request)
    {
        return response()->json([
            'success' => false,
            'status' => 'verification_required',
            'message' => 'A client-supplied bank account cannot be saved as verified. Resolve and verify the destination through the provider first.',
        ], 422);
    }

    /**
     * Process Instant Cashout
     */
    public function requestPayout(Request $request)
    {
        $request->validate([
            'amount' => 'required|numeric|min:1000',
            'payout_destination_id' => 'required|integer',
            'save_account' => 'sometimes|boolean',
        ]);

        $user = auth()->user();
        $driver = Driver::where('user_id', $user->id)->first();
        if (!$driver) {
            return response()->json(['success' => false, 'message' => 'Driver record not found'], 404);
        }

        $clean = trim(str_replace([',', '₦', 'NGN'], '', (string) $request->amount));
        if (!preg_match('/^\d+(?:\.\d{1,2})?$/', $clean)) {
            return response()->json(['success' => false, 'error_code' => 'INVALID_AMOUNT'], 422);
        }
        $idempotencyKey = $request->header('Idempotency-Key') ?: $request->input('idempotency_key');
        if (!$idempotencyKey) {
            return response()->json(['success' => false, 'error_code' => 'IDEMPOTENCY_KEY_REQUIRED'], 422);
        }
        $amountKobo = \App\Support\Money::toKobo($clean);
        $result = app(\App\Services\CommercialTransactionService::class)
            ->executePayoutReservation(
                $user,
                $amountKobo,
                (string) $idempotencyKey,
                (int) $request->payout_destination_id
            );
        if (($result['success'] ?? false) && isset($result['transaction_reference'])) {
            $submission = app(\App\Services\CommercialTransactionService::class)
                ->submitReservedPayout($result['transaction_reference']);
            $result['payout_status'] = $submission['payout_status'] ?? $result['payout_status'];
            $result['provider_transfer_id'] = $submission['provider_transfer_id'] ?? null;
        }
        return response()->json($result, (int) ($result['status'] ?? 422));
    }

    public function getHistory()
    {
        $user = auth()->user();
        $payouts = DriverPayout::where('user_id', $user->id)
            ->orderBy('created_at', 'desc')
            ->get();
        $payouts->transform(function (DriverPayout $payout) {
            $payout->makeHidden(['account_number', 'recipient_code']);
            $payout->setAttribute('account_number_last4', substr((string) $payout->account_number, -4));
            return $payout;
        });

        return response()->json([
            'success' => true,
            'data' => $payouts,
        ]);
    }
}
