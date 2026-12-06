/**
 * Exploratory sweep of split-rule input validation (boundary-value analysis).
 * Each case creates the rule against a fresh wallet, prints the status, and deletes the
 * rule again if it was (wrongly or rightly) accepted so cases do not interfere.
 *
 * Run: npx tsx scripts/explore-rule-validation.ts <savedUserName>
 */
import { readFileSync } from 'node:fs';
import { ApiClient } from '../src/api';
import { CATEGORY } from '../src/actors';

const who = process.argv[2] ?? 'u3';
const { token } = JSON.parse(readFileSync(`.cache-${who}.json`, 'utf8'));

const cases: Array<[string, Record<string, unknown>]> = [
  ['pct 10 (valid)', { method: 'percentage', value: 10 }],
  ['pct 0', { method: 'percentage', value: 0 }],
  ['pct -10', { method: 'percentage', value: -10 }],
  ['pct 100 (boundary)', { method: 'percentage', value: 100 }],
  ['pct 100.01', { method: 'percentage', value: 100.01 }],
  ['pct 150', { method: 'percentage', value: 150 }],
  ['pct 12.5 (2dp ok)', { method: 'percentage', value: 12.5 }],
  ['pct 12.345 (3dp)', { method: 'percentage', value: 12.345 }],
  ['pct 0.001', { method: 'percentage', value: 0.001 }],
  ['pct "10" string', { method: 'percentage', value: '10' }],
  ['fixed 0', { method: 'fixed', value: 0 }],
  ['fixed -5000', { method: 'fixed', value: -5000 }],
  ['fixed 0.5 kobo', { method: 'fixed', value: 0.5 }],
  ['fixed 1 kobo', { method: 'fixed', value: 1 }],
  ['fixed 1e15', { method: 'fixed', value: 1e15 }],
  ['fixed 9.007e15 (MAX_SAFE+)', { method: 'fixed', value: 9007199254740993 }],
  ['fixed null', { method: 'fixed', value: null }],
  ['priority 0', { method: 'fixed', value: 100, priority: 0 }],
  ['priority 101', { method: 'fixed', value: 100, priority: 101 }],
  ['priority -1', { method: 'fixed', value: 100, priority: -1 }],
  ['priority 1.5', { method: 'fixed', value: 100, priority: 1.5 }],
  ['method "split"', { method: 'split', value: 10 }],
  ['name empty', { method: 'fixed', value: 100, name: '' }],
  ['name 81 chars', { method: 'fixed', value: 100, name: 'x'.repeat(81) }],
  ['name <script>', { method: 'fixed', value: 100, name: '<script>alert(1)</script>' }],
  ['status "deleted"', { method: 'fixed', value: 100, status: 'deleted' }],
  ['unknown field isAdmin', { method: 'fixed', value: 100, isAdmin: true }],
];

(async () => {
  const api = new ApiClient((await ApiClient.create()) as any, token);
  const client = (await ApiClient.create()).withToken(token);
  for (const [label, override] of cases) {
    const w = await client.post('/wallets', { name: `val-${Date.now()}`, categoryId: CATEGORY.savings, accentColor: 'blue' });
    const body = { name: 'validation probe', priority: 5, destinationType: 'wallet', walletId: w.body.id, ...override };
    const r = await client.post('/split-rules', body);
    const id = r.body?.rule?.id;
    const stored = r.body?.rule ? ` stored value=${r.body.rule.value} priority=${r.body.rule.priority} name=${JSON.stringify(r.body.rule.name)?.slice(0, 40)}` : '';
    console.log(`${label.padEnd(28)} -> ${r.status} ${r.body?.code ?? ''} ${JSON.stringify(r.body?.message ?? '').slice(0, 110)}${stored}`);
    if (id) await client.delete(`/split-rules/${id}`);
    await client.delete(`/wallets/${w.body.id}`);
  }
  void api;
})();
