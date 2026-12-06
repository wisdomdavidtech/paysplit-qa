import type { TestUser } from './actors';

/**
 * Ledger reconciliation: recomputes every balance from the transaction history and
 * compares it with what the API reports. This encodes the core money invariant:
 *
 *   salary balance = Σ salary credits − Σ wallet allocations − Σ beneficiary payouts
 *                    − Σ fees + Σ moved back from wallets
 *   Σ wallet balances = Σ wallet allocations − Σ moved back
 *
 * If either equation fails, money was created or lost somewhere.
 */
export interface Reconciliation {
  credits: number;
  toWallets: number;
  payouts: number;
  fees: number;
  movedBack: number;
  expectedSalaryBalance: number;
  actualSalaryBalance: number;
  expectedWalletTotal: number;
  actualWalletTotal: number;
  references: string[];
}

export async function allTransactions(user: TestUser, query: Record<string, string> = {}): Promise<any[]> {
  const out: any[] = [];
  for (let page = 1; page < 50; page++) {
    const r = await user.api.get('/transactions', { query: { page, limit: 100, ...query } });
    if (r.status !== 200) throw new Error(`GET /transactions failed: ${r.status} ${JSON.stringify(r.body)}`);
    out.push(...r.body.data);
    if (page >= (r.body.pagination?.pages ?? 1)) break;
  }
  return out;
}

export async function reconcile(user: TestUser): Promise<Reconciliation> {
  const txns = (await allTransactions(user)).filter((t) => t.status === 'success');
  const sum = (type: string, field: 'amount' | 'fee' = 'amount') =>
    txns.filter((t) => t.type === type).reduce((acc, t) => acc + Number(t[field] ?? 0), 0);

  const credits = sum('salary_credit');
  const toWallets = sum('wallet_allocation');
  const payouts = sum('beneficiary_payout');
  const movedBack = sum('wallet_withdrawal');
  const fees = txns.reduce((acc, t) => acc + Number(t.fee ?? 0), 0);

  const salary = await user.api.get('/salary-account');
  const wallets = await user.api.get('/wallets');
  const walletList: any[] = Array.isArray(wallets.body) ? wallets.body : (wallets.body?.data ?? []);

  return {
    credits,
    toWallets,
    payouts,
    fees,
    movedBack,
    expectedSalaryBalance: credits - toWallets - payouts - fees + movedBack,
    actualSalaryBalance: salary.body.balance,
    expectedWalletTotal: toWallets - movedBack,
    actualWalletTotal: walletList.reduce((acc, w) => acc + Number(w.balance ?? 0), 0),
    references: txns.map((t) => t.reference),
  };
}
