> ⚠️ **Windows and Linux are untested.** These versions are brand new: they build, but nobody has used them with a radio yet. Expect problems, keep a copy of your log, and please tell us how it goes.

### New in 1.0.0-beta.2
- **Fix: sync between devices could wipe logs imported from other apps.** If you used sync in beta.1, update every
  device, then on the one that had the imported logs use Settings → Sync & backup → **Recover imported logs…**.
- **Windows and Linux** versions (including Raspberry Pi), **untested so far**.
- **Download your QSOs from QRZ, LoTW and Club Log** (Logbook ⋯).
- **Tiles on the Air:** send tile activations to Tiles; self-spots go straight to Tiles.
- **PARC Community:** self-spots, QRT and log uploads, with your own PARC API key.
- **Anonymous usage statistics**, only if you say yes when the app first opens. Totals at
  [ditdahdeck.com/stats](https://www.ditdahdeck.com/stats.html).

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
