import test from 'node:test';
import assert from 'node:assert/strict';
import { createPendingActionStore } from '../utils/pendingActionStore.js';
import { validateCommercialQuote } from '../utils/commercialHelpers.js';

function makeAsyncStorage(shouldFailWrite = false) {
  const map = new Map();
  return {
    async setItemAsync(k, v) {
      if (shouldFailWrite) throw new Error('Disk full');
      map.set(k, v);
    },
    async getItemAsync(k) {
      return map.has(k) ? map.get(k) : null;
    },
    async deleteItemAsync(k) {
      map.delete(k);
    },
  };
}

test('Production pendingActionStore uses Storage.*Async, isolates Account A from Account B, and clears on logout', async () => {
  const storage = makeAsyncStorage();
  const store = createPendingActionStore(storage);

  // Reject missing accountId
  const missingAcct = await store.save({ activity: 'open_job_application', jobId: '10' }, null);
  assert.equal(missingAcct.saved, false);
  assert.equal(missingAcct.reason, 'MISSING_ACCOUNT_OR_ACTIVITY');

  // Save for Account A
  const saved = await store.save(
    { activity: 'open_job_application', jobId: '10', returnScreen: 'DriverJobs' },
    'acct-A'
  );
  assert.equal(saved.saved, true);

  // Account B cannot retrieve Account A's context
  const forB = await store.get('acct-B');
  assert.equal(forB, null);

  // Account A retrieves its own context
  const forA = await store.get('acct-A');
  assert.equal(forA.jobId, '10');
  assert.equal(forA.accountId, 'acct-A');

  // Clear (logout) removes context
  await store.clear();
  assert.equal(await store.get('acct-A'), null);
});

test('Production pendingActionStore surfaces storage write failure instead of returning saved=true', async () => {
  const failingStorage = makeAsyncStorage(true);
  const store = createPendingActionStore(failingStorage);
  const res = await store.save({ activity: 'open_job_application', jobId: '10' }, 'acct-A');
  assert.equal(res.saved, false);
  assert.equal(res.reason, 'STORAGE_WRITE_FAILED');
});

test('Production validateCommercialQuote covers all canonical Phase 06.1 outcomes', () => {
  const base = {
    currency: 'NGN',
    fee_enabled: true,
    eligible: true,
    account_id: '42',
    opportunity_id: '77',
    charge_kobo: 15000,
    wallet_balance_kobo: 20000,
    min_deposit_kobo: 500000,
    expires_at: '2099-01-01T00:00:00Z',
  };

  assert.equal(validateCommercialQuote(null).outcome, 'INVALID_QUOTE');
  assert.equal(validateCommercialQuote({ ...base, eligible: undefined }).outcome, 'INVALID_QUOTE');
  assert.equal(validateCommercialQuote({ ...base, eligible: false }).outcome, 'INELIGIBLE_ACTION');
  assert.equal(validateCommercialQuote({ ...base, expires_at: '2020-01-01T00:00:00Z' }).outcome, 'QUOTE_EXPIRED');
  assert.equal(validateCommercialQuote(base, { accountId: '99' }).outcome, 'ACCOUNT_MISMATCH');
  assert.equal(validateCommercialQuote(base, { opportunityId: '88' }).outcome, 'OPPORTUNITY_MISMATCH');
  assert.equal(validateCommercialQuote({ ...base, already_active: true }).outcome, 'EXISTING_ENTITLEMENT');
  assert.equal(validateCommercialQuote({ ...base, fee_enabled: false }).outcome, 'FEATURE_DISABLED');
  assert.equal(validateCommercialQuote({ ...base, charge_kobo: 0 }).outcome, 'NO_CHARGE_REQUIRED');
  assert.equal(validateCommercialQuote({ ...base, wallet_balance_kobo: 10000 }).outcome, 'INSUFFICIENT_BALANCE');
  assert.equal(validateCommercialQuote(base, { accountId: '42', opportunityId: '77' }).outcome, 'CONFIRMATION_REQUIRED');
});
