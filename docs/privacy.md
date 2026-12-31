# DitDahDeck privacy policy

_Last updated: December 2026_

DitDahDeck is an amateur radio app. It is written by Ivan Moore (K7STY). The developer does not collect, receive or
store any of the data you put in the app. The one thing that reaches the developer is the anonymous usage report
described below, and only if you say yes to it.

## What stays on your device
Your log, settings, callsign, grid square, activation references and any keys or passwords you enter
(QRZ, Club Log, World Radio League, eQSL, LoTW, HOTA, Spothole, Spotted Ham, PARC, Tiles…) are stored only on your device.
Uninstalling the app removes them.

- **Log backups** (computer app) are ADIF files written to a folder you choose on your own computer (Documents/DitDahDeck
  Backups unless you pick another). If that folder is in iCloud Drive or Dropbox, that service keeps a copy.
- **Errors** the app runs into are kept in a list on your device for bug reports. The **diagnostics report** is a
  file saved where you choose (or copied to the clipboard); it leaves out passwords, API keys and email addresses, and it
  goes nowhere unless you send it yourself. **Rig ▾ → Check controls** keeps its results on your device; **Send radio
  report** opens a GitHub issue form with them filled in, which is sent only if you submit it there.
- **Maps** you view, and areas you save for offline use, are kept on your device so the map works without signal.
  Saved areas are deleted a week after their activation or trip.

## Sync between your devices (only if you turn it on)
With **Sync with Google Drive** on, your log, settings (not the radio-specific ones) and saved lists are kept in a
hidden DitDahDeck folder in **your own** Google Drive, so your other devices can read them. DitDahDeck can only see
that folder, not the rest of your Drive, and the developer can't see it at all. If you also turn on syncing
passwords and API keys, they're locked with a passphrase you choose before they leave the device; the passphrase
stays on your devices. Turning sync off stops it on that device; you can delete the folder's contents in Google Drive
→ Settings → Manage apps → DitDahDeck → Delete hidden app data. Exported **settings files** are saved where you
choose; passwords go in them only if you tick that, and then locked with your passphrase.

## Anonymous usage reports (only if you say yes)

When the app first opens it asks whether it may send a short report once a day. If you say yes, it sends:
- a random install id made on your device (not linked to you, your callsign or your Google account),
- the app version, Mac/Windows/Linux/Android/web, and computer, phone or tablet,
- your radio model (for example FT-710 or QMX),
- which features you opened and which modes you logged in that time (from a fixed list, for example "Activate
  screen", "CW practice", "FT8"),
- which services are set up, as yes or no only (for example "QRZ logbook", "Sync"), never their keys or passwords,
- roughly how many QSOs you logged: none, 1–9, 10–49 or 50 and over.
- how many QSOs you logged in each mode on that device since the last report (FT8 12, SSB 3…): numbers only, no
  calls, times, frequencies or anything else from the QSOs.

It never sends your callsign, grid or location, frequencies, the calls you worked, your log, or any key or password.
The report goes to a small server run by the developer on Cloudflare
([its code](https://github.com/ivanemoore/ditdahdeck/tree/main/server/stats)). Cloudflare works out the country
from the connection; the server keeps the country but not your IP address, and stores the install id only in a
hashed form. Daily reports are deleted after 90 days; after that only counts per day are kept. Totals are published
at [ditdahdeck.com/stats](https://www.ditdahdeck.com/stats.html), with countries shown only when at least 5
installs share one.

You can see the exact report and turn this on or off at any time in Settings → Advanced → Usage statistics. Each
device has its own setting and its own id; they aren't synced.

## Permissions
- **Microphone / audio input:** to hear your radio's receive audio for FT8, FT4, CW, PSK, RTTY, Olivia, Contestia, Feld Hell and
  WSPR decoding. Audio is processed on the device and never saved or sent anywhere (WSPR keeps each two-minute
  cycle in memory only long enough to decode it).
- **Location (optional):** only when you press a GPS button, to work out your Maidenhead grid square or find
  parks and summits nearby. Your location is not stored except as the grid square you choose to save.
- **USB:** to control your radio over its USB serial (CAT) connection.
- **Network:** to fetch spots and reference data and to send data to services you choose (below).

## Data sent to other services, only when you use them
DitDahDeck connects directly from your device to the services you turn on, using your own accounts:
- **Spotting:** POTA, HOTA (cqhota.app), Tiles on the Air, Spothole, DX clusters and, if you add its key, Spotted Ham
  (spottedham.com) — your callsign, frequency, mode, reference and comment when you spot yourself. Spot lists are
  downloaded from POTA, SOTA, WWFF, Spothole, cqhota.app, Spotted Ham and others.
- **Callsign lookup:** QRZ.com, HamQTH, HamDB, callook.info or Spothole (whichever you choose) receive the callsign you look up.
- **Logbooks:** QRZ Logbook, Club Log, World Radio League, eQSL and ARRL LoTW receive the QSOs you upload.
- **PARC Community** receives your self-spots and the PARC activation logs you upload.
- **Tiles on the Air** receives your self-spots (with your spot PIN) and the tile activations you send: the QSOs,
  the tile's position and the distance, elevation and bonuses you enter.
- **PSK Reporter** receives the stations you decode (FT8/FT4, and stations identifying themselves in PSK, RTTY or
  Olivia), with your callsign and grid, if you turn on reporting.
- **WSPRnet** receives the WSPR stations you decode, with your callsign, grid and frequency, if you tick Upload.
- **rigctld, FLRig and fldigi**, if you use them, are programs you run yourself, on this device or one on your own
  network: DitDahDeck connects only to the address you enter, to control the radio or send and receive text.
- **Maps** are loaded from OpenFreeMap (tiles.openfreemap.org), or from a tile server you choose. On devices that can't
  draw OpenFreeMap's maps (no WebGL), from OpenStreetMap's tile servers.
- **US Islands:** with USI among your programs, the apps download USI's island map from usislands.org once a
  month for Nearby. Nothing about you is sent.
- **Weather:** when you open a schedule within 16 days of its date, Open-Meteo (open-meteo.com) receives the
  place's latitude and longitude (rounded to about 100 m) to send back the forecast. Nothing else is sent.
- **Error reports**, if you turn on the offer and press **Report it**, open a page on GitHub with the error filled in;
  nothing goes until you submit it there yourself.

Each of these services has its own privacy policy. DitDahDeck sends them nothing beyond what is needed for the
feature you use.

## The website
The app has no Google Analytics. The website, ditdahdeck.com, uses Google Analytics to count visits, which pages are read and
which downloads are clicked. Google receives details such as your browser, device type, rough location and the page
that sent you. It uses cookies to tell a returning visitor from a new one, except in the EU/EEA, the UK and Switzerland,
where no analytics cookies are set. Advertising features are off. If your browser sends the Global Privacy Control
signal, Google Analytics isn't loaded at all; an ad blocker or
[Google's opt-out add-on](https://tools.google.com/dlpage/gaoptout) stops it too.

## Release announcements
When a new version is published, the project's own build on GitHub posts the release notes to the developer's blog
(k7sty.com) through Google's Blogger API, using the developer's own Google sign-in. It reads and writes nothing
else, and it never touches your Google account or your data: the app's Google Drive sync is separate and is described
above.

## Children
DitDahDeck is a tool for licensed amateur radio operators and is not directed at children.

## Contact
Questions: open an issue on the project's
[GitHub page](https://github.com/ivanemoore/ditdahdeck/issues), or email ivan@k7sty.com.
