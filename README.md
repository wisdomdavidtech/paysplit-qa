# PaySplit QA Assessment

A test effort to establish whether **PaySplit** (an automatic salary-splitting product: web app, Android app, admin app and one shared API) is correct, secure and robust.

> **Quality verdict: NO-GO for real salaries.** 26 open defects, including 1 Critical and 3 High. The most serious: pressing **Run Now** after the automatic split pays every beneficiary a second time (BUG-001). Full verdict and reasoning: [4b-test-summary-report.md](deliverables/4b-test-summary-report.md).

## Deliverables

The five items the assignment asked for, in the same order. All of them are in the [`deliverables/`](deliverables/) folder.

| # | Asked for | Where it is | What's inside |
|:-:|---|---|---|
| **1** | A test plan / strategy document | [1-test-plan-and-strategy.md](deliverables/1-test-plan-and-strategy.md) | Risks ranked by impact × likelihood, scope and what's out of scope, approach and techniques, test data, entry and exit criteria |
| **2** | A test-case set (any clear format) | [2-test-cases.md](deliverables/2-test-cases.md) | 135 automated and 11 manual test cases, with every PRD requirement (FR-01 to FR-33) traced to its tests |
| | *…with its results* | [2b-automated-test-results.md](deliverables/2b-automated-test-results.md) | The result of every automated test, generated from the run |
| | *…and the mobile checks* | [2c-mobile-test-checklist.md](deliverables/2c-mobile-test-checklist.md) | 20 manual checks for the Android app, with the results of a run on a real phone |
| **3** | An automated test repository that runs | [3-automated-test-suite.md](deliverables/3-automated-test-suite.md) and this repository (`tests/`, `src/`) | 135 Playwright + TypeScript tests (119 API, 16 browser). One command: `npm test` |
| **4** | Bug reports and a test summary report with your quality verdict | [4a-bug-reports.md](deliverables/4a-bug-reports.md) and [4b-test-summary-report.md](deliverables/4b-test-summary-report.md) | 26 bug reports with steps, expected vs actual, and [screenshot evidence](deliverables/evidence/); the summary, quality by risk area, and the **NO-GO** verdict |
| **5** | A tool-choice writeup: the testing tools and frameworks you used, and why | [5-tool-choice-writeup.md](deliverables/5-tool-choice-writeup.md) | Why Playwright and TypeScript, why mail.tm for email codes, how test data is handled, and the design decisions inside the suite |

## The results in brief

| | |
|---|---|
| Automated tests | **135**: 110 pass; 25 fail, each only because of a known bug ([details](deliverables/2b-automated-test-results.md)) |
| Open defects | **26**: 1 Critical, 3 High, 12 Medium, 10 Low ([bug reports](deliverables/4a-bug-reports.md)) |
| Release blockers | BUG-001 Run Now pays beneficiaries twice · BUG-002 a second salary in the same month splits again · BUG-003 no admin salary pay-in · BUG-028 the Android app shows a verified account as empty |
| What held up well | Cross-user security, KYC blocking of money movement, split arithmetic and rounding, priority order, insufficient-funds handling, ledger and statement reconciliation, concurrent Run Now and wallet moves |

A test tagged `@known-bug` checks the **correct** behaviour from the PRD, so it fails while its bug is open. Each of those failures is the automated evidence for one bug.

## Run the automated tests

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

Open `.env` and set `ADMIN_EMAIL` and `ADMIN_PASSWORD` (the admin test credentials from the assessment brief). Credentials are never committed.

```powershell
npm test
```
```powershell
npm run report
```

A full run takes about 30 minutes with 2 workers (the latest full run took 33). Almost all of that time is the shared environment's throttling, which allows about 10 sensitive requests per minute per IP. More commands, and how the suite is organised: [3-automated-test-suite.md](deliverables/3-automated-test-suite.md).

To see the most serious bug yourself: `npx tsx scripts/demo-bug-001.ts setup`, log in to the web app with the details it prints, press **Run Now**, then run the same script with `check`.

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
| `npx tsx scripts/summarize-results.ts` | Regenerates `deliverables/2b-automated-test-results.md` from the last run |
| `npx tsx scripts/account-pool.ts` | Fills the pool of existing test accounts the suite reuses (needs the admin login in `.env`) |
| `npx tsx scripts/call.ts new me verified` | Exploration: create a verified user, then `npx tsx scripts/call.ts me GET /wallets` |

## Repository layout

```
deliverables/   the five deliverables (start here), with evidence/ screenshots (personal names redacted)
tests/api/      API tests, one file per risk area
tests/ui/       browser tests (web and admin) and a one-time data setup
src/            the framework: API client, mailbox, test-user factory, account pool, ledger checks
scripts/        exploration CLI, results summariser, account-pool refresh, BUG-001 demo
```

## Environment notes

- Tested against the shared **dev** environment with `PAYMENTS_SIMULATION=true`, so real transfer failures and retries could not be exercised (listed as residual risks in the summary report).
- The environment is shared with other people. Tests only touch data they create. Personal data visible in admin views was never copied into these documents.
- **Test accounts:** every account the suite creates is named "Qa Tester" with an email starting `psqa` (a disposable mail.tm inbox). Tests reuse existing accounts wherever a clean state isn't needed, and a full run creates about 34, one for each test that needs a never-used state. PaySplit offers no way to delete accounts, so please run the full suite sparingly. To check one area, run a single test: `npx playwright test -g "TC-ENG-004"`.
