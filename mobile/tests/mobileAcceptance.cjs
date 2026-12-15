const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = (relative) => fs.readFileSync(path.join(__dirname, '..', relative), 'utf8');

const api = read('src/api/api.js');
const jobs = read('src/screens/driver/DriverJobsScreen.js');
const subscription = read('src/screens/driver/DriverSubscriptionScreen.js');
const wallet = read('src/screens/shared/WalletScreen.js');
const earnings = read('src/screens/driver/EarningsScreen.js');
const pending = read('src/utils/pendingActionStore.js');
const partnerNav = read('src/navigation/DriverNavigator.js');
const hirerNav = read('src/navigation/HirerNavigator.js');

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

console.log('Mobile acceptance source checks passed: 14');
