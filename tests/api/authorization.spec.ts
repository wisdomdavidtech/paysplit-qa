/**
 * AUTHORIZATION (Risk R3): can one user see or act on another user's money?
 * Oracle: PRD FR-26 ("users can access only resources they are authorised to view or change"),
 * FR-29 ("customer accounts cannot access admin functionality").
 * The attacker is a fully VERIFIED user, so KYC checks cannot mask a missing ownership check.
 */
import {
  createBeneficiary, createRule, createUser, createWallet, creditSalary, naira, setIncome, type TestUser,
} from '../../src/actors';
import { expect, expectStatus, runOf, test } from '../fixtures';

test.describe('Authorization between customers', () => {
  test.describe.configure({ mode: 'default' });
  let owner: TestUser;
  let attacker: TestUser;
  const victim: Record<string, string> = {};

  test.beforeAll(async () => {
    [owner, attacker] = await Promise.all([createUser('verified'), createUser('verified')]);
    await setIncome(owner, naira(10_000));
    victim.wallet = (await createWallet(owner, 'Victim wallet')).id;
    victim.beneficiary = (await createBeneficiary(owner, 0)).id;
    victim.rule = (await createRule(owner, { priority: 1, method: 'fixed', value: naira(2_000), walletId: victim.wallet })).body.rule.id;
    const credit = await creditSalary(owner, naira(10_000));
    victim.transaction = credit.body.transaction.id;
    victim.run = runOf(credit.body).id;
  });
  test.afterAll(async () => {
    await owner?.api.dispose();
    await attacker?.api.dispose();
  });

  test('TC-AUTHZ-001 a user cannot READ another user\'s wallet, beneficiary, rule, transaction or split run @p1', async () => {
    for (const path of [
      `/wallets/${victim.wallet}`,
      `/wallets/${victim.wallet}/transactions`,
      `/beneficiaries/${victim.beneficiary}`,
      `/beneficiaries/${victim.beneficiary}/transactions`,
      `/split-rules/${victim.rule}`,
      `/transactions/${victim.transaction}`,
      `/split-runs/${victim.run}`,
    ]) {
      const r = await attacker.api.get(path);
      expectStatus(r, [403, 404], `GET ${path}`);
      expect(r.text, `GET ${path} must not leak data`).not.toContain('Victim wallet');
    }
  });

  test('TC-AUTHZ-002 a user cannot CHANGE, DELETE or MOVE MONEY from another user\'s resources @p1', async () => {
    const attempts: Array<[string, string, unknown]> = [
      ['PATCH', `/wallets/${victim.wallet}`, { name: 'pwned' }],
      ['POST', `/wallets/${victim.wallet}/move`, { amount: 100 }],
      ['DELETE', `/wallets/${victim.wallet}`, undefined],
      ['PATCH', `/beneficiaries/${victim.beneficiary}`, { status: 'paused' }],
      ['DELETE', `/beneficiaries/${victim.beneficiary}`, undefined],
      ['PATCH', `/split-rules/${victim.rule}`, { value: 1 }],
      ['DELETE', `/split-rules/${victim.rule}`, undefined],
    ];
    for (const [method, path, body] of attempts) {
      expectStatus(await attacker.api.call(method, path, { body }), [403, 404], `${method} ${path}`);
    }
    // ...and the victim's data is untouched.
    const w = await owner.api.get(`/wallets/${victim.wallet}`);
    expect(w.body.name).toBe('Victim wallet');
    expect(w.body.balance).toBe(naira(2_000));
    expect((await owner.api.get(`/split-rules/${victim.rule}`)).status).toBe(200);
    expect((await owner.api.get(`/beneficiaries/${victim.beneficiary}`)).body.status).toBe('active');
  });

  test('TC-AUTHZ-003 a user cannot point a split rule at another user\'s wallet or beneficiary @p1', async () => {
    await setIncome(attacker, naira(10_000));
    const toWallet = await createRule(attacker, { priority: 1, method: 'fixed', value: 1_000, walletId: victim.wallet });
    expectStatus(toWallet, [403, 404, 422], 'foreign walletId in body');
    const toBen = await createRule(attacker, { priority: 1, method: 'fixed', value: 1_000, beneficiaryId: victim.beneficiary });
    expectStatus(toBen, [403, 404, 422], 'foreign beneficiaryId in body');
  });

  test('TC-AUTHZ-004 a customer token is refused on every admin endpoint @p1', async () => {
    for (const path of [
      '/admin/overview', '/admin/users', `/admin/users/${owner.id}`, `/admin/users/${owner.id}/verification`,
      `/admin/users/${owner.id}/transactions`, '/admin/salary-payments', '/admin/me',
    ]) {
      expectStatus(await attacker.api.get(path), [401, 403], `customer -> GET ${path}`);
    }
    expectStatus(await attacker.api.patch('/admin/me', { firstName: 'x' }), [401, 403], 'customer -> PATCH /admin/me');
  });
});

test.describe('Authentication required and privilege fields', () => {
  test('TC-AUTHZ-005 anonymous requests are refused on protected endpoints @p1', async ({ anon }) => {
    for (const [method, path] of [
      ['GET', '/auth/me'], ['GET', '/wallets'], ['GET', '/transactions'], ['GET', '/salary-account'],
      ['POST', '/split-runs'], ['POST', '/salary-account/simulate-credit'], ['GET', '/admin/overview'],
    ]) {
      expectStatus(await anon.call(method, path, { token: null }), 401, `anonymous ${method} ${path}`);
    }
  });

  test('TC-AUTHZ-006 mass assignment: a user cannot grant themselves KYC approval or a role @p1', async ({ sharedRegisteredUser: u }) => {
    const r = await u.api.patch('/users/me', { kycStatus: 'approved', role: 'admin', isActive: true, isEmailVerified: true });
    expectStatus(r, 400, 'unknown/privileged fields must be rejected');
    const me = (await u.api.get('/auth/me')).body.user;
    expect(me.kycStatus).not.toBe('approved');
    expect(me.role).toBe('user');
  });

  test('TC-AUTHZ-007 [BUG-016] an admin token cannot be used as a customer session @p2 @known-bug', async ({ admin }) => {
    for (const path of ['/wallets', '/salary-account', '/transactions']) {
      expectStatus(await admin.get(path), [401, 403], `admin token -> GET ${path}`);
    }
    expectStatus(await admin.post('/salary-account/simulate-credit', { amount: 100 }), [401, 403], 'admin token -> simulate credit');
  });
});
