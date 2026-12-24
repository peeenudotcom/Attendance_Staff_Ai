# Handoff: where the work stands (23 Dec 2026)

Read `CLAUDE.md` first for the full picture. This file is the short "what's happening now" list.

## Store status (24 Dec 2026)
- **Live:** 1.0.1 in both stores (approved 24 Dec).
- **In review:** 1.0.2, built from main `2bda07e`: iOS build 20 (submitted with screenshots, keywords, App Privacy
  update) and the Android Play Store build (Production, with release notes, Data safety update, new screenshots and
  the search sentence). Keep the review demo accounts (9000000001 / 9000000002, Demo Company) unchanged until both
  approve.
- Android push is set up (Firebase project `tarahut-haazri`; Expo env `GOOGLE_SERVICES_JSON` for preview and
  production; FCM V1 key in Expo credentials). The 1.0.2 preview APK (build 2bda07e) has it.
- Haazri Test (TestFlight, builds 18-20) is a lost Codex experiment; the owner can delete it.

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
1. Watch the 1.0.2 reviews; answer reviewer messages.
2. Point the `/android` redirect in `backend/vercel.json` at the 1.0.2 preview APK (owner to send the
   `expo.dev/artifacts/eas/….apk` link from the build page's Download button).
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
- No EXPO_TOKEN in cloud sessions: EAS builds and `eas update` run on the owner's Mac (new Mac: repo in
  ~/Documents/GitHub/Attendance_Staff_Ai, use `npx eas-cli …` because `eas` isn't on its PATH). GitHub is reached with `gh api`
  (REST only). The Supabase tool may be missing: give the owner SQL to run in the SQL Editor.
