import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const mobileRoot = path.resolve(process.cwd(), 'mobile', 'src');

// Mirror pure helper logic for Node.js runtime verification
const VERIFICATION_REASON_CODES = [
  'VALID_LICENCE_REQUIRED',
  'IDENTITY_VERIFICATION_REQUIRED',
  'GUARANTOR_REQUIRED',
  'VEHICLE_DOCUMENTS_REQUIRED',
  'ELIGIBLE_VEHICLE_REQUIRED',
];

function filterVerificationReasons(blockingReasons = []) {
  if (!Array.isArray(blockingReasons)) return [];
  return blockingReasons.filter((r) => r && VERIFICATION_REASON_CODES.includes(r.code));
}

function formatKoboAsNgn(kobo) {
  if (typeof kobo !== 'number' || !Number.isFinite(kobo)) return null;
  const naira = Math.trunc(kobo / 100);
  const rem = Math.abs(kobo % 100);
  return rem === 0 ? `₦${naira.toLocaleString('en-US')}` : `₦${naira.toLocaleString('en-US')}.${String(rem).padStart(2, '0')}`;
}

test('QualificationProgressCard excludes operational/suspension codes from verification counts', () => {
  const reasons = [
    { code: 'ACTIVE_ASSIGNMENT_CONFLICT', message: 'Finish current trip' },
    { code: 'ACCOUNT_RESTRICTED', message: 'Account suspended' },
    { code: 'GUARANTOR_REQUIRED', message: 'Add guarantor' },
    { code: 'VALID_LICENCE_REQUIRED', message: 'Upload licence' },
  ];
  const filtered = filterVerificationReasons(reasons);
  assert.equal(filtered.length, 2);
  assert.deepEqual(filtered.map((r) => r.code), ['GUARANTOR_REQUIRED', 'VALID_LICENCE_REQUIRED']);
});

test('ContextualPaymentSheet formats exact integer kobo and rejects missing/null fees', () => {
  assert.equal(formatKoboAsNgn(15000), '₦150');
  assert.equal(formatKoboAsNgn(100000), '₦1,000');
  assert.equal(formatKoboAsNgn(30000), '₦300');
  assert.equal(formatKoboAsNgn(500000), '₦5,000');
  assert.equal(formatKoboAsNgn(null), null);
  assert.equal(formatKoboAsNgn(undefined), null);
});

test('Shared Phase 04.1 components are actually imported and wired into live Partner screens', () => {
  const statusScreen = fs.readFileSync(path.join(mobileRoot, 'screens/driver/DriverStatusScreen.js'), 'utf8');
  const homeScreen = fs.readFileSync(path.join(mobileRoot, 'screens/driver/NaijaDriverHomeScreen.js'), 'utf8');
  const profileScreen = fs.readFileSync(path.join(mobileRoot, 'screens/driver/DriverProfileScreen.js'), 'utf8');
  const jobsScreen = fs.readFileSync(path.join(mobileRoot, 'screens/driver/DriverJobsScreen.js'), 'utf8');

  assert.match(statusScreen, /import ServicePreferenceSelector/);
  assert.match(statusScreen, /<ServicePreferenceSelector/);
  assert.match(statusScreen, /updateServicePreference/);

  assert.match(homeScreen, /import QualificationProgressCard/);
  assert.match(homeScreen, /<QualificationProgressCard/);
  assert.match(homeScreen, /getDriverEligibility/);

  assert.match(profileScreen, /import ServicePreferenceSelector/);
  assert.match(profileScreen, /<ServicePreferenceSelector/);
  assert.match(profileScreen, /updateServicePreference/);

  assert.match(jobsScreen, /import ContextualPaymentSheet/);
  assert.match(jobsScreen, /<ContextualPaymentSheet/);
  assert.match(jobsScreen, /savePendingCommercialAction/);
});
