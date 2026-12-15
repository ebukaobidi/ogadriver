import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { validateCommercialQuote } from '../utils/commercialHelpers.js';

const root = process.cwd();

test('DriverJobsScreen wires handleAcceptOffer to openContextualPayment, validates quotes, and continues free actions', () => {
  const src = fs.readFileSync(path.join(root, 'mobile/src/screens/driver/DriverJobsScreen.js'), 'utf8');
  assert.match(src, /import \{ validateCommercialQuote \} from '\.\.\/\.\.\/utils\/commercialHelpers'/);
  assert.match(src, /validation\.reason === 'NO_CHARGE_REQUIRED'/);
  assert.match(src, /await executeCommercialAction\(ctx\)/);
  assert.match(src, /await openContextualPayment\('direct_contract_acceptance'/);
  assert.match(src, /savePendingCommercialAction\(pendingActionContext, accountId\)/);
});

test('authService.logout clears account-scoped pending commercial action context', () => {
  const apiSrc = fs.readFileSync(path.join(root, 'mobile/src/api/api.js'), 'utf8');
  assert.match(apiSrc, /ogadriver_pending_commercial_active_account/);
  assert.match(apiSrc, /ogadriver_pending_commercial_action_/);
});

test('vite.config.js enforces NetworkOnly for sensitive API, admin, wallet, and document routes', () => {
  const viteSrc = fs.readFileSync(path.join(root, 'backend/frontend/vite.config.js'), 'utf8');
  assert.match(viteSrc, /storage\\\/driver-documents/);
  assert.match(viteSrc, /handler: 'NetworkOnly'/);
  assert.match(viteSrc, /theme_color: '#008751'/);
});

test('validateCommercialQuote distinguishes NO_CHARGE_REQUIRED from invalid quotes', () => {
  const free = validateCommercialQuote({
    currency: 'NGN',
    charge_kobo: 0,
    wallet_balance_kobo: 0,
    min_deposit_kobo: 500000,
    fee_enabled: false,
  });
  assert.equal(free.valid, false);
  assert.equal(free.reason, 'NO_CHARGE_REQUIRED');

  const malformed = validateCommercialQuote({ currency: 'NGN', fee_enabled: true, charge_kobo: '15000' });
  assert.equal(malformed.valid, false);
  assert.equal(malformed.reason, 'INVALID_KOBO_VALUES');

  const expired = validateCommercialQuote({
    currency: 'NGN',
    fee_enabled: true,
    eligible: true,
    charge_kobo: 15000,
    wallet_balance_kobo: 20000,
    min_deposit_kobo: 500000,
    expires_at: '2020-01-01T00:00:00Z',
  });
  assert.equal(expired.valid, false);
  assert.equal(expired.reason, 'QUOTE_EXPIRED');

  const ineligible = validateCommercialQuote({
    currency: 'NGN',
    fee_enabled: true,
    eligible: false,
    charge_kobo: 15000,
    wallet_balance_kobo: 20000,
    min_deposit_kobo: 500000,
  });
  assert.equal(ineligible.valid, false);
  assert.equal(ineligible.reason, 'INELIGIBLE_ACTION');

  const accountMismatch = validateCommercialQuote(
    {
      currency: 'NGN',
      fee_enabled: true,
      eligible: true,
      account_id: '42',
      charge_kobo: 15000,
      wallet_balance_kobo: 20000,
      min_deposit_kobo: 500000,
    },
    { accountId: '99' }
  );
  assert.equal(accountMismatch.valid, false);
  assert.equal(accountMismatch.reason, 'ACCOUNT_MISMATCH');
});
