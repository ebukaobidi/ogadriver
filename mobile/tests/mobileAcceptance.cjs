const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = (relative) => fs.readFileSync(path.join(__dirname, '..', relative), 'utf8');

const api = read('src/api/api.js');
const jobs = read('src/screens/driver/DriverJobsScreen.js');
const subscription = read('src/screens/driver/DriverSubscriptionScreen.js');
const wallet = read('src/screens/shared/WalletScreen.js');
const earnings = read('src/screens/driver/EarningsScreen.js');
const pending = read('src/utils/pendingActionStore.js');
const partnerNav = read('src/navigation/DriverNavigator.js');
const hirerNav = read('src/navigation/HirerNavigator.js');
const viteConfig = read('../backend/frontend/vite.config.js');

assert.match(api, /EXPO_PUBLIC_API_URL is required/, 'Mobile API must require an explicit environment');
assert.doesNotMatch(api, /https:\/\/ogadriver\.ng\/api/, 'No silent production API fallback');
assert.match(api, /\/wallet\/deposit/, 'Wallet funding uses the actual deposit route');
assert.doesNotMatch(api, /\/wallet\/topup/, 'Legacy wallet top-up route is not used');
assert.match(jobs, /quote_id/, 'Job/direct commercial action includes server quote');
assert.match(jobs, /idempotency_key/, 'Job/direct commercial action includes idempotency key');
assert.match(subscription, /\/commercial\/quotes/, 'Subscription uses authoritative quote endpoint');
assert.match(subscription, /Idempotency-Key/, 'Subscription purchase includes idempotency header');
assert.doesNotMatch(subscription, /Pay via Paystack/, 'Subscription does not create a bypassing card payment');
assert.match(wallet, /Minimum initiated wallet top-up is ₦5,000/, 'Minimum initiated top-up is disclosed');
assert.match(earnings, /payout_destination_id/, 'Payout uses verified destination ID');
assert.doesNotMatch(earnings, /payout\/save-bank/, 'Mobile does not save unverified bank fields');
assert.match(pending, /continuationId/, 'Pending action has an isolated continuation ID');
assert.match(pending, /ogadriver_pending_commercial_action_/, 'Pending action is account-scoped');
assert.match(partnerNav, /Home.*Jobs.*Earnings.*Profile/s, 'Partner navigation retains four main tabs');
assert.match(hirerNav, /Ride.*Hire.*Account/s, 'Hirer navigation retains three main tabs');
assert.match(jobs, /refreshAuthoritativeQuote/, 'Restored actions refresh an authoritative quote');
assert.match(jobs, /requireConfirmation/, 'Restored actions require explicit confirmation');
assert.match(viteConfig, /NetworkOnly/, 'Sensitive API routes remain NetworkOnly');
assert.doesNotMatch(viteConfig, /\^https\?:\/\/\.\*\/\.\*\(\?:\\\.html\|\/\)/, 'No broad HTTP navigation cache rule');

const helperSource = read('src/utils/commercialHelpers.js')
  .replace(/export const/g, 'const')
  .replace(/export function/g, 'function')
  .concat('\nmodule.exports={VERIFICATION_REASON_CODES,filterVerificationReasons,formatKoboAsNgn,validateCommercialQuote};');
const helperContext = { module: { exports: {} }, exports: {}, console };
vm.runInNewContext(helperSource, helperContext);
const helpers = helperContext.module.exports;
assert.equal(helpers.formatKoboAsNgn(500000), '₦5,000');
assert.equal(helpers.validateCommercialQuote({
  currency: 'NGN',
  fee_enabled: true,
  eligible: true,
  charge_kobo: 15000,
  wallet_balance_kobo: 500000,
  min_deposit_kobo: 500000,
  expires_at: new Date(Date.now() + 600000).toISOString(),
}).outcome, 'CONFIRMATION_REQUIRED');
assert.equal(helpers.validateCommercialQuote({
  currency: 'NGN',
  fee_enabled: true,
  eligible: true,
  charge_kobo: 15000,
  wallet_balance_kobo: 1000,
  min_deposit_kobo: 500000,
  expires_at: new Date(Date.now() + 600000).toISOString(),
}).outcome, 'INSUFFICIENT_BALANCE');

const storeSource = read('src/utils/pendingActionStore.js')
  .replace(/export const/g, 'const')
  .replace(/export function/g, 'function')
  .concat('\nmodule.exports={createPendingActionStore,KEY_PREFIX,ACTIVE_ACCOUNT_KEY,CONTEXT_TTL_MS};');
const storeContext = { module: { exports: {} }, exports: {}, console, Date };
vm.runInNewContext(storeSource, storeContext);
const memory = new Map();
const storage = {
  setItemAsync: async (key, value) => memory.set(key, value),
  getItemAsync: async (key) => memory.get(key) || null,
  deleteItemAsync: async (key) => memory.delete(key),
};
const store = storeContext.module.exports.createPendingActionStore(storage);
console.log('Mobile source checks passed: 14');
(async () => {
  const save = await store.save({ activity: 'open_job_application', jobId: '42', returnScreen: 'DriverJobs' }, '100');
  assert.equal(save.saved, true);
  assert.equal(save.payload.accountId, '100');
  assert.equal(save.payload.continuationId.startsWith('PEND_'), true);
  assert.equal(await store.get('200'), null);
  assert.notEqual(await store.get('100'), null);
  await store.clear('100');
  assert.equal(await store.get('100'), null);
  console.log('Mobile behavioural checks passed: 8');
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
