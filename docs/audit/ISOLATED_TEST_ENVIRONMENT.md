# Isolated Test Environment
- **Configuration (`phpunit.xml`):** `APP_ENV=testing`, `DB_CONNECTION=sqlite`, `DB_DATABASE=:memory:`, `QUEUE_CONNECTION=sync`, `CACHE_STORE=array`, `MAIL_MAILER=array`, `BROADCAST_CONNECTION=null`.
- **Safeguards:** All tests use `RefreshDatabase` against in-memory SQLite (`:memory:`), synthetic accounts (`User::factory()`), `Storage::fake('local')`, and mocked provider config (`services.paystack.secret_key`). Production MySQL and live gateways are never touched.
- **MySQL Concurrency Note:** SQLite `:memory:` validates transaction/rollback/logic correctness; full MySQL `InnoDB` `SELECT ... FOR UPDATE` multi-session lock contention testing remains required on an isolated MySQL staging instance before production release.
