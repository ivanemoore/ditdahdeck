# Publishing DitDahDeck

Step by step: the GitHub repository, releases with the Mac and Android apps, and (later) Google Play.

---

## 1. The repository

The project lives at **github.com/ivanemoore/ditdahdeck** (public, GPL-3.0). The working copy on the Mac is
`~/ditdahdeck`; bring it up to date with `git pull`.

- Every push to `main` runs the tests and builds the web version only. To build the apps, go to Actions →
  **Build DitDahDeck** → **Run workflow**, tick Android and/or Mac (about 15 minutes); the run's **Artifacts** hold
  the Android APK/AAB and the Mac DMGs. Releases ("Make a draft release") always build both. App builds only run
  when asked for or for a release (they take a while). Mac test builds are usually made locally instead
  (`npm run build`, then `npm run app` or `npm run mac:unsigned`).
- When you're ready to make it public: **Settings → General → Danger Zone → Change visibility → Public**.
- **The website:** every push to `main` also publishes [ditdahdeck.com](https://www.ditdahdeck.com) through GitHub
  Pages, if the tests pass. It's built from `website/` and `docs/HOWTO.md` (see `CONTRIBUTING.md`), and carries
  `version.json`, which the apps read to say "a newer version is out" (and Help → Check for Updates on the Mac). So
  raise the version in `package.json` only when you're about to release it. The web app itself isn't published.

`.gitignore` already keeps out `node_modules`, build output, the generated Android web copy and any signing
keys. Your log, settings and passwords are never in the project folder (they live in the app's own storage).

## 2. Making a release (Mac DMG + Android APK on GitHub)

1. Set the version in `package.json` and push that change to `main`. Betas are `1.0.0-beta.1`, `1.0.0-beta.2`, …
   then `1.0.0`; Android's version code follows automatically ((major·10000 + minor·100 + patch)·100 + the beta
   number, or 99 for a full release). Update `CHANGELOG.md`; `docs/RELEASE-NOTES.md` (install steps and where to
   report problems) goes at the top of every release, with GitHub's list of changes under it.
2. On GitHub: **Actions → Build DitDahDeck → Run workflow**, tick **Make a draft release**, press **Run workflow**. A version with a `-` in it (a beta) is marked as a
   pre-release.
3. About 15 minutes later a **draft release** `v1.0.0` appears under **Releases** with the files attached. Edit the
   notes and press **Publish release** (that creates the `v1.0.0` tag). Publishing also posts the notes as a new
   discussion under **Discussions → Announcements**, linked to the release (untick **Create a discussion for this
   release** on the draft's edit page to skip it).

Before a release: update `CHANGELOG.md`, check the How-To pictures (`npm run build && npm run shots -- /tmp/shots`
remakes them), run `npm test`, `npm run build`, `npm run test:browser`, `npm run test:layout`, `npm run test:macfit` and `npm run test:androidfit`
(commands in [QA-TESTS.md](QA-TESTS.md)), and try the Mac app and the Android APK on real radios.

### Mac: unsigned or signed?
- **Unsigned (free):** the app is "ad-hoc" signed so Apple silicon Macs will run it, but macOS blocks the first
  launch because it isn't from an identified developer. Users open it once: double-click (it refuses), then
  System Settings → Privacy & Security → scroll down → **Open Anyway**. Or in Terminal:
  `xattr -dr com.apple.quarantine /Applications/DitDahDeck.app`. Put this in the release notes.
- **Signed and notarized (recommended, $99/year Apple Developer Program):** opens normally, no warnings.
  1. Join at developer.apple.com/programs (as an individual).
  2. Xcode → Settings → Accounts → your team → **Manage Certificates → + → Developer ID Application**.
  3. Keychain Access → My Certificates → right-click the "Developer ID Application" certificate → **Export** as
     `DeveloperID.p12` with a password.
  4. appleid.apple.com → Sign-In and Security → **App-Specific Passwords** → create one named "notarize".
  5. Your Team ID: developer.apple.com → Account → Membership details.
  6. Add these **repository secrets** (GitHub → Settings → Secrets and variables → Actions → New secret):

     | Secret | Value |
     |---|---|
     | `MAC_CERT_P12_BASE64` | output of `base64 -i DeveloperID.p12 \| pbcopy` (it's now on the clipboard) |
     | `MAC_CERT_PASSWORD` | the .p12 export password |
     | `APPLE_ID` | your Apple ID email |
     | `APPLE_APP_SPECIFIC_PASSWORD` | the app-specific password |
     | `APPLE_TEAM_ID` | your 10-character Team ID |

  From then on, tagged releases contain a signed, notarized DMG.

The Mac App Store isn't used: DitDahDeck is GPL-3.0 (required by its FT8 decoder), which doesn't fit the App
Store's terms, and the App Store sandbox would block running TQSL for LoTW.

## 3. Android signing key (once — keep it safe forever)

Google Play identifies your app by this key. Lose it and you can't update the app.
```bash
keytool -genkeypair -v -keystore ~/ditdahdeck-upload.jks -alias upload \
  -keyalg RSA -keysize 2048 -validity 10000
```
Back up `~/ditdahdeck-upload.jks` and its password somewhere safe (password manager + a USB stick).
Never put it in the project folder.

Add repository secrets:

| Secret | Value |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | output of `base64 -i ~/ditdahdeck-upload.jks \| pbcopy` |
| `ANDROID_KEYSTORE_PASSWORD` | keystore password |
| `ANDROID_KEY_ALIAS` | `upload` |
| `ANDROID_KEY_PASSWORD` | key password (same as the keystore password if you pressed Enter) |

Tagged releases then include a signed `DitDahDeck-x.y.z-release.apk` and `DitDahDeck-x.y.z.aab` (the file
Google Play wants). To build locally instead, create `android/keystore.properties` (ignored by git):
```
storeFile=/Users/ivanmoore/ditdahdeck-upload.jks
storePassword=…
keyAlias=upload
keyPassword=…
```
and run `npm run android:release`.

## 3b. Windows, Linux and PARC

- **Windows and Linux** builds need no secrets. Run workflow → tick **Windows** / **Linux**, or a release builds
  them all. Windows: `DitDahDeck-x.y.z-windows-x64.exe` and `-arm64.exe` (unsigned; SmartScreen asks once). Linux:
  AppImage and .deb for x64 and ARM64. Locally: `npm run windows` (on Windows) or `npm run linux`.
- **PARC Community** keys are personal (one per operator, from PARC by email) and must never be built into the app or
  put in the repository. Each operator types their own key in Settings → Accounts → Spotting services. Before other
  operators use PARC through DitDahDeck, PARC wants to set up a partner configuration where each operator authorizes
  the app on their own PARC account: contact PARC first.

## 4. Google Play

1. **Developer account:** play.google.com/console, one-time US$25 fee, identity verification (a few days).
2. **Testing rule for new personal accounts:** before the first public release you must run a **closed test
   with at least 12 testers who stay opted in for 14 days in a row**. Ask your club / POTA friends early; recruit
   15–20 so dropouts don't reset the clock. (Organization accounts, which need a D-U-N-S number, are exempt.)
3. **Create the app:** name "DitDahDeck", default language English (US), App, Free.
4. **Store listing:** use `docs/store/play-listing.md` for the text. You also need:
   - app icon 512×512 PNG (export `public/icon.svg`)
   - feature graphic 1024×500 PNG (can be made from `docs/logo.svg`)
   - at least 2 phone screenshots; tablet screenshots help (DitDahDeck works well on tablets)
     (`npm run build && npm run shots -- docs/howto` remakes JS8, Activate, Trips and Schedules; move phone-4-js8.png to docs/store/screenshots)
5. **App content** (answers in `docs/store/play-listing.md`): privacy policy URL, ads (none), data safety,
   content rating questionnaire, target audience (18+), news app (no), government app (no).
6. **Privacy policy URL:** publish `docs/privacy.md` at https://ditdahdeck.com/privacy (or link the GitHub
   file once the repository is public).
7. **Play App Signing:** accept it. You upload the `.aab` signed with your upload key; Google signs for users.
8. **Closed testing track → Create release →** upload `DitDahDeck-x.y.z.aab` → add testers (email list or a
   Google Group) → share the opt-in link. After 14 days with 12+ testers, **apply for production access**.

### Play Console checklist (what tripped us up the first time)
- [ ] **Upload the `.aab`, not the `.apk`.** Play only takes the App Bundle (`DitDahDeck-x.y.z.aab` in the release
      assets). The `.apk` is for people installing straight from GitHub.
- [ ] **Version code goes up every upload.** It's worked out from the version (1.0.0-beta.3 → 1000003); Play refuses a
      code it has seen, so bump the version in `package.json` before the release build.
- [ ] **Release notes** for the track: a few lines from `docs/RELEASE-NOTES.md` (500 characters at most per language).
- [ ] **Foreground service permissions** (App content → Foreground service permissions): DitDahDeck declares
      *connectedDevice* (the radio over USB/Bluetooth) and *microphone* (decoding the radio's audio in the
      background). Play asks for a short **video** showing each in use: the unlisted YouTube video of an activation with
      the screen off (https://youtu.be/fIl0koi8iB0) covers them; record a new one if the background features change.
- [ ] **Data safety** answers match `docs/privacy.md`. Update both together if a new service is added (this release:
      OpenFreeMap for maps, the anonymous usage reports).
- [ ] **Testers:** the closed-testing track needs a tester list (Testers tab → Create email list, add addresses, tick
      it, Save). The **opt-in link** only appears after Google has reviewed the first closed release, so it's normal not
      to see it straight after submitting.
- [ ] **Countries:** the track's countries are set per track (Countries / regions tab). Adding countries later is a
      change that goes to review on its own, so batch it with the next release if you can.
- [ ] **Send changes for review** on the Publishing overview page. Nothing reaches testers until you do, and review
      takes from hours to a few days.
- [ ] **12 testers for 14 days** (personal accounts): count from when the twelfth tester opted in. Then **Apply for
      production** on the Dashboard.

### Each later update
Bump the version, tag, wait for the release build, upload the new `.aab` to the Production track (or the closed
testing track while still in testing), add release notes, and **Send changes for review**.


## Forced package versions (overrides)
`package.json` has `overrides` that force newer `tar` (8.x) and `minimatch` (11.x) inside electron-builder's and
node-gyp's own dependencies, to fix Dependabot security alerts (build tools only; nothing in the app uses them).
When electron-builder releases a version that depends on those versions itself, remove the overrides, run
`npm install`, check Dependabot stays at 0, and make a test desktop build.

## Where each app keeps its data

- **Mac:** `~/Library/Application Support/DitDahDeck` (moved from `…/RigDeck` in 0.51; the old folder is left as a
  backup and can be deleted). Window position: `window.json`; crash reports (never uploaded): `Crashpad/`.
- **Android:** the app's own storage. Android's Google backup copies only the log backups (`files/backups`).
- The log and settings are stored under `ditdahdeck.*` names (they were `rigdeck.*`; moved automatically).

## Release notes on the blog (Blogger)
Publishing a release also runs `.github/workflows/after-release.yml`, which posts the notes to the blog at k7sty.com
(`scripts/post-blogger.mjs`). It saves a **draft** in Blogger to look over and publish; set the repository variable
`BLOGGER_PUBLISH` to `true` (Settings → Secrets and variables → Actions → Variables) to post straight away. It skips a
release that already has a post with the same title, and does nothing until these four repository secrets are set
(Settings → Secrets and variables → Actions → Secrets):

| Secret | Where it comes from |
|---|---|
| `BLOGGER_CLIENT_ID`, `BLOGGER_CLIENT_SECRET` | Google Cloud project "DitDahDeck Blog" → Clients → the Web application client |
| `BLOGGER_REFRESH_TOKEN` | OAuth Playground (below) |
| `BLOGGER_BLOG_ID` | the long number in the Blogger dashboard's address, `blogger.com/blog/posts/<id>` |

One-time Google setup: in console.cloud.google.com, a project with **Blogger API v3** enabled; the consent screen
(Google Auth Platform) set to **External** and **In production** (Branding: home page `https://www.ditdahdeck.com`,
privacy policy `https://www.ditdahdeck.com/privacy.html`, authorized domain `ditdahdeck.com`); a **Web application**
OAuth client with the redirect URI `https://developers.google.com/oauthplayground`. Then at
developers.google.com/oauthplayground: ⚙️ → **Use your own OAuth credentials** (the client ID and secret), scope
`https://www.googleapis.com/auth/blogger` → **Authorize APIs** → sign in with the blog's account (past the "unverified
app" warning) → **Exchange authorization code for tokens** → copy the refresh token.

A draft release made by the build doesn't start workflows when it's published, so that workflow also runs every hour:
a release published in the last day with no Announcements discussion yet gets its discussion, its blog draft and the
website's update notice then (within the hour). To do it straight away, or for a release that's already out:
Actions → **After a release** → Run workflow (the tag, or empty for the newest). If the token leaks,
remove "DitDahDeck Blog" at myaccount.google.com/permissions and get a new one.

