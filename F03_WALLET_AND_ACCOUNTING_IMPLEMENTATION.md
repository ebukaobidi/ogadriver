# F03 Wallet and Accounting Implementation

## Baseline
- Branch: `feature/awesome‑thing`
- Baseline commit: `fb766ec70389c14914bdcfad717c56812afa481a`
- The existing XAMPP MariaDB process was stopped at initial inspection and was started locally for testing only.
- Restricted MariaDB account: `ogadriver_test_runner@127.0.0.1`

## Wallet semantics
- `balance`: total wallet balance.
- `available_balance`: immediately eligible available funds before restricted/reserved amounts.
- `escrow_balance`: existing escrow field; excluded from available-funds calculations.
- `reserved_balance`: payout reservations added by F03.
- `restricted_balance`: explicitly restricted funds not eligible for payout.
- Withdrawable balance: available balance minus restricted balance and any other existing reserved/escrow holds.

Existing customer, subscription, wallet-transfer and purchase behavior was preserved. No historical balance was reclassified.

## Implemented changes
- Exact-kobo wallet funding credits in `PaymentService::creditWallet()`.
- Duplicate deposit protection using the payment reference and deposit transaction lookup.
- Wallet freeze/currency/status validation.
- F3 migration adds additive wallet status and reserve/restriction fields, settlement fields and payout provider fields.
- Public wallet and driver payout reservation endpoints now route through `CommercialTransactionService::executePayoutReservation()`.
- Payout reservations reduce total and available balances exactly and track `reserved_balance`.
- Refund execution rejects uncertain, pending, payout, withdrawal and ordinary credit transactions.
- Payout reconciliation validates payout category, provider reference, amount and currency.
- Confirmed failure releases reserved funds exactly once; confirmed success clears reservation exactly once.

## Production source
- `app/Services/PaymentService.php`
- `app/Services/CommercialTransactionService.php`
- `app/Http/Controllers/WebhookController.php`
- `app/Http/Controllers/Api/PaymentController.php`
- `app/Http/Controllers/Api/WalletController.php`
- `app/Http/Controllers/Api/DriverPayoutController.php`
- `app/Models/Wallet.php`
- `app/Models/Transaction.php`
- `app/Models/Payment.php`
- `app/Models/DriverPayout.php`
- `database/migrations/2026_12_15_020000_add_f03_financial_integrity_fields.php`
