<p align="center"><img src="docs/logo.svg" alt="DitDahDeck" width="520"></p>

<p align="center">
  <a href="LICENSE"><img alt="License: GPL-3.0" src="https://img.shields.io/badge/license-GPL--3.0-blue"></a>
  <a href="../../releases"><img alt="Latest release" src="https://img.shields.io/github/v/release/ivanemoore/ditdahdeck?include_prereleases&label=release"></a>
</p>

# DitDahDeck

Free, open-source rig control, spots, logging, FT8/FT4, CW and other digital modes for amateur radio, in the shack and in the park.
Works with the **Yaesu FT-710, FT-891, FT-991/991A, FTDX10, FTDX101D/MP, FTX-1, FT-817/818, FT-857 and FT-897**, **Xiegu G90, X6100, X6200, G106 and X5105**, **Kenwood TS-480, TS-590S/SG, TS-890S and TS-990S**, **Elecraft KX2, KX3, K3/K3S and K4**, **QRP Labs QMX/QMX+**, **(tr)uSDX**, the **Quansheng UV-K5 with the CEC firmware** (FT8) and **Icom IC-7300 / IC-705 / IC-7610 / IC-9700 / IC-7100**, **FlexRadio 6000/8000** (over the network), any radio **Hamlib rigctld** or **FLRig** can drive (also over the network), plus any radio without CAT (a handheld, say) set up by hand, on a Mac, Windows or Linux computer and on Android.

This exists because I wanted something that worked for me with the things I wanted it to have.  There are some things that I haven't seen elsewhere and a lot of things that everyone else is doing.  No real re-invention of anything here.  I put it up on github in case there are others that line up with what I like and use.  I personally have a FT-710 and a Xiegu G90 and a QMX on the way so those are the radios this will support to begin with. I have some ideas of other things I want to do but for now I'm focusing on these with primary on the FT-710 and G90.   

Expect it to have issues here and there.

**New here? Read the [How-To guide](docs/HOWTO.md)**: it walks through setup, hunting, activating, FT8, the
logbook and uploads, with screenshots. Quick question? See the **[FAQ](docs/FAQ.md)**.

<p align="center"><img src="docs/howto/05-digital.png" alt="DitDahDeck on the Digital (FT8) screen during a POTA activation" width="900"></p>

## Download
- **Mac:** the `.dmg` from [ditdahdeck.com](https://www.ditdahdeck.com/download.html) or the [releases](../../releases)
  (one file for Apple silicon and Intel).
  Drag DitDahDeck to Applications. The app isn't signed with an Apple Developer ID yet, so the first time macOS
  refuses to open it: go to System Settings → Privacy & Security and press **Open Anyway**.
- **Windows** has been used on the air with an FT-710 and **Linux** with a G90 (CAT control, FT8 receive and transmit, heard on PSK Reporter). Both are newer than the Mac version: please report problems.
- **Windows** (10/11, x64 or ARM): the installer from the same places. It isn't signed with a Microsoft certificate
  yet, so Windows may say "Windows protected your PC": press **More info → Run anyway**.
- **Linux** (x64, or ARM64 such as a Raspberry Pi 4/5): an AppImage or a .deb. Run
  `sudo usermod -aG dialout $USER` once (then log out and in) so the app can open the radio's USB port.
- **Android:** the `.apk` from the same places. Google Play is coming: it needs 12 testers first, so if you'd like to
  help, see [the download page](https://www.ditdahdeck.com/download.html#testers). Open the `.apk` on the phone or
  tablet and allow "install unknown apps" for your browser or file manager.
- **Web:** runs in Chrome or Edge for rig control and spots (no UDP logging or uploads).

| | What you get |
|---|---|
| **Computer app** (Mac, Windows, Linux) | USB serial, radio audio for FT8/FT4/CW/PSK/RTTY/Olivia/Hell/WSPR, UDP logging (PoLo, Log4OM…), spots, online logbook uploads, LoTW signing with TQSL |
| **Android app** | USB serial over OTG, radio audio, UDP logging to PoLo on the same device, spots, online logbook uploads |
| Web (Chrome) | rig control and spots only (browsers can't send UDP) |

## What it does
- **Rig control:** frequency, band, mode, VFO A/B, power, tuner, PTT (with a 3-minute safety release), live
  S/PO/SWR meters, a SPLIT indicator, and a **Rig ▾** panel with the radio's filters, noise reduction, notch, split
  and RIT/XIT. Profiles remember a radio's port, power and audio settings. Optional tuning on band change (at the
  lowest power, then the power goes back) and a power setting per mode for each radio. Band plans and digital
  frequencies for your IARU region, and a check before transmitting outside your band (and, with your licence set,
  outside your privileges: US, Canada, UK, New Zealand, Australia, Japan, Germany, South Africa, India, Brazil, France, Italy, Spain, the Netherlands, Poland, Belgium, Austria, Switzerland, Sweden, Denmark and Finland). **SWR sweep** with a NanoVNA (H4 or
  F V2, stock firmware or DipStick) over USB: SWR across a band, the best match and the 2:1 range, saved by antenna.
- **Spots:** POTA, SOTA, WWFF, HOTA, WWBOTA, LLOTA, Tiles on the Air, PARC, GMA, HEMA, DTMBA, JCC, DFCF, IIA, USI, Towers On The Air, WLOTA, ARLHS, WCA, BOTA, PPOTA and more through
  [Spothole](https://spothole.app), plus DX cluster/RBN and [Spotted Ham](https://www.spottedham.com/). Duplicate spots from different sources are merged.
  Click a spot to tune the radio and fill in the log bar (and **↩ Back** to return where you were). Filters (including
  "references I haven't worked" for every program, marked NEW PARK, NEW SUMMIT… in the list, and "other activators"
  for park-to-park), alerts, a band map and a map view with day and
  night (greyline). A **solar flux / K-index** pill shows band conditions at a glance. New spots are marked
  as they appear and busy ones (spotted by several people) stand out; alerts can be **spoken** (call, park, band,
  mode).
- **Logging:** a log bar that's always there, callsign lookup (QRZ, HamQTH, HamDB, Callook, Spothole), a local
  log, UDP logging in the WSJT-X format (Ham2K PoLo and others), and uploads to QRZ, Club Log, World Radio
  League, eQSL and LoTW, or hold them for review first. Your QSOs in QRZ, LoTW and Club Log can be downloaded into
  DitDahDeck too. **Undo** (or Cmd/Ctrl+Z) after logging, editing or
  deleting. LoTW and eQSL confirmations are checked by themselves, and **Still to confirm** lists the countries,
  states and grids you've worked but not had confirmed.
- **Sync between devices** (optional): your log and settings the same on your computer, phone and tablet, through a
  hidden folder in your own Google Drive. Passwords and keys can sync too, locked with a passphrase only you know.
- **Goals and streaks:** "10 new parks this month", "all states on 20 m CW", countries, grids, with a strip above
  the spots and a count of days in a row you've hunted.
- **Logbook:** your log plus imported ADIF files, with columns you choose, date separators, filters (dates,
  current activation, program, reference, band, mode), duplicate finding, per-row editing, multi-select actions (including putting contacts in an activation afterwards),
  distance, and the QSOs drawn on the map beside it. Click a callsign for its page: callbook details, beam
  heading, their local time and every contact you've had with them. Optionally keep the radio's audio with each
  SSB / CW QSO, to play back from the logbook.
- **Rotator control:** Hamlib rotctld or a GS-232 controller; point the beam at a spot or a call, short or long path.
- **Activating:** set what you're activating (n-fers welcome), self-spot (POTA, HOTA and Tiles directly, the
  others through Spothole or a DX cluster, and also to Spotted Ham with its API key), Re-spot (as is, or with a new frequency, band, mode or comment) and QRT, a full-screen
  **Activate** page for pile-ups, **Schedules** (your planned activations for any program: where you'll set up from
  the reference, GPS or a grid, sun times, the weather forecast with warnings (storms, gusts, rain, heat, cold), a thunderstorm warning during the activation, the
  bands likely open through your time slot, satellite passes,
  frequencies and a spot comment, posted to Spothole with your key and the program's own site a click away),
  **Trips** (the references of every program you could activate along a drive and at the destination, on a map,
  with arrival times, the drive split into travel days each way, Active trips listed in Schedules, and export to
  Google Maps or GPX), a
  **P2P** count of other activators on the air, an **activation summary** card
  after QRT (QSOs, a map of your contacts, bands, modes, time on the air) to save as a picture, and activation log
  files in each program's own format (Tiles on the Air logs are sent straight from the app).
- **FT8 / FT4 / MSK144 / Q65:** built-in decoder and transmitter (MSK144 for meteor scatter and Q65 for weak-signal VHF), auto-sequencing, Hound mode for DXpeditions, CQ with the program word (CQ POTA),
  hunting with auto-call (including activators at references you haven't worked), Band activity filters (new DXCC,
  new grids, new on this band, activators, new references, hide worked), a Waiting list so everyone who calls gets worked, automatic logging, a power
  check before transmitting, **Find spot** to find an open lane (by hand or automatically every few minutes), and a GridTracker-style call roster (call, grid,
  country, state, signal, age, and whether they heard you on PSK Reporter).
- **CW:** keyboard sending (through the radio's memory, by keying a line on the second USB port, or, for radios with no
  CW over CAT, as a keyed audio tone with no cable), macros,
  Enter-sends-message, and a CW decoder that follows fading signals and keeps each station's speed apart in a QSO. **CW practice:** record real QSOs off the air and replay them to copy
  along, or work one side yourself with a paddle, key, MIDI adapter or your keyer's sidetone, without transmitting;
  LICW lessons, a warm-up on your weakest characters, made-up QSOs (also with stations from your own log), and
  recordings you can export and import.
- **JS8 built in:** decodes and sends JS8 (JS8Call's mode) in Normal, Fast, Turbo and Slow: band activity, calls
  heard, CQ, heartbeats, directed commands (SNR?, GRID?, 73…) and free text, compatible with JS8Call; optional
  automatic replies to SNR?/GRID?/INFO?, a second speed decoded at once, PSK Reporter spots and one-click logging.
- **Keyboard modes and WSPR:** the Digital screen also reads and sends PSK31/63/125, RTTY (45.45–75 baud,
  170–850 Hz shift), Olivia (4/125 to 32/1000), Contestia, MFSK16/32, THOR and Feld Hell, **SSTV** pictures (Robot,
  Martin, Scottie and PD modes, kept in a gallery), every other fldigi mode through a running fldigi, a WSPR beacon, and a WSPR decoder that lists
  everything heard each two-minute cycle (with optional WSPRnet upload). The Band menu knows each mode's usual
  frequencies, clicking a callsign in received text fills in the log bar, and PSK Reporter gets keyboard-mode
  stations too.
- **Satellites:** with a 2 m / 70 cm radio (such as a UV-K5 set up as "Other radio"), FM satellite passes over your
  grid with the Doppler-corrected frequencies to dial, where to point, and a sky track.
- **In the field:** a theme that switches on by itself after dark (a dim, warm **Dusk** or the red **Night**, with optional darkening), automatic daily log backups (computer app, with an optional second copy in iCloud Drive or another synced
  folder), reconnecting by itself when the radio's USB connection drops, map tiles kept for use without signal, the radio's supply
  voltage with a low-battery warning (FT-710 and Icom; the G90 and QMX when their firmware offers it), and ☀︎ Sunlight mode (bigger text, higher contrast for outdoors).
- **Contest mode in every mode:** a serial number that counts up, a dupe check and the exchange logged; contest keys on
  F1–F8 for CW, what to say on SSB, contest macros on RTTY and the other keyboard modes.
- **Getting started and help:** a first-run setup (callsign, grid, radio, audio), keyboard shortcuts you can change,
  a reminder when the log hasn't been backed up or synced for two weeks, an optional offer to report an error as a
  GitHub issue, and a diagnostics report for bug reports (Settings → Advanced), with passwords and keys taken out.
- **Also:** a waterfall strip (zoom, kept centred on your frequency), JS8Call/WSJT-X companion logging, statistics (programs,
  states by band and mode, DXCC, grids, events such as 12 Days of Christmas), a calendar of contests and
  operating events (exchange, bands, sign-up and logging for each), special-event tracking, offline callsign database, and miles or kilometres.

## Radio notes
- **FT-710:** use the **Enhanced** COM port for CAT; **CAT-1 RATE** must match DitDahDeck's baud rate (default
  38400). For FT8 set **DATA MOD SOURCE** to USB (rear). For CW keyed on the second (Standard) port, set the radio's
  **PC KEYING** to the same line chosen in Settings → Radio → CW sending (DTR or RTS). FT8 and CW have been used on the air with the FT-710.
- **Other Yaesus:** the FT-891, FT-991/991A, FTDX10, FTDX101D/MP and FTX-1 work like the FT-710 (Enhanced COM port,
  CAT RATE to match). The FT-817/818/857/897 use the older binary CAT: tuning, mode, PTT and meters; power is set on
  the radio.
- **Icom (IC-7300, IC-705, IC-7610, IC-9700, IC-7100):** CI-V over USB at each model's usual address; CI-V USB Echo
  Back off, DATA MOD set to USB for FT8. Keyboard CW through the radio's keyer (break-in turned on if it's off),
  CW pitch, and the voice memories T1–T8 for the voice keyer.
- **FlexRadio 6000/8000:** over the radio's own network API (port 4992): frequency, mode, transmit, power, ATU and
  CWX keyboard CW on the transmit slice. Audio through SmartSDR DAX or the rear jacks; no S-meter.
- **Xiegu G90:** CAT on the COMM port (CI-V 0x70, 19200 baud). It has no CW-text CAT command and needs an
  audio interface (e.g. Digirig) for FT8. Turn it on before pressing Connect.
- **Xiegu X6100 / X6200** (CI-V 0xA4, CAT and audio over USB), **G106 and X5105** (0x70).
- **Kenwood TS-480, TS-590S/SG, TS-890S, TS-990S:** Kenwood CAT (the TS-590/890/990 over USB with a sound card;
  the TS-480 over its RS-232 port with an audio interface). FT8 uses the data mode (DA1 / USB-DATA) and transmits
  the USB audio (TX1). Keyboard CW through the radio's keyer, tuner start, power. The TS-990S is worked on its MAIN band.
- **Elecraft KX2, KX3, K3/K3S, K4:** Kenwood-style CAT; FT8 uses DATA A. The K3S and K4 have USB sound cards; the
  KX2, KX3 and K3 need an interface on their audio jacks. Keyboard CW through the radio's keyer, ATU tap, power.
- **QRP Labs QMX/QMX+:** one USB cable gives CAT and a sound card. Power follows the supply voltage.
- **Quansheng UV-K5 with KD8CEC's CEC firmware:** FT8 on 2 m and 70 cm (10 m and 6 m with an external filter), and a WSPR beacon. The radio makes the signal from the tones DitDahDeck sends over its serial line (an AIOC gives that and a sound card for receive); no DigiManager needed.
- **(tr)uSDX:** CAT over its USB port at 115200 baud (38400 before firmware 2.00t). It has no sound card: connect
  its audio jacks to the computer or an interface for FT8. No CAT command for CW text or power.
- **Hamlib rigctld / FLRig:** enter the host and port (4532 / 12345) of a running rigctld or FLRig, on this computer
  or the network. Audio comes from a sound card on this device.
- **Pebble HF:** no CAT in its firmware; use Other radio → Fill in for Pebble HF (VOX for digital modes).

The [How-To guide](docs/HOWTO.md#3-set-up-your-radio) has the details.

## Confirmed on the air
- **Radios:** the FT-710 and the G90.
- **Computers:** the Mac app; Windows 11 with the FT-710 and Linux with the G90 (CAT, FT8 receive and transmit).
- **Android with the G90:** FT8 and FT4 QSOs (the FT8 one logged, uploaded and synced by itself), RTTY and PSK31 heard on
  PSK Reporter, a JS8 heartbeat answered, and CW by audio tone.
- **FLRig** from the desktop app: CAT control, JS8 and RTTY (needs a version newer than 1.0.0-beta.5).
- **Log uploads:** QRZ, LoTW, World Radio League, eQSL and Tiles on the Air.
- **Also:** keyboard CW on the FT-710, and Feld Hell from the Mac.

## Not yet confirmed on real hardware
- Every radio other than the FT-710 and the G90. Their drivers were written from the makers' CAT documentation, Hamlib or
  FlexRadio's API and tested against simulators. Using one?
  [Send a radio report](https://github.com/ivanemoore/ditdahdeck/issues/new?template=radio_report.yml).
- Hamlib rigctld (tested against a simulator).
- Find my radio (tested against simulated radios and a simulated serial port).
- The G90 power and S-meter scales, the FT-710 meter calibration, and the FT-710's Contour and Auto notch controls (the
  rest of its Rig ▾ panel passed Check controls, Dec 2026).
- Olivia over the air (decoded between two radios on the bench), and Contestia, WSPR and the fldigi bridge (tested against
  generated signals with noise). WSPR decoding is a little less sensitive than WSJT-X (about −25 dB against −28 dB).
- Club Log, WSPRnet and Spotted Ham uploads, and downloads from QRZ, LoTW and Club Log, against the live services.
- The supply voltage on the G90 and QMX (undocumented: tried on connect, shown only if the radio answers) and the FT-710's
  (meter 8, scaled the way Hamlib does).
- The computer app's backup folders and diagnostics Save dialog, and reconnecting after a USB drop on a computer
  (tested on Android before).
- Satellite pass times and Doppler figures (checked against SGP4 test cases, not yet worked on the air).

**Known limits on Android:** some phones drop the radio's USB connection while its audio is streaming, and the FT-710
gives almost no power when Android sends FT8 audio through its built-in USB sound card (receive works; use an interface
such as a Digirig on the DATA jack). See [Troubleshooting](docs/HOWTO.md#15-troubleshooting).

## Future features
FT2 and JTTY are on hold for now; [docs/FUTURE.md](docs/FUTURE.md) explains why and lists other ideas.

## Build it yourself
Needs Node.js **24 or newer**.
```
git clone https://github.com/ivanemoore/ditdahdeck.git
cd ditdahdeck
npm install
npm test         # all the test suites
npm run build && npm run test:browser   # browser checks (needs Chromium: npx playwright install chromium)
npm run test:layout   # layout at every screen size (after the build)
npm run test:macfit   # the desktop app at Mac window sizes (after the build; xvfb-run -a on Linux). See docs/QA-TESTS.md
npm run test:androidfit   # phones, a foldable and a tablet, with tap-target sizes (after the build)
npm run app      # build and run the computer app straight away
npm run mac      # or build the Mac DMG in release/ (npm run windows / npm run linux for the others)
```
**Android:** install Android Studio, then `npm run android:sync` and `npm run android:open`, and press Run. Or let
GitHub build it: Actions → Build DitDahDeck → Run workflow builds the APK and the Mac, Windows and Linux apps (every
push only runs the tests and the web build). [docs/PUBLISHING.md](docs/PUBLISHING.md) covers releases and signing.

## Project layout
```
src/radio/          radio interface; FT-710 (Yaesu CAT), G90 (CI-V), QMX and (tr)uSDX drivers
src/transport/      Web Serial, Android USB and simulated radios
src/ft8/            FT8/FT4 audio engine, message sequencer, hunting, the Digital screen
src/digi/           CW decoder, PSK31/63/125, RTTY, Olivia/Contestia, Feld Hell, WSPR beacon and decoder
src/ui/             page markup, Digital-screen strip, setup, backups, logbook pages, dialogs
src/audiohub.ts     one shared radio audio input for FT8, the waterfall and the decoders
src/spots/          Spothole/POTA/HOTA sources, filters and merging, self-spotting
src/log/            QSO model and ADIF, imported history, logbook filters, statistics
src/lookup/         callsign lookup services
src/net/            WSJT-X UDP protocol, online logbook uploads and downloads, PARC, Tiles
src/sync/           sync between devices through Google Drive
src/ui/             callsign page, statistics, calendar, draggable borders
src/platform.ts     web / computer (Electron) / Android differences
electron/           computer app shell (Mac, Windows, Linux)
android/            Android app (Capacitor) with USB serial and UDP plugins (Java)
tests/              npm test
docs/               How-To guide and screenshots, publishing, privacy
website/            ditdahdeck.com (built with the guide by scripts/build-site.mjs)
server/stats/       the anonymous usage statistics server (Cloudflare Worker)
```

## Contributing and support
Bug reports, ideas and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md). Privacy: see
[docs/privacy.md](docs/privacy.md) (short version: everything stays on your device, except what you choose to
send: spots, uploads, sync to your own Google Drive, and an anonymous usage report if you say yes).

## License
DitDahDeck is free software under the [GNU General Public License v3.0 or later](LICENSE). It includes the
[ft8ts](https://www.npmjs.com/package/@e04/ft8ts) FT8/FT4 decoder (GPL-3.0), a port of
[JS8Call](https://github.com/js8call/js8call)'s JS8 encoder, decoder, message format and word list (GPL-3.0; Jordan
Sherer KN4CRD, Allan Bazinet W6BAZ and contributors), Leaflet (BSD-2-Clause) and
Ham2K's callsign libraries (MIT), MapLibre GL JS (BSD-3-Clause) and maplibre-gl-leaflet (ISC). Maps from
[OpenFreeMap](https://openfreemap.org), © [OpenMapTiles](https://openmaptiles.org), data © OpenStreetMap contributors.

## Logo
The DitDahDeck mark is a Morse straight key sending radio waves, with **D** in Morse (dah-dit-dit) underneath.
Files: `public/icon.svg` (app icon), `docs/logo.svg` (wordmark for dark backgrounds) and `docs/logo-light.svg`
(for light backgrounds).

---
Copyright © 2026 Ivan Moore.
