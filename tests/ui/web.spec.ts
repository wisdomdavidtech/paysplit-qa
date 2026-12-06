/**
 * WEB APP UI SMOKE (Risk R10) - thin on purpose: business rules are proven at the API layer;
 * here we check what only the browser can show (rendering, escaping, dialogs, headers).
 * Test users are created through the API (fast, reliable) and then used in the browser.
 * The main UI user is built once by the "ui-setup" project (see ui-data.ts for why).
 */
import type { Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { SANDBOX_ACCOUNTS } from '../../src/actors';
import { config } from '../../src/config';
import { expect, test } from '../fixtures';
import { BEN_RULE_NAME, loadUiUser, PERCENT_RULE_NAME, type UiUser, XSS_NAME } from './ui-data';

/**
 * Logs in through the real form and CONFIRMS it worked by waiting for the dashboard.
 * The environment limits logins per IP, so late in a full run the API can answer 429 (or not
 * answer in time). Then it waits for the limit to reset and tries again. If it still can't get in,
 * it fails fast with the reason, instead of letting the test wait 10 minutes for a page it never reached.
 */
async function uiLogin(page: Page, email: string, password: string, opts: { expectRefusal?: boolean } = {}) {
  let lastStatus = 'no response';
  for (let attempt = 1; attempt <= 4; attempt++) {
    await page.goto('/');
    await page.getByRole('button', { name: 'Login' }).click();
    await page.locator('#login-email').fill(email);
    await page.locator('#login-password').fill(password);
    const response = page
      .waitForResponse((r) => /\/auth\/login/.test(r.url()) && r.request().method() === 'POST', { timeout: 30_000 })
      .catch(() => null);
    await page.getByRole('button', { name: 'Confirm' }).click();
    const status = (await response)?.status();
    lastStatus = status ? `HTTP ${status}` : 'no response within 30s';
    if (status !== undefined && status !== 429) {
      if (opts.expectRefusal) return; // e.g. the wrong-password test checks the error itself
      // Verified users land on the dashboard; unverified ones may be sent to a verification page.
      const landed = await page.waitForURL(/\/(dashboard|kyc|onboarding)/, { timeout: 30_000 }).then(() => true).catch(() => false);
      if (landed) return;
      break; // the API answered but the app didn't log in: retrying won't help
    }
    await page.waitForTimeout(61_000); // rate-limited or no answer: wait for the per-minute limit to reset
  }
  throw new Error(`UI login did not get past the login form (last answer: ${lastStatus})`);
}

test.describe('Web app: verified user with money', () => {
  test.describe.configure({ mode: 'default' });
  let u: UiUser;

  test.beforeAll(async () => {
    u = await loadUiUser(); // cheap: re-runs after a worker restart just re-read the file
  });
  test.afterAll(async () => u?.api.dispose());

  test('TC-UI-001 login lands on the dashboard and shows the same balance as the API @p1', async ({ page }) => {
    await uiLogin(page, u.email, u.password);
    await expect(page).toHaveURL(/\/dashboard/);
    const balance = (await u.api.get('/salary-account')).body.balance; // 7,000,000 kobo
    await expect(page.getByText('Salary Account Balance')).toBeVisible();
    await expect(page.getByText(`₦${(balance / 100).toLocaleString('en-NG')}`).first()).toBeVisible();
  });

  test('TC-UI-002 a rule name containing HTML is shown as text and never executed (stored XSS) @p1', async ({ page }) => {
    await uiLogin(page, u.email, u.password);
    await expect(page).toHaveURL(/\/dashboard/);
    await page.goto('/split-rules');
    await expect(page.getByText(XSS_NAME).first(), 'payload must render literally').toBeVisible();
    expect(await page.evaluate(() => (window as any).__xssFired), 'onerror handler must not run').toBeUndefined();
  });

  test('TC-UI-003 [BUG-014] Run Now shows a review of rules and expected allocations before confirming (FR-18) @p2 @known-bug', async ({ page }) => {
    await uiLogin(page, u.email, u.password);
    await page.goto('/split-rules');
    await page.getByRole('button', { name: 'Run Now' }).first().click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    // FR-18: "The user is shown a review of the rules and expected allocations before confirming."
    await expect(dialog, 'review must list each active rule').toContainText(PERCENT_RULE_NAME);
    await expect(dialog, 'review must show an expected amount').toContainText(/₦\s?\d/);
    await dialog.getByRole('button', { name: 'Cancel' }).click(); // never actually run it
  });

  test('TC-UI-004 [BUG-015] statements can be downloaded as CSV and PDF (PRD §6.1, Definition of Done) @p2 @known-bug', async ({ page }) => {
    await uiLogin(page, u.email, u.password);
    await page.goto('/transactions');
    await expect(page.getByRole('button', { name: /csv/i })).toBeVisible();
    // FR-22/23 say "CSV or PDF", but PRD §6.1 "Included in v1" ("Downloadable CSV and PDF statements") and the
    // Definition of Done ("Users can download CSV and PDF statements") require both formats.
    await expect(page.getByRole('button', { name: /pdf/i }), 'Definition of Done: "Users can download CSV and PDF statements"').toBeVisible();
  });

  test('TC-UI-008 [BUG-020] history can be filtered by status and date range, and a statement period chosen (FR-22/23) @p2 @known-bug', async ({ page }) => {
    await uiLogin(page, u.email, u.password);
    await page.goto('/transactions');
    await expect(page.getByRole('button', { name: /csv/i })).toBeVisible(); // page loaded
    const statusFilter = page.getByRole('combobox', { name: /status/i }).or(page.getByRole('button', { name: /status/i })).or(page.getByLabel(/status/i));
    const dateFilter = page.locator('input[type="date"]').or(page.getByRole('button', { name: /date|period|range/i })).or(page.getByLabel(/date|from|period/i));
    await expect(statusFilter.first(), 'FR-22: "Users can filter by transaction type, status, Wallet or Beneficiary, and date range"').toBeVisible();
    await expect(dateFilter.first(), 'FR-22/23: date range filter and statement "for a selected period"').toBeVisible();
  });

  test('TC-UI-009 [BUG-021] transaction detail shows the related split rule and provider reference (FR-23) @p2 @known-bug', async ({ page }) => {
    const payout = (await u.api.get('/transactions', { query: { type: 'beneficiary', limit: 10 } })).body.data
      .find((t: any) => t.type === 'beneficiary_payout');
    const detail = (await u.api.get(`/transactions/${payout.id}`)).body;
    expect(detail.providerReference, 'precondition: the API has a provider reference').toBeTruthy();

    await uiLogin(page, u.email, u.password);
    await page.goto('/transactions');
    await page.locator('tr', { hasText: /Transfer to/i }).first().locator('button').last().click();
    await expect(page.getByText('Transaction Details')).toBeVisible();
    await expect(page.locator('body'), 'FR-23: "related split rule or execution where applicable"').toContainText(BEN_RULE_NAME);
    await expect(page.locator('body'), 'FR-23: "payment provider reference where available"').toContainText(detail.providerReference);
  });

  /** Opens the newest beneficiary payout and downloads its receipt through the Export button. */
  async function downloadReceipt(page: Page) {
    const payout = (await u.api.get('/transactions', { query: { type: 'beneficiary', limit: 10 } })).body.data
      .find((t: any) => t.type === 'beneficiary_payout' && t.status === 'success');
    await uiLogin(page, u.email, u.password);
    await page.goto('/transactions');
    await page.locator('tr', { hasText: /Transfer to/i }).first().locator('button').last().click();
    await expect(page.getByText('Transaction Details')).toBeVisible();
    // The receipt is built from what the panel has loaded, so wait for the full detail, as a user
    // would. (Clicking Export before the fee and bank lines appear gave a shorter receipt once: O-8.)
    await expect(page.getByText('Fee', { exact: true })).toBeVisible();
    await expect(page.getByText('Bank', { exact: true })).toBeVisible();
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: /export/i }).click();
    const file = await (await download).path();
    return { payout, text: readFileSync(file, 'utf8') };
  }

  test('TC-UI-012 a successful transfer has a downloadable receipt with reference, amount, status and masked account (FR-23) @p2', async ({ page }) => {
    const { payout, text } = await downloadReceipt(page);
    expect(text, 'receipt: transaction reference').toContain(payout.reference);
    expect(text, 'receipt: amount').toMatch(/Amount:\s*₦5,000\b/);
    expect(text, 'receipt: status').toMatch(/Status:\s*success/i);
    expect(text, 'receipt: date').toMatch(/\b20\d\d\b/);
    expect(text, 'receipt: destination').toMatch(/Destination Type:\s*Beneficiary/i);
    expect(text, 'receipt: account number masked').toMatch(/\*{3,}\d{4}/);
    expect(text, 'the full account number never appears on a shareable receipt').not.toContain(SANDBOX_ACCOUNTS[0].accountNumber);
  });

  test('TC-UI-013 [BUG-024] the receipt states where the money came from (FR-23 "source") @p3 @known-bug', async ({ page }) => {
    const { text } = await downloadReceipt(page);
    expect(text, 'FR-23: "The receipt contains the relevant transaction reference, amount, date, source, destination and status"').toMatch(/(from|source)[^:\n]*:/i);
  });

  /**
   * Names of form labels the user can't read because another element is painted over their top edge.
   * The page also holds hidden copies of some label texts (behind the inputs), so a label only
   * counts as hidden when EVERY on-screen copy of its text is covered.
   */
  async function coveredLabels(page: Page, labels: string[]) {
    return page.evaluate((wanted) => {
      const hidden: string[] = [];
      for (const label of wanted) {
        const copies: boolean[] = []; // true = this copy is covered
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
          if (!(n.nodeValue ?? '').trim().startsWith(label)) continue;
          const range = document.createRange();
          range.selectNodeContents(n);
          const r = range.getBoundingClientRect();
          if (!r.width || !r.height) continue;
          const owner = n.parentElement!;
          const onTop = document.elementFromPoint(r.left + 2, r.top + 2);
          copies.push(Boolean(onTop && onTop !== owner && !owner.contains(onTop)));
        }
        if (copies.length && copies.every(Boolean)) hidden.push(label);
      }
      return hidden;
    }, labels);
  }

  test('TC-UI-014 [BUG-025] the first field labels of the wallet and beneficiary forms are fully visible @p3 @known-bug', async ({ page }) => {
    await uiLogin(page, u.email, u.password);
    await page.goto('/destinations');
    await page.getByRole('button', { name: /create wallet/i }).first().click();
    await expect(page.getByText('Create New Wallet')).toBeVisible();
    await expect(page.getByPlaceholder(/children school fees/i)).toBeVisible();
    await page.waitForTimeout(700); // let the opening animation finish before measuring
    const walletHidden = await coveredLabels(page, ['Wallet Name', 'Select Category', 'Budget Target Amount']);
    await page.keyboard.press('Escape');

    await page.goto('/destinations?tab=beneficiaries');
    await page.getByRole('button', { name: /beneficiar/i }).last().click();
    await expect(page.getByText('Add Recipient/Beneficiary')).toBeVisible();
    // Wait until the bank list has loaded: measuring a half-drawn form gave a false "covered" once.
    await expect(page.getByPlaceholder(/search for a bank/i).first()).toBeVisible();
    await page.waitForTimeout(700);
    const beneficiaryHidden = await coveredLabels(page, ['Bank Name', 'Account Number']);

    expect([...walletHidden, ...beneficiaryHidden], 'labels painted over by the dialog header').toEqual([]);
  });

  test('TC-UI-015 the wallet form\'s rule button saves the wallet and opens rule creation for it (FR-09) @p2', async ({ page }) => {
    const name = `UI wallet ${Date.now()}`;
    await uiLogin(page, u.email, u.password);
    await page.goto('/destinations');
    await page.getByRole('button', { name: /create wallet/i }).first().click();
    await page.getByPlaceholder(/children school fees/i).fill(name);
    await page.locator('select').first().selectOption({ label: 'Savings' });
    await page.getByPlaceholder(/1,500,000/).fill('50000'); // the buttons stay disabled until a target is given (or "No Targeted Amount" ticked)
    await page.getByRole('button', { name: /rule/i }).click(); // "Save Wallet and Create Split Rule" in FR-09

    await expect(page.getByText('Create Split Rule')).toBeVisible();
    await expect(page.locator('select', { hasText: name }).first(), 'the new wallet is preselected as the destination').toBeVisible();
    const wallets = (await u.api.get('/wallets')).body;
    expect((wallets.data ?? wallets).map((w: any) => w.name), 'the wallet was saved').toContain(name);
  });

  test('TC-UI-016 [BUG-026] the button that saves a wallet and opens rule creation says it saves the wallet (FR-09) @p3 @known-bug', async ({ page }) => {
    await uiLogin(page, u.email, u.password);
    await page.goto('/destinations');
    await page.getByRole('button', { name: /create wallet/i }).first().click();
    const label = (await page.getByRole('button', { name: /rule/i }).innerText()).trim();
    expect(label, 'FR-09 names this action "Save Wallet and Create Split Rule"; the label should say the wallet is saved').toMatch(/save/i);
  });
});

test.describe('Web app: login and unverified state', () => {
  test('TC-UI-005 wrong password shows an error and stays on the login form @p1', async ({ page, sharedRegisteredUser: u }) => {
    await uiLogin(page, u.email, 'Wrong!Pass123', { expectRefusal: true });
    await expect(page.getByText(/invalid email or password/i)).toBeVisible();
    await expect(page).not.toHaveURL(/\/dashboard/);
  });

  test('TC-UI-006 an unverified user is told to complete verification @p2', async ({ page, sharedRegisteredUser: u }) => {
    await uiLogin(page, u.email, u.password);
    await expect(page).toHaveURL(/\/(dashboard|kyc|onboarding)/);
    await expect(page.getByText(/verif|kyc/i).first()).toBeVisible();
  });
});

test.describe('Web app: transport and browser security', () => {
  test('TC-UI-007 [BUG-010] the web app sends standard security headers @p2 @known-bug', async ({ request }) => {
    const res = await request.get(config.webBaseUrl);
    const h = res.headers();
    const missing = [
      'content-security-policy',
      'strict-transport-security',
      'x-content-type-options',
    ].filter((name) => !h[name]);
    const framing = h['x-frame-options'] || /frame-ancestors/.test(h['content-security-policy'] ?? '');
    expect({ missing, clickjackingProtection: Boolean(framing) }, `security headers sent: ${JSON.stringify(h)}`).toEqual({ missing: [], clickjackingProtection: true });
  });
});
