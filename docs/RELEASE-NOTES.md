> **Mac, Windows and Linux** have all been used on the air (FT-710 and G90: CAT, FT8 receive and transmit), and so
> has **Android** (FT8, FT4, RTTY, PSK31, Olivia, JS8, Feld Hell and CW by tone from a phone).

### New in 1.0.0-beta.6
- **FT8 / FT4:**
  - **Band activity: Keep** how much history (the last 1 to 30 minutes, or 100 to 1000 decodes; 5 minutes to start).
  - **Match my Custom hunt:** the list shows only what your Custom hunt would answer.
  - **New references in Hunt → Custom…:** activators at a park or summit you haven't worked, even stations you've worked before.
  - **Leaving Digital while FT8 is calling CQ, hunting or in a QSO asks first:** stop it, or keep it running in the
    background with the radio left exactly where it is.
  - **SSB / CW / Digital keep the band you're on.**
- **Fixes:**
  - **NEW PARK** showed for a park worked through a spot on two programs (PARC + POTA).
  - **FLRig, rigctld and fldigi** couldn't connect from the desktop app (Mac, Windows and Linux).
  - **Keyboard shortcuts:** ⌘↓ / ⌘↑ in a text box retuned the radio.
  - **Windows:** notifications didn't show, the digits used Courier, and the tray icon ignored a left click.
  - **Windows and Linux:** .adi files didn't open when the app was closed.
  - **Mac:** the safeStorage warning at start-up is gone.
- **Phones, tablets and small screens:**
  - **Phone turned sideways:** the page scrolls, so nothing is out of reach.
  - **Tablet held upright:** the map and logbook go across the top.
  - **Small phones and touch screens:** controls fit on a row and buttons are finger-sized.
  - **Raspberry Pi displays and 1366 × 768 laptops:** the layouts fit.
- **PARC:** direct PARC spotting and log upload are switched off for now. PARC spots go through Spothole or a DX
  cluster, and PARC logs are saved for upload on parc-community.com.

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

### Google Play release notes (beta.6, under 500 characters)
```
New: Band activity history limit and a Match my Custom hunt filter; New references in the Custom hunt; leaving Digital while FT8 is busy asks whether to stop it or keep it running; SSB/CW/Digital keep your band. Fixed: NEW PARK on parks worked via PARC+POTA spots; layouts on phones turned sideways, tablets held upright and small phones; bigger touch targets. PARC direct spotting is off for now.
```
