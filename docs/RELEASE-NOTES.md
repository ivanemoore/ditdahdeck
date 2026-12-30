> **Mac, Windows and Linux** have all been used on the air (FT-710 and G90: CAT, FT8 receive and transmit), and so
> has **Android** (FT8, FT4, RTTY, PSK31, Olivia, JS8, Feld Hell and CW by tone from a phone).

### DitDahDeck 1.0.0
The first full release, after nine betas on the air from Mac, Windows, Linux and Android phones. Thank you to everyone
who tested and reported problems.

**New since 1.0.0-beta.9**
- **Asks before transmitting outside your privileges:** set your US licence class in Settings → Station → **Licence**
  (Technician, General or Amateur Extra). Before PTT, CQ, Enable TX, CW or a beacon, DitDahDeck checks you're inside
  the band in your IARU region and inside your class's CW, data or phone segments, and asks first if not.
- **Band menus follow your region** (no 1.25 m outside the Americas), and **Heard me pauses while the map is hidden**.
- **Fixes:** Android's **Download US database (FCC)** no longer fails with "HTTP 403"; one missed status question
  from a Kenwood, QMX or truSDX radio is no longer an error; waterfall scale labels don't run together; the band menu
  shows the whole frequency; tidier Settings → Station and waterfall bar.

**Recently added** (in the last betas): the waterfall kept centred on your frequency with zoom (− + ◎), WSPR
click-to-set with its 1400–1600 Hz window marked, band plans and digital frequencies for your IARU region, FT8 working
the next station in line while the one you're calling is busy, Heard me kept across restarts, and the offline US
callsign database built on the phone.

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

### Google Play release notes (1.0.0, under 500 characters)
```
DitDahDeck 1.0.0, the first full release. New: set your licence class (Settings > Station) and DitDahDeck asks before transmitting outside your privileges or band; band menus follow your IARU region. Fixed: the offline US callsign download (FCC) failing with HTTP 403; waterfall scale labels running together. Recent betas added a centred waterfall with zoom, WSPR click-to-set, and region digital frequencies.
```
