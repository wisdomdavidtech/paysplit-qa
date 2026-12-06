# PaySplit · Deliverable 5: Tool-Choice Write-up

*Part of the [PaySplit QA deliverables](../README.md#deliverables).*

Every tool here was picked to answer one question: **what gives the most reliable evidence about money correctness and security, within 3 days, at zero cost?**

## Summary

| Need | Choice | Main alternative(s) considered |
|---|---|---|
| Test runner (API + UI) | **Playwright Test 1.49** | Jest/Vitest + Supertest, pytest + requests, Postman/Newman, Cypress |
| Language | **TypeScript 5.7** | JavaScript, Python |
| HTTP client | **Playwright `APIRequestContext`** (wrapped in `src/api.ts`) | axios, fetch, supertest |
| Browser automation | **Playwright (Chromium)** | Cypress, Selenium |
| Email verification codes | **mail.tm API** (disposable inboxes) | Mailosaur, Mailtrap, Gmail aliases, Mailinator |
| KYC test data | Provider **sandbox BVN** + **synthetic generated PNG** | Real documents (unacceptable) |
| Money in the test environment | Documented dev endpoint **`simulate-credit`** | Real provider sandbox pay-ins |
| Exploratory API work | **Custom CLI** (`scripts/call.ts`) + Swagger UI | Postman, Insomnia, curl |
| Manual / exploratory UI | Browser + DevTools | — |
| Reporting | Playwright **HTML + JSON** reporters, Markdown docs | Allure, TestRail |
| Mobile | **Manual checklist** on a real Android device | Appium, Maestro, Detox |
| Version control | **Git** | — |

All of these are free and open source, or have free tiers (Scope §9: "free tools only").

## Why Playwright Test, and not separate tools for API and UI

1. **One runner, two layers.** The `request` fixture tests the API and the `page` fixture tests the browser, with the same assertions, fixtures, reporter and CI command. Reviewers run *one* thing: `npm test`.
2. **Fixtures fit test-data management well.** Each test asks for what it needs (`freshVerifiedUser`, `sharedRegisteredUser`, `admin`) and Playwright builds it, with **test or worker scope**. That's how the suite gives every money test an isolated, freshly KYC-verified user while still respecting the environment's 5-signups-per-minute limit.
3. **Concurrency testing is natural.** `Promise.all` over the request context fires truly parallel HTTP calls, which is exactly what's needed for the double-spend tests (TC-IDEM-003/004).
4. **Evidence on failure.** The HTML report, traces (`retain-on-failure`) and screenshots give a reviewer reproducible proof without rerunning anything.
5. **Same ecosystem as the product.** The web and admin apps are Next.js/TypeScript and the API is NestJS/TypeScript, so developers can read and extend these tests without learning a new language.

**Why not Postman/Newman?** It's excellent for exploring and sharing collections, but it's weak at *programmatic* test data (signup → read the email → KYC → credit), at concurrency, at data-driven boundary tables and at code review in Git. PaySplit's risky behaviour needs all four.

**Why not pytest?** It's an equally strong runner. TypeScript won only because it matches the product's stack and lets one tool cover the UI as well.

**Why not Cypress for the UI?** Cypress runs inside the browser and is awkward for multi-tab, multi-origin work (web app + admin app + API), and its API testing is secondary. Playwright handles all of it natively.

## Why TypeScript

Typed request and response helpers catch mistakes in the *tests* before they run (`npm run typecheck`). In money tests a typo is dangerous, because it can make a test pass for the wrong reason.

## Why mail.tm for email codes

Signup requires a 6-digit code sent by email, and the environment has no "test mode" bypass. Options:

| Option | Verdict |
|---|---|
| **mail.tm** | Free, documented REST API, no API key, creates an inbox per test. Fully automatable. **Chosen.** |
| Mailosaur / Mailtrap | Best-in-class for teams, but paid or limited free tiers. Would be my production choice. |
| Personal Gmail with `+aliases` | Needs IMAP credentials of a real person in the test repo. Rejected. |
| Mailinator public inbox | No free API, so it means scraping a web page. Fragile. Inboxes are public. |

The mailbox client (`src/mailbox.ts`) backs off politely on mail.tm's rate limit, so the suite doesn't flake because of it.

## Why synthetic images and the sandbox BVN

The shared environment is visible to other people (admin views show every user). Uploading a real face or ID document would be a privacy failure. `src/images.ts` **generates** PNGs in code, and the BVN `22222222222` is the KYC provider's published sandbox value (confirmed via the masked IDs in the admin view). No real personal data is used anywhere.

## Design decisions inside the framework (and why)

| Decision | Reason |
|---|---|
| The API client **never throws on 4xx/5xx** | Negative tests must assert on error codes and bodies. |
| **Retries only for idempotent requests** (GET/PUT/DELETE) on 502/503/504/ECONNRESET; **never for POST** | The shared server is sometimes flaky. A blind retry of a money-moving POST is exactly the double-payment defect under test, so the framework must never introduce one. |
| **Throttling (429) is waited out for any method**, unless the 429 carries a business error `code` | A throttled request was refused, not processed, so re-sending it is safe even for a POST. The environment allows about 10 sensitive requests per minute per IP. A 429 with a `code` (the KYC attempt limit) is a real answer and goes back to the test. Tests that must *see* the 429 pass `rateLimit: 'return'`. |
| Non-idempotent **setup** steps reconcile before retrying | Signup, KYC and salary credit ask the server "did that already happen?" after a dropped connection, and only re-send if it didn't. This is the rule FR-28 sets for PaySplit's own transfers. |
| `retries: 0` in the Playwright config | Test-level retries hide flakiness. Transient errors are handled precisely, at the HTTP layer, instead. |
| Browser test data built once in a **setup project** (`ui-setup`) | When a test fails, Playwright restarts the worker and re-runs `beforeAll`. With several intentionally failing `@known-bug` UI tests, a `beforeAll` rebuilt a verified user after each one. The setup project builds it once and the tests read it from a git-ignored file. |
| Setup helpers **fail loudly** (`expectOk`) | During exploration a rule silently failed to be created, and it almost produced a false bug report. Preconditions are now asserted. |
| `@known-bug` tag on tests that reproduce open defects | `npm test` shows the real state (red where the product is wrong). `npm run test:regression` excludes known bugs, giving a green CI gate that still catches *new* regressions. When a bug is fixed, its test turns green and the tag is removed. |
| Rate-limit test runs **with everything else**, opting out of the 429 waiting | The client waits out throttling, so tripping the login limiter can't fail other tests. A first version ran it as a separate project depending on `api` and `ui`. Playwright skips a dependent project when a dependency has any failure, and runs dependencies unfiltered, so the test never ran and the `--grep` scripts ran everything. Found by checking `--list` output, then fixed. |
| Reconciliation helper (`src/ledger.ts`) | Encodes the business invariant "nothing created, nothing lost" once and reuses it in every money test. |

## What I'd add with more time or in a real team

- **CI**: a GitHub Actions workflow running `test:regression` on every deploy, with the HTML report as an artifact.
- **Contract testing**: validate every response against the OpenAPI schema (e.g. with `ajv`). The spec currently has request schemas but almost no response schemas, which is itself feedback for the backend team.
- **Mailosaur** instead of mail.tm, for SLA-backed email testing.
- **Mobile automation** with Maestro (simple YAML flows) once an emulator is in the pipeline.
- **k6** for load tests, against a dedicated environment rather than a shared one.
- **Allure or TestRail** for test-management dashboards across releases.
