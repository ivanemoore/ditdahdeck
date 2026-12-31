# Google Play listing — draft

**App name (30 max):** DitDahDeck

**Short description (80 max):**
Rig control, POTA/SOTA spots, logging, FT8, CW for Yaesu, Icom, Xiegu, QMX

**Full description (4000 max):**
DitDahDeck is a free, open-source companion for amateur radio operators, built for the shack and for Parks on
the Air, SOTA and other portable activations. Plug your radio into your phone or tablet with a USB OTG cable
and run everything from one screen.

RIG CONTROL
• Yaesu (FT-710, FT-891, FT-991, FTDX10/101, FTX-1, FT-817/857/897), Icom (IC-7300, IC-705, IC-7610, IC-9700,
  IC-7100), Xiegu (G90, X6100, X6200, G106, X5105), Kenwood (TS-480, TS-590, TS-890, TS-990), Elecraft (KX2, KX3,
  K3, K4), FlexRadio (network), QRP Labs QMX/QMX+ and (tr)uSDX over USB or Bluetooth;
  rigctld and FLRig over the network
• Find my radio works out which radio is plugged in
• Frequency, band, mode, power, tuner, PTT, VFO A/B, filters, noise reduction and live meters
• Never left transmitting: time limits on every transmission, PTT off whenever it connects

SPOTS AND HUNTING
• Live spots from POTA, SOTA, WWFF, WWBOTA, HOTA, LLOTA, GMA, US Islands, lighthouses, castles, DX clusters and more
• Tap a spot to tune the radio and fill in the log
• NEW PARK, NEW SUMMIT, NEW WWFF… marks references you haven't worked, for every program
• Map of spots, worked grids and band activity; alerts and watch lists

DIGITAL AND CW
• FT8 and FT4 with automatic QSOs, CQ, hunting (new DXCC, new grids, activators, new references, your own lists),
  Band activity filters, automatic clear-frequency finding, DXpedition Hound mode
• Colour-coded band activity like WSJT-X, PSK Reporter "heard me" map
• JS8 built in (chat, heartbeats and directed messages, compatible with JS8Call)
• MSK144 and Q65; SSTV pictures
• PSK31/63/125, RTTY, Olivia, Contestia, MFSK, THOR and Feld Hell keyboard modes; the other fldigi modes through fldigi;
  WSPR beacon and decoder
• CW keyboard and macros (even on radios without CW over CAT, as a keyed tone), CW decoder

LOGGING
• Fast logging with callsign lookup (QRZ, HamQTH, HamDB, Callook) and an offline US callsign database
• Activation files for POTA, SOTA, WWFF and others; self-spotting and QRT
• Upload to QRZ Logbook, Club Log, World Radio League and eQSL; LoTW export
• Works offline in the field — uploads catch up when you're back online
• WSJT-X compatible UDP logging to apps like Ham2K PoLo

PRIVACY
No account, no ads, no tracking. Your log and settings stay on your device.

Requires an amateur radio licence and a supported radio with a USB connection (OTG adapter/cable).
DitDahDeck is open source (GPL-3.0): github.com/ivanemoore/ditdahdeck

**Category:** Tools (or Communication)   **Tags:** ham radio, amateur radio, POTA
**Contact email:** (your support address)   **Website:** https://ditdahdeck.com

---

## App content answers

- **Ads:** No ads.
- **App access:** All functionality available without special access (no login). Note for reviewers: "Radio
  control needs a supported amateur transceiver over USB; spots, map, logging and settings work without one."
- **Content rating:** Utility / productivity app; no violence, sexual content, gambling or user-generated
  content shared between users → rated Everyone / PEGI 3.
- **Target audience:** 18 and over (licensed operators). Not designed for children.
- **Data safety:**
  - Does the app collect or share user data? **No** data is collected by the developer. Data the user
    chooses to send to third-party services with their own accounts (spots, logbook uploads, callsign lookups)
    is user-initiated. Google's guidance: data sent directly from the app to a third party at the user's
    request still counts as "shared". The cautious answer:
    - **Location → Approximate location:** collected? No (processed on device to compute a grid square, not
      sent). Shared? Only as the grid square the user puts in spots/uploads → declare *Approximate location —
      shared, optional, purpose: App functionality*.
    - **Personal info → Name / other info (callsign):** shared when the user spots or uploads → *Other info —
      shared, optional, App functionality*.
    - **Audio:** processed on device only, not collected or shared.
    - **App activity → App interactions** and **App info and performance → Other app performance data:**
      *collected* (anonymous usage report, only after the user says yes), not shared, **optional**, purpose
      *Analytics*, not linked to the user's identity. **Device or other IDs:** collected (a random install id
      made by the app), optional, Analytics. Users can turn it off; data deleted after 90 days.
    - Data encrypted in transit: **Yes** (HTTPS) — except DX cluster telnet, which is plain text: answer
      "Yes" only if you consider that acceptable, otherwise note it.
    - Users can request deletion: data is stored on device; uninstalling deletes it.
- **Permissions declared:** RECORD_AUDIO (radio receive audio for FT8, CW and other digital-mode decoding), location (grid square,
  optional), USB host (radio control), network.
- **Privacy policy:** https://www.ditdahdeck.com/privacy.html

## Screenshots

Ready to upload, in `docs/store/screenshots/` (made from the demo with fake calls, so no real station's data appears):

| File | Size | Caption |
|---|---|---|
| phone-1-spots.png | 1080 × 2160 | Live POTA, SOTA, WWFF and more spots: tap one to tune the radio |
| phone-2-activate.png | 1080 × 2160 | Activate: note the calls in a pile-up and log them one by one |
| phone-3-ft8.png | 1080 × 2160 | Built-in FT8 and FT4 with automatic sequencing |
| phone-4-js8.png | 1080 × 2160 | Built-in JS8: chat, heartbeats and automatic replies |
| phone-5-log.png | 1080 × 2160 | Your logbook, grouped by activation, with uploads to POTA, LoTW and more |
| tablet-1-main.png | 1920 × 1200 | Spots, map and radio control side by side on a tablet |
| tablet-2-ft8.png | 1920 × 1200 | FT8 on a tablet: waterfall, decodes and the map |

Play takes 2 to 8 phone screenshots (16:9 or 9:16, each side 320 to 3,840 px) and up to 8 each for 7-inch and 10-inch tablets.
