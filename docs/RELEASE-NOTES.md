> **Mac, Windows and Linux** have all been used on the air (FT-710 and G90: CAT, FT8 receive and transmit), and so
> has **Android** (FT8, FT4, RTTY, PSK31, Olivia, JS8, Feld Hell and CW by tone from a phone).

### New in 1.0.0-beta.5
- **Keyboard modes (PSK, RTTY, Olivia, Feld Hell) work more like fldigi:** a **Working** line with their call, name
  and QTH, filled in from what they send and saved with the QSO; a station calling you goes into the call box by
  itself; the received text is laid out by turns (TX and RX blocks with the time); a red bracket on the waterfall
  shows the signal being decoded, and the noise is kept dark.
- **Feld Hell reads like a page:** wrapped lines, smoothed, on a paper-white or dark background, Small, Medium or
  Large, and blank between transmissions.
- **Your name** in Settings → Station, used by the exchange macro ("name Ivan"), {MYNAME} in CW macros and Cabrillo.
- **Fixes:**
  - Android FT8/FT4 transmitted only 3 seconds.
  - Since beta.4, the FT-710 and G90 were polled hundreds of times a second. That cut off keyboard CW, dropped the
    FT-710's USB audio and dropped the G90's USB on a phone.
  - FT-710 keyboard CW was cut off after a second, and its BK delay showed as "4 ms".
  - CW by audio tone was transmitted twice, overlapping.
  - "?CALL?" was sent by the keyboard macros when the call box was empty.
  - Desktop network requests timed out where IPv6 is broken (Linux).
  - The phone map ran under the bottom tabs, and phone controls ran off the screen.
  - Upload failures now stay on screen with the reason.
- **Settings tidied:** JS8 on the Digital page, the CAT traffic log under Advanced → Diagnostics, and new sections for
  Uploads, Worked references, Meters, and Phone and radio.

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

### Google Play release notes (beta.5, under 500 characters)
```
New: PSK, RTTY, Olivia and Feld Hell work more like fldigi: a Working line with their call, name and QTH, callers fill the call box, TX/RX blocks, a bracket on the waterfall over the signal, cleaner noise, and Feld Hell as a readable page. Your name in Settings for the exchange. Fixed: FT8/FT4 transmitting only 3 s on Android, a radio polling flood since beta.4, FT-710 keyboard CW cut off, CW by tone sent twice, ?CALL? in macros.
```
