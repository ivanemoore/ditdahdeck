# QA test list

Every problem found in DitDahDeck, whether in a code review, by a tester or on the air, gets a test on this list:
the check that would have caught it. The list grows into a full QA suite, and a problem that's been fixed once
can't come back unnoticed.

**Adding a test:** when an issue is found, add a row in the right section saying what's checked, how (the
automated test file, or manual steps when it needs a radio, a phone or your eyes), and what it caught, with the
month. Automate it whenever possible: a unit test in `tests/` (picked up by `npm test` automatically), a check in
`tests/browser.ts`, or a scene in `tests/layout.ts`. Write manual steps so someone else could follow them.

## Running the tests

| Command | What it runs | When |
|---|---|---|
| `npm test` | Every unit test file in `tests/` | Before every commit (CI runs it on every push) |
| `npm run build`, then `npm run test:browser` | The app in a real browser: setup, logging, settings, Digital modes, CW keying, Hound, JS8… | Before every push (CI) |
| `npm run build`, then `npm run test:layout` | Desktop, tablet and phone sizes, with the draggable borders at their extremes: nothing covers a control, and nothing scrolls sideways | Before every push (CI) |
| `npm run build`, then `npm run test:macfit` (on Linux: `xvfb-run -a npm run test:macfit`) | The desktop app itself (Electron) at Mac window sizes (1024 × 700, 1280 × 800, 1470 × 920): every screen and window checked for cut-off text and menus, wrapped button labels, windows off the screen and controls off the edge. About 15 minutes | Before a release, and after changing a window or the Mac app. Not in CI (it needs the desktop app) |
| `npm run build`, then `npm run test:androidfit` | The app at Android sizes in Chromium (Android's WebView engine) with a touch screen: a small phone (360 × 780), a Pixel (412 × 915), a phone on its side, an opened foldable and a tablet. Every tab, Digital mode, Settings page and window on the phones, the main screens on the others, checked like macfit plus buttons under 28 px on a phone. About 8 minutes | Before a release, and after changing anything a phone shows. Not in CI |
| `npm run build`, then `npm run shots -- /tmp/shots` | Makes the How-To and store screenshots (Activate, Trips, Schedules, JS8, phone) with made-up spots, routes and weather; nothing real is reached | When a screen in the How-To changes: look them over, then copy them into `docs/howto/` or `docs/store/screenshots/` |
| The **Manual** rows below | On the bench or on the air | Before a release, and after changing that area |

Set `CHROMIUM_PATH` to use an installed Chrome for the browser tests. `LAYOUT_SHOTS=/some/folder npm run
test:layout` also saves a screenshot of every layout scene to look over.

`npm run test:macfit` saves a picture of every screen at every size to `/tmp/macfit` (or the folder you name after
`--`: `npm run test:macfit -- ~/Desktop/macfit`). `SCENES=settings-display,digi-RTTY npm run test:macfit` checks only
those screens (the names are in `tests/macfit.ts`). It starts its own copy of the app with a fresh profile, so your
settings and log are never touched. `npm run test:androidfit` works the same way (pictures in `/tmp/androidfit`,
scene names in `tests/androidfit.ts`). `SHOTS=trip,schedules npm run shots -- /tmp/shots` makes only those
screenshots (the names are `js8`, `activate`, `trip` and `schedules`).

## Layout and display

| Check | How | Caught |
|---|---|---|
| With the logbook below the map, the map stays inside its share: the logbook's header, filters and column headings are never covered, at any border position | `tests/layout.ts` (map + logbook scenes, map share 15% and 85%, main screen and FT8) | Dec 2026: the map (200 px minimum) and the band activity table spilled over the logbook's menu when the map's share was dragged small |
| Side by side, the map's band activity table doesn't run under the logbook | `tests/layout.ts` (side-by-side scene) | Dec 2026: found by the layout test itself; same fix |
| Phone: the map pane never runs under the log bar or the bottom tabs, even with a height dragged on a bigger screen | `tests/layout.ts` (phone, pane dragged to 2000 px) | Dec 2026: the map ran under the tabs after the phone turned |
| Phone: no row of controls runs off the right edge (the screen never slides sideways into black space) | `tests/layout.ts` (phone FT8, RTTY, WSPR, JS8, CW) | Dec 2026: the WSPR row was wider than the screen |
| Every "Settings → Page → Section" in the guide, docs, website and the app's messages exists, with the section on that page | `tests/settingspaths.ts` | Dec 2026 review: "Settings → Radio → Waterfall strip" (on Display), "Settings → Events" and "Settings → Spot list" (under Spots & alerts), "Tuning and power per mode" (shown as Automation) |
| Phone turned sideways (915 × 412): every control can be reached (the page scrolls), nothing covers the log bar, the rig bar fits | `tests/layout.ts` (phone landscape scenes, "every control can be reached") | Dec 2026 Android review: one spot row, Band activity / Activate buttons / CW log bar out of reach, keyboard modes over the log bar, PTT and the clock off the edge |
| Tablet upright (800 × 1280): the map / logbook pane goes across the top at full width | `tests/layout.ts` ("layout as designed") | Dec 2026 Android review: a 300 px strip with map and logbook at ~150 px each |
| Small phone (360 × 740): the Digital icon row and the Working line stay on one row; controls under the bottom tabs can be scrolled clear | `tests/layout.ts` (small phone scenes) | Dec 2026 Android review |
| **Manual:** on a real phone and tablet, both ways round: the spot list, Activate, Digital (FT8 and a keyboard mode), CW, the logbook and Settings; tap the small buttons with a finger | By hand | Dec 2026 Android review |
| Every Settings heading is on a page, in the right place, and phone-only / desktop-only sections only show where they apply | `tests/settingsplaces.ts` | Dec 2026: JS8 under Advanced, the CAT traffic log inside Display → Map, an empty Desktop app heading on phones |
| Feld Hell is readable: noise doesn't paint the page, text comes out whole | `tests/hell.ts` (decode accuracy at 8 and 48 kHz). **Manual:** receive Feld Hell next to fldigi and compare the page | Dec 2026: grey snow over the page, text squashed or too big |
| The keyboard-mode waterfall keeps the noise dark, and the FT8/FT4 waterfall still shows weak traces | **Manual:** compare RTTY and FT8 waterfalls on a busy band | Dec 2026: the noise gate was first applied to FT8 too, hiding weak signals |

## Documentation and website

| Check | How | Caught |
|---|---|---|
| Statements that have gone out of date don't come back (each one found is added as a pattern) | `tests/staleclaims.ts` | Dec 2026 review: the download page still said Linux radio audio wasn't confirmed; the README still said Windows hadn't been run |
| Settings paths in the guide, docs, website and app point somewhere real | `tests/settingspaths.ts` | Dec 2026 review (see Layout and display) |
| **Manual:** before a release, open the website's download page and the guide, and check that what they say about each platform and radio matches what's been confirmed | By eye | Dec 2026 |

## PARC

| Check | How | Caught |
|---|---|---|
| While PARC's API is switched off: the key is hidden in Settings, isn't used for spots, and PARC logs are saved for upload on PARC's site | `tests/parc.ts`, `tests/browser.ts` | Dec 2026: switched off until PARC agrees |

## Keyboard modes (PSK, RTTY, Olivia, Feld Hell)

| Check | How | Caught |
|---|---|---|
| Answer, Exch and 73 never send a placeholder; with the call box empty they ask for the call | `tests/caller.ts` | Dec 2026: "{CALL}" went out ("?CALL?" in RTTY and Feld Hell) |
| A station calling you goes in the call box; after Log empties it, the same caller isn't put back | `tests/caller.ts` | Dec 2026 review: the logged caller came straight back |
| A garbled copy of the caller's call ("DE W7TY W7RTY") doesn't win, and a cleaner copy corrects it | `tests/caller.ts` | Dec 2026 review: W7TY went in the call box (seen while taking a screenshot) |
| The exchange uses your first name and theirs, calls in capitals | `tests/caller.ts` | Dec 2026: "name op" instead of your name |
| RTTY decodes from radio audio inside the Digital screen | `tests/browser.ts`, `tests/rtty.ts` | |

## FT8 / FT4

| Check | How | Caught |
|---|---|---|
| A QSO with a station on several programs (PARC + POTA) counts each reference for its own program: no NEW PARK for a park worked that way; ADIF carries POTA_REF and SIG; reading it back keeps both | `tests/theiracts.ts` | Dec 2026 (K7STY): KG5EHL logged as PARC US-MS-2539,US-2539 still showed NEW PARK for US-2539 |
| Changing band on SSB/CW, then Digital, stays on the new band | `tests/browser.ts` ("Digital after changing band in CW…") | Dec 2026: went back to the band Digital was last used on |
| Leaving Digital while hunting asks; Keep it running leaves frequency and mode alone; Halt stops it; nothing running switches without asking | `tests/browser.ts` ("switching to SSB while hunting asks first"…) | Dec 2026: the switch retuned the radio under a running CQ/hunt |
| **Manual:** keep FT8 running in the background, then tune away / press PTT / send CW: each stops FT8 first | On the bench (dummy load) | Dec 2026 |
| Band activity Match my Custom hunt shows only what the hunt would answer, and stations calling you | `tests/browser.ts` | Dec 2026 (new) |
| Band activity history by time or decodes; the newest slot always stays | `tests/bandkeep.ts`, `tests/browser.ts` ("older than 5 minutes are dropped") | Dec 2026 (new) |
| The transmit audio lasts the full message at every sample rate (12.6 s FT8, 5 s FT4) | `tests/ft8wave.ts` | Dec 2026: Android played FT8 four times too fast at 48 kHz (3 s, then PTT off) |
| Hunting new references: an activator worked earlier today who is now at a new park is called again; at a park already worked, not | `tests/customhunt.ts` | Dec 2026 review: being worked today on the band ruled them out |
| Custom hunt rules: lists, new DXCC/grids, SNR, worked-on-band, and New references (a station worked before at a new park still counts; a park already worked doesn't; the program choice applies) | `tests/customhunt.ts` | Dec 2026: New references added to Custom… |
| **Manual:** a complete FT8 and FT4 QSO from the phone and from each computer, logged, uploaded and synced | On the air | Dec 2026 (the 48 kHz bug) |

## CW

| Check | How | Caught |
|---|---|---|
| Keyboard CW through the radio's own keyer isn't cut off by a TX off while it sends | `tests/browser.ts` ("keyboard CW isn't cut off…", simulated FT-710) | Dec 2026: TX0 a second after KY cut the FT-710's message off |
| CW by audio tone plays one copy of the message (no local sidetone into the same sound card) | **Manual:** CW by tone with Local sidetone on; listen on a second receiver for one clean signal | Dec 2026: two overlapping copies went out |
| **Manual:** keyboard CW from each radio, decoded on another radio | On the bench (dummy load) | Dec 2026 |

## Radio control

| Check | How | Caught |
|---|---|---|
| Radio options left undefined don't replace the defaults; polling stays under 200 commands a second | `tests/radioopts.ts` | Dec 2026: hundreds of commands a second since beta.4 (CW starved, USB audio and USB dropping) |
| FT-710 break-in delay is read and set as the radio's step code | `tests/radioopts.ts` | Dec 2026: 200 ms showed as "4 ms" |
| **Manual:** when something worked in an earlier build, compare against that build's code before blaming the radio, cables or other programs | Process | Dec 2026: a regression was first put down to the antenna and other programs |

| CAT log: repeated polls hidden, key and un-key (TX0 / TX1 / RX, Icom 1C 00) always shown | `tests/catlog.ts` | Jan 2027 (K7STY's diagnostics: TX1 at 01:15 on 14.080 with no TX0 after it, though the radio stopped on time) |
| Rotator: bearings short and long path from grids, GS-232 replies, rotctld and GS-232 commands; in the app, the simulated rotctld turns to 30° from the heading menu | `tests/rotator.ts`, `tests/browser.ts` | Jan 2027 (new) |
| **Manual:** with rotctld (e.g. `rotctld -m 1` dummy, then a real rotator) and a GS-232 controller: Turn, Point beam from a callsign card, Follow on a spot click, Stop | rotator | Jan 2027 |
| Rotator "turning to" ends at 0° from 359° (the short way round); rotator and QSO recording settings stay on their device (not synced) | `tests/rotator.ts` | Jan 2027 (review: a phone would have tried the shack's rotctld) |
| **Manual:** rotctld not running at start-up: one line in the log, no error; unplug a GS-232 interface: "The rotator connection closed" and the heading button goes | rotator | Jan 2027 (review) |
| A Settings box changed before the window has been opened saves nothing else (the form is empty until filled); no callsign doesn't crash the activation strip | `tests/browser.ts`, `tests/callbook.ts` | Jan 2027 (review: clicking the thunderstorm box from outside the window cleared the callsign and threw two errors) |
| Mac and Android fit: a busy logbook (36 QSOs, a long logbook name, filters open, two selected) in the SSB and Digital layouts; controls cut off by a pane that hides its overflow are reported (that clipping used to count as scrolling) | `tests/macfit.ts`, `tests/androidfit.ts`, `tests/fitcheck.ts` | Jan 2027 (K7STY, Mac: the logbook's ⋯ menu and Filters off the right edge; a phone on its side cut off the Logbook box too) |
| Re-spot with changes: the Band box follows the frequency; once spotted, ▾ opens the window as Re-spot filled in from the last spot; Band 40 m in CW fills 7030; the spot sends the new frequency, mode and comment (POTA API mocked, N0CALL) | `tests/browser.ts`, `tests/spotform.ts` | Jan 2027 (K7STY's request) |
| FT8: click a station's report (QSO), click another caller (the first is set aside), the first's RR73 arrives: logged while busy with the second | `tests/browser.ts` | Jan 2027 (K7STY: W3ALT's late RR73 got a 73 but no log; fails on the old code) |
| Tune at the lowest power: power back only after no transmitting for 2 s and a fresh answer from the radio; a radio that stops answering, or a tune that fails to start, leaves it low with a message | `tests/tunepower.ts` | Jan 2027 (K7STY's diagnostics: PC100 one second after AC003; the radio then didn't answer for two minutes) |
| A sound card the system cuts off: three times in a minute gives the reason (not the default input: choose it in System Settings → Sound → Input; the default already: the cable), four stops reopening, Reopen audio clears it | `tests/inputflap.ts` | Jan 2027 (K7STY's diagnostics: the FT-710's audio cut off every 3 s while the Mac's default input was the microphone; FT8 had no waterfall. Fixed by choosing USB Audio Device as the Mac's input) |
| **Manual (Mac):** set the Mac's input to the built-in microphone, start FT8 on the radio's card: the No audio bar names the problem within a minute; set the input to the radio's card, Reopen audio: the waterfall runs | bench | Jan 2027 |
| World Radio League: their references each with their own program (PARC not sent as POTA); a reference WRL doesn't know is left off once and the upload says so; other refusals aren't retried | `tests/wrlrefs.ts` | Jan 2027 (K7STY's diagnostics: eight QSOs refused every 10 minutes, "Unknown activity reference US-FL-8369") |
| No dialog page scrolls sideways (Mac, Android fit checks) | `tests/fitcheck.ts` | Jan 2027 (Mac review: Settings → Spots and Display scrolled sideways; fails on the old stylesheet) |
| Every keyboard shortcut in the list is in the Mac menu bar and handled by the app | `tests/menushortcuts.ts` | Jan 2027 (Mac review: View had Digital ⌘7 but no SSB or CW) |
| **Manual (Mac app):** View → SSB / CW / Digital (⌘8 / ⌘9 / ⌘7) switch the screen and radio as clicking them does | Mac | Jan 2027 |
| Every Settings checkbox uses a layout the stylesheet has (no unstyled classes) | `tests/settingscheckboxes.ts` | Jan 2027 (review: four new checkboxes sat alone mid-line, their words underneath) |
| "Settings → …" paths in the Unreleased part of the changelog are checked too; names moved out of Settings ("What I'm activating") fail | `tests/settingspaths.ts` | Jan 2027 (review: the changelog was never checked, and "Settings → Station → What I'm activating" passed) |
| The rotator menu is narrow and above the map's controls; the thunderstorm setting is in Settings and shows what's saved | `tests/browser.ts` | Jan 2027 (review: the menu stretched across the window with the map's zoom buttons showing through) |
| **Manual:** Thunderstorm warning shown, then empty "What I'm activating": the bar goes at the next check | app | Jan 2027 (review: it stayed) |
| Thunderstorm warning: thunder codes now or within two hours, NWS warnings before watches, never claims a strike; in the app, off does nothing, on while activating shows the forecast warning, OK hides it | `tests/thunder.ts`, `tests/browser.ts` | Jan 2027 (new) |

## Audio

| Check | How | Caught |
|---|---|---|
| QSO recordings: the ring keeps the last seconds at 8 kHz from 48 and 44.1 kHz, the WAV header is right, the oldest recordings go first past the limit | `tests/qsoaudio.ts` | Jan 2027 (new) |
| **Manual:** recordings at 1 min, change to 2 min, wait 2 min, log: the recording is 2 min long (the buffer is rebuilt) | radio | Jan 2027 (review: it stayed 65 s) |
| **Manual (Android):** a recording's Save opens the share sheet (Files, Drive) and the WAV plays from there | phone | Jan 2027 (review: download links do nothing in the app) |
| **Manual:** Edit QSO with My grid "DM4" says it isn't a grid and saves the rest; Fill in missing details with nothing found adds no Undo step | app | Jan 2027 (review) |
| **Manual:** recordings on, log an SSB QSO after a minute of receive: ▶ in the logbook plays it, Save gives a WAV; FT8 QSOs get none | radio | Jan 2027 |
| **Manual:** start the Mac app with the FT-710's USB audio as the input and watch for 5 minutes: no drop-outs, no "audio reopened" lines in the log | On the bench | Dec 2026: a change to move off the default input made the FT-710's audio drop every 1–2 s (reverted) |
| Starting with the radio off logs "The radio's sound card isn't connected…" as a note, not an error | `tests/micfallback.ts` | Dec 2026: shown as an error in the Mac diagnostics |
| The Waterfall strip starts with the selected frequency (JS8 TX offset, receiver, CW pitch) centred; zoom steps; kept over the audio when not centring | `tests/wfzoom.ts`; browser test (JS8 + zooms, look menu remembers it) | Dec 2026: JS8 at 300 Hz sat at the left edge |
| WSPR starts zoomed in on 1400–1600 Hz; a click on the waterfall sets the transmit offset (kept inside the window); each mode keeps its own zoom | browser test (WSPR) | Dec 2026: WSPR's 200 Hz was a sliver of the waterfall and clicks did nothing |
| One waterfall look button on the Digital screen when the strip is inside it (JS8, PSK…) | browser test (JS8: one look button); `tests/wfzoom.ts` | Dec 2026: two palette buttons on JS8 |
| A warning appears when listening on a computer's or phone's own microphone | **Manual:** pick the built-in microphone and check the CAT traffic log | Dec 2026 |

## Uploads, network and services

| Check | How | Caught |
|---|---|---|
| The PSK Reporter receiver call goes up in capitals | `tests/pskreporter.ts` | Dec 2026 |
| Upload failures stay on screen with the reason per service; an unreachable service is skipped after 3 tries; "Hold for review" holds every service | **Manual:** turn the network off and Upload pending (to automate: a unit test with a mocked network) | Dec 2026: failures went by in a flash; hold only applied to QRZ |
| **Manual:** spots, references and uploads on a network with broken IPv6 (desktop) | On a Linux machine | Dec 2026: Node's fetch timed out after 10 s; now Chromium's network stack |

## Platforms

| Check | How | Caught |
|---|---|---|
| Transmit privileges: band edges in each region; US Technician / General / Extra CW, data and phone segments | `tests/privileges.ts`; browser test (a Technician pressing CQ on 20 m FT8 is asked, and no doesn't transmit) | Dec 2026: asked for |
| Band pickers leave out bands that aren't amateur bands in your region (1.25 m in Region 1) | `tests/privileges.ts`; browser test (Region 1 grid) | Dec 2026 review |
| **Manual:** Heard me on, switch the pane to the band map (or the phone to another tab) for 3+ minutes: no PSK Reporter / RBN requests in the network log; back to the map: it refreshes at once | DevTools network log | Dec 2026 review: it polled every minute with the map hidden |
| The waterfall strip's bar stays on one line in RTTY/PSK/JS8 at 1400 px (the − + ◎ and look buttons don't wrap) | **Manual / screenshot** (`tests/shots.ts` renders JS8) | Dec 2026 review: RTTY's hint pushed them onto a second line |
| Activate: a spotted call shows "On the air" with Use spot, which fills one row per program; + Program / ✕; the QSO logs every reference with its program and reopens as the same rows | browser test; `tests/theirrefs.ts` | Dec 2026: asked for |
| A POTA + PARC n-fer spotted as several spots: Use spot fills both programs and every reference (merged as in the spot list; PARC refs known by format) | `tests/theirrefs.ts` | Dec 2026: N4CRP's 6 refs showed as 1 |
| Clearing the call clears their programs/refs; another call clears refs from the previous call's spot | browser test | Dec 2026: asked for |
| Radio profiles: switch inside Settings (it stays open, shows the new radio and its powers); Default TX power and Ask above follow the profile | browser test | Dec 2026: asked for |
| More than one logbook: a new QSO goes into the one being logged into; Showing filters; Move selected; delete keeps the QSOs | browser test; `tests/logbooks2.ts` | Dec 2026: asked for |
| Event and contest wrap-up: due once, only with QSOs in it; figures (bands, modes, places, best hour) | `tests/wrapup.ts` | Dec 2026: asked for |
| Program information for every activatable program; ⓘ opens it | `tests/proginfo.ts`; browser test | Dec 2026: asked for |
| References new on a band and mode (worked, but not on this band in this mode group) | `tests/refbandmode.ts` | Dec 2026: asked for |
| Hunted lists for other programs: references picked out of an export by format | `tests/huntedrefs.ts` | Dec 2026: asked for |
| HamQTH, Wavelog and Ham365 uploads: request shape, dupes, refused keys, https only | `tests/morelogbooks.ts` (mocked) | Dec 2026: asked for |
| MY_RIG / MY_ANTENNA saved with each QSO and in ADIF; the activation antenna only while activating | `tests/station.ts`; browser test | Dec 2026: asked for |
| Clock check: the error window from whole-second Date headers; warns only when surely more than a second off | `tests/clock.ts` | Dec 2026: asked for |
| Spots outside your privileges faded with the reason, and hidden on request; band map privilege ranges | `tests/spotpriv.ts`; browser test | Dec 2026: asked for |
| Click the frequency to type one (Enter tunes, Esc leaves it); ⚠ beside the frequency outside privileges | browser test | Dec 2026: asked for |
| Digital modes the radio can't use greyed out (QMX: no PSK/Hell) | `tests/abilities.ts`; browser test | Dec 2026: asked for |
| JS8 Band activity by time: oldest first | browser test | Dec 2026: asked for |
| The un-key command per radio (Android transmit watchdog) | `tests/unkey.ts`; on a phone: pending (needs an Android build) | Dec 2026: asked for |
| Phone Digital screen: the jump bar doesn't cover controls | `tests/layout.ts` | Dec 2026: a floating ↑ button covered the log bar in the layout test |
| Nearby: + Add keeps you on Nearby and lists what's set; ✕ takes one off; Schedules and Trips open inside their tabs; no "What can I activate here?" on Log | browser test | Dec 2026: asked for |
| The selected Activate tab's text is black or white on the highlight (readable on a light accent) | browser test; `tests/inkcolors.ts` | Dec 2026: white on light blue was hard to read |
| Default TX power fills Activate's TX power with no radio; the radio's reading wins when connected | browser test | Dec 2026: asked for |
| Android FCC: the built file is read in pieces at the offsets JavaScript sends (an Integer, which Capacitor's getLong ignores) | `tests/fccandroid.ts` (javac) | Dec 2026: "offset is out of bounds" on the phone |
| SSB / CW / Digital switch: shows where you are, one click switches, arrow keys move it; the menu still works | browser test | Dec 2026: asked for |
| Activate tabs: opens on Log; Nearby lists references around the grid with the current one marked; Add (n-fer) adds it and goes back to Log; the tab comes back | browser test; `tests/actnearby.ts` (program links, history, buttons) | Dec 2026: asked for |
| **Manual:** Activate on a 390–412 px phone: call, reports and Log fit on the first screen with the calls waiting just below; More fields unfolds the rest | `tests/shots.ts` renders it | Dec 2026: asked for |
| A waterfall click right after switching to RTTY lands on the centred frequency (the view is worked out before the click is turned into a frequency) | browser test (RTTY decodes: clicks the middle at once) | Dec 2026: the RTTY browser test failed now and then on GitHub (Dependabot minimatch PR) |
| How-to and store screenshots match the app | `npm run shots` regenerates JS8 (desktop and phone), Activate, Trips and Schedules; check the others after UI changes | Dec 2026 review: band label, duplicate look button and the strip bar were out of date |
| Waterfall scale labels never overlap (edge labels clamped on screen skip a neighbour they'd hit) | **Manual / screenshot:** JS8 on a 390 px phone with the waterfall centred | Dec 2026 review: "14077.514078.0" at the left edge |
| The band menu in the rig bar shows the whole "20m · 14.074"; the Digital icon row fits one line on a 390 px phone | **Manual / screenshot** at 1400 px and 390 px | Dec 2026 review |
| FT8: calling a busy station with someone else in the line works them meanwhile; the busy one waits at the front, marked busy | browser test (FT8 busy + line) | Dec 2026: asked for |
| Each IARU region: the region from the grid; every digital frequency inside that region's allocation; PSK/RTTY/Olivia/Hell below phone in Regions 1 and 3; spots from other regions keep their band | `tests/region.ts` | Dec 2026: asked for (40 m PSK/RTTY were US-only frequencies; 60 m WSPR was outside the US channels) |
| Not-worked grids hidden at a wide zoom: a ? by Heard me with the note on hover, nothing over the map | browser test | Dec 2026: the note across the map was too big |
| Heard me (on/off and its time window) comes back after a restart | browser test (comes back as you left it) | Dec 2026: asked for |
| A single rejected poll ("Radio rejected TX;") is a note; three in a row is an error, then about once a minute | `tests/pollfail.ts` | Dec 2026: one TX; rejected while the FT-710 changed power/frequency for WSPR showed as an error |
| Android plugin listeners work whether Capacitor's addListener returns the handle or a Promise; nothing chains `.catch` onto addListener | `tests/pluginlisten.ts` | Dec 2026: Android FCC download failed with "addListener(...).catch is not a function" |
| Packaging refuses to run without a built dist/ (or one from another version) | `scripts/check-dist.cjs` (electron-builder beforePack) | Dec 2026: a local Linux build had a blank window (dist/index.html not in the package) |
| Desktop main process: every call from the page has a handler; TCP (rigctld / FLRig / fldigi) opens, sends, receives and closes; the Google sign-in file reads encrypted (async safeStorage) and in plain text | `tests/electronmain.ts` (main.cjs with a stand-in Electron) | Dec 2026 Mac review: tcp-open used `net` without loading it (TCP never worked on the desktop); FLRig confirmed on the air Dec 27 |
| Windows: the app identity (notifications) matches the installer's appId; an .adi on the command line at start-up is opened | `tests/electronmain.ts` | Dec 2026 Windows review |
| Windows laptop screens (1366 × 768, 1920 × 1080 at 150 %): spot table fits, Log on the first row of the log bar | `tests/layout.ts` (Windows scenes) | Dec 2026 Windows review: Log wrapped onto its own row |
| **Manual:** on Windows: a spot alert shows as a notification; double-clicking an .adi with the app closed imports it; tray left click shows the window; the frequency uses Cascadia Mono / Consolas, not Courier; the firewall prompt (allow on Private) | On Windows | Dec 2026 Windows review |
| The download page and guide don't call Windows or Linux untested or new | `tests/staleclaims.ts` | Dec 2026: site.js still added "untested ·" to the Windows and Linux buttons |
| Linux: an .adi passed as a file:// address (a desktop's %U), with a space in the name, opens as a file path | `tests/electronmain.ts` | Dec 2026 Linux review |
| Raspberry Pi displays (800 × 480, 1024 × 600): everything reachable; the spot list and Band activity keep a usable height | `tests/layout.ts` (Pi scenes, "layout as designed") | Dec 2026 Linux review: spot list a row tall under the CW panel, Band activity 83 px |
| **Manual:** on Linux (Ubuntu/GNOME and one other desktop): Open With → DitDahDeck imports an .adi; the tray icon with AppIndicator; the dialout check; FT8 transmit audio on PipeWire | On Linux | Dec 2026 Linux review |
| ⌘↓ / ⌘↑ / ⌘] / ⌘[ in a text box stay in the text and don't retune | `tests/browser.ts` | Dec 2026 Mac review |
| Mac window sizes: small window (1024 × 700) with CW, Split View (735 × 900), MacBook Air full screen | `tests/layout.ts` (Mac scenes; spot table fits beside the map) | Dec 2026 Mac review: map over the band table, Log/Hide under the map |
| **Manual:** on a Mac: first Listen asks for the microphone; the local network prompt appears for PoLo / rigctld / fldigi on another machine; no safeStorage warning in Terminal at start-up; Drive sync still signed in after updating | On the Mac (safeStorage and Drive sync passed Dec 27) | Dec 2026 Mac review |
| **Manual:** Linux: CAT, FT8 receive and transmit, uploads, with the user in the dialout group | On the air | Dec 2026 |
| **Manual:** Android: FT8, FT4, RTTY, PSK31, Olivia, JS8, Feld Hell and CW by tone heard by another station or PSK Reporter | On the air | Dec 2026 |
| Android: the update bar sends a Google Play copy to the Play Store, an .apk copy and the desktop to the download page | `tests/updatefrom.ts` | Dec 2026: Get it sent Play users to the GitHub .apk |
| **Manual:** Android from Play: when a newer version is out, Update in Play Store opens DitDahDeck in the Play Store app | On the phone | Dec 2026 |
| Android FCC database builder gives the same lines as the desktop one; the button shows on Android | `tests/fccandroid.ts` (javac) | Dec 2026: Download US database (FCC) missing on Android |
| Android FCC download sends an Accept-Language (Android adds Accept-Encoding by itself, and the FCC's server refuses that header alone) | `tests/fccandroid.ts` | Dec 2026 (K7STY, Android beta.9): FCC download failed: HTTP 403 |
| **Manual:** Android: Download US database (FCC) finishes, and a US call looks up offline in airplane mode | On the phone | Dec 2026 |
| FT8: answering a station that called you (hunting, or from the line of callers) doesn't start a CQ run when the QSO ends | `tests/ft8seq.ts` | Dec 2026: Hunt Custom started calling CQ after working W4DOU, who had called K7STY |
| Release notes → Blogger: nothing without the secrets, a draft by default, no repeat posts, secrets never logged | `tests/blogger.ts` | Dec 2026 (new) |
| Program names spelled one way (Tiles, not TILES) from Put in an activation, ADIF import and old saved logs; such QSOs show in the Tiles upload | `tests/programspell.ts` | Dec 2026: Put in an activation → Tiles saved TILES, so the QSOs couldn't be sent to Tiles on the Air |
| The update notice (version.json) follows published releases, not a version bump or a draft; publishing redeploys the site | `tests/sitedeploy.ts` | Dec 2026 review: bumping the version on main announced it before the download was out |
| Outdated statements: FCC database desktop-only, the repository private | `tests/staleclaims.ts` | Dec 2026 review |
| With no input chosen, the radio audio uses the radio's sound card, never the computer's microphone by itself; switches when the card appears | `tests/micfallback.ts` | Dec 2026 diagnostics: "Audio input ended by the system: MacBook Air Microphone" (the waterfall heard the room at start-up) |
| **Manual:** on the Mac, start with the radio off, then turn it on: nothing heard until then, then the radio's audio without touching Settings | On the Mac | Dec 2026 |
| The activation saved as TILES loads as Tiles | `tests/programspell.ts` | Dec 2026 diagnostics: activations still TILES DM43CF after beta.7 |
| The logbook filters, spot sort / band / search and the map's place come back after a restart; Reset layout clears them; adding the logbook beside the map keeps the pane width | `tests/browser.ts` | Dec 2026 (K7STY): layout and filters lost on quitting; the pane widened to 55% when the logbook was added |
| FT8: a station you're calling that answers someone else: wait for its 73 / CQ, then call again | `tests/browser.ts` | Dec 2026 (K7STY): kept calling W1AW/4FL over its QSO with 4Z9XX |
| The station you're working is placed on the map without a grid (spot, callbook, W1AW/4FL state suffix) | `tests/calllocation.ts` | Dec 2026 (K7STY): hunting W1AW/4FL showed nothing on the map |
| Menus stay inside a short window (open above, or scroll) | `tests/browser.ts` (1366 × 600) | Dec 2026 (K7STY): the Band activity filter menu ran off the bottom |
| Quitting leaves no audio errors; a rejected Yaesu command is named; repeated notes fold into one line | `tests/quitnoise.ts` | Dec 2026 diagnostics: 2 errors after quit + relaunch; "Radio rejected command" without the command; 120 lines of "No answer to IF;" |
| QSOs by mode in the usage report: counted where logged (not synced or imported copies), numbers only, cleared after each report; the server checks, adds up and totals them over 30 days | `tests/usage.ts`, `tests/statsserver.ts` | Dec 2026 (new) |
| Radio off and on: one reopen when the audio comes back; the same error kept once a minute | `tests/quitnoise.ts` | Dec 2026 diagnostics (K7STY powered the FT-710 off and on): 3 reopens, 3 × "No answer to IF;" in the errors |
| **Manual:** power the radio off and on while connected: it reconnects by itself, the error list shows the outage once | On the Mac | Dec 2026 (passed: reconnected) |
| JS8 heartbeat acknowledgement: JS8Call's wording in one frame, off unless set, heartbeats only (not CQs or your own), once per station in 10 minutes | `tests/js8.ts` | Dec 2026 (K7STY): heartbeats were never answered |
| **Manual:** with Acknowledge heartbeats on, a heartbeat heard gets "<call> HEARTBEAT SNR …" at the next cycle (seen by them, or on PSK Reporter / JS8Call) | On the air | Dec 2026 |
| **Bug:** HamQTH logbook, Wavelog / Cloudlog, Ham365 / HRDLOG.net and Confirmations sit in Settings → Accounts with the other logbook accounts (they had landed in the Activation log files dialog); every account field is inside the Settings dialog and every Settings heading has a page | `tests/settingsplace.ts` | Dec 2026 (K7STY): the four sections showed under Activation log files |
| **Bug:** the app started with an error (the CW contest bar reached the log bar before main.ts handed it over); the page loads with no page errors | `tests/browser.ts` (page errors are counted) | Dec 2026: caught before a build, after the push |
| New logbook for an activation takes several programs and references; named after all of them; found again by any of them | `tests/logbooks2.ts` | Dec 2026 (K7STY): only one program and reference |
| **Bug:** tick boxes in dialogs sit before their words on one line | **Manual** (screenshot of Logbooks… and New logbook) | Dec 2026 (K7STY): the box floated above its words |
| CW contest: contest keys on F1–F8, exchange and serial 001, fields hidden when off; dupes by band and mode since the start; presets from the calendar | `tests/browser.ts`, `tests/cwcontest.ts` | Dec 2026 |
| **Manual:** in contest mode, Enter on a call sends their call and the exchange, Enter again sends TU and logs with STX/SRX/CONTEST_ID, and Nr counts up | At the radio (dummy load) | Dec 2026 |
| JS8 messages: MSG and directed text kept, relays parsed (to the next hop), a message kept for a station listed, timed heartbeats only when on (≥10 min), idle and quiet | `tests/js8store.ts`, `tests/browser.ts` | Dec 2026 |
| Guided tours: offered in help, start, Next, Esc leaves, Resume comes back at the step | `tests/browser.ts` | Dec 2026 |
| Trips: nights on the way order the route, restart the times next morning, and are saved | `tests/tripnights.ts` | Dec 2026 |
| Licences: CA/UK/NZ privileges, UK power limits, US Pacific 40 m phone, split spots answerable | `tests/spotpriv.ts` | Dec 2026 (K7STY): 7.085 shown as outside for a US Extra on a NZ spot |
| **Bug:** a click anywhere on the frequency (dots and gaps too) opens the typing box with the focus; typing and Enter tunes; with no radio it says to connect | `tests/browser.ts` | Dec 2026 (K7STY): clicking the frequency didn't let him type |
| **Bug:** each guided tour shows every step in order, 1 to the end (none skipped, none closing the tour) | `tests/browser.ts` | Dec 2026 (K7STY): Next closed the tour; Digital showed nothing; 4 → 7 |
| Frequency memories: save, tune away, recall; kept in the settings | `tests/memories.ts`, `tests/browser.ts` | Dec 2026 |
| Radio time-out timer: FT-710 EX030115 read and set (and read back); other Yaesus not touched; the offer's timing | `tests/rigpanel.ts`, `tests/totoffer.ts`, `tests/browser.ts` | Dec 2026 |
| **Manual:** on a real FT-710, Set 3 min changes OPERATION SETTING → GENERAL → TX TIME OUT TIMER to 3 min (and nothing else) | At the radio | Dec 2026 |
| Activation timer: goal by program, re-spot reasons, leave-by stages; strip shows the goal and time on site | `tests/acttimer.ts`, `tests/browser.ts` | Dec 2026 |
| To chase: ☆ on a NEW reference, alert when spotted, off when worked | `tests/chase.ts`, `tests/browser.ts` | Dec 2026 |
| What's new: the notice's short list (new before fixes; Unreleased counts) | `tests/whatsnew.ts` | Dec 2026 |
| Logbook bar says Logbook; Logbooks… in ⋯ with one list to pick from; the logbook filter replaces the source chooser | `tests/browser.ts` | Dec 2026 (K7STY) |
| MSK144: decodes the same as WSJT-X's own decoder on msk144sim recordings; tones match; our audio decodes; Region 1 frequencies | `tests/msk144.ts`, `tests/browser.ts` | Dec 2026 |
| Q65: tones match q65sim; our audio decodes (several signals, AP to MyCall); in the browser too (WebAssembly codec) | `tests/q65.ts`, `tests/browser.ts` | Dec 2026 |
| **Manual (done Dec 30):** Q65 decodes = WSJT-X's (built from source) on 50 q65sim files, 30A and 60A–D, -18 to -28 dB, with/without Doppler spread; 4 signals in one file; AP MyCall decodes | `/tmp` harness (WSJT-X q65_decode) | Dec 2026 |
| **Manual:** MSK144 and Q65 on the air (a 6 m opening or meteor shower; an EME or ionoscatter sked), and answering/logging through a QSO | On the air | Dec 2026 |
| Contest mode on SSB (bar above the log bar, Say: 59 001, logged STX/SRX, serial moves on) and RTTY (bar in the panel, contest macros); report per mode; dupes per mode | `tests/cwcontest.ts`, `tests/browser.ts` | Dec 2026 |
| **Manual:** an RTTY contest QSO on the air with the contest macros | radio | Dec 2026 |
| Schedule weather: request, the activation's hours, summary, warnings (storm, gust, rain, heat, cold), units; in the app with the API mocked | `tests/weather.ts`, `tests/browser.ts` | Dec 2026 |
| Start-up bundle under budget; Q65 codec, MSK144 and SSTV not in it (loaded when used) | `tests/bundle.ts` | Dec 2026 |
| NanoVNA: SWR/impedance from S11, scan and the older sweep/data 0 way, best match, 2:1 range, wide sweeps in pieces; in the app with a pretend NanoVNA (connect, sweep, save, compare) | `tests/nanovna.ts`, `tests/browser.ts` | Dec 2026 |
| **Manual:** a real NanoVNA-H4 (NanoVNA-D and DipStick) and NanoVNA-F V2 (stock, and DipStick test build) sweep, on the Mac and on Android | NanoVNA | Dec 2026 |
| Towers On The Air: Spothole and cluster spots, TOTA → Towers/Tiles by reference, ADIF MY_SIG/SIG TOTA both ways | `tests/programs.ts` | Dec 2026 |
| **Manual:** upload a DitDahDeck Towers log file at wwtota.com | wwtota.com | Dec 2026 |
| WLOTA, ARLHS, WCA, BOTA, PPOTA in Programs; lighthouse refs written one way (USA-640 → USA 640, as Spothole looks them up; 1087 → LH-1087); NEW tags; BOTA has no refs | `tests/programs.ts` | Dec 2026 |
| Deleting a frequency memory asks first (Cancel keeps it) | `tests/browser.ts` | Dec 2026 |
| MSK144 transmit line at 1500 Hz | `tests/browser.ts` | Dec 2026 |
| Trips: + Add stop makes a travel-day row starting where the last ended, with its own date/time; Coming back too; ✕ removes | `tests/browser.ts` | Dec 2026 |
| A travel day sets off on its picked date (never before arriving), else the next morning | `tests/tripnights.ts` | Dec 2026 |
| Australia (Foundation/Standard/Advanced) and Japan (1st–4th class): bands, 80 m edges, power, 4th class no CW | `tests/spotpriv.ts` | Dec 2026 |
| Denmark (D/B/A) and Finland (basic/general): bands and power | `tests/spotpriv.ts` | Jan 2027 |
| Belgium (ON3/ON2/A), Austria (3/1), Switzerland (HB3/HB9) and Sweden (entry/full): bands and power, Sweden's 70 cm at 432–438 MHz | `tests/spotpriv.ts` | Jan 2027 |
| Netherlands (N/F) and Poland (category 3/1/1 + additional permit): bands and power | `tests/spotpriv.ts` | Jan 2027 |
| Brazil (Classe C/B/A), France (class 3/full), Italy and Spain: bands, class cuts in 40 m and 15 m, power | `tests/spotpriv.ts` | Dec 2026 |
| QSOs logged offline filled in later (empty fields only, one look-up per call, stops while offline, automatic once back online) and my grid changed afterwards (selected QSOs, Edit QSO, offer after a grid change) | `tests/fillin.ts`, `tests/browser.ts` | Jan 2027 |
| Diagnostics report (Jan 2027): no "still transmitting after un-keying" when the radio's tuner is transmitting; Ham365 `<insert>0</insert>` is a duplicate; the ResizeObserver notice isn't an error | `tests/browser.ts`, `tests/morelogbooks.ts`, `tests/errreport.ts` | Jan 2027 |
| Germany (Klasse N/E/A), South Africa (Class B/A) and India (Restricted/General): bands, power, India Restricted phone only on HF and no CW | `tests/spotpriv.ts` | Dec 2026 |
| Start-up bundle < 1300 kB; Leaflet, JS8 varicode and the keyboard decoders not in it | `tests/bundle.ts` | Dec 2026 |
| Reference look-ups use Spothole's spelling (ARLHS USA-640 → USA 640, WLOTA 1087 → LH-1087, USI ME015S → ME015) | `tests/reflookup.ts` | Dec 2026 |
| Mac sizes (1024×700, 1280×800, 1470×920), in the desktop app: every screen and window checked for cut-off text and menus, wrapped button labels, windows off the screen, controls off the edge | `tests/macfit.ts` (Electron; not in npm test) | Dec 2026 |
| Android sizes (360×780, 412×915, 915×412, 673×841, 800×1280), touch screen: cut-off text and menus, wrapped labels, windows off the screen, controls out of their window, buttons under 28 px on a phone (frequency ↑↓ were 26 px; Help's Close was off the window) | `tests/androidfit.ts` (not in npm test), `tests/fitcheck.ts` | Dec 2026 |
| Android status and navigation bar icons follow the app's theme, not the phone's light/dark mode | `tests/systembars.ts` | Dec 2026 |
| Android manifest: no permission makes hardware required (microphone, location, Bluetooth), so Play lists the app on every device; no REQUEST_IGNORE_BATTERY_OPTIMIZATIONS (restricted on Play; the user turns optimization off from Settings → Display → Phone) | `tests/androidmanifest.ts` | Dec 2026 |
| NanoVNA chart: as many frequency labels as fit, so they don't run together on a phone | `tests/vnaticks.ts` | Dec 2026 |
| Mac small window (1024 × 700), RTTY and Olivia: the send line stays above the log bar (the waterfall gives up height) | `tests/layout.ts` | Dec 2026 |
| What's new notice: fixes after new things; a heading's colon left off | `tests/whatsnew.ts` | Dec 2026 |
| Scroll steps: a trackpad swipe of 40 small events is a few steps, a mouse notch one, a pause starts afresh, sideways pans | `tests/wheelsteps.ts`, `tests/browser.ts` | Dec 2026 |
| Trips: every program Spothole can place, in a programs list with Select all / Deselect all | `tests/tripprogs.ts`, `tests/browser.ts` | Dec 2026 |
| USI on Nearby: the KMZ read, kept for a month, islands closest first with qualified/not | `tests/usiislands.ts` | Dec 2026 |
| **Manual:** Nearby near a real USI island (desktop and Android) lists it | app | Dec 2026 |
| USI: from cluster comments and Spothole, kept as state + number, worked ME015S counts for ME015, NEW ISLAND | `tests/programs.ts` | Dec 2026 |
| **Manual:** a USI self-spot through Spothole and through a DX cluster shows on Spothole as USI | Spothole | Dec 2026 |
| Nearby: references closest first | `tests/spotting.ts` | Dec 2026 |
| Backup reminder: two weeks without backup or sync, only when the log changed; In a week; Don't remind me | `tests/backupnudge.ts`, `tests/browser.ts` | Dec 2026 |
| Keyboard shortcuts: list from Help, change one, taken/reserved keys refused | `tests/shortcuts.ts`, `tests/browser.ts` | Dec 2026 |
| **Manual:** a changed shortcut shows in the Mac/Windows menu bar and works there | desktop app | Dec 2026 |
| Error report offer: noise ignored, user paths scrubbed, Report it opens a filled-in GitHub issue | `tests/errreport.ts`, `tests/browser.ts` | Dec 2026 |
| Scheduled activation reminder: 10 min before / during (up to an hour), once, not when already activating; Start it now sets the activation | `tests/schedremind.ts`, `tests/browser.ts` | Dec 2026 |
| F1–F8 don't send CW while a window (CW practice, Help…) is open | `tests/browser.ts` | Dec 2026 |
| QSOs whose logbook is gone (deleted on another device) show and count in the main logbook | `tests/logbooks2.ts` | Dec 2026 |
| A to-chase reference stays on the list when worked only before it was added | `tests/chase.ts` | Dec 2026 |
| Q65 wide spacings: transmit frequency moved so the signal ends below 2950 Hz | `tests/ft8wave.ts` | Dec 2026 |
| SSTV: buffers shrink back after a picture | `tests/sstv.ts` | Dec 2026 |
| **Manual:** ADIF import with an activation logbook active asks before putting the QSOs into it | app | Dec 2026 |
| The website builds with no broken links (renaming a guide heading broke links to it and stopped the website deploy) | `tests/sitelinks.ts` | Dec 2026 |
| SSTV receive: all 8 modes from our audio (noise, 0.08% clock error, 40 Hz off); a picture from another program (PySSTV Robot 36); noise starts nothing; Stop keeps the rows; in the app: bars show, status, gallery, band menu | `tests/sstv.ts`, `tests/browser.ts` | Dec 2026 |
| **Manual:** an on-air SSTV picture (e.g. 14.230 USB, or the ISS on 145.800 FM) comes out straight and in colour | radio | Dec 2026 |
| MFSK16/32 and THOR8–22: our audio decodes in noise and off frequency; noise prints nothing; fldigi's varicode and Gray tables | `tests/mfsk.ts`, `tests/browser.ts` | Dec 2026 |
| **Manual:** MFSK32 and THOR22 to and from fldigi (on the air or by audio cable), both ways | fldigi | Dec 2026 |
| Download US database (FCC): progress from the start, and a failure's reason kept on screen and in the diagnostics | `tests/browser.ts` | Dec 2026 (K7STY, Android): OK, then nothing — the failure was overwritten by "No offline callsign database yet" |
| FT4 Field Day dates (2 Jan, 24 Apr, 3 Jul, 2 Oct 2027, 24 h from 12:00 UTC) and its Cabrillo: dB reports kept as -10 / +05, the logged grid as the received exchange (also for the other grid contests) | `tests/calendar.ts` | Jan 2027: the export wrote 599 and left the received grid empty |
| **Manual:** a Cabrillo file from FT4 Field Day uploads on ft4fd.com without errors | ft4fd.com | Jan 2027 |
| Digital screen: Band conditions and Calendar in its header and showing; back on the spots screen, both in the tools row in their places | `tests/browser.ts` | Jan 2027 (K7STY asked for them there) |
| Contest calls: the calendar's contest call (PDC, PCC, PRO CONTEST) in the picker and the CQ/TU keys, CQ TEST without one; FT8 AUTO uses one of 1–4 letters only; the picker lists SSB and digital contests | `tests/cwcontest.ts` | Jan 2027: the keys always sent CQ TEST |
| PRO DIGI/SSB/CW dates (16 Jan, 6 Nov, 4 Dec 2027, 24 h from 12:00 UTC) and the PDC Cabrillo's PK / FT4 / RY mode codes | `tests/calendar.ts` | Jan 2027: every digital QSO was written as DG |
| **Manual:** contest mode on CW with PRO CW picked: F1 sends CQ PCC K7STY K7STY PCC (into a dummy load, or with the keyer's monitor) | radio | Jan 2027 |
| Contest engine: WPX prefixes, each exchange field's check, dupes by each contest's rule, multipliers (PRO CW prefixes per band not own country; RTTY Roundup states/provinces + countries once), points (PRO 1/2, CQ WW 0/2/3, FT4 Field Day km), score, rate, the 5-minute band rule, operating time, call history, N1MM messages | `tests/contest.ts` | Jan 2027 |
| Contest QSOs in the contest's first minute count (the log bar logs whole minutes) | `tests/contest.ts`, `tests/browser.ts` | Jan 2027: a QSO at 06:16:00 after a start at 06:16:40 wasn't counted or dupe-checked |
| Contest bar on SSB from the log bar's 🏆: phone contests only, PRO SSB's CQ PRO CONTEST, one Nr box, Space to it with 59, a bad serial marked and asked about, NEW YO2, score 2 pts × 1, DUPE and "Worked: 20 SSB"; CW Run and S&P keys with CQ PCC | `tests/browser.ts` | Jan 2027 |
| FT8/FT4 contest exchange: parsing XCH/RXCH (with TU;), RST from SNR, running and answering PRO DIGI, the serial kept per QSO, a stray R-exchange ignored while calling CQ | `tests/ft8seq.ts` | Jan 2027 |
| Digital screen: PRO DIGI contest bar under the controls, FT8/FT4 contests listed, answering YO2RR's 579 0013 with R 5x9 005, RR73 logs both serials and the contest, the serial moves on | `tests/browser.ts` | Jan 2027 |
| **Manual:** PRO DIGI in FT4 against WSJT-X in RTTY Roundup mode (or MSHV): both sides decode each other's exchange and log it | radio | Jan 2027 |
| **Manual:** N1MM messages reach a program that listens on port 12060 (e.g. an online score reporter) | computer | Jan 2027 |
| Logbook header one row in a 25% pane: ⋯ on the title's row | `tests/browser.ts` | Jan 2027 (Mac review: ⋯ wrapped onto its own row) |
| Activation files: Upload page ↗ per program; WWFF Email… asks for the log manager's address first, then saves the file and opens an email | manual | Jan 2027 |
| Digital screen contest bar: no second CQ box or Send box, the serial only for PRO DIGI, "CQ PDC K7STY DM43 · sends 5x9 005", FT4 Field Day a plain CQ with the CQ Program box greyed (not POTA); a contest picked for SSB shown as "not a CW contest" in the CW list | `tests/browser.ts` | Jan 2027 (K7STY's screenshot: two CQ boxes, "Say: 59 DM43"; PRO SSB in the digital list) |
| Logbook summary wraps in its own space (fit checks: not cut off); activation rows wrap their buttons on a small phone | `tests/macfit.ts`, `tests/androidfit.ts` | Jan 2027 |
| Program information for every program, the spot-only tags and PGA | `tests/proginfo.ts` | Jan 2027 (K7STY: PGA and DXpedition showed "No details") |
| FT8 tones (79, Costas arrays) turned into audio decode back to the message, for six messages incl. a contest exchange | `tests/ft8tones.ts` | Jan 2027 (UV-K5 CEC) |
| UV-K5 CEC messages read the way the firmware reads them (frequency in 10 Hz steps, FT8 offset, mode, 79-tone payload), its answers split across reads, the driver's connect/frequency/PTT/transmit | `tests/uvk5cec.ts` | Jan 2027 |
| FT8 to a tone radio: at 0.5 s into the slot, the right tones and offset, FT8 only, too late refused, Halt says the radio finishes | `tests/tonetx.ts` | Jan 2027 |
| **Manual:** UV-K5 (CEC 0.3V) + AIOC: the radio answers "FT8 screen" on connect; DitDahDeck's frequency shows on the radio; receive decodes through the AIOC; a CQ is decoded by another station (or WSJT-X on a second receiver) | radio | Jan 2027 (K7STY): **passed** 2027-01-02, K7STY's 2 m FT8 heard by W7MRF at +6 dB, 25 mi (PSK Reporter) |
| UV-K5: its FT8 screen opening after connect gets FT8 mode and the frequency again; no FT8 screen confirmed → nothing sent, with why; 1.2 s late still sent (1.8 s limit) | `tests/uvk5cec.ts`, `tests/tonetx.ts` | Jan 2027 (K7STY's first test: TX on the radio's VFO frequency; tones sent before the FT8 screen was open; "too late" after a band change) |
| UV-K5: WSPR symbols unpacked the firmware's way; 10 m / 6 m refused without the filter setting (and a remembered 10 m frequency back to 2 m), allowed with it; no 70 cm WSPR; the on-screen guide for no answer / DIG.M on / opened / closed; the Settings row only for the UV-K5, off by default | `tests/uvk5cec.ts`, `tests/browser.ts` | Jan 2027 (K7STY: harmonics on 10/6 m; WSPR; quick radio steps) |
| UV-K5 WSPR from the FT8 screen (0x35): read as the firmware reads it, same symbol bytes as the stored slot; the method box hidden with no UV-K5, T.WSPR first | `tests/uvk5cec.ts`, `tests/browser.ts` | Jan 2027 |
| **Manual:** UV-K5 WSPR decoded by a second receiver (RTL-SDR + WSJT-X on 144.489 USB): T.WSPR (press 1) and From the FT8 screen, each. If only T.WSPR decodes, the slot 3 workaround is needed | radio | Jan 2027 (K7STY, planned) |
| UV-K5 WSPR: the beacon stored with 0x38 reads back as the firmware stores and sends it (slot, name, 58 57, offset, 162 symbols); the firmware emulation drops a message whose header isn't in its first 16 bytes (filler ahead broke it); the T.WSPR countdown lands 1 s after an even minute | `tests/uvk5cec.ts` | Jan 2027 (K7STY: no WSPR from the FT8 screen; the filler build ignored entirely) |
| Every endpoint constant in `src` is https (the desktop app refuses http); WSPRnet posts to https | `tests/qsotext.ts` | Jan 2027 (diagnostics: "WSPRnet: … Only https URLs are allowed" every cycle) |
| UV-K5 T.WSPR countdown as m:ss (59.5 s shows 1:00, not 0:00) | `tests/uvk5cec.ts` | Jan 2027 (review) |
| UV-K5 band change (2 m → 70 cm) after the FT8 screen opened: guide says to set the VFO and reopen; FT8 refused, nothing sent; reopening clears it and FT8 goes | `tests/uvk5cec.ts` | Jan 2027 (K7STY diagnostics on 70 cm) |
| **Manual:** UV-K5 FT8 on 70 cm with the VFO on 70 cm when the screen is opened: decoded by another station | radio | Jan 2027 |
