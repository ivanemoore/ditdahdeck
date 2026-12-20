<p align="center"><img src="docs/logo.svg" alt="DitDahDeck" width="520"></p>

<p align="center">
  <a href="LICENSE"><img alt="License: GPL-3.0" src="https://img.shields.io/badge/license-GPL--3.0-blue"></a>
  <a href="../../releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/ivanemoore/ditdahdeck"></a>
</p>

# DitDahDeck

Free, open-source rig control, spots, logging, FT8/FT4 and CW for amateur radio — in the shack and in the park.
Works with the **Yaesu FT-710**, **Xiegu G90** and **QRP Labs QMX/QMX+**, on a Mac and on Android.

This exists because I wanted something that worked for me with the things I wanted it to have.  There are some things that I haven't seen elsewhere and a lot of things that everyone else is doing.  No real re-invention of anything here.  I put it up on github in case there are others that line up with what I like and use.  I personally have a FT-710 and a Xiegu G90 and a QMX on the way so those are the radios this will support to begin with. I have some ideas of other things I want to do but for now I'm focusing on these with primary on the FT-710 and G90.   

Expect it to have issues here and there.  

## Download
- **Mac:** download the `.dmg` from the [latest release](../../releases/latest) (Apple silicon: `arm64`, Intel: `x64`).
  Drag DitDahDeck to Applications. The first time, macOS refuses to open it (it isn't from the App Store): go to
  System Settings → Privacy & Security and press **Open Anyway**.
- **Android:** from Google Play (coming soon), or the `.apk` on the [latest release](../../releases/latest).
- **Web:** runs in Chrome or Edge for rig control and spots (no UDP logging).

| | How | What you get |
|---|---|---|
| **Mac app** | Electron | USB serial, radio audio for FT8/CW, UDP logging to PoLo etc., spots, LoTW signing via TQSL |
| **Android app** | Capacitor | native USB serial over OTG, radio audio, UDP logging to PoLo on the same device, spots |
| Web (Chrome) | `npm run dev` | rig control and spots; **no UDP** (browsers can't send UDP) |

## Contributing and support
Bug reports, ideas and pull requests are welcome — see [CONTRIBUTING.md](CONTRIBUTING.md). Privacy: see
[docs/privacy.md](docs/privacy.md) (short version: everything stays on your device).

## License
DitDahDeck is free software under the [GNU General Public License v3.0 or later](LICENSE). It includes the
[ft8ts](https://www.npmjs.com/package/@e04/ft8ts) FT8/FT4 decoder (GPL-3.0), Leaflet (BSD-2-Clause) and
Ham2K's callsign libraries (MIT). Map tiles © OpenStreetMap contributors.

## The screen
Everything is on one screen:
- **Rig bar (top):** frequency (scroll, drag or tap digits; ↑/↓ tune and ←/→ step on the Mac), band, mode,
  live S / PO / SWR meters, power, Tune and PTT. VFO A/B is under **Rig ▾**.
- **Spot filters:** programs, CW/SSB/DATA, band ("Rig's band" follows the radio), age, call/ref search.
  Map, CW and Logbook toggles sit at the right.
- **Spots table:** age, call, frequency, mode, program, ref, park/summit name, location and distance from your
  grid. Click a column to sort. Click a row to tune the radio, set the mode and fill in the log bar. ✕ hides a
  station for the session. Stations you've already worked today are struck through.
- **Map (toggle):** spots colored by program (click a dot to tune), your QTH, and a band × continent activity
  grid underneath (click a cell to filter that band).
- **CW strip:** appears on its own when the radio is in CW, or with the CW button. Type to send, plus macros and speed.
- **Log bar (bottom):** call, info (operator, park, location, distance and bearing, "worked before"), their
  program and ref, frequency, mode, sent/received RST and UTC time. Frequency, mode and time follow the radio
  and the clock until you change them. Press Enter to log, Esc to clear, and / or c to jump to the call field.
- On a phone: the frequency is up top, spots show as cards, the map is a strip above the list, and the log bar
  is pinned to the bottom.

## Settings extras
- **Grid:** 📍 GPS sets your grid from the device's location (6 characters, e.g. DM43gl). When a reference you're
  activating is in a different grid from yours, Settings shows it with a **Use** button. If you save without
  changing it, DitDahDeck asks whether to update your grid.
- **Display:** separate text sizes for the interface, the spot list, the log bar and the frequency, plus the
  font (System, Rounded or Monospace). It previews live, and Cancel restores the previous settings.
- **Filters:** **Programs ▾** is a dropdown: tick as many programs as you like, or choose All programs.
  **+ DX**, CW, SSB and the individual data modes (FT8, FT4, RTTY, PSK, JS8, plus any others seen in current spots)
  sit next to it.
- **Right pane:** **Map** and **Logbook** take turns in the right-hand pane. Click the active one again to hide the
  pane and give the spot list the full width.

## Callsign lookup
Type a call in the log bar and DitDahDeck looks it up after a short pause. It shows the name, QTH, grid, distance
and bearing, and saves NAME / QTH / STATE / CNTY / COUNTRY / GRIDSQUARE with the QSO. Choose the service in
⚙︎ Settings → Callsign lookup, with an optional fallback for when the first has no record:
- **QRZ.com:** your QRZ login. Full details need a QRZ XML Logbook Data subscription.
- **HamQTH:** free account, or an `hqk_` API key from your HamQTH account.
- **HamDB:** free, no account, USA & Canada.
- **Callook:** free, no account, USA.
- **Spothole:** free, no account, worldwide basics (default).
Results are cached on the device for 30 days, so repeat lookups work offline. Portable calls (K7STY/P, VE3/K7STY)
are looked up by their home call. **Test** in Settings checks your login against your own callsign.

## Location
📍 GPS tries a precise fix, then a quicker coarse one. A MacBook has no GPS chip: macOS locates it from nearby
Wi-Fi networks, so Wi-Fi must be on (it doesn't need to be connected) and Location Services allowed for DitDahDeck
(System Settings → Privacy & Security → Location Services). If there's still no fix, which is common in remote
parks, DitDahDeck asks for your location instead: type a grid square or coordinates, or click the map.

## What can I activate here?
In ⚙︎ Settings, **📍 What can I activate here?** takes a GPS fix, asks Spothole for every POTA, WWFF, SOTA, HOTA,
WWBOTA, LLOTA, GMA and HEMA reference within about 10 km, and adds your Tiles on the Air grid square. Each one
shows its distance. The ones you're clearly at are pre-ticked, using each program's own rule: parks within 2 km
of the park's listed point, HOTA within 500 m, summits within 200 m, and so on. **Use selected** fills in your
activation list and, optionally, your grid. Press Save to keep it.
Spothole only knows one point per park, not its boundary, so for big parks always check you're actually inside.

## Activating and self-spotting
In ⚙︎ Settings → *What I'm activating*, add every reference you're activating at once: POTA two-fers
(US-1061 + US-1062), POTA + HOTA + LLOTA, and so on. Leave it empty when you're hunting.
- Logged QSOs carry all of them: MY_POTA_REF is comma-separated for n-fers, MY_SIG / MY_SIG_INFO hold the first
  entry, and MY_SOTA_REF / MY_WWFF_REF are filled when present.
- **Spot me** (top bar) self-spots the current frequency and mode to each reference you tick:
  - **POTA** goes straight to pota.app, one spot per park. No key needed.
  - **HOTA** goes straight to cqhota.app with your *integration key* (cqhota.app → My account → Integration API key).
  - **SOTA, WWFF, WWBOTA, GMA, Tiles, LLOTA, HEMA** go through Spothole, which needs a Spothole API key from the
    spothole.app owner, because its public form uses a CAPTCHA. GMA also needs your GMA password, and Tiles your
    offline spot gateway PIN. Without a key, those references are shown greyed out.
- Keys and passwords are stored only on the device.

## What it does now
- **FT-710 CAT:** frequency, mode, bands with per-band memory, VFO A/B, PTT with a 3-minute auto-release, power, ATU, meters
- **Keyboard CW** with macros ({MYCALL} {CALL} {STATE} {PARK})
- **Quick log bar** (always visible): call, RST, their program and reference. Press Enter to log.
- **UDP logging, WSJT-X protocol:** each QSO is sent as *QSO Logged* (type 5) plus *Logged ADIF* (type 12),
  the same two messages WSJT-X sends, with a heartbeat every 15 s. Rig status (type 1) is optional.
  Default target: `127.0.0.1:2237`. Multicast such as `224.0.0.1` or `239.255.0.1` works too.
- **Local log backup** on the device, with an activation counter (10 QSOs), ADIF export, and re-send to the logger
- **Spots** via [Spothole](https://spothole.app) API v3 (program spots requested directly; then only new spots every 2 minutes, per Spothole's client guidelines): POTA, SOTA, WWFF, WWBOTA, LLOTA, Tiles on the Air, GMA, HEMA
  and more, plus DX/RBN if you want it. Filter by program, mode, band and age. Tap a spot to tune the radio,
  set the mode and fill in the log. It falls back to the POTA feed if Spothole is down.
  **History on the Air** spots come straight from the public cqhota.app API, polled at most once a minute
  (well under its 1-per-10-seconds guidance). Spots whose comment contains the word QRT are hidden,
  using the rule HOTA recommends for every program.

## Build the Mac app (on your MacBook)
Needs Node.js **24 or newer** (the LTS installer from nodejs.org).
```
cd rigdeck
npm install
npm run app      # build and run it right away
npm run mac      # or make a proper app: release/DitDahDeck-0.2.0-arm64.dmg
```
Open the DMG and drag DitDahDeck to Applications. The app isn't signed with an Apple developer ID, so the first time
you open it, right-click it and choose **Open**, or go to System Settings → Privacy & Security → **Open Anyway**.

## Build the Android app
**Easiest: let GitHub build it.** Push this folder to a GitHub repository. The included workflow
(`.github/workflows/build.yml`) builds the APK, the Mac DMG and the web version on every push. Download them from
the workflow run's **Artifacts** section. To install the APK on the tablet or phone, open it there and allow
"install unknown apps" for your browser or file manager.

**Or locally:** install Android Studio, then run `npm run android:sync` and `npm run android:open`, and press Run.

Plug the radio in with a USB-C OTG cable. Android asks which app should handle the device: pick DitDahDeck,
and allow USB access.

## Logging into Ham2K PoLo
1. In PoLo, turn on its WSJT-X / UDP listener on port 2237.
2. In DitDahDeck, open ⚙︎ → *Logging over UDP*: check **Send logged QSOs**, address `127.0.0.1` (PoLo on the same
   device) or your multicast group, port `2237`.
3. Set your call, grid, program and park in ⚙︎. Those fill MY_SIG / MY_SIG_INFO / MY_POTA_REF in the ADIF.

If PoLo ignores the packets, try setting **Client ID** to `WSJT-X`, in case it filters on that.

## FT-710 setup
- On the Mac the radio shows **two** serial ports. Pick the **Enhanced** COM port (CAT-1), usually the first.
- The radio's menu **CAT-1 RATE** must match DitDahDeck's baud rate (default 38400).
- **Keyboard CW** goes through one of the radio's CW memories (default memory 5, chosen in ⚙︎ → Radio):
  - On the radio, set that memory to **TEXT**, not MESSAGE, in the keyer menu (CW SETTING → KEYER). If it's
    left on MESSAGE, the radio refuses the text and DitDahDeck tells you so.
  - The radio must be in CW mode. DitDahDeck turns BK-IN on for you, because the FT-710 won't transmit a memory
    without it.
  - DitDahDeck loads the text with `KM5…};` and plays it with `KYA;`. Yaesu numbers the text memories 6–A for
    playback; 1–5 mean something else.
  - The memory you choose is overwritten, so don't pick one that holds a message you want to keep.
- **CW keying on the second port** (⚙︎ → Radio → CW sending → DTR or RTS): DitDahDeck makes the dots and dashes and
  keys a line on the radio's **Standard COM** port (the second port). On the radio, set **PC KEYING** (CW settings)
  to the same line (DTR or RTS). Use CW mode; DitDahDeck turns break-in on. Speed follows DitDahDeck's WPM. Choose
  the port in Settings (Find ports fills the list) or when you first send CW.

## Xiegu G90 setup
- In ⚙︎ → Radio choose **Xiegu G90**. Baud changes to 19200 and stop bits to 1.
- Plug the CAT cable into the **COMM** port on the display head. DitDahDeck uses CI-V address 0x70.
- Rig control covers frequency, mode (LSB/USB/CW/CW-R/AM), power 1–20 W, PTT, the tuner, A/B and the meters.
- The G90 has no CAT command for sending CW text, so the CW keyboard is turned off while it's connected.
- Polling while the G90 is still powering up can push it into firmware-update mode. To avoid this, DitDahDeck
  slows its polling when the radio stops answering. Turn the radio on first, then press Connect.
- For FT8 the G90 needs an audio interface (for example a Digirig) on its audio jacks. DitDahDeck keys the radio
  over CI-V.

## Radio settings (CAT port and audio)
Settings → Radio holds everything about the radio: model, CAT port, baud, and the audio from/to the radio (used by
FT8/FT4, PSK31, WSPR, the voice keyer and the Waterfall strip). **CAT port**: *Automatic* (default) uses the port
that worked last time and only asks if it's missing or doesn't answer; *Ask every time*; or pick a specific port
after **Find ports**. Profiles remember the port too.

## FT8 CQ and Hunt
**CQ** is a switch: green while calling CQ; click again to stop (a QSO in progress finishes, then no more CQs).
**CQ Program** sets the word in your CQ (e.g. POTA). Choosing a **Hunt** mode starts hunting right away (and
starts listening if needed); setting it back to Off stops picking new stations once the current QSO is done.
**Halt** stops transmitting, CQ and hunting. **Skip** gives up on the current station for a while (default 30 min,
Settings → Digital) and moves on; **Clear** empties the sequence so nothing is sent next. Band activity and My
activity list the newest at the bottom and each has a **Clear** button. On the Digital screen, clicking a spot on
the map asks whether to hunt that station (moving to its band's FT8/FT4 frequency if needed) instead of retuning.

## QRP Labs QMX / QMX+ setup
- In ⚙︎ → Radio choose **QRP Labs QMX / QMX+**. One USB cable gives the serial (CAT) port and a USB sound
  card. Pick the serial port when connecting, and the QMX sound card for FT8 audio.
- Frequency, mode, PTT, A/B, split and the meters (S, power, SWR) work over CAT. **Tune** runs the QMX's SWR
  mode for 3 seconds. Output power follows the supply voltage, so the power slider does nothing on the QMX.
- Keyboard CW goes into the QMX's 80-character text buffer (`KY`). Leave "TS-480 KY mode" off in the QMX's
  System menu.
- FT8, PSK31 and WSPR use USB mode with USB audio from the computer (DitDahDeck sets the audio source).

## Settings
Settings are split into tabs: Station, Radio, Digital, Spots & Alerts, Events, Logging, Display, and Field &
Advanced. DitDahDeck reopens the tab you used last.

## Spot Filters ▾
One menu next to Programs holds:
- **Modes**: CW, SSB and each data mode (FT8, FT4, JTTY, JS8, PSK, RTTY…). Tap modes to show only those.
- **Include DX cluster / RBN spots**.
- **Hide**: worked stations (this band today, today, ever on this band, or ever), worked parks/references, worked grids.
- **Only Show**: DX only, event stations only, watch list only (★: the calls, references and programs in
  Settings → Spots & Alerts).

Programs now include PARC, DXpedition, QRP, Satellite and Contest spots.

## Logging from a spot (@)
Every spot has an **@** button. It opens a Log QSO window filled in from the spot (call, frequency, mode,
program, reference, name, location), with the callbook filling in the rest. Edit anything, then **Submit** or
**Cancel**.

## Activate (pile-ups)
- **What I'm activating** can be set at the top of the Activate screen (same as ⚙︎ → Station); changes apply straight away.
**Activate** opens a full-screen activation view. Type the calls you hear (space or Enter between them) and they
line up on the left. Click one to work it, fill in the report and press **Log** (or Enter). It's ticked off and
the next one comes up. Fix a wrong call by typing over it, **Skip** ones that faded, or **Delete** them. Clicking
a logged call lets you correct its QSO. The count shows progress to 10 (POTA), 4 (SOTA) or 44 (WWFF). With the
check-partial list downloaded, typing part of a call suggests matches.

## Offline callsigns
Settings → Logging → Offline callsigns:
- **Download US database (FCC)** (Mac app): fetches the FCC weekly amateur license file (~170 MB) and keeps
  name, city and state for every active US licensee. Lookups use it when the internet or the callbook can't
  answer.
- **Save database file** / **Import database file**: move it to the phone.
- **Download check-partial list (SCP)**: ~50,000 active contest/DX calls for suggestions while you type.

## Logbook editing
Click any QSO in the logbook to correct it (call, time, frequency, mode, reports, reference, name…). QSOs already
uploaded to QRZ/Club Log/WRL need fixing there too.

## Heard me
On the map, **Heard me** shows who's reporting you (RBN and PSK Reporter). Pick 1, 3, 5, 15, 30 or 60 minutes; it
refreshes every minute and ⟳ refreshes now. (PSK Reporter itself is asked at most every 5 minutes, as it requests.)

## Power meter
Settings → Display → Power meter: watts or percent. Radios that report output (QMX) show measured watts; for the
FT-710 and G90 the meter reading is scaled to "PO full scale W" (default: the radio's maximum power), which you
can adjust to match a wattmeter.

## Map options
Settings → Display → Map: spots on/off and which modes, callsign labels, worked and/or not-worked grid squares,
your QSOs (today, this activation, all) and range rings. In Digital mode the map shows only spots for the
digital mode you're on.

## Events
⚙︎ → Events holds special-event operations: a name, dates, a callsign list (with `*` wildcards) and a goal.
Templates include 12 Days of Christmas, Bigfoot, 13 Colonies and W1AW portable. Station lists change every year,
so paste in the calls from the event's announcement. Spots from event stations get a tag like 🎄 3/12. Alerts
can sound when one you still need is spotted. Progress also shows in Awards.

## CW decoder
- Appears with the CW keyboard (radio in CW, or the CW button), just above the log bar — under the waterfall when
  that's open. It listens to the radio audio chosen in ⚙︎ → Radio (sharing the waterfall's audio when it runs).
- It decodes the tone at your CW pitch; **AFC** follows the strongest signal within about ±250 Hz. Click a signal in
  the waterfall to tune the radio to it. Speed is learned automatically (shown in WPM), and decoding pauses while
  you transmit. **Pause** stops listening; **Clear** empties the text.
- Works best on a clean signal through the radio's CW filter. Weak, fading or hand-sent signals will have errors.

## Waterfall strip, PSK31 and WSPR
**Waterfall** in the toolbar opens a full-width waterfall between the spots and the log bar. It's drawn from
the radio's receive audio (the FT-710 doesn't send its own scope data over CAT). Spots inside the passband are
marked on the scale. Click a signal to tune: in CW mode it lands on a 600 Hz pitch, and in SSB the click sets
the dial.
- **PSK31**: click a trace to read it (AFC follows the signal), type and press Enter to send, or use the macros.
  Callsigns in the received text can be clicked to fill the log bar.
- **WSPR beacon**: sends your call, grid and power on even minutes on the band's WSPR frequency, every cycle or
  1 in 3/5/10. **Heard me** lists who reported you in the last 2 hours (from wspr.live). DitDahDeck doesn't decode
  WSPR; use WSJT-X for that.

## JS8 and JTTY (companion apps)
JS8 and JTTY (the new keyboard mode in WSJT-X 3.2) run in JS8Call and WSJT-X. In ⚙︎ → Digital → Companion apps,
tick "Log what they log" and point the apps at DitDahDeck: WSJT-X UDP server 127.0.0.1 port 2238, JS8Call API UDP
127.0.0.1 port 2242. Their contacts then go into the DitDahDeck log and on to PoLo and your online logbooks. Only
one app can use a CAT port, so give WSJT-X/JS8Call the FT-710's second (Standard) COM port.

## World Radio League, eQSL and LoTW
- **World Radio League**: paste an API key from worldradioleague.com → Integrations → Developer API, press
  **Load logbooks** and pick the logbook QSOs go to (or leave "Default logbook"). Tick "Upload each QSO", or use
  Upload pending in the logbook. Logged QSOs show a **W** badge. Errors (bad key, no logbook, membership) are shown.
- **eQSL**: enter your eQSL username (callsign), password and, if your account has several QTHs, the QTH nickname.
  QSOs sent show **E**; **Download eQSLs received** marks received ones (green E).
- **LoTW**: logs are signed with your callsign certificate in ARRL's TQSL. On the Mac, press **Read from TQSL** to
  pick your station location and certificate callsign (add the certificate password only if you set one in TQSL).
  DitDahDeck then passes unsent QSOs to TQSL, and can do this every 30 minutes. On Android, use **Export unsent for
  LoTW** and sign the file with TQSL on a computer. **Download confirmations** uses your LoTW website login.
  Confirmed QSOs show an **L** badge.

## FT8
Press **Digital** in the toolbar (FT8 or FT4; the TX level and CQ word are on that screen). It takes over the whole screen below the rig bar, replacing the spots and the
log bar. **Spots** in the FT8 header takes you back.

- **Start** opens the radio's audio and starts decoding right away. The status line counts down to the first
  decode. Listening starts by itself on the Digital screen when the radio is connected (the audio device is chosen in ⚙︎ → Radio); if it starts late in a slot, the first decode comes at the end of the next slot.
- **Audio:** DitDahDeck tries to find the radio's USB audio on its own (FT-710: "USB Audio CODEC"). You can choose
  the input and output in ⚙︎ → FT8 (**Find devices** shows their names).
- **Band…** tunes the radio to the FT8 frequency and sets DATA-U (FT-710) or USB (G90).
- **Waterfall:** click it to set your Tx offset (red mark). The green mark shows your QSO partner.
- **Band activity** shows every decode, grouped by slot:
  - CQs are green, and messages to you are red.
  - Tags mark **NEW DXCC**, **NEW GRID** and activators (**POTA US-1061**, from the CQ word or the spot feed).
  - Stations you've already worked on this band today are dimmed.
  - Stations that match your hunt have an amber edge. The Band activity menu shows all decodes, **CQs only**, or **CQs and 73s** (stations calling CQ or finishing a QSO); stations calling you always show.
  - **Colours and notes:** each decode is coloured by the first matching category — calling me, new DXCC, new DXCC on this band, new grid, new grid on this band, activator, new callsign, worked on this band (B4), worked on another band (WKD), CQ, 73/RR73. Turn categories on or off and pick colours in ⚙︎ → Digital. Notes show NEW DXCC / NEW GRID, DXCC 20m / GRID 20m (new on this band), B4 20m and WKD.
  - **Callers wait in line:** when several stations answer your CQ (or call while you're in a QSO), DitDahDeck works the first and puts the rest in a **Waiting** line shown above Band activity; each is answered in turn when the current QSO ends. Click a name to move it to the front, ✕ to drop it. Stations that go quiet for 3 minutes, start a QSO with someone else or call CQ themselves leave the line. Turn it off in ⚙︎ → Digital.
  - **Custom hunt** (Hunt → Custom…): answer CQs matching any of: new DXCC / grid / callsign (ever or on this band), DX, activators, or your lists of callsigns (with * wildcards), countries, grids/fields and continents. Listed stations go first; optional skip of stations worked on this band and a minimum signal.
  - The station you're in a QSO with is shown on the map (pulsing marker and a line from your grid).
- **My activity** shows your transmissions, stations calling you, your partner's messages, auto-call
  decisions and every logged QSO.
- **Click any station to call it.** DitDahDeck picks the opposite slot and runs the standard exchange. If the
  station was already calling you, it picks up where they are.
- **CQ** sends `CQ <word> <call> <grid>`. The word is set in ⚙︎ → FT8:
  - **AUTO** (the default) uses the program you're activating, so you send CQ POTA when you're activating a
    park, and a plain CQ otherwise.
  - If you set a program word like POTA but aren't activating that program, DitDahDeck asks you to set what
    you're activating first. **Set what I'm activating…** opens Settings at the activations list, where
    "What can I activate here?" also works. You can also choose a plain CQ.
  - In CQ mode DitDahDeck works each caller, sends RR73 and goes back to CQ.
- **Logging is automatic.** Each completed QSO is logged through the normal path: local log plus UDP to PoLo,
  with your activation refs, the partner's grid, country and callbook details, and their park if they're
  spotted.
- **Hunt** chooses what to look for: Anyone, DX (other DXCC entities), Activators (any program or one in
  particular), New grids, or New countries. "New" is checked against your whole log.
  - With **Auto-call** on, DitDahDeck answers the best matching CQ each slot. It prefers new DXCC entities, then
    new grids, then the strongest signal.
  - It respects directed CQs (CQ DX, CQ EU, contest CQs) and skips stations you worked today on that band.
  - It leaves a station alone for 15 minutes after giving up on it.
  - **Halt** also turns auto-call off. You're still the control operator, so stay at the radio while it runs.
- **DT / Sync:** DT is the median time offset of the decodes. If it stays above about ±0.5 s, press **Sync**.
- **FT-710:** set **DATA MOD SOURCE** to USB (rear). Start with a low TX level and raise it until the power
  just stops rising (no ALC).
- **Android:** the WebView may only offer the default audio device.
- The decoder (ft8ts, a TypeScript port of WSJT-X) is **GPL-3.0**. Country data comes from AD1C's country
  files via Ham2K's libraries (MIT). It loads the first time you open FT8.

## Logbook, import and worked-before
- **Import** (Logbook pane): load ADIF exports from PoLo, WSJT-X, LoTW, QRZ and other loggers. Imported QSOs feed
  worked-before, hunting, alerts and awards. They're never re-sent to your logger or included in DitDahDeck's own
  exports.
- **Worked-before strip** above the log bar: past QSOs with the station you're entering. It warns if you've
  already worked them today on this band.
- **⋯ menu:**
  - **Activation log files:** one file per reference per UTC day, in each programme's format — POTA ADIF
    (`CALL@PARK-YYYYMMDD.adi`), SOTA CSV V2 (for sotadata.org.uk), WWFF ADIF (`CALL@REF YYYYMMDD.adi`) and ADIF
    with MY_SIG/MY_SIG_INFO for WWBOTA, HOTA, GMA, LLOTA and others. None of these programmes takes logs from apps
    directly, so the files are uploaded on their websites. Pressing **QRT** and finishing an activation opens
    this with the session's files ticked.
  - **Awards progress:** WAS, DXCC, grids and parks hunted/activated, with band and mode filters. It can also
    show your worked grids on the map.
  - **Upload pending to online logbooks:** QSOs logged without internet stay pending for QRZ, Club Log, World
    Radio League, eQSL and LoTW, and go up from here — or by themselves when the connection comes back, if
    "Upload each QSO" is on.
- **Online logbooks** (Settings): a QRZ Logbook API key and/or Club Log details, with optional upload of each
  QSO as you log it. Club Log needs an application API key, which Club Log issues on request. Both need the
  Mac or Android app.

## Activating
- **Activation bar:**
  - QSOs today toward 10, per-band counts, a timer and the time since your last QSO.
  - **Re-spot** glows after 10 quiet minutes. **QRT** sends a QRT spot and offers to finish the activation.
- **CW:**
  - "Enter sends message" (ESM): with the call box empty, Enter sends CQ; type a call and Enter sends your
    exchange; Enter again sends TU and logs.
  - F1–F8 send your macros. **Repeat CQ** stops when you type a call.
- **Voice keyer:**
  - On the FT-710 it plays the radio's DVS memories (record them on the radio).
  - Elsewhere it plays clips you record in DitDahDeck, with PTT keyed over CAT. Repeat CQ works here too.
- **P2P badge** when you're both activating.
- **No signal:**
  - Self-spots are queued and sent when you're back online (within 20 minutes).
  - Save the references near your grid (Settings) so "What can I activate here?" works offline.
  - Map tiles you've viewed are cached for 30 days.
  - Settings → FT8 can set the FT8 clock from GPS on devices that report satellite time.

## Hunting
- **Band map** (Band): spots on a frequency scale with CW and digital segments shaded and your VFO marked. Click
  a spot to work it, or click the scale to tune.
- **Alerts** (Settings):
  - You can watch calls and references (with `*` wildcards), any spot from chosen programs, parks you haven't
    hunted, and new DXCC entities.
  - Matches get a ★ in the spot list, a chime, and a notification when DitDahDeck is in the background.
- **NEW PARK tags:** import your pota.app hunter park list (Settings → Spots & Alerts). Parks in your log count too.
  **Clear hunted parks** forgets the imported list. Import your activator park list too, so Awards shows the
  parks you've activated.
- **Heard me** (map): who's heard you in the last 30 minutes, from the RBN (via Spothole) and PSK Reporter
  (app only).
- **PSK Reporter upload** of your FT8/FT4 decodes (Settings, app only).
- **GridTracker:** Settings → Logging over UDP → "Send FT8/FT4 decodes" sends WSJT-X Decode and Status messages on the
  same UDP address.

## Rig control panel and profiles
- **Rig ▾** opens the extra controls:
  - **FT-710:** preamp/IPO, ATT, AGC, width (per mode), IF shift, narrow, contour, APF, NB and level, DNR and
    level, auto and manual notch, split, RIT/XIT and the clarifier.
  - **G90:** preamp, ATT, AGC, AF gain, NB, compressor, split and dial lock.
- **Profiles** (Settings → Radio, and the menu next to Connect) save the radio, port settings, power, FT8
  audio, TX level, CQ word and voice-keyer source.

## Not yet confirmed on real hardware
- The FT-710 ID code (assumed `0800`), the meter calibrations, and keyboard CW via KM/KY.
- G90: the power scale (assumed 0–255 = 0–20 W) and the S-meter scale (assumed Icom-style).
- FT8 on a real radio: the audio device names, TX timing and level.
- FT-710 rig panel commands and width tables. They're taken from the FTDX10 CAT manual, which is the same
  family.
- PSK Reporter upload, QRZ/Club Log/World Radio League uploads, LoTW via TQSL, and GPS time. These are written
  to the published APIs but haven't been run against the live services from the app.
- QMX: written from QRP Labs' CAT manual and tested against a simulator. The S-meter scale is a guess.
- PSK31 and WSPR on the air. The encoders and decoder pass round-trip tests, and the WSPR symbols match
  reference vectors.

## Next
CW decoding; native JS8 and JTTY if their decoders can be ported.

## Layout
```
src/radio/          Radio interface, Yaesu ASCII link, FT-710 driver, CI-V link + G90 driver
src/ft8/            FT8 audio engine (capture, decode, TX), message parser + QSO sequencer, pane
src/transport/      Web Serial, simulated FT-710
src/platform.ts     web / Electron / Android differences (serial, UDP, HTTP)
src/net/wsjtx.ts    WSJT-X UDP protocol encoder (verified against Qt's QDataStream)
src/net/udplog.ts   heartbeat, status, QSO broadcasting
src/log/qso.ts      QSO model, ADIF, local log
src/spots/spots.ts  Spothole + POTA sources, filters, tap-to-tune mode logic
electron/           Mac app shell (serial chooser, UDP, HTTP)
android/            Android app (Capacitor) with RigSerialPlugin + RigUdpPlugin (Java)
tests/              npm test: driver + protocol tests
```

## Logo
The DitDahDeck mark is a classic Morse straight key sending radio waves, with **D** in Morse (dah-dit-dit) underneath.
Files: `public/icon.svg` (app icon), `docs/logo.svg` (wordmark for dark backgrounds) and `docs/logo-light.svg`
(for light backgrounds). The Mac icon is `build/icon.png`, and the Android launcher icons and splash screens are
under `android/app/src/main/res`.

The internal IDs (`app.rigdeck`) are unchanged, so the new app replaces the old one on Android and your settings
and log carry over. On the Mac, DitDahDeck keeps using RigDeck's data folder.

---
Copyright © 2026 Ivan Moore.
