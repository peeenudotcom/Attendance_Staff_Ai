# TARAhut Haazri: handover for Claude

Staff attendance app sold to companies (B2B). Owner: Parveen Sukhija. Legal entity **SUKHIJA TECHNO AID**, brand
**TARAhut AI Builds** (tarahutaibuilds.com). Store name (both stores, since 24 Dec 2026):
**Haazri - Team Attendance** (home-screen name stays "Haazri"). Status on 24 Dec 2026: **Android 1.0.2** (version code 10,
from `2bda07e`) is live, plus an instant update with dark mode and the location fixes (PR #55, update group
f1e0f93f…). **iOS**: 1.0.1 (build 19) is live; 1.0.2 **build 21** (from main after PR #55, so it already has dark mode
and the location fixes) is Waiting for Review. Build 20 was never submitted. Release steps: `docs/RELEASE_1.0.2.md`. Current state and next steps: `docs/HANDOFF.md`. Pilot
companies: TARAhutAIBuilds (own staff) and My Visa Guide (admin Rohit Sethi).

## What is where

| Part | Location | Notes |
| --- | --- | --- |
| Mobile app (Expo SDK 54, RN 0.81) | `App.js`, `src/` (screens, services/api.js, navigation) | iOS + Android, package/bundle `com.tarahut.attendance`. Design kit in `src/ui` (beige look, `LOOK` in tokens.js; use it, no ad-hoc colours, since dark mode swaps every token via `applyTheme`; a company's brand colour replaces the gold accent via `applyBrand`); English/Punjabi/Hindi in `src/i18n` (each screen's words in `src/i18n/strings/<name>.js`, every key in en, pa, hi). Tabs: Register, Requests (admin) or Leave (staff), Staff (admin), You |
| Backend API (Vercel functions, Node 24) | `backend/api/**`, shared logic in `backend/lib/` | Deployed at https://haazri.tarahutaibuilds.com/api |
| Web dashboard (admins) | `backend/public/dashboard/` (plain JS) | https://haazri.tarahutaibuilds.com/dashboard |
| Public pages | `backend/public/` (privacy, support, delete-account, get) | Required by the stores |
| Database | Supabase project `oilkvoexlvhkjthpvgfr`, migrations `backend/supabase/migrations/001…022` | Apply new migrations in order; 001-021 applied, 022 (living sky) to apply when PR merges |
| Store material | `docs/PLAY_STORE_LISTING.md`, `docs/APP_STORE_*.md`, `store.config.js` (App Store listing as code), `assets/store/` | Screenshots (beige, 8 each): `screenshots/` (Play 1080x1920), `ios-screenshots-6.3/` (1206x2622), `ios-screenshots/` (6.9-inch 1290x2796) |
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
  (`backend/lib/otp.js`); either arriving is enough. Staff must be added by an admin first; email is optional (then
  WhatsApp, or a one-time code the owner gives in person). Live since 21 Oct 2026.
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
- Living sky (migration 022, `src/ui/sky.js`, `src/ui/moments.js`, `src/services/motion.js`, `backend/lib/sky.js`): the top
  of Home is a sky that follows the IST time of day; the sun's path is the person's shift (rises at check-in, sets at
  check-out; `workWindow` uses myShift, else the company late time and a 9-hour day). Moments: check-in (sunrise),
  late, check-out (sunset, hours count up), leave sent (paper plane), leave approved (marigold petals, once per request,
  ids in `haazri_celebrated`). Team today shows a lantern per person, lit when checked in. Plain views + expo-linear-gradient
  + RN Animated only, so it ships as an instant update. Company choice in dashboard Settings → Look & feel
  (`organizations.sky_mode`: off / simple (default) / live); `live` (Live 3D, GPU shader, needs Skia and a store build,
  not built yet; app falls back to simple) is an add-on the platform admin switches on in Clients (`sky_live_allowed`).
  Each person: You → Appearance → Animations (Full / Simple / Off, `haazri_motion`); phone "Reduce motion" = Simple.
  Prototype of all looks: the HTML preview sent to the owner on 25 Dec (Live 3D, Realistic, photo, Illustrated).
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

## Open items (as of 24 Dec 2026)
Details and order in `docs/HANDOFF.md`.
1. Watch the Apple review of iOS 1.0.2 (build 21); answer reviewer messages; keep the demo accounts unchanged. When
   approved, if it says "Pending Developer Release", the owner clicks Release This Version. Then run the instant update
   once more so iPhones get PR #59 (time presets, leave buttons, Week/Month label, purple holidays), which came after
   build 21: `npx eas-cli update --channel production --message "Time presets and fixes"` (already published for Android).
   The owner can delete TestFlight "Haazri Test" (a lost Codex experiment from code that was never pushed).
   Future JS-only fixes for 1.0.2: `npx eas-cli update --channel production --message "..."` (reaches both platforms).
2. `/android` (backend/vercel.json) points at the 1.0.2 preview APK (build c9b4a443, from `2bda07e`).
   Firebase for Android push is set up (Expo env GOOGLE_SERVICES_JSON + FCM V1 key, Firebase project `tarahut-haazri`).
   Android auto-submit has no Play service account: upload the .aab in Play Console. The owner's new Mac has the repo
   at ~/Documents/GitHub/Attendance_Staff_Ai; `eas` isn't on its PATH, so use `npx eas-cli …`.
3. Optional: WhatsApp announcement template (`WHATSAPP_ANNOUNCE_TEMPLATE`) and daily summary template.
4. Native-speaker check of the Punjabi and Hindi strings.
5. Parked: SMS sign-in backup (MSG91/DLT; PR #40 unmerged, out of date), per-customer white-label apps, office Wi-Fi
   check-in, company plans/billing (charge outside the app; no in-app purchases; never mention prices in the iOS app).
6. Duplicate "Vishu" staff entries in TARAhutAIBuilds (numbers ending 3184 and 4697): owner to switch one off.
