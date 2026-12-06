import 'dotenv/config';

/**
 * Central configuration. Every value can be overridden through environment
 * variables (or a local .env file) so the same suite can point at another
 * environment (e.g. staging) without code changes.
 */
export const config = {
  apiBaseUrl:
    process.env.API_BASE_URL ?? 'https://paysplit-be-dev-14573850302.europe-west1.run.app/api/v1',
  webBaseUrl: process.env.WEB_BASE_URL ?? 'https://paysplit-dev-fe-14573850302.europe-west1.run.app',
  adminWebBaseUrl:
    process.env.ADMIN_WEB_BASE_URL ?? 'https://paysplit-admin-fe-dev-14573850302.europe-west2.run.app',
  mailApiBaseUrl: process.env.MAIL_API_BASE_URL ?? 'https://api.mail.tm',

  // Admin test credentials are provided by the assessment brief for the shared dev environment.
  // They are read from the environment so they never need to be committed.
  adminEmail: process.env.ADMIN_EMAIL ?? '',
  adminPassword: process.env.ADMIN_PASSWORD ?? '',

  // Sandbox identity number accepted by the KYC provider in test mode (see deliverables/1-test-plan-and-strategy.md).
  sandboxBvn: process.env.SANDBOX_BVN ?? '22222222222',

  /** Password given to every generated PaySplit test user. Meets the documented policy. */
  testUserPassword: process.env.TEST_USER_PASSWORD || 'Qa!Paysplit2026',
};
