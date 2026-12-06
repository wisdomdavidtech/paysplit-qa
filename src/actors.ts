import { ApiClient, type ApiResponse } from './api';
import { config } from './config';
import { syntheticPng } from './images';
import { Mailbox, sleep } from './mailbox';

/**
 * Test-data factory: builds users at any onboarding stage through the public API only
 * (no database seeding), so every test starts from a known, isolated state.
 *
 *   registered  -> account exists, email verified, password set, logged in
 *   verified    -> + KYC approved (profile, sandbox BVN, liveness) and salary account issued
 */
export type Stage = 'registered' | 'verified';

export interface TestUser {
  id: string;
  email: string;
  password: string;
  token: string;
  api: ApiClient;
  /** The throwaway inbox; only set for accounts created in this run (reused pool accounts have none). */
  mailbox?: Mailbox;
}

export const CATEGORY = {
  savings: '748e79a9-dddf-4f0d-9a5f-2883f6a25083',
  familySupport: 'dff210eb-a785-409c-acd2-a9bfe47db846',
  other: '3e88f12c-769a-48b5-a798-f34c282d4d71',
} as const;

/** Real Access Bank account numbers: the lookup is a live name enquiry, and payments are simulated, so nothing is ever paid to them. The names it returns are real personal data: never log or store them (test strategy, test data section). */
export const SANDBOX_ACCOUNTS = [
  { bankCode: '044', accountNumber: '0123456789' },
  { bankCode: '044', accountNumber: '1234567890' },
  { bankCode: '044', accountNumber: '0690000032' },
] as const;

export async function createUser(stage: Stage = 'verified', opts: { firstName?: string; lastName?: string } = {}): Promise<TestUser> {
  const api = await ApiClient.create();
  const mailbox = await Mailbox.create('psqa');
  const firstName = opts.firstName ?? 'Qa';
  const lastName = opts.lastName ?? 'Tester';

  // Signup: if the connection drops, the account may or may not exist. A retry that gets
  // 409 "already exists" proves the first attempt landed, so we carry on (reconcile, then retry).
  await reconciledSetupStep(
    'signup',
    () => withRateLimitRetry(() => api.post('/auth/signup', { firstName, lastName, email: mailbox.address }), 'signup'),
    async (err) => String(err).includes('HTTP 409'),
  );
  const { code } = await mailbox.waitForCode({ match: /verif/i });
  const verify = await reconciledSetupStep('email verify', () =>
    withRateLimitRetry(() => api.post('/auth/email/verify', { email: mailbox.address, code }), 'email verify'),
  );
  const set = await reconciledSetupStep('password set', () =>
    withRateLimitRetry(
      () =>
        api.post(
          '/auth/password/set',
          { password: config.testUserPassword, confirmPassword: config.testUserPassword },
          { token: verify.body.setupToken },
        ),
      'password set',
    ),
  );

  const user: TestUser = {
    id: set.body.user.id,
    email: mailbox.address,
    password: config.testUserPassword,
    token: set.body.accessToken,
    api: api.withToken(set.body.accessToken),
    mailbox,
  };
  if (stage === 'verified') await completeKyc(user);
  return user;
}

export async function completeKyc(user: TestUser, phoneNumber = '+2348031234567') {
  const kyc = async () => (await user.api.get('/kyc/status')).body;
  expectOk(await user.api.put('/kyc/profile', { countryCode: 'NG', phoneNumber }), 'kyc profile');
  // Each KYC POST consumes a limited attempt, so on a network error we first ASK the server
  // whether the step already passed, and only retry if it did not.
  await reconciledSetupStep(
    'kyc identity',
    async () => expectOk(await user.api.post('/kyc/identity/nigeria', { method: 'bvn', idNumber: config.sandboxBvn }), 'kyc identity'),
    async () => (await kyc()).steps?.identity?.status === 'passed',
  );
  await reconciledSetupStep(
    'kyc liveness',
    async () =>
      expectOk(
        await user.api.call('POST', '/kyc/liveness', {
          multipart: { selfie: { name: 'selfie.png', mimeType: 'image/png', buffer: syntheticPng() } },
        }),
        'kyc liveness',
      ),
    async () => (await kyc()).kycStatus === 'approved',
  );
  // Salary account issuance is asynchronous: poll instead of sleeping a fixed time.
  await pollUntil(async () => (await user.api.get('/salary-account')).body?.status === 'active', 30_000, 'salary account active');
}

// ---------- domain helpers (thin, intention-revealing wrappers) ----------

export const naira = (n: number) => Math.round(n * 100); // NGN -> kobo

export async function setIncome(user: TestUser, monthlyKobo: number, paydayDay = 28) {
  return expectOk(await user.api.put('/setup/income', { employerName: 'QA Employer Ltd', monthlyAmount: monthlyKobo, paydayDay }), 'set income');
}

export async function createWallet(user: TestUser, name: string, extra: Record<string, unknown> = {}) {
  const r = expectOk(
    await user.api.post('/wallets', { name, categoryId: CATEGORY.savings, accentColor: 'green', ...extra }),
    'create wallet',
  );
  return r.body as { id: string; name: string; balance: number };
}

export async function createBeneficiary(user: TestUser, accountIndex = 0, narration = 'QA beneficiary') {
  const acct = SANDBOX_ACCOUNTS[accountIndex];
  const r = expectOk(
    await user.api.post('/beneficiaries', { ...acct, categoryId: CATEGORY.familySupport, narration }),
    'create beneficiary',
  );
  return r.body as { id: string; accountName: string };
}

export interface RuleInput {
  name?: string;
  priority: number;
  method: 'fixed' | 'percentage';
  value: number;
  walletId?: string;
  beneficiaryId?: string;
  status?: 'active' | 'paused';
}

export function createRule(user: TestUser, r: RuleInput): Promise<ApiResponse> {
  return user.api.post('/split-rules', {
    name: r.name ?? `rule-p${r.priority}-${r.method}-${r.value}`,
    priority: r.priority,
    destinationType: r.walletId ? 'wallet' : 'beneficiary',
    ...(r.walletId ? { walletId: r.walletId } : { beneficiaryId: r.beneficiaryId }),
    method: r.method,
    value: r.value,
    ...(r.status ? { status: r.status } : {}),
  });
}

export async function creditSalary(user: TestUser, amountKobo: number, narration = 'QA salary') {
  // A credit is a non-idempotent POST: if the connection drops we must not blindly re-send it
  // (that would credit twice). Reconcile first: did a new salary credit land on the account?
  const creditCount = async () =>
    (await user.api.get('/transactions', { query: { type: 'salary', limit: 1 } })).body.pagination.total as number;
  const before = await creditCount();
  return reconciledSetupStep(
    'simulate credit',
    async () =>
      expectOk(
        await user.api.post('/salary-account/simulate-credit', { amount: amountKobo, senderName: 'QA Employer Ltd', narration }),
        'simulate credit',
      ),
    async () => {
      if ((await creditCount()) <= before) return false; // it did not happen: safe to re-send
      // It happened: rebuild the response the caller expects from the server's records.
      const transaction = (await user.api.get('/transactions', { query: { type: 'salary', limit: 1 } })).body.data[0];
      const latestRun = (await user.api.get('/split-runs', { query: { limit: 1 } })).body.data?.[0];
      const run = latestRun?.creditTransactionId === transaction.id ? (await user.api.get(`/split-runs/${latestRun.id}`)).body : undefined;
      return { status: 201, headers: {}, text: '', body: { transaction, autoSplit: Boolean(run), splitRun: run } } as ApiResponse;
    },
  );
}

export async function balanceOf(user: TestUser): Promise<number> {
  return (await user.api.get('/salary-account')).body.balance;
}

export async function walletBalance(user: TestUser, walletId: string): Promise<number> {
  return (await user.api.get(`/wallets/${walletId}`)).body.balance;
}

// ---------- plumbing ----------

export function expectOk<T extends ApiResponse>(res: T, what: string): T {
  if (res.status < 200 || res.status >= 300) {
    throw new Error(`[test setup] ${what} failed: HTTP ${res.status} ${JSON.stringify(res.body)?.slice(0, 400)}`);
  }
  return res;
}

/**
 * Runs a setup request and fails loudly if it did not succeed. Throttling (429) is already
 * waited out inside ApiClient (sensitive endpoints allow ~10 requests/min per IP here).
 */
export async function withRateLimitRetry(fn: () => Promise<ApiResponse>, what: string): Promise<ApiResponse> {
  return expectOk(await fn(), what);
}

/**
 * Runs a non-idempotent SETUP request safely on a flaky network:
 * on a transport error or 5xx it first checks `alreadyDone` (reconcile with the server's
 * state) and only re-sends when the step really did not happen. The same discipline the PRD
 * demands of PaySplit's transfers ("reconcile before retry") applied to our own test data.
 */
export async function reconciledSetupStep<T>(
  what: string,
  action: () => Promise<T>,
  /** Ask the server whether the step already happened. Return false, true, or the recovered result. */
  alreadyDone?: (err: unknown) => Promise<boolean | T>,
  attempts = 3,
): Promise<T> {
  let lastErr: unknown;
  for (let i = 1; i <= attempts; i++) {
    try {
      return await action();
    } catch (err) {
      lastErr = err;
      const transient = /ECONNRESET|ETIMEDOUT|socket hang up|fetch failed|HTTP 50[234]/i.test(String(err));
      const done = alreadyDone ? await alreadyDone(err).catch(() => false) : false;
      if (done) return (done === true ? undefined : done) as T;
      if (!transient) throw err;
      await sleep(2_000 * i);
    }
  }
  throw new Error(`[test setup] ${what} failed after ${attempts} attempts: ${String(lastErr)}`);
}

export async function pollUntil(check: () => Promise<boolean>, timeoutMs: number, what: string, intervalMs = 1_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await check()) return;
    await sleep(intervalMs);
  }
  throw new Error(`Timed out after ${timeoutMs}ms waiting for: ${what}`);
}
