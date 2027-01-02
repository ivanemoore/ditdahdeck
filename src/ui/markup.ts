// The page: every screen and dialog, as one HTML string. main.ts puts it in #app and wires it up.
import { bandLabel, SPOT_BANDS, SPOT_MODES } from '../spotform';
import { myBands } from '../region';
import { LICENCE_CHOICES, licenceName } from '../privileges';
import { HUNTED_FORMATS } from '../refs/huntedrefs';
import { lookMenuHtml } from '../wfview';
import { activateHtml } from '../activate';
import { icon } from './icons';
import { MAP_STYLES } from '../offlinemaps';
import { BANDS } from '../bands';
import { EVENT_TEMPLATES } from '../events';
import { ft8Html } from '../ft8/panel';
import { PROVIDERS } from '../lookup/callbook';
import type { Mode } from '../radio/types';
import { RIG_MODELS_SORTED, type Settings } from '../settings';
import { SOUNDS } from '../sounds';
import { PROGRAMS } from '../spots/spots';
import { THEMES } from '../themes';

const esc = (s: string | undefined | null) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const SIGS = PROGRAMS;
export const RIG_MODES: Mode[] = ['LSB', 'USB', 'CW', 'CW-R', 'AM', 'FM', 'DATA-U', 'DATA-L', 'RTTY'];

export type Pane = 'map' | 'log' | 'band' | 'none';

export function appHtml(settings: Settings, pane: () => Pane, logShown: () => boolean): string {
  return `
<div class="app ${pane() === 'none' ? 'nomap' : ''} pane-${pane()} ${settings.ft8Mode ? 'ft8mode' : ''}" id="shell">
  <header class="rigbar">
    <div class="brand"><img src="./icon.svg" alt="" class="logo" /><b><span class="bDit">Dit</span><span class="bDah">Dah</span><span class="bDeck">Deck</span></b></div>
    <div class="conn">
      <span class="dot" id="dot"></span>
      <button id="btnConnect" class="primary sm">Connect</button>
      <button id="btnDemo" class="sm" hidden>Demo</button>
      <select id="profSel" class="sm" aria-label="Rig profile" title="Rig profile" hidden></select>
    </div>
    <div class="freqwrap">
      <span class="vfo-tag" id="vfoTag">A</span>
      <span class="splitbadge" id="splitBadge" hidden title="The radio is in split: it transmits on the other VFO">SPLIT</span>
      <div class="freq" id="freq"></div>
      <span class="privmark" id="privMark" hidden role="status"></span>
      <div class="stepbtns">
        <button class="sm" data-tune="1" aria-label="Up">${icon('up')}</button>
        <button class="sm" data-tune="-1" aria-label="Down">${icon('down')}</button>
      </div>
      <button type="button" class="sm membtn" id="btnMem" title="Frequency memories: save the frequency you're on, or tune to one you saved" aria-label="Frequency memories">★</button>
      <div class="menu sfmenu memmenu" id="memMenu" hidden></div>
      <button class="sm backfreq" id="btnBackFreq" hidden title="Back to where you were before clicking spots">${icon('back')} <span id="backFreqVal"></span></button>
    </div>
    <select id="opMode" class="sm opmode" aria-label="SSB, CW or Digital" title="SSB, CW or Digital: sets the radio's mode and frequency, the spot filter and the screen"><option value="ssb">SSB</option><option value="cw">CW</option><option value="digi">Digital</option><option value="" hidden>—</option></select>
    <div class="opswitch" id="opSwitch" role="radiogroup" aria-label="SSB, CW or Digital" title="SSB, CW or Digital: sets the radio's mode and frequency, the spot filter and the screen (click the one you're on to tune again)">${[['ssb', 'SSB'], ['cw', 'CW'], ['digi', 'Digital']].map(([v, l]) => `<label><input type="radio" name="opsw" value="${v}" /><span>${l}</span></label>`).join('')}</div>
    <select id="rigBand" class="sm" aria-label="Band">${myBands().map((b) => `<option value="${b.name}">${b.name}m</option>`).join('')}<option value="" hidden>—</option></select>
    <select id="rigMode" class="sm" aria-label="Mode">${RIG_MODES.map((m) => `<option>${m}</option>`).join('')}</select>
    <div class="meters" id="meters" title="S-meter on receive; power and SWR on transmit">
      <div class="m"><span>S</span><i><b id="mS"></b></i><em id="vS">—</em></div>
      <div class="m"><span>PO</span><i><b id="mPO"></b></i><em id="vPO">—</em></div>
      <div class="m"><span>SWR</span><i><b id="mSWR"></b></i><em id="vSWR">—</em></div>
    </div>
    <div class="pwr"><input type="range" id="power" min="5" max="100" aria-label="Power" /><span id="powerVal">— W</span></div>
    <button id="btnSpotMe" class="sm" hidden title="Self-spot your activation">Spot me</button>
    <button id="btnRot" class="sm mono" hidden title="The beam heading. Click to turn the rotator or stop it">⟲ —</button>
    <button id="btnRigPanel" class="sm" title="More rig controls: filters, noise blanker, AGC, split, RIT…">Rig ▾</button>
    <button id="btnPtt" class="ptt sm" title="Push to talk (SSB): click to transmit, click again to stop">PTT</button>
    <div class="spacer"></div>
    <div class="clockbatt">
      <span class="utc" id="utc">--:--:--z</span>
      <span class="batt mono" id="batt" hidden title="Radio supply voltage"></span>
    </div>
  </header>
  <div class="rigguidebar" id="rigGuide" hidden role="status"><b>On the radio:</b> <span></span></div>

  <div class="rigpanel" id="rigPanel" hidden></div>

  <div class="goalstrip" id="goalStrip" hidden title="Your goals and streak: click for details"></div>
  <div class="actstrip" id="actStrip" hidden>
    <span id="actRefs" class="actrefs"></span>
    <span class="actcount" id="actCount" title="QSOs today (UTC) for this activation, toward the goal"><b id="actN">0</b>/<span id="actGoal">10</span> <i class="actbar"><b id="actBar"></b></i></span>
    <span class="hint" id="actBands"></span>
    <span class="hint" id="actTimer"></span>
    <span class="hint" id="actLast"></span>
    <label class="hint actleave" title="Leave by: a reminder 15 minutes before and at the time (a park closing, a ride home). Clear it to turn it off.">⏰ <input type="time" id="actLeave" class="sm" aria-label="Leave by" /> <span id="actLeaveIn"></span></label>
    <span class="hint actbatt" id="actBatt" hidden></span>
    <span class="warn" id="actQueue"></span>
    <button class="sm p2pchip" id="btnP2p" hidden title="Other activators on the air now that you haven't worked on that band today: click to show only them">P2P <b id="p2pN">0</b></button>
    <div class="spacer"></div>
    <span class="splitbtn"><button class="sm" id="btnRespot" title="Spot yourself again on the current frequency">Re-spot</button><button class="sm" id="btnRespotEdit" hidden title="Re-spot with changes: a new frequency, band, mode or comment" aria-label="Re-spot with changes">▾</button></span>
    <button class="sm" id="btnActSum" title="Summary of this activation so far: QSOs, map, bands and modes, as a picture to share">Summary</button>
    <button class="sm" id="btnQrt" title="End the activation (with a QRT spot if you want one)">QRT</button>
  </div>

  <div class="filters">
    <div class="dropdown" id="progDrop">
      <button class="sm progtoggle" id="btnProgToggle" aria-haspopup="true" title="Choose which programs to show"></button>
      <div class="menu" id="sigChips" hidden></div>
    </div>
    <div class="dropdown" id="sfDrop">
      <button class="sm" id="btnSf" aria-haspopup="true" title="Modes, hide worked, only show…">Spot Filters ▾</button>
      <div class="menu sfmenu" id="sfMenu" hidden></div>
    </div>
    <select id="fBand" class="sm" aria-label="Band filter" title="Which band's spots to show: all, the band the radio is on, or one band"><option value="">All</option><option value="@rig">Rig's</option>${BANDS.map((b) => `<option value="${b.name}">${b.name}m</option>`).join('')}</select>
    <input id="fCall" class="sm" placeholder="Find call / ref" autocapitalize="characters" />
    <span class="hint" id="spStatus"></span>
    <button id="btnSpRefresh" class="sm icob" title="Refresh spots" aria-label="Refresh spots">${icon('refresh')}</button>
    <div class="tools">
      <button type="button" id="btnHelp" class="sm icob" title="Help for this screen: what every button does" aria-label="Help">${icon('help')}</button>
      <button type="button" id="propPill" class="sm proppill icob" aria-label="Solar flux, K-index and band conditions"></button>
      <span class="tsep" id="tsep1" aria-hidden="true"></span>
      <button id="btnMap" class="sm icob ${pane() === 'map' ? 'on' : ''}" title="Map: show the map on the right (click again to hide)" aria-label="Map">${icon('map')}</button>
      <button id="btnBandMap" class="sm icob ${pane() === 'band' ? 'on' : ''}" title="Band map: spots on a frequency scale (click again to hide)" aria-label="Band map">${icon('bandmap')}</button>
      <button id="btnLogbook" class="sm icob ${logShown() ? 'on' : ''}" title="Logbook: show it on the right (click again to hide)" aria-label="Logbook">${icon('book')}<span id="logCount" class="pill icopill">0</span></button>
      <button id="btnWf" class="sm icob" title="Waterfall across the bottom of the screen: click a signal to tune the radio to it. PSK, RTTY, Olivia, Feld Hell and WSPR are on the Digital screen." aria-label="Waterfall">${icon('waterfall')}</button>
      <span class="tsep" id="tsep2" aria-hidden="true"></span>
      <button id="btnFt8" class="sm gone" title="Digital modes full screen (FT8, FT4, PSK, RTTY, Olivia, Contestia, Feld Hell, fldigi, WSPR); click again to go back to spots">Digital</button>
      <button id="btnAct" class="sm icob" title="Activate: note the calls you hear in a pile-up and log them one by one" aria-label="Activate">${icon('megaphone')}</button>
      <button id="btnCwToggle" class="sm gone" title="CW keyboard">CW</button>
      <button id="btnVkToggle" class="sm" hidden title="Voice keyer">Voice</button>
      <span class="tsep" id="tsep3" aria-hidden="true"></span>
      <button id="btnCal" class="sm icob" title="Calendar: contests and operating events coming up, with their rules, exchange and how to take part" aria-label="Calendar">${icon('calendar')}</button>
      <button id="btnSats" class="sm gone" title="FM satellite passes over you, with the Doppler-corrected frequencies to dial on a handheld">Sats</button>
      <span class="tsep" id="tsep4" aria-hidden="true"></span>
      <button id="btnField" class="sm icob fieldbtn" title="Sunlight (field mode): bigger text and higher contrast for using it outdoors (click again for normal)" aria-label="Sunlight mode">${icon('sun')}</button>
      <button id="btnSettings" class="sm" aria-label="Settings" title="Settings">${icon('gear')}</button>
    </div>
  </div>

  <main class="body">
    <section class="spots-pane">
      <table class="spots">
        <thead><tr>
          <th data-sort="age">Age</th><th data-sort="call">Call</th><th data-sort="freq">Freq</th><th>Mode</th>
          <th data-sort="sig">Program</th><th>Ref</th><th class="wide">Name / Comment</th><th>Location</th><th data-sort="dist" id="thDist">${settings.units === 'km' ? 'Km' : 'Mi'}</th><th class="acth">Log</th><th class="acth">Hide</th>
        </tr></thead>
        <tbody id="spotRows"></tbody>
      </table>
      <div id="spotCards" class="cards"></div>
    </section>
    <aside class="map-pane ${pane() === 'map' && logShown() ? 'dual' : ''} ${settings.logView.place === 'below' ? 'stack' : ''}">
      <div class="view-spots" id="spotsWin" hidden></div>
      <div class="view-map" id="mapView" ${pane() === 'map' ? '' : 'hidden'}>
        <div id="map"></div>
        <div class="heardbox"><button class="sm" id="btnHeard" title="Who's hearing you right now? PSK Reporter (digital) and the Reverse Beacon Network (CW)">Heard me</button><select class="sm" id="heardWin" title="How far back" hidden>${[1, 3, 5, 15, 30, 60].map((m) => `<option value="${m}" ${m === 15 ? 'selected' : ''}>${m}m</option>`).join('')}</select><button class="sm" id="heardRefresh" title="Refresh now (it also refreshes every minute)" hidden>⟳</button><button type="button" class="sm gridq" id="gridQ" hidden aria-label="Why aren't the not-worked grids showing?" aria-describedby="gridQTip">?</button><span class="hint gridqtip" id="gridQTip" role="tooltip">Not-worked grids are hidden at this zoom (too many to draw). Zoom in to see them.</span><span class="hint" id="heardInfo"></span></div>
        <table class="activity" id="activity" ${settings.mapOpts.activity === false ? 'hidden' : ''}></table>
      </div>
      <div class="view-band" id="bandView" ${pane() === 'band' ? '' : 'hidden'}>
        <div class="pane-head"><b>Band map</b>
          <select id="bmBand" class="sm" aria-label="Band"><option value="">Rig's band</option>${myBands().map((b) => `<option value="${b.name}">${b.name}m</option>`).join('')}</select>
          <span class="hint" id="bmInfo"></span><div class="spacer"></div>
          <button class="sm" id="bmOut" title="Zoom out">−</button><button class="sm" id="bmIn" title="Zoom in">+</button>
        </div>
        <div class="bandmap" id="bandMap"></div>
      </div>
      <div class="view-log" id="logView" ${logShown() ? '' : 'hidden'}>
        <div class="pane-head">
          <b>Logbook</b><span class="hint" id="logSummary"></span>
          <div class="spacer"></div>
          <span class="hint" id="logSelN"></span>
          <button class="sm" id="btnLogPlace" ${pane() === 'map' && logShown() ? '' : 'hidden'} title="Put the logbook below the map or to its right">${settings.logView.place === 'below' ? `${icon('right')} Right` : `${icon('below')} Below`}</button>
          <button class="sm" id="btnLogFilt" title="Show or hide the filters (dates, bands, modes, programs, reference, call)">Filters ▾</button>
          <button class="sm" id="btnLogStats" title="Statistics: programs, countries, states, events">Stats</button>
          <div class="pmenu-wrap"><button class="sm" id="btnLogMore" aria-label="More" title="Import, export, upload, columns…">⋯</button>
            <div class="pmenu logmenu" id="logMore" hidden>
              <div id="logMoreSel" hidden>
              <b class="pmh">Selected <span id="logMoreSelN"></span></b>
              <button type="button" id="btnSelLogger" data-needsel>Send selected to the logger (UDP)</button>
              <button type="button" id="btnSelAct" data-needsel title="Put the selected QSOs in an activation: the one set now, one from your log, or a new one (for contacts made before you set it up)">Put selected in an activation…</button>
              <button type="button" id="btnSelUpload" data-needsel>Send selected to online logbooks</button>
              <button type="button" id="btnSelFill" data-needsel title="Look the calls up in your callbook again and fill in empty name, QTH, state and grid (for QSOs logged offline). What you typed is kept">Fill in missing details</button>
              <button type="button" id="btnSelMyGrid" data-needsel title="Change your own grid on the selected QSOs (if you logged before setting your location)">Change my grid…</button>
              <button type="button" id="btnSelBook" data-needsel title="Move the selected QSOs to another logbook (or a new one)">Move selected to logbook…</button>
              <button type="button" id="btnSelExport" data-needsel>Export selected as ADIF</button>
              <button type="button" id="btnSelCabrillo" data-needsel title="A Cabrillo log (the format contest sponsors ask for) of the selected QSOs">Export selected as Cabrillo (contest log)…</button>
              <button type="button" id="btnSelDelete" data-needsel class="danger">Delete selected</button>
              <button type="button" id="btnSelClear" data-needsel>Clear the selection</button>
              </div>
              <b class="pmh">Logbooks</b>
              <button type="button" id="btnLbManage" title="Rename or delete logbooks, or make a new one">Logbooks…</button>
              <b class="pmh">Get QSOs</b>
              <button type="button" id="btnImport">Import ADIF…</button>
              <button type="button" id="btnPullBooks">Download from QRZ, LoTW, Club Log…</button>
              <b class="pmh">Save and send</b>
              <button type="button" id="btnExport">Export ADIF (what's shown)</button>
              <button type="button" id="btnExportCab" title="A Cabrillo log (the format contest sponsors ask for) of what's shown">Export Cabrillo (what's shown)…</button>
              <button type="button" id="btnPotaFiles">Activation log files…</button>
              <button type="button" id="btnUploadPending">Upload pending to online logbooks</button>
              <button type="button" id="btnResend">Re-send today's QSOs to the logger</button>
              <b class="pmh">Review</b>
              <button type="button" id="btnSummaries">Activation summaries…</button>
              <button type="button" id="btnGoals">Goals and streak…</button>
              <button type="button" id="btnQslNeed">Still to confirm…</button>
              <button type="button" id="btnFindDupes">Find duplicates</button>
              <button type="button" id="btnFillAll" title="QSOs shown that have no name, place or grid (logged offline, say): look them up in your callbook again and fill in what's empty">Fill in missing details</button>
              <button type="button" id="btnLogCols">Columns…</button>
              <button type="button" id="btnAwards" hidden>Statistics…</button>
              <hr />
              <button type="button" id="btnClearHist" class="danger" title="Remove QSOs imported from ADIF files or downloaded from online logbooks (your DitDahDeck log stays)">Clear imported logs</button>
              <button type="button" id="btnClearLog" class="danger">Clear DitDahDeck's log</button>
            </div>
          </div>
          <input type="file" id="fImport" accept=".adi,.adif,.ADI,.ADIF,.txt,text/plain" multiple hidden />
        </div>
        <div class="lbbar">
          <label title="New QSOs go into this logbook (every logbook counts for stats, worked-before and awards)">Logbook <select id="lbActive" class="sm" data-fitlong></select></label>
        </div>
        <div class="logfilt">
          <select id="lfWhen" class="sm" aria-label="When"><option value="">All dates</option><option value="act" id="lfWhenAct">Current activation</option><option value="today">Today (UTC)</option><option value="yesterday">Yesterday</option><option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="year">This year</option><option value="lastyear">Last year</option><option value="custom">Dates…</option></select>
          <input type="date" id="lfFrom" class="sm" aria-label="From (UTC)" hidden />
          <input type="date" id="lfTo" class="sm" aria-label="To (UTC)" hidden />
          <select id="lbView" class="sm" aria-label="Which logbook" title="Which logbook the list shows"></select>
          <select id="lfBand" class="sm" aria-label="Band"><option value="">All bands</option>${BANDS.map((b) => `<option value="${b.name}">${b.name}m</option>`).join('')}</select>
          <select id="lfMode" class="sm" aria-label="Mode"><option value="">All modes</option></select>
          <select id="lfSig" class="sm" aria-label="Program"><option value="">All programs</option></select>
          <select id="lfRole" class="sm" aria-label="Which side" title="Match the program/reference on their side (you hunted), your side (you activated) or either" hidden><option value="">Hunted or activated</option><option value="hunted">I hunted (their ref)</option><option value="activated">I activated (my ref)</option></select>
          <input id="lfRef" class="sm" placeholder="Reference" autocapitalize="characters" title="Shows contacts where you or they were at this reference (part of it is enough)" />
          <input id="lfText" class="sm" placeholder="Call / name / notes" autocapitalize="characters" />
          <button class="sm" id="lfDupes" title="Show only duplicates: same call, UTC day, band and mode for the same place">Dupes</button>
          <button class="mini" id="lfClear" title="Clear the filters" hidden>${icon('x')}</button>
        </div>
        <div id="logDupNote" class="dupnote" hidden></div>
        <div id="logList" class="loglist"></div>
      </div>
    </aside>
  </main>
  ${ft8Html(PROGRAMS.filter((p) => p !== 'Tiles'))}
  <div id="actEditorHome" hidden><div id="actEditor">
    <h3>What I'm activating <span class="hint">(leave empty when hunting from home)</span></h3>
    <div id="actRows" class="actrows"></div>
    <div class="row">
      <button type="button" class="sm" id="btnAddAct">+ Add reference</button>
      <button type="button" class="sm" id="btnNearMe" title="Use GPS to find parks, summits and sites you can activate here">${icon('pin')} What can I activate here?</button>
      <button type="button" class="sm" id="btnMapHere" title="Download the map about 8 km around where you are, so it works if the signal goes">${icon('map')} Save map here</button>
    </div>
    </div></div>
  ${activateHtml()}

  <section class="cwstrip" id="cwStrip" hidden>
    <div class="cwlog" id="cwlog"><span class="hint">CW keyboard — radio in CW with BK-IN on.</span></div>
    <input id="cwText" class="grow" placeholder="Type CW and press Enter" autocapitalize="characters" />
    <div class="chips" id="macros"></div>
    <button class="sm" data-wpm="-2" title="Send 2 WPM slower" aria-label="Slower">−</button><span class="pill" id="wpm" title="CW sending speed (the radio's keyer speed when it reports it)">— wpm</span><button class="sm" data-wpm="2" title="Send 2 WPM faster" aria-label="Faster">+</button>
    <button id="btnCwStop" class="sm">Stop</button>
    <button id="btnCwPractice" class="sm" type="button" title="Practise CW: copy recorded or made-up QSOs, or send one side with your key (nothing is transmitted)">Practice</button>
    <button id="btnCwSettings" class="sm" type="button" title="CW keying and macros settings" aria-label="CW settings">${icon('gear')}</button>
    <label class="hint inl" title="Enter in the call box sends CQ / exchange / TU and logs (N1MM-style). F1–F8 send the macros."><input type="checkbox" id="cwEsm" /> ESM</label>
    <label class="hint inl" title="Send the first macro over and over until you type a call"><input type="checkbox" id="cwRep" /> Repeat CQ every <input id="cwRepSec" class="sm secs" inputmode="numeric" /> s</label>
    <div class="cwcontest" id="cwContest">
      <label class="hint inl" title="Contest / run mode, in any mode: the contest's exchange with a serial number that counts up, a dupe check, and the exchange logged with each QSO. CW: contest keys on F1–F8. SSB: what to say. RTTY and other keyboard modes: contest macros"><input type="checkbox" id="ccOn" /> Contest</label>
      <span class="ccbody">
        <select id="ccPick" class="sm" aria-label="Contest"></select>
        <label class="hint inl" title="The contest call: what you send after CQ (CQ TEST, or the contest's own: CQ PDC, CQ PCC, CQ PRO CONTEST). Picking a contest fills it in; {CQ} in your own macros">CQ <input id="ccCq" class="sm mono" size="8" autocapitalize="characters" /></label>
        <label class="hint inl" title="What you send after their call. {NR} is the serial number; {STATE}, {MYGRID}, {MYNAME} are yours">Send <input id="ccSent" class="sm mono" size="14" /></label>
        <label class="hint inl" title="The next serial number">Nr <input id="ccNr" class="sm mono" size="4" inputmode="numeric" /></label>
        <select id="ccRun" class="sm" aria-label="Run or search and pounce" title="Run: you call CQ (F1 CQ, Enter sends the exchange, then TU and logs). S&amp;P, search and pounce: you answer others' CQs (F1 your call; Enter sends your call, then the exchange and logs)"><option value="run">Run</option><option value="sp">S&amp;P</option></select>
        <span class="ccfields" id="ccFields" title="What they sent, one box per part of the exchange (Space moves to the next box). Red: it doesn't look right for this contest"></span>
        <b class="ccnow mono" id="ccNow"></b>
        <b class="ccdupe" id="ccDupe" hidden>DUPE</b>
        <b class="ccmult" id="ccMult" hidden></b>
        <span class="hint" id="ccInfo"></span>
        <button type="button" class="sm" id="ccRestart" title="Start the dupe check and serial numbers again (a new contest)">Restart</button>
        <span class="ccscore mono" id="ccScore"></span>
        <span class="ccwarn" id="ccWarn" hidden></span>
      </span>
    </div>
  </section>

  <section class="vkstrip" id="vkStrip" hidden>
    <b class="hint">Voice</b>
    <div class="chips" id="vkBtns"></div>
    <button class="sm" id="vkStop">Stop</button>
    <label class="hint inl"><input type="checkbox" id="vkRep" /> Repeat <span id="vkRepName">CQ</span> every <input id="vkRepSec" class="sm secs" inputmode="numeric" /> s</label>
    <button class="sm" id="vkRec" title="Record a message from your microphone">${icon('rec')} Rec</button>
    <span class="hint" id="vkNote"></span>
  </section>

  <section class="wbstrip" id="wbStrip" hidden></section>

  <section class="wfstrip" id="wfStrip" hidden>
    <div class="wfbar">
      <select id="wfMode" class="sm" aria-label="Waterfall mode" hidden>
        <option value="">Watch &amp; tune</option><option value="psk">PSK</option><option value="rtty">RTTY</option><option value="olivia">Olivia</option><option value="mfsk">MFSK / THOR</option><option value="hell">Feld Hell</option><option value="fldigi">fldigi</option><option value="js8">JS8</option><option value="wspr">WSPR</option><option value="sstv">SSTV</option>
      </select>
      <span class="wfctl" data-wfm="psk"><select id="pskBaud" class="sm" aria-label="PSK speed"><option value="PSK31">PSK31</option><option value="PSK63">PSK63</option><option value="PSK125">PSK125</option></select></span>
      <span class="wfctl" data-wfm="rtty">
        <select id="rtShift" class="sm" aria-label="Shift" title="Shift between the tones"><option value="170">170 Hz</option><option value="200">200 Hz</option><option value="425">425 Hz</option><option value="850">850 Hz</option></select>
        <select id="rtBaud" class="sm" aria-label="Speed"><option value="45.45">45.45 bd</option><option value="50">50 bd</option><option value="75">75 bd</option></select>
        <label class="hint inl" title="Swap mark and space (for signals sent upside down)"><input type="checkbox" id="rtRev" /> Rev</label>
      </span>
      <span class="wfctl" data-wfm="mfsk"><select id="mfMode" class="sm" aria-label="MFSK or THOR speed" title="MFSK32 and THOR22 are the usual NBEMS (flmsg) modes; MFSK16 and THOR16 are slower and more robust"><optgroup label="MFSK"><option>MFSK16</option><option>MFSK32</option></optgroup><optgroup label="THOR"><option>THOR8</option><option>THOR11</option><option>THOR16</option><option>THOR22</option></optgroup></select></span>
      <span class="wfctl" data-wfm="olivia"><select id="olMode" class="sm" aria-label="Olivia or Contestia tones/bandwidth" title="Olivia or Contestia, tones / bandwidth (Olivia 8/250 is the most common on HF)"></select></span>
      <span class="wfctl" data-wfm="fldigi">
        <input id="fldHost" class="sm" style="width:9em" placeholder="127.0.0.1:7362" aria-label="fldigi address" title="Where fldigi runs: this computer (127.0.0.1) or another one on the network, and its XML-RPC port (7362)" />
        <button class="sm" id="fldGo" title="Connect to fldigi">Connect</button>
        <select id="fldModem" class="sm" aria-label="fldigi mode" title="The mode fldigi uses" disabled></select>
        <label class="hint inl" title="DitDahDeck keys the radio while fldigi transmits. Turn this off if fldigi keys the radio itself (its own rig control, or flrig)."><input type="checkbox" id="fldKey" checked /> Key radio</label>
      </span>
      <span class="wfctl" data-wfm="psk rtty olivia hell fldigi"><label class="hint inl" data-wfm="psk rtty"><input type="checkbox" id="pskAfc" checked /> AFC</label><span class="pill mono" id="pskHz">—</span><span class="qbar" title="Signal quality"><i id="pskQ"></i></span><button class="sm" id="kbdLane" data-wfm="psk rtty olivia hell" title="Move to the clearest spot on the waterfall (no signals there for the last half minute) to call CQ">Find spot</button><button class="sm" id="pskClear">Clear</button><select id="hellSize" class="sm" data-wfm="hell" title="Size of the Feld Hell text"><option value="2">Small text</option><option value="3">Medium text</option><option value="4">Large text</option></select><select id="hellDark" class="sm" data-wfm="hell" title="Feld Hell colours"><option value="paper">Paper</option><option value="dark">Dark</option></select></span>
      <span class="wfctl" data-wfm="js8">
        <select id="js8Sub" class="sm" aria-label="JS8 speed" title="JS8 speed: Normal is what most stations use"><option value="Normal">Normal (15 s)</option><option value="Fast">Fast (10 s)</option><option value="Turbo">Turbo (6 s)</option><option value="Slow">Slow (30 s)</option></select>
        <label class="hint inl" title="Your transmit offset in the audio passband (click the waterfall to move it)">TX <input id="js8Hz" class="sm secs" inputmode="numeric" value="1000" /> Hz</label>
        <button class="sm" id="js8Cq" title="Call CQ (your call and grid to @ALLCALL)">CQ</button>
        <button class="sm" id="js8Hb" title="Send a heartbeat (your call and grid), so others see you're on">HB</button>
        <button class="sm" id="js8MsgBtn" title="Messages: ones sent to you (kept between sessions), relays asked of you, and messages you've left for stations that aren't on yet">Messages <span id="js8MsgN"></span></button>
        <span class="pill mono" id="js8Clock" title="Seconds left in this JS8 cycle">—</span><span class="pill" id="js8Auto" hidden title="Answers SNR?, GRID? and INFO? sent to you, and acknowledges heartbeats, as set in Settings → Digital → JS8">Auto-reply</span>
      </span>
      <span class="wfctl" data-wfm="sstv"><span class="pill" id="sstvStat">Waiting for a picture…</span><button class="sm" id="sstvStop" hidden title="Stop receiving this picture (what has come so far is kept)">Stop</button><button class="sm" id="sstvSave" disabled title="Save the picture shown as a PNG">Save picture</button></span>
      <span class="wfctl" data-wfm="wspr">
        <select id="wsprPwr" class="sm" aria-label="Reported power"></select>
        <label class="hint inl">TX <select id="wsprEvery" class="sm"><option value="1">every cycle</option><option value="3">1 in 3</option><option value="5" selected>1 in 5</option><option value="10">1 in 10</option></select></label>
        <input id="wsprHz" class="sm secs" inputmode="numeric" value="1500" title="Audio frequency (1400–1600)" />
        <select id="wsprHow" class="sm" hidden aria-label="How the UV-K5 sends WSPR" title="How the UV-K5 sends WSPR. From the FT8 screen: DitDahDeck times every transmission, but the firmware may overwrite most of the message before sending it (not yet confirmed on the air). T.WSPR: stored in the radio's slot 1; you press 1 on the radio when the countdown says."><option value="tw">T.WSPR: press 1</option><option value="ft8">From the FT8 screen</option></select>
        <button class="sm" id="wsprGo">Start beacon</button>
        <label class="hint inl" title="Decode WSPR signals every 2 minutes"><input type="checkbox" id="wsprDec" checked /> Decode</label>
        <label class="hint inl" title="Report the stations you decode to WSPRnet.org (needs your callsign and grid). Turn this off if WSJT-X is also uploading from this radio."><input type="checkbox" id="wsprNet" /> Upload</label>
        <button class="sm" id="wsprHeard" title="Who heard me (wspr.live)">Heard me</button>
      </span>
      <span class="hint ell" id="wfInfo"></span>
      <span class="spacer"></span>
      <span class="wfzoom"><button type="button" class="mini" id="wfZoomOut" title="Show more of the audio (zoom out). Or scroll over the waterfall." aria-label="Zoom out">−</button><button type="button" class="mini" id="wfZoomIn" title="Show less of the audio, bigger (zoom in). Or scroll over the waterfall." aria-label="Zoom in">+</button><button type="button" class="mini" id="wfCentreNow" title="Put the selected frequency in the middle (always, if “Keep the selected frequency in the centre” is on in the look menu)" aria-label="Centre">◎</button></span>
      ${lookMenuHtml('wf', false, true)}
      <button class="mini" id="wfClose" title="Hide the waterfall" data-wfm="">${icon('x')}</button>
    </div>
    <canvas id="wfScale" class="wfscale" height="22"></canvas>
    <div class="noaudiobar" hidden><span></span><button type="button" class="sm" data-reopen-audio="1">Reopen audio</button></div>
    <canvas id="wfCanvas" class="wfcanvas"></canvas>
    <div class="pskrx mono" id="pskRx" data-wfm="psk rtty olivia fldigi"></div>
    <div class="hellrx" data-wfm="hell"><canvas id="hellCanvas" height="84"></canvas></div>
    <div class="wsprrx" id="wsprRx" data-wfm="wspr"></div>
    <div class="sstvrx" data-wfm="sstv"><div class="sstvnow"><canvas id="sstvCanvas" width="320" height="256" aria-label="SSTV picture"></canvas><div class="hint" id="sstvInfo">Pictures start by themselves: the mode is read from each one's header. Try 14.230 MHz (USB) or 7.171 MHz (LSB).</div></div><div class="sstvgal" id="sstvGal"></div></div>
    <div class="js8rx" data-wfm="js8">
      <div class="js8act"><div class="js8h"><b>Band activity</b><select id="js8Order" class="mini" aria-label="Order" title="By frequency: each offset with its last three messages, as JS8Call does. By time: every message in the order heard, newest at the bottom."><option value="freq">By frequency</option><option value="time">By time</option></select><button class="mini" id="js8ClearAct" title="Clear">Clear</button></div><div id="js8Act" class="mono"></div></div>
      <div class="js8calls"><div class="js8h"><b>Calls heard</b></div><div id="js8Calls"></div></div>
      <div class="js8msgs" id="js8Msgs" hidden>
        <div class="js8h"><b>Messages</b><button class="mini" id="js8MsgClose" title="Close">✕</button></div>
        <div id="js8Inbox"></div>
        <div class="js8h"><b>Waiting to send</b><span class="hint">sent when you press Send, once they're heard</span></div>
        <div id="js8Waiting"></div>
        <div class="row js8hold"><input id="js8HoldTo" class="sm" style="width:7em" placeholder="Call" autocapitalize="characters" autocomplete="off" aria-label="For" /><input id="js8HoldText" class="sm grow" placeholder="Message to leave for them" autocomplete="off" /><button class="sm" id="js8HoldAdd" title="Keep it until they're heard; DitDahDeck tells you, and you send it">Keep for them</button></div>
      </div>
    </div>
    <div class="psktx js8tx" data-wfm="js8">
      <span class="hint">To</span><input id="js8To" class="sm" style="width:7em" placeholder="(everyone)" autocomplete="off" aria-label="Directed to" title="Who the message is for: click a call heard, type one, or leave empty" />
      <input id="js8Text" class="grow" placeholder="Type a message, Enter to send (e.g. SNR?, GRID?, or text)" autocomplete="off" />
      <button class="sm" id="js8Send">Send</button><button class="sm" id="js8Stop">Stop</button><button class="sm" id="js8Log" title="Put this contact in the log bar: call, mode, frequency and the reports both ways">Log</button>
      <span class="hint ell" id="js8TxNote"></span>
    </div>
    <div class="psktx kbdwho" data-wfm="psk rtty olivia hell fldigi">
      <span class="hint">Working</span>
      <span class="pill mono" id="kbdCall" title="The station in the log bar's call box: the replies (Answer, Exch, 73) go to them">—</span>
      <label class="hint inl"><span class="lbl">Name</span> <input id="kbdName" class="sm" autocomplete="off" placeholder="their name" aria-label="Their name" title="Their name: used in your replies (&quot;tnx Andrew&quot;) and saved with the QSO" /></label>
      <label class="hint inl"><span class="lbl">QTH</span> <input id="kbdQth" class="sm" autocomplete="off" placeholder="QTH" aria-label="Their QTH" title="Where they are: saved with the QSO" /></label>
    </div>
    <div class="psktx" data-wfm="psk rtty olivia hell fldigi">
      <input id="pskText" class="grow" placeholder="Type text, Enter to send" autocomplete="off" />
      <div class="chips" id="pskMacros"></div>
      <button class="sm" id="pskSend">Send</button><button class="sm" id="pskStop">Stop</button>
    </div>
  </section>

  <section class="cwrx" id="cwRx" hidden>
    <div class="cwrxbar">
      <b class="hint">CW decode</b>
      <span class="pill mono" id="cwRxWpm" title="Speed of the signal being decoded">— wpm</span>
      <span class="pill mono" id="cwRxHz" title="Tone being decoded (click a signal in the waterfall to tune to it)">— Hz</span>
      <span class="qbar" title="Signal strength over noise"><i id="cwRxQ"></i></span>
      <label class="hint inl" title="Follow the strongest tone near your CW pitch"><input type="checkbox" id="cwRxAfc" /> AFC</label>
      <label class="hint inl" title="How far above the noise a signal must be before it's decoded. Raise it if noise turns into letters; lower it for weak signals.">Squelch <input type="range" id="cwRxSq" min="6" max="30" step="1" style="width:90px" /> <span id="cwRxSqV" class="mono"></span></label>
      <span class="hint ell" id="cwRxNote"></span>
      <span class="spacer"></span>
      <button class="sm cwrec" id="cwRec" title="Record what you're hearing (audio and decoded text) for CW practice">${icon('rec')} Rec</button>
      <button class="sm" id="cwRxPause">Pause</button>
      <button class="sm" id="cwRxClear">Clear</button>
    </div>
    <div class="cwrxtext mono" id="cwRxText"></div>
  </section>

  <div class="contesthost" id="contestHost"></div>
  <footer class="logbar">
    <input id="qCall" class="call" placeholder="CALLSIGN" autocapitalize="characters" autocomplete="off" spellcheck="false" />
    <div class="qinfo" id="qInfo"><span class="hint">Tap a spot or type a call</span></div>
    <select id="qSig" aria-label="Their program"><option value="">—</option>${SIGS.map((x) => `<option>${x}</option>`).join('')}</select>
    <input id="qRef" class="ref" placeholder="Their ref" autocapitalize="characters" autocomplete="off" />
    <input id="qFreq" class="freqin" placeholder="kHz" inputmode="decimal" />
    <select id="qMode" aria-label="Log mode">${['SSB', 'CW', 'FT8', 'FT4', 'MSK144', 'Q65', 'AM', 'FM', 'RTTY', 'PSK31', 'PSK63', 'PSK125', 'OLIVIA', 'CONTESTI', 'HELL', 'MFSK', 'DOMINO', 'THOR', 'THRB', 'MT63', 'JS8', 'JTTY', 'WSPR'].map((m) => `<option>${m}</option>`).join('')}</select>
    <label class="rst">S<input id="qSent" inputmode="numeric" /></label>
    <label class="rst">R<input id="qRcvd" inputmode="numeric" /></label>
    <label class="time">UTC<input id="qTime" inputmode="numeric" /></label>
    <input id="qNotes" class="notes" placeholder="Notes" />
    <button id="btnContest" type="button" class="sm icob" title="Contest mode: the contest's exchange, serial numbers, dupes, multipliers and score, on CW, SSB and the digital modes" aria-label="Contest mode">${icon('trophy')}</button>
    <button id="btnLog" class="primary">Log</button>
    <div class="logstatus"><span id="logHint"></span> <button type="button" class="sm undobtn" id="btnUndo" hidden>Undo</button></div>
  </footer>
</div>


<dialog id="dlgLoc">
  <form method="dialog">
    <h2 style="margin-top:0">Set your location</h2>
    <p class="warnbox" id="locWhy"></p>
    <label>Grid square or coordinates <input id="locInput" placeholder="DM43gl  or  33.4639, -111.4820" autocomplete="off" /></label>
    <p class="hint">…or click your position on the map:</p>
    <div id="locMap"></div>
    <p class="hint" id="locPicked"></p>
    <div class="row" style="justify-content:flex-end;margin-top:10px">
      <button value="cancel">Cancel</button>
      <button type="button" class="sm" id="btnLocRetry">Try GPS again</button>
      <button type="button" class="primary" id="btnLocUse">Use this location</button>
    </div>
  </form>
</dialog>

<dialog id="dlgUsage">
  <form method="dialog">
    <h2 style="margin-top:0">Help improve DitDahDeck?</h2>
    <p>May DitDahDeck send a short, anonymous report once a day? It helps decide which radios and features to work on, and shows how many people use the app.</p>
    <p class="hint">It says: the app version, which computer or phone system, your radio model, which features and modes you used, which services are set up (yes or no) and roughly how many QSOs. Never your callsign, grid, frequencies, passwords or log. Your country is worked out from the connection; your address isn't kept. You can change this any time in Settings → Advanced → Usage statistics, and see the totals at ditdahdeck.com/stats.</p>
    <div class="row" style="justify-content:flex-end;margin-top:10px">
      <button value="no">No thanks</button>
      <button value="yes" class="primary" autofocus>Yes, send it</button>
    </div>
  </form>
</dialog>

<dialog id="dlgTiles">
  <form method="dialog">
    <h2 style="margin-top:0">Send to Tiles on the Air</h2>
    <p id="tlHead"></p>
    <p class="hint" id="tlStack"></p>
    <div class="row">
      <label style="width:130px">Distance (miles) <input id="tlDist" type="number" min="0" step="0.01" inputmode="decimal" /></label>
      <label style="width:130px">Elevation gain (ft) <input id="tlElev" type="number" min="0" step="1" inputmode="numeric" /></label>
      <label style="width:130px">Carried weight (lb) <input id="tlCarry" type="number" min="0" step="1" inputmode="numeric" /></label>
    </div>
    <p class="hint">Leave distance empty for a drive-up (mobile) activation. You can also upload a GPS track on the Tiles website afterwards.</p>
    <div class="row wrap">
      <label><span><input type="checkbox" id="tlQrp" /> QRP (10 W or less, HF)</span></label>
      <label><span><input type="checkbox" id="tlPets" /> Pets along</span></label>
      <label><span><input type="checkbox" id="tlKids" /> Kids along</span></label>
      <label><span><input type="checkbox" id="tlAdaptive" /> Adaptive sport</span></label>
    </div>
    <div class="row wrap">
      <label><span><input type="checkbox" id="tlWinlink" /> Winlink RF sent</span></label>
      <label><span><input type="checkbox" id="tlAprs" /> APRS RF sent</span></label>
      <label><span><input type="checkbox" id="tlVarac" /> VarAC gateway email sent</span></label>
      <label><span><input type="checkbox" id="tlPublic" checked /> Public</span></label>
    </div>
    <label>Notes <input id="tlNotes" maxlength="500" /></label>
    <p class="hint" id="tlMsg"></p>
    <div class="row" style="justify-content:flex-end;margin-top:10px">
      <button value="cancel">Skip</button>
      <button type="button" id="btnTlSend" class="primary">Send</button>
    </div>
  </form>
</dialog>

<dialog id="dlgPota">
  <form method="dialog">
    <h2 style="margin-top:0" id="potaTitle">Activation log files</h2>
    <p class="hint">One file per reference per UTC day, in each program's format: POTA ADIF (CALL@PARK-YYYYMMDD.adi), SOTA CSV V2, WWFF ADIF (CALL@REF YYYYMMDD.adi), and ADIF for the others. Most programs don't take logs from apps, so upload these files on their websites (<b>Upload page ↗</b> opens it). Tiles on the Air is the exception: send tile activations straight to Tiles below.</p>
    <div class="row" style="margin:4px 0 8px"><label>Program <select id="potaSig"><option value="">All</option></select></label><label title="Which activations to list, by when they were">Show <select id="potaWhen"><option value="recent">Most recent activation</option><option value="24h">Last 24 hours</option><option value="7d">Last 7 days</option><option value="30d">Last 30 days</option><option value="all">All</option></select></label><span class="hint" id="potaCount"></span></div>
    <div id="potaList" class="potalist"></div>
    <section id="potaUp" class="potaup">
      <h3>Online logbooks</h3>
      <p class="hint" id="potaUpNote"></p>
      <div class="row"><button type="button" class="sm" id="btnPotaUpload">Upload pending now</button></div>
    </section>
    <section id="potaWwff" class="potaup" hidden>
      <h3>WWFF</h3>
      <p class="hint">WWFF logs go by email to your country's log manager (wwff.co → Directory → your country; KFF in the US). <b>Email…</b> on a WWFF activation saves its file and opens an email to them: attach the file and send it.</p>
      <div class="row"><label class="grow">Log manager's email <input id="potaWwffTo" type="email" placeholder="e.g. the address on your country's WWFF page" autocomplete="off" /></label></div>
    </section>
    <section id="potaParc" class="potaup" hidden>
      <h3>PARC Community</h3>
      <p class="hint" id="potaParcNote"></p>
      <div class="row"><button type="button" class="sm" id="btnPotaParc">Upload ticked PARC logs</button></div>
    </section>
    <section id="potaTiles" class="potaup" hidden>
      <h3>Tiles on the Air</h3>
      <p class="hint" id="potaTilesNote"></p>
      <div class="row"><button type="button" class="sm" id="btnPotaTiles">Send ticked tiles to Tiles…</button></div>
    </section>
    <div class="row" style="justify-content:flex-end;margin-top:10px">
      <button value="cancel">Close</button>
      <button type="button" id="btnPotaSave" class="primary">Save selected</button>
    </div>
  </form>
</dialog>

<dialog id="dlgCols">
  <form method="dialog">
    <h2 style="margin-top:0">Logbook columns</h2>
    <p class="hint">Pick what the logbook shows. Everything is still stored and exported.</p>
    <div id="colList" class="collist"></div>
    <div class="row" style="justify-content:flex-end;margin-top:12px">
      <button type="button" class="sm" id="colReset">Defaults</button><div class="spacer"></div>
      <button value="cancel">Cancel</button><button value="ok" class="primary">OK</button>
    </div>
  </form>
</dialog>

<dialog id="dlgAwards" class="wide">
  <form method="dialog">
    <div class="row" style="align-items:center">
      <h2 style="margin:0">Awards progress</h2><div class="spacer"></div>
      <select id="awBand" class="sm"><option value="">All bands</option>${BANDS.map((b) => `<option value="${b.name}">${b.name}m</option>`).join('')}</select>
      <select id="awMode" class="sm"><option value="">All modes</option><option value="CW">CW</option><option value="PHONE">Phone</option><option value="DIGITAL">Digital</option></select>
    </div>
    <div id="awBody" class="awbody"></div>
    <div class="row" style="justify-content:flex-end;margin-top:10px">
      <button type="button" class="sm" id="btnGridMap">Show worked grids on the map</button>
      <button value="cancel">Close</button>
    </div>
  </form>
</dialog>

<dialog id="dlgCqAct">
  <form method="dialog">
    <h2 style="margin-top:0">What are you activating?</h2>
    <p id="cqActText"></p>
    <div class="row" style="justify-content:flex-end;margin-top:10px;flex-wrap:wrap">
      <button value="cancel">Cancel</button>
      <button value="plain">Plain CQ</button>
      <button value="set" class="primary">Set what I'm activating…</button>
    </div>
  </form>
</dialog>

<dialog id="dlgNear">
  <form method="dialog">
    <h2 style="margin-top:0">Activate from here</h2>
    <p class="hint" id="nearWhere"></p>
    <div id="nearList" class="nearlist"></div>
    <label id="nearGridRow"><span><input type="checkbox" id="nearGrid" checked /> Also set my grid to <b class="mono" id="nearGridVal"></b></span></label>
    <p class="hint">Distances are to each reference's listed location. Parks are areas, so make sure you're inside the boundary before activating.</p>
    <div class="row" style="justify-content:flex-end;margin-top:10px">
      <button value="cancel">Cancel</button>
      <button type="button" id="btnUseNear" class="primary">Use selected</button>
    </div>
  </form>
</dialog>

<dialog id="dlgLogQso" class="logdlg">
  <form method="dialog">
    <h2>Log QSO <span class="hint" id="lqSub"></span></h2>
    <div id="lqForm"></div>
    <div class="row lqedit" id="lqEdit" hidden>
      <button type="button" id="lqLook" title="Look the call up in your callbook again and fill in the empty name, QTH, state and grid (for a QSO logged offline). What's filled in is kept">Look up again</button>
      <label class="gr" title="Where you were for this contact (if you logged before setting your location)">My grid <input id="lqMyGrid" class="mono" maxlength="8" autocomplete="off" spellcheck="false" /></label>
    </div>
    <div class="row" style="justify-content:flex-end;margin-top:10px">
      <button value="cancel" formnovalidate>Cancel</button>
      <button value="ok" class="primary" id="lqSubmit">Submit</button>
    </div>
  </form>
</dialog>

<dialog id="dlgSpot">
  <form method="dialog">
    <h2 style="margin-top:0" id="spTitle">Spot me</h2>
    <div class="row">
      <label style="width:120px">Frequency (kHz) <input id="spFreq" inputmode="decimal" /></label>
      <label style="width:96px" title="Pick a band to fill in where you last were on it in this mode (or where the mode usually is); type over it if you're elsewhere">Band <select id="spBand"><option value="">—</option>${SPOT_BANDS.map((b) => `<option value="${b}">${bandLabel(b)}</option>`).join('')}</select></label>
      <label style="width:110px">Mode <select id="spMode">${SPOT_MODES.map((m) => `<option>${m}</option>`).join('')}</select></label>
      <label class="grow">Comment <input id="spComment" maxlength="120" /></label>
    </div>
    <div id="spTargets" class="sptargets"></div>
    <div id="spResults" class="sptargets"></div>
    <div class="row" style="justify-content:flex-end;margin-top:10px">
      <button value="cancel">Close</button>
      <button type="button" id="btnSendSpot" class="primary">Send spot</button>
    </div>
  </form>
</dialog>

<dialog id="dlgChoose">
  <form method="dialog">
    <h2 style="margin-top:0" id="chooseTitle">Choose the radio port</h2>
    <p class="hint" id="chooseHint"></p>
    <div id="chooseList" style="display:grid;gap:6px"></div>
    <div class="row" style="justify-content:flex-end;margin-top:10px"><button value="cancel">Cancel</button></div>
  </form>
</dialog>

<dialog id="dlgSettings">
  <form method="dialog">
    <h2 style="margin-top:0">Settings</h2>
    <div class="row">
      <label class="grow">My call <input id="sCall" autocapitalize="characters" /></label>
      <label style="width:130px" title="Your first name: macros use it as {MYNAME} (keyboard modes, CW), and contest logs where the exchange is a name">Name <input id="sMyName" autocomplete="given-name" /></label>
      <label style="width:80px">State <input id="sState" autocapitalize="characters" /></label>
      <label style="width:110px">Grid <input id="sGrid" placeholder="DM43cf" autocapitalize="characters" maxlength="8" /></label>
      <button type="button" class="sm" id="btnGps" title="Set grid from this device's location">${icon('pin')} GPS</button>
    </div>
    <div class="row">
      <label style="width:190px" title="IARU region: decides the band edges, the CW and phone segments and the usual digital frequencies (e.g. PSK and RTTY on 40 m). Auto works it out from your grid.">Region <select id="sRegion"><option value="0">Auto</option><option value="1">1 · Europe, Africa</option><option value="2">2 · the Americas</option><option value="3">3 · Asia, Pacific</option></select></label>
      <label style="width:290px" title="Before transmitting, DitDahDeck checks you're inside the band in your region and inside what your licence allows: a US class's CW, data and phone segments; for Canada, the UK, New Zealand, Australia, Japan, Germany, South Africa, India, Brazil, France, Italy, Spain, the Netherlands, Poland, Belgium, Austria, Switzerland, Sweden, Denmark and Finland, the bands (and power) your class may use (and for India's Restricted grade, the modes). Outside them it asks first. Another country: leave it not set, and only your region's band edges are checked.">Licence <select id="sLicence"><option value="">Not set or another country (band edges)</option>${LICENCE_CHOICES.map((g) => `<optgroup label="${g.country}">${g.ids.map((id) => `<option value="${id}">${licenceName(id)}</option>`).join('')}</optgroup>`).join('')}</select></label>
    </div>
    <div id="gridHint" class="gridhint" hidden></div>
    <h3>Thunderstorm warning</h3>
    <div class="row">
      <label title="Every 10 minutes while something is set in What I'm activating (the Activate page): thunderstorms in the forecast for your grid (Open-Meteo) and, in the US, National Weather Service thunderstorm and tornado alerts. It's a forecast, not a lightning detector: always watch the sky."><span><input type="checkbox" id="thOn" /> Warn me of thunderstorms while activating</span></label>
      <label title="Check even with nothing set to activate, e.g. at a home station with an outdoor antenna"><span><input type="checkbox" id="thAlways" /> Also when not activating</span></label>
    </div>
    <h3>Self-spotting</h3>
    <div class="row">
      <label class="grow">HOTA integration key <input id="sHotaKey" type="password" placeholder="from cqhota.app → My account" autocomplete="off" /></label>
      <label class="grow">Spothole API key <input id="sSpotholeKey" type="password" placeholder="optional; for SOTA, WWFF, WWBOTA, LLOTA…" autocomplete="off" /></label>
    </div>
    <div class="row">
      <label class="grow">GMA password <input id="sGmaPw" type="password" autocomplete="off" /></label>
      <label class="grow">Tiles spot PIN <input id="sTilesPin" type="password" autocomplete="off" /></label>
      <label class="grow" title="Your personal key from PARC Community (parc-community.com/developers). For log uploads, also give your consent once on the authorization page PARC sends you.">PARC API key <input id="sParcKey" type="password" autocomplete="off" placeholder="optional: parc_…" /></label>
      <label class="grow">Default spot comment <input id="sSpotComment" placeholder="e.g. QRP 5W" /></label>
    </div>
    <div class="row">
      <label><span><input type="checkbox" id="sClusterOn" /> Spot other programs on a DX cluster when there's no Spothole key</span></label>
      <label class="grow">Cluster <input id="sClusterHost" placeholder="ve7cc.net" autocomplete="off" /></label>
      <label style="width:90px">Port <input id="sClusterPort" type="number" min="1" max="65535" /></label>
    </div>
    <div class="row">
      <label><span><input type="checkbox" id="sShOn" /> Also spot me on <a href="https://www.spottedham.com/" target="_blank" rel="noopener">Spotted Ham</a></span></label>
      <label class="grow">Spotted Ham API key <input id="sShKey" type="password" placeholder="sh_… (spottedham.com → API Keys)" autocomplete="off" /></label>
      <label><span><input type="checkbox" id="sShFeed" /> Show Spotted Ham spots</span></label>
    </div>
    <p class="hint">POTA spots need no key. HOTA uses your cqhota.app integration key. For SOTA, WWFF, WWBOTA, GMA and the rest, the easy option is a DX cluster: no key, it logs in with just your callsign and posts e.g. "DX 14062.0 K7STY SOTA W7A/AW-001 CW". Cluster spots show on Spothole, HamAlert, cluster apps and spot maps, but SOTAwatch and the WWFF Spotline only take spots posted to them directly (SOTAwatch needs a SOTA account login; WWFF gives API keys on request). A Spothole key can forward to SOTA, WWFF, WWBOTA and GMA; ask Spothole's owner (M0TRT) for one. Spotted Ham is a general spotting board: with its key (sign in at spottedham.com, then API Keys in the callsign menu) every Spot me also goes there, with your first reference and the others in the comment. Its members' spots appear in the spot list when "Show Spotted Ham spots" is on. Keys are stored only on this device.</p>
    <h3>Callsign lookup</h3>
    <div class="row">
      <label class="grow">Look up with <select id="lkPrimary">${PROVIDERS.map((p) => `<option value="${p.id}">${p.label}</option>`).join('')}</select></label>
      <label class="grow">If not found, try <select id="lkFallback">${PROVIDERS.map((p) => `<option value="${p.id}">${p.label}</option>`).join('')}</select></label>
      <button type="button" class="sm" id="btnLkTest">Test</button>
    </div>
    <p class="hint" id="lkNote"></p>
    <div class="row"><label title="QSOs logged without internet get no name, QTH or grid. When the connection comes back, DitDahDeck looks those calls up and fills in what's empty (QSOs of the last two weeks; what you typed is kept). Log ⋯ → Fill in missing details does it for any QSOs"><span><input type="checkbox" id="lkAutoFill" /> Fill in QSOs logged offline once back online</span></label></div>
    <div class="row lk-qrz">
      <label class="grow">QRZ.com username <input id="lkQrzUser" autocapitalize="characters" autocomplete="off" /></label>
      <label class="grow">QRZ.com password <input id="lkQrzPass" type="password" autocomplete="off" /></label>
    </div>
    <div class="row lk-hamqth">
      <label class="grow">HamQTH callsign <input id="lkHqUser" autocapitalize="characters" autocomplete="off" /></label>
      <label class="grow">HamQTH password <input id="lkHqPass" type="password" autocomplete="off" /></label>
      <label class="grow">…or HamQTH API key <input id="lkHqKey" type="password" placeholder="hqk_…" autocomplete="off" /></label>
    </div>
    <p class="hint" id="lkTestOut"></p>
    <h3>Offline callsigns</h3>
    <p class="hint" id="ocNote">Look up US callsigns with no internet, and get call suggestions while you type in a pile-up.</p>
    <div class="row">
      <button type="button" class="sm" id="btnOcFcc">Download US database (FCC)</button>
      <button type="button" class="sm" id="btnOcImport">Import database file…</button>
      <input type="file" id="fOc" accept=".gz,.txt,.csv,application/gzip,text/plain" hidden />
      <button type="button" class="sm" id="btnOcExport">Save database file</button>
      <button type="button" class="sm" id="btnOcClear">Delete</button>
    </div>
    <div class="row">
      <button type="button" class="sm" id="btnScp">Download check-partial list (SCP)</button>
      <span class="hint" id="scpNote"></span>
    </div>
    <p class="hint">The US database comes from the FCC's weekly license file (about 170 MB to download, built on this device in a few minutes; it becomes a ~10 MB file). To skip the download on another device, press "Save database file" here, copy the file over and "Import" it there. Offline lookups are used when the online lookup can't be reached. The check-partial list (supercheckpartial.com) has ~50,000 active contest and DX calls worldwide.</p>
    <h3>Logbooks</h3>
    <div class="row"><label><span><input type="checkbox" id="sOfferBooks" /> Offer a logbook when I start an activation</span></label></div>
    <p class="hint">When you start activating a reference, DitDahDeck offers to make a logbook for it (or use the one already made for that reference and day), so the activation's QSOs are kept together. Logbook ⋯ → Logbooks… makes, renames and deletes them.</p>
    <h3>QSO recordings</h3>
    <div class="row">
      <label title="While you're on SSB or CW with the radio connected, its receive audio runs through a buffer; logging an SSB, CW, AM or FM QSO keeps the last seconds with it. Only what comes from the radio: your own voice is in it only if the radio monitors it. Kept on this device only (not synced)."><span><input type="checkbox" id="qaOn" /> Keep the radio audio with each SSB / CW QSO</span></label>
      <label>Length <select id="qaSec"><option value="30">30 s</option><option value="60">1 min</option><option value="120">2 min</option></select></label>
      <label title="The oldest recordings are deleted past this">Keep up to (MB) <input id="qaMax" type="number" min="20" max="5000" step="10" /></label>
    </div>
    <p class="hint" id="qaNote">A ▶ appears on the QSO in the logbook; click it to listen or save the WAV file.</p>
    <h3>Contest mode</h3>
    <div class="row"><label><span><input type="checkbox" id="sContest" /> Contest mode (any mode)</span></label></div>
    <p class="hint">Also the 🏆 button in the log bar. Pick the contest in its bar, and it knows the exchange (a box for each part, checked as you type), the dupe rule, the multipliers and the score. Its bar shows in the CW panel, beside RTTY and the other keyboard modes, and above the log bar on SSB.</p>
    <div class="row">
      <label class="grow">Call history <span class="profrow"><span class="hint" id="chInfo">None loaded</span><button type="button" class="sm" id="btnChLoad">Load a file…</button><button type="button" class="sm" id="btnChClear">Remove</button></span></label>
    </div>
    <p class="hint">A call history file (N1MM's format, such as those for NAQP, Sweepstakes or CWT from n1mmwp.hamdocs.com) fills in what each station sent last time as you type its call. Without one, an earlier QSO in the same contest fills in its name or state. Shown in grey until you change it.</p>
    <h3>Logging over UDP (WSJT-X protocol, e.g. Ham2K PoLo)</h3>
    <div class="row">
      <label><span><input type="checkbox" id="sUdpOn" /> Send logged QSOs</span></label>
      <label class="grow">Address <input id="sUdpHost" placeholder="127.0.0.1" /></label>
      <label style="width:100px">Port <input id="sUdpPort" inputmode="numeric" /></label>
    </div>
    <div class="row">
      <label class="grow">Client ID <input id="sUdpId" /></label>
      <label><span><input type="checkbox" id="sUdpStatus" /> Also send rig status</span></label>
      <label><span><input type="checkbox" id="sUdpDecodes" /> Send FT8/FT4 decodes (GridTracker)</span></label>
    </div>
    <p class="hint" id="udpNote"></p>
    <h3>N1MM-style UDP messages</h3>
    <div class="row">
      <label><span><input type="checkbox" id="sN1On" /> Send N1MM Logger+ messages</span></label>
      <label class="grow">Address <input id="sN1Host" placeholder="127.0.0.1" /></label>
      <label style="width:100px">Port <input id="sN1Port" inputmode="numeric" placeholder="12060" /></label>
      <label><span><input type="checkbox" id="sN1Radio" /> Radio info</span></label>
    </div>
    <p class="hint">For programs made to work with N1MM Logger+ (online score boards, rotator and amplifier control, packet and skimmer tools): each QSO as N1MM's <i>contactinfo</i>, and the radio's frequency and mode as <i>RadioInfo</i>. Not in the browser version.</p>
    <h3>Radio</h3>
    <div class="row">
      <label id="sProfPickL" hidden>Radio profile <select id="sProfPick" title="Switch to another saved radio; its settings show below"></select></label>
      <label class="grow">Save as <span class="profrow"><input id="sProfName" placeholder="e.g. Home FT-710" maxlength="15" title="Up to 15 characters (it shows next to Connect)" /><button type="button" class="sm" id="btnProfSave">Save</button><button type="button" class="sm" id="btnProfDel">Delete</button></span></label>
    </div>
    <p class="hint">A profile remembers the radio, CAT port and its settings, power, audio devices, TX level, CQ program and voice keyer source. Switch profiles here or from the menu next to Connect.</p>
    <div class="row findrow">
      <button type="button" class="sm" id="sFind" title="Ask each serial port which radio is there (read-only questions; nothing transmits)">Find my radio</button>
      <label class="hint inl" title="The FT-817, 818, 857 and 897 have no ID command and act on any 5 bytes they receive, so looking for them is a small risk for other radios: tick this only if you have one."><input type="checkbox" id="sFind817" /> FT-817/857/897</label>
      <p class="hint grow" id="sFindNote">Plug in and turn on the radio, then let DitDahDeck work out which radio it is, its port and speed.</p>
    </div>
    <div class="row">
      <label class="grow">Radio <select id="sRig">${RIG_MODELS_SORTED.map((r) => `<option value="${r.id}">${r.label}</option>`).join('')}</select></label>
      <label class="grow" title="Sample rate for the radio's USB audio. Auto lets the phone or computer choose; the FT-710 may need 44100 Hz.">Audio rate <select id="sARate"><option value="0">Auto</option><option value="44100">44100 Hz</option><option value="48000">48000 Hz</option></select></label>
      <label class="grow" title="Before a digital or CW transmission above this power, DitDahDeck asks first. Blank = half the radio's maximum.">Ask above (W) <input id="sPwrWarn" type="number" min="1" max="200" placeholder="½ max" /></label>
      <label class="grow" title="The power saved with each QSO (TX_PWR in ADIF) when DitDahDeck can't read it from the radio: no CAT, a radio that doesn't report it (QMX, truSDX, FT-817), or not connected. The radio's own reading is used whenever there is one.">Default TX power (W) <input id="sPwrDefault" type="number" min="0.1" max="2000" step="any" placeholder="none" /></label>
      <label class="grow">CAT baud <select id="sBaud">${[4800, 9600, 19200, 38400, 57600, 115200].map((b) => `<option>${b}</option>`).join('')}</select></label>
      <label class="grow">Stop bits <select id="sStop"><option>1</option><option>2</option></select></label>
      <label class="grow" title="How often DitDahDeck reads the radio (frequency, mode, meters). Slower suits Bluetooth, a busy USB hub or an older radio; faster gives quicker meters. PTT and frequency changes always go ahead of reads. Takes effect the next time you connect">Polling <select id="sPoll"><option value="normal">Normal</option><option value="fast">Fast (200 ms)</option><option value="slow">Slow (500 ms)</option><option value="vslow">Very slow (1 s)</option></select></label>
      <label class="grow" id="sSlotWrap">CW buffer memory (Yaesu) <select id="sSlot">${[1, 2, 3, 4, 5].map((n) => `<option>${n}</option>`).join('')}</select></label>
    </div>
    <div class="row">
      <label class="grow" title="Saved with each QSO (MY_RIG in ADIF). Blank = the radio picked above. Kept per radio profile.">Rig for the log <input id="sMyRig" maxlength="60" placeholder="the radio above" /></label>
      <label class="grow" title="Saved with each QSO (MY_ANTENNA in ADIF), e.g. EFHW at 30 ft. Kept per radio profile; the Activate page can set another one for an activation.">Antenna <input id="sMyAnt" maxlength="60" placeholder="e.g. EFHW at 30 ft" /></label>
    </div>
    <div id="netBox" class="row" hidden>
      <label class="grow" title="The computer running rigctld or FLRig (localhost is this one), or the FlexRadio itself: its address on the network">Host <input id="nrHost" placeholder="localhost or 192.168.1.20" autocapitalize="off" autocorrect="off" spellcheck="false" /></label>
      <label style="width:110px">Port <input id="nrPort" type="number" min="1" max="65535" /></label>
      <label style="width:130px" title="rigctld and the FlexRadio give power as a fraction of full power: this turns it into watts">Full power (W) <input id="nrMaxW" type="number" min="1" max="2000" /></label>
    </div>
    <div id="civBox" class="row" hidden>
      <label style="width:220px" title="Leave blank for the model's usual address">CI-V address (hex) <input id="civAddr" placeholder="model default" autocapitalize="characters" spellcheck="false" /></label>
    </div>
    <div id="uvk5Box" hidden>
      <div class="row"><label><span><input type="checkbox" id="sUvK5Hf" /> Allow 10 m and 6 m: an external low-pass or band-pass filter is fitted</span></label></div>
      <p class="warnbox">The UV-K5's own filters are for 2 m and 70 cm. On 10 m (28.074) and 6 m (50.313), without an external filter, its harmonics can be louder than the signal itself, so these bands stay off until you turn this on.</p>
    </div>
    <div id="manualBox" class="manualbox" hidden>
      <div class="row"><label class="grow">Fill in for <select id="mrPreset"><option value="">—</option><option value="pebble">Pebble HF (20 m, 5 W, VOX)</option><option value="uvk5">Quansheng UV-K5 / Baofeng (2 m + 70 cm FM)</option></select></label></div>
      <div class="row">
        <label class="grow">Name <input id="mrName" placeholder="e.g. Quansheng UV-K5" /></label>
        <label style="width:110px">Max power (W) <input id="mrMaxW" type="number" min="0.1" step="0.1" /></label>
      </div>
      <div class="mrchecks"><span class="hint">Bands</span>${BANDS.map((b) => `<label><input type="checkbox" data-mrband="${b.name}" /> ${b.name}m</label>`).join('')}</div>
      <div class="mrchecks"><span class="hint">Modes</span>${(['FM', 'USB', 'LSB', 'CW', 'AM', 'DATA-U'] as const).map((m) => `<label><input type="checkbox" data-mrmode="${m}" /> ${m === 'DATA-U' ? 'Digital (USB)' : m}</label>`).join('')}</div>
    </div>
    <div class="row" id="sPortRow">
      <label class="grow">CAT port <select id="sPort"></select></label>
      <button type="button" class="sm" id="sPortFind" style="align-self:flex-end">Find ports</button>
    </div>
    <p class="hint" id="sPortNote"></p>
    <div class="row" id="sLinesRow">
      <label class="grow" title="What the CAT port's DTR line does while DitDahDeck has it open">CAT port DTR <select id="sDtr"><option value="auto">Radio's usual</option><option value="off">Off</option><option value="on">On</option></select></label>
      <label class="grow" title="What the CAT port's RTS line does while DitDahDeck has it open">CAT port RTS <select id="sRts"><option value="auto">Radio's usual</option><option value="off">Off</option><option value="on">On</option></select></label>
    </div>
    <p class="hint" id="sLinesNote"></p>
    <div class="row">
      <label class="grow">Transmit (PTT) <select id="sPtt">
        <option value="cat">CAT command</option>
        <option value="vox">The interface or radio keys itself (VOX, SignaLink)</option>
        <option value="cat-rts">RTS on the CAT port</option>
        <option value="cat-dtr">DTR on the CAT port</option>
        <option value="port-rts">RTS on another port (Digirig)</option>
        <option value="port-dtr">DTR on another port</option>
      </select></label>
      <label class="grow" id="sPttPortWrap">PTT port <select id="sPttPort"></select></label>
      <button type="button" class="sm" id="btnPttTest" style="align-self:flex-end" title="Key the transmitter for 2 seconds the way you picked: power should show">Test PTT</button>
    </div>
    <p class="hint" id="sPttNote"></p>
    <div class="row">
      <label class="grow">CW sending <select id="sCwKey">
        <option value="cat">Radio's keyer memory, over CAT</option>
        <option value="cat-dtr">Key the DTR line of the CAT port</option>
        <option value="cat-rts">Key the RTS line of the CAT port</option>
        <option value="dtr">Key the DTR line on a second port</option>
        <option value="rts">Key the RTS line on a second port</option>
        <option value="tone">Audio tone, no cable (keyed tone in USB, CAT PTT)</option>
      </select></label>
      <label class="grow" id="sKeyPortWrap">Keying port <select id="sKeyPort"></select></label>
      <button type="button" class="sm" id="btnKeyTest" style="align-self:flex-end" title="Key the transmitter for 2 seconds (radio in CW mode): power should show">Test key</button>
    </div>
    <p class="hint" id="sCwKeyNote"></p>
    <div class="row">
      <label class="grow">Audio from radio <select id="sF8In"><option value="">Default input</option></select></label>
      <label class="grow">Audio to radio <select id="sF8Out"><option value="">Default output</option></select></label>
      <button type="button" class="sm" id="sF8Devs" style="align-self:flex-end">Find devices</button>
    </div>
    <p class="hint">Audio from/to the radio is used by the Digital screen (FT8, FT4, PSK, RTTY, Olivia, Contestia, Feld Hell, WSPR), the CW decoder and the Waterfall strip.</p>
    <p class="hint" id="rigNote"></p>
    <label><span><input type="checkbox" id="sAwake" /> Keep screen awake while connected</span></label>
    <label title="If the USB cable is bumped or RF knocks the connection off, open the radio again when it comes back, and make sure it isn't left transmitting"><span><input type="checkbox" id="sReconnect" /> Reconnect by itself if the USB connection drops</span></label>
    <div class="row"><button type="button" class="sm" id="sTot" title="The radio's own transmit time-out timer stops it transmitting after that long, even if DitDahDeck or the cable fails (FT-710 for now; other radios: in their menu)">Radio's time-out timer…</button></div>
    <h3>Radio tuning</h3>
    <div class="row">
      <label class="grow" title="The pitch you hear a CW signal at when it's tuned in (also called CW offset). The CW decoder listens there and the waterfall marks it; set on the radio too where it takes it over CAT (FT-710).">CW offset (Hz) <input id="tnCwOff" type="number" min="300" max="1050" step="10" /></label>
      <label class="grow" title="Receive filter width set when the radio goes to SSB (FT-710, FTDX10, FTDX101). 0 = leave the radio's setting alone.">SSB filter width (Hz) <input id="tnSsbW" type="number" min="0" max="4000" step="50" /></label>
      <label class="grow" title="Receive filter width set when the radio goes to a data mode for FT8, FT4, PSK and the rest (FT-710, FTDX10, FTDX101). 0 = leave the radio's setting alone.">Digital filter width (Hz) <input id="tnDigiW" type="number" min="0" max="4000" step="50" /></label>
    </div>
    <p class="hint" id="tnNote">The widths are set on radios that take them over CAT (the FT-710, FTDX10 and FTDX101 pick their nearest width). You can still change the width yourself afterwards; it's set again on the next mode change.</p>
    <h3>Rotator</h3>
    <div class="row">
      <label title="Hamlib's rotctld runs on this computer or another (a Raspberry Pi by the tower) and speaks to almost any rotator: Yaesu G-450/G-800/G-1000 through a GS-232 or ERC, SPID, Green Heron, Hy-Gain DCU, PstRotator… A GS-232 (or a controller that copies it) can also plug straight into a serial port.">Rotator <select id="rotKind"><option value="none">None</option><option value="rotctld">Hamlib rotctld (network)</option><option value="gs232">Yaesu GS-232 (serial port)</option></select></label>
      <label class="grow rotNet">Host <input id="rotHost" placeholder="localhost" autocomplete="off" spellcheck="false" /></label>
      <label class="rotNet">Port <input id="rotPort" type="number" min="1" max="65535" placeholder="4533" /></label>
      <button type="button" id="rotConnect" class="sm">Connect</button>
    </div>
    <div class="row"><label title="Clicking a spot also turns the beam toward that station (when its location is known)"><span><input type="checkbox" id="rotFollow" /> Point the beam at a spot when I click it</span></label></div>
    <p class="hint" id="rotNote">Once connected, the beam's heading shows at the top (⟲). Click it to turn to a bearing, the station you're working (short or long path), or to stop. A call's details (click a call) have Point beam too.</p>
    <h3>CW keyer</h3>
    <div class="row">
      <label class="grow">Keyer type <select id="ckType"><option value="iambic">Iambic paddle</option><option value="straight">Straight key</option><option value="bug">Bug (automatic dits)</option></select></label>
      <label class="grow" title="How a squeeze (both paddles) is sent">Keyer mode <select id="ckMode"><option value="A">Iambic A</option><option value="B">Iambic B</option><option value="U">Ultimatic (last paddle wins)</option></select></label>
      <label class="grow" title="For left-handed operators, or a paddle wired the other way round"><span><input type="checkbox" id="ckSwap" /> Swap paddles</span></label>
    </div>
    <div class="row">
      <label class="grow">Key comes in from <select id="ckInput"><option value="keys">Keyboard or USB paddle (types keys)</option><option value="midi">MIDI (e.g. a Vail adapter)</option></select></label>
      <label class="grow" id="ckMidiWrap">MIDI device <select id="ckMidi"><option value="">Any MIDI input</option></select></label>
      <button type="button" class="sm" id="ckMidiFind" style="align-self:flex-end">Find MIDI devices</button>
    </div>
    <div class="row">
      <label class="grow" title="Keyer speed. Also set on the radio's keyer where it takes it over CAT, and the − / + buttons on the CW keyboard change it.">Speed (WPM) <input id="ckWpm" type="number" min="5" max="50" /></label>
      <label class="grow" title="A tone from this computer or phone while CW is sent: for your paddle in CW practice, and for keyboard CW when the radio's own sidetone is off"><span><input type="checkbox" id="ckSide" /> Local sidetone</span></label>
      <label class="grow">Sidetone pitch (Hz) <input id="ckTone" type="number" min="300" max="1200" step="10" /></label>
      <label class="grow">Sidetone volume <input id="ckVol" type="range" min="0" max="1" step="0.05" /></label>
      <button type="button" class="sm" id="ckTest" style="align-self:flex-end" title="Play a short test with the sidetone (nothing is transmitted)">Test sidetone</button>
    </div>
    <p class="hint">Keyboard: [ or Z = dit, ] or X = dah, Space = straight key. MIDI: note 1 = dit, note 2 = dah, other notes = straight key. Your key keys the sidetone and CW practice; DitDahDeck doesn't key the radio from a paddle, so plug the paddle into the radio for on-air sending (its own keyer).</p>
    <h3>FT8</h3>
    <div class="row">
      <label class="grow">Decode depth <select id="sF8Depth"><option value="1">Fast</option><option value="2">Normal</option><option value="3">Deep</option></select></label>
      <label style="width:110px">Give up after <input id="sF8Rep" inputmode="numeric" /></label>
      <label style="width:150px" title="How long a skipped (or given-up) station is left alone when hunting">Skip for (min) <input id="sF8Skip" inputmode="numeric" /></label>
    </div>
    <div class="row"><label><span><input type="checkbox" id="sF8CmtOn" /> Comment on FT8/FT4 QSOs</span></label><label class="grow">Comment <input id="sF8Cmt" placeholder="DitDahDeck FT8" maxlength="80" /></label></div>
    <div class="row"><label><span><input type="checkbox" id="sF8Queue" /> Work everyone who calls: stations calling while I'm in a QSO wait in line and are answered in turn</span></label></div>
    <div class="row"><label title="A station on the Waiting list may be in a QSO with someone else when it's their turn">Call waiting stations <select id="sF8QWhen"><option value="now">right away, even if they're in another QSO</option><option value="free">when they're free (calling CQ, or done with their other QSO)</option></select></label></div>
    <div class="row" data-only="android"><button type="button" class="sm" id="btnGpsTime">Set FT8 clock from GPS</button><span class="hint" id="gpsTimeNote">For the field without internet. Works where the device reports satellite time (most Android phones); computers don't.</span></div>
    <p class="hint" id="sF8Note"></p>
    <h3>Band activity colours <span class="hint">(first matching line wins, like WSJT-X)</span></h3>
    <div class="colortable" id="sF8Colors"></div>
    <div class="row"><button type="button" class="sm" id="btnF8ColorReset">Reset colours</button></div>
    <h3>PSK, RTTY, Olivia, Contestia, Feld Hell, fldigi and WSPR</h3>
    <p class="hint">Pick them from the mode menu at the top left of the Digital screen (where FT8 and FT4 are). They use the radio audio devices (Settings → Radio) and the TX level above. Keyboard modes: click a signal on the waterfall to read it, type to reply. WSPR: decodes every even minute and lists who was heard; Start beacon sends your call, grid and power, and "Heard me" shows who reported you on wspr.live.</p>
    <div class="row"><label class="inl" title="Normally modes the radio in Settings → Radio can't use are greyed out in the Digital screen's mode menu (the QMX can't send PSK, say), with the reason on hover"><input type="checkbox" id="sAllModes" /> Show every digital mode, even ones this radio can't use</label></div>
    <h3>JS8</h3>
    <div class="row">
      <label><span><input type="checkbox" id="sJs8Auto" /> Answer SNR?, GRID? and INFO? automatically</span></label>
      <label><span><input type="checkbox" id="sJs8HbAck" /> Acknowledge heartbeats (HEARTBEAT SNR)</span></label>
      <label style="width:190px" title="Send a heartbeat by itself, only while JS8 is open, the radio is idle and you haven't sent anything for this long">Heartbeat every <select id="sJs8HbEvery"><option value="0">Off</option><option value="10">10 min</option><option value="15">15 min</option><option value="30">30 min</option><option value="60">60 min</option></select></label>
      <label style="width:190px">Also decode <select id="sJs8Also"><option value="">Nothing else</option><option value="Normal">Normal</option><option value="Fast">Fast</option><option value="Turbo">Turbo</option><option value="Slow">Slow</option></select></label>
    </div>
    <div class="row"><label class="grow">INFO reply <input id="sJs8Info" maxlength="60" placeholder="e.g. FT-710 50W EFHW, DitDahDeck" /></label></div>
    <p class="hint">JS8 stations expect SNR? and GRID? to be answered by the program, as JS8Call does. <b>Acknowledge heartbeats</b> answers another station's @HB HEARTBEAT with the SNR you heard it at ("K9AHO HEARTBEAT SNR -17"), as JS8Call's heartbeat network does: once per station in 10 minutes, never while you're sending; it's a transmission, so leave it off unless you're at the radio or allowed to operate unattended. With this on, DitDahDeck answers a question sent to your call at the next free cycle (once per station and question every 2 minutes, never while you're sending). INFO? is answered only when there's an INFO reply. "Also decode" listens to a second speed at the same time (more work for the computer or phone); you send on the speed picked on the Digital screen.</p>
    <h3>Companion apps (JS8Call, WSJT-X / JTTY)</h3>
    <div class="row">
      <label><span><input type="checkbox" id="cpOn" /> Log what they log</span></label>
      <label style="width:150px">WSJT-X port <input id="cpWsjtx" inputmode="numeric" /></label>
      <label style="width:150px">JS8Call port <input id="cpJs8" inputmode="numeric" /></label>
    </div>
    <p class="hint" id="cpNote">JS8 and the new JTTY keyboard mode (WSJT-X 3.2) run in their own apps. Point them at DitDahDeck and their contacts land in your DitDahDeck log, then go on to PoLo, QRZ, Club Log, World Radio League and LoTW. WSJT-X: Settings → Reporting → UDP Server 127.0.0.1, port above (use a different port from PoLo's 2237), and tick "Accept UDP requests". JS8Call: Settings → Reporting → API, UDP server 127.0.0.1 and the port above. The radio's CAT port can only be used by one app: give WSJT-X/JS8Call the FT-710's second (Standard) COM port, or let them use "Hamlib NET rigctl"/none. Desktop app (and Android, for apps on your network).</p>
    <h3 hidden>Voice keyer</h3>
    <div class="row" hidden>
      <label class="grow">Messages from <select id="sVkSrc"><option value="auto">Automatic</option><option value="dvs">Radio's voice memories (FT-710 DVS, Icom T1–T8)</option><option value="clips">Clips recorded in DitDahDeck</option></select></label>
      <label class="grow">Labels (1–5, comma separated) <input id="sVkLabels" /></label>
      <label class="grow">Clip level <input type="range" id="sVkLevel" min="0.05" max="1" step="0.01" /></label>
    </div>
    <p class="hint" hidden>Clips play through "Audio to radio" (above) with PTT keyed over CAT. On the FT-710, clips need SSB audio from USB (rear); the radio's own DVS memories need no setup.</p>
    <h3>Online logbooks</h3>
    <div class="row">
      <label class="grow">QRZ Logbook API key <input id="upQrzKey" type="password" autocomplete="off" placeholder="from qrz.com → Logbook → Settings" /></label>
      <label><span><input type="checkbox" id="upQrzAuto" /> Upload each QSO</span></label>
    </div>
    <div class="row">
      <label class="grow">Club Log email <input id="upClEmail" autocomplete="off" /></label>
      <label class="grow">Club Log app password <input id="upClPass" type="password" autocomplete="off" /></label>
      <label style="width:120px">Callsign <input id="upClCall" autocapitalize="characters" placeholder="(your call)" /></label>
    </div>
    <div class="row">
      <label class="grow">Club Log API key <input id="upClApi" type="password" autocomplete="off" placeholder="application key from Club Log" /></label>
      <label><span><input type="checkbox" id="upClAuto" /> Upload each QSO</span></label>
    </div>
    <label><span><input type="checkbox" id="upHold" /> Hold new QSOs for review: don't send them to online logbooks automatically</span></label>
    <p class="hint">With this on, tidy the log first, then use Logbook ⋯ → Upload pending, or select QSOs and ⋯ → Send selected to online logbooks. The UDP logger still gets each QSO straight away.</p>
    <p class="hint" id="upNote">Keys stay on this device. Club Log's real-time upload needs an application API key, which Club Log issues on request (helpdesk), plus an app password. Uploads need the desktop or Android app.</p>
    <h3>World Radio League</h3>
    <div class="row">
      <label class="grow">WRL API key <input id="upWrlKey" type="password" autocomplete="off" placeholder="worldradioleague.com → Integrations → Developer API" /></label>
      <label class="grow">Logbook <select id="upWrlBook"><option value="">Default logbook</option></select></label>
      <button type="button" class="sm" id="btnWrlBooks" style="align-self:flex-end">Load logbooks</button>
    </div>
    <div class="row">
      <label><span><input type="checkbox" id="upWrlAuto" /> Upload each QSO</span></label>
      <button type="button" class="sm" id="btnWrlTest">Test key</button><span class="hint" id="wrlNote"></span>
    </div>
    <h3>Tiles on the Air</h3>
    <div class="row">
      <label class="grow">Tiles API key <input id="upTilesKey" type="password" autocomplete="off" placeholder="tilesontheair.com → Profile → API key" /></label>
    </div>
    <p class="hint">Sends a tile activation (its ADIF plus distance, elevation and bonuses) from Logbook ⋯ → Activation log files. Self-spots to Tiles use the spot PIN under Spots.</p>
    <h3>eQSL.cc</h3>
    <div class="row">
      <label class="grow">eQSL username (callsign) <input id="upEqUser" autocomplete="off" autocapitalize="characters" /></label>
      <label class="grow">eQSL password <input id="upEqPass" type="password" autocomplete="off" /></label>
      <label class="grow" title="Only if your eQSL account has more than one QTH">QTH nickname <input id="upEqNick" autocomplete="off" placeholder="optional" /></label>
    </div>
    <div class="row">
      <label><span><input type="checkbox" id="upEqAuto" /> Upload each QSO</span></label>
      <button type="button" class="sm" id="btnEqConf">Download eQSLs received</button>
      <span class="hint" id="eqNote"></span>
    </div>
    <p class="hint">eQSL's upload interface doesn't accept some special characters in passwords; if uploads are refused, try a simpler password on eQSL. Uploaded QSOs show <i class="upb">E</i>, confirmed ones <i class="upb conf">E</i>.</p>
    <h3>LoTW (Logbook of The World)</h3>
    <div class="row">
      <label class="grow">TQSL station location <input id="upLotwLoc" placeholder="as named in TQSL, e.g. Home" list="lotwLocs" /></label>
      <datalist id="lotwLocs"></datalist>
      <label style="width:150px" title="The callsign certificate to sign with (blank = the one the station location uses)">Certificate <input id="upLotwCall" autocapitalize="characters" placeholder="your call" /></label>
      <button type="button" class="sm" id="btnLotwFind" style="align-self:flex-end">Read from TQSL</button>
    </div>
    <div class="row">
      <label class="grow">TQSL program (optional) <input id="upLotwPath" placeholder="found automatically" /></label>
      <label><span><input type="checkbox" id="upLotwAuto" /> Sign &amp; upload new QSOs every 30 min</span></label>
    </div>
    <div class="row">
      <label class="grow">LoTW website username <input id="upLotwUser" autocomplete="off" autocapitalize="characters" /></label>
      <label class="grow">LoTW website password <input id="upLotwPass" type="password" autocomplete="off" placeholder="for downloading confirmations" /></label>
    </div>
    <div class="row">
      <button type="button" class="sm" id="btnLotwUp">Sign &amp; upload unsent</button>
      <button type="button" class="sm" id="btnLotwUpTq" title="Opens TQSL to sign, so it can ask for your certificate's password itself">Sign in TQSL…</button>
      <button type="button" class="sm" id="btnLotwExport">Export unsent for LoTW (.adi)</button>
      <button type="button" class="sm" id="btnLotwConf">Download confirmations</button>
      <span class="hint" id="lotwNote"></span>
    </div>
    <p class="hint">LoTW only takes logs signed with your callsign certificate, which lives in ARRL's TQSL program. In the desktop app, DitDahDeck hands the log to TQSL (installed, with a station location set up), which signs it with your certificate and uploads it: no password goes through DitDahDeck. If your certificate has a password, use <b>Sign in TQSL…</b>: TQSL opens and asks for it in its own window (automatic uploads need a certificate without one). On Android, export the file and sign it with TQSL on a computer. Confirmations show as <i class="upb">L</i> in the logbook and count toward awards.</p>
    <h3>Confirmations</h3>
    <div class="row">
      <label><span><input type="checkbox" id="upConfLotw" /> Download LoTW confirmations once a day</span></label>
      <label><span><input type="checkbox" id="upConfEqsl" /> Download eQSLs received once a day</span></label>
      <label title="On the phone or tablet, also when it's on mobile data (otherwise only on Wi-Fi)"><span><input type="checkbox" id="upConfMobile" /> Also over mobile data</span></label>
    </div>
    <p class="hint">Quietly, when DitDahDeck starts (if the last check was over a day ago) and once a day while it's open: only what's new since the last check. A failed check (sign-in, site down) says so once and tries again the next day. Needs the LoTW website login or the eQSL account below.</p>
    <h3>HamQTH logbook</h3>
    <div class="row">
      <label><span><input type="checkbox" id="upHqLog" /> Use my HamQTH logbook</span></label>
      <label class="grow" title="Only if the log isn't your HamQTH login's (another call you manage there)">Log's callsign <input id="upHqCall" autocapitalize="characters" autocomplete="off" placeholder="your HamQTH login" /></label>
      <label><span><input type="checkbox" id="upHqAuto" /> Upload each QSO</span></label>
    </div>
    <p class="hint">Uses the HamQTH login or API key under Callsign lookups. One QSO at a time, as you log (HamQTH asks apps not to send thousands at once: upload an old log on hamqth.com instead).</p>
    <h3>Wavelog / Cloudlog</h3>
    <div class="row">
      <label class="grow">Address <input id="upWlUrl" autocapitalize="off" autocomplete="off" spellcheck="false" placeholder="https://log.example.com" /></label>
      <label class="grow">API key (read+write) <input id="upWlKey" type="password" autocomplete="off" placeholder="Wavelog → your account → API keys" /></label>
    </div>
    <div class="row">
      <label class="grow">Station location <select id="upWlStation"><option value="">Load them first</option></select></label>
      <button type="button" class="sm" id="btnWlStations" style="align-self:flex-end">Load station locations</button>
      <label><span><input type="checkbox" id="upWlAuto" /> Upload each QSO</span></label>
      <span class="hint" id="wlNote"></span>
    </div>
    <h3>Ham365 / HRDLOG.net</h3>
    <div class="row">
      <label class="grow">Callsign <input id="upH365Call" autocapitalize="characters" autocomplete="off" placeholder="your callsign" /></label>
      <label class="grow" title="HRDLOG emails it to you when you register (it's not your password)">Upload code <input id="upH365Code" type="password" autocomplete="off" /></label>
      <label><span><input type="checkbox" id="upH365Auto" /> Upload each QSO</span></label>
    </div>
    <p class="hint">Ham365 and HRDLOG.net share one logbook. The upload code is in the email from HRDLOG when you registered (Ham365 → your account shows it too).</p>
    <h3>Spot list</h3>
    <div class="row">
      <label class="grow" title="Leave out spots older than this (also in Spot Filters)">Max age <select id="spMaxAge">${[5, 10, 15, 20, 30, 60].map((m) => `<option value="${m}">${m} min</option>`).join('')}</select></label>
      <label class="grow" title="How often spots are fetched">Refresh every <select id="spRefresh">${[30, 60, 90, 120, 180, 300].map((s) => `<option value="${s}">${s < 120 ? `${s} s` : `${s / 60} min`}</option>`).join('')}</select></label>
      <label class="grow" title="Hide spots farther away than this. 0 = no limit. Spots with no known location always show."><span>Max distance (<span id="spDistUnit">mi</span>)</span> <input id="spMaxDist" type="number" min="0" step="50" placeholder="0 = no limit" /></label>
    </div>
    <h3>Alerts</h3>
    <div class="row">
      <label class="grow">Watch calls <input id="alCalls" placeholder="VK9XX, 3Y*, W1AW" autocapitalize="characters" /></label>
      <label class="grow">Watch references <input id="alRefs" placeholder="US-1061, W7A/*, KFF-*" autocapitalize="characters" /></label>
      <label class="grow">Any spot from <input id="alProgs" placeholder="SOTA, WWBOTA" /></label>
    </div>
    <div class="chaselist"><span class="hint">To chase (☆ beside a reference in the spot list; alerted when spotted, taken off once worked):</span> <span id="alChase"></span></div>
    <div class="row">
      <label><span><input type="checkbox" id="alNewPark" /> Parks I haven't hunted</span></label>
      <label><span><input type="checkbox" id="alNewDxcc" /> New DXCC entities</span></label>
      <label><span><input type="checkbox" id="alSound" /> Sound</span></label>
      <label><span><input type="checkbox" id="alNotify" /> Notification when DitDahDeck is in the background</span></label>
      <label title="Say the spot out loud: call, park, band and mode. Handy when you aren't looking at the screen."><span><input type="checkbox" id="alVoice" /> Say it out loud</span></label>
      <label><span><input type="checkbox" id="alVoicePh" /> with phonetics</span></label>
    </div>
    <div class="row sndrow">
      ${([['watch', 'Watch list'], ['newOne', 'New park / new DXCC'], ['event', 'Event stations']] as const).map(([k, l]) => `
      <label class="grow">${l} sound <span class="profrow"><select id="alSnd_${k}">${SOUNDS.map((o) => `<option value="${o.id}">${o.label}</option>`).join('')}</select><button type="button" class="sm" data-sndtest="${k}" title="Play it">${icon('play')}</button></span></label>`).join('')}
      <label style="width:150px">Volume <input type="range" id="alVol" min="0.05" max="1" step="0.05" /></label>
      <label class="grow" title="With a radio on USB, the computer's default output can be the radio's sound card: Automatic keeps alert sounds on this computer's speakers or headphones">Play alerts on <select id="alOut"><option value="auto">Automatic (not the radio's sound card)</option><option value="">The system's default output</option></select></label>
    </div>
    <div class="row">
      <button type="button" class="sm" id="btnHunted">Import POTA hunted parks…</button>
      <input type="file" id="fHunted" accept=".csv,.txt,.adi,.adif,text/csv,text/plain" hidden />
      <button type="button" class="sm" id="btnHuntedClear" title="Forget the imported hunted-parks list (parks in your log still count)">Clear hunted parks</button>
      <span class="hint" id="huntedNote"></span>
    </div>
    <div class="row">
      <label>Other programs <select id="huntSig" class="sm">${Object.keys(HUNTED_FORMATS).map((s) => `<option>${s}</option>`).join('')}</select></label>
      <button type="button" class="sm" id="btnHuntRefs" title="A file of the references you've worked in that program (its own export: SOTA's chaser CSV, WWFF Logsearch…). NEW SUMMIT, NEW WWFF… then count those too.">Import worked references…</button>
      <input type="file" id="fHuntRefs" accept=".csv,.txt,.adi,.adif,text/csv,text/plain" hidden />
      <button type="button" class="sm" id="btnHuntRefsClear" title="Forget the imported list for this program (references in your log still count)">Clear</button>
      <span class="hint" id="huntRefsNote"></span>
    </div>
    <div class="row">
      <button type="button" class="sm" id="btnActivated">Import POTA activated parks…</button>
      <input type="file" id="fActivated" accept=".csv,.txt,text/csv,text/plain" hidden />
      <button type="button" class="sm" id="btnActivatedClear">Clear activated parks</button>
      <span class="hint" id="activatedNote"></span>
    </div>
    <p class="hint">On pota.app, open My Stats and download your hunter park list (CSV) and your activator park list (CSV), then import them here. Both count in Awards. Parks in your log and imported ADIF count too. Spots for parks you haven't hunted get a NEW PARK tag.</p>
    <h3>PSK Reporter</h3>
    <div class="row">
      <label><span><input type="checkbox" id="pskUp" /> Report the stations I decode (FT8/FT4, JS8 and the keyboard modes)</span></label>
      <label class="grow">Antenna (optional) <input id="pskAnt" placeholder="EFHW on POTA33H mast" /></label>
    </div>
    <p class="hint" id="pskNote"></p>
    <h3>Usage statistics</h3>
    <label><span><input type="checkbox" id="usOn" /> Send an anonymous usage report once a day</span></label>
    <p class="hint">It says which app version, which computer or phone system, which radio model, which features and modes you used, which services are set up (yes or no) and roughly how many QSOs (0, 1–9, 10–49, 50+). No callsign, grid, frequencies, passwords or log. Your country is worked out from the connection; your address isn't kept. Totals are on <a href="https://www.ditdahdeck.com/stats.html" target="_blank" rel="noopener">ditdahdeck.com/stats</a>.</p>
    <div class="row"><button type="button" class="sm" id="btnUsShow">Show the report</button></div>
    <pre id="usReport" class="mono" hidden style="white-space:pre-wrap;font-size:12px;max-height:240px;overflow:auto"></pre>
    <h3>Offline (field) use</h3>
    <div class="row">
      <button type="button" class="sm" id="btnSaveRefs">Save parks &amp; summits near my grid</button>
      <span class="hint" id="offRefsNote"></span>
    </div>
    <p class="hint">Saves every reference within ~50 km so "What can I activate here?" works without signal. Self-spots made without signal are queued and sent when you're back online.</p>
    <p><b>Maps saved for offline</b> <span class="hint">(Save map for offline in a schedule, a trip or the Activate page; each is deleted a week after its date)</span></p>
    <div id="offAreas"></div>
    <div class="row"><span class="hint grow" id="tileNote">Map files kept on this device: …</span><button type="button" class="sm" id="btnTileClear">Clear all kept maps</button></div>
    <h3>Events</h3>
    <p class="hint">Special-event operations: a list of callsigns and dates. Spots from event stations get a tag, you can show only event stations (Hide ▾ menu), and DitDahDeck tracks how many you've worked. Click an event to change its stations, dates and goal.</p>
    <div id="evList" class="evlist"></div>
    <div class="row">
      <select id="evTemplate" class="sm">${EVENT_TEMPLATES.map((t, i) => `<option value="${i}">${t.emoji} ${esc(t.name)}</option>`).join('')}</select>
      <button type="button" class="sm" id="btnEvAdd">+ Add event</button>
    </div>
    <label class="inl" title="After an event or contest you made QSOs in has ended: how it went, a picture to share, and its log ready to send"><input type="checkbox" id="evWrap" /> Show a wrap-up when an event or contest I took part in ends</label>
    <h3>Waterfall strip</h3>
    <div class="row">
      <label class="grow" hidden>Audio from radio <select id="wfIn"><option value="">Same as FT8</option></select></label>
      <label style="width:140px">Height <select id="wfH">${[100, 140, 180, 240].map((n) => `<option value="${n}">${n}px</option>`).join('')}</select></label>
    </div>
    <p class="hint">The Waterfall button shows the radio's receive audio across the bottom of the screen. Click a signal to tune to it. It uses the radio audio chosen above (one input, shared with FT8, the CW decoder and the other digital modes, so the radio's USB audio is only opened once). PSK, RTTY, Olivia, Feld Hell and WSPR on the Digital screen use the same height. It works with any radio whose audio reaches this device (FT-710 and QMX over USB; G90 through an audio interface). The FT-710 doesn't send its own scope over CAT, so DitDahDeck draws it from the audio.</p>
    <h3>Phone</h3>
    <p class="hint">For DitDahDeck on a phone (most of these need the Android app).</p>
    <label><span><input type="checkbox" id="phKeep" /> Keep running with the screen off (radio, spots, FT8 decoding and logging carry on; shows a notification with Log and Spot me)</span></label>
    <label><span><input type="checkbox" id="phUnkey" /> Stop transmitting when the app goes to the background or the screen turns off (a phone call always stops it)</span></label>
    <div class="row">
      <label style="width:220px">Battery saver <select id="phSaver"><option value="auto">Below 30% (not charging)</option><option value="on">Always on</option><option value="off">Off</option></select></label>
    </div>
    <p class="hint">Battery saver refreshes spots a third as often. The phone's battery shows in the activation strip.</p>
    <label><span><input type="checkbox" id="phTabs" /> Tabs along the bottom on a phone (Spots, Activate, Digital, Log, More)</span></label>
    <label><span><input type="checkbox" id="phHaptic" /> Vibrate when a QSO is logged, an activation is valid, and on swipes</span></label>
    <label><span><input type="checkbox" id="phNear" /> Suggest nearby parks and summits when Activate opens with nothing set (uses this device's location)</span></label>
    <label><span><input type="checkbox" id="phBt" /> Connect to the radio over Bluetooth (a Bluetooth serial adapter for CAT, paired in Android's settings)</span></label>
    <div class="row"><span class="hint grow" id="phBtName"></span><button type="button" class="sm" id="phBtPick">Choose the adapter…</button></div>
    <label><span><input type="checkbox" id="phUsb" /> Connect when the radio's USB cable is plugged in</span></label>
    <div class="row">
      <label style="width:240px">Volume keys <select id="phVol"><option value="off">Change the volume</option><option value="tune">Tune the radio (one step each)</option><option value="ptt">Hold to transmit (PTT)</option></select></label>
      <label class="grow"><span><input type="checkbox" id="phHead" /> A headset or Bluetooth button turns PTT on and off</span></label>
    </div>
    <p class="hint">PTT from the buttons only works while connected, and the usual transmit timeout still applies.</p>
    <div class="row"><span class="hint grow" id="phBattState"></span><button type="button" class="sm" id="phBattBtn" title="Opens Android's battery optimization list: pick DitDahDeck there and turn optimization off">Open battery settings…</button></div>
    <label><span><input type="checkbox" id="phYou" /> Use the phone's wallpaper colors (Android 12 and newer)</span></label>
    <label><span><input type="checkbox" id="phUpd" /> Tell me when a newer version of DitDahDeck is out</span></label>
    <div id="macSec">
      <h3>Desktop app</h3>
      <label><span><input type="checkbox" id="mbOn" /> Show the frequency and activation count in the menu bar (the system tray on Windows and Linux), with Spot me and Log</span></label>
      <div class="row"><button type="button" class="sm" id="mcCheck">Check this computer…</button><span class="hint">Radio serial port, microphone permission and TQSL.</span></div>
    </div>
    <h3>Display</h3>
    <div class="row">
      <label class="grow">Text size <select id="dBase">${[8, 9, 10, 11, 12, 13, 14, 15, 16, 18].map((n) => `<option value="${n}">${n}px</option>`).join('')}</select></label>
      <label class="grow" title="Buttons and menus in the bars at the top of each screen">Menus <select id="dMenu"><option value="0">Same as text</option>${[8, 9, 10, 11, 12, 13, 14, 15, 16, 18].map((n) => `<option value="${n}">${n}px</option>`).join('')}</select></label>
      <label class="grow">Spot list <select id="dTable">${[8, 9, 10, 11, 12, 13, 14, 15, 16, 18].map((n) => `<option value="${n}">${n}px</option>`).join('')}</select></label>
      <label class="grow"><span><input type="checkbox" id="dLogBar" /> Show the log bar</span></label>
      <label class="grow">Log bar <select id="dLog">${[8, 9, 10, 11, 12, 13, 14, 16, 18].map((n) => `<option value="${n}">${n}px</option>`).join('')}</select></label>
      <label class="grow">Frequency <select id="dFreq">${[26, 30, 34, 40, 48].map((n) => `<option value="${n}">${n}px</option>`).join('')}</select></label>
      <label class="grow">Theme <select id="dTheme"><option value="system">Match the computer (light / dark)</option>${THEMES.map((t) => `<option value="${t.id}">${t.label}</option>`).join('')}</select></label>
      <label title="From dusk to dawn at your grid square, switch to the theme picked here"><span><input type="checkbox" id="dAutoNight" /> Change theme after dark</span></label>
      <label class="grow" id="dNightWrap" title="Dusk is dim and warm; Night is red (keeps night vision, but hard on some eyes)">After dark use <select id="dNightTheme">${THEMES.map((t) => `<option value="${t.id}">${t.label}</option>`).join('')}</select></label>
      <label class="grow" id="dNightDimWrap" title="Darken the whole screen after dark as well">Darken after dark <input type="range" id="dNightDim" min="0" max="70" step="5" /> <span id="dNightDimV" class="hint"></span></label>
      <label style="width:130px">Accent <span class="profrow"><input type="color" id="dAccent" style="min-width:44px;padding:2px" /><button type="button" class="sm" id="dAccentReset" title="Use the theme's accent">↺</button></span></label>
      <label style="width:170px" title="The Activate page's highlight: the selected tab, the call you're working, headings. Text on it is black or white, whichever is easier to read.">Activate highlight <span class="profrow"><input type="color" id="dActColor" style="min-width:44px;padding:2px" /><button type="button" class="sm" id="dActColorReset" title="Use the accent">↺</button></span></label>
      <label class="grow">Power meter <select id="dPoUnit"><option value="w">Watts</option><option value="pct">Percent</option></select></label>
      <label style="width:150px" title="Watts at the right-hand end of the PO meter. 0 = the radio's maximum power. Set it so the meter agrees with a wattmeter.">PO full scale W <input id="dPoFull" inputmode="numeric" placeholder="auto" /></label>
      <label style="width:190px" title="Colours that stay apart with colour-blindness: connected / transmitting, worked / new, errors, and the program colours on the map">Colour-blind colours <select id="dCvd"><option value="off">Off</option><option value="rg">Red-green (most common)</option><option value="by">Blue-yellow</option></select></label>
      <label style="width:150px" title="Shows the radio's supply voltage in the top bar (radios that report it over CAT: the Yaesus, Icoms, and the G90 and QMX when their firmware does) and warns when it drops below this. Blank = no warning.">Low battery below V <input id="dLowV" inputmode="decimal" placeholder="e.g. 11.8" /></label>
      <label class="grow">Distances <select id="dUnits"><option value="mi">Miles</option><option value="km">Kilometres</option></select></label>
      <label class="grow">Font <select id="dFont"><option value="system">System</option><option value="rounded">Rounded</option><option value="mono">Monospace</option></select></label>
    </div>
    <div class="row">
      <label><span><input type="checkbox" id="dTogether" /> Map and Logbook together (each button shows or hides its half; the map then shows the logbook's QSOs)</span></label>
      <label style="width:190px">Logbook goes <select id="dLogPlace"><option value="right">to the right of the map</option><option value="below">below the map</option></select></label>
    </div>
    <div class="row"><button type="button" class="sm" id="btnEditLayout">Edit layout…</button><span class="hint">Move sections, rig-bar controls and toolbar buttons; hide what you don't use; put the side pane left or right.</span></div>
    <div class="row"><button type="button" class="sm" id="btnResetView">Reset layout</button><span class="hint">DitDahDeck comes back as you left it: the layout, the logbook's filters, the spot list's sort and search, where the map was. This puts all of that back to the start.</span></div>
    <p class="hint">Changes preview live; Cancel puts them back.</p>
    <h3>Map</h3>
    <div class="row">
      <label><span><input type="checkbox" id="moSpots" /> Spots</span></label>
      <label class="grow">Spots shown <select id="moModes"><option value="filters">Same as the spot list</option><option value="cw">CW only</option><option value="ssb">Phone only</option><option value="data">Data only</option><option value="cw+ssb">CW and phone</option></select></label>
      <label><span><input type="checkbox" id="moLabels" /> Callsign labels</span></label>
      <label><span><input type="checkbox" id="moGrey" /> Day and night (greyline)</span></label>
      <label title="The table of spots by band and continent under the map"><span><input type="checkbox" id="moAct" /> Band activity table</span></label>
    </div>
    <div class="row">
      <label class="grow">Grid squares <select id="moGrids"><option value="off">Off</option><option value="worked">Worked grids</option><option value="unworked">Not-worked grids</option><option value="both">Worked and not-worked</option></select></label>
      <label class="grow">My QSOs <select id="moQsos"><option value="off">Off</option><option value="today">Today</option><option value="activation">This activation</option><option value="all">All</option></select></label>
      <label style="width:140px">Range ring <select id="moRange"><option value="0">Off</option>${[100, 250, 500, 1000, 2000].map((n) => `<option value="${n}">${n} ${settings.units}</option>`).join('')}</select></label>
    </div>
    <div class="row heardcols">
      <span class="lbl">Heard me</span>
      <label title="Receivers that reported you to PSK Reporter">PSK Reporter <input type="color" id="moHeardPsk" /></label>
      <label title="Skimmers on the Reverse Beacon Network">RBN <input type="color" id="moHeardRbn" /></label>
      <label style="width:150px">Lines <select id="moHeardLines"><option value="thin">Thin</option><option value="bold">Bold</option><option value="off">Dots only</option></select></label>
      <button type="button" class="sm" id="moHeardReset">Default colours</button>
    </div>
    <div class="row heardcols">
      <span class="lbl">My QSOs</span>
      <label title="Logged contacts on the map: dots and the lines to them">Logged <input type="color" id="moQsoCol" /></label>
      <label title="QSOs selected in the logbook">Selected <input type="color" id="moQsoSel" /></label>
    </div>
    <p class="hint">Not-worked grids are drawn for the part of the world on screen (zoom in to see them). In Digital mode the map shows only spots for the digital mode you're on.</p>
    <label>Map style <select id="sMapStyle">${MAP_STYLES.map((m) => `<option value="${m.id}">${m.label}</option>`).join('')}</select></label>
    <label>Custom map tiles URL <input id="sTiles" placeholder="Empty: OpenFreeMap (can be saved for offline use)" /></label>
    <p class="hint">Leave empty for the standard map. A custom raster address like <code>https://tile.example.org/{z}/{x}/{y}.png</code> replaces it; places you view are kept, but areas can't be saved ahead from a custom server.</p>
    <label>CW macros, one per line as <code>Label | text</code> — {MYCALL} {MYNAME} {CALL} {STATE} {PARK}
      <textarea id="sMacros" rows="5"></textarea>
    </label>
    <details><summary class="hint">CAT traffic</summary><div class="row" style="align-items:center;gap:8px"><label style="display:flex;align-items:center;gap:6px;margin:0" title="The radio is asked for its frequency, meters and so on several times a second. Off: each of those is shown once, so the commands you send stand out"><input type="checkbox" id="conPolls" /> Show repeated polling</label><button type="button" class="sm" id="conCopy">Copy</button><button type="button" class="sm" id="conClear">Clear</button></div><div class="console" id="console"></div></details>
    <p class="hint about">DitDahDeck ${__APP_VERSION__} · © ${new Date().getFullYear() > 2026 ? `2026–${new Date().getFullYear()}` : 2026} Ivan Moore · <a href="https://github.com/ivanemoore/ditdahdeck/blob/main/docs/HOWTO.md" target="_blank" rel="noopener">How-To guide</a> · <button type="button" class="linkbtn" id="btnSetupAgain">Run setup again</button></p>
    <div class="row" style="justify-content:flex-end;margin-top:10px">
      <button value="cancel">Cancel</button>
      <button value="ok" class="primary">Save</button>
    </div>
  </form>
</dialog>
`;
}
