# F02 Subscription Implementation

## Baseline
- Branch: `feature/awesome‑thing`
- Baseline/final commit before implementation: `fb766ec70389c14914bdcfad717c56812afa481a`
- Working tree contained unrelated pre-existing modifications; they were preserved.

## Implemented production behavior
- Authoritative Ride plan validation is implemented in `app/Services/CommercialTransactionService.php`.
- Commercial quotes are issued through `POST /api/commercial/quotes` and persisted in `commercial_quotes`.
- Wallet-funded Ride purchase is implemented atomically through `executeRideSubscriptionPurchase()`.
- Ride entitlement evidence is enforced in `app/Services/DriverEligibilityService.php`.
- Independent Ride and Hire eligibility remain separate.
- Active Ride entitlement prevents another daily charge.
- Existing accepted Ride lifecycle operations are preserved after entitlement expiry.
- Ride acceptance and online availability use authoritative entitlement evaluation.
- Production commercial gates remain disabled by default.

## Approved plans
The existing seeder retains:
- Daily: NGN 300
- Weekly: NGN 1,750
- Monthly: NGN 6,000
- Quarterly: NGN 13,500

## Completion fixes
- Added `nominal_fee_kobo` and `effective_charge_kobo` to Hire/direct commercial quotes.
- Corrected Ride acceptance vehicle checks to recognize a registered vehicle relation rather than a stale `service_mode`.
- Added canonical `RIDE_ELIGIBILITY_REQUIRED` responses.
- Preserved schedule conflict precedence over entitlement rejection.
- Added narrow historical legacy Ride compatibility while rejecting unverified or invalid evidence.

## Remaining operational blocker
FIN-07 and FIN-08 require a reachable local MariaDB restricted test account. The local connection returned `SQLSTATE[HY000] [2002]` connection refused.
