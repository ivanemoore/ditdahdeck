# DitDahDeck FAQ

Short answers to common questions. The [How-To guide](HOWTO.md) has the details.

**On this page:** [The basics](#the-basics) · [Installing](#installing) · [Radios](#radios) ·
[Operating](#operating) · [Your log and your data](#your-log-and-your-data) ·
[When something goes wrong](#when-something-goes-wrong) · [The project](#the-project)

## The basics

### What is DitDahDeck?
A ham radio app that puts rig control, spots and logging on one screen, with FT8, CW and other digital modes built in.
It's made for hunting and activating (POTA, SOTA and other programs), at home or in the field.

### What does it cost?
Nothing. It's free and open source, with no ads and no account to sign up for.

### What does it run on?
Mac, Windows 10 and 11, Linux (including a Raspberry Pi 4 or 5) and Android 8 or newer. Get it from the
[download page](https://www.ditdahdeck.com/download.html).

### Is there an iPhone or iPad version?
No.

### Is it finished?
Not yet: it's in public beta. It's used on the air, but expect some rough edges, and
[back up your log](#how-do-i-back-up-my-log). Version 1.0 comes when there are no serious open bugs, not on a set date.
The [roadmap](FUTURE.md) shows what's left.

### Do I need the internet?
Not to control the radio, decode FT8 or log. You need it for spots, callsign lookup, maps you haven't saved, sync and
uploads. Uploads and self-spots made without a signal wait, and go out when you're back online.

## Installing

### Why does my computer warn me about it?
The app isn't signed with a paid Apple or Microsoft certificate yet, so your computer doesn't recognize who made it.
- **Mac:** go to System Settings → Privacy & Security and press **Open Anyway**. You do this once for each new version.
- **Windows:** press **More info → Run anyway**.

Only download it from [ditdahdeck.com](https://www.ditdahdeck.com) or this repository's
[releases](https://github.com/ivanemoore/ditdahdeck/releases). If you'd rather not trust a download, you can read the
code and [build it yourself](../CONTRIBUTING.md#building-it-yourself).

### Is it on Google Play?
Not yet. Google wants at least 12 people to test it for 14 days first.
[You can be one of them](https://www.ditdahdeck.com/download.html#testers), even without a radio. Until then, install the
`.apk` from the download page.

### Android says "App not installed". What now?
A copy signed with a different key is in the way, usually because you're switching between Google Play and the `.apk`.
**Export your log first** (Logbook ⋯ → Export ADIF), because uninstalling deletes it. Then uninstall the old copy, install
the new one and import the file.

### How do I update?
DitDahDeck tells you when there's a newer version. Download it and install it over the old one. Your log and settings
stay.

## Radios

### Will it work with my radio?

| | Radios |
|---|---|
| **Used on the air** | Yaesu FT-710, Xiegu G90 |
| **Supported, waiting for reports** | Yaesu FT-891, FT-991/991A, FTDX10, FTDX101D/MP, FTX-1, FT-817/818, FT-857, FT-897 |
| | Icom IC-7300, IC-705, IC-7610, IC-9700, IC-7100 |
| | Kenwood TS-480, TS-590S/SG, TS-890S, TS-990S |
| | Elecraft KX2, KX3, K3/K3S, K4 |
| | Xiegu X6100, X6200, G106, X5105 |
| | QRP Labs QMX/QMX+, (tr)uSDX, FlexRadio 6000/8000 |

"Waiting for reports" means the support was written from the radio's documentation or Hamlib and tested on a simulator,
not on the real radio. If you have one, please [send a radio report](https://github.com/ivanemoore/ditdahdeck/issues/new?template=radio_report.yml),
even if everything works.

### Mine isn't listed. Can I still use it?
Probably. If FLRig or Hamlib's rigctld can control it, DitDahDeck can work through them. On a computer this needs a
version newer than 1.0.0-beta.5.

For a radio with no computer control, such as a handheld or an older rig, choose **Other radio**. You set the radio by
hand, and spots and logging work as usual.

### Do I need an audio interface for FT8?
Only if your radio has no USB sound card. The FT-710, the Icoms and the QMX have one. The G90, FT-891, FT-817 family,
KX2, KX3 and (tr)uSDX don't, so they need an interface such as a Digirig.
[Set up your radio](HOWTO.md#3-set-up-your-radio) covers each one.

### Can I send CW from the keyboard if my radio has no command for it?
Yes, with a keying cable, or with **Audio tone, no cable**, which sends a clean keyed tone through the radio's audio
input. Choose either in Settings → Radio → CW sending.

### Could it leave my radio stuck transmitting?
It's built to prevent that: every transmission has a time limit, and connecting always turns PTT off first. Turn on your
radio's own time-out timer too, because it still works if the computer freezes or the cable comes loose.
[How the limits work](HOWTO.md#never-stuck-transmitting).

## Operating

### Can I activate several references at once?
Yes. Add every reference you're at, from any mix of programs, and each contact counts for all of them. When you finish,
you get a log file for each one in that program's format.

### Does it upload my activation logs?
To Tiles on the Air, yes. For POTA, SOTA, WWFF and the others, it saves the right file and you upload it on the program's
website.

Contacts can go straight to QRZ, Club Log, World Radio League, eQSL and LoTW. For LoTW, a computer signs them with
TQSL, and Android saves a file for you to sign.

### Do I still need WSJT-X or JS8Call?
Not for FT8, FT4, JS8 or WSPR: they're built in. If you prefer the originals, DitDahDeck can run beside them and log
their contacts (Settings → Logging → Companion apps).

FT2 and JTTY aren't supported yet. [Here's why](FUTURE.md#ft2).

### Does it work with Ham2K PoLo?
Yes. It can send each contact to PoLo, or any logger that accepts WSJT-X messages, as you log it. Turn on **Logging over
UDP** in Settings → Logging.

### Will FT8 run by itself?
It can call CQ, answer callers in turn and log them, but you're still the control operator. Stay at the radio while it
runs, and follow your license's rules.

### Can I use it for contests?
For casual contesting, yes: it has a contest calendar and exports Cabrillo logs. It doesn't have a full contest mode with
serial numbers and automatic exchanges yet.

## Your log and your data

### Where is my log kept?
On your own device. DitDahDeck has no server that holds logs, and I can't see yours.

### How do I back up my log?
- **Computer:** it saves a copy every day the log changes and after each activation, in Documents/DitDahDeck Backups. You
  can add a second copy in iCloud Drive or another synced folder.
- **Android:** it keeps daily copies on the phone, which Android's Google backup can save to your account.
- **Any time:** Logbook ⋯ → **Export ADIF**.

Syncing isn't a backup: if you delete a contact, it's deleted on your other devices too.

### Can I bring in my old log?
Yes. Import an ADIF file from almost any logger, or download your contacts from QRZ, LoTW or Club Log.

### How does sync work?
It keeps your log and settings the same on all your devices, through a hidden folder in your own Google Drive. It's off
until you turn it on, and DitDahDeck can't see anything else in your Drive.

### What does it send about me?
Nothing to me, unless you agree to the anonymous usage report when you first open it. That covers things like the app
version, radio model and features used, never your callsign, location or log. You can turn it off in Settings → Advanced →
Usage statistics.

When you use a service such as spotting, QRZ or PSK Reporter, it gets what it needs to work. The
[privacy policy](privacy.md) lists it all.

## When something goes wrong

### It won't connect to my radio
1. Close any other program that's using the radio.
2. Press **Find my radio** in Settings → Radio.
3. Check that the baud rate matches the one in your radio's menu.

**On Linux**, run `sudo usermod -aG dialout $USER` once, then log out and back in.
**On Windows**, if no COM port appears, install the
[Silicon Labs driver](https://www.silabs.com/developers/usb-to-uart-bridge-vcp-drivers).

### The radio transmits but makes no power
The audio isn't reaching the radio.
- **Windows:** it often leaves the radio's sound card muted.
  [Check the sound settings](HOWTO.md#1-install) in step 4 of the Windows instructions.
- **Android with an FT-710:** some phones can't send audio to the radio's built-in sound card. Use an interface such as a
  Digirig on the rear DATA jack.

### FT8 isn't decoding anything
Check the audio input in Settings → Radio. If **DT** on the Digital screen is off by more than about half a second,
press **Time sync**.

### I don't see any spots
A filter is probably hiding them. Use **Spot Filters → Reset all spot filters**.

### Sync says "insufficient authentication scopes" or that Drive access wasn't allowed
The Google Drive box was left unticked when you signed in. Turn sync off, turn it on again, and tick the box on Google's
page.

### My problem isn't here
Look in [Troubleshooting](HOWTO.md#15-troubleshooting), then
[report a bug](https://github.com/ivanemoore/ditdahdeck/issues/new?template=bug_report.yml). Attach the diagnostics report
from Settings → Advanced. It leaves out passwords and API keys, but it includes your callsign and settings and the report
is public, so read it first.

No GitHub account? Email [ivan@k7sty.com](mailto:ivan@k7sty.com).

## The project

### Who makes it?
Ivan Moore, K7STY, as a hobby. I wanted something that worked the way I operate, and shared it in case it suits others.
Replies can take a few days.

### Was it written with AI?
Yes, much of the code was written with Claude, Anthropic's AI. I decide what it does and test it on my own radios. It also
builds on other people's open source work, [credited in the README](../README.md#license).

### How do I ask for a feature?
Check the [ideas so far](FUTURE.md), then
[suggest it](https://github.com/ivanemoore/ditdahdeck/issues/new?template=feature_request.yml). If someone has already
asked, add a 👍 to theirs.

### How can I help?
Try it on your radio and tell me what happens, join the
[Google Play test](https://www.ditdahdeck.com/download.html#testers), fix something in the guide, or write code. Start with
[CONTRIBUTING](../CONTRIBUTING.md).

### Can I change it or share my own version?
Yes. It's under the [GNU GPL, version 3 or later](../LICENSE). If you share a changed version, you have to share its source
code under the same license.
