/**
 * WALLETS, MOVE-BACK, BENEFICIARIES.
 * Oracle: PRD FR-09 to FR-13, §9.3.
 */
import {
  balanceOf, CATEGORY, createBeneficiary, createRule, createUser, createWallet, creditSalary, naira, setIncome,
  walletBalance, type TestUser,
} from '../../src/actors';
import { allTransactions, reconcile } from '../../src/ledger';
import { expect, expectStatus, test } from '../fixtures';

test.describe('Wallets', () => {
  test('TC-WAL-001 a new wallet starts at zero, is listed, and stores its optional target @p1', async ({ sharedVerifiedUser: u }) => {
    const w = await createWallet(u, `Target wallet ${Date.now()}`, { targetAmount: naira(50_000) });
    expect(w.balance).toBe(0);
    const list = (await u.api.get('/wallets')).body as any[];
    const listed = list.find((x) => x.id === w.id);
    expect(listed, 'new wallet must appear in the wallet list').toBeTruthy();
    expect(listed.targetAmount).toBe(naira(50_000));
    expect(listed.progressPercent ?? 0).toBe(0);
    const noTarget = await createWallet(u, `No target ${Date.now()}`);
    expect((await u.api.get(`/wallets/${noTarget.id}`)).body.progressPercent, 'no target => no progress shown').toBeNull();
  });

  test('TC-WAL-002 wallet field validation @p2', async ({ sharedVerifiedUser: u }) => {
    const base = { name: 'Valid', categoryId: CATEGORY.savings, accentColor: 'green' };
    for (const [label, body] of [
      ['empty name', { ...base, name: '' }],
      ['name 61 chars', { ...base, name: 'x'.repeat(61) }],
      ['unknown accent colour', { ...base, accentColor: 'black' }],
      ['negative target', { ...base, targetAmount: -100 }],
      ['zero target', { ...base, targetAmount: 0 }],
      ['fractional-kobo target', { ...base, targetAmount: 100.5 }],
      ['non-existent category', { ...base, categoryId: '00000000-0000-4000-8000-000000000000' }],
      ['malformed category id', { ...base, categoryId: 'not-a-uuid' }],
    ] as const) {
      expectStatus(await u.api.post('/wallets', body), [400, 404, 422], label);
    }
  });

  test.describe('a wallet holding money', () => {
    test.describe.configure({ mode: 'default' });
    let u: TestUser;
    let walletId: string;

    test.beforeAll(async () => {
      u = await createUser('verified');
      await setIncome(u, naira(10_000));
      walletId = (await createWallet(u, 'Goal', { targetAmount: naira(20_000) })).id;
      expectStatus(await createRule(u, { priority: 1, method: 'fixed', value: naira(10_000), walletId }), 201);
      await creditSalary(u, naira(10_000));
    });
    test.afterAll(async () => u?.api.dispose());

    test('TC-WAL-003 target progress is balance / target @p2', async () => {
      const w = (await u.api.get(`/wallets/${walletId}`)).body;
      expect(w.balance).toBe(naira(10_000));
      expect(w.progressPercent).toBe(50);
    });

    test('TC-WAL-004 move-back rejects zero, negative, fractional and over-balance amounts @p1', async () => {
      for (const amount of [0, -100, 0.5, naira(10_000) + 1]) {
        expectStatus(await u.api.post(`/wallets/${walletId}/move`, { amount }), [400, 422], `move ${amount}`);
      }
      expect(await walletBalance(u, walletId)).toBe(naira(10_000));
      expect(await balanceOf(u)).toBe(0);
    });

    test('TC-WAL-005 a valid move-back updates both balances and is recorded as an internal movement @p1', async () => {
      const r = await u.api.post(`/wallets/${walletId}/move`, { amount: naira(2_500) });
      expectStatus(r, 200);
      expect(r.body.transaction.type, 'internal movement, not a beneficiary transfer').toBe('wallet_withdrawal');
      expect(r.body.transaction.fee).toBe(0);
      expect(await walletBalance(u, walletId)).toBe(naira(7_500));
      expect(await balanceOf(u)).toBe(naira(2_500));
      const detail = (await u.api.get(`/wallets/${walletId}`)).body;
      expect(detail.stats.totalAllocated).toBe(naira(10_000));
      expect(detail.stats.totalMovedBack).toBe(naira(2_500));
      const rec = await reconcile(u);
      expect(rec.actualSalaryBalance).toBe(rec.expectedSalaryBalance);
      expect(rec.actualWalletTotal).toBe(rec.expectedWalletTotal);
    });

    test('TC-WAL-006 a wallet with a non-zero balance cannot be deleted @p1', async () => {
      expectStatus(await u.api.delete(`/wallets/${walletId}`), [400, 409, 422], 'FR-09: non-zero wallet cannot be silently deleted');
      expectStatus(await u.api.get(`/wallets/${walletId}`), 200);
    });
  });
});

test.describe('Beneficiaries', () => {
  test('TC-BEN-001 account lookup validates bank and account number @p1', async ({ sharedVerifiedUser: u }) => {
    expectStatus(await u.api.post('/beneficiaries/resolve', { bankCode: '999999', accountNumber: '0123456789' }), 422, 'unknown bank');
    expectStatus(await u.api.post('/beneficiaries/resolve', { bankCode: '044', accountNumber: '123' }), [400, 422], 'short account number');
    expectStatus(await u.api.post('/beneficiaries/resolve', { bankCode: '044', accountNumber: 'ABCDEFGHIJ' }), [400, 422], 'letters');
    expectStatus(await u.api.post('/beneficiaries/resolve', { bankCode: '058', accountNumber: '0000000000' }), 422, 'no such account');
    const ok = await u.api.post('/beneficiaries/resolve', { bankCode: '044', accountNumber: '0123456789' });
    expectStatus(ok, 200);
    expect(ok.body.accountName, 'lookup returns a name for confirmation (FR-12)').toBeTruthy();
  });

  test.describe('beneficiary lifecycle', () => {
    test.describe.configure({ mode: 'default' });
    let u: TestUser;
    let benId: string;

    test.beforeAll(async () => {
      u = await createUser('verified');
      await setIncome(u, naira(10_000));
      benId = (await createBeneficiary(u, 2, 'Lifecycle')).id;
    });
    test.afterAll(async () => u?.api.dispose());

    test('TC-BEN-002 account numbers are masked in the list; duplicates are refused @p1', async () => {
      const list = (await u.api.get('/beneficiaries')).body.data as any[];
      const b = list.find((x) => x.id === benId);
      expect(b.maskedAccountNumber).toMatch(/^\*+\d{4}$/);
      const dup = await u.api.post('/beneficiaries', { bankCode: '044', accountNumber: '0690000032', categoryId: CATEGORY.familySupport });
      expectStatus(dup, 409, 'same bank account twice');
    });

    test('TC-BEN-003 beneficiary field validation @p2', async () => {
      const base = { bankCode: '044', accountNumber: '1234567890', categoryId: CATEGORY.familySupport };
      expectStatus(await u.api.post('/beneficiaries', { ...base, narration: 'x'.repeat(101) }), 400, 'narration 101 chars');
      expectStatus(await u.api.post('/beneficiaries', { ...base, accountNumber: '123456789' }), [400, 422], '9-digit account');
      expectStatus(await u.api.post('/beneficiaries', { ...base, categoryId: 'nope' }), 400, 'bad category');
    });

    test('TC-BEN-004 deleting a beneficiary removes its rule but keeps transaction history @p1', async () => {
      expectStatus(await createRule(u, { priority: 1, method: 'fixed', value: naira(1_000), beneficiaryId: benId }), 201);
      await creditSalary(u, naira(10_000));
      expect((await allTransactions(u)).filter((t) => t.type === 'beneficiary_payout')).toHaveLength(1);

      expectStatus(await u.api.delete(`/beneficiaries/${benId}`), [200, 204]);
      expect((await u.api.get('/split-rules')).body.pagination.total, 'its rule is deleted too').toBe(0);
      const history = (await allTransactions(u)).filter((t) => t.type === 'beneficiary_payout');
      expect(history, 'FR-12: removing a beneficiary does not delete historical transactions').toHaveLength(1);
      expectStatus(await u.api.get(`/transactions/${history[0].id}`), 200);
    });
  });
});
