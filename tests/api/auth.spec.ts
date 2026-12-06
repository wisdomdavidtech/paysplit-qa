/**
 * AUTHENTICATION & SESSIONS (Risk R7).
 * Oracle: PRD FR-01 (registration, email verification, password policy), FR-26, Scope §6
 * (rate limiting & abuse protection), OWASP ASVS session-management basics.
 */
import { withRateLimitRetry } from '../../src/actors';
import type { ApiClient } from '../../src/api';
import { config } from '../../src/config';
import { Mailbox } from '../../src/mailbox';
import { expect, expectStatus, test } from '../fixtures';

/**
 * Anonymous (or setup-token) calls to the auth endpoints. Throttling (429) on this shared
 * environment is waited out by ApiClient; rate limiting itself is tested in rate-limit.spec.ts.
 */
const login = (api: ApiClient, email: string, password: string) => api.post('/auth/login', { email, password }, { token: null });
const authPost = (api: ApiClient, path: string, body: unknown, token?: string) => api.post(path, body, token ? { token } : { token: null });

test.describe('Registration and email verification', () => {
  test('TC-AUTH-001 a registered user can log in and sees their onboarding state @p1', async ({ freshRegisteredUser: u, anon }) => {
    const r = await login(anon, u.email, u.password);
    expectStatus(r, 200);
    expect(r.body.tokenType).toBe('Bearer');
    const me = await anon.get('/auth/me', { token: r.body.accessToken });
    expectStatus(me, 200);
    expect(me.body.user.id).toBe(u.id);
    expect(me.body.onboarding.emailVerified).toBe(true);
    expect(me.body.onboarding.nextStep).toBe('kyc');
    expect(JSON.stringify(me.body), 'password hash must never be returned').not.toMatch(/password(Hash)?"\s*:\s*"/i);
  });

  test('TC-AUTH-002 email codes: wrong and reused codes fail; the setup token is single-purpose; password policy is enforced @p1', async ({ anon }) => {
    const mb = await Mailbox.create('psqaauth');
    await withRateLimitRetry(() => anon.post('/auth/signup', { firstName: 'Qa', lastName: 'Auth', email: mb.address }), 'signup');
    const { code } = await mb.waitForCode({ match: /verif/i });

    await test.step('wrong code is rejected', async () => {
      const wrong = code === '000000' ? '111111' : '000000';
      expectStatus(await authPost(anon, '/auth/email/verify', { email: mb.address, code: wrong }), 401);
    });
    const ok = await authPost(anon, '/auth/email/verify', { email: mb.address, code });
    expectStatus(ok, 200, 'correct code');
    const setupToken = ok.body.setupToken;

    await test.step('a used code cannot be replayed', async () => {
      expectStatus(await authPost(anon, '/auth/email/verify', { email: mb.address, code }), 401);
    });
    await test.step('the setup token is not an access token', async () => {
      expectStatus(await anon.get('/wallets', { token: setupToken }), 401);
    });
    await test.step('password policy: min 8 chars, upper, lower, digit, special; must match', async () => {
      for (const [password, confirm] of [
        ['Sh0rt!a', 'Sh0rt!a'], // 7 chars
        ['alllowercase1!', 'alllowercase1!'],
        ['ALLUPPERCASE1!', 'ALLUPPERCASE1!'],
        ['NoDigitsHere!', 'NoDigitsHere!'],
        ['NoSpecial1234', 'NoSpecial1234'],
        ['Valid!Pass123', 'Different!Pass123'],
      ]) {
        const r = await authPost(anon, '/auth/password/set', { password, confirmPassword: confirm }, setupToken);
        expectStatus(r, 400, `password "${password}" / "${confirm}"`);
      }
    });
    expectStatus(
      await authPost(anon, '/auth/password/set', { password: config.testUserPassword, confirmPassword: config.testUserPassword }, setupToken),
      200,
      'valid password',
    );
  });
});

test.describe('Sessions and tokens', () => {
  test('TC-AUTH-003 logout invalidates the access token immediately @p1', async ({ freshRegisteredUser: u }) => {
    expectStatus(await u.api.get('/auth/me'), 200);
    expectStatus(await u.api.post('/auth/logout'), 200);
    expectStatus(await u.api.get('/auth/me'), 401, 'old token after logout');
  });

  test('TC-AUTH-004 tampered, unsigned and garbage tokens are rejected @p1', async ({ sharedRegisteredUser: u, anon }) => {
    const [h, p, s] = u.token.split('.');
    const payload = JSON.parse(Buffer.from(p, 'base64url').toString());
    const forged = Buffer.from(JSON.stringify({ ...payload, id: '00000000-0000-4000-8000-000000000000' })).toString('base64url');
    const noneHeader = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
    for (const [label, token] of [
      ['payload changed, original signature', `${h}.${forged}.${s}`],
      ['alg=none', `${noneHeader}.${p}.`],
      ['garbage', 'not-a-jwt'],
      ['expired-looking', `${h}.${Buffer.from(JSON.stringify({ ...payload, exp: 1 })).toString('base64url')}.${s}`],
    ]) {
      expectStatus(await anon.get('/auth/me', { token }), 401, label);
    }
  });

  test('TC-AUTH-005 password change: requires the current password, enforces policy, retires the old password @p1', async ({ freshRegisteredUser: u, anon }) => {
    const newPassword = 'Qa!Changed2026';
    expectStatus(
      await u.api.post('/auth/password/change', { currentPassword: 'Wrong!Pass123', newPassword, confirmPassword: newPassword }),
      [400, 401, 403],
      'wrong current password',
    );
    expectStatus(
      await u.api.post('/auth/password/change', { currentPassword: u.password, newPassword: 'weakpass', confirmPassword: 'weakpass' }),
      400,
      'weak new password',
    );
    expectStatus(
      await u.api.post('/auth/password/change', { currentPassword: u.password, newPassword, confirmPassword: newPassword }),
      [200, 201],
      'valid change',
    );
    expectStatus(await login(anon, u.email, u.password), 401, 'old password');
    expectStatus(await login(anon, u.email, newPassword), 200, 'new password');
  });
});

test.describe('Account enumeration', () => {
  test('TC-AUTH-006 login and forgot-password responses do not reveal whether an email is registered @p2', async ({ sharedRegisteredUser: u, anon }) => {
    const known = await login(anon, u.email, 'Wrong!Pass123');
    const unknown = await login(anon, `nobody.${Date.now()}@example.com`, 'Wrong!Pass123');
    expect(known.status).toBe(unknown.status);
    expect(known.body.message).toBe(unknown.body.message);

    const f1 = await authPost(anon, '/auth/password/forgot', { email: u.email });
    const f2 = await authPost(anon, '/auth/password/forgot', { email: `nobody.${Date.now()}@example.com` });
    expect(f1.status).toBe(f2.status);
    expect(f1.body.message).toBe(f2.body.message);
  });

  test('TC-AUTH-007 [BUG-011] signup with an existing email does not confirm the account exists @p3 @known-bug', async ({ sharedRegisteredUser: u, anon }) => {
    const r = await authPost(anon, '/auth/signup', { firstName: 'Qa', lastName: 'Dup', email: u.email });
    // Best practice: answer exactly like a new signup and email the real owner instead.
    expect(r.status, `response: ${JSON.stringify(r.body)}`).not.toBe(409);
  });
});
