# TARAhut Haazri: handover for Claude

Staff attendance app sold to companies (B2B). Owner: Parveen Sukhija. Legal entity **SUKHIJA TECHNO AID**, brand
**TARAhut AI Builds** (tarahutaibuilds.com). Status on 23 Dec 2026: version 1.0.1 (new design, three languages, all salary
extras, face match, Expo Updates) is in store review: iOS build 19 (App Store Connect) and Android version code 9
(Production track), both built from main `ce6e7bf`. Earlier 1.0 (iOS 15, Android 7) is live. Pilot companies: TARAhutAIBuilds
(own staff) and My Visa Guide (admin Rohit Sethi).

## What is where

| Part | Location | Notes |
| --- | --- | --- |
| Mobile app (Expo SDK 54, RN 0.81) | `App.js`, `src/` (screens, services/api.js, navigation) | iOS + Android, package/bundle `com.tarahut.attendance`. Design kit in `src/ui` (navy/yellow; use it, no ad-hoc colours); English/Punjabi/Hindi in `src/i18n` (each screen's words in `src/i18n/strings/<name>.js`, every key in en, pa, hi). Tabs: Register, Requests (admin) or Leave (staff), Staff (admin), You |
| Backend API (Vercel functions, Node 24) | `backend/api/**`, shared logic in `backend/lib/` | Deployed at https://haazri.tarahutaibuilds.com/api |
| Web dashboard (admins) | `backend/public/dashboard/` (plain JS) | https://haazri.tarahutaibuilds.com/dashboard |
| Public pages | `backend/public/` (privacy, support, delete-account, get) | Required by the stores |
| Database | Supabase project `oilkvoexlvhkjthpvgfr`, migrations `backend/supabase/migrations/001…021` | Apply new migrations in order; 001-020 applied, 021 (feedback batch) before its PR merges |
| Store material | `docs/PLAY_STORE_LISTING.md`, `docs/APP_STORE_*.md`, `store.config.js` (App Store listing as code), `assets/store/` | Screenshots: `screenshots/` (Play 1080x1920), `ios-screenshots-6.3/` (App Store 1206x2622) |
| Instant app updates | Expo Updates, guide in `docs/APP_UPDATES.md` | Only builds made after it was merged have it (store 1.0 builds do NOT) |
| Haazri Test (iOS only) | `eas.json` profile `haazri-test`, `APP_VARIANT` in `app.config.js` | Same code, name "Haazri Test", bundle `com.tarahut.attendance.test`, App Store Connect id `6825753645`, update channel `haazri-test`. For the owner's testing only; real releases use the `production` profile (the original Haazri) |
| Config plugins | `plugins/with-adi-registration.js` (Android developer verification token), `plugins/with-android-abis.js` (ARM only) | |

Hosting and accounts (IDs are not secrets):
- Vercel project `prj_HQyVSlkBNdD1HgZAV4icCMrHhMJB`, team `team_Y9raJp0lmrOOAkJAr81ERivV`. Production deploys from `main`.
- Expo/EAS: account `psukhija`, project `tarahut-attendance` (id `ec478f59-dfe9-4b75-9daf-e8f07f33b6a4`). `appVersionSource: remote`.
- App Store Connect app id `6821225746` (Apple team H569T742YT, an Individual account: seller shows as Parveen Sukhija).
- Google Play: organisation account "TARAhut AI Builds", developer id 6816677378185147616.
- Email: Resend, sender `codes@haazri.tarahutaibuilds.com`; replies and support go to `support@tarahutaibuilds.com` (Microsoft 365).
- WhatsApp: Meta business portfolio "TARAhut AI Builds" (already Meta verified), app "TARAhut Haazri", system user
  `haazri-server`, Authentication template `haazri_code` (English, copy code). Delivery webhook:
  `/api/whatsapp/webhook` (logs only; verify token in Vercel env WHATSAPP_VERIFY_TOKEN).

## How it works (essentials)
- Sign-in: phone number, then a 4-digit code sent on WhatsApp (`backend/lib/whatsapp.js`) and by email
  (`backend/lib/otp.js`); either arriving is enough. Staff must be added by an admin first (app and dashboard still
  require an email; making it optional is planned for 1.0.1). Live since 21 Oct 2026.
- Self sign-up: any business creates its company and first admin at https://haazri.tarahutaibuilds.com/start
  (`backend/api/signup.js`, `lib/companies.js`); support gets a "New sign-up" email. Cited in the Apple 3.2 reply.
  In the app (1.0.2+): sign-in screen → Create your business (`src/screens/CreateBusinessScreen.js`): `/api/signup/codes`
  sends a code by email (otp_codes key `email:<address>`) and one on WhatsApp; `/api/signup` with both codes creates
  the company and signs the owner straight in. Nothing is created until both are right. "Need help signing in?" is
  `SignInHelpScreen.js` (support email).
- Store review accounts: phones in Vercel env `REVIEW_PHONE` (9000000001 staff, 9000000002 admin, both in "Demo
  Company", no location lock) accept the fixed code in Vercel env `REVIEW_CODE` (hidden; owner knows it). Never change
  or delete these while a store review is open.
- Salary extras (Settings in the dashboard): overtime (time beyond the shift, or a normal day for staff without one,
  15+ min a day, paid at 1×/1.5×/2× the hourly rate), paid leave per year (earned monthly, resets in January; casual,
  sick and paid leave use it, requests over the balance are refused), payslips (dashboard Salary → Payslip, signed
  90-day link `/payslip?t=…` to send on WhatsApp; staff see closed months in the app under You → My payslips), daily
  WhatsApp summary to admins (cron `/api/cron/daily-summary` ~11:00 IST, needs Utility template in
  WHATSAPP_SUMMARY_TEMPLATE with 6 body variables: company, date, checked in, late, not in yet, on leave).
- Face match (Settings → Face match, per company): each check-in selfie is compared with the person's saved photo
  (first selfie with a face after it was turned on; admin can reset it in Staff). Default engine is free and runs on
  our server (`backend/lib/face-local.js`: @vladmandic/face-api on TensorFlow WASM, distance < 0.55 = match; models
  and .wasm bundled via `includeFiles` in vercel.json; check a deployment at `/api/face-selftest`). Set Vercel env
  FACE_PROVIDER=rekognition to use Amazon Rekognition CompareFaces in Mumbai instead (`backend/lib/face.js`,
  hand-signed SigV4, 90%+ = match; the AWS account must be on a paid plan, the Free plan denies Rekognition). Check-in and check-out selfies are both
  checked: a mismatch or no face is refused (422, code 'face', "try N of 3", nothing saved); the 3rd failed try in a
  row (within 30 min) goes through flagged and admins get a push. Review accounts are flagged, never refused; a
  Rekognition outage never blocks. Today shows In/Out results with a Compare view. Needs Vercel env REKOGNITION_ACCESS_KEY_ID and
  REKOGNITION_SECRET_ACCESS_KEY (IAM user allowed only rekognition:CompareFaces); Vercel reserves AWS_* names.
- Branches (Settings → Branches, `api/branches`, migration 017): each person can be in one branch; Today and Staff filter by
  branch (dashboard and app); a branch can have its own location lock, else the company's applies (`officeFor` in lib/geo.js).
  Managers (role `manager`, migrations 018 + 020, `lib/team.js`, `lib/rights.js`): their team is the people who report to
  them (`staff.reports_to`, set per person or as a tick list in the manager's own Staff → Edit form, `team: [ids]`) plus,
  unless "Everyone in their branch" is unticked (`team_whole_branch`), their branch. They see their team's Today, Monthly
  sheet, Requests and Staff, get its leave/correction notifications, and do what the owner ticked (`manager_rights`, null =
  approve + attendance): `approve` (decide requests), `attendance` (add/fix days), `staff` (add/edit their team's staff,
  never roles, branches or reporting), `pay` (see their team's pay and Salary page, read-only). Never settings, month close,
  adjustments or payslips, or decisions on their own records. Route option `team: true` in lib/http.js lets admins and
  managers in; every such route must limit managers with lib/team.js (`assertInTeam(me, id, { right })`, `teamIds`).
- Feedback batch (migration 021): `staff.no_attendance` ("Doesn't mark attendance", set for a new business's owner) keeps
  people off Today, the sheet, salary and the summary and refuses their check-in. You → My details (`api/me/*`,
  `lib/details.js`): photo (`photo_ref`, not the face-match photo), name, email (code to the new address), phone (WhatsApp
  code, then `phone_changes` approved by an admin or a manager with `approve`), birthday, address, emergency contact, bank
  and UPI (seen by admins and `pay` managers; `bank_changed_at` and admins told on change). Email is optional when adding
  staff; `POST /api/staff/:id/sign-in-code` gives a one-time 10-minute code in person (otp_codes key `given:<phone>`,
  logged in `sign_in_codes_given`). Correction kind `other` (times optional; approving without times returns `fixDay`).
  Announcements (`api/announcements`, `lib/announcements.js`): everyone / branch / a manager's team, optional company
  holiday, push + email + WhatsApp when ticked (Vercel env WHATSAPP_ANNOUNCE_TEMPLATE, Utility, {{1}} company {{2}}
  message); manager right `announce`. Account deletion keeps the name and work records; an admin can switch it back on
  within 30 days. Branding: `organizations.branding_enabled` (Clients page), `brand_color`, logo in the public `logos`
  bucket (`api/branding.js`); the app applies it before screens load (`src/services/brand.js`, `applyBrand` in tokens).
  Android push: `docs/ANDROID_PUSH.md`.
- QR kiosk (Settings → Branches → Kiosk & QR, migration 019, `lib/kiosk.js`): a tablet at the branch opens
  `/kiosk?b=<branch id>`, unlocks with a 6-digit PIN (stored hashed; 10 wrong in a row = 15 min wait; changing the PIN or
  turning it off signs out open kiosks) and shows a QR that changes every 20 s (HMAC of branch + window, accepted for 2 min).
  Staff scan it in the app at check-in (needs a build with the scan step, 1.0.2+); a valid scan skips the location lock and
  marks the record `check_in_qr` (Today shows "QR scan"). "QR required" refuses check-in without a scan (403, code 'qr');
  review accounts are never refused. Kiosk tokens start with `k.` and can never be used as a staff sign-in.
- Check-in: selfie + location (optional location lock per company). Leave requests, attendance correction requests,
  holidays, shifts, salary from attendance, pay adjustments (advance/bonus/deduction/addition), month close with
  snapshot, account deletion (switch off now, erase after 30 days by cron `/api/cron/erase-accounts`).
- Vercel env vars (values are secret, never print them): SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, AUTH_TOKEN_SECRET,
  RESEND_API_KEY, EMAIL_FROM, EMAIL_REPLY_TO, REVIEW_PHONE, REVIEW_CODE, CRON_SECRET, WHATSAPP_TOKEN,
  WHATSAPP_PHONE_ID, WHATSAPP_TEMPLATE, WHATSAPP_VERIFY_TOKEN, WHATSAPP_SUMMARY_TEMPLATE, WHATSAPP_ANNOUNCE_TEMPLATE (optional), REKOGNITION_ACCESS_KEY_ID, REKOGNITION_SECRET_ACCESS_KEY, FACE_PROVIDER (optional WHATSAPP_LANGUAGE, default `en`). After changing one, redeploy.

## Working rules
- Never print or commit secrets (keys, REVIEW_CODE, CRON_SECRET, keystores, google-services.json, service accounts).
- Do not modify the CRM (`peeenudotcom/tarahut-ams`); this app has its own backend.
- Work on a branch, open a PR, and merge to `main` only when the owner says "merge". Use full commit SHAs when merging.
- Don't commit an unrelated `package-lock.json` change from `npm install` on the Mac (`git checkout -- package-lock.json`).
- Explain things to the owner in plain language with exact click paths; they are not a developer.

## Commands (run in the project root)
- Backend tests: `cd backend && npm test` (in-memory fake Supabase; keep them passing).
- App locally: `npx expo start`.
- Builds: `eas build -p android --profile preview` (APK to share), `eas build -p android --profile production` (.aab
  for Play), `eas build -p ios --profile production`, then `eas submit -p ios --latest`.
- Instant JS fix to store apps (only for builds that include expo-updates): `eas update --channel production --message "..."`.
- Push App Store text: `REVIEW_CODE=xxxx eas metadata:push`.

## Open items (as of 23 Dec 2026)
0. Watch the 1.0.1 reviews (Apple and Google). After approval the owner deletes the TestFlight "Haazri Test" app.
   Haazri Test builds 18-20 (separate Expo project `haazri-test`, beige design, branches/kiosk/test mode) were made
   by Codex from code that was never pushed and is lost; only `build 20.ipa` survives on the owner's backup drive. Their
   server routes (`/api/test-environment`, `/test-onboarding/*`, `/test-workforce/*`) were never deployed. Rebuild any
   of it as new work on a branch. Android auto-submit has no Play service account: upload the .aab in Play Console.
1. Watch both store reviews; answer reviewer messages; keep demo accounts unchanged.
2. Main now has instant updates (Expo Updates). The next store builds (1.0.1) should be made from main so they can
   receive instant fixes; raise `version` in app.json for that release. `/android` (redirect in backend/vercel.json)
   points at the current preview APK: update it when a new preview build replaces it.
3. Optional: Firebase (`google-services.json` via EAS env) so Android receives push notifications.
4. Ideas parked: office Wi-Fi check-in (server checks request IP), company plans/billing (charge companies outside the
   app; no in-app purchases; never mention prices in the iOS app). Planned for 1.0.1: new layout (owner is planning
   it), then English/Punjabi/Hindi app screens (emails stay English), email optional when adding staff. The app parts
   of leave balance and My payslips are in the code and ship with 1.0.1.
6. Apple: replied to a Guideline 2.1 info request on 21 Oct with a screen recording; build 15 is back in review.
5. Duplicate "Vishu" staff entries in TARAhutAIBuilds (numbers ending 3184 and 4697): owner to switch one off.
