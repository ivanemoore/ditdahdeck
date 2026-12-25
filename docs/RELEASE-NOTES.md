> ⚠️ **Windows and Linux are untested.** These versions are brand new: they build, but nobody has used them with a radio yet. Expect problems, keep a copy of your log, and please tell us how it goes.

### New in 1.0.0-beta.3
- **More radios:** Yaesu FT-891, FT-991/991A, FTDX10, FTDX101D/MP, FTX-1 and FT-817/818/857/897; Icom IC-7300, IC-705,
  IC-7610, IC-9700 and IC-7100; Kenwood TS-480, TS-590, TS-890 and TS-990; Elecraft KX2, KX3, K3 and K4; FlexRadio
  6000/8000; Xiegu X6100, X6200, G106 and X5105; Hamlib rigctld and FLRig. Most aren't confirmed on real hardware yet:
  the app asks you to report how it went the first time you connect one.
- **Find my radio** (Settings → Radio): detects the radio, port, speed and CI-V address.
- **JS8 built in**, with automatic replies, logging and two speeds at once; JS8 stations on the map.
- **FT8:** portable and nonstandard calls fixed (W1AW/5AR no longer heard you as "K7ST"), DXpedition **Hound mode**,
  combined DXpedition replies understood, and CQ no longer stops after one QSO.
- **Transmit by CAT, VOX or a serial line** (Digirig and similar), and CW keying on a serial line.
- **Logbook:** put QSOs in an activation afterwards (for when you forgot to set it up first).
- **Map:** OpenFreeMap maps in several styles, colours you choose for Heard me and your QSOs, the Heard me summary on
  hover.
- **More modes:** Contestia, an fldigi bridge, WSPR compound calls, decoded FT8 messages on the waterfall.
- **Android:** radio audio through Android's own audio system (fixes the FT-710 dropping off USB), choose the USB sound
  card, phone Log tab shows the whole logbook.
- After updating, a note confirms your settings carried over and links to what's new.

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
