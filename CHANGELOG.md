# Changelog

The full history is in the git log; this lists what changed for users from 0.50 on.

## Unreleased
- **Settings, reviewed on the Mac:** nothing scrolls sideways any more (Spots & alerts and Display did, with the alert-sound and Theme boxes cut off); Radio's sections follow setting a radio up (connection, audio, automation, meters, then CW, voice keyer and rotator) and Logging's go logbooks, contest, recordings, uploads, worked references, then other apps; every program's worked-references import is together on Logging (the other programs' was under Alerts); "Show every digital mode" is on the Digital page (it was under CW keyer); "Use recommended powers" sits with the power boxes it fills; the GPS clock button only shows on phones; the spotting-service key boxes are wide enough for their hints; tidier Display and Diagnostics rows; "this device's location", not "the phone's".
- **Quansheng UV-K5 with KD8CEC's CEC firmware: FT8** (Settings → Radio). The radio makes the FT8 signal itself from the 79 tones, which DitDahDeck sends over its serial line at the start of each slot. An AIOC cable gives that serial line and a USB sound card for receive. DitDahDeck sets the radio's frequency (144.174 / 432.065 MHz) and checks that it's in its FT8 screen. No UV-K5 DigiManager or special WSJT-X needed. FT8 only; power is set on the radio. The FT8 Digital band menu has 2 m and 70 cm for radios that have them.
- UV-K5 (CEC), from the first test: opening the radio's FT8 screen after connecting now gets DitDahDeck's frequency sent again (the screen starts on the radio's own VFO frequency). Nothing is transmitted until the radio has said it's in its FT8 screen: DitDahDeck used to send the tones to a radio that wasn't listening. A transmission up to 1.8 s late (after a band change) still goes out, since it still ends inside the slot.
- **UV-K5 (CEC): WSPR, a guide on screen, and 10 m / 6 m behind a filter setting.**
  - **WSPR:** the beacon's 162 symbols go to the radio, which sends the 110.6 s transmission itself. It works on 2 m (144.489 MHz), and on 10 m and 6 m with the filter setting.
  - **Guide:** until the radio is in its FT8 screen, a bar under the rig bar says what to do on it: Menu → DIG.M → ON, turn it off and on, then long-press MENU.
  - **10 m and 6 m** are off until "Allow 10 m and 6 m" is turned on in Settings → Radio. The radio's filters are for 2 m and 70 cm, so without an external filter its harmonics there can be louder than the signal.
- **UV-K5 (CEC) WSPR: two ways, picked next to Start beacon.** *T.WSPR: press 1* (the default) stores your beacon in the radio's WSPR slot 1; you open Menu → T.WSPR on the radio and press 1 when DitDahDeck's countdown reaches the next even minute. *From the FT8 screen* sends it at the start of each cycle and the radio transmits at once (confirmed keying in K7STY's tests). But the firmware source shows its screen redraw overwriting most of the message first, so whether that one decodes is still to be tested. (The filler-byte change in an earlier build made the radio ignore the message entirely; it's gone.)
- **UV-K5 band changes:** the radio transmits through the filter and power amplifier of the band its VFO was on when its FT8 screen was opened, not the band DitDahDeck sets (K7STY on 70 cm with the screen opened on 2 m). After a band change DitDahDeck now says to set the VFO to the new band and reopen the screen, and sends nothing until then.
- UV-K5 T.WSPR countdown: the last second of each minute showed 0:00 instead of 1:00; Start beacon can't store twice from a double click. The HOWTO says how power works on the UV-K5 (the radio's Low / Mid / High, set before opening the FT8 screen).
- **WSPRnet reports from the desktop app** never reached wsprnet.org: they went to an http address, and the desktop app only makes https requests ("Only https URLs are allowed" in diagnostics every two minutes). They now use https.
- **Contest logging, N1MM-style.** Contest mode knows each contest on the calendar:
  - **Exchange:** a box for each part of what they send (serial; name and state; class and section…), checked as you type (red when it doesn't fit; logging asks first). **Space** from the call box puts in 599/59 and moves on; Space moves between the boxes.
  - **Dupes and multipliers:** dupes by the contest's own rule (per band, per band and mode, per mode, or once). Multipliers (WPX prefixes, states and provinces, countries, zones, grids, sections…) with **NEW** when a call would add one.
  - **Score and rate:** the claimed score and the rate over the last 10 and 60 minutes.
  - **Run or S&P:** in search and pounce, F1 and Enter send your call first, then the exchange.
  - **Worked on other bands:** the bands the call was already worked on in this contest.
  - **The PRO contests' 5-minute band rule** is watched, with a warning before logging on another band too soon. Operating time is shown for contests with hour limits.
  - **Spots:** dupes are faded and new multipliers marked, in the spot list and on the band map.
  - **Call history** files (N1MM's format) fill in what a station sent last time. Without one, an earlier QSO in the same contest does.
  - **Easier to find:** a 🏆 button in the log bar turns contest mode on in any mode. Each panel lists only its own mode's contests: the CW panel listed FT4 Field Day and PRO SSB.
  - **Zones:** QSOs keep the CQ and ITU zones they were sent (ADIF CQZ, ITUZ).
- **FT8/FT4 contests:** contest mode on the Digital screen (🏆 in its controls) works the contest's way. PRO DIGI (FT4) and the RTTY Roundup send RST + serial or state, the RTTY Roundup message as in WSJT-X and MSHV. FT4 Field Day, WW Digi, ARRL Digital and the VHF contests log the grids as the exchange. Each QSO is logged with the contest and both exchanges, and the serial counts up. The RTTY Roundup's contest call is CQ RU.
- **N1MM-style UDP messages** (Settings → Logging, off by default): each QSO as N1MM Logger+'s contactinfo and the radio as RadioInfo, for programs made for N1MM.
- **Activation files:** **Upload page ↗** opens each program's upload site (POTA, SOTA, LLOTA, HOTA, WWBOTA, GMA, Towers). WWFF gets an **Email…** step: it saves the file and opens an email to your country's log manager.
- The logbook's header stays on one row in a narrow pane: the summary wraps in its own space, and the ⋯ menu no longer goes onto a row of its own.
- **Program information for PGA (Polish Gmina Award), DXpedition, QRP, Satellite and Contest.** Clicking their tags said "No details for this program yet". DXpedition covers pile-ups, split, Fox/Hound and where logs go.
- **The contest bar on the Digital screen** shows only what applies to FT8/FT4: the contest, the serial (RTTY Roundup message), what will be sent ("CQ PDC K7STY DM43 · sends 5x9 005"), and the score. It showed a second CQ box, a Send box, and "Call: CQ TEST · Say: 59 DM43" as on SSB. While an FT8/FT4 contest is on, the CQ Program box shows the contest's CQ, greyed out: a plain CQ for FT4 Field Day, not your POTA word.
- A contest picked for another mode isn't in the list any more, under any name: the list shows "Pick a CW contest…" (or SSB, digital) and the bar says which contest is for another mode.
- **One CQ box on the Digital screen:** with an FT8/FT4 contest on, the CQ Program box holds the contest's word (PDC, RU, or TEST for contests without their own call) and stays editable. What you type there changes the contest's CQ, and your own word (POTA…) comes back when contest mode is off.
- Activation files on a small phone: the upload and email buttons wrap under their row instead of pushing it sideways.
- Contest QSOs logged in the contest's first minute were counted as before it started: the log bar logs whole minutes. They weren't dupe-checked or counted.
- **Contest calls:** contest mode has a **CQ** box for the contest's own call (CQ PDC, CQ PCC, CQ PRO CONTEST instead of CQ TEST), filled in when you pick a contest from the calendar; the CQ and TU keys (CW and the keyboard digital modes) send it, the SSB line shows it, and FT8/FT4 CQs carry it in an FT8/FT4 contest (CQ PDC, CQ RU).
- **PRO DIGI, PRO SSB and PRO CW contests** (PRO Radio Contest Club) in the calendar: PDC on the third full weekend of January (PSK63, FT4, RTTY), PSC on the first of November, PCC on the first of December, each 24 hours from 12:00 UTC, with their contest calls, exchange (RST + serial), scoring and where to send the log. The PDC Cabrillo uses its own mode codes (PK, FT4, RY).
- **Band conditions and Calendar on the Digital screen:** its top bar has the band conditions pill (solar flux, K-index and how the radio's band is doing) and the Calendar, as the spots screen does.
- **FT4 Field Day in the contest calendar:** four 24-hour FT4 weekends a year (first weekend of January, July and October, last of April, from Saturday 12:00 UTC), with its exchange (dB report + grid), categories, distance scoring and frequencies. The Cabrillo export for it keeps the dB reports (-10, +03) instead of 599.
- Cabrillo for grid contests (ARRL Digital, WW Digi, the VHF contests, FT4 Field Day) writes the grid logged for the QSO as what they sent when the exchange box is empty; before, those QSOs had nothing there and were listed as missing their exchange.
- **View → SSB (⌘8) and CW (⌘9)** in the Mac menu bar, next to Digital (⌘7).
- **FT8: a late RR73 still logs the QSO after you've moved on.** Clicking another station used to drop the QSO in progress; now one with reports exchanged is set aside (as when DitDahDeck gives up on it), so its late RR73, RRR or 73 logs it, and clicking that station's later message picks it up where it was instead of starting over. (W3ALT's RR73 came after a click on another caller, got a 73 and was never logged.)
- **Tune at the lowest power is safer.** The power goes back only once the radio has stopped transmitting for 2 seconds and answers again. If the tune fails to start or the radio stops answering, the power stays low and you're told. (A tune put 100 W back after one second while the radio's USB had dropped.)
- **A sound card that keeps being cut off is named, with the fix.** If the system ends the radio's audio three times in a minute, the No audio bar says so, and when the computer's default input is something else (on a Mac, the built-in microphone) it says to choose the radio's card in System Settings → Sound → Input. After four times DitDahDeck stops reopening it until you press Reopen audio. (It used to reopen it every 3 seconds without saying why, and FT8 showed no waterfall.)
- **World Radio League uploads keep each of the other station's references with its own program.** A POTA + PARC hunter's PARC reference was sent as a POTA one and refused, and those QSOs were retried every 10 minutes. A reference WRL doesn't know is now left off (the upload says which) instead of refusing the whole QSO.
- **Re-spot with changes:** a ▾ beside Re-spot opens the spot window filled in with what Re-spot would send, to change the frequency, band, mode or comment first. The spot window has a **Band** box: picking one fills in where you last worked that band in that mode (else where the mode usually is); it follows a frequency you type. More modes to choose from (PSK31, JS8, Olivia, and whatever the radio is in).
- The logbook pane stays inside the window: with the filters open (and a logbook with a long name), it grew wider than its space and its ⋯ menu, Filters and the log's right side went off the edge. Beside the map on a narrow screen (a phone on its side), the map now gives the logbook more room. The Logbook box uses the whole row, so long logbook names show more.
- Fixes from a review: the rotator menu no longer stretches across the window under the map's zoom buttons; the rotator and QSO recording settings stay on their device (they don't sync); rotctld not running at start-up is a line in the log, not an error; unplugging a GS-232 interface is noticed; a new recording length takes effect; Save on a recording works in the Android app (share sheet); Edit QSO says when My grid isn't a grid; the thunderstorm warning goes when you stop activating and has its own place in Settings → Station; the new checkboxes line up like the rest; an Undo step only when Fill in found something.
- The CAT log (and so the diagnostics report) always shows keying and un-keying: TX0, TX1 and RX were taken for polls and hidden when sent again within a minute, so a report could show a TX1 with no TX0 after it.
- **Rotator control** (Settings → Radio → Rotator): Hamlib's rotctld over the network, or a Yaesu GS-232-style controller on a serial port. A heading button on the toolbar shows where the beam points; its menu turns to a bearing, to the call in the log bar (short or long path) or stops it. The callsign card has **Point beam** and **Long path**, and with **Follow** on, clicking a spot turns the beam to it.
- **Thunderstorm warning while activating** (Settings → Station → Thunderstorm warning, on by default): every 10 minutes while you're activating, thunderstorms in the forecast for your grid (Open-Meteo, now or within two hours) and, in the US, the National Weather Service's thunderstorm and tornado alerts show in a bar. It's a forecast, not a lightning detector; optionally it checks when you're not activating too.
- **QSO recordings** (Settings → Logging, off by default): the radio's receive audio runs through a buffer while you're on SSB or CW, and logging an SSB, CW, AM or FM QSO keeps the last 30 s, 1 or 2 minutes with it. A ▶ on the QSO in the logbook plays it or saves the WAV file. Kept on this device only, up to a size you choose (the oldest go first).
- **Licences for Denmark and Finland:** Denmark's categories D (6 m and up, 50 W), B (100 W) and A (1000 W); Finland's basic (120 W below 30 MHz) and general (1500 W) classes.
- **Licences for Belgium, Austria, Switzerland and Sweden:** Belgium's ON3, ON2 and class A; Austria's class 3 (2 m and 70 cm) and class 1; Switzerland's HB3 and HB9; Sweden's entry certificate (25 W on 40, 20, 15, 10, 6 and 2 m) and full certificate (200 W, 70 cm at 432–438 MHz).
- **Licences for the Netherlands and Poland:** N and F registrations (N: 40, 20 and 10 m at 100 W, 2 m and 70 cm at 25 W), and Poland's category 3 (class C: 100 W, no 60 or 6 m) and category 1 (class A: 500 W, 1500 W with the additional permit; UKE regulation of 2026).
- **Fill in QSOs logged offline:** once back online, DitDahDeck looks up the calls of QSOs logged without internet (the last two weeks) and fills in the empty name, QTH, state and grid, keeping what you typed. For others: **⋯ → Fill in missing details** (selected, or every QSO shown), or **Look up again** in Edit QSO. Settings → Accounts → Callsign lookup turns the automatic part off.
- **Change my grid afterwards:** select QSOs and **⋯ → Change my grid…**, or **My grid** in Edit QSO. Change your grid in Settings and DitDahDeck offers it to the QSOs of the last 12 hours logged under the old one. Distances are worked out again.
- **Licences for Brazil, France, Italy and Spain:** Brazil's Classe C, B and A (Anatel Ato 926/2024: C stops at 7.047 MHz on 40 m and 21.15 MHz on 15 m, with no 60, 30, 20 or 17 m), France (ARCEP: 500 W, 160 m at 1.81–1.85 MHz; the old class 3 is 2 m only), Italy (classe A, 160 m at 1.83–1.85 MHz) and Spain.
- No more "The radio is still transmitting after un-keying" while the radio's tuner transmits: the second TX off only follows DitDahDeck's own transmissions, and not while tuning (it could also have cut off a microphone or foot-switch transmission).
- Ham365 (HRDLOG) answering that it added nothing, with no error, counts as "already there" instead of an upload error.
- Chromium's "ResizeObserver loop" notice is no longer kept in the error list.
- **Licences for Germany, South Africa and India** (Settings → Station → Licence): Germany's Klasse N, E and A (AFuV Anlage 1: N on 10 m, 2 m and 70 cm; E adds 160, 80 and 15 m and from 23 cm up; A all bands, 750 W), South Africa's Class B (ZU) and Class A (ICASA Annexure I), and India's Restricted and General grades (WPC; Restricted is phone only on HF, with no Morse). The bands, edges and power are checked before you transmit, and spots outside them are faded.

## 1.1.0
Since 1.0.0:
- Fixes from a review: ARLHS lights are looked up as Spothole writes them (USA 640), so their names show; a beach name is accepted for BOTA without a "not found"; the map draws everything waiting (Heard me, worked grids) when it first loads; F1–F5 no longer play a voice message on SSB (the voice keyer is off for now) and the contest hints no longer mention it; the Trips rows line up.
- **Lighthouses, castles, beaches and pueblos:** WLOTA, ARLHS, WCA (World Castles Award), BOTA (Beaches On The Air) and PPOTA (Pueblos y Parajes) as programs: spots, Nearby (where Spothole has places), NEW LIGHTHOUSE / CASTLE / PUEBLO, activating, their log files and the program information window. Lighthouse numbers match however they were written (USA-640 = USA 640, 1087 = LH-1087).
- **Trips** search every program Spothole can place (lighthouses, castles, towers, pueblos, IOTA and more), picked from a Programs list with Select all and Deselect all. HEMA is no longer offered there: Spothole has no HEMA locations, so it never found any.
- **Trips: travel days as rows.** Going and Coming back each have a row per day of driving; **+ Add stop** ends the day there and starts the next row from it, with its own leaving date and time.
- **Licences for Australia and Japan** (Settings → Station → Licence): Australia's Foundation, Standard and Advanced (the ACMA class licence's bands and power) and Japan's 1st to 4th class.
- **Faster start-up, part 2:** the map library loads the first time a map is shown, and JS8 and the keyboard modes (PSK, RTTY, Olivia, MFSK, THOR, Hell) the first time they're used: the start-up code is another 13% smaller.
- Deleting a frequency memory asks first.
- The MSK144 transmit marker sits at 1500 Hz, where MSK144 always transmits (and Q65's where it really goes).
- **USI islands on Nearby:** islands within about 10 km, closest first, qualified or not, from USI's island map (kept on the device; the apps only).
- **Towers On The Air (TOTA):** spots (Spothole and cluster comments), Nearby towers, NEW TOWER, activating, the log file for wwtota.com (MY_SIG TOTA), FT8 CQ TOTA and the program information window. TOTA in ADIF is Towers with a tower reference, Tiles with a grid square.
- **Nearby** lists references closest first.
- "Offer a logbook when I start an activation" moved to Settings → Logging → Logbooks.
- **USI (US Islands Awards Program):** spots (from Spothole and DX cluster comments), NEW ISLAND, logging, activating and spotting, FT8 CQ USI, the program information window and the USI calendar link. ME015S, ME-015 and ME015 count as the same island.
- **SWR sweep with a NanoVNA** (Rig ▾ → Antenna): the H4 or F V2, stock firmware or DipStick, over USB on the computer or phone: SWR across a band, best match, the 2:1 range, too long or too short, saved and compared by antenna, CSV export.
- **Faster start-up:** the Q65 codec, MSK144 and the SSTV decoder now load the first time they're used (the start-up code is about 10% smaller).
- **Weather in Schedules:** the forecast for the activation's place and hours, with warnings for thunderstorms, strong gusts, rain, heat and cold (Open-Meteo).
- **Contest mode in every mode:** SSB (the bar above the log bar shows what to say) and RTTY and the other keyboard modes (contest macros), as well as CW; dupes per band and mode. Settings → Logging → Contest mode turns it on too.
- **Backup reminder:** two weeks without a backup or a sync (and the log changed): a bar with Back up now.
- **Keyboard shortcuts** from any ? help page: the whole list, keys without ⌘/Ctrl too, and change the ones you use most (the menu bar follows).
- **Offer to report errors** (off unless you turn it on): when something goes wrong, Report it opens a GitHub issue with the error filled in, for you to submit.
- **Scheduled activation reminders:** 10 minutes before a schedule starts, a reminder with **Start it now** (nothing starts or spots by itself).
- Fixes from a review: F1–F8 no longer send CW while a window is open (CW practice included); QSOs in a logbook deleted on another device show in the main logbook instead of nowhere; importing an ADIF file asks before putting it into the logbook you're logging into; a to-chase reference comes off the list only for a QSO after you added it; Q65's wide spacings (15C, 30D…) move down so the whole signal fits under 3 kHz; SSTV gives its memory back after each picture.
- **SSTV receive** on the Digital screen: Robot 36/72, Martin 1/2, Scottie 1/2 and PD 90/120, the mode read from each picture's header; lines lined up on their sync pulses so pictures come out straight; Save picture; a gallery of the last 30.
- **MFSK16, MFSK32 and THOR8–22 built in** (the NBEMS modes): pick MFSK / THOR in the Digital screen's mode menu and the speed beside the waterfall. They used to need fldigi; now they work on the phone too. Ported from fldigi.
- **Q65 (6 m ionoscatter, EME, rain scatter)** on the Digital screen: pick Q65 and its period and spacing (30A, 60A…). Every signal in the band is decoded at the end of each period, with a-priori decoding for messages to you, and the same answering and logging as FT8. WSJT-X's own Q65 codec runs inside DitDahDeck (compiled to WebAssembly); it decoded the same signals, at the same SNRs, as WSJT-X on 50 test recordings. Frequencies: 50.275, 144.180, 222.065, 432.065. Not yet: averaging over several periods.
- **MSK144 (meteor scatter, 6 m and 2 m)** on the Digital screen: pick it in the mode menu (WSJT). Pings are decoded anywhere in the 15-second period, with the same answering and logging as FT8; your transmission fills the period at 1500 Hz, as WSJT-X does. Frequencies from WSJT-X's list: 50.260 and 144.150 (50.380 and 144.360 in Region 1), 432.360. A TypeScript port of WSJT-X's MSK144 decoder, checked against WSJT-X's own decodes. Not yet: MSK40 short messages and 30-second periods.
- **Frequency memories.** ★ beside the frequency: save the one you're on with a name, click one to tune there (with its mode). Grouped by band, synced with the settings.
- **The radio's own time-out timer.** After connecting an FT-710, DitDahDeck offers to turn on its TX TIME OUT TIMER if it's off, so the radio stops transmitting by itself even if the computer or cable fails (Settings → Radio → Radio's time-out timer…).
- **Activation timer and reminders.** Time on site, QSOs toward the goal for the programs you're activating (no longer always 10), a Re-spot nudge that says why (quiet, your spot stale or gone, the rate dropped), and a ⏰ leave-by reminder.
- **To-chase list.** ☆ beside a NEW reference in the spot list: an alert whenever it's spotted until it's in your log.
- **What's new** lists the first few changes in the update notice itself, and Help → **What's new** shows them again.
- **Logbook tidier:** the bar says **Logbook**; **Logbooks…** moved to the ⋯ menu and picks a logbook from a list to rename, change its date or programs and references, log into or delete; which logbook the list shows is now the first of the Filters (it replaces All logs / DitDahDeck log / Imported).
- **The Activate page's Antenna here box is gone:** the antenna saved with each QSO is the one in Settings → Radio (use a radio profile for a portable setup).
- **Fixed: guided tours skipped steps or stopped** (Next closed the Activating tour, Digital showed nothing, Getting around jumped from 4 to 7). Every step now shows, pointing at its button (the Activating tour starts at the pile-up list); Spot me points at the Activate page's own spot button, and QRT, before you're activating, says it will be in the activation bar.
- **Fixed: clicking the frequency to type one.** A click on the dots or the gaps between digits did nothing; now a click anywhere on it opens the box, and it keeps the focus. With no radio connected it says to connect (it used to do nothing).
- **CW contest / run mode.** Tick **Contest** in the CW strip and pick the contest: your exchange with a serial number that counts up, contest keys on F1–F8 (CQ, EXCH, TU, MY, HIS, B4, AGN, NR?), Enter sends, a **DUPE** warning for a call already worked on the band and mode, and both exchanges and the contest logged with each QSO (STX, SRX, CONTEST_ID).
- **JS8 messages.** Messages sent to you are kept (Messages in the JS8 bar), with Reply. A relay asked of you gets a **Relay to …** button. **Keep for them** holds a message for a station until it's heard, then you send it. **Heartbeat every** 10–60 minutes in Settings → Digital → JS8 (off by default; only when idle).
- **Guided tours** from the ? help: Getting around, CW, Digital (FT8) and Activating. They point at the real buttons, can be skipped, and resume where you stopped.
- **Trips with nights on the way.** **+ Night on the way** in a trip adds an overnight stop: the route goes through it, the next day's times start at your set-off time, and it shows as 🛏 on the map and in the plan.
- **Licences for Canada, the UK and New Zealand**, and the US Pacific 40 m phone allowance (7.075–7.100 MHz for General and Extra west of 130° W or south of 20° N). UK licences check your power too. Spots that work split (QSX, "up 5") aren't faded when only their listening frequency is in your privileges.
- **An activation logbook can have several programs and references** (an n-fer, or POTA and WWFF at one place): **+ Another program or reference** in New logbook, and the offer when you start an activation takes them all. Its name lists them (2026-12-31-POTA-US-1234-WWFF-KFF-0001).
- **Fixed: tick boxes in the logbook windows sit before their words** (Log into it now, Offer a logbook when I start an activation) instead of floating on a line of their own.
- **Fixed: HamQTH, Wavelog / Cloudlog, Ham365 and the daily Confirmations switches are in Settings → Accounts** with the other logbooks (they had shown up in the Activation log files window). They're listed in Account status too.
- **SSB / CW / Digital is a three-way switch.** Three short lines beside the band menu, each with a round button, like the S / PO / SWR meters: one click switches (no menu to open), arrow keys work, and clicking the one you're on tunes again. Phones keep the menu.
- **Activate has two tabs: Log and Nearby.** Nearby lists the parks, summits and other references within about 10 km (around your grid, or your GPS position), nearest first, with a link to the program's page and your history at each (activated how many times, how many QSOs, when last, or not yet); **Activate**, **Add (n-fer)** or **Plan…** from the list. The tab you were on comes back.
- **Activate on a phone: logging fits on one screen.** The QSO you're logging comes first (call, reports, report buttons, Log), with the calls waiting right under it; frequency, mode, power, time, reference, name and notes fold under **More fields ▾**.

- **Activate: Schedules and Trips are tabs** beside Log and Nearby (they were windows opened from icons at the top).
- **Nearby: activate several at once.** Activate, then + Add more (or Only this, or Remove); you stay on Nearby, and **Activating now** at the top lists what's set, each with ✕. The "What can I activate here?" button is gone from the Log tab (Nearby does it).
- **Activate in colour, with a readable highlight.** The selected tab, the call you're working and the headings use the new **Activate highlight** (Settings → Display; ↺ follows the accent), and text on it is black or white, whichever reads: white on a light blue accent was hard to read.
- **Default TX power** (Settings → Radio): logged when the radio's power can't be read (no CAT, a radio that doesn't report it, or not connected). Activate's TX power shows the radio's power, or this.
- **Android: Download US database (FCC) no longer stops with "offset is out of bounds".** Every 4 MB piece of the built database was read from the start, so the second one didn't fit; each is now read from its own place.
- **Activate: "On the air" from the spots.** When the call you're working is spotted activating something, its references show under the call, and **Use spot** puts them in the QSO (the Log window does it too).
- **On the air / Use spot takes every spot of the call**, merged as in the spot list: a POTA + PARC n-fer spotted as several spots fills both programs and all their references (it took only the first spot's). Logging from a spot, FT8 and WSJT-X/JS8 logging use the merged spot too.
- **Clearing the call clears their programs and references** in the QSO form (Activate and the Log window), and typing another call clears references that came from the previous call's spot.
- **Several programs in one QSO.** Their programs are rows now: one per program, references comma-separated, + Program to add another (a POTA + WWFF two-fer). Each reference is logged with its own program (ADIF POTA_REF, WWFF_REF, SIG/SIG_INFO).
- **Default TX power and Ask above (W) are per radio profile**, and kept with the profile in use when you change them.
- **Switch radio profiles inside Settings** (Settings → Radio → Radio profile); Settings stays open and shows that radio's settings.
- **More than one logbook.** Above the logbook list: **Logging into** (new QSOs go there; + New logbook… for an activation, a day, an event or nothing in particular) and **Showing** (that one, all, or any). Select QSOs and ⋯ → Move selected to logbook…; **Logbooks…** renames and deletes them (a deleted logbook's QSOs move, never deleted). Every logbook counts for stats, worked-before, references, awards and the map. ADIF import goes into the logbook you're logging into, export is what's shown, and logbooks sync with the rest. Once you use them, starting an activation offers one for it.
- **Event and contest wrap-up.** The first time DitDahDeck opens after an event or contest you made QSOs in has ended: how it went (QSOs, bands, modes, countries, states and references, goal, best hour, compared with last time), a picture to share, and its log (Cabrillo for contests, ADIF for events) with where and by when to send it. A reminder comes weekly until you tick "I've sent the log". Turn it off per event, or for all in Settings → Spots & alerts → Events; the Calendar opens it again.
- **Event progress while editing one** (Settings → Spots & alerts → Events): a bar to the goal, the time left, and your QSOs with its stations by band, mode and place. The Calendar's details show the same figures.
- **Program information window.** ⓘ beside each program on the Activate page, and a click on a program tag in the spot list or Nearby: what it is, how references look, what makes a valid activation, rules worth knowing, how logs are sent (and what DitDahDeck does about it), and links. WWBOTA's goal is now 25 QSOs (it was 10).
- **References new on this band and mode** (POTA's band and mode awards): tagged NEW 20m CW and so on in the spot list (and NEW 20m digi in FT8 Band activity), with Spot Filters → Only show → Show references new on this band and mode.
- **Hunted lists for other programs**: Settings → Spots & alerts → Other programs imports the worked references from SOTA's chaser CSV, WWFF Logsearch, WWBOTA, GMA, HEMA or PARC, so NEW SUMMIT, NEW WWFF… count them.
- **Online logbooks: HamQTH, Wavelog (and Cloudlog) and Ham365 / HRDLOG.net** (Settings → Accounts), each with Upload each QSO, the pending count and a mark on uploaded QSOs (H, V, 3). HamQTH uses the login or API key from Callsign lookups; Wavelog its address, a read+write API key and a station location (Load station locations); Ham365 the upload code HRDLOG emails you.
- **Confirmations once a day, by service.** LoTW and eQSL are checked by themselves once a day (each can be turned off under Confirmations in Settings → Accounts; on the phone, Wi-Fi only unless allowed). A failed check says so once and waits a day.
- **Station details in each QSO**: Settings → Radio → Rig for the log and Antenna (MY_RIG, MY_ANTENNA in ADIF), kept per radio profile; Antenna here on the Activate page for an activation. The rig is the radio's name unless you type another.
- **Clock check**: at start-up, every few hours and before FT8/FT4/JS8/WSPR transmit, the app compares the device's clock with DitDahDeck's website and says how to fix it if it's more than a second off. Settings → Advanced → Diagnostics → Check the clock.
- **Spots outside your privileges are faded**, with the reason on hover (licence class, or your region's band edges); Spot Filters → Hide → Spots outside my privileges leaves them out.
- **Your privileges on the band map and beside the frequency**: a green bar where you may transmit for the mode you're in, the rest shaded, the band edges dashed; ⚠ Outside privileges beside the frequency, with the reason on hover.
- **Type a frequency straight into the display** (desktop): click it, type MHz (14.074) or kHz (14074), Enter. Scroll or drag a digit to tune by it; ⌘/Ctrl-click a digit makes it the step for the arrow keys.
- **Digital modes the radio can't use are greyed out** in the Digital screen's mode menu, with the reason: the QMX sends one tone at a time (no PSK or Feld Hell), a no-CAT radio with no SSB or data mode, fldigi only on a computer. Notes for radios that need an audio interface and for long transmissions at high power. Settings → Digital → Show every digital mode turns it off.
- **JS8 Band activity by frequency or by time** (the menu in its header, remembered): by time lists every message in the order heard, newest at the bottom.
- **Waterfalls on a touch screen: pinch to zoom, drag to slide**; the FT8/FT4 waterfall zooms too (mouse wheel, pinch; Shift+wheel or drag to slide).
- **Digital screen on a phone: a jump bar** (Waterfall, Controls, Band activity, My activity, the log and map when shown) with Halt always there and ↑ Top once you've scrolled; tapping the Digital tab again goes to the top; the lists keep to just over half the screen.
- **Android transmit watchdog**: if the app stops answering while transmitting, its native side un-keys the radio itself after 10 s (the receive command over USB, and the PTT line dropped), then reconnects, as the desktop app does.
- **Settings → Advanced → Diagnostics**: the phone's USB sound card tools are set apart from the bug-report buttons.
- **Mac review:** scrolling on a Mac trackpad tunes, zooms and pans a step per bit of scrolling, not one per event (a gentle swipe tuned dozens of steps and sent the radio a burst of frequencies); a mouse wheel is still a step per notch.
- The waterfall's help line has a line of its own under the controls (it was squeezed to a couple of words in a small window), with the whole text as its tooltip.
- Menus that cut their choice short now show it whole: the Digital mode menu in the top bar ("Olivia / Contestia", "MFSK / THOR", "SSTV (receive)"), Settings → Station → Licence, the alert sounds and "Play alerts on", and the theme.
- Shortcut hints say ⌘Z and ⌘-click on the Mac (Ctrl+Z, Ctrl+click elsewhere), not "Cmd/Ctrl".
- The desktop window opens no bigger than the screen (a size saved on a big monitor no longer opens past the edges of a laptop's screen).
- The Mac's microphone permission says what the audio is for (FT8, CW, JS8, RTTY, SSTV and the other digital modes).
- CW practice: "Drill my weakest letters" and "Tone (Hz)" fit on one line.
- In a short window (a 13" MacBook's, say) the RTTY, PSK and Olivia send line stays above the log bar: the waterfall gives up some height instead.
- The CW keyboard line has no scroll bar under it (one showed on a Mac with a mouse).
- Spot me with nothing being activated offers to open Activate (it pointed to Settings, where that no longer is).
- "Program", not "programme", in the activation files window and Settings, like everywhere else.
- The update notice lists new things before fixes, without stray colons.
- **Android review:** the status and navigation bar icons follow the app's theme (a phone in light mode drew dark icons on the dark app, where they couldn't be seen).
- The frequency ↑ ↓ buttons on a phone are full height again (36 px; a touch-screen rule had shrunk them to 26), and the waterfall zoom buttons, the Calendar's filter chips, the colour swatches, "More" under hints and Help's contents links are finger-sized.
- Help on a phone: its Close button no longer hangs off the side of the window, and the table gives the descriptions more room. Its title says which screen it is about ("SSB screen").
- Settings on a phone: menus with long choices (Radio, CAT port, CW sending, Audio to radio, Keyer type) take the whole row instead of cutting the name short ("Yaesu FT-71…"), and the page you opened is scrolled into view in the row of pages.
- Trips on a phone: From and To share the width under "Going" and "Coming back" instead of sitting lopsided beside them.
- The NanoVNA chart's frequency labels no longer run into each other on a phone; the Calendar list wraps a long exchange line; the CW decoder's message wraps instead of stopping at "Pick…"; a long web address in a hint wraps.
- Android no longer asks to be exempt from battery optimization: the permission for that is restricted on Google Play. Settings → Display → Phone → **Open battery settings…** opens Android's list, where you pick DitDahDeck and choose "Don't optimize"; the first time it keeps running in the background, a one-time note says how.
- Google Play no longer treats a microphone or GPS as required (the radio's audio comes in over USB), so tablets and Chromebooks without one can install DitDahDeck.

## 1.0.0
The first full release. Since 1.0.0-beta.9:
- **Asks before transmitting outside your privileges.** Settings → Station → **Licence** (US Technician, General or Amateur Extra, or Not set). Before PTT, CQ, Enable TX, CW or a beacon, DitDahDeck checks you're inside the band in your IARU region and, with a class set, inside that class's CW, data or phone segments; if not, it says why and asks first (once per thing per session). Saying no doesn't transmit.
- **Band pickers follow your region:** 1.25 m is left out of the band menus that tune the radio outside the Americas, where it isn't an amateur band (spots and the log still know it).
- **Heard me pauses while the map is hidden.** With Heard me left on, it no longer asks PSK Reporter and the RBN every minute while the map isn't showing (another pane, or the phone on another tab); it catches up as soon as the map shows again.
- **Tidier screens:** the RTTY / PSK bar above the waterfall no longer wraps the − + ◎ and look buttons onto a second line; the band menu in the rig bar keeps its whole "20m · 14.074" while transmitting too; Settings → Station puts Region and Licence on a row of their own, and the GPS button lines up with the boxes beside it.
- **The stats page says where the download counts come from:** GitHub's release files only (Google Play installs aren't included).
- **Quieter polling on Kenwood, QMX and truSDX radios too:** like the FT-710, one missed or rejected status question is a note; an error only after three in a row.
- **Waterfall scale labels no longer run into each other** at the edges (seen on a phone with the waterfall centred on JS8).
- **The Digital screen's band menu shows the whole frequency** ("20m · 14.074", not "20m · 14.0"), and on a 390–430 px phone the Digital screen's icons fit on one row.
- **A click on the waterfall straight after switching mode lands where it shows.** Before the waterfall had drawn its first line, a click used the uncentred view (the middle was 1500 Hz rather than the centred frequency), so an RTTY or PSK receiver could jump to the wrong place.
- **Android: Download US database (FCC) no longer fails with "HTTP 403".** The FCC's server refused the request because of a header Android leaves out. DitDahDeck now sends it.

## 1.0.0-beta.9
- **Android: Download US database (FCC) works.** It failed at once with "addListener(...).catch is not a function": the progress listener was set up in a way the Android app doesn't support. Now it downloads and builds the database on the phone.
- **The waterfall starts with the selected frequency in the middle.** On the Waterfall strip (and JS8, PSK, RTTY, Olivia, Hell and WSPR, where it sits inside the Digital screen), your transmit or receive frequency (the CW pitch in CW) is kept in the centre; the part beyond the audio is dark. Turn it off in the waterfall's look menu (**Keep the selected frequency in the centre**). New **−** and **+** buttons by the look button (or the mouse wheel over the waterfall) show more or less of the audio; **◎** centres it now; the look menu's **Span** sets it too, and it's remembered. With centring off, scroll sideways (or Shift + wheel) to slide along.
- **WSPR: click the waterfall to pick where you transmit, and see the WSPR window.** WSPR signals are all 1400–1600 Hz above the dial (7.0386 MHz on 40 m → 7.0400–7.0402 MHz), so the waterfall now starts zoomed in on that 200 Hz, centred on your transmit offset, with the whole window marked like the RTTY bracket (light blue on the scale, its edges drawn down the waterfall). A click sets the transmit offset (kept inside 1400–1600 Hz); before, clicks did nothing. Each waterfall mode now keeps its own zoom.
- **One waterfall look button on JS8 (and the other modes in the Digital screen).** There were two that did the same thing; the one by the waterfall stays.
- **One "Radio rejected TX;" isn't an error.** The FT-710 answers "?;" to a status question that arrives while it's still changing frequency, power or mode (seen when the WSPR beacon set 5 W and its frequency). A single one is now a note in the CAT log; it's an error only when three polls in a row fail (a radio that's really stopped answering), and then about once a minute rather than twice a second.
- **FT8: while a station you're calling is busy, the next one in line is worked.** With "when they're free", if the station you're calling answers someone else and another station is waiting in the line and free, DitDahDeck works that one now and puts the busy station back at the front of the line, marked busy; it's called again once it's free (73 / RR73 / CQ) and nothing else is going on. My activity says so ("N0XYZ is busy with W1ABC: working N0ABC meanwhile, back to N0XYZ after"). The 3-minute give-up still counts from when it first went busy. With nobody else waiting, it waits as before.
- **Digital frequencies follow your IARU region.** Settings → Region (Auto from your grid, or 1, 2 or 3) sets where each band starts, the CW and phone segments, and the digital modes' usual frequencies: in Regions 1 and 3, PSK, RTTY, Olivia and Hell on 40 m go to the narrow-band part of the band (PSK 7.040, RTTY 7.043, Olivia 7.0385) instead of 7.070–7.080 (phone outside the Americas), RTTY on 80 m to 3.590, and FT4 on 80 m to 3.568 in Region 3 (as WSJT-X has it). FT8, FT4, JS8 and WSPR are otherwise the same worldwide.
- **WSPR on 60 m moved to 5.3647 MHz** (from 5.2872, which is outside the US 60 m channels and the worldwide 5351.5–5366.5 kHz band; 5.3647 is where 60 m WSPR is now, and the US has that band since February 2026).
- **The map's "Zoom in to see not-worked grids" note is a small ? by Heard me.** Hover or tap it for the note; it shows only while the grids are hidden because there are too many to draw.
- **Heard me comes back after a restart.** If the map's Heard me was on when you quit, it's on again when DitDahDeck starts, with the same time window (1–60 minutes). Kept on this device with the layout; Reset layout clears it.
- **Diagnostics name the exact build** ("Version 1.0.0-beta.8 (cf4fda1… built 2026-12-30 04:37Z)"), since a build from the latest code keeps the last release's version number.
- **Starting with the radio off isn't an error.** "The radio's sound card isn't connected…" is now a note, not an error in the diagnostics; it still starts listening by itself when the radio's audio appears.

## 1.0.0-beta.8
- **Download US database (FCC) says what it's doing.** It shows "Connecting to the FCC…" and its progress straight away, the button reads **Downloading…**, and if it fails the reason stays on screen and in the diagnostics. Before, a failure was replaced at once by "No offline callsign database yet", so it looked as if nothing had happened (seen on Android).
- **JS8: acknowledge heartbeats.** Settings → Digital → JS8 → **Acknowledge heartbeats** (off unless you turn it on) answers another station's @HB HEARTBEAT with the SNR you heard it at ("K9AHO HEARTBEAT SNR -17"), as JS8Call does: once per station in 10 minutes, never while you're sending.
- **Turning the radio off and on is quieter.** The audio is opened again once when the radio comes back, not three times by three different watchdogs, and "opening it again" is a note rather than an error. The same error over and over ("No answer to IF;" while the radio is off) is kept once a minute in the error list.
- **Numbers page: QSOs by mode.** A new chart shows how many QSOs were logged in each mode (SSB, CW, FT8, FT4, RTTY, PSK, Olivia, JS8…) in the last 30 days, across everyone who sends the anonymous daily report. The report now includes how many QSOs were logged in each mode on that device since the last report (numbers only); QSOs synced from another device or imported aren't counted again.
- **Quitting no longer leaves errors behind.** Closing DitDahDeck closed the radio and its audio, which was logged as "Radio connection lost", "Radio disconnected", "Audio input ended by the system" and "Radio audio went away" and shown in the error list on the next start.
- **Clearer diagnostics.** A command the radio rejects is named ("Radio rejected PC;" rather than "Radio rejected command"); the same note over and over (a radio that stops answering for a minute: "No answer to IF;" twice a second) is one line with a count; a failed audio reopen says why; and the audio isn't reopened over and over while the radio's sound card is unplugged (it's reopened when it comes back).
- **DitDahDeck comes back as you left it.** The logbook's filters and date range, the spot list's band, search and sort, and where the map was are now kept (on this device, as they change) and come back when DitDahDeck starts, along with the layout and window it already kept. Settings → Display → **Reset layout** puts it all back to the start.
- **Adding the logbook beside the map (or the map beside the logbook) keeps the pane's width.** It used to widen it to 55% and save that over the width you'd set.
- **FT8: a station you're calling that answers someone else is left to finish.** With "when they're free" (Settings → Digital → Work everyone who calls), DitDahDeck stops calling, shows **Waiting for …**, and calls again after their 73 / RR73 or next CQ (giving up after 3 minutes). Before, it kept calling over their QSO. "Right away" keeps calling, as WSJT-X does.
- **The station you're working shows on the map even without a grid** (portable and special-event calls such as W1AW/4FL can't send one): from a spot, the callbook (plain calls) or the US state in a W1AW/4FL-style suffix.
- **Menus stay on screen in a short window.** The Band activity filter menu (and the Spot Filters, program and propagation pop-ups) ran off the bottom; they now open above the button or scroll.
- **The radio audio no longer listens to the computer's microphone by itself.** With no input chosen (or the chosen one missing), DitDahDeck used the system's default input, which on a Mac is often the built-in microphone: the waterfall showed the room, and the diagnostics listed "Audio input ended by the system: MacBook Air Microphone". It now uses the radio's USB sound card if it's there; if only the microphone is, nothing is heard until the radio's card appears, and then it switches by itself. A microphone you pick in Settings → Radio → Audio is still used.
- **The activation you're on, set as "TILES" by Put in an activation, is put right as "Tiles"** when DitDahDeck starts (beta.7 fixed the QSOs but not the activation itself), so self-spots and uploads to Tiles on the Air match it.

## 1.0.0-beta.7
- **Android: Download US database (FCC).** The offline callsign database can now be built on the phone (Settings → Advanced → Offline callsigns), the same as the desktop app: it downloads the FCC's weekly license file (about 170 MB) and builds the database in a few minutes. Before, the button only showed in the desktop app, and a phone needed a database file saved on a computer.
- **Android: a new version installed from Google Play opens the Play Store.** On a copy installed from Google Play, the "newer version is out" bar's button is now **Update in Play Store** and opens DitDahDeck's Play listing. Before, it went to the GitHub download, whose .apk can't install over a Play copy. A copy installed from the website's .apk still gets the download page.
- **FT8: hunting no longer switches to calling CQ after a station calls you.** While hunting (CQ off), a station that called you was worked from the line of callers, and when that QSO ended DitDahDeck started calling CQ on its own. Answering a station that called you no longer counts as running CQ; a real CQ run still goes back to CQ after each QSO, including one you clicked into from the callers.
- **Put in an activation → Tiles: the QSOs show up for Tiles on the Air.** A new activation made there saved the program as "TILES", so Upload to online logbooks listed those QSOs as a separate TILES program and they couldn't be ticked to send to Tiles. Program names are now spelled one way wherever they come from (that dialog, an imported ADIF file), and QSOs already saved as TILES are put right when the log loads.
- **Update notices wait for the release.** The "newer version is out" bar now follows the newest published release, like the download page. Before, it appeared as soon as the version number changed in the code, while the release was still a draft and the download page still offered the older version.

## 1.0.0-beta.6
- **FT8 hunting: New references in Custom…** Tick it to answer activators at a park, summit… you haven't worked (any program, or the one chosen next to Activators), alongside your other Custom rules. It counts even for a station you've worked before at another reference, and these are answered ahead of new grids. With either New references hunt, an activator you worked earlier today who has moved on to a park you haven't worked is called again (before, being worked today on the band ruled them out).
- **Band activity: Match my Custom hunt.** A filter that shows only the decodes the Custom hunt would answer (its rules, lists, worked-on-band and signal limits, new references), so the list and what gets called line up. Stations calling you always show.
- **Band activity: Keep** how much history: the last 1, 2, 5, 15 or 30 minutes, or the last 100 to 1000 decodes (Filters menu). 5 minutes to start (it was 60 slots: 15 minutes of FT8). Older decodes drop off the top, but not while you're scrolled up reading them.
- **Leaving Digital while FT8/FT4 is busy asks first.** Calling CQ, hunting or in a QSO, switching to SSB or CW asks: Stop it and switch, Keep it running, or Stay on Digital. Kept running, it carries on in the background with the radio's frequency, data mode and power left alone (only the screen changes), and a bar shows it's running, with Halt and Back to Digital. Tuning away, PTT, CW or a voice memory stops it first. Before, the switch retuned the radio and changed its mode under a running CQ or hunt.
- **SSB / CW / Digital keep the band you're on.** FT8 on 40 m → SSB → change to 20 m → Digital is now FT8 on 20 m (14.074); before, Digital went back to the band it was last used on.
- **NEW PARK no longer shows for a park you've worked through another program's spot.** A station on PARC and POTA at once was logged as "PARC US-MS-2539,US-2539", so US-2539 didn't count as a worked POTA park and kept its NEW PARK tag. Each reference now counts for its own program (existing log entries included: a reference that fits another program's format, like a POTA park under PARC, counts for that program). New QSOs from such spots keep each reference's program, and ADIF exports carry POTA_REF for the POTA park as well as SIG / SIG_INFO for the other program.
- **Desktop: rigctld, FLRig and fldigi connections work.** The desktop app's TCP connections (used for rigctld, FLRig and fldigi's XML-RPC) failed every time with "net is not defined"; they never worked on Mac, Windows or Linux.
- **Map and logbook in one pane: the logbook's header and filters no longer disappear.** With the logbook below the map and the map's share dragged small, the map (which wouldn't go under 200 px) and the band activity table spilled over the top of the logbook, hiding its menu buttons. The map now stays inside its share.
- **Phone turned sideways: everything can be reached.** The desktop layout didn't fit in the height: the spot list shrank to one row, and the Band activity lists, Activate's buttons and (in CW) the log bar ended up below the bottom of the screen with no way to scroll to them. The page now scrolls, each main area gets a screen's height, and the keyboard modes no longer run over the log bar.
- **Tablet held upright: the map and logbook go across the top** at full width, with the spot list or the Digital screen underneath. Before, they were a narrow strip down the right (a logbook beside the map got about 150 px), and the spot list lost its columns.
- **Small phones (360 px):** Rig ▾ stays on the meters' row, the Digital screen's icons fit on one row, and the keyboard modes' Working line (call, name, QTH) is one row, with the boxes labelled inside.
- **Touch screens: bigger targets** for the small buttons (edit, delete, log, hide in the lists, the Settings page list, Reset and the frequency arrows on a tablet).
- **Rig bar between 900 and 1100 px wide (phone sideways, small tablets and windows):** PTT and the clock no longer run off the right edge out of reach, and the power slider no longer slides under Rig ▾. The bar wraps onto a second row there instead.
- **Short screens (up to 640 px tall, such as a 1024 × 600 display on a Raspberry Pi):** the spot list and Band activity keep a usable height (they shrank to a row or two under the CW panel or the FT8 controls); the page scrolls a little instead. The Raspberry Pi 7" display (800 × 480) works like a phone turned sideways (each area gets the full screen and the page scrolls).
- **Small windows (around 1024 × 700):** the map no longer runs over the band table under it (in CW especially), and the spot list's Log and Hide buttons fit beside the map instead of sitting under it.
- **1366 × 768 laptops: the log bar fits on one row** (the Log button wrapped onto a row of its own).
- **Mac (and Windows/Linux): ⌘↓ / ⌘↑ and ⌘] / ⌘[ in a text box no longer retune the radio.** Typing a note, a comment or a macro, ⌘↓ / ⌘↑ moved to the next spot and tuned to it; they now move to the end / start of the text, and the band keys do nothing there.
- **Mac: no more safeStorage warning at start-up.** The Google sign-in for Drive sync is kept with Electron's newer (asynchronous) Keychain calls; a sign-in saved by an earlier version still works.
- **Mac: a local-network message** for macOS's permission prompt, used when DitDahDeck talks to PoLo, WSJT-X, rigctld, FLRig or fldigi on your network.
- **Windows: notifications show.** The app now tells Windows who it is (the same identity as its installer); without that, Windows showed no spot-alert notifications from DitDahDeck, or filed them under "electron.app".
- **Windows and Linux: double-clicking an .adi file opens it when DitDahDeck isn't running yet** (it only worked when the app was already open).
- **Linux: opening an .adi from the file manager works.** Linux desktops pass the file as a file:// address, which DitDahDeck didn't understand ("Couldn't open the file"); it's turned into the file's path now (names with spaces included). The guide says how to open .adi files on Linux (Open With → DitDahDeck, or drag onto the window).
- **Windows and Linux: a left click on the tray icon brings DitDahDeck forward** (the menu is on a right click there).
- **Windows and Linux: proper monospaced digits.** The frequency, the log bar, the band activity and the waterfall scale fell back to Courier New on Windows (the font list named only Mac and Android fonts); they now use Cascadia Mono / Consolas on Windows and DejaVu / Liberation Mono on Linux.
- **The Digital screen's "No audio" message points to Settings → Radio → Audio**, where the radio's sound card is chosen (it named a Waterfall strip section under Radio, which isn't there).
- **PARC: spots and logs the usual way for now.** The PARC API key is hidden in Settings and isn't used: PARC spots go through Spothole or a DX cluster like the other programs, and PARC logs are saved for upload on parc-community.com. (Direct PARC spotting and log upload come back in a later version.)
- **The download page no longer calls Windows and Linux untested:** both have been used on the air.
- **Guide: Linux tray.** The menu bar / tray view needs a system tray: on GNOME, the AppIndicator extension.
- **Building it yourself:** packaging (electron-builder) without building the app first now stops with a clear message instead of making an app whose window stays blank ("ERR_FILE_NOT_FOUND … dist/index.html").

## 1.0.0-beta.5
- **PSK Reporter: your callsign always goes up in capitals** as the receiving station (it already did when set in Settings; this covers any other way it got in).
- **Keyboard modes: Answer, Exch and 73 no longer send "?CALL?"** when the call box is empty. They now ask you to fill in the other station's call first (a station calling you fills it in by itself, and after Log the same caller is no longer put back in the emptied call box).
- **Feld Hell and the waterfall are cleaner, closer to fldigi:** band noise no longer paints grey snow across the Feld Hell page (a squelch leaves the paper blank between transmissions, and faint noise is dropped while text stays solid), and in the keyboard modes (PSK, RTTY, Olivia, Feld Hell) the waterfall background is darker so signals stand out. The FT8/FT4 waterfall is unchanged, so weak traces still show. The palette button next to the waterfall still adjusts brightness if you want more of the noise back.
- **Keyboard modes: a "Working" line with their call, Name and QTH** (like fldigi's Call / Op / QTH). They fill in from what the other station sends ("name Andrew qth Bloomington IL"), you can type over them, your Exch and 73 replies use the name ("tnx Andrew"), and Log saves the name and QTH with the QSO.
- **Keyboard modes: a station calling you goes into the call box.** When the received text has "K7STY de KW9D", KW9D is put in the log bar (if it's empty), so Answer, Exch and 73 address them and Log is ready.
- **PSK, RTTY, Olivia and fldigi receive text reads like a conversation:** each of your transmissions is its own block (TX and the time, in your accent colour) and the reply starts in a new block (RX and the time) instead of running into your CQ. Scroll up to read back without being pulled to the bottom. On a phone the waterfall is shorter and the receive box taller, with smaller text, so a whole reply fits.
- **Feld Hell reads like a page:** text runs left to right and wraps onto new lines (four on screen), smoothed like ink, dark on a light "paper" background (or Dark), in Small, Medium or Large text (menus next to Clear).
- **A red bracket on the waterfall shows the signal being decoded** in PSK, RTTY, Olivia and Feld Hell, as wide as that mode's signal, so you can see you're on the right one. Click another signal to move it.
- **Your name in Settings → Station** (and in first-time setup). The PSK/RTTY/Olivia exchange macro now says "name Ivan" instead of "name op", CW macros can use {MYNAME}, and Cabrillo logs fill it in.
- **CW by audio tone sends one clean copy of the message.** With "Local sidetone" on (Settings → Radio → CW keyer), the local sidetone played into the same sound card as the transmit tone (on a phone the USB sound card is the only output), so the radio sent the message twice at once, slightly apart: overlapping tones that nobody could copy. The sidetone is now left off for CW by audio tone; the radio's monitor does that job.
- **FT-710: BK delay reads and sets correctly.** The radio answers with a step number (04 = 200 ms), which showed as "4 ms" and was written back in the wrong format.
- **FT-710 (and other Yaesu radios): keyboard CW sends the whole message again.** A second after the radio's keyer started, DitDahDeck sent "TX off" (meant for CW keyed over DTR/RTS), which cut the message off. It also no longer sends a second "TX off" in CW mode, where the radio's keyer or your paddle transmits without PTT.
- **FT-710 (and other Yaesu radios) and Xiegu G90: polling at the normal rate again.** Since beta.4, with Polling on Normal, DitDahDeck sent the radio hundreds of commands a second instead of about five. That could keep keyboard CW from going out, make the radio's USB audio drop and come back, and make the USB connection drop (the G90 on a phone).
- **The waterfall's sound card is no longer shared through sync.** Another computer's choice (or "default") could make the Mac listen to its own microphone in CW and SSB. DitDahDeck now warns when it is listening on a computer's or phone's microphone instead of the radio's sound card.
- **Settings tidied:** the CAT traffic log is back under Advanced → Diagnostics (it had ended up at the bottom of Display → Map); Radio profiles open the Radio page; Companion apps (JS8Call, WSJT-X) are on the Logging page; "Show Spotted Ham spots" is under Spot list. New sections: Logging → Uploads (Hold new QSOs for review, for every online logbook) and Worked references (import POTA hunted / activated parks); Radio → Meters (watts or percent, PO full scale, low battery) and Radio → Phone and radio (Bluetooth adapter, connect on USB, volume keys and headset PTT, stop transmitting in the background). The nearby-parks suggestion is under My station. Phone settings no longer show in the desktop app, and the empty Desktop app heading no longer shows on phones.
- **Phone: the WSPR, JS8, RTTY and fldigi controls wrap onto a second line** instead of running off the right edge (which let the whole screen slide sideways, showing black space).
- **Settings: JS8 is on the Digital page** (it had landed under Advanced).
- **Uploads to online logbooks say what went wrong.** When some QSOs don't go up, a bar stays on screen with the reason for each service ("couldn't reach it" instead of "fetch failed"), and a service that can't be reached is skipped for the rest of the batch instead of trying every QSO. "Hold uploads for review" now also holds the automatic retries for Club Log, World Radio League and eQSL (it only held QRZ's).
- **Android: FT8 and FT4 transmit the whole message.** On the phone, the transmit audio played four times too fast (3 seconds of FT8, at four times the pitch, so the radio put out little or nothing), then the radio un-keyed. It now lasts the full 12.6 s (FT4: 5 s).
- **Linux confirmed on the air:** CAT control and FT8 with a G90 (heard on PSK Reporter), so the "early version" notice at start-up is gone.
- **Desktop: spots, references and uploads work on networks with broken IPv6.** The app's web requests now go through the same network stack as a browser (system proxy settings, and a quick fallback to IPv4), instead of timing out after 10 seconds (seen on Linux: "Connect Timeout Error … api.pota.app").
- **Phone: the map no longer runs under the bottom tabs.** A map height dragged on a bigger screen (or before the phone turned) is now limited to what the screen has room for, the map's credits stay visible, and the tabs always sit on top.

## 1.0.0-beta.4
- **QRT always ends the activation:** one window asks End activation or Keep activating, with Send a QRT spot as a tick box (and the frequency to spot if the radio isn't connected). The activation ends whatever the spot does, with no radio and with no QSOs; before, it could stay up.
- **New references for every program:** the spot list marks NEW PARK, NEW SUMMIT, NEW WWFF, NEW BUNKER, NEW
  LIGHTHOUSE… for references not in your log (POTA also uses your hunted-parks list), and Spot Filters' "Show
  references I haven't worked" covers every program. The tags update as soon as you edit a QSO, and show on the
  phone's spot cards too.
- **FT8/FT4 Band activity filters:** only show New DXCC, New grids, New on this band, Activators or New references (any
  of them), and hide stations worked on any band or on this band. The filter button shows how many are on, and the
  title says how many decodes they're hiding. Activators at a reference you haven't worked get a NEW PARK / NEW
  SUMMIT… tag, and there's a **New references** hunt.
- **Automatic Find spot (FT8/FT4):** every 1, 2, 5 or 10 minutes, between your transmissions and never during a QSO,
  your Tx offset moves if its spot has become busy (above 1000 Hz in Hound mode).
- **CW by audio tone, no cable** (Settings → Radio → CW sending): for radios with no CW over CAT (the G90, the
  (tr)uSDX…), keyboard CW goes out as a clean keyed tone with CAT PTT, landing exactly on the frequency you're
  listening to; the radio goes back to CW after each message.
- **Never stuck transmitting:** every transmission has a time limit (FT8 20 s, FT4 12 s, PSK/RTTY/Olivia/Hell the
  message plus 15 s, WSPR 130 s, otherwise 3 minutes) on every transmit path; the desktop app restarts a page that
  stops answering while transmitting, releasing PTT; and connecting always sends PTT off. The guide recommends the
  radio's own time-out timer too.
- **PTT, frequency and mode changes go ahead of waiting reads** on every radio link, so a transmission never waits
  behind a Rig panel refresh. **Settings → Radio → Polling:** Normal, Fast (200 ms), Slow (500 ms) or Very slow (1 s).
- **Rig ▾ → Check controls…:** changes each control once, asks whether the radio followed, puts it back, and sends the
  results as a radio report (some radios answer OK and ignore a command). The notice for a radio not yet confirmed on
  real hardware offers it too.
- **Each radio remembers its own sound card:** switching radios moves the waterfall, CW decoder and Digital screen to
  that radio's input and output (a rig profile that sets the sound card still wins).
- **Radio audio looks after itself:** it reopens when the sound card comes back or stalls, finds the radio's sound card
  by name when its id changes ("Requested device not found" is gone), and a red **No audio** bar with a **Reopen
  audio** button shows if it stays silent. Listening no longer keeps an output open, the output to the radio pauses
  between transmissions, and alert sounds stay on the computer's speakers (Settings → Spots & alerts → Play alerts on;
  a chosen output that's unplugged works like Automatic).
- **What's new** after an update opens in the app (it works offline), and **Settings → Advanced → Copy diagnostics**
  puts the bug report on the clipboard (passwords, keys and email addresses left out).
- **FT-710:** CW controls in Rig ▾ in CW mode (keyer, break-in, speed, pitch, break-in delay, monitor and level; also
  the FTDX10); the power reading is calibrated against a wattmeter (it read 16 W at 10 W before); recommended data
  powers are 40 W (Use recommended powers in Settings → Radio picks them up).
- **Xiegu G90:** Squelch (Off, S1…S9) and ATU in/out in the Rig row, and in CW the radio's keyer Speed and Tone.
  Split and Compressor are gone from the Rig row: the radio answers OK but ignores them (use SPL and CMP on the radio).
- **Digital modes:** picking RTTY, PSK, Olivia, Feld Hell, JS8 or WSPR moves the radio to that mode's usual frequency;
  JS8 and fldigi's modes use the "Other data" power; RTTY no longer prints gibberish from band noise; JS8 is checked
  against JS8Call's own code (frames and tones match exactly) and starts exactly 0.5 s into the cycle.
- **Android:** Google Drive sync works in the Google Play copy, and if Google sign-in fails the Sync page shows
  Google's own error.
- **Windows** has been used on the air (FT-710: CAT, FT8 receive and transmit), with a sound checklist in the guide.
  **Linux** is marked early: the app starts on X11, the window always appears (it falls back to software graphics),
  digital (IEC958) and HDMI outputs are never picked for the radio, and serial port errors say why (the dialout group,
  ModemManager).
- **Copy buttons work again** in the desktop app (the Cabrillo log, the spot comment, CAT traffic…), and **Settings →
  CAT traffic** hides repeated polling, with Copy and Clear.

## 1.0.0-beta.3
- The Logbook ⋯ menu fits the window (opens upward when the logbook is low on the screen, scrolls if needed) and
  floats above the toolbar.
- **Map tooltips no longer hide under the buttons:** when a spot's or contact's popup text overlaps Heard me or the
  zoom buttons, those fade back under it until the popup closes.
- **FT8 CQ kept stopping after one QSO:** the station's 73, arriving after you'd sent RR73 and gone back to CQ, was
  taken as a new QSO that was already over, and transmitting stopped. While calling CQ, a late 73/RR73/RRR is now
  ignored, and a CQ run always goes back to CQ.
- **FT8 Hound mode** for DXpeditions running WSJT-X's Fox mode: tick Hound beside Hold Tx. Calls above 1000 Hz,
  sends the R+report where the Fox called you, logs at the Fox's RR73 without a 73, then goes back to your calling
  offset; calling stops after 2 minutes unless you press Enable TX again.
- **QSO colours on the map:** pick the colour of logged QSOs (dots and lines) and of the ones selected in the logbook
  (Settings → Display → Map).
- **Review fixes:** FT8 says why it won't call a station when both calls are portable/nonstandard (FT8 can't carry
  two); the "Put selected in an activation" window lays out properly on phones; "What's new" opens at your
  version's notes, and the "Updated" note replaces an older "is out" note instead of being lost.
- **Heard me:** the summary (how many heard you, the farthest) shows while you hover the Heard me button, instead
  of covering the map all the time.
- **FT8 DXpedition-style replies understood:** a station answering two at once (`K7STY RR73; W6CZ <W1AW/5AR> -10`)
  was ignored, so the QSO never finished. The part for your call now moves the QSO on (here: RR73, logged).
- **FT8 with portable and other nonstandard calls fixed.** Answering a station like W1AW/5AR sent "W1AW/5AR K7STY DM43",
  which doesn't fit in one FT8 message, so it went out as 13 characters of free text, "W1AW/5AR K7ST", and the other
  station answered K7ST. Messages with such a call now use WSJT-X's forms (`<W1AW/5AR> K7STY`, `W1AW/5AR <K7STY> 73`…),
  for their call or yours, and the decoder knows your call and your partner's when they arrive as a hash.
- **Put QSOs in an activation afterwards:** select contacts in the Logbook, then ⋯ → Put selected in an activation…:
  the activation on now, one from the log, a new one, or none; optionally make it the activation you're on.
- **Heard me colours:** pick the colours for PSK Reporter and RBN reports, and thin, bold or no lines (Settings →
  Display → Map).
- **JS8 on the map:** stations heard with a grid show as dots (orange when they called you); click one to answer.
- **Untested radios:** the first connection to a radio not yet confirmed on real hardware shows a short note with a
  link to report how it went.
- **After an update** a note says which version you came from, that your settings, log and profiles carried over,
  and links to what's new (now also on the website: ditdahdeck.com/changes.html).
- The phone Log tab shows the whole logbook, without the spot filters and a sliver of spot list.
- New Play Store screenshots (phones 1080 × 2160, tablets 1920 × 1200).
- **JS8:** optional automatic replies to SNR?, GRID? and INFO? (Settings → Digital → JS8), a **Log** button that fills
  the log bar (call, frequency, reports both ways, grid), PSK Reporter spots for JS8 decodes, and a second speed
  decoded at the same time.
- **FlexRadio 6000/8000** over the radio's own network API: frequency, mode, transmit, power, ATU, tune carrier and
  CWX keyboard CW. Demo mode has a simulated FLEX-6600.
- **Icom:** keyboard CW waits while the radio's keyer buffer is full and turns on break-in if it's off; the CW pitch
  setting reaches the radio; Break-in in the Rig ▾ panel; the voice keyer plays the radio's T1–T8 voice memories.
- **Under the hood:** the radio connection code and the log bar moved out of main.ts (now about 2,500 lines).
- **JS8 built in** (Digital screen → JS8): decodes every JS8 cycle (Normal, Fast, Turbo or Slow) and shows the band
  activity and the calls heard, with messages for you highlighted; sends CQs, heartbeats, directed commands (SNR?,
  GRID?, 73…) and free text, one frame a cycle. A port of JS8Call's encoder, decoder and message format (GPL-3.0),
  so it talks to JS8Call; its word list for free text loads the first time it's needed. Spots in JS8 open it.
- **Under the hood:** the CW strip, online logbook uploads and the activation dashboard moved out of main.ts.
- **Kenwood and Elecraft radios:** TS-480, TS-590S/SG, TS-890S and TS-990S, and the KX2, KX3, K3/K3S and K4, on one
  driver for Kenwood-style CAT: tuning, mode (each radio's data mode for FT8, with the USB audio sent on transmit),
  power, meters, split, the tuner and keyboard CW through the radio's keyer. Find my radio recognises them (the
  Elecrafts by their option list) and tells a TS-480 from a (tr)uSDX.
- **Find my radio** only looks for the FT-817 family when you tick FT-817/857/897 (they act on any 5 bytes).
- A failed connection to a serial radio suggests Find my radio.
- WSPR remembers the calls it has heard between sessions, so more compound-call reports decode after a restart.
- Spot Filters know the other fldigi modes (MFSK, DominoEX, Thor, MT63 and others): their spots open in the fldigi
  bridge on the Digital screen.
- **Fixes from a review:** the first-run setup's radio list was laid out wrongly (oversized buttons, names pushed
  aside) and is now a compact grid that shows the radio already picked; network radios (rigctld, FLRig) no longer
  show serial-port line settings; the power slider is greyed out for radios whose power is set on the radio
  (FT-817 family, QMX, (tr)uSDX); Icom radios get their own port hint; the Digital mode menu no longer cuts names
  short on tablets; the band activity colour table fits on phones; wording updated for the new radios and modes.
- **Clear spot** on the Digital screen is now called **Find spot**.
- **Find my radio** (Settings → Radio, and the first-run setup): asks each serial port which radio is there, at each
  usual speed, with read-only questions, and fills in the radio, port, speed, CI-V address and sound card.
- The radio list is in alphabetical order, with Other radio last.
- **More Yaesu and Xiegu radios:** FT-891, FT-991/991A, FTDX10, FTDX101D, FTDX101MP and FTX-1 (on the FT-710's driver,
  with each model's differences from Hamlib), FT-817/818, FT-857 and FT-897 (the older binary CAT), and the Xiegu X6100,
  X6200, G106 and X5105 (on the G90's driver). **Pebble HF**: a ready-made setup under Other radio (no CAT; VOX for
  digital modes).
- **Under the hood:** the Settings dialog, spots table, map and logbook moved out of main.ts into their own modules
  (src/ui/settingsdialog.ts, spotstable.ts, mappane.ts, logbookpane.ts). No change in behaviour.
- **Contestia** (built in, next to Olivia), and a **bridge to fldigi** for all its other modes (MFSK, DominoEX, THOR,
  Throb, MT63, Hell variants…): pick fldigi… on the Digital screen; DitDahDeck shows the text, sends, picks the mode
  and carrier, and can key the radio while fldigi transmits.
- **Supply voltage on the G90 and QMX, where possible:** neither radio documents a way to read it over CAT, so
  DitDahDeck asks once when it connects (read-only) and shows the voltage only if the radio answers. Icom radios show it too.
- **WSPR Type 2 and 3 messages:** the beacon can send calls with a prefix or suffix (K7STY/P) and 6-character grids,
  alternating messages as WSJT-X does, and the decoder reads them (a call shown as `<...>` fills in once heard).
- **More radios:** Icom IC-7300, IC-705, IC-7610, IC-9700 and IC-7100 over CI-V (USB), and any radio **Hamlib
  rigctld** or **FLRig** drives, on this computer or over the network (network radios included). The Mac, Windows,
  Linux and Android apps can open plain TCP connections for this.
- **Band and mode presets** (Settings → Radio → Radio automation): settings applied when you change to a band, a
  mode, or both: power, preamp, attenuator, AGC, noise blanker, noise reduction, notches, and a tuner run. The
  closest match wins.
- **Decoded messages on the FT8/FT4 waterfall (option).** In the waterfall's look menu: each decode written
  vertically at its audio frequency inside the slot it was heard in, CQs in green and messages to you in red.
- **Activation summaries by outing or by UTC day.** A menu in the summary window: by outing (the default) keeps an
  activation that runs past 00:00 UTC together and splits two visits on one day (a gap of more than 3 hours);
  by UTC day matches how POTA counts.
- **Heard me on the map is shorter:** "126 heard you (PSK 126) · farthest VK7JJ 8,224 mi" on one line, cut with … on a
  narrow map; the full sentence is on hover.
- **Android: pick the USB sound card** (Settings → Advanced → Radio's USB sound card → Use) when two are plugged in,
  such as the radio's own and a Digirig on its DATA jack. The voice keyer now plays through Android's audio straight
  to the radio too, and USB device names no longer show trailing padding.
- **FT-710: Tune, RIT and XIT work.** The FT-710 starts its tuner with AC003 (DitDahDeck sent AC002, which it
  ignores), so the Rig panel's Tune button and tuning on a band change now work. RIT and XIT use the clarifier's
  RX/TX switches (the FT-710 has no RT/XT commands), so the Clarifier offset now takes effect when either is on.
- **Android: the radio's audio goes through Android's own audio system.** With a USB sound card (the FT-710's, a
  Digirig, a QMX…), DitDahDeck now records and transmits through Android instead of the web engine inside the app.
  The web engine kept a sound output running to the radio even while only listening, and the FT-710 dropped off
  the phone's USB every ~20 seconds with it. Transmit audio now goes straight to the radio's USB sound card, and
  only while transmitting. Other inputs (the phone's microphone, a headset) still use the web engine.
  Android scales USB audio by the media volume, so it's turned up to full while transmitting and put back after,
  and transmit audio is sent at 48 kHz. If the radio still reports transmitting after DitDahDeck un-keys it, it
  sends TX off again.
- **Android: Settings → Advanced → Radio's USB sound card (Check / Set to full).** Some radios' built-in USB sound
  chips (the FT-710's C-Media chip) start muted or very low, and a computer sets them but Android doesn't, so the
  radio keys up with no power. Check reads the chip's own playback volume and mute; Set to full unmutes it and
  turns it up.
  (Fixed in testing: reopening the radio audio after Set to full stopped the waterfall.)
- **FT8: clicking a callsign calls it when nothing's going on.** It only added the station to the Waiting list,
  which doesn't move until a QSO or CQ is under way, so the station was never called. During a QSO or CQ it still
  joins the Waiting list.
- **Android: reconnecting after a USB drop works.** Each reconnect attempt used to leave the old connection listening
  to the radio, so every reply arrived several times and the old connections kept reporting "Radio connection lost",
  which set off more reconnects and finally "The radio keeps disconnecting". Now only the newest connection hears the
  port, an old one closing late can't close the new one, and a failed attempt lets go of the port.
- **Android: one connection at a time.** Plugging the radio in while DitDahDeck was already reconnecting could open
  two connections, leaving one polling a closed port ("Port not open" every few seconds).
- **FT8 keeps your audio choice after a reconnect.** The radio's sound card comes back a moment after its serial port;
  FT8 used to switch to the phone's microphone for good. Now it listens on the default input only until the radio's
  audio reappears, then switches back by itself.
- **Spot me / Re-spot:** the activation bar's button says **Spot me** until this activation has been spotted, and opens
  the spot window (frequency, mode and comment) for that first spot; then it becomes **Re-spot**. An empty frequency
  in the spot window now says so instead of doing nothing.
- **Schedules → Pick on map:** click where you'll set up and tick the references near it to activate (POTA, SOTA,
  WWFF and the rest, within about 10 km).
- **New map: OpenFreeMap.** The maps now come from OpenFreeMap (OpenStreetMap data, drawn sharp at every zoom), which
  allows saving areas for use without signal. **Save map for offline** in a schedule saves about 8 km around the
  place; **Save maps for offline** in a trip saves around each stop (in parts if there are many). Saved maps are
  listed in Settings → Advanced → Offline (field) use and deleted a week after the activation or trip. A custom tile server still works, and
  devices without WebGL fall back to OpenStreetMap's tiles (never downloaded ahead).
- **Logbook ⋯ menu** is grouped (Get QSOs, Save and send, Review), fits the window, shows the Selected items only when
  something is selected, and has the Clear items last, in red. "Clear imported history" is now **Clear imported
  logs**, and the duplicate Statistics item is gone (it's the **Stats** button).
- **Toolbar** buttons are grouped with dividers (views, operating, planning). Layout editing can move or hide the
  dividers like any button.
- **Phone:** **Pocket lock** is first in More, and there's a lock button on the Activate screen.
- The Activate screen's call box hint is shorter, so it isn't cut off.
- **More for maps:** **Save map here** on the Activate page (under What I'm activating) saves the map around where
  you are; saved maps are outlined (dashed) on the main map; **Map style** (Settings → Display → Map): Dark (a
  brighter blue-grey than OpenFreeMap's own), Fiord, Liberty (colour, terrain), Liberty dimmed, Bright or Light. Saved maps are now in Settings → Advanced → Offline (field) use.
- **Logbook filters** fold away behind **Filters ▾** when the logbook is narrow (beside the map), showing how many are
  set, so the list has room.
- **Phone Activate screen:** Schedules, Spot me and the lock stay in the header; Help, Trips, Spots and Return are
  under ⋯.
- **Transmit (PTT)** in Settings → Radio: a CAT command (as before), VOX (a SignaLink), or the RTS or DTR line of
  the CAT port or of another port (a Digirig's PTT). **Test PTT** checks it.
- **CAT port DTR / RTS** in Settings → Radio: held off by default (some radios and interfaces transmit when one is
  on), on for the (tr)uSDX's DTR as it needs, or held on for an interface that takes power from a line.
- **CW keying on the CAT port's DTR or RTS** (the QMX's "Key from USB DTR"), as well as on a second port. CW keying
  and PTT can share one second port (CW on one line, PTT on the other).
- **Recommended power per mode** is filled in when you first set up the FT-710 or G90 (full power for SSB and CW,
  about half for FT8 and the other continuous modes, the AM limit, 5 W for WSPR), and **Use recommended powers**
  puts them back.
- **Schedules** looks better: each plan in the list has its date, program colour and whether it's posted; the plan
  itself has a coloured header with its references, place, distance and time, and the band forecast in colour.
- The toolbar's ☀︎ (Sunlight mode) button is an icon again, like the others.
- **Fix: FT-710 power out read high** (48 W shown for 38 W out): the PO meter isn't linear, and is now converted with
  Hamlib's FT-710 calibration. SWR uses Hamlib's calibration too.
- **Fix: activation summaries showing 0 QSOs.** Summaries are now worked out from your log (one per UTC day and set
  of references, like the logbook), so every activation is listed with its real count. The Summary button with no QSOs
  yet shows your last activation instead of saving an empty one.
- The band activity table under the map can be turned off (Settings → Display → Map → Band activity table).
- **Settings → Events** is a tidy list (icon, name, dates, how many worked, On); click an event to edit its stations,
  dates, goal and alert in a window.
- **PARC:** only your own PARC API key is used (PARC issues personal keys; none is built into the app), and when PARC
  refuses a spot you see PARC's own reason.
- **Windows and Linux** show a one-time notice that these versions are new and untested.

## 1.0.0-beta.2
- **Fix: sync could wipe imported logs.** A device with no imported logs (from other apps' ADIF files) could replace
  another device's when it synced. Imported logs now sync contact by contact like the main log, so nothing is lost
  because one device has none, and the same file imported on two devices isn't doubled.
  **Sync & backup → Recover imported logs…** brings back ones an earlier sync removed, from the copies Google Drive keeps
  for about 30 days.
- **Download from QRZ, LoTW, Club Log…** (Logbook ⋯): your QSOs from those online logbooks come in as imported logs
  (and sync to your other devices).
- **Tiles on the Air:** send tile activations to Tiles from Activation log files (with distance, elevation, carried
  weight and bonuses), using the API key from your Tiles Profile. Self-spots for Tiles now go straight to Tiles with
  your spot PIN, so a Spothole key isn't needed for them, and QRT clears them.
- **Windows and Linux apps (untested so far):** a Windows installer (x64 and ARM) and Linux AppImage and .deb (x64, and ARM64 for a
  Raspberry Pi 4/5). Settings → Display → **Check this computer…** finds the radio's port and, on Linux, tells you
  if you need to join the dialout group to open it.
- **PARC Community** (parc-community.com): with your own PARC API key, self-spots and QRT go straight to PARC, and
  PARC activation logs upload from Activation log files. PARC spots were already in the spot list.
- **Anonymous usage statistics** (asked once, when the app first opens): a short report once a day, with no
  callsign, grid or log in it, so we can see which radios and features are used. See or change it in Settings →
  Advanced → Usage statistics. The totals, and download counts, are on the new **Numbers** page of the website.
- A device's first sync now joins what's in Drive: its settings don't overwrite your other devices' with defaults.
- Sync waits until the whole log has loaded, and clearing the log or imported logs warns that it reaches your other
  devices.

## 1.0.0-beta.1
The first public beta.
- Mac: one download for Apple silicon and Intel Macs.
- Update notices come from ditdahdeck.com and understand betas (beta.2 is newer than beta.1, and 1.0.0 newer than both).
- Settings: Sync & backup has its own page.
- Bug, feature and radio report forms on GitHub.

## 0.52.0
- **Sync between your devices** through a hidden folder in your own Google Drive: log (QSO by QSO, with edits and
  deletions), settings except radio and screen ones, and saved lists. Optional syncing of passwords and API keys,
  locked with your own passphrase. Needs the one-time Google setup in `docs/SYNC-SETUP.md` before it's switched on.
- **Settings file:** export and import your settings and saved lists, optionally with passwords (locked).

## 0.51.0
**Mac app**
- Menu bar with shortcuts for logging, spotting, connecting, bands, spots and every screen; Help → Keyboard
  Shortcuts lists them (the same shortcuts work with Ctrl in a browser). ⌘. stops all transmitting.
- Quitting, closing the window or the Mac going to sleep stops any transmission first.
- No App Nap or background slow-down while the radio is connected or a decoder is listening.
- Only one copy runs at a time; the window's size and place are remembered.
- Open ADIF files from Finder, the Dock or by dragging them onto the window.
- QSO count on the Dock icon, frequency and activation in the window title, notifications with Tune / Show,
  an optional menu bar mini view, and the theme can follow the Mac's light or dark appearance.
- First-run checks (radio serial port, microphone, TQSL), crash notice with a diagnostics report (nothing uploaded),
  About window with licence and credits.
- LoTW: signing uses the callsign certificate only; no password ever goes on TQSL's command line. Certificates with
  a password use the new **Sign in TQSL…**.
- Links only open web and email addresses outside the app, and the window can't be navigated away.
- Data moved from the old "RigDeck" folder and names to "DitDahDeck" (copied once; the old folder is kept).

**Everywhere**
- Schedules, the trip planner and the WSPR decoder load when first used (faster start).
- Vite 8, TypeScript 7, satellite.js 7, Capacitor 9.2.1.

## 0.50.x
- Android: battery optimization prompt, volume keys and headset button (tune or PTT), touch tuning and a frequency
  number pad, pocket lock, log backups with Google backup and restore, update notices, Quick Settings tiles,
  connecting when the radio is plugged in, wallpaper colours, foldable and tablet layouts.
- Saving several files checks their names first and shows what each file is for.
