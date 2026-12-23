# Handoff: where the work stands (23 Dec 2026)

Read `CLAUDE.md` first for the full picture. This file is the short "what's happening now" list.

## Store status
- **Live:** 1.0 (iOS build 15, Android version code 7).
- **In review since 23 Dec:** 1.0.1 (iOS build 19, Android version code 9), both from main `ce6e7bf`. Keep the review
  demo accounts (9000000001 / 9000000002, Demo Company) exactly as they are until both are approved.
- **Next release: 1.0.2.** `app.json` version is already 1.0.2 and everything below is merged to main. Build it only
  after 1.0.1 is approved. The owner tested a 1.0.2 preview APK on 23 Dec (it works; the Play Store Haazri had to be
  uninstalled first because of the different signing key).
- Haazri Test (TestFlight, builds 18-20) is a lost Codex experiment. After 1.0.1 is approved the owner deletes it.

## Merged to main in this stretch (Dec 2026)
- PR #44-#48: branches, branch managers, QR kiosk (migration 019), in-app business sign-up and "Need help signing in?",
  beige look.
- PR #43: 1.0.2 release prep (version, smaller Android build, camera text) and new store screenshots (8, beige) in
  `assets/store/`.
- PR #49 (migration 020): managers' teams picked person by person (`reports_to`, "Everyone in their branch") and rights
  ticked per manager (approve, attendance, staff, pay; later announce).
- PR #50: App Store keywords and a Play description sentence so "Tara Hut", "hazri", "hajri" find the app (paste at
  release, step 5 of `docs/RELEASE_1.0.2.md`).
- PR #51 (migration 021), the users' feedback batch: owner "Doesn't mark attendance", You → My details (photo, name,
  email, phone with approval, birthday, address, emergency contact, bank, UPI), safer account deletion that keeps the
  company's records with a 30-day undo, company branding (logo + colour, switched on per company in Clients),
  correction "Other" + dropdowns, announcements (app banner, push, email, optional WhatsApp, holiday, seen-by),
  in-person one-time sign-in codes, email optional when adding staff, privacy policy updated.
- Migrations 001-021 are all applied in Supabase.

## Next, in order
1. Watch the 1.0.1 reviews; answer reviewer messages.
2. When 1.0.1 is approved, the owner releases 1.0.2 following `docs/RELEASE_1.0.2.md`:
   - first the Firebase set-up in `docs/ANDROID_PUSH.md` (Android push), then preview APK, then store builds;
   - paste the What's new text, the new screenshots and the search keywords;
   - update the store "data collected" answers (address, bank/UPI, date of birth, emergency contact).
   - Afterwards point the `/android` redirect in `backend/vercel.json` at the new preview APK (ask the owner for the
     EAS build link).
3. Optional: WhatsApp announcement template `haazri_announcement` (Utility, `Message from {{1}}: {{2}}`), then Vercel env
   `WHATSAPP_ANNOUNCE_TEMPLATE` and redeploy. Until then the WhatsApp box in Announcements is greyed out.
4. Native-speaker check of Punjabi and Hindi strings (`src/i18n/strings/`), many new ones in this stretch.
5. Whatever new user feedback the owner sends. Owner's way of working: they send items one by one; Claude explains
   what exists, asks only what's needed, keeps a running list, and builds everything together when told "build".

## Waiting on the owner (nothing to code)
- Tick "Doesn't mark attendance" for themselves in each existing company (only new sign-ups get it automatically).
- Try on the live dashboard: an announcement, a sign-in code, branding for a company (Clients → Branding).
- Switch off one of the duplicate "Vishu" staff entries in TARAhutAIBuilds (numbers ending 3184 and 4697).
- Daily WhatsApp summary: Utility template with 6 body variables, then `WHATSAPP_SUMMARY_TEMPLATE` in Vercel.
- Parked, owner chose not now: SMS backup for sign-in codes (MSG91 + DLT registration; old PR #40 is unmerged and out
  of date), a separate white-label app per customer ("Level 2" branding), no-location check-in, a fixed check-in place
  per person.

## Useful checks
- Backend tests: `cd backend && npm test` (19 tests, in-memory fake Supabase). The fake now supports list inserts and
  `getPublicUrl`; it does not apply column defaults, so routes set `status`/`created_at` explicitly.
- Face engine on a deployment: `/api/face-selftest`.
- Logs: Vercel project `prj_HQyVSlkBNdD1HgZAV4icCMrHhMJB` (runtime logs), Supabase project `oilkvoexlvhkjthpvgfr`.
- App preview in a browser: `npx expo export -p web`, serve the folder, and route `https://haazri.tarahutaibuilds.com/api/**`
  to a local server running the real routes against an in-memory database (camera, location and push need a phone).
- No EXPO_TOKEN in cloud sessions: EAS builds and `eas update` run on the owner's Mac. GitHub is reached with `gh api`
  (REST only). The Supabase tool may be missing: give the owner SQL to run in the SQL Editor.
