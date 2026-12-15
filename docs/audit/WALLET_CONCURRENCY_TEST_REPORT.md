# Wallet Concurrency Test Report
- `WalletController::requestPayout()` and `LoyaltyService` use `DB::transaction()` + `lockForUpdate()`.
- **Testing Status:** Transaction logic and overspend protection verified under SQLite `:memory:`; true multi-connection MySQL InnoDB lock contention testing is flagged in `REMAINING_RELEASE_BLOCKERS.md` for an isolated MySQL staging database.
