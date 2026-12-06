/**
 * Exploratory script (not a test): walks one brand-new user through signup ->
 * email verification -> password -> login, printing every response so we can learn
 * the real API contract before writing assertions.
 *
 * Run: npx tsx scripts/explore-onboarding.ts
 */
import { writeFileSync } from 'node:fs';
import { ApiClient } from '../src/api';
import { Mailbox } from '../src/mailbox';
import { config } from '../src/config';

const show = (label: string, r: { status: number; body: any }) =>
  console.log(`\n== ${label} -> ${r.status}\n${JSON.stringify(r.body, null, 2)?.slice(0, 1500)}`);

(async () => {
  const api = await ApiClient.create();
  const mb = await Mailbox.create('explore');
  console.log('inbox:', mb.address);

  show('signup', await api.post('/auth/signup', { firstName: 'Qa', lastName: 'Explorer', email: mb.address }));
  const { code, subject } = await mb.waitForCode();
  console.log('email subject:', subject, 'code:', code);

  const verify = await api.post('/auth/email/verify', { email: mb.address, code });
  show('verify', verify);
  const setupToken = verify.body?.setupToken ?? verify.body?.token ?? verify.body?.accessToken;

  show('verify again (code reuse)', await api.post('/auth/email/verify', { email: mb.address, code }));

  const setPw = await api.post(
    '/auth/password/set',
    { password: config.testUserPassword, confirmPassword: config.testUserPassword },
    { token: setupToken },
  );
  show('password/set', setPw);

  const login = await api.post('/auth/login', { email: mb.address, password: config.testUserPassword });
  show('login', login);
  const token = login.body?.accessToken;
  if (token) console.log('JWT payload:', JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString()));

  const authed = api.withToken(token);
  for (const p of ['/auth/me', '/kyc/status', '/setup/progress', '/salary-account', '/dashboard/summary', '/split-rules/summary', '/wallets']) {
    show(`GET ${p}`, await authed.get(p));
  }

  writeFileSync('.cache-explore-user.json', JSON.stringify({ email: mb.address, token }, null, 2));
  await api.dispose();
})();
