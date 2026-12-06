/**
 * BRUTE-FORCE PROTECTION (Risk R7). Trips the per-IP login limiter on purpose. Other tests are
 * not affected: the API client waits out throttling (429), so they only slow down briefly.
 */
import { expect, test } from '../fixtures';

test('TC-AUTH-008 repeated failed logins are rate-limited (HTTP 429) @p1', async ({ anon }) => {
  const email = `bruteforce.${Date.now()}@example.com`;
  const statuses: number[] = [];
  for (let i = 0; i < 15; i++) {
    // rateLimit: 'return' = this test must SEE the 429 (the client would otherwise wait it out).
    const r = await anon.post('/auth/login', { email, password: `Wrong!Pass${i}` }, { token: null, rateLimit: 'return' });
    statuses.push(r.status);
    if (r.status === 429) break;
  }
  expect(statuses, `statuses: ${statuses.join(',')}`).toContain(429);
  expect(statuses.indexOf(429), 'limit should kick in within ~10 attempts').toBeLessThanOrEqual(12);
});
