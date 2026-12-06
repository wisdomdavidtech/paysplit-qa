/**
 * Hands-on demo of BUG-001 ("Run Now pays the beneficiaries a second time").
 * You do the important click yourself, in the real web app.
 *
 *   Step 1:  npx tsx scripts/demo-bug-001.ts setup
 *            Creates a brand-new verified test user, gives them rules, pays them a ₦100,000
 *            salary (which splits automatically) and prints the email and password to log in with.
 *   Step 2:  Log in to the web app with those details, open "Split Rules", press "Run Now", confirm.
 *   Step 3:  npx tsx scripts/demo-bug-001.ts check
 *            Reads the user's transactions and tells you how many times the beneficiary was paid.
 *
 * No real money moves: the dev environment simulates every payment.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { ApiClient } from '../src/api';
import { createBeneficiary, createRule, createUser, createWallet, creditSalary, naira, setIncome } from '../src/actors';
import { config } from '../src/config';

const FILE = '.cache-demo-bug-001.json'; // git-ignored, like every .cache-*.json file
const money = (kobo: number) => `₦${(kobo / 100).toLocaleString('en-NG', { minimumFractionDigits: 2 })}`;

async function summary(api: ApiClient) {
  const txns: any[] = (await api.get('/transactions', { query: { limit: 100 } })).body.data;
  const payouts = txns.filter((t) => t.type === 'beneficiary_payout' && t.status === 'success');
  const wallets: any[] = (await api.get('/wallets')).body.data ?? (await api.get('/wallets')).body;
  const account = (await api.get('/salary-account')).body;
  const runs: any[] = (await api.get('/split-runs')).body.data ?? [];
  console.log(`  Salary account balance : ${money(account.balance)}`);
  for (const w of wallets) console.log(`  Wallet "${w.name}"      : ${money(w.balance)}`);
  console.log(`  Payments to beneficiary: ${payouts.length} (${payouts.map((p) => money(p.amount)).join(', ') || 'none'})`);
  console.log(`  Split runs so far      : ${runs.length} (${runs.map((r) => `${r.trigger}`).join(', ')})`);
  return { payouts: payouts.length, runs: runs.length };
}

(async () => {
  const step = process.argv[2];

  if (step === 'setup') {
    console.log('Creating a verified test user (signup, email code, password, KYC). This takes about a minute...');
    const u = await createUser('verified');
    await setIncome(u, naira(100_000));
    const ben = await createBeneficiary(u, 0, 'Mum');
    const wallet = await createWallet(u, 'Savings');
    await createRule(u, { name: 'Pay Mum', priority: 1, method: 'fixed', value: naira(20_000), beneficiaryId: ben.id });
    await createRule(u, { name: 'Save 10%', priority: 2, method: 'percentage', value: 10, walletId: wallet.id });
    const credit = await creditSalary(u, naira(100_000));
    writeFileSync(FILE, JSON.stringify({ email: u.email, token: u.token }, null, 2));

    console.log('\nDone. A ₦100,000 salary arrived and was split AUTOMATICALLY:', credit.body.autoSplit ? 'yes' : 'no');
    await summary(u.api);
    console.log('\nThis is correct so far: Mum got ₦20,000 once, Savings got 10% = ₦10,000.');
    console.log('\nNOW YOUR TURN:');
    console.log(`  1. Open ${config.webBaseUrl} and press "Login".`);
    console.log(`  2. Email:    ${u.email}`);
    console.log(`     Password: ${config.testUserPassword}`);
    console.log('  3. Open "Split Rules", press "Run Now", read the dialog, then confirm "Run Now".');
    console.log('  4. Come back here and run:  npx tsx scripts/demo-bug-001.ts check');
    await u.api.dispose();
    return;
  }

  if (step === 'check') {
    if (!existsSync(FILE)) throw new Error('Run "npx tsx scripts/demo-bug-001.ts setup" first.');
    const { email, token } = JSON.parse(readFileSync(FILE, 'utf8'));
    const api = await ApiClient.create(token);
    console.log(`Test user: ${email}\n`);
    const { payouts, runs } = await summary(api);
    console.log('');
    if (runs < 2) console.log('Only the automatic split has run. Press "Run Now" in the web app first, then check again.');
    else if (payouts > 1) console.log(`BUG-001 REPRODUCED: the beneficiary was paid ${payouts} times for ONE salary. The PRD (FR-18) says Run Now must only use money "not previously allocated".`);
    else console.log('Run Now did NOT pay the beneficiary again. If this happens, BUG-001 may have been fixed.');
    console.log(`\nTo see the same thing in the admin app: Manage Users, search "${email}", press the eye icon, open the Transactions tab.`);
    await api.dispose();
    return;
  }

  console.log('Usage: npx tsx scripts/demo-bug-001.ts setup | check');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
