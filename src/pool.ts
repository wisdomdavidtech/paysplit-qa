/**
 * Account pool: reuse test accounts that already exist instead of signing up new ones.
 *
 * Every account the suite creates uses the same test password (config.testUserPassword), so any of
 * them can be logged into again. PaySplit offers no way to delete accounts, and the environment is
 * shared, so a test that only needs "some verified user" or "some unverified user" logs in to an
 * existing one. New signups happen only when the pool is empty or none of its accounts still fits.
 *
 * The pool lives in .auth/account-pool.json (git-ignored). Refresh it from the admin API with:
 *   npx tsx scripts/account-pool.ts
 */
import { existsSync, readFileSync } from 'node:fs';
import { ApiClient } from './api';
import { config } from './config';
import type { TestUser } from './actors';

export const POOL_FILE = '.auth/account-pool.json';
export type PoolKind = 'unverified' | 'verified';

function poolEmails(kind: PoolKind): string[] {
  if (!existsSync(POOL_FILE)) return [];
  try {
    const pool = JSON.parse(readFileSync(POOL_FILE, 'utf8'));
    return Array.isArray(pool[kind]) ? pool[kind] : [];
  } catch {
    return [];
  }
}

/** Logs in to an existing account; undefined if the login fails (for example, the password was changed). */
export async function loginExisting(email: string): Promise<TestUser | undefined> {
  const api = await ApiClient.create();
  const r = await api.post('/auth/login', { email, password: config.testUserPassword }, { token: null });
  if (r.status !== 200) {
    await api.dispose();
    return undefined;
  }
  const token: string = r.body.accessToken;
  return { id: r.body.user.id, email, password: config.testUserPassword, token, api: api.withToken(token) };
}

/** True if the account is still in the state the caller needs (unverified accounts can't have been verified since). */
async function stillFits(u: TestUser, kind: PoolKind): Promise<boolean> {
  const kyc = (await u.api.get('/kyc/status')).body?.kycStatus;
  if (kind === 'unverified') return kyc !== 'approved';
  if (kyc !== 'approved') return false;
  return (await u.api.get('/salary-account')).body?.status === 'active';
}

/**
 * An existing account of the given kind, or undefined if none fits. `slot` spreads parallel
 * workers over different accounts, so two workers never share one account at the same time.
 */
export async function reuseFromPool(kind: PoolKind, slot: number): Promise<TestUser | undefined> {
  const emails = poolEmails(kind);
  for (let i = 0; i < emails.length; i++) {
    const email = emails[(slot + i) % emails.length];
    const u = await loginExisting(email);
    if (!u) continue;
    if (await stillFits(u, kind)) return u;
    await u.api.dispose();
  }
  return undefined;
}
