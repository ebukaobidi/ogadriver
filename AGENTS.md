# OgaDriver engineering instructions

This file is the persistent briefing for coding sessions on `C:\xampp\htdocs\ogadriver.ng`. Chat history is not a source of truth. Read the current source, tests, and `config/commercial.php` before changing behaviour.

## Architecture

OgaDriver is an existing commercial mobility platform. Do not restart it or replace it with a template.

- Laravel 12 API and web backend (`app/`, `routes/api.php`, `routes/web.php`). PHP 8.2+ (local CLI observed: 8.4).
- Laravel Sanctum for API authentication.
- MariaDB/MySQL. Local XAMPP client is MariaDB 10.4.
- Laravel Reverb for broadcasting.
- Filament admin panel (`app/Providers/Filament/AdminPanelProvider.php`) in addition to the React admin UI.
- React 19 website and PWA in `backend/frontend`, built with Vite. The production script copies `dist` into `public` and `backend/public`. Do not run that copy during a baseline or review unless deployment is explicitly authorized.
- React Native / Expo 57 mobile app in `mobile/`, with separate Partner (`app.driver.json`, `EXPO_PUBLIC_APP_VARIANT=driver`) and Hirer (`app.hirer.json`, `EXPO_PUBLIC_APP_VARIANT=hirer`) variants.
- Money is integer kobo in commercial services (`app/Support/Money.php`). Wallet columns remain decimal naira strings.

`mobile/AGENTS.md` is the Expo version note. Keep it. This root file is the product and engineering contract.

## Approved commercial model

One Partner account, one wallet, and independent service entitlements. Support hire-only, ride-only, and dual-service drivers. Vehicle ownership must not activate both services. Registration, service-preference selection, opportunity discovery, and offer review stay free. Do not charge immediately after registration.

Professional work requires the applicable qualifications and guarantor verification. A valid driving licence is core. Other documents may be completed progressively. Incomplete registration is not authorization to work. Use server-side qualification evidence. Do not fabricate a successful verification.

Approved prices, in naira, as configured in `config/commercial.php` and `database/seeders/SubscriptionPlanSeeder.php` for with-car operative plans:

- Minimum initiated Partner wallet top-up: 5,000. This is not a permanent minimum balance.
- Professional open job application: 150.
- Professional direct contract acceptance: 1,000.
- Daily Ride access: 300.
- Weekly Ride: 1,750. Monthly Ride: 6,000. Quarterly Ride: 13,500.

Do not change these prices. Do not force another deposit when eligible funds already cover the action. Do not run a commercial action automatically after funding. An active Ride subscription does not waive Hire charges or qualification requirements.

`config/commercial.php` gates stay disabled until the owner approves them: hire application fee, direct contract fee, new minimum-deposit policy, hire-points transition, legacy subscription retirement, and loyalty redemption discounts. Do not enable them in production configuration.

## Navigation and experience

Keep the current Hirer tabs: Ride, Hire, Account (`mobile/src/navigation/HirerNavigator.js`).

Keep the current Partner tabs: Home, Jobs, Earnings, Profile (`mobile/src/navigation/DriverNavigator.js`).

Do not add a main navigation tab. Preserve branding, colours, light and dark themes, icons, booking journeys, and the three-stage Partner onboarding. Change an existing screen only when the ticket requires it.

## Financial transactions

Use the existing handlers in `app/Services/CommercialTransactionService.php`, `app/Services/PaymentService.php`, and `app/Http/Controllers/WebhookController.php`.

- Lock wallets and related rows inside a database transaction.
- Idempotency keys must reject a conflicting payload.
- Payout reservation is not provider settlement. Uncertain provider results stay pending until authoritative reconciliation.
- Refunds compensate. They do not delete the original ledger row.
- Payment callbacks require a valid signature and matching amount and currency.
- Do not call live Paystack, move production wallet balances, or run production migrations unless the ticket explicitly authorizes that environment.

## Database testing

Routine tests use the restricted local account `ogadriver_test_runner` on `127.0.0.1`. Disposable database names must match `ogadriver_test_*`. Credentials live only in gitignored `.env.testing.local`.

Do not use the database root account. Do not recreate the test account unless it is missing and the owner asks. Do not read ordinary development or production financial records. PHPUnit's default suite is sqlite memory (`phpunit.xml`) and is not a substitute for the MariaDB concurrency harness in `tests/Concurrency/phase062a_laravel_mariadb_harness.php`.

## Testing and evidence

Do not weaken a valid assertion to make a run pass. Do not treat a commit or a push as acceptance.

For each ticket: verify the baseline, inspect the current source, implement only the approved scope, run the applicable tests, review the diff, and export the command output. Record branch, commit, test counts, assertions, failures, skips, duration, and environment.

## Git and deployment

Work on the existing feature branch unless the owner names another. Keep commits focused. Do not mix generated bundles, APKs, IDE caches, or credentials into a product commit.

Do not deploy because a branch was pushed. Do not run production migrations, real payments, or commercial-fee activation as part of a coding session unless that is the assigned and approved work.

Do not commit:

- `.env`, `.env.testing.local`, or any live secret.
- `mobile/.idea/` and `.zcode/`.
- `mobile/temp_verify/`, `backend/frontend/temp_routes.json`.
- APK binaries. Download routes in `routes/web.php` still read `public/downloads/OgaDriver-Partner.apk` and `public/downloads/OgaDriver-Hirer.apk`. Replacing that distribution requires an owner-approved plan that keeps `/download/partner` and `/download/hirer` working.

Local recovery tags may be created. Do not push tags, force-push, or rewrite history unless the owner explicitly asks.
