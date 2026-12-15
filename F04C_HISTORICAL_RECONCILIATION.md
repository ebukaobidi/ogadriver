# F04-C Historical Reconciliation

The read-only command is:

`php artisan app:reconcile-financial-history --owner-confirm=approved [--json]`

It reports:
- wallet accounting inconsistencies
- duplicate and missing references
- unresolved payouts
- unlinked subscription payments
- ambiguous entitlements
- unclassified transactions
- refund linkage inconsistencies
- reserved/restricted discrepancies

The command performs no update or delete operation.
Synthetic tests verify owner confirmation and negative-balance detection.
