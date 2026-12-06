/**
 * SPLIT RULE & INCOME VALIDATION (Risk R5).
 * Oracle: PRD FR-14/15/16, OpenAPI constraints, Scope §5 ("rejects over-allocation",
 * "integer minor units").
 * Technique: boundary-value analysis + equivalence partitioning, written as a data table
 * so every boundary is its own visible test.
 */
import { createRule, createUser, createWallet, naira, setIncome, type TestUser } from '../../src/actors';
import { expect, expectStatus, test } from '../fixtures';

type Case = { id: string; title: string; override: Record<string, unknown>; expect: 'accept' | 'reject'; bug?: string };

const RULE_CASES: Case[] = [
  // percentage partition: (0.01 .. 100], max 2 decimals
  { id: '001', title: 'percentage 10 (valid)', override: { method: 'percentage', value: 10 }, expect: 'accept' },
  { id: '002', title: 'percentage 0', override: { method: 'percentage', value: 0 }, expect: 'reject' },
  { id: '003', title: 'percentage -10', override: { method: 'percentage', value: -10 }, expect: 'reject' },
  { id: '004', title: 'percentage 0.01 (lower boundary)', override: { method: 'percentage', value: 0.01 }, expect: 'accept' },
  { id: '005', title: 'percentage 100 (upper boundary)', override: { method: 'percentage', value: 100 }, expect: 'accept' },
  { id: '006', title: 'percentage 100.01 (just above)', override: { method: 'percentage', value: 100.01 }, expect: 'reject' },
  { id: '007', title: 'percentage 150', override: { method: 'percentage', value: 150 }, expect: 'reject' },
  { id: '008', title: 'percentage 12.5 (2 decimals ok)', override: { method: 'percentage', value: 12.5 }, expect: 'accept' },
  { id: '009', title: 'percentage 12.345 (3 decimals)', override: { method: 'percentage', value: 12.345 }, expect: 'reject' },
  { id: '010', title: 'percentage as string "10"', override: { method: 'percentage', value: '10' }, expect: 'reject' },
  // fixed partition: whole kobo, >= ₦1.00
  { id: '011', title: 'fixed 0', override: { method: 'fixed', value: 0 }, expect: 'reject' },
  { id: '012', title: 'fixed -5000', override: { method: 'fixed', value: -5000 }, expect: 'reject' },
  { id: '013', title: 'fixed 0.5 kobo (fractional minor unit)', override: { method: 'fixed', value: 0.5 }, expect: 'reject' },
  { id: '014', title: 'fixed 99 kobo (below ₦1.00)', override: { method: 'fixed', value: 99 }, expect: 'reject' },
  { id: '015', title: 'fixed 100 kobo (₦1.00 boundary)', override: { method: 'fixed', value: 100 }, expect: 'accept' },
  { id: '016', title: 'fixed above Number.MAX_SAFE_INTEGER', override: { method: 'fixed', value: 9007199254740993 }, expect: 'reject' },
  { id: '017', title: 'fixed null', override: { method: 'fixed', value: null }, expect: 'reject' },
  // priority partition: integer 1..10. The PRD (FR-15: "Priority 1 being the highest and
  // Priority 10 being the lowest") wins over the OpenAPI contract, which allows 1..100.
  { id: '018', title: 'priority 0', override: { priority: 0 }, expect: 'reject' },
  { id: '019', title: 'priority 1 (boundary)', override: { priority: 1 }, expect: 'accept' },
  { id: '020', title: 'priority 10 (PRD upper boundary)', override: { priority: 10 }, expect: 'accept' },
  { id: '021', title: 'priority 11 (PRD allows 1 to 10)', override: { priority: 11 }, expect: 'reject', bug: 'BUG-018' },
  { id: '022', title: 'priority 1.5', override: { priority: 1.5 }, expect: 'reject' },
  // other fields
  { id: '023', title: 'unknown method "split"', override: { method: 'split' }, expect: 'reject' },
  { id: '024', title: 'empty name', override: { name: '' }, expect: 'reject' },
  { id: '025', title: 'name 80 chars (boundary)', override: { name: 'x'.repeat(80) }, expect: 'accept' },
  { id: '026', title: 'name 81 chars', override: { name: 'x'.repeat(81) }, expect: 'reject' },
  { id: '027', title: 'status "deleted"', override: { status: 'deleted' }, expect: 'reject' },
  { id: '028', title: 'unknown property isAdmin (mass assignment)', override: { isAdmin: true }, expect: 'reject' },
  { id: '029', title: 'destinationType wallet without walletId', override: { walletId: undefined }, expect: 'reject' },
];

test.describe('Split rule validation', () => {
  test.describe.configure({ mode: 'default' });
  let u: TestUser;

  test.beforeAll(async () => {
    u = await createUser('verified');
    await setIncome(u, naira(100_000)); // baseline large enough that only the case under test matters
  });
  test.afterAll(async () => u?.api.dispose());

  for (const c of RULE_CASES) {
    const bug = c.bug ? `[${c.bug}] ` : '';
    const tags = c.bug ? '@p3 @known-bug' : '@p2';
    test(`TC-RULE-${c.id} ${bug}${c.title} is ${c.expect === 'accept' ? 'accepted' : 'rejected'} ${tags}`, async () => {
      const w = await createWallet(u, `val-${c.id}`);
      const body: Record<string, unknown> = {
        name: 'validation probe', priority: 5, destinationType: 'wallet', walletId: w.id, method: 'fixed', value: 1_000,
        ...c.override,
      };
      const r = await u.api.post('/split-rules', body);
      if (c.expect === 'accept') {
        expectStatus(r, 201, c.title);
        if (typeof c.override.value === 'number') expect(r.body.rule.value).toBe(c.override.value);
      } else {
        expectStatus(r, [400, 422], c.title);
      }
      // clean up so cases never influence each other (deleting the wallet deletes its rule)
      await u.api.delete(`/wallets/${w.id}`);
    });
  }

  test('TC-RULE-030 one rule per destination: a second rule for the same wallet is refused @p1', async () => {
    const w = await createWallet(u, 'single-rule');
    expectStatus(await createRule(u, { priority: 1, method: 'fixed', value: 1_000, walletId: w.id }), 201);
    const second = await createRule(u, { priority: 2, method: 'percentage', value: 5, walletId: w.id });
    expectStatus(second, [409, 422], 'FR-14: "the system prevents creating a second rule for a destination that already has one"');
    await u.api.delete(`/wallets/${w.id}`);
  });

  test('TC-RULE-031 over-allocation is refused on create, on edit and on resume @p1', async () => {
    const [a, b, c, d] = [await createWallet(u, 'oa-a'), await createWallet(u, 'oa-b'), await createWallet(u, 'oa-c'), await createWallet(u, 'oa-d')];
    try {
      expectStatus(await createRule(u, { priority: 1, method: 'percentage', value: 60, walletId: a.id }), 201);
      const over = await createRule(u, { priority: 2, method: 'percentage', value: 60, walletId: b.id });
      expectStatus(over, 422, 'create: 120% total');
      expect(over.body.code).toBe('ALLOCATION_EXCEEDS_SALARY');

      const r30 = await createRule(u, { priority: 2, method: 'percentage', value: 30, walletId: b.id });
      expectStatus(r30, 201);
      expectStatus(await u.api.patch(`/split-rules/${r30.body.rule.id}`, { value: 90 }), 422, 'edit: 150% total');

      const paused = await createRule(u, { priority: 3, method: 'percentage', value: 10, walletId: c.id, status: 'paused' });
      expectStatus(paused, 201);
      expectStatus(await createRule(u, { priority: 4, method: 'percentage', value: 10, walletId: d.id }), 201); // active total = 100%
      expectStatus(await u.api.patch(`/split-rules/${paused.body.rule.id}`, { status: 'active' }), 422, 'resume: 110% total');

      const fixedOver = await createWallet(u, 'oa-fixed');
      expectStatus(await createRule(u, { priority: 5, method: 'fixed', value: naira(1), walletId: fixedOver.id }), 422, 'fixed amount on top of 100%');
      await u.api.delete(`/wallets/${fixedOver.id}`);

      const summary = (await u.api.get('/split-rules/summary')).body;
      expect(summary.overAllocated).toBe(false);
      expect(summary.allocatedPercent).toBeLessThanOrEqual(100);
    } finally {
      for (const w of [a, b, c, d]) await u.api.delete(`/wallets/${w.id}`);
    }
  });

  test('TC-RULE-032 [BUG-009] a too-large fixed amount gets an accurate error message @p3 @known-bug', async () => {
    const w = await createWallet(u, 'msg');
    const r = await createRule(u, { priority: 1, method: 'fixed', value: 1e15, walletId: w.id });
    await u.api.delete(`/wallets/${w.id}`);
    expectStatus(r, [400, 422]);
    expect(String(r.body.message), 'rejecting a huge amount with "must be at least ₦1.00" misleads the user').not.toMatch(/at least/i);
  });
});

test.describe('Income (expected salary) validation', () => {
  const INCOME_CASES: Array<[string, Record<string, unknown>, 'accept' | 'reject']> = [
    ['033', { paydayDay: 0 }, 'reject'],
    ['034', { paydayDay: 1 }, 'accept'],
    ['035', { paydayDay: 31 }, 'accept'],
    ['036', { paydayDay: 32 }, 'reject'],
    ['037', { monthlyAmount: 0 }, 'reject'],
    ['038', { monthlyAmount: -100 }, 'reject'],
    ['039', { monthlyAmount: 1000.5 }, 'reject'],
    ['040', { employerName: 'x'.repeat(121) }, 'reject'],
    ['041', { employerName: '' }, 'reject'],
    ['043', { paydayDay: 15.5 }, 'reject'],
  ];
  for (const [id, override, outcome] of INCOME_CASES) {
    test(`TC-RULE-${id} income ${JSON.stringify(override).slice(0, 40)} is ${outcome === 'accept' ? 'accepted' : 'rejected'} @p2`, async ({ sharedVerifiedUser: u }) => {
      const r = await u.api.put('/setup/income', { employerName: 'QA Ltd', monthlyAmount: naira(100_000), paydayDay: 28, ...override });
      if (outcome === 'accept') expectStatus(r, 200);
      else expectStatus(r, [400, 422]);
    });
  }

  test('TC-RULE-042 payday 31 resolves to a real calendar date (last day of short months) @p2', async ({ sharedVerifiedUser: u }) => {
    const r = await u.api.put('/setup/income', { employerName: 'QA Ltd', monthlyAmount: naira(100_000), paydayDay: 31 });
    expectStatus(r, 200);
    const next = new Date(`${r.body.income.nextPayday}T00:00:00Z`);
    expect(Number.isNaN(next.getTime()), `nextPayday ${r.body.income.nextPayday} must be a valid date`).toBe(false);
    const lastDayOfMonth = new Date(Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, 0)).getUTCDate();
    expect(next.getUTCDate()).toBe(Math.min(31, lastDayOfMonth));
  });

  test('TC-RULE-044 next expected payday is the next occurrence of the chosen day, and the dashboard shows it (FR-08) @p2', async ({ sharedVerifiedUser: u }) => {
    // Oracle (FR-08): the next occurrence of the day, on or after today; a day the month lacks
    // becomes the month's last day. "Today" is checked in both UTC and Lagos time, so the test
    // can't flake around midnight.
    const iso = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d)).toISOString().slice(0, 10);
    const lastDay = (y: number, m: number) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    const expectedNext = (day: number, todayIso: string) => {
      const [y, m1, d] = todayIso.split('-').map(Number);
      const m = m1 - 1;
      if (Math.min(day, lastDay(y, m)) >= d) return iso(y, m, Math.min(day, lastDay(y, m)));
      const ny = m === 11 ? y + 1 : y;
      const nm = (m + 1) % 12;
      return iso(ny, nm, Math.min(day, lastDay(ny, nm)));
    };
    const todays = [new Date().toISOString().slice(0, 10), new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' }).format(new Date())];
    const todayDay = Number(todays[1].slice(8, 10));

    for (const day of [1, todayDay, 31]) {
      const r = await u.api.put('/setup/income', { employerName: 'QA Ltd', monthlyAmount: naira(100_000), paydayDay: day });
      expectStatus(r, 200);
      const allowed = todays.map((t) => expectedNext(day, t));
      expect(allowed, `payday ${day}: nextPayday ${r.body.income.nextPayday}`).toContain(r.body.income.nextPayday);
      const dash = (await u.api.get('/dashboard/summary')).body;
      expect(dash.income?.nextPayday, 'FR-08: "The dashboard displays the next expected salary date"').toBe(r.body.income.nextPayday);
    }
  });
});
