/**
 * Exploratory money-engine scenarios, each on a brand-new verified user so they are isolated.
 * Run: npx tsx scripts/explore-engine.ts <scenario>
 */
import {
  balanceOf, createBeneficiary, createRule, createUser, createWallet, creditSalary, setIncome, walletBalance,
} from '../src/actors';

const scenario = process.argv[2];
const log = (...a: unknown[]) => console.log(...a);
const pickRun = (b: any) => b.splitRun ?? b;
const summarize = (run: any) => ({
  status: run.status, trigger: run.trigger, base: run.baseAmount, available: run.availableAmount,
  toWallets: run.toWallets, toBen: run.toBeneficiaries, fees: run.fees,
  skipped: (run.skipped ?? []).map((s: any) => `${s.ruleName}: ${s.reason} amount=${s.amount} available=${s.available ?? s.availableAmount ?? '?'}`),
  txns: (run.transactions ?? []).map((t: any) => `${t.title} ${t.amount} ${t.status}`),
});

(async () => {
  const u = await createUser('verified');
  log('user', u.email);

  if (scenario === 'overalloc') {
    await setIncome(u, 10_000_000);
    const [w1, w2, w3] = [await createWallet(u, 'W1'), await createWallet(u, 'W2'), await createWallet(u, 'W3')];
    log('rule1', (await createRule(u, { priority: 1, method: 'percentage', value: 60, walletId: w1.id })).status);
    const r2 = await createRule(u, { priority: 2, method: 'percentage', value: 60, walletId: w2.id });
    log('rule2 (pushes total to 120%)', r2.status, JSON.stringify(r2.body).slice(0, 200));
    log('rule3', (await createRule(u, { priority: 3, method: 'fixed', value: 3_000_000, walletId: w3.id })).status);
    log('summary', JSON.stringify((await u.api.get('/split-rules/summary')).body).slice(0, 300));
    const c = await creditSalary(u, 10_000_000);
    log('auto split', summarize(pickRun(c.body)));
    log('balances', { salary: await balanceOf(u), w1: await walletBalance(u, w1.id), w2: await walletBalance(u, w2.id), w3: await walletBalance(u, w3.id) });
  }

  if (scenario === 'overalloc-bypass') {
    await setIncome(u, 10_000_000);
    const [w1, w2, w3, w4] = [await createWallet(u, 'B1'), await createWallet(u, 'B2'), await createWallet(u, 'B3'), await createWallet(u, 'B4')];
    const r1 = await createRule(u, { priority: 1, method: 'percentage', value: 60, walletId: w1.id });
    const r2 = await createRule(u, { priority: 2, method: 'percentage', value: 30, walletId: w2.id });
    log('A) PATCH rule2 30% -> 90% (total 150%):', (await u.api.patch(`/split-rules/${r2.body.rule.id}`, { value: 90 })).status);
    log('   summary', JSON.stringify((await u.api.get('/split-rules/summary')).body).slice(0, 160));
    await u.api.patch(`/split-rules/${r2.body.rule.id}`, { value: 30 });
    log('B) lower income baseline to 1,000,000 kobo:', (await setIncome(u, 1_000_000)).status);
    log('   summary', JSON.stringify((await u.api.get('/split-rules/summary')).body).slice(0, 200));
    await setIncome(u, 10_000_000);
    const r3 = await createRule(u, { priority: 3, method: 'percentage', value: 10, walletId: w3.id, status: 'paused' });
    log('C) paused 10% rule created (active total 90%):', r3.status);
    const r4 = await createRule(u, { priority: 4, method: 'percentage', value: 10, walletId: w4.id });
    log('   active 10% rule created (active total 100%):', r4.status);
    log('   resume paused rule (total 110%):', (await u.api.patch(`/split-rules/${r3.body.rule?.id}`, { status: 'active' })).status);
    log('   summary', JSON.stringify((await u.api.get('/split-rules/summary')).body).slice(0, 200));
    void r1;
  }

  if (scenario === 'no-income-baseline') {
    // Rules created before any expected salary is set: is over-allocation still prevented?
    const [w1, w2] = [await createWallet(u, 'N1'), await createWallet(u, 'N2')];
    log('pct 80%', (await createRule(u, { priority: 1, method: 'percentage', value: 80, walletId: w1.id })).status);
    const r = await createRule(u, { priority: 2, method: 'percentage', value: 80, walletId: w2.id });
    log('pct 80% (total 160%)', r.status, JSON.stringify(r.body).slice(0, 160));
    log('summary', JSON.stringify((await u.api.get('/split-rules/summary')).body).slice(0, 200));
    if (r.status === 201) {
      const c = await creditSalary(u, 1_000_000);
      log('auto split', summarize(pickRun(c.body)));
      log({ salary: await balanceOf(u), w1: await walletBalance(u, w1.id), w2: await walletBalance(u, w2.id) });
    }
  }

  if (scenario === 'insufficient') {
    // Credit smaller than the expected salary: P2 cannot be fully funded -> skipped, P3 still runs.
    await setIncome(u, 10_000_000);
    const [w1, w2, w3] = [await createWallet(u, 'I1'), await createWallet(u, 'I2'), await createWallet(u, 'I3')];
    await createRule(u, { priority: 1, method: 'percentage', value: 60, walletId: w1.id });
    await createRule(u, { priority: 2, method: 'fixed', value: 3_000_000, walletId: w2.id });
    await createRule(u, { priority: 3, method: 'percentage', value: 10, walletId: w3.id });
    const c = await creditSalary(u, 5_000_000);
    log('auto split', JSON.stringify(pickRun(c.body).skipped), summarize(pickRun(c.body)));
    log({ salary: await balanceOf(u), w1: await walletBalance(u, w1.id), w2: await walletBalance(u, w2.id), w3: await walletBalance(u, w3.id) });
    log('expected (PRD: % of actual credit, skip not partial, continue):', { w1: 3_000_000, w2: 0, w3: 500_000, salary: 1_500_000, status: 'partial' });
  }

  if (scenario === 'rounding') {
    // 33.33% of 100,001 kobo = 33,330.3333 kobo -> must round consistently, never exceed the credit.
    const amount = 100_001;
    await setIncome(u, amount);
    const ws = [await createWallet(u, 'R1'), await createWallet(u, 'R2'), await createWallet(u, 'R3')];
    for (const [i, w] of ws.entries()) await createRule(u, { priority: i + 1, method: 'percentage', value: 33.33, walletId: w.id });
    const w4 = await createWallet(u, 'R4');
    await createRule(u, { priority: 4, method: 'percentage', value: 0.01, walletId: w4.id });
    const c = await creditSalary(u, amount);
    log('auto split', summarize(pickRun(c.body)));
    const bals = await Promise.all([...ws, w4].map((w) => walletBalance(u, w.id)));
    const sal = await balanceOf(u);
    log('wallet balances', bals, 'salary', sal, 'sum', bals.reduce((a, b) => a + b, 0) + sal, 'expected', amount);
  }

  if (scenario === 'priority-tie') {
    // Equal priority -> earlier-created rule first. Credit covers only one of the two.
    await setIncome(u, 1_000_000);
    const a = await createWallet(u, 'Created-first');
    const b = await createWallet(u, 'Created-second');
    log('create first', (await createRule(u, { name: 'first', priority: 5, method: 'fixed', value: 800_000, walletId: a.id })).status);
    await new Promise((r) => setTimeout(r, 1500));
    await createRule(u, { name: 'second', priority: 5, method: 'fixed', value: 800_000, walletId: b.id });
    const c = await creditSalary(u, 1_000_000);
    log('auto split', summarize(pickRun(c.body)));
    log({ first: await walletBalance(u, a.id), second: await walletBalance(u, b.id) });
  }

  if (scenario === 'priority-tie-funded') {
    // Equal priority, enough money for BOTH rules: both must execute.
    await setIncome(u, 2_000_000);
    const a = await createWallet(u, 'Tie-A');
    const b = await createWallet(u, 'Tie-B');
    const c0 = await createWallet(u, 'Other-priority');
    await createRule(u, { name: 'tie A', priority: 5, method: 'fixed', value: 500_000, walletId: a.id });
    await createRule(u, { name: 'tie B', priority: 5, method: 'fixed', value: 500_000, walletId: b.id });
    await createRule(u, { name: 'p6', priority: 6, method: 'fixed', value: 500_000, walletId: c0.id });
    log('rules', JSON.stringify((await u.api.get('/split-rules')).body.data.map((r: any) => `${r.name} p${r.priority} ${r.status}`)));
    const c = await creditSalary(u, 2_000_000);
    log('auto split', summarize(pickRun(c.body)));
    log({ tieA: await walletBalance(u, a.id), tieB: await walletBalance(u, b.id), p6: await walletBalance(u, c0.id), salary: await balanceOf(u) });
    log('expected', { tieA: 500_000, tieB: 500_000, p6: 500_000, salary: 500_000 });
  }

  if (scenario === 'tie-underfunded' || scenario === 'tie-underfunded-control') {
    // Same money, same amounts. Only variable: equal priorities (5,5) vs distinct (5,6).
    const p2 = scenario === 'tie-underfunded' ? 5 : 6;
    await setIncome(u, 2_000_000); // baseline high enough that BOTH rules are accepted
    const a = await createWallet(u, 'First');
    const b = await createWallet(u, 'Second');
    await createRule(u, { name: 'first', priority: 5, method: 'fixed', value: 800_000, walletId: a.id });
    await new Promise((r) => setTimeout(r, 1200));
    log('create second', (await createRule(u, { name: 'second', priority: p2, method: 'fixed', value: 800_000, walletId: b.id })).status);
    const c = await creditSalary(u, 1_000_000);
    const run = pickRun(c.body);
    log(`priorities 5,${p2}:`, summarize(run));
    const detail = await u.api.get(`/split-runs/${run.id}`);
    log('run detail keys', Object.keys(detail.body), 'skipped', JSON.stringify(detail.body.skipped), 'skippedRules', JSON.stringify(detail.body.skippedRules ?? null)?.slice(0, 400));
  }

  if (scenario === 'second-credit') {
    // Two salary credits in the same pay cycle: does the automatic split run twice?
    await setIncome(u, 5_000_000);
    const ben = await createBeneficiary(u, 0);
    const w = await createWallet(u, 'Save');
    await createRule(u, { priority: 1, method: 'fixed', value: 1_000_000, beneficiaryId: ben.id });
    await createRule(u, { priority: 2, method: 'percentage', value: 10, walletId: w.id });
    const c1 = await creditSalary(u, 5_000_000, 'December salary');
    log('credit 1', summarize(pickRun(c1.body)));
    const c2 = await creditSalary(u, 5_000_000, 'December salary (duplicate notification?)');
    log('credit 2 autoSplit=', c2.body.autoSplit, summarize(pickRun(c2.body) ?? {}));
    log('runs', (await u.api.get('/split-runs')).body.pagination);
    log({ salary: await balanceOf(u), wallet: await walletBalance(u, w.id) });
  }

  if (scenario === 'concurrent-runnow') {
    // Credit arrives while rules are paused (no auto split), then two Run Now requests race.
    await setIncome(u, 10_000_000);
    const w = await createWallet(u, 'Race');
    const rule = await createRule(u, { priority: 1, method: 'fixed', value: 6_000_000, walletId: w.id, status: 'paused' });
    const c = await creditSalary(u, 10_000_000);
    log('credit autoSplit=', c.body.autoSplit, c.body.splitRun ? summarize(pickRun(c.body)) : 'no run');
    await u.api.patch(`/split-rules/${rule.body.rule.id}`, { status: 'active' });
    const results = await Promise.all([1, 2, 3, 4, 5].map(() => u.api.post('/split-runs')));
    results.forEach((r, i) => log(`runNow#${i}`, r.status, r.body?.code ?? '', r.body?.splitRun ? summarize(pickRun(r.body)) : JSON.stringify(r.body).slice(0, 160)));
    log({ salary: await balanceOf(u), wallet: await walletBalance(u, w.id), expectedWallet: 6_000_000 });
  }

  if (scenario === 'concurrent-move') {
    // Double-spend race on "move wallet funds back to salary account".
    await setIncome(u, 1_000_000);
    const w = await createWallet(u, 'Move');
    await createRule(u, { priority: 1, method: 'fixed', value: 1_000_000, walletId: w.id });
    await creditSalary(u, 1_000_000);
    log('wallet before', await walletBalance(u, w.id), 'salary before', await balanceOf(u));
    const results = await Promise.all([1, 2, 3, 4, 5].map(() => u.api.post(`/wallets/${w.id}/move`, { amount: 1_000_000 })));
    results.forEach((r, i) => log(`move#${i}`, r.status, r.body?.code ?? '', JSON.stringify(r.body).slice(0, 140)));
    log('wallet after', await walletBalance(u, w.id), 'salary after', await balanceOf(u));
  }

  await u.api.dispose();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
