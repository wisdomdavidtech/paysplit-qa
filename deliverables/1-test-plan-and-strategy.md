# PaySplit · Deliverable 1: Test Plan and Strategy

*Part of the [PaySplit QA deliverables](../README.md#deliverables).*

| | |
|---|---|
| **Product** | PaySplit: automatic salary splitting (web, mobile, admin, one shared REST API) |
| **Build under test** | Shared reference dev environment, API `PaySplit API 1.0` (NestJS), web and admin apps (Next.js) |
| **Requirements baseline** | PRD v1.2, Project Scope v0.1, QA Role Brief v0.1, OpenAPI contract at `/docs-json` |
| **Author / role** | QA Engineer (Talent Nation PaySplit assessment) |
| **Timebox** | 3 days |
| **Status** | Executed. Results are in [4b-test-summary-report.md](4b-test-summary-report.md) |

---

## 1. Purpose

Decide, with evidence, whether PaySplit is **correct, secure and robust enough to move real money**, and if it isn't, show exactly why and what to fix first.

PaySplit moves people's salaries automatically, so the cost of failure isn't evenly spread. A wrong label on a settings page is cheap. Paying someone's mother twice, or letting a stranger read your wallet, is not. This strategy therefore spends effort **in proportion to risk** instead of testing every screen equally.

## 2. Scope

### 2.1 In scope (ordered by priority)

| # | Area | Why it is in scope | Depth |
|---|---|---|---|
| 1 | **Split engine money correctness**: fixed and percentage rules, priority order, rounding, remainder, insufficient funds | The core promise of the product. A defect here loses or misroutes money. | Deep: automated and exploratory |
| 2 | **Duplicate execution and idempotency**: auto split vs Run Now, repeated credits, concurrent requests | A duplicate payout is an irreversible loss. The brief singles it out. | Deep: automated with concurrency tests |
| 3 | **Verification (KYC) gating**: unverified or partly verified users must not move money, even through direct API calls | Regulatory and fraud risk. The PRD requires backend enforcement. | Deep: automated |
| 4 | **Authorization and authentication**: cross-user access (IDOR), token handling, brute-force protection, admin/user separation | Multi-tenant financial data. | Deep: automated |
| 5 | **Input validation**: rule values, amounts, priorities, uploads, free text | Bad input is where engines break. | Boundary-value analysis, automated |
| 6 | **Ledger consistency**: balances, transactions, split history, dashboard and CSV export agree | "Nothing is lost or created." | Automated reconciliation checks |
| 7 | **Wallets, beneficiaries, move-back** | Supporting money flows. | Functional and negative |
| 8 | **Admin portal** (FR-29 to FR-33) | Operational visibility, test pay-ins. | Functional, light |
| 9 | **Notifications and email** (FR-24): in-app notices and transactional emails, sent once, without leaking secrets | Users rely on them as proof of money movement; scope §6 says they are graded | Automated, reading the test users' real inboxes |
| 10 | **Web UI** critical journeys | Users experience the product here. | Smoke automation and exploratory |
| 11 | **Mobile app** | Same API as web. | Manual smoke checklist ([mobile checklist](2c-mobile-test-checklist.md)) |

### 2.2 Out of scope, and why

| Item | Reason |
|---|---|
| Real payment-provider behaviour (timeouts, webhooks, reversals) | The environment runs with `PAYMENTS_SIMULATION=true`. Every transfer succeeds instantly, so failure, pending and retry paths **cannot be triggered from outside**. This is recorded as a **residual risk** (§9), not silently skipped. |
| Duplicate *provider webhook* delivery | No webhook endpoint is exposed and its signing secret isn't available. Covered indirectly by repeated credits. Recommended for the backend team's integration tests. |
| Time-based scheduler (the real "28th of the month") | We can't move the server clock. The PRD says execution is triggered by a *confirmed credit*, not by the date, and we test that trigger directly. |
| Load and performance testing | Shared environment used by other candidates. A load test would hurt them. Only *functional* concurrency (5 parallel requests) is used. |
| Full WCAG 2.2 audit, cross-browser matrix | Timebox. A11y spot checks only. |
| Mobile automation | No emulator in the toolchain. A manual checklist covers it. |
| Admin profile editing (FR-33) | Every candidate shares one admin account. Changing its name or phone would change it for everyone else. Only access control is tested (customers are refused). |

## 3. Test basis and oracles

An **oracle** is how a tester knows the right answer. In priority order:

1. **PRD v1.2** functional requirements (FR-01 to FR-33) and §9 business rules. This is the **authority for business behaviour**.
2. **Project Scope** §5 "the hard parts" (integer minor units, double-entry, idempotency, scheduling).
3. **OpenAPI contract**, the authority for request and response *shape*. Where it conflicts with the PRD on *behaviour*, the PRD wins and the conflict is reported (see BUG-001).
4. **Arithmetic invariants** that must always hold for a money system:
   - `credit = Σ allocations + Σ fees + remaining salary balance` (nothing created, nothing lost)
   - `wallet balance = Σ allocations in − Σ moved back`
   - percentage allocation `= floor(base × pct / 100)` and **never** above available funds
   - a rule executes **at most once per salary payment / pay cycle**

## 4. Risk analysis

Scored as **Impact (1 to 5) × Likelihood (1 to 5)**. Likelihood was first estimated from the requirements, then **updated after a half-day of exploratory testing**. That's what makes the plan evidence-based instead of a template.

| ID | Risk | Impact | Likelihood | Score | Test response |
|---|---|:-:|:-:|:-:|---|
| **R1** | Duplicate execution: the same salary split twice (Run Now after auto, second credit, retries, races) | 5 | 5 | **25** | Dedicated suite `idempotency.spec.ts`, concurrency tests |
| **R2** | Wrong amounts: rounding, percentage base, priority order, money created or lost | 5 | 3 | **15** | `split-engine.spec.ts` with reconciliation invariants |
| **R3** | Cross-tenant access (IDOR) on wallets, beneficiaries, rules, transactions, runs | 5 | 3 | **15** | `authorization.spec.ts` (direct ids and ids smuggled in bodies) |
| **R4** | Unverified or partly verified user moves money | 5 | 3 | **15** | `kyc-gating.spec.ts` at each KYC stage |
| **R5** | Over-allocation or invalid rules accepted (>100%, ≤0, fractional kobo) | 4 | 3 | **12** | `split-rules-validation.spec.ts` (boundary values) |
| **R6** | Ledger, dashboard and export disagree with balances | 4 | 3 | **12** | `ledger.spec.ts` |
| **R7** | Auth/session weaknesses (token reuse after logout, tampering, brute force, enumeration) | 4 | 2 | **8** | `auth.spec.ts` |
| **R8** | PII exposure (unmasked IDs or accounts, public files, secrets in client) | 4 | 2 | **8** | Masking assertions, header and bundle review |
| **R9** | Missing admin capabilities (pay-in, reset, run history) | 3 | 3 | **9** | `admin.spec.ts`, exploratory |
| **R10** | UI states, validation messages, accessibility | 2 | 3 | **6** | UI smoke and exploratory |

**Effort allocation:** about 60% on R1 to R5 (money and security), 25% on R6 to R9, 15% on UI and mobile.

## 5. Approach

### 5.1 Test levels: an API-first pyramid

```
            ┌──────────────┐   Manual exploratory sessions (charters)
            │  Exploratory │   + mobile manual checklist
          ┌─┴──────────────┴─┐
          │   UI smoke (E2E) │   Playwright browser: login, dashboard, key screens
        ┌─┴──────────────────┴─┐
        │   API tests (bulk)   │   Playwright request: business rules, security,
        │                      │   money invariants, concurrency
        └──────────────────────┘
```

All business rules (allocation, gating, authorization) are enforced in the backend, and the PRD explicitly requires that "a user cannot bypass restrictions by sending a direct API request". So **the API layer is where the decisive tests live**. They're also faster and far less flaky than UI tests. The UI layer gets a thin smoke suite plus exploratory testing.

### 5.2 Test design techniques used

| Technique | Where |
|---|---|
| **Boundary-value analysis** | Percentages (0, 0.01, 100, 100.01), fixed amounts (0, 1 kobo, ₦1.00), priority (0, 1, 100, 101), name lengths (80/81), payday (0, 1, 31, 32) |
| **Equivalence partitioning** | Valid / invalid / wrong-type values for every rule field |
| **State-transition testing** | KYC: not_started → profile → identity passed → liveness passed → approved, with money actions attempted at **every** state |
| **Decision tables** | Split outcome: (funds ≥ requested?) × (rule active?) × (destination active?) → executed / skipped / ignored |
| **Invariant (property) checks** | Reconciliation equations in §3, run after every money test |
| **Concurrency / race testing** | 5 parallel Run Now and 5 parallel wallet moves |
| **Error guessing / attack patterns** | IDOR, JWT tampering, `alg=none`, mass assignment, XSS strings, CSV formula injection |
| **Exploratory testing (session-based)** | Charters in §5.4 |

### 5.3 Test data strategy

- **Every automated test creates its own users** through the public API (signup → email code → password → KYC). Tests share **no state**, can run in any order and in parallel, and can't be broken by other candidates using the same environment.
- **Email codes** are read from disposable **mail.tm** inboxes through its API. No personal email is involved.
- **KYC** uses the provider's sandbox BVN `22222222222` (confirmed from the admin view's masked IDs) and a **synthetic generated image** for liveness. No real face or identity document is ever uploaded.
- **Money** comes only from the documented dev endpoint `POST /salary-account/simulate-credit`. No real funds exist.
- **Test accounts (how many, and why)**: tests share an account wherever they only read or only try things that are refused (for example, the 44 rule-validation tests use one account per worker). A test gets its own new account only when it needs a state no other test may have touched: the first salary of a pay cycle (a second one is handled differently, see BUG-002), a KYC step that can't be undone, a deliberately exhausted identity-attempt limit, a password change, a logout, or a signup. Shared accounts are **reused across runs**: every test account has the same test password, so the suite logs in to existing accounts from a pool (`src/pool.ts`, refreshed with `npx tsx scripts/account-pool.ts`) and signs up a new one only when no existing account fits. A full run still creates about 34 accounts, one for each test that needs a never-used state; all are named "Qa Tester" with `psqa…` emails. Accounts can't be deleted (observation O-11), so the full suite is run sparingly and single tests are run while developing.
- **Beneficiary accounts**: three Access Bank account numbers (0123456789, 1234567890, 0690000032). The account lookup turned out to be a **live** bank name enquiry, so these are real people's accounts. Payments are simulated, so nothing is ever sent to them, but the names the lookup returns are real personal data: they are redacted in every report and screenshot, and never stored in the repository (observation O-9).
- Amounts are always in **kobo** (integer minor units), mirroring the API.
- The environment is shared with other people. Their data is never modified, and personal data seen in admin views is **never copied into deliverables**.

### 5.4 Exploratory charters (session-based)

| Charter | Time | Outcome |
|---|---|---|
| Explore onboarding and KYC **to discover** how gating behaves at each state | 60 min | Gating holds; draft rules over-blocked (BUG-005) |
| Explore Run Now vs automatic split **to discover** whether funds can be split twice | 45 min | **BUG-001 (Critical)** |
| Explore repeated and parallel credits, runs and moves **to discover** races and duplicates | 60 min | **BUG-002 (High)**; races protected |
| Explore authorization with two verified users **to discover** cross-tenant leaks | 45 min | No leaks found (strong) |
| Explore admin portal **to discover** FR-29 to FR-33 coverage | 40 min | BUG-003, BUG-004, BUG-012 |
| Explore web app **to discover** UI defects, XSS rendering, states | 60 min | See summary report |

## 6. Environments and tools

| Item | Value |
|---|---|
| API | `https://paysplit-be-dev-14573850302.europe-west1.run.app/api/v1` |
| Web app | `https://paysplit-dev-fe-14573850302.europe-west1.run.app` |
| Admin app | `https://paysplit-admin-fe-dev-14573850302.europe-west2.run.app` |
| Mobile | Android APK (manual) |
| Automation | Playwright Test 1.49 + TypeScript, Node 24 (see [5-tool-choice-writeup.md](5-tool-choice-writeup.md)) |
| Email | mail.tm disposable inboxes |
| Client OS | Windows 11; Chromium |

**Environment constraints that shaped the design:**
- **Throttling per IP:** sensitive endpoints (signup, login, email verification, KYC steps, salary credits) allow about **10 requests per minute**; ordinary reads allow 1,000. A throttled request gets `429` and is **not processed**, so the API client waits for the window to reset and re-sends it, for any method. The only exception is a `429` that carries a business error `code` (the KYC "daily attempt limit"), which is returned to the test. The suite runs with 2 workers, and timeouts allow several minutes of user setup.
- The shared server returns occasional **502 / connection resets** under load. Here the server *may* have done the work, so the API client retries **only idempotent** requests (GET/PUT/DELETE). It **never auto-retries a POST**, because a blind retry of a money-moving request is the very double-payment defect we're hunting. Non-idempotent *setup* steps (signup, KYC, salary credit) **reconcile before retrying**: they ask the server whether the step already happened, which is the same rule FR-28 sets for PaySplit's own transfers.

## 7. Entry and exit criteria

**Entry criteria (met on day 1):**
- [x] Environment reachable (`GET /health` = 200)
- [x] OpenAPI contract retrievable
- [x] Admin test credentials valid
- [x] A way to receive email codes (mail.tm) and a working sandbox KYC value identified
- [x] Simulated salary credit available for verified users

**Exit criteria (for this test cycle):**
- [x] 100% of **P1** test cases executed (pass/fail recorded)
- [x] Every Critical/High risk (R1 to R5) covered by at least one automated test
- [x] All defects logged with reproduction steps, expected vs actual, severity and priority
- [x] Automated suite runs from a clean checkout with a single command

**Release (Go) criteria, recommended to the product team:**
- 0 open **Critical** or **High** defects
- All Must-have FRs pass, or have an approved waiver
- Regression suite green (excluding quarantined known-bug tests)
- Residual risks in §9 accepted by product and engineering owners

## 8. Defect management

| Severity (impact on users or business) | Definition |
|---|---|
| **Critical** | Money lost, duplicated or misdirected; security breach; no workaround |
| **High** | Core requirement broken with financial or compliance consequence, or a Must-have flow blocked |
| **Medium** | Requirement not met but a workaround exists, or limited impact |
| **Low** | Cosmetic, misleading text, minor deviation, hardening |

| Priority (urgency to fix) | Definition |
|---|---|
| **P1** | Fix before any release / immediately |
| **P2** | Fix in the current iteration |
| **P3** | Fix when convenient / backlog |

Severity and priority are set **separately**. A Low-severity issue can still be P2 if it's cheap and visible, and vice versa.

## 9. Residual risks and assumptions

| Risk not fully testable here | Why | Recommendation |
|---|---|---|
| Transfer failure, pending, timeout and retry (FR-28) | Payments are simulated; every transfer succeeds instantly | Contract tests against the provider sandbox with fault injection; idempotency-key unit tests |
| Duplicate provider webhooks | No webhook endpoint or secret | Backend integration test: deliver the same event twice and assert one credit and one run |
| Scheduler at real payday / missed runs | Server clock can't be moved | Unit tests with an injectable clock |
| Liveness accepts any image | Sandbox provider behaviour | Verify production provider configuration before launch |
| Double-entry ledger internals (FR-27) | No ledger API; only derived balances visible | Ledger invariant job (Σdebits = Σcredits) plus DB-level review |

## 10. Deliverables

| # | Deliverable | Location |
|---|---|---|
| 1 | Test strategy / plan (this document) | `1-test-plan-and-strategy.md` |
| 2 | Test-case set | `2-test-cases.md` |
| 3 | Automated test repository | `tests/`, `src/` (run with `npm test`) |
| 4 | Bug reports | `4a-bug-reports.md` and `evidence/` |
| 5 | Test summary report and quality verdict | `4b-test-summary-report.md` |
| 6 | Tool-choice writeup | `5-tool-choice-writeup.md` |
| 7 | Mobile manual smoke checklist | `2c-mobile-test-checklist.md` |
