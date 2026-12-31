> **Mac, Windows and Linux** have all been used on the air (FT-710 and G90: CAT, FT8 receive and transmit), and so
> has **Android** (FT8, FT4, RTTY, PSK31, Olivia, JS8, Feld Hell and CW by tone from a phone).

### DitDahDeck 1.1.0
A big update after 1.0.0: more modes, more programs, better planning, and a faster start.

**New modes on the Digital screen**
- **MSK144** (meteor scatter on 6 m and 2 m) and **Q65** (6 m ionoscatter, EME, rain scatter), answered and logged
  like FT8.
- **MFSK16/32 and THOR** built in (no fldigi needed, so they work on the phone too), and **SSTV receive** (Robot,
  Martin, Scottie and PD modes) with a picture gallery.
- **Contest mode in every mode:** serial numbers, a dupe check per band and mode and the exchange logged, on CW
  (contest keys on F1–F8), SSB (what to say) and RTTY and the other keyboard modes (contest macros).

**More programs**
- **US Islands (USI)**, **Towers On The Air**, lighthouses (**WLOTA**, **ARLHS**), castles (**WCA**), beaches
  (**BOTA**) and **Pueblos y Parajes (PPOTA)**: spots, NEW tags, activating, log files and the program information
  window. USI islands show on Nearby too, and Nearby lists everything closest first.

**Planning and activating**
- **Trips:** every program you can find by place, picked from a Programs list, and the drive split into **travel
  days each way** (+ Add stop).
- **Weather in Schedules:** the forecast for the activation's hours with warnings for storms, gusts, rain, heat
  and cold. **Reminders** 10 minutes before a schedule starts, with Start it now.
- **Activation timer**, a to-chase list (☆ on a NEW reference), frequency memories (★), and more than one logbook.

**Radio and station**
- **SWR sweep with a NanoVNA** (H4 or F V2, stock firmware or DipStick) over USB: Rig ▾ → Antenna.
- **Licences for Canada, the UK, New Zealand, Australia and Japan**, as well as the US, checked before you transmit.
- The FT-710's own **TX time-out timer**, offered after connecting (it changes nothing without your yes).

**Also:** faster start-up (maps, JS8, the keyboard modes, Q65, MSK144 and SSTV load when first used), keyboard
shortcuts you can change, a reminder when the log hasn't been backed up or synced for two weeks, an optional offer
to report an error as a GitHub issue, guided tours from the ? help, JS8 messages and relays, and a once-over on the Mac and Android: trackpad
scrolling tunes a step at a time, menus and windows fit, and buttons on a phone are big enough to tap.

**Not yet tried on the air:** MSK144, Q65, MFSK, THOR and SSTV pass DitDahDeck's own tests (SSTV against
pictures made by another program), and the NanoVNA sweep has only met a simulated NanoVNA. Reports from the air and
the bench are very welcome.

The full list is at [ditdahdeck.com/changes](https://www.ditdahdeck.com/changes.html). Before you start, export your
log from any app you use now (ADIF), and in DitDahDeck use Logbook ⋯ → Export ADIF now and then.

### Install
- **Mac** (Apple silicon and Intel: one file): open the `.dmg` and drag DitDahDeck to Applications. The app isn't
  signed with an Apple Developer ID yet, so the first time macOS refuses to open it: go to **System Settings →
  Privacy & Security** and press **Open Anyway**. Do this once for each new version.
- **Windows** (10 or 11; x64, or arm64 for ARM PCs): run the installer. Windows may say **Windows protected your
  PC** because the app isn't signed with a Microsoft certificate yet: press **More info → Run anyway**.
- **Linux** (x64, or arm64 for a Raspberry Pi 4/5): the **AppImage** runs on almost any distribution (make it
  executable, then open it); the **.deb** is for Ubuntu, Debian, Mint and Raspberry Pi OS. Once, so the app can open
  the radio's USB port: `sudo usermod -aG dialout $USER`, then log out and back in.
- **Android** (8.0 or newer): download the `.apk` on the phone or tablet, open it and allow installing from your
  browser or file manager when Android asks. Updating over an earlier test copy signed with a different key needs an
  uninstall first: export your log before you uninstall.

The [guide](https://www.ditdahdeck.com/guide.html) walks through setting up your station and radio.

### Please tell us what goes wrong
- [Report a bug](https://github.com/ivanemoore/ditdahdeck/issues/new?template=bug_report.yml), [suggest a
  feature](https://github.com/ivanemoore/ditdahdeck/issues/new?template=feature_request.yml), or [send a radio
  report](https://github.com/ivanemoore/ditdahdeck/issues/new?template=radio_report.yml) (which radios work, and how).
- A diagnostics report helps a lot: Help → Report a Problem (Mac) or Settings → Advanced → Diagnostics. It leaves out
  passwords and API keys, but issues are public, so read it before you attach it.
- No GitHub account? Email ivan@k7sty.com.

DitDahDeck says when a newer version is out (turn that off in Settings → Display).

### What's in it
See the [changelog](https://github.com/ivanemoore/ditdahdeck/blob/main/CHANGELOG.md). Changes since the last release
are listed below.

### Google Play release notes (1.1.0, under 500 characters)
```
DitDahDeck 1.1.0. New modes: MSK144, Q65, MFSK, THOR and SSTV receive. Contest mode in every mode. More programs: USI islands, towers, lighthouses, castles, beaches and pueblos. Trips search every program, with travel days each way. Weather and reminders for schedules. NanoVNA SWR sweep. Licences for Australia and Japan. Faster start, bigger buttons on phones, and the status bar follows the app's theme.
```
