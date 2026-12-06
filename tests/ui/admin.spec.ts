/**
 * ADMIN PORTAL UI SMOKE. Admin credentials come from the environment (.env), never the code.
 */
import { config } from '../../src/config';
import { expect, test } from '../fixtures';

test.describe('Admin portal UI', () => {
  test.beforeEach(async ({ page }) => {
    test.skip(!config.adminEmail, 'ADMIN_EMAIL not configured');
    await page.goto(`${config.adminWebBaseUrl}/login`);
  });

  test('TC-UI-010 admin can sign in and sees the overview statistics @p1', async ({ page }) => {
    await page.getByPlaceholder('Enter your email').fill(config.adminEmail);
    await page.locator('input[type=password]').fill(config.adminPassword);
    await page.getByRole('button', { name: 'Confirm' }).click();
    await expect(page).toHaveURL(/\/overview/);
    for (const card of ['Total Users', 'Verified Users', 'Total Salary Paid']) {
      await expect(page.getByText(card).first()).toBeVisible();
    }
  });

  test('TC-UI-011 [BUG-004] "Forgot password" opens a reset flow (FR-29) @p2 @known-bug', async ({ page }) => {
    const before = page.url();
    await page.getByText('Forgot password').click();
    await page.waitForTimeout(1_500); // give a client-side route or modal time to appear
    const navigated = page.url() !== before && !page.url().endsWith('#');
    const resetUi = await page.getByText(/reset|recover|send (a )?code/i).first().isVisible().catch(() => false);
    expect(navigated || resetUi, 'clicking "Forgot password" does nothing (href="#")').toBe(true);
  });
});
