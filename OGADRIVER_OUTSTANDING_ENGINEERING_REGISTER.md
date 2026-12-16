# OgaDriver outstanding engineering register

Baseline: `6df7faa133930634f32a8343184dc66557e16162` on `feature/awesome‑thing`, in sync with origin. Local tag `checkpoint/grok-build-baseline-6df7faa` is not on the remote.

## Blockers

1. F04 is not accepted. Provider payout submission, verified destinations, listing currency, dynamic savings, payout-history acceptance, and the missing concurrency scenarios are open. Do not treat `6df7faa` as the F04 close.
2. A live Paystack secret pattern is tracked in `python Scripts/generate_pdf.py`. That file was last changed in parent `fb766ec` and is still in HEAD. Rotate the key. Do not print or copy the value. Public live Paystack and map keys are also tracked in `mobile/eas.json` and in built assets.
3. `public/downloads/OgaDriver-Partner.apk` and `OgaDriver-Hirer.apk` are about 84 MB each and are required by `/download/partner` and `/download/hirer`. GitHub warned on push. Do not delete them until a replacement URL is live.
4. Commit `6df7faa` mixes financial source, generated bundles, docs, mobile deletions, and APKs. Later tickets need smaller commits.

## F04 work still required

### Phase 06.2C runtime status
- Website and PWA browser runtime: verified.
- Partner/Hirer Android runtime: blocked; emulator booted but disconnected before package installation.
- Android native build: blocked by Maven Central DNS/timeout.
- APK distribution: plan recorded; no APK replaced or published.
- Independent cross-service Ride/Hire concurrency: unresolved in the MariaDB harness.

### Phase 06.2B current status
- Mobile API environment requires explicit configuration.
- Subscription and job/direct commercial journeys use server quotes and idempotency.
- Android runtime remains blocked with no attached device/emulator.
- Independent MariaDB Ride/Hire cross-service worker concurrency remains open.
- Mobile end-to-end 40-scenario runtime evidence remains partial.

### F04-C verified/current status
- Subscription listing is NGN and savings are calculated from active plan kobo prices.
- Read-only reconciliation command is implemented as `app:reconcile-financial-history`.
- Refund authorization is persisted with original transaction relationships.
- FIN-03 and provider submission claim now execute in the restricted MariaDB harness.
- Remaining: independent MariaDB cross-service Ride/Hire acceptance concurrency.

### F04-B verified carryover
- Verified payout destinations and provider submission claim: passed.
- Trusted payout reconciliation evidence: passed.
- Authorized refund event binding: passed.
- FIN-12 conflicting payout idempotency: passed on restricted MariaDB.
- Complete PHPUnit suite: 150 passing tests, 635 assertions.

- Require a verified payout destination before reservation, and keep the provider verification reference.
- Submit the payout to the provider after reservation, store the provider's reference, and leave the outcome pending when the provider times out.
- Make plan-list currency NGN, matching purchase enforcement.
- Compute savings from the authoritative plan price instead of the hardcoded labels in `SubscriptionController`.
- Add an acceptance test for `DriverPayoutController::getHistory`.
- Execute, on the restricted MariaDB harness with real Laravel workers: FIN-03 duplicate job application, FIN-06 Ride/Hire overlap, FIN-12 conflicting idempotency payloads, and concurrent quote consumption.
- Add the owner-controlled read-only historical reconciliation flow. Do not mutate production history while building it.
- Prove the mobile clients against `F03_MOBILE_FINANCIAL_API_HANDOVER.md`.

## Explicitly out of scope until F04 is accepted

- Phase 06.2B.
- Corporate expansion.
- Enabling `config/commercial.php` gates.
- Production migrations, live payments, live payouts, and wallet-balance edits.
- Git LFS, history rewrite, and APK deletion.

## Preserved local files

Do not delete these while they may still hold evidence: `mobile/temp_verify/`, `backend/frontend/temp_routes.json`, `admin_api_audit.cjs`, and the two deploy scripts. Handling is in the hygiene report.

## Recommended next ticket

Engineering Ticket F04 — Final Financial Acceptance, limited to the rows marked FAIL or NOT IMPLEMENTED in `F04_CURRENT_ACCEPTANCE_MATRIX.md`.

First implementation slice: verified destination plus real provider submission and reference, with the existing reservation and `reconcilePayout` left as the ledger. Second slice: the four unexecuted MariaDB scenarios. Third slice: NGN listing currency and computed savings.
