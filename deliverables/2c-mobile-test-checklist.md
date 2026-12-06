# PaySplit · Deliverable 2c: Mobile Test Checklist (Android)

*Part of the [PaySplit QA deliverables](../README.md#deliverables).*

**Why manual:** the mobile app uses the **same backend API** as the web app, and every business rule (allocation, KYC gating, authorization, idempotency) is enforced and tested at the API layer by the automated suite. On mobile, the remaining risks are **client-side**: token storage, error and offline handling, layout, and whether the app shows the right numbers. A 30-minute manual pass on a real device covers those well. Automating it (Appium or Maestro) isn't worth it inside a 3-day timebox with no emulator in the toolchain.

**Setup**
1. Install the APK from the provided Google Drive folder (allow "install unknown apps" for your browser).
2. Use a **fresh test account**. Easiest is to create one with `npx tsx scripts/call.ts new mobile verified` and log in with the printed email and the default test password from `.env.example`, or sign up in the app using a mail.tm inbox.
3. Record: device model, Android version, app version, date. Take screenshots of anything wrong.

**Run 1:** 6 December 2026, physical Android phone, PaySplit DEV build from the APK link in the brief, tester's own verified test account. Partly executed: the app shows no account data (BUG-028), which blocks the checks that need existing balances, rules or transactions (MOB-12, MOB-20).

| ID | Check | Expected | Pass/Fail | Notes |
|---|---|---|:-:|---|
| MOB-01 | Launch the app cold | Splash, then login/landing, with no crash | ✅ | Installs, opens and logs in |
| MOB-02 | Sign up with first name, last name, email | Code screen appears; resend is disabled for about 60s | | |
| MOB-03 | Enter a wrong code, then the right code | Wrong → clear error; right → password screen | | |
| MOB-04 | Weak password (e.g. `password`) | Rules shown and enforced; mismatch rejected | | |
| MOB-05 | Log in with the wrong password | Generic "Invalid email or password" | | |
| MOB-06 | **Unverified**: open Split Rules → try to activate / Run Now | Blocked with a clear "Complete KYC" explanation | | |
| MOB-07 | Complete KYC (NG, BVN `22222222222`, selfie) | Camera permission requested; status → Approved; salary account shown | | |
| MOB-08 | Salary account details → copy / share | Account number, bank and **full name** correct (see BUG-006) | ❌ | No account number at all: "No account number yet" (BUG-028) |
| MOB-09 | Create wallet (with target) and beneficiary (Access Bank, 0123456789) | Name lookup shown before saving; account number masked in lists | | |
| MOB-10 | Create a rule with an invalid value (0%, 150%, ₦0) | Inline validation; nothing saved | | |
| MOB-11 | Dashboard numbers vs web app for the same account | Balance, wallets total and next split date identical | ❌ | Web: verified, ₦4,677,500, 2 wallets, 13 transactions. App, same account: ₦0, "No account number yet", "Complete Onboarding", greeting built from the email. **BUG-028** |
| MOB-12 | **Run Now** after a split already happened | Watch for BUG-001: duplicate payouts. The review screen should list the rules and amounts | Blocked | Needs account data on screen: blocked by BUG-028 |
| MOB-13 | Transactions list → open one → receipt | Details and receipt open; statuses and amounts correct | ❌ | "No Transaction Yet" although the account has 13 transactions (BUG-028) |
| MOB-14 | Airplane mode, then pull to refresh / submit a form | Friendly offline error; no crash; no duplicate submission after reconnect | | |
| MOB-15 | Background the app for 5 min → resume | Session handled (still logged in or a clean re-login), with no blank screen | | |
| MOB-16 | Log out → press Android Back | Protected screens not reachable after logout | | |
| MOB-17 | Rotate the device / large system font | Layout readable; nothing cut off; amounts not truncated | | |
| MOB-18 | TalkBack on the login and dashboard screens | Buttons and fields announced with meaningful names | | |
| MOB-19 | Android app switcher (recent apps) on a balance screen | Ideally sensitive screens are obscured (FLAG_SECURE). Note the behaviour | | |
| MOB-20 | Rule name `<b>bold</b>` created via the API → view in the app | Shown as literal text | Blocked | Needs account data on screen: blocked by BUG-028 |

**Exit:** any failure in MOB-06, MOB-08, MOB-11, MOB-12 or MOB-16 is at least High severity, because it touches money or security.
