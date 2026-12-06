# PaySplit · Deliverable 2: Test Cases

*Part of the [PaySplit QA deliverables](../README.md#deliverables).*

| | |
|---|---|
| **Scope** | API (business rules, security, money), web and admin UI smoke, manual exploratory checks, mobile checklist |
| **Automated cases** | 135 (119 API, 16 browser), plus one data-setup step for the browser tests. Source of truth: the test titles in `tests/` |
| **Manual cases** | 11 exploratory checks (§5) + 20 mobile checks ([2c-mobile-test-checklist.md](2c-mobile-test-checklist.md)) |
| **Latest results** | [2b-automated-test-results.md](2b-automated-test-results.md) (generated from the run, never typed by hand) |
| **Bugs** | [4a-bug-reports.md](4a-bug-reports.md) |

## 1. How to read this document

- **ID scheme:** `TC-<AREA>-<NNN>`. Areas: `ENG` split engine, `IDEM` idempotency and concurrency, `KYC` verification gating, `AUTHZ` authorization, `AUTH` authentication, `RULE` rule and income validation, `TXN` ledger and statements, `WAL`/`BEN` wallets and beneficiaries, `NOTIF` notifications and email, `ADM` admin, `UI` browser. `M-` = manual, `MOB-` = mobile.
- **Same ID everywhere.** The ID in this document is the ID in the test title, the HTML report and the bug report. Search the repository for `TC-ENG-001` to find its code.
- **Priority:** P1 = must pass to release (money and security), P2 = important, P3 = minor. In code it is the `@p1`/`@p2`/`@p3` tag, so `npm run test:p1` runs the release-critical set only.
- **`[BUG-NNN]` and `@known-bug`:** the case checks the **correct** behaviour from the PRD and currently fails because of that bug. When the bug is fixed the test turns green with no change, and it then guards against the bug coming back.
- **Oracle** = how we know the right answer: PRD requirement (FR-nn), arithmetic invariant, or OpenAPI contract (in that order of authority).
- **Every automated case creates its own users and money**, so cases are independent and can run in any order.

## 2. Coverage and traceability

### 2.1 By area

| Area | Risk (strategy §4) | P1 | P2 | P3 | Automated | Spec file |
|---|---|:-:|:-:|:-:|:-:|---|
| Split engine | R2 | 7 | 1 | 2 | 10 | `split-engine.spec.ts` |
| Idempotency and concurrency | R1 | 4 | 1 | 0 | 5 | `idempotency.spec.ts` |
| KYC gating and onboarding | R4 | 5 | 9 | 1 | 15 | `kyc-gating.spec.ts` |
| Authorization | R3 | 6 | 1 | 0 | 7 | `authorization.spec.ts` |
| Authentication | R7 | 6 | 1 | 1 | 8 | `auth.spec.ts`, `rate-limit.spec.ts` |
| Rule and income validation | R5 | 2 | 40 | 2 | 44 | `split-rules-validation.spec.ts` |
| Ledger and statements | R6 | 5 | 2 | 1 | 8 | `ledger.spec.ts` |
| Wallets and beneficiaries | R7 (supporting flows) | 7 | 3 | 0 | 10 | `wallets-beneficiaries.spec.ts` |
| Notifications and email | R10, R8 | 0 | 4 | 0 | 4 | `notifications.spec.ts` |
| Admin | R9 | 6 | 2 | 0 | 8 | `admin.spec.ts` |
| Web and admin UI | R10 | 4 | 9 | 3 | 16 | `tests/ui/*.spec.ts` |
| **Total** | | **52** | **73** | **10** | **135** | |

### 2.2 Requirement traceability (PRD → test cases)

Every functional requirement in PRD v1.2 (FR-01 to FR-33) has a row, including the ones not tested and why. A requirement missing from this table would be a gap nobody decided on.

| Requirement | What it demands (short) | Test cases | Result |
|---|---|---|---|
| FR-01 | Registration, email code, password policy | TC-AUTH-001, -002 | Pass |
| FR-02 | Dashboard after email verification; resume onboarding without repeating steps | TC-AUTH-001, TC-KYC-015, TC-UI-006 | Pass |
| FR-03 | Country and phone number, validated for the country | TC-KYC-013, -014 | ❌ BUG-022 (too-long numbers accepted) |
| FR-04 / FR-05 | KYC steps and status | TC-KYC-004 to -010 | Pass |
| FR-06 | Verification gating (config allowed, money blocked) | TC-KYC-001, -002, -003, -004, -012 | Money blocked ✅; config over-blocked ❌ BUG-005, BUG-017 |
| FR-07 | Salary account issued in the user's name | TC-KYC-009, -011 | ❌ BUG-006 |
| FR-08 | Expected salary date: day 1 to 31, last day of short months, shown on the dashboard | TC-RULE-033 to -036, -042, -043, -044 | Pass. "Never splits just because the date arrives" can't be tested from outside (no clock control), see strategy §2.2 |
| FR-09 / FR-10 | Wallets, targets, deletion rules; "save and create rule" | TC-WAL-001 to -006, TC-UI-014, -015, -016 | API pass; "save and create rule" works (TC-UI-015) but its label is unclear ❌ BUG-026; form labels cut off ❌ BUG-025 |
| FR-11 | Move money from a wallet back | TC-WAL-004, -005, TC-IDEM-004 | Pass |
| FR-12 | Beneficiaries, lookup, masking, history kept | TC-BEN-001 to -004, TC-UI-014 | Lookup, masking and history pass; "Bank Name" label cut off ❌ BUG-025. The PRD's separate "Beneficiary name" field doesn't exist: raised as a question (O-10), not a defect |
| FR-13 | Beneficiary detail: masked account, linked rule, transfer history | TC-BEN-002, -004, TC-AUTHZ-001 | Pass (API). The web detail page was checked by hand only |
| FR-14 / FR-15 / FR-16 | Rule values, priority, over-allocation | TC-RULE-001 to -032, TC-ENG-002, -003 | ❌ BUG-009, BUG-018 (minor) |
| FR-17 | Manage rules: pause, resume, edit, delete; history kept | TC-ENG-006, TC-RULE-031, TC-TXN-007, TC-BEN-004, TC-KYC-003 | Pass, except drafts before KYC ❌ BUG-005 |
| FR-18 | Automatic and manual execution, no duplicates, review before Run Now | TC-ENG-001, TC-IDEM-001, -002, -003, -005, TC-UI-003 | ❌ **BUG-001**, **BUG-002**, BUG-014 |
| FR-19 | Insufficient funds: skip, continue, statuses | TC-ENG-004, -005, -007, -008, -009, -010 | ❌ BUG-007, BUG-008 (minor) |
| FR-20 / FR-21 | Split history, dashboard and balances | TC-TXN-003, -007, TC-UI-001 | Pass |
| FR-22 / FR-23 | History, filters, details, receipts, statements | TC-TXN-001, -004, -005, -006, TC-UI-004, -008, -009, -012, -013 | API ✅ (incl. CSV formula escaping); receipt download ✅; web UI ❌ BUG-015, BUG-020, BUG-021, BUG-024 |
| FR-24 | Notifications and transactional email: listed emails, no duplicates, privacy, preferences | TC-NOTIF-001 to -004 | Mostly pass; ❌ BUG-023 (no receipt email). Failed-transfer alerts can't be triggered (payments are simulated) and the monthly summary needs a month to pass |
| FR-25 | Profile and settings; sensitive changes protected | TC-KYC-010, -013, TC-AUTH-005, TC-AUTHZ-006 | Pass |
| FR-26 | Access control, masking, protection | TC-AUTHZ-001 to -007, TC-UI-002, -007, TC-NOTIF-002 | ❌ BUG-010, BUG-016, BUG-011 |
| FR-27 | Ledger consistency | TC-TXN-002, -007, reconciliation inside every engine test | Pass |
| FR-28 | No duplicate execution or transfer | TC-IDEM-001 to -004 | ❌ **BUG-001**, **BUG-002** |
| FR-29 | Admin auth, reset, separation | TC-ADM-002, -007, TC-AUTHZ-004, TC-UI-010, -011 | ❌ BUG-004 |
| FR-30 / FR-31 | Admin user and salary views | TC-ADM-001, -003, -004, -005, -008 | ❌ BUG-012 |
| FR-32 | Admin pay-in | TC-ADM-006 | ❌ BUG-003 |
| FR-33 | Admin edits own profile and password | TC-AUTHZ-004 (customers can't reach it) | **Not tested on purpose.** Every candidate shares one admin account, so editing its name or phone would change it for everyone. Recommended for an isolated environment |
| Scope §6 | Rate limiting / abuse | TC-AUTH-008 | Pass |

## 3. P1 test cases (release-critical), in detail

Each case lists what must be true before it starts, what it does, and what must come out. "Verified user" means a fresh user who completed email verification, password, KYC (sandbox BVN + synthetic selfie) and has an active salary account. All amounts in naira; the API is called in kobo.

### 3.1 Split engine (R2): `tests/api/split-engine.spec.ts`

| ID | Title | Preconditions / data | Steps | Expected result |
|---|---|---|---|---|
| TC-ENG-001 | Brief example reconciles to the kobo | Verified user; income ₦600,000; wallets Tithe and Savings; beneficiaries Mum and Brother | 1. Rules: P1 10% → Tithe, P2 ₦100,000 → Mum, P3 ₦50,000 → Brother, P4 ₦200,000 → Savings<br>2. Credit ₦600,000 | `autoSplit: true`; run `completed`, nothing skipped<br>Tithe ₦60,000, Savings ₦200,000; ₦150,000 to beneficiaries<br>Run fee total = sum of transaction fees<br>Salary balance = ₦190,000 − fees<br>Ledger reconciles (see invariants below) |
| TC-ENG-002 | Priority order, not creation order | Income ₦30,000; three wallets | 1. Create rules in the order P3, P1, P2 (₦10,000 each)<br>2. Credit only ₦20,000 | P1 and P2 wallets get ₦10,000; P3 gets ₦0 |
| TC-ENG-004 | Percentage base is the original salary | Income ₦10,000 | 1. P1 fixed ₦6,000; P2 30%<br>2. Credit ₦10,000 | P2 wallet = ₦3,000 (30% of ₦10,000, **not** 30% of the ₦4,000 left); salary balance ₦1,000 |
| TC-ENG-005 | Rounding: whole kobo, never above the credit | Income ₦1,000.01 (100,001 kobo) | 1. Three rules of 33.33%<br>2. Credit ₦1,000.01 | Each allocation is an integer, within 1 kobo of 33,330.33 kobo, all three identical; allocations + salary balance = 100,001 kobo exactly |
| TC-ENG-006 | Paused rule and paused beneficiary not executed | Income ₦20,000 | 1. P1 ₦5,000 paused rule; P2 ₦5,000 → beneficiary, then pause the beneficiary; P3 ₦5,000 active<br>2. Credit ₦20,000 | Only P3 executes (₦5,000); no beneficiary payout; salary balance ₦15,000 |
| TC-ENG-007 | Underfunded rule skipped, never part-paid; later rules continue | Income ₦100,000; rules P1 60%, P2 fixed ₦30,000, P3 10% | Credit only ₦50,000 | P1 ₦30,000; P2 ₦0 (needs ₦30,000, only ₦20,000 left); P3 ₦5,000; salary ₦15,000; run `partial`; ledger reconciles |
| TC-ENG-008 | Skipped rule records reason and requested amount | Same run as TC-ENG-007 | Read `skipped[]` | Entry for P2 with `reason: insufficient_funds` and `amount` ₦30,000 |

**Invariants checked after every money test** (`src/ledger.ts`):
- salary balance = credits − wallet allocations − payouts − fees + moved back
- Σ wallet balances = allocations − moved back
- every transaction reference is unique

### 3.2 Duplicate execution and concurrency (R1): `tests/api/idempotency.spec.ts`

| ID | Title | Preconditions / data | Steps | Expected result |
|---|---|---|---|---|
| TC-IDEM-001 [BUG-001] | Run Now after the automatic split must not split again | Income ₦10,000; P1 fixed ₦2,000 → beneficiary; P2 10% → wallet | 1. Credit ₦10,000 (auto split runs)<br>2. `POST /split-runs` (Run Now) | Exactly **one** successful beneficiary payout; wallet stays ₦1,000 |
| TC-IDEM-002 [BUG-002] | Second credit in the same pay cycle must not re-split | Income ₦50,000; P1 fixed ₦10,000 → beneficiary | 1. Credit ₦50,000<br>2. Credit ₦50,000 again (same cycle) | Exactly **one** successful beneficiary payout |
| TC-IDEM-003 | Five concurrent Run Now allocate at most once | Income ₦100,000; one **paused** rule ₦60,000 → wallet | 1. Credit ₦100,000 (nothing runs: rule paused)<br>2. Activate the rule<br>3. Send 5 Run Now requests **in parallel** | Wallet ₦60,000 (not ₦120,000); salary ₦40,000; exactly one `wallet_allocation` |
| TC-IDEM-004 | Five concurrent moves cannot overdraw a wallet | Wallet holding ₦10,000 | Send 5 parallel "move ₦10,000 to salary account" | Exactly one returns 200; wallet ₦0; salary ₦10,000; ledger reconciles |

### 3.3 KYC gating (R4): `tests/api/kyc-gating.spec.ts`

| ID | Title | Preconditions / data | Steps | Expected result |
|---|---|---|---|---|
| TC-KYC-001 | Unverified user can configure but cannot move money | Registered user, KYC not started | 1. Set income; create a wallet<br>2. Try: simulate salary credit, Run Now, move wallet funds | Step 1 succeeds. Every step-2 call returns `403` with `code: KYC_REQUIRED` |
| TC-KYC-002 | Unverified user cannot create an active rule | Registered user | Create an `active` rule | `403`; rule list stays empty |
| TC-KYC-004 | Partial KYC (identity passed, liveness pending) still blocked | Profile + identity passed | Check status; try all money actions | `kycStatus` ≠ approved; all money actions `403`; salary account not active |
| TC-KYC-005 | Liveness cannot be done before identity | Profile only | Upload a selfie | Request refused (≥ 400); status not approved |
| TC-KYC-009 | Approved user: salary account issued, identity number masked | Verified user | Read KYC status, profile and salary account | BVN never appears unmasked in any response; salary account `active` with a 10-digit number |

### 3.4 Authorization (R3): `tests/api/authorization.spec.ts`

Two **verified** users: an owner (with wallet, beneficiary, rule, a salary credit and a split run) and an attacker. The attacker is verified on purpose, so a KYC check can't hide a missing ownership check.

| ID | Title | Steps | Expected result |
|---|---|---|---|
| TC-AUTHZ-001 | Cannot READ another user's resources | Attacker GETs the owner's wallet, wallet transactions, beneficiary, beneficiary transactions, rule, transaction and split run by ID | Each `403` or `404`; no response contains the owner's data |
| TC-AUTHZ-002 | Cannot CHANGE, DELETE or MOVE another user's resources | Attacker PATCHes, DELETEs and moves money on the owner's wallet, beneficiary and rule | Each `403`/`404`; owner's wallet name, balance (₦2,000), rule and beneficiary unchanged |
| TC-AUTHZ-003 | Cannot point a rule at another user's destination | Attacker creates rules with the owner's `walletId` / `beneficiaryId` in the body | `403`/`404`/`422` |
| TC-AUTHZ-004 | Customer token refused on admin endpoints | Attacker calls every `/admin/*` GET and `PATCH /admin/me` | `401`/`403` |
| TC-AUTHZ-005 | Anonymous requests refused | No token on `/auth/me`, `/wallets`, `/transactions`, `/salary-account`, `POST /split-runs`, simulate-credit, `/admin/overview` | `401` |
| TC-AUTHZ-006 | Mass assignment refused | `PATCH /users/me` with `kycStatus: approved, role: admin, …` | `400`; user still not approved and role `user` |

### 3.5 Authentication (R7): `tests/api/auth.spec.ts`, `tests/api/rate-limit.spec.ts`

| ID | Title | Steps | Expected result |
|---|---|---|---|
| TC-AUTH-001 | Registered user can log in | Log in; call `/auth/me` | `200`, Bearer token; `/auth/me` shows the same user, `emailVerified: true`, next step `kyc`; no password hash in the response |
| TC-AUTH-002 | Email codes and password policy | 1. Sign up; wrong code<br>2. Right code; replay it<br>3. Use the setup token on `/wallets`<br>4. Try 6 invalid passwords (7 chars, no upper, no lower, no digit, no special, mismatch)<br>5. Valid password | 1 → `401`; 2 → `200` then `401`; 3 → `401` (setup token is not an access token); 4 → each `400`; 5 → `200` |
| TC-AUTH-003 | Logout invalidates the token immediately | `/auth/me` → logout → `/auth/me` with the same token | `200`, `200`, then `401` |
| TC-AUTH-004 | Tampered tokens rejected | Call `/auth/me` with: changed payload + old signature; `alg=none`; garbage; changed `exp` | Each `401` |
| TC-AUTH-005 | Password change | Wrong current password; weak new password; valid change; log in with old and new | `4xx`, `400`, `200`; old password `401`, new password `200` |
| TC-AUTH-008 | Brute force is rate-limited | 15 wrong logins in a row | `429` within the first 12 attempts |

### 3.6 Validation, ledger, wallets, beneficiaries

| ID | Title | Steps | Expected result |
|---|---|---|---|
| TC-RULE-030 | One rule per destination | Create a second rule for the same wallet | Refused |
| TC-RULE-031 | Over-allocation refused on create, edit and resume | Push active rules above 100% by creating, editing (`PATCH` value) and resuming a paused rule; add a fixed rule on top of 100% | Each `422 ALLOCATION_EXCEEDS_SALARY`; summary never over 100% |
| TC-TXN-001 | History has every movement once | After credit → split → move back: list transactions | One each of `salary_credit`, `wallet_allocation`, `beneficiary_payout`, `wallet_withdrawal`; unique references; integer amounts; sign matches direction; `direction=in` filter works |
| TC-TXN-002 | Balances reconcile with history | Run the reconciliation | Both invariants hold |
| TC-TXN-003 | Dashboard agrees with accounts | Compare `/dashboard/summary` with `/salary-account` and `/wallets` | Same salary balance; wallet total = sum of wallets |
| TC-TXN-005 | CSV statement reconciles | Export CSV; compare with API | One row per transaction; net amount and fee totals equal the API; every reference present |
| TC-TXN-007 | Split history is immutable | Edit a rule after its run | The past run's amounts and totals are unchanged |
| TC-WAL-001 | New wallet | Create with and without a target | Balance 0, listed, target stored; no target → progress `null` |
| TC-WAL-004 | Move-back validation | Move 0, −₦1, 0.5 kobo, balance + 1 kobo | Each `400`/`422`; balances unchanged |
| TC-WAL-005 | Valid move-back | Move ₦2,500 from a ₦10,000 wallet | `200`, type `wallet_withdrawal`, fee 0; wallet ₦7,500, salary ₦2,500; wallet stats updated; ledger reconciles |
| TC-WAL-006 | Non-zero wallet can't be deleted | Delete a wallet holding money | `400`/`409`/`422`; wallet still exists |
| TC-BEN-001 | Account lookup validation | Resolve unknown bank, short number, letters, non-existent account, valid account | Errors for invalid input; valid account returns a name to confirm |
| TC-BEN-002 | Masking and duplicates | List beneficiaries; add the same account again | Number shown as `*****NNNN`; duplicate → `409` |
| TC-BEN-004 | Delete keeps history | Pay a beneficiary via a rule; delete the beneficiary | Its rule is removed; the past payout is still listed and openable |

### 3.7 Admin and UI

| ID | Title | Steps | Expected result |
|---|---|---|---|
| TC-ADM-001 | Overview statistics consistent | Read `/admin/overview` | total = verified + unverified; rate matches; salary paid is integer kobo |
| TC-ADM-002 | Admin login refuses customers | Customer credentials and a wrong admin password on admin login | Both `401` with the same generic message |
| TC-ADM-003 | Admin sees user config, masked | Read a user's wallets, beneficiaries, verification, rules | Data present; full account number and BVN never appear |
| TC-ADM-004 | Salary credit visible to admin | Filter salary payments by user | The credit appears with amount and provider reference; filter returns only that user |
| TC-ADM-005 | Pay-in eligibility | Find a verified and an unverified user | `payIn.eligible` true vs false with reason `KYC_NOT_APPROVED` |
| TC-ADM-006 [BUG-003] | Admin can initiate a pay-in | Look for an admin POST pay-in operation in the contract | Exists (currently missing) |
| TC-UI-001 | Dashboard shows the API balance | Log in through the form | Lands on `/dashboard`; balance text equals the API balance |
| TC-UI-002 | Stored XSS | Rule named `<img src=x onerror=…>`; open Split Rules | Name shown literally; script never runs |
| TC-UI-005 | Wrong password | Log in with a wrong password | Error shown; still on the login form |
| TC-UI-010 | Admin sign-in | Log in to the admin app | Overview cards: Total Users, Verified Users, Total Salary Paid |

## 4. P2 and P3 test cases

| ID | Title | Technique | Expected |
|---|---|---|---|
| TC-ENG-003 | Equal priority: earlier-created rule first | Decision table | First-created rule funded; run `partial` |
| TC-ENG-009 [BUG-008] | Skipped rule records the available amount | Requirement check | `available` = ₦20,000 |
| TC-ENG-010 [BUG-007] | Run with nothing to execute is not "failed" | Error guessing | Status ≠ `failed` |
| TC-IDEM-005 | Run Now on an empty account | Boundary (zero funds) | No 5xx; no transactions; balance 0 |
| TC-KYC-003 [BUG-005] | Draft (paused) rule before KYC | State transition | `201` |
| TC-KYC-006 | Malformed BVN/NIN rejected without using an attempt | Equivalence partitioning | 10/12 digits, letters, empty NIN, wrong method → `400`/`422`; `attemptsRemaining` still 3 |
| TC-KYC-007 | Identity attempt limit | Boundary (3 attempts) | 3 × `422` not found; 4th attempt with a valid BVN refused; identity not passed |
| TC-KYC-008 | Liveness upload validation | Error guessing | Non-image bytes and a >2 MB file rejected |
| TC-KYC-010 | Legal name locked after KYC | State transition | `PATCH /users/me` firstName refused; name unchanged |
| TC-KYC-011 [BUG-006] | Salary account name = full KYC name | Requirement check | Every issued account named "First Last" |
| TC-KYC-012 [BUG-017] | Beneficiary can be added before KYC | State transition | `201` |
| TC-KYC-013 | Malformed Nigerian phone numbers rejected | BVA + EP | Valid `+234…` and `0…` forms accepted; too short, letters, a UK number, empty and an unsupported country → `400`/`422`; same rule on `PATCH /users/me` |
| TC-KYC-014 [BUG-022] | Phone numbers one or more digits too long rejected | BVA | `+234` + 11 digits, local 0 + 11 digits, `+234` + 12 digits → `4xx` |
| TC-KYC-015 | Onboarding progress and next step | State transition | Registered → profile → KYC → setup: completed steps stay completed, percent rises to 100, next step ends at `dashboard` |
| TC-AUTHZ-007 [BUG-016] | Admin token refused on customer endpoints | Error guessing | `401`/`403` on `/wallets`, `/salary-account`, `/transactions` |
| TC-AUTH-006 | No enumeration on login / forgot password | Error guessing | Known and unknown emails get identical status and message |
| TC-AUTH-007 [BUG-011] | No enumeration on signup | Error guessing | Existing email not answered with `409` |
| TC-RULE-001 to -029 | Rule field boundaries (data table) | BVA + EP | Percentage (0.01 to 100, 2 decimals, number type); fixed (whole kobo ≥ ₦1.00, ≤ safe integer, not null); priority (integer, **1 to 10** per FR-15; TC-RULE-021 [BUG-018]: 11 refused); method; name 1 to 80; status; unknown property; missing destination |
| TC-RULE-032 [BUG-009] | Accurate message for a too-large amount | Error guessing | Message doesn't say "at least ₦1.00" |
| TC-RULE-033 to -041 | Income boundaries (data table) | BVA | Payday 1 to 31; amount positive whole kobo; employer name 1 to 120 |
| TC-RULE-042 | Payday 31 resolves to a real date | BVA (calendar) | Next split date is the last day of short months |
| TC-RULE-043 | Fractional payday refused | EP | `paydayDay: 15.5` → `400` |
| TC-RULE-044 | Next payday is the next occurrence, shown on the dashboard | Calculation (oracle computed in the test) | Days 1, today and 31 each give the expected date; `/dashboard/summary` shows the same date |
| TC-TXN-004 | Detail has reference, rule link, provider reference (API) | Requirement check | All three present |
| TC-TXN-006 | CSV neutralises formulas (suspected BUG-013, withdrawn: the export escapes them) | Attack pattern | No cell starts with `= + - @` tab or CR |
| TC-TXN-008 | Pagination limits | BVA | `limit` 0, −1, 101 → `400`; 100 → `200` |
| TC-NOTIF-001 | One credit → one "salary received" and one "split complete", in-app and by email | Requirement check (no duplicates) | Exactly one of each; in-app notices point at the right credit and run |
| TC-NOTIF-002 | Emails don't expose secrets | Attack pattern (data leakage) | No 6-digit code in any subject; no BVN or full account number in any email |
| TC-NOTIF-003 [BUG-023] | Receipt email for a successful transfer | Requirement check | An email carrying the transfer reference arrives |
| TC-NOTIF-004 | Email opt-out respected; money still moves | Decision table | No "salary received" email; in-app notice still there; payout `success` |
| TC-WAL-002 | Wallet field validation | EP | Empty or 61-char name, unknown colour, ≤0 or fractional target, bad category → `4xx` |
| TC-WAL-003 | Target progress | Calculation | ₦10,000 of ₦20,000 = 50% |
| TC-BEN-003 | Beneficiary field validation | EP | 101-char narration, 9-digit account, bad category → `4xx` |
| TC-ADM-007 [BUG-004] | Admin reset-password exists | Contract check | Admin forgot/reset operation present |
| TC-ADM-008 [BUG-012] | Admin sees split execution history | Contract check | Admin split-runs operation present |
| TC-UI-003 [BUG-014] | Run Now review before confirming | UI check | Dialog lists rules and amounts |
| TC-UI-004 [BUG-015] | Statements downloadable as CSV and PDF | UI check | CSV and PDF buttons (PRD §6.1, Definition of Done) |
| TC-UI-006 | Unverified user told to verify | UI state | Verification prompt shown |
| TC-UI-007 [BUG-010] | Security headers | Config check | CSP, HSTS, nosniff, Referrer-Policy present |
| TC-UI-008 [BUG-020] | History filters by status and date | UI check | Status and date-range filters exist |
| TC-UI-009 [BUG-021] | Transaction detail shows rule and provider reference | UI check | Split rule name and provider reference visible in the detail panel |
| TC-UI-011 [BUG-004] | Admin "Forgot password" opens a reset flow | UI check | Navigates or opens a reset form |
| TC-UI-012 | Transfer receipt downloads with the key fields | UI check | Export gives a receipt with reference, amount, status, date, destination and masked account; never the full number |
| TC-UI-013 [BUG-024] | Receipt states the source of the money | UI check | A "From"/"Source" line is present |
| TC-UI-014 [BUG-025] | First field labels of the wallet and beneficiary forms visible | UI layout check | No label is painted over by another element ("Wallet Name", "Select Category", "Bank Name" currently are) |
| TC-UI-015 | "Create Rule" in the wallet form saves the wallet and opens rule creation for it | UI flow (FR-09) | Wallet saved; Create Split Rule opens with the new wallet selected |
| TC-UI-016 [BUG-026] | That button says it saves the wallet | UI check (wording) | Label mentions saving, as FR-09's "Save Wallet and Create Split Rule" |

## 5. Manual and exploratory cases

Executed by hand during the session-based exploratory charters (strategy §5.4). These cover what automation can't judge well (wording, layout, evidence capture) or what was too costly to automate in the timebox.

| ID | Check | Result | Notes / evidence |
|---|---|---|---|
| M-01 | Web: press Run Now twice after the automatic split (brief example) | ❌ Fail | BUG-001. [Screenshot](evidence/BUG-001-web-split-rules-allocated-twice.jpg) |
| M-02 | Web: content of the Run Now confirmation dialog | ❌ Fail | BUG-014. [Screenshot](evidence/BUG-001-run-now-dialog-splits-whole-balance.jpg) |
| M-03 | Admin: user detail tabs show the user's data with masking | ✅ Pass (masking) / ❌ no run history | BUG-012. [Screenshot](evidence/BUG-001-admin-split-tab-double-allocation.jpg) |
| M-04 | Admin: "Forgot password" link | ❌ Fail | BUG-004 |
| M-05 | Web: Transactions page filters, statement period and formats | ❌ Fail | BUG-020, BUG-015 |
| M-06 | Web: transaction detail fields vs FR-23 | ❌ Fail | BUG-021 |
| M-07 | Web: Split Rules "Spend Account Remainder" vs real remainder | ⚠️ Observation | O-3 (fees not included) |
| M-08 | Email: verification and reset message content | ✅ Pass | Codes are in the body only. The earlier observation O-1 (code in subject) was re-checked and withdrawn; TC-NOTIF-002 now covers it |
| M-09 | API: CORS response to a foreign origin | ❌ Fail | BUG-019 |
| M-10 | Login form: accessible field labels (a11y spot check) | ✅ Pass | Fields have programmatic labels. An early suspicion of missing labels was checked in the DOM and withdrawn, not reported |
| M-11 | Web: Create Wallet and Add Beneficiary dialogs at 1920, 1366, 1280 and 390 px wide | ❌ Fail | BUG-025 (labels cut off), BUG-026 (button wording), and a requirement question about the beneficiary name field (O-10). Then automated as TC-UI-014 to -016 |

## 6. Mobile

The Android app uses the same API, so its business rules are covered above. Client-side checks are in [2c-mobile-test-checklist.md](2c-mobile-test-checklist.md) (MOB-01 to MOB-20), to be run on a physical device.
