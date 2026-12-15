# Ticket F01-C — Closure Report & Restricted MariaDB Provisioning Procedure
Generated: 2026-12-14 13:18:15

## 1. Completed Engineering Closures
- **Positive Direct Contract Allowlist (`CommercialTransactionService::DIRECT_CONTRACT_BOOKING_MODES`):** Only `direct`, `direct_hire`, `direct_offer`, and `hire_contract` are accepted; unsupported modes return `422 NOT_A_DIRECT_CONTRACT`. Unassigned private offers (`driver_id = null`) return `403 OFFER_RECIPIENT_REQUIRED`.
- **Driver-Level Serialization Lock:** Acquired `Driver::where('id', $driver->id)->lockForUpdate()->first()` inside `DB::transaction()` before evaluating mutable qualification and schedule conflicts.
- **Post-Commit Side Effects:** `BookingController::acceptBooking()` updates `driver.job_status = 'hired'` and dispatches `BookingStatusUpdated` strictly after commit and ONLY when `idempotent_replay === false`.
- **Authoritative Service Preferences:** `issueQuote()` now always evaluates persisted preferences (`null` override).
- **Verified PHPUnit Suite:** **`OK (49 tests, 259 assertions, 25.124s)`** (`0` failures, `0` errors) — including executed `F01-13` (revoked qualification) and `F01-15` (missing/invalid wallet).

## 2. One-Time Owner Restricted MariaDB Provisioning Procedure (Section 2)
Run once in XAMPP MySQL/MariaDB (`127.0.0.1:3306`) as administrator to provision a restricted test user that CANNOT access `ogadriver` or production schemas:

```sql
CREATE USER 'ogadriver_test_runner'@'127.0.0.1' IDENTIFIED BY '<GENERATE_STRONG_LOCAL_PASSWORD>';
GRANT ALL PRIVILEGES ON `ogadriver\_test\_%`.* TO 'ogadriver_test_runner'@'127.0.0.1';
FLUSH PRIVILEGES;
```

Then store credentials in gitignored `.env.testing.local`:
```env
TEST_DB_HOST=127.0.0.1
TEST_DB_PORT=3306
TEST_DB_USERNAME=ogadriver_test_runner
TEST_DB_PASSWORD=<GENERATE_STRONG_LOCAL_PASSWORD>
```

Multi-process MariaDB `FIN-03/04/05/06/12` execution under the restricted account remains **BLOCKED** pending owner confirmation of the above provisioning. Production fee gates remain `false`.
