import { test as base, expect } from '@playwright/test';
import { createUser, withRateLimitRetry, type TestUser } from '../src/actors';
import { ApiClient, type ApiResponse } from '../src/api';
import { config } from '../src/config';
import { reuseFromPool } from '../src/pool';

/**
 * Fixtures = the test data each test needs, created on demand and cleaned up after.
 *
 *   fresh*  (test-scoped)   a brand-new user, ONLY for tests that need a clean state no other
 *                           test may have touched: a first salary of the pay cycle, a KYC step
 *                           that can't be undone, a password change or a logout.
 *   shared* (worker-scoped) one user per worker, reused by every test that only reads, or only
 *                           tries things that are refused. The environment is shared with other
 *                           people and users can't be deleted, so tests reuse accounts wherever
 *                           a clean state isn't required.
 */
type TestFixtures = {
  freshVerifiedUser: TestUser;
  freshRegisteredUser: TestUser;
  anon: ApiClient;
};
type WorkerFixtures = {
  sharedVerifiedUser: TestUser;
  sharedRegisteredUser: TestUser;
  /** Unverified user the KYC-gating tests share: they try restricted actions, which are refused,
   *  so its KYC state never changes. Kept apart from sharedRegisteredUser (login and UI tests). */
  sharedUnverifiedUser: TestUser;
  admin: ApiClient;
};

export const test = base.extend<TestFixtures, WorkerFixtures>({
  freshVerifiedUser: async ({}, use) => {
    const u = await createUser('verified');
    await use(u);
    await u.api.dispose();
  },
  freshRegisteredUser: async ({}, use) => {
    const u = await createUser('registered');
    await use(u);
    await u.api.dispose();
  },
  anon: async ({}, use) => {
    const api = await ApiClient.create();
    await use(api);
    await api.dispose();
  },
  sharedVerifiedUser: [
    async ({}, use) => {
      const u = await createUser('verified');
      await use(u);
      await u.api.dispose();
    },
    { scope: 'worker', timeout: 600_000 },
  ],
  // Both unverified fixtures first log in to an EXISTING account from the pool (src/pool.ts) and
  // only sign up a new one if none fits. Different slots keep parallel workers on different accounts.
  sharedRegisteredUser: [
    async ({}, use, workerInfo) => {
      const u = (await reuseFromPool('unverified', workerInfo.parallelIndex * 2)) ?? (await createUser('registered'));
      await use(u);
      await u.api.dispose();
    },
    { scope: 'worker', timeout: 600_000 },
  ],
  sharedUnverifiedUser: [
    async ({}, use, workerInfo) => {
      const u = (await reuseFromPool('unverified', workerInfo.parallelIndex * 2 + 1)) ?? (await createUser('registered'));
      await use(u);
      await u.api.dispose();
    },
    { scope: 'worker', timeout: 600_000 },
  ],
  admin: [
    async ({}, use) => {
      if (!config.adminEmail || !config.adminPassword) {
        throw new Error('ADMIN_EMAIL / ADMIN_PASSWORD not set: copy .env.example to .env');
      }
      const api = await ApiClient.create();
      const login = await withRateLimitRetry(
        () => api.post('/admin/auth/login', { email: config.adminEmail, password: config.adminPassword }),
        'admin login',
      );
      const admin = api.withToken(login.body.accessToken);
      await use(admin);
      await api.dispose();
    },
    { scope: 'worker' },
  ],
});

export { expect };

/** Asserts an HTTP status and prints the response body when it does not match. */
export function expectStatus(res: ApiResponse, expected: number | number[], context = '') {
  const list = Array.isArray(expected) ? expected : [expected];
  expect(
    list,
    `${context} expected HTTP ${list.join('/')} but got ${res.status}: ${JSON.stringify(res.body)?.slice(0, 500)}`,
  ).toContain(res.status);
}

/** The split run object is returned either bare or wrapped as {splitRun}. */
export const runOf = (body: any) => body?.splitRun ?? body;
