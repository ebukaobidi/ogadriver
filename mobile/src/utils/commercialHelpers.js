/**
 * Pure commercial & verification helpers (Phase 06.1).
 * Imported directly by both React Native components and Node.js automated tests.
 */

export const VERIFICATION_REASON_CODES = [
  'VALID_LICENCE_REQUIRED',
  'IDENTITY_VERIFICATION_REQUIRED',
  'GUARANTOR_REQUIRED',
  'VEHICLE_DOCUMENTS_REQUIRED',
  'ELIGIBLE_VEHICLE_REQUIRED',
];

export function filterVerificationReasons(blockingReasons = []) {
  if (!Array.isArray(blockingReasons)) return [];
  return blockingReasons.filter((r) => r && VERIFICATION_REASON_CODES.includes(r.code));
}

export function formatKoboAsNgn(kobo) {
  if (!Number.isSafeInteger(kobo) || kobo < 0) return null;
  const naira = Math.trunc(kobo / 100);
  const rem = kobo % 100;
  return rem === 0
    ? `₦${naira.toLocaleString('en-US')}`
    : `₦${naira.toLocaleString('en-US')}.${String(rem).padStart(2, '0')}`;
}

/**
 * Strictly validates an authoritative commercial quote from the backend.
 * Returns one of the canonical Phase 06.1 outcomes:
 *   INVALID_QUOTE | QUOTE_EXPIRED | INELIGIBLE_ACTION | ACCOUNT_MISMATCH |
 *   OPPORTUNITY_MISMATCH | FEATURE_DISABLED | NO_CHARGE_REQUIRED |
 *   EXISTING_ENTITLEMENT | INSUFFICIENT_BALANCE | CONFIRMATION_REQUIRED
 */
export function validateCommercialQuote(quote, expected = {}) {
  if (!quote || typeof quote !== 'object') {
    return { valid: false, outcome: 'INVALID_QUOTE', reason: 'QUOTE_MISSING' };
  }
  if (quote.currency !== 'NGN') {
    return { valid: false, outcome: 'INVALID_QUOTE', reason: 'UNSUPPORTED_CURRENCY' };
  }
  if (typeof quote.fee_enabled !== 'boolean') {
    return { valid: false, outcome: 'INVALID_QUOTE', reason: 'MISSING_FEATURE_GATE_STATE' };
  }
  if (typeof quote.eligible !== 'boolean') {
    return { valid: false, outcome: 'INVALID_QUOTE', reason: 'MISSING_ELIGIBILITY_STATE' };
  }
  if (quote.eligible === false) {
    return { valid: false, outcome: 'INELIGIBLE_ACTION', reason: 'INELIGIBLE_ACTION' };
  }
  if (quote.expires_at !== undefined && quote.expires_at !== null) {
    const expMs = Date.parse(quote.expires_at);
    if (!Number.isFinite(expMs) || Date.now() > expMs) {
      return { valid: false, outcome: 'QUOTE_EXPIRED', reason: 'QUOTE_EXPIRED' };
    }
  }
  if (expected.accountId) {
    if (!quote.account_id || String(quote.account_id) !== String(expected.accountId)) {
      return { valid: false, outcome: 'ACCOUNT_MISMATCH', reason: 'ACCOUNT_MISMATCH' };
    }
  }
  if (expected.opportunityId) {
    if (!quote.opportunity_id || String(quote.opportunity_id) !== String(expected.opportunityId)) {
      return { valid: false, outcome: 'OPPORTUNITY_MISMATCH', reason: 'OPPORTUNITY_MISMATCH' };
    }
  }
  if (
    !Number.isSafeInteger(quote.charge_kobo) ||
    quote.charge_kobo < 0 ||
    !Number.isSafeInteger(quote.wallet_balance_kobo) ||
    quote.wallet_balance_kobo < 0 ||
    !Number.isSafeInteger(quote.min_deposit_kobo) ||
    quote.min_deposit_kobo <= 0
  ) {
    return { valid: false, outcome: 'INVALID_QUOTE', reason: 'INVALID_KOBO_VALUES' };
  }
  if (quote.already_active === true) {
    return { valid: true, outcome: 'EXISTING_ENTITLEMENT', reason: 'EXISTING_ENTITLEMENT', sufficientBalance: true };
  }
  if (quote.fee_enabled === false) {
    return { valid: true, outcome: 'FEATURE_DISABLED', reason: 'NO_CHARGE_REQUIRED', sufficientBalance: true };
  }
  if (quote.charge_kobo === 0) {
    return { valid: true, outcome: 'NO_CHARGE_REQUIRED', reason: 'NO_CHARGE_REQUIRED', sufficientBalance: true };
  }
  if (quote.wallet_balance_kobo < quote.charge_kobo) {
    return { valid: true, outcome: 'INSUFFICIENT_BALANCE', reason: 'INSUFFICIENT_BALANCE', sufficientBalance: false };
  }
  return {
    valid: true,
    outcome: 'CONFIRMATION_REQUIRED',
    reason: 'CONFIRMATION_REQUIRED',
    sufficientBalance: true,
  };
}
