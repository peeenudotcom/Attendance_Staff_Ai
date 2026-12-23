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
