# Future features

Things that have been asked for or considered but aren't in DitDahDeck yet, and why. Radio firmware changes are in
[FIRMWARE-TODO.md](FIRMWARE-TODO.md).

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

**1.1.0** (built Dec 31, draft release): MSK144, Q65, MFSK, THOR and SSTV receive; contest mode in every mode; USI,
TOTA, WLOTA, ARLHS, WCA, BOTA and PPOTA; Trips across every program with travel days each way; weather and reminders
for schedules; NanoVNA SWR sweep; Australia and Japan licences; faster start-up; the Mac and Android reviews (trackpad
tuning, menus and windows that fit, tap-sized buttons, theme-coloured system bars).

**Next release (in Unreleased):** licences for 30 countries in all (Germany, South Africa, India, Brazil, France, Italy,
Spain, the Netherlands, Poland, Belgium, Austria, Switzerland, Sweden and more); QSOs logged offline filled in once
back online; changing my grid afterwards; fixes from a diagnostics report (no false "still transmitting" during a tune,
Ham365 duplicates, the ResizeObserver notice); no battery-optimization permission on Android; QSO recordings; rotator
control; a thunderstorm warning during activations.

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

## Priority (by effort, smallest first; Jan 1)
1. Focused modes, for phones and tablets
2. Identify the mode of a signal you click on (RxID)
3. Desktop: more than one window, across monitors
4. Phone and watch companion
5. SSTV send (receive is done)
6. Rotator: the beam on the map, and park
7. APRS and packet
8. Winlink
9. FlexRadio meters and DAX (needs a Flex to test)
10. Your own alert sounds
11. Screen reader and colour-blind checks
12. Other languages
13. On-air check: MSK144 and Q65 side by side with WSJT-X (a test session at the radio, not code)

Done Jan 2: contest logging N1MM-style (exchange boxes with checks, each contest's dupe rule, multipliers and NEW MULT, claimed score and rate, Run/S&P, Space between boxes, worked on other bands, the PRO contests' 5-minute band rule, operating time, spots coloured by dupe/multiplier, call history files, N1MM UDP messages); FT8/FT4 contest exchange (RTTY Roundup message: PRO DIGI, RTTY Roundup; grids for FT4 Field Day, WW Digi, ARRL Digital, VHF); contest calls; FT4 Field Day and the PRO DIGI/SSB/CW contests; activation files' upload pages and WWFF email step; Band conditions and Calendar on the Digital screen.

Done Jan 1: QSO recordings (receive audio, played from the logbook); thunderstorm warning during activations (Open-Meteo forecast and NWS alerts; a strike feed isn't used: none found whose terms let an app use it); rotator control (rotctld and GS-232); licences for 30 countries; fill in QSOs logged offline; change my grid afterwards.

Done Dec 30: SSB / CW / Digital as a three-way switch; Activate in tabs (Log and Nearby); Settings → Advanced → Diagnostics: separate the USB sound card part (CSS only); JS8 Band activity: order by frequency or by time; Clock check; Dim spots outside your privileges; Station details in each QSO; Type a frequency straight into the display (desktop); Only show the digital modes the active radio can use; Show your privileges on the band map and frequency display; Upload QSOs to HamQTH's logbook; Log to Wavelog; Upload to Ham365 (check how it takes uploads first); Download confirmations on a schedule (eQSL and LoTW); Program information window; New references by band and mode; Event and contest progress where you edit them; Event and contest wrap-up when it ends; Waterfall zoom on the phone and the FT8 waterfall; Transmit watchdog on Android; Hunted lists for other programs; Easier moving around the Digital screen; More than one logbook; Plan a trip with several travel days each way; CW contest / run mode; More JS8 (messages, relays, timed heartbeats); Visual how-tos (guided tours); Licences and band plans for other countries (Canada, UK, New Zealand, US Pacific); What's new after an update; The radio's time-out timer over CAT (FT-710); Frequency memories; Activation timer and reminders; A to-chase list; MSK144 and Q65; MFSK16/32 and THOR built in; SSTV receive.

Done Dec 31: Scheduled activation reminders; Backup reminder; Keyboard shortcut list (changeable); Offer to report errors; Contest mode in every mode; Weather in Schedules; Faster start-up (Q65, MSK144, SSTV, maps, JS8, keyboard modes load when first used); NanoVNA SWR sweep; USI (with islands on Nearby); Towers On The Air; Nearby closest first; WLOTA, ARLHS, WCA, BOTA and PPOTA; Trips: every program, travel days as rows; Australia and Japan licences; ask before deleting a memory; MSK144 transmit marker.

## Other ideas
- **semver inside electron-builder** (Dec 31). `npm audit` reports a moderate issue in semver 7.x below 7.8.6 (a crafted
  version range can tie up the CPU; GHSA-rfgr-cjwv-66j6), used by electron-builder's packaging. Build tooling only:
  not in the shipped app. npm's own fix is a major-version change to electron-builder; try a pin in package.json's
  overrides first (like tar, minimatch and glob), then check it with npm test and a packaging run for each platform
  (mac, windows, linux) before pushing. Dependabot hadn't flagged it yet.
- **More countries' licences** (after Dec 30). Canada, the UK, New Zealand, the US Pacific allowance, Australia,
  Japan, Germany, South Africa, India, Brazil, France, Italy, Spain, the Netherlands and Poland are done; others still
  check the band edges only, until each one's segments and power limits are checked against its regulator. Next
  candidates: Argentina and Mexico (their class segments are in band-plan annexes published as images: need the current
  tables); Norway (a beginner licence was proposed in Nov 2025: add it once it's in force) and the Czech Republic
  (class N's bands to find). Belgium, Austria, Switzerland, Sweden, Denmark and Finland are done too; to add:
  Austria's class 4 (CEPT novice; its bands are in FNV Anlage 4, which I couldn't read). Also to check: the
  Netherlands' F power (400 W, from the 2012 table) and whether Switzerland's HB3 has 40 m (BAKOM's table lists 160,
  80, 15 and 10 m). Still to add: Italy's classe N (in the law; its bands aren't set yet), per-band power for
  France (250 W on 10 m, 120 W above; only 500 W is checked) and Germany. To check for the ones done: Italy's 6 m
  (50–52 MHz assumed), Spain's 160 m above 1.85 MHz (a yearly authorisation, assumed renewed), Germany's 70 MHz allowance for Klasse A (a yearly Verfügung, assumed still in force) and India's
  Restricted grade on HF (the WPC table lists phone emissions only; old Grade II licensees may also send Morse).
- **Identify the mode of a signal you click on (like fldigi's RxID).** fldigi's RSID: a station sends a short
  identifying burst (a fixed MFSK tone pattern) at the start of a transmission, and the receiver recognises it,
  switches to that mode and tunes to it. DitDahDeck could (1) listen for RSID bursts across the waterfall and offer to
  switch (and send one before its own keyboard-mode transmissions, as an option), and (2) for signals without RSID,
  guess from the shape of the signal under the click: bandwidth, number of tones and spacing, keying speed (RTTY's two
  tones 170 Hz apart, PSK31's 31 Hz, Olivia's tone groups, FT8's 8 tones over 50 Hz, CW's on/off). Show the guess with
  how sure it is, and a button to switch.
- **Focused modes, for phones and tablets.** Pick a job and the screen shows only what that job needs: no map, the
  logbook hidden or cut down to the last few QSOs, bigger controls. Leaving it puts your normal layout back exactly as
  it was (it's a separate layout, not a change to yours). Chosen from one button; remembered per device. First set:
  - **SSB activation / CW activation:** the Activate screen — calls worked, QSO entry, Spot me, the frequency (and on
    CW the keyer and macros).
  - **SSB hunting / CW hunting:** the spot list with the filters set to that mode only, the frequency and the log bar
    to log a QSO; tap a spot to tune.
  Later, maybe FT8 (Band activity + the QSO line + TX). Check each one on a small phone, a phone turned sideways and a
  tablet held upright, with the layout test.
- **SSTV send.** (Receive is done.) Send a photo or a picture with your call and grid on it, in the same modes
  (Robot 36 / 72, Martin 1 / 2, Scottie 1 / 2, PD 90 / 120); the encoder is already in src/digi/sstv.ts (used by
  the tests). Also maybe: receive starting mid-picture without a VIS (pick the mode by hand), more modes (PD 50/160/180/240,
  Scottie DX, Wraase), FSK ID.
- **APRS and packet.** APRS: 1200-baud AFSK on VHF (144.390 in North America) and 300-baud on HF, built in or through
  Direwolf / a KISS TNC (TCP or serial): positions on the map, messages, your own beacon (position, comment, symbol)
  with a smart-beaconing option, and the APRS-IS internet feed (read only unless you give your passcode). Packet:
  connecting to a BBS or node through the same modem. Beacons transmit by themselves, so off unless turned on.
- **Winlink.** Email over radio: through **Pat** (open source; runs on Mac, Linux, Windows and the Raspberry Pi) with
  VARA HF / FM, packet or ARDOP, started and watched from DitDahDeck — the inbox, writing a message, finding the
  nearest gateways (RMS list) on the map, the radio tuned to the gateway picked. Winlink needs an account (your call
  and a password, kept on the device).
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
- **Your own alert sounds.** Add your own sound files (MP3, WAV, OGG, M4A) as choices beside the built-in ones for each
  alert (watch list, new one, event) and the other notification sounds. Kept on the device (with a size limit, a few
  seconds and about 1 MB each), played on the same output as the built-in sounds (Play alerts on), listed with Play and
  Remove; on Android they'd also be offered for the alert notifications. Syncing them to your other devices is an
  option you choose (Settings → Sync & backup, off unless turned on), since they take space in your Google Drive app
  folder; with it off they stay on the device they were added to, and an alert set to a sound another device doesn't
  have falls back to a built-in one.
- **Rotator: the beam on the map, and park** (after Jan 1; control itself is done). Draw the beam's heading on the
  map (a line or wedge from your grid, long path dashed), click the map to point there, and a Park button with a
  heading you set. Also worth adding: the rotator's own limits (e.g. 450° rotators and overlap) and a GS-232B "W"
  speed setting.
- **QSO recordings: your own side** (after Jan 1). Recordings keep the radio's receive audio; adding what you send
  would mean mixing in the microphone (SSB) or the keyer sidetone (CW) while transmitting. Also: a compressed format
  (Opus in WebM) to keep more in the same space, and recordings in the backup file.
- **Lightning strikes, if a feed allows it** (after Jan 1). The thunderstorm warning uses forecasts and NWS alerts;
  strike distances would need a feed whose terms let apps use it (Blitzortung's don't; Vaisala, Earth Networks and
  Xweather are paid). Revisit if one opens up.
- **Screen reader and colour-blind checks** (proposed Dec 30). Go through the app with VoiceOver, TalkBack and NVDA
  (labels, focus order, announcements for new decodes and alerts), and check the colour-coded parts (spot colours,
  NEW badges, waterfall palettes, the privilege shading) with colour-blindness simulation; add shapes or text where
  colour alone carries the meaning.
- **Other languages** (proposed Dec 30). Every piece of text in the app goes through one table so it can be
  translated (Spanish, German and Japanese first), with dates, numbers and units in the user's style. A big but steady
  job; the help and the website after the app itself.
- **On-air check of MSK144 and Q65** (proposed Dec 30). Run DitDahDeck and WSJT-X side by side on 6 m during a meteor
  shower and an ionoscatter or Es opening, and compare decodes; anything WSJT-X gets that DitDahDeck misses is a bug.
- **FlexRadio meters and DAX.** The S-meter and power meter come over the radio's VITA-49 UDP stream, and DAX audio
  over the network would let a Flex work without SmartSDR's DAX; neither is done yet.

Done since this list was written: more Band activity filters, automatic Find spot, new references for every program
(spot list and Band activity, plus a New references hunt; importing other programs' hunted lists is still to do), JS8 built in (with auto-replies and two speeds), FlexRadio, Kenwood (TS-480, TS-590, TS-890, TS-990) and Elecraft (KX2, KX3, K3, K4) radios, decoded messages on the waterfall, WSPR Type 2 and 3 messages, Contestia and an
fldigi bridge for the other fldigi modes, supply voltage on the G90 and QMX where the radio answers, and the rest of
main.ts split into modules.
