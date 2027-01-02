import { sideways, WheelSteps } from '../wheelsteps';
import { drawScaleBase } from '../ui/freqscale';
import { touchZoom } from '../ui/touchzoom';
import { icon } from '../ui/icons';
// FT8 screen: waterfall, band activity, my activity, TX controls, hunting and the automatic QSO sequence.
import { bandOf, FT4_FREQS, FT8_FREQS, MSK144_FREQS, otherFreqs, Q65_FREQS } from '../bands';
import { parseQ65, Q65_NSPS } from '../digi/wsjt/q65modes';
import { WSPR_DIALS } from '../digi/wspr';
import { autoSpot, bestSpot, freeLanes, occupancy, type Lane } from '../digi/lanes';
import { ageText, Roster, type RosterSort } from './roster';
import { dxccOf, loadDxcc } from '../dxcc';
import type { Qso as LogQso } from '../log/qso';
import type { Radio, RadioState } from '../radio/types';
import { rigInfo, type Settings } from '../settings';
import { errText, onReopen as onAudioReopen, radioAudioGone, reopen as reopenAudio, sinceReopenMs } from '../audiohub';
import { Ft8Engine, guessRadioDevice, listAudioDevices, MSK_HZ, q65TxHz, type DigiMode, type Ft8Decode } from './engine';
import { BAND_KEEP, BAND_ONLY, bandTrim, cqIsForMe, DEFAULT_BAND_KEEP, customMatch, DEFAULT_CUSTOM_HUNT, doneToday, HUNT_MODES, matches, passesBandFilter, pickTarget, tagsFor, type BandOnly, type HideWorked, type HuntCtx, type HuntMode } from './hunt';
import { bindLookMenu, lookFrom, lookMenuHtml, placeMenu, WfView } from '../wfview';
import { categoryOf, colorCss, colorsWithDefaults, COLOR_CATS } from './colors';
import type { HelpSection } from '../ui/help';
import { afterTx, answer, callCq, contestRst, fmtReport, isStdCall, newQso, onDecode, parse, txMessage, type Parsed, type Qso as SeqQso } from './messages';

export interface Ft8Contact { mode: DigiMode; call: string; grid?: string; rstSent: string; rstRcvd: string; freqHz: number; timeOn: string; country?: string;
  /** Contest: the exchanges (our serial or state / theirs; or the grids in a grid contest) and the contest. */
  stx?: string; srx?: string; contestId?: string }
export interface Ft8Deps {
  settings: () => Settings;
  save: () => void;
  radio: () => Radio | null;
  state: () => RadioState;
  setPtt: (on: boolean, maxMs?: number) => Promise<void>;
  log: (dir: string, text: string) => void;
  flash: (msg: string, bad?: boolean) => void;
  /** Log a finished contact. Resolves to the record, or null if it was a duplicate of the same QSO. */
  logContact: (c: Ft8Contact) => Promise<LogQso | null>;
  /** The whole log (for worked-before checks). */
  qsos: () => LogQso[];
  /** Contest mode with an FT8/FT4 contest: its id, and our exchange for the RTTY Roundup message (null in a grid contest). */
  contest?: () => { id: string; exch: string | null } | null;
  /** Is this call a spotted activator? */
  activatorOf: (call: string) => { sig: string; refs: string[] } | undefined;
  /** A reference you haven't worked, any program. */
  isNewRef?: (ref: string, sig: string) => boolean;
  /** Worked before, but not on this band in digital modes. */
  isNewRefBandMode?: (ref: string, sig: string, band: string) => boolean;
  /** Resolve the CQ word to use ('' = plain CQ), asking the operator if needed. null = cancelled. */
  cqWord: () => Promise<string | null>;
  programs: string[];
  /** Waterfall colours changed (the main screen's strip follows). */
  onPalette?: () => void;
  /** The station the current QSO is with (null when none): shown on the map. */
  onTarget?: (t: { call: string; grid?: string; stage: string } | null) => void;
  /** Check the power before transmitting (resolves false to cancel). */
  powerOk?: () => Promise<boolean>;
  /** A non-FT mode (PSK31, RTTY, OLIVIA, HELL, WSPR…) was picked, or null when going back to FT8/FT4 or leaving. */
  onOther?: (mode: string | null) => void;
  /** A band was picked in a keyboard mode: move the receiver to this audio frequency. */
  onOtherTune?: (audioHz: number) => void;
  /** US state for a callsign, when it's known (offline database); undefined while looking it up. */
  stateOf?: (call: string) => string | undefined;
  /** Stations that have reported hearing us (PSK Reporter, last hour). */
  heardMe?: () => Set<string>;
  /** Every decode (for PSK Reporter). */
  onDecoded?: (list: { msg: string; freq: number; snr: number }[], mode: DigiMode, slot: number) => void;
}

const esc = (s: string | undefined | null) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const hhmmss = (t: number) => new Date(t).toISOString().slice(11, 19).replace(/:/g, '');
const MAX_HZ = 3000;

export const ft8Html = (programs: string[]) => `
<section class="ft8" id="ft8View" hidden>
  <div class="f8head">
    <select id="f8Q65" class="sm" aria-label="Q65 period and tone spacing" title="Q65 period (seconds) and tone spacing: 30A for 6 m ionoscatter, 60A for 6 m and 2 m EME, 60B–D on the microwave bands" hidden>${['15A', '15B', '15C', '30A', '30B', '30C', '30D', '60A', '60B', '60C', '60D', '60E', '120A', '120B', '120C', '120D', '120E'].map((m) => `<option>${m}</option>`).join('')}</select>
    <select id="f8Mode" class="sm f8title" aria-label="Mode"><optgroup label="WSJT"><option>FT8</option><option>FT4</option><option value="MSK144" title="MSK144: meteor scatter on 6 m and 2 m (15-second periods, the whole period sent, decoded ping by ping)">MSK144</option><option value="Q65" title="Q65: weak and fading signals (6 m ionoscatter, EME, rain scatter); pick the period and tone spacing beside it">Q65</option></optgroup><optgroup label="Keyboard"><option value="PSK31">PSK31</option><option value="PSK63">PSK63</option><option value="PSK125">PSK125</option><option value="RTTY">RTTY</option><option value="OLIVIA" title="Olivia and Contestia: pick which, and the tones/bandwidth, in the menu next to the waterfall">Olivia / Contestia</option><option value="MFSK" title="MFSK16/32 and THOR8–22: the NBEMS modes (flmsg traffic); pick which in the menu next to the waterfall">MFSK / THOR</option><option value="HELL">Feld Hell</option><option value="FLDIGI" title="Any other fldigi mode (DominoEX, MT63, Throb, the other MFSK and THOR speeds…) through a running fldigi">fldigi…</option></optgroup><optgroup label="Messaging"><option value="JS8" title="JS8 (JS8Call's mode): keyboard chat, heartbeats and directed messages in 15-second slots">JS8</option></optgroup><optgroup label="Beacon"><option value="WSPR">WSPR</option></optgroup><optgroup label="Pictures"><option value="SSTV" title="SSTV: receive slow-scan TV pictures (Robot, Martin, Scottie, PD); the mode is read from each picture's header">SSTV (receive)</option></optgroup></select>
    <select id="f8Band" class="sm" aria-label="Band"></select>
    <div class="spacer"></div>
    <span class="hint" id="f8Dt" title="Median time offset (DT) of recent decodes">DT —</span>
    <button class="sm icob" id="f8Sync" title="Time sync: shift DitDahDeck's FT8 clock by the median DT of recent decodes" aria-label="Time sync">${icon('sync')}</button>
    ${lookMenuHtml('f8', true)}
    <button class="sm icob" id="f8Help" title="Help for the Digital screen: what every button does" aria-label="Help">${icon('help')}</button>
    <button class="sm icob" id="f8Back" title="Spots: show them beside the Digital screen (click again to hide)" aria-label="Spots">${icon('spots')}</button>
    <button class="sm icob" id="f8Act" title="Activate: your activation and the hunter pile-up" aria-label="Activate">${icon('megaphone')}</button>
    <button class="sm icob" id="f8Map" title="Map: show it beside the Digital screen (click again to hide)" aria-label="Map">${icon('map')}</button>
    <button class="sm icob" id="f8Log" title="Logbook: show it beside the Digital screen (click again to hide)" aria-label="Logbook">${icon('book')}</button>
    <button class="sm" id="f8Gear" aria-label="Settings" title="Digital settings">${icon('gear')}</button>
  </div>
  <div class="f8wfwrap">
    <canvas id="f8Scale" height="22"></canvas>
    <div class="noaudiobar" hidden><span></span><button type="button" class="sm" data-reopen-audio="1">Reopen audio</button></div>
    <canvas id="f8Wf" height="120"></canvas>
    <div class="f8txline" id="f8TxLine" title="Your transmit frequency"></div>
    <div class="f8rxline" id="f8RxLine" hidden title="The station you're working"></div>
  </div>
  <div class="f8ctl">
    <div class="grp">
      <button class="sm" id="f8Cq" title="Call CQ until you click it again (green = calling CQ)">CQ</button>
      <button class="sm" id="f8Tx" title="Enable or disable transmitting">Enable TX</button>
      <button class="sm" id="f8Halt" title="Stop transmitting now (also stops CQ and hunting)">Halt</button>
      <button class="sm" id="f8Skip" title="Give up on this station for a while (Settings → Digital) and move on">Skip</button>
      <button class="sm" id="f8Clear" title="Clear the current sequence so nothing is sent next">Clear</button>
      <button class="sm" id="f8Test" title="Transmit a 5-second tone at your Tx offset: check audio level, power, and that the USB connection survives transmitting">Test TX</button>
    </div>
    <div class="grp">
      <label class="hint" title="The program in your CQ, e.g. POTA → CQ POTA K7STY DM43. AUTO uses what you're activating. Blank = plain CQ. DX or NA work too.">CQ Program <input id="f8CqWord" class="sm cqw mono" maxlength="4" autocapitalize="characters" placeholder="POTA" /></label>
      <label class="hint">Hunt <select id="f8Hunt" class="sm" aria-label="Hunt">${HUNT_MODES.map((m) => `<option value="${m.id}">${m.label}</option>`).join('')}</select></label>
      <select id="f8HuntProg" class="sm" aria-label="Program"><option value="">Any program</option>${programs.map((p) => `<option>${p}</option>`).join('')}</select>
      <button class="sm" id="f8HuntEdit" title="Choose what the custom hunt answers" hidden>Edit…</button>
      <button class="sm icob" id="f8Contest" title="Contest mode: pick an FT8/FT4 contest (PRO DIGI and RTTY Roundup send RST + serial or state; FT4 Field Day, WW Digi and ARRL Digital the grids), with its CQ, dupes, multipliers and score" aria-label="Contest mode">${icon('trophy')}</button>
    </div>
    <div class="grp">
      <label class="hint">Tx <input id="f8TxHz" class="sm" inputmode="numeric" /> Hz</label>
      <select id="f8Even" class="sm" aria-label="Transmit slot"><option value="1">Tx 1st</option><option value="0">Tx 2nd</option></select>
      <select id="f8AutoLane" class="sm" aria-label="Automatic Find spot" title="Automatic Find spot: check every few minutes, between your transmissions, and move your Tx offset only if its spot is no longer clear (never during a QSO; in Hound mode it stays above 1000 Hz)"><option value="0">Auto: off</option>${[1, 2, 5, 10].map((m) => `<option value="${m}">Auto: ${m} min</option>`).join('')}</select>
      <button class="sm" id="f8Lane" title="Move your Tx offset to the clearest spot: no signals decoded there in the last minute and nothing showing on the waterfall. The green marks on the scale are the open lanes.">Find spot</button>
      <label class="hint" title="Keep your Tx offset when answering"><input type="checkbox" id="f8Hold" /> Hold Tx</label>
      <label class="hint f8houndset" title="DXpedition (Fox/Hound) mode: for a DXpedition running WSJT-X as Fox. You call above 1000 Hz; when the Fox sends your report, your R+report goes where the Fox called you; the QSO ends and logs at RR73 (no 73). Calling stops after 2 minutes unless you press Enable TX again."><input type="checkbox" id="f8Hound" /> Hound</label>
      <label class="hint f8lvlset" title="Transmit audio level: raise until power stops rising (no ALC)">TX level <input type="range" id="f8Level" min="0.02" max="1" step="0.01" /> <span id="f8LevelV" class="mono"></span></label>
    </div>
  </div>
  <div class="f8contest" id="f8ContestHost"></div>
  <div class="f8qso" id="f8Qso"><span class="hint">Click a CQ to answer it, or press CQ.</span></div>
  <div class="f8queue" id="f8Queue" hidden></div>
  <div class="f8statusbar">
    <span class="f8slot" title="Position in the 15 s slot (red = your transmit slot)"><i id="f8Prog"></i></span>
    <span class="f8lvl" title="Receive audio level — aim for green"><i id="f8Lvl"></i></span>
    <span class="hint f8status" id="f8Status">Connect the radio to start listening</span>
  </div>
  <div class="f8cols">
    <div class="f8col">
      <div class="f8colh"><b>Band activity</b><span class="hint" id="f8BandN"></span><div class="spacer"></div>
        <div class="dropdown"><button class="mini icob" id="f8FiltBtn" title="Filters: which decodes to list" aria-label="Filters" aria-haspopup="true">${icon('filter')}</button>
          <div class="menu f8filtmenu" id="f8FiltMenu" hidden>
            <label>Show <select id="f8Show" class="sm" aria-label="Show" title="Which decodes to list (stations calling you always show)"><option value="all">All decodes</option><option value="cq">CQs only</option><option value="cq73">CQs and 73s</option></select></label>
            <div class="f8only"><span class="hint">Only show (any of these):</span>${BAND_ONLY.map((o) => `<label title="${o.title}"><input type="checkbox" data-bonly="${o.id}" /> ${o.label}</label>`).join('')}</div>
            <label>Hide worked <select id="f8HideWkd" class="sm" aria-label="Hide worked" title="Hide stations already in your log"><option value="off">No</option><option value="any">Worked on any band</option><option value="band">Worked on this band</option></select></label>
            <label class="f8custl" title="Only the decodes your Custom hunt (Hunt → Custom…) would answer: its rules, lists and limits, so the list and what gets called line up"><input type="checkbox" id="f8BandCustom" /> Match my Custom hunt</label>
            <label>Keep <select id="f8Keep" class="sm" aria-label="Keep" title="How much Band activity to keep: older decodes drop off the top (not while you're scrolled up reading them)">${BAND_KEEP.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select></label>
            <label id="f8RosterExpL" hidden>Roster keeps stations for <select id="f8RosterExp" class="sm" aria-label="Keep stations" title="Drop a station from the roster when it hasn't been heard for this long">${[2, 5, 10, 15, 30].map((m) => `<option value="${m}">${m} min</option>`).join('')}</select></label>
            <p class="hint">Stations calling you always show.</p>
          </div></div><button class="mini icob" id="f8RosterTgl" title="Call roster: one line per station heard (call, grid, country, state, signal, how long ago, whether they heard you), instead of every decode" aria-label="Call roster">${icon('roster')}</button><button class="mini icob" id="f8ClrBand" title="Clear band activity" aria-label="Clear band activity">${icon('trash')}</button><button class="mini icob" id="f8FollowBand" title="Stay at the bottom: keep showing the newest decodes" aria-label="Stay at the bottom" aria-pressed="false">${icon('follow')}</button><button class="mini icob" id="f8Key" title="Help: what every button, label and colour means" aria-label="Help">${icon('help')}</button></div>
      <div class="f8list" id="f8List"><p class="hint pad">Decodes appear here every 15 seconds. Click a station's line to call it now, or click its callsign to add it to the Waiting list.</p></div>
      <div class="f8list f8roster" id="f8Roster" hidden><p class="hint pad">Stations appear here as they're heard, one line each. Click one to call it.</p></div>
    </div>
    <div class="f8col">
      <div class="f8colh"><b>My activity</b><span class="hint" id="f8MineN"></span><div class="spacer"></div><button class="mini icob" id="f8ClrMine" title="Clear my activity" aria-label="Clear my activity">${icon('trash')}</button><button class="mini icob" id="f8FollowMine" title="Stay at the bottom: keep showing the newest lines" aria-label="Stay at the bottom" aria-pressed="false">${icon('follow')}</button><button class="mini icob" id="f8HelpMine" title="Help: what every button means" aria-label="Help">${icon('help')}</button></div>
      <div class="f8list" id="f8Mine"><p class="hint pad">Your transmissions, stations calling you, and logged QSOs.</p></div>
    </div>
  </div>
</section>
<dialog id="dlgHunt" class="wide">
  <form method="dialog">
    <h2 style="margin-top:0">Custom hunt</h2>
    <p class="hint">Answers a CQ that matches <b>any</b> ticked rule or any list below. Stations in your lists are answered first. Directed CQs not meant for you (CQ DX from your own country, CQ EU…) are still skipped.</p>
    <h3>Rules</h3>
    <div class="huntgrid">
      <label><input type="checkbox" id="hcNewDxcc" /> New DXCC (never worked)</label>
      <label><input type="checkbox" id="hcNewDxccBand" /> New DXCC on this band</label>
      <label><input type="checkbox" id="hcNewGrid" /> New grid (never worked)</label>
      <label><input type="checkbox" id="hcNewGridBand" /> New grid on this band</label>
      <label><input type="checkbox" id="hcNewCall" /> New callsign (never worked)</label>
      <label><input type="checkbox" id="hcDx" /> DX (outside my country)</label>
      <label><input type="checkbox" id="hcAct" /> Activators <select id="hcProg" class="sm"><option value="">any program</option>${programs.map((p) => `<option>${p}</option>`).join('')}</select></label>
      <label title="Activators at a park, summit… you haven't worked (NEW PARK, NEW SUMMIT…), even stations you've worked before. Uses the program chosen next to Activators."><input type="checkbox" id="hcNewRefs" /> New references (parks, summits… not worked)</label>
    </div>
    <h3>Lists <span class="hint">(spaces or commas between entries)</span></h3>
    <label>Callsigns <span class="hint">— * is a wildcard: VK*, */P, 3Y0J</span><textarea id="hcCalls" rows="2" class="mono" spellcheck="false" autocapitalize="characters"></textarea></label>
    <label>Countries <span class="hint">— names or prefixes: Japan, JA, VK, Brazil</span><textarea id="hcCountries" rows="2" spellcheck="false"></textarea></label>
    <label>Grids <span class="hint">— squares or fields: FN31, FN, PM9*</span><textarea id="hcGrids" rows="2" class="mono" spellcheck="false" autocapitalize="characters"></textarea></label>
    <label>Continents <span class="hint">— NA SA EU AF AS OC AN</span><input id="hcConts" class="mono" autocapitalize="characters" /></label>
    <h3>Limits</h3>
    <div class="huntgrid">
      <label><input type="checkbox" id="hcNotB4" /> Skip stations already worked on this band</label>
      <label>Only if signal is at least <input id="hcSnr" class="sm" style="width:70px" inputmode="numeric" placeholder="any" /> dB</label>
    </div>
    <div class="row" style="justify-content:flex-end;margin-top:12px">
      <button value="cancel">Cancel</button>
      <button value="ok" class="primary" id="hcSave">Save &amp; hunt</button>
    </div>
  </form>
</dialog>`;

export function initFt8(deps: Ft8Deps) {
  const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
  const S = () => deps.settings().ft8;
  const engine = new Ft8Engine();
  let qso: SeqQso = newQso();
  let txEnabled = false;
  let txEven = true;
  let transmitting = false;
  let scheduledSlot = -1;
  let qsoStart = 0;
  let recentDts: { dt: number }[] = [];
  let txNow: string | null = null;
  let visible = false;
  let sessionQsos = 0;
  let lastCount = 0;
  let startedAt = 0;
  /** QSOs given up after reports started: a late answer from that station picks them back up (30 min). */
  const unfinished = new Map<string, { q: SeqQso; start: number; even: boolean; at: number }>();
  const UNFINISHED_MS = 30 * 60_000;
  const gaveUp = new Map<string, number>(); // call → time we gave up on / skipped it (left alone for skipMin when hunting)
  const skipMs = () => Math.max(1, S().skipMin ?? 30) * 60_000;
  /** A station picked on the map: answer it as soon as it's heard calling CQ (or finishing a QSO). */
  let priority: { call: string; until: number } | null = null;
  /** Keep a list scrolled to the newest (bottom) entry unless the user scrolled up to read older ones. */
  const following = (list: HTMLElement) => (list.id === 'f8List' ? S().followBand : S().followMine) === true;
  const appendStick = (list: HTMLElement, el: HTMLElement, max: number) => {
    const atBottom = following(list) || list.scrollHeight - list.scrollTop - list.clientHeight < 40;
    list.append(el);
    while (list.children.length > max) list.firstElementChild?.remove();
    if (atBottom) list.scrollTop = list.scrollHeight;
  };
  const placeholders = new Set<string>(['f8List', 'f8Mine']);
  let cqWordNow = '';
  // In a contest with the RTTY Roundup exchange (PRO DIGI, RTTY Roundup in FT8/FT4): our serial number or state.
  const me = () => ({ call: deps.settings().myCall.toUpperCase(), grid: deps.settings().myGrid || 'AA00', cqMod: cqWordNow || undefined, exch: deps.contest?.()?.exch ?? undefined });

  engine.mode = S().mode;
  { const q = parseQ65(S().q65 ?? '30A'); if (q) engine.q65 = q; }
  $<HTMLSelectElement>('f8Q65').value = S().q65 ?? '30A';
  $<HTMLSelectElement>('f8Q65').addEventListener('change', (e) => {
    const q = parseQ65((e.target as HTMLSelectElement).value);
    if (!q) return;
    halt(false);
    engine.q65 = q; S().q65 = (e.target as HTMLSelectElement).value; deps.save();
    syncModeUi(); renderQso();
  });
  engine.clockOffsetMs = S().clockMs;
  engine.depth = S().depth;
  engine.level = S().level;
  engine.onError = (m) => deps.log('err', `FT8: ${m}`);
  // A slot's transmission ends by itself in ~13 s (FT8) or ~5 s (FT4): a stuck one is cut well before the 3-minute limit.
  engine.onPtt = (on) => { void deps.setPtt(on, engine.mode === 'FT4' ? 12_000 : engine.mode === 'Q65' ? engine.slotMs + 5_000 : 20_000); };
  engine.onTx = (m) => { txNow = m; renderQso(); };
  // Development (?demo): feed decodes by hand to test the sequencer.
  if (new URLSearchParams(location.search).has('demo')) (window as unknown as { __ft8feed?: unknown }).__ft8feed = (slot: number, list: Ft8Decode[]) => engine.onDecodes?.(slot, list, false);

  // ---------------- Mode (FT8 / FT4) ----------------
  /** The keyboard or beacon mode in use instead of FT8/FT4 ('' = FT8/FT4). */
  let other = S().other ?? '';
  const freqs = (): Record<string, number> => (other === 'WSPR' ? WSPR_DIALS : other ? otherFreqs(other)?.dials ?? {} : engine.mode === 'FT4' ? FT4_FREQS : engine.mode === 'MSK144' ? MSK144_FREQS : engine.mode === 'Q65' ? Q65_FREQS : FT8_FREQS);
  function syncModeUi() {
    $<HTMLSelectElement>('f8Mode').value = other || engine.mode;
    $('ft8View').classList.toggle('kbdmode', !!other);
    // Fox/Hound is an FT8-only convention.
    (document.querySelector('.f8houndset') as HTMLElement | null)?.toggleAttribute('hidden', engine.mode !== 'FT8');
    const ok = deps.radio()?.caps.bands;
    $('f8Band').innerHTML = `<option value="" hidden>—</option>${Object.entries(freqs()).filter(([b]) => (ok ? ok.includes(b) : b !== '2' && b !== '70c')).sort((x, y) => x[1] - y[1]).map(([b, hz]) => `<option value="${b}">${b}m · ${(hz / 1e6).toFixed(4).replace(/0$/, '')}</option>`).join('')}`;
    { const cur = bandOf(deps.state().freqHz)?.name ?? ''; const sel = $<HTMLSelectElement>('f8Band'); sel.value = [...sel.options].some((o) => o.value === cur) ? cur : ''; }
    $('f8Q65').hidden = engine.mode !== 'Q65' || !!other;
    const sl = engine.slotMs / 1000;
    const [a, b] = engine.mode === 'FT4' ? [':00 :15 :30 :45', ':07 :22 :37 :52'] : sl === 30 ? [':00', ':30'] : sl === 60 ? ['even minutes', 'odd minutes'] : sl === 120 ? ['even 2 min', 'odd 2 min'] : [':00/:30', ':15/:45'];
    $<HTMLSelectElement>('f8Even').options[0].text = `Tx 1st (${a})`;
    $<HTMLSelectElement>('f8Even').options[1].text = `Tx 2nd (${b})`;
  }
  syncModeUi();
  $<HTMLSelectElement>('f8Mode').addEventListener('change', async (e) => {
    const v = (e.target as HTMLSelectElement).value;
    if (v !== 'FT8' && v !== 'FT4' && v !== 'MSK144' && v !== 'Q65') {
      halt(false);
      if (engine.running) stop();
      other = v; S().other = v; deps.save();
      syncModeUi();
      deps.onOther?.(v);
      // Follow the mode on the radio, as FT8 <-> FT4 does: to this mode's usual frequency on the same band (RTTY on 40 m
      // → 7.080), through the band menu, which also sets the data mode and the receive offset.
      const band = bandOf(deps.state().freqHz)?.name, sel = $<HTMLSelectElement>('f8Band');
      if (band && freqs()[band] && deps.radio() && deps.state().connected && [...sel.options].some((o) => o.value === band)) {
        sel.value = band; sel.dispatchEvent(new Event('change'));
      }
      return;
    }
    const wasOther = !!other;
    other = ''; S().other = '';
    const m = v as DigiMode;
    halt(false);
    qso = newQso();
    engine.mode = m;
    S().mode = m;
    deps.save();
    recentDts = [];
    syncModeUi();
    renderQso();
    // Follow the mode on the radio: FT8 <-> FT4 frequency on the same band.
    const band = bandOf(deps.state().freqHz)?.name;
    const r = deps.radio();
    if (band && freqs()[band] && r && deps.state().connected) await r.setFrequency(freqs()[band]).catch(() => undefined);
    if (wasOther) { deps.onOther?.(null); if (visible) void autoStart(); }
  });

  // ---------------- Controls ----------------
  $<HTMLInputElement>('f8TxHz').value = String(S().txHz);
  $<HTMLInputElement>('f8Hold').checked = S().holdTx;
  $<HTMLInputElement>('f8Hound').checked = !!S().hound;
  $<HTMLSelectElement>('f8Hunt').value = S().hunt;
  $<HTMLSelectElement>('f8HuntProg').value = S().huntProgram;
  S().autoCall = S().hunt !== 'off'; // picking a Hunt mode means hunting
  const syncHuntUi = () => {
    $('f8HuntProg').hidden = S().hunt !== 'activators' && S().hunt !== 'newrefs';
    $('f8HuntEdit').hidden = S().hunt !== 'custom';
    $<HTMLSelectElement>('f8Hunt').value = S().hunt;
    $('f8Hunt').classList.toggle('on', S().hunt !== 'off');
  };
  syncHuntUi();
  $<HTMLInputElement>('f8TxHz').addEventListener('change', (e) => {
    const v = Math.round(Number((e.target as HTMLInputElement).value));
    setTxHz(Number.isFinite(v) ? v : 1500);
  });
  $<HTMLInputElement>('f8Hold').addEventListener('change', (e) => { S().holdTx = (e.target as HTMLInputElement).checked; deps.save(); });
  $<HTMLInputElement>('f8Hound').addEventListener('change', (e) => {
    S().hound = (e.target as HTMLInputElement).checked; deps.save();
    if (S().hound) {
      if (qso.cqMode && qso.stage !== 'idle') cqOff();
      houndCallHz();
      mineNote('Hound mode on: click the DXpedition\'s CQ to call it. You call above 1000 Hz; its report moves you to where it called you; RR73 ends and logs the QSO.');
    } else mineNote('Hound mode off: normal FT8');
    renderQso();
  });
  const showLevel = () => { $<HTMLInputElement>('f8Level').value = String(S().level); $('f8LevelV').textContent = `${Math.round(S().level * 100)}%`; };
  showLevel();
  $<HTMLInputElement>('f8Level').addEventListener('input', (e) => {
    S().level = Number((e.target as HTMLInputElement).value) || 0.3;
    engine.level = S().level;
    $('f8LevelV').textContent = `${Math.round(S().level * 100)}%`;
  });
  $<HTMLInputElement>('f8Level').addEventListener('change', () => deps.save());
  $<HTMLInputElement>('f8CqWord').value = S().cqMod;
  $<HTMLInputElement>('f8CqWord').addEventListener('change', (e) => {
    const el = e.target as HTMLInputElement;
    S().cqMod = el.value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
    el.value = S().cqMod;
    deps.save();
  });
  $<HTMLSelectElement>('f8Even').addEventListener('change', (e) => { txEven = (e.target as HTMLSelectElement).value === '1'; renderQso(); });
  $<HTMLSelectElement>('f8Hunt').addEventListener('change', (e) => {
    const m = (e.target as HTMLSelectElement).value as HuntMode;
    // Custom: set it up first (the first time, or when there are no rules yet).
    if (m === 'custom' && !S().huntCustom) { openCustomHunt(); return; }
    void setHunt(m);
  });
  // ---- Custom hunt dialog ----
  const dlgHunt = $<HTMLDialogElement>('dlgHunt');
  const ck = (id: string) => $<HTMLInputElement>(id);
  function openCustomHunt() {
    const h = { ...DEFAULT_CUSTOM_HUNT, ...(S().huntCustom ?? {}) };
    ck('hcNewDxcc').checked = h.newDxcc; ck('hcNewDxccBand').checked = h.newDxccBand; ck('hcNewGrid').checked = h.newGrid;
    ck('hcNewGridBand').checked = h.newGridBand; ck('hcNewCall').checked = h.newCall; ck('hcDx').checked = h.dx;
    ck('hcAct').checked = h.activators; ck('hcNewRefs').checked = !!h.newRefs; $<HTMLSelectElement>('hcProg').value = h.program;
    $<HTMLTextAreaElement>('hcCalls').value = h.calls; $<HTMLTextAreaElement>('hcCountries').value = h.countries;
    $<HTMLTextAreaElement>('hcGrids').value = h.grids; ck('hcConts').value = h.continents;
    ck('hcNotB4').checked = h.notWorkedBand; ck('hcSnr').value = h.minSnr === null ? '' : String(h.minSnr);
    dlgHunt.showModal();
  }
  $('f8HuntEdit').addEventListener('click', openCustomHunt);
  dlgHunt.addEventListener('close', () => {
    if (dlgHunt.returnValue !== 'ok') { syncHuntUi(); return; }
    const snr = ck('hcSnr').value.trim();
    S().huntCustom = {
      newDxcc: ck('hcNewDxcc').checked, newDxccBand: ck('hcNewDxccBand').checked, newGrid: ck('hcNewGrid').checked,
      newGridBand: ck('hcNewGridBand').checked, newCall: ck('hcNewCall').checked, dx: ck('hcDx').checked,
      activators: ck('hcAct').checked, newRefs: ck('hcNewRefs').checked, program: $<HTMLSelectElement>('hcProg').value,
      calls: $<HTMLTextAreaElement>('hcCalls').value.trim(), countries: $<HTMLTextAreaElement>('hcCountries').value.trim(),
      grids: $<HTMLTextAreaElement>('hcGrids').value.trim(), continents: ck('hcConts').value.trim(),
      notWorkedBand: ck('hcNotB4').checked, minSnr: snr === '' || !Number.isFinite(Number(snr)) ? null : Number(snr),
    };
    ctxCache = null;
    if (S().bandCustom) refilter(); // Band activity follows the Custom hunt when it's set to match it
    void setHunt('custom');
  });
  /** Choosing a Hunt mode starts hunting (answers the best matching CQ each slot); Off stops picking new
   *  stations but lets the current QSO finish. */
  async function setHunt(mode: HuntMode) {
    S().hunt = mode;
    S().autoCall = mode !== 'off';
    deps.save(); syncHuntUi(); rehighlight();
    if (mode !== 'off') {
      if (qso.cqMode) cqOff();
      if (!engine.running) { if (!checkReadyQuiet()) { renderQso(); return; } await start(); }
      if (!deps.radio() || !deps.state().connected) deps.flash('Hunting: connect the radio to transmit', true);
      else mineNote(`Hunting ${HUNT_MODES.find((m) => m.id === mode)?.label.toLowerCase()}: answering the best CQ each slot`);
    } else if (qso.stage !== 'idle' && qso.stage !== 'done') mineNote('Hunting off — finishing the current QSO');
    renderQso();
  }
  $<HTMLSelectElement>('f8HuntProg').addEventListener('change', (e) => { S().huntProgram = (e.target as HTMLSelectElement).value; deps.save(); rehighlight(); });
  // Band activity filter: everything, CQs only, or CQs plus stations finishing a QSO (73 / RR73 / RRR).
  const applyShow = (v: string) => { for (const id of ['f8List', 'f8Roster']) { $(id).classList.toggle('cqonly', v === 'cq'); $(id).classList.toggle('cq73', v === 'cq73'); } };
  $<HTMLSelectElement>('f8Show').value = S().bandShow ?? 'all';
  applyShow(S().bandShow ?? 'all');
  const syncFiltBtn = () => {
    const v = S().bandShow ?? 'all', only = S().bandOnly ?? [], hide = S().bandHideWkd ?? 'off';
    const parts = [v === 'cq' ? 'CQs only' : v === 'cq73' ? 'CQs and 73s' : 'all decodes'];
    if (only.length) parts.push(`only ${only.map((o) => BAND_ONLY.find((b) => b.id === o)?.label.toLowerCase()).join(' or ')}`);
    if (hide !== 'off') parts.push(hide === 'band' ? 'hiding worked on this band' : 'hiding worked');
    if (S().bandCustom) parts.push('matching the Custom hunt');
    const n = (v !== 'all' ? 1 : 0) + only.length + (hide !== 'off' ? 1 : 0) + (S().bandCustom ? 1 : 0);
    $('f8FiltBtn').classList.toggle('on', n > 0);
    $('f8FiltBtn').innerHTML = `${icon('filter')}${n ? `<b class="fn">${n}</b>` : ''}`;
    $('f8FiltBtn').title = `Filters: showing ${parts.join(', ')}`;
  };
  syncFiltBtn();
  $<HTMLSelectElement>('f8Show').addEventListener('change', (e) => { const v = (e.target as HTMLSelectElement).value as 'all' | 'cq' | 'cq73'; S().bandShow = v; deps.save(); applyShow(v); syncFiltBtn(); });
  // "Only show" (any of: new DXCC, new grids, new on this band, activators, new references) and "Hide worked".
  for (const el of document.querySelectorAll<HTMLInputElement>('#f8FiltMenu [data-bonly]')) el.checked = (S().bandOnly ?? []).includes(el.dataset.bonly as BandOnly);
  $<HTMLSelectElement>('f8HideWkd').value = S().bandHideWkd ?? 'off';
  const refilter = () => { deps.save(); syncFiltBtn(); const ctx = huntCtx(); document.querySelectorAll<HTMLElement>('#f8List .f8row').forEach((el) => decorate(el, parse(el.dataset.msg ?? '', me().call), ctx)); renderRoster(); bandCount(); };
  $<HTMLSelectElement>('f8Keep').value = S().bandKeep ?? DEFAULT_BAND_KEEP;
  $<HTMLInputElement>('f8BandCustom').checked = !!S().bandCustom;
  $('f8FiltMenu').addEventListener('change', (e) => {
    const t = e.target as HTMLInputElement;
    if (t.id === 'f8Keep') { S().bandKeep = t.value; deps.save(); trimBand(); return; }
    if (t.id === 'f8BandCustom') {
      S().bandCustom = t.checked;
      if (t.checked && !S().huntCustom) deps.flash('Set up the Custom hunt first (Hunt → Custom…): until then it uses the default rules (new DXCC)');
      refilter(); return;
    }
    if (t.dataset.bonly) { S().bandOnly = [...document.querySelectorAll<HTMLInputElement>('#f8FiltMenu [data-bonly]')].filter((x) => x.checked).map((x) => x.dataset.bonly as BandOnly); refilter(); }
    else if (t.id === 'f8HideWkd') { S().bandHideWkd = t.value as HideWorked; refilter(); }
  });

  // ---------------- Open lanes (clear spots to transmit) ----------------
  /** Signals decoded recently (lower edge, slot), and the waterfall's average energy, for finding clear spots. */
  let laneSigs: { hz: number; slot: number }[] = [];
  let energy: Float32Array | null = null;
  let energyBin = 0;
  let lanes: Lane[] = [];
  const sigWidth = () => (engine.mode === 'FT4' ? 83 : engine.mode === 'MSK144' ? 2000 : engine.mode === 'Q65' ? Math.round(65 * 12000 / Q65_NSPS[engine.q65.period] * (1 << engine.q65.sub)) : 50);
  function updateLanes() {
    const now = engine.slotOf(engine.now());
    laneSigs = laneSigs.filter((x) => now - x.slot <= 4 * engine.slotMs); // the last minute (FT8), half a minute (FT4)
    const o = { width: sigWidth() + 10, guard: 15, min: 200, max: 2900 };
    lanes = freeLanes(occupancy(laneSigs.map((x) => ({ hz: x.hz, width: sigWidth() })), o, energy ?? undefined, energyBin), o);
    drawScale();
  }
  function clearSpot() {
    updateLanes();
    const o = { width: sigWidth() + 10, min: 200, max: 2900 };
    const b = bestSpot(lanes, o, S().txHz);
    if (!b) { deps.flash('No clear spot right now: the band is full', true); return; }
    setTxHz(b.hz);
    if (!S().holdTx) { S().holdTx = true; $<HTMLInputElement>('f8Hold').checked = true; deps.save(); }
    mineNote(`Tx moved to ${b.hz} Hz: clear from ${b.lane.lo} to ${b.lane.hi} Hz (Hold Tx on, so answering doesn't move it)`);
  }
  // Automatic Find spot: every few minutes, between your own transmissions and never in a QSO.
  let lastAutoLane = Date.now();
  function autoLane() {
    const min = S().autoLaneMin ?? 0;
    if (!min || !engine.running || Date.now() - lastAutoLane < min * 60_000) return;
    const between = qso.stage === 'idle' || qso.stage === 'done' || qso.stage === 'cq';
    if (!between || transmitting || deps.state().tx || (houndOn() && hound.callHz)) return;
    lastAutoLane = Date.now();
    const o = { width: sigWidth() + 10, min: 200, max: 2900 };
    const b = autoSpot(lanes, o, S().txHz, houndOn() ? 1000 : 0);
    if (!b || b.hz === S().txHz) return;
    const was = S().txHz;
    setTxHz(b.hz);
    if (!S().holdTx) { S().holdTx = true; $<HTMLInputElement>('f8Hold').checked = true; deps.save(); }
    mineNote(`Auto Find spot: ${was} Hz got busy, Tx moved to ${b.hz} Hz (clear from ${b.lane.lo} to ${b.lane.hi} Hz)`);
  }
  function setTxHz(hz: number) {
    S().txHz = Math.max(200, Math.min(2900, hz));
    $<HTMLInputElement>('f8TxHz').value = String(S().txHz);
    deps.save();
    drawScale();
  }

  // ---------------- Hound (FT8 DXpedition mode) ----------------
  // The Fox transmits in the 1st slot below 1000 Hz and only listens for callers above 1000 Hz. A Hound calls there,
  // sends its R+report where the Fox called it (300 Hz up or down on a repeat), and logs at RR73 without sending 73.
  const houndOn = () => !!S().hound && engine.mode === 'FT8';
  const hound = { callHz: 0, foxHz: 0, since: 0 };
  /** Put the Tx offset in the callers' range (1000–2900 Hz), in a clear lane if there is one; remember it. */
  function houndCallHz() {
    if (S().txHz < 1000) {
      updateLanes();
      const o = { width: sigWidth() + 10, min: 1000, max: 2900 };
      const b = bestSpot(lanes.filter((l) => l.hi > 1000).map((l) => ({ ...l, lo: Math.max(l.lo, 1000) })), o, 1500);
      setTxHz(b?.hz ?? (hound.callHz >= 1000 ? hound.callHz : 1500));
    }
    hound.callHz = S().txHz;
  }
  /** Back to calling frequency after a Hound QSO ends. */
  function houndBack() { if (hound.callHz >= 1000 && S().txHz !== hound.callHz) setTxHz(hound.callHz); }

  // ---------------- Worked-before context ----------------
  let ctxCache: { key: string; ctx: HuntCtx } | null = null;
  function huntCtx(): HuntCtx {
    const qs = deps.qsos();
    const band = bandOf(deps.state().freqHz)?.name ?? '';
    const key = `${qs.length}|${band}|${new Date().toISOString().slice(0, 10)}|${S().huntProgram}|${deps.settings().myCall}|${dxccOf('K1A') ? 1 : 0}`;
    if (ctxCache?.key === key) return ctxCache.ctx;
    const today = new Date().toISOString().slice(0, 10);
    const todayOnBand = new Set(qs.filter((q) => q.timeOn.slice(0, 10) === today && bandOf(q.freqHz)?.name === band).map((q) => q.call));
    const grids = new Set<string>(), gridsBand = new Set<string>(), calls = new Set<string>(), callsBand = new Set<string>();
    const dx = new Set<number>(), dxBand = new Set<number>();
    for (const q of qs) {
      const onBand = bandOf(q.freqHz)?.name === band;
      const c = q.call.toUpperCase();
      calls.add(c); if (onBand) callsBand.add(c);
      const g = (q.grid ?? '').slice(0, 4).toUpperCase();
      if (g.length === 4) { grids.add(g); if (onBand) gridsBand.add(g); }
      const d = dxccOf(q.call); if (d) { dx.add(d.dxcc); if (onBand) dxBand.add(d.dxcc); }
    }
    const myCall = deps.settings().myCall.toUpperCase();
    const ctx: HuntCtx = {
      myCall, myState: deps.settings().myState, me: dxccOf(myCall), dxccOf,
      workedToday: (c) => todayOnBand.has(c), workedGrids: grids, workedDxcc: dx,
      workedCalls: calls, workedCallsBand: callsBand, workedGridsBand: gridsBand, workedDxccBand: dxBand, band,
      activatorOf: deps.activatorOf, isNewRef: deps.isNewRef, isNewRefBandMode: deps.isNewRefBandMode && band ? (r, s) => deps.isNewRefBandMode!(r, s, band) : undefined, program: S().huntProgram, custom: S().huntCustom,
    };
    ctxCache = { key, ctx };
    return ctx;
  }

  // ---------------- Rig ----------------
  async function toDataMode() {
    const r = deps.radio();
    if (!r || !deps.state().connected) return;
    const want = rigInfo(deps.settings().rig).dataMode;
    const m = r.caps.modes.includes(want) ? want : 'USB';
    // Already in a data mode (U-D or L-D): leave it.
    if (deps.state().mode !== m && deps.state().mode !== 'DATA-L') await r.setMode(m).catch((e) => deps.log('err', e.message));
  }
  $<HTMLSelectElement>('f8Band').addEventListener('change', async (e) => {
    const b = (e.target as HTMLSelectElement).value;
    const r = deps.radio();
    if (!b || !r || !deps.state().connected) { if (b) deps.flash('Connect the radio first', true); return; }
    try {
      await r.setFrequency(freqs()[b]);
      // SSTV is a phone-band mode: lower sideband below 10 MHz, upper above, as everyone sends it.
      if (other === 'SSTV') { const sb = freqs()[b] < 10e6 ? 'LSB' : 'USB'; if (r.caps.modes.includes(sb)) await r.setMode(sb); } else await toDataMode();
    } catch (er) { deps.log('err', (er as Error).message); }
    // The keyboard modes: put the receiver where signals usually sit at that dial.
    const off = other ? otherFreqs(other)?.audioHz : undefined;
    if (off) deps.onOtherTune?.(off);
  });

  // ---------------- Start / stop (automatic: on the Digital screen while the radio is connected) ----------------
  let starting = false;
  async function autoStart() {
    if (other || engine.running || starting || !deps.state().connected) return;
    starting = true;
    try { await start(); } finally { starting = false; }
  }
  async function start() {
    $('f8Status').textContent = 'Opening audio…';
    waitingFor = false;
    try {
      let input = S().input;
      if (!input) {
        const tmp = await navigator.mediaDevices.getUserMedia({ audio: true });
        tmp.getTracks().forEach((t) => t.stop());
        const { inputs, outputs } = await listAudioDevices();
        input = deps.settings().waterfall?.source || guessRadioDevice(inputs, deps.settings().rig) || '';
        if (!S().output) { const o = guessRadioDevice(outputs, deps.settings().rig); if (o) S().output = o; }
        if (input) { S().input = input; deps.save(); }
      }
      // Android (and some USB sound cards) give a device a new id now and then: find it again by its name.
      if (input) {
        const { inputs } = await listAudioDevices();
        if (inputs.length && !inputs.some((d) => d.id === input)) {
          const byName = S().inputLabel ? inputs.find((d) => d.label === S().inputLabel) : undefined;
          const found = byName?.id || guessRadioDevice(inputs, deps.settings().rig) || '';
          if (found) {
            if (found !== input) { deps.log('info', `Audio input moved: now using ${inputs.find((d) => d.id === found)?.label ?? found}`); input = found; S().input = found; deps.save(); }
          } else {
            // The radio's sound card isn't there yet (it comes back a moment after the radio reconnects): listen on the
            // default input for now, keep the chosen one, and switch back when it appears.
            deps.log('info', `${S().inputLabel || 'The radio\'s audio'} isn't there yet: using the default input until it is`);
            input = '';
            waitingFor = true;
          }
        }
      }
      try { await engine.start(input || undefined); } catch (e) {
        // The saved input is gone or can't be opened under that id (after a restart, the USB cable moved, or a
        // virtual machine re-attaching it): find the radio's sound card again rather than stopping with an error.
        if (!input || !/NotFound|Overconstrained|not found/i.test(`${(e as Error).name} ${(e as Error).message}`)) throw e;
        const { inputs } = await listAudioDevices();
        const again = (S().inputLabel ? inputs.find((d) => d.label === S().inputLabel && d.id !== input)?.id : undefined)
          || guessRadioDevice(inputs.filter((d) => d.id !== input), deps.settings().rig) || '';
        deps.log('info', `Audio input ${S().inputLabel || input} not found: ${again ? `using ${inputs.find((d) => d.id === again)?.label}` : 'using the default input'}`);
        input = again; S().input = again; deps.save();
        await engine.start(input || undefined);
      }
      if (S().output) {
        try { await engine.setOutput(S().output); } catch (err) {
          // Same for the output to the radio: find it again, and say so (TX audio must not quietly go elsewhere).
          const { outputs } = await listAudioDevices();
          const o = guessRadioDevice(outputs.filter((d) => d.id !== S().output), deps.settings().rig);
          deps.log('err', `Audio to radio not found (${(err as Error).message})${o ? `: using ${outputs.find((d) => d.id === o)?.label}` : ': pick it in Settings → Radio'}`);
          if (o) { S().output = o; deps.save(); await engine.setOutput(o).catch(() => undefined); }
          else deps.flash('The radio\'s audio output wasn\'t found: pick "Audio to radio" in Settings → Radio before transmitting', true);
        }
      }
      startedAt = engine.now();
      // Start drawing now: the radio commands below can be slow (or never answered) and must not hold up the waterfall.
      requestAnimationFrame(drawWf);
      void Promise.race([toDataMode(), new Promise((r) => setTimeout(r, 3000))]);
      const label = (await listAudioDevices()).inputs.find((d) => d.id === input)?.label;
      if (label && input && S().inputLabel !== label) { S().inputLabel = label; deps.save(); }
      deps.log('info', `FT8 listening on ${label ?? 'default input'} at ${engine.sampleRate} Hz${engine.deviceRate && engine.deviceRate !== engine.sampleRate ? ` (device reports ${engine.deviceRate} Hz)` : ''}`);
      silentSince = 0; hadAudio = false; reopens = 0;
      inputLabel = label ?? 'the default input';
      if (waitingFor) checkBack();
      if (!input && !waitingFor) deps.flash('Listening on the default input — choose the radio\'s USB audio in Settings → Radio', true);
    } catch (e) {
      $('f8Status').textContent = `Audio error: ${(e as Error).message}`;
      deps.flash(`Can't open audio: ${(e as Error).message}`, true);
      deps.log('err', `FT8 audio: ${(e as Error).message}`);
    }
  }
  function stop() {
    halt(false);
    engine.stop();
    $('f8Status').textContent = 'Connect the radio to start listening';
  }
  let inputLabel = '';
  /** Listening on the default input because the chosen one was missing: switch back as soon as it shows up. */
  let waitingFor = false;
  let backTimer: ReturnType<typeof setTimeout> | null = null;
  // The sound card often appears while FT8 is still opening the default input, so check again once it's open too.
  navigator.mediaDevices?.addEventListener?.('devicechange', () => { if (waitingFor) checkBack(); });
  function checkBack() {
    if (backTimer) clearTimeout(backTimer);
    backTimer = setTimeout(async () => {
      backTimer = null;
      if (!waitingFor || !engine.running) return;
      const { inputs } = await listAudioDevices().catch(() => ({ inputs: [] as { id: string; label: string }[] }));
      const back = inputs.find((d) => d.id === S().input) ?? (S().inputLabel ? inputs.find((d) => d.label === S().inputLabel) : undefined);
      if (!back) return;
      waitingFor = false;
      deps.log('info', `Radio audio is back: listening on ${back.label}`);
      stop(); await start();
    }, 1500);
  }
  /** When the input has been silent this long, say so (and how to fix it). */
  let silentSince = 0;
  // The input was opened again (it came back after the radio was off, or a watchdog did it): start counting afresh.
  onAudioReopen(() => { silentSince = 0; });
  let hadAudio = false, lastReopen = 0, reopens = 0; // reopening an input that went silent
  let lastTxAt = 0;
  /** The station we're calling is in a QSO with someone else: hold off until it's done (see the decode handler). */
  let partnerBusy: { call: string; with: string; since: number; last?: Parsed; freq?: number; snr?: number; slot?: number } | null = null;
  /** When a busy station first went busy, kept while it waits in the line (the 3-minute give-up counts from then). */
  const busySince = new Map<string, number>();
  const PARTNER_WAIT_MS = 180_000;
  const waitingOnPartner = () => !!partnerBusy && qso.stage === 'call' && partnerBusy.call === qso.partner;

  // ---------------- TX control ----------------
  function halt(stopAuto = true) {
    txEnabled = false;
    scheduledSlot = -1;
    engine.haltTx();
    if (stopAuto) {
      // Halt stops everything: CQ and hunting too.
      if (S().hunt !== 'off') { S().hunt = 'off'; S().autoCall = false; deps.save(); syncHuntUi(); }
      if (qso.cqMode) cqOff();
    }
    renderQso();
  }
  // A radio with its own sound card was connected (audiorig.ts): send to its output from now on.
  window.addEventListener('ddd-rig-audio', () => { if (engine.running && S().output) void engine.setOutput(S().output).catch(() => undefined); });
  $('f8Lane').addEventListener('click', clearSpot);
  $<HTMLSelectElement>('f8AutoLane').value = String(S().autoLaneMin ?? 0);
  $<HTMLSelectElement>('f8AutoLane').addEventListener('change', (e) => {
    S().autoLaneMin = Number((e.target as HTMLSelectElement).value); deps.save(); lastAutoLane = 0;
    if (S().autoLaneMin) mineNote(`Auto Find spot every ${S().autoLaneMin} min: your Tx offset moves only if its spot gets busy, and never during a QSO`);
  });
  $('f8Halt').addEventListener('click', () => halt());
  $('f8ClrBand').addEventListener('click', () => { $('f8List').innerHTML = ''; $('f8BandN').textContent = ''; roster.clear(); renderRoster(); });
  $('f8ClrMine').addEventListener('click', () => { $('f8Mine').innerHTML = ''; });
  const toEnd = (id: string) => { const l = $(id); l.scrollTop = l.scrollHeight; };
  // Stay at the bottom: one button, on or off (turning it on jumps to the newest line).
  const syncFollow = () => {
    for (const [id, on] of [['f8FollowBand', S().followBand === true], ['f8FollowMine', S().followMine === true]] as const) {
      $(id).classList.toggle('on', on); $(id).setAttribute('aria-pressed', String(on));
    }
  };
  syncFollow();
  $('f8FollowBand').addEventListener('click', () => { S().followBand = !S().followBand; deps.save(); syncFollow(); if (S().followBand) toEnd('f8List'); });
  $('f8FollowMine').addEventListener('click', () => { S().followMine = !S().followMine; deps.save(); syncFollow(); if (S().followMine) toEnd('f8Mine'); });
  // Filters menu.
  $('f8FiltBtn').addEventListener('click', (e) => {
    e.stopPropagation();
    const m = $('f8FiltMenu');
    m.hidden = !m.hidden;
    if (m.hidden) return;
    // Menus are fixed to the window: under the button, or above it, and scrolling when it fits neither way (it ran off
    // the bottom of a short window).
    placeMenu(m, $('f8FiltBtn').getBoundingClientRect(), m.offsetWidth || 304);
  });
  document.addEventListener('click', (e) => { if (!(e.target as HTMLElement).closest('#f8FiltMenu, #f8FiltBtn')) $('f8FiltMenu').hidden = true; });
  // Following: also jump back down now and then (after scrolling up to read, or when the list was hidden).
  setInterval(() => { if (S().followBand) toEnd('f8List'); if (S().followMine) toEnd('f8Mine'); }, 30_000);
  $('f8Skip').addEventListener('click', () => {
    const who = qso.partner ?? priority?.call;
    if (!who) { deps.flash('No station to skip'); return; }
    gaveUp.set(who, Date.now());
    if (priority?.call === who) priority = null;
    for (let i = waiting.length - 1; i >= 0; i--) if (waiting[i].call === who) waiting.splice(i, 1);
    mineNote(`Skipped ${who} for ${S().skipMin ?? 30} min`);
    const wasOn = txEnabled || S().hunt !== 'off';
    clearSequence();
    // Someone waiting: they're next (before hunting picks a new station).
    if (wasOn && waiting.length && checkReadyQuiet() && engine.running && takeNext()) void enableTx();
    else renderQueue();
  });
  $('f8Clear').addEventListener('click', () => { priority = null; clearSequence(); mineNote('Cleared — nothing queued'); });
  /** Drop the current sequence (and stop a transmission that's queued or under way). Hunting, if on, keeps going. */
  function clearSequence() {
    txEnabled = false;
    scheduledSlot = -1; restartSlot = -1;
    engine.haltTx();
    qso = newQso();
    renderQso(); drawScale();
  }
  $('f8Test').addEventListener('click', async () => {
    if (!deps.radio() || !deps.state().connected) { deps.flash('Connect the radio first', true); return; }
    if (deps.radio()?.sendFt8Tones) { deps.flash('This radio makes the FT8 signal itself and keys itself: there\'s no test tone. Call CQ to try it (into a dummy load, or on a clear frequency)', true); return; }
    if (transmitting) return;
    if (!engine.running) await start();
    halt(false);
    transmitting = true;
    try { await engine.testTone(S().txHz, 5); mineNote(`Test tone ${S().txHz} Hz, 5 s`); }
    catch (e) { deps.flash(`Test failed: ${(e as Error).message}`, true); }
    finally { transmitting = false; renderQso(); }
  });
  $('f8Tx').addEventListener('click', () => {
    if (txEnabled) { halt(false); return; }
    if (qso.stage === 'idle' || qso.stage === 'done') { deps.flash('Click a station to call it, or press CQ'); return; }
    enableTx();
  });
  /** Stop calling CQ: a QSO in progress finishes, but DitDahDeck won't go back to CQ afterwards. */
  function cqOff() {
    if (qso.stage === 'cq') { qso = newQso(); txEnabled = false; }
    else qso = { ...qso, cqMode: false };
    renderQso();
  }
  $('f8Cq').addEventListener('click', async () => {
    if (qso.cqMode) { cqOff(); return; } // CQ is a toggle
    if (!checkReady()) return;
    if (houndOn()) { deps.flash('Hound mode is for calling a DXpedition: untick Hound to call CQ', true); return; }
    if (S().hunt !== 'off') { S().hunt = 'off'; S().autoCall = false; deps.save(); syncHuntUi(); }
    const w = await deps.cqWord();
    if (w === null) return;
    cqWordNow = w;
    qso = callCq();
    qsoStart = 0;
    enableTx();
  });

  function checkReadyQuiet(): boolean {
    if (!deps.settings().myCall || !deps.settings().myGrid) { deps.flash('Set your callsign and grid in Settings first', true); return false; }
    return true;
  }
  function checkReady(): boolean {
    if (!deps.settings().myCall) { deps.flash('Set your callsign in Settings first', true); return false; }
    if (!deps.settings().myGrid) { deps.flash('Set your grid in Settings first', true); return false; }
    if (!engine.running) { deps.flash(deps.state().connected ? 'Still opening the radio audio — try again in a moment' : 'Connect the radio first', true); return false; }
    return true;
  }

  async function enableTx() {
    if (!txEnabled && deps.powerOk && !(await deps.powerOk())) { deps.flash('Not transmitting'); return; }
    txEnabled = true;
    hound.since = Date.now();
    const t = engine.now();
    const slot = engine.slotOf(t);
    if ((t - slot) < 1500 && engine.isEven(slot) === txEven) void sendIn(slot);
    renderQso();
  }

  /** The message being sent and its slot, so a late decode can correct it mid-transmission. */
  let txMsg = '';
  let txSlot = -1;
  let restartSlot = -1;
  async function sendIn(slot: number) {
    if (!txEnabled || transmitting || scheduledSlot === slot) return;
    if (!deps.radio() || !deps.state().connected) { deps.flash('Connect the radio to transmit', true); halt(false); return; }
    if (houndOn()) {
      // Calling a Fox: keep above 1000 Hz, and stop after 2 minutes unless Enable TX is pressed again (as WSJT-X does).
      if (qso.stage === 'call' && S().txHz < 1000) houndCallHz();
      if (qso.stage === 'call' && hound.since && Date.now() - hound.since > 120_000) {
        txEnabled = false; hound.since = 0;
        mineNote('Hound: stopped calling after 2 minutes. Press Enable TX to keep calling.');
        renderQso(); return;
      }
    }
    if (waitingOnPartner()) {
      if (Date.now() - partnerBusy!.since > PARTNER_WAIT_MS) {
        const c = partnerBusy!.call;
        gaveUp.set(c, Date.now());
        mineNote(`${c} stayed busy with ${partnerBusy!.with} for 3 minutes — gave up`);
        partnerBusy = null;
        busySince.delete(c);
        qso = { ...qso, stage: 'done', note: 'Busy — gave up' };
        txEnabled = false;
        renderQso();
        return;
      }
      // Someone else in the line is free: work them meanwhile (from the next slot that suits them), and put the busy
      // station back at the front of the line, to be called once it's free.
      workOtherMeanwhile();
      return; // not this slot: they're still working someone else
    }
    if (qso.cqMode && qso.stage === 'done' && !houndOn()) { qso = callCq(); qsoStart = 0; } // a CQ run goes back to CQ
    // The exchange we send is fixed once the QSO starts (the serial moves on only when a QSO is logged).
    if (qso.partner && !qso.sentExch && me().exch) qso = { ...qso, sentExch: me().exch };
    const msg = txMessage(qso, me());
    if (!msg) { txEnabled = false; renderQso(); return; }
    scheduledSlot = slot;
    transmitting = true;
    txMsg = msg; txSlot = slot;
    try {
      // A radio that makes FT8 itself from the tones (UV-K5 CEC) gets them instead of audio.
      { const r = deps.radio(); engine.toneTx = r?.sendFt8Tones ? (t, hz) => r.sendFt8Tones!(t, hz) : null; }
      const sent = await engine.transmit(msg, S().txHz, slot);
      if (!sent) {
        // Halted or replaced before it finished: nothing was sent for the sequence.
        if (scheduledSlot === slot) scheduledSlot = -1;
        return;
      }
      mineRow(slot, `<span class="k tx">TX</span><span class="hz">${S().txHz}</span><span class="msg">${esc(msg)}</span>`, 'mine');
      const before = qso;
      qso = afterTx(qso, S().maxRepeats);
      // Hound: a repeated R+report goes 300 Hz away from where the Fox called (staying below 1000 Hz).
      if (houndOn() && before.stage === 'rreport' && qso.stage === 'rreport' && hound.foxHz) setTxHz(hound.foxHz + 300 <= 950 ? hound.foxHz + 300 : Math.max(200, hound.foxHz - 300));
      if (houndOn() && qso.stage === 'done') houndBack();
      if (qso.stage === 'done') {
        if (qso.note && qso.partner) {
          gaveUp.set(qso.partner, Date.now());
          // Reports were already being exchanged: remember where we were, in case the answer comes late.
          if (before.stage === 'report' || before.stage === 'rreport') {
            unfinished.set(qso.partner, { q: { ...before, repeats: 0 }, start: qsoStart, even: txEven, at: Date.now() });
            mineNote(`${qso.partner}: ${qso.note} (kept for 30 min — a late answer still completes it)`);
          } else mineNote(`${qso.partner}: ${qso.note}`);
        }
        if (txEnabled && takeNext()) { /* work the next caller in line */ }
        else if (qso.cqMode && txEnabled) { qso = callCq(); qsoStart = 0; }
        else txEnabled = false;
      }
    } catch (e) {
      deps.log('err', `FT8 TX: ${(e as Error).message}`);
      mineNote(`Not sent: ${(e as Error).message}`);
      if (scheduledSlot === slot) scheduledSlot = -1;
    } finally {
      transmitting = false;
      txSlot = -1;
      renderQso();
      // A late decode changed what we should say: send the corrected message in the same slot if there's time.
      if (restartSlot === slot) { restartSlot = -1; void sendIn(slot); }
    }
  }
  /** Start transmitting on time from the clock, not only after a decode (decodes can be slow or skipped). */
  function txFromClock(slot: number, sec: number) {
    if (!txEnabled || transmitting) return;
    const late = engine.mode === 'FT4' ? 0.8 : 1.6;
    const len = engine.slotMs / 1000;
    if (sec < late && engine.isEven(slot) === txEven && scheduledSlot !== slot) void sendIn(slot);
    else if (sec > len - 0.6 && engine.isEven(slot + engine.slotMs) === txEven && scheduledSlot !== slot + engine.slotMs) void sendIn(slot + engine.slotMs);
  }

  // ---------------- Decodes ----------------
  engine.onDecodes = (slot, list, partial) => {
    if (partial) { $('f8Status').textContent = 'Started mid-slot — first full decode next slot'; return; }
    const my = deps.settings().myCall.toUpperCase();
    const heard = list.filter((d) => parse(d.msg, my).from !== my);
    lastCount = heard.length;
    deps.onDecoded?.(heard, engine.mode, slot);
    recentDts = [...heard, ...recentDts].slice(0, 40);
    const dt = Ft8Engine.medianDt(recentDts);
    $('f8Dt').textContent = dt === null ? 'DT —' : `DT ${dt >= 0 ? '+' : ''}${dt.toFixed(1)}`;
    $('f8Dt').classList.toggle('warn', dt !== null && Math.abs(dt) > 0.7);
    laneSigs = laneSigs.concat(list.map((d) => ({ hz: d.freq, slot })));
    updateLanes();
    // Not when anyone is calling us this slot: they called on our current offset.
    if (!heard.some((d) => parse(d.msg, my).to === my)) autoLane();
    const ctx = huntCtx();
    const parsed = heard.sort((a, b) => a.freq - b.freq).map((d) => ({ d, p: parse(d.msg, my) }));
    for (const { p } of parsed) if (p.from && p.grid && /^[A-R]{2}\d{2}$/i.test(p.grid) && p.grid.toUpperCase() !== 'RR73') heardGrid.set(p.from, p.grid.toUpperCase());
    if (heardGrid.size > 3000) heardGrid.clear();
    bandGroup(slot, parsed, ctx);
    bandCount();
    // Optional: the messages written on the waterfall, in the slot they were heard (CQs green, to me red).
    view.label(slot, parsed.map(({ d, p }) => ({
      hz: d.freq, text: d.msg,
      color: p.to === my ? '#ff8a8a' : p.kind === 'CQ' ? '#3ddc97' : 'rgba(255,255,255,.88)',
    })), fLo + fSpan, fLo);
    roster.add(slot, parsed.map(({ d, p }) => ({ d: { ...d, slot }, p })), my);
    renderRoster();

    // My activity: anything addressed to me, and everything from my current partner.
    for (const { d, p } of parsed) {
      if (p.to === my || (qso.partner && p.from === qso.partner && qso.stage !== 'idle')) {
        mineRow(slot, `<span class="k">${d.snr >= 0 ? '+' : ''}${d.snr}</span><span class="hz">${Math.round(d.freq)}</span><span class="msg">${esc(d.msg)}</span>`, p.to === my ? 'tome' : 'partner',
          () => pick(d, p));
      }
    }

    // A late answer to a QSO we gave up on: pick it back up (or, if we're busy, log it once it's confirmed).
    for (const [c, u] of unfinished) if (Date.now() - u.at > UNFINISHED_MS) unfinished.delete(c);
    for (const { p } of parsed) {
      if (p.to !== my || !p.from || p.from === qso.partner) continue;
      const u = unfinished.get(p.from);
      if (!u) continue;
      const busy = !(qso.stage === 'idle' || qso.stage === 'done' || qso.stage === 'cq');
      if (!busy) {
        unfinished.delete(p.from);
        gaveUp.delete(p.from);
        const wasCq = qso.cqMode;
        qso = { ...u.q, cqMode: u.q.cqMode || wasCq };
        qsoStart = u.start;
        txEven = u.even;
        $<HTMLSelectElement>('f8Even').value = txEven ? '1' : '0';
        // Back to transmitting: through the power check like any other start.
        if (deps.radio() && deps.state().connected) void (async () => { if (!deps.powerOk || await deps.powerOk()) txEnabled = true; })();
        mineNote(`${p.from} answered late — picking the QSO back up`);
        break;
      }
      if ((p.kind === 'RRR' || p.kind === 'RR73' || p.kind === '73') && (u.q.rcvdReport !== undefined || u.q.rcvdExch !== undefined) && !u.q.logged) {
        unfinished.delete(p.from);
        finishQso({ ...u.q, logReady: true }, u.start);
        mineNote(`${p.from} confirmed late (${p.kind}) — logged`);
      }
    }

    // Calling a station that turns out to be working someone else: wait for their 73 / RR73 or next CQ instead of
    // calling over their QSO (unless "Work everyone who calls" is set to "right away"). A message to us still counts.
    if (qso.stage === 'call' && qso.partner && S().queueWhen !== 'now' && !houndOn()) {
      for (const { d, p } of parsed) {
        if (p.from !== qso.partner || p.to === my) continue;
        if (p.kind === 'CQ' || p.kind === '73' || p.kind === 'RR73') {
          busySince.delete(qso.partner);
          if (partnerBusy) { mineNote(`${qso.partner} is free${p.kind === 'CQ' ? ' (calling CQ)' : ''}: calling again`); partnerBusy = null; }
        } else if (p.to && p.to !== '...') {
          if (!partnerBusy || partnerBusy.call !== qso.partner) mineNote(`${qso.partner} is working ${p.to}: waiting for their 73 or CQ before calling again`);
          const since = partnerBusy?.call === qso.partner ? partnerBusy.since : (busySince.get(qso.partner) ?? Date.now());
          partnerBusy = { call: qso.partner, with: p.to, since, last: p, freq: d.freq, snr: d.snr, slot: d.slot };
        }
      }
    }
    // Drive the sequence with messages addressed to us.
    const prev = qso;
    for (const { d, p: p0 } of parsed) {
      if (p0.to !== my) continue;
      if (qso.stage === 'idle' || (qso.stage === 'done' && !qso.cqMode)) continue;
      // A Fox's combined message names it by a short hash; if that didn't resolve, it's still my partner answering.
      const p = houndOn() && qso.partner && p0.from === '...' ? { ...p0, from: qso.partner } : p0;
      qso = onDecode(qso, p, d.snr, d.freq, my);
      if (qso !== prev) {
        if (!qsoStart) qsoStart = slot;
        if (houndOn()) {
          if (qso.stage === 'rreport' && prev.stage !== 'rreport') { hound.foxHz = Math.round(d.freq); setTxHz(hound.foxHz); }
          // RR73 ends a Hound QSO: no 73.
          if (qso.stage === '73') qso = { ...qso, stage: 'done' };
        } else if (!S().holdTx && !qso.cqMode) setTxHz(Math.round(d.freq));
        break;
      }
    }
    if (qso.logReady && !qso.logged) finishQso();
    if (houndOn() && qso.stage === 'done' && prev.stage !== 'done') { houndBack(); if (!takeNext()) txEnabled = false; }
    // Anyone else calling us joins the line; the line is worked when the current QSO ends.
    seenAgain(parsed);
    pruneQueue(parsed);
    for (const { d, p } of parsed) {
      if (p.to !== my || !p.from || p.from === qso.partner || !CALLING_KINDS.has(p.kind) || unfinished.has(p.from)) continue;
      queueCaller(d, p);
    }
    if (txEnabled && waiting.length && (qso.stage === 'done' || qso.stage === 'cq')) takeNext();
    // We may already be sending the next slot with the old message: switch to the new one while there's time.
    const nextSlot = slot + engine.slotMs;
    if (transmitting && txSlot === nextSlot && txEnabled) {
      const now = txMessage(qso, me());
      const into = (engine.now() - nextSlot) / 1000;
      if (now && now !== txMsg && into < (engine.mode === 'FT4' ? 0.8 : 1.6)) { restartSlot = nextSlot; scheduledSlot = -1; engine.haltTx(); }
    }

    // Hunting: when free, answer the best matching CQ heard in this slot.
    const free = qso.stage === 'idle' || (qso.stage === 'done' && !qso.cqMode) || (!txEnabled && !qso.cqMode);
    if (priority && Date.now() > priority.until) { mineNote(`${priority.call} wasn't heard calling — gave up`); priority = null; }
    if (priority && free && !transmitting) {
      const hit = parsed.find(({ p }) => p.from === priority!.call && (p.kind === 'CQ' || p.kind === 'RR73' || p.kind === '73'));
      if (hit) { const c = priority.call; priority = null; mineNote(`Calling ${c} (picked on the map)`); pick(hit.d, hit.p); renderQso(); }
    }
    // The Waiting list comes before hunting for new stations.
    if (S().hunt !== 'off' && S().autoCall && free && !transmitting && waiting.length && takeNext()) void enableTx();
    else if (S().hunt !== 'off' && S().autoCall && free && !transmitting) {
      for (const [c, t] of gaveUp) if (Date.now() - t > skipMs()) gaveUp.delete(c);
      const target = pickTarget(parsed.map(({ d, p }) => ({ p, snr: d.snr, item: d })), S().hunt, ctx, new Set(gaveUp.keys()));
      if (target) pick(target.item, target.p, true);
    }

    renderQso();
    const next = slot + engine.slotMs;
    if (txEnabled && engine.isEven(next) === txEven) void sendIn(next);
  };

  /** Log the current QSO, or (late confirmation while busy with another station) a remembered one. */
  function finishQso(other?: SeqQso, otherStart?: number) {
    const q = other ?? qso;
    if (!other) qso = { ...qso, logged: true };
    const start = other ? otherStart : qsoStart;
    const dial = deps.state().freqHz;
    const call = q.partner!;
    const ct = deps.contest?.();
    const exq = q.rcvdExch !== undefined;
    const c: Ft8Contact = {
      mode: engine.mode, call, grid: q.partnerGrid,
      rstSent: exq ? contestRst(q.sentSnr ?? -10) : fmtReport(q.sentSnr ?? -10), rstRcvd: exq ? (q.rcvdRst ?? '599') : fmtReport(q.rcvdReport ?? -10),
      freqHz: dial ? dial + S().txHz : 0, timeOn: new Date(start || engine.now()).toISOString(), country: dxccOf(call)?.name,
      // Contest: the exchanges (RTTY Roundup message: serial or state; a grid contest: the grids) and the contest.
      ...(ct ? { contestId: ct.id || undefined, stx: exq ? (q.sentExch ?? ct.exch ?? undefined) : (deps.settings().myGrid || '').slice(0, 4).toUpperCase() || undefined,
        srx: exq ? (/^\d+$/.test(q.rcvdExch!) ? q.rcvdExch!.padStart(3, '0') : q.rcvdExch) : q.partnerGrid } : {}),
    };
    void deps.logContact(c).then((logged) => {
      if (!logged) return;
      sessionQsos++;
      $('f8MineN').textContent = `${sessionQsos} QSO${sessionQsos === 1 ? '' : 's'} this session`;
      ctxCache = null;
      const extra = [logged.grid, logged.theirRef ? `${logged.theirSig ?? ''} ${logged.theirRef}` : '', logged.country ?? c.country].filter(Boolean).join(' · ');
      mineRow(engine.now(), `<span class="k ok">✓</span><span class="hz"></span><span class="msg"><b>Logged ${esc(call)}</b> ${esc(c.rstSent)}/${esc(c.rstRcvd)}${extra ? ` <span class="dim">${esc(extra)}</span>` : ''}</span>`, 'logged');
      rehighlight();
    }).catch((e) => deps.flash(`Couldn't log ${call}: ${(e as Error).message}`, true));
  }

  // ---------------- Colours (Settings → Digital → Band activity colours) ----------------
  const rowColors = () => colorsWithDefaults(S().colors);
  const colorStyle = document.createElement('style');
  document.head.append(colorStyle);
  const applyColors = () => { colorStyle.textContent = colorCss(rowColors()); };
  applyColors();

  // ---------------- Lists ----------------
  function clearPlaceholder(id: string) {
    if (placeholders.has(id)) { $(id).innerHTML = ''; placeholders.delete(id); }
  }
  function bandGroup(slot: number, parsed: { d: Ft8Decode; p: Parsed }[], ctx: HuntCtx) {
    if (!parsed.length) return;
    clearPlaceholder('f8List');
    const list = $('f8List');
    const g = document.createElement('div');
    g.className = 'f8grp';
    g.dataset.slot = String(slot);
    g.innerHTML = `<div class="f8hdr">${hhmmss(slot)} · ${parsed.length} decode${parsed.length === 1 ? '' : 's'} · ${engine.isEven(slot) ? '1st' : '2nd'}</div>`;
    const my = ctx.myCall;
    for (const { d, p } of parsed) {
      const el = document.createElement('div');
      el.dataset.msg = d.msg;
      el.dataset.freq = String(d.freq);
      el.dataset.snr = String(d.snr);
      el.dataset.slot = String(slot);
      const from = p.from && p.from !== my ? p.from : '';
      const msgHtml = from ? esc(d.msg).replace(new RegExp(`(^|\\s|&lt;)(${from.replace(/[/]/g, '\\/')})(?=$|\\s|&gt;)`), `$1<a class="f8call" href="#" title="Call ${esc(from)} (added to the Waiting list during a QSO)">$2</a>`) : esc(d.msg);
      el.innerHTML = `<span>${d.snr >= 0 ? '+' : ''}${d.snr}</span><span>${d.dt.toFixed(1)}</span><span>${Math.round(d.freq)}</span>`
        + `<span class="msg">${msgHtml}${d.ap ? ` <em>${esc(String(d.ap))}</em>` : ''}</span><span class="meta"></span>`;
      decorate(el, p, ctx);
      if (p.from && p.from !== my) {
        el.title = p.kind === 'CQ' ? `Answer ${p.from}` : `Call ${p.from}`;
        el.addEventListener('click', (e) => {
          // The callsign: queue it during a QSO or CQ; with nothing going on, call it now (the queue only moves during one).
          if ((e.target as HTMLElement).closest('.f8call')) {
            e.preventDefault();
            const free = !txEnabled || qso.stage === 'idle' || qso.stage === 'done';
            if (!free) { queueCaller({ ...d, slot }, p, true); return; }
          }
          pick({ ...d, slot }, p);
        });
      }
      g.append(el);
    }
    appendStick(list, g, 4000); // trimBand() keeps it to the chosen history; this is only a backstop
    trimBand();
  }
  /** Drop Band activity older than the chosen history (Filters → Keep), unless you're scrolled up reading it. */
  function trimBand() {
    const list = $('f8List');
    const reading = !following(list) && list.scrollHeight - list.scrollTop - list.clientHeight > 40;
    if (reading) return;
    const groups = [...list.querySelectorAll<HTMLElement>(':scope > .f8grp')];
    const drop = bandTrim(groups.map((g) => ({ slot: Number(g.dataset.slot), n: g.querySelectorAll('.f8row').length })), S().bandKeep ?? DEFAULT_BAND_KEEP, engine.now());
    for (let i = 0; i < drop; i++) groups[i].remove();
    if (drop) bandCount();
  }
  setInterval(trimBand, 15_000);

  /** "14 last slot · 9 hidden by filters": so a filtered band doesn't look dead. */
  function bandCount() {
    const hid = (box: Element | null) => box?.querySelectorAll('.f8row.fhide').length ?? 0;
    if (rosterOn()) {
      const box = $('f8Roster'), n = box.querySelectorAll('.f8row').length, h = hid(box);
      $('f8BandN').textContent = `${n} station${n === 1 ? '' : 's'}${h ? ` · ${h} hidden by filters` : ''}`;
      return;
    }
    const last = $('f8List').lastElementChild;
    if (!last?.classList.contains('f8grp')) { $('f8BandN').textContent = ''; return; }
    const n = last.querySelectorAll('.f8row').length, h = hid(last);
    $('f8BandN').textContent = `${n} last slot${h ? ` · ${h} hidden by filters` : ''}`;
  }

  // ---------------- Call roster ----------------
  const roster = new Roster();
  const rosterOn = () => S().roster === true;
  const rosterExp = () => (S().rosterExpMin ?? 10) * 60_000;
  function applyRosterUi() {
    $('f8List').hidden = rosterOn();
    $('f8Roster').hidden = !rosterOn();
    $('f8RosterExpL').hidden = !rosterOn();
    $('f8RosterTgl').classList.toggle('on', rosterOn());
    $('f8FollowBand').hidden = rosterOn();
    $<HTMLSelectElement>('f8RosterExp').value = String(S().rosterExpMin ?? 10);
    renderRoster();
    bandCount();
  }
  const COLS: { k: RosterSort | ''; label: string; title?: string }[] = [
    { k: 'call', label: 'Call' }, { k: 'grid', label: 'Grid' }, { k: 'dxcc', label: 'Country' }, { k: '', label: 'State' },
    { k: 'snr', label: 'dB' }, { k: 'last', label: 'Ago', title: 'How long ago it was last heard' },
    { k: '', label: 'Hrd me', title: 'This station reported hearing you to PSK Reporter in the last hour' }, { k: '', label: '' },
  ];
  function renderRoster() {
    if (!rosterOn() || !visible) return;
    roster.prune(rosterExp());
    const box = $('f8Roster');
    const sortK = (S().rosterSort ?? 'last') as RosterSort, dir = S().rosterDir ?? 1;
    const rows = roster.rows(sortK, dir, (c) => dxccOf(c)?.name ?? '');
    if (!rows.length) { $('f8BandN').textContent = ''; box.innerHTML = '<p class="hint pad">Stations appear here as they\'re heard, one line each. Click one to call it.</p>'; return; }
    const keep = box.scrollTop;
    const ctx = huntCtx(), heard = deps.heardMe?.() ?? new Set<string>(), now = Date.now(), exp = rosterExp();
    box.innerHTML = `<div class="rhdr">${COLS.map((c) => c.k ? `<button class="mini${c.k === sortK ? ' on' : ''}" data-rsort="${c.k}"${c.title ? ` title="${c.title}"` : ''}>${c.label}${c.k === sortK ? (dir === 1 ? ' ▾' : ' ▴') : ''}</button>` : `<span${c.title ? ` title="${c.title}"` : ''}>${c.label}</span>`).join('')}</div>`;
    for (const e of rows) {
      const el = document.createElement('div');
      el.innerHTML = `<span class="rc">${esc(e.call)}</span><span>${esc(e.grid ?? '')}</span><span class="ell">${esc(dxccOf(e.call)?.name ?? '')}</span>`
        + `<span>${esc(deps.stateOf?.(e.call) ?? '')}</span><span>${e.snr >= 0 ? '+' : ''}${e.snr}</span><span>${ageText(now - e.last)}</span>`
        + `<span>${heard.has(e.call) ? '<b class="hrd" title="Heard you (PSK Reporter)">✓</b>' : ''}</span><span class="meta"></span>`;
      decorate(el, e.p, ctx);
      el.classList.add('rrow');
      el.style.opacity = String(Math.max(0.45, 1 - ((now - e.last) / exp) * 0.55));
      el.title = `${e.call}: ${e.d.msg} (${Math.round(e.freq)} Hz, heard ${e.n}×). Click to ${e.p.kind === 'CQ' ? 'answer' : 'call'}.`;
      el.addEventListener('click', () => pick(e.d, e.p));
      box.append(el);
    }
    box.scrollTop = keep;
    bandCount();
  }
  $('f8RosterTgl').addEventListener('click', () => { S().roster = !rosterOn(); deps.save(); applyRosterUi(); });
  $('f8RosterExp').addEventListener('change', (e) => { S().rosterExpMin = Number((e.target as HTMLSelectElement).value); deps.save(); renderRoster(); });
  $('f8Roster').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-rsort]');
    if (!b) return;
    e.stopPropagation();
    const k = b.dataset.rsort!;
    if (S().rosterSort === k) S().rosterDir = (S().rosterDir === -1 ? 1 : -1); else { S().rosterSort = k; S().rosterDir = 1; }
    deps.save(); renderRoster();
  });
  setInterval(renderRoster, 2000);
  applyRosterUi();

  // ---------------- Help: every button on the Digital screen, and what the labels and colours mean ----------------
  async function openHelp(at?: string) {
    const { ib, showHelp, tb } = await import('../ui/help'); // help text loads on first use
    const b = huntCtx().band ? `${huntCtx().band}m` : '40m';
    const c = rowColors();
    const tag = (kind: string, text: string, what: string) => ({ ico: `<b class="tag ${kind}">${esc(text)}</b>`, text: what });
    const sample: Record<string, string> = { tome: `${deps.settings().myCall || 'N0CALL'} K1ABC FN42`, ends: 'W1AW K1ABC RR73', cq: 'CQ K1ABC FN42' };
    const sections: HelpSection[] = [
      { id: 'top', title: 'Top bar', rows: [
        { ico: tb('FT8 ▾') + tb('20m ▾'), text: 'The mode (FT8, FT4, PSK, RTTY, Olivia/Contestia, Feld Hell, fldigi, WSPR) and band: the radio goes to that frequency.' },
        { ico: tb('DT') + ib('sync'), text: 'How far off the decodes\' timing is; <b>Time sync</b> shifts DitDahDeck\'s FT8 clock to match.' },
        { ico: ib('palette'), text: 'Waterfall look: layout (waterfall only, a spectrum above it like Icom radios, a filled spectrum with peak hold, or spectrum only), colours (including Icom, Yaesu, SmartSDR and SDR++ looks), brightness, contrast, spectrum height (or drag the line between them), speed, smoothing, and slot lines with the time. Shared with the Waterfall strip.' },
        { ico: ib('help'), text: 'This help.' },
        { ico: ib('prop'), text: 'Band conditions: solar flux and K-index; the dot shows how the radio\'s band is doing now. Click for day and night conditions and the greyline.' },
        { ico: ib('spots'), text: 'Spots beside the Digital screen (with Spot Filters there). Click again to hide.' },
        { ico: ib('megaphone'), text: 'Activate: your activation and the hunter pile-up.' },
        { ico: ib('map') + ib('book'), text: 'Map or Logbook beside the Digital screen. Click again to hide.' },
        { ico: ib('calendar'), text: 'Calendar: contests and operating events coming up (FT4 Field Day, the ARRL Digital contest, WW Digi…), with their rules and exchange. A green dot means one is on now.' },
        { ico: ib('gear'), text: 'Digital settings.' },
      ] },
      { id: 'send', title: 'Sending', rows: [
        { ico: tb('CQ'), text: 'Call CQ until you click it again (green while calling). Callers are answered and logged in turn.' },
        { ico: tb('Enable TX') + tb('TX on'), text: 'Transmitting on or off for the current sequence.' },
        { ico: tb('Halt'), text: 'Stop transmitting now (also stops CQ and hunting).' },
        { ico: tb('Skip'), text: 'Give up on this station for a while and go on to the next one waiting.' },
        { ico: tb('Clear'), text: 'Clear the current sequence so nothing is sent next.' },
        { ico: tb('Test TX'), text: 'A 5-second tone at your Tx offset: check audio level, power and the USB connection.' },
        { ico: tb('CQ Program'), text: 'The word in your CQ: POTA → CQ POTA (your call) (your grid). Blank = plain CQ.' },
        { ico: tb('Hunt ▾'), text: 'Call stations for you: anyone, DX, activators, new grids or countries, or <b>Custom…</b>.' },
        { ico: tb('Tx Hz') + tb('Tx 1st ▾'), text: 'Your audio offset, and which 15-second slot you send in.' },
        { ico: tb('Find spot'), text: 'Move your offset to a quiet spot (the green marks on the scale). <b>Auto</b> checks every 1–10 minutes between your transmissions and moves only if your spot got busy.' },
        { ico: tb('Hold Tx'), text: 'Keep your offset when answering, instead of moving to theirs.' },
        { ico: tb('TX level'), text: 'Transmit audio: raise until the power stops rising (no ALC).' },
      ] },
      { id: 'waiting', title: 'Waiting list', rows: [
        { ico: `<span class="qchip">K1ABC <em>-12</em></span>`, text: 'Stations waiting to be worked: callers while you\'re busy, and callsigns you clicked. Click a chip to work it next (or now); ✕ removes it.' },
        { ico: `<span class="qchip busy">K1ABC <em>-12</em></span>`, text: 'Faded with a dashed edge: in another QSO right now.' },
        { ico: tb('Call ▾'), text: '<b>Right away</b> calls the next station whatever they\'re doing; <b>when they\'re free</b> waits for their CQ, RR73 or 73.' },
      ] },
      { id: 'band', title: 'Band activity buttons', rows: [
        { ico: ib('filter'), text: 'Filters: all decodes, CQs only, or CQs and 73s; only new DXCC, new grids, new on this band, activators or new references (any of them); hide worked stations; <b>Match my Custom hunt</b> (only what Hunt → Custom… would answer); <b>Keep</b> how much history (the last 5 minutes to start, or a number of decodes). Stations calling you always show. The number says how many filters are on.' },
        { ico: ib('roster'), text: 'Call roster: one line per station (call, grid, country, state, signal, how long ago, heard you) instead of every decode. Click a heading to sort.' },
        { ico: ib('trash'), text: 'Clear the list.' },
        { ico: ib('follow'), text: 'Stay at the bottom: keep showing the newest lines (lit when on). Click again to stop and scroll back freely.' },
      ] },
      { id: 'labels', title: 'Labels', rows: [
        tag('newdxcc', 'NEW DXCC', 'A country (DXCC entity) you\'ve never worked'),
        tag('newdxccband', `DXCC ${b}`, `A country you've worked, but not on ${b}`),
        tag('newgrid', 'NEW GRID', 'A grid square you\'ve never worked'),
        tag('newgridband', `GRID ${b}`, `A grid you've worked, but not on ${b}`),
        tag('act', 'POTA US-1234', 'An activator: calling CQ POTA, SOTA… or spotted as activating (with the reference when it\'s known)'),
        tag('wkdband', `B4 ${b}`, `Worked before on ${b} (in your log)`),
        tag('wkd', 'WKD', 'Worked before, but on another band'),
        { ico: '<span class="cty">United States</span>', text: 'The station\'s country. No B4 or WKD label means a callsign you\'ve never worked.' },
      ] },
      { id: 'colours', title: 'Line colours', note: 'The first that applies wins. Change them in Settings → Digital.',
        html: `<div class="f8keyrows">${COLOR_CATS.filter((k) => c[k.key].on).map((k) =>
          `<div class="f8keyrow"><span class="msg mono" style="color:${esc(c[k.key].fg)};${c[k.key].bg ? `background:${esc(c[k.key].bg)};` : ''}${k.key === 'tome' ? 'font-weight:600' : ''}">${esc(sample[k.key] ?? 'CQ K1ABC FN42')}</span><span><b>${esc(k.label)}</b> <span class="hint">${esc(k.hint)}</span></span></div>`).join('')}
          <div class="f8keyrow"><span class="msg mono">W1AW K1ABC -12</span><span><b>Anything else</b> <span class="hint">Two other stations working each other</span></span></div></div>` },
      { id: 'marks', title: 'Other marks', rows: [
        { ico: '<span class="f8keyhunt mono">CQ K1ABC FN42</span>', text: 'Gold bar on the left: a station your Hunt setting would call.' },
        { ico: '<span class="mono"><u class="f8keycall">K1ABC</u></span>', text: 'Dotted underline: click the callsign to add it to the Waiting list; click anywhere else on the line to call it now.' },
        { ico: '<span class="mono">-12 &nbsp;0.3 &nbsp;1150</span>', text: 'Signal (dB), time offset (DT, seconds) and audio frequency (Hz).' },
        { ico: '<span class="mono">&lt;W1AW/4&gt;</span>', text: 'A callsign sent as a short code: the call last heard with that code.' },
      ] },
      { id: 'mine', title: 'My activity', rows: [
        { ico: ib('trash'), text: 'Clear the list.' },
        { ico: ib('follow'), text: 'Stay at the bottom: keep showing the newest lines.' },
        { ico: '<span class="mono"><b class="txing">TX</b> K1ABC N0CALL DM43</span>', text: 'What you sent; messages to you are highlighted; <b>✓ Logged</b> when a QSO is logged; notes say what happened (skipped, gave up, next in line).' },
      ] },
      { id: 'kbd', title: 'Keyboard modes, JS8 and WSPR', rows: [
        { ico: tb('PSK31') + tb('RTTY'), text: 'PSK, RTTY, Olivia/Contestia, Feld Hell and fldigi: click a signal on the waterfall to receive it; type and press Enter or <b>Send</b>; <b>CQ</b>, <b>Answer</b>, <b>Exch</b> and <b>73</b> are macros, <b>Stop</b> stops sending. Click a callsign in the text to put it in the log bar.' },
        { ico: tb('Find spot') + tb('Band…'), text: '<b>Find spot</b> moves to a quiet stretch; <b>Band…</b> lists each mode\'s usual frequencies.' },
        { ico: tb('JS8'), text: 'JS8 (built in): <b>Band activity</b> fills in at the end of each cycle (Normal 15 s; Fast, Turbo and Slow too). Click a call to talk to it (it goes in <b>To</b> and the log bar), type a command (SNR?, GRID?, 73) or text and press Enter. <b>CQ</b> and <b>HB</b> send a CQ or a heartbeat; click the waterfall to set your transmit offset. One frame goes out each cycle; <b>Stop</b> stops. <b>Log</b> puts the contact in the log bar. Automatic replies to SNR?/GRID?/INFO? and a second speed are in Settings → Digital → JS8.' },
        { ico: tb('WSPR'), text: '<b>Start beacon</b> transmits WSPR; <b>Decode</b> lists stations heard every even minute; <b>Upload</b> reports them to WSPRnet.' },
      ] },
    ];
    showHelp('Digital screen', sections, at);
  }
  $('f8Key').addEventListener('click', () => void openHelp('band'));
  $('f8Help').addEventListener('click', () => void openHelp());
  $('f8HelpMine').addEventListener('click', () => void openHelp('mine'));

  function decorate(el: HTMLElement, p: Parsed, ctx: HuntCtx) {
    const tags = tagsFor(p, ctx);
    const d = p.from ? dxccOf(p.from) : null;
    const hunting = matches(S().hunt, p, ctx) && cqIsForMe(p, ctx) && !doneToday(p, S().hunt, ctx);
    const has = (k: string) => tags.some((t) => t.kind === k);
    const ends = p.kind === '73' || p.kind === 'RR73' || p.kind === 'RRR';
    const cat = categoryOf({
      tome: p.to === ctx.myCall, cq: p.kind === 'CQ', ends, activator: has('act'),
      newdxcc: has('newdxcc'), newdxccband: has('newdxccband'), newgrid: has('newgrid'), newgridband: has('newgridband'),
      newcall: has('newcall'), wkdband: has('wkdband'), wkd: has('wkd'),
    }, rowColors());
    const custom = S().bandCustom ? { ...DEFAULT_CUSTOM_HUNT, ...(S().huntCustom ?? {}) } : null;
    const snr = Number(el.dataset.snr);
    const shown = p.to === ctx.myCall || (passesBandFilter(tags, S().bandOnly ?? [], S().bandHideWkd ?? 'off')
      && (!custom || customMatch(p, ctx, custom, Number.isFinite(snr) ? snr : undefined) !== null));
    el.className = ['f8row', p.kind === 'CQ' ? 'cq' : '', ends ? 'ends' : '', p.to === ctx.myCall ? 'tome' : '',
      has('worked') ? 'wkd' : '', hunting ? 'hunt' : '', cat ? `c-${cat}` : 'c-none', shown ? '' : 'fhide'].filter(Boolean).join(' ');
    const meta = el.querySelector('.meta');
    if (meta) {
      // Notes: NEW DXCC / NEW GRID (or new on this band), activator, and worked-before (B4 = on this band).
      meta.innerHTML = tags.filter((t) => t.kind !== 'worked' && t.kind !== 'newcall').map((t) => `<b class="tag ${t.kind}">${esc(t.text)}</b>`).join('')
        + (d ? `<span class="cty">${esc(d.name)}</span>` : '');
    }
  }

  /** Re-apply worked/new/hunt marks after logging or changing the hunt (recent groups only). */
  function rehighlight() {
    const ctx = huntCtx();
    document.querySelectorAll<HTMLElement>('#f8List .f8grp:nth-last-child(-n+8) .f8row').forEach((el) => decorate(el, parse(el.dataset.msg ?? '', me().call), ctx));
  }

  function mineRow(t: number, inner: string, cls: string, onClick?: () => void) {
    clearPlaceholder('f8Mine');
    const el = document.createElement('div');
    el.className = `f8mrow ${cls}`;
    el.innerHTML = `<span class="t">${hhmmss(t)}</span>${inner}`;
    if (onClick) { el.style.cursor = 'pointer'; el.addEventListener('click', onClick); }
    appendStick($('f8Mine'), el, 300);
  }
  function mineNote(text: string) {
    mineRow(engine.now(), `<span class="k"></span><span class="hz"></span><span class="msg dim">${esc(text)}</span>`, 'note');
  }

  // ---------------- Callers waiting: stations that call while we're in another QSO are worked in turn ----------------
  interface Waiting { call: string; p: Parsed; snr: number; freq: number; slot: number; at: number; last?: Parsed; lastAt?: number; busySince?: number }
  const waiting: Waiting[] = [];
  const FRESH_MS = 45_000; // a caller heard this recently is still in their exchange with us
  const CALLING_KINDS = new Set(['GRID', 'CALLS', 'REPORT', 'RREPORT', 'XCH', 'RXCH']);
  const queueOn = () => S().queueCallers !== false;
  function queueCaller(d: Ft8Decode, p: Parsed, picked = false) {
    if (!p.from || (!picked && !queueOn())) return;
    const w = waiting.find((x) => x.call === p.from);
    if (w) {
      // Keep the freshest message; one calling us beats one picked from the band.
      if (picked && w.p.to === deps.settings().myCall.toUpperCase()) { renderQueue(); return; }
      Object.assign(w, { p, snr: d.snr, freq: d.freq, slot: d.slot, at: Date.now() }); renderQueue(); return;
    }
    waiting.push({ call: p.from, p, snr: d.snr, freq: d.freq, slot: d.slot, at: Date.now(), last: p, lastAt: Date.now() });
    mineNote(picked ? `${p.from} added to the Waiting list (${waiting.length} in line)` : `${p.from} called — waiting (${waiting.length} in line)`);
    renderQueue();
  }
  /** Stations stay in line until they're worked (or removed with ✕); only the one being worked leaves. */
  function pruneQueue(_parsed: { p: Parsed }[] = []) {
    const my = deps.settings().myCall.toUpperCase();
    for (let i = waiting.length - 1; i >= 0; i--) {
      const w = waiting[i];
      if (w.call === qso.partner && qso.stage !== 'idle') { waiting.splice(i, 1); continue; }
      // A busy station put back in the line: given up on 3 minutes after it first went busy, as when waiting for it.
      if (w.busySince && !freeNow(w, my) && Date.now() - w.busySince > PARTNER_WAIT_MS) {
        waiting.splice(i, 1); busySince.delete(w.call); gaveUp.set(w.call, Date.now());
        mineNote(`${w.call} stayed busy for 3 minutes — taken out of the line`);
      }
    }
    renderQueue();
  }
  /**
   * Waiting for a busy station with others in the line: work the first free one now and put the busy one back at the
   * front, marked busy (it's called again once it's free and nothing else is going on). False when nobody else is free.
   */
  function workOtherMeanwhile(): boolean {
    const b = partnerBusy;
    const my = deps.settings().myCall.toUpperCase();
    if (!b || !waiting.some((w) => w.call !== b.call && freeNow(w, my))) return false;
    busySince.set(b.call, b.since);
    partnerBusy = null;
    if (!takeNext()) return false;
    const last = b.last ?? parse(`${b.with} ${b.call}`);
    waiting.unshift({ call: b.call, p: last, snr: b.snr ?? qso.sentSnr ?? 0, freq: b.freq ?? 0, slot: b.slot ?? 0, at: Date.now(), last, lastAt: Date.now(), busySince: b.since });
    mineNote(`${b.call} is busy with ${b.with}: working ${qso.partner} meanwhile, back to ${b.call} after`);
    renderQueue();
    return true;
  }
  /** Refresh a waiting station's latest message (frequency, slot, report) when it's heard again. */
  function seenAgain(parsed: { d: Ft8Decode; p: Parsed }[]) {
    for (const { d, p } of parsed) {
      const w = p.from ? waiting.find((x) => x.call === p.from) : undefined;
      if (!w) continue;
      w.freq = d.freq; w.snr = d.snr; w.slot = d.slot; w.last = p; w.lastAt = Date.now();
      if (p.kind === 'CQ' && w.p.to !== deps.settings().myCall.toUpperCase()) { w.p = p; w.at = Date.now(); }
    }
  }
  /** Start the QSO with the next waiting caller. Keeps our slot and offset (they call us in our slot's partner slot). */
  /**
   * Whether a waiting station can be called now. "Right away" (the default) calls them whatever they're doing; "When
   * they're free" waits until they call us, call CQ, or end their other QSO (RR73 / 73), or haven't been heard for a minute.
   */
  function freeNow(w: Waiting, my: string): boolean {
    if (S().queueWhen !== 'free') return true;
    const last = w.last ?? w.p;
    if (last.to === my) return true;
    if (last.kind === 'CQ' || last.kind === 'RR73' || last.kind === '73') return true;
    return Date.now() - (w.lastAt ?? w.at) > 60_000;
  }
  let busyNoted = '';
  function takeNext(): boolean {
    pruneQueue();
    const my = deps.settings().myCall.toUpperCase();
    const i = waiting.findIndex((x) => freeNow(x, my));
    if (i < 0) {
      if (waiting.length && busyNoted !== waiting[0].call) { busyNoted = waiting[0].call; mineNote(`${waiting[0].call} is in another QSO — calling them when it ends`); }
      renderQueue(); return false;
    }
    const [w] = waiting.splice(i, 1);
    busyNoted = '';
    const wasCq = qso.cqMode;
    // Still in the middle of calling us: carry on from their message. Otherwise call them from the start.
    const fresh = w.p.to === my && Date.now() - w.at < FRESH_MS;
    const p = fresh ? w.p : parse(`CQ ${w.call}${w.p.grid ? ` ${w.p.grid}` : ''}`);
    qso = answer(p, w.snr, w.freq, my);
    qso.cqMode = wasCq || qso.cqMode;
    qsoStart = w.slot;
    if (!fresh) {
      // Transmit in the other slot to theirs.
      txEven = !engine.isEven(w.slot);
      $<HTMLSelectElement>('f8Even').value = txEven ? '1' : '0';
      if (houndOn()) houndCallHz();
      else if (!S().holdTx) setTxHz(Math.round(w.freq));
    }
    mineNote(`Next in line: ${w.call}${waiting.length ? ` (${waiting.length} still waiting)` : ''}`);
    if (qso.logReady) finishQso();
    renderQueue();
    return true;
  }
  function renderQueue() {
    const el = $('f8Queue');
    el.hidden = !waiting.length;
    el.innerHTML = waiting.length ? `<span class="hint">Waiting:</span>${waiting.map((w, i) =>
      `<span class="qchip ${freeNow(w, deps.settings().myCall.toUpperCase()) ? '' : 'busy'}" data-qi="${i}" title="Click to work ${esc(w.call)} next${freeNow(w, deps.settings().myCall.toUpperCase()) ? '' : ' (in another QSO now)'}">${esc(w.call)} <em>${w.snr >= 0 ? '+' : ''}${w.snr}</em><button class="mini" data-qdel="${i}" aria-label="Remove">${icon('x')}</button></span>`).join('')}`
      + `<label class="qwhen" title="Call waiting stations right away, or wait until they're free (calling CQ, or done with their other QSO)">Call <select id="f8QWhen"><option value="now">right away</option><option value="free" ${S().queueWhen === 'free' ? 'selected' : ''}>when they're free</option></select></label>` : '';
  }
  $('f8Queue').addEventListener('change', (e) => {
    const t = e.target as HTMLSelectElement;
    if (t.id === 'f8QWhen') { S().queueWhen = t.value === 'free' ? 'free' : 'now'; deps.save(); renderQueue(); }
  });
  $('f8Queue').addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const del = t.closest<HTMLElement>('[data-qdel]');
    if (del) { waiting.splice(Number(del.dataset.qdel), 1); renderQueue(); return; }
    const chip = t.closest<HTMLElement>('[data-qi]');
    if (chip) {
      const [w] = waiting.splice(Number(chip.dataset.qi), 1); waiting.unshift(w); renderQueue();
      // Nothing going on: work them now. Otherwise they're next.
      if ((qso.stage === 'idle' || (qso.stage === 'done' && !qso.cqMode)) && !transmitting) {
        if (!checkReady()) return;
        if (takeNext()) void enableTx();
      } else mineNote(`${w.call} moved to the front of the line`);
    }
  });

  function pick(d: Ft8Decode, p: Parsed, auto = false) {
    if (!checkReady()) return;
    // FT8 can carry one nonstandard call per message, not two: W1AW/5AR can't work PJ4/K7STY.
    if (p.from && !isStdCall(p.from) && !isStdCall(deps.settings().myCall)) {
      if (!auto) mineNote(`Can't call ${p.from}: FT8 can't carry two portable or nonstandard calls (yours and theirs) in one message`);
      return;
    }
    const run = qso.cqMode && qso.stage !== 'idle'; // clicking a caller during a CQ run: back to CQ after it
    partnerBusy = null;
    const my = deps.settings().myCall.toUpperCase();
    // Moving on from a QSO with reports already exchanged: set it aside like a give-up, so a late RR73 still logs it
    // (Jan 2027, K7STY: W3ALT's RR73 came after a click on another caller, got a 73, and was never logged).
    if (qso.partner && qso.partner !== p.from && !qso.logged && (qso.stage === 'report' || qso.stage === 'rreport')) {
      unfinished.set(qso.partner, { q: { ...qso, repeats: 0 }, start: qsoStart, even: txEven, at: Date.now() });
      mineNote(`${qso.partner}: set aside (kept for 30 min — a late answer still completes it)`);
    }
    // Clicking a set-aside station's message: carry on from where that QSO was, not from the start.
    const u = p.from ? unfinished.get(p.from) : undefined;
    if (u) {
      unfinished.delete(p.from!);
      gaveUp.delete(p.from!);
      qso = p.to === my ? onDecode({ ...u.q }, p, d.snr, d.freq, my) : { ...u.q };
      qso.cqMode = run || u.q.cqMode;
      qsoStart = u.start || d.slot;
      mineNote(`${p.from}: picking the QSO back up`);
    } else {
      qso = answer(p, d.snr, d.freq, deps.settings().myCall);
      qso.cqMode = run;
      qsoStart = d.slot;
    }
    txEven = !engine.isEven(d.slot);
    $<HTMLSelectElement>('f8Even').value = txEven ? '1' : '0';
    if (houndOn()) houndCallHz();
    else if (!S().holdTx) setTxHz(Math.round(d.freq));
    scheduledSlot = -1;
    restartSlot = -1;
    engine.haltTx();
    if (auto) mineNote(`Auto-call: ${p.from}${dxccOf(p.from ?? '')?.name ? ` (${dxccOf(p.from ?? '')!.name})` : ''}`);
    if (qso.logReady) finishQso();
    enableTx();
    drawScale();
  }

  // Grids heard per call (a reply often has no grid, but its earlier CQ did).
  const heardGrid = new Map<string, string>();
  let targetKey = '';
  function reportTarget() {
    const q = qso;
    const active = !!q.partner && q.stage !== 'idle' && q.stage !== 'done' && q.stage !== 'cq';
    const grid = active ? (q.partnerGrid ?? heardGrid.get(q.partner!)) : undefined;
    const key = active ? `${q.partner}|${grid ?? ''}|${q.stage}` : '';
    if (key === targetKey) return;
    targetKey = key;
    deps.onTarget?.(active ? { call: q.partner!, grid, stage: q.stage } : null);
  }
  function renderQso() {
    engine.rememberCall(deps.settings().myCall); engine.rememberCall(qso.partner);
    engine.q65Calls = { mycall: deps.settings().myCall, hiscall: qso.partner ?? '' }; // Q65's AP decoding
    engine.q65Rx = { hz: S().txHz, tol: 100 };
    reportTarget();
    queueMicrotask(() => drawScale()); // markers and lines follow the QSO
    const q = qso;
    const next = txMessage(q, me());
    $('f8Cq').classList.toggle('cqon', !!q.cqMode && q.stage !== 'idle');
    const btn = $('f8Tx');
    btn.textContent = txEnabled ? 'TX on' : 'Enable TX';
    btn.classList.toggle('on', txEnabled);
    const huntTxt = S().hunt !== 'off' ? ` · Hunting ${HUNT_MODES.find((m) => m.id === S().hunt)?.label.toLowerCase()}${(S().hunt === 'activators' || S().hunt === 'newrefs') && S().huntProgram ? ` (${S().huntProgram})` : ''}` : '';
    let html: string;
    if (txNow) html = `<b class="txing">TX</b> ${esc(txNow)}`;
    else if (q.stage === 'idle' && houndOn()) html = `<span class="hint"><b class="houndtag">Hound mode</b> Click the DXpedition's CQ to call it (untick Hound for normal FT8).${huntTxt}</span>`;
    else if (q.stage === 'idle') html = `<span class="hint">Click a station to call it, or press CQ.${huntTxt}</span>`;
    else if (q.stage === 'done') html = `${q.partner ? `Done with <b>${esc(q.partner)}</b>` : 'Done'}${q.logged ? ' · logged' : ''}${q.note ? ` · ${esc(q.note)}` : ''}<span class="hint">${huntTxt}</span>`;
    else if (waitingOnPartner()) html = `Waiting for <b>${esc(q.partner ?? '')}</b>: working ${esc(partnerBusy!.with)}, calling again after their 73 or CQ${txEnabled ? '' : ' <span class="hint">— TX off</span>'}`;
    else html = `${q.cqMode && !q.partner ? 'Calling CQ' : `QSO with <b>${esc(q.partner ?? '')}</b>${q.partnerGrid ? ` ${esc(q.partnerGrid)}` : ''}`}`
      + `${q.rcvdReport !== undefined ? ` · rcvd ${fmtReport(q.rcvdReport)}` : ''} · next: <code>${esc(next ?? '')}</code>`
      + `${q.repeats ? ` <span class="hint">(${q.repeats + 1}${q.stage === 'cq' ? '' : `/${S().maxRepeats}`})</span>` : ''}${txEnabled ? '' : ' <span class="hint">— TX off</span>'}`;
    $('f8Qso').innerHTML = html;
  }

  // ---------------- Clock + status ----------------
  $('f8Sync').addEventListener('click', () => {
    const dt = Ft8Engine.medianDt(recentDts);
    if (dt === null) { deps.flash('Need a few decodes first'); return; }
    S().clockMs = Math.round(S().clockMs - dt * 1000);
    engine.clockOffsetMs = S().clockMs;
    deps.save();
    recentDts = [];
    deps.flash(`FT8 clock shifted ${(-dt).toFixed(1)} s (total ${(S().clockMs / 1000).toFixed(1)} s)`);
  });
  engine.onTick = (slot, sec) => {
    txFromClock(slot, sec);
    $('f8Prog').style.width = `${Math.min(100, (sec / (engine.slotMs / 1000)) * 100)}%`;
    $('f8Prog').classList.toggle('txslot', engine.isEven(slot) === txEven && txEnabled);
    const da = engine.decodeAtS, len = engine.slotMs / 1000;
    const nextDecode = sec < da ? da - sec : len + da - sec;
    const status = transmitting && txNow ? 'Transmitting' : engine.now() - startedAt < engine.slotMs + 1000 && !recentDts.length
      ? `Listening… first decode in ${Math.ceil(nextDecode)} s`
      : `Listening · ${lastCount} decoded last slot · next in ${Math.ceil(nextDecode)} s`;
    if (!(silentSince && Date.now() - silentSince > 4000)) $('f8Status').textContent = status;
  };

  // ---------------- Waterfall ----------------
  const wf = $<HTMLCanvasElement>('f8Wf');
  const scale = $<HTMLCanvasElement>('f8Scale');
  let spec: Float32Array<ArrayBuffer> | null = null;
  let rowDb: Float32Array | null = null;
  let frame = 0;
  let floor: number | null = null;
  // How it looks (layout, colours, speed…): the look menu on this screen, shared with the Waterfall strip.
  const view = new WfView(wf);
  view.look = lookFrom(S());
  view.onSpecPct = (pct, done) => { S().wfSpecPct = pct; if (done) { deps.save(); deps.onPalette?.(); lookMenu.refresh(); } };
  const lookMenu = bindLookMenu(document, 'f8', () => S(), () => deps.save(), () => { view.look = lookFrom(S()); view.paint(); deps.onPalette?.(); });
  // Zoom: the part of the 3 kHz shown (pinch or the mouse wheel; drag sideways or Shift+wheel to slide; zoom out to see it all).
  let fLo = 0, fSpan = MAX_HZ;
  const F8_ZOOMS = [MAX_HZ, MAX_HZ / 2, MAX_HZ / 4];
  function setView(lo: number, span: number) {
    span = Math.max(F8_ZOOMS.at(-1)!, Math.min(MAX_HZ, span));
    lo = Math.max(0, Math.min(MAX_HZ - span, lo));
    if (lo === fLo && span === fSpan) return;
    if (span !== fSpan) view.clear(); // the history was drawn at another zoom
    fLo = Math.round(lo); fSpan = span;
    drawScale();
  }
  const hzAtX = (clientX: number) => { const r = wf.getBoundingClientRect(); return fLo + ((clientX - r.left) / Math.max(1, r.width)) * fSpan; };
  function zoomStep(dir: 1 | -1, clientX: number) {
    const i = F8_ZOOMS.indexOf(fSpan), next = F8_ZOOMS[Math.max(0, Math.min(F8_ZOOMS.length - 1, (i < 0 ? 0 : i) + dir))];
    if (next === fSpan) return;
    const a = hzAtX(clientX), f = (a - fLo) / fSpan;
    setView(a - f * next, next);
  }
  const f8Touch = touchZoom(wf, { zoom: zoomStep, pan: (share) => setView(fLo - share * fSpan, fSpan) });
  // A step per mouse notch or per bit of trackpad scrolling (wheelsteps.ts), not one per event.
  const zoomW = new WheelSteps(), panW = new WheelSteps();
  wf.addEventListener('wheel', (e) => {
    const side = e.shiftKey ? e.deltaY : e.deltaX;
    if (Math.abs(side) > Math.abs(e.shiftKey ? 0 : e.deltaY)) {
      e.preventDefault();
      const n = panW.step(sideways(e));
      if (n) setView(fLo - n * 0.15 * fSpan, fSpan);
      return;
    }
    e.preventDefault();
    const n = zoomW.step(e);
    for (let i = 0; i < Math.abs(n); i++) zoomStep(n > 0 ? 1 : -1, e.clientX);
  }, { passive: false });
  function fit() {
    const dpr = window.devicePixelRatio || 1;
    const w = Math.max(200, Math.round(wf.clientWidth * dpr));
    const h = Math.max(40, Math.round(wf.clientHeight * dpr));
    if (wf.width !== w || wf.height !== h) { wf.width = w; wf.height = h; drawScale(); }
  }
  function drawScale() {
    const base = drawScaleBase(scale, { minHz: fLo, maxHz: fLo + fSpan });
    if (!base) return;
    const { g: c, px } = base;
    const h = scale.height;
    // Open lanes: thin green bars along the bottom of the scale.
    c.fillStyle = 'rgba(61, 220, 151, 0.45)';
    for (const l of lanes) c.fillRect(px(l.lo), h - 2, Math.max(1, px(l.hi) - px(l.lo)), 2);
    const mark = (hz: number, color: string) => { c.fillStyle = color; c.fillRect(px(hz), h - 6, Math.max(2, px(50)), 6); };
    const rxOn = !!qso.rxFreq && qso.stage !== 'idle' && qso.stage !== 'done';
    if (rxOn) mark(qso.rxFreq!, '#3ddc97');
    // Where we really transmit: MSK144 always at 1500 Hz (its centre); Q65's wide spacings moved down to fit under 3 kHz.
    const txAt = engine.mode === 'MSK144' ? MSK_HZ - 25 : engine.mode === 'Q65' ? q65TxHz(S().txHz, engine.q65.period, engine.q65.sub) : S().txHz;
    mark(txAt, '#ff5d5d');
    // Lines down the waterfall (centre of a 50 Hz FT8 signal).
    const pct = (hz: number) => `${((hz + 25 - fLo) / fSpan) * 100}%`;
    $('f8TxLine').style.left = pct(txAt);
    $('f8TxLine').hidden = txAt + 25 < fLo || txAt + 25 > fLo + fSpan;
    $('f8TxLine').title = engine.mode === 'MSK144' ? 'MSK144 always transmits at 1500 Hz' : '';
    const rx = $('f8RxLine');
    rx.hidden = !rxOn;
    if (rxOn) { rx.style.left = pct(qso.rxFreq!); rx.hidden = qso.rxFreq! + 25 < fLo || qso.rxFreq! + 25 > fLo + fSpan; }
  }
  let wfLoop = false;
  function drawWf() {
    if (!engine.running || wfLoop) return;
    wfLoop = true;
    requestAnimationFrame(drawWfFrame);
  }
  /** One animation loop at a time; an error in one frame doesn't stop the waterfall. */
  function drawWfFrame() {
    if (!engine.running) { wfLoop = false; return; }
    wfLoop = true;
    requestAnimationFrame(drawWfFrame);
    try { drawWfRow(); } catch (e) { if (frame % 300 === 0) deps.log('err', `Waterfall: ${(e as Error).message}`); }
  }
  function drawWfRow() {
    if (!visible || !engine.analyser || (frame++ % 3)) return;
    fit();
    const a = engine.analyser;
    if (!spec || spec.length !== a.frequencyBinCount) spec = new Float32Array(a.frequencyBinCount);
    a.getFloatFrequencyData(spec);
    // Average energy for the lane finder (catches signals too weak or too new to decode).
    if (!energy || energy.length !== spec.length) energy = new Float32Array(spec.length);
    energyBin = engine.sampleRate / a.fftSize;
    for (let k = 0; k < spec.length; k++) { const p = Number.isFinite(spec[k]) ? 10 ** (spec[k] / 10) : 0; energy[k] = energy[k] * 0.98 + p * 0.02; }
    const w = wf.width;
    const binHz = engine.sampleRate / a.fftSize;
    const band = Array.from(spec.subarray(Math.round(200 / binHz), Math.round(MAX_HZ / binHz))).sort((x, y) => x - y);
    const m0 = band[Math.floor(band.length / 2)];
    const med = Number.isFinite(m0) ? m0 : -140;
    floor = floor === null ? med : floor * 0.95 + med * 0.05;
    let sum = 0;
    if (!rowDb || rowDb.length !== w) rowDb = new Float32Array(w);
    for (let x = 0; x < w; x++) {
      const bin = Math.min(spec.length - 1, Math.round((fLo + (x / w) * fSpan) / binHz));
      const db = spec[bin];
      sum += Number.isFinite(db) ? db : -140;
      rowDb[x] = Number.isFinite(db) ? db - floor : NaN;
    }
    // Slot lines on FT8 / FT4 (not the keyboard modes, which use the strip).
    view.slots = engine.mode === 'FT8' || engine.mode === 'FT4' || engine.mode === 'MSK144' || engine.mode === 'Q65' ? { ms: engine.slotMs, now: () => engine.now() } : null;
    view.look = lookFrom(S()); // the Waterfall strip's look menu changes it too
    view.push(rowDb);
    const mean = sum / w;
    // The radio mutes its receive audio while transmitting (and for a moment after): that silence is expected.
    const txing = transmitting || !!deps.state().tx || !!txNow;
    if (txing) lastTxAt = Date.now();
    const quiet = txing || Date.now() - lastTxAt < 3000;
    if (quiet) { if (silentSince) { silentSince = 0; $('f8Status').classList.remove('warn'); } }
    else if (mean < -125) {
      silentSince ||= Date.now();
      if (Date.now() - silentSince > 4000) {
        $('f8Status').textContent = `No audio from ${inputLabel || 'this input'} — pick the radio's audio in Settings → Radio`;
        $('f8Status').classList.add('warn');
      }
      // The input had audio and then went silent (seen after a transmission in a Windows VM: the sound card stopped
      // delivering). Open it again, a few times, before leaving it to the user.
      if (hadAudio && !radioAudioGone() && sinceReopenMs() > 10_000 && Date.now() - silentSince > 6000 && Date.now() - lastReopen > 30_000 && reopens < 3) {
        lastReopen = Date.now(); reopens++;
        deps.log('info', `No audio for 6 s from ${inputLabel || 'the input'}: opening it again (${reopens} of 3)`);
        void reopenAudio().catch((err) => deps.log('err', `Reopening the audio failed: ${errText(err)}`));
      }
    } else {
      if (silentSince) { silentSince = 0; $('f8Status').classList.remove('warn'); }
      if (!quiet) { hadAudio = true; if (Date.now() - lastReopen > 60_000) reopens = 0; }
    }
    $('f8Lvl').style.width = `${Math.max(0, Math.min(100, ((mean + 120) / 60) * 100))}%`;
    $('f8Lvl').classList.toggle('hot', mean > -70);
    $('f8Lvl').classList.toggle('low', mean < -110);
  }
  const clickHz = (e: MouseEvent) => {
    if (f8Touch.swallowClick()) return;
    const r = (e.target as HTMLCanvasElement).getBoundingClientRect();
    setTxHz(Math.round((fLo + ((e.clientX - r.left) / r.width) * fSpan) / 10) * 10);
  };
  wf.addEventListener('click', clickHz);
  scale.addEventListener('click', clickHz);

  return {
    /** Stop transmitting now, and stop CQ and hunting (the phone was locked, a call came in…). */
    haltTx() { halt(true); },
    /** The radio changed: list only its bands. */
    refreshBands() { syncModeUi(); },
    setVisible(v: boolean) {
      visible = v;
      if (v) setTimeout(renderRoster, 0);
      if (other) deps.onOther?.(v ? other : null);
      if (v) void autoStart();
      if (v) { void loadDxcc().then(() => { ctxCache = null; rehighlight(); }); requestAnimationFrame(() => { fit(); drawScale(); }); }
    },
    applySettings() {
      engine.depth = S().depth; engine.level = S().level; engine.clockOffsetMs = S().clockMs; void engine.setOutput(S().output);
      showLevel(); $<HTMLInputElement>('f8CqWord').value = S().cqMod;
      applyColors(); rehighlight();
    },
    async restartAudio() { if (engine.running) { stop(); await start(); } },
    /** The radio connected or disconnected: listen automatically on the Digital screen while it's connected. */
    radioChanged(connected: boolean) {
      if (connected) { if (visible) void autoStart(); }
      else if (engine.running) stop();
    },
    get running() { return engine.running; },
    /** What FT8/FT4 is doing that would carry on if you left the Digital screen (null: nothing). */
    busy(): string | null {
      if (other) return null; // keyboard and beacon modes run from the Digital screen's own strip
      const inQso = qso.stage !== 'idle' && qso.stage !== 'done' && qso.stage !== 'cq';
      if (txEnabled && inQso && qso.partner) return `in a QSO with ${qso.partner}`;
      if (qso.cqMode && txEnabled) return 'calling CQ';
      if (S().hunt !== 'off') return `hunting (${HUNT_MODES.find((m) => m.id === S().hunt)?.label.replace('…', '') ?? S().hunt})`;
      if (transmitting) return 'transmitting';
      return null;
    },
    /** Halt: stop transmitting, CQ and hunting. */
    halt() { halt(); },
    /** The keyboard or beacon mode in use instead of FT8/FT4 ('' = FT8/FT4). */
    get other() { return other; },
    /** Work this station next (picked on the map): answers it the next time it's heard calling CQ or ending a QSO. */
    async huntCall(call: string): Promise<void> {
      const c = call.toUpperCase();
      if (!checkReadyQuiet()) return;
      if (!engine.running) await start();
      if (qso.cqMode) cqOff();
      gaveUp.delete(c);
      priority = { call: c, until: Date.now() + 15 * 60_000 };
      // Heard it in the last two slots? Answer now.
      const recent = [...document.querySelectorAll<HTMLElement>('#f8List .f8grp:nth-last-child(-n+2) .f8row')].reverse()
        .map((el) => ({ el, p: parse(el.dataset.msg ?? '', me().call) })).find(({ p }) => p.from === c && (p.kind === 'CQ' || p.kind === 'RR73' || p.kind === '73'));
      const free = qso.stage === 'idle' || qso.stage === 'done' || !txEnabled;
      if (recent && free) {
        const el = recent.el;
        priority = null;
        pick({ msg: el.dataset.msg!, freq: Number(el.dataset.freq), snr: Number(el.dataset.snr), dt: 0, slot: Number(el.dataset.slot) } as Ft8Decode, recent.p);
        mineNote(`Calling ${c} (picked on the map)`);
      } else mineNote(`Next: ${c} — will call as soon as it's heard calling CQ (up to 15 min)`);
      renderQso();
    },
    /** The radio link dropped: stop transmitting at once. */
    linkLost() { halt(false); mineNote('Radio connection lost — transmitting stopped'); },
  };
}
