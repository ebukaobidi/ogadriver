# Exact Monetary Representation Specification (Phase 02B)
Generated: 2026-12-13 17:43:15

## Authoritative Implementation
- **Class:** `App\Support\Money` (`app/Support/Money.php`).
- **Currency:** `NGN` (`Money::CURRENCY`).
- **Minor Unit:** Integer Kobo (`100` kobo = `1.00` NGN).
- **Zero Float Arithmetic:** `Money::toKobo()` parses decimal strings directly with half-up rounding on the 3rd decimal digit, eliminating IEEE-754 drift.
- **Serialization:** APIs return both integer `*_kobo` fields and exact decimal strings (`Money::koboToDecimalString()`).
- **Verification:** Covered by `Phase02BConsolidationTest::test_money_helper_exact_kobo_precision_without_float_drift`.
