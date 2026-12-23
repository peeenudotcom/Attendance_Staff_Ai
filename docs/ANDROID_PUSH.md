# Android push notifications (Firebase): one-time set-up

iPhones already get Haazri notifications. Android phones need Google's free Firebase set-up once. The app code is
ready (`app.config.js` reads the Firebase file; `src/services/notifications.js` registers the phone). After these
steps, the **next Android build** (preview APK or Play build) gets notifications: leave and correction decisions,
announcements, face-match alerts, bank-detail and phone-number alerts. Check-in reminders already work without it.

Never paste the Firebase file or any key into a chat. Both uploads below stay inside Google and Expo.

## 1. Firebase project and the Android app (about 5 minutes)
1. Open https://console.firebase.google.com and sign in with the TARAhut AI Builds Google account.
2. **Create a project** → name it `TARAhut Haazri` → Continue. Google Analytics: turn it **off** → Create project.
3. On the project page click the **Android** icon ("Add app").
   - Android package name: `com.tarahut.attendance` (exactly this)
   - App nickname: `Haazri` → **Register app**.
4. Click **Download google-services.json** and save it on the Mac (e.g. in Downloads). Skip the remaining steps
   ("Add Firebase SDK" etc.): click Next, Next, **Continue to console**.

## 2. Give the file to Expo (about 2 minutes)
In Terminal, in the Attendance_Staff_Ai folder:
```
eas env:create --name GOOGLE_SERVICES_JSON --type file --value ~/Downloads/google-services.json --environment production --environment preview --visibility secret
```
(If it asks, choose the project `tarahut-attendance`.) Then you can delete the file from Downloads.

## 3. Let Expo send through Firebase (about 5 minutes)
1. In Firebase: the gear next to "Project Overview" → **Project settings** → **Service accounts** →
   **Generate new private key** → Generate key. A `.json` file downloads.
2. Open https://expo.dev → psukhija → **tarahut-attendance** → **Credentials** → **Android** →
   `com.tarahut.attendance` → **FCM V1 service account key** → **Add a service account key** → upload the file
   from step 1 → Save.
3. Delete the downloaded key file from the Mac afterwards (Expo keeps its copy).

## 4. Build and check
- `eas build -p android --profile preview` → install the APK → sign in → allow notifications.
- From the dashboard send yourself an announcement (Announcements → Send to: Everyone). The phone should buzz.
