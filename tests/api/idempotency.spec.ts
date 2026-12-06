/**
 * DUPLICATE EXECUTION, IDEMPOTENCY, CONCURRENCY (Risk R1, the highest-scored risk).
 * Oracle: PRD FR-11 ("duplicate requests cannot move the same funds more than once"),
 * FR-18 ("manual execution must not cause the same salary payment to be split again"),
 * FR-28 ("the same pay-cycle execution cannot be processed twice"), §9.4.
 */
import {
  balanceOf, createBeneficiary, createRule, createWallet, creditSalary, naira, setIncome, walletBalance,
} from '../../src/actors';
import { allTransactions, reconcile } from '../../src/ledger';
import { expect, expectStatus, test } from '../fixtures';

test.describe('Duplicate execution and idempotency', () => {
  test('TC-IDEM-001 [BUG-001] Run Now after the automatic split must not split the same salary again @p1 @known-bug', async ({ freshVerifiedUser: u }) => {
    await setIncome(u, naira(10_000));
    const ben = await createBeneficiary(u, 0, 'Mum');
    const w = await createWallet(u, 'Tithe');
    expectStatus(await createRule(u, { priority: 1, method: 'fixed', value: naira(2_000), beneficiaryId: ben.id }), 201);
    expectStatus(await createRule(u, { priority: 2, method: 'percentage', value: 10, walletId: w.id }), 201);

    const credit = await creditSalary(u, naira(10_000));
    expect(credit.body.autoSplit).toBe(true); // the salary has now been split once

    // The user presses "Run Now". Whatever the API answers (a refusal or an empty run),
    // the salary must not be split a second time.
    await u.api.post('/split-runs');

    const payouts = (await allTransactions(u)).filter((t) => t.type === 'beneficiary_payout' && t.status === 'success');
    expect(payouts.length, 'beneficiary must be paid once per salary, not again on Run Now').toBe(1);
    expect(await walletBalance(u, w.id), 'tithe must stay 10% of salary (₦1,000)').toBe(naira(1_000));
  });

  test('TC-IDEM-002 [BUG-002] a second salary credit in the same pay cycle must not trigger a second full split @p1 @known-bug', async ({ freshVerifiedUser: u }) => {
    await setIncome(u, naira(50_000));
    const ben = await createBeneficiary(u, 0, 'Mum');
    expectStatus(await createRule(u, { priority: 1, method: 'fixed', value: naira(10_000), beneficiaryId: ben.id }), 201);

    await creditSalary(u, naira(50_000), 'December salary');
    await creditSalary(u, naira(50_000), 'December salary - second notification');

    const payouts = (await allTransactions(u)).filter((t) => t.type === 'beneficiary_payout' && t.status === 'success');
    expect(payouts.length, 'FR-28: the same pay cycle cannot be processed twice; the fixed transfer must go out once').toBe(1);
  });

  test('TC-IDEM-003 five concurrent Run Now requests allocate the funds at most once @p1', async ({ freshVerifiedUser: u }) => {
    await setIncome(u, naira(100_000));
    const w = await createWallet(u, 'Race');
    // The rule is paused when salary lands, so no automatic split uses the money first.
    const rule = await createRule(u, { priority: 1, method: 'fixed', value: naira(60_000), walletId: w.id, status: 'paused' });
    expectStatus(rule, 201);
    await creditSalary(u, naira(100_000));
    expectStatus(await u.api.patch(`/split-rules/${rule.body.rule.id}`, { status: 'active' }), 200);

    // 60k can only be funded once from 100k: if requests race, the wallet would get 120k.
    await Promise.all(Array.from({ length: 5 }, () => u.api.post('/split-runs')));

    expect(await walletBalance(u, w.id)).toBe(naira(60_000));
    expect(await balanceOf(u)).toBe(naira(40_000));
    const allocations = (await allTransactions(u)).filter((t) => t.type === 'wallet_allocation');
    expect(allocations).toHaveLength(1);
  });

  test('TC-IDEM-004 five concurrent "move to salary account" requests cannot overdraw a wallet @p1', async ({ freshVerifiedUser: u }) => {
    await setIncome(u, naira(10_000));
    const w = await createWallet(u, 'Move');
    expectStatus(await createRule(u, { priority: 1, method: 'fixed', value: naira(10_000), walletId: w.id }), 201);
    await creditSalary(u, naira(10_000));
    expect(await walletBalance(u, w.id)).toBe(naira(10_000));

    const results = await Promise.all(Array.from({ length: 5 }, () => u.api.post(`/wallets/${w.id}/move`, { amount: naira(10_000) })));
    expect(results.filter((r) => r.status === 200), 'exactly one move may succeed').toHaveLength(1);
    expect(await walletBalance(u, w.id)).toBe(0);
    expect(await balanceOf(u)).toBe(naira(10_000));
    const rec = await reconcile(u);
    expect(rec.actualSalaryBalance).toBe(rec.expectedSalaryBalance);
  });

  test('TC-IDEM-005 Run Now with an empty salary account creates no transactions @p2', async ({ freshVerifiedUser: u }) => {
    await setIncome(u, naira(10_000));
    const w = await createWallet(u, 'Nothing to split');
    expectStatus(await createRule(u, { priority: 1, method: 'percentage', value: 10, walletId: w.id }), 201);
    const r = await u.api.post('/split-runs');
    expect(r.status, JSON.stringify(r.body)).toBeLessThan(500);
    expect(await allTransactions(u)).toHaveLength(0);
    expect(await balanceOf(u)).toBe(0);
  });
});
