<?php

namespace App\Services;

use App\Models\Booking;
use App\Models\DriverDocument;
use App\Models\Payment;
use App\Models\Subscription;
use App\Models\SubscriptionPlan;
use App\Models\Transaction;
use App\Models\User;
use App\Support\Money;

/**
 * Authoritative centralized driver eligibility engine (Phase 02A.1 hardened).
 *
 * Guarantees:
 * - Service-specific Ride entitlement (excludes legacy Hire-only & Hirer subscriptions; enforces starts_at <= now() < ends_at)
 * - Vehicle ownership separated from service participation preference (Hire-only / Ride-only / Dual-service)
 * - Lifecycle stage separated from active working status (active assignment != active subscription)
 * - Canonical document validation (rejected/revoked/expired/unowned/stale flags cannot pass)
 * - Integer kobo monetary precision + verifiable commercial feature gates
 */
class DriverEligibilityService
{
    /**
     * Subscription types that legitimately grant Partner Ride access.
     */
    public const RIDE_SUBSCRIPTION_TYPES = [
        'driver_daily',
        'driver_weekly',
        'driver_monthly',
        'driver_quarterly',
        'driver_pro',
        'ride_daily',
        'ride_weekly',
        'ride_monthly',
        'ride_quarterly',
        'with_car',
        '1-day shift pass',
        '7-day fleet operative pass',
        '30-day executive fleet pass',
        '90-day fleet master pass',
    ];

    /**
     * Subscription types that must NEVER grant Partner Ride access.
     */
    public const NON_RIDE_SUBSCRIPTION_TYPES = [
        'without_car',
        'hire_daily',
        'hire_weekly',
        'hire_monthly',
        'hire_quarterly',
        'job_hunter',
        'career_chauffeur',
        '1-day job hunter pass',
        '7-day career chauffeur pass',
        '30-day executive chauffeur pass',
        '90-day vip master chauffeur',
        'employer',
        'hirer',
        'corporate',
        'enterprise',
        'enterprise_elite',
        'employer_normal',
        'employer_super',
        'employer_hybrid',
        'basic_recruiter',
        'standard gate',
        'elite perimeter',
        'sovereign fleet',
    ];

    public function evaluate(User $user, ?string $servicePreferenceOverride = null): array
    {
        $user->loadMissing(['driver.documents', 'driver.guarantors', 'driver.vehicle', 'wallet']);
        $driver = $user->driver;
        $blockingReasons = [];

        if (!$user->is_active || !$driver || in_array($driver->status, ['suspended', 'banned', 'blacklisted'], true)) {
            $blockingReasons[] = [
                'code' => 'ACCOUNT_RESTRICTED',
                'message' => 'Your partner account is currently restricted or inactive.',
                'scope' => 'all',
            ];

            return $this->buildResult('restricted_or_suspended', 'unknown', false, false, [
                'can_access_dashboard' => false,
                'can_explore_opportunities' => false,
                'can_apply_professional_hire' => false,
                'can_accept_direct_contract' => false,
                'can_activate_ride_access' => false,
                'can_accept_ride' => false,
                'can_commence_hire_assignment' => false,
                'can_commence_ride_assignment' => false,
            ], $blockingReasons, $user);
        }

        $docs = $driver->documents ?? collect();
        $hasValidLicence = $this->hasValidDocument($docs, $driver->id, 'drivers_license', true);
        $hasVerifiedIdentity = $this->hasValidDocument($docs, $driver->id, 'government_id', false)
            || $this->hasValidDocument($docs, $driver->id, 'nin_slip', false)
            || (bool) $driver->biometric_verified;
        $hasVerifiedGuarantor = ($driver->guarantors && $driver->guarantors->where('is_verified', true)->count() > 0)
            || (bool) ($driver->guarantors_verified ?? false);

        $hasVehicle = (bool) ($driver->has_vehicle || $driver->vehicle_make || $driver->vehicle);
        $hasValidVehicleDocs = $hasVehicle && $this->hasValidDocument($docs, $driver->id, 'vehicle_registration', true);

        $servicePreference = $this->resolveServicePreference($driver, $hasVehicle, $servicePreferenceOverride);
        $wantsHire = in_array($servicePreference, ['professional_hire', 'dual_service'], true);
        $wantsRide = in_array($servicePreference, ['ride', 'dual_service'], true);

        $activeRideSub = $this->hasActiveRideSubscription($user);
        $hasActiveAssignment = $this->hasActiveAssignment($driver->id);

        if (!$hasValidLicence) {
            $blockingReasons[] = [
                'code' => 'VALID_LICENCE_REQUIRED',
                'message' => "A valid FRSC driver's licence is required for preliminary partner admission.",
                'scope' => 'all',
            ];
        }

        if (!$hasVerifiedIdentity) {
            $blockingReasons[] = [
                'code' => 'IDENTITY_VERIFICATION_REQUIRED',
                'message' => 'Complete identity verification before undertaking paid assignments.',
                'scope' => 'paid_work',
            ];
        }

        if ($wantsHire && !$hasVerifiedGuarantor) {
            $blockingReasons[] = [
                'code' => 'GUARANTOR_REQUIRED',
                'message' => 'Complete guarantor verification before applying for or accepting professional hire work.',
                'scope' => 'professional_hire',
            ];
        }

        if ($wantsRide && !$hasVehicle) {
            $blockingReasons[] = [
                'code' => 'ELIGIBLE_VEHICLE_REQUIRED',
                'message' => 'An eligible vehicle is required to participate in ordinary ride services.',
                'scope' => 'ride',
            ];
        } elseif ($wantsRide && !$hasValidVehicleDocs) {
            $blockingReasons[] = [
                'code' => 'VEHICLE_DOCUMENTS_REQUIRED',
                'message' => 'Upload and verify valid vehicle registration documents to activate ride services.',
                'scope' => 'ride',
            ];
        }

        if ($hasActiveAssignment) {
            $blockingReasons[] = [
                'code' => 'ACTIVE_ASSIGNMENT_CONFLICT',
                'message' => 'Complete your current active assignment before accepting a conflicting ride.',
                'scope' => 'ride',
            ];
        }

        $hireQualified = $hasValidLicence && $hasVerifiedIdentity && $hasVerifiedGuarantor;
        $rideQualified = $hasValidLicence && $hasVerifiedIdentity && $hasVehicle && $hasValidVehicleDocs;

        $stage = $this->resolveStage($hasValidLicence, $hireQualified, $rideQualified, $hasActiveAssignment);

        $capabilities = [
            'can_access_dashboard' => $hasValidLicence,
            'can_explore_opportunities' => $hasValidLicence,
            'can_apply_professional_hire' => $wantsHire && $hireQualified,
            'can_accept_direct_contract' => $wantsHire && $hireQualified && !$hasActiveAssignment,
            'can_activate_ride_access' => $wantsRide && $rideQualified,
            'can_accept_ride' => $wantsRide && $rideQualified && $activeRideSub && !$hasActiveAssignment,
            'can_commence_hire_assignment' => $wantsHire && $hireQualified && !$hasActiveAssignment,
            'can_commence_ride_assignment' => $wantsRide && $rideQualified && $activeRideSub && !$hasActiveAssignment,
        ];

        return $this->buildResult($stage, $servicePreference, $activeRideSub, $hasActiveAssignment, $capabilities, $blockingReasons, $user);
    }

    /**
     * Authoritative service-specific Ride subscription check (Ticket F02 hardened).
     * Requires valid half-open server-time window [starts_at, ends_at) AND authoritative payment/grant evidence.
     */
    public function hasActiveRideSubscription(User $user, ?\Carbon\CarbonInterface $at = null): bool
    {
        return $this->getActiveRideSubscription($user, $at) !== null;
    }

    /**
     * Return the currently active, authoritative Ride subscription record for the user, if any.
     */
    public function getActiveRideSubscription(User $user, ?\Carbon\CarbonInterface $at = null): ?Subscription
    {
        $now = $at ?? now();

        $subs = Subscription::where('user_id', $user->id)
            ->orderByDesc('ends_at')
            ->orderByDesc('id')
            ->get();

        foreach ($subs as $sub) {
            if ($this->isValidRideEntitlement($sub, $now)) {
                return $sub;
            }
        }

        return null;
    }

    /**
     * Validate whether a Subscription record constitutes an active, authorized Ride entitlement at $at.
     */
    public function isValidRideEntitlement(Subscription $sub, ?\Carbon\CarbonInterface $at = null): bool
    {
        $now = $at ?? now();

        if ($sub->status !== 'active' || !empty($sub->revoked_at) || !empty($sub->refunded_at)) {
            return false;
        }
        if (!$sub->starts_at || !$sub->ends_at) {
            return false;
        }
        // Half-open interval [starts_at, ends_at): active at exact starts_at, expired at exact ends_at
        if ($sub->starts_at->gt($now) || !$sub->ends_at->gt($now)) {
            return false;
        }

        if ($sub->service_category !== null && $sub->service_category !== '' && $sub->service_category !== 'ride') {
            return false;
        }

        if ($sub->subscription_plan_id) {
            $plan = SubscriptionPlan::find($sub->subscription_plan_id);
            if ($plan && ($plan->target_role !== 'operative' || $plan->driver_category !== 'with_car')) {
                return false;
            }
        }

        $type = strtolower(trim((string) ($sub->type ?? '')));
        if ($type === '' || in_array($type, self::NON_RIDE_SUBSCRIPTION_TYPES, true)) {
            return false;
        }
        if (!in_array($type, self::RIDE_SUBSCRIPTION_TYPES, true)) {
            return false;
        }

        return $this->hasAuthoritativeEntitlementEvidence($sub);
    }

    /**
     * Ticket F02 Section 13: Authoritative entitlement authorization evidence check.
     * Rejects blank payment_status, pending/failed/refunded payments, unlinked debits,
     * and arbitrary 'promotional' or 'legacy' labels without explicit verified references.
     */
    public function hasAuthoritativeEntitlementEvidence(Subscription $sub): bool
    {
        $payStatus = strtolower(trim((string) ($sub->payment_status ?? '')));
        // Historical compatibility: unlinked legacy Ride records with no modern plan/payment
        // fields remain eligible only when they are explicitly recognizable legacy Ride types.
        // Modern Ride subscriptions must always carry authoritative purchase evidence.
        if (!$sub->subscription_plan_id
            && (!$sub->service_category || $sub->service_category === 'ride')
            && $payStatus === ''
            && !in_array(strtolower(trim((string) ($sub->payment_method ?? ''))), [
                'unpaid', 'failed', 'refunded', 'cancelled', 'unverified', 'pending',
            ], true)
            && in_array(strtolower(trim((string) $sub->type)), [
                'driver_daily',
                'driver_weekly',
                'driver_monthly',
                'driver_quarterly',
            ], true)) {
            return true;
        }
        if ($payStatus === '') {
            return false;
        }
        if (in_array($payStatus, ['pending', 'failed', 'refunded', 'revoked', 'cancelled', 'unpaid', 'unverified'], true)) {
            return false;
        }

        $payMethod = strtolower(trim((string) ($sub->payment_method ?? '')));
        if (in_array($payMethod, ['unpaid', 'failed', 'refunded', 'cancelled', 'unverified', 'pending'], true)) {
            return false;
        }

        $source = strtolower(trim((string) ($sub->entitlement_source ?? '')));
        $authRef = trim((string) ($sub->authorization_reference ?? ''));

        // 1. Successful linked wallet debit
        if ($source === 'wallet_debit' || ($source === '' && $payMethod === 'wallet')) {
            if (!in_array($payStatus, ['paid', 'completed', 'confirmed', 'succeeded'], true)) {
                return false;
            }
            $tx = null;
            if ($sub->transaction_id) {
                $tx = Transaction::with('wallet')->where('id', $sub->transaction_id)->lockForUpdate()->first();
            } elseif ($sub->payment_reference) {
                $tx = Transaction::with('wallet')->where('reference', $sub->payment_reference)->lockForUpdate()->first();
            }
            if (!$tx || !$tx->wallet || (int) $tx->wallet->user_id !== (int) $sub->user_id) {
                return false;
            }
            if ($tx->type !== 'debit' || $tx->category !== 'subscription' || $tx->status !== 'completed') {
                return false;
            }
            if (Money::toKobo($tx->amount) <= 0) {
                return false;
            }
            $wasRefunded = Transaction::where('wallet_id', $tx->wallet_id)
                ->where('category', 'refund')
                ->where('status', 'completed')
                ->where('description', 'like', '%' . $tx->reference . '%')
                ->exists();
            return !$wasRefunded;
        }

        // 2. Verified external payment
        if ($source === 'external_payment' || ($source === '' && in_array($payMethod, ['paystack', 'opay', 'moniepoint'], true))) {
            if (!in_array($payStatus, ['paid', 'completed', 'confirmed', 'succeeded'], true) || !$sub->payment_reference) {
                return false;
            }
            $payment = Payment::where('user_id', $sub->user_id)
                ->where('reference', $sub->payment_reference)
                ->where('status', 'success')
                ->first();
            return $payment !== null && Money::toKobo($payment->amount) > 0;
        }

        // 3. Explicit authorized promotional grant (rejects arbitrary 'promotional' labels)
        if ($source === 'authorized_promo' && $payStatus === 'authorized_promo') {
            return str_starts_with($authRef, 'PROMO_GRANT_') && strlen($authRef) > 12;
        }

        // 4. Explicit verified legacy entitlement (rejects arbitrary 'legacy' labels)
        if ($source === 'verified_legacy' && $payStatus === 'verified_legacy') {
            return str_starts_with($authRef, 'LEGACY_VERIFIED_') && strlen($authRef) > 16;
        }

        return false;
    }

    /**
     * Authoritative client-facing Ride entitlement status summary (Ticket F02 Section 30).
     */
    public function resolveRideEntitlementSummary(User $user, ?\Carbon\CarbonInterface $at = null): array
    {
        $now = $at ?? now();
        $active = $this->getActiveRideSubscription($user, $now);
        if ($active) {
            $daysRemaining = max(1, (int) ceil($now->diffInSeconds($active->ends_at) / 86400));
            return [
                'entitlement_status' => 'active',
                'subscription' => $active,
                'starts_at' => $active->starts_at->toIso8601String(),
                'ends_at' => $active->ends_at->toIso8601String(),
                'days_remaining' => $daysRemaining,
            ];
        }

        $latestRideCandidate = Subscription::where('user_id', $user->id)
            ->orderByDesc('ends_at')
            ->orderByDesc('id')
            ->get()
            ->first(function (Subscription $sub) {
                if ($sub->service_category && $sub->service_category !== 'ride') {
                    return false;
                }
                $type = strtolower(trim((string) ($sub->type ?? '')));
                return in_array($type, self::RIDE_SUBSCRIPTION_TYPES, true) && !in_array($type, self::NON_RIDE_SUBSCRIPTION_TYPES, true);
            });

        if (!$latestRideCandidate) {
            return [
                'entitlement_status' => 'none',
                'subscription' => null,
                'starts_at' => null,
                'ends_at' => null,
                'days_remaining' => 0,
            ];
        }

        if (!empty($latestRideCandidate->revoked_at) || $latestRideCandidate->status === 'revoked' || strtolower((string) $latestRideCandidate->payment_status) === 'revoked') {
            $state = 'revoked';
        } elseif (!empty($latestRideCandidate->refunded_at) || $latestRideCandidate->status === 'refunded' || strtolower((string) $latestRideCandidate->payment_status) === 'refunded') {
            $state = 'refunded';
        } elseif ($latestRideCandidate->status === 'pending' || strtolower((string) $latestRideCandidate->payment_status) === 'pending') {
            $state = 'pending_purchase';
        } elseif (!$this->hasAuthoritativeEntitlementEvidence($latestRideCandidate)) {
            $state = 'rejected_purchase';
        } elseif ($latestRideCandidate->starts_at && $latestRideCandidate->starts_at->gt($now)) {
            $state = 'future';
        } else {
            $state = 'expired';
        }

        return [
            'entitlement_status' => $state,
            'subscription' => $latestRideCandidate,
            'starts_at' => $latestRideCandidate->starts_at?->toIso8601String(),
            'ends_at' => $latestRideCandidate->ends_at?->toIso8601String(),
            'days_remaining' => 0,
        ];
    }

    /**
     * Schedule-aware assignment conflict check (Phase 04).
     *
     * - Active live bookings (in_progress, active, started) always block conflicting dispatch.
     * - Committed bookings (accepted, funded) block only when their scheduled window overlaps
     *   the requested window (defaulting to [now, now + 2 hours]), so a non-conflicting future
     *   booking next week does not prevent a driver from working today.
     */
    public function hasActiveAssignment(
        int $driverId,
        ?\Carbon\CarbonInterface $windowStart = null,
        ?\Carbon\CarbonInterface $windowEnd = null
    ): bool {
        $liveActive = Booking::where('driver_id', $driverId)
            ->whereIn('status', ['in_progress', 'active', 'started'])
            ->exists();

        if ($liveActive) {
            return true;
        }

        $start = $windowStart ?? now();
        $end = $windowEnd ?? $start->copy()->addHours(2);

        $committed = Booking::where('driver_id', $driverId)
            ->whereIn('status', ['accepted', 'funded'])
            ->lockForUpdate()
            ->get(['id', 'start_date', 'end_date', 'pickup_time']);

        foreach ($committed as $booking) {
            $rawStart = $booking->pickup_time ?? $booking->start_date;
            if (!$rawStart) {
                return true; // Unscheduled committed booking treated conservatively as active
            }
            $bStart = $rawStart instanceof \Carbon\CarbonInterface ? $rawStart : \Carbon\Carbon::parse($rawStart);
            $rawEnd = $booking->end_date;
            $bEnd = $rawEnd
                ? ($rawEnd instanceof \Carbon\CarbonInterface ? $rawEnd : \Carbon\Carbon::parse($rawEnd))
                : $bStart->copy()->addHours(2);
            if ($bEnd->lte($bStart)) {
                $bEnd = $bStart->copy()->addHours(2);
            }
            if ($bStart->lt($end) && $bEnd->gt($start)) {
                return true;
            }
        }

        return false;
    }

    /**
     * Authoritative commercial quote & feature-gate evaluation (integer kobo precision).
     */
    public function commercialRequirementForActivity(User $user, string $activity, ?string $servicePreferenceOverride = null): array
    {
        $eval = $this->evaluate($user, $servicePreferenceOverride);
        $walletKobo = Money::toKobo($user->wallet?->available_balance ?? $user->wallet?->balance ?? 0);
        $minDepositKobo = (int) config('commercial.amounts_kobo.min_partner_wallet_deposit', 500000);
        $currency = (string) config('commercial.currency', 'NGN');

        return match ($activity) {
            'open_job_application' => $this->quoteResult(
                $activity,
                $eval['capabilities']['can_apply_professional_hire'],
                (int) config('commercial.amounts_kobo.open_job_application_fee', 15000),
                (bool) config('commercial.gates.hire_application_fee_enabled', false),
                $walletKobo,
                $minDepositKobo,
                $currency,
                false,
                $eval['blocking_reasons']
            ),
            'direct_contract_acceptance' => $this->quoteResult(
                $activity,
                $eval['capabilities']['can_accept_direct_contract'],
                (int) config('commercial.amounts_kobo.direct_contract_acceptance_fee', 100000),
                (bool) config('commercial.gates.direct_contract_fee_enabled', false),
                $walletKobo,
                $minDepositKobo,
                $currency,
                false,
                $eval['blocking_reasons']
            ),
            'daily_ride_access' => $this->quoteResult(
                $activity,
                $eval['capabilities']['can_activate_ride_access'],
                (int) config('commercial.amounts_kobo.daily_ride_access_fee', 30000),
                true, // Existing approved Ride subscription plan
                $walletKobo,
                $minDepositKobo,
                $currency,
                $eval['active_ride_subscription'],
                $eval['blocking_reasons']
            ),
            default => [
                'activity' => $activity,
                'currency' => $currency,
                'eligible' => false,
                'fee_enabled' => false,
                'fee_kobo' => 0,
                'charge_kobo' => 0,
                'fee_ngn' => 0.0,
                'blocking_reasons' => [['code' => 'UNKNOWN_ACTIVITY', 'message' => 'Unknown commercial activity.']],
            ],
        };
    }

    protected function quoteResult(
        string $activity,
        bool $eligible,
        int $configuredFeeKobo,
        bool $feeEnabled,
        int $walletKobo,
        int $minDepositKobo,
        string $currency,
        bool $alreadyActive,
        array $blockingReasons
    ): array {
        $effectiveChargeKobo = ($feeEnabled && !$alreadyActive) ? $configuredFeeKobo : 0;

        return [
            'activity' => $activity,
            'currency' => $currency,
            'eligible' => $eligible,
            'fee_enabled' => $feeEnabled,
            'fee_kobo' => $configuredFeeKobo,
            'nominal_fee_kobo' => $configuredFeeKobo,
            'charge_kobo' => $effectiveChargeKobo,
            'effective_charge_kobo' => $effectiveChargeKobo,
            'fee_ngn' => $configuredFeeKobo / 100,
            'charge_ngn' => $effectiveChargeKobo / 100,
            'waived_by_ride_subscription' => false,
            'already_active' => $alreadyActive,
            'wallet_balance_kobo' => $walletKobo,
            'sufficient_balance' => $walletKobo >= $effectiveChargeKobo,
            'min_deposit_kobo' => $minDepositKobo,
            'min_deposit_ngn' => $minDepositKobo / 100,
            'blocking_reasons' => $blockingReasons,
        ];
    }

    /**
     * Canonical document validation: rejected/revoked/pending/expired/unowned/contradictory records MUST fail.
     */
    protected function hasValidDocument($docs, int $driverId, string $type, bool $requiresExpiry): bool
    {
        return $docs->contains(function (DriverDocument $doc) use ($driverId, $type, $requiresExpiry) {
            if ((int) $doc->driver_id !== $driverId || $doc->document_type !== $type) {
                return false;
            }
            $status = strtolower((string) ($doc->status ?? ''));
            if (in_array($status, ['rejected', 'revoked', 'pending', 'expired'], true)) {
                return false;
            }
            if (!in_array($status, ['approved', 'verified'], true) || !(bool) $doc->is_verified) {
                return false;
            }
            if ($requiresExpiry && !$doc->expiry_date) {
                return false;
            }
            if ($doc->expiry_date && $doc->expiry_date->isPast()) {
                return false;
            }
            return true;
        });
    }

    protected function resolveServicePreference($driver, bool $hasVehicle, ?string $override): string
    {
        if ($override && in_array($override, ['professional_hire', 'ride', 'dual_service'], true)) {
            return $override;
        }
        $rawPrefs = $driver->operative_preferences ?? null;
        if (is_string($rawPrefs)) {
            $decoded = json_decode($rawPrefs, true);
            $prefs = is_array($decoded) ? $decoded : [];
        } else {
            $prefs = is_array($rawPrefs) ? $rawPrefs : [];
        }
        if (!empty($prefs['service_category']) && in_array($prefs['service_category'], ['professional_hire', 'ride', 'dual_service'], true)) {
            return $prefs['service_category'];
        }
        // Phase 02B: Never infer dual_service solely from vehicle ownership.
        // Drivers without a vehicle default to professional_hire; drivers with a vehicle
        // who have not yet selected a preference must explicitly choose (safe transition).
        return $hasVehicle ? 'unconfigured' : 'professional_hire';
    }

    protected function resolveStage(bool $licence, bool $hire, bool $ride, bool $hasActiveAssignment): string
    {
        if (!$licence) return 'registered_applicant';
        if ($hasActiveAssignment) return 'active_working_partner';
        if ($hire && $ride) return 'dual_qualified_partner';
        if ($hire) return 'qualified_professional_hire';
        if ($ride) return 'qualified_ride_partner';
        return 'preliminary_admitted';
    }

    protected function buildResult(
        string $stage,
        string $category,
        bool $activeRideSub,
        bool $hasActiveAssignment,
        array $capabilities,
        array $blockingReasons,
        User $user
    ): array {
        $walletKobo = Money::toKobo($user->wallet?->available_balance ?? $user->wallet?->balance ?? 0);

        return [
            'partner_stage' => $stage,
            'category' => $category,
            'active_ride_subscription' => $activeRideSub,
            'has_active_assignment' => $hasActiveAssignment,
            'wallet_available_balance' => Money::koboToDecimalString($walletKobo),
            'wallet_available_kobo' => $walletKobo,
            'capabilities' => $capabilities,
            'blocking_reasons' => $blockingReasons,
        ];
    }
}
