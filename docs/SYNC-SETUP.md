# Setting up Google Drive sync (once, by the developer)

DitDahDeck syncs each user's log and settings through a hidden app folder in **that user's own** Google Drive. For
that, the app has to be registered with Google once. This is done by whoever publishes DitDahDeck, not by each user:
users just press **Sync with Google Drive…** and sign in with their own Google account.

The registration is free. It takes about 15 minutes at <https://console.cloud.google.com>, signed in with the Google
account you want shown as DitDahDeck's developer. (Google's console moves things around now and then; the names
below are the current ones.)

## 1. A project, with the Drive API on
1. Top bar → project picker → **New project**. Name: `DitDahDeck`. **Create**, then select it.
2. **APIs & Services → Library**, search **Google Drive API**, open it and press **Enable**.

## 2. What users see when they sign in
Open **Google Auth Platform** (left menu, or search "OAuth consent").
1. **Branding:** App name `DitDahDeck`, user support email (yours), developer contact email (yours). Optional: the
   logo (`build/icon.png`), home page and privacy policy links. Those two links must be public pages, so they can't
   point into the private repository: use GitHub Pages or leave them empty for now. They're only required if you
   ever ask Google to verify the app.
2. **Audience:** User type **External**. Then press **Publish app** so the status is **In production**. (While it's
   in "Testing", only people you add by email can sign in, and their sign-in expires every 7 days.)
3. **Data access → Add or remove scopes:** tick
   - `.../auth/drive.appdata` (See, create, and delete its own configuration data in your Google Drive)
   - `openid` and `.../auth/userinfo.email` (so DitDahDeck can show which account is signed in)

   All three are "non-sensitive", so the app doesn't need Google's review.

## 3. The app IDs (clients)
**Google Auth Platform → Clients → Create client**, twice:
1. **Application type: Desktop app**, name `DitDahDeck for Mac`. **Create**. Copy the **Client ID** and **Client
   secret** shown. (For apps people install, Google treats both as public: they end up inside the app either way.)
2. **Application type: Android**, name `DitDahDeck for Android`:
   - Package name: `com.ditdahdeck.app`
   - SHA-1 certificate fingerprint of the release signing key:
     `0F:02:2B:2C:F1:5B:6C:34:C2:31:C2:56:D3:1E:4C:FB:77:88:DD:8B`
     (from the APKs GitHub builds; to check: `keytool -list -v -keystore your.jks` or
     `apksigner verify --print-certs DitDahDeck-x.y.z-release.apk`)
   - **Create**. Nothing to copy: Android finds this client from the package name and signing key.
   - Google Play (Play App Signing) re-signs the app with its own key, so the Play copy needs a second Android client
     in the **same project**: package `com.ditdahdeck.app`, SHA-1
     `07:D5:D9:F3:7D:D9:41:C7:6C:32:48:4E:3A:48:28:61:3B:A4:D3:8B` (Play Console → App integrity → App signing →
     *App signing key certificate*; not the upload key, which is the GitHub key above). Without it, the Play copy
     shows Google's account picker and then fails (error 10). To check what a Play copy is signed with, download the
     signed universal APK from Play Console → App bundle explorer and run `apksigner verify --print-certs` on it.

## 4. Put the IDs in the app
In `src/sync/config.ts` set:
```ts
desktopClientId: '…apps.googleusercontent.com',
desktopClientSecret: 'GOCSPX-…',
androidReady: true,
```
Build the computer apps (Mac, Windows, Linux; the same desktop client works for all three) and the Android app as usual. **Sync with Google Drive…** is then enabled in Settings → Sync & backup.

## Good to know
- Each user's sync files live in their own Drive's hidden app folder (`ditdahdeck-sync.json` and
  `ditdahdeck-history.json`). Users can see the space used, and delete it, in Drive → Settings → **Manage apps**.
- The developer account can't see anyone's data. The project only holds the app registration.
- Google limits Drive calls per project; DitDahDeck syncs a few times an hour per device, far below the limits.
- If the project is deleted, sync stops working; everyone's data stays in their own Drive and on their devices.
