# Haazri 1.0.2: release plan

1.0.2 brings the rebuilt Haazri Test features to the real app, plus a smaller Android download.
Build it only **after Apple and Google have approved 1.0.1**. Never change the review demo accounts while a review is open.

## What's new (paste into both stores)

Short version (Google Play "Release notes", App Store "What's New in This Version"):

```
• New beige look with gold highlights
• Branches: each team in its own branch, with its own location lock
• Branch managers: run your branch's attendance and requests
• QR kiosk: scan the changing code on your branch tablet to check in
• Create your business right in the app
• "Need help signing in?" help screen
• Smaller download on Android
```

## Steps (on your Mac, in the Attendance_Staff_Ai folder)

1. Get the latest code: `git checkout main && git pull`
   (this PR must be merged first; say "merge" when the test APK below works).
2. **Test APK first** (to install on an Android phone):
   `eas build -p android --profile preview`
   When it finishes, open the link EAS shows on the phone and install. Check the list below.
3. **Store builds** (only after the test APK is fine):
   - Android: `eas build -p android --profile production`, then in Play Console → Haazri → Test and release →
     Production → Create new release → upload the `.aab` → paste the notes above → Review release → Start rollout.
   - iOS: `eas build -p ios --profile production`, then `eas submit -p ios --latest`. Then in App Store Connect →
     Haazri → + Version → 1.0.2 → pick the build → paste the notes → Add for Review.
4. New screenshots (beige look) are ready in `assets/store/`: `screenshots/` (Play, 1080×1920), `ios-screenshots-6.3/`
   (App Store 6.3-inch, 1206×2622) and `ios-screenshots/` (App Store 6.9-inch, 1290×2796), 8 each.
   - Play Console → Haazri → Grow users → Store presence → Main store listing → Phone screenshots: delete the old
     ones, upload the 8 from `screenshots/`, Save.
   - App Store Connect → Haazri → the 1.0.2 version → Previews and Screenshots → iPhone 6.9" and 6.3": delete the old
     ones, drag in the 8 new ones, Save. (Screenshots can only be changed on a version that is not yet in review.)
5. **Search words** (so "Tara Hut Haazri", "hazri" and "hajri" find the app):
   - App Store Connect → Haazri → the 1.0.2 version → App Information area of the version page → **Keywords**: replace
     the box with this one line, then Save (it can only change with a new version):
     `tara,hut,hazri,hajri,haziri,hajiri,staff,check in,leave,payroll,salary,employee,hr,shift,clock in`
   - Play Console → Haazri → Grow users → Store presence → Main store listing → **Full description**: add this as the
     last paragraph, then Save (Play allows this any time, no new build needed; do it after the 1.0.1 review ends):
     `The name comes from haazri (also written hazri or hajri), the Hindi and Punjabi word for attendance. You may also see us as Tara Hut Haazri.`
   - Both stores take a few days to two weeks to pick up new words.
6. Update the `/android` link in `backend/vercel.json` to the new preview APK (ask Claude).

## Test checklist (on the test APK)

- [ ] Opens in the beige look; sign-in screen shows the tick logo, **Create your business** and **Need help signing in?**
- [ ] Sign in with your own number (code arrives on WhatsApp and email).
- [ ] Check in with a selfie, then check out. Face match still works.
- [ ] With a branch kiosk on (dashboard → Settings → Branches → Kiosk & QR), **Check In** asks to scan; scanning the
      tablet's code works and Today shows "QR scan". "Check in without scanning" also works.
- [ ] Staff, Requests, Leave, You → My payslips open without errors (this build shrinks the Android code, so look
      for any screen that closes the app).
- [ ] Punjabi and Hindi still switch from the sign-in screen.
- [ ] Create a test business with a spare number and email: both codes arrive and you land in its Register.
      Afterwards switch that test company off (or ask Claude to remove it).

## Things to remember

- Leave **QR required** off until everyone in that branch has 1.0.2.
- Version 1.0.2 has its own instant-update channel (runtime 1.0.2): `eas update` fixes made after it is built reach it.

## Also in 1.0.2: the users' feedback batch

What's new text to add to the notes above:
```
• My details: add your photo, fix your name, change email or phone, add birthday, address, emergency contact, bank and UPI
• Announcements from your company, with "Got it"
• Correction requests: choose from a list, including "Other"
• Your company's logo and colours (when your company turns it on)
• Owners no longer need to mark attendance
```

Store data answers to update with this release (the app now collects more, optionally):
- **Play Console → Haazri → Policy and programs → App content → Data safety → Edit**:
  - Personal info: tick **Address** (home address) and **Other info** (date of birth, emergency contact).
  - Financial info: tick **Other financial info** (bank account and UPI ID for salary).
  - Photos and videos: **Photos** is already ticked (selfies); the profile photo is covered by it.
  - For each: collected, not shared, required = no (optional), purpose **App functionality** and **Account management**.
- **App Store Connect → Haazri → App Privacy → Edit**: add **Contact Info → Physical Address**, **Financial Info →
  Other Financial Info**, **Sensitive Info**: no; **Other Data Types → Other Data** (date of birth, emergency contact).
  All "Linked to the user", not used for tracking.
- The privacy policy (https://haazri.tarahutaibuilds.com/privacy) is already updated with these.

One-time set-ups for this batch:
- **Android notifications:** follow `docs/ANDROID_PUSH.md` before making the Android build.
- **Announcements on WhatsApp (optional):** in Meta WhatsApp Manager → Message templates → Create template:
  category **Utility**, name `haazri_announcement`, language English, body:
  `Message from {{1}}: {{2}}` (sample values: `Sharma Traders`, `The office is closed tomorrow because of the strike.`).
  When Meta approves it, add Vercel env `WHATSAPP_ANNOUNCE_TEMPLATE` = `haazri_announcement` and redeploy. Until then
  the "Also send on WhatsApp" box stays greyed out; everything else works.
- **Branding:** switch it on for a company in the dashboard → Clients → Branding: on. Its admins then get
  Settings → Branding.
