<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Subscription;
use App\Models\SubscriptionPlan;
use App\Services\CommercialTransactionService;
use App\Services\DriverEligibilityService;
use App\Services\NotificationService;
use App\Services\PaymentService;
use App\Support\Money;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use RuntimeException;

class SubscriptionController extends Controller
{
    public function __construct(
        protected NotificationService $notificationService,
        protected PaymentService $paymentService
    ) {}

    /**
     * Get the user's current subscription status (Ticket F02 authoritative entitlement status).
     */
    public function status(Request $request)
    {
        $user = Auth::user();
        $user->loadMissing(['role', 'driver', 'hirer', 'activeSubscription', 'wallet']);

        $availKobo = Money::toKobo($user->wallet?->available_balance ?? $user->wallet?->balance ?? 0);
        $totalKobo = Money::toKobo($user->wallet?->balance ?? 0);
        $minDepositKobo = (int) config('commercial.amounts_kobo.min_partner_wallet_deposit', 500000);

        if ($user->isDriver()) {
            $eligibility = app(DriverEligibilityService::class);
            $summary = $eligibility->resolveRideEntitlementSummary($user);
            $subscription = $summary['subscription'];
            $isActive = ($summary['entitlement_status'] === 'active');

            $hasCar = (bool) ($user->driver?->has_vehicle || $user->driver?->vehicle_make || $user->driver?->vehicle);
            $driverCategory = $hasCar ? 'with_car' : 'without_car';
            $activePlan = $isActive
                ? ($subscription?->plan?->name ?? $subscription?->type ?? $user->driver?->subscription_tier)
                : 'free';

            return response()->json([
                'success' => true,
                'status' => $isActive ? 'active' : 'expired',
                'entitlement_status' => $summary['entitlement_status'],
                'ride_entitlement_active' => $isActive,
                'service_category' => 'ride',
                'starts_at' => $summary['starts_at'],
                'expires_at' => $summary['ends_at'],
                'days_remaining' => $summary['days_remaining'],
                'subscription' => $subscription,
                'active_plan' => $activePlan,
                'driver_category' => $driverCategory,
                'wallet_balance' => (float) Money::koboToDecimalString($availKobo),
                'wallet_balance_kobo' => $availKobo,
                'wallet_total_kobo' => $totalKobo,
                'min_deposit_kobo' => $minDepositKobo,
                'payment_gateway_configured' => $this->paymentService->isConfigured(),
            ]);
        }

        $subscription = Subscription::where('user_id', $user->id)
            ->orderBy('ends_at', 'desc')
            ->first();

        $status = 'expired';
        $expiresAt = null;
        $daysRemaining = 0;

        if ($subscription && $subscription->isActive()) {
            $status = 'active';
            $expiresAt = $subscription->ends_at->toIso8601String();
            $daysRemaining = max(1, (int) ceil(now()->diffInSeconds($subscription->ends_at) / 86400));
        }

        $activePlan = $user->hirer?->subscription_tier;

        return response()->json([
            'success' => true,
            'status' => $status,
            'entitlement_status' => $status === 'active' ? 'active' : ($subscription ? 'expired' : 'none'),
            'expires_at' => $expiresAt,
            'days_remaining' => $daysRemaining,
            'subscription' => $subscription,
            'active_plan' => $activePlan,
            'driver_category' => null,
            'wallet_balance' => (float) Money::koboToDecimalString($availKobo),
            'wallet_balance_kobo' => $availKobo,
            'wallet_total_kobo' => $totalKobo,
            'payment_gateway_configured' => $this->paymentService->isConfigured(),
        ]);
    }

    /**
     * Get available subscription plans for the user's role.
     */
    public function plans(Request $request)
    {
        $user = Auth::user();
        $user->loadMissing(['role', 'driver', 'hirer']);
        
        $requestedRole = $request->query('role');
        $targetRole = $requestedRole ?: ($user->isHirer() ? 'employer' : 'operative');
        $requestedCategory = $request->query('category'); // 'with_car', 'without_car', or null

        $query = SubscriptionPlan::where('target_role', $targetRole)
            ->where('status', 'active')
            ->where('price', '!=', '₦0');

        if ($targetRole === 'operative' && $requestedCategory) {
            $query->where('driver_category', $requestedCategory);
        }

        $allPlans = $query->orderBy('id')->get();

        $currency = 'NGN';

        $formatter = function (SubscriptionPlan $plan) use ($currency) {
            $amount = $this->paymentService->parsePlanAmount($plan);
            $durationDays = $this->paymentService->planDurationDays($plan);
            $dailyEquivalent = $durationDays > 0 ? (int) round($amount / $durationDays) : (int) $amount;

            $periodLower = strtolower((string) $plan->period);
            $slug = 'monthly';
            if (str_contains($periodLower, 'daily') || str_contains($periodLower, '1 day') || $durationDays === 1) {
                $slug = 'daily';
            } elseif (str_contains($periodLower, 'weekly') || str_contains($periodLower, '7 day') || $durationDays === 7) {
                $slug = 'weekly';
            } elseif (str_contains($periodLower, 'quarterly') || str_contains($periodLower, '90 day') || $durationDays === 90) {
                $slug = 'quarterly';
            } elseif (str_contains($periodLower, 'yearly') || $durationDays === 365) {
                $slug = 'yearly';
            }

            $cleanPrice = trim(str_ireplace(['₦', 'NGN', ',', ' '], '', (string) $plan->price));
            $amountKobo = ($cleanPrice !== '' && preg_match('/^\d+(?:\.\d{1,2})?$/', $cleanPrice))
                ? Money::toKobo($cleanPrice)
                : 0;
            $dailyKobo = $durationDays > 0
                ? (int) ($amountKobo / $durationDays)
                : $amountKobo;
            $dailyPlan = SubscriptionPlan::where('target_role', 'operative')
                ->where('driver_category', $plan->driver_category)
                ->where('status', 'active')
                ->whereRaw('LOWER(period) = ?', ['daily'])
                ->first();
            $dailyReferenceKobo = 0;
            if ($dailyPlan) {
                $cleanDaily = trim(str_ireplace(['₦', 'NGN', ',', ' '], '', (string) $dailyPlan->price));
                $dailyReferenceKobo = preg_match('/^\d+(?:\.\d{1,2})?$/', $cleanDaily)
                    ? Money::toKobo($cleanDaily)
                    : 0;
            }
            $savingKobo = $durationDays > 0
                ? max(0, ($dailyReferenceKobo * $durationDays) - $amountKobo)
                : 0;
            $savingsPercent = ($dailyReferenceKobo * $durationDays) > 0
                ? (int) round(($savingKobo * 100) / ($dailyReferenceKobo * $durationDays))
                : 0;
            $savingsLabel = $savingKobo > 0
                ? 'Save ' . $savingsPercent . '% • ₦' . number_format($savingKobo / 100, 2) . ' total'
                : ($slug === 'daily' ? 'Standard Daily' : 'Standard Plan');

            $serviceCategory = $plan->target_role === 'employer'
                ? 'employer'
                : ($plan->driver_category === 'with_car' ? 'ride' : 'professional_hire');

            return [
                'id' => $plan->id,
                'slug' => $slug,
                'name' => $plan->name,
                'price' => $plan->price,
                'amount' => $amount,
                'amount_kobo' => $amountKobo,
                'durationDays' => $durationDays,
                'duration_days' => $durationDays,
                'dailyEquivalent' => $dailyEquivalent,
                'daily_equivalent_kobo' => $dailyKobo,
                'savings_kobo' => $savingKobo,
                'savings_percent' => $savingsPercent,
                'savingsLabel' => $savingsLabel,
                'currency' => $currency,
                'period' => $plan->period,
                'limits' => $plan->limits,
                'status' => $plan->status,
                'driver_category' => $plan->driver_category,
                'service_category' => $serviceCategory,
                'isPopular' => (bool) $plan->isPopular,
                'popular' => (bool) $plan->isPopular,
                'bestValue' => $slug === 'quarterly',
                'features' => $plan->features ?? [],
                'target_role' => $plan->target_role,
            ];
        };

        $formattedPlans = $allPlans->map($formatter);

        // Pre-group by driver category for convenient client consumption
        $withCarPlans = SubscriptionPlan::where('target_role', 'operative')
            ->where('driver_category', 'with_car')
            ->where('status', 'active')
            ->get()
            ->map($formatter);

        $withoutCarPlans = SubscriptionPlan::where('target_role', 'operative')
            ->where('driver_category', 'without_car')
            ->where('status', 'active')
            ->get()
            ->map($formatter);

        return response()->json([
            'success' => true,
            'data' => $formattedPlans,
            'plans_with_car' => $withCarPlans,
            'plans_without_car' => $withoutCarPlans,
            'payment_gateway_configured' => $this->paymentService->isConfigured(),
        ]);
    }

    /**
     * Subscribe / renew (Ticket F02):
     * - Partner driver Ride subscriptions execute strictly through atomic CommercialTransactionService
     *   with authoritative plan validation, quote verification, idempotency, and Ride qualification checks.
     */
    public function subscribe(Request $request)
    {
        $user = Auth::user();
        $user->loadMissing(['role', 'driver', 'hirer', 'wallet']);

        $request->validate([
            'plan_id' => 'required',
            'payment_method' => 'nullable|string',
            'quote_id' => 'nullable|string',
            'idempotency_key' => 'nullable|string',
        ]);

        // Ticket F02: Partner driver accounts MUST go through CommercialTransactionService (zero bypasses)
        if ($user->isDriver() || $user->driver !== null) {
            $idempotencyKey = $request->header('Idempotency-Key') ?: $request->input('idempotency_key');
            $quoteId = $request->input('quote_id');
            $clientContext = $request->only([
                'price',
                'amount',
                'amount_kobo',
                'charge_kobo',
                'nominal_fee_kobo',
                'price_kobo',
                'currency',
            ]);

            $txService = app(CommercialTransactionService::class);
            $result = $txService->executeRideSubscriptionPurchase(
                user: $user,
                rawPlanId: $request->input('plan_id'),
                idempotencyKey: $idempotencyKey !== null ? (string) $idempotencyKey : null,
                quoteId: $quoteId !== null ? (string) $quoteId : null,
                clientContext: $clientContext
            );

            $httpStatus = (int) ($result['status'] ?? 422);

            if (!($result['success'] ?? false)) {
                $isInsufficient = ($result['error_code'] ?? '') === 'INSUFFICIENT_WALLET_BALANCE';
                $freshWallet = $user->wallet?->fresh();
                return response()->json([
                    'success' => false,
                    'status' => 'rejected',
                    'entitlement_status' => $isInsufficient ? 'insufficient_funds' : 'rejected_purchase',
                    'error_code' => $result['error_code'] ?? 'SUBSCRIPTION_PURCHASE_REJECTED',
                    'message' => $result['message'] ?? 'Subscription purchase rejected.',
                    'blocking_reasons' => $result['blocking_reasons'] ?? [],
                    'insufficient_balance' => $isInsufficient,
                    'credit_wallet' => $isInsufficient,
                    'required_kobo' => $result['required_kobo'] ?? null,
                    'available_kobo' => $result['available_kobo'] ?? null,
                    'shortfall_kobo' => $result['shortfall_kobo'] ?? null,
                    'min_deposit_kobo' => $result['min_deposit_kobo'] ?? (int) config('commercial.amounts_kobo.min_partner_wallet_deposit', 500000),
                    'existing_subscription_id' => $result['existing_subscription_id'] ?? null,
                    'expires_at' => $result['expires_at'] ?? null,
                    'wallet' => $freshWallet ? [
                        'balance' => (float) $freshWallet->balance,
                        'available_balance' => (float) $freshWallet->available_balance,
                    ] : null,
                ], $httpStatus);
            }

            $subscription = isset($result['subscription_id']) ? Subscription::find($result['subscription_id']) : null;
            $freshWallet = $user->wallet?->fresh();

            // Dispatch notification strictly AFTER commit, and NEVER on idempotent replay or already_active no-op
            if (!($result['idempotent_replay'] ?? false) && !($result['already_active'] ?? false)) {
                try {
                    $this->notify($user, (string) ($result['plan_name'] ?? 'Ride Subscription'));
                } catch (\Throwable $e) {
                    \Log::warning('Subscription notification skipped: ' . $e->getMessage());
                }
            }

            return response()->json([
                'success' => true,
                'message' => ($result['already_active'] ?? false)
                    ? 'Active Ride entitlement already covers daily access; no additional charge applied.'
                    : 'Ride subscription activated from wallet.',
                'status' => 'active',
                'entitlement_status' => $result['entitlement_status'] ?? 'active',
                'already_active' => (bool) ($result['already_active'] ?? false),
                'idempotent_replay' => (bool) ($result['idempotent_replay'] ?? false),
                'payment_required' => false,
                'subscription_id' => $result['subscription_id'] ?? null,
                'plan_id' => $result['plan_id'] ?? null,
                'active_plan' => $result['plan_name'] ?? null,
                'service_category' => 'ride',
                'transaction_reference' => $result['transaction_reference'] ?? null,
                'charged_kobo' => (int) ($result['charged_kobo'] ?? 0),
                'starts_at' => $result['starts_at'] ?? null,
                'expires_at' => $result['expires_at'] ?? null,
                'subscription' => $subscription,
                'wallet_balance_kobo' => $result['wallet_balance_kobo'] ?? 0,
                'wallet_total_kobo' => $result['wallet_total_kobo'] ?? 0,
                'wallet' => [
                    'balance' => $freshWallet ? (float) $freshWallet->balance : 0.0,
                    'available_balance' => $freshWallet ? (float) $freshWallet->available_balance : 0.0,
                ],
            ], $httpStatus);
        }

        $rawPlanId = $request->input('plan_id');
        $plan = null;

        // 1. Try finding by numeric primary key
        if (is_numeric($rawPlanId)) {
            $plan = SubscriptionPlan::find((int) $rawPlanId);
        }

        // 2. If not resolved by numeric id, resolve by period slug / name / driver category
        if (!$plan) {
            $targetRole = $user->isHirer() ? 'employer' : 'operative';
            $isDriver = $user->isDriver();
            $hasCar = $isDriver && $user->driver && ($user->driver->has_vehicle || $user->driver->vehicle_make || $user->driver->vehicle);
            $driverCategory = $hasCar ? 'with_car' : 'without_car';

            $slug = strtolower(trim((string) $rawPlanId));

            $query = SubscriptionPlan::where('target_role', $targetRole)->where('status', 'active');

            if ($isDriver) {
                // First check driver's specific category
                $plan = (clone $query)->where('driver_category', $driverCategory)
                    ->where(function($q) use ($slug) {
                        $q->whereRaw('LOWER(period) LIKE ?', ["%{$slug}%"])
                          ->orWhereRaw('LOWER(name) LIKE ?', ["%{$slug}%"]);
                    })->first();

                // If not matched, search across any operative plan
                if (!$plan) {
                    $plan = (clone $query)->where(function($q) use ($slug) {
                        $q->whereRaw('LOWER(period) LIKE ?', ["%{$slug}%"])
                          ->orWhereRaw('LOWER(name) LIKE ?', ["%{$slug}%"]);
                    })->first();
                }
            } else {
                $plan = $query->where(function($q) use ($slug) {
                    $q->whereRaw('LOWER(period) LIKE ?', ["%{$slug}%"])
                      ->orWhereRaw('LOWER(name) LIKE ?', ["%{$slug}%"]);
                })->first();
            }
        }

        if (!$plan) {
            return response()->json([
                'success' => false,
                'message' => 'Subscription plan not found.',
            ], 404);
        }

        $amount = $this->paymentService->parsePlanAmount($plan);
        $preferredMethod = $request->input('payment_method');

        // Prevent subscribing to free plans - trial is managed through verification system
        if ($amount <= 0) {
            return response()->json([
                'success' => false,
                'message' => 'Free plans are not available for manual subscription. Trial periods are automatically activated after verification.',
            ], 422);
        }

        try {
            $wallet = $user->wallet;
            if (!$wallet) {
                $wallet = \App\Models\Wallet::create([
                    'user_id' => $user->id,
                    'balance' => 0,
                    'available_balance' => 0,
                    'currency' => 'NGN',
                ]);
            }
            $canPayFromWallet = $wallet && $wallet->hasAvailableBalance($amount);
            $forceWallet = $preferredMethod === 'wallet';
            $useWallet = $forceWallet || ($preferredMethod !== 'paystack' && $preferredMethod !== 'opay' && $canPayFromWallet);

            // Explicit wallet pay with empty/low balance
            if ($forceWallet && !$canPayFromWallet) {
                return response()->json([
                    'success' => false,
                    'message' => 'Insufficient balance. Please credit your account.',
                    'insufficient_balance' => true,
                    'credit_wallet' => true,
                    'required_amount' => $amount,
                    'wallet' => [
                        'balance' => (float) $wallet->balance,
                        'available_balance' => (float) $wallet->available_balance,
                    ],
                ], 422);
            }

            // Wallet debit
            if ($useWallet && $canPayFromWallet) {
                $subscription = $this->paymentService->activateSubscription(
                    user: $user,
                    plan: $plan,
                    amount: $amount,
                    paymentMethod: 'wallet',
                    paymentReference: 'wallet_' . uniqid(),
                    creditWalletFirst: false
                );

                $this->notify($user, $plan->name);

                return response()->json([
                    'success' => true,
                    'message' => 'Subscription paid from wallet.',
                    'status' => 'active',
                    'payment_required' => false,
                    'active_plan' => $plan->name,
                    'expires_at' => $subscription->ends_at->toIso8601String(),
                    'subscription' => $subscription,
                    'wallet' => [
                        'balance' => $wallet->fresh()->balance,
                        'available_balance' => $wallet->fresh()->available_balance,
                    ],
                ]);
            }

            // No gateway configured and cannot pay from wallet
            if (!$this->paymentService->isConfigured() && !$canPayFromWallet) {
                return response()->json([
                    'success' => false,
                    'message' => 'Insufficient balance. Please credit your account.',
                    'insufficient_balance' => true,
                    'credit_wallet' => true,
                    'required_amount' => $amount,
                    'wallet' => [
                        'balance' => (float) $wallet->balance,
                        'available_balance' => (float) $wallet->available_balance,
                    ],
                ], 422);
            }

            // Gateway checkout
            $payment = $this->paymentService->initialize(
                user: $user,
                amount: $amount,
                purpose: 'subscription',
                metadata: [
                    'plan_name' => $plan->name,
                    'driver_id' => $user->driver?->id,
                ],
                planId: $plan->id
            );

            return response()->json([
                'success' => true,
                'message' => 'Redirect to payment gateway to complete subscription.',
                'payment_required' => true,
                'authorization_url' => $payment->authorization_url,
                'reference' => $payment->reference,
                'amount' => (float) $payment->amount,
                'plan' => $plan->name,
                // Hint UI when wallet is empty so user can top up instead
                'wallet_shortfall' => !$canPayFromWallet,
                'insufficient_balance' => !$canPayFromWallet,
                'credit_wallet' => !$canPayFromWallet,
                'wallet' => [
                    'balance' => (float) $wallet->balance,
                    'available_balance' => (float) $wallet->available_balance,
                ],
            ]);
        } catch (RuntimeException $e) {
            $msg = $e->getMessage();
            $isFunds = stripos($msg, 'insufficient') !== false || stripos($msg, 'balance') !== false;
            return response()->json([
                'success' => false,
                'message' => $isFunds ? 'Insufficient balance. Please credit your account.' : $msg,
                'insufficient_balance' => $isFunds,
                'credit_wallet' => $isFunds,
            ], 422);
        } catch (\Throwable $e) {
            return response()->json([
                'success' => false,
                'message' => 'Subscription failed: ' . $e->getMessage(),
            ], 500);
        }
    }

    /**
     * Renew current/last plan (same as subscribe with resolved plan).
     */
    public function renew(Request $request)
    {
        $user = Auth::user();
        $user->loadMissing(['driver', 'hirer', 'role']);

        $tier = null;
        if ($user->isDriver() && $user->driver) {
            $tier = $user->driver->subscription_tier;
        } elseif ($user->isHirer() && $user->hirer) {
            $tier = $user->hirer->subscription_tier;
        }

        $targetRole = $user->isHirer() ? 'employer' : 'operative';

        $plan = null;
        if ($tier) {
            $plan = SubscriptionPlan::where('target_role', $targetRole)
                ->where('name', $tier)
                ->where('status', 'active')
                ->first();
        }

        if (!$plan) {
            $isDriver = $user->isDriver();
            $hasCar = $isDriver && $user->driver && ($user->driver->has_vehicle || $user->driver->vehicle_make || $user->driver->vehicle);
            $driverCategory = $hasCar ? 'with_car' : 'without_car';

            $query = SubscriptionPlan::where('target_role', $targetRole)->where('status', 'active');
            if ($isDriver) {
                $plan = (clone $query)->where('driver_category', $driverCategory)->where('isPopular', true)->first()
                    ?: (clone $query)->where('driver_category', $driverCategory)->first();
            }
            if (!$plan) {
                $plan = (clone $query)->where('isPopular', true)->first() ?: $query->first();
            }
        }

        if (!$plan) {
            return response()->json([
                'success' => false,
                'message' => 'No active subscription plan available to renew.',
            ], 404);
        }

        $request->merge(['plan_id' => $plan->id]);

        return $this->subscribe($request);
    }

    /**
     * Direct client-supplied recurring card charges are disabled (Ticket F02 Section 20 bypass closure).
     */
    public function chargeRecurringSubscription(Request $request)
    {
        return response()->json([
            'success' => false,
            'error_code' => 'RECURRING_DIRECT_DEBIT_DISABLED',
            'message' => 'Client-supplied direct recurring charges are disabled. Use authoritative commercial quotes and subscription endpoints.',
        ], 403);
    }

    protected function notify($user, string $planName): void
    {
        if (!$user->phone) {
            return;
        }

        $roleLabel = $user->isHirer() ? 'employer' : ($user->isDriver() ? 'driver' : 'user');
        $this->notificationService->notifySubscriptionSuccess($user->phone, $planName, $roleLabel);
    }

    /**
     * Toggle subscription shield protection.
     */
    public function toggleShield(Request $request)
    {
        $user = Auth::user();
        $subscription = Subscription::where('user_id', $user->id)
            ->where('ends_at', '>', now())
            ->orderBy('ends_at', 'desc')
            ->first();

        if (!$subscription) {
            return response()->json([
                'success' => false,
                'message' => 'No active subscription found.',
            ], 404);
        }

        $subscription->shield_enabled = !($subscription->shield_enabled ?? false);
        $subscription->save();

        return response()->json([
            'success' => true,
            'shield_enabled' => $subscription->shield_enabled,
            'message' => $subscription->shield_enabled ? 'Shield protection enabled.' : 'Shield protection disabled.',
        ]);
    }
}
