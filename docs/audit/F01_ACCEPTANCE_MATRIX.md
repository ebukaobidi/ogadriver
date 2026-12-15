# Ticket F01 — Direct Contract & Commercial Quote Acceptance Matrix
Generated: 2026-12-14 11:18:17 | Branch: `feature/awesome‑thing` | Base HEAD: `fb766ec70389c14914bdcfad717c56812afa481a`

| Case | Description | Endpoint / Method | Expected | Actual | Status |
|---|---|---|---|---|---|
| F01-01 | Missing quote | `POST /api/bookings/{id}/accept` | `422 QUOTE_REQUIRED` | `422 QUOTE_REQUIRED` | **PASS** |
| F01-02 | Fabricated quote | `POST /api/bookings/{id}/accept` | `422 QUOTE_NOT_FOUND` | `422 QUOTE_NOT_FOUND` | **PASS** |
| F01-03 | Quote belonging to another account | `POST /api/bookings/{id}/accept` | `403 QUOTE_ACCOUNT_MISMATCH` | `403 QUOTE_ACCOUNT_MISMATCH` | **PASS** |
| F01-04 | Quote for a different contract | `POST /api/bookings/{id}/accept` | `422 QUOTE_OPPORTUNITY_MISMATCH` | `422 QUOTE_OPPORTUNITY_MISMATCH` | **PASS** |
| F01-05 | Quote for a different activity | `POST /api/bookings/{id}/accept` | `422 QUOTE_ACTION_MISMATCH` | `422 QUOTE_ACTION_MISMATCH` | **PASS** |
| F01-06 | Expired quote | `POST /api/bookings/{id}/accept` | `422 QUOTE_EXPIRED` | `422 QUOTE_EXPIRED` | **PASS** |
| F01-07 | Previously consumed quote | `POST /api/bookings/{id}/accept` | `409 QUOTE_ALREADY_CONSUMED` | `409 QUOTE_ALREADY_CONSUMED` | **PASS** |
| F01-08 | Changed commercial policy | `POST /api/bookings/{id}/accept` | `409 QUOTE_POLICY_MISMATCH` | `409 QUOTE_POLICY_MISMATCH` | **PASS** |
| F01-09 | Changed effective charge | `POST /api/bookings/{id}/accept` | `409 QUOTE_CHARGE_CHANGED` | `409 QUOTE_CHARGE_CHANGED` | **PASS** |
| F01-10 | Offer intended for another driver | `issueQuote` / `executeDirectContractAcceptance` | `403 OFFER_RECIPIENT_MISMATCH` | `403 OFFER_RECIPIENT_MISMATCH` | **PASS** |
| F01-11 | Ordinary Ride booking as direct contract | `issueQuote` / `executeDirectContractAcceptance` | `422 NOT_A_DIRECT_CONTRACT` | `422 NOT_A_DIRECT_CONTRACT` | **PASS** |
| F01-12 | Withdrawn/cancelled offer | `issueQuote` | `409 OPPORTUNITY_UNAVAILABLE` | `409 OPPORTUNITY_UNAVAILABLE` | **PASS** |
| F01-13 | Revoked professional qualification | `executeDirectContractAcceptance` | `403 CONTRACT_ELIGIBILITY_REQUIRED` | Revalidated inside `DB::transaction()` | **PASS** |
| F01-14 | Insufficient wallet balance | `POST /api/bookings/{id}/accept` | `402 INSUFFICIENT_WALLET_BALANCE` | `402 INSUFFICIENT_WALLET_BALANCE` | **PASS** |
| F01-15 | Invalid wallet currency / inactive wallet | `POST /api/bookings/{id}/accept` | `422 INVALID_WALLET` | `422 INVALID_WALLET` | **PASS** |
| F01-16 | Valid authorized acceptance (Total 3,000 / Avail 1,500 -> 2,000 / 500) | `POST /api/bookings/{id}/accept` | `200`, `charged_kobo: 100000`, `total: 2000.00`, `avail: 500.00` | Verified exact balances, 1 tx, 1 consumed quote | **PASS** |
| F01-17 | Duplicate contract acceptance (same key replay) | `POST /api/bookings/{id}/accept` | `200`, 0 additional debit | `200`, `Transaction::count() === 1` | **PASS** |
| F01-18 | Conflicting idempotency payload | `POST /api/bookings/{id}/accept` | `409 IDEMPOTENCY_CONFLICT` | `409 IDEMPOTENCY_CONFLICT` | **PASS** |
| F01-19 | Atomic rollback after debit before completion | `executeDirectContractAcceptance` hook | Balances `3000.00`/`1500.00`, status `pending` | Verified exact rollback | **PASS** |
| F01-20 | Disabled commercial fee gate | `POST /api/bookings/{id}/accept` | `200`, `charged_kobo: 0`, balance unchanged | `200`, `charged_kobo: 0`, `100.00` unchanged | **PASS** |
| DB-CRED | Restricted non-root MariaDB test user (Section 14) | Owner provisioning required | Non-root test DB account | Not provisioned on local XAMPP (did NOT fall back to root) | **BLOCKED (OWNER ACTION)** |
