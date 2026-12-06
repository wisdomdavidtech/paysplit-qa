/**
 * NOTIFICATIONS & TRANSACTIONAL EMAIL (Risk R10, and R8 for privacy).
 * Oracle: PRD FR-24 (supported emails: salary received, receipt for each successful
 * disbursement, ...; "duplicate notifications for the same event are avoided"; "sensitive identity
 * and account information is not unnecessarily exposed"; "notification preferences do not change
 * the execution or status of financial transactions"). Scope §6 lists notifications as
 * "easy to forget, still graded".
 *
 * Every test user already has a real mail.tm inbox (used for the signup code), so the emails
 * PaySplit sends can be read and checked like any other output.
 */
import {
  SANDBOX_ACCOUNTS, createBeneficiary, createRule, createUser, createWallet, creditSalary, naira, pollUntil, setIncome,
  type TestUser,
} from '../../src/actors';
import { config } from '../../src/config';
import { expect, expectStatus, runOf, test } from '../fixtures';

interface Email { id: string; subject: string; text: string }

// Message bodies never change, so each is downloaded once. Polling an inbox then costs one
// request per poll, which keeps us well inside mail.tm's rate limit.
const bodies = new Map<string, string>();

async function inbox(u: TestUser): Promise<Email[]> {
  const out: Email[] = [];
  for (const m of await u.mailbox!.messages()) {
    if (!bodies.has(m.id)) {
      const raw = await u.mailbox!.messageText(m.id);
      bodies.set(m.id, raw.replace(/<[^>]+>/g, ' ').replace(/&nbsp;|\s+/g, ' '));
    }
    out.push({ id: m.id, subject: m.subject ?? '', text: bodies.get(m.id)! });
  }
  return out;
}

const SPLIT_EMAIL = /split complete/i;
const RECEIVED_EMAIL = /received/i;

/** The split email is the last one PaySplit sends for a credit, so once it is here the batch is in. */
async function waitForSplitEmail(u: TestUser): Promise<Email[]> {
  let mails: Email[] = [];
  await pollUntil(async () => (mails = await inbox(u)).some((m) => SPLIT_EMAIL.test(m.subject)), 120_000, '"split complete" email', 3_000);
  return mails;
}

/** A verified user with one wallet rule and one beneficiary rule, then one salary credit. */
async function creditedUser(beforeCredit?: (u: TestUser) => Promise<void>) {
  const u = await createUser('verified');
  await setIncome(u, naira(100_000));
  const wallet = await createWallet(u, 'Savings');
  const ben = await createBeneficiary(u, 0, 'Family support');
  expectStatus(await createRule(u, { priority: 1, method: 'percentage', value: 10, walletId: wallet.id }), 201);
  expectStatus(await createRule(u, { priority: 2, method: 'fixed', value: naira(5_000), beneficiaryId: ben.id }), 201);
  if (beforeCredit) await beforeCredit(u);
  const credit = await creditSalary(u, naira(100_000));
  expectStatus(credit, 201, 'salary credit');
  return { u, credit: credit.body, run: runOf(credit.body) };
}

test.describe('Notifications for one salary credit', () => {
  test.describe.configure({ mode: 'default' });
  let u: TestUser;
  let creditTxnId: string;
  let runId: string;
  let mails: Email[];

  test.beforeAll(async () => {
    const arranged = await creditedUser();
    u = arranged.u;
    creditTxnId = arranged.credit.transaction.id;
    runId = arranged.run.id;
    mails = await waitForSplitEmail(u);
  });
  test.afterAll(async () => u?.api.dispose());

  test('TC-NOTIF-001 one credit sends exactly one "salary received" and one "split complete" notification, in-app and by email @p2', async () => {
    const list = (await u.api.get('/notifications', { query: { limit: 50 } })).body.data as any[];
    const received = list.filter((n) => n.type === 'salary_received');
    const split = list.filter((n) => n.type === 'split_completed');
    expect(received, 'FR-24: one in-app "salary received" per credit (no duplicates)').toHaveLength(1);
    expect(split, 'FR-24: one in-app "split complete" per run (no duplicates)').toHaveLength(1);
    expect(received[0].data?.transactionId, 'the notification points at the right credit').toBe(creditTxnId);
    expect(split[0].data?.splitRunId, 'the notification points at the right split run').toBe(runId);

    const subjects = mails.map((m) => m.subject);
    expect(subjects.filter((s) => RECEIVED_EMAIL.test(s)), `FR-24 "Salary received" email, once. Inbox: ${JSON.stringify(subjects)}`).toHaveLength(1);
    expect(subjects.filter((s) => SPLIT_EMAIL.test(s)), `one split email per run. Inbox: ${JSON.stringify(subjects)}`).toHaveLength(1);
  });

  test('TC-NOTIF-002 emails do not expose codes in subject lines, the BVN, or full account numbers @p2', async () => {
    const accounts = (await u.api.get('/salary-account')).body;
    const fullNumbers = [
      ...new Set([accounts.accountNumber, ...(accounts.accounts ?? []).map((a: any) => a.accountNumber), SANDBOX_ACCOUNTS[0].accountNumber]),
    ].filter(Boolean) as string[];
    expect(fullNumbers.length, 'precondition: we know the full account numbers to look for').toBeGreaterThan(1);
    expect(mails.length, 'precondition: the inbox holds the onboarding and money emails').toBeGreaterThanOrEqual(4);

    for (const m of mails) {
      expect(m.subject, 'one-time codes belong in the body, not in a subject shown on lock screens').not.toMatch(/\b\d{6}\b/);
      expect(m.text, `"${m.subject}" must not contain the BVN`).not.toContain(config.sandboxBvn);
      for (const n of fullNumbers) expect(m.text, `"${m.subject}" must not contain a full account number`).not.toContain(n);
    }
  });

  // Last in this group on purpose: a failing test restarts the worker, which would re-run beforeAll.
  test('TC-NOTIF-003 [BUG-023] a successful beneficiary transfer sends a receipt email (FR-24) @p2 @known-bug', async () => {
    const payout = (await u.api.get('/transactions', { query: { type: 'beneficiary', limit: 5 } })).body.data
      .find((t: any) => t.type === 'beneficiary_payout' && t.status === 'success');
    expect(payout, 'precondition: the beneficiary was paid').toBeTruthy();

    // The split email already arrived; give a separate receipt email a generous extra window.
    let receipts: Email[] = [];
    await pollUntil(async () => {
      receipts = (await inbox(u)).filter((m) => m.text.includes(payout.reference) || /receipt/i.test(m.subject));
      return receipts.length > 0;
    }, 60_000, 'receipt email', 5_000).catch(() => undefined);
    const subjects = (await inbox(u)).map((m) => m.subject);
    expect(receipts.length, `FR-24 "Receipt for each successful disbursement" for ${payout.reference}. Inbox: ${JSON.stringify(subjects)}`).toBeGreaterThan(0);
  });
});

test('TC-NOTIF-004 switching off an email topic stops that email, but not the money movement or the in-app notice @p2', async () => {
  const { u } = await creditedUser(async (user) => {
    const pref = await user.api.put('/users/me/notification-preferences', { email: { salaryReceived: false } });
    expectStatus(pref, 200);
    expect(pref.body.preferences.email.salaryReceived).toBe(false);
  });
  try {
    const mails = await waitForSplitEmail(u); // other emails still flow, so a missing one is meaningful
    expect(mails.map((m) => m.subject).filter((s) => RECEIVED_EMAIL.test(s)), 'the user opted out of this email').toHaveLength(0);

    const list = (await u.api.get('/notifications', { query: { limit: 50 } })).body.data as any[];
    expect(list.some((n) => n.type === 'salary_received'), 'the in-app record is not an optional email').toBe(true);
    const txns = (await u.api.get('/transactions', { query: { limit: 20 } })).body.data as any[];
    expect(txns.some((t) => t.type === 'beneficiary_payout' && t.status === 'success'), 'FR-24: preferences do not change execution').toBe(true);
  } finally {
    await u.api.dispose();
  }
});
