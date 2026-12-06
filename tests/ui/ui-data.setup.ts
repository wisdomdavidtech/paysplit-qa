/**
 * Runs once before the "ui" project (see playwright.config.ts): builds a verified user whose
 * salary has been split, and saves it for the browser tests. Built through the API because
 * that is fast and reliable; the browser tests then check what the UI shows for it.
 */
import { test as setup, expect } from '@playwright/test';
import { createBeneficiary, createRule, createUser, createWallet, creditSalary, naira, setIncome } from '../../src/actors';
import { BEN_RULE_NAME, PERCENT_RULE_NAME, saveUiUser, XSS_NAME } from './ui-data';

setup('create a verified UI user whose salary has been split', async () => {
  const u = await createUser('verified');
  await setIncome(u, naira(100_000));
  const w = await createWallet(u, 'UI wallet');
  const w2 = await createWallet(u, 'UI second wallet');
  expect((await createRule(u, { name: XSS_NAME, priority: 1, method: 'fixed', value: naira(20_000), walletId: w.id })).status).toBe(201);
  expect((await createRule(u, { name: PERCENT_RULE_NAME, priority: 2, method: 'percentage', value: 10, walletId: w2.id })).status).toBe(201);
  const ben = await createBeneficiary(u, 0, 'UI narration');
  expect((await createRule(u, { name: BEN_RULE_NAME, priority: 3, method: 'fixed', value: naira(5_000), beneficiaryId: ben.id })).status).toBe(201);
  await creditSalary(u, naira(100_000)); // auto split: 20,000 + 10,000 + 5,000 (+ ₦50 fee) -> 64,950 left
  saveUiUser({ id: u.id, email: u.email, password: u.password, token: u.token });
  await u.api.dispose();
});
