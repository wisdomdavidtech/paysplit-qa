/**
 * ADMIN PORTAL API (Risk R9).
 * Oracle: PRD FR-29 to FR-33, §10.6. Personal data of other users in the shared environment
 * is never asserted on or printed; only our own test users are inspected.
 */
import {
  createBeneficiary, createRule, createUser, createWallet, creditSalary, naira, setIncome, type TestUser,
} from '../../src/actors';
import { config } from '../../src/config';
import { expect, expectStatus, test } from '../fixtures';

/** The OpenAPI contract is the single source of truth for what the API offers (Scope §8). */
async function openApiPaths(): Promise<Array<{ method: string; path: string }>> {
  const base = config.apiBaseUrl.replace(/\/api\/v1$/, '');
  const spec = await (await fetch(`${base}/docs-json`)).json();
  return Object.entries(spec.paths).flatMap(([path, ops]: [string, any]) =>
    Object.keys(ops).map((method) => ({ method: method.toUpperCase(), path })),
  );
}

test.describe('Admin: authentication and overview', () => {
  test('TC-ADM-001 overview statistics are internally consistent @p1', async ({ admin }) => {
    const o = (await admin.get('/admin/overview')).body;
    expect(o.totalUsers).toBe(o.verifiedUsers + o.unverifiedUsers);
    expect(o.verificationRate).toBeCloseTo((o.verifiedUsers / o.totalUsers) * 100, 0);
    expect(Number.isInteger(o.totalSalaryPaid.amount)).toBe(true);
  });

  test('TC-ADM-002 admin login refuses customer credentials and wrong passwords with a generic error @p1', async ({ anon, sharedRegisteredUser: u }) => {
    const customer = await anon.post('/admin/auth/login', { email: u.email, password: u.password }, { token: null });
    expectStatus(customer, 401, 'customer credentials on admin login');
    const wrong = await anon.post('/admin/auth/login', { email: config.adminEmail, password: 'Wrong!Pass123' }, { token: null });
    expectStatus(wrong, 401);
    expect(wrong.body.message).toBe(customer.body.message);
  });
});

test.describe('Admin: user inspection', () => {
  test.describe.configure({ mode: 'default' });
  let u: TestUser;
  let creditRef: string;

  test.beforeAll(async () => {
    u = await createUser('verified');
    await setIncome(u, naira(10_000));
    const w = await createWallet(u, 'Admin-visible wallet');
    const ben = await createBeneficiary(u, 0);
    expectStatus(await createRule(u, { priority: 1, method: 'fixed', value: naira(1_000), beneficiaryId: ben.id }), 201);
    expectStatus(await createRule(u, { priority: 2, method: 'percentage', value: 10, walletId: w.id }), 201);
    creditRef = (await creditSalary(u, naira(10_000))).body.transaction.reference;
  });
  test.afterAll(async () => u?.api.dispose());

  test('TC-ADM-003 admin sees the user\'s wallets, beneficiaries and rules with sensitive numbers masked @p1', async ({ admin }) => {
    const wallets = await admin.get(`/admin/users/${u.id}/wallets`);
    expectStatus(wallets, 200);
    expect(JSON.stringify(wallets.body)).toContain('Admin-visible wallet');

    const bens = await admin.get(`/admin/users/${u.id}/beneficiaries`);
    expectStatus(bens, 200);
    expect(bens.text, 'beneficiary account numbers must be masked for admins (FR-31)').not.toContain('0123456789');

    const ver = await admin.get(`/admin/users/${u.id}/verification`);
    expectStatus(ver, 200);
    expect(ver.text, 'the BVN must be masked for admins').not.toContain(config.sandboxBvn);

    const rules = await admin.get(`/admin/users/${u.id}/split-rules`);
    expectStatus(rules, 200);
    expect(rules.body.data ?? rules.body).toHaveLength(2);
  });

  test('TC-ADM-004 the user\'s salary credit appears in platform salary payments with a provider reference @p1', async ({ admin }) => {
    const r = await admin.get('/admin/salary-payments', { query: { userId: u.id } });
    expectStatus(r, 200);
    const p = r.body.data.find((x: any) => x.reference === creditRef);
    expect(p, 'credit visible to admin').toBeTruthy();
    expect(p.amount).toBe(naira(10_000));
    expect(p.providerReference).toBeTruthy();
    expect(r.body.data.every((x: any) => x.employee.id === u.id), 'userId filter').toBe(true);
  });

  test('TC-ADM-005 pay-in eligibility: verified + account issued is eligible; unverified is not, with a reason @p1', async ({ admin, sharedRegisteredUser: unverified }) => {
    const find = async (email: string) =>
      ((await admin.get('/admin/users', { query: { search: email, limit: 5 } })).body.data as any[]).find((x) => x.email === email);
    const eligible = await find(u.email);
    expect(eligible.payIn.eligible).toBe(true);
    const notEligible = await find(unverified.email);
    expect(notEligible.payIn.eligible).toBe(false);
    expect(notEligible.payIn.reason).toBe('KYC_NOT_APPROVED');
  });
});

test.describe('Admin: required capabilities exist in the API contract', () => {
  test('TC-ADM-006 [BUG-003] admin can initiate a salary pay-in for an eligible user (FR-32) @p1 @known-bug', async () => {
    const ops = await openApiPaths();
    const payIn = ops.find((o) => o.method === 'POST' && /^\/api\/v1\/admin\/.*(pay-?in|salary-payments|credit)/i.test(o.path));
    expect(payIn, `FR-32 (Must have) needs an admin pay-in operation. Admin POST operations found: ${JSON.stringify(ops.filter((o) => o.method === 'POST' && o.path.includes('/admin/')))}`).toBeTruthy();
  });

  test('TC-ADM-007 [BUG-004] admin forgot/reset-password flow exists (FR-29) @p2 @known-bug', async () => {
    const ops = await openApiPaths();
    const reset = ops.find((o) => /^\/api\/v1\/admin\/auth\/.*(forgot|reset)/i.test(o.path));
    expect(reset, 'FR-29: "Administrators can initiate a forgot-password flow and securely reset their password"').toBeTruthy();
  });

  test('TC-ADM-008 [BUG-012] admin can view a user\'s split execution history (FR-30/31) @p2 @known-bug', async () => {
    const ops = await openApiPaths();
    const runs = ops.find((o) => o.method === 'GET' && /^\/api\/v1\/admin\/.*split-runs/i.test(o.path));
    expect(runs, 'FR-30/31: admin must see "split execution history" and whether each rule executed').toBeTruthy();
  });
});
