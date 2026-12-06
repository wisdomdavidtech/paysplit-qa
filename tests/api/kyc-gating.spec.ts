/**
 * VERIFICATION (KYC) GATING (Risk R4).
 * Oracle: PRD FR-04, FR-05, FR-06 ("every restricted action is checked by the backend",
 * "a user cannot bypass restrictions by sending a direct API request"), §9.5.
 * Technique: state-transition testing; money actions are attempted at EVERY KYC state.
 */
import {
  CATEGORY, completeKyc, createBeneficiary, createWallet, createRule, naira, setIncome, type TestUser,
} from '../../src/actors';
import { config } from '../../src/config';
import { fakeImageBytes, oversizedPng, syntheticPng } from '../../src/images';
import { expect, expectStatus, test } from '../fixtures';

const NOT_FOUND_BVN = '22234918239'; // the OpenAPI example; the sandbox answers IDENTITY_NOT_FOUND

async function expectMoneyActionsBlocked(u: TestUser, walletId: string) {
  const credit = await u.api.post('/salary-account/simulate-credit', { amount: 1_000_000 });
  expectStatus(credit, 403, 'receive salary');
  expect(credit.body.code).toBe('KYC_REQUIRED');

  const run = await u.api.post('/split-runs');
  expectStatus(run, 403, 'Run Now');
  expect(run.body.code).toBe('KYC_REQUIRED');

  const move = await u.api.post(`/wallets/${walletId}/move`, { amount: 100 });
  expectStatus(move, 403, 'move wallet funds');
  expect(move.body.code).toBe('KYC_REQUIRED');
}

test.describe('KYC gating: unverified users', () => {
  // Design note: "allowed" and "blocked" checks live in separate tests on purpose. When they were
  // combined, the beneficiary defect (BUG-017) stopped the test before the far more important
  // "money is blocked" assertions ran, so a security regression could have hidden behind it.
  test('TC-KYC-001 unverified user can configure income and wallets but cannot receive salary, run splits or move money @p1', async ({ sharedUnverifiedUser: u }) => {
    // Allowed before KYC (FR-06): configuration and viewing.
    expectStatus(await u.api.put('/setup/income', { employerName: 'QA Ltd', monthlyAmount: 1_000_000, paydayDay: 28 }), 200, 'set income');
    const w = await createWallet(u, 'Pre-KYC wallet');
    // Restricted before KYC: every money movement, checked server-side.
    await expectMoneyActionsBlocked(u, w.id);
  });

  test('TC-KYC-012 [BUG-017] unverified user can add a beneficiary (FR-06) @p2 @known-bug', async ({ sharedUnverifiedUser: u }) => {
    // FR-06 lists "add or edit Beneficiary details" among actions allowed before KYC approval;
    // only paying a beneficiary is restricted.
    expectStatus(
      await u.api.post('/beneficiaries', { bankCode: '044', accountNumber: '0123456789', categoryId: CATEGORY.familySupport }),
      201,
      'add beneficiary before KYC',
    );
  });

  test('TC-KYC-002 unverified user cannot create an ACTIVE split rule @p1', async ({ sharedUnverifiedUser: u }) => {
    const w = await createWallet(u, 'Gate');
    const r = await createRule(u, { priority: 1, method: 'percentage', value: 10, walletId: w.id, status: 'active' });
    expectStatus(r, 403);
    // The account is shared with other refused-action tests, so check what matters: no ACTIVE rule exists.
    const rules = (await u.api.get('/split-rules')).body.data as Array<{ status: string }>;
    expect(rules.filter((x) => x.status === 'active'), 'no active rule was created before KYC').toHaveLength(0);
  });

  test('TC-KYC-003 [BUG-005] unverified user can save a DRAFT (paused) split rule (FR-06) @p2 @known-bug', async ({ sharedUnverifiedUser: u }) => {
    const w = await createWallet(u, 'Draft');
    const r = await createRule(u, { priority: 1, method: 'percentage', value: 10, walletId: w.id, status: 'paused' });
    // FR-06: before KYC approval users may "create or edit draft split rules";
    // only activation / execution is restricted.
    expectStatus(r, 201, 'save a paused (draft) rule before KYC');
  });
});

test.describe('KYC gating: partial verification and step order', () => {
  test('TC-KYC-004 identity passed but liveness pending: money actions still blocked @p1', async ({ freshRegisteredUser: u }) => {
    expectStatus(await u.api.put('/kyc/profile', { countryCode: 'NG', phoneNumber: '+2348031234567' }), 200);
    expectStatus(await u.api.post('/kyc/identity/nigeria', { method: 'bvn', idNumber: config.sandboxBvn }), 200);
    const status = await u.api.get('/kyc/status');
    expect(status.body.kycStatus, 'KYC is not approved until liveness passes').not.toBe('approved');
    const w = await createWallet(u, 'Partial');
    await expectMoneyActionsBlocked(u, w.id);
    expect((await u.api.get('/salary-account')).body.status).not.toBe('active');
  });

  test('TC-KYC-005 liveness cannot be completed before identity verification @p1', async ({ sharedUnverifiedUser: u }) => {
    expectStatus(await u.api.put('/kyc/profile', { countryCode: 'NG', phoneNumber: '+2348031234567' }), 200);
    const live = await u.api.call('POST', '/kyc/liveness', {
      multipart: { selfie: { name: 'selfie.png', mimeType: 'image/png', buffer: syntheticPng() } },
    });
    expect(live.status, `liveness before identity must be refused: ${JSON.stringify(live.body)}`).toBeGreaterThanOrEqual(400);
    expect((await u.api.get('/kyc/status')).body.kycStatus).not.toBe('approved');
  });

  test('TC-KYC-006 malformed BVN/NIN values are rejected without consuming an attempt @p2', async ({ sharedUnverifiedUser: u }) => {
    expectStatus(await u.api.put('/kyc/profile', { countryCode: 'NG', phoneNumber: '+2348031234567' }), 200);
    for (const body of [
      { method: 'bvn', idNumber: '2222222222' }, // 10 digits
      { method: 'bvn', idNumber: '222222222222' }, // 12 digits
      { method: 'bvn', idNumber: 'ABCDEFGHIJK' }, // letters
      { method: 'nin', idNumber: '' },
      { method: 'passport', idNumber: config.sandboxBvn }, // wrong method for Nigeria
    ]) {
      const r = await u.api.post('/kyc/identity/nigeria', body);
      expectStatus(r, [400, 422], `identity ${JSON.stringify(body)}`);
    }
    const status = await u.api.get('/kyc/status');
    expect(status.body.steps.identity.attemptsRemaining, 'format errors must not burn verification attempts').toBe(3);
  });

  test('TC-KYC-007 identity attempts are limited: after 3 failures even a valid BVN is refused @p2', async ({ freshRegisteredUser: u }) => {
    expectStatus(await u.api.put('/kyc/profile', { countryCode: 'NG', phoneNumber: '+2348031234567' }), 200);
    for (let i = 0; i < 3; i++) {
      const r = await u.api.post('/kyc/identity/nigeria', { method: 'bvn', idNumber: NOT_FOUND_BVN });
      expectStatus(r, 422, `failed attempt ${i + 1}`);
    }
    const afterLimit = await u.api.post('/kyc/identity/nigeria', { method: 'bvn', idNumber: config.sandboxBvn });
    expect(afterLimit.status, `4th attempt must be locked out: ${JSON.stringify(afterLimit.body)}`).toBeGreaterThanOrEqual(400);
    expect((await u.api.get('/kyc/status')).body.steps.identity.status).not.toBe('passed');
  });

  test('TC-KYC-008 liveness upload rejects non-images and files over 2MB @p2', async ({ freshRegisteredUser: u }) => {
    expectStatus(await u.api.put('/kyc/profile', { countryCode: 'NG', phoneNumber: '+2348031234567' }), 200);
    expectStatus(await u.api.post('/kyc/identity/nigeria', { method: 'bvn', idNumber: config.sandboxBvn }), 200);
    const notImage = await u.api.call('POST', '/kyc/liveness', {
      multipart: { selfie: { name: 'selfie.png', mimeType: 'image/png', buffer: fakeImageBytes() } },
    });
    expect(notImage.status, `non-image bytes labelled image/png: ${JSON.stringify(notImage.body)}`).toBeGreaterThanOrEqual(400);
    const tooBig = await u.api.call('POST', '/kyc/liveness', {
      multipart: { selfie: { name: 'big.png', mimeType: 'image/png', buffer: oversizedPng(2.5 * 1024 * 1024) } },
    });
    expect(tooBig.status, `2.5MB selfie: ${JSON.stringify(tooBig.body)}`).toBeGreaterThanOrEqual(400);
    expect((await u.api.get('/kyc/status')).body.kycStatus).not.toBe('approved');
  });
});

test.describe('KYC: approved users', () => {
  test('TC-KYC-009 approved user gets a salary account and the identity number is masked everywhere @p1', async ({ sharedVerifiedUser: u }) => {
    const status = await u.api.get('/kyc/status');
    expect(status.body.kycStatus).toBe('approved');
    expect(status.body.steps.identity.maskedIdNumber).toMatch(/^\*+\d{4}$/);
    for (const path of ['/kyc/status', '/auth/me', '/users/me/profile', '/dashboard/summary']) {
      const r = await u.api.get(path);
      expect(r.text, `${path} must never return the full BVN`).not.toContain(config.sandboxBvn);
    }
    const acct = await u.api.get('/salary-account');
    expect(acct.body.status).toBe('active');
    expect(acct.body.accountNumber).toMatch(/^\d{10}$/);
  });

  test('TC-KYC-010 legal name cannot be changed after KYC approval @p2', async ({ sharedVerifiedUser: u }) => {
    const before = (await u.api.get('/auth/me')).body.user.firstName;
    const r = await u.api.patch('/users/me', { firstName: 'Impostor' });
    expect(r.status, `OpenAPI: first/last name "Locked once KYC is approved". Got ${r.status} ${JSON.stringify(r.body)?.slice(0, 200)}`).toBeGreaterThanOrEqual(400);
    expect((await u.api.get('/auth/me')).body.user.firstName).toBe(before);
  });

  test('TC-KYC-011 [BUG-006] salary account name shows the full KYC name (FR-07) @p2 @known-bug', async ({ sharedVerifiedUser: u }) => {
    const me = (await u.api.get('/auth/me')).body.user;
    const acct = (await u.api.get('/salary-account')).body;
    const fullName = `${me.firstName} ${me.lastName}`;
    for (const a of acct.accounts) {
      expect(a.accountName, `the name employers see on ${a.bankName} must be "${fullName}"`).toBe(fullName);
    }
  });
});

test.describe('Onboarding: profile and progress (FR-02, FR-03)', () => {
  // A Nigerian mobile number is +234 followed by 10 digits (local form: 0 followed by 10 digits).
  test('TC-KYC-013 malformed Nigerian phone numbers are rejected: too short, letters, foreign, empty (FR-03) @p2', async ({ sharedUnverifiedUser: u }) => {
    for (const phoneNumber of ['+2348031234567', '08031234567']) {
      expectStatus(await u.api.put('/kyc/profile', { countryCode: 'NG', phoneNumber }), 200, `valid ${phoneNumber}`);
    }
    for (const phoneNumber of ['12345', '+234803123456', '+447700900123', 'abcdefghijk', '']) {
      expectStatus(await u.api.put('/kyc/profile', { countryCode: 'NG', phoneNumber }), [400, 422], `invalid ${JSON.stringify(phoneNumber)}`);
    }
    expectStatus(await u.api.put('/kyc/profile', { countryCode: 'XX', phoneNumber: '+2348031234567' }), [400, 422], 'unsupported country');
    expectStatus(await u.api.patch('/users/me', { phoneNumber: '12345' }), [400, 422], 'profile edit applies the same rule');
  });

  test('TC-KYC-014 [BUG-022] phone numbers with too many digits are rejected (FR-03) @p3 @known-bug', async ({ sharedUnverifiedUser: u }) => {
    // Boundary-value analysis: one digit short is rejected (TC-KYC-013), so one digit long must be too.
    expect.soft((await u.api.put('/kyc/profile', { countryCode: 'NG', phoneNumber: '+23480312345678' })).status, '+234 + 11 digits').toBeGreaterThanOrEqual(400);
    expect.soft((await u.api.put('/kyc/profile', { countryCode: 'NG', phoneNumber: '080312345678' })).status, 'local form with 11 digits after the 0').toBeGreaterThanOrEqual(400);
    expect.soft((await u.api.patch('/users/me', { phoneNumber: '+234803123456789' })).status, 'profile edit, +234 + 12 digits').toBeGreaterThanOrEqual(400);
  });

  test('TC-KYC-015 onboarding progress shows completed steps and the next step, and never loses a completed step (FR-02) @p2', async ({ freshRegisteredUser: u }) => {
    const progress = async () => (await u.api.get('/setup/progress')).body.onboarding;

    const start = await progress();
    expect(start.emailVerified).toBe(true);
    expect(start.profileCompleted).toBe(false);
    expect(start.kycStatus).toBe('not_started');
    expect(start.nextStep, 'an unfinished user is not sent straight to the dashboard').not.toBe('dashboard');

    expectStatus(await u.api.put('/kyc/profile', { countryCode: 'NG', phoneNumber: '+2348031234567' }), 200);
    const afterProfile = await progress();
    expect(afterProfile.profileCompleted).toBe(true);
    expect(afterProfile.progress.percent).toBeGreaterThanOrEqual(start.progress.percent);

    await completeKyc(u);
    const afterKyc = await progress();
    expect(afterKyc.kycStatus).toBe('approved');
    expect(afterKyc.profileCompleted, 'completed steps stay completed').toBe(true);
    expect(afterKyc.setupChecklist.completed).toBe(false);
    expect(afterKyc.progress.percent).toBeGreaterThan(afterProfile.progress.percent);

    await setIncome(u, naira(100_000));
    const wallet = await createWallet(u, 'Savings');
    await createBeneficiary(u, 0);
    expectStatus(await createRule(u, { priority: 1, method: 'percentage', value: 10, walletId: wallet.id }), 201);
    const done = await progress();
    expect(done.setupChecklist).toMatchObject({ salaryDateSet: true, hasWallet: true, hasBeneficiary: true, hasSplitRule: true, completed: true });
    expect(done.progress.percent).toBe(100);
    expect(done.nextStep).toBe('dashboard');
  });
});
