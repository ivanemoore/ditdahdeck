# Google Play readiness

Notes for putting the DitDahDeck Android app on Google Play. Nothing here has been submitted. Today the app is installed from the APK on the GitHub releases page.

Check each point against the current Play Console forms before you submit. Google changes the policies and the wording of the forms often.

## 1. Foreground service declaration

DitDahDeck targets Android 17 (API 37), so every foreground service type needs a declaration in Play Console (**App content → Foreground service permissions**). The form asks for a description, what the user loses without it, and a video link.

The app has one service, `RigService`. It runs only after the user turns on **Settings → Display → Phone → Keep running with the screen off** and then connects a radio, starts an activation or starts listening on the Digital screen. While it runs, it shows a notification with **Log**, **Spot me** and **Stop** buttons.

### connectedDevice (`FOREGROUND_SERVICE_CONNECTED_DEVICE`)

- **Use case to pick:** "Interacting with external devices" (USB or Bluetooth).
- **Description to paste:**
  > DitDahDeck controls an amateur radio transceiver connected over USB or a Bluetooth serial adapter (CAT control). While the user operates the radio in the field (for example during a Parks on the Air activation), the service keeps the link to the radio open when the screen is off. It reads the frequency, mode and meters, keeps the log in step, and lets the user log contacts from the notification. The service starts only after the user connects to the radio, and stops when they disconnect or press Stop in the notification.
- **Impact if deferred or interrupted:** The link to the radio drops when the screen turns off. The log loses the frequency and mode, and the operator has to reconnect the radio by hand in the middle of operating.

### microphone (`FOREGROUND_SERVICE_MICROPHONE`)

The app adds this type only when `RECORD_AUDIO` is granted (Android 11+). The "microphone" here is the radio's receive audio coming in over USB, not the phone's own microphone.

- **Use case to pick:** "Background audio access" (or the closest audio-capture choice).
- **Description to paste:**
  > The radio sends its received audio to the phone over USB. DitDahDeck decodes digital amateur radio signals (FT8, CW, PSK and others) from that audio and logs the stations it hears. The service keeps decoding while the screen is off, so a station that answers the operator is still logged. Decoding starts only when the user presses Listen on the Digital screen, and stops when they press Stop.
- **Impact:** Decoding stops when the screen turns off. Calls answering the operator are missed, so contacts go unlogged.

### Video shot list (one video can cover both types; about 60 to 90 seconds; unlisted YouTube link)

1. Open DitDahDeck and show **Settings → Display → Phone → Keep running with the screen off** turned on.
2. Plug the radio into the phone by USB and tap **Connect**. Show the frequency updating.
3. Show the **DitDahDeck** notification appearing.
4. Turn the screen off, wait a few seconds, and turn the radio's VFO knob.
5. Wake the phone: the frequency changed while the screen was off. Tap **Log** in the notification.
6. Open the **Digital** screen and tap **Listen**: show decodes. Turn the screen off and on: decodes kept coming.
7. Tap **Stop** in the notification: the notification goes away and the service stops.

## 2. Battery optimization (`REQUEST_IGNORE_BATTERY_OPTIMIZATIONS`)

This permission is restricted on Play, and apps outside Google's list of allowed use cases can be rejected. DitDahDeck asks for it once, on the first background start, and there is also a button in Settings → Display → Phone.

- **For the APK builds** (installed from GitHub releases), keep it as is.
- **For a Play build, the safer choice:** remove the permission from `AndroidManifest.xml`. `askBatteryExempt()` already falls back to opening Android's battery optimization list (`ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS`), which needs no permission. The user then picks DitDahDeck in the list and chooses "Don't optimize".

## 3. Data safety form

DitDahDeck has no server and no account. It has no analytics, ads or crash reporting.

| Question | Answer |
|---|---|
| Does the app collect or share user data? | **Yes**, for location and app data sent to the services the user sets up (below). The form counts data that leaves the device for a third party. |
| Location | **Approximate and precise**. Used to fill the grid square and suggest nearby parks. Sent only when the user posts a spot or uploads a log (the grid square is part of it). Not shared for ads. Optional. |
| Personal info | **Name, user IDs** (call sign). Sent to the spotting and logbook services the user enables (POTA, SOTA, QRZ, Club Log, LoTW, eQSL, World Radio League). Optional, and the user starts it. |
| App activity / other | The QSO log, uploaded only to the logbooks the user enables. |
| Audio | **No collection**. Radio audio is decoded on the phone and never sent anywhere. |
| Encrypted in transit | **Yes** (HTTPS). Exception: PSK Reporter and the local Wi-Fi radio link (UDP), which the user turns on. Check "No" if the form insists on all traffic. |
| Can users ask for deletion? | Data stays on the phone, so deleting the app or clearing the log deletes it. Data sent to third-party services is deleted through those services. |

Also required: a **privacy policy URL**. It can be a short page saying the above. A page in the repo served from GitHub Pages works once Pages is on.

## 4. Permissions and what each is for

| Permission | Why | Asked when |
|---|---|---|
| INTERNET, ACCESS_NETWORK_STATE | Spots, lookups, maps, uploads | Install |
| CHANGE_WIFI_MULTICAST_STATE, ACCESS_WIFI_STATE | Finding radios and companion apps on the local Wi-Fi (UDP) | Install |
| RECORD_AUDIO, MODIFY_AUDIO_SETTINGS | Radio receive audio over USB for decoding; saying a call sign | First Listen, or first time the mic button is used |
| ACCESS_COARSE/FINE_LOCATION | Grid square from GPS; nearby parks | When the user taps "Use my location" or opens Activate with suggestions on |
| BLUETOOTH_CONNECT (+ legacy BLUETOOTH/ADMIN ≤ Android 11) | Bluetooth serial adapter for CAT | When the user picks an adapter |
| POST_NOTIFICATIONS | Keep-running notification, spot alerts, contest starting | First background start |
| FOREGROUND_SERVICE (+ CONNECTED_DEVICE, MICROPHONE) | See section 1 | No prompt |
| WAKE_LOCK | Keeps the CPU and Wi-Fi awake while the service runs | No prompt |
| VIBRATE | Haptics (logged QSO, tuning steps, PTT) | No prompt |
| REQUEST_IGNORE_BATTERY_OPTIMIZATIONS | See section 2 | Once, on first background start |

USB host access needs no permission entry. Android asks per device, and the `USB_DEVICE_ATTACHED` filter lets the app open when the radio is plugged in.

## 5. Other things the console asks for

- **App signing:** Play App Signing with an upload key. The current release keystore can become the upload key. Keep it out of git (`.gitignore` already covers `*.jks`, `*.keystore` and `android/keystore.properties`).
- **Target audience:** 18+ or 13+ (licensed radio operators). Not for children.
- **Content rating:** questionnaire, "Utility". No user-generated content shared inside the app. Spot comments go to POTA and SOTA, not to other users of the app.
- **Ads:** none.
- **News app:** no. **Health apps:** no. **Financial features:** none.
- **Government app:** no.
- **Store listing:** short description (80 characters), full description, at least 2 phone screenshots (the How-to pictures in `docs/howto` are a start), 512×512 icon, 1024×500 feature graphic.
- **Testing track:** new personal developer accounts must run a closed test with at least 12 testers for 14 days before production. A radio club is a good source of testers.
- **License:** GPL-3.0. Publish the source link in the description to meet the license.

## Updates install over each other only within one channel
Play App Signing signs what Play delivers with Google's app signing key; the `.apk` on GitHub (and test builds from
the workflow) are signed with our upload key. Android only installs an update signed with the same key as what's
installed, so a Play copy and a GitHub copy can't replace each other (Dec 2026: beta.5 from Play wouldn't install over
a GitHub test build until it was uninstalled). Within a channel it just works: every Play release installs over the
last Play one, every GitHub `.apk` over the last `.apk` (versionCode always goes up: it comes from package.json).

To test new builds on a phone that has the Play version, send them through Play too: upload the `.aab` to the
**Internal testing** track (available to listed testers within minutes, installs over the Play copy). Not
**Internal app sharing**: Google re-signs those with a different key again. The workflow could upload to Internal
testing by itself with a Play service account (a JSON key as a repository secret); not set up yet.
