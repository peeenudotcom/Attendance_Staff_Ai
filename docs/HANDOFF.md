# Handoff: where the work stands (23 Dec 2026)

Read `CLAUDE.md` first for the full picture. This file is the short "what's happening now" list.

## Store status (24 Dec 2026, late evening)
- **Name in both stores:** "Haazri - Team Attendance" (renamed 24 Dec; App Store keywords include `tarahut` because the
  brand left the title). Home-screen name stays "Haazri".
- **Android:** 1.0.2 (version code 10, from `2bda07e`) approved and live at 100%; Data safety updated. The instant update
  with dark mode and the location fixes (PR #55) was published to channel `production`, runtime 1.0.2.
- **iOS:** 1.0.1 (build 19) released and live. 1.0.2 build **21** (made after PR #55, so dark mode and the location
  fixes are built in) is **Waiting for Review**, with new screenshots, keywords, description sentence, What's New and
  App Privacy (Physical Address, Payment Info, Other Financial Info, Other Data). Build 20 was never submitted.
- Keep the review demo accounts (9000000001 / 9000000002, Demo Company) unchanged until Apple approves.
- Android push is set up (Firebase project `tarahut-haazri`; Expo env `GOOGLE_SERVICES_JSON` for preview and production;
  FCM V1 key in Expo credentials).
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
- PR #52-#54: handover notes; `/android` points at the 1.0.2 preview APK.
- PR #59 (after iOS build 21; published as an instant update on 24 Dec, reaches Android now and iPhones only after
  1.0.2 is approved AND the update is run again): time picker with quick times instead of typing (`TimeField` in
  `src/ui`), leave types as four buttons, Week/Month button shows the current view, holidays purple. The late rule after
  a correction stays as it is (owner's choice).
- PR #57: store name "Haazri - Team Attendance" in store.config.js and the listing docs.
- PR #55 (after the first 1.0.2 builds; in iOS build 21, sent to Android as an instant update): dark mode (You → Appearance: Light / Dark / Auto, remembered;
  `applyTheme` + `BEIGE_DARK` in `src/ui/tokens.js`, `src/services/theme.js`, applied before screens load and the app
  restarts once on change); the selfie button waits for the location; Android shows Google's "Turn on location" popup
  (`enableNetworkProviderAsync`), "Open settings" only when the permission was refused for good. `version` stays 1.0.2
  so it can go out as an instant update; "Auto" on iPhones needs the next store build (`userInterfaceStyle: automatic`).
- Living sky PR (branch `claude/living-sky`, migration 022): animated sky on Home following the shift, moments for
  check-in/out and leave, team lanterns, dashboard Settings → Look & feel, Clients "Live 3D" add-on switch, You →
  Animations. Instant update (no store build). Live 3D itself is step 2 (Skia, next store build).
- Migrations 001-021 are all applied in Supabase; 022 must be applied when the living sky PR is merged.

## Next, in order
1. Watch the Apple review of iOS 1.0.2 (build 21); answer reviewer messages. When approved: Release This Version, then
   rerun `npx eas-cli update --channel production --message "Time presets and fixes"` so iPhones get PR #59.
1b. Done: PR #55 went out as an instant update (Android) and is built into iOS build 21. For the test APK, the owner can
   also run the same update with `--channel preview`.
2. Done: `/android` points at the 1.0.2 preview APK (build c9b4a443). Update it again with each new preview build.
3. Optional: WhatsApp announcement template `haazri_announcement` (Utility, `Message from {{1}}: {{2}}`), then Vercel env
   `WHATSAPP_ANNOUNCE_TEMPLATE` and redeploy. Until then the WhatsApp box in Announcements is greyed out.
4. Native-speaker check of Punjabi and Hindi strings (`src/i18n/strings/`), many new ones in this stretch.
4b. Living sky step 2 (only if companies want it): Live 3D sky with `@shopify/react-native-skia` (port the shader from the
   25 Dec prototype), festival skins, optional vibration (expo-haptics). Needs a store build; show it only when
   `company.sky === 'live'` and the phone is fast enough.
5. Whatever new user feedback the owner sends. Owner's way of working: they send items one by one; Claude explains
   what exists, asks only what's needed, keeps a running list, and builds everything together when told "build".

## Waiting on the owner (nothing to code)
- Staff on older versions only get announcements by email (and push on iPhone) until they update to 1.0.2; an
  announcement sent on 24 Dec showed "Seen by 0 of 8" for that reason. Tell staff to update once 1.0.2 is live.
- One of the owner's phones still runs the old 1.0 (maroon design, dark toggle that didn't save): update it from the store.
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
