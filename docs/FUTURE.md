# Future features

Things that have been asked for or considered but aren't in DitDahDeck yet, and why.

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
- **Decoded messages on the waterfall (optional).** A setting to draw each decoded FT8/FT4 message on the waterfall
  itself: written vertically at the station's audio frequency, inside the time slot it was heard in, with CQs in a
  different color (green, say) from other messages.
- **JS8 built in.** Today JS8Call runs alongside and DitDahDeck logs its QSOs. A native JS8 decoder is a large
  port (JS8 is a fork of the FT8 code with its own message layer and heartbeat/relay features).
- **WSPR Type 2 and 3 messages** (compound callsigns such as KH6/K7STY, and 6-character grids). The decoder
  only reads the normal Type 1 message today; the others are skipped.
- **More fldigi modes:** Contestia, MFSK16/32, DominoEX, THOR, and Hell variants other than Feld Hell.
- **An fldigi bridge** (its XML-RPC interface) so any fldigi mode can use DitDahDeck's rig control and log.
- **Battery voltage on the QMX and G90.** Neither reports its supply voltage over CAT (the QMX CAT manual has no
  voltage command; Hamlib has none for the G90), so only the FT-710 shows it.
- **Splitting the rest of main.ts.** The page markup, the Digital-screen strip, the keypad, saving files, the update
  notice, the desktop integration, the Tiles/PARC uploads, the logbook downloads, the events editor and the start-up
  notices are in their own files now; the settings dialog, spots table, map and logbook wiring are next. Each is big and touches most of the app, so it's best done on its own with a full test pass.