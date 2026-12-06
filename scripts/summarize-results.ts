/**
 * Turns Playwright's JSON report into a Markdown results table, so the documented
 * test status always comes from an actual run (never typed by hand).
 *
 *   npx tsx scripts/summarize-results.ts [results.json ...] [output.md]
 *
 * Several JSON files may be given: a later file (e.g. a targeted re-run of one test) replaces
 * the earlier result for the same test ID, and the report lists which tests were re-run or added.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2);
const inputs = args.filter((a) => a.endsWith('.json'));
if (inputs.length === 0) inputs.push('test-results/results.json');
const output = args.find((a) => a.endsWith('.md')) ?? 'deliverables/2b-automated-test-results.md';
const input = inputs.join(' + ');
const report = JSON.parse(readFileSync(inputs[0], 'utf8')); // the main run: date and duration

type Row = { id: string; title: string; file: string; project: string; status: string; ms: number; error: string; tags: string[] };
const rows: Row[] = [];

function walk(suite: any, file: string) {
  for (const spec of suite.specs ?? []) {
    for (const t of spec.tests ?? []) {
      if (String(t.projectName).endsWith('-setup')) continue; // data setup, not a test case
      const result = t.results?.[t.results.length - 1] ?? {};
      const id = spec.title.match(/TC-[A-Z]+-\d+/)?.[0] ?? '';
      const raw = (result.error?.message ?? '').replace(/\u001b\[[0-9;]*m/g, '');
      rows.push({
        id,
        title: spec.title.replace(/\s*@\S+/g, '').replace(/^TC-[A-Z]+-\d+\s*/, ''),
        file: file.replace(/\\/g, '/'),
        project: t.projectName,
        status: t.status === 'expected' ? 'PASS' : t.status === 'skipped' ? 'SKIPPED' : t.status === 'flaky' ? 'FLAKY' : 'FAIL',
        ms: result.duration ?? 0,
        error: raw.split('\n').find((l: string) => l.trim()) ?? '',
        tags: spec.title.match(/@\S+/g) ?? [],
      });
    }
  }
  for (const s of suite.suites ?? []) walk(s, file);
}
const rerunIds = new Set<string>(); // in the main run, result replaced by a later run
const addedIds = new Set<string>(); // not in the main run at all
inputs.forEach((file, i) => {
  const r = JSON.parse(readFileSync(file, 'utf8'));
  const before = rows.length;
  for (const s of r.suites) walk(s, s.file ?? s.title);
  if (i === 0) return;
  // later file: its rows replace earlier rows with the same test ID
  const fresh = rows.splice(before);
  for (const row of fresh) {
    const at = rows.findIndex((x) => x.id === row.id);
    if (at >= 0) rows[at] = row; else rows.push(row);
    if (at >= 0 && !addedIds.has(row.id)) rerunIds.add(row.id); else addedIds.add(row.id);
  }
});

rows.sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }));
const count = (st: string) => rows.filter((r) => r.status === st).length;
const knownBugFails = rows.filter((r) => r.status === 'FAIL' && r.tags.includes('@known-bug')).length;
const otherFails = count('FAIL') - knownBugFails;

const lines = [
  '# PaySplit · Deliverable 2b: Automated Test Results',
  '',
  '*Part of the [PaySplit QA deliverables](../README.md#deliverables). Generated from the test results, never typed by hand.*',
  '',
  `Generated from \`${input}\` on ${new Date(report.stats?.startTime ?? Date.now()).toISOString().slice(0, 16).replace('T', ' ')} UTC. Duration ${Math.round((report.stats?.duration ?? 0) / 60000)} min.`,
  '',
  `| Total | Pass | Fail (reproduces a known bug) | Fail (other) | Skipped |`,
  `|---|---|---|---|---|`,
  `| ${rows.length} | ${count('PASS')} | ${knownBugFails} | ${otherFails} | ${count('SKIPPED')} |`,
  '',
  '`@known-bug` tests assert the **correct** (PRD) behaviour, so they fail while the defect exists. See [4a-bug-reports.md](4a-bug-reports.md).',
  ...(rerunIds.size ? ['', `Re-run after the main run (the result shown is the latest): ${[...rerunIds].sort().join(', ')}.`] : []),
  ...(addedIds.size ? ['', `Added after the main run and run on their own: ${[...addedIds].sort().join(', ')}.`] : []),
  '',
  '| ID | Test | Priority | Result | Time | Failure (first line) |',
  '|---|---|---|---|---|---|',
  ...rows.map((r) => {
    const prio = r.tags.find((t) => /^@p\d$/.test(t))?.slice(1).toUpperCase() ?? '';
    const bug = r.title.match(/\[(BUG-\d+)\]/)?.[1];
    const result = r.status === 'PASS' ? '✅ PASS' : r.status === 'FAIL' ? (bug ? `❌ FAIL (${bug})` : '❌ FAIL') : r.status;
    return `| ${r.id} | ${r.title.replace(/\|/g, '\\|')} | ${prio} | ${result} | ${(r.ms / 1000).toFixed(1)}s | ${r.status === 'FAIL' ? r.error.replace(/\|/g, '\\|').slice(0, 140) : ''} |`;
  }),
  '',
];
writeFileSync(output, lines.join('\n'));
console.log(`wrote ${output}: ${rows.length} tests, ${count('PASS')} pass, ${knownBugFails} known-bug fails, ${otherFails} other fails, ${count('SKIPPED')} skipped`);
