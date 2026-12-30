> **Mac, Windows and Linux** have all been used on the air (FT-710 and G90: CAT, FT8 receive and transmit), and so
> has **Android** (FT8, FT4, RTTY, PSK31, Olivia, JS8, Feld Hell and CW by tone from a phone).

### New in 1.0.0-beta.9
- **Android: Download US database (FCC)** (Settings → Advanced → Offline callsigns) now works on the phone too. It
  downloads the FCC's weekly license file (about 170 MB, so Wi-Fi is best) and builds the database in a few minutes.
- **Android from Google Play:** when a newer version is out, the bar's button is **Update in Play Store**.
- **Fixes:**
  - **FT8 hunting started calling CQ** after working a station that had called you. It now goes back to hunting.
  - **Put in an activation → Tiles** saved the program as "TILES", so those QSOs couldn't be sent to Tiles on the
    Air. QSOs already saved that way are put right when the log loads.
  - **The "newer version is out" notice** appeared before the release was published. It now waits for the release.
- The waterfall starts with the selected frequency in the middle. On the Waterfall strip (and JS8, PSK, RTTY, Olivia, Hell and WSPR, where it sits inside the Digital screen), your transmit or receive frequency (the CW pitch in CW) is kept in the centre; the part beyond the audio is dark. Turn it off in the waterfall's look menu (Keep the selected frequency in the centre). New − and + buttons by the look button (or the mouse wheel over the waterfall) show more or less of the audio; ◎ centres it now; the look menu's Span sets it too, and it's remembered. With centring off, scroll sideways (or Shift + wheel) to slide along.
- FT8: while a station you're calling is busy, the next one in line is worked. With "when they're free", if the station you're calling answers someone else and another station is waiting in the line and free, DitDahDeck works that one now and puts the busy station back at the front of the line, marked busy; it's called again once it's free (73 / RR73 / CQ) and nothing else is going on. My activity says so ("N0XYZ is busy with W1ABC: working N0ABC meanwhile, back to N0XYZ after"). The 3-minute give-up still counts from when it first went busy. With nobody else waiting, it waits as before.
- Digital frequencies follow your IARU region. Settings → Region (Auto from your grid, or 1, 2 or 3) sets where each band starts, the CW and phone segments, and the digital modes' usual frequencies: in Regions 1 and 3, PSK, RTTY, Olivia and Hell on 40 m go to the narrow-band part of the band (PSK 7.040, RTTY 7.043, Olivia 7.0385) instead of 7.070–7.080 (phone outside the Americas), RTTY on 80 m to 3.590, and FT4 on 80 m to 3.568 in Region 3 (as WSJT-X has it). FT8, FT4, JS8 and WSPR are otherwise the same worldwide.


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

### Google Play release notes (beta.7, under 500 characters)
```
New: build the offline US callsign database (FCC) right on the phone, in Settings > Advanced > Offline callsigns. Update notices now open the Play Store. Fixed: FT8 hunting started calling CQ after working a station that had called you; QSOs put in a Tiles activation couldn't be sent to Tiles on the Air; the update notice showed before the new version was available.
```
