# PaySplit · Deliverable 2b: Automated Test Results

*Part of the [PaySplit QA deliverables](../README.md#deliverables). Generated from the test results, never typed by hand.*

Generated from `.cache/full-run-5.json + .cache/rerun-25.json` on 2026-12-06 13:34 UTC. Duration 33 min.

| Total | Pass | Fail (reproduces a known bug) | Fail (other) | Skipped |
|---|---|---|---|---|
| 135 | 110 | 25 | 0 | 0 |

`@known-bug` tests assert the **correct** (PRD) behaviour, so they fail while the defect exists. See [4a-bug-reports.md](4a-bug-reports.md).

Re-run after the main run (the result shown is the latest): TC-KYC-001, TC-KYC-002, TC-KYC-003, TC-KYC-005, TC-KYC-006, TC-KYC-012, TC-KYC-013, TC-KYC-014, TC-UI-001, TC-UI-002, TC-UI-003, TC-UI-004, TC-UI-005, TC-UI-006, TC-UI-007, TC-UI-008, TC-UI-009, TC-UI-010, TC-UI-011, TC-UI-012, TC-UI-013, TC-UI-014, TC-UI-015, TC-UI-016.

| ID | Test | Priority | Result | Time | Failure (first line) |
|---|---|---|---|---|---|
| TC-ADM-001 | overview statistics are internally consistent | P1 | ✅ PASS | 2.5s |  |
| TC-ADM-002 | admin login refuses customer credentials and wrong passwords with a generic error | P1 | ✅ PASS | 0.8s |  |
| TC-ADM-003 | admin sees the user's wallets, beneficiaries and rules with sensitive numbers masked | P1 | ✅ PASS | 2.3s |  |
| TC-ADM-004 | the user's salary credit appears in platform salary payments with a provider reference | P1 | ✅ PASS | 0.4s |  |
| TC-ADM-005 | pay-in eligibility: verified + account issued is eligible; unverified is not, with a reason | P1 | ✅ PASS | 0.9s |  |
| TC-ADM-006 | [BUG-003] admin can initiate a salary pay-in for an eligible user (FR-32) | P1 | ❌ FAIL (BUG-003) | 0.5s | Error: FR-32 (Must have) needs an admin pay-in operation. Admin POST operations found: [{"method":"POST","path":"/api/v1/admin/auth/login"}] |
| TC-ADM-007 | [BUG-004] admin forgot/reset-password flow exists (FR-29) | P2 | ❌ FAIL (BUG-004) | 0.7s | Error: FR-29: "Administrators can initiate a forgot-password flow and securely reset their password" |
| TC-ADM-008 | [BUG-012] admin can view a user's split execution history (FR-30/31) | P2 | ❌ FAIL (BUG-012) | 0.8s | Error: FR-30/31: admin must see "split execution history" and whether each rule executed |
| TC-AUTH-001 | a registered user can log in and sees their onboarding state | P1 | ✅ PASS | 11.6s |  |
| TC-AUTH-002 | email codes: wrong and reused codes fail; the setup token is single-purpose; password policy is enforced | P1 | ✅ PASS | 257.7s |  |
| TC-AUTH-003 | logout invalidates the access token immediately | P1 | ✅ PASS | 68.9s |  |
| TC-AUTH-004 | tampered, unsigned and garbage tokens are rejected | P1 | ✅ PASS | 0.8s |  |
| TC-AUTH-005 | password change: requires the current password, enforces policy, retires the old password | P1 | ✅ PASS | 124.6s |  |
| TC-AUTH-006 | login and forgot-password responses do not reveal whether an email is registered | P2 | ✅ PASS | 3.4s |  |
| TC-AUTH-007 | [BUG-011] signup with an existing email does not confirm the account exists | P3 | ❌ FAIL (BUG-011) | 0.3s | Error: response: {"message":"An account with this email already exists. Please log in.","error":"Conflict","statusCode":409} |
| TC-AUTH-008 | repeated failed logins are rate-limited (HTTP 429) | P1 | ✅ PASS | 2.4s |  |
| TC-AUTHZ-001 | a user cannot READ another user's wallet, beneficiary, rule, transaction or split run | P1 | ✅ PASS | 2.6s |  |
| TC-AUTHZ-002 | a user cannot CHANGE, DELETE or MOVE MONEY from another user's resources | P1 | ✅ PASS | 4.7s |  |
| TC-AUTHZ-003 | a user cannot point a split rule at another user's wallet or beneficiary | P1 | ✅ PASS | 1.3s |  |
| TC-AUTHZ-004 | a customer token is refused on every admin endpoint | P1 | ✅ PASS | 2.4s |  |
| TC-AUTHZ-005 | anonymous requests are refused on protected endpoints | P1 | ✅ PASS | 1.1s |  |
| TC-AUTHZ-006 | mass assignment: a user cannot grant themselves KYC approval or a role | P1 | ✅ PASS | 0.6s |  |
| TC-AUTHZ-007 | [BUG-016] an admin token cannot be used as a customer session | P2 | ❌ FAIL (BUG-016) | 0.4s | Error: admin token -> GET /wallets expected HTTP 401/403 but got 200: [] |
| TC-BEN-001 | account lookup validates bank and account number | P1 | ✅ PASS | 2.3s |  |
| TC-BEN-002 | account numbers are masked in the list; duplicates are refused | P1 | ✅ PASS | 1.0s |  |
| TC-BEN-003 | beneficiary field validation | P2 | ✅ PASS | 0.8s |  |
| TC-BEN-004 | deleting a beneficiary removes its rule but keeps transaction history | P1 | ✅ PASS | 14.2s |  |
| TC-ENG-001 | brief example: 600k salary split 10% / 100k / 50k / 200k reconciles to the kobo | P1 | ✅ PASS | 41.2s |  |
| TC-ENG-002 | rules execute in ascending priority order, not creation order | P1 | ✅ PASS | 38.3s |  |
| TC-ENG-003 | equal priority: the earlier-created rule executes first | P2 | ✅ PASS | 35.4s |  |
| TC-ENG-004 | percentage base is the original salary, not the shrinking remainder | P1 | ✅ PASS | 32.2s |  |
| TC-ENG-005 | rounding: percentages produce whole kobo, consistently, never exceeding the credit | P1 | ✅ PASS | 39.8s |  |
| TC-ENG-006 | paused rules are not executed and paused beneficiaries are not paid | P1 | ✅ PASS | 37.7s |  |
| TC-ENG-007 | an underfunded rule is skipped (never partially paid) and later rules still run | P1 | ✅ PASS | 2.8s |  |
| TC-ENG-008 | the skipped rule records reason and requested amount | P1 | ✅ PASS | 0.0s |  |
| TC-ENG-009 | [BUG-008] the skipped rule also records the AVAILABLE amount (FR-19) | P3 | ❌ FAIL (BUG-008) | 0.5s | Error: FR-19: "recorded ... with its requested and available amounts". Got {"amount":3000000,"reason":"insufficient_funds","ruleId":"8889483 |
| TC-ENG-010 | [BUG-007] a run with nothing to execute is not reported as "failed" | P3 | ❌ FAIL (BUG-007) | 43.6s | Error: run: {"id":"c5a4e5b9-ae54-490e-a372-80e6a4f514bb","trigger":"auto","status":"failed","baseAmount":1000000,"availableAmount":1000000," |
| TC-IDEM-001 | [BUG-001] Run Now after the automatic split must not split the same salary again | P1 | ❌ FAIL (BUG-001) | 103.3s | Error: beneficiary must be paid once per salary, not again on Run Now |
| TC-IDEM-002 | [BUG-002] a second salary credit in the same pay cycle must not trigger a second full split | P1 | ❌ FAIL (BUG-002) | 60.3s | Error: FR-28: the same pay cycle cannot be processed twice; the fixed transfer must go out once |
| TC-IDEM-003 | five concurrent Run Now requests allocate the funds at most once | P1 | ✅ PASS | 158.2s |  |
| TC-IDEM-004 | five concurrent "move to salary account" requests cannot overdraw a wallet | P1 | ✅ PASS | 93.5s |  |
| TC-IDEM-005 | Run Now with an empty salary account creates no transactions | P2 | ✅ PASS | 57.9s |  |
| TC-KYC-001 | unverified user can configure income and wallets but cannot receive salary, run splits or move money | P1 | ✅ PASS | 2.2s |  |
| TC-KYC-002 | unverified user cannot create an ACTIVE split rule | P1 | ✅ PASS | 1.6s |  |
| TC-KYC-003 | [BUG-005] unverified user can save a DRAFT (paused) split rule (FR-06) | P2 | ❌ FAIL (BUG-005) | 1.1s | Error: save a paused (draft) rule before KYC expected HTTP 201 but got 403: {"statusCode":403,"error":"Forbidden","code":"KYC_REQUIRED","mes |
| TC-KYC-004 | identity passed but liveness pending: money actions still blocked | P1 | ✅ PASS | 16.9s |  |
| TC-KYC-005 | liveness cannot be completed before identity verification | P1 | ✅ PASS | 2.4s |  |
| TC-KYC-006 | malformed BVN/NIN values are rejected without consuming an attempt | P2 | ✅ PASS | 3.2s |  |
| TC-KYC-007 | identity attempts are limited: after 3 failures even a valid BVN is refused | P2 | ✅ PASS | 80.5s |  |
| TC-KYC-008 | liveness upload rejects non-images and files over 2MB | P2 | ✅ PASS | 80.7s |  |
| TC-KYC-009 | approved user gets a salary account and the identity number is masked everywhere | P1 | ✅ PASS | 2.7s |  |
| TC-KYC-010 | legal name cannot be changed after KYC approval | P2 | ✅ PASS | 0.9s |  |
| TC-KYC-011 | [BUG-006] salary account name shows the full KYC name (FR-07) | P2 | ❌ FAIL (BUG-006) | 0.7s | Error: the name employers see on Sterling bank must be "Qa Tester" |
| TC-KYC-012 | [BUG-017] unverified user can add a beneficiary (FR-06) | P2 | ❌ FAIL (BUG-017) | 0.6s | Error: add beneficiary before KYC expected HTTP 201 but got 403: {"statusCode":403,"error":"Forbidden","code":"KYC_REQUIRED","message":"Comp |
| TC-KYC-013 | malformed Nigerian phone numbers are rejected: too short, letters, foreign, empty (FR-03) | P2 | ✅ PASS | 64.5s |  |
| TC-KYC-014 | [BUG-022] phone numbers with too many digits are rejected (FR-03) | P3 | ❌ FAIL (BUG-022) | 2.2s | Error: +234 + 11 digits |
| TC-KYC-015 | onboarding progress shows completed steps and the next step, and never loses a completed step (FR-02) | P2 | ✅ PASS | 24.1s |  |
| TC-NOTIF-001 | one credit sends exactly one "salary received" and one "split complete" notification, in-app and by email | P2 | ✅ PASS | 0.5s |  |
| TC-NOTIF-002 | emails do not expose codes in subject lines, the BVN, or full account numbers | P2 | ✅ PASS | 0.4s |  |
| TC-NOTIF-003 | [BUG-023] a successful beneficiary transfer sends a receipt email (FR-24) | P2 | ❌ FAIL (BUG-023) | 61.4s | Error: FR-24 "Receipt for each successful disbursement" for PAY-20261206-CS5EGJ. Inbox: ["Salary split complete","Money received","Your sala |
| TC-NOTIF-004 | switching off an email topic stops that email, but not the money movement or the in-app notice | P2 | ✅ PASS | 42.6s |  |
| TC-RULE-001 | percentage 10 (valid) is accepted | P2 | ✅ PASS | 4.3s |  |
| TC-RULE-002 | percentage 0 is rejected | P2 | ✅ PASS | 1.9s |  |
| TC-RULE-003 | percentage -10 is rejected | P2 | ✅ PASS | 1.9s |  |
| TC-RULE-004 | percentage 0.01 (lower boundary) is accepted | P2 | ✅ PASS | 2.6s |  |
| TC-RULE-005 | percentage 100 (upper boundary) is accepted | P2 | ✅ PASS | 2.6s |  |
| TC-RULE-006 | percentage 100.01 (just above) is rejected | P2 | ✅ PASS | 1.9s |  |
| TC-RULE-007 | percentage 150 is rejected | P2 | ✅ PASS | 1.9s |  |
| TC-RULE-008 | percentage 12.5 (2 decimals ok) is accepted | P2 | ✅ PASS | 2.6s |  |
| TC-RULE-009 | percentage 12.345 (3 decimals) is rejected | P2 | ✅ PASS | 1.8s |  |
| TC-RULE-010 | percentage as string "10" is rejected | P2 | ✅ PASS | 1.9s |  |
| TC-RULE-011 | fixed 0 is rejected | P2 | ✅ PASS | 1.8s |  |
| TC-RULE-012 | fixed -5000 is rejected | P2 | ✅ PASS | 1.8s |  |
| TC-RULE-013 | fixed 0.5 kobo (fractional minor unit) is rejected | P2 | ✅ PASS | 2.0s |  |
| TC-RULE-014 | fixed 99 kobo (below ₦1.00) is rejected | P2 | ✅ PASS | 2.0s |  |
| TC-RULE-015 | fixed 100 kobo (₦1.00 boundary) is accepted | P2 | ✅ PASS | 2.8s |  |
| TC-RULE-016 | fixed above Number.MAX_SAFE_INTEGER is rejected | P2 | ✅ PASS | 1.9s |  |
| TC-RULE-017 | fixed null is rejected | P2 | ✅ PASS | 1.9s |  |
| TC-RULE-018 | priority 0 is rejected | P2 | ✅ PASS | 1.9s |  |
| TC-RULE-019 | priority 1 (boundary) is accepted | P2 | ✅ PASS | 2.6s |  |
| TC-RULE-020 | priority 10 (PRD upper boundary) is accepted | P2 | ✅ PASS | 2.5s |  |
| TC-RULE-021 | [BUG-018] priority 11 (PRD allows 1 to 10) is rejected | P3 | ❌ FAIL (BUG-018) | 1.8s | Error: priority 11 (PRD allows 1 to 10) expected HTTP 400/422 but got 201: {"rule":{"id":"ed0bbed3-bc5d-457b-bdc8-a574a4a98e45","name":"vali |
| TC-RULE-022 | priority 1.5 is rejected | P2 | ✅ PASS | 1.8s |  |
| TC-RULE-023 | unknown method "split" is rejected | P2 | ✅ PASS | 1.8s |  |
| TC-RULE-024 | empty name is rejected | P2 | ✅ PASS | 1.9s |  |
| TC-RULE-025 | name 80 chars (boundary) is accepted | P2 | ✅ PASS | 4.3s |  |
| TC-RULE-026 | name 81 chars is rejected | P2 | ✅ PASS | 1.9s |  |
| TC-RULE-027 | status "deleted" is rejected | P2 | ✅ PASS | 1.9s |  |
| TC-RULE-028 | unknown property isAdmin (mass assignment) is rejected | P2 | ✅ PASS | 1.9s |  |
| TC-RULE-029 | destinationType wallet without walletId is rejected | P2 | ✅ PASS | 1.8s |  |
| TC-RULE-030 | one rule per destination: a second rule for the same wallet is refused | P1 | ✅ PASS | 3.1s |  |
| TC-RULE-031 | over-allocation is refused on create, on edit and on resume | P1 | ✅ PASS | 13.7s |  |
| TC-RULE-032 | [BUG-009] a too-large fixed amount gets an accurate error message | P3 | ❌ FAIL (BUG-009) | 1.9s | Error: rejecting a huge amount with "must be at least ₦1.00" misleads the user |
| TC-RULE-033 | income {"paydayDay":0} is rejected | P2 | ✅ PASS | 0.3s |  |
| TC-RULE-034 | income {"paydayDay":1} is accepted | P2 | ✅ PASS | 0.6s |  |
| TC-RULE-035 | income {"paydayDay":31} is accepted | P2 | ✅ PASS | 0.6s |  |
| TC-RULE-036 | income {"paydayDay":32} is rejected | P2 | ✅ PASS | 0.3s |  |
| TC-RULE-037 | income {"monthlyAmount":0} is rejected | P2 | ✅ PASS | 0.3s |  |
| TC-RULE-038 | income {"monthlyAmount":-100} is rejected | P2 | ✅ PASS | 0.3s |  |
| TC-RULE-039 | income {"monthlyAmount":1000.5} is rejected | P2 | ✅ PASS | 0.3s |  |
| TC-RULE-040 | income {"employerName":"xxxxxxxxxxxxxxxxxxxxxxx is rejected | P2 | ✅ PASS | 0.3s |  |
| TC-RULE-041 | income {"employerName":""} is rejected | P2 | ✅ PASS | 0.3s |  |
| TC-RULE-042 | payday 31 resolves to a real calendar date (last day of short months) | P2 | ✅ PASS | 0.6s |  |
| TC-RULE-043 | income {"paydayDay":15.5} is rejected | P2 | ✅ PASS | 0.3s |  |
| TC-RULE-044 | next expected payday is the next occurrence of the chosen day, and the dashboard shows it (FR-08) | P2 | ✅ PASS | 3.4s |  |
| TC-TXN-001 | history contains every movement once, with unique references and correct directions | P1 | ✅ PASS | 0.8s |  |
| TC-TXN-002 | balances reconcile with the transaction history (nothing created or lost) | P1 | ✅ PASS | 1.5s |  |
| TC-TXN-003 | dashboard figures agree with the salary account and wallets | P1 | ✅ PASS | 1.4s |  |
| TC-TXN-004 | transaction detail shows reference, split rule link and provider reference | P2 | ✅ PASS | 0.7s |  |
| TC-TXN-005 | CSV statement has one row per transaction and its totals reconcile | P1 | ✅ PASS | 0.7s |  |
| TC-TXN-006 | CSV statement neutralises spreadsheet formulas in user text (CSV injection) | P2 | ✅ PASS | 60.5s |  |
| TC-TXN-007 | split history is immutable: editing a rule later does not rewrite past runs | P1 | ✅ PASS | 1.7s |  |
| TC-TXN-008 | pagination limits are enforced | P3 | ✅ PASS | 1.6s |  |
| TC-UI-001 | login lands on the dashboard and shows the same balance as the API | P1 | ✅ PASS | 10.8s |  |
| TC-UI-002 | a rule name containing HTML is shown as text and never executed (stored XSS) | P1 | ✅ PASS | 5.7s |  |
| TC-UI-003 | [BUG-014] Run Now shows a review of rules and expected allocations before confirming (FR-18) | P2 | ❌ FAIL (BUG-014) | 20.4s | Error: review must list each active rule |
| TC-UI-004 | [BUG-015] statements can be downloaded as CSV and PDF (PRD §6.1, Definition of Done) | P2 | ❌ FAIL (BUG-015) | 20.4s | Error: Definition of Done: "Users can download CSV and PDF statements" |
| TC-UI-005 | wrong password shows an error and stays on the login form | P1 | ✅ PASS | 7.7s |  |
| TC-UI-006 | an unverified user is told to complete verification | P2 | ✅ PASS | 5.6s |  |
| TC-UI-007 | [BUG-010] the web app sends standard security headers | P2 | ❌ FAIL (BUG-010) | 0.5s | Error: security headers sent: {"vary":"rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch, Accept-Encoding","li |
| TC-UI-008 | [BUG-020] history can be filtered by status and date range, and a statement period chosen (FR-22/23) | P2 | ❌ FAIL (BUG-020) | 21.3s | Error: FR-22: "Users can filter by transaction type, status, Wallet or Beneficiary, and date range" |
| TC-UI-009 | [BUG-021] transaction detail shows the related split rule and provider reference (FR-23) | P2 | ❌ FAIL (BUG-021) | 22.5s | Error: FR-23: "related split rule or execution where applicable" |
| TC-UI-010 | admin can sign in and sees the overview statistics | P1 | ✅ PASS | 8.7s |  |
| TC-UI-011 | [BUG-004] "Forgot password" opens a reset flow (FR-29) | P2 | ❌ FAIL (BUG-004) | 7.1s | Error: clicking "Forgot password" does nothing (href="#") |
| TC-UI-012 | a successful transfer has a downloadable receipt with reference, amount, status and masked account (FR-23) | P2 | ✅ PASS | 10.1s |  |
| TC-UI-013 | [BUG-024] the receipt states where the money came from (FR-23 "source") | P3 | ❌ FAIL (BUG-024) | 9.3s | Error: FR-23: "The receipt contains the relevant transaction reference, amount, date, source, destination and status" |
| TC-UI-014 | [BUG-025] the first field labels of the wallet and beneficiary forms are fully visible | P3 | ❌ FAIL (BUG-025) | 8.4s | Error: labels painted over by the dialog header |
| TC-UI-015 | the wallet form's rule button saves the wallet and opens rule creation for it (FR-09) | P2 | ✅ PASS | 8.2s |  |
| TC-UI-016 | [BUG-026] the button that saves a wallet and opens rule creation says it saves the wallet (FR-09) | P3 | ❌ FAIL (BUG-026) | 5.7s | Error: FR-09 names this action "Save Wallet and Create Split Rule"; the label should say the wallet is saved |
| TC-WAL-001 | a new wallet starts at zero, is listed, and stores its optional target | P1 | ✅ PASS | 2.5s |  |
| TC-WAL-002 | wallet field validation | P2 | ✅ PASS | 2.6s |  |
| TC-WAL-003 | target progress is balance / target | P2 | ✅ PASS | 0.5s |  |
| TC-WAL-004 | move-back rejects zero, negative, fractional and over-balance amounts | P1 | ✅ PASS | 2.6s |  |
| TC-WAL-005 | a valid move-back updates both balances and is recorded as an internal movement | P1 | ✅ PASS | 3.8s |  |
| TC-WAL-006 | a wallet with a non-zero balance cannot be deleted | P1 | ✅ PASS | 1.2s |  |
