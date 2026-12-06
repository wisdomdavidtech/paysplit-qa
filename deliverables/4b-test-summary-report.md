# PaySplit · Deliverable 4b: Test Summary Report and Quality Verdict

*Part of the [PaySplit QA deliverables](../README.md#deliverables).*

| | |
|---|---|
| **Product / build** | PaySplit shared dev environment: API `PaySplit API 1.0`, web app, admin app (Android app: manual checklist only) |
| **Test window** | 5 to 7 December 2026 (3-day timebox) |
| **Basis** | PRD v1.2, Project Scope v0.1, QA Role Brief v0.1, OpenAPI contract |
| **Plan** | [1-test-plan-and-strategy.md](1-test-plan-and-strategy.md) |
| **Author** | QA Engineer, Talent Nation PaySplit assessment |

---

## 1. Verdict

> ### 🔴 NO-GO for handling real salaries
>
> PaySplit's core promise is "your salary is split once, correctly, automatically". That promise is broken:
> - **BUG-001 (Critical):** after the automatic split, pressing **Run Now** executes every rule again on the remaining balance. In the brief's own ₦600,000 example, two presses sent an extra **₦150,000** to family beneficiaries (plus fees) and moved an extra ₦21,071 into a wallet. Bank transfers can't be recalled by PaySplit.
> - **BUG-002 (High):** a second salary credit in the same pay cycle repeats every fixed transfer.
> - **BUG-028 (High):** the Android app shows a verified user with money as an empty, unverified account (₦0, no account number, "Complete Onboarding"), while the web app shows the same account correctly.
>
> **Go conditions:** BUG-001 and BUG-002 fixed and re-tested (TC-IDEM-001 and TC-IDEM-002 green); BUG-003 (admin pay-in, a Must-have) delivered or formally waived; BUG-028 fixed before the Android app is released, then the mobile checklist re-run; regression suite green; residual risks in §6 accepted by product and engineering.

The foundations are much better than the verdict suggests. Access control, KYC gating of money movement, the arithmetic of the split engine, and ledger consistency all held up under targeted attack. The release blockers are concentrated in **one area** (duplicate-execution control), which is fixable with a clear design (see §7).

## 2. What was tested

| Layer | Approach | Volume |
|---|---|---|
| API | Automated (Playwright + TypeScript): business rules, money invariants, concurrency, security, notifications and email | 119 cases |
| Web and admin UI | Automated smoke + manual exploratory checks, including a layout review of the forms at four screen sizes | 16 automated + 11 manual |
| Mobile (Android) | Manual smoke checklist on a physical Android phone | 20 checks ([mobile checklist](2c-mobile-test-checklist.md)). Partly executed: login works, but the app shows no account data (BUG-028), which blocks most remaining checks |
| Exploratory | 6 session-based charters (≈ 5 hours) | Found BUG-001, BUG-002 and most UI findings |

Effort followed the risk analysis: about 60% on money correctness, duplicate execution, KYC gating and authorization (R1 to R5).

## 3. Results of the automated run

Main run of all 135 tests on 2026-12-06 against the dev environment (33 minutes, 2 workers), plus a targeted re-run of 24 tests the same day, after fixes to the tests themselves (explained below). The latest result of each test is used. Full per-test table: [2b-automated-test-results.md](2b-automated-test-results.md). The HTML report (`npm run report`) shows the main run.

| Total | ✅ Passed | ❌ Failed: reproduces a known bug | ❌ Failed: other | Skipped |
|:-:|:-:|:-:|:-:|:-:|
| 135 | 110 | 25 | 0 | 0 |

No test failed for any reason other than a known product defect, and none was skipped. Each of the 25 failures was checked: every one fails on the assertion for its own bug.

How the suite reached this state:
- The first full run (5 December) had 121 tests. **TC-AUTH-008** was skipped in it because it sat in a separate config project, which Playwright skips when an earlier project has any failure. That project was removed.
- **11 tests were added** when every PRD requirement was traced to a test (FR-02, FR-03, FR-08, FR-23 receipts, FR-24 notifications). In their first run, TC-UI-012 failed because the *test* clicked Export before the detail panel had loaded. It now waits, as a user would (observation O-8).
- A manual layout review of the web forms added **3 tests** (TC-UI-014 to -016). Two of them needed fixing because the *tests* were wrong (one measured a half-loaded form, one never filled a required field). See [2-test-cases.md](2-test-cases.md) M-11.
- In the main run, the browser tests' login helper didn't confirm that a login had worked. Late in the run, when the per-IP login limit refused a login, TC-UI-003 waited 10 minutes for a page it never reached, and the 6 browser tests after it didn't run. The helper now confirms the login and retries after the limit resets. Those tests, the other browser tests, and 8 KYC tests changed to share one account were re-run. That re-run created **no new accounts**: it logged in to existing test accounts (test strategy, test data section).

**By area:**

| Area | Tests | ✅ Pass | ❌ Known bug | ❌ Other | Skipped |
|---|:-:|:-:|:-:|:-:|:-:|
| Split engine | 10 | 8 | 2 | 0 | 0 |
| Idempotency & concurrency | 5 | 3 | 2 | 0 | 0 |
| KYC gating & onboarding | 15 | 11 | 4 | 0 | 0 |
| Authorization | 7 | 6 | 1 | 0 | 0 |
| Authentication | 8 | 7 | 1 | 0 | 0 |
| Rule & income validation | 44 | 42 | 2 | 0 | 0 |
| Ledger & statements | 8 | 8 | 0 | 0 | 0 |
| Wallets | 6 | 6 | 0 | 0 | 0 |
| Beneficiaries | 4 | 4 | 0 | 0 | 0 |
| Notifications & email | 4 | 3 | 1 | 0 | 0 |
| Admin | 8 | 5 | 3 | 0 | 0 |
| Web & admin UI | 16 | 7 | 9 | 0 | 0 |

**Reading the numbers:** a `@known-bug` test asserts the *correct* behaviour from the PRD, so it fails while its defect is open. Those failures are the bugs, confirmed automatically on every run. Every other test passing means the behaviour it checks is correct today.

## 4. Defects

**26 open:** 1 Critical · 3 High · 12 Medium · 10 Low. One suspected defect (BUG-013, CSV formula injection) was **withdrawn** after verification showed the export already escapes formulas. Full reports: [4a-bug-reports.md](4a-bug-reports.md).

| Severity | Bugs |
|---|---|
| **Critical** | BUG-001 Run Now re-splits an already-split salary (beneficiaries paid twice) |
| **High** | BUG-002 second credit in a pay cycle re-runs every fixed transfer · BUG-003 admin salary pay-in (Must-have FR-32) not implemented · BUG-028 Android app shows a verified account as empty and unverified |
| **Medium** | BUG-004 no admin password reset · BUG-005 draft rules blocked before KYC · BUG-006 salary account name truncated to first name · BUG-010 no browser security headers · BUG-012 admin can't see split execution results · BUG-014 Run Now has no review of amounts · BUG-015 no PDF statement · BUG-016 admin token works on customer endpoints · BUG-017 beneficiaries blocked before KYC · BUG-020 no status/date filters or statement period · BUG-021 transaction detail lacks rule and provider reference · BUG-023 no receipt email for a transfer |
| **Low** | BUG-007 empty run marked "failed" · BUG-008 skipped rule lacks available amount · BUG-009 misleading max-amount message · BUG-011 signup reveals existing accounts · BUG-018 priority range 1–100 instead of 1–10 · BUG-019 permissive CORS · BUG-022 too-long phone numbers accepted · BUG-024 receipt doesn't name the source account · BUG-025 form labels cut off by the dialog header · BUG-026 "Create Rule" button doesn't say it saves the wallet |

**Patterns worth noting:**
- **Duplicate-execution control is missing at the design level**, not as a one-off slip. Manual runs are not linked to a salary credit or pay cycle (`creditTransactionId: null`), and automatic runs are keyed on the credit, not the cycle. BUG-001, BUG-002 and BUG-014 share this root cause.
- **The KYC guard is too broad:** money movement is correctly blocked at every KYC state, but configuration the PRD allows (draft rules, beneficiaries) is blocked too (BUG-005, BUG-017). Likely a single guard placed on whole controllers.
- **The API is ahead of the web UI:** filters, statement periods, provider references and rule links all exist in the API but are not shown in the web app (BUG-020, BUG-021). These are cheap fixes.
- **Admin portal coverage of FR-29 to FR-32 is partial:** read views are good and correctly masked; actions (pay-in, password reset) and run history are missing.

## 5. Quality by risk area

| Risk (strategy §4) | Status | Evidence |
|---|:-:|---|
| R1 Duplicate execution | 🔴 | Run Now re-split (BUG-001) and second-credit re-split (BUG-002). **But** 5 concurrent Run Now requests and 5 concurrent wallet moves were handled correctly (TC-IDEM-003, -004): races are protected, the business rule is not |
| R2 Wrong amounts | 🟢 | Brief example exact to the kobo; percentage base, priority order, equal-priority tie-break, rounding and skip-don't-part-pay all correct (TC-ENG-001 to -008). Two Low reporting gaps (BUG-007, BUG-008) |
| R3 Cross-tenant access | 🟢 | No IDOR on read, write, delete or money movement; foreign IDs in request bodies refused; customer tokens refused on admin APIs (TC-AUTHZ-001 to -006). One role-separation gap in the other direction (BUG-016) |
| R4 Unverified user moves money | 🟢 | Credits, Run Now and wallet moves blocked with `KYC_REQUIRED` at every state, including partial KYC; liveness can't precede identity; attempt limit enforced (TC-KYC-001, -002, -004 to -007). Over-blocking of configuration: BUG-005, BUG-017 |
| R5 Invalid rules accepted | 🟢 | 40+ boundary cases: percentages, whole kobo, minimums, over-allocation on create, edit and resume (TC-RULE-*). Phone numbers checked for the country, but not for maximum length (BUG-022). Minor: BUG-009, BUG-018 |
| R6 Ledger disagreement | 🟢 | History, balances, dashboard and CSV totals reconcile; history immutable after rule edits; CSV escapes formulas (TC-TXN-*) |
| R7 Auth / session weaknesses | 🟡 | Token tampering, `alg=none`, logout revocation, password policy and brute-force limit all correct (TC-AUTH-*). Signup enumeration (BUG-011); per-IP-only throttling and 24-hour tokens noted |
| R8 PII exposure | 🟡 | BVN and account numbers masked for users and admins. Emails checked too: no codes in subject lines, no BVN or full account numbers (TC-NOTIF-002). No security headers (BUG-010), permissive CORS (BUG-019) |
| R9 Admin capabilities | 🔴 | Pay-in, password reset and run history missing (BUG-003, BUG-004, BUG-012) |
| R10 UI states and messages | 🟡 | Stored XSS correctly escaped; dashboard matches API; receipts download; notifications sent once per event, in-app and by email, and email opt-outs respected (TC-NOTIF-001, -004). Run Now review, transaction views, receipt email and receipt source incomplete (BUG-014, BUG-015, BUG-020, BUG-021, BUG-023, BUG-024). A layout review found form labels cut off and an unclear button label (BUG-025, BUG-026) |

🟢 meets the requirement under test · 🟡 works, with gaps or hardening needed · 🔴 release-blocking or Must-have missing

## 6. Not tested, and residual risks

| Item | Why | Risk if it fails | Recommendation |
|---|---|---|---|
| Real transfer failures, pending states, retries (FR-28) | `PAYMENTS_SIMULATION=true`: every transfer succeeds instantly | High: double payment or lost money on provider timeouts | Provider-sandbox contract tests with fault injection; unit tests for idempotency keys |
| Duplicate provider webhooks (FR-07) | No webhook endpoint or signing secret exposed | High: same pattern as BUG-002 | Integration test: deliver one event twice, expect one credit and one run |
| Scheduler on the real payday | Server clock can't be changed | Medium | Unit tests with an injectable clock |
| Liveness strength | Sandbox accepts any image | High in production (fraud) | Verify production provider configuration |
| Double-entry ledger internals (FR-27) | No ledger API; only derived balances visible | Medium | DB-level invariant job: Σ debits = Σ credits |
| Mobile app checks beyond login | Blocked by BUG-028: with no account data shown, the money screens (Run Now, receipts, rules) can't be checked on the phone | High: the mobile app is one of two customer apps | Re-run [2c-mobile-test-checklist.md](2c-mobile-test-checklist.md) once BUG-028 is fixed |
| Performance and load | Shared environment | Unknown | k6 against a dedicated environment |
| Failed-transfer alert and monthly summary emails (FR-24) | Transfers never fail in simulation; the summary needs a month to pass | Medium: users not told about a failed payment | Trigger both from a provider sandbox with fault injection, and a scheduler with an injectable clock |
| Admin profile editing (FR-33) | One admin account is shared by every candidate | Low | Test in an isolated environment |

## 7. Recommendations

**Fix first (before any real money):**
1. **BUG-001 / BUG-002 / BUG-014: one design change.** Record allocations per salary credit *and* pay cycle, with a database uniqueness constraint on `(cycle or credit, rule)` that doubles as the idempotency key. Run Now splits only unallocated credits, using their original amounts as the percentage base. Add a preview endpoint and show it in the Run Now dialog.
2. **BUG-003:** implement the admin pay-in through the provider event flow, so the business can test end to end.

**Next iteration:** BUG-016 (token audience check), BUG-006 (account name), BUG-005/BUG-017 (narrow the KYC guard), BUG-012 (admin run history), BUG-010/BUG-019 (headers and CORS allow-list, about an hour together), then the web transaction-view and receipt gaps (BUG-015, BUG-020, BUG-021, BUG-023, BUG-024), then BUG-025 (cut-off labels, a small style fix every user sees), BUG-022 (phone length) and BUG-026.

**Process:**
- Run `npm run test:regression` in CI on every merge (green gate), and the full suite nightly with the HTML report as an artifact.
- When a bug is fixed, its `@known-bug` test turns green: remove the tag so it becomes a permanent regression guard.
- Ask product to resolve the PRD's internal contradictions found during testing: statement formats ("CSV or PDF" vs "CSV and PDF") and priority range (PRD 1–10 vs OpenAPI 1–100).

**Re-test plan once fixes land:** run `npm run test:known-bugs` (expect the fixed bugs' tests to turn green), then the full suite, then repeat the BUG-001 web scenario by hand ([2-test-cases.md](2-test-cases.md) M-01).

## 8. Exit criteria (strategy §7)

| Criterion | Status |
|---|---|
| 100% of P1 test cases executed | ✅ 52 of 52 executed |
| Every Critical/High risk (R1 to R5) covered by at least one automated test | ✅ |
| Every PRD requirement (FR-01 to FR-33) traced to tests, or excluded with a reason | ✅ ([test cases §2.2](2-test-cases.md#22-requirement-traceability-prd--test-cases)) |
| All defects logged with steps, expected vs actual, severity and priority | ✅ 26 open, 1 withdrawn, 1 reclassified as an observation (plus observation O-1 withdrawn) |
| Automated suite runs from a clean checkout with one command | ✅ `npm test` (setup in README) |
| **Release criteria** (0 open Critical/High; Must-have FRs pass) | ❌ **Not met**: BUG-001, BUG-002, BUG-003, BUG-028 |
