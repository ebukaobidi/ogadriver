<?php

namespace App\Services;

use App\Models\Booking;
use App\Models\DriverPayout;
use App\Models\PayoutDestination;
use App\Services\PaystackTransferService;
use App\Models\Driver;
use App\Models\JobApplication;
use App\Models\Subscription;
use App\Models\SubscriptionPlan;
use App\Models\Transaction;
use App\Models\TransportJob;
use App\Models\User;
use App\Models\Wallet;
use App\Support\Money;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use RuntimeException;

/**
 * Authoritative Production Financial Transaction Service (Phase 06.2A).
 *
 * Guarantees:
 * - Server-persisted commercial quotes bound to user, activity, opportunity, expiry, and policy version
 * - Atomic DB::transaction() with Wallet::lockForUpdate()
 * - Exact integer Kobo arithmetic via App\Support\Money
 * - Database-enforced idempotency keys with request fingerprint conflict detection (409)
 * - Production commercial fee gates default to FALSE (enabled only in isolated tests or after owner sign-off)
 */
class CommercialTransactionService
{
    public const POLICY_VERSION = '2026.06.2a';

    /**
     * Positive allowlist of approved professional direct contract booking modes (F01-C).
     */
    public const DIRECT_CONTRACT_BOOKING_MODES = [
        'direct',
        'direct_hire',
        'direct_offer',
        'hire_contract',
    ];

    /**
     * Approved Ride subscription billing periods -> [duration_days, canonical_type].
     */
    public const RIDE_PLAN_PERIODS = [
        'daily' => ['duration_days' => 1, 'canonical_type' => 'ride_daily'],
        'weekly' => ['duration_days' => 7, 'canonical_type' => 'ride_weekly'],
        'monthly' => ['duration_days' => 30, 'canonical_type' => 'ride_monthly'],
        'quarterly' => ['duration_days' => 90, 'canonical_type' => 'ride_quarterly'],
    ];

    public function __construct(
        protected DriverEligibilityService $eligibilityService
    ) {}

    /**
     * Ticket F02 Section 6: Resolve and validate an authoritative Ride subscription plan.
     * Never accepts client-supplied prices, inactive plans, employer plans, or Hire-only plans.
     */
    public function validateAuthoritativeRidePlan(mixed $rawPlanId): array
    {
        if ($rawPlanId === null || trim((string) $rawPlanId) === '') {
            return ['valid' => false, 'status' => 422, 'error_code' => 'PLAN_ID_REQUIRED', 'message' => 'A subscription plan identifier is required.'];
        }

        $plan = null;
        $rawStr = trim((string) $rawPlanId);
        if (ctype_digit($rawStr)) {
            $plan = SubscriptionPlan::find((int) $rawStr);
        } else {
            $slug = strtolower($rawStr);
            if (array_key_exists($slug, self::RIDE_PLAN_PERIODS)) {
                $plan = SubscriptionPlan::where('target_role', 'operative')
                    ->where('driver_category', 'with_car')
                    ->whereRaw('LOWER(period) = ?', [$slug])
                    ->orderBy('id')
                    ->first();
            }
        }

        if (!$plan) {
            return ['valid' => false, 'status' => 404, 'error_code' => 'PLAN_NOT_FOUND', 'message' => 'Requested subscription plan does not exist.'];
        }

        if (strtolower((string) $plan->status) !== 'active') {
            return ['valid' => false, 'status' => 422, 'error_code' => 'PLAN_INACTIVE', 'message' => 'Requested subscription plan is not active.'];
        }

        if ($plan->target_role !== 'operative' || $plan->driver_category !== 'with_car') {
            return ['valid' => false, 'status' => 422, 'error_code' => 'PLAN_INCOMPATIBLE_SERVICE', 'message' => 'Selected plan is not compatible with Partner Ride subscription access.'];
        }

        $rawPrice = trim((string) $plan->price);
        if (preg_match('/(\$|£|€|USD|GBP|EUR|GHS|KES|ZAR)/i', $rawPrice)) {
            return ['valid' => false, 'status' => 422, 'error_code' => 'PLAN_INVALID_CURRENCY', 'message' => 'Subscription plan currency must be NGN.'];
        }

        $cleanNumeric = trim(str_ireplace(['₦', 'NGN', ',', ' '], '', $rawPrice));
        if ($cleanNumeric === '' || !preg_match('/^\d+(?:\.\d{1,2})?$/', $cleanNumeric)) {
            return ['valid' => false, 'status' => 422, 'error_code' => 'PLAN_INVALID_PRICE', 'message' => 'Subscription plan has an invalid authoritative price format.'];
        }

        $priceKobo = Money::toKobo($cleanNumeric);
        if ($priceKobo <= 0) {
            return ['valid' => false, 'status' => 422, 'error_code' => 'PLAN_INVALID_PRICE', 'message' => 'Free or zero-priced plans cannot be purchased manually.'];
        }

        $periodSlug = strtolower(trim((string) $plan->period));
        if (!array_key_exists($periodSlug, self::RIDE_PLAN_PERIODS)) {
            return ['valid' => false, 'status' => 422, 'error_code' => 'PLAN_INVALID_PERIOD', 'message' => 'Subscription plan has an unrecognized billing period.'];
        }

        $periodMeta = self::RIDE_PLAN_PERIODS[$periodSlug];

        return [
            'valid' => true,
            'plan' => $plan,
            'plan_id' => (int) $plan->id,
            'service_category' => 'ride',
            'applicable_role' => 'operative',
            'currency' => 'NGN',
            'price_kobo' => $priceKobo,
            'period_slug' => $periodSlug,
            'duration_days' => $periodMeta['duration_days'],
            'canonical_type' => $periodMeta['canonical_type'],
            'renewal_policy' => 'manual_explicit_confirmation',
            'auto_renew' => false,
            'policy_version' => self::POLICY_VERSION,
        ];
    }

    /**
     * Ticket F02 Section 6 / F02-05: Reject any client-supplied price or currency manipulation.
     */
    protected function detectClientPriceManipulation(array $clientContext, int $authoritativePriceKobo): ?array
    {
        if (array_key_exists('currency', $clientContext) && $clientContext['currency'] !== null && $clientContext['currency'] !== '') {
            if (strtoupper(trim((string) $clientContext['currency'])) !== 'NGN') {
                return [
                    'success' => false,
                    'status' => 422,
                    'error_code' => 'CLIENT_PRICE_MANIPULATION_REJECTED',
                    'message' => 'Client-supplied currency does not match authoritative plan currency.',
                ];
            }
        }

        foreach (['amount_kobo', 'charge_kobo', 'nominal_fee_kobo', 'price_kobo'] as $koboField) {
            if (array_key_exists($koboField, $clientContext) && $clientContext[$koboField] !== null && $clientContext[$koboField] !== '') {
                if (!is_numeric($clientContext[$koboField]) || (int) $clientContext[$koboField] !== $authoritativePriceKobo) {
                    return [
                        'success' => false,
                        'status' => 422,
                        'error_code' => 'CLIENT_PRICE_MANIPULATION_REJECTED',
                        'message' => 'Client-supplied subscription amount does not match the authoritative plan price.',
                    ];
                }
            }
        }

        foreach (['price', 'amount'] as $majorField) {
            if (array_key_exists($majorField, $clientContext) && $clientContext[$majorField] !== null && $clientContext[$majorField] !== '') {
                $clean = trim(str_ireplace(['₦', 'NGN', ',', ' '], '', (string) $clientContext[$majorField]));
                if ($clean === '' || !preg_match('/^-?\d+(?:\.\d+)?$/', $clean) || Money::toKobo($clean) !== $authoritativePriceKobo) {
                    return [
                        'success' => false,
                        'status' => 422,
                        'error_code' => 'CLIENT_PRICE_MANIPULATION_REJECTED',
                        'message' => 'Client-supplied subscription price does not match the authoritative plan price.',
                    ];
                }
            }
        }

        return null;
    }

    /**
     * Issue and persist a server-authoritative commercial quote (10-minute TTL).
     * Supports open_job_application, direct_contract_acceptance, ride_subscription_purchase, and daily_ride_access.
     */
    public function issueQuote(
        User $user,
        string $activity,
        ?string $opportunityId = null,
        ?string $servicePreferenceOverride = null,
        array $clientContext = []
    ): array {
        $supported = ['open_job_application', 'direct_contract_acceptance', 'ride_subscription_purchase', 'daily_ride_access'];
        if (!in_array($activity, $supported, true)) {
            return ['success' => false, 'status' => 422, 'error_code' => 'UNSUPPORTED_ACTIVITY', 'message' => 'Unsupported commercial activity.'];
        }

        // Ticket F02 Section 9: Authoritative Ride subscription quote issuance
        if (in_array($activity, ['ride_subscription_purchase', 'daily_ride_access'], true)) {
            $rawPlanId = $clientContext['plan_id'] ?? $opportunityId;
            $planInfo = $this->validateAuthoritativeRidePlan($rawPlanId);
            if (!$planInfo['valid']) {
                return [
                    'success' => false,
                    'status' => $planInfo['status'],
                    'error_code' => $planInfo['error_code'],
                    'message' => $planInfo['message'],
                ];
            }

            $tampered = $this->detectClientPriceManipulation($clientContext, $planInfo['price_kobo']);
            if ($tampered !== null) {
                return $tampered;
            }

            // Always evaluate persisted authoritative service preferences (ignore client overrides)
            $eval = $this->eligibilityService->evaluate($user, null);
            if (!($eval['capabilities']['can_activate_ride_access'] ?? false)) {
                return [
                    'success' => false,
                    'status' => 403,
                    'error_code' => 'RIDE_QUALIFICATION_REQUIRED',
                    'message' => 'Complete mandatory Ride qualification and enable Ride service preference before purchasing a Ride subscription.',
                    'eligible' => false,
                    'blocking_reasons' => $eval['blocking_reasons'] ?? [],
                ];
            }

            $now = now();
            $activeSub = $this->eligibilityService->getActiveRideSubscription($user, $now);
            $isDaily = ($planInfo['canonical_type'] === 'ride_daily');

            if ($activeSub !== null && !$isDaily) {
                return [
                    'success' => false,
                    'status' => 409,
                    'error_code' => 'OVERLAPPING_SUBSCRIPTION_NOT_PERMITTED',
                    'message' => 'An active Ride subscription entitlement already exists; overlapping purchases are not permitted.',
                    'already_active' => true,
                    'existing_subscription_id' => $activeSub->id,
                    'entitlement_start' => $activeSub->starts_at->toIso8601String(),
                    'entitlement_expiry' => $activeSub->ends_at->toIso8601String(),
                ];
            }

            $alreadyActive = ($activeSub !== null && $isDaily);
            $nominalFeeKobo = $planInfo['price_kobo'];
            $feeEnabled = true;
            $effectiveChargeKobo = $alreadyActive ? 0 : $nominalFeeKobo;
            $walletKobo = Money::toKobo($user->wallet?->available_balance ?? $user->wallet?->balance ?? 0);
            $minDepositKobo = (int) config('commercial.amounts_kobo.min_partner_wallet_deposit', 500000);
            $entitlementStart = $alreadyActive ? $activeSub->starts_at : $now;
            $entitlementExpiry = $alreadyActive ? $activeSub->ends_at : $now->copy()->addDays($planInfo['duration_days']);
            $quoteId = 'QT_' . strtoupper(Str::random(20));
            $expiresAt = $now->copy()->addMinutes(10);

            DB::table('commercial_quotes')->insert([
                'quote_id' => $quoteId,
                'user_id' => $user->id,
                'activity' => $activity,
                'opportunity_id' => (string) $planInfo['plan_id'],
                'plan_id' => $planInfo['plan_id'],
                'service_category' => 'ride',
                'currency' => 'NGN',
                'nominal_fee_kobo' => $nominalFeeKobo,
                'effective_charge_kobo' => $effectiveChargeKobo,
                'wallet_balance_kobo' => $walletKobo,
                'min_deposit_kobo' => $minDepositKobo,
                'eligible' => true,
                'fee_enabled' => $feeEnabled,
                'already_active' => $alreadyActive,
                'entitlement_start' => $entitlementStart,
                'entitlement_expiry' => $entitlementExpiry,
                'policy_version' => self::POLICY_VERSION,
                'expires_at' => $expiresAt,
                'created_at' => $now,
                'updated_at' => $now,
            ]);

            return [
                'success' => true,
                'status' => 201,
                'quote_id' => $quoteId,
                'account_id' => (string) $user->id,
                'activity' => $activity,
                'plan_id' => $planInfo['plan_id'],
                'opportunity_id' => (string) $planInfo['plan_id'],
                'plan_name' => $planInfo['plan']->name,
                'period' => $planInfo['period_slug'],
                'duration_days' => $planInfo['duration_days'],
                'service_category' => 'ride',
                'currency' => 'NGN',
                'nominal_fee_kobo' => $nominalFeeKobo,
                'effective_charge_kobo' => $effectiveChargeKobo,
                'fee_kobo' => $nominalFeeKobo,
                'charge_kobo' => $effectiveChargeKobo,
                'wallet_balance_kobo' => $walletKobo,
                'sufficient_balance' => $walletKobo >= $effectiveChargeKobo,
                'min_deposit_kobo' => $minDepositKobo,
                'eligible' => true,
                'fee_enabled' => $feeEnabled,
                'already_active' => $alreadyActive,
                'entitlement_start' => $entitlementStart->toIso8601String(),
                'entitlement_expiry' => $entitlementExpiry->toIso8601String(),
                'policy_version' => self::POLICY_VERSION,
                'issued_at' => $now->toIso8601String(),
                'expires_at' => $expiresAt->toIso8601String(),
            ];
        }

        if (in_array($activity, ['open_job_application', 'direct_contract_acceptance'], true)) {
            if (!$opportunityId || trim($opportunityId) === '') {
                return ['success' => false, 'status' => 422, 'error_code' => 'OPPORTUNITY_ID_REQUIRED', 'message' => 'An opportunity identifier is required for this activity.'];
            }
            if ($activity === 'open_job_application') {
                $job = TransportJob::find($opportunityId);
                if (!$job) {
                    return ['success' => false, 'status' => 404, 'error_code' => 'OPPORTUNITY_NOT_FOUND', 'message' => 'Requested job opportunity does not exist.'];
                }
                if (!in_array($job->status, ['published', 'assigned'], true)) {
                    return ['success' => false, 'status' => 409, 'error_code' => 'OPPORTUNITY_UNAVAILABLE', 'message' => 'Requested job is no longer open for applications.'];
                }
            }
            if ($activity === 'direct_contract_acceptance') {
                $booking = Booking::find($opportunityId);
                if (!$booking) {
                    return ['success' => false, 'status' => 404, 'error_code' => 'OPPORTUNITY_NOT_FOUND', 'message' => 'Requested contract offer does not exist.'];
                }
                if (!in_array((string) ($booking->booking_mode ?? ''), self::DIRECT_CONTRACT_BOOKING_MODES, true)) {
                    return ['success' => false, 'status' => 422, 'error_code' => 'NOT_A_DIRECT_CONTRACT', 'message' => 'Booking mode is not an approved professional direct contract.'];
                }
                if ($booking->status !== 'pending') {
                    return ['success' => false, 'status' => 409, 'error_code' => 'OPPORTUNITY_UNAVAILABLE', 'message' => 'Requested contract offer is no longer pending.'];
                }
                if (!$booking->driver_id) {
                    return ['success' => false, 'status' => 403, 'error_code' => 'OFFER_RECIPIENT_REQUIRED', 'message' => 'Private direct contract offers must specify an authorized driver recipient.'];
                }
                if (!$user->driver || (int) $booking->driver_id !== (int) $user->driver->id) {
                    return ['success' => false, 'status' => 403, 'error_code' => 'OFFER_RECIPIENT_MISMATCH', 'message' => 'This direct contract offer is intended for another driver.'];
                }
            }
        }

        // F01-C: Always use persisted authoritative service preferences (ignore arbitrary client overrides)
        $quote = $this->eligibilityService->commercialRequirementForActivity($user, $activity, null);
        $quoteId = 'QT_' . strtoupper(Str::random(20));
        $expiresAt = now()->addMinutes(10);

        DB::table('commercial_quotes')->insert([
            'quote_id' => $quoteId,
            'user_id' => $user->id,
            'activity' => $activity,
            'opportunity_id' => $opportunityId,
            'currency' => $quote['currency'] ?? 'NGN',
            'nominal_fee_kobo' => (int) ($quote['fee_kobo'] ?? 0),
            'effective_charge_kobo' => (int) ($quote['charge_kobo'] ?? 0),
            'wallet_balance_kobo' => (int) ($quote['wallet_balance_kobo'] ?? 0),
            'min_deposit_kobo' => (int) ($quote['min_deposit_kobo'] ?? 500000),
            'eligible' => (bool) ($quote['eligible'] ?? false),
            'fee_enabled' => (bool) ($quote['fee_enabled'] ?? false),
            'already_active' => (bool) ($quote['already_active'] ?? false),
            'policy_version' => self::POLICY_VERSION,
            'expires_at' => $expiresAt,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        return array_merge($quote, [
            'success' => true,
            'status' => 201,
            'quote_id' => $quoteId,
            'account_id' => (string) $user->id,
            'opportunity_id' => $opportunityId,
            'policy_version' => self::POLICY_VERSION,
            'issued_at' => now()->toIso8601String(),
            'expires_at' => $expiresAt->toIso8601String(),
        ]);
    }

    /**
     * Validate a persisted quote before execution.
     */
    public function validatePersistedQuote(string $quoteId, User $user, string $activity, ?string $opportunityId = null): array
    {
        $row = DB::table('commercial_quotes')->where('quote_id', $quoteId)->first();
        if (!$row) {
            return ['valid' => false, 'code' => 'QUOTE_NOT_FOUND', 'status' => 422];
        }
        if ((int) $row->user_id !== (int) $user->id) {
            return ['valid' => false, 'code' => 'QUOTE_ACCOUNT_MISMATCH', 'status' => 403];
        }
        if ($row->activity !== $activity) {
            return ['valid' => false, 'code' => 'QUOTE_ACTION_MISMATCH', 'status' => 422];
        }
        if ($opportunityId !== null && $row->opportunity_id !== null && (string) $row->opportunity_id !== (string) $opportunityId) {
            return ['valid' => false, 'code' => 'QUOTE_OPPORTUNITY_MISMATCH', 'status' => 422];
        }
        if (now()->gt($row->expires_at)) {
            return ['valid' => false, 'code' => 'QUOTE_EXPIRED', 'status' => 422];
        }
        if ($row->consumed_at !== null) {
            return ['valid' => false, 'code' => 'QUOTE_ALREADY_CONSUMED', 'status' => 409];
        }

        return ['valid' => true, 'row' => $row];
    }

    /**
     * Atomic, idempotent, feature-gated professional job application transaction.
     */
    public function executeJobApplication(
        User $user,
        TransportJob $job,
        ?string $idempotencyKey = null,
        ?string $quoteId = null,
        array $payload = [],
        ?callable $beforeCommitHook = null,
        ?string $servicePreferenceOverride = null
    ): array {
        $fingerprint = hash('sha256', json_encode([
            'user_id' => $user->id,
            'job_id' => $job->id,
            'proposed_amount' => $payload['proposed_amount'] ?? null,
            'cover_letter' => $payload['cover_letter'] ?? null,
        ]));

        if ($idempotencyKey) {
            $existing = DB::table('financial_idempotency_keys')->where('idempotency_key', $idempotencyKey)->first();
            if ($existing) {
                if ($existing->request_fingerprint !== $fingerprint || (int) $existing->user_id !== (int) $user->id) {
                    return ['success' => false, 'status' => 409, 'error_code' => 'IDEMPOTENCY_CONFLICT', 'message' => 'Idempotency key reused with conflicting payload.'];
                }
                $decoded = json_decode((string) $existing->response_payload, true);
                if (!is_array($decoded) || !array_key_exists('success', $decoded)) {
                    return ['success' => false, 'status' => 500, 'error_code' => 'IDEMPOTENCY_CORRUPT_STATE', 'message' => 'Stored idempotency state is malformed; manual reconciliation required.'];
                }
                return $decoded;
            }
        }

        if ($quoteId) {
            $qCheck = $this->validatePersistedQuote($quoteId, $user, 'open_job_application', (string) $job->id);
            if (!$qCheck['valid']) {
                return ['success' => false, 'status' => $qCheck['status'], 'error_code' => $qCheck['code'], 'message' => 'Commercial quote validation failed.'];
            }
        }

        $eval = $this->eligibilityService->evaluate($user, $servicePreferenceOverride);
        if (!($eval['capabilities']['can_apply_professional_hire'] ?? false)) {
            return [
                'success' => false,
                'status' => 403,
                'error_code' => 'HIRE_ELIGIBILITY_REQUIRED',
                'message' => 'Complete your mandatory professional verification requirements before applying.',
                'blocking_reasons' => $eval['blocking_reasons'] ?? [],
            ];
        }

        $feeEnabled = (bool) config('commercial.gates.hire_application_fee_enabled', false);
        $chargeKobo = $feeEnabled ? (int) config('commercial.amounts_kobo.open_job_application_fee', 15000) : 0;

        if ($chargeKobo > 0 && !$idempotencyKey) {
            return ['success' => false, 'status' => 422, 'error_code' => 'IDEMPOTENCY_KEY_REQUIRED', 'message' => 'An idempotency key is required for chargeable actions.'];
        }
        if ($chargeKobo > 0 && !$quoteId) {
            return ['success' => false, 'status' => 422, 'error_code' => 'QUOTE_REQUIRED', 'message' => 'A valid confirmed commercial quote is required for chargeable actions.'];
        }

        return DB::transaction(function () use ($user, $job, $idempotencyKey, $quoteId, $payload, $fingerprint, $chargeKobo, $beforeCommitHook) {
            $driver = $user->driver;
            if (!$driver) {
                return ['success' => false, 'status' => 403, 'error_code' => 'DRIVER_PROFILE_REQUIRED', 'message' => 'Driver profile required.'];
            }

            // Lock quote inside transaction to prevent concurrent consumption and detect policy/charge drift
            if ($quoteId) {
                $qRow = DB::table('commercial_quotes')->where('quote_id', $quoteId)->lockForUpdate()->first();
                if (!$qRow) {
                    return ['success' => false, 'status' => 422, 'error_code' => 'QUOTE_NOT_FOUND', 'message' => 'Commercial quote not found.'];
                }
                if ((int) $qRow->user_id !== (int) $user->id) {
                    return ['success' => false, 'status' => 403, 'error_code' => 'QUOTE_ACCOUNT_MISMATCH', 'message' => 'Quote does not belong to this account.'];
                }
                if ($qRow->consumed_at !== null) {
                    return ['success' => false, 'status' => 409, 'error_code' => 'QUOTE_ALREADY_CONSUMED', 'message' => 'Quote already consumed.'];
                }
                if (now()->gt($qRow->expires_at)) {
                    return ['success' => false, 'status' => 422, 'error_code' => 'QUOTE_EXPIRED', 'message' => 'Quote has expired.'];
                }
                if ($qRow->policy_version !== self::POLICY_VERSION) {
                    return ['success' => false, 'status' => 409, 'error_code' => 'QUOTE_POLICY_MISMATCH', 'message' => 'Commercial policy changed; please refresh quote.'];
                }
                if ((int) $qRow->effective_charge_kobo !== $chargeKobo) {
                    return ['success' => false, 'status' => 409, 'error_code' => 'QUOTE_CHARGE_CHANGED', 'message' => 'Effective charge changed; renewed confirmation required.'];
                }
            }

            // Lock wallet first in consistent order to prevent deadlocks
            $wallet = Wallet::where('user_id', $user->id)->lockForUpdate()->first();
            if (!$wallet) {
                $wallet = Wallet::create([
                    'user_id' => $user->id,
                    'balance' => 0,
                    'available_balance' => 0,
                    'currency' => 'NGN',
                    'status' => 'active',
                ]);
                $wallet = Wallet::where('id', $wallet->id)->lockForUpdate()->first();
            }

            $freshJob = TransportJob::where('id', $job->id)->lockForUpdate()->first();
            if (!$freshJob || !in_array($freshJob->status, ['published', 'assigned'], true)) {
                return ['success' => false, 'status' => 400, 'error_code' => 'JOB_UNAVAILABLE', 'message' => 'This job is no longer accepting applications.'];
            }

            if (JobApplication::where('job_id', $freshJob->id)->where('driver_id', $driver->id)->exists()) {
                return ['success' => false, 'status' => 409, 'error_code' => 'DUPLICATE_APPLICATION', 'message' => 'You have already applied for this job.'];
            }

            $txRef = null;
            if ($chargeKobo > 0) {
                // Phase 06.2A.1: Preserve total vs available balance semantics (never overwrite reserved difference)
                $totalKobo = Money::toKobo($wallet->balance ?? 0);
                $availKobo = Money::toKobo($wallet->available_balance ?? $wallet->balance ?? 0);
                if ($availKobo < $chargeKobo) {
                    return [
                        'success' => false,
                        'status' => 402,
                        'error_code' => 'INSUFFICIENT_WALLET_BALANCE',
                        'message' => 'Insufficient wallet balance.',
                        'required_kobo' => $chargeKobo,
                        'available_kobo' => $availKobo,
                        'min_deposit_kobo' => (int) config('commercial.amounts_kobo.min_partner_wallet_deposit', 500000),
                    ];
                }

                $newTotalKobo = max(0, $totalKobo - $chargeKobo);
                $newAvailKobo = $availKobo - $chargeKobo;
                $wallet->forceFill([
                    'balance' => Money::koboToDecimalString($newTotalKobo),
                    'available_balance' => Money::koboToDecimalString($newAvailKobo),
                ])->save();

                $txRef = 'APP_' . strtoupper(Str::random(16));
                Transaction::create([
                    'wallet_id' => $wallet->id,
                    'user_id' => $user->id,
                    'amount' => Money::koboToDecimalString($chargeKobo),
                    'balance_before' => Money::koboToDecimalString($availKobo),
                    'balance_after' => Money::koboToDecimalString($newAvailKobo),
                    'type' => 'debit',
                    'status' => 'completed',
                    'category' => 'job_payment',
                    'description' => "Professional job application fee (Job #{$freshJob->id})",
                    'reference' => $txRef,
                ]);
            }

            $application = JobApplication::create([
                'job_id' => $freshJob->id,
                'driver_id' => $driver->id,
                'proposed_amount' => $payload['proposed_amount'] ?? $freshJob->amount,
                'cover_letter' => $payload['cover_letter'] ?? null,
                'status' => 'pending',
                'applied_at' => now(),
            ]);

            if ($beforeCommitHook) {
                $beforeCommitHook($application, $wallet);
            }

            if ($quoteId) {
                DB::table('commercial_quotes')->where('quote_id', $quoteId)->update(['consumed_at' => now()]);
            }

            $result = [
                'success' => true,
                'status' => 201,
                'application_id' => $application->id,
                'charged_kobo' => $chargeKobo,
                'transaction_reference' => $txRef,
                'wallet_balance_kobo' => Money::toKobo($wallet->available_balance ?? $wallet->balance ?? 0),
            ];

            if ($idempotencyKey) {
                DB::table('financial_idempotency_keys')->insert([
                    'idempotency_key' => $idempotencyKey,
                    'user_id' => $user->id,
                    'action_type' => 'open_job_application',
                    'opportunity_id' => (string) $freshJob->id,
                    'request_fingerprint' => $fingerprint,
                    'status' => 'completed',
                    'transaction_reference' => $txRef,
                    'response_payload' => json_encode($result),
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);
            }

            return $result;
        });
    }

    /**
     * Atomic payout reservation: reserves funds in pending_reconciliation so uncertain
     * provider timeouts can never trigger unsafe duplicate withdrawals.
     */
    public function executePayoutReservation(
        User $user,
        int $amountKobo,
        string $idempotencyKey,
        ?int $payoutDestinationId = null
    ): array
    {
        if ($amountKobo <= 0) {
            return ['success' => false, 'status' => 422, 'error_code' => 'INVALID_AMOUNT'];
        }
        if (!$payoutDestinationId) {
            $payoutDestinationId = PayoutDestination::where('user_id', $user->id)
                ->where('verification_status', 'verified')
                ->where('is_authorized', true)
                ->whereNotNull('verified_at')
                ->value('id');
        }

        $fingerprint = hash('sha256', json_encode([
            'user_id' => $user->id,
            'amount_kobo' => $amountKobo,
            'payout_destination_id' => $payoutDestinationId,
        ]));
        $existing = DB::table('financial_idempotency_keys')->where('idempotency_key', $idempotencyKey)->first();
        if ($existing) {
            if ($existing->request_fingerprint !== $fingerprint || (int) $existing->user_id !== (int) $user->id) {
                return ['success' => false, 'status' => 409, 'error_code' => 'IDEMPOTENCY_CONFLICT'];
            }
            $decoded = json_decode((string) $existing->response_payload, true);
            if (!is_array($decoded) || !array_key_exists('success', $decoded)) {
                return ['success' => false, 'status' => 500, 'error_code' => 'IDEMPOTENCY_CORRUPT_STATE', 'message' => 'Stored idempotency state is malformed; manual reconciliation required.'];
            }
            $decoded['idempotent_replay'] = true;
            return $decoded;
        }

        try {
        return DB::transaction(function () use ($user, $amountKobo, $idempotencyKey, $fingerprint, $payoutDestinationId) {
            $wallet = Wallet::where('user_id', $user->id)->lockForUpdate()->first();
            if (!$wallet) {
                return ['success' => false, 'status' => 404, 'error_code' => 'WALLET_NOT_FOUND'];
            }
            $existingInTx = DB::table('financial_idempotency_keys')
                ->where('idempotency_key', $idempotencyKey)
                ->lockForUpdate()
                ->first();
            if ($existingInTx) {
                if ($existingInTx->request_fingerprint !== $fingerprint
                    || (int) $existingInTx->user_id !== (int) $user->id) {
                    return ['success' => false, 'status' => 409, 'error_code' => 'IDEMPOTENCY_CONFLICT'];
                }
                $decoded = json_decode((string) $existingInTx->response_payload, true);
                if (!is_array($decoded) || !array_key_exists('success', $decoded)) {
                    return ['success' => false, 'status' => 500, 'error_code' => 'IDEMPOTENCY_CORRUPT_STATE'];
                }
                $decoded['idempotent_replay'] = true;
                return $decoded;
            }
            if (!$payoutDestinationId) {
                return ['success' => false, 'status' => 422, 'error_code' => 'PAYOUT_DESTINATION_REQUIRED'];
            }
            $destination = PayoutDestination::where('id', $payoutDestinationId)
                ->where('user_id', $user->id)
                ->lockForUpdate()
                ->first();
            if (!$destination || !$destination->isVerifiedForPayout()) {
                return ['success' => false, 'status' => 422, 'error_code' => 'PAYOUT_DESTINATION_NOT_VERIFIED'];
            }
            if ($wallet->currency !== 'NGN'
                || $wallet->is_frozen
                || ($wallet->status !== null && $wallet->status !== 'active')) {
                return ['success' => false, 'status' => 422, 'error_code' => 'WITHDRAWAL_NOT_AUTHORIZED'];
            }
            $totalKobo = Money::toKobo($wallet->balance ?? 0);
            $availKobo = Money::toKobo($wallet->available_balance ?? $wallet->balance ?? 0);
            $reservedKobo = Money::toKobo($wallet->reserved_balance ?? 0);
            $restrictedKobo = Money::toKobo($wallet->restricted_balance ?? 0);
            if ($totalKobo < $amountKobo || $availKobo < $amountKobo) {
                return ['success' => false, 'status' => 422, 'error_code' => 'INSUFFICIENT_FUNDS', 'available_kobo' => $availKobo];
            }
            $withdrawableKobo = max(0, $availKobo - $restrictedKobo);
            if ($withdrawableKobo < $amountKobo) {
                return ['success' => false, 'status' => 422, 'error_code' => 'INSUFFICIENT_WITHDRAWABLE_FUNDS', 'withdrawable_kobo' => $withdrawableKobo];
            }

            $newTotalKobo = $totalKobo - $amountKobo;
            $newAvailKobo = $availKobo - $amountKobo;
            $wallet->forceFill([
                'balance' => Money::koboToDecimalString($newTotalKobo),
                'available_balance' => Money::koboToDecimalString($newAvailKobo),
                'reserved_balance' => Money::koboToDecimalString($reservedKobo + $amountKobo),
            ])->save();

            $txRef = 'PAYOUT_' . strtoupper(Str::random(16));
            Transaction::create([
                'wallet_id' => $wallet->id,
                'user_id' => $user->id,
                'amount' => Money::koboToDecimalString($amountKobo),
                'balance_before' => Money::koboToDecimalString($availKobo),
                'balance_after' => Money::koboToDecimalString($newAvailKobo),
                'type' => 'debit',
                'status' => 'pending',
                'category' => 'withdrawal',
                'description' => 'Payout reservation pending provider settlement',
                'reference' => $txRef,
                'metadata' => [
                    'provider_reference' => $txRef,
                    'currency' => 'NGN',
                    'payout_state' => 'pending_reconciliation',
                ],
            ]);

            if ($user->driver) {
                DriverPayout::create([
                    'driver_id' => $user->driver->id,
                    'user_id' => $user->id,
                    'payout_destination_id' => $destination->id,
                    'amount' => Money::koboToDecimalString($amountKobo),
                    'bank_code' => $destination->bank_code,
                    'bank_name' => $destination->bank_name,
                    'account_number' => $destination->account_number_last4,
                    'account_name' => $destination->account_name_verified,
                    'transfer_reference' => $txRef,
                    'provider_reference' => $txRef,
                    'status' => 'pending',
                    'gateway' => 'paystack',
                    'submission_status' => 'reserved',
                    'submitted_at' => null,
                    'metadata' => ['payout_state' => 'pending_reconciliation'],
                ]);
            }

            $result = [
                'success' => true,
                'status' => 202,
                'payout_status' => 'pending_reconciliation',
                'transaction_reference' => $txRef,
                'wallet_balance_kobo' => $newAvailKobo,
                'wallet_total_kobo' => $newTotalKobo,
            ];

            DB::table('financial_idempotency_keys')->insert([
                'idempotency_key' => $idempotencyKey,
                'user_id' => $user->id,
                'action_type' => 'payout_reservation',
                'opportunity_id' => null,
                'request_fingerprint' => $fingerprint,
                'status' => 'pending_reconciliation',
                'transaction_reference' => $txRef,
                'response_payload' => json_encode($result),
                'created_at' => now(),
                'updated_at' => now(),
            ]);

            return $result;
        });
        } catch (QueryException $e) {
            $existing = DB::table('financial_idempotency_keys')
                ->where('idempotency_key', $idempotencyKey)
                ->first();
            if ($existing) {
                if ($existing->request_fingerprint !== $fingerprint
                    || (int) $existing->user_id !== (int) $user->id) {
                    return ['success' => false, 'status' => 409, 'error_code' => 'IDEMPOTENCY_CONFLICT'];
                }
                $decoded = json_decode((string) $existing->response_payload, true);
                if (!is_array($decoded) || !array_key_exists('success', $decoded)) {
                    return ['success' => false, 'status' => 500, 'error_code' => 'IDEMPOTENCY_CORRUPT_STATE'];
                }
                $decoded['idempotent_replay'] = true;
                return $decoded;
            }
            throw $e;
        }
    }

    /**
     * Submit an already-reserved payout exactly once after reservation commit.
     */
    public function submitReservedPayout(string $transactionReference): array
    {
        $claim = DB::transaction(function () use ($transactionReference) {
            $payout = DriverPayout::where('transfer_reference', $transactionReference)->lockForUpdate()->first();
            if (!$payout) {
                return ['success' => false, 'status' => 404, 'error_code' => 'PAYOUT_NOT_FOUND'];
            }
            if ($payout->submission_status !== 'reserved') {
                return [
                    'success' => true,
                    'status' => 200,
                    'idempotent_replay' => true,
                    'payout_status' => $payout->submission_status,
                    'provider_transfer_id' => $payout->provider_transfer_id,
                ];
            }
            $destination = PayoutDestination::where('id', $payout->payout_destination_id)->lockForUpdate()->first();
            if (!$destination || !$destination->isVerifiedForPayout() || !$destination->recipient_code) {
                $payout->forceFill([
                    'submission_status' => 'reconciliation_required',
                    'metadata' => array_merge($payout->metadata ?? [], ['destination_not_submit_ready' => true]),
                ])->save();
                return ['success' => false, 'status' => 422, 'error_code' => 'PAYOUT_DESTINATION_NOT_SUBMIT_READY'];
            }
            $payout->forceFill([
                'submission_status' => 'submission_pending',
                'submission_claimed_at' => now(),
                'metadata' => array_merge($payout->metadata ?? [], ['submission_claimed_at' => now()->toIso8601String()]),
            ])->save();
            return [
                'success' => true,
                'payout_id' => $payout->id,
                'destination_id' => $destination->id,
                'recipient_code' => $destination->recipient_code,
                'amount_kobo' => Money::toKobo($payout->amount),
                'transfer_reference' => $payout->transfer_reference,
            ];
        });
        if (!($claim['success'] ?? false) || isset($claim['idempotent_replay'])) {
            return $claim;
        }

        $payout = DriverPayout::find($claim['payout_id']);
        if (!$payout) {
            return ['success' => false, 'status' => 404, 'error_code' => 'PAYOUT_NOT_FOUND'];
        }

        $transfer = app(PaystackTransferService::class)->initiateTransfer(
            $claim['amount_kobo'] / 100,
            $claim['recipient_code'],
            $claim['transfer_reference'],
            'OgaDriver Earnings Withdrawal'
        );

        if ($transfer['success'] ?? false) {
            $payout->forceFill([
                'status' => 'processing',
                'submission_status' => 'submitted',
                'submitted_at' => now(),
                'submission_attempted_at' => now(),
                'provider_acknowledged_at' => now(),
                'provider_reference' => $payout->transfer_reference,
                'provider_transfer_id' => $transfer['transfer_code'] ?? null,
                'metadata' => array_merge($payout->metadata ?? [], [
                    'provider_status' => $transfer['status'] ?? 'processing',
                ]),
            ])->save();
            return [
                'success' => true,
                'status' => 202,
                'payout_status' => 'submitted',
                'provider_reference' => $payout->provider_reference,
                'provider_transfer_id' => $payout->provider_transfer_id,
            ];
        }

        $uncertain = (bool) ($transfer['uncertain'] ?? false);
        $payout->forceFill([
            'submission_status' => $uncertain ? 'reconciliation_required' : 'confirmed_failed',
            'status' => $uncertain ? 'pending' : 'failed',
            'submitted_at' => now(),
            'submission_attempted_at' => now(),
            'failure_reason' => $uncertain ? null : ($transfer['message'] ?? 'Provider rejected transfer submission'),
            'metadata' => array_merge($payout->metadata ?? [], [
                'provider_uncertain' => $uncertain,
                'provider_message' => $transfer['message'] ?? null,
            ]),
        ])->save();
        if (!$uncertain) {
            $reversal = $this->reconcilePayout(
                $payout->transfer_reference,
                'failed',
                $payout->transfer_reference,
                Money::toKobo($payout->amount),
                'NGN',
                $transfer['transfer_code'] ?? null
            );
            if (!($reversal['success'] ?? false)) {
                $payout->forceFill([
                    'submission_status' => 'reconciliation_required',
                    'status' => 'pending',
                ])->save();
            }
        }

        return [
            'success' => $uncertain,
            'status' => $uncertain ? 202 : 422,
            'payout_status' => $uncertain ? 'reconciliation_required' : 'confirmed_failed',
            'provider_reference' => $payout->provider_reference,
            'error_code' => $uncertain ? null : 'PROVIDER_SUBMISSION_FAILED',
        ];
    }

    /**
     * Atomic, idempotent compensating refund entry (never deletes original financial record).
     */
    public function executeAuthorizedRefund(
        User $actor,
        string $originalReference,
        int $amountKobo,
        string $idempotencyKey,
        array $refundEvent
    ): array {
        $eventType = (string) ($refundEvent['event_type'] ?? '');
        $eventReference = trim((string) ($refundEvent['event_reference'] ?? ''));
        $policy = (string) ($refundEvent['policy'] ?? '');
        $allowed = [
            'dispute_resolved',
            'booking_cancellation',
            'documented_contract_refund',
            'payment_correction',
            'approved_administrative_refund',
        ];
        if (!$actor->is_active
            || !in_array($eventType, $allowed, true)
            || $eventReference === ''
            || $policy !== 'approved') {
            return [
                'success' => false,
                'status' => 403,
                'error_code' => 'REFUND_NOT_AUTHORIZED',
                'message' => 'A documented approved refundable business event is required.',
            ];
        }
        $original = Transaction::where('reference', $originalReference)->first();
        if (!$original) {
            return ['success' => false, 'status' => 404, 'error_code' => 'ORIGINAL_TRANSACTION_NOT_FOUND'];
        }
        $wallet = Wallet::find($original->wallet_id);
        $owner = $wallet ? User::find($wallet->user_id) : null;
        if (!$owner) {
            return ['success' => false, 'status' => 404, 'error_code' => 'ORIGINAL_TRANSACTION_OWNER_NOT_FOUND'];
        }
        if (!$actor->isAdmin() && (int) $actor->id !== (int) $owner->id) {
            return ['success' => false, 'status' => 403, 'error_code' => 'REFUND_ACTOR_NOT_AUTHORIZED'];
        }
        $maxKobo = Money::toKobo($original->amount);
        $authorization = DB::transaction(function () use ($original, $owner, $actor, $eventType, $eventReference, $policy, $maxKobo) {
            $lockedOriginal = Transaction::where('id', $original->id)->lockForUpdate()->first();
            if (!$lockedOriginal) {
                return null;
            }
            $existing = DB::table('refund_authorizations')
                ->where('original_transaction_id', $original->id)
                ->where('event_reference', $eventReference)
                ->lockForUpdate()
                ->first();
            if ($existing) {
                if ($existing->status !== 'approved' || $existing->revoked_at !== null) {
                    return null;
                }
                return (object) $existing;
            }
            $id = DB::table('refund_authorizations')->insertGetId([
                'original_transaction_id' => $original->id,
                'actor_id' => $actor->id,
                'beneficiary_wallet_id' => $owner->wallet ? $owner->wallet->id : $original->wallet_id,
                'event_type' => $eventType,
                'event_reference' => $eventReference,
                'policy' => $policy,
                'approved_amount_kobo' => $maxKobo,
                'refunded_amount_kobo' => 0,
                'status' => 'approved',
                'created_at' => now(),
                'updated_at' => now(),
            ]);
            return (object) DB::table('refund_authorizations')->where('id', $id)->first();
        });
        if (!$authorization) {
            return ['success' => false, 'status' => 409, 'error_code' => 'REFUND_EVENT_ALREADY_USED'];
        }
        if ((int) $authorization->refunded_amount_kobo + $amountKobo > (int) $authorization->approved_amount_kobo) {
            return ['success' => false, 'status' => 422, 'error_code' => 'CUMULATIVE_REFUND_EXCEEDS_ORIGINAL'];
        }
        $refundEvent['authorization_id'] = $authorization->id;
        $result = $this->executeRefund($owner, $originalReference, $amountKobo, $idempotencyKey, $refundEvent);
        if (($result['success'] ?? false) && !($result['idempotent_replay'] ?? false)) {
            DB::transaction(function () use ($authorization, $amountKobo) {
                $row = DB::table('refund_authorizations')->where('id', $authorization->id)->lockForUpdate()->first();
                $newAmount = (int) $row->refunded_amount_kobo + $amountKobo;
                $status = $newAmount >= (int) $row->approved_amount_kobo ? 'exhausted' : 'approved';
                DB::table('refund_authorizations')->where('id', $authorization->id)->update([
                    'refunded_amount_kobo' => $newAmount,
                    'status' => $status,
                    'updated_at' => now(),
                ]);
            });
        }
        return $result;
    }

    public function executeRefund(
        User $user,
        string $originalReference,
        int $amountKobo,
        string $idempotencyKey,
        ?array $refundEvent = null
    ): array
    {
        if ($amountKobo <= 0) {
            return ['success' => false, 'status' => 422, 'error_code' => 'INVALID_AMOUNT'];
        }
        $authorizationId = (int) ($refundEvent['authorization_id'] ?? 0);
        if (!$refundEvent || $authorizationId <= 0) {
            return [
                'success' => false,
                'status' => 403,
                'error_code' => 'REFUND_AUTHORIZATION_REQUIRED',
                'message' => 'A persisted approved refund authorization is required.',
            ];
        }
        $authorization = DB::table('refund_authorizations')->where('id', $authorizationId)->lockForUpdate()->first();
        if (!$authorization
            || $authorization->status !== 'approved'
            || $authorization->revoked_at !== null) {
            return [
                'success' => false,
                'status' => 403,
                'error_code' => 'REFUND_AUTHORIZATION_INVALID',
                'message' => 'The refund authorization is missing, revoked or exhausted.',
            ];
        }

        $fingerprint = hash('sha256', json_encode([
            'user_id' => $user->id,
            'orig' => $originalReference,
            'amount_kobo' => $amountKobo,
            'refund_event' => $refundEvent,
        ]));
        $existing = DB::table('financial_idempotency_keys')->where('idempotency_key', $idempotencyKey)->first();
        if ($existing) {
            if ($existing->request_fingerprint !== $fingerprint) {
                return ['success' => false, 'status' => 409, 'error_code' => 'IDEMPOTENCY_CONFLICT'];
            }
            $decoded = json_decode((string) $existing->response_payload, true);
            if (!is_array($decoded) || !array_key_exists('success', $decoded)) {
                return ['success' => false, 'status' => 500, 'error_code' => 'IDEMPOTENCY_CORRUPT_STATE', 'message' => 'Stored refund idempotency state is malformed; manual reconciliation required.'];
            }
            $decoded['idempotent_replay'] = true;
            return $decoded;
        }

        return DB::transaction(function () use ($user, $originalReference, $amountKobo, $idempotencyKey, $fingerprint, $refundEvent, $authorizationId) {
            $wallet = Wallet::where('user_id', $user->id)->lockForUpdate()->firstOrFail();
            $orig = Transaction::where('reference', $originalReference)->where('wallet_id', $wallet->id)->lockForUpdate()->first();
            if (!$orig) {
                return ['success' => false, 'status' => 404, 'error_code' => 'ORIGINAL_TRANSACTION_NOT_FOUND'];
            }
            if ((int) $authorizationId > 0) {
                $authorization = DB::table('refund_authorizations')->where('id', $authorizationId)->lockForUpdate()->first();
                if (!$authorization || (int) $authorization->original_transaction_id !== (int) $orig->id) {
                    return ['success' => false, 'status' => 409, 'error_code' => 'REFUND_AUTHORIZATION_MISMATCH'];
                }
                if ((int) $authorization->beneficiary_wallet_id !== (int) $wallet->id) {
                    return ['success' => false, 'status' => 403, 'error_code' => 'REFUND_BENEFICIARY_MISMATCH'];
                }
            }
            if ($orig->type !== 'debit') {
                return ['success' => false, 'status' => 422, 'error_code' => 'REFUND_INVALID_TRANSACTION_TYPE'];
            }
            if ($orig->status !== 'completed') {
                return ['success' => false, 'status' => 422, 'error_code' => 'REFUND_UNCERTAIN_OR_UNSETTLED_TRANSACTION'];
            }
            if (in_array($orig->category, ['deposit', 'withdrawal', 'payout'], true)) {
                return ['success' => false, 'status' => 422, 'error_code' => 'REFUND_NOT_AUTHORIZED_FOR_TRANSACTION_CATEGORY'];
            }
            $maxKobo = Money::toKobo($orig->amount);
            $priorRefunds = Transaction::where('wallet_id', $wallet->id)
                ->where('category', 'refund')
                ->where(function ($query) use ($orig, $originalReference) {
                    $query->where('original_transaction_id', $orig->id)
                        ->orWhere('metadata', 'like', '%"' . $originalReference . '"%')
                        ->orWhere('description', 'like', "%{$originalReference}%");
                })
                ->get();
            $alreadyRefundedKobo = 0;
            foreach ($priorRefunds as $pr) {
                $alreadyRefundedKobo += Money::toKobo($pr->amount);
            }
            if (($alreadyRefundedKobo + $amountKobo) > $maxKobo) {
                return ['success' => false, 'status' => 422, 'error_code' => 'CUMULATIVE_REFUND_EXCEEDS_ORIGINAL'];
            }

            $totalBeforeKobo = Money::toKobo($wallet->balance ?? 0);
            $availBeforeKobo = Money::toKobo($wallet->available_balance ?? $wallet->balance ?? 0);
            $newTotalKobo = $totalBeforeKobo + $amountKobo;
            $newAvailKobo = $availBeforeKobo + $amountKobo;
            $wallet->forceFill([
                'balance' => Money::koboToDecimalString($newTotalKobo),
                'available_balance' => Money::koboToDecimalString($newAvailKobo),
            ])->save();

            $ref = 'REFUND_' . strtoupper(Str::random(16));
            Transaction::create([
                'wallet_id' => $wallet->id,
                'user_id' => $user->id,
                'original_transaction_id' => $orig->id,
                'refund_authorization_id' => $refundEvent['authorization_id'] ?? null,
                'amount' => Money::koboToDecimalString($amountKobo),
                'balance_before' => Money::koboToDecimalString($availBeforeKobo),
                'balance_after' => Money::koboToDecimalString($newAvailKobo),
                'type' => 'credit',
                'status' => 'completed',
                'category' => 'refund',
                'description' => "Compensating refund for {$originalReference}",
                'reference' => $ref,
                'metadata' => $refundEvent,
            ]);

            if ($orig->category === 'subscription' && ($alreadyRefundedKobo + $amountKobo) >= $maxKobo) {
                Subscription::where('user_id', $user->id)
                    ->where(function ($q) use ($orig, $originalReference) {
                        $q->where('transaction_id', $orig->id)
                          ->orWhere('payment_reference', $originalReference);
                    })
                    ->update([
                        'status' => 'refunded',
                        'payment_status' => 'refunded',
                        'refunded_at' => now(),
                    ]);
            }

            $result = [
                'success' => true,
                'status' => 200,
                'refund_reference' => $ref,
                'wallet_balance_kobo' => $newAvailKobo,
                'wallet_total_kobo' => $newTotalKobo,
            ];

            DB::table('financial_idempotency_keys')->insert([
                'idempotency_key' => $idempotencyKey,
                'user_id' => $user->id,
                'action_type' => 'refund',
                'opportunity_id' => $originalReference,
                'request_fingerprint' => $fingerprint,
                'status' => 'completed',
                'transaction_reference' => $ref,
                'response_payload' => json_encode($result),
                'created_at' => now(),
                'updated_at' => now(),
            ]);

            return $result;
        });
    }

    /**
     * F01 / F02 Shared authoritative in-transaction quote lock & validation.
     * Used by executeJobApplication, executeDirectContractAcceptance, and executeRideSubscriptionPurchase.
     */
    protected function lockAndValidateQuote(
        string $quoteId,
        User $user,
        string|array $allowedActivities,
        string $opportunityId,
        int $expectedChargeKobo,
        bool $expectedFeeEnabled,
        ?string $expectedServiceCategory = null,
        ?int $expectedNominalFeeKobo = null,
        bool $allowPreActiveQuoteOnNowActiveDaily = false
    ): array {
        $qRow = DB::table('commercial_quotes')->where('quote_id', $quoteId)->lockForUpdate()->first();
        if (!$qRow) {
            return ['valid' => false, 'status' => 422, 'error_code' => 'QUOTE_NOT_FOUND', 'message' => 'Commercial quote not found.'];
        }
        if ((int) $qRow->user_id !== (int) $user->id) {
            return ['valid' => false, 'status' => 403, 'error_code' => 'QUOTE_ACCOUNT_MISMATCH', 'message' => 'Quote does not belong to this account.'];
        }
        if (!in_array($qRow->activity, (array) $allowedActivities, true)) {
            return ['valid' => false, 'status' => 422, 'error_code' => 'QUOTE_ACTION_MISMATCH', 'message' => 'Quote activity mismatch.'];
        }
        if ($expectedServiceCategory !== null) {
            if ($qRow->plan_id === null || (string) $qRow->plan_id !== $opportunityId || (string) ($qRow->opportunity_id ?? '') !== $opportunityId) {
                return ['valid' => false, 'status' => 422, 'error_code' => 'QUOTE_PLAN_MISMATCH', 'message' => 'Quote plan binding mismatch.'];
            }
            if (($qRow->service_category ?? null) !== $expectedServiceCategory) {
                return ['valid' => false, 'status' => 422, 'error_code' => 'QUOTE_SERVICE_MISMATCH', 'message' => 'Quote service category mismatch.'];
            }
        } elseif ($qRow->opportunity_id === null || (string) $qRow->opportunity_id !== $opportunityId) {
            return ['valid' => false, 'status' => 422, 'error_code' => 'QUOTE_OPPORTUNITY_MISMATCH', 'message' => 'Quote opportunity binding mismatch.'];
        }
        if ($qRow->currency !== 'NGN') {
            return ['valid' => false, 'status' => 422, 'error_code' => 'QUOTE_INVALID_CURRENCY', 'message' => 'Unsupported quote currency.'];
        }
        if (!(bool) $qRow->eligible) {
            return ['valid' => false, 'status' => 403, 'error_code' => 'QUOTE_INELIGIBLE', 'message' => 'Quote was not eligible for execution.'];
        }
        if ($qRow->consumed_at !== null) {
            return ['valid' => false, 'status' => 409, 'error_code' => 'QUOTE_ALREADY_CONSUMED', 'message' => 'Quote already consumed.'];
        }
        if (now()->gt($qRow->expires_at)) {
            return ['valid' => false, 'status' => 422, 'error_code' => 'QUOTE_EXPIRED', 'message' => 'Quote has expired.'];
        }
        if ($qRow->policy_version !== self::POLICY_VERSION) {
            return ['valid' => false, 'status' => 409, 'error_code' => 'QUOTE_POLICY_MISMATCH', 'message' => 'Commercial policy changed; please refresh quote.'];
        }
        if ($expectedNominalFeeKobo !== null && (int) $qRow->nominal_fee_kobo !== $expectedNominalFeeKobo) {
            return ['valid' => false, 'status' => 409, 'error_code' => 'QUOTE_PRICE_CHANGED', 'message' => 'Subscription plan price changed; renewed confirmation required.'];
        }

        $chargeMatches = ((int) $qRow->effective_charge_kobo === $expectedChargeKobo && (bool) $qRow->fee_enabled === $expectedFeeEnabled)
            || ($allowPreActiveQuoteOnNowActiveDaily && $expectedNominalFeeKobo !== null && (int) $qRow->effective_charge_kobo === $expectedNominalFeeKobo && (bool) $qRow->fee_enabled === $expectedFeeEnabled);

        if (!$chargeMatches) {
            return ['valid' => false, 'status' => 409, 'error_code' => 'QUOTE_CHARGE_CHANGED', 'message' => 'Effective charge changed; renewed confirmation required.'];
        }

        return ['valid' => true, 'row' => $qRow];
    }

    /**
     * Checkpoint B1 / Ticket F01: Atomic, idempotent, feature-gated direct professional contract acceptance.
     */
    public function executeDirectContractAcceptance(
        User $user,
        Booking $booking,
        ?string $idempotencyKey = null,
        ?string $quoteId = null,
        ?callable $beforeCommitHook = null
    ): array {
        $feeEnabled = (bool) config('commercial.gates.direct_contract_fee_enabled', false);
        $chargeKobo = $feeEnabled ? (int) config('commercial.amounts_kobo.direct_contract_acceptance_fee', 100000) : 0;

        if ($chargeKobo > 0 && !$idempotencyKey) {
            return ['success' => false, 'status' => 422, 'error_code' => 'IDEMPOTENCY_KEY_REQUIRED', 'message' => 'An idempotency key is required for chargeable contract acceptance.'];
        }
        if ($chargeKobo > 0 && !$quoteId) {
            return ['success' => false, 'status' => 422, 'error_code' => 'QUOTE_REQUIRED', 'message' => 'A valid confirmed commercial quote is required.'];
        }

        $fingerprint = hash('sha256', json_encode([
            'user_id' => $user->id,
            'booking_id' => $booking->id,
            'agreed_rate' => (string) ($booking->agreed_rate ?? ''),
            'quote_id' => $quoteId,
        ]));

        if ($idempotencyKey) {
            $existing = DB::table('financial_idempotency_keys')->where('idempotency_key', $idempotencyKey)->first();
            if ($existing) {
                if ($existing->request_fingerprint !== $fingerprint || (int) $existing->user_id !== (int) $user->id) {
                    return ['success' => false, 'status' => 409, 'error_code' => 'IDEMPOTENCY_CONFLICT', 'message' => 'Idempotency key reused with conflicting payload.'];
                }
                $decoded = json_decode((string) $existing->response_payload, true);
                if (!is_array($decoded) || !array_key_exists('success', $decoded)) {
                    return ['success' => false, 'status' => 500, 'error_code' => 'IDEMPOTENCY_CORRUPT_STATE', 'message' => 'Stored idempotency state is malformed.'];
                }
                $decoded['idempotent_replay'] = true;
                return $decoded;
            }
        }

        return DB::transaction(function () use ($user, $booking, $idempotencyKey, $quoteId, $fingerprint, $chargeKobo, $feeEnabled, $beforeCommitHook) {
            $driver = $user->driver;
            if (!$driver || !$user->is_active) {
                return ['success' => false, 'status' => 403, 'error_code' => 'DRIVER_PROFILE_REQUIRED', 'message' => 'Active driver profile required.'];
            }

            // 1. Acquire shared driver-level serialization lock BEFORE evaluating mutable qualification/schedule conflicts (F01-C)
            \App\Models\Driver::where('id', $driver->id)->lockForUpdate()->first();

            $eval = $this->eligibilityService->evaluate($user->fresh());
            if (!($eval['capabilities']['can_accept_direct_contract'] ?? false)) {
                return ['success' => false, 'status' => 403, 'error_code' => 'CONTRACT_ELIGIBILITY_REQUIRED', 'message' => 'Professional Hire qualification is required.', 'blocking_reasons' => $eval['blocking_reasons'] ?? []];
            }

            // 2. Lock and validate offer with positive allowlist & mandatory recipient ownership
            $freshBooking = Booking::where('id', $booking->id)->lockForUpdate()->first();
            if (!$freshBooking) {
                return ['success' => false, 'status' => 404, 'error_code' => 'CONTRACT_NOT_FOUND', 'message' => 'Contract offer not found.'];
            }
            if (!in_array((string) ($freshBooking->booking_mode ?? ''), self::DIRECT_CONTRACT_BOOKING_MODES, true)) {
                return ['success' => false, 'status' => 422, 'error_code' => 'NOT_A_DIRECT_CONTRACT', 'message' => 'Booking mode is not an approved professional direct contract.'];
            }
            if (!$freshBooking->driver_id) {
                return ['success' => false, 'status' => 403, 'error_code' => 'OFFER_RECIPIENT_REQUIRED', 'message' => 'Private direct contract offers must specify an authorized driver recipient.'];
            }
            if ((int) $freshBooking->driver_id !== (int) $driver->id) {
                return ['success' => false, 'status' => 403, 'error_code' => 'OFFER_RECIPIENT_MISMATCH', 'message' => 'This direct contract offer is intended for another driver.'];
            }
            if ($freshBooking->status !== 'pending') {
                return ['success' => false, 'status' => 409, 'error_code' => 'CONTRACT_NOT_PENDING', 'message' => 'This contract offer is no longer available.'];
            }

            // 3. Lock and validate commercial quote inside transaction
            if ($quoteId) {
                $qCheck = $this->lockAndValidateQuote($quoteId, $user, 'direct_contract_acceptance', (string) $freshBooking->id, $chargeKobo, $feeEnabled);
                if (!$qCheck['valid']) {
                    return ['success' => false, 'status' => $qCheck['status'], 'error_code' => $qCheck['error_code'], 'message' => $qCheck['message']];
                }
            }

            // 4. Schedule conflict check inside transaction
            $startRaw = $freshBooking->pickup_time ?? $freshBooking->start_date;
            $start = $startRaw instanceof \Carbon\CarbonInterface ? $startRaw : ($startRaw ? \Carbon\Carbon::parse($startRaw) : null);
            $endRaw = $freshBooking->end_date;
            $end = $endRaw instanceof \Carbon\CarbonInterface ? $endRaw : ($endRaw ? \Carbon\Carbon::parse($endRaw) : null);
            if ($start && $end && $end->lte($start)) {
                $end = null;
            }
            if ($this->eligibilityService->hasActiveAssignment($driver->id, $start, $end)) {
                return ['success' => false, 'status' => 409, 'error_code' => 'SCHEDULE_CONFLICT', 'message' => 'You already have an overlapping assignment during this window.'];
            }

            // 5. Lock wallet and validate currency, status, and eligible funds
            $wallet = Wallet::where('user_id', $user->id)->lockForUpdate()->first();
            $walletInactive = !$wallet
                || $wallet->currency !== 'NGN'
                || ($wallet->status !== null && $wallet->status !== 'active')
                || (isset($wallet->is_active) && !$wallet->is_active);
            if ($walletInactive) {
                return ['success' => false, 'status' => 422, 'error_code' => 'INVALID_WALLET', 'message' => 'An active NGN wallet is required.'];
            }

            $txRef = null;
            if ($chargeKobo > 0) {
                $totalKobo = Money::toKobo($wallet->balance ?? 0);
                $availKobo = Money::toKobo($wallet->available_balance ?? $wallet->balance ?? 0);
                if ($availKobo < $chargeKobo) {
                    return ['success' => false, 'status' => 402, 'error_code' => 'INSUFFICIENT_WALLET_BALANCE', 'message' => 'Insufficient wallet balance.', 'required_kobo' => $chargeKobo, 'available_kobo' => $availKobo];
                }
                if ($totalKobo < $chargeKobo) {
                    return ['success' => false, 'status' => 422, 'error_code' => 'ACCOUNTING_INVARIANT_VIOLATION', 'message' => 'Wallet total balance invariant violation.'];
                }

                $newTotalKobo = $totalKobo - $chargeKobo;
                $newAvailKobo = $availKobo - $chargeKobo;
                $wallet->forceFill([
                    'balance' => Money::koboToDecimalString($newTotalKobo),
                    'available_balance' => Money::koboToDecimalString($newAvailKobo),
                ])->save();

                $txRef = 'CTR_' . strtoupper(Str::random(16));
                Transaction::create([
                    'wallet_id' => $wallet->id,
                    'user_id' => $user->id,
                    'amount' => Money::koboToDecimalString($chargeKobo),
                    'balance_before' => Money::koboToDecimalString($availKobo),
                    'balance_after' => Money::koboToDecimalString($newAvailKobo),
                    'type' => 'debit',
                    'status' => 'completed',
                    'category' => 'job_payment',
                    'description' => "Direct professional contract acceptance fee (Booking #{$freshBooking->id})",
                    'reference' => $txRef,
                ]);
            }

            if ($beforeCommitHook) {
                $beforeCommitHook($freshBooking, $wallet);
            }

            $freshBooking->update(['status' => 'accepted', 'driver_id' => $driver->id, 'accepted_at' => now()]);
            if ($quoteId) {
                DB::table('commercial_quotes')->where('quote_id', $quoteId)->update(['consumed_at' => now()]);
            }

            $result = [
                'success' => true,
                'status' => 200,
                'booking_id' => $freshBooking->id,
                'charged_kobo' => $chargeKobo,
                'transaction_reference' => $txRef,
                'wallet_balance_kobo' => Money::toKobo($wallet->available_balance ?? $wallet->balance ?? 0),
                'wallet_total_kobo' => Money::toKobo($wallet->balance ?? 0),
            ];

            if ($idempotencyKey) {
                DB::table('financial_idempotency_keys')->insert([
                    'idempotency_key' => $idempotencyKey,
                    'user_id' => $user->id,
                    'action_type' => 'direct_contract_acceptance',
                    'opportunity_id' => (string) $freshBooking->id,
                    'request_fingerprint' => $fingerprint,
                    'status' => 'completed',
                    'transaction_reference' => $txRef,
                    'response_payload' => json_encode($result),
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);
            }

            return $result;
        });
    }

    /**
     * Checkpoint C3: Authoritative idempotent payout reconciliation (settled | failed).
     * Confirmed failure reverses reserved funds exactly once; confirmed success finalizes exactly once.
     */
    public function reconcilePayout(
        string $transactionReference,
        string $providerOutcome,
        ?string $expectedProviderReference = null,
        ?int $expectedAmountKobo = null,
        ?string $expectedCurrency = null,
        ?string $expectedProviderTransferId = null
    ): array
    {
        if (!in_array($providerOutcome, ['settled', 'failed'], true)) {
            return ['success' => false, 'status' => 422, 'error_code' => 'INVALID_PROVIDER_OUTCOME'];
        }

        return DB::transaction(function () use (
            $transactionReference,
            $providerOutcome,
            $expectedProviderReference,
            $expectedAmountKobo,
            $expectedCurrency,
            $expectedProviderTransferId
        ) {
            $tx = Transaction::where('reference', $transactionReference)->lockForUpdate()->first();
            if (!$tx) {
                return ['success' => false, 'status' => 404, 'error_code' => 'TRANSACTION_NOT_FOUND'];
            }
            if (!in_array($tx->category, ['withdrawal', 'payout'], true) || $tx->type !== 'debit') {
                return ['success' => false, 'status' => 422, 'error_code' => 'NOT_A_PAYOUT_TRANSACTION'];
            }
            if ($expectedProviderReference === null
                || $expectedAmountKobo === null
                || $expectedCurrency === null) {
                return [
                    'success' => false,
                    'status' => 422,
                    'error_code' => 'TRUSTED_SETTLEMENT_EVIDENCE_REQUIRED',
                    'message' => 'Payout reconciliation requires provider reference, amount and NGN currency evidence.',
                ];
            }
            $metadata = is_array($tx->metadata) ? $tx->metadata : [];
            $providerReference = (string) ($metadata['provider_reference'] ?? $transactionReference);
            if ($expectedProviderReference !== null && !hash_equals($providerReference, $expectedProviderReference)) {
                return ['success' => false, 'status' => 403, 'error_code' => 'PROVIDER_REFERENCE_MISMATCH'];
            }
            $amountKobo = Money::toKobo($tx->amount);
            if ($expectedAmountKobo !== null && $expectedAmountKobo !== $amountKobo) {
                return ['success' => false, 'status' => 422, 'error_code' => 'PAYOUT_AMOUNT_MISMATCH'];
            }
            if ($expectedCurrency !== null && strtoupper($expectedCurrency) !== 'NGN') {
                return ['success' => false, 'status' => 422, 'error_code' => 'PAYOUT_CURRENCY_MISMATCH'];
            }
            $payout = DriverPayout::where('transfer_reference', $transactionReference)->first();
            if (!$payout) {
                return ['success' => false, 'status' => 404, 'error_code' => 'PAYOUT_RECORD_NOT_FOUND'];
            }
            $walletOwner = Wallet::where('id', $tx->wallet_id)->first();
            if (!$walletOwner || (int) $payout->user_id !== (int) $walletOwner->user_id) {
                return ['success' => false, 'status' => 403, 'error_code' => 'PAYOUT_ACCOUNT_MISMATCH'];
            }
            if ($payout->provider_transfer_id
                && $expectedProviderTransferId === null) {
                return ['success' => false, 'status' => 422, 'error_code' => 'PROVIDER_TRANSFER_ID_REQUIRED'];
            }
            if ($expectedProviderTransferId !== null
                && !hash_equals((string) $payout->provider_transfer_id, $expectedProviderTransferId)) {
                return ['success' => false, 'status' => 403, 'error_code' => 'PROVIDER_TRANSFER_ID_MISMATCH'];
            }

            if ($tx->status !== 'pending') {
                $sameOutcome = ($tx->status === 'completed' && $providerOutcome === 'settled')
                    || ($tx->status === 'failed' && $providerOutcome === 'failed');
                if (!$sameOutcome) {
                    return [
                        'success' => false,
                        'status' => 409,
                        'error_code' => 'CONTRADICTORY_TERMINAL_OUTCOME',
                        'final_status' => $tx->status,
                    ];
                }
                return ['success' => true, 'status' => 200, 'idempotent_replay' => true, 'final_status' => $tx->status];
            }

            if ($providerOutcome === 'settled') {
                $tx->update(['status' => 'completed']);
                $wallet = Wallet::where('id', $tx->wallet_id)->lockForUpdate()->firstOrFail();
                $reservedKobo = Money::toKobo($wallet->reserved_balance ?? 0);
                $wallet->forceFill([
                    'reserved_balance' => Money::koboToDecimalString(max(0, $reservedKobo - $amountKobo)),
                ])->save();
                DriverPayout::where('transfer_reference', $transactionReference)->update([
                    'status' => 'successful',
                    'provider_reference' => $providerReference,
                    'settled_at' => now(),
                ]);
                return ['success' => true, 'status' => 200, 'final_status' => 'completed'];
            }

            // Confirmed provider failure -> reverse reserved funds exactly once
            $wallet = Wallet::where('id', $tx->wallet_id)->lockForUpdate()->firstOrFail();
            $totalBefore = Money::toKobo($wallet->balance ?? 0);
            $availBefore = Money::toKobo($wallet->available_balance ?? $wallet->balance ?? 0);
            $reservedBefore = Money::toKobo($wallet->reserved_balance ?? 0);

            $wallet->forceFill([
                'balance' => Money::koboToDecimalString($totalBefore + $amountKobo),
                'available_balance' => Money::koboToDecimalString($availBefore + $amountKobo),
                'reserved_balance' => Money::koboToDecimalString(max(0, $reservedBefore - $amountKobo)),
            ])->save();

            $tx->update(['status' => 'failed']);
            DriverPayout::where('transfer_reference', $transactionReference)->update([
                'status' => 'failed',
                'provider_reference' => $providerReference,
                'failure_reason' => 'Authoritatively confirmed provider failure',
                'settled_at' => now(),
            ]);

            $revRef = 'REV_' . strtoupper(Str::random(16));
            Transaction::create([
                'wallet_id' => $wallet->id,
                'user_id' => $wallet->user_id,
                'amount' => Money::koboToDecimalString($amountKobo),
                'balance_before' => Money::koboToDecimalString($availBefore),
                'balance_after' => Money::koboToDecimalString($availBefore + $amountKobo),
                'type' => 'credit',
                'status' => 'completed',
                'category' => 'refund',
                'description' => "Payout failure reversal for {$transactionReference}",
                'reference' => $revRef,
            ]);

            return [
                'success' => true,
                'status' => 200,
                'final_status' => 'failed',
                'reversal_reference' => $revRef,
                'wallet_balance_kobo' => $availBefore + $amountKobo,
            ];
        });
    }

    /**
     * Ticket F02 Section 11: Atomic, idempotent, lock-ordered wallet-funded Ride subscription purchase.
     */
    public function executeRideSubscriptionPurchase(
        User $user,
        mixed $rawPlanId,
        ?string $idempotencyKey = null,
        ?string $quoteId = null,
        array $clientContext = [],
        ?callable $beforeEntitlementCommitHook = null
    ): array {
        if (!$user->is_active || !$user->driver) {
            return [
                'success' => false,
                'status' => 403,
                'error_code' => 'DRIVER_PROFILE_REQUIRED',
                'message' => 'Active Partner driver profile is required to purchase a Ride subscription.',
            ];
        }

        $initialPlanInfo = $this->validateAuthoritativeRidePlan($rawPlanId);
        $resolvedPlanToken = $initialPlanInfo['valid']
            ? (string) $initialPlanInfo['plan_id']
            : ('RAW:' . trim((string) $rawPlanId));

        $fingerprint = hash('sha256', json_encode([
            'user_id' => (int) $user->id,
            'activity' => 'ride_subscription_purchase',
            'plan_id' => $resolvedPlanToken,
            'quote_id' => (string) ($quoteId ?? ''),
            'price_kobo' => $initialPlanInfo['valid'] ? (int) $initialPlanInfo['price_kobo'] : null,
            'client_price' => $clientContext['price'] ?? $clientContext['amount'] ?? $clientContext['amount_kobo'] ?? $clientContext['charge_kobo'] ?? null,
            'client_currency' => $clientContext['currency'] ?? null,
        ]));

        // Pre-transaction idempotency replay / conflict check
        if ($idempotencyKey !== null && trim($idempotencyKey) !== '') {
            $existing = DB::table('financial_idempotency_keys')->where('idempotency_key', $idempotencyKey)->first();
            if ($existing) {
                return $this->resolveStoredIdempotencyRecord($existing, $user, $fingerprint);
            }
        }

        if (!$initialPlanInfo['valid']) {
            return [
                'success' => false,
                'status' => $initialPlanInfo['status'],
                'error_code' => $initialPlanInfo['error_code'],
                'message' => $initialPlanInfo['message'],
            ];
        }

        $tampered = $this->detectClientPriceManipulation($clientContext, $initialPlanInfo['price_kobo']);
        if ($tampered !== null) {
            return $tampered;
        }

        if (!$quoteId || trim($quoteId) === '') {
            return [
                'success' => false,
                'status' => 422,
                'error_code' => 'QUOTE_REQUIRED',
                'message' => 'A valid confirmed commercial quote is required for subscription purchase.',
            ];
        }

        if (!$idempotencyKey || trim($idempotencyKey) === '') {
            return [
                'success' => false,
                'status' => 422,
                'error_code' => 'IDEMPOTENCY_KEY_REQUIRED',
                'message' => 'An idempotency key is required for subscription purchase.',
            ];
        }

        try {
            return DB::transaction(function () use (
                $user,
                $initialPlanInfo,
                $idempotencyKey,
                $quoteId,
                $fingerprint,
                $beforeEntitlementCommitHook
            ) {
                // 1 & 2. Validate authenticated active driver & acquire shared driver-level serialization lock
                $freshUser = User::where('id', $user->id)->first();
                $driver = $user->driver ? Driver::where('id', $user->driver->id)->lockForUpdate()->first() : null;
                if (!$freshUser || !$freshUser->is_active || !$driver || in_array($driver->status, ['suspended', 'banned', 'blacklisted'], true)) {
                    return [
                        'success' => false,
                        'status' => 403,
                        'error_code' => 'ACCOUNT_RESTRICTED',
                        'message' => 'Active unrestricted Partner driver account required.',
                    ];
                }

                // 6 (serialized). Re-check idempotency under driver lock so concurrent identical-key workers replay cleanly
                $existingInTx = DB::table('financial_idempotency_keys')
                    ->where('idempotency_key', $idempotencyKey)
                    ->lockForUpdate()
                    ->first();
                if ($existingInTx) {
                    return $this->resolveStoredIdempotencyRecord($existingInTx, $freshUser, $fingerprint);
                }

                // 3. Re-read and validate authoritative plan inside transaction
                $lockedPlan = SubscriptionPlan::where('id', $initialPlanInfo['plan_id'])->lockForUpdate()->first();
                $freshPlanInfo = $lockedPlan ? $this->validateAuthoritativeRidePlan((string) $lockedPlan->id) : ['valid' => false, 'status' => 404, 'error_code' => 'PLAN_NOT_FOUND', 'message' => 'Subscription plan not found.'];
                if (!$freshPlanInfo['valid']) {
                    return [
                        'success' => false,
                        'status' => $freshPlanInfo['status'],
                        'error_code' => $freshPlanInfo['error_code'],
                        'message' => $freshPlanInfo['message'],
                    ];
                }

                // 4. Revalidate Ride qualification inside transaction
                $eval = $this->eligibilityService->evaluate($freshUser);
                if (!($eval['capabilities']['can_activate_ride_access'] ?? false)) {
                    return [
                        'success' => false,
                        'status' => 403,
                        'error_code' => 'RIDE_QUALIFICATION_REQUIRED',
                        'message' => 'Complete mandatory Ride qualification and enable Ride service preference before purchasing a Ride subscription.',
                        'blocking_reasons' => $eval['blocking_reasons'] ?? [],
                    ];
                }

                // 7 & 5. Revalidate existing active Ride entitlements & lock/validate commercial quote
                $now = now();
                // Current read under the driver lock. A consistent snapshot can miss a
                // subscription committed by a worker that this transaction waited on.
                $existingActiveSub = null;
                $lockedSubscriptions = Subscription::where('user_id', $freshUser->id)
                    ->orderByDesc('ends_at')
                    ->orderByDesc('id')
                    ->lockForUpdate()
                    ->get();
                foreach ($lockedSubscriptions as $lockedSubscription) {
                    if ($this->eligibilityService->isValidRideEntitlement($lockedSubscription, $now)) {
                        $existingActiveSub = $lockedSubscription;
                        break;
                    }
                }
                $isDaily = ($freshPlanInfo['canonical_type'] === 'ride_daily');
                $alreadyActiveDaily = ($existingActiveSub !== null && $isDaily);
                $expectedChargeKobo = $alreadyActiveDaily ? 0 : $freshPlanInfo['price_kobo'];

                $qCheck = $this->lockAndValidateQuote(
                    quoteId: $quoteId,
                    user: $freshUser,
                    allowedActivities: ['ride_subscription_purchase', 'daily_ride_access'],
                    opportunityId: (string) $freshPlanInfo['plan_id'],
                    expectedChargeKobo: $expectedChargeKobo,
                    expectedFeeEnabled: true,
                    expectedServiceCategory: 'ride',
                    expectedNominalFeeKobo: $freshPlanInfo['price_kobo'],
                    allowPreActiveQuoteOnNowActiveDaily: $alreadyActiveDaily
                );
                if (!$qCheck['valid']) {
                    return [
                        'success' => false,
                        'status' => $qCheck['status'],
                        'error_code' => $qCheck['error_code'],
                        'message' => $qCheck['message'],
                    ];
                }

                if ($existingActiveSub !== null && !$isDaily) {
                    return [
                        'success' => false,
                        'status' => 409,
                        'error_code' => 'OVERLAPPING_SUBSCRIPTION_NOT_PERMITTED',
                        'message' => 'An active Ride subscription entitlement already exists; overlapping purchases are not permitted.',
                        'existing_subscription_id' => $existingActiveSub->id,
                        'entitlement_status' => 'already_active',
                        'starts_at' => $existingActiveSub->starts_at->toIso8601String(),
                        'expires_at' => $existingActiveSub->ends_at->toIso8601String(),
                    ];
                }

                // 8. Lock wallet and validate active NGN status
                $wallet = Wallet::where('user_id', $freshUser->id)->lockForUpdate()->first();
                $walletInvalid = !$wallet
                    || $wallet->currency !== 'NGN'
                    || !empty($wallet->is_frozen)
                    || ($wallet->status !== null && $wallet->status !== 'active')
                    || (isset($wallet->is_active) && !$wallet->is_active);
                if ($walletInvalid) {
                    return [
                        'success' => false,
                        'status' => 422,
                        'error_code' => 'INVALID_WALLET',
                        'message' => 'An active unfrozen NGN wallet is required.',
                    ];
                }

                $totalKobo = Money::toKobo($wallet->balance ?? 0);
                $availKobo = Money::toKobo($wallet->available_balance ?? $wallet->balance ?? 0);

                // Section 12: Active Ride subscription prevents unnecessary daily charge without shortening entitlement
                if ($alreadyActiveDaily) {
                    DB::table('commercial_quotes')->where('quote_id', $quoteId)->update([
                        'consumed_at' => $now,
                        'updated_at' => $now,
                    ]);

                    $alreadyResult = [
                        'success' => true,
                        'status' => 200,
                        'already_active' => true,
                        'idempotent_replay' => false,
                        'entitlement_status' => 'already_active',
                        'subscription_id' => $existingActiveSub->id,
                        'plan_id' => $existingActiveSub->subscription_plan_id ?? $freshPlanInfo['plan_id'],
                        'plan_name' => $freshPlanInfo['plan']->name,
                        'service_category' => 'ride',
                        'charged_kobo' => 0,
                        'transaction_reference' => null,
                        'starts_at' => $existingActiveSub->starts_at->toIso8601String(),
                        'expires_at' => $existingActiveSub->ends_at->toIso8601String(),
                        'wallet_balance_kobo' => $availKobo,
                        'wallet_total_kobo' => $totalKobo,
                    ];

                    DB::table('financial_idempotency_keys')->insert([
                        'idempotency_key' => $idempotencyKey,
                        'user_id' => $freshUser->id,
                        'action_type' => 'ride_subscription_purchase',
                        'opportunity_id' => (string) $freshPlanInfo['plan_id'],
                        'request_fingerprint' => $fingerprint,
                        'status' => 'completed',
                        'transaction_reference' => null,
                        'response_payload' => json_encode($alreadyResult),
                        'created_at' => $now,
                        'updated_at' => $now,
                    ]);

                    return $alreadyResult;
                }

                // 9. Validate eligible wallet funds and accounting invariant
                $chargeKobo = $freshPlanInfo['price_kobo'];
                $minDepositKobo = (int) config('commercial.amounts_kobo.min_partner_wallet_deposit', 500000);
                if ($availKobo < $chargeKobo) {
                    return [
                        'success' => false,
                        'status' => 402,
                        'error_code' => 'INSUFFICIENT_WALLET_BALANCE',
                        'message' => 'Insufficient eligible wallet balance to purchase this subscription.',
                        'required_kobo' => $chargeKobo,
                        'available_kobo' => $availKobo,
                        'shortfall_kobo' => $chargeKobo - $availKobo,
                        'min_deposit_kobo' => $minDepositKobo,
                        'wallet_balance_kobo' => $availKobo,
                        'wallet_total_kobo' => $totalKobo,
                    ];
                }
                if ($totalKobo < $chargeKobo) {
                    return [
                        'success' => false,
                        'status' => 422,
                        'error_code' => 'ACCOUNTING_INVARIANT_VIOLATION',
                        'message' => 'Wallet total balance invariant violation.',
                    ];
                }

                // 10. Record atomic debit preserving reserved difference (total - available)
                $newTotalKobo = $totalKobo - $chargeKobo;
                $newAvailKobo = $availKobo - $chargeKobo;
                $wallet->forceFill([
                    'balance' => Money::koboToDecimalString($newTotalKobo),
                    'available_balance' => Money::koboToDecimalString($newAvailKobo),
                ])->save();

                $txRef = 'SUB_' . strtoupper(Str::random(16));
                $transaction = Transaction::create([
                    'wallet_id' => $wallet->id,
                    'amount' => Money::koboToDecimalString($chargeKobo),
                    'balance_before' => Money::koboToDecimalString($availKobo),
                    'balance_after' => Money::koboToDecimalString($newAvailKobo),
                    'type' => 'debit',
                    'status' => 'completed',
                    'category' => 'subscription',
                    'description' => "Ride subscription purchase: {$freshPlanInfo['plan']->name} (Plan #{$freshPlanInfo['plan_id']})",
                    'reference' => $txRef,
                    'metadata' => [
                        'plan_id' => $freshPlanInfo['plan_id'],
                        'plan_name' => $freshPlanInfo['plan']->name,
                        'service_category' => 'ride',
                        'period' => $freshPlanInfo['period_slug'],
                        'duration_days' => $freshPlanInfo['duration_days'],
                        'quote_id' => $quoteId,
                    ],
                ]);

                // Optional post-debit / pre-entitlement failure injection hook for F02-23 rollback verification
                if ($beforeEntitlementCommitHook) {
                    $beforeEntitlementCommitHook($transaction, $wallet);
                }

                // 11 & 12. Create new authorized Ride subscription entitlement linked to financial transaction
                $startsAt = $now->copy();
                $endsAt = $startsAt->copy()->addDays($freshPlanInfo['duration_days']);

                $subscription = Subscription::create([
                    'user_id' => $freshUser->id,
                    'subscription_plan_id' => $freshPlanInfo['plan_id'],
                    'type' => $freshPlanInfo['canonical_type'],
                    'service_category' => 'ride',
                    'status' => 'active',
                    'amount' => Money::koboToDecimalString($chargeKobo),
                    'currency' => 'NGN',
                    'payment_method' => 'wallet',
                    'payment_status' => 'paid',
                    'entitlement_source' => 'wallet_debit',
                    'authorization_reference' => $quoteId,
                    'payment_reference' => $txRef,
                    'transaction_id' => $transaction->id,
                    'starts_at' => $startsAt,
                    'ends_at' => $endsAt,
                    'auto_renew' => false,
                    'features' => $freshPlanInfo['plan']->features ?? [],
                ]);

                $driver->forceFill([
                    'subscription_tier' => $freshPlanInfo['plan']->name,
                    'subscription_expires_at' => $endsAt,
                ])->save();

                // 13. Consume quote
                DB::table('commercial_quotes')->where('quote_id', $quoteId)->update([
                    'consumed_at' => $now,
                    'updated_at' => $now,
                ]);

                $result = [
                    'success' => true,
                    'status' => 201,
                    'already_active' => false,
                    'idempotent_replay' => false,
                    'entitlement_status' => 'active',
                    'subscription_id' => $subscription->id,
                    'plan_id' => $freshPlanInfo['plan_id'],
                    'plan_name' => $freshPlanInfo['plan']->name,
                    'service_category' => 'ride',
                    'charged_kobo' => $chargeKobo,
                    'transaction_reference' => $txRef,
                    'starts_at' => $startsAt->toIso8601String(),
                    'expires_at' => $endsAt->toIso8601String(),
                    'wallet_balance_kobo' => $newAvailKobo,
                    'wallet_total_kobo' => $newTotalKobo,
                ];

                // 14. Persist idempotency result
                DB::table('financial_idempotency_keys')->insert([
                    'idempotency_key' => $idempotencyKey,
                    'user_id' => $freshUser->id,
                    'action_type' => 'ride_subscription_purchase',
                    'opportunity_id' => (string) $freshPlanInfo['plan_id'],
                    'request_fingerprint' => $fingerprint,
                    'status' => 'completed',
                    'transaction_reference' => $txRef,
                    'response_payload' => json_encode($result),
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);

                // 15. Commit
                return $result;
            });
        } catch (QueryException $e) {
            // Section 19: Handle concurrent idempotency key uniqueness conflicts deliberately
            $existingAfterRace = DB::table('financial_idempotency_keys')->where('idempotency_key', $idempotencyKey)->first();
            if ($existingAfterRace) {
                return $this->resolveStoredIdempotencyRecord($existingAfterRace, $user, $fingerprint);
            }
            throw $e;
        }
    }

    /**
     * Resolve a persisted idempotency row safely (never fabricates fallback success on malformed JSON).
     */
    protected function resolveStoredIdempotencyRecord(object $existing, User $user, string $fingerprint): array
    {
        if ((int) $existing->user_id !== (int) $user->id || $existing->request_fingerprint !== $fingerprint) {
            return [
                'success' => false,
                'status' => 409,
                'error_code' => 'IDEMPOTENCY_CONFLICT',
                'message' => 'Idempotency key reused with conflicting payload.',
            ];
        }

        $decoded = json_decode((string) $existing->response_payload, true);
        if (!is_array($decoded) || !array_key_exists('success', $decoded)) {
            return [
                'success' => false,
                'status' => 500,
                'error_code' => 'IDEMPOTENCY_CORRUPT_STATE',
                'message' => 'Stored idempotency state is malformed; manual reconciliation required.',
            ];
        }

        $decoded['idempotent_replay'] = true;
        return $decoded;
    }
}
