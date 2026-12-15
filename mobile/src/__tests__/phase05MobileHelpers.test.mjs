import test from 'node:test';
import assert from 'node:assert/strict';
import {
  filterVerificationReasons,
  formatKoboAsNgn,
  validateCommercialQuote,
} from '../utils/commercialHelpers.js';

test('Actual production filterVerificationReasons excludes operational/suspension codes', () => {
  const filtered = filterVerificationReasons([
    { code: 'ACTIVE_ASSIGNMENT_CONFLICT', message: 'Finish current trip' },
    { code: 'ACCOUNT_RESTRICTED', message: 'Account suspended' },
    { code: 'GUARANTOR_REQUIRED', message: 'Add guarantor' },
    { code: 'VALID_LICENCE_REQUIRED', message: 'Upload licence' },
  ]);
  assert.equal(filtered.length, 2);
  assert.deepEqual(filtered.map((r) => r.code), ['GUARANTOR_REQUIRED', 'VALID_LICENCE_REQUIRED']);
});

test('Actual production formatKoboAsNgn enforces safe non-negative integer kobo', () => {
  assert.equal(formatKoboAsNgn(15000), '₦150');
  assert.equal(formatKoboAsNgn(100000), '₦1,000');
  assert.equal(formatKoboAsNgn(500000), '₦5,000');
  assert.equal(formatKoboAsNgn(-100), null);
  assert.equal(formatKoboAsNgn(150.5), null);
  assert.equal(formatKoboAsNgn(null), null);
});

test('Actual production validateCommercialQuote rejects disabled, zero-charge, wrong-currency, and malformed quotes', () => {
  assert.equal(validateCommercialQuote(null).valid, false);
  assert.equal(
    validateCommercialQuote({
      currency: 'USD',
      charge_kobo: 15000,
      wallet_balance_kobo: 20000,
      min_deposit_kobo: 500000,
      fee_enabled: true,
    }).reason,
    'UNSUPPORTED_CURRENCY'
  );
  assert.equal(
    validateCommercialQuote({
      currency: 'NGN',
      charge_kobo: 0,
      wallet_balance_kobo: 20000,
      min_deposit_kobo: 500000,
      fee_enabled: false,
    }).reason,
    'NO_CHARGE_REQUIRED'
  );
  const validSufficient = validateCommercialQuote({
    currency: 'NGN',
    charge_kobo: 15000,
    wallet_balance_kobo: 20000,
    min_deposit_kobo: 500000,
    fee_enabled: true,
  });
  assert.equal(validSufficient.valid, true);
  assert.equal(validSufficient.sufficientBalance, true);
});
