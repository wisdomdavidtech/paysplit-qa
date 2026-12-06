/**
 * LEDGER CONSISTENCY & RECORDS (Risk R6): every view of the money must agree.
 * Oracle: PRD FR-20 to FR-23, FR-27 ("transaction history, dashboard balances and split
 * execution records remain consistent"; "statement totals must reconcile").
 *
 * One realistic month is arranged once (credit -> split -> move back), then each test
 * checks a different view of the same money.
 */
import {
  createBeneficiary, createRule, createUser, createWallet, creditSalary, naira, setIncome, type TestUser,
} from '../../src/actors';
import { nairaTextToKobo, parseCsv } from '../../src/csv';
import { allTransactions, reconcile } from '../../src/ledger';
import { expect, expectStatus, runOf, test } from '../fixtures';

const FORMULA_RULE_NAME = '=HYPERLINK("https://example.com","Click")';

test.describe('Ledger consistency across views', () => {
  test.describe.configure({ mode: 'default' });
  let u: TestUser;
  let walletId: string;
  let ruleId: string;
  let run: any;

  test.beforeAll(async () => {
    u = await createUser('verified');
    await setIncome(u, naira(100_000));
    walletId = (await createWallet(u, 'Savings')).id;
    const ben = await createBeneficiary(u, 0, 'Rent');
    const r1 = await createRule(u, { name: FORMULA_RULE_NAME, priority: 1, method: 'percentage', value: 20, walletId });
    expectStatus(r1, 201);
    ruleId = r1.body.rule.id;
    expectStatus(await createRule(u, { priority: 2, method: 'fixed', value: naira(30_000), beneficiaryId: ben.id }), 201);
    run = runOf((await creditSalary(u, naira(100_000))).body);
    expectStatus(await u.api.post(`/wallets/${walletId}/move`, { amount: naira(5_000) }), 200);
  });
  test.afterAll(async () => u?.api.dispose());

  test('TC-TXN-001 history contains every movement once, with unique references and correct directions @p1', async () => {
    const txns = await allTransactions(u);
    const byType = (t: string) => txns.filter((x) => x.type === t);
    expect(byType('salary_credit')).toHaveLength(1);
    expect(byType('wallet_allocation')).toHaveLength(1);
    expect(byType('beneficiary_payout')).toHaveLength(1);
    expect(byType('wallet_withdrawal')).toHaveLength(1);
    expect(new Set(txns.map((t) => t.reference)).size).toBe(txns.length);
    for (const t of txns) {
      expect(Number.isInteger(t.amount), `${t.reference} amount must be integer kobo`).toBe(true);
      expect(Math.sign(t.signedAmount)).toBe(t.direction === 'in' ? 1 : -1);
    }
    const inOnly = await u.api.get('/transactions', { query: { direction: 'in' } });
    expectStatus(inOnly, 200);
    expect(inOnly.body.data.every((t: any) => t.direction === 'in'), 'direction filter').toBe(true);
  });

  test('TC-TXN-002 balances reconcile with the transaction history (nothing created or lost) @p1', async () => {
    const r = await reconcile(u);
    expect(r.actualSalaryBalance, JSON.stringify(r)).toBe(r.expectedSalaryBalance);
    expect(r.actualWalletTotal, JSON.stringify(r)).toBe(r.expectedWalletTotal);
  });

  test('TC-TXN-003 dashboard figures agree with the salary account and wallets @p1', async () => {
    const dash = (await u.api.get('/dashboard/summary')).body;
    const acct = (await u.api.get('/salary-account')).body;
    const wallets = (await u.api.get('/wallets')).body as any[];
    expect(dash.salaryAccount.balance).toBe(acct.balance);
    expect(dash.wallets.total).toBe(wallets.reduce((a, w) => a + w.balance, 0));
  });

  test('TC-TXN-004 transaction detail shows reference, split rule link and provider reference @p2', async () => {
    const payout = (await allTransactions(u)).find((t) => t.type === 'beneficiary_payout');
    const d = await u.api.get(`/transactions/${payout.id}`);
    expectStatus(d, 200);
    expect(d.body.reference).toBe(payout.reference);
    expect(d.body.providerReference, 'FR-23: provider reference where available').toBeTruthy();
    expect(d.body.splitRuleId ?? d.body.splitRule?.id, 'FR-28: traceable to its split rule').toBeTruthy();
  });

  test('TC-TXN-005 CSV statement has one row per transaction and its totals reconcile @p1', async () => {
    const csv = await u.api.get('/transactions/export');
    expectStatus(csv, 200);
    const rows = parseCsv(csv.text);
    const txns = await allTransactions(u);
    expect(rows).toHaveLength(txns.length);
    const csvNet = rows.reduce((a, r) => a + nairaTextToKobo(r['Amount (NGN)']), 0);
    const apiNet = txns.reduce((a, t) => a + t.signedAmount, 0);
    expect(csvNet, 'statement net amount = API net amount').toBe(apiNet);
    const csvFees = rows.reduce((a, r) => a + nairaTextToKobo(r['Fee (NGN)']), 0);
    expect(csvFees).toBe(txns.reduce((a, t) => a + t.fee, 0));
    for (const t of txns) expect(rows.map((r) => r.Reference)).toContain(t.reference);
  });

  test('TC-TXN-007 split history is immutable: editing a rule later does not rewrite past runs @p1', async () => {
    const before = (await u.api.get(`/split-runs/${run.id}`)).body;
    expectStatus(await u.api.patch(`/split-rules/${ruleId}`, { value: 5, name: 'renamed' }), 200);
    const after = (await u.api.get(`/split-runs/${run.id}`)).body;
    expect(after.toWallets).toBe(before.toWallets);
    expect(after.transactions.map((t: any) => t.amount)).toEqual(before.transactions.map((t: any) => t.amount));
  });

  test('TC-TXN-008 pagination limits are enforced @p3', async () => {
    for (const limit of [0, -1, 101]) expectStatus(await u.api.get('/transactions', { query: { limit } }), 400, `limit=${limit}`);
    expectStatus(await u.api.get('/transactions', { query: { limit: 100 } }), 200);
  });

  // Suspected defect BUG-013 was withdrawn: the export prefixes formula cells with an apostrophe.
  // This test guards that protection.
  test('TC-TXN-006 CSV statement neutralises spreadsheet formulas in user text (CSV injection) @p2', async () => {
    const rows = parseCsv((await u.api.get('/transactions/export')).text);
    const textCells = rows.flatMap((r) => [r.Description, r.Destination, r.Category, r.Narration]);
    const dangerous = textCells.filter((c) => /^[=+\-@\t\r]/.test(c ?? ''));
    expect(dangerous, 'cells starting with = + - @ execute as formulas in Excel/Sheets; prefix them with a quote').toEqual([]);
  });
});
