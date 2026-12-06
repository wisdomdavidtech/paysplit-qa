# PaySplit · Deliverable 4a: Bug Reports

*Part of the [PaySplit QA deliverables](../README.md#deliverables).*

| | |
|---|---|
| **Test cycle** | PaySplit QA assessment, 5 to 7 December 2026 |
| **Environment** | Shared dev environment. API `https://paysplit-be-dev-14573850302.europe-west1.run.app/api/v1` (`PaySplit API 1.0`), web app `paysplit-dev-fe-…run.app`, admin app `paysplit-admin-fe-dev-…run.app`. `PAYMENTS_SIMULATION=true` (transfers succeed instantly, provider references start with `sim:`) |
| **Client** | Windows 11, Chromium 131 (Playwright 1.49.1), Node 24 |
| **Test data** | Disposable users created by the test framework (mail.tm inboxes, sandbox BVN, synthetic selfie). No real person's data. Beneficiary account names returned by the bank lookup are **redacted** in this report and in the screenshots |
| **Severity / priority scale** | Defined in [1-test-plan-and-strategy.md §8](1-test-plan-and-strategy.md#8-defect-management). Severity = impact; priority = urgency. They are set separately |
| **Reproducing** | Every bug except BUG-019 (checked by hand with `curl`) and BUG-028 (found on a physical Android phone) has a linked automated test tagged `@known-bug`. `npm run test:known-bugs` reproduces them. Each test asserts the **correct** (PRD) behaviour, so it fails while the bug exists and turns green when it is fixed |

Amounts are in naira (₦) for readability. The API itself works in **kobo** (₦1 = 100 kobo).

## Summary

| ID | Title | Severity | Priority | Area | Requirement | Linked test |
|---|---|---|---|---|---|---|
| [BUG-001](#bug-001) | Run Now splits the same salary again after the automatic split: beneficiaries are paid twice | **Critical** | P1 | Split engine | FR-18, FR-28 | TC-IDEM-001 |
| [BUG-002](#bug-002) | A second salary credit in the same pay cycle triggers a second full split | **High** | P1 | Split engine | FR-18, FR-28 | TC-IDEM-002 |
| [BUG-003](#bug-003) | Admin cannot initiate a salary pay-in (Must-have FR-32 not implemented) | **High** | P2 | Admin | FR-32 | TC-ADM-006 |
| [BUG-004](#bug-004) | Admin "Forgot password" does nothing; no admin password-reset flow exists | Medium | P2 | Admin auth | FR-29 | TC-ADM-007, TC-UI-011 |
| [BUG-005](#bug-005) | Unverified users cannot save a draft (paused) split rule | Medium | P2 | KYC gating | FR-06 | TC-KYC-003 |
| [BUG-006](#bug-006) | Salary account name sent to the banks is the first name only, with a trailing space | Medium | P2 | Salary account | FR-07 | TC-KYC-011 |
| [BUG-007](#bug-007) | A split run with nothing to execute is recorded as "failed" | Low | P3 | Split engine | FR-19 | TC-ENG-010 |
| [BUG-008](#bug-008) | A skipped rule records the requested amount but not the available amount | Low | P3 | Split engine | FR-19 | TC-ENG-009 |
| [BUG-009](#bug-009) | A too-large fixed amount is rejected with a misleading "at least ₦1.00" message | Low | P3 | Split rules | FR-14 | TC-RULE-032 |
| [BUG-010](#bug-010) | Web and admin apps send no browser security headers | Medium | P2 | Security | FR-26 | TC-UI-007 |
| [BUG-011](#bug-011) | Signup with an existing email reveals that the account exists | Low | P3 | Auth | FR-26 | TC-AUTH-007 |
| [BUG-012](#bug-012) | Admin cannot see split execution results (executed, skipped, failed, reason) for a user | Medium | P2 | Admin | FR-31 | TC-ADM-008 |
| [BUG-013](#bug-013) | ~~CSV statement formula injection~~: **withdrawn**, the export already escapes formulas | n/a | n/a | Statements | FR-23 | TC-TXN-006 (passes) |
| [BUG-014](#bug-014) | Run Now asks for confirmation without showing the rules and expected amounts | Medium | P2 | Web UI | FR-18 | TC-UI-003 |
| [BUG-015](#bug-015) | Statements can only be downloaded as CSV; the PDF statement required by PRD §6.1 is missing | Medium | P3 | Web UI | PRD §6.1, Definition of Done | TC-UI-004 |
| [BUG-016](#bug-016) | An admin access token is accepted on customer endpoints | Medium | P2 | Security | FR-26, FR-29 | TC-AUTHZ-007 |
| [BUG-017](#bug-017) | Unverified users cannot add a beneficiary | Medium | P2 | KYC gating | FR-06 | TC-KYC-012 |
| [BUG-018](#bug-018) | Split-rule priority accepts 1 to 100; the PRD defines 1 to 10 | Low | P3 | Split rules | FR-15 | TC-RULE-021 |
| [BUG-019](#bug-019) | API CORS policy reflects any origin with credentials allowed | Low | P3 | Security | FR-26 | (manual, curl) |
| [BUG-020](#bug-020) | Transaction history has no status or date filters; statements cannot be limited to a period | Medium | P3 | Web UI | FR-22, FR-23 | TC-UI-008 |
| [BUG-021](#bug-021) | Transaction detail omits the related split rule and the payment provider reference | Medium | P3 | Web UI | FR-23, FR-28 | TC-UI-009 |
| [BUG-022](#bug-022) | Phone numbers with too many digits are accepted as valid Nigerian numbers | Low | P3 | Onboarding | FR-03 | TC-KYC-014 |
| [BUG-023](#bug-023) | No receipt email is sent for a successful beneficiary transfer | Medium | P3 | Notifications | FR-24 | TC-NOTIF-003 |
| [BUG-024](#bug-024) | The transaction receipt does not say where the money came from | Low | P3 | Web UI | FR-23 | TC-UI-013 |
| [BUG-025](#bug-025) | The first field labels of the wallet and beneficiary forms are cut off by the dialog header | Low | P2 | Web UI | §10.7, §11.3 | TC-UI-014 |
| [BUG-026](#bug-026) | The wallet form's "Create Rule" button doesn't say that it also saves the wallet | Low | P3 | Web UI | FR-09 | TC-UI-016 |
| [BUG-027](#bug-027) | ~~No separate "Beneficiary name" field~~: **reclassified** as observation O-10 (a question for product, not a defect) | n/a | n/a | Beneficiaries | FR-12 | none |
| [BUG-028](#bug-028) | The Android app shows a verified account with money as empty and unverified | **High** | P1 | Mobile app | FR-21, FR-05, FR-07, FR-22 | MOB-11 (manual) |

**By severity:** 1 Critical · 3 High · 12 Medium · 10 Low = **26 open defects**. BUG-022 to BUG-024 were found when every PRD requirement was traced to a test, and BUG-025 and BUG-026 in a manual review of the web forms (a third finding there, BUG-027, was reclassified as observation O-10) (see [2-test-cases.md §2.2](2-test-cases.md#22-requirement-traceability-prd--test-cases)). BUG-013 was withdrawn after verification, and BUG-027 reclassified as an observation. Both are kept in the list so IDs stay stable and the decisions are visible.

---

<a id="bug-001"></a>
## BUG-001: Run Now splits the same salary again after the automatic split: beneficiaries are paid twice

| | |
|---|---|
| **Severity** | **Critical**: real money is sent out twice to external bank accounts, and it can't be pulled back |
| **Priority** | P1: fix before any release |
| **Component** | Split engine: `POST /split-runs` (Run Now), web "Run Now" button |
| **Requirement** | FR-18 Manual Run Now: *"evaluates active rules against eligible salary funds currently available and not previously allocated"* and *"The system must not allocate the same funds more than once."* FR-28: *"my money is not allocated or paid twice"* |
| **Reproducibility** | Always: in exploratory testing, through the web UI, and in every automated run |
| **Linked test** | `tests/api/idempotency.spec.ts` › TC-IDEM-001 |

**Preconditions:** a KYC-approved user with a salary account.

**Steps to reproduce (API):**
1. `PUT /setup/income` with `monthlyAmount: 1000000` (₦10,000).
2. Create a beneficiary (Access Bank `0123456789`) and a wallet "Tithe".
3. Create rules: priority 1, **fixed ₦2,000 → beneficiary**; priority 2, **10% → Tithe**.
4. `POST /salary-account/simulate-credit` with `amount: 1000000`. The response has `autoSplit: true`. The automatic run pays the beneficiary ₦2,000 (+ ₦50 fee) and moves ₦1,000 to Tithe. Salary balance: ₦6,950.
5. `POST /split-runs` (Run Now).

**Expected:** Run Now finds no salary funds that have not already been split. It either refuses ("nothing new to split") or creates an empty run. The beneficiary has been paid **once** and Tithe holds **₦1,000**.

**Actual:** a second run (`trigger: "manual"`, `creditTransactionId: null`) executes **all** rules again, treating the remaining balance as a new salary:
- The beneficiary is paid **₦2,000 again** (+ another ₦50 fee).
- Tithe receives another **10% of the remaining balance**.
- Every further press repeats this until the balance runs out.

**Reproduced through the web UI with the brief's own example** (₦600,000 salary; rules 10% Tithe, ₦100,000 Mum, ₦50,000 Brother, ₦200,000 Savings). After the automatic split, pressing **Run Now twice**:

| Destination | Should receive | Actually received | Over-paid |
|---|---|---|---|
| Mum (bank transfer) | ₦100,000 | **₦200,000** | ₦100,000 + ₦50 fee |
| Brother (bank transfer) | ₦50,000 | **₦100,000** | ₦50,000 + ₦50 fee |
| Tithe (wallet) | ₦60,000 | **₦81,071** | ₦21,071 |
| Savings (wallet) | ₦200,000 | ₦200,000 | (second run skipped: insufficient funds) |

**Evidence:**
- [Web: Split Rules "Allocated This Month" shows each beneficiary paid twice](evidence/BUG-001-web-split-rules-allocated-twice.jpg)
- [Admin: the user's Split tab shows the same double allocation](evidence/BUG-001-admin-split-tab-double-allocation.jpg)
- [Run Now dialog: "Percentage rules use the whole balance, so this can move more than a normal payday"](evidence/BUG-001-run-now-dialog-splits-whole-balance.jpg). The dialog text shows this is the designed behaviour, which contradicts the PRD.

**Impact:** a family transfer of ₦100,000 goes out twice. Bank transfers can't be reversed by PaySplit; the user has to ask the recipient to return the money. Run Now is a primary button on the Split Rules page, and the double payment happens with no warning that a split already ran this cycle. Fees are charged twice as well.

**Likely cause:** manual runs are not linked to a salary credit or pay cycle (`creditTransactionId: null`). The engine uses the current balance as the split base and does not track which funds were already allocated.

**Suggested fix:**
1. Track allocations per salary credit and pay cycle. Enforce `(credit or cycle, rule)` uniqueness in the database so one rule can execute at most once for the same salary (this is also the idempotency key).
2. Run Now considers only credits that have **not** been split, and uses their original amounts as the percentage base (FR-15).
3. If nothing is unallocated, refuse with a clear message.
4. Show the review screen (see BUG-014) with the exact amounts before executing.

---

<a id="bug-002"></a>
## BUG-002: A second salary credit in the same pay cycle triggers a second full split

| | |
|---|---|
| **Severity** | **High**: fixed transfers to beneficiaries go out twice in one pay cycle |
| **Priority** | P1 |
| **Component** | Split engine: automatic execution on salary credit |
| **Requirement** | FR-18: *"The same salary payment or pay cycle cannot trigger duplicate split execution."* FR-28: *"The same pay-cycle execution cannot be processed twice."* |
| **Reproducibility** | Always: in exploratory testing and in every automated run |
| **Linked test** | `tests/api/idempotency.spec.ts` › TC-IDEM-002 |

**Steps to reproduce:**
1. KYC-approved user. Income ₦50,000, payday 28.
2. Beneficiary rule: priority 1, fixed ₦10,000.
3. `POST /salary-account/simulate-credit` with ₦50,000, narration "December salary". The automatic split pays ₦10,000 + ₦50 fee.
4. In the same pay cycle, credit ₦50,000 again (narration "December salary - second notification").

**Expected:** the pay cycle has already been split, so the second credit does not run the fixed beneficiary transfer again. It stays in the salary account (or, if product decides, is offered to the user for a manual split).

**Actual:** the second credit starts another full automatic split. The beneficiary receives **₦10,000 again** (+ ₦50 fee). In the exploratory run, the second run's `availableAmount` was the **whole** balance (₦84,950), not just the new credit.

**Impact:** a salary paid in two parts, a bonus, a payroll correction, or a provider that re-sends a payment notification with a new reference all cause every fixed transfer to be repeated.

**Note:** true duplicate *webhook* delivery couldn't be tested (no webhook endpoint is exposed; see the residual risks in the strategy). Product should decide how a genuine second payment in the same cycle is handled. Executing every fixed rule again contradicts FR-28.

**Suggested fix:** key automatic execution on the **pay cycle** (user + cycle period) as well as the credit reference. For later credits in an already-executed cycle, either do nothing automatically or apply only percentage rules to the new amount, as product decides.

---

<a id="bug-003"></a>
## BUG-003: Admin cannot initiate a salary pay-in (Must-have FR-32 not implemented)

| | |
|---|---|
| **Severity** | **High**: a Must-have admin flow is entirely missing; the business can't run its own end-to-end salary test |
| **Priority** | P2 |
| **Component** | Admin API and admin web app |
| **Requirement** | FR-32: *"The administrator can enter a salary amount and initiate a pay-in to the selected user's salary account through the payment provider."* |
| **Linked test** | `tests/api/admin.spec.ts` › TC-ADM-006 (checks the published OpenAPI contract) |

**Steps:**
1. Log in to the admin app with the admin account from the assessment brief, and open a verified user with an active salary account.
2. Look for a pay-in action; inspect `GET /docs-json` for admin operations.

**Expected:** the admin can review the user's salary account and active rules, enter an amount, start a pay-in through the provider flow, and then inspect the resulting run (requested vs allocated per rule, skipped reasons, remaining salary, overall status).

**Actual:** in **Manage Users**, an eligible user's row has a **Pay salary** button. Pressing it only shows the message *"Paying a salary from the admin isn't available yet."* No request is sent to the API, and the user's balance doesn't change ([screenshot](evidence/BUG-003-admin-pay-salary-not-available.png), taken with one of our own test users). Users who already received money show a "Paid" label instead. The admin API exposes only read endpoints (`/admin/overview`, `/admin/users…`, `/admin/salary-payments…`), plus `POST /admin/auth/login` and `PATCH /admin/me`. The only way to credit a salary is the customer-side dev endpoint `POST /salary-account/simulate-credit`, called with the customer's own token. The API does compute pay-in **eligibility** (`payIn.eligible` and `payIn.reason` in `GET /admin/users`), but no action uses it.

**Impact:** FR-32's purpose (*"test the end-to-end salary and split flow"* through the real provider event flow) can't be met. The simulate endpoint bypasses the provider event path that FR-32 requires.

**Suggested fix:** implement `POST /admin/users/{id}/pay-ins` (eligibility check, amount, provider call, audit record with admin id) and the matching admin screen.

---

<a id="bug-004"></a>
## BUG-004: Admin "Forgot password" does nothing; no admin password-reset flow exists

| | |
|---|---|
| **Severity** | Medium: a requirement is missing; the workaround is a manual reset by engineering |
| **Priority** | P2 |
| **Component** | Admin web app login page; admin auth API |
| **Requirement** | FR-29: *"Administrators can initiate a forgot-password flow and securely reset their password."* |
| **Linked tests** | `tests/ui/admin.spec.ts` › TC-UI-011; `tests/api/admin.spec.ts` › TC-ADM-007 |

**Steps:** open the admin login page and click **Forgot password**.

**Expected:** a reset flow starts (enter email, receive a code or link, set a new password).

**Actual:** nothing happens. The link is `href="#"`, the URL doesn't change and no dialog opens. The admin API has no forgot or reset endpoints (only `POST /admin/auth/login`).

**Impact:** a locked-out administrator can't recover access themselves.

**Suggested fix:** add admin forgot and reset endpoints that mirror the customer flow (single-use, time-limited code; no account enumeration; audit log entry) and wire up the link.

---

<a id="bug-005"></a>
## BUG-005: Unverified users cannot save a draft (paused) split rule

| | |
|---|---|
| **Severity** | Medium: the onboarding requirement isn't met; users must finish KYC before they can even prepare rules |
| **Priority** | P2 |
| **Component** | `POST /split-rules` KYC guard |
| **Requirement** | FR-06: before KYC approval users may *"create or edit draft split rules"*. Only activating or executing them is restricted |
| **Linked test** | `tests/api/kyc-gating.spec.ts` › TC-KYC-003 |

**Steps:**
1. Register and verify email, but don't start KYC.
2. Create a wallet (allowed).
3. `POST /split-rules` with `status: "paused"` (a draft) targeting that wallet.

**Expected:** `201 Created`. The draft is saved but can't run until KYC is approved.

**Actual:** `403 {"code":"KYC_REQUIRED","message":"Complete identity verification (KYC) to use this feature."}`

**Note:** creating an **active** rule before KYC is correctly refused (TC-KYC-002 passes), and so are all money movements (TC-KYC-001, TC-KYC-004). The guard is too broad, not too weak.

**Suggested fix:** let unverified users create and edit paused rules. Keep the KYC check on activation, resume and execution.

---

<a id="bug-006"></a>
## BUG-006: Salary account name sent to the banks is the first name only, with a trailing space

| | |
|---|---|
| **Severity** | Medium: employers' name checks may fail or show the wrong name |
| **Priority** | P2 |
| **Component** | Salary account provisioning: `GET /salary-account` |
| **Requirement** | FR-07: *"On successful provisioning, account name, account number and bank name are displayed."* The account must be associated with the correct user |
| **Reproducibility** | 100% (every verified test user) |
| **Linked test** | `tests/api/kyc-gating.spec.ts` › TC-KYC-011 |

**Steps:** complete KYC for a user named **Qa Tester**, then call `GET /salary-account`.

**Expected:** every issued account (`accounts[]`, one per partner bank) has `accountName: "Qa Tester"`.

**Actual:** the top-level `accountName` is `"Qa Tester"`, but **each issued bank account** has `accountName: "Qa "`: the first name only, with a trailing space and no last name. This applies to both the Wema bank and Sterling bank accounts.

**Impact:** employers and payroll systems run a name enquiry before paying. A name that doesn't match the employee's legal name is a common reason to hold or refuse a salary payment. The UI or provider record may also show a truncated name.

**Suggested fix:** build the virtual account name from the KYC-verified first **and** last name (trimmed). Re-provision or rename accounts that were already issued.

---

<a id="bug-007"></a>
## BUG-007: A split run with nothing to execute is recorded as "failed"

| | |
|---|---|
| **Severity** | Low: misleading status, no money impact |
| **Priority** | P3 |
| **Component** | Split engine: run status |
| **Requirement** | FR-19: *"Failed when no allocation succeeds **and the execution cannot complete**"* |
| **Linked test** | `tests/api/split-engine.spec.ts` › TC-ENG-010 |

**Steps:** a verified user whose only rule is **paused** receives a salary credit.

**Expected:** no run, or a run marked completed with nothing allocated. Nothing failed; the salary simply stays in the account.

**Actual:** the credit response has `autoSplit: true` and a run with `status: "failed"`, 0 transactions and 0 skipped rules.

**Impact:** history and admin views show failures that never happened. Any alerting or notification on failed runs would fire falsely.

**Suggested fix:** skip creating a run when there are no active rules, or give it a neutral status.

---

<a id="bug-008"></a>
## BUG-008: A skipped rule records the requested amount but not the available amount

| | |
|---|---|
| **Severity** | Low: incomplete audit information |
| **Priority** | P3 |
| **Component** | Split engine: `skipped[]` in the split run |
| **Requirement** | FR-19: *"A skipped rule is recorded as Skipped — Insufficient Funds, **with its requested and available amounts**."* |
| **Linked test** | `tests/api/split-engine.spec.ts` › TC-ENG-009 |

**Steps:**
1. Income ₦100,000. Rules: P1 60% → wallet; P2 fixed ₦30,000 → wallet; P3 10% → wallet.
2. Credit only ₦50,000.

**Expected:** P2 is skipped (needs ₦30,000; only ₦20,000 left), and the record contains both amounts.

**Actual:** the skip, the continuation and the run status are all correct (TC-ENG-007 and TC-ENG-008 pass). But the entry is `{"amount":3000000,"reason":"insufficient_funds","ruleId":"…","ruleName":"…"}`, with **no available amount**.

**Suggested fix:** add `availableAmount` (funds remaining when the rule was evaluated) to each skipped entry, and show it in the UI.

---

<a id="bug-009"></a>
## BUG-009: A too-large fixed amount is rejected with a misleading "at least ₦1.00" message

| | |
|---|---|
| **Severity** | Low: wrong error text, correct rejection |
| **Priority** | P3 |
| **Component** | `POST /split-rules` validation message |
| **Linked test** | `tests/api/split-rules-validation.spec.ts` › TC-RULE-032 |

**Steps:** create a fixed rule with `value: 1000000000000000` (₦10 trillion).

**Expected:** `422` with a message about the **maximum** (for example "amount is too large").

**Actual:** `422 {"code":"INVALID_RULE_VALUE","message":"A fixed amount must be a whole number of kobo of at least ₦1.00."}`. The value already satisfies both conditions in the message.

**Suggested fix:** check and report the upper bound separately (and document it in OpenAPI).

---

<a id="bug-010"></a>
## BUG-010: Web and admin apps send no browser security headers

| | |
|---|---|
| **Severity** | Medium: no defence-in-depth for a financial web app |
| **Priority** | P2 |
| **Component** | Web app and admin app hosting (Next.js on Cloud Run) |
| **Requirement** | FR-26 (protect user data); OWASP ASVS V14.4 |
| **Linked test** | `tests/ui/web.spec.ts` › TC-UI-007 |

**Steps:** `curl -sI https://paysplit-dev-fe-14573850302.europe-west1.run.app/` (and the admin `/login`).

**Expected:** at least `Content-Security-Policy` (with `frame-ancestors`), `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`; no framework banner.

**Actual:** none of these headers are present, and both apps advertise `X-Powered-By: Next.js` (the API sends `X-Powered-By: Express`).

**Impact:**
- The customer access token is kept in `sessionStorage` and lives 24 hours. Without a CSP, any future XSS can read it.
- Without `frame-ancestors`, the app can be framed for clickjacking (for example, tricking a user into pressing **Run Now**; see BUG-001).

Stored XSS was tested and **not** found (TC-UI-002 passes). This is hardening, not an active exploit.

**Suggested fix:** set the headers in `next.config.js` `headers()` (or at the load balancer), and disable `poweredByHeader`.

---

<a id="bug-011"></a>
## BUG-011: Signup with an existing email reveals that the account exists

| | |
|---|---|
| **Severity** | Low: account enumeration |
| **Priority** | P3 |
| **Component** | `POST /auth/signup` |
| **Requirement** | FR-26; OWASP ASVS V2.2 (consistent responses) |
| **Linked test** | `tests/api/auth.spec.ts` › TC-AUTH-007 |

**Steps:** `POST /auth/signup` with the email of an already-registered user.

**Expected:** the same response as a new signup ("check your email"), with a notification sent to the real owner instead.

**Actual:** `409 {"message":"An account with this email already exists. Please log in.","error":"Conflict","statusCode":409}`

**Impact:** an attacker can check which emails have PaySplit accounts, which helps phishing and credential stuffing. Login and forgot-password already respond generically (TC-AUTH-006 passes), so signup is the only gap.

**Suggested fix:** return the generic response, and email the existing owner ("someone tried to register with your address").

---

<a id="bug-012"></a>
## BUG-012: Admin cannot see split execution results (executed, skipped, failed, reason) for a user

| | |
|---|---|
| **Severity** | Medium: operations can't investigate a customer's "my split didn't run" complaint |
| **Priority** | P2 |
| **Component** | Admin API and admin web app, user detail |
| **Requirement** | FR-31: *"The administrator can see whether each rule was executed for a salary payment and inspect the result, including successful, pending, failed or skipped status and applicable reason."* |
| **Linked test** | `tests/api/admin.spec.ts` › TC-ADM-008 |

**Steps:** in the admin app, open a user who has had split runs, including a partial run with a skipped rule. Inspect the tabs (Transactions, Split, Wallets, Beneficiary, Profile & Verification) and the admin API contract.

**Expected:** a list of the user's split runs, each with per-rule outcome (successful, skipped, failed), skipped reason and requested and available amounts.

**Actual:** the Split tab lists rule **configuration** with an "Allocated This Month" total only. No admin endpoint exposes split runs (`/admin/users/{id}/split-rules` returns configuration only). Skipped rules and their reasons are invisible to admins; the customer API has them (`GET /split-runs/{id}`).

**Suggested fix:** add `GET /admin/users/{id}/split-runs[/{runId}]` and a "Split history" tab.

---

<a id="bug-013"></a>
## BUG-013 (withdrawn): CSV statement formula injection

| | |
|---|---|
| **Status** | **Withdrawn: not a defect** |
| **Linked test** | `tests/api/ledger.spec.ts` › TC-TXN-006, now an ordinary regression test (passes) |

**Hypothesis:** user-controlled text (rule names, narrations) might reach the CSV statement unescaped, so that a rule named `=HYPERLINK("https://example.com","Click")` would run as a formula in Excel or Google Sheets.

**Verification:** a rule with that name was executed and the statement exported. The export already neutralises formula-leading cells by prefixing an apostrophe, for example `"'=HYPERLINK(""https://example.com"",""Click"")"` and, for a credit narration, `"'+cmd test"`. That is the OWASP-recommended mitigation.

**Decision:** withdrawn. The test stays in the suite so that a future change to the CSV writer can't silently remove the protection.

---

<a id="bug-014"></a>
## BUG-014: Run Now asks for confirmation without showing the rules and expected amounts

| | |
|---|---|
| **Severity** | Medium: the user confirms a money movement without seeing what it will do |
| **Priority** | P2 |
| **Component** | Web app: Split Rules › Run Now dialog |
| **Requirement** | FR-18: *"The user is shown a review of the rules and expected allocations before confirming the manual execution."* |
| **Linked test** | `tests/ui/web.spec.ts` › TC-UI-003 |

**Steps:** a verified user with active rules and money in the salary account opens **Split Rules** and clicks **Run Now**.

**Expected:** a review listing each rule that will run, its destination and the expected amount, plus the remaining salary, before the user confirms.

**Actual:** a generic dialog: *"Run your split now? Your active rules will run on your current salary account balance. Percentage rules use the whole balance, so this can move more than a normal payday."* It has Cancel and Run Now buttons, but no rules and no amounts. ([screenshot](evidence/BUG-001-run-now-dialog-splits-whole-balance.jpg))

**Impact:** together with BUG-001, the user can't see that confirming will pay beneficiaries a second time.

**Suggested fix:** call a dry-run endpoint (for example `POST /split-runs/preview`) and show its result in the dialog.

---

<a id="bug-015"></a>
## BUG-015: Statements can only be downloaded as CSV; the PDF statement required by PRD §6.1 is missing

| | |
|---|---|
| **Severity** | Medium: a PRD §6.1 ("Included in v1") item and Definition-of-Done criterion is missing; CSV is a partial workaround |
| **Priority** | P3 |
| **Component** | Web app: Transactions › statement export |
| **Requirement** | PRD §6.1 "Included in v1": *"Downloadable CSV and PDF statements."* PRD Definition of Done: *"Users can download CSV and PDF statements."* |
| **Linked test** | `tests/ui/web.spec.ts` › TC-UI-004 |

**Steps:** log in as a user with transactions and open **Transactions**.

**Expected:** statement download in both CSV and PDF.

**Actual:** only an **Export Statement CSV** button. There is no PDF option on the page, and no PDF statement endpoint in the API contract (`GET /transactions/export` returns CSV).

**Note on the requirement:** the PRD is inconsistent. FR-22 and FR-23 say statements *"in CSV **or** PDF"*, while §6.1 and the Definition of Done (the release checklist) say *"CSV **and** PDF"*. The stricter, release-gating wording is used here. Product should align the PRD whichever way it decides.

**Impact:** users who need a statement for a landlord, lender or visa application usually need a PDF, not a spreadsheet file.

---

<a id="bug-016"></a>
## BUG-016: An admin access token is accepted on customer endpoints

| | |
|---|---|
| **Severity** | Medium: no role separation between admin and customer sessions |
| **Priority** | P2 |
| **Component** | API authentication guard |
| **Requirement** | FR-29: *"The admin dashboard is separate from the customer-facing dashboard."* FR-26: access controls apply to every resource |
| **Linked test** | `tests/api/authorization.spec.ts` › TC-AUTHZ-007 |

**Steps:**
1. `POST /admin/auth/login` as the admin.
2. Call `GET /wallets`, `GET /salary-account` and `GET /transactions` with the **admin** token.

**Expected:** `401` or `403`. Admin tokens should only work on `/admin/*`, just as customer tokens are refused on `/admin/*` (TC-AUTHZ-004 passes).

**Actual:** `200` on all three. `GET /wallets` returns `[]`, `GET /transactions` returns an empty page and `GET /salary-account` returns `status: "not_issued"`, so the admin is treated as a customer with an empty account.

**Not tested further:** I didn't try write operations with the admin token, to avoid creating data under the admin identity on a shared environment. If writes work too, an admin could hold wallets, rules or salary credits that blur the audit trail.

**Suggested fix:** include the audience or role in the JWT (for example `aud: "admin"` vs `aud: "customer"`) and check it in each guard.

---

<a id="bug-017"></a>
## BUG-017: Unverified users cannot add a beneficiary

| | |
|---|---|
| **Severity** | Medium: the onboarding requirement isn't met |
| **Priority** | P2 |
| **Component** | `POST /beneficiaries` KYC guard |
| **Requirement** | FR-06: before KYC approval users may *"add or edit Beneficiary details"*. These are *"configuration and viewing permissions"* |
| **Linked test** | `tests/api/kyc-gating.spec.ts` › TC-KYC-012 |

**Steps:** a user who has verified their email but not started KYC calls `POST /beneficiaries` with a valid bank account.

**Expected:** `201 Created`. Paying the beneficiary stays blocked until KYC is approved.

**Actual:** `403 {"code":"KYC_REQUIRED","message":"Complete identity verification (KYC) to use this feature."}`

**Note:** probably the same root cause as BUG-005 (a blanket KYC guard on configuration endpoints). Found during this cycle when a combined test was split in two (see the design note in TC-KYC-001).

---

<a id="bug-018"></a>
## BUG-018: Split-rule priority accepts 1 to 100; the PRD defines 1 to 10

| | |
|---|---|
| **Severity** | Low: deviation from the specified range |
| **Priority** | P3 |
| **Component** | `POST/PATCH /split-rules` validation (and the OpenAPI contract) |
| **Requirement** | FR-15: *"Priority determines execution order, with Priority 1 being the highest and Priority 10 being the lowest."* |
| **Linked test** | `tests/api/split-rules-validation.spec.ts` › TC-RULE-021 |

**Steps:** create a rule with `priority: 11` (or `100`).

**Expected:** `400` or `422`. The valid range is 1 to 10.

**Actual:** `201 Created`. The API and OpenAPI allow 1 to 100; 101 is the first rejected value.

**Impact:** clients may show different ranges, and the PRD's priority model isn't enforced. Execution order itself is correct (TC-ENG-002 and TC-ENG-003 pass).

**Suggested fix:** product decides on one range; align the API, OpenAPI, web and mobile to it.

---

<a id="bug-019"></a>
## BUG-019: API CORS policy reflects any origin with credentials allowed

| | |
|---|---|
| **Severity** | Low: no exploit today (auth is a bearer token, no cookies), but unsafe by default |
| **Priority** | P3 |
| **Component** | API CORS configuration |
| **Requirement** | FR-26; OWASP ASVS V14.5.3 |

**Steps:**
```
curl -sI -H "Origin: https://evil.example" https://paysplit-be-dev-14573850302.europe-west1.run.app/api/v1/health
```

**Expected:** `Access-Control-Allow-Origin` only for PaySplit's own web and admin origins.

**Actual:** `Access-Control-Allow-Origin: https://evil.example` with `Access-Control-Allow-Credentials: true`. Pre-flight requests for `POST /split-runs` with an `authorization` header from that origin are also approved.

**Impact:** today the login sets no cookies, so a foreign site can't ride a session. The day a cookie (for example a refresh token) is introduced, any website could make authenticated calls and read responses.

**Suggested fix:** use an explicit allow-list of origins per environment.

---

<a id="bug-020"></a>
## BUG-020: Transaction history has no status or date filters; statements cannot be limited to a period

| | |
|---|---|
| **Severity** | Medium: Must-have history and statement features are partly missing |
| **Priority** | P3 |
| **Component** | Web app: Transactions page |
| **Requirement** | FR-22: *"Users can filter by transaction type, status, Wallet or Beneficiary, and date range."* FR-23: *"Users can download account statements in CSV or PDF **for a selected period**."* |
| **Linked test** | `tests/ui/web.spec.ts` › TC-UI-008 |

**Steps:** open **Transactions**.

**Expected:** filters for type, status, wallet or beneficiary and date range, and a statement export for a chosen period.

**Actual:** the page offers a search box, a type filter (All, Wallet, Beneficiary) and one **Export Statement CSV** button. There is no status filter, no date-range filter, and no way to choose the statement period (the export always contains the full history).

**Note:** the API already supports these filters. `GET /transactions` and `GET /transactions/export` both accept `status`, `from` and `to`. This is a web UI gap only, so the fix should be small.


---

<a id="bug-021"></a>
## BUG-021: Transaction detail omits the related split rule and the payment provider reference

| | |
|---|---|
| **Severity** | Medium: requirement not met; the data exists in the API |
| **Priority** | P3 |
| **Component** | Web app: Transactions › transaction detail |
| **Requirement** | FR-23: the detail view displays *"…related split rule or execution where applicable, payment provider reference where available, and applicable fees."* FR-28: *"Every execution and transfer can be traced to the originating salary payment and split rule."* |
| **Linked test** | `tests/ui/web.spec.ts` › TC-UI-009 |

**Steps:** open **Transactions**, choose a beneficiary transfer that a split rule created, and open its details.

**Expected:** the detail shows the split rule (and/or run) that created it, and the provider reference.

**Actual:** the detail shows amount, status, recipient, destination type, timestamp, PaySplit reference (`PAY-…`), bank with masked account, narration and fee. It does **not** show the split rule or run, or the provider reference. The API's `GET /transactions/{id}` returns both (TC-TXN-004 passes), so this is a UI gap only.

**Impact:** a user disputing a transfer can't see which rule sent it. Support can't quote the provider reference that the bank asks for.

**Suggested fix:** render the split rule name (linked to the run) and the provider reference in the detail panel and on the receipt.

---

<a id="bug-022"></a>
## BUG-022: Phone numbers with too many digits are accepted as valid Nigerian numbers

| | |
|---|---|
| **Severity** | Low: invalid contact data is stored; the user typed it, and nothing breaks immediately |
| **Priority** | P3 |
| **Component** | API: `PUT /kyc/profile`, `PATCH /users/me` (phone validation) |
| **Requirement** | FR-03: *"Phone numbers are validated according to the selected country's format."* |
| **Linked test** | `tests/api/kyc-gating.spec.ts` › TC-KYC-014 (TC-KYC-013 covers the cases that are correctly rejected) |

**Steps:** as a registered user, send `PUT /kyc/profile` with `countryCode: "NG"` and each phone number below.

| Phone number | What it is | Expected | Actual |
|---|---|---|---|
| `+2348031234567` | +234 and 10 digits (valid) | Accepted | ✅ `200` |
| `+234803123456` | One digit short | Rejected | ✅ `400` "Enter a valid Nigeria mobile number" |
| `+23480312345678` | One digit too many | Rejected | ❌ `200`, stored as typed |
| `080312345678` | Local form, one digit too many | Rejected | ❌ `200`, stored as `+23480312345678` |

`PATCH /users/me` behaves the same: `12345` is refused with `422 INVALID_PHONE`, but `+234803123456789` (two digits too many) is saved.

**Expected:** the validator checks the length in both directions, as it already does for numbers that are too short.

**Actual:** only a minimum length is enforced. Any number of extra digits is accepted.

**Impact:** a mistyped number is saved as if it were valid. SMS alerts (offered in notification preferences) and any phone-based identity matching will fail, and nobody is warned.

**Suggested fix:** validate against the E.164 rule for the chosen country (Nigeria: `+234` followed by exactly 10 digits), for example with `libphonenumber`.

---

<a id="bug-023"></a>
## BUG-023: No receipt email is sent for a successful beneficiary transfer

| | |
|---|---|
| **Severity** | Medium: a listed transactional email (Must-have FR-24) is missing; the receipt can still be downloaded in the app |
| **Priority** | P3 |
| **Component** | Notifications: transactional email |
| **Requirement** | FR-24: supported emails include *"Receipt for each successful disbursement."* Scope §6: *"a receipt per disbursement."* Definition of Done: *"Transactional email notifications work for the agreed events."* |
| **Linked test** | `tests/api/notifications.spec.ts` › TC-NOTIF-003 |

**Preconditions:** verified user with income ₦100,000, a 10% wallet rule and a fixed ₦5,000 beneficiary rule; all email preferences on (the default).

**Steps:**
1. Credit ₦100,000 (`POST /salary-account/simulate-credit`). The automatic split pays the beneficiary ₦5,000 (status `success`).
2. Read the user's inbox for 60 seconds after the "Salary split complete" email arrives.

**Expected:** an email receipt for the ₦5,000 transfer, with its reference (`PAY-…`).

**Actual:** the inbox gets "Money received" and "Salary split complete" (which reports totals only). No email mentions the transfer or its reference, and there is no receipt email. The user's notification preferences even list a "Beneficiary transfer succeeded, failed or was reversed" topic, switched on, but nothing is sent for it.

**Impact:** users get no proof of each payment in their inbox. That is what they forward when a family member says "I didn't get it".

**Suggested fix:** send a receipt email per successful payout, with the content of the in-app receipt (reference, amount, recipient with masked account, date, status), controlled by the `transferUpdates` preference.

---

<a id="bug-024"></a>
## BUG-024: The transaction receipt does not say where the money came from

| | |
|---|---|
| **Severity** | Low: one field listed in the acceptance criteria is missing; the receipt is otherwise complete |
| **Priority** | P3 |
| **Component** | Web app: Transactions › transaction detail › Export (receipt) |
| **Requirement** | FR-23: *"The receipt contains the relevant transaction reference, amount, date, source, destination and status."* |
| **Linked test** | `tests/ui/web.spec.ts` › TC-UI-013 (TC-UI-012 checks the fields that are present) |

**Steps:** open **Transactions**, open a beneficiary transfer, and press **Export**.

**Expected:** the receipt states the source of the money (the user's PaySplit salary account, or the wallet for a move-back), as well as the destination.

**Actual:** the downloaded `PAY-….txt` receipt contains reference, recipient, destination type, timestamp, amount, status, bank with masked account, narration and fee. There is no source line.

**Impact:** small. A receipt shown to a third party doesn't say which account paid.

**Suggested fix:** add a "From" line (for example "PaySplit salary account, Wema bank ·····0533"), using the same masking as the recipient.

---

<a id="bug-025"></a>
## BUG-025: The first field labels of the wallet and beneficiary forms are cut off by the dialog header

| | |
|---|---|
| **Severity** | Low: the fields still work, and their placeholders hint at what to type, but their labels can't be read |
| **Priority** | P2: every user sees it on two core forms, and the fix is a small style change |
| **Component** | Web app: **Destination › Create Wallet** and **Destination › Beneficiary › Add** dialogs |
| **Requirement** | PRD §10.7 (short, clear forms); §11.3 *"Forms must provide accessible labels"* |
| **Found by** | Manual exploratory testing, then confirmed and automated |
| **Linked test** | `tests/ui/web.spec.ts` › TC-UI-014 |

**Steps:**
1. Log in to the web app as any verified user. Open **Destination** and press **Create Wallet**.
2. Look at the labels above the first two fields.
3. Close it. Open the **Beneficiary** tab and press the add-beneficiary button. Look at the label above the first field.

**Expected:** "Wallet Name", "Select Category" and "Bank Name" are fully visible, like the labels below them.

**Actual:** the top half of each of those three labels is missing ([wallet form](evidence/BUG-025-wallet-form-labels-cut-off.png), [beneficiary form](evidence/BUG-025-beneficiary-form-bank-name-cut-off.png)). Scrolling inside the dialog doesn't help, and neither does zooming out. Seen at 1920×1080, 1366×768 and 1280×720, and on a 390-pixel-wide phone-sized window.

**Cause (from the page's structure):** the dialog header has a decorative white fade, an element positioned over the header with `absolute inset-0`, that extends over the first row of the form and paints white over the labels. It's an overlay, not overflowing content, which is why scrolling can't reveal them.

**Impact:** users can't read what the first fields are for, and the forms look broken on the screens where users set up their money. Screen readers still read the labels, so this is visual only.

**Suggested fix:** keep the fade inside the header area (or below the form in stacking order), or add top padding to the form body.

---

<a id="bug-026"></a>
## BUG-026: The wallet form's "Create Rule" button doesn't say that it also saves the wallet

| | |
|---|---|
| **Severity** | Low: wording only. The button works as the PRD intends |
| **Priority** | P3 |
| **Component** | Web app: **Destination › Create Wallet** dialog |
| **Requirement** | FR-09: after entering wallet details the user can choose *"Save Wallet"* or *"Save Wallet and Create Split Rule: create the Wallet and proceed directly to the split-rule flow with that Wallet selected as the destination."* |
| **Found by** | Manual exploratory testing, then confirmed and automated |
| **Linked tests** | `tests/ui/web.spec.ts` › TC-UI-016 (the label). TC-UI-015 checks the behaviour, and passes |

**Steps:** open **Destination › Create Wallet**, fill in the form, and look at the two buttons.

**Expected:** the second button's label makes clear that the wallet is saved first, as in FR-09: "Save Wallet and Create Split Rule".

**Actual:** the buttons read **Save** and **Create Rule** ([screenshot](evidence/BUG-026-create-rule-button.png)). Pressing **Create Rule** does save the wallet ("… wallet created") and opens **Create Split Rule** with the new wallet selected, which is correct. But nothing on the button says the wallet will be saved, so a user filling in a wallet can reasonably think "Create Rule" skips or discards it.

**Impact:** hesitation or confusion at a key setup step.

**Suggested fix:** label the button "Save & create rule" (or the PRD's full wording).

---

<a id="bug-027"></a>
## BUG-027 (reclassified as observation O-10): no separate "Beneficiary name" field

First logged as a Low bug, because FR-12 lists *"Beneficiary name — required"* as well as *"Account name — populated through account lookup"*, and the product has only the looked-up name.

On review, it isn't a defect. The product does nothing wrong: like bank transfer apps, it fills in the recipient's name from a live account lookup, shows it for confirmation, saves it, and uses it everywhere (lists, rules, transactions, receipts, admin). That is arguably safer than a typed name, which could be mistyped. The PRD simply asks for an extra, user-chosen label (such as "Mum"). When a reasonable product design and the document disagree, the right move is to ask the product owner, not to log a bug. It is now observation **O-10**, and its automated test was removed. The ID is kept so references stay stable.

---

<a id="bug-028"></a>
## BUG-028: The Android app shows a verified account with money as empty and unverified

| | |
|---|---|
| **Severity** | **High**: the mobile app, one of the two customer apps, shows none of the user's money or setup, and tells a verified user to verify again |
| **Priority** | P1 for any mobile release |
| **Component** | Android app (DEV build from the APK link in the brief) |
| **Requirement** | FR-21 (dashboard shows the salary account, balances, wallets, recent transactions and the correct setup prompts), FR-05 (displayed status reflects the authoritative result), FR-07 (salary account details shown), FR-22 (transaction history). Scope §7: the mobile app consumes the same API as the web app |
| **Found by** | Manual testing on a physical Android phone (checklist item MOB-11, "dashboard numbers vs web app for the same account") |
| **Linked test** | Manual: [2c-mobile-test-checklist.md](2c-mobile-test-checklist.md) MOB-11. Not automated (no device or emulator in the toolchain) |

**Preconditions:** a test account (a mail.tm address) that, in the web app and through the API at the same moment, is KYC-verified with salary accounts issued (Sterling and Wema), a balance of ₦4,677,500, 2 wallets holding ₦5,383,950, and 13 transactions.

**Steps:**
1. Install the APK and open it.
2. Log in with the same email and password as the web app.
3. Look at **Home**, **Destination** and **History**.

**Expected:** the same account as the web app: the user's first name, the verified status, the salary account number, the balance, the two wallets, and the transaction history.

**Actual:**
- Login succeeds, but nothing about the account is shown.
- **Home** ([screenshot](evidence/BUG-028-mobile-home-empty.png)): balance **₦0**; *"No account number yet — Verify to get one"*; a **"Complete Onboarding: Verify your account to unlock splitting"** banner; salary partition, wallets and beneficiaries all ₦0.
- **Destination** ([screenshot](evidence/BUG-028-mobile-no-wallets.png)): *"No Wallet Yet"*.
- **History** ([screenshot](evidence/BUG-028-mobile-no-transactions.png)): *"No Transaction Yet"*.
- The greeting reads **"Hello, Cloudmechanic!"**, which is the part of the login email before the @. The web app greets the same account by its first name ("Mr"). This suggests the app never receives (or can't read) the user's profile, and builds the greeting from what was typed at login.

**Impact:** on mobile, a verified user with money sees an empty, unverified account. They may believe their money is gone, or try to repeat KYC (identity attempts are limited to 3, see TC-KYC-007). Every mobile customer is affected, not just this account, unless the cause turns out to be account-specific.

**Notes for developers:** the API returns the correct data for this account (the web app shows it, and the automated API tests cover these endpoints). So the likely cause is in the app: requests to profile, KYC status, salary account, wallets or transactions failing silently, pointing at a different environment, or expecting a different response shape (for example, `GET /wallets` returns a plain list while `GET /transactions` returns `{ data, pagination }`). An Android network log from login onwards will show which.

**Suggested fix:** show an error state when data fails to load, instead of empty defaults, and fix the failing request or parsing.

---

## Observations (not defects, or outside what could be proven here)

| # | Observation | Recommendation |
|---|---|---|
| O-1 | ~~The email subject line contains the 6-digit verification code~~. **Withdrawn:** re-checked on 5 December, neither the verification nor the password-reset email puts the code in its subject. TC-NOTIF-002 now checks every email for this | None |
| O-2 | Liveness accepts any image, including a synthetic generated picture (sandbox provider behaviour) | Confirm the production provider configuration rejects non-faces and replays before launch |
| O-3 | The Split Rules header shows "Spend Account Remainder ₦190,000" for the brief example, but transfer fees (₦100) are not included, so the real remainder is ₦189,900 | Include expected fees in the projection, or label it "before fees" |
| O-4 | Login and signup rate limits are **per IP only** (10 and 5 per minute). Failed logins against one account from many IPs are not throttled per account | Add per-account throttling or step-up checks |
| O-5 | The customer access token is valid for 24 hours, with no refresh token | Shorter-lived access token plus rotation, especially with BUG-010 open |
| O-6 | The PRD contradicts itself on statement formats: FR-22/23 say "CSV or PDF"; §6.1 and the Definition of Done say "CSV and PDF" | Product to align the wording (see BUG-015) |
| O-7 | Transfer failure, pending and retry paths (FR-28) can't be exercised because payments are simulated | See the residual risks in the test strategy |
| O-8 | The receipt is built from whatever the detail panel has loaded. Once, when Export was pressed straight after the panel opened, the receipt lacked the bank, narration and fee lines. It happened in one automated run and could not be made to happen on demand, so it is not reported as a defect | Build the receipt from the transaction record (`GET /transactions/{id}`), or disable Export until the detail has loaded |
| O-9 | The beneficiary account lookup is a **live bank name enquiry**, even in this dev environment: a real account number returns the real holder's name (seen with the tester's own accounts at several banks). That is normal for Nigerian bank apps, but it means the test beneficiaries point at real people's accounts, and every name returned is real personal data. Payments are simulated, so nothing is ever sent | Names are redacted in every report and screenshot. Product: rate-limit lookups per user to prevent mass name harvesting, and confirm the dev environment should use a live lookup |
| O-10 | The PRD (FR-12, §10.7) asks for a user-entered **Beneficiary name** as well as the looked-up account name. The product (web form and API) uses only the looked-up account name, which it saves and shows everywhere. The product's design is reasonable, and arguably safer, so this is a requirement question, not a defect (first logged as BUG-027) | Product owner to decide: add an optional nickname field, or update the PRD |
| O-11 | There is **no way to delete or close a user account**: no customer endpoint (the only user-related delete removes the profile picture) and no admin action. FR-25 mentions account closure "following the applicable policy". In a shared test environment this also means test accounts pile up: this assessment's automated runs created about 320 accounts, all named "Qa Tester" with emails starting `psqa` | Product: define and build account closure (FR-25). Environment owners: our test accounts can be removed in one query by that name and email prefix |
