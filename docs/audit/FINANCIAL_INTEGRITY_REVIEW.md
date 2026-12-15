# Financial Integrity Review

- **Fixed Concurrency Vulnerability (`WalletController::requestPayout()`):** Wrapped balance check, debit (`balance` + `available_balance`), and transaction creation inside `DB::transaction()` with `Wallet::where('user_id', $user->id)->lockForUpdate()->first()`. Failed transfers atomically credit back both balances and mark the withdrawal transaction `failed`.
- **Hardened Loyalty Concurrency (`LoyaltyService.php`):** Wrapped `awardPoints()` and `redeemPoints()` in `DB::transaction()` with `lockForUpdate()`.
- **No Production Balances Modified:** All historical wallet balances and entitlements remain untouched.
