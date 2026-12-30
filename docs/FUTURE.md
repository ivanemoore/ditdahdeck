# Future features

Things that have been asked for or considered but aren't in DitDahDeck yet, and why.

## Roadmap
**1.0.0-beta.4** was released Dec 26 (Windows confirmed on the air; G90 and FT-710 CW confirmed; Android Drive sync
fixed; new references, Band activity filters, auto Find spot, CW by tone, transmit safety, command priority…).

**1.0.0-beta.5** (Dec 27): Linux and Android confirmed on the air across the digital modes; keyboard modes made more
like fldigi; fixes for the beta.4 polling flood, Android FT8/FT4 transmit and FT-710 keyboard CW.

**1.0.0-beta.6** (Dec 27): reviews from the phone, tablet, Mac, Windows and Linux side; Band activity history and
Match my Custom hunt; ask before leaving Digital while FT8 is busy; the band kept across SSB / CW / Digital; New
references in the Custom hunt; desktop TCP (FLRig, rigctld, fldigi) fixed; PARC API switched off for now.

**1.0.0-beta.7** (Dec 28): the offline US callsign database built on Android; Play copies update from the Play
Store; a hunt no longer turns into calling CQ after a station calls you; Put in an activation → Tiles works with the
Tiles upload; update notices wait for the published release.

**1.0.0-beta.8 and beta.9** (Dec 29): the FCC database on Android fixed, the waterfall centred on your frequency with
zoom, WSPR click-to-set, IARU region band plans, FT8 working the next one in line while a station is busy, quieter
diagnostics.

**1.0.0** (Dec 30): the first full release: the transmit privilege check (licence class), band menus by region, the
FCC download's HTTP 403 fixed.

**Toward 1.0** (what was open; the rest carries on after 1.0):
- **Testers first:** fixes for what beta testers report (Play closed test and GitHub issues).
- **Linux: done** (Dec 26): CAT and FT8 (heard on PSK Reporter) with the G90 on a real Linux laptop; the "early" notice is gone.
- **PARC: done for 1.0** (Dec 27): the PARC API (key, direct spots and log upload) is switched off and its key hidden in Settings until PARC (Laurent F5PYI) is happy with it; PARC spots go through Spothole or a DX cluster, and PARC logs are uploaded on PARC's site.
- **Not yet tried on air:** the transmit time limits and the desktop watchdog; Hound mode with a real DXpedition.
- **Confirmed Dec 29:** on the Mac, the waterfall uses the FT-710's USB audio at start-up and never falls back to the
  Mac's microphone.
- **Confirmed Dec 28:** the Band activity filters and the NEW PARK / NEW SUMMIT tags on the air; Put in an activation
  → Tiles QSOs sent to Tiles on the Air; on the Mac (local build after beta.7): the layout and filters
  coming back after a restart, FT8 waiting for a busy station's 73 / CQ, the station you're working on the map without
  a grid (W1AW/4FL), and menus staying on screen in a short window; the No audio bar and reconnecting by itself when the
  FT-710 was switched off and on; automatic Find spot in a real CQ run; JS8 heartbeat acknowledgements (KD0MQO acknowledged; three stations
  acknowledged K7STY's heartbeat); Check controls on the FT-710 (radio report #3: every control checked worked;
  Contour and Auto notch not checked); the stats server updated for QSOs by mode.
- **Confirmed Dec 27:** FLRig from the desktop app after the TCP fix: CAT control, a JS8 heartbeat and RTTY through FLRig (RTTY heard on PSK Reporter); on the Mac, no safeStorage warning at start-up and Drive sync still signed in after the update to the newer Keychain calls; Feld Hell sent from the Mac through the FT-710 (and from the phone, seen on the Mac); an FT4 QSO from the Android phone (G90; the 48 kHz FT4 transmit fix); RTTY from the phone heard on PSK Reporter (N2EPE, New York, +12 dB); JS8 from the phone (heartbeat heard and replied to); PSK31 from the phone heard on PSK Reporter (WE9V-2, Wisconsin, -4 dB); Olivia from the phone decoded by the FT-710 + Mac on the bench (a couple of characters wrong at that very strong local signal); CW decoder and CW waterfall receiving the FT-710's CW on the G90; CW by audio tone on the G90 (from the phone, with the local sidetone off) decoded by the FT-710 and heard on the air (PSK Reporter: N5RZ's skimmer in Texas, +10 dB on 14.109); keyboard CW on the FT-710 after the fixes.
- **Confirmed Dec 26:** first FT8 QSO from the Android phone (G90, after the 48 kHz transmit fix), auto-logged, uploaded to the online logbooks and synced to the Linux app; TILES log upload from the logbook ("Send ticked tiles to TILES…").
- **Phone checks: done** (Dec 27): hand-logged QSOs, putting QSOs into an existing activation, and the Heard me tap.
- **G90 CW by keying cable** (back burner until K7STY has the cable): ring 2 of the Digirig AUDIO jack to the KEY jack
  tip (Y-splitter), key type Manual, QSK on, CW sending → RTS on the Digirig port.

**What makes it 1.0** rather than another beta: no serious open bugs (from testers or our own testing), and the
beta.6 fixes checked on real hardware. Not needed for 1.0 (Dec 27): the Google Play closed test (12 testers for 14
days), confirming more radios (the QMX, an Icom, Kenwood or Elecraft) and the PARC API; those come in later releases.
The unsigned Mac app doesn't hold up 1.0 either (no Apple Developer ID yet); the download page keeps explaining how to
open it.

**After 1.0**
- Google Play: the closed test (12 testers opted in for 14 days in a row), then the Play Store listing.
- Radios confirmed on real hardware: the QMX (K7STY's arrives around late January 2027), and at least one Icom,
  Kenwood or Elecraft through the radio report (Rig ▾ → Check controls makes that easy for testers).
- PARC's API back on (spots and log upload with a personal key) once PARC agrees.

**After 1.0: bigger features**
- Visual how-tos (guided tours), once the screens are settled, FT8 first.
- SuperFox (a full decoder port).
- RADE V2 digital voice (waits for V2 in the RADE C library).
- Your own alert sounds (below).
- The rest of Other ideas: JS8 relays and the heartbeat network, FlexRadio meters and DAX.
- FT2 and JTTY stay on hold for their own reasons.

## SuperFox (planned)
SuperFox is WSJT-X 2.7's DXpedition signal: one 1512 Hz-wide constant-envelope signal (lowest tone near 750 Hz) in
the 1st slot that can work up to 9 Hounds at once (up to four reports, the rest RR73), plus a CQ or up to 26
characters of text, and a one-time password showing it's the real DXpedition. Hounds answer with ordinary FT8 and stay
on their calling frequency, so DitDahDeck's Hound side is mostly there already; what's missing is receiving it.
The work:
- **Port the SuperFox decoder** from the WSJT-X source (GPL-3.0, like the JS8 port): its demodulator and the
  error-correcting code it uses, in a worker like the FT8 decoder, run on the 1st-slot audio around the chosen
  frequency (±F Tol).
- **Turn its messages into ordinary decodes** ("K7STY VP8PJ -12", "K7STY RR73; …"), so the sequencer and Hound mode
  work unchanged, and show it as one line marked SuperFox.
- **Hound with SuperFox:** a "SuperFox" choice beside Hound. Call only after a SuperFox signal has been decoded, keep
  your calling frequency for the whole QSO, and allow calls up to 5000 Hz when the Fox asks.
- **Verification (optional):** show the one-time password, and check it with 9dx.cc only if you turn that on (it
  sends the DXpedition's call and the code to that server).
- **Tests** from signals made with WSJT-X's own SuperFox encoder, and a check on the air with a real DXpedition.

## RADE V2 digital voice (planned)
RADE is FreeDV's machine-learning digital voice for HF: speech in, an 820 Hz-wide signal over an ordinary SSB radio,
speech out. V2 is released and stable (future changes come as new modes), with FreeDV 3.0 as the reference program.
It fits DitDahDeck's setup: the same radio audio and PTT as FT8, and USB on every band for V2.
The work:
- **Build the RADE C library to WebAssembly** (the RADE modem, plus the Opus feature extractor and FARGAN vocoder it
  uses), so the same code runs in the Mac/Windows/Linux app and on Android. Check the licences of each part first.
  Start once RADE V2 is in the C library (V1 was ported to C in early 2026).
- **A Voice (RADE) mode on the Digital screen:** receive from the radio audio to the speaker/headphones, with SNR and
  sync shown; transmit from the microphone while PTT is held (on screen, a key or a footswitch), with the drive level
  set like FT8's TX level; the end-of-over callsign decoded and offered to the log bar.
- **Performance check:** the neural vocoder needs real CPU. Measure it on the Mac and on a mid-range Android phone and
  tablet; if a phone can't keep up, receive-only or desktop-only there.
- **Optional:** report to FreeDV Reporter (off unless turned on), spots for RADE, and RADE V1 receive for stations
  still on it.
- **Tests** with recordings from FreeDV 3.0 and an on-air QSO with a FreeDV user.

## FT2
FT2 is a faster FT8-style mode (about 3.8-second cycles) that some operators have started using. It's on
hold because:
- **It isn't in official WSJT-X.** There are two separate versions of it, one in Decodium and one in
  WSJT-X Improved, and they mark messages differently ("+" and "*"). Supporting one means not talking to people
  using the other. It makes sense to wait until one wins out or WSJT-X adopts it.
- **Logging isn't settled.** ADIF has no FT2 mode yet, so LoTW and the online logbooks would need it logged as
  a DATA (or MFSK submode) contact, and that mapping isn't agreed on.
- **Timing is tight.** With cycles that short, the decode and the answer have to happen in well under a second.
  That's fine on a computer but may be hard on some phones, and the PC clock has to be very close to right.

## JTTY
JTTY is the new keyboard-to-keyboard mode in WSJT-X 3.2. It's on hold because:
- **It's only in a release candidate** (WSJT-X 3.2.0-rc1). The mode may still change before the final release.
- **The WSJT-X authors ask derivative programs not to release their new features until the general-availability
  release** of WSJT-X. DitDahDeck uses code and algorithms derived from WSJT-X, so it should respect that.
- **It needs a full port.** There's no library to use; the modulator and decoder would be written from the
  WSJT-X source once it's final.

In the meantime, run WSJT-X 3.2 for JTTY and turn on Settings → Logging → Companion apps so its
QSOs still land in DitDahDeck's log.

## FST4W and WSPR-15
DitDahDeck's WSPR is WSPR-2 (the 2-minute mode almost everyone uses on HF). The other modes that WSPRnet and
wspr.rocks list aren't supported yet:
- **FST4W-120, -300, -900 and -1800** are WSJT-X's weak-signal beacon modes (2, 5, 15 and 30-minute cycles),
  used mostly on 2200 m and 630 m, where they get several dB further than WSPR. They're a different signal (4-tone
  GFSK with LDPC coding, like FT8's), so they'd need their own encoder and decoder ported from WSJT-X, plus
  uploading with the right mode code. **Decoding** comes first: it's useful to anyone with a receiver that covers
  LF/MF. Transmitting would follow, but few of the radios DitDahDeck supports can transmit on 2200 m or 630 m.
- **WSPR-15** (15-minute cycles) is old and hardly used now; FST4W-900 replaced it. Not planned unless asked for.

## Other ideas
- **Show your privileges on the band map and frequency display** (proposed Dec 30). Shade the parts of the band
  you can use for the current mode (CW, data or phone) from privileges.ts, and mark the band edges, on the band map
  and beside the frequency, so you see you're out of bounds before pressing PTT.
- **Frequency memories** (proposed Dec 30). Named frequencies recalled with one tap (your usual 40 m CW spot, a net,
  a repeater), per band and mode, in the rig bar or a ★ menu; synced between devices with the settings.
- **Record QSO audio** (proposed Dec 30). Optionally keep the received and sent audio of each SSB / CW QSO with its
  log entry (a short compressed clip from the shared radio audio), to confirm a contact or review a pile-up; play it
  from the logbook, and keep only the last N days or a size limit.
- **Station details in each QSO** (proposed Dec 30). Your rig, antenna and power saved with each logged QSO and
  written to ADIF (MY_RIG, MY_ANTENNA, TX_PWR), set per radio profile or per activation (e.g. "HRD25 Vertical" at
  home, "EFHW" portable); the power from the radio when it can be read.
- **Clock check** (proposed Dec 30). Compare this device's clock with a time server (or an HTTPS Date header) when
  DitDahDeck starts and before FT8/FT4/JS8 transmit, and warn if it's off by more than about a second, with how to
  fix it on that system. DT shows the offset once decodes come in; this catches a wrong clock before the first one.
- **Lightning nearby warning for portable operating** (proposed Dec 30). During an activation, alert when lightning is
  reported within a set distance of your grid (a public strike feed, if one allows apps to use it), with the
  distance and direction; off unless turned on. Check the feed's terms first.
- **What's new after an update** (proposed Dec 30). The first time a new version opens, a short list of what changed
  (from the release notes), with a link to the full notes; dismiss once, and find it again under Help.
- **Dim spots outside your privileges** (follows the privilege check): with a licence class set, spots you couldn't
  answer (a General looking at a CW spot on 14.020, a Technician at 20 m FT8) shown faded with the reason on hover,
  and an option in Spot Filters to hide them.
- **Waterfall zoom on the phone and the FT8 waterfall** (from the Dec 29 review): pinch to zoom and drag to slide on
  the Waterfall strip (today it's the − + ◎ buttons or the mouse wheel), and the same zoom for the FT8/FT4
  waterfall, which always shows the whole 3 kHz.
- **Identify the mode of a signal you click on (like fldigi's RxID).** fldigi's RSID: a station sends a short
  identifying burst (a fixed MFSK tone pattern) at the start of a transmission, and the receiver recognises it,
  switches to that mode and tunes to it. DitDahDeck could (1) listen for RSID bursts across the waterfall and offer to
  switch (and send one before its own keyboard-mode transmissions, as an option), and (2) for signals without RSID,
  guess from the shape of the signal under the click: bandwidth, number of tones and spacing, keying speed (RTTY's two
  tones 170 Hz apart, PSK31's 31 Hz, Olivia's tone groups, FT8's 8 tones over 50 Hz, CW's on/off). Show the guess with
  how sure it is, and a button to switch.
- **Settings → Advanced → Diagnostics: separate the USB sound card part from the reports.** On Android, the Check / Set to full
  buttons for the radio's USB sound card sit right on top of Copy diagnostics / Save diagnostics report, so they read
  as one group. Add a space or a separator line between the two.
- **Focused modes, for phones and tablets.** Pick a job and the screen shows only what that job needs: no map, the
  logbook hidden or cut down to the last few QSOs, bigger controls. Leaving it puts your normal layout back exactly as
  it was (it's a separate layout, not a change to yours). Chosen from one button; remembered per device. First set:
  - **SSB activation / CW activation:** the Activate screen — calls worked, QSO entry, Spot me, the frequency (and on
    CW the keyer and macros).
  - **SSB hunting / CW hunting:** the spot list with the filters set to that mode only, the frequency and the log bar
    to log a QSO; tap a spot to tune.
  Later, maybe FT8 (Band activity + the QSO line + TX). Check each one on a small phone, a phone turned sideways and a
  tablet held upright, with the layout test.
- **Only show the digital modes the active radio can use.** The mode menu on the Digital screen lists every mode;
  hide (or grey out, with the reason) those the radio set up in Settings → Radio can't do: no audio path at all (a
  radio with no USB sound card or interface picked), receive-only radios, a radio that can't hold a long carrier at
  the power set for WSPR / JS8 (warn rather than hide). Needs a short list per radio of what it can do; a "show all
  anyway" choice for setups DitDahDeck can't see (an external interface).
- **SSTV.** Receive and send slow-scan TV pictures from the radio audio (Robot 36 / 72, Martin 1 / 2, Scottie 1 / 2,
  PD 90 / 120, with the VIS code read automatically), on the Digital screen like the keyboard modes: the picture
  builds as it's received, saved to a gallery with the time and frequency; send a photo or a picture with your call
  and grid on it. The usual frequencies (14.230, 7.171, 3.845…) as presets. All built in; no other program needed.
- **APRS and packet.** APRS: 1200-baud AFSK on VHF (144.390 in North America) and 300-baud on HF, built in or through
  Direwolf / a KISS TNC (TCP or serial): positions on the map, messages, your own beacon (position, comment, symbol)
  with a smart-beaconing option, and the APRS-IS internet feed (read only unless you give your passcode). Packet:
  connecting to a BBS or node through the same modem. Beacons transmit by themselves, so off unless turned on.
- **VarAC.** VarAC is the chat program that runs over the VARA modem (Windows; VARA is shareware). DitDahDeck could
  show and log VarAC QSOs (VarAC can send them as ADIF over UDP, as WSJT-X does), put its stations on the map and
  keep the radio's frequency in step. Running VARA itself isn't possible outside Windows; on a Mac or Linux it means
  VARA under Wine or on another computer on the network.
- **Winlink.** Email over radio: through **Pat** (open source; runs on Mac, Linux, Windows and the Raspberry Pi) with
  VARA HF / FM, packet or ARDOP, started and watched from DitDahDeck — the inbox, writing a message, finding the
  nearest gateways (RMS list) on the map, the radio tuned to the gateway picked. Winlink needs an account (your call
  and a password, kept on the device).
- **JS8 Band activity: order by frequency or by time.** Today it's sorted by audio offset (low to high), each offset
  showing its last three messages, as JS8Call does, so the times jump around reading down. Add a choice in the Band
  activity header, remembered: **By frequency** (as now) or **By time** (every message in the order heard, newest at
  the bottom like a chat, with the offset still shown and the follow / stay-at-the-bottom button as on the FT8 lists).
- **Download confirmations on a schedule (eQSL and LoTW).** Today **Download confirmations** is a button: it fetches
  only what's new since the last check (eQSL's inbox, LoTW's report). Add an option for each, off at first, to do it
  by itself, once a day: when DitDahDeck starts if the last check was more than a day ago, and once a day while it
  stays open. Quietly, with a note in the log when something new is confirmed; a failed check (sign-in, site down)
  says so once and tries again the next day, not over and over (both sites block clients that hammer them). The
  phone too, but not over mobile data unless allowed.
- **Upload QSOs to HamQTH's logbook.** HamQTH does take QSOs one at a time, not only whole-log uploads: its API v2
  has `/api/v2/log/qso` (add with POST, change with PUT, delete with DELETE; login with the HamQTH account already used
  for lookups), and the older `qso_realtime.php` does the same. The log upload (`/api/v2/log/uploads`) replaces the
  whole log, so it's only for a first upload of everything. Add it beside QRZ, World Radio League, eQSL and LoTW:
  auto-upload as you log, the pending count and Upload pending now, a mark on uploaded QSOs, and changes and deletes
  sent on. HamQTH asks apps that use its data to say so where users can see it. Not for batches of thousands of QSOs.
- **Upload to Ham365** (asked for Dec 29). Ham365 is a free online logbook that other logging programs upload to as
  they log. It would sit with the other uploads (Settings → Logging → Uploads): its account details stay on this device, QSOs go
  up as you log them (or on Upload now), with the same pending count and retry as QRZ and Wavelog. To check first:
  how Ham365 takes uploads (an API key or a login, and the format), and how it reports duplicates.
- **More than one logbook** (asked for Dec 29). Today there's one logbook. The plan:
  - **Every logbook counts** for the stats, worked-before, worked references and calls, awards and the map; a logbook
    only groups QSOs, it never hides them from those.
  - **A logbook is based on** an activation, a day, an event, or nothing (generic). It has a name, and optionally a
    date, a program and reference (POTA US-4432), and an event. Example: "2026-12-25-POTA-US-4432", 2026-12-25, POTA,
    US-4432, no event.
  - **One logbook is active**; new QSOs go into it. Pick it from the logbook window (one click, always visible there),
    not buried in Settings. Starting an activation can offer to make and activate its logbook.
  - **Move QSOs between logbooks:** select QSOs (with the filters, e.g. a date and park) and Move to logbook…, including
    to a new one made on the spot.
  - **Deleting a logbook asks first**, and its QSOs go to the active logbook (never deleted with it).
  - **The logbook window on SSB / CW / Digital** shows one logbook (the active one by default), all of them, or the
    recent QSOs that match the current filters.
  - Logbooks sync between devices with the QSOs; ADIF export can be of one logbook or all; ADIF import goes into the
    active logbook (or a new one).
- **Log to Wavelog** (and Cloudlog, which it grew from). Wavelog runs on your own server or a hosted one, so the
  settings are its address, an API key (read+write) and the station location (station profile ID; Wavelog can list
  them). QSOs go to its `api/qso` as ADIF as you log them, with Wavelog checking duplicates; the pending count and
  Upload pending now as for the other logbooks. Later: its newer API v2 (tokens, per-resource rights, change and
  delete), sending the radio's frequency and mode to its live view (`api/radio`), and reading QSOs back.
- **Desktop: more than one window, across monitors.** Open the logbook, the map, the spot list, the Digital screen
  (decodes and waterfall), the CW panel or the Activate page in windows of their own, and place them on whichever
  monitors you have, in any mix (logbook and map on one screen, FT8 and the waterfall on another). Each window
  remembers its screen, position and size, and the layout comes back next time (falling back to one window when a
  monitor is missing). All windows share one radio connection, one log and one audio input: one main window owns
  them, and the others show and control the same state. Today there's one window, with the map/logbook pane and
  the Spots window beside the Digital screen.
- **Phone and watch companion: keep an eye on DitDahDeck from another room.** A small app (or a mode of the Android
  app) that connects to DitDahDeck running on the desktop over the home network and shows what's going on: the
  frequency, mode and band, transmitting or not, the current FT8 QSO and who's calling you, the last QSOs logged,
  the session's count, alerts for new DXCC / new references / stations on your watch list, and the No audio bar.
  Simple controls, on a small scale: Halt / stop transmitting (always there), enable or stop auto-CQ and the hunt,
  answer a caller, change band, power and the Tx offset. A watch view (Wear OS, and Apple Watch if there's an iPhone
  app) with the essentials: TX on/off, the current QSO, a tap to halt, and a buzz for an alert or a station calling.
  To work out first:
  - **Safety and rules:** you remain the control operator, so anything that transmits from the companion has to be
    deliberate (the desktop's time limits, power check and watchdog still apply), and losing the connection must never
    leave the radio transmitting: stop when the companion goes quiet, if it was the one that started it.
  - **Security:** only on your own network by default, paired once with a code shown on the desktop, nothing
    reachable from the internet unless you set that up yourself. Keys and passwords stay on the desktop.
  - **How:** a new local connection served by the desktop app (today it only listens for UDP from WSJT-X and JS8Call), or
    through the sync account; the Android app already has most of the screens to reuse.
  - **Later, over the internet (an extra, off until you turn it on):** watch and control the station from anywhere,
    not just at home. No ports to open on your router: the desktop and the companion both connect out to a relay
    (or use a tunnel such as Tailscale), end-to-end encrypted, with the same one-time pairing. Extra care because
    the radio is unattended: transmitting stays off over the internet unless you allow it separately (watching and
    Halt always work); if the link drops or lags, transmissions the companion started stop; and remote operation has
    to follow the operator's licence rules (some countries require a station ID or restrict remote control).
- **Type a frequency straight into the display.** Today it's double-click / double-tap or press-and-hold (a number
  pad) or ⌘G, which isn't obvious. Make a single click/tap on the frequency turn it into a text box in place (MHz or
  kHz, Enter tunes, Esc cancels), keeping per-digit tuning (scroll wheel / arrows on a digit) working, and a tooltip
  or hint that says so.
- **Easier moving around the Digital screen** (most of all on the phone). With long Band activity / My activity lists,
  getting from the logbook or map at the bottom back to the top means a lot of scrolling. Ideas: a floating "back to
  top" button that appears once you've scrolled down; a small jump bar (Waterfall · Controls · Band activity · My
  activity · Log · Map) that stays at the top; tapping the screen title (or the Digital tab again) scrolls to the top;
  lists capped in height so they scroll inside themselves instead of stretching the page; sections that collapse.
  Keep the TX controls (Halt, TX on) reachable from anywhere on the screen.
- **Restructure the Activate window into tabs.**
  - **Nearby:** references within range of your GPS position, or of a place you pick on the map, for every program
    (or the ones you choose), sorted by distance. Each shows its name, program and distance, a link to its official
    program page, and your history there: activated before or not, how many times, how many QSOs, when last. Pick the
    ones to activate now (two-fers and more), or schedule them for later (into Schedules / a trip plan). Works
    offline with the references kept on the device.
  - **Log:** the "Add a call" list and the QSO entries, as the Activate page has now.
  - **This activation's logbook** shown at the bottom of the page, as an option: the QSOs of this session only, with
    the usual edit and delete.
  - **Android phone first:** today the phone's Activate page has too much on one screen, so logging a QSO means
    scrolling up and down. On the Log tab, everything for the next QSO fits on one screen without scrolling: the
    call entry, RST sent/received, the Log button and the "Add a call" list, with the activation's status (references,
    QSO count toward the goal, timer) in a compact header. Setup (programs, references, spotting, QRT) moves to the
    Nearby tab or a collapsible section; the session logbook sits below and scrolls on its own. The on-screen
    keyboard must not cover the call entry or the Log button. Try it on a real phone in the field.
  Check it at phone, tablet and desktop sizes, and keep the field-logging speed (big buttons, one-hand use).
  - **One site, several programs:** show a place once with all its references (Casa Grande Ruins: POTA US-0911 and
    WWFF KFF-0911), so picking it starts a multi-program activation. Programs put the point in different spots:
    Theodore Roosevelt Lake is LLOTA LUS-0297 mid-lake but WWFF KFF-7364 at the NW corner, and Tonto National Forest
    is POTA US-4432 up by Forest Lakes (at or past the forest's edge) though the forest covers a huge area down to
    Roosevelt Lake and the Phoenix edge, with a WWFF reference too. So:
    - Match by name (normalized: "National Monument"/"NM", "Ruins", "Lake"…) plus distance, and number where programs
      share one (US-0911 / KFF-0911).
    - Large areas (forests, wilderness, lakes, BLM land): use the real boundary where one is freely available
      (PAD-US / USFS / NPS open data, simplified, kept on the device per region) for "you're inside it" and true
      distance (to the nearest edge, not the program's single point). Without a boundary, say the point is one spot
      in a larger area.
    - Overlaps: show every reference you're inside at your spot (a lake inside a forest: LLOTA + WWFF lake + POTA
      and WWFF forest), so the two-fers and more are obvious.
    - The goal is the best information for an informed choice; the activator is responsible for which references
      they pick and for being within the boundaries. Matches and "inside" are suggestions (the user can merge or split
      matches, kept on the device and synced); the app never says a reference is valid at a spot. Show where each
      piece comes from (program point, boundary source and date) and link the program's page and rules. A short,
      one-time note in the tab says so, not a warning on every reference.
- **Plan a trip with several travel days each way.** Today a trip has one day out and one day back. Allow any number
  of legs, each with its own date, start and end (and overnight stop): Phoenix → Albuquerque → Denver over two days,
  and back the same way or another way. Parks and other references along each day's route, the activations planned
  for each day, and the schedules and offline map areas for every leg, as the single-day trip does now.
- **Event and contest progress where you edit them.** In Settings → Spots & alerts → Events (and the contest list), opening an event to
  edit it shows how it's going: QSOs, points or multipliers so far, bands and modes worked, goal progress, the time
  left, the same figures the Events and Contests pages already work out.
- **Event and contest wrap-up when it ends.** The first time the app opens after an event or contest you took part in
  has ended, a wrap-up window:
  - **Results:** QSOs, points or multipliers, bands and modes, countries/states/parks worked, goal reached or not,
    best hour, compared with last time if there was one; see them on the map; save a picture to share.
  - **The log for it, ready to send:** gathers the QSOs that count (the event's dates, bands, modes and stations) and
    offers what that event needs: submit it where the event takes logs (an upload or web form where there's a way to
    do it from the app, otherwise the right file plus a link to the submission page), or download it (Cabrillo for
    contests, ADIF for most events). Example: the 12 Days of Christmas event needs logs submitted to qualify for the
    certificate; the wrap-up says so and gets the log there. Each event records what it needs (submit/download, file
    format, deadline, where), and the wrap-up shows the deadline and whether the log has gone.
  - **A reminder** if the log hasn't been sent and the deadline is coming up.
  - **An option to turn it off:** per event ("don't show for this one") and in Settings for all events and contests.
  Shown once per event, only if you made QSOs in it; kept afterwards with the event (like activation summaries) so the
  results and the log can be opened again.
- **SSB / CW / Digital as a three-way switch instead of a menu.** Three short lines stacked like the S / PO / SWR
  meters, each with a radio button on its left; clicking one switches to that screen at once (no drop-down to open).
  Check it fits the top bar at every width (phones keep the bottom tabs or a compact version) and stays reachable by
  keyboard and screen reader.
- **Transmit watchdog on Android:** the foreground service as the outside watchdog (heartbeat from the page while
  transmitting; if it stops, the service un-keys over USB), like the desktop app's main process does now.
- **Set the radio's own time-out timer over CAT** where the radio allows it (FT-710/FTDX10 menu, Icom TIME-OUT
  TIMER), offered once on connecting, so the radio protects itself even if the computer or the cable fails.
- **CW contest / run mode (FT-710 and other radios that send CW):** auto exchange, serial numbers, dupe check, the
  CQ/exchange/TU flow on function keys.
- **Activation timer and reminders:** time on site, QSOs toward the goal, a nudge to self-spot again when the spot
  goes stale or the rate drops.
- **A "to chase" list:** mark a NEW reference from the spot list; alert when it's spotted again (any program).
- **Hunted lists for other programs.** Import each program's own record of what you've worked, so NEW SUMMIT, NEW WWFF
  and the rest are right for contacts logged outside DitDahDeck: SOTA (chaser CSV from SOTAdata), WWFF (Logsearch),
  WWBOTA and the others that offer an export, like the POTA hunted-parks import.
- **New references by band and mode.** For programs whose awards count a reference per band and mode (POTA's), mark
  a reference you've worked, but not on this band or mode, in the spot list and Band activity, with a filter for it.
- **Program information window.** Where you pick programs and references to activate (and in the spot list's program
  tags), an ⓘ button opening a window about the program: what it is, how references are named, how many contacts an
  activation needs, the rules worth knowing (distance, power, time on site), how logs are submitted (and whether
  DitDahDeck uploads them), awards, and links to the program's website and rules.
- **Visual how-tos (guided tours).** On-screen walk-throughs for the Digital screen (FT8/FT4, JS8, PSK…), CW and
  activating: a short synopsis of how the mode works (for FT8: 15-second slots, even/odd, the exchange from CQ to 73);
  each related setting pointed to in turn with what it does (Tx offset, Tx 1st/2nd, Hold Tx, Hound, CQ program, Hunt,
  TX level, Call waiting stations…); and step-by-step highlights of what to press for a task (calling CQ, hunting,
  answering a station, logging). Started from the ? help on each screen, skippable, and able to resume.
- **Your own alert sounds.** Add your own sound files (MP3, WAV, OGG, M4A) as choices beside the built-in ones for each
  alert (watch list, new one, event) and the other notification sounds. Kept on the device (with a size limit, a few
  seconds and about 1 MB each), played on the same output as the built-in sounds (Play alerts on), listed with Play and
  Remove; on Android they'd also be offered for the alert notifications. Syncing them to your other devices is an
  option you choose (Settings → Sync & backup, off unless turned on), since they take space in your Google Drive app
  folder; with it off they stay on the device they were added to, and an alert set to a sound another device doesn't
  have falls back to a built-in one.
- **More JS8.** JS8 is built in (receive, send, automatic replies, heartbeat acknowledgements, two speeds). Still
  JS8Call-only: stored messages and relays, and heartbeats sent on a timer.
- **FlexRadio meters and DAX.** The S-meter and power meter come over the radio's VITA-49 UDP stream, and DAX audio
  over the network would let a Flex work without SmartSDR's DAX; neither is done yet.

Done since this list was written: more Band activity filters, automatic Find spot, new references for every program
(spot list and Band activity, plus a New references hunt; importing other programs' hunted lists is still to do), JS8 built in (with auto-replies and two speeds), FlexRadio, Kenwood (TS-480, TS-590, TS-890, TS-990) and Elecraft (KX2, KX3, K3, K4) radios, decoded messages on the waterfall, WSPR Type 2 and 3 messages, Contestia and an
fldigi bridge for the other fldigi modes, supply voltage on the G90 and QMX where the radio answers, and the rest of
main.ts split into modules.
