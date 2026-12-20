# Publishing DitDahDeck

Step by step: GitHub, releases with the Mac app, and Google Play. Do the steps in order.
Everything happens from the project folder on the Mac (`~/Downloads/rigdeck`, rename it if you like).

> **Before installing the new Android build:** the app ID changed from `app.rigdeck` to `com.ditdahdeck.app`,
> so Android treats it as a new app with an empty log and settings. In the old app, **Logbook → Export ADIF**
> first, then import that file into the new one. (The Mac app keeps its log and settings.)

---

## 1. Put the project on GitHub (private first)

1. Install the GitHub command-line tool once: `brew install gh`, then `gh auth login` (choose GitHub.com, HTTPS,
   log in with a browser).
2. In Terminal:
   ```bash
   cd ~/Downloads/rigdeck
   sh scripts/set-github-owner.sh YOUR-GITHUB-USERNAME
   mkdir -p .github/workflows && cp docs/ci/build.yml .github/workflows/build.yml   # the build workflow
   rm -rf android/app/src/main/java/app                                            # old app.rigdeck code
   git init -b main
   git add .
   git commit -m "DitDahDeck 0.23.0"
   gh repo create ditdahdeck --private --source=. --push \
     --description "Rig control, spots, logging, FT8 and CW for amateur radio (FT-710, G90, QMX)" \
     --homepage https://ditdahdeck.com
   ```
3. Open the repository on github.com and check the **Actions** tab: the first build runs by itself and takes
   about 15 minutes. Its **Artifacts** hold a test APK and an unsigned Mac DMG.
4. When you're happy: **Settings → General → Danger Zone → Change visibility → Public**.
5. Optional: **Settings → Pages → Source: GitHub Actions** publishes the web version.

`.gitignore` already keeps out `node_modules`, build output, the generated Android web copy and any signing
keys. Your log, settings and passwords are never in the project folder (they live in the app's own storage).

## 2. Making a release (Mac DMG + Android APK on GitHub)

1. Set the version in `package.json` (`"version": "0.24.0"`) and push that change to `main`. Android's version
   code follows automatically.
2. On GitHub: **Actions → Build DitDahDeck → Run workflow**, tick **Make a draft release**, press **Run workflow**.
3. About 15 minutes later a **draft release** `v0.24.0` appears under **Releases** with the files attached. Edit the
   notes and press **Publish release** (that creates the `v0.24.0` tag).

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
5. **App content** (answers in `docs/store/play-listing.md`): privacy policy URL, ads (none), data safety,
   content rating questionnaire, target audience (18+), news app (no), government app (no).
6. **Privacy policy URL:** publish `docs/privacy.md` at https://ditdahdeck.com/privacy (or link the GitHub
   file once the repository is public).
7. **Play App Signing:** accept it. You upload the `.aab` signed with your upload key; Google signs for users.
8. **Closed testing track → Create release →** upload `DitDahDeck-x.y.z.aab` → add testers (email list or a
   Google Group) → share the opt-in link. After 14 days with 12+ testers, **apply for production access**.

### Each later update
Bump the version, tag, wait for the release build, upload the new `.aab` to the Production track.
