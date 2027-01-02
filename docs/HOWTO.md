# DitDahDeck How-To

A walk-through of DitDahDeck, from installing it to uploading your log after an activation. DitDahDeck runs on a Mac,
Windows or Linux computer and on Android phones and tablets, and works the same way on each. The screenshots come
from the computer app connected to an FT-710 during a POTA activation; the phone layout is shown in
[section 13](#13-on-a-phone).

**Contents**
1. [Install](#1-install)
2. [Set up your station](#2-set-up-your-station)
3. [Set up your radio](#3-set-up-your-radio)
4. [The main screen](#4-the-main-screen)
5. [Hunting: spots and the log bar](#5-hunting-spots-and-the-log-bar)
6. [Activating](#6-activating)
7. [The Digital screen: FT8, FT4, PSK, RTTY, Olivia, Hell, JS8, WSPR, SSTV](#7-the-digital-screen-ft8-ft4-psk-rtty-olivia-hell-js8-wspr-sstv) (and fldigi's modes)
8. [CW](#8-cw)
9. [The logbook](#9-the-logbook)
10. [After the activation: log files and uploads](#10-after-the-activation-log-files-and-uploads)
11. [Statistics and the calendar](#11-statistics-and-the-calendar)
12. [In the field](#12-in-the-field)
13. [On a phone](#13-on-a-phone)
14. [On a Mac, Windows or Linux](#14-on-a-mac-windows-or-linux)
15. [Troubleshooting](#15-troubleshooting)

---

## 1. Install

**Mac**
1. Download the `.dmg` from [ditdahdeck.com](https://www.ditdahdeck.com/download.html) (one file for Apple silicon
   and Intel Macs).
2. Open it and drag DitDahDeck to Applications.
3. The first time you open it, macOS refuses (the app isn't signed with an Apple Developer ID yet). Go to
   **System Settings → Privacy & Security** and press **Open Anyway**. You only do this once per version.
4. The first time DitDahDeck listens to the radio, macOS asks whether it may use the **microphone** (that's the
   radio's USB audio): allow it. If you said no, turn it on in System Settings → Privacy & Security → Microphone.
   The first time it talks to a logging program or rig-control server on your network (PoLo, rigctld, FLRig, fldigi),
   macOS may ask about the **local network**: allow it too. The FT-710 and G90 need no driver on a current macOS.

> **Windows** has been used on the air with an FT-710 (Windows 11 on ARM): CAT control, FT8 receive and transmit
> with PSK Reporter reports. **Linux** has been used on the air with a G90 (a Linux laptop): CAT control, FT8 receive and
> transmit with PSK Reporter reports. Please report how it goes with your radio and computer.

**Windows** (10 or 11)
1. Download the installer (`…-windows-x64.exe`, or `…-windows-arm64.exe` for ARM PCs) and run it.
2. Windows may say **Windows protected your PC**, because the app isn't signed with a Microsoft certificate yet:
   press **More info → Run anyway**.
3. The FT-710 and G90 drivers come from Windows Update. If no COM port shows up when you press Connect, install the
   [Silicon Labs CP210x driver](https://www.silabs.com/developers/usb-to-uart-bridge-vcp-drivers).
4. Check the radio's sound card in Windows' Sound control panel (Win+R, `mmsys.cpl`); Windows often leaves a new one
   muted or very low (after changing a level, press **Apply** or **OK**: the change may only take effect then):
   - **Playback → Speakers (USB Audio Device) → Properties → Levels:** unmuted and high (80–100). This is the audio to
     the radio: muted or low, the radio is keyed but makes no power.
   - **Recording → Microphone (USB Audio Device) → Properties:** **Levels** unmuted, about 50–75 (the receive level
     bar on the FT8 screen should sit in the middle); **Listen:** "Listen to this device" off; **Advanced:** 48000 Hz,
     and "Allow applications to take exclusive control" off.
   - **Communications** tab: **Do nothing**, so Windows doesn't turn the radio's audio down.
   - In DitDahDeck pick **Microphone (USB Audio Device)** and **Speakers (USB Audio Device)**, not the "Communications -"
     versions or the computer's own sound card.
5. **Windows Defender Firewall** may ask whether DitDahDeck may use the network when it starts listening for WSJT-X,
   JS8Call or other logging programs. Allow it on **Private networks** if those programs run on another computer; for
   programs on the same PC it doesn't matter (they talk over the computer's own loopback, which the firewall leaves
   alone).
6. Spot alerts show as Windows notifications (Settings → System → Notifications lists DitDahDeck once it has sent one).
   With the menu bar / tray view on, a left click on the tray icon brings DitDahDeck forward; a right click opens its menu.

**Linux** (64-bit PC, or ARM64 such as a Raspberry Pi 4/5 with 64-bit Raspberry Pi OS)
1. Download the **AppImage** (runs on almost any distribution) or the **.deb** (Ubuntu, Debian, Mint, Pi OS).
   AppImage: make it executable (`chmod +x DitDahDeck-*.AppImage`, or Properties → Allow executing) and open it.
   .deb: `sudo apt install ./DitDahDeck-*.deb`; it's then in your applications menu.
2. Let yourself use the radio's USB port, once: `sudo usermod -aG dialout $USER`, then log out and back in (on
   Arch and Manjaro the group is `uucp`). Without it, Connect can't open the port. Settings → Display → **Check
   this computer…** shows whether this is needed.
3. If the AppImage won't open on a newer Ubuntu (a sandbox error), start it with `--no-sandbox` or use the .deb.
4. Started from the applications menu it uses X11 (through XWayland on Wayland desktops), which works in more places.
   From a terminal, if the window doesn't appear (seen in virtual machines), start it with
   `ditdahdeck --ozone-platform=x11 --disable-gpu`. Don't start it with `sudo`.
5. The menu bar / tray view (Settings → Display → Desktop app) needs a system tray: KDE, Cinnamon, MATE and Xfce have
   one; on GNOME (Ubuntu's default) install or turn on the **AppIndicator** extension (Ubuntu includes it as "Ubuntu
   AppIndicators"), or the icon won't appear.
6. Radio audio: if the radio's sound card shows as **Digital Stereo (IEC958)**, switch its profile to **Analog Stereo
   Duplex** (Volume Control / `pavucontrol` → Configuration), then pick **USB Audio Device Analog Stereo** and its input
   in Settings → Radio; check in Ubuntu's Sound settings that neither is muted.

**Android**
1. Download the `.apk` from [ditdahdeck.com](https://www.ditdahdeck.com/download.html) on the phone or tablet.
2. Open it and allow "install unknown apps" for your browser or file manager when Android asks.
3. Plug the radio in with a USB-C OTG cable. When Android asks which app should handle the device, pick
   DitDahDeck and allow USB access.

> **Google Play or the `.apk`: pick one and stay with it.** Google signs the Play version with its own key, and the
> `.apk` from the website is signed with ours, so Android won't install one over the other: each updates only over
> itself (Play updates install over a Play copy by themselves; each new `.apk` installs over the last `.apk`).
> Switching from one to the other means uninstalling first. If Android says **"App not installed"** (or Play says it
> can't install), that's what's in the way: export your log first (Logbook ⋯ → Export ADIF; with Drive sync on, your
> log and settings also come back by themselves), uninstall the old app, install the new one, then import the file.

## 2. Set up your station

The first time DitDahDeck opens, a short **setup** asks for your callsign and grid, your radio and its audio
devices. You can run it again from the bottom of Settings. Everything it sets is also in **⚙︎ Settings**:

Open **⚙︎ Settings**. The pages are listed down the left (Station, Radio, Spots & alerts, Digital, Logging,
Accounts, Sync & backup, Display, Advanced), with the open page's sections under it; DitDahDeck reopens the page you used last.
- **Search** at the top finds a setting on any page (type "baud", "LoTW" or "power").
- **Changes save as you go** ("✓ Saved" shows at the top); **Done** closes the window.
- **Accounts** has every API key and sign-in in one place, with a list showing which are set up.
- **Reset** on a section puts just that section back to how it starts.
- Hints show one line; **More** shows the rest. Options that don't apply to your radio are hidden or filled in
  (the G90's port speed is fixed at 19200 bps).
- The **⚙︎** on the Digital screen and on the CW panel open Settings at their own section.

![Settings, Station tab](howto/03-settings-station.png)

- **My call, Name, State, Grid.** Your first name goes into the keyboard-mode exchange ("name Ivan") and CW macros as {MYNAME}, and into contest logs whose exchange is a name. 📍 **GPS** fills in your grid from the device's location. A computer has no GPS chip, so
  location services and Wi-Fi must be on for it to find itself; if there's no fix, you can type a grid or click the map.
  When the park or summit you're activating is in a different grid, a note offers to switch to its grid.
- **Region** (IARU region): **Auto** works it out from your grid; or pick 1 (Europe, Africa, the Middle East, Russia),
  2 (the Americas) or 3 (Asia and the Pacific). It sets where each band starts when you pick it, the CW and phone
  segments, and the usual frequencies for the digital modes: FT8, FT4, JS8 and WSPR are on the same frequencies
  worldwide (except FT4 on 80 m in Region 3, 3.568), but in Regions 1 and 3 PSK, RTTY, Olivia and Hell on 40 m use the
  narrow-band part at the bottom of the band (PSK 7.040, RTTY 7.043, Olivia 7.0385) rather than 7.070–7.080, which is
  phone there. Spots from other regions still show on the right band.
  The band pickers that tune the radio leave out bands that aren't amateur bands in your region (1.25 m outside the
  Americas).
- **Licence:** before transmitting (PTT, CQ, Enable TX, CW, a beacon), DitDahDeck checks that you're inside the band in
  your region and, with a licence set, inside that licence's privileges. US classes (Technician, General or Amateur
  Extra) have segments:
  CW anywhere in them, data (FT8, RTTY, PSK…) only in the CW/data segments, phone only in the phone segments. If not,
  it says why ("14.020 MHz is outside a US General's CW privileges on 20 m (14.025–14.15 MHz)") and asks before
  transmitting; once you say go ahead, it doesn't ask again about the same thing until DitDahDeck restarts. Not set:
  only the band edges are checked. The check uses the dial frequency and the passband on the sideband side (2.8 kHz),
  so stay a few kHz inside a segment edge. In the Pacific (west of 130° W or south of 20° N, from your grid) a US General
  or Extra may also use phone on 7.075–7.100 MHz (FCC § 97.307(f)(11)). Other countries: Canada (Basic: above 30 MHz;
  Basic with Honours or Morse, and Advanced: HF too), the UK (Foundation 25 W, Intermediate 100 W, Full 1000 W; the
  power you set is checked against it) and New Zealand (General, and a new licence, which stays off 5–25 MHz for its
  first three months and 50 contacts), Australia (the ACMA class licence: Foundation 10 W on 80 m (3.5–3.7), 40, 15,
  10 m, 2 m and 70 cm; Standard 100 W adds 20 m, 6 m and microwaves; Advanced 400 W, all bands, with Australia's own
  160 m and 80 m edges) and Japan (1st class 1 kW, 2nd 200 W, 3rd 50 W off 30 m and 20 m, 4th 10 W off 30, 20 and
  17 m and no Morse), Germany (Klasse N 10 W on 10 m, 2 m and 70 cm; Klasse E 100 W on 160, 80, 15 and 10 m, 2 m,
  70 cm and from 23 cm up; Klasse A 750 W, all of Germany's bands, with 40 m at 7.0–7.2 and 6 m at 50–52 MHz), South
  Africa (Class B (ZU) 100 W on 80 m, 40 m, 28.05–28.15 and 28.3–28.5 MHz, 2 m and 70 cm; Class A 1 kW, all bands) and
  India (Restricted 50 W, phone only on HF, FM and data on 6 m, 2 m and 70 cm, no Morse and no 30 m; General 400 W,
  with India's 160 m (1.8–1.825) and 80 m (3.5–3.7 and 3.89–3.9) edges), Brazil (Classe C 100 W: 160 m to 1.85,
  80 m to 3.8, 40 m to 7.047, 15 m to 21.15 MHz, 12 m, 10 m and 6 m up; Classe B 1 kW adds the rest of 40 m and 15 m to
  21.3 MHz; Classe A 1.5 kW, all bands), France (500 W below 28 MHz, with 160 m at 1.81–1.85 MHz; the old class 3 is 2 m
  only at 10 W), Italy (classe A, 500 W, 160 m at 1.83–1.85 MHz), Spain (1 kW), the Netherlands (N: 40, 20 and 10 m at
  100 W, 2 m and 70 cm at 25 W; F: 400 W) and Poland (category 3, class C: 100 W on its listed bands, no 60 or 6 m;
  category 1, class A: 500 W, or 1500 W with the additional permit), Belgium (ON3: 80, 40, 30, 20, 15 and 10 m at 25 W;
  ON2: 160 to 6 m at 100 W; class A: 1500 W), Austria (class 3: 2 m and 70 cm; class 1: every band), Switzerland (HB3:
  160, 80, 15 and 10 m at 100 W, 2 m and 70 cm at 50 W; HB9: 1000 W) and Sweden (entry certificate: 40, 20, 15, 10, 6
  and 2 m at 25 W; full: 200 W, with 70 cm at 432–438 MHz), Denmark (D: 6 m and up at 50 W; B: 100 W; A: 1000 W) and
  Finland (basic: 120 W below 30 MHz, 30 W above; general: 1500 W). Elsewhere pick **Not set or another country**: the
  band edges only.
- **Radio profiles** remember a whole radio setup (radio, port, power, audio devices, TX level, **Default TX power**
  and **Ask above (W)**…) under a name, such as "Home FT-710" or "Park QMX": type a name in **Save as** and press
  **Save**. Switch with **Radio profile** at the top of Settings → Radio (Settings stays open and shows that radio's
  settings) or with the menu next to Connect. A change to either power is kept with the profile in use. What you're
  activating is set on the Activate page, not here.

**Display** has text sizes, the font, miles or kilometres, the map options, and **Map and Logbook together**
(see [section 9](#9-the-logbook)).

## 3. Set up your radio

![Settings, Radio tab](howto/02-settings-radio.png)

In **Settings → Radio**:
- **Find my radio:** plug in and turn on the radio, then press it. DitDahDeck asks each serial port which radio
  is there, at each usual speed, and fills in the radio, port, baud rate, stop bits, CI-V address and its USB sound
  card; press **Done** to keep them. It only sends read-only questions (nothing transmits). If two radios answer
  the same way (the IC-705 and X6100 share CI-V address 0xA4; the G90, G106 and X5105 share 0x70; the FT-817, 857 and
  897 look alike) it asks which. The FT-817, 818, 857 and 897 are only looked for if you tick **FT-817/857/897**: they
  act on any 5 bytes they receive, so looking for them is a small risk for other radios. A radio with no CAT (the Pebble HF, handhelds) can't be found. On Android it asks
  permission for each USB device the first time; in a browser it looks at the ports the site may use, or asks for one.
  The first-run setup has the same button.
- **Radio:** the radios in alphabetical order, **Other radio** last. The baud rate and stop bits follow the choice.
- **CAT port:** *Automatic* uses the port that worked last time and only asks if it's missing. **Find ports**
  lists them.
- **Audio from / to the radio:** the radio's USB sound card, used by FT8/FT4, the CW decoder, the other digital modes (PSK, RTTY, Olivia, Feld Hell, WSPR) and the
  waterfall. **Audio rate** can force 44100 or 48000 Hz if your radio needs one. Each radio remembers its own sound card:
  connect the G90 and DitDahDeck listens to its interface, connect the FT-710 and it moves to the FT-710's USB Audio
  CODEC (the first time, if the chosen card is another radio's, it picks the one that looks like this radio's). If the
  sound card goes silent, it's reopened by itself; if it stays silent, a red **No audio** bar shows over the waterfall
  with a **Reopen audio** button.
  **On a Mac, make the radio's sound card the Mac's input** (System Settings → Sound → Input → USB Audio Device, or
  your radio's card). When another input (the built-in microphone) is the Mac's default, macOS has been seen cutting
  the radio's card off a couple of seconds after each opening: no waterfall, no FT8 decodes. If the card is cut off
  three times in a minute, the No audio bar says so and names the Mac's current default input; after four it stops
  reopening, so change the input and press **Reopen audio**.
- **CAT port DTR / RTS:** what those two lines of the CAT port do while DitDahDeck is connected. *Radio's usual*
  is right for nearly everyone: both off (many radios and interfaces transmit when one of them is on), except the
  (tr)uSDX, which needs DTR on and RTS off. Turn one **On** only if your interface takes power from it.
- **Transmit (PTT):** how DitDahDeck keys the transmitter for FT8, the other digital modes, the voice keyer and Tune:
  - **CAT command** (the default): the radio is told over CAT. Best for every radio with CAT.
  - **The interface or radio keys itself (VOX, SignaLink):** DitDahDeck just sends the audio.
  - **RTS or DTR on the CAT port:** for radios set to transmit on a line (FT-710: RPTT SELECT).
  - **RTS or DTR on another port:** a Digirig's PTT is its serial port's RTS line (it shows as CP210x). Pick the
    port, or let it ask the first time. On Android, CW keying and PTT can share one extra port, not two.
  **Test PTT** transmits for 2 seconds so you can check. Changes take effect the next time you connect.
- **CW sending:** the radio's keyer memory over CAT, keying the DTR or RTS line of the CAT port (QMX: set CW → Key
  from USB DTR to USB 1), or keying the DTR or RTS line of a second port (the FT-710's Standard COM port, the QMX's
  second USB port, or a Digirig). **Test key** keys the transmitter for 2 seconds so you can check. A line used for
  CW or PTT is always held off until it keys.
- **Audio tone, no cable:** for radios with no CW over CAT and no keying cable (the G90, the (tr)uSDX…). DitDahDeck
  plays a clean keyed tone (soft edges, no key clicks) through Audio to radio with CAT PTT on. Leave the radio in CW
  to listen: for each message DitDahDeck switches it to the data mode (U-D on the G90) with the dial set your CW
  pitch below the frequency you're on, so the signal lands exactly where you're listening, sends, and switches back
  to CW on the same frequency. On the air it's CW (a keyed tone through SSB, J2A, which counts as CW in the US). Turn
  the radio's compressor and speech processor off (CMP on the G90), and use the FT8 audio level (ALC barely moving).
  DitDahDeck's local sidetone stays off for this (it would go into the radio too): listen with the radio's monitor.
  It's semi break-in: the radio switches for each message, not between characters. A keying cable is still better
  where you can use one. **Test key** sends a 2-second tone.
- **Ask above (W):** before a digital or CW transmission above this power, DitDahDeck asks first (blank = half
  the radio's maximum). You can lower the power from the prompt.
- **Profiles** save all of this per radio, so you can switch between the FT-710 at home and the G90 in the field.
- **Automation** (tuning and power per mode):
  - **Tune the tuner when the band changes** starts the radio's tuner by itself after you change band (FT-710 and
    G90; the QMX has no tuner).
  - **Tune at the lowest power** drops to the radio's minimum (5 W on the FT-710, 1 W on the G90) while it tunes,
    then puts your power back. It's used for the **Tune** button too, and if the radio doesn't take the lower
    setting nothing is keyed. The power goes back only once the radio has stopped transmitting for 2 seconds and
    answers again; if the tune fails or the radio stops answering (a USB cable that drops when it transmits), the
    power stays low and DitDahDeck says so: check the radio, then set the power yourself.
  - **Power per mode** sets the power when you change mode, on the radio or on the Digital screen. Each radio
    model has its own list, filled in with recommended powers when you first set the radio up: full power for SSB
    and CW, about half for FT8, RTTY and the other modes that transmit continuously (FT-710 40 W, G90 10 W), the
    radio's AM limit (25 W and 5 W) and 5 W for WSPR. Change any of them; leave a box empty to leave the power alone
    for that mode; **Use recommended powers** puts them back. The QMX's and (tr)uSDX's power follows the supply
    voltage, so there's nothing to set.
  - **Band and mode presets** apply settings when you change to a band, a mode, or both: power, preamp,
    attenuator, AGC, noise blanker, noise reduction and the notches, and optionally a tuner run. **Add a preset**,
    pick the band and/or mode (Any matches all), and set only what you want changed ("—" leaves it alone). The
    closest match wins: band and mode, then band alone, then mode alone. A preset's power replaces the power per
    mode. Connect the radio to see its receive settings in the list; each radio model keeps its own presets.

Then press **Connect** on the rig bar.

**SSB / CW / Digital:** the three-way switch just left of the band menu (three short lines with a round button each;
on a phone, a menu) picks how you're operating with one click, and switching it is when the radio's mode and frequency
change by themselves (click the one you're on to tune again):
- **SSB** (the default): the spot list filtered to SSB; the radio in USB or LSB for the band (LSB on 160, 80 and 40 m),
  moved to the phone part of the band if it isn't there — where you last were on that band, or its usual phone
  frequency such as 14.285 (30 m has no phone, so CW there).
- **CW**: the spot list filtered to CW, with the CW decoder and keyboard at the bottom; the radio in CW-R on 160, 80
  and 40 m (where the radio has it) or CW above, in the CW part of the band (where you last used CW there, or the usual
  spot such as 14.030). The band menu stays in CW.
- **Digital**: the Digital screen, the spot filter set to its mode alone (FT8; changing to FT4 changes it to FT4), with the radio tuned to the selected mode's frequency on the band the radio is on
  (FT8 on 20 m → 14.074; off the bands, the band you last used Digital on) in its data mode (DATA-U on the FT-710, U-D on the G90 — that needs G90 firmware 1.8 or
  later, otherwise plain USB). Its mode menu (FT8, RTTY…) and band menu take the place of the rig bar's band and mode
  menus. Picking Digital, or a band, again tunes the radio there again, in case it has moved.

**Leaving Digital while FT8/FT4 is busy** (calling CQ, hunting or in a QSO) asks first: **Stop it and switch**,
**Keep it running** or **Stay on Digital**. Kept running, it carries on in the background and the radio stays exactly
where it was (frequency, data mode and power): only the screen changes, and a bar says it's still running, with
**Halt** and **Back to Digital**. Tuning away, pressing PTT (or the headset / volume-key PTT), sending CW or playing a
voice memory stops it first, so it never transmits on the wrong frequency or over you. The first PTT press only stops
it; press again to talk.

Switching keeps the band you're on: FT8 on 40 m → SSB → change to 20 m → Digital is FT8 on 20 m (14.074), and CW
goes to your CW frequency on that band. The moves to the CW and phone parts of the band, and CW-R on the low bands, can be turned off in Settings → Radio.
Clicking a spot can switch too (see Spots).

**Clicking a spot** takes you to the right place for its mode: a phone spot closes the CW panel and the Digital
screen and sets USB/LSB (or AM/FM); a CW spot opens the CW panel in CW or CW-R; a digital spot in a mode DitDahDeck
runs (FT8, FT4, RTTY, PSK31/63/125, Olivia, Feld Hell) opens the Digital screen in that mode — FT8/FT4 on the band's
dial frequency, calling the station when it's heard; keyboard modes with the signal at the usual audio frequency. On radios that can't send CW over CAT (the G90), the CW panel is the
decoder only, unless you pick **Audio tone, no cable** in Settings → Radio → CW sending (see above), or set up a keying line. The keying line has to reach the radio's KEY jack: with a Digirig, its RTS switch goes to PTT on the stock G90 cables (the radio switches to transmit with no carrier), so it needs a cable from ring 2 of the Digirig's AUDIO jack to the KEY jack's tip (a TRRS Y-splitter keeps the audio cable in), the G90's key type on Manual and QSK on. **SPLIT** appears next to the VFO letter while the radio is in split
(the G90 can't switch or report split over CAT: use SPL on the radio. Its compressor is the same: use CMP on the radio). The G90's Rig row also has Squelch and ATU in/out, and in CW, Speed and Tone.

**FT-710 menu settings**
- CAT uses the **Enhanced** COM port (the first of the two). **CAT-1 RATE** must match DitDahDeck (38400).
- FT8: set **DATA MOD SOURCE** to **USB** (rear). Start with a low TX level on the Digital screen and raise it
  until the power just stops rising (no ALC).
- CW keyed on the second (Standard) port: set **PC KEYING** to the same line you chose in DitDahDeck (DTR or
  RTS). If the PTT clicks but nobody hears you, this is almost always the reason.
- CW through the keyer memory instead: set that memory to **TEXT** (not MESSAGE) in the keyer menu.

**Other new-CAT Yaesus (FT-891, FT-991/991A, FTDX10, FTDX101D/MP, FTX-1):** they work like the FT-710: pick the
Enhanced COM port, set CAT RATE in the radio's menu to the baud rate in DitDahDeck (38400), and set a CW memory to
TEXT for keyboard CW. The differences DitDahDeck handles for you: the FT-891 has no USB sound card (use an interface on
its DATA jack) and can only set the clarifier offset over CAT, not turn RIT on; the FT-991 has 2 m and 70 cm and
can't switch to VFO-B over CAT; the FTDX101MP goes to 200 W; the FTX-1's Field head is 0.5–10 W (DitDahDeck notices
the SPA-1 amplifier and allows 5–100 W). The filter width choices are the FT-710's, so they're offered on the FTDX10
and FTDX101 only.

**FT-817 / FT-818 / FT-857 / FT-897:** these use Yaesu's older binary CAT. CAT cable to the ACC jack (FT-817/818) or
CAT jack (FT-857/897), CAT RATE to match (38400 is quickest). DitDahDeck tunes, changes mode, keys the radio and
reads the S-meter, power bars and split. Power is set on the radio (there's no CAT command for it), and there's no
keyer text. They have no USB sound card: for FT8 use an interface on the DATA jack, and set DIG mode to USER-U in the
menu (DitDahDeck selects DIG).

**Xiegu G90:** CAT cable on the **COMM** port; turn the radio on before pressing Connect. FT8 needs an audio
interface such as a Digirig. There's no CAT command for sending CW text.

**Xiegu X6100, X6200, G106, X5105:** CI-V like the G90. The X6100 and X6200 answer at address 0xA4 and give CAT
and a sound card over one USB cable; the G106 and X5105 use 0x70. If you changed the address on the radio, type it in
**CI-V address**. No keyer text over CAT on any of them (use DTR/RTS keying).

**Kenwood TS-480, TS-590S/SG, TS-890S, TS-990S:** the TS-590, TS-890 and TS-990 give CAT and a sound card over one
USB cable (on Windows install Kenwood's USB driver; 115200 baud). The TS-480 has an RS-232 port (a USB serial adapter)
and no sound card, so FT8 needs an interface on its ACC2 or mic jack. Set the PC baud in the radio's menu to match and
turn off any RTS/CTS handshake setting. For FT8 DitDahDeck uses the data mode (USB + DATA on the TS-590/890,
USB-DATA on the TS-990, plain USB on the TS-480) and transmits with TX1 so the radio sends the USB audio; set the
DATA mode audio input to USB in the menu. Keyboard CW uses the radio's keyer (KY), **Tune** starts the tuner, and the
power slider sets the power. The TS-990S is worked on its MAIN band.

**Elecraft KX2, KX3, K3/K3S, K4:** Kenwood-style CAT at 38400 baud (K4: 115200). The KX2 and KX3 use the KXUSB cable
on the ACC jack; the K3 its RS-232 port or the K3S's USB port; the K4 one USB cable. FT8 uses DATA A, which DitDahDeck
picks. The K3S and K4 have USB sound cards (on the K3S set LIN IN to SOUNDCD); the KX2, KX3 and K3 need an interface
on their audio jacks. Keyboard CW uses the radio's keyer, **Tune** taps the ATU button, and the power slider sets the
power. The Elecrafts receive on VFO A: use split to transmit on B. Find my radio tells them apart by their option
list.

**QMX / QMX+:** one USB cable gives CAT and a sound card. Leave "TS-480 KY mode" off in its System menu.

**Quansheng UV-K5 with the CEC firmware (FT8 and WSPR):** KD8CEC's CEC firmware (0.3Q or later; 0.3V for
10 m and 6 m) lets the UV-K5 send FT8 and WSPR, making the signal itself from the tones (it can't transmit SSB).
DitDahDeck talks to it directly: no DigiManager and no special WSJT-X.

> **On the radio, every time:** (1) the first time only, **Menu → DIG.M → ON**, then turn the radio off and on
> again. (2) On the main screen, **long-press MENU**: the FT8 screen opens. DitDahDeck shows these steps in a bar
> under the rig bar until the radio says its FT8 screen is open, then sets its frequency.

- **Cable:** an AIOC (All-In-One Cable) on its K-plug gives the computer the radio's serial line and a USB sound
  card for receive. Pick **Quansheng UV-K5 with CEC firmware (FT8, WSPR)** in Settings → Radio, the AIOC's serial
  port when you connect, and its sound card (AIOC Audio) as the audio input.
- **Set the radio's VFO to SSB** (not FM) before opening the FT8 screen: the screen receives in the VFO's
  modulation, and FT8 needs SSB (upper sideband) to decode. Transmitting works either way.
- **Frequencies:** FT8 on 144.174 MHz (2 m) and 432.065 MHz (70 cm), where the firmware is calibrated to transmit;
  WSPR on 144.489 MHz.
- **The radio's VFO sets the band it transmits on.** The radio sends through the filter and power amplifier of the
  band its VFO is on when you open the FT8 screen, whatever frequency DitDahDeck sets. To change band (2 m ↔ 70 cm):
  pick it in DitDahDeck, then on the radio leave the FT8 screen, set the VFO to that band, and long-press MENU
  again. DitDahDeck says so in the bar under the rig bar and sends nothing until the screen has been reopened.
- **10 m and 6 m** (FT8 28.074 / 50.313, WSPR 28.1246 / 50.293) are off until you turn on **Allow 10 m and 6 m**
  in Settings → Radio. Only do that with an external low-pass or band-pass filter fitted: the radio's own filters
  are for 2 m and 70 cm, and without one its harmonics on those bands can be louder than the signal.
- **Transmitting:** each FT8 transmission goes to the radio as its 79 tones at the start of the slot, and the radio
  keys itself, sends them (12.6 s) and goes back to receive. Nothing is sent until the radio has said it's in its FT8
  screen. Halt can't stop a transmission that has started: the radio finishes it. No FT4 or the other modes, and no
  Test TX.
- **Power** can't be set over the cable: the radio uses its VFO's Low / Mid / High. Set it before opening the FT8
  screen (Low suits FT8 and WSPR); to change it, leave the screen, change it, and open the screen again
  (DitDahDeck sends the frequency again).
- **WSPR** (the Digital screen's WSPR mode): a box next to Start beacon picks how the UV-K5 sends it.
  - **T.WSPR: press 1** (the default): with the radio in its FT8 screen, press Start beacon. DitDahDeck stores your
    beacon in the radio's WSPR slot 1 (it shows "WSPR SAVED"). Set the radio's VFO to the band, open **Menu →
    T.WSPR, MENU, MENU**, and press **1** when DitDahDeck's countdown says (1 s after an even minute). It sends once
    per press (110.6 s). Plain calls only: a call with a prefix or suffix needs two messages.
  - **From the FT8 screen:** DitDahDeck sends the beacon to the radio at the start of each cycle and it transmits at
    once, no keypresses. The radio keys, but its firmware may overwrite most of the message first (it redraws the
    WSPR screen into the same buffer), so it's not yet known to decode. Test it with a second receiver.
  No 70 cm WSPR.

**Pebble HF:** its firmware has CAT turned off, so pick **Other radio, no CAT** and **Fill in for → Pebble HF**
(20 m, 5 W, VOX). Set the radio to the frequency DitDahDeck shows. For FT8 and the other digital modes, connect
its audio to this device, turn VOX on in its menu, and leave **Transmit (PTT)** on VOX: DitDahDeck plays the audio
and the radio keys itself.

**Icom IC-7300, IC-705, IC-7610, IC-9700, IC-7100:** one USB cable gives CAT (CI-V) and a sound card. In the radio's
menu set **CI-V USB Baud Rate** to Auto (or the baud in DitDahDeck), **CI-V USB Echo Back** off, and **DATA MOD** (or
MOD Input → DATA) to USB for FT8. DitDahDeck uses each model's usual CI-V address; type another in **CI-V address**
if you changed it. FT8 uses USB-D; keyboard CW goes to the radio's keyer, 30 characters at a time (DitDahDeck waits
while the radio's buffer is full), and if break-in is off DitDahDeck turns on semi break-in so the text transmits.
The CW pitch set in Settings → Radio → Radio tuning goes to the radio, and **Break-in** (off, semi, full) is in the
**Rig ▾** panel. The voice keyer plays the radio's own voice memories T1–T8 (IC-7300, IC-705, IC-7610, IC-9700; record
them on the radio). There's no CI-V command for the radio's CW keyer memories: DitDahDeck's CW macros do that job.

**Hamlib rigctld (any Hamlib radio, over the network):** run rigctld for your radio, on this computer or on another
one by the radio (a Raspberry Pi, say), for example `rigctld -m 3073 -r /dev/ttyUSB0`, and enter its **Host** and
**Port** (4532). **Full power** turns rigctld's 0–1 power into watts. This is also the way to reach network radios
that Hamlib supports. The audio isn't carried over the network: pick a sound card plugged into this device.

**FlexRadio 6000 / 8000 series:** DitDahDeck talks to the radio itself over your network (its API on port 4992):
enter the radio's address in **Host** (SmartSDR shows it) and its full power. Open a slice first, in SmartSDR or on
the radio; DitDahDeck works the transmit slice: frequency, mode (DIGU for the data modes), transmit, power, the ATU
(**Tune**), a tune carrier (**Rig ▾**) and keyboard CW through the radio's CWX keyer. The API doesn't carry audio or
meters: use SmartSDR's DAX audio (Windows) or an interface on the radio's rear audio jacks, and there's no S-meter.

**FLRig (any FLRig radio, over the network):** run FLRig for your radio with its XML-RPC server on (port 12345), and
enter its **Host** and **Port**. DitDahDeck reads FLRig's list of modes and picks the right names for the radio.
Network control needs the DitDahDeck app (Mac, Windows, Linux or Android), not the web page.

**Other radio (no CAT):** for a radio DitDahDeck can't control, such as a handheld (Quansheng UV-K5, Baofeng) or an
older rig. Give it a name, tick its bands (HF to 70 cm) and modes, and its power. The spot filters, band menus and log
then fit it. **Connect** just starts using it: DitDahDeck keeps its own frequency and mode (set by clicking a spot,
the band menu, the arrows, or double-clicking the frequency to type one) and you set the radio to match. Transmitting
is up to you (PTT or VOX). Save it as a profile to switch between it and your other radios.

**(tr)uSDX:** CAT over its USB port at 115200 baud (pick 38400 for firmware before 2.00t); DitDahDeck holds DTR
high and RTS low as it needs. It covers 80 to 10 m. It has no sound card, so for FT8 and the other data modes connect
its speaker and mic jacks to the computer or an audio interface (such as a Digirig) and pick that in Settings →
Radio → Audio. Power follows the supply voltage, and CW text can't be sent over CAT (use DTR or RTS keying). Its
own audio-over-USB stream (what the truSDX drivers use) isn't supported yet.

**Rig and antenna for the log:** Settings → Radio → **Rig for the log** and **Antenna** are saved with each QSO
(MY_RIG and MY_ANTENNA in ADIF, so they reach your online logbooks). The rig is the radio's name unless you type
another; both are kept per radio profile (make a profile for your portable setup).

**Rotator** (Settings → Radio → Rotator): pick **rotctld** (Hamlib's rotator daemon, for example `rotctld -m 603 -r
/dev/ttyUSB0`, on port 4533) with its host, or **GS-232 serial** for a Yaesu GS-232A/B controller or one that copies
its commands (9600 baud), then **Connect**. A heading button appears on the toolbar: click it to type a bearing and
**Turn**, to point at the call in the log bar (short or long path, worked out from your grid and theirs), or **Stop**.
A callsign card has **Point beam** and **Long path**, and with **Follow spots** on, clicking a spot turns the beam to
it. DitDahDeck connects to rotctld by itself when it starts (if rotctld isn't running then, it notes it in the log:
press Connect once it is). The rotator settings stay on this device; they don't sync to your phone.

### How DitDahDeck talks to the radio

Commands go to the radio one at a time, each answer matched to its command, so reads and writes never collide.
**PTT, frequency and mode changes go ahead of any waiting reads** (a Rig panel refresh, say): they wait for at most
the one command already on its way. After you change something, reading pauses for a moment so an older answer can't
snap the display back. **Settings → Radio → Polling** sets how often the radio is read: Normal (the radio's default,
200–300 ms), Fast (200 ms), Slow (500 ms, good for Bluetooth, a busy USB hub or an older radio) or Very slow (1 s).
It takes effect the next time you connect. A radio that stops answering is read every 3 seconds until it's back.

### Never stuck transmitting

DitDahDeck guards against leaving the radio keyed:

- **Every transmission has a time limit.** Timed modes stop themselves well before it (an FT8 transmission is cut at
  20 s, FT4 at 12 s, JS8 at the frame plus 10 s, PSK/RTTY/Olivia/Hell at the message's length plus 15 s, WSPR at 130 s);
  anything else at 3 minutes.
  When a limit is hit, everything stops and it says so.
- **A watchdog outside the app's page** (the Mac, Windows and Linux app): if the page stops answering while
  transmitting, it's restarted after 10 seconds. That releases the serial port (RTS/DTR PTT drops at once), and the
  restarted page reconnects and sends PTT off, then tells you what happened.
- **Connecting always sends PTT off**, so after a crash the radio is released as soon as DitDahDeck is back.
- Un-keying is checked: if the radio still says it's transmitting a moment after PTT off, it's sent again. Closing the
  app, a phone call, the screen locking and (if set) the phone going to the background all stop transmitting. **.**
  (or the menu) stops everything.

**Also turn on your radio's own time-out timer (TOT)** if it has one. It's the only protection that still works if the
computer freezes or the USB cable drops while the radio is keyed. On the FT-710 and FTDX10 it's FUNC → OPERATION SETTING → GENERAL → TX TIME OUT TIMER (1–30 minutes;
3 or 5 minutes is plenty for FT8 and CW); Icom radios call it TIME-OUT TIMER; check your radio's manual for others.

**The radio's own time-out timer:** a few seconds after connecting an FT-710, DitDahDeck reads the radio's TX TIME OUT
TIMER and, if it's off, offers to set it (3, 5 or 10 minutes; **Not now** asks again in a week, **Don't ask** never).
With it on, the radio itself stops transmitting after that long, even if the computer, the phone or the cable fails.
Settings → Radio → **Radio's time-out timer…** checks it any time. Other radios: set it in the radio's menu.

## 4. The main screen

![The main screen](howto/01-main.png)

**Guided tours:** the **?** button opens help for the screen you're on, and at its top the tours: **Getting around**,
**CW**, **Digital (FT8)** and **Activating**. Each points at the real buttons one at a time (Next, Back, Skip tour; ← →
and Esc on a computer). Leave one part-way and **Resume** comes back where you stopped. A tour opens screens but never
connects, tunes or transmits.

From the top:
- **Rig bar:** the frequency (scroll, drag or click the digits; ↑/↓ and ←/→ on a computer), band, mode, S / PO /
  SWR meters, power, **Rig ▾** (VFO A/B, **Tune** for the radio's antenna tuner, filters, noise reduction, notch,
  split; in CW on the FT-710 and FTDX10 also a **CW** row: the radio's **Keyer**, **BK-IN**, keyer **Speed**, **Pitch**,
  **BK delay**, **MONI** and **MONI level**) and **PTT** (on SSB only). **Check controls…** at the end of Rig ▾ changes
  each control once, asks whether the radio followed (some radios answer OK and ignore a command), puts it back, and
  can send the results as a radio report on GitHub.
- **SWR sweep (NanoVNA)** (Rig ▾ → Antenna; works without the radio connected): plug in a NanoVNA (the H4 with
  NanoVNA-D or DipStick, the F V2 with its own firmware or DipStick's test build with USB), **Connect the NanoVNA**,
  pick a band (or All HF, or Custom) and **Sweep**. The chart shows the SWR across it with the band shaded; the line
  under it gives the best match (frequency, SWR and impedance) and where it's under 2:1, and says when the dip is
  below the band (antenna too long) or above it (too short). Point at the chart for the reading there. **Keep
  sweeping** repeats while you trim or move the antenna. **Save sweep** keeps it under the antenna's name (from
  Settings → Radio → Station details); **Compare** draws a saved one with the current sweep; **Export CSV** saves the
  numbers. It uses the NanoVNA's own calibration: calibrate at the end of the feed line first. On a phone the NanoVNA
  needs the USB port, so disconnect the radio first.
- **Activation bar** (while activating): your references, QSOs toward the goal (the strictest of your programs: 10
  for POTA, 4 for SOTA, 44 for WWFF…), per-band counts, ⏱ time on site (since you started the activation), time since
  your last QSO, ⏰ **leave by** (a time: a reminder 15 minutes before and at it), **P2P** (other activators on the air),
  **Spot me** (until the activation's first spot; it then becomes **Re-spot**, which glows and says why when it's time:
  quiet for 10 minutes, your spot over 30 minutes old or gone from the list, or the rate dropped to a third; its **▾**
  re-spots with changes), **Summary** and **QRT**.
- **★ beside the frequency:** frequency memories. **☆ Save** keeps the frequency and mode you're on with a name; click
  one to tune there. Grouped by band, and kept with the settings (so they sync).
- **Filters and toolbar:** Programs, **Spot Filters** (including how old a spot can be), band (**All**, **Rig's**
  or one band), call search and ↻ refresh (point at it for how many spots there are) on the left. On the right, as
  icons (point at one for its name): **?** help for the screen you're on, band conditions (solar flux and K-index;
  the dot shows how the radio's band is doing right now; click it for band conditions by day and night and to turn
  on the greyline); then, after a divider, the views: Map, Band map, Logbook (with the QSO count) and Waterfall (a plain
  waterfall: click a signal to tune to it); the operating screens: Digital, Activate, CW and Voice when they apply;
  the Calendar and **Sats** (with a 2 m / 70 cm radio); and **☀︎** (Sunlight mode) and Settings. Settings → Display → **Edit layout…**
  can move or hide any of them, dividers included.
- **Comes back as you left it:** the window, the layout, the logbook's filters and date range, the spot list's band,
  search and sort, and where the map was are kept as you change them (on this device only, not synced) and come
  back when DitDahDeck starts. Settings → Display → **Reset layout** puts all of that back to the start. A filtered
  logbook says so ("3 of 1,945 shown", **Filters (n)**, and ✕ to clear).
- **Help:** **?** on the main screen, the Activate page and the Digital screen shows what every button and icon
  does there (SSB, CW or Digital).
- **Menu text size:** Settings → Display → **Menus** sets the size of the text in the bars at the top of each
  screen, separately from the rest.
- **Spots:** one line per station, with the frequency in its band's colour. Spots of the same station from
  different sources are merged (the ×2 next to the age). ✓ marks stations worked today and ★ parks you haven't
  hunted. On a computer the row's buttons appear when you point at it.
- **Map:** spots by program, your location, day and night if you turn on the greyline (Settings → Display → Map,
  or the SFI pill), and a band × continent activity grid underneath for the radio's bands (untick **Band activity
  table** in Settings → Display → Map to give the map that room). **Heard me** on the map shows who has reported
  hearing you lately (PSK Reporter receivers and RBN skimmers), with a line to each; hover the button for how many
  and the farthest. It stays on (and keeps its time window) across a restart, and pauses while the map is hidden.
  With not-worked grids turned on, a small **?** by Heard me means they're hidden at this zoom (too many to draw):
  zoom in to see them. Pick Heard me's colours and thin,
  bold or no lines in Settings → Display → Map if they're hard to see on your map style. The colours of your logged
  QSOs on the map (and of the ones selected in the logbook) are set there too. On the Digital screen in
  JS8, stations heard with a grid show on the map too (orange if they called you; click one to answer it).
- **Log bar** (bottom): always there for logging.

Every border between panes can be dragged to resize it (double-click a border to reset it). The sizes are
remembered.

**Typing a frequency** (Mac, Windows, Linux): click the frequency, type MHz (14.074) or kHz (14074) and press Enter
(Esc leaves it). Scroll or drag a digit up and down to tune by that digit; ⌘/Ctrl-click a digit to make it the step
for the arrow keys. On a phone, press and hold the frequency for the number pad.

**Outside your privileges:** with a licence class set (Settings → Station), **⚠ Outside privileges** shows beside the
frequency when the mode you're in isn't allowed there (point at it for why). The band map shows a green bar where you
may transmit, shades the rest, and marks the band edges in your region with a dashed line. US, Canadian, UK and New
Zealand licences are known; elsewhere it checks your region's band edges. A spot outside your privileges marked
**split** (QSX, "up 5", "listening 7.185" in its comment) isn't faded: you answer on their listening frequency.

## 5. Hunting: spots and the log bar

**Click a spot.** The radio tunes to it, switches mode, and the log bar fills in the call, program, reference,
frequency and mode. The callbook lookup adds the name and location, and the strip above the log bar shows
whether you've worked them before.

![A spot clicked: the radio tunes and the log bar fills in](howto/04-spot-to-logbar.png)

- **Settings → Spots & alerts → Spot list:** **Max age** (10 minutes to start; also in Spot Filters), **Refresh
  every** (60 seconds to start) and **Max distance** in miles or km (0 = no limit; spots with no known location
  always show).
- **Settings → Display → Show the log bar:** untick it to hide the log bar on the main screen (log with **@** on a
  spot, or the Activate page). The keyboard digital modes still show it, since that's how they log.
- Make the contact, fix the reports if needed, and press **Enter** (or **Log**). **Esc** clears the log bar;
  **/** or **c** jumps to the call field.
- **Undo** appears next to the log status for 15 seconds after you log, edit, delete or clear QSOs; Cmd+Z (Ctrl+Z)
  does the same when you aren't typing in a box. It undoes the last 20 changes. A QSO already sent to your logger or
  an online logbook has to be removed there too.
- **↩ Back** (next to the frequency) appears after you click spots: it takes the radio back to where you were
  before (frequency, mode and screen). It stays for 30 minutes.
- The name and state fill in as you type a call: straight away from the offline database or your last QSO with
  them, then from the callbook.
- **@** on a spot opens a full Log QSO window filled in from the spot, for when you want to check everything
  first.
- **✕** hides a station for the session.
- **Spot Filters → Hide → Bands the radio doesn't have** (on by default) hides spots your radio can't work, such as
  6 m and 2 m on the G90, or 2 m on the FT-710. The QMX shows every band, since its bands depend on the model.
- If the list is empty, it says which filters are hiding the spots. **Spot Filters → Reset all spot filters**
  goes back to all programs, modes and bands.
- **Programs ▾** picks which programs to show. Besides POTA, SOTA, WWFF and the rest it has **DTMBA** (an Italian
  award, references like I-1616 RM), **JCC** (Japan Century Cities, city numbers like 1001) and **DFCF** (French
  castles and fortifications, references like 42044), **IIA** (Italian Islands Award, references like Q001) and
  **USI** (US Islands Awards Program, references like ME015). These have no spot site of their own, so DitDahDeck finds
  them in DX cluster spot comments ("DTMBA I-1616 RM", "JCC 1001", "DFCF-42044", "IIA-Q001", "USI ME015S").
- **USI:** an island is its state and number (ME015); the S, L or R that shows it's a qualified shore, lake or river
  island (ME015S) is left off, so ME015S, ME-015 and ME015 are the same island (as Spothole has them). Activate one
  like any program (pick USI on the Activate page): any QSO counts, and **Spot me** sends "USI ME015" through
  Spothole or your DX cluster. Activations aren't reported to USI; the first operation from a new island qualifies it
  (15 QSOs, numbered in advance by the qualifications manager) and is reported with the form on usislands.org. A
  schedule's **Open USI calendar** adds the operation to the USI calendar. FT8 "CQ USI" calls are recognised too.
  **Nearby** lists USI islands within about 10 km too, closest first, from the island map usislands.org publishes for
  Google Earth (downloaded once a month by the apps and kept on the device, so it works without signal after that;
  a browser can't fetch it). Each says whether it's a qualified shore, lake or river island, or not qualified yet
  (the first operation from it then needs 15 QSOs and a number from the USI qualifications manager).
- **Towers** (Towers On The Air, wwtota.com): lookout towers, references like OKR-1320. Spots come from Spothole and
  from DX cluster comments with TOTA and the reference; Nearby lists towers around you. Activate it like any program
  (from the tower or within 200 m; 13 QSOs on HF, 3 on VHF); the activation log file (Logbook ⋯ → Activation log
  files) has MY_SIG TOTA and the tower in MY_SIG_INFO, ready for wwtota.com's upload. In ADIF, TOTA with a tower
  reference reads as Towers, and with a grid square as Tiles on the Air (as older DitDahDeck logs wrote it).
- **Lighthouses:** WLOTA (wlota.com, references like LH-1087) and ARLHS (the World List of Lights, like USA-509).
  A light written "USA-640" or "1087" counts as USA 640 or LH-1087. Spots and Nearby come from Spothole.
- **WCA** (World Castles Award, wcagroup.org): castles and forts, references like ON-00040.
- **BOTA** (Beaches On The Air): no references; the beachesontheair.com site gives you a 4-digit code to pass in each
  QSO. Put the beach's name as the reference. On FT8, CQ BOTA means WWBOTA bunkers, so DitDahDeck doesn't use it here.
- **PPOTA** (Pueblos y Parajes On The Air): towns and places, mostly in Spain and Argentina, references like
  PPAR-0319; 5 QSOs with 5 different calls in a UTC day.
  **DX** at the bottom is for ordinary DX cluster and RBN spots. With **All programs**, DX spots follow "Include DX
  cluster / RBN" in Spot Filters; once you pick specific programs, only spots of those programs show, plus DX spots
  if you tick DX too.
- **Spot Filters ▾** chooses modes, DX cluster/RBN spots, and what to hide (worked stations, worked parks,
  worked grids) or show only (DX, event stations, your watch list, **references I haven't worked**, or **other
  activators** for park-to-park).
- **New references, every program:** a park, summit, bunker, lighthouse, hut… that isn't in your log for that
  program is marked **NEW PARK**, **NEW SUMMIT**, **NEW BUNKER** and so on (hover for the reference). POTA also uses your
  imported hunted-parks list (Settings → Logging → Worked references: import the CSV from pota.app). With an empty log nothing is marked, since DitDahDeck doesn't know your history yet.
- **Alerts** (Settings → Spots & alerts): watch calls and references, new parks, new countries; you get a ★, a
  chime and a notification. Tick **Say it out loud** to hear the call, park, band and mode (with phonetics if you
  like).
  **Play alerts on** chooses the output for the alert sounds. **Automatic** (the default) keeps them on the computer's
  speakers or headphones when the computer's default output has become the radio's USB sound card, which a Mac often
  does when the radio is plugged in. (Spoken alerts always use the system's default output.)
- **New and busy spots:** a spot that has just appeared has an orange edge and a NEW tag for three minutes; the ×3
  count turns bold when several people have spotted a station in the last ten minutes.
- **Goals** (Logbook ⋯ → Goals and streak…): add goals like 10 new parks this month, 50 states on 20 m CW, countries,
  grids or park contacts, by week, month, year or all time. The first three, and your streak (days in a row you've
  hunted a park, or made any QSO), show in a strip above the spots; click it for details and the states still
  needed.
- **Callsign lookup** (Settings → Accounts): QRZ.com, HamQTH, HamDB, Callook or Spothole, with a fallback.

**To chase:** a reference you haven't worked (NEW PARK, NEW SUMMIT…) gets a ☆ beside it in the spot list. Click it
and the reference goes on your to-chase list (★): an alert whenever it's spotted, by any program's spots, until it's
in your log, when it comes off by itself. Settings → Spots & alerts → Alerts lists them, with ✕ to take one off.

**Spots you couldn't answer** (outside your licence class's privileges, or your region's band) are faded, with the
reason when you point at them; Spot Filters → Hide → **Spots outside my privileges** leaves them out.

**NEW 20m CW** (and so on) marks a park or other reference you've worked, but not on this band in this mode group
(CW, phone, digital), for POTA's band and mode awards; Spot Filters → Only show → **Show references new on this band and
mode** lists just those. Click a program tag (POTA, SOTA…) for what the program is.

**Hunted lists for other programs:** Settings → Logging → Worked references → **Other programs**: pick the program and **Import
worked references…** with its own export (SOTA's chaser CSV from SOTAdata, WWFF Logsearch, WWBOTA, GMA, HEMA, PARC).
Those references then count as worked for NEW SUMMIT, NEW WWFF… **Clear** forgets the list (logged ones still count).

## 6. Activating

1. Open the **Activate** page and, under **What I'm activating**, add every reference you're at (a POTA two-fer,
   POTA + LLOTA + WWFF, and so on), or use the **Nearby** tab, which lists the parks, summits, lighthouses and other
   references near you: **Activate** one, then **+ Add** the others; what you're activating is listed at the top of
   the tab, each with ✕. Leave it empty when you're hunting from home. Every QSO you log carries them.
2. Pick a frequency and press **Spot me** in the activation bar. The first time, it opens the spot window to check the
   frequency, mode and comment; after that the button is **Re-spot** and spots again at once. To move (a new frequency,
   band or mode, or a new comment), click the **▾** beside Re-spot: the same window opens filled in with what Re-spot
   would send. Picking a **Band** fills in where you last worked that band in that mode (else where the mode usually is
   on it); type over it if you're elsewhere. Spotting a new frequency doesn't retune the radio. POTA spots go straight to pota.app, HOTA to
   cqhota.app, and Tiles to tilesontheair.com (with your Tiles spot PIN from the Tiles Profile page; QRT clears your
   Tiles spots); the other programs go through Spothole (it needs a Spothole API key) or, without one, a DX cluster.
   The keys go in Settings → Accounts → Spotting services. With a Spotted Ham API key (get it at spottedham.com →
   API Keys, and tick it on in Settings → Spots & alerts → Self-spotting), every Spot me also goes to Spotted Ham. Self-spots made without signal are sent when you're back online.

   ![The first Spot me of an activation opens the spot window](howto/23-spot-me.png)
3. Work your hunters: on the Activate page for phone and CW, or on the Digital screen for FT8/FT4.
4. **Re-spot** when it glows (it says why: quiet, your spot stale, or the rate dropped). **P2P** in the activation bar counts other activators you haven't worked on
   that band today; click it to show only them.
5. **QRT** asks **End the activation?** with **Send a QRT spot** as a tick box (greyed out if nothing is set up to
   spot it, and asking for the frequency if the radio isn't connected). **End activation** sends the spot if ticked,
   then always ends the activation, with or without a radio and even with no QSOs; **Keep activating** changes
   nothing. Then it offers the log files and uploads
   ([section 10](#10-after-the-activation-log-files-and-uploads)) and, if you made QSOs, the **activation summary**
   (QSOs, where your contacts were, bands, modes and time on the air; **Save picture** to share it; **Map** shows the
   contacts on a world map with great-circle lines from you, **Compass** their bearing and distance). **Summary** shows it any time
   during the activation, and Logbook ⋯ → **Activation summaries…** has every activation in your log, worked out from the log so the counts
   always match it. The menu beside the list groups them **by outing** (QSOs without a gap of more than 3 hours, even
   across 00:00 UTC; the default) or **by UTC day** (one per reference per UTC date, how POTA counts).

**Schedules:** the **Schedules** tab on the Activate page lists your planned activations, coming up
first, then past ones. ✓ means it's scheduled, ○ means not yet, and ✕ deletes one. Activations from an **Active** trip
are in the list too, marked with the trip's name.

![Schedules: a planned activation with sun times, the weather forecast and likely bands](howto/18-schedules.png)

- **New:** pick the program (POTA, SOTA, WWFF, LLOTA, HOTA, WWBOTA, GMA and the rest), type the reference and press
  **Look up**. Pick **None** to plan for just a grid square.
- **Pick on map:** don't know the reference? Press **Pick on map**, then click where you'll set up (or press **My
  location**). The parks, summits and other references within about 10 km show on the map and in a list, with how far
  each is and a note when it may be too far to count. Tick the ones you want (one place can count for several
  programs) and press **Use these**: the first becomes the schedule's reference, the others go with it, and the
  grid is set to the spot you clicked. Parks, forests and wilderness areas are shaded green with a dashed edge, so you
  can see whether you'll be inside one.

  ![Pick on map: references near where you'll set up](howto/22-pick-on-map.png)
- **Grid:** where you'll set up. It starts at the reference's point. **From GPS** uses where the device is now, and you
  can type a grid for your spot inside a big area such as a forest. **From reference** puts it back. Sun times,
  distance and what's posted all use it.
- **Date, start and how long**, with the start shown in UTC too. **Frequency** is optional: type MHz or kHz, more than
  one with spaces or commas. Then the modes, and QRP.
- It shows sunrise, sunset and twilight there, how each band should be through the activation (from today's solar
  figures, so a rough guide days ahead), the best bands on your radio, satellite passes if your radio has 2 m / 70 cm,
  and a spot comment you can edit and copy.
- **Schedule it:** **Post it** posts the activation to Spothole's list of upcoming activations, which hunters and the
  apps that read Spothole see. It needs a Spothole API key (Settings → Accounts → Spotting services). Spothole doesn't pass scheduled
  activations on to the programs' own sites yet. When it starts doing so for a program, DitDahDeck sends it there too.
  Until then, add it on the program's own site: **Open pota.app** (SOTAwatch, WWFF and so on) takes you there, and
  **Copy** copies the details. Those sites only take it from you, signed in there. **Check** looks for it on Spothole.
- **Save** keeps it. **Start this activation now** sets its references as what you're activating. **Show it on the
  map** shows the place on the main map. **Save map for offline** downloads the map about 8 km around it, so it works
  without phone signal (see [Maps without signal](#maps-without-signal)).
- **Weather:** within 16 days of the date, a schedule shows the forecast for its place and hours: a line (conditions,
  temperature, wind and gusts, chance of rain), the hours in a small table, and warnings for thunderstorms, gusts
  strong enough to worry about a mast, rain, heat and cold. °F and mph, or °C and km/h with kilometres
  (Settings → Display). From Open-Meteo.
- **Reminder:** 10 minutes before a schedule starts (or when you open DitDahDeck during it, up to an hour in), a bar
  says so, once, with **Start it now** (sets its references as what you're activating; nothing is spotted, use
  **Spot me** for that) and **Open the schedule**. With the app in the background you get a notification instead
  (Android, or the desktop if notifications are allowed). Nothing starts by itself.
- **A trip's activation:** its references and times come from the trip, so change those in Trips (**Open the trip**).
  The frequencies, modes, comment, grid and posting you set here are kept when the trip changes.

**Planning a trip:** the **Trips** tab on the Activate page. Type where you're
going (a town, an address, a grid square or coordinates); From is your home grid unless you type somewhere else.
**Round trip** (on by default) adds the way back, with its own date and time. Pick how far off the road you're
willing to go and which programs (the **Programs** list has every program Spothole can place: POTA, SOTA, WWFF,
lighthouses, castles, towers, pueblos, IOTA and more, with **Select all** and **Deselect all**), then **Find references**: the driving route (from OpenStreetMap) is drawn and
every reference within that distance is listed, in order along the way, marked NEW if you haven't activated it.
**+ Night on the way** adds a stop overnight (a town or a motel's address): the route goes through it, the times after
it start again the next morning at the set-off time you give it (8:00 to start), and it shows as 🛏 on the map and in
the plan, in time order with the references. Add as many as the drive needs, each way.
**Travel days as rows:** the top of Trips has a row for each day of driving, Going and Coming back. Type where the
first day ends and press **+ Add stop**: that place becomes a night, and a new row starts from it, with its own
leaving date and time, for you to type where the next day ends (or your destination). Coming back works the same way,
ending back where you started. Leave a row's date empty to set off the next morning; pick a later date to stay
longer. ✕ takes a stop off. The rows and the 🛏 nights in the plan are the same stops.

**Active trips:** tick **Active** next to Save in Trips, and the trip's activations show in Schedules, each with its
times from the trip, ready to post. References at the same spot at the same time are one activation (a 2-fer and so
on). Saving the trip again updates them. Untick Active to take them out. **Show in Schedules** in My trip does the same as ticking Active, and **Schedule** on a stop opens it in Schedules.

- **The exact start or destination:** OpenStreetMap often knows a street but not its house numbers; then it puts the
  point somewhere along the street and the planner says so. Drag the start or destination ring on the map to the
  right spot; both ways and the days there follow, and the spot is kept when you save (it isn't looked up again
  unless you change the text).
- **Going / Coming back** (above the map) switch between the two ways. The one you're on is drawn solid, the other
  dashed. Each way has its own list of references and its own stops.
- **Change the road:** press on the route and drag it onto the road you want (a dashed line shows the change while
  you drag); when you let go, the route is worked out again through that point. Drag a point to move it, click it to
  remove it; **Reset route** removes them all. With **Same way back** ticked, the
  way back follows the way there; reshaping the way back gives it its own route.
- Tick the references you want, in the list or by clicking them on the map. Stops picked before you change the road
  stay if they're still near it.
- **Where you'll set up:** a big area such as a national forest has a single point on the map, often nowhere near
  the road. Drag a picked reference (the ringed dot) to the spot you'll actually use; a dashed line goes back to the
  reference's own point. Drive times, the activation plan, Google Maps and GPX all use your spot. **Reset** (in
  My trip) puts it back.
- **Several references at one spot** (a 2-fer, like a POTA park that's also a WWFF and LLOTA reference): stops within
  half a kilometre of each other are one site, activated together, with one drive and the longest of their stays. Drop
  a stop on (or near) another one on the map and it snaps onto it. In My trip the site is one line (all the references
  and an "n-fer" mark); open it for the shared settings and each reference's Schedule and Plan buttons. At the
  destination, a site's day and start time apply to all its references.

- **Days at the destination:** when there are days between going and coming back, **At <destination>** appears
  above the map. It shows the references within a circle around the destination (pick 10–75 miles or km). Tick the
  ones you'd like; in My trip set the day and start time for each (any day from arriving to heading home) and how
  long you'll stay. A stop set before you arrive or after you set off home is marked. Each day has its own Google
  Maps link (from the destination, through that day's stops, and back).
- **A day of stops, in order:** each day at the destination is planned as one drive by default (**Stop to stop**):
  leave where you're staying at the time you set, drive to each stop in the order listed, and back. The drive between
  stops comes from OpenStreetMap's routing (an estimate until it answers). Move a stop with ↑ ↓, or **Best order** goes
  on to the nearest stop each time. The day shows when you'd be back and how much driving it is, and warns if you'd
  be back after you're due to head home. Untick **Stop to stop** to plan each stop on its own from where you're
  staying, with its own start time.

**Saving trips:** give the trip a name at the top and press **Save**. **Saved trips** (top left) opens one to view or
change; saving again updates it. **Delete** removes the open trip (after asking), and **New** starts a fresh one.
Activation plans you added from a trip are kept when it's deleted.

![Planning a trip: two travel days up and the way back, the Programs list, the route and the references along the way](howto/17-trip.png)

**My trip** is in sections (Going, At the destination, Coming back) that open and close, with **Open all** / **Close
all**. Each stop is one line (time, reference, name; ✓ when it's scheduled, a pin when you moved it, ! when its time
doesn't fit the trip). Click a line to open its settings and buttons. In detail, it shows each way: the stops with drive times, when you'd arrive and leave (change how long you stay at
each), and:
- **Schedule on pota.app / SOTAwatch…** – these sites don't let other apps post for you, so it opens the site and
  gives you the times and reference to copy; once your alert is posted it shows ✓ Scheduled.
- **Activation plan…** – the planner for that park (sun times, bands, spot comment).
- **Going / Coming back in Google Maps** – directions with your stops and the points you added, so Google takes the
  same roads (Google takes 9 stops per link, so a long way opens in parts).
- **Save for GPS (GPX)** – a GPX file is the standard file GPS devices and map apps share routes in. It holds both ways
  and the stops; open it in a Garmin, or an app such as Gaia GPS, OsmAnd or CalTopo, which keep working where there's
  no phone signal.
- **Save trip** (Saved trips menu at the top) and **Show in Schedules** (makes the trip Active).

**The Activate page** is built for pile-ups:

![The Activate page](howto/06-activate.png)

- Four tabs: **Log** (below), **Nearby**, **Schedules** and **Trips** (both described above). **Nearby** lists the
  parks, summits and other references within about 10 km, nearest first (around the middle of your grid at first;
  **Use my location** for GPS). Each shows its program's page, and your history there (activated how many times, how
  many QSOs, when last) or "Not activated by you yet". **Activate** starts with one; then **+ Add** adds more (an
  n-fer), **Only this** swaps to just that one, **Remove** takes one off, and **Plan…** opens it in Schedules. You stay
  on Nearby to pick several; **Activating now** at the top lists them, each with ✕, and **Log ›** goes back. The tab
  you were on comes back next time.
- **Colours:** the selected tab, the call you're working and the headings use the **Activate highlight** (Settings →
  Display; ↺ follows your accent). Text on it is black or white, whichever is easier to read on that colour.
- **TX power** in the QSO form is the radio's power when it reports it; otherwise **Default TX power** from
  Settings → Radio (for radios without CAT, or that don't report power, such as the QMX; it's kept per radio profile).
- **Their programs:** one row per program, with its references separated by commas (**POTA** US-1234, US-5678).
  **+ Program** adds a row for a two-fer across programs (POTA and WWFF, say); ✕ removes one.
- **On the air:** when the call you're working is in the spot list activating something, the line under the call
  shows what (each reference, its name, the frequency and mode) with **Use spot**, which puts their programs and
  references into the QSO. It then reads **✓ in this QSO**. Clearing the call clears their programs and references
  (so does typing another call, if they came from the spot).
- Type the calls you hear into the box on the left (space or Enter between them); they line up underneath.
- Click one (or **Next**, the ▶| icon under the list) to work it. Fill in the reports and press **Log** or Enter.
  It's ticked off and the next one comes up. **Skip** marks one that faded, **Delete** removes it. The broom
  clears the logged and skipped calls; the trash can empties the list.
- The icons at the top right: **?** help, **Spot me** (pin with waves), back
  to the Spots, and **Return** (back to the screen you opened Activate from, such as the Digital screen). Point at
  one for its name. The Activate button in the toolbar also returns you there. On a phone, Schedules, Spot me and the
  **Pocket lock** stay at the top and the others are under **⋯**.
- **Freq kHz**, **Mode** and **TX power (W)** fill in from the radio and follow it as you retune or change power
  (with no radio connected, from the band and mode picked in the rig bar). Type over one and it stays as you typed it
  until the next QSO. TX power (transmit power in watts) is saved with the QSO and goes into your ADIF exports. The QSO window in the
  Logbook has the same field.
- **This activation's log** at the bottom is your logbook (with the columns you picked for it) narrowed to this
  activation: today's QSOs (UTC) at the references you're activating, newest first, or all of today's when you're
  hunting. ✎ edits a QSO, ✕ deletes it, and a call opens its details.
- DitDahDeck warns about dupes (already logged today on this band and mode).
- The count at the top shows progress toward the program's goal (10 for POTA, 4 for SOTA, 44 for WWFF).
- **On a phone** the Log tab puts the QSO you're logging first: call, reports, the report buttons and **Log**, with
  the calls waiting right under it, and what you're activating below them. Frequency, mode, power, time, their
  reference, name and notes fold under **More fields ▾**.
- The SSB / CW / Digital switch changes screens; your activation keeps going.

**What a program is:** the **ⓘ** beside each program under What I'm activating (and a click on a program tag in Nearby
or the spot list) opens a short page about it: how references look, what makes a valid activation, rules worth knowing,
how logs are sent and what DitDahDeck does about it, with links to its site and rules.

## 7. The Digital screen: FT8, FT4, PSK, RTTY, Olivia, Hell, JS8, WSPR, SSTV

Pick **Digital** in the SSB / CW / Digital switch at the top. Listening starts by itself when the radio is connected.
**Spots** shows the spots for the selected mode in a window beside it (like **Map** and **Logbook**). The mode menu at the
top left picks FT8 or FT4 (described first) or one of the [other digital modes](#other-digital-modes-psk-rtty-olivia-contestia-mfsk-thor-feld-hell-fldigi-and-wspr), [SSTV](#sstv-receiving-pictures) or [JS8](#js8).
The top bar also has **Band conditions** (solar flux, K-index and how the radio's band is doing) and the **Calendar**
(contests and events such as FT4 Field Day and the ARRL Digital contest), as on the spots screen.

![The Digital screen](howto/05-digital.png)

**The waterfall's look** (the palette button above the waterfall; the Waterfall strip has the same one, and the two
share the settings; in JS8 and the keyboard modes, where the strip is the Digital screen's waterfall, there's just the
one beside it):
- **Layout:** waterfall only; **spectrum + waterfall** (a live signal trace with a dB grid above the waterfall, like
  Icom radios); **filled spectrum + peak hold** (the trace filled in, with a faint line holding recent peaks, handy
  for catching signals between FT8 slots); or **spectrum only**.
- **Colours:** DitDahDeck blue, WSJT-X, Icom-style, Yaesu-style, SmartSDR-style, Turbo (SDR++ style), Fire, Green
  phosphor, Grayscale, Viridis and Ice. The radio looks are close look-alikes, not exact copies.
- **Brightness** and **contrast** (the spectrum's scale follows them too), **Spectrum height** (or drag the line
  between the spectrum and the waterfall), **Speed** (slow, normal, fast) and **Smoothing** (off, some, lots: steadier
  but slower to react).
- **Slot lines with the time** (FT8/FT4): a thin line across the waterfall at each slot change, labelled with the UTC
  time, like WSJT-X.
- **Decoded messages on the waterfall** (FT8/FT4, off unless you turn it on): each decode is written on the waterfall,
  reading upwards at the station's audio frequency inside the slot it was heard in. CQs are green, messages to you red.
- **Span** and **Keep the selected frequency in the centre** (the Waterfall strip, which is also the waterfall for JS8,
  PSK, RTTY, Olivia, Hell and WSPR): the strip starts with your transmit or receive frequency (the pitch in CW) in the
  middle; anything beyond the radio's audio is dark. The **−** and **+** buttons by the palette button (or the mouse
  wheel over the waterfall) show more or less of the audio, and **◎** puts the selected frequency in the middle now.
  With centring off, scroll sideways or hold Shift and scroll to slide along the audio. The FT8/FT4 waterfall always
  shows the whole 3 kHz. Each mode keeps its own zoom; WSPR starts zoomed in on its 200 Hz window (1400–1600 Hz above
  the dial, bracketed in light blue), and a click there sets where the beacon transmits.

**Getting going**
- Choose **FT8** or **FT4**, then **Band…** to tune the radio to the band's digital frequency (DATA-U on the
  FT-710).
- **DT** is the average timing of the decodes. If it stays above about ±0.5 s, press **Time sync** (the clock with arrows, next to DT).
- Click the waterfall to set your transmit offset. The red line is where you transmit; the dashed green line
  is the station you're working. **Hold Tx** keeps your offset when you answer someone.
- **Find spot** moves your Tx offset to the clearest open lane, judged from everything decoded in the last
  minute and anything showing on the waterfall, and turns on Hold Tx. The thin green marks along the scale are
  the open lanes.
- **Auto** (the menu beside Find spot) does it for you every 1, 2, 5 or 10 minutes. It moves your offset only if its
  spot has become busy, only between your own transmissions (never during a QSO or while someone is answering you),
  says so in My activity, and in Hound mode stays above 1000 Hz.

**Activating with FT8 (CQ)**
1. Set what you're activating (above). **CQ Program** set to **AUTO** sends `CQ POTA K7STY DM43` when you're at
   a park and a plain CQ otherwise.
2. Press **CQ**. It stays green while calling; press it again to stop after the current QSO.
3. DitDahDeck answers the first caller and runs the exchange. Everyone else who calls goes on the
   **Waiting** list and is worked in turn. Each completed QSO is logged automatically, with your references and the
   comment "DitDahDeck FT8" (Settings → Digital → FT8: change it, or untick it for no comment).
4. Before the first transmission, DitDahDeck checks the power (see Ask above in [section 3](#3-set-up-your-radio)).

**Hunting with FT8**
- Click a station's line in **Band activity** to call it now.
- During a QSO or CQ, click just its **callsign** to add it to the **Waiting** list without interrupting what you're
  doing (with nothing going on, clicking the callsign calls it straight away). Stations
  stay in the list until you work them or remove them (✕). Click a chip to work that station next (or now, if
  nothing's going on). The Waiting list comes first: when a QSO ends, or you **Skip** one, the next station in line
  is called before Hunt looks for anyone new.
- **Call (waiting stations):** at the end of the Waiting list, or in Settings → Digital. **Right away** (the
  default) calls the next station even if they're in a QSO with someone else. **When they're free** waits until
  they call you, call CQ, end their other QSO (RR73 / 73) or go quiet for a minute, and works anyone free in the
  meantime. A station that's busy shows faded, with a dashed outline.
  **When they're free** also covers a station you're calling (from Hunt or a click) that answers someone else: DitDahDeck
  stops calling (the QSO line says **Waiting for …**), calls again after their 73 / RR73 or next CQ, and gives up
  after 3 minutes. If someone else is waiting in the line and free, it works them meanwhile and puts the busy station
  back at the front of the line (faded, busy) to call once it's free. **Right away** keeps calling, as WSJT-X does.
- **Late answers:** a QSO that already had reports exchanged is kept for 30 minutes when DitDahDeck gives up on it
  (no answer after the set number of tries) or when you click another station. If its RR73, RRR or 73 arrives later,
  the QSO is logged, even while you're working someone else; clicking one of that station's later messages picks
  the QSO back up where it was.
- **Hunt** picks stations for you: Anyone, DX, Activators, **New references** (activators at a park, summit… you
  haven't worked), New grids, New countries, or **Custom…** (your own
  rules and lists of calls, countries and grids; tick **New references** there to mix new parks, summits… with your other
  rules, including stations you've worked before at another reference). With auto-call on it answers the best match each slot.
- **Portable and other nonstandard calls** (W1AW/5AR, PJ4/K1ABC, or yours if it has a prefix): a message can carry
  one such call in full and the other only as a short hash, written `<K7STY>`. DitDahDeck sends the same forms WSJT-X
  does (`<W1AW/5AR> K7STY`, `<W1AW/5AR> K7STY R+06`, `W1AW/5AR <K7STY> 73`), with no grid in the first call, and fills
  in your call and your partner's when they arrive hashed. A call shown as `<...>` fills in once that station is
  heard sending its full call.
- **Hound mode (DXpeditions):** a DXpedition running WSJT-X's Fox mode transmits in the 1st slot below 1000 Hz,
  often to several stations at once, and only listens for callers above 1000 Hz. Tick **Hound** (next to Hold Tx),
  then click the DXpedition's CQ. DitDahDeck calls it above 1000 Hz (moving your Tx offset there if it was lower);
  when the Fox sends your report, your R+report goes out where the Fox called you (300 Hz away if it has to be sent
  again); the Fox's RR73 ends the QSO and logs it, with no 73, and your offset goes back to where you were calling.
  Calling stops after 2 minutes unless you press Enable TX again, as in WSJT-X, and CQ is off while Hound is ticked.
  Untick it for normal FT8. SuperFox (WSJT-X 2.7's single wide Fox signal) isn't decoded.
- **Two answers in one message:** DXpeditions and busy portable stations often finish one QSO and start the next
  in a single message, `K7STY RR73; W6CZ <W1AW/5AR> -10`. DitDahDeck reads the part for your call, whichever half it
  is.

**Reading the lists**
- Band activity is coloured: calling you, new DXCC, new grid, activators, worked before (B4), CQ, 73. The tags
  show NEW DXCC, NEW GRID and the activator's park. Colours can be changed in Settings → Digital. **?** in the
  Band activity heading shows a key to every label, colour and mark.
- Band activity has icons for **Filters**, **Roster**,
  **Clear**, **Stay at the bottom** (keep showing the newest lines; click again to scroll back freely) and **?**
  (help for the whole Digital screen, including what every label and colour means). My activity has Clear, Stay
  at the bottom and ?.
- **Filters** choose what Band activity (and the roster) lists: **Show** all decodes, CQs only, or CQs and 73s; **Only
  show** any of New DXCC, New grids, New on this band, Activators and New references (tick several to see any of
  them); **Hide worked** (worked on any band, or on this band); **Match my Custom hunt** (only what Hunt →
  Custom… would answer, so the list and what gets called line up; editing the Custom hunt updates the list); and
  **Keep** (how much history: the last 1, 2, 5, 15 or 30 minutes, or the last 100 to 1000 decodes; 5 minutes to
  start; older decodes drop off the top, but not while you're scrolled up reading them). The button lights up with the number of filters
  on, and hovering it says what's showing. Next to Band activity's title, "14 last slot · 9 hidden by filters" says
  how many the filters are hiding, so a filtered band doesn't look dead. Stations calling you always show.
- **Roster** turns Band activity into a call roster like GridTracker's: one line per station instead of every
  decode.
  - **Columns:** callsign, grid, country, US state (from the offline callsign database, Settings → Advanced),
    signal, how long ago it was heard, and ✓ under **Hrd me** if it reported hearing you to PSK Reporter in the last
    hour (computer and Android apps; checked at most every 5 minutes).
  - **Colours and tags** are the same as Band activity: NEW DXCC, NEW GRID, the park for activators.
  - **Using it:** click a heading to sort and a line to call that station. Stations drop off when they haven't
    been heard for the time you pick (2–30 minutes), and the CQ filter works here too.
- **Halt** stops transmitting, CQ and hunting. **Skip** gives up on the current station. **Clear** empties the
  sequence.
- You're still the control operator: stay at the radio while it runs.

**The mode menu** greys out modes the radio set up in Settings → Radio can't use, with the reason on hover: the QMX
sends one tone at a time, so not PSK or Feld Hell; a radio without CAT that has no SSB or data mode; fldigi only on a
computer. Radios that need an audio interface, and long transmissions at high power, get a note instead. Settings →
Digital → **Show every digital mode** turns it off.

**Zooming the FT8/FT4 waterfall:** the mouse wheel or a pinch zooms (3, 1.5 or 0.75 kHz); Shift+wheel, or a drag, slides
along. Zoom out to see all 3 kHz. The Waterfall strip pinches and drags on a touch screen too.

### MSK144 and Q65 (VHF: meteor scatter, ionoscatter, EME)

Both are in the Digital screen's mode menu (WSJT), next to FT8 and FT4, and work like them: Band activity, clicking a
call to answer it, CQ, auto-sequencing and logging.

- **MSK144** (meteor scatter on 6 m and 2 m): 15-second periods. Your transmission fills the whole period at 1500 Hz,
  and pings are decoded anywhere in the period (the list fills in at about 7 and 14 seconds). Frequencies: 50.260
  and 144.150 (50.380 and 144.360 in Region 1), 432.360. Not yet: MSK40 short messages and 30-second periods.
- **Q65** (6 m ionoscatter, EME, rain scatter): pick the period and tone spacing in the menu beside the mode: **30A**
  for 6 m ionoscatter, **60A** for 6 m and 2 m EME, 60B–D on the microwave bands. Your Tx offset is the sync tone's
  frequency. Each period is decoded once it ends, the signal at your offset first, then every other one in the band;
  messages to your call (and, in a QSO, from your partner) use a-priori decoding, as WSJT-X does. Frequencies:
  50.275, 144.180, 222.065, 432.065 (EME). Not yet: averaging over several periods and decoding the messages you
  expect from the station you're working (WSJT-X's "q3").

The decoders are ports of WSJT-X's (Q65's codec is WSJT-X's own code, compiled to WebAssembly) and give the same
decodes as WSJT-X on its own test signals.

### FT8 and FT4 contests

Press 🏆 in the Digital screen's controls (or turn contest mode on anywhere) and pick an FT8/FT4 contest in the bar
that appears under the controls. The sequencer then works it the contest's way, and each QSO is logged with the
contest and both exchanges, ready for the Cabrillo export. Your CQ carries the contest call (**CQ PDC K7STY DM43**,
**CQ RU K7STY DM43**) whatever the CQ Program box says.

- **RST + serial or state** (the PRO DIGI Contest in FT4, the ARRL RTTY Roundup in FT8/FT4): the RTTY Roundup
  message, as in WSJT-X's RTTY Roundup mode and MSHV's contest exchange. Answering: **YO2RR K7STY 579 001** (your
  RST of them and your serial, or your state in the Roundup); they reply **K7STY YO2RR R 589 0013**; you send RR73 and
  it's logged. Running: their exchange gets **R 5x9** and yours, and their RR73 logs it and goes back to CQ. The
  serial counts up with each QSO logged. Both calls must be standard ones (no /P or portable prefixes: the message
  has no room for them).
- **Grids** (FT4 Field Day, WW Digi, ARRL Digital, the VHF contests): the normal QSO already sends both grids, so it
  runs as usual and the grids are logged as the exchange.

### Other digital modes: PSK, RTTY, Olivia, Contestia, MFSK, THOR, Feld Hell, fldigi and WSPR
These are on the Digital screen too: pick one from the mode menu at the top left, where FT8 and FT4 are. The FT8
controls give way to a waterfall, that mode's settings, the received text and a box to type in. Pick FT8 or FT4
again to go back.

| Mode | Settings | How to use it |
|---|---|---|
| **PSK31 / 63 / 125** | – | Click a trace. It locks on to the centre, and **AFC** keeps it there. |
| **RTTY** | shift (170 Hz usual), speed (45.45 baud usual), **Rev** | Click between the two tones. Tick **Rev** if you get gibberish. |
| **Olivia / Contestia** | Olivia or Contestia, tones/bandwidth (Olivia 8/250 usual) | Click the middle of the signal. Text comes out a block at a time, a few seconds behind. Contestia is about twice as fast as Olivia with the same tones and bandwidth, but upper case only. |
| **MFSK / THOR** | MFSK16, MFSK32, THOR8, THOR11, THOR16, THOR22 | The NBEMS modes (emergency traffic with flmsg): ask the net which one; MFSK32 and THOR22 are the usual ones. Click the middle of the signal. THOR doesn't mind being a little off frequency or drifting; MFSK follows the signal (AFC). Text shows a couple of seconds behind (it goes through an interleaver and the error correction). Built in, so it works on the phone too; no fldigi needed. Not supported: pictures and THOR's secondary (idle) text. |
| **Feld Hell** | – | Click the trace. Hell isn't decoded: the text is painted, usually twice, one above the other. Read it there; it's painted like a page, line after line, and stays blank while nothing is sent. The menus next to Clear make the text Small, Medium or Large and the page paper-white or dark. |
| **fldigi…** | fldigi's address, its mode, **Key radio** | Every other fldigi mode (the other MFSK and THOR speeds, DominoEX, Throb, MT63, the other Hell modes and more) through a running fldigi. See below. |
| **WSPR** | power, **Start beacon**, **Decode**, **Upload** | **Decode** records every even minute and lists the stations heard (call, grid, power, SNR, distance). Click a call for its page. **Upload** reports them to WSPRnet (needs your callsign and grid; leave it off if WSJT-X is already uploading from this radio). The beacon sends the same messages WSJT-X does: a plain call with a 4-character grid every time; with a 6-character grid (DM43cf) it alternates call + 4-character grid with a short message carrying the full grid; a call with a prefix or suffix (K7STY/P, PJ4/K7STY) alternates the full call with the 6-character grid. Decoding shows all of these; a call shown as `<...>` fills in once that station's other message is heard. |

![RTTY on the Digital screen: a station calling, the reply sent with Answer, and their name and QTH filled in on the Working line](howto/34-keyboard.png)

For the keyboard modes, type in the box and press Enter or **Send**; **CQ**, **Answer**, **Exch** and **73** are
macros, and **Stop** stops sending. The log bar stays at the bottom of the screen in these modes, since
they're logged by hand (FT8 and FT4 log themselves). Before sending, the app switches the radio to DATA-U if it has that mode, and
the power check runs as it does for FT8. Drag the border under the waterfall to make it taller or shorter. The
Digital screen remembers the mode you last used.

- **The waterfall** marks the signal being decoded with a red bracket under the scale, as wide as the mode's signal. In these modes the background noise is kept dark, so traces stand out; the palette button beside the waterfall changes the colours and brightness.
- **Find spot** finds the quietest stretch of the waterfall wide enough for the mode's signal and moves there,
  ready to call CQ.
- **Band…** lists each mode's usual frequencies (PSK31 14.070, RTTY 14.080, Olivia 14.0715, Feld Hell 14.062,
  WSPR 14.0956 and so on) and puts the receiver where signals usually sit. These are customs, not channels: listen
  first.
- **The received text** is laid out by turns: each transmission of yours is a block marked TX with the time, and what comes back starts a new block marked RX. Scroll up to read back; it only follows new text while you're at the bottom.
- **Working:** above the text box, the call you're working (the log bar's call box) with their **Name** and **QTH**, filled in from what they send (you can type over them). Your Exch and 73 use the name, and Log saves both with the QSO.
- **Someone calling you** ("K7STY de KW9D") goes into the log bar's call box by itself when it's empty (if their call came through two ways, "DE KW9D KW9DD", the copy seen most often wins, and a cleaner copy later corrects it). The buttons beside the text box: **CQ** calls CQ; **Answer**, **Exch** and **73** are the usual replies to the call in the call box (Exch sends their report, your name and grid; with the call box empty they ask you to fill it in rather than send); **Send** sends what you typed (same as Enter); **Stop** stops transmitting.
- **Click a callsign** in the received text to put it in the log bar with the mode and their frequency. If they
  sent a report, name, QTH or grid ("UR RST 579", "NAME IS BOB"), those fill in too.
- With **PSK Reporter** on (Settings → Digital), stations that identify themselves ("DE K7ABC") are
  reported once every 10 minutes, with the signal-to-noise ratio measured on the waterfall.

### SSTV (receiving pictures)

Pick **SSTV (receive)** in the mode menu (under Pictures). The band menu has the usual SSTV frequencies (14.230,
21.340, 28.680, 7.171 and 3.845 MHz); picking one puts the radio on the right sideband (LSB on 80 and 40 m, USB
above). There's nothing else to set: every picture starts with a header (VIS) that says which mode it's in, and
DitDahDeck starts drawing as soon as it hears one. The status line says which mode and how long is left.

- **Modes:** Robot 36 and 72, Martin 1 and 2, Scottie 1 and 2, PD 90 and 120. A picture in another mode says so in
  the status line and is skipped.
- **Straight pictures:** each line's sync pulse is found and the lines are lined up on them, so a sound card that
  runs slightly fast or slow doesn't slant the picture. When the picture ends it's redrawn once more with all the
  lines measured, so it can sharpen up at the end. A sender a little off frequency (up to about 80 Hz) is allowed for.
- **Stop** stops the picture coming in (what has arrived is kept). **Save picture** saves the picture shown as a
  PNG (on the phone: the share sheet).
- **Gallery:** the last 30 pictures are kept beside it (under it on a phone). Click one to see it again and save it;
  × deletes it.
- The waterfall's bracket shows where an SSTV picture sits (1100–2300 Hz of audio); clicking the waterfall does
  nothing in this mode.
- Sending SSTV isn't in DitDahDeck (yet).

### JS8

JS8 is JS8Call's keyboard mode: FT8's kind of signal (8 tones, 15-second cycles, decodes well below the noise)
carrying chat, heartbeats and directed commands. DitDahDeck has it built in: pick **JS8** in the mode menu. No
JS8Call needed (if you'd rather run JS8Call, DitDahDeck still logs its contacts: Settings → Logging → Companion apps).

- **Listening:** at the end of each cycle the decodes appear in **Band activity**, one line per station by its audio
  offset, with SNR and time. A message spread over several frames (cycles) builds up on one line and ends with ♢.
  Messages for your call are highlighted. **Calls heard** lists the stations (with grid and SNR) from the last hour.
- **Speed:** Normal (15 s cycles) is what most stations use; Fast (10 s), Turbo (6 s) and Slow (30 s) are there too.
  Everyone in a QSO must use the same speed. The usual dial is 14.078 on 20 m, 7.078 on 40 m, 3.578 on 80 m (the
  Band menu has them all), USB / DATA-U, signals between about 500 and 2500 Hz.
- **Sending:** click a call heard (it goes in **To** and the log bar), then type a command or text and press Enter:
  `SNR?`, `GRID?`, `INFO?`, `HEARING?`, `ACK`, `73`, `SNR -12`, or any words. With **To** empty, what you type goes
  out as it is (start it with a call or `@ALLCALL` to address someone). **CQ** sends your call and grid to everyone;
  **HB** sends a heartbeat. One frame goes out each cycle, starting at the next cycle; a long message takes several.
  **Stop** stops. Click the waterfall to set your transmit offset (**TX … Hz**; stay out of others' way).
- **Logging:** pick the station (click it in Calls heard) and press **Log**: the log bar gets the call, mode JS8,
  their frequency, the SNR you heard them at (sent) and the SNR they reported for you (received, if they sent one),
  with their grid in the notes. Check it and press **Log** in the log bar.
- **Automatic replies** (Settings → Digital → JS8, off unless you turn it on): JS8 stations expect `SNR?` and `GRID?`
  to be answered by the program, as JS8Call does. DitDahDeck then answers a question sent to your call at the next
  free cycle (once per station and question in 2 minutes, never while you're sending); `INFO?` gets the **INFO reply**
  you type there. **Auto-reply** shows in the JS8 bar while it's on. The power check still runs.
- **Heartbeat acknowledgements** (Settings → Digital → JS8 → **Acknowledge heartbeats**, off unless you turn it on):
  another station's `@HB HEARTBEAT` is answered with the SNR you heard it at (`K9AHO HEARTBEAT SNR -17`), as JS8Call's
  heartbeat network does, so it knows you hear it. Once per station in 10 minutes, never while you're sending; CQs
  aren't acknowledged. It transmits by itself, so leave it off unless you're at the radio (or allowed to operate
  unattended).
- **Two speeds at once:** Settings → Digital → JS8 → **Also decode** listens to a second speed (Fast, say) as well;
  its lines are tagged with the speed. You send on the speed picked on the Digital screen.
- **PSK Reporter:** with reporting on (Settings → Digital), the stations you decode are reported as JS8.
- **Messages** (in the JS8 bar): messages sent to you are kept here, between sessions, with **Reply**. A message
  someone asks you to relay (`N0ABC: K7STY>K9XYZ PLS QSY` asks you to pass "PLS QSY" to K9XYZ) gets **Relay to K9XYZ**,
  which sends it on with who it's from; it's never relayed by itself. **Keep for them** leaves a message for a station
  that isn't on: when it's heard, DitDahDeck tells you, and **Send** sends it.
- **Heartbeat every** (Settings → Digital → JS8, off unless you set it): sends a heartbeat by itself, every 10, 15, 30
  or 60 minutes, only while JS8 is open, the radio is idle and you haven't sent anything for that long. Like the
  acknowledgements, it transmits by itself.
- Not built in: JS8Call's remote message store (QUERY MSGS) and automatic relaying. Those need JS8Call.

![JS8 on the Digital screen: band activity, calls heard and an automatic SNR reply](howto/32-js8.png)

The **Waterfall** button in the main toolbar still shows a plain waterfall at the bottom of the main screen: click a
signal to tune the radio to it.

![The Waterfall strip on the main screen, with the CW decoder](howto/19-waterfall.png)

Things on hold, such as FT2 and JTTY, are listed in [FUTURE.md](FUTURE.md).

**Band activity by frequency or by time:** the menu in the JS8 Band activity header. By frequency lists each offset
with its last three messages, as JS8Call does; by time lists every message in the order heard, newest at the bottom.

## 8. CW

Pick **CW** in the SSB / CW / Digital switch at the top.

![The CW keyboard and decoder](howto/07-cw.png)

- Type and press Enter to send. **CQ**, **Exch**, **TU**, **AGN**, **?** and **Call** are macros (F1–F8 on a
  computer); − / + change the speed; **Stop** stops sending.
- **ESM** (Enter Sends Message): with the call box empty Enter sends CQ, with a call it sends your exchange, and
  Enter again sends TU and logs. **Repeat CQ** keeps calling until you type a call.
- **Contest** (run mode): tick it here, or press 🏆 in the log bar (any mode), and pick the contest. Each panel lists
  its own mode's contests: CW contests here, phone contests on SSB, RTTY/PSK contests beside RTTY, FT8/FT4 contests
  on the Digital screen (see [FT8 and FT4 contests](#ft8-and-ft4-contests)), or **My own contest**.
  - **CQ** is the contest call, what follows CQ: TEST, or the contest's own (CQ PDC, CQ PCC, CQ PRO CONTEST, CQ RU),
    filled in when you pick the contest. **Send** is your exchange after their call (`5NN {NR} {STATE}`, say: `{NR}`
    is the serial number, three digits); **Nr** is the next serial.
  - **Run** or **S&P**: Run (calling CQ) makes F1–F8 CQ, EXCH, TU, MY (your call), HIS (their call), B4, AGN, NR?, and
    with ESM, Enter sends CQ, then the exchange, then TU and logs. S&P (search and pounce, answering others' CQs)
    makes them MY, EXCH (TU + exchange), TU, HIS, AGN, NR?, B4, CQ, and Enter sends your call, then the exchange, and
    logs. The keys' tooltips show what will be sent.
  - **The exchange boxes**: one per part of what they send, as the contest asks (serial; name and state in NAQP;
    class and section in Field Day; number, precedence, check and section in Sweepstakes…). **Space** in the call box
    puts in the usual reports (599, 59) and moves to the first box; Space moves on, Enter logs (or does ESM), Esc
    clears. A box turns red when the entry doesn't fit (a serial with a letter, a state that doesn't exist, a CQ
    zone over 40); logging with a red box, or with a box left empty, asks first. A name, state or grid goes into the
    QSO too. With a call history file (Settings → Logging → Contest mode; N1MM's format) the boxes fill in from what
    the station sent last time, in grey until you change them; without one, an earlier QSO in the same contest fills
    in its name or state.
  - **DUPE** when the call was worked already under the contest's own rule (once per band in the PRO CW, once per
    band and mode in PRO DIGI, once per band whatever the mode in the RTTY Roundup, once in Sweepstakes), with when
    and what was exchanged in its tooltip. **NEW** and the multiplier (a WPX prefix, a state, a country, a zone, a
    grid) when the call and what's in the boxes would add one. Below them: the bands the call was worked on in this
    contest ("Worked: 40 CW, 20 CW").
  - **The score line**: QSOs, dupes, multipliers, the claimed score (QSO points × multipliers, by the contest's
    rules; "about" where it's an estimate, its tooltip says why), and the rate over the last 10 and 60 minutes.
    Contests without scoring worked out here show QSOs and multipliers only.
  - **The rules that bite**: the PRO contests want 5 minutes on a band (PRO DIGI: band and mode) before changing, or
    1% of the score each time: the bar shows how long you've been on the band, a warning before you log on another
    one too soon, and logging asks first. Contests with operating-hour limits (RTTY Roundup 24 of 30 hours, NAQP 10
    of 12, WPX 36 of 48) show the time on the air so far, counting off times of at least 30 or 60 minutes.
  - **Spots** in contest mode: dupes are faded and struck through, and a spot that would be a new multiplier (from
    its call: a prefix or a country) has a green mark and ★, in the spot list and on the band map.
  - Each QSO logs both exchanges and the contest (STX, SRX, CONTEST_ID, and CQZ/ITUZ from a zone, in ADIF, ready for
    the Cabrillo export), and the serial counts up. **Restart** starts the serials and dupes again for the next contest.
- **Contest mode in other modes:** the same contest works on SSB and in the keyboard digital modes. Turn it on with 🏆
  in the log bar, beside RTTY (and the other keyboard modes), or in Settings → Logging → Contest mode. On SSB its bar
  sits above the log bar and shows how to call and what to say (**Call: CQ PRO CONTEST K7STY · Say: 59 042**: the
  `5NN` you write becomes 59 on phone and 599 on digital); beside RTTY the macros become **CQ**, **Exch** (the
  exchange twice), **TU** and **AGN** (S&P: **Call**, **Exch**, **TU**, **AGN**). The serial counts every QSO you log
  from the log bar, and FT8/FT4 QSOs in an FT8/FT4 contest.
- **CW decode** listens to the radio audio at your CW pitch. **AFC** follows the strongest signal nearby;
  **Squelch** stops it printing noise. Drag the border above it to make the text area taller.
- **Settings → Radio → CW keyer:** keyer type (iambic paddle, straight key or bug), keyer mode (Iambic A, Iambic B,
  or Ultimatic, where the paddle pressed last wins), **Swap paddles**, where your key comes in (keyboard or a USB
  paddle that types keys, or MIDI such as a Vail adapter, with **Find MIDI devices** to pick one), **Speed**, and the
  **local sidetone** (on/off, pitch and volume; **Test sidetone** plays it). The speed is also the radio's keyer
  speed: it's set on the radio where it takes it over CAT, the − / + buttons change it, and turning the radio's knob
  updates it. Local sidetone plays your keyboard CW on this computer or phone, for when the radio's own sidetone is
  off (it's off to start with). CW practice uses all of these for your paddle. DitDahDeck doesn't key the radio from a
  paddle: plug the paddle into the radio for on-air sending.
- **Settings → Radio → Radio tuning:** **CW offset** (the pitch you hear CW at, 600 Hz to start; the decoder listens
  there and it's set on the FT-710), and the **SSB** and **Digital filter widths** (2700 and 3000 Hz to start), set on
  the radio each time it changes to SSB or a data mode (the FT-710 picks its nearest width; 0 leaves it alone).

#### Using fldigi's modes
DitDahDeck can drive [fldigi](http://www.w1hkj.org/) for the modes it doesn't run itself. fldigi does the decoding
and makes the audio; DitDahDeck shows the text, sends what you type (and the macros), picks fldigi's mode and moves its
carrier when you click the waterfall.

1. Start fldigi and set its sound card (Configure → Sound Card) to the radio's audio, the same one DitDahDeck uses.
   Its XML-RPC server is on by default (port 7362).
2. Decide who keys the radio. Simplest: leave fldigi's rig control off and keep **Key radio** ticked, so DitDahDeck
   keys the radio whenever fldigi transmits (it keeps controlling the radio as usual). If fldigi controls the radio
   itself (its own rig control, or flrig), untick **Key radio**, and don't connect DitDahDeck to the radio too.
3. On the Digital screen pick **fldigi…** from the mode menu, check the address (127.0.0.1:7362 for this computer;
   fldigi on another computer works too) and press **Connect**. Then pick the mode from the list.

The log bar fills in the ADIF mode (MFSK, DOMINO, THOR, THRB, MT63…) from fldigi's mode. This needs the DitDahDeck
app (Mac, Windows, Linux or Android), not the web page.

### CW practice

![CW practice with a made-up POTA QSO](howto/20-cw-practice.png)

Nothing in practice transmits: the sound comes from your computer or phone, and the radio isn't keyed.

- **Record a real QSO:** while listening in CW, press **● Rec** in the decoder bar, and **■** to stop (20 minutes
  at most). The audio and what the decoder read are kept on this device, split into overs (one station's
  transmission each). The two stations are told apart by their tones when they differ, otherwise they alternate.
  Check them in the practice window: click **A/B** to change who sent an over, click its text to fix what the
  decoder read, ✕ removes an over.
- **Practice** (on the CW panel) opens the practice window. Pick one of your recordings, or a made-up **POTA**,
  **Ragchew** or **Contest** QSO with you as station B, or **From my log**: a made-up QSO with a station you've
  worked (their call, name, state and park). Tick the overs to use, then pick how to practise:
  - **Listen:** plays them in turn; the text shows after each (or always, or never).
  - **Copy: repeat what you hear:** plays an over, or a piece of it (about 5 words, 2 words or one word), then you
    send it back with your key, or type it and press Enter. You get a score, with missed words crossed out.
    **Again** replays it, **Next** moves on.
  - **QSO: you send one side:** pick Station A or B. The other station's overs are played; when it's your turn,
    send your over. A pause ends your turn, then you see how it compares with the original.
- **Your key:**
  - **Keyboard or USB paddle adapter:** `[` or Left Ctrl (or Z) = dit, `]` or Right Ctrl (or X) = dah, Space =
    straight key. Most USB paddle adapters send these keys. The keyer is straight, iambic A or iambic B, with the
    speed and sidetone you set.
  - **MIDI** (for example a Vail adapter in MIDI mode): note 1 = dit, note 2 = dah, any other note = straight key.
  - **Microphone:** let the computer hear your keyer's own sidetone or a practice oscillator, and DitDahDeck decodes
    it. Use headphones for the replay so it isn't decoded too.
  - **On-screen key:** press and hold KEY.
- Made-up QSOs play at your WPM, with the spacing WPM for Farnsworth timing.
- **LICW lessons:** the Long Island CW Club's Beginners Carousels. BC1 has 18 characters in six lessons (R E A,
  T I N, P S G, L C D, H O F, U W B); BC2 has the other 26 in nine lessons (K M Y, 5 9 ,, Q X V, 7 3 ?, AR SK BT,
  1 6 ., Z J /, 2 8 BK, 4 0). Pick a lesson and **Practise this lesson**:
  - **Characters:** this lesson's, this lesson and the ones before, or the whole carousel. **Groups:** single
    characters, pairs, threes, or words made only of the characters you've learned.
  - **Hear the new characters** plays each one three times, then shows it. **LICW speed 12/8** sets 12 WPM characters
    with 8 WPM spacing, where the club starts.
  - Copy each prompt by keying it back or typing it. Each character shows how often you've had it right, and the
    ones you miss come up more often.
- **Drill my weakest letters:** a quick drill on the characters you miss most (once you've practised a few
  lessons).
- **Export / Import** (next to Recordings): save the selected recording, or all of them, as a `.ddcw` file to move to
  another device or share with a friend, and add recordings from one.
- A **waterfall** above the practice text shows what's playing, recordings and made-up QSOs, and your own
  sidetone, in the same colours as the Digital screen's waterfall. Marks along its top show each station's tone.

## 9. The logbook

Press **Logbook**. With **Map and Logbook together** on (Settings → Display), the logbook sits beside the map
(or below it: **⤓ Below**), and the map draws a line from you to every QSO the logbook is showing. When the logbook is
narrow, its filters fold away behind **Filters ▾**, which shows how many are set.

![The logbook beside the map](howto/08-logbook-map.png)

- **Download from QRZ, LoTW, Club Log…** (Logbook ⋯): brings in the QSOs you have in those online logbooks, from any
  app, as imported logs, using the accounts in Settings → Accounts. QSOs already in your log or imported before
  aren't added twice. QRZ only allows this with a QRZ subscription; eQSL and World Radio League don't offer it.
- **Everything in one place:** your DitDahDeck log and any ADIF files you've imported (from PoLo, WSJT-X, LoTW,
  QRZ…). Imported QSOs have a grey **I** badge.
- **Days:** each UTC day has a header with **Select** (select that day's QSOs) and **Export** (that day's
  activation files, or an ADIF file).
- **Filters:** dates (Today, Last 7 days, **Current activation**, your own range…), which log, band, mode,
  program and reference (hunted, activated or either), and call/name/notes. ✕ clears them.
- **Select** with the checkboxes (Shift-click for a range). Clicking a row selects it and highlights it on the
  map. **✎** edits a QSO, **✕** deletes it.
- **QSOs logged offline:** with no internet the callbook can't be asked, so the name, QTH, state and grid stay empty.
  When the connection comes back, DitDahDeck looks those calls up (QSOs of the last two weeks) and fills in what's
  empty; what you typed is kept (Settings → Accounts → Callsign lookup: **Fill in QSOs logged offline once back online**).
  For any others: select them and **⋯ → Fill in missing details**, or use **⋯ → Fill in missing details** under Review
  for every QSO shown, or **Look up again** in Edit QSO.
- **Forgot to set your grid first?** Change it in Settings (or take a park's grid) and DitDahDeck offers to put the new
  grid on the QSOs of the last 12 hours that have the old one. Otherwise select QSOs and **⋯ → Change my grid…**, or set
  **My grid** in Edit QSO. QSOs already sent to online logbooks keep the old grid there until you send them again
  (**⋯ → Send selected to online logbooks**).
- **⋯ menu:** with QSOs selected, send them to the logger (UDP) or the online logbooks, export them or delete
  them. Also Import / Export ADIF, **Columns…**, **Find duplicates**, Activation log files, Upload pending.
- **Put selected in an activation…** (⋯ menu): for contacts made before you set up the activation. Pick the
  activation on now, one from your log, a new one (up to three references, for a two-fer or more), or **No
  activation** to take them out of one. Tick **Also make it the activation I'm on now** to carry on logging into it.
  It changes the QSOs on this device; if they were already sent to an online logbook, send them again or fix them
  there. **Undo** puts them back.

  ![Putting three QSOs made before the activation was set up into a new one, US-0001](howto/33-assign-activation.png)

- **Cabrillo contest logs:** most contest sponsors (ARRL, CQ, NCJ and others) want a Cabrillo log. **Export
  Cabrillo (what's shown)** and **Export selected as Cabrillo** in the ⋯ menu, **Cabrillo** on each day, and
  **Cabrillo log…** on a contest in the calendar all open the same window. If the QSOs fall in a contest on the
  calendar it starts from that contest (its CONTEST: name, your exchange, and only the QSOs in its window and
  modes). Fill in the category (operators, assisted, power, mode, station) and your name and email (remembered),
  check the preview, then **Save the .log file** and upload it on the contest's log page (or **Copy** and paste it into
  the sponsor's web form). Their exchange comes from each QSO's received serial, its State or its Notes; QSOs
  missing one are listed so you can fix them first.

  ![The Cabrillo log window](howto/16-cabrillo.png)
- **Columns…** chooses what's shown: date, time, call, frequency, band, mode, reports, power, grid, state,
  country, name, distance, their reference, my activation, upload status and notes.
- **Dupes** highlights the same call on the same UTC day, band and mode at the same place. Another band, mode or
  park is a new contact.

**Click a callsign** for its page: callbook details, the beam heading and distance, their local time, QSL
details, and every contact you've had with them (with who was at which park).

![A callsign page](howto/09-callsign.png)

**Still to confirm** (Logbook ⋯): pick DXCC, WAS or grids (and a band or mode) to see what you've worked but not
had confirmed, with the QSOs that could confirm each and whether they went to LoTW or eQSL. **Export these QSOs**
saves them as ADIF (for paper QSLs or a re-upload). With a LoTW or eQSL account in Settings → Accounts, the computer
and Android apps check for new confirmations every six hours by themselves; **Check LoTW / eQSL now** does it at once.

**More than one logbook:** above the list, **Logbook** picks the logbook new QSOs go into (**+ New logbook…**
makes one: for an activation, a day, an event, or nothing in particular, with a name like 2026-12-25-POTA-US-4432; an
activation can have several programs and references, **+ Another program or reference**), and
the first of the **Filters** picks the one the list shows (this logbook, all of them, or any). Select QSOs and ⋯ →
**Move selected to logbook…** to move them, including to a new one. ⋯ → **Logbooks…** picks one from a list to rename,
change its date or its programs and references, log into or delete: a deleted
logbook's QSOs move to the one you're logging into, they're never deleted with it. Every logbook counts for the stats,
worked-before, references, awards and the map. ADIF import goes into the logbook you're logging into, export is what's
shown, and logbooks sync with the rest. Once you use logbooks, starting an activation offers one for it (turn that off
in Settings → Logging → Logbooks).

**QSO recordings** (Settings → Logging → QSO recordings, off by default): while you're on SSB or CW with the radio
connected, its receive audio runs through a buffer, and logging an SSB, CW, AM or FM QSO keeps the last 30 seconds,
1 or 2 minutes with it. The QSO gets a ▶ in the logbook: click it to listen, or **Save** for a WAV file (on a phone,
Save opens the share sheet: Files, Drive, email). It's the
radio's audio only (your own voice only if the radio monitors it). Recordings stay on this device (they don't sync)
and the oldest are deleted past the size you set; deleting a QSO deletes its recording the next time the app starts.

## 10. After the activation: log files and uploads

Press **QRT** and finish the activation, or use Logbook ⋯ → **Activation log files…**. **Show** picks which
activations are listed: the most recent one (all the references you activated together), the last 24 hours, 7 or
30 days, or all. After QRT it starts at the most recent activation. Saving more than one file first shows their names to check (a
clash or a character that can't be saved is marked in red); on a computer you then pick one folder for all of them, and
if a file is already there you choose to replace it or keep both.

![Activation log files](howto/13-activation-files.png)

- One file per reference per UTC day, in each program's own format: POTA ADIF (`CALL@PARK-YYYYMMDD.adi`), SOTA
  CSV, WWFF ADIF, and ADIF for HOTA, LLOTA, WWBOTA and the others. Upload them on each program's website
  (pota.app → My Logs → Upload, and so on): most programs don't take logs from apps. **Upload page ↗** beside an
  activation opens its program's site (POTA, SOTA, LLOTA, HOTA, WWBOTA, GMA, Towers) to sign in and upload the file.
- **WWFF** logs go by email to your country's log manager (wwff.co → Directory; KFF in the US). Put their address in
  the WWFF box once; **Email…** beside a WWFF activation saves its file and opens an email to them with the subject
  and a note filled in: attach the file and send it.
- **PARC Community** logs: save the PARC file and upload it on parc-community.com (sending them straight from
  DitDahDeck is switched off for now).
- **Tiles on the Air** takes activations straight from the app. Add your Tiles API key (tilesontheair.com → Profile)
  in Settings → Accounts → Tiles on the Air, tick the tile activations and press **Send ticked tiles to Tiles…**.
  For each one, fill in distance, elevation gain and carried weight if you walked, biked or paddled in (leave them
  empty for a drive-up), and tick the bonuses that apply. QRP is ticked for you when every contact was 10 W or less
  on HF. The ADIF goes with it, and a park or summit you activated at the same time is sent as stacked. Tiles works
  out the points and the app shows them. To add a GPS track, open the activation on the Tiles website.
- **Online logbooks** (Settings → Accounts): QRZ (API key), Club Log, World Radio League (API key and logbook),
  eQSL, and LoTW (signed with TQSL on a computer; exported for TQSL on Android). Badges in the logbook show where
  each QSO has gone (Q, C, W, E, L; green when confirmed).
- **Hold new QSOs for review** (Settings → Logging → Uploads) stops automatic uploads, so you can tidy the log first and then use **Upload
  pending**, or select QSOs and **Send selected to online logbooks**.
- QSOs logged without signal wait, and go up when the connection comes back.
- If some QSOs don't go up when you press **Upload pending** or **Send selected**, a bar stays on screen with how many went and why for each service ("couldn't reach it" means no connection or a blocked network). They stay unsent, so you can try again later.
- **UDP logging** (Settings → Logging → Logging over UDP) sends each QSO to Ham2K PoLo or another logger as you log it.
- **N1MM-style UDP messages** (Settings → Logging, off by default; the computer and phone apps): each QSO as N1MM
  Logger+'s *contactinfo* and the radio's frequency and mode as *RadioInfo*, to port 12060, for programs made for N1MM
  (online score boards, rotator and amplifier control, packet and skimmer tools).
- **Log backups** (Settings → Sync & backup): the computer app saves your log as ADIF files once a day (when it changed)
  and when you press QRT, in Documents/DitDahDeck Backups or a folder you choose (put it in iCloud Drive, OneDrive,
  Dropbox or Google Drive to keep a copy off the computer). On a phone, Logbook ⋯ → **Back up the log now** saves through the share sheet, and you can turn
  on a weekly reminder. Restore with Logbook ⋯ → Import ADIF.
- **Backup reminder:** if the log has changed and has gone two weeks without a backup or a sync, a bar says so with
  **Back up now**, **In a week** and **Don't remind me** (Settings → Sync & backup turns it back on). It catches
  automatic backups that were turned off or keep failing.
- **Sync between your devices** (Settings → Sync & backup): press **Sync with Google Drive…**, sign
  in with your Google account, and do the same on your other devices. Your log, settings and saved lists (trips,
  plans, park lists, what's been uploaded where, confirmations) then stay the same everywhere. Each device keeps its
  own radio, port, audio and screen layout. QSOs logged on two devices while offline both arrive, edits and deletions
  carry over, and for anything changed on both, the later change wins. It syncs a little after each change, every 10
  minutes and when you come back to the app; **Sync now** does it at once. Give each device a name (Mac, Phone,
  Tablet) to see where changes came from.
  - **Passwords and API keys** stay on each device unless you tick **Also sync passwords and API keys**. Then they're
    locked with a passphrase you choose (type the same one on each device). It never leaves your devices, so nobody
    else can read them, not Google and not the DitDahDeck developer. Forget it and you just type the passwords again.
- **Settings file** (same page): **Export settings…** saves your settings and saved lists in one file, as a backup or
  to set up a device by hand; tick **Include passwords and API keys** to add them, locked with the passphrase.
  **Import settings…** puts them back (it asks whether to use the file's radio and screen settings too). Your log
  isn't in this file: it has its own backups.

**HamQTH, Wavelog and Ham365:** Settings → Accounts. **HamQTH logbook** uses the login or API key under Callsign
lookups (tick Use my HamQTH logbook). **Wavelog / Cloudlog**: its address, a read+write API key (Wavelog → your account
→ API keys), then **Load station locations** and pick one. **Ham365 / HRDLOG.net** (one logbook): your callsign and the
upload code HRDLOG emailed you. Each has **Upload each QSO**; uploaded QSOs show H, V or 3 in the logbook.

**Confirmations once a day:** LoTW and eQSL are checked by themselves once a day (only what's new), each with its own
switch (under Confirmations in Settings → Accounts). On a phone it waits for Wi-Fi unless **Also over mobile data** is on. A
failed check says so once and tries again the next day.

## 11. Statistics and the calendar

**Stats** (in the logbook header) has tabs for an overview, programs (activated, valid and hunted references),
states by band with worked ● and confirmed ★, countries, grids, and events.

![Statistics: overview](howto/10-stats.png)

![Statistics: programs](howto/11-stats-programs.png)

**Events** (Settings → Spots & alerts → Events): special-event lists such as 12 Days of Christmas, Bigfoot and 13 Colonies. Spots
from event stations are tagged, and Stats → Events shows which stations you've worked on which bands and modes.
Each event is one line with its dates, how many you've worked and an **On** box. Click it to edit the stations, bonus
stations, dates, goal and alert; **Remove** in that window deletes it. **+ Add event** starts one from the list.

**The calendar** (the calendar icon in the toolbar) shows contests and operating events coming up:

![The calendar](howto/12-calendar.png)

- **Month**, **Week**, **Day**, **Next 4 days** or **List** (the next 60 days, in order). ‹ and › (or the arrow keys)
  move back and forward; **Today** comes back. Click a day number in Month view to open that day.
- The calendar icon turns green with a dot while a contest or event is on (of the kinds picked below); point at
  it to see what's on. To stop one lighting it up, open it and tick **Ignore … for the calendar icon** (it covers
  every running of that contest or event). Ignored entries stay on the calendar with a 🔕.
- The chips pick what's shown: **Contests**, **Weekly sprints** (CWT, SST, NCCC Sprint, SKCC; off at first, since
  they're on most days), **Events** (Field Day, Winter Field Day, POTA weekends, 13 Colonies…) and **My events** (the
  ones under Settings → Spots & alerts → Events). **CW**, **Phone** and **Digital** narrow it to those modes.
  Times are your local time; tick **UTC times** to see them in UTC.
- Click an entry for its details: when it runs (your time and UTC), how long, the bands and modes, what you send
  (the exchange), who to work, power and operating-time limits, categories, scoring, whether you need to register,
  what to log, how and when to send in your log, the Cabrillo contest name, tips, and **Official rules and site**.
  If you made QSOs during it, it says how many.
- Special events with their own stations (13 Colonies, 12 Days of Christmas, Bigfoot, Route 66 On The Air, W7P Pluto from Lowell
  Observatory, and the Chasing Cornwallis Challenge stations K4C–K4Y) have **Add to my Events**:
  that adds the event with its station list and spot alerts on, so its stations are tagged and alert you when
  spotted, and your progress shows. **Add N calls to the alert list** puts the stations on your spot alert list instead
  (or as well). Events in a series (the Chasing Cornwallis Challenge stations K4C–K4Y)
  are added one at a time, each with only its own station and its own dates, so you're alerted on K4B only during the
  Moores Creek Bridge event. **Add all N upcoming** adds the rest the same way, and the details show which you've worked
  toward the certificate (5 of 7). **Register** opens the sign-up page for events that need one.
- The dates come from each contest's usual weekend and the summaries are written from the sponsors' rules. Rules
  and dates change, so check the official rules before you operate. The
  [WA7BNM Contest Calendar](https://www.contestcalendar.com/) lists many more contests.

![A contest's details in the calendar](howto/15-calendar-details.png)

**Event progress:** open an event in Settings → Spots & alerts → Events for a bar to its goal, the time left, and
your QSOs with its stations by band, mode and place. The Calendar's details for a contest show the same figures.

**Wrap-up:** the first time DitDahDeck opens after an event or contest you made QSOs in has ended, a window shows how
it went (QSOs, bands, modes, countries, states and references, the goal, the best hour, and last time's count), with
**Save a picture to share**, and the log it needs: **Cabrillo log…** for a contest, **ADIF file** for an event, with
where and by when to send it. Tick **I've sent the log** to stop the weekly reminder. Turn wrap-ups off for one event in
the window, or for all with **Show a wrap-up…** in Settings → Spots & alerts → Events. Calendar → the event → Wrap-up…
opens it again.

## 12. In the field

- **Colour-blind colours** (Settings → Display): Red-green or Blue-yellow swaps the good / bad / warning colours
  (connected, transmitting, worked, errors) and the program colours on the map for ones that stay apart.
- **Change theme after dark** (Settings → Display): from dusk to dawn at your grid square the app switches to the
  theme picked under **After dark use**: **Dusk** (dim and warm, the default), the red **Night** theme (it keeps your
  night vision, and turns the map, waterfalls and pictures red too), or any other theme. **Darken after dark** dims
  the whole screen as well (0–70 %).
- **Text sizes** (Settings → Display) go down to 8 px for the text, menus, spot list and log bar.
- **☀︎** (next to ⚙︎) switches to Sunlight (field) mode: text a quarter bigger and higher contrast, for sunlight. Click again
  for normal.
- **Battery:** with the FT-710 and the Icom radios, the radio's supply voltage shows next to the clock. Xiegu and QRP Labs
  don't document a way to read it on the G90 and QMX: DitDahDeck asks once when it connects (the G90 the Icom way, the
  QMX by looking through its menu for a voltage reading) and shows it if the radio answers. Set **Low battery below V** in
  Settings → Radio → Meters to have it turn red and warn you (it's judged on receive, since voltage dips while
  transmitting).
- <a id="maps-without-signal"></a>**Maps without signal:** the map comes from OpenFreeMap (OpenStreetMap data). Places you've looked
  at are kept on the device. To have a park's map before you go, press **Save map for offline** in its schedule, or
  **Save maps for offline** in a trip (it saves about 8 km around each stop, not the roads between). OpenFreeMap allows
  up to 3,000 tiles or 50 MB in one download, so a trip with many stops comes in parts, each with its own Download
  button. Saved maps are deleted a week after the activation or trip. Settings → Advanced → Offline (field) use lists them (with **Delete**),
  shows how much is kept, and **Clear all kept maps** removes everything. A custom tile server (Settings → Display → Map) is
  never downloaded ahead. On the Activate page, **Save map here** (under What I'm activating) saves the map around
  where you are, for when you've arrived and still have a bar of signal. Saved maps are outlined with a dashed line
  on the main map, so you can see what's covered.
- **Map style:** Settings → Display → Map → **Map style**: **Dark** (blue-grey land, dark blue water: the default),
  **Fiord** (slate blue), **Liberty** (full colour with terrain shading, forests and park boundaries), **Liberty,
  dimmed** (the same, darkened to sit with the app's dark screens), **Bright** (colour, flatter), or **Light** (pale
  grey, easiest in bright sun). Parks and protected areas have a dashed green edge in every style. A map saved for
  offline works in all of them.

  <img src="howto/24-save-offline.png" alt="Save map for offline" width="420" />
- **Parks and summits near you** and the **offline callsign database** are in Settings → Advanced. **Download US
  database (FCC)** fetches the FCC's weekly license file (about 170 MB; Wi-Fi is best on a phone) and builds it on
  the computer or phone in a few minutes; **Save database file** / **Import database file…** move a built one between
  devices.
- **Second backup copy** (computer app, Settings → Sync & backup → Log backups): pick a folder in iCloud Drive (or
  OneDrive, Google Drive, Dropbox) and every backup is written there too.
- **USB drops:** with **Reconnect by itself if the USB connection drops** on (Settings → Radio, on by default), the
  app opens the radio again when it comes back, and un-keys it. After three drops in 90 seconds it stops and asks
  you to check the cable.
- **Thunderstorm warning** (Settings → Station → Thunderstorm warning, on by default): while something is set in
  **What I'm activating** on the Activate page, DitDahDeck
  checks every 10 minutes for thunderstorms in the forecast for your grid (Open-Meteo: now, or within the next two
  hours) and, in the US, National Weather Service thunderstorm and tornado warnings, watches and lightning
  statements. A bar says what's coming and from whom; **OK** hides it until a new warning. It needs internet and
  it's a forecast, not a lightning detector, so keep watching the sky. Turn it off in Settings, or tick **Also when
  not activating** for a home station with an outdoor antenna.
- **Satellites** (**Sats** on the toolbar, shown when the radio has 2 m or 70 cm, for example a UV-K5 set up as
  "Other radio"): FM satellite passes over your grid in the next day (ISS, SO-50, AO-27, LilacSat-2). Click a pass
  for its sky track and five pairs of listen/send frequencies, Doppler-corrected and rounded to 5 kHz steps, to save
  as memories and step through. During the pass it shows the frequencies and where to point live. Orbits come from
  CelesTrak and are refreshed daily. Satellite frequencies change: check AMSAT's status page before a pass.

## 13. On a phone

<p>
<img src="howto/14-phone.png" alt="Spots on a phone" width="240" />
<img src="howto/31-phone-activate.png" alt="Activating on a phone" width="240" />
<img src="howto/26-phone-keypad.png" alt="The frequency number pad" width="240" />
</p>

On a phone the frequency is at the top and spots are cards. Settings → Display → **Phone** has the options below.

**Getting around**
- **Tabs along the bottom:** Spots, Activate, Digital, Log and **More** (Help, band conditions, Map, Band map,
  Calendar, Waterfall, sunlight mode and Settings). Turn the tabs off under Settings → Display → Phone.
- **Swipe a spot** right to tune to it, left to hide it. **Pull the spot list down** to refresh it.
- **Back** closes the window or menu that's open, then goes back a screen (Activate or Digital to the spots). From
  the main screen it puts DitDahDeck in the background rather than closing it.
- Turned sideways, a phone shows more of the screen (the tabs move back to the toolbar). The screen is too short for
  everything at once, so it scrolls: the spot list, the Digital screen or Activate each get a screen's height, with
  the radio bar above and the log bar below.
- An opened-up **foldable** or a small tablet shows the spots and the map side by side.
- A **tablet held upright** puts the map (and the logbook, when it's shown beside the map) across the top, with the
  spot list or the Digital screen underneath at full width.
- On touch screens the small buttons (edit, delete, log, hide, the frequency arrows) are finger-sized.
- **Connect** sits at the start of the frequency row; once connected it shrinks to a power button.

**Tuning on a touch screen**
- **Drag sideways** anywhere on the frequency to tune by the step (the highlighted digit). The phone gives a small
  tick for each step. Dragging a digit up or down still tunes by that digit.
- **Press and hold** (or double-tap) the frequency for a **number pad**: type 7.0305 or 7030.5 and tap **Tune**, or tap
  a band to go to it.
- **Volume keys** can tune the radio one step at a time, or be a hold-to-talk **PTT** (Settings → Radio → Phone and radio).
  A Bluetooth or wired headset button can turn PTT on and off. Both work only while connected, and the transmit
  timeout still applies.
- **Pocket lock:** More → **Pocket lock** ignores touches until you press and hold the lock. The radio, decoding and
  logging carry on underneath.

<p>
<img src="howto/27-phone-pocket-lock.png" alt="Pocket lock" width="240" />
<img src="howto/21-settings-phone.png" alt="Settings, Phone" width="240" />
</p>

**Activating from a phone**
- The Activate page has a bigger call box and **report buttons** (59, 57… 599, 579…) for the report you received.
- The **microphone** button next to the call box lets you say a call: "kilo seven sierra tango yankee" (or just the
  letters and numbers) adds K7STY to the list.
- Your phone **vibrates** when a QSO is logged and buzzes twice when the activation is valid.
- Opening Activate with nothing set looks up **parks and summits near you** and offers them. **Choose…** opens the
  list to add them.
- The activation strip shows the **phone's battery**. Below 30% (not charging), **battery saver** refreshes spots a
  third as often.

**With the screen off (Android app)**
- **Keep running:** while the radio's connected, you're activating, or FT8 is listening, DitDahDeck keeps going
  with the screen off or another app in front: the radio connection, spots, FT8 decoding and logging. A notification
  shows what you're activating, the count and the frequency, with **Log**, **Spot me** and **Stop** buttons.
- **The radio is never left keyed:** a phone call coming in always stops transmitting (FT8 and the other digital
  modes, CW, the voice keyer and PTT). By default the screen turning off or the app going to the background stops it
  too; you can turn that part off.
- **Let it run in the background:** so the phone doesn't put DitDahDeck to sleep in the middle of an activation, turn
  off battery optimization for it. Settings → Display → Phone shows whether it's off; **Open battery settings…** opens
  Android's list, where you pick DitDahDeck and choose "Don't optimize" (on some phones "Unrestricted"). The first
  time it keeps running, DitDahDeck reminds you once.
- **Notifications:** watch-list and special-event stations spotted, a contest or event starting, and your activation
  becoming valid. Android asks once for permission.

**Android extras**
- **Saving files** (ADIF, Cabrillo, POTA logs, backups) opens Android's share sheet: save to Files or Drive, or email
  them.
- **Opening logs:** tap an ADIF file in Files, Drive or an email and choose DitDahDeck to import it.
- **Shortcuts:** long-press the app icon for Activate, Spot me and Log.
- **Quick Settings tiles:** pull down from the top of the screen, tap the pencil, and drag **Spot me** and **Activate**
  into your tiles.
- **Plugging in the radio** connects to it (Android asks the first time which app should open for it; tick
  "Always"). Turn this off with **Connect when the radio's USB cable is plugged in**.
- **Log backups:** once a day, and when you press QRT, DitDahDeck keeps ADIF copies of the log on the phone, and
  Android's Google backup copies them to your Google account. On a new or reset phone, DitDahDeck offers to put the
  log back. Settings → Sync & backup → Log backups shows the last backup and has **Save a copy to Drive…**.
- **New versions:** DitDahDeck says when a newer version is out, with a button to get it (turn this off in
  Settings → Display → Phone). On Android, a copy installed from Google Play gets **Update in Play Store**, which
  opens DitDahDeck in the Play Store; a copy installed from the website's .apk gets the download page. After an update, **What's new** lists the changes since the version you had, in the
  app (it works offline), with the full changelog a tap away.
- **Wallpaper colors:** on Android 12 and newer, **Use the phone's wallpaper colors** gives DitDahDeck the accent
  color of your wallpaper.
- **Widget:** add DitDahDeck to the home screen to see what you're activating and the QSO count, or the next contest.
- **Bluetooth:** with a Bluetooth serial (SPP) adapter on the radio's CAT port, pair it in Android's Bluetooth settings,
  then tick **Connect to the radio over Bluetooth** in Settings → Radio → Phone and radio and **Choose the adapter**. Bluetooth
  keyboards work for typing CW.
- **USB audio:** if Android gives the radio's USB sound card a new ID, DitDahDeck finds it again by name.

**Getting around the Digital screen:** a bar at the top jumps to the Waterfall, Controls, Band activity, My activity,
and the log or map when they're shown, with **Halt** always there and **↑ Top** once you've scrolled down. Tapping the
Digital tab again also goes back to the top.

**Transmit watchdog:** if the app stops answering while transmitting, its own native side un-keys the radio after
10 seconds (the radio's receive command over USB, and the PTT line dropped), then the app reconnects and says so.

## 14. On a Mac, Windows or Linux

The computer apps work the same way. On Windows and Linux, the shortcuts below use **Ctrl** where the Mac uses ⌘,
the menus are in the window, the menu bar mini view (Settings → Display → Desktop app) sits in the system tray,
and the activation count flashes on the taskbar instead of the Dock.

**Menus and keyboard.** Everything you use often is in the menu bar, with a shortcut. Help → **Keyboard Shortcuts**
(⌘/) lists them all:

| | |
|---|---|
| ⌘L / ⌘↩ | Go to the call box / log the QSO |
| ⌘⇧S | Spot me |
| ⌘K | Connect or disconnect the radio |
| ⌘. | **Stop transmitting** (PTT off, FT8, CW and voice stopped) |
| ⌘G | Type a frequency |
| ⌘] / ⌘[ | Band up / down |
| ⌘↓ / ⌘↑ | Next / previous spot (tunes to it). In a text box they stay in the text (to its end / start), and ⌘] / ⌘[ do nothing there, so typing never retunes the radio |
| ⌘F | Find a call or reference |
| ⌘1 … ⌘7 | Spots, Map, Logbook, Calendar, Waterfall, Activate, Digital |
| ⌘8 / ⌘9 | SSB / CW (as clicking them at the top) |
| ⌘I / ⌘E / ⌘⇧E | Import ADIF / export ADIF / export Cabrillo |
| ⌘⇧A | Activation log files |
| ⌘Z | Undo the last change to the log (in a text box it undoes your typing) |
| ⌘, | Settings |

The same shortcuts work with Ctrl in a browser. F1–F8 still send the CW macros (not while a window is open). The
**Keyboard shortcuts** button in any ? help page shows the same list on every device, plus the keys that work without
⌘/Ctrl (tuning with the arrows, / for the call box, Enter and Esc in the log bar, the waterfall gestures, CW practice).
**Change** beside a shortcut takes the next keys you press (with ⌘/Ctrl) for it: call box, log, Spot me, connect,
stop transmitting, type a frequency, band up/down, next/previous spot and find. Keys already in use, and ones the
system needs (copy, paste, quit…), are refused; **Put them all back** undoes the changes. The menu bar follows.

**Opening logs.** Drag an `.adi` file onto the window, or double-click it (in Finder or File Explorer), and it's
imported, whether DitDahDeck is open or not. On a Mac you can also drop it on the DitDahDeck icon in the Dock. On
Linux, file managers don't know `.adi` files as logs, so use **Open With → DitDahDeck** (Other Application, if it isn't
listed) or drag the file onto the window.

**While you operate**
- The window title shows the frequency, mode and activation, and the Dock icon (Mac) or taskbar icon (some Linux
  desktops) shows the activation's QSO count.
- **Menu bar / system tray:** Settings → Display → Desktop app → **Show the frequency and activation count in the menu
  bar**. On a Mac it's in the menu bar; on Windows and Linux it's an icon in the system tray (point at it for the
  frequency). Click it for Spot me, Log a QSO, Connect and Stop transmitting without bringing the window forward.
- Spot alerts show as the computer's own notifications (with **Tune** and **Show** buttons on a Mac), and the Dock
  icon bounces once or the taskbar button flashes.
- While the radio is connected or a decoder is listening, the computer won't put DitDahDeck to sleep in the
  background (App Nap on a Mac), so FT8 timing and the radio stay right with the window hidden. The display can still
  sleep.
- **Quitting, closing the window or the computer going to sleep** stops any transmission first.
- DitDahDeck remembers the window's size and place (and full screen). A second copy can't be opened by mistake:
  opening it again brings the first window forward.
- Theme → **Match the computer** follows its light or dark appearance, and its **Reduce motion** setting is honoured.

**Checking this computer.** The first time after setup (and any time from Settings → Display → Desktop app →
**Check this computer…**), DitDahDeck checks that the radio's USB serial port shows up, that it may use the
microphone (the radio's audio), and whether TQSL is installed for LoTW, with what to do about anything missing. On
Linux it also says if you need to join the `dialout` group to open the port; on Windows, ports are listed when you
press Connect.

**LoTW.** TQSL signs your log with your callsign certificate; DitDahDeck never handles a certificate password. If
your certificate has one, press **Sign in TQSL…** (Settings → Accounts → LoTW): TQSL opens and asks for it in its own
window. Automatic uploads every 30 minutes need a certificate without a password.

**If DitDahDeck stops unexpectedly** it reopens its window, and next time offers to save a diagnostics report. Crash
files stay on your computer (Help → **Show Crash Reports**) and nothing is sent anywhere.

**Your data** is in `~/Library/Application Support/DitDahDeck` on a Mac, `%APPDATA%\DitDahDeck` on Windows and
`~/.config/DitDahDeck` on Linux. (Mac versions before 0.51 used a `RigDeck` folder: it's copied across the first time
and left as it was, so you can delete it once everything looks right.)

**Clock check:** FT8, FT4, JS8 and WSPR need the clock within about a second. The app compares this computer's clock
with DitDahDeck's website at start-up, every few hours and before those modes transmit, and shows how to fix it when
it's off. Settings → Advanced → Diagnostics → **Check the clock** checks now.

### Usage statistics

When the app first opens it asks whether it may send an anonymous report once a day: app version, which computer or
phone system, radio model, which features and modes you used, which services are set up (yes or no) and roughly how many QSOs.
Never your callsign, grid, frequencies, passwords or log. Change it, or see the exact report, in Settings →
Advanced → Usage statistics. The totals from everyone who said yes are at
[ditdahdeck.com/stats](https://www.ditdahdeck.com/stats.html), with the download counts.

## 15. Troubleshooting

- **"Save-file check" message at start-up:** DitDahDeck checks what it has stored each time it opens. Small problems
  (a QSO missing its id) are repaired. Anything it can't read, settings or QSO records, is kept aside rather than
  overwritten, and listed in the diagnostics report (Settings → Advanced → Diagnostics) so it can be recovered.
  Since 0.37 the whole log is kept, however long (before, only the newest 5000 QSOs were stored).

- **The Mac says DitDahDeck "is damaged" or can't be opened:** System Settings → Privacy & Security →
  **Open Anyway**.
- **Windows says "Windows protected your PC":** press **More info → Run anyway**.
- **Linux: Connect can't open the radio's port:** `sudo usermod -aG dialout $USER`, then log out and back in.
  **The AppImage doesn't open:** start it with `--no-sandbox`, or install the .deb.
- **CW: the PTT clicks but nobody hears you (FT-710):** set the radio's **PC KEYING** to the line you chose in
  Settings → Radio → CW sending. Use **Test key** to check.
- **FT8: few or no decodes:** check DT and press **Time sync** if it's off by more than about half a second. Check the
  audio input in Settings → Radio.
- **"No audio from the radio":** the audio input in Settings → Radio is wrong, or the radio's USB audio isn't
  connected.
- **Android: the radio keeps disconnecting while decoding (FT8 or CW):** the phone may not be supplying enough
  power to the radio's USB chips once audio starts. Try a powered USB hub or an OTG cable that takes charger
  power. If the radio's USB gets stuck, turn the radio off, unplug the cable, and plug back in. The CAT traffic
  log (Settings → Advanced) records USB disconnects and the reason.
- **Android, FT-710 (and some other radios with a built-in USB sound card): the radio keys up but puts out no
  power.** Receive works, but on some Android phones and tablets the audio sent to the radio's own USB sound card
  never reaches it (other Android FT8 apps behave the same; a computer works). Settings → Advanced → **Radio's USB
  sound card** → **Check** shows the sound chip's own volume and mute, and **Set to full** unmutes it and turns it
  up, which helps if it was muted. If it still makes no power, connect a USB sound interface such as a Digirig to
  the radio's rear DATA jack, keep CAT on the radio's USB cable, and pick the interface's audio for FT8.
- **Spots don't show:** check the filters (Programs, Spot Filters, band, age). The status next to the refresh
  button shows if a source is down.
- **Uploads fail:** the logbook's badges show what went; the CAT traffic log shows the error from the service.
- **Reporting a bug:** Settings → Advanced → **Save diagnostics report…** saves one text file with the app
  version, your radio and audio devices, recent errors, the CAT log and your settings (passwords, API keys and
  email addresses are taken out). Attach it to the bug report, or use **Copy diagnostics** and paste the same report
  into the issue or an email. For a radio that hasn't been confirmed yet, the notice that says so also offers
  **Check controls**, which goes through Rig ▾ with you and fills in the radio report.
- **Offer to report errors** (Settings → Advanced → Diagnostics, off unless you turn it on): when DitDahDeck hits an
  error, a bar offers **Report it**, which opens a new GitHub issue with the error filled in (no settings, keys or
  log) for you to read and submit, and **Copy details** for the full diagnostics report. Nothing is sent by itself.

Questions and bug reports are welcome on the project's
[GitHub issues page](https://github.com/ivanemoore/ditdahdeck/issues), or by email to ivan@k7sty.com.
