# Future features

Things that have been asked for or considered but aren't in DitDahDeck yet, and why.

## Roadmap
**1.0.0-beta.4: make what's there solid**
- Fixes for what beta.3 testers report (Play closed test and GitHub issues) come first.
- Radios confirmed on real hardware: the QMX (K7STY's arrives around late January 2027) and at least one Icom, Kenwood or Elecraft radio through the radio report
  form (the FT-710 power reading is done: calibrated against a wattmeter).
- Windows: done (used on the air with the FT-710, Dec 25). Linux: CAT control works (Ubuntu 26.04 in a UTM VM), but
  radio audio needs a real Linux machine (a Raspberry Pi 4/5 or a PC): in the VM, transmitting resets the USB sound
  card (on both the USB 3.0 and 2.0 controllers). Once audio is confirmed there, the "early" warning can come off.
- PARC: Laurent F5PYI's OK, and anything he asks for.
- More Band activity filters (FT8/FT4) and automatic Find spot (both below).
- On-air checks of the beta.3 FT8 changes: portable calls, Hound mode with a real DXpedition, CQ runs.
- G90: digital modes (FT8, RTTY, JS8, Olivia) and the Rig row (AF, Squelch, ATU, Tune, CW Speed/Tone) confirmed Dec 26.
  Sending CW from the app waits on a keying cable: the G90 has no CW-text command, and the Digirig's RTS switch goes to
  PTT with the stock cables (radio keys with no carrier). Needs ring 2 of the Digirig AUDIO jack to the KEY jack tip
  (Y-splitter), key type Manual, QSK on, CW keying → RTS on the Digirig port. Back burner until K7STY has the cable.

**What makes it 1.0** rather than another beta: no serious open bugs from testers; the Play closed test requirement
met (12 testers opted in for 14 days in a row); the main radios confirmed; Linux tried with radio audio (Windows done). The
unsigned Mac app doesn't hold up 1.0 (no Apple Developer ID yet); the download page keeps explaining how to open it.

**After 1.0: bigger features**
- Visual how-tos (guided tours), once the screens are settled, FT8 first.
- SuperFox (a full decoder port).
- RADE V2 digital voice (waits for V2 in the RADE C library).
- New references for every program, in Band activity too (below).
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

In the meantime, run WSJT-X 3.2 for JTTY and turn on Settings → Digital → Companion apps so its
QSOs still land in DitDahDeck's log.

## Other ideas
- **Automatic Find spot (FT8/FT4).** An option to run Find spot by itself every few minutes (1, 2, 5, 10) so your Tx
  offset stays in the clearest lane as the band changes. It would only move between your own transmissions (never in
  the middle of a QSO, or while a station is answering you), say in My activity when it moves, and respect Hold Tx and
  Hound mode (in Hound it would only choose among 1000–2900 Hz).
- **Visual how-tos (guided tours).** On-screen walk-throughs for the Digital screen (FT8/FT4, JS8, PSK…), CW and
  activating: a short synopsis of how the mode works (for FT8: 15-second slots, even/odd, the exchange from CQ to 73);
  each related setting pointed to in turn with what it does (Tx offset, Tx 1st/2nd, Hold Tx, Hound, CQ program, Hunt,
  TX level, Call waiting stations…); and step-by-step highlights of what to press for a task (calling CQ, hunting,
  answering a station, logging). Started from the ? help on each screen, skippable, and able to resume.
- **New references for every program, in Band activity too.** The spot list already marks POTA parks you haven't
  hunted (★ and NEW PARK, from your log and your imported hunted-parks list) and can show only those. Still to do:
  mark a new reference in FT8/FT4 Band activity (the program tag, e.g. "POTA US-3027", would say NEW), and do the same
  for the other programs (SOTA summits, WWFF, WWBOTA, LLOTA, HOTA, Tiles…) from your log, with each program's own
  hunted list imported where it offers one, plus "new on this band/mode" where the program counts that. It would feed
  the Band activity filters and the Activators hunt too.
- **Your own alert sounds.** Add your own sound files (MP3, WAV, OGG, M4A) as choices beside the built-in ones for each
  alert (watch list, new one, event) and the other notification sounds. Kept on the device (with a size limit, a few
  seconds and about 1 MB each), played on the same output as the built-in sounds (Play alerts on), listed with Play and
  Remove; on Android they'd also be offered for the alert notifications. Syncing them to your other devices is an
  option you choose (Settings → Sync & backup, off unless turned on), since they take space in your Google Drive app
  folder; with it off they stay on the device they were added to, and an alert set to a sound another device doesn't
  have falls back to a built-in one.
- **More Band activity filters (FT8/FT4).** Today's filter shows everything, CQs only, or CQs and stations finishing a
  QSO. Add: only new DXCC, new grids, new on this band, activators (POTA/SOTA…), or hide stations already worked
  (anywhere, or on this band); combinable, with the filter's state shown on the button.
- **More JS8.** JS8 is built in (receive, send, automatic replies, two speeds). Still JS8Call-only: stored messages
  and relays, and the heartbeat network.
- **FlexRadio meters and DAX.** The S-meter and power meter come over the radio's VITA-49 UDP stream, and DAX audio
  over the network would let a Flex work without SmartSDR's DAX; neither is done yet.

Done since this list was written: JS8 built in (with auto-replies and two speeds), FlexRadio, Kenwood (TS-480, TS-590, TS-890, TS-990) and Elecraft (KX2, KX3, K3, K4) radios, decoded messages on the waterfall, WSPR Type 2 and 3 messages, Contestia and an
fldigi bridge for the other fldigi modes, supply voltage on the G90 and QMX where the radio answers, and the rest of
main.ts split into modules.
