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
- **JS8 built in.** Today JS8Call runs alongside and DitDahDeck logs its QSOs. A native JS8 needs its own decoder
  (JS8 uses a different error-correcting code and sync pattern from FT8, so the FT8 library can't decode it) and
  JS8Call's message layer, including its ~262,000-word compression list for free text. Planned in two stages:
  receive and decode first, then transmit with multi-frame messages.
- **More radios.** Kenwood (TS-590, TS-890, TS-480 and the like), Elecraft (KX2, KX3, K3, K4) and FlexRadio
  (SmartSDR CAT) are the obvious next ones; meanwhile rigctld or FLRig can drive them.

Done since this list was written: decoded messages on the waterfall, WSPR Type 2 and 3 messages, Contestia and an
fldigi bridge for the other fldigi modes, supply voltage on the G90 and QMX where the radio answers, and the rest of
main.ts split into modules.
