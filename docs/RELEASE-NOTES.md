> **Windows** has been used on the air (FT-710: CAT, FT8 receive and transmit). **Linux** is early: CAT control works,
> but radio audio hasn't been confirmed on a real Linux machine yet. Please tell us how it goes.

### New in 1.0.0-beta.4
- **New references for every program:** NEW PARK, NEW SUMMIT, NEW WWFF, NEW BUNKER… in the spot list for references
  not in your log, and a filter to show only those, for every program.
- **FT8/FT4 Band activity filters:** only new DXCC, new grids, new on this band, activators or new references; hide
  worked stations; a **New references** hunt; and automatic **Find spot** that keeps your Tx offset in a clear lane.
- **CW without a cable on the G90** (and other radios with no CW over CAT): CW by audio tone, keyed with CAT PTT and
  landing exactly on your listening frequency.
- **Never stuck transmitting:** time limits on every transmission, a watchdog in the desktop app that releases PTT if
  the app hangs, and PTT off on every connect. Turn on your radio's own time-out timer too (the guide says how).
- **Smoother radio control:** PTT, frequency and mode changes go ahead of background reads, and Settings → Radio →
  Polling sets how often the radio is read.
- **Rig ▾ → Check controls:** a few minutes to check each control on your radio and send a radio report. Especially
  useful for radios not yet confirmed on real hardware.
- **Audio that looks after itself:** each radio remembers its sound card, the audio reopens when it stalls or comes
  back, and a **No audio** bar shows if it stays silent.
- **FT-710:** CW controls in Rig ▾, a calibrated power reading, 40 W recommended for data modes.
  **G90:** Squelch, ATU, CW speed and tone in Rig ▾ (Split and Compressor removed: the G90 ignores them over CAT).
- **Fixes:** Google Drive sync on the Play Store copy, RTTY gibberish from noise, digital modes moving to their usual
  frequency, desktop Copy buttons, Linux window and serial port help.
- **What's new** opens in the app after an update, and **Copy diagnostics** makes bug reports easy.

The full list is at [ditdahdeck.com/changes](https://www.ditdahdeck.com/changes.html).

**This is a beta for public testing.** DitDahDeck works, but expect rough edges. Before you start, export your log
from any app you use now (ADIF), and in DitDahDeck use Logbook ⋯ → Export ADIF now and then.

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

### Google Play release notes (beta.4, under 500 characters)
```
New: NEW PARK / NEW SUMMIT tags for every program; FT8 Band activity filters (new DXCC, grids, activators, new references) and automatic Find spot; CW by audio tone for radios without CW over CAT; time limits and PTT-off on connect so the radio is never left transmitting; Rig > Check controls; each radio remembers its sound card, with a No audio warning. Fixed: Google Drive sync, RTTY noise, digital mode frequencies.
```
