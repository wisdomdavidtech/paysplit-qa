# PaySplit QA: Risk-Based Test Suite

QA assessment deliverable for **PaySplit**, an automatic salary-splitting product (web, mobile, admin and one shared REST API).

> **Verdict: NO-GO for real money.** One Critical and three High defects are open. Most important: pressing **Run Now** after the automatic split pays every beneficiary a second time (BUG-001). Details are in the [test summary report](docs/04-test-summary-report.md).

## Deliverables

| # | Deliverable | File |
|---|---|---|
| 1 | Test strategy and plan (risk analysis, scope, approach, entry/exit criteria) | [docs/01-test-strategy.md](docs/01-test-strategy.md) |
| 2 | Test-case set (135 automated + manual; every PRD requirement traced) | [docs/02-test-cases.md](docs/02-test-cases.md) |
| 2b | Results of the latest automated run (generated, not hand-typed) | [docs/02b-automated-run-results.md](docs/02b-automated-run-results.md) |
| 3 | Bug reports (26 open, 1 withdrawn, 1 reclassified) with evidence | [docs/03-bug-reports.md](docs/03-bug-reports.md), [evidence/](evidence/) |
| 4 | Test summary report and quality verdict | [docs/04-test-summary-report.md](docs/04-test-summary-report.md) |
| 5 | Tool-choice write-up | [docs/05-tool-choice.md](docs/05-tool-choice.md) |
| 6 | Mobile manual smoke checklist | [docs/06-mobile-smoke-checklist.md](docs/06-mobile-smoke-checklist.md) |
| — | Automated test repository | this repo: `tests/`, `src/` |

## Quick start

Requirements: Node.js 20+ and internet access to the PaySplit dev environment and mail.tm.

```powershell
npm install
```
```powershell
npx playwright install chromium
```
```powershell
Copy-Item .env.example .env
```

Open `.env` and set `ADMIN_EMAIL` and `ADMIN_PASSWORD` (the admin test credentials from the assessment brief). Credentials are never committed.

```powershell
npm test
```
```powershell
npm run report
```

A full run takes about 25 minutes with 2 workers (the latest full run took 26). Almost all of that is the shared environment's throttling (about 10 sensitive requests per minute per IP), because every test creates and verifies its own users.

## Useful commands

| Command | What it runs |
|---|---|
| `npm test` | Everything. Known bugs show as **red**, which is the honest state of the product |
| `npm run test:regression` | Everything except `@known-bug` tests: the green gate for CI |
| `npm run test:known-bugs` | Only the tests that reproduce open defects |
| `npm run test:p1` | Release-critical (P1) tests only |
| `npm run test:api` / `npm run test:ui` | One layer only |
| `npx playwright test -g "TC-ENG-004"` | A single test case by ID |
| `npm run typecheck` | TypeScript check |
| `npx tsx scripts/summarize-results.ts` | Regenerates `docs/02b-automated-run-results.md` from the last run |
| `npx tsx scripts/demo-bug-001.ts setup` | Hands-on BUG-001: sets up a user whose salary was already split. Press Run Now in the web app, then run the same script with `check` |
| `npx tsx scripts/call.ts new me verified` | Exploration: create a verified user, then `npx tsx scripts/call.ts me GET /wallets` |

## How the suite is built

- **API-first.** All business rules are enforced by the backend, so the decisive tests call the API directly; a thin browser layer covers what only the UI can show (rendering, XSS, dialogs, headers).
- **Each test creates its own users** through the public API: disposable mail.tm inbox → email code → password → KYC with the provider's sandbox BVN and a synthetic selfie. No shared state, no real personal data.
- **Money invariants** are checked after every money test: salary balance = credits − allocations − payouts − fees + moved back; Σ wallets = allocations − moved back.
- **Safe retries.**
  - Throttled requests (429) are waited out, because the server did nothing.
  - On 502 errors and connection resets, only idempotent requests are retried. A POST is never re-sent blindly, because that is exactly the double-payment bug being tested for.
  - Non-idempotent setup steps ask the server whether they already happened before trying again.
- **`@known-bug` tests assert the correct behaviour.** They fail while the bug exists and turn green when it's fixed.
- **IDs everywhere.** `TC-ENG-004` is the same case in the test title, the test-case document, the HTML report and the bug reports.

```
src/        framework: API client, mailbox, test-data factory, ledger reconciliation, CSV parser
tests/api/  API suites, one per risk area (engine, idempotency, KYC, authz, auth, validation, ledger, wallets, admin)
tests/ui/   browser smoke tests (web and admin) + one-time data setup
scripts/    exploration CLI, UI inspection, results summariser, BUG-001 demo
docs/       deliverables 01 to 06
evidence/   screenshots (personal names redacted)
```

## Results at a glance

See [docs/04-test-summary-report.md](docs/04-test-summary-report.md) for the full picture and [docs/02b-automated-run-results.md](docs/02b-automated-run-results.md) for every test's result.

| | |
|---|---|
| Open defects | 26 (1 Critical, 3 High, 12 Medium, 10 Low); 1 suspected defect and 1 observation withdrawn after re-checking |
| Strong areas | Cross-user authorization, KYC gating of money movement, rounding, priority order, insufficient-funds handling, ledger and CSV reconciliation, concurrency on Run Now and wallet moves, notifications sent once without leaking secrets |
| Weak areas | Duplicate execution (Run Now, repeated credits), missing admin capabilities, web transaction views, receipts and form layout, security hardening |

## Environment notes

- Tested against the shared **dev** environment with `PAYMENTS_SIMULATION=true`, so real transfer failures and retries could not be exercised (listed as residual risks).
- The environment is shared with other people. Tests only touch data they create. Personal data visible in admin views was never copied into these documents.
- **Test accounts:** every account the suite creates is named "Qa Tester" with an email starting `psqa` (a disposable mail.tm inbox). Tests reuse existing accounts wherever a clean state isn't needed (an account pool: run `npx tsx scripts/account-pool.ts` once to fill it from the admin API), and a full run creates about 30. PaySplit offers no way to delete accounts, so please run the full suite sparingly. To check one area, run a single test: `npx playwright test -g "TC-ENG-004"`.
