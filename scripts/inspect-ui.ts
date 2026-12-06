/**
 * Exploratory helper: logs a saved test user into the web app and records what the
 * Transactions screens offer (buttons, filters, detail fields), with screenshots in .cache/.
 *
 *   npx tsx scripts/inspect-ui.ts <saved-user-name>      e.g.  npx tsx scripts/inspect-ui.ts u2
 */
import { chromium } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { config } from '../src/config';

(async () => {
  const name = process.argv[2] ?? 'u2';
  const { email } = JSON.parse(readFileSync(`.cache-${name}.json`, 'utf8'));
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });

  await page.goto(config.webBaseUrl);
  await page.getByRole('button', { name: 'Login' }).click();
  await page.locator('#login-email').fill(email);
  await page.locator('#login-password').fill(config.testUserPassword);
  await page.getByRole('button', { name: 'Confirm' }).click();
  await page.waitForURL(/dashboard/, { timeout: 30_000 });

  await page.goto(`${config.webBaseUrl}/transactions`);
  await page.waitForLoadState('networkidle');
  const controls = await page.$$eval('button, a, input, select', (els) =>
    els
      .map((e) => `${e.tagName.toLowerCase()} | ${(e.textContent ?? '').trim().slice(0, 40)} | ${e.getAttribute('placeholder') ?? ''} | ${e.getAttribute('type') ?? ''}`)
      .filter((l) => !/^a \|  \|/.test(l)),
  );
  console.log('--- transactions page controls ---\n' + controls.join('\n'));
  await page.screenshot({ path: '.cache/ui-transactions.png', fullPage: true });

  // Open the first beneficiary payout row (has the richest detail: fee, provider reference, rule).
  const row = page.locator('tr', { hasText: /Transfer to/i }).first();
  if (await row.isVisible().catch(() => false)) {
    await row.locator('button').last().click();
    await page.waitForTimeout(2_000);
    const text = (await page.locator('body').innerText()).replace(/\n{2,}/g, '\n');
    const start = Math.max(0, text.indexOf('Showing'));
    console.log('--- after opening the row action ---\n' + text.slice(start, start + 2500));
    await page.screenshot({ path: '.cache/ui-transaction-detail.png', fullPage: true });
  } else {
    console.log('no beneficiary transfer row visible');
  }
  await browser.close();
})();
