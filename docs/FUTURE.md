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
- **JS8 built in.** Today JS8Call runs alongside and DitDahDeck logs its QSOs. A native JS8 decoder is a large
  port (JS8 is a fork of the FT8 code with its own message layer and heartbeat/relay features).
- **WSPR Type 2 and 3 messages** (compound callsigns such as KH6/K7STY, and 6-character grids). The decoder
  only reads the normal Type 1 message today; the others are skipped.
- **More fldigi modes:** Contestia, MFSK16/32, DominoEX, THOR, and Hell variants other than Feld Hell.
- **An fldigi bridge** (its XML-RPC interface) so any fldigi mode can use DitDahDeck's rig control and log.
- **Battery voltage on the QMX and G90.** Neither reports its supply voltage over CAT (the QMX CAT manual has no
  voltage command; Hamlib has none for the G90), so only the FT-710 shows it.
- **TODO: move the map to OpenFreeMap, then bring back offline maps.** Trips → Save maps for offline is turned off,
  because OpenStreetMap's tile servers don't allow downloading areas ahead. OpenFreeMap (openfreemap.org, free, no
  key, OpenStreetMap data) allows offline downloads of up to 3,000 tiles and 50 MB each, with at most 4 parallel
  requests and an app User-Agent. The plan:
  - Switch the whole map to OpenFreeMap's vector tiles, drawn with MapLibre (in Leaflet through maplibre-gl-leaflet,
    or replacing Leaflet), keeping a dark style close to today's.
  - Offline areas only for scheduled activations and trip stops: about 10–15 km around each, not the route between,
    each one a separate download the user starts (Save map), well under 3,000 tiles.
  - Delete saved areas some time after the activation or trip date.
  - The tile cache, Settings → Advanced map storage, and the guide's "Maps without signal" need updating to match.
  About a day's work.
- **Splitting the rest of main.ts.** The page markup, the Digital-screen strip, the keypad, saving files, the update
  notice and the desktop integration are in their own files now; the settings dialog, spots table and logbook
  wiring are next. Each is big and touches most of the app, so it's best done on its own with a full test pass.