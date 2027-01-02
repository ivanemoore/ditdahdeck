# Radio firmware to-do

Changes to radio firmware that would help DitDahDeck. These live in a firmware fork or upstream, not in
DitDahDeck itself, so they're kept apart from [FUTURE.md](FUTURE.md).

## Quansheng UV-K5 with KD8CEC's CEC firmware (v0.3V)

Source reviewed: the CEC firmware source (Apache-2.0 / GPL parts), read-only copy used for the protocol.

### 1. CAT control on the normal screen (FM voice, spots, band changes, PTT)

**Why:** today the radio takes frequency commands only in its FT8 screen (CEC message 0x32), so DitDahDeck can't
tune it for FM voice, follow a spot, change band or key it for voice. With CAT on the normal screen, DitDahDeck could:
- tune 2 m / 70 cm FM from a spot click and change band;
- key PTT for FM voice, with the AIOC's sound card for audio;
- later, correct Doppler on FM satellite passes.

**What's already there:** `ceccat.c`, KD8CEC's FT-817 CAT library: set frequency (clamped to the radio's bands),
mode, PTT on/off, RX/TX status. It's compiled in by default (`ENABLE_CEC_CAT = 1`), but nothing calls
`Check_817Cat()`: the radio never reads FT-817 commands. DitDahDeck already has an FT-817 driver.

**Work:**
1. In the main loop (not in the FT8 screen), read 5-byte FT-817 commands from the UART and pass them to
   `Check_817Cat()` (probably 50–150 lines).
2. Share the serial line: the programming protocol (CHIRP and the like) starts its messages with AB CD, so FT-817
   commands can be told apart; CEC digital messages are only read in the FT8 screen.
3. Fit in the 60 KB of flash: the firmware is close to full, so a feature may need turning off with a build flag
   (the spectrum display, for instance).
4. Build (Makefile or `compile-with-docker.sh`), pack with `fw-pack.py`, and flash with the web flasher. Stock CEC
   can always be flashed back from the bootloader (hold PTT while turning the radio on).
5. Test on the radio: tuning, band changes, PTT, status reports, and that CHIRP programming still works.
6. DitDahDeck: a "UV-K5 (CEC + CAT)" radio using the FT-817 driver, with the radio's bands and FM/AM/SSB modes.

**Costs:** a firmware fork to carry forward with each new CEC release; each test cycle needs flashing the radio.

**First step:** ask KD8CEC whether he'd wire in his own CAT code upstream, which avoids a fork.

### 2. WSPR from the FT8 screen keeps its symbols

**Why:** sending WSPR straight from the FT8 screen (0x35, mode 2) transmits, but before sending, the screen redraw
(`SendDigitalMode` → `DisplayDigitalMode` → `ReadWSPRData`) loads the three stored WSPR slots over the first 48
bytes of the receive buffer the message is in, which would replace the first 128 symbols. Not yet confirmed on the
air (decode test with an RTL-SDR planned).

**Fix in the firmware:** copy the message to a local buffer before the redraw, as the stand-alone T.WSPR path
already does (`tmpWSPRBuff`). A few lines. DitDahDeck's other option, without a firmware change, is storing a
crafted message in slot 3 so the redraw puts the right bytes back.

### 3. Set power over the cable

**Why:** FT8 and WSPR use the VFO's Low / Mid / High, which can only be changed on the radio, outside the FT8
screen. A CEC message to pick the power (or the FT-817 CAT above) would let DitDahDeck use Low by default and Mid
for a weak-signal burst.

### 4. Report the VFO's band

**Why:** the radio transmits through the filter and power amplifier of its VFO's band, not the frequency
DitDahDeck sets. If the radio reported its VFO frequency when the FT8 screen opens, DitDahDeck could warn of a
mismatch for certain instead of assuming.
