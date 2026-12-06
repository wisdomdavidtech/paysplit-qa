/**
 * SPLIT ENGINE: money correctness (Risk R2).
 * Oracle: PRD FR-15, FR-18, FR-19 and §9.2, plus the reconciliation invariants in src/ledger.ts.
 * Every test runs on a brand-new verified user, so balances start at exactly zero.
 */
import {
  balanceOf, createBeneficiary, createRule, createUser, createWallet, creditSalary, naira, setIncome,
  walletBalance, type TestUser,
} from '../../src/actors';
import { allTransactions, reconcile } from '../../src/ledger';
import { expect, expectStatus, runOf, test } from '../fixtures';

async function expectLedgerReconciles(u: TestUser) {
  const r = await reconcile(u);
  expect(r.actualSalaryBalance, `salary balance must equal credits - allocations - payouts - fees + moved back (${JSON.stringify(r)})`).toBe(r.expectedSalaryBalance);
  expect(r.actualWalletTotal, 'sum of wallet balances must equal allocations - moved back').toBe(r.expectedWalletTotal);
  expect(new Set(r.references).size, 'every transaction reference must be unique').toBe(r.references.length);
}

test.describe('Split engine: money correctness', () => {
  test('TC-ENG-001 brief example: 600k salary split 10% / 100k / 50k / 200k reconciles to the kobo @p1', async ({ freshVerifiedUser: u }) => {
    await setIncome(u, naira(600_000));
    const tithe = await createWallet(u, 'Tithe');
    const savings = await createWallet(u, 'Savings');
    const mum = await createBeneficiary(u, 0, 'Mum');
    const brother = await createBeneficiary(u, 1, 'Brother');

    for (const r of [
      { priority: 1, method: 'percentage' as const, value: 10, walletId: tithe.id },
      { priority: 2, method: 'fixed' as const, value: naira(100_000), beneficiaryId: mum.id },
      { priority: 3, method: 'fixed' as const, value: naira(50_000), beneficiaryId: brother.id },
      { priority: 4, method: 'fixed' as const, value: naira(200_000), walletId: savings.id },
    ]) expectStatus(await createRule(u, r), 201, 'create rule');

    const credit = await creditSalary(u, naira(600_000));
    const run = runOf(credit.body);

    expect(credit.body.autoSplit, 'a confirmed salary credit must trigger the automatic split').toBe(true);
    expect(run.status).toBe('completed');
    expect(run.toWallets).toBe(naira(260_000)); // 60k tithe + 200k savings
    expect(run.toBeneficiaries).toBe(naira(150_000)); // 100k + 50k
    expect(run.skipped).toEqual([]);

    const txns = await allTransactions(u);
    const feesCharged = txns.reduce((a, t) => a + Number(t.fee ?? 0), 0);
    expect(run.fees, 'run fee total must equal the sum of transaction fees').toBe(feesCharged);

    expect(await walletBalance(u, tithe.id)).toBe(naira(60_000));
    expect(await walletBalance(u, savings.id)).toBe(naira(200_000));
    expect(await balanceOf(u), 'remainder stays in the salary account (190k minus transfer fees)').toBe(naira(190_000) - feesCharged);
    await expectLedgerReconciles(u);
  });

  test('TC-ENG-002 rules execute in ascending priority order, not creation order @p1', async ({ freshVerifiedUser: u }) => {
    await setIncome(u, naira(30_000));
    const w3 = await createWallet(u, 'P3');
    const w1 = await createWallet(u, 'P1');
    const w2 = await createWallet(u, 'P2');
    // Created in the order 3, 1, 2 on purpose.
    expectStatus(await createRule(u, { priority: 3, method: 'fixed', value: naira(10_000), walletId: w3.id }), 201);
    expectStatus(await createRule(u, { priority: 1, method: 'fixed', value: naira(10_000), walletId: w1.id }), 201);
    expectStatus(await createRule(u, { priority: 2, method: 'fixed', value: naira(10_000), walletId: w2.id }), 201);

    // Only enough money for two rules: priorities 1 and 2 must win.
    await creditSalary(u, naira(20_000));
    expect(await walletBalance(u, w1.id)).toBe(naira(10_000));
    expect(await walletBalance(u, w2.id)).toBe(naira(10_000));
    expect(await walletBalance(u, w3.id)).toBe(0);
  });

  test('TC-ENG-003 equal priority: the earlier-created rule executes first @p2', async ({ freshVerifiedUser: u }) => {
    await setIncome(u, naira(20_000)); // high enough that both rules are accepted
    const first = await createWallet(u, 'Created first');
    const second = await createWallet(u, 'Created second');
    expectStatus(await createRule(u, { name: 'first', priority: 5, method: 'fixed', value: naira(8_000), walletId: first.id }), 201);
    await new Promise((r) => setTimeout(r, 1_200));
    expectStatus(await createRule(u, { name: 'second', priority: 5, method: 'fixed', value: naira(8_000), walletId: second.id }), 201);

    const run = runOf((await creditSalary(u, naira(10_000))).body); // covers only one rule
    expect(await walletBalance(u, first.id)).toBe(naira(8_000));
    expect(await walletBalance(u, second.id)).toBe(0);
    expect(run.status).toBe('partial');
  });

  test('TC-ENG-004 percentage base is the original salary, not the shrinking remainder @p1', async ({ freshVerifiedUser: u }) => {
    await setIncome(u, naira(10_000));
    const big = await createWallet(u, 'Fixed 6k');
    const pct = await createWallet(u, '30 percent');
    expectStatus(await createRule(u, { priority: 1, method: 'fixed', value: naira(6_000), walletId: big.id }), 201);
    expectStatus(await createRule(u, { priority: 2, method: 'percentage', value: 30, walletId: pct.id }), 201);

    await creditSalary(u, naira(10_000));
    // 30% of the 10k salary = 3,000 (NOT 30% of the 4,000 left after rule 1 = 1,200).
    expect(await walletBalance(u, pct.id)).toBe(naira(3_000));
    expect(await balanceOf(u)).toBe(naira(1_000));
  });

  test('TC-ENG-005 rounding: percentages produce whole kobo, consistently, never exceeding the credit @p1', async ({ freshVerifiedUser: u }) => {
    const amount = 100_001; // ₦1,000.01: 33.33% of it is 33,330.33 kobo
    await setIncome(u, amount);
    const wallets = [await createWallet(u, 'R1'), await createWallet(u, 'R2'), await createWallet(u, 'R3')];
    for (const [i, w] of wallets.entries()) {
      expectStatus(await createRule(u, { priority: i + 1, method: 'percentage', value: 33.33, walletId: w.id }), 201);
    }
    await creditSalary(u, amount);

    const balances = await Promise.all(wallets.map((w) => walletBalance(u, w.id)));
    const exact = (amount * 33.33) / 100;
    for (const b of balances) {
      expect(Number.isInteger(b), `allocation ${b} must be a whole number of kobo`).toBe(true);
      expect(Math.abs(b - exact), `allocation ${b} must be within 1 kobo of ${exact}`).toBeLessThan(1);
    }
    expect(new Set(balances).size, 'identical rules must round identically').toBe(1);
    const salary = await balanceOf(u);
    expect(balances.reduce((a, b) => a + b, 0) + salary, 'no kobo created or lost').toBe(amount);
    await expectLedgerReconciles(u);
  });

  test('TC-ENG-006 paused rules are not executed and paused beneficiaries are not paid @p1', async ({ freshVerifiedUser: u }) => {
    await setIncome(u, naira(20_000));
    const pausedRuleWallet = await createWallet(u, 'Paused rule');
    const activeWallet = await createWallet(u, 'Active rule');
    const ben = await createBeneficiary(u, 0, 'Paused beneficiary');
    expectStatus(await createRule(u, { priority: 1, method: 'fixed', value: naira(5_000), walletId: pausedRuleWallet.id, status: 'paused' }), 201);
    expectStatus(await createRule(u, { priority: 2, method: 'fixed', value: naira(5_000), beneficiaryId: ben.id }), 201);
    expectStatus(await createRule(u, { priority: 3, method: 'fixed', value: naira(5_000), walletId: activeWallet.id }), 201);
    expectStatus(await u.api.patch(`/beneficiaries/${ben.id}`, { status: 'paused' }), 200, 'pause beneficiary');

    await creditSalary(u, naira(20_000));
    expect(await walletBalance(u, pausedRuleWallet.id)).toBe(0);
    expect(await walletBalance(u, activeWallet.id)).toBe(naira(5_000));
    const payouts = (await allTransactions(u)).filter((t) => t.type === 'beneficiary_payout');
    expect(payouts, 'a paused beneficiary must not receive a transfer').toHaveLength(0);
    expect(await balanceOf(u)).toBe(naira(15_000));
  });

  test.describe('insufficient funds (one scenario, several checks)', () => {
    // Arrange once, assert many: the scenario is expensive (a verified user + a split run).
    test.describe.configure({ mode: 'default' });
    let u: TestUser;
    let run: any;
    const ids: Record<string, string> = {};

    test.beforeAll(async () => {
      u = await createUser('verified');
      await setIncome(u, naira(100_000));
      ids.w1 = (await createWallet(u, 'I1 60%')).id;
      ids.w2 = (await createWallet(u, 'I2 fixed 30k')).id;
      ids.w3 = (await createWallet(u, 'I3 10%')).id;
      expectStatus(await createRule(u, { name: 'p1-60pct', priority: 1, method: 'percentage', value: 60, walletId: ids.w1 }), 201);
      expectStatus(await createRule(u, { name: 'p2-fixed-30k', priority: 2, method: 'fixed', value: naira(30_000), walletId: ids.w2 }), 201);
      expectStatus(await createRule(u, { name: 'p3-10pct', priority: 3, method: 'percentage', value: 10, walletId: ids.w3 }), 201);
      // Only 50k arrives instead of the expected 100k.
      run = runOf((await creditSalary(u, naira(50_000))).body);
    });
    test.afterAll(async () => u?.api.dispose());

    test('TC-ENG-007 an underfunded rule is skipped (never partially paid) and later rules still run @p1', async () => {
      expect(await walletBalance(u, ids.w1)).toBe(naira(30_000)); // 60% of 50k
      expect(await walletBalance(u, ids.w2), 'p2 needs 30k but only 20k is left: skip, do not part-pay').toBe(0);
      expect(await walletBalance(u, ids.w3)).toBe(naira(5_000)); // 10% of 50k, evaluated after the skip
      expect(await balanceOf(u)).toBe(naira(15_000));
      expect(run.status, 'some allocations succeeded and one was skipped').toBe('partial');
      await expectLedgerReconciles(u);
    });

    test('TC-ENG-008 the skipped rule records reason and requested amount @p1', async () => {
      const skip = run.skipped.find((s: any) => s.ruleName === 'p2-fixed-30k');
      expect(skip, `skipped list: ${JSON.stringify(run.skipped)}`).toBeTruthy();
      expect(skip.reason).toBe('insufficient_funds');
      expect(skip.amount).toBe(naira(30_000));
    });

    test('TC-ENG-009 [BUG-008] the skipped rule also records the AVAILABLE amount (FR-19) @p3 @known-bug', async () => {
      const detail = await u.api.get(`/split-runs/${run.id}`);
      const skip = detail.body.skipped.find((s: any) => s.ruleName === 'p2-fixed-30k');
      const available = skip?.available ?? skip?.availableAmount ?? skip?.availableBalance;
      expect(available, `FR-19: "recorded ... with its requested and available amounts". Got ${JSON.stringify(skip)}`).toBe(naira(20_000));
    });
  });

  test('TC-ENG-010 [BUG-007] a run with nothing to execute is not reported as "failed" @p3 @known-bug', async ({ freshVerifiedUser: u }) => {
    await setIncome(u, naira(10_000));
    const w = await createWallet(u, 'Only paused');
    expectStatus(await createRule(u, { priority: 1, method: 'fixed', value: naira(1_000), walletId: w.id, status: 'paused' }), 201);
    const credit = await creditSalary(u, naira(10_000));
    const run = runOf(credit.body);
    // PRD FR-19: "Failed" = no allocation succeeds AND the execution cannot complete.
    // With zero active rules nothing failed; the salary simply stays in the account.
    expect(run?.status ?? 'no-run', `run: ${JSON.stringify(run)?.slice(0, 300)}`).not.toBe('failed');
  });
});
