# OgaDriver outstanding engineering register

Current HEAD: `c346c222f5d794e95c3d0f4f43339afcfbcb5b78` on `feature/awesome-thing`.
Phase 06.2D-C recovery is uncommitted local work. Local tag `checkpoint/phase062d-c-worktree-before-closure` records the worktree before this closure. It is not on the remote.

## Historical baseline

`6df7faa133930634f32a8343184dc66557e16162` was the Grok Build baseline. It is not an F04 or Phase 06.2D acceptance. The reported pre-06.2D HEAD is `c346c22`. The historical PHPUnit cache (153 timings, 57 defect entries) is preserved at `review-evidence/phase062d-c-historical-phpunit.result.cache` and is not a current result.

## Current implementation

- Trip start checks terminal and in-progress state before the accepted/arrived guard, so a repeated start replays instead of returning 400.
- One completion broadcasts one status event.
- Concurrent different-key Ride purchases lock the partner's subscription rows with a current read, so an active entitlement blocks a second charge.
- The restricted MariaDB harness now runs cross-service overlapping Ride/Hire acceptance, identical-quote subscription replay, funded different-key overlap, one provider submission claim, and interrupted payout recovery.
- Mobile subscription and payout retries keep an identity for the unresolved operation and allocate a new identity after completion or when the material terms change.

`config/commercial.php` fee gates remain off unless the environment explicitly enables them. Approved prices are unchanged.

## Executed evidence

- Final PHPUnit, 2026-12-18 14:04:07Z: 165 tests, 689 assertions, 0 failures, exit 0. PHP 8.4.25, PHPUnit 11.5.55, sqlite memory.
- MariaDB harness, 2026-12-18 14:02:52Z: `RESTRICTED_CONCURRENCY_STATUS=PASS` on MariaDB 10.4.32 as `ogadriver_test_runner@127.0.0.1`, disposable database `ogadriver_test_83aaa28b`.
- Mobile behavioural checks: 14 source checks and 8 store checks, exit 0.
- Website preview at `http://127.0.0.1:4173/` served `index-dziu4tRh.js`. CacheStorage held the public precache and static images. No wallet or API response was cached. `/admin/login` rendered. Public `/login` redirects to `/`.

## Runtime acceptance

Native Android launch is not accepted. `adb devices -l` showed device `H6127X6835B01234` as unauthorized during the session and no device at the final check. AVD `Medium_Phone_API_37.0` exists and was not booted. No package was installed.

## Conditional acceptance

Phase 06.2D has provisional implementation acceptance. The backend suite and the restricted concurrency harness pass. Native journeys, live provider settlement, and a full two-account recruitment UI run are not accepted.

## Blocked requirements

- Android install and launch. Owner action: unlock the phone, accept the USB debugging prompt, or boot `Medium_Phone_API_37.0`, then install the existing Partner and Hirer variants without replacing `public/downloads`.
- Actual Reverb client receipt. Controller broadcasts are dispatched inside try/catch. No live client received arrival, start, or completion.
- Full Hirer/Partner recruitment and direct-hire UI execution.
- Live Paystack settlement. Interrupted payouts stay reserved until authoritative reconciliation. No live transfer was sent.

## Owner-controlled release gates

- Paystack credential rotation is not complete. A live-key pattern remains in history at `python Scripts/generate_pdf.py`, and public keys remain in mobile config and built assets. Do not treat deletion from a future commit as removal from history.
- Do not enable hire application, direct contract, minimum-deposit, hire-points, legacy-subscription, or loyalty-discount gates.
- Do not replace the downloadable APKs until `/download/partner` and `/download/hirer` have a replacement.
- Do not deploy, push, or run production migrations from this closure.

## Do not start

Phase 07 is not started. Corporate, enterprise, and advanced AI work remain out of scope.
