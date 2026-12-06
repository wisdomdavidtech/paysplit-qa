/**
 * Refreshes the account pool (.auth/account-pool.json, git-ignored) from the admin API, so tests can
 * reuse existing test accounts instead of signing up new ones (see src/pool.ts).
 *
 *   npx tsx scripts/account-pool.ts
 *
 * Only this suite's own accounts are used: name "Qa Tester", email starting "psqa". Accounts whose
 * password was changed by a test simply fail to log in later and are skipped automatically.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { ApiClient } from '../src/api';
import { config } from '../src/config';
import { POOL_FILE } from '../src/pool';

const PER_KIND = 8;

(async () => {
  if (!config.adminEmail || !config.adminPassword) throw new Error('ADMIN_EMAIL / ADMIN_PASSWORD missing from .env');
  const api = await ApiClient.create();
  const login = await api.post('/admin/auth/login', { email: config.adminEmail, password: config.adminPassword }, { token: null });
  if (login.status !== 200) throw new Error(`admin login failed: HTTP ${login.status}`);
  const admin = api.withToken(login.body.accessToken);

  const unverified: string[] = [];
  const verified: string[] = [];
  for (let page = 1; page <= 30 && (unverified.length < PER_KIND || verified.length < PER_KIND); page++) {
    const rows: any[] = (await admin.get('/admin/users', { query: { page, limit: 100 } })).body.data ?? [];
    for (const u of rows) {
      if (!/^psqa/.test(u.email ?? '') || u.firstName !== 'Qa' || u.isActive === false) continue;
      if (u.kyc?.status === 'not_started' && unverified.length < PER_KIND) unverified.push(u.email);
      if (u.kyc?.status === 'approved' && u.salaryAccount?.status === 'active' && verified.length < PER_KIND) verified.push(u.email);
    }
    if (rows.length < 100) break;
  }
  mkdirSync(dirname(POOL_FILE), { recursive: true });
  writeFileSync(POOL_FILE, JSON.stringify({ refreshedAt: new Date().toISOString(), unverified, verified }, null, 2));
  console.log(`pool saved to ${POOL_FILE}: ${unverified.length} unverified, ${verified.length} verified (all existing accounts, none created)`);
  await api.dispose();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
