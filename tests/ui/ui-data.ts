/**
 * Shared data for the browser tests.
 *
 * Why a file instead of beforeAll: when a test fails, Playwright discards the worker and runs
 * beforeAll again in a new one. Several UI tests are @known-bug tests that fail on purpose, so a
 * beforeAll would rebuild a fully verified user with money after each of them (slow, and every
 * rebuild is another chance for the shared environment to drop a connection). Instead the
 * "ui-setup" project builds the user ONCE (ui-data.setup.ts) and the tests read it from disk.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { ApiClient } from '../../src/api';

export const UI_USER_FILE = '.auth/ui-user.json'; // git-ignored
export const XSS_NAME = '<img src=x onerror="window.__xssFired=1">';
export const PERCENT_RULE_NAME = 'UI percent rule';
export const BEN_RULE_NAME = 'UI beneficiary rule';

export interface UiUser {
  id: string;
  email: string;
  password: string;
  token: string;
  api: ApiClient;
}

export function saveUiUser(u: Omit<UiUser, 'api'>) {
  mkdirSync(dirname(UI_USER_FILE), { recursive: true });
  writeFileSync(UI_USER_FILE, JSON.stringify(u, null, 2));
}

export async function loadUiUser(): Promise<UiUser> {
  const data = JSON.parse(readFileSync(UI_USER_FILE, 'utf8'));
  return { ...data, api: await ApiClient.create(data.token) };
}
