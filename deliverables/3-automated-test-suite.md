# PaySplit · Deliverable 3: Automated Test Repository

*Part of the [PaySplit QA deliverables](../README.md#deliverables).*

This repository **is** the automated test suite. This page explains what it contains, how to run it, and where its results are.

## At a glance

| | |
|---|---|
| Tool | Playwright Test 1.49 with TypeScript (why: [5-tool-choice-writeup.md](5-tool-choice-writeup.md)) |
| Tests | **135**: 119 API tests and 16 browser tests (web app and admin app) |
| Latest result | **110 passed, 25 failed, every failure on a known bug**, 0 failed for any other reason, 0 skipped ([full per-test table](2b-automated-test-results.md)) |
| One command | `npm test` |
| Test-case IDs | Every test title starts with its ID (for example `TC-ENG-004`), the same ID used in [2-test-cases.md](2-test-cases.md) and [4a-bug-reports.md](4a-bug-reports.md) |

## Run it

Requirements: Node.js 20+, and internet access to the PaySplit dev environment and mail.tm.

```powershell
npm install
```
```powershell
npx playwright install chromium
```
```powershell
Copy-Item .env.example .env
```

Open `.env` and set `ADMIN_EMAIL` and `ADMIN_PASSWORD` (the admin test credentials from the assessment brief). Then:

```powershell
npm test
```
```powershell
npm run report
```

`npm run report` opens Playwright's HTML report: every test, its steps, errors, screenshots and a replayable trace. A full run takes about 30 minutes, mostly because the shared environment allows only about 10 sensitive requests per minute per IP.

| Command | Runs |
|---|---|
| `npm test` | All 135 tests. Known bugs show as red: the honest state of the product |
| `npm run test:regression` | Everything except `@known-bug` tests: the all-green set a CI pipeline would use |
| `npm run test:known-bugs` | Only the tests that reproduce open defects |
| `npm run test:p1` | Release-critical (P1) tests only |
| `npx playwright test -g "TC-ENG-004"` | One test case by ID |

## What a failing test means here

Tests tagged `@known-bug` check the **correct** behaviour from the PRD, so they fail while their bug is open. Each failure *is* the evidence for its bug. When developers fix a bug, its test turns green with no change, and from then on it guards against the bug coming back.

## How it's organised

```
tests/api/   119 API tests, one file per risk area
             split-engine, idempotency, kyc-gating, authorization, auth, rate-limit,
             split-rules-validation, ledger, wallets-beneficiaries, notifications, admin
tests/ui/    16 browser tests (web.spec.ts, admin.spec.ts) and a one-time data setup
tests/fixtures.ts   the test data each test needs (users, admin login)
src/         the framework: API client, mailbox, test-user factory, account pool,
             ledger reconciliation, CSV parser, synthetic image generator
scripts/     exploration CLI, results summariser, account-pool refresh, BUG-001 demo
```

Design points, each explained in [5-tool-choice-writeup.md](5-tool-choice-writeup.md):
- **API-first.** The business rules live in the backend, so the decisive tests call the API directly. Browser tests cover what only a screen can show.
- **Money is reconciled after every money test:** salary balance = credits − allocations − payouts − fees + moved back.
- **Safe retries.** "Too many requests" replies are waited out. A payment request is never re-sent blindly, because that is exactly the double-payment defect being tested for.
- **Test accounts are reused** wherever a test doesn't need a clean state, because the environment is shared and accounts can't be deleted.

## See a bug for yourself

```powershell
npx tsx scripts/demo-bug-001.ts setup
```

This creates a user whose salary has already been split automatically and prints a login. Log in to the web app, press **Run Now**, then run the same script with `check`: the beneficiary has been paid twice for one salary (BUG-001).
