import './migrate';   // first: moves data saved under the old RigDeck name
// DitDahDeck UI — one screen: rig bar (top), spots table + optional map (middle), CW strip and log bar (bottom).
import './styles.css';
import { icon } from './ui/icons';
// Leaflet's styles load with Leaflet (leafletlazy.ts).
import { BANDS, bandOf, CW_SEGMENTS, inPhoneSegment } from './bands';
import { isXiegu } from './radio/g90';
import { ManualRadio } from './radio/manual';
import type { Mode, Radio, RadioState, RigControl, Transport } from './radio/types';
import { emptyState } from './radio/types';
import { defaultCwKeyer, defaultTuning, load, save, settingsLoadNote, rigInfo, type CwKeyerSettings, type RigModel, type RigProfile, type Settings } from './settings';
import { AndroidUsbTransport, WebSerialTransport, canSendUdp, platform, serialSupported } from './platform';
import { adifMode, defaultRst, loadFullLog, loadLog, logLoadReport, newId, onLogSaved, saveLog, type Qso } from './log/qso';
import { backfillDistance } from './log/logview';
import { normGrid as validGrid } from './log/fillin';
import { initRotator, type RotatorUi } from './ui/rotatorui';
import { initThunder } from './ui/thundermon';
import { freqForBand } from './spotform';
import { isPollRequest } from './catlog';
import { AudioRing, defaultQsoAudio, deleteRecordings, loadIndex, RECORDED_MODES, saveRecording, wavFile } from './qsoaudio';
import { WsjtxBroadcaster } from './net/udplog';
import { adifToQso, parseAdif } from './log/adif';
import { addToHistory, saveHistory, type History } from './log/history';
import { openPullBooks } from './ui/pullbooks';
import { mergeSpots, modeKey, PROGRAMS, rigModeForSpot, SpotholeFeed, type Spot } from './spots/spots';
import { queueFailed, routeFor, sendSelfSpots, type SelfSpot, type SpotResult } from './spots/selfspot';
import { cachedRef, nearbyRefs } from './spots/refs';
import { expandMacro, isIcom, isNetRig, stationFor, type OpMode } from './settings';
import { activeRefs, activationLabel, defaultPtt, defaultSerialLines, lineStates, methodLine } from './settings';
import { appClosing, setAudioRate, setAudioLog } from './audiorate';
import { baseCall, cachedCallInfo, lookupCall, type Provider } from './lookup/callbook';
import { callbookPlace } from './calllocation';
import { initFt8 } from './ft8/panel';
import { listAudioDevices } from './ft8/engine';
import { CVD_COLORS } from './themes';
import { isUploaded } from './net/uploads';
import { entriesBetween, splitSeriesEvents } from './calendar';
import { exchangeFor, fmtNr, ft8ContestWord, stxOf } from './cwcontest';
import { rulesFor } from './contest/rules';
import { askBatteryExempt, buildFccAndroid, isAndroid, keepingRunning, openUrl, vibrate } from './android';
import { initStartupNotices } from './ui/startnotices';
import { initEventsEditor } from './ui/eventseditor';
import { crashNotice, desktopNotify, initDesktop, macChecks, MOD, showChecks } from './desktop';
import { WheelSteps } from './wheelsteps';
import { showKeypad, typedHz } from './ui/keypad';
import { checkUpdates, noticeUpdated } from './ui/updatebar';
import { initPhone } from './ui/phone';
import { eventsFor, isActive, newEvent, progress, progressLabel, stillNeeds, upgradeEvents, type EventDef } from './events';
import { isPotaRef } from './spots/hide';
import { playSound, setSoundOutput, type SoundId } from './sounds';
import { chooseAlertOutput } from './alertout';
import { type KeyLine, type KeyPort } from './cwkey';
import { CwDecoder } from './digi/cwdecode';
import { QsoForm, actsToFields, theirFromFields, theirToFields, type QsoFields, type QsoFormDeps } from './ui/qsoform';
import { ActivateView } from './activate';
import { checkPartial, clearOffline, exportOfflineText, gunzipText, gzipText, importOfflineText, loadScp, lookupOffline, offlineMeta, parseScp, saveScp, scpDate, scpSize } from './callsigns';
import { udpListen, watchAndroidUsb } from './platform';
import { UndoStack } from './log/undo';
import { initGoals } from './ui/goalsui';
import { speak, spotSpeech } from './speak';
import { initHeard } from './ui/heard';
import { initProp } from './ui/prop';
import { parseJs8, parseWsjtx } from './net/companion';
import { Alerter, notify, parseActivatedParks, reasonKind } from './alerts';
import { PskReporter } from './net/pskreporter';
import { parse as parseFt8 } from './ft8/messages';
import { dxccOf, loadDxcc } from './dxcc';
import { b64, capPlugin, httpDate, httpGetJson, httpRequest, udpSend } from './platform';
import { digiModeNotes, type DigiMenuMode } from './radio/abilities';
import { unkeyBytes } from './radio/unkey';
import { loadHuntedRefs } from './refs/huntedrefs';
import { wireProgInfo } from './proginfo';
import { initWrapup } from './ui/wrapup';
import { initDigiNav } from './ui/diginav';
import { bookId, findActivationBook, activationBook, suggestName } from './log/logbooks';
wireProgInfo();
import { clockFixHint, clockIsOff, describeOffset, measureClock, type ClockResult } from './clock';
import { gridToLatLon, latLonToGrid } from './geo';
import { KIND_LABEL, licenceMaxW, licenceName, privilegeProblem, privilegeRanges, txKindOf, type TxKind } from './privileges';
import { buildSettingsNav, type SettingsNav } from './ui/settingsnav';
import { setTourScreens } from './ui/tour';
import { checkTot, watchTot } from './ui/totoffer';
import { initMemMenu } from './ui/memmenu';
import { chasedOn, pruneWorked } from './chase';
import { Sidetone } from './cw/sidetone';
import type { CwRecorder } from './ui/practice';
import { initRigAuto, opModeKey } from './rigauto';
import { clearTileCache, tileCacheStats } from './maptiles';
import { renderSavedAreas } from './ui/offlineui';
import { forgetAllAreas } from './offlinemaps';
import { initDigiStrip, radioAudioDevice } from './ui/digistrip';
import { bandModeLabel, isNewRef, newOnBandMode, newRefLabel, newRefsOf, spotActs, theirActs, workedRefs, workedRefsBandMode, type NewRefCtx } from './refs/newref';
import { openControlCheck } from './ui/controlcheck';
import { toneTxBusy } from './cwtone';
import { errText, hubState, onAudioHealth, onInputFlapping, reopen as reopenRadioAudio, setHubLog, useRadioAudio, type AudioUse } from './audiohub';
import { audioNotes, chooseUsbSoundCard, setNativeAudioLog, usbAudioInfo, usbSoundCards, usbSoundCardVolume } from './nativeaudio';
import { appHtml, RIG_MODES, type Pane } from './ui/markup';
import { initSetup } from './ui/setup';
import { captureErrors, clearErrors, diagReport, issueUrl, loadErrors, noteError, onAppError } from './diag';
import type { StatsDeps } from './ui/stats';
import { initSpotsTable } from './ui/spotstable';
import { initMapPane } from './ui/mappane';
import { initLogbookPane } from './ui/logbookpane';
import { initSettingsDialog } from './ui/settingsdialog';
import { initCwStrip } from './ui/cwstrip';
import { initUploadsUi } from './ui/uploadsui';
import { initActDash } from './ui/actdash';
import { initLogBar } from './ui/logbar';
import { initRadioConnect } from './ui/radioconnect';
// Statistics and the calendar load when first opened.
const openStatsUi = async (d: StatsDeps) => (await import('./ui/stats')).openStats(d);

// Declared early: the rig status render can run before the code that sets these up.
let phone: ReturnType<typeof initPhone> | null = null;
let satConnSeen: boolean | null = null;
let propPill: ReturnType<typeof initProp> | undefined;
let goalsUi: ReturnType<typeof initGoals> | undefined;
let goalsRefreshT: ReturnType<typeof setTimeout> | undefined;

const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector(sel) as T;
const esc = (s: string | undefined | null) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const inp = (sel: string) => $(sel) as HTMLInputElement;

// The demo radio is kept for development only (open the app with ?demo).
const DEV_DEMO = new URLSearchParams(location.search).has('demo');
/** The rotator (ui/rotatorui.ts), set up once the screens are built. */
let rotatorUi: RotatorUi | null = null;
let settings: Settings = load();
setAudioRate(settings.audioRate);
setTimeout(() => { if (platform === 'android') void chooseUsbSoundCard(settings.phone.usbCard ?? null); setAudioLog((d, t) => log(d, t)); setHubLog((m) => log('err', m), (m) => log('info', m)); setNativeAudioLog((d, m) => log(d, m)); if (platform === 'android') void watchAndroidUsb((d, t) => log(d, t)); }, 0);
let radio: (Radio & { stopCw?: () => void }) | null = null;
let st: RadioState = emptyState();
let step = 1000;
let wakeLock: WakeLockSentinel | null = null;
let txTimer: ReturnType<typeof setTimeout> | null = null;
const TX_TIMEOUT_MS = 3 * 60 * 1000;
const SILABS = 0x10c4;
const udp = new WsjtxBroadcaster(() => settings.udp);
// N1MM-style UDP messages: the module loads only once they're turned on (Settings → Logging).
const n1mmCfg = () => ({ enabled: false, host: '127.0.0.1', port: 12060, radio: true, ...settings.n1mm });
let n1mmReal: import('./net/n1mmudp').N1mmBroadcaster | null = null;
const n1mmGet = () => {
  if (!n1mmCfg().enabled) return Promise.resolve(null);
  return n1mmReal ? Promise.resolve(n1mmReal) : import('./net/n1mmudp').then((m) => (n1mmReal ??= new m.N1mmBroadcaster(n1mmCfg, (h, p, d) => (canSendUdp() ? udpSend(h, p, d) : undefined))));
};
const n1mm = {
  contact: (...a: Parameters<import('./net/n1mmudp').N1mmBroadcaster['contact']>) => { void n1mmGet().then((b) => b?.contact(...a)); },
  radio: (...a: Parameters<import('./net/n1mmudp').N1mmBroadcaster['radio']>) => { if (n1mmCfg().enabled) void n1mmGet().then((b) => b?.radio(...a)); },
};
/** Auto-tune on band change, and the power for each mode on each radio (rigauto.ts). */
const rigAuto = initRigAuto({
  settings: () => settings, save: () => save(settings), radio: () => radio, st: () => st,
  opMode: () => opModeKey(settings.ft8Mode, settings.ft8.other || settings.ft8.mode, st.mode),
  flash: (m, bad) => flash(m, bad), log: (dir, t) => log(dir, t),
});
let qsos: Qso[] = loadLog();
/** Sync waits for these: until then a shorter list is only the quick copy, not deleted QSOs. */
let logReady = false, histReady = false;
// The full log (IndexedDB) arrives a moment later; it can be longer than the quick copy.
void loadFullLog(qsos).then((full) => {
  logReady = true;
  if (full) { qsos = full; backfillDistance(qsos, settings.myGrid); saveLog(qsos); renderLog(); }
  const notes = [...(settingsLoadNote ? [settingsLoadNote] : []), ...logLoadReport.notes];
  if (logLoadReport.repaired) notes.push(`${logLoadReport.repaired} QSO record${logLoadReport.repaired === 1 ? ' was' : 's were'} repaired.`);
  for (const n of notes) log('err', `Save-file check: ${n}`);
  if (settingsLoadNote || logLoadReport.dropped) setTimeout(() => flash(notes[0], true), 2500);
});
let history: History = { qsos: [], files: [] };
if (backfillDistance(qsos, settings.myGrid)) saveLog(qsos);
/** DitDahDeck's own log plus imported history: for worked-before, hunting and awards. */
const allQsos = () => (history.qsos.length ? qsos.concat(history.qsos) : qsos);
let wbIndex: { n: number; map: Map<string, Qso[]> } | null = null;
function workedWith(call: string): Qso[] {
  const all = allQsos();
  if (!wbIndex || wbIndex.n !== all.length) {
    const map = new Map<string, Qso[]>();
    for (const q of all) { const k = baseCall(q.call); (map.get(k) ?? map.set(k, []).get(k)!).push(q); }
    wbIndex = { n: all.length, map };
  }
  return (wbIndex.map.get(baseCall(call)) ?? []).slice().sort((a, b) => b.timeOn.localeCompare(a.timeOn));
}
let spots: Spot[] = [];
let lastSpotFetch = 0;
let selectedSpot: Spot | null = null;
const hiddenCalls = new Set<string>();
const SIGS = PROGRAMS;
const feed = new SpotholeFeed();
const SIG_COLORS: Record<string, string> = {
  POTA: '#3ddc97', SOTA: '#f5a524', WWFF: '#4cc9f0', WWBOTA: '#b388ff', LLOTA: '#5aa9ff', HOTA: '#ff8fab',
  GMA: '#e9c46a', HEMA: '#c77dff', Tiles: '#90be6d', DX: '#8b9bab',
  PARC: '#2ec4b6', DTMBA: '#e76f51', JCC: '#f4a6c0', DFCF: '#a8dadc', IIA: '#48cae4', USI: '#3a86ff', Towers: '#8b5a2b', WLOTA: '#2e86c1', ARLHS: '#5c80cc', WCA: '#f58545', BOTA: '#e9c46a', PPOTA: '#dba53f', DXpedition: '#ff595e', QRP: '#ffca3a', Satellite: '#8ac926', Contest: '#f15bb5',
};
const SIG_COLORS_BASE = { ...SIG_COLORS };
/** A colour per band for frequencies in the spot list (low bands purple, through blue and green, to red on 6 m). */
/** The "worked / good" colour for map drawings (follows the colour-blind setting). */
const goodColor = () => (settings.display.cvd && settings.display.cvd !== 'off' ? CVD_COLORS[settings.display.cvd].good : '#3ddc97');
const myLatLon = () => gridToLatLon(settings.myGrid);
const pane = (): Pane => {
  const st = settings as Settings & { showMap?: boolean; pane?: Pane };
  if (st.pane) return (st.pane as string) === 'ft8' ? 'map' : st.pane;
  if (st.showMap !== undefined) return st.showMap ? 'map' : 'none';
  // Phones start without the map; tablets, computers and opened-up foldables (nearly square, 600 px or more) with it.
  return window.innerWidth > 760 || (window.innerWidth >= 600 && window.innerWidth / window.innerHeight >= 0.8) ? 'map' : 'none';
};
const showMap = () => pane() === 'map';
/** Logbook visible: on its own, or beside the map when Map + Logbook together is on. */
const logShown = () => pane() === 'log' || (pane() === 'map' && settings.logView.together && settings.logView.dualLog);

// ======================================================================
// Layout
// ======================================================================
$('#app').innerHTML = appHtml(settings, pane, logShown);

if (!serialSupported()) {
  ($('#btnConnect') as HTMLButtonElement).disabled = true;
  $('#btnConnect').title = 'This browser cannot reach USB serial. Use Chrome/Edge or the DitDahDeck app.';
}

// ======================================================================
// CAT traffic log
// ======================================================================
const consoleEl = $('#console');
/** A request that only asks the radio something (CI-V with at most a sub-command, or a two-letter ASCII query like "FA;"). */
const polledAt = new Map<string, number>();
let hidingReply = false;
function log(dir: string, text: string) {
  if (dir === 'err' && appClosing) dir = 'info'; // quitting closes the radio and audio: not errors
  const showPolls = ($('#conPolls') as HTMLInputElement | null)?.checked;
  if (!showPolls && (dir === 'tx' || dir === 'rx')) {
    if (dir === 'tx') {
      const seen = polledAt.get(text);
      hidingReply = isPollRequest(text) && seen !== undefined && Date.now() - seen < 60_000;
      if (isPollRequest(text)) polledAt.set(text, Date.now());
      if (hidingReply) return;
    } else if (hidingReply) return; // the echo and the answer to a hidden poll
  }
  const stamp = `${new Date().toISOString().slice(11, 19)} ${dir === 'tx' ? '→' : dir === 'rx' ? '←' : '•'} `;
  // The same note again and again (a radio that stops answering: "No answer to IF;" twice a second) is one line with a
  // count, so the log keeps what came before it.
  const last = consoleEl.lastElementChild as HTMLElement | null;
  if (dir !== 'tx' && dir !== 'rx' && last?.dataset.msg === text && last.className === dir) {
    const n = Number(last.dataset.n ?? '1') + 1;
    last.dataset.n = String(n);
    last.textContent = `${stamp}${text} (×${n}, since ${last.dataset.first})`;
    if (dir === 'err') noteError('app', text);
    return;
  }
  const line = document.createElement('div');
  line.className = dir;
  line.dataset.msg = text; line.dataset.first = stamp.slice(0, 8);
  line.textContent = `${stamp}${text}`;
  consoleEl.append(line);
  while (consoleEl.childElementCount > 500) consoleEl.firstElementChild!.remove();
  if (dir === 'err') { flash(text, true); noteError('app', text); }
}
$('#conCopy').addEventListener('click', async (e) => {
  const btn = e.currentTarget as HTMLButtonElement;
  const text = [...consoleEl.children].map((c) => c.textContent).join('\n');
  const say = (t: string) => { btn.textContent = t; setTimeout(() => { btn.textContent = 'Copy'; }, 2500); };
  if (!text) { say('Nothing yet'); return; }
  try { await navigator.clipboard.writeText(text); say(`Copied ${consoleEl.childElementCount} lines`); } catch { say('Couldn\'t copy'); }
});
$('#conClear').addEventListener('click', () => { consoleEl.textContent = ''; polledAt.clear(); });
captureErrors();
// "No audio" bar over the waterfalls when the radio's sound card delivers only silence (audiohub watchdog).
let silentShown = false;
onAudioHealth((silent, device) => {
  silentShown = silent;
  document.querySelectorAll<HTMLElement>('.noaudiobar').forEach((b) => {
    b.hidden = !silent;
    (b.querySelector('span') as HTMLElement).textContent = `No audio from ${device || 'the radio\'s sound card'}: check the USB cable and the radio's USB audio output level, or reopen it.`;
  });
  if (silent) log('info', `No audio from ${device || 'the radio audio input'}`);
});
// The sound card cut off over and over (audiohub.ts inputFlapping): the same bar, saying why and what to change.
let flapSaid = '';
onInputFlapping((msg) => {
  document.querySelectorAll<HTMLElement>('.noaudiobar').forEach((b) => {
    if (!msg) { if (!silentShown) b.hidden = true; return; }
    b.hidden = false;
    (b.querySelector('span') as HTMLElement).textContent = msg;
  });
  if (msg && msg !== flapSaid) { flapSaid = msg; log('err', msg); }
  if (!msg) flapSaid = '';
});
document.addEventListener('click', (e) => {
  if (!(e.target as HTMLElement).closest('[data-reopen-audio]')) return;
  void reopenRadioAudio(undefined, true).catch((err: Error) => log('err', `Reopening the radio audio failed: ${err.message}`));
});
let flashTimer: ReturnType<typeof setTimeout> | null = null;
function flash(msg: string, bad = false) {
  const el = $('#logHint');
  el.textContent = msg;
  el.classList.toggle('bad', bad);
  if (flashTimer) clearTimeout(flashTimer);
  flashTimer = setTimeout(renderLogHint, 5000);
}

// ---- Undo for log changes (the Undo button next to the log status, or Cmd/Ctrl+Z) ----
const undoStack = new UndoStack<{ qsos: Qso[]; hist?: Qso[] }>(20);
let undoTimer: ReturnType<typeof setTimeout> | null = null;
/** Snapshot the log just before a change. `hist`: the change touches imported QSOs too. */
function remember(label: string, hist: boolean, note?: string) {
  undoStack.push(label, { qsos: qsos.slice(), hist: hist ? history.qsos.slice() : undefined }, note);
}
/** Show the Undo button for 15 seconds. */
function offerUndo() {
  const b = $('#btnUndo');
  const e = undoStack.peek();
  if (!e) return;
  b.hidden = false;
  b.title = `Undo: ${e.label} (${MOD}Z)`;
  if (undoTimer) clearTimeout(undoTimer);
  undoTimer = setTimeout(() => { b.hidden = true; }, 15_000);
}
async function undoLast() {
  const e = undoStack.pop();
  $('#btnUndo').hidden = true;
  if (!e) { flash('Nothing to undo'); return; }
  qsos = e.before.qsos; saveLog(qsos);
  if (e.before.hist) { history.qsos = e.before.hist; await saveHistory(history); wbIndex = null; }
  logbookpaneUi.logSel.clear(); renderLog();
  flash(`Undone: ${e.label}${e.note ? `. ${e.note}` : ''}`);
  if (undoStack.size) offerUndo();
}
$('#btnUndo').addEventListener('click', () => void undoLast());
document.addEventListener('keydown', (ev) => {
  if (!(ev.metaKey || ev.ctrlKey) || ev.key.toLowerCase() !== 'z' || ev.shiftKey) return;
  const t = ev.target as HTMLElement;
  if (t.closest('input, textarea, select, [contenteditable], dialog[open]')) return; // leave text undo alone
  if (!undoStack.size || Date.now() - undoStack.peek()!.at > 10 * 60_000) return;
  ev.preventDefault(); void undoLast();
});

// ======================================================================
// Frequency display & tuning
// ======================================================================
const freqEl = $('#freq');
// Double-click the frequency to type one (MHz like 146.52, or kHz like 14062): handy for radios without CAT.
freqEl.addEventListener('dblclick', () => openKeypad());
const openKeypad = () => showKeypad({
  connected: () => !!radio && !!st.connected, freqHz: () => st.freqHz,
  notConnected: () => flash('Connect the radio (or press Demo) to type a frequency: there\'s nothing to tune yet', true),
  setFrequency: (hz) => void radio?.setFrequency(hz).catch((e: Error) => log('err', e.message)),
  bands: () => [...($('#rigBand') as HTMLSelectElement).options].map((o) => o.value).filter(Boolean),
  pickBand: (b) => { const sel = $('#rigBand') as HTMLSelectElement; sel.value = b; sel.dispatchEvent(new Event('change')); },
  tap: () => { if (settings.phone.haptics && isAndroid()) phone?.buzz('log'); },
});
/** Type a frequency straight into the display: MHz (14.074) or kHz (14074); Enter tunes, Esc or clicking away cancels. */
function editFreqInline() {
  if (document.querySelector('.freqedit')) return;
  if (!radio || !st.connected) { flash('Connect the radio (or press Demo) to type a frequency: there\'s nothing to tune yet', true); return; }
  const box = document.createElement('input');
  box.className = 'freqedit mono';
  box.setAttribute('aria-label', 'Frequency (MHz or kHz)');
  box.autocomplete = 'off'; box.spellcheck = false; box.inputMode = 'decimal';
  box.value = (st.freqHz / 1e6).toFixed(6).replace(/0{1,3}$/, '');
  const r = freqEl.getBoundingClientRect(), pr = freqEl.offsetParent?.getBoundingClientRect() ?? { left: 0, top: 0 };
  Object.assign(box.style, { left: `${r.left - pr.left}px`, top: `${r.top - pr.top}px`, width: `${Math.max(r.width, 180)}px`, height: `${r.height}px` });
  (freqEl.offsetParent ?? document.body).append(box);
  freqEl.classList.add('editing');
  box.focus(); box.select();
  // The click that opened it can still move the focus as it ends (seen on a Mac): take it back for a moment.
  const opened = performance.now();
  requestAnimationFrame(() => { if (document.activeElement !== box && box.isConnected) { box.focus(); box.select(); } });
  let done = false;
  const finish = (go: boolean) => {
    if (done) return;
    done = true;
    const hz = typedHz(box.value);
    box.remove(); freqEl.classList.remove('editing');
    if (!go) return;
    if (!hz) { flash('Type a frequency in MHz (14.074) or kHz (14074)', true); return; }
    void radio?.setFrequency(hz).catch((e: Error) => log('err', e.message));
  };
  box.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); finish(true); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finish(false); }
  });
  box.addEventListener('blur', () => {
    if (performance.now() - opened < 300) { setTimeout(() => { if (!done && box.isConnected) { box.focus(); box.select(); } }, 0); return; }
    finish(false);
  });
}
freqEl.title = `Click to type a frequency (MHz or kHz). Scroll or drag a digit up and down to tune by it; ${MOD === '⌘' ? '⌘-click' : 'Ctrl+click'} a digit to make it the step for the arrow keys.`;
/** CW, data or phone: what you'd be sending now (the radio's mode, and whether you're on the Digital screen). */
function txKindNow(): TxKind { let bg = false; try { bg = !!bgDigi; } catch { /* not set up yet (start-up) */ } return txKindOf(st.mode, settings.ft8Mode || bg); }
/** Beside the frequency: a warning when you're outside your privileges for the mode you're in (or the band). */
function renderPrivMark(hz: number) {
  const el = document.getElementById('privMark');
  if (!el) return;
  const why = st.connected && hz && settings.rig !== 'manual' ? privilegeProblem(settings.licence, hz, st.mode, txKindNow()) : null;
  el.hidden = !why;
  if (why) { el.textContent = '⚠ Outside privileges'; el.title = why; }
}
function renderFreq(hz: number) {
  renderPrivMark(hz);
  const s = String(Math.max(0, hz)).padStart(8, '0');
  const n = s.length;
  let html = '';
  let leading = true;
  [...s].forEach((d, i) => {
    const place = 10 ** (n - 1 - i);
    if (d !== '0' || place <= 1_000_000) leading = false;
    html += `<span class="d${place === step ? ' sel' : ''}${leading ? ' lead' : ''}${place < 100 ? ' small' : ''}" data-place="${place}">${d}</span>`;
    if (place === 1_000_000 || place === 1000) html += `<span class="sep${leading ? ' lead' : ''}">.</span>`;
  });
  freqEl.innerHTML = html;
}
async function tuneBy(delta: number) {
  if (!radio || !st.connected) return;
  const target = Math.round((st.freqHz + delta) / Math.abs(delta)) * Math.abs(delta) || st.freqHz + delta;
  await radio.setFrequency(target).catch((e) => log('err', e.message));
}
function setStep(s: number) { step = s; renderFreq(st.freqHz); }
// Scrolling tunes a step per mouse-wheel notch, or per bit of trackpad scrolling (a Mac trackpad sends dozens of
// events for one swipe). Steps that come faster than the radio answers add up and go as one frequency.
const freqWheel = new WheelSteps();
let wheelTarget = 0, wheelAt = 0, wheelBusy = false;
freqEl.addEventListener('wheel', (e) => {
  e.preventDefault();
  if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return; // a sideways swipe isn't tuning
  const n = freqWheel.step(e);
  if (!n || !radio || !st.connected) return;
  const d = (e.target as HTMLElement).closest<HTMLElement>('.d');
  const place = d ? Number(d.dataset.place) : step;
  const now = performance.now();
  if (now - wheelAt > 600 || !wheelTarget) wheelTarget = st.freqHz;
  wheelAt = now;
  wheelTarget = Math.round((wheelTarget + n * place) / place) * place;
  void (async () => {
    if (wheelBusy) return;
    wheelBusy = true;
    try { let sent = -1; while (radio && sent !== wheelTarget) { sent = wheelTarget; await radio.setFrequency(sent).catch((err) => log('err', err.message)); } } finally { wheelBusy = false; }
  })();
}, { passive: false });
// Drag a digit up or down to tune by that digit. On a touch screen, also drag sideways anywhere on the frequency to
// tune by the step (a little buzz per step), and press and hold for the number pad.
let drag: { x: number; y: number; x0: number; y0: number; place: number; acc: number; moved: boolean; side: boolean | null; touch: boolean; hold: number } | null = null;
const SIDE_PX = 14;
freqEl.addEventListener('pointerdown', (e) => {
  const d = (e.target as HTMLElement).closest<HTMLElement>('.d');
  const touch = e.pointerType === 'touch';
  if (e.button > 0) return;
  // A mouse click anywhere on the display types a frequency, the dots and gaps between digits included.
  freqEl.setPointerCapture(e.pointerId);
  drag = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, place: d ? Number(d.dataset.place) : step, acc: 0, moved: false, side: null, touch, hold: 0 };
  if (touch) drag.hold = window.setTimeout(() => { if (drag && !drag.moved) { drag.moved = true; phone?.buzz('log'); openKeypad(); } }, 550);
});
freqEl.addEventListener('pointermove', (e) => {
  if (!drag) return;
  if (drag.side === null && drag.touch) {
    const dx = Math.abs(e.clientX - drag.x0), dy = Math.abs(e.clientY - drag.y0);
    if (dx < 8 && dy < 8) return;
    drag.side = dx > dy;
    clearTimeout(drag.hold);
  }
  if (drag.side) {
    drag.acc += e.clientX - drag.x;
    drag.x = e.clientX;
    while (Math.abs(drag.acc) >= SIDE_PX) {
      drag.moved = true;
      const dir = Math.sign(drag.acc);
      drag.acc -= dir * SIDE_PX;
      void tuneBy(dir * step);
      if (settings.phone.haptics) vibrate(6);
    }
    return;
  }
  drag.acc += drag.y - e.clientY;
  drag.y = e.clientY;
  while (Math.abs(drag.acc) >= 12) {
    drag.moved = true;
    clearTimeout(drag.hold);
    const dir = Math.sign(drag.acc);
    drag.acc -= dir * 12;
    void tuneBy(dir * drag.place);
  }
});
freqEl.addEventListener('pointercancel', () => { if (drag) clearTimeout(drag.hold); drag = null; });
freqEl.addEventListener('pointerup', (e) => {
  if (!drag) return;
  clearTimeout(drag.hold);
  if (!drag.moved) {
    const d = (e.target as HTMLElement).closest<HTMLElement>('.d');
    // With a mouse, a click types a frequency in place (⌘/Ctrl-click a digit still makes it the tuning step).
    if (!drag.touch && !(e.metaKey || e.ctrlKey)) { drag = null; editFreqInline(); return; }
    if (d) {
      const r = d.getBoundingClientRect();
      if (drag.place === step) void tuneBy((e.clientY < r.top + r.height / 2 ? 1 : -1) * step);
      else setStep(drag.place);
    }
  }
  drag = null;
});
document.querySelectorAll<HTMLButtonElement>('[data-tune]').forEach((b) =>
  b.addEventListener('click', () => void tuneBy(Number(b.dataset.tune) * step)));
document.addEventListener('keydown', (e) => {
  if ((e.target as HTMLElement).closest('input, textarea, select, dialog')) return;
  const places = [10_000_000, 1_000_000, 100_000, 10_000, 1000, 100, 10, 1];
  if (e.key === 'ArrowUp') { e.preventDefault(); void tuneBy(step); }
  else if (e.key === 'ArrowDown') { e.preventDefault(); void tuneBy(-step); }
  else if (e.key === 'ArrowLeft') setStep(places[Math.max(0, places.indexOf(step) - 1)] ?? 1000);
  else if (e.key === 'ArrowRight') setStep(places[Math.min(places.length - 1, places.indexOf(step) + 1)] ?? 1000);
  else if (e.key === '/' || e.key === 'c') { e.preventDefault(); qCall.focus(); }
});

// ======================================================================
// Rig bar controls
// ======================================================================
$('#rigBand').addEventListener('change', async (e) => {
  const band = BANDS.find((b) => b.name === (e.target as HTMLSelectElement).value);
  if (!band) return;
  // Data modes (U-D, DATA-U…) belong to the Digital screen, which remembers its own frequency: a band memory
  // with one (saved by an older version, or while a data mode was left on) isn't used on the main screen.
  const isData = (m?: string) => m === 'DATA-U' || m === 'DATA-L' || m === 'RTTY' || m === 'RTTY-R';
  const saved = settings.bandMemory[band.name];
  const mem = saved && !isData(saved.mode) ? saved : undefined;
  if (!radio || !st.connected) {
    // No radio connected: the band menu still sets the band you're on (for the "Rig's band" spot filter,
    // the log bar frequency and the band map), as if you'd tuned a radio without CAT.
    render({ ...st, freqHz: mem?.hz ?? band.start, mode: (mem?.mode ?? band.startMode) as Mode });
    return;
  }
  const cur = bandOf(st.freqHz);
  // With the CW panel open, a band change stays in CW: where CW was last used on that band, or its usual CW spot.
  if (isCwStripShown() && !settings.ft8Mode) {
    if (cur && st.mode.startsWith('CW')) settings.cwFreqs = { ...settings.cwFreqs, [cur.name]: st.freqHz };
    const hz = settings.cwFreqs?.[band.name] ?? CW_SEGMENTS[band.name]?.start ?? band.start;
    try { await radio.setFrequency(hz); await radio.setMode(cwFor(hz, radio)); } catch (err) { log('err', (err as Error).message); }
    save(settings);
    return;
  }
  if (cur && !settings.ft8Mode && !isData(st.mode)) { settings.bandMemory[cur.name] = { hz: st.freqHz, mode: st.mode }; save(settings); }
  try {
    await radio.setFrequency(mem?.hz ?? band.start);
    const mode = (mem?.mode ?? band.startMode) as Mode;
    if (radio.caps.modes.includes(mode)) await radio.setMode(mode);
  } catch (err) { log('err', (err as Error).message); }
});
$('#rigMode').addEventListener('change', (e) => radio?.setMode((e.target as HTMLSelectElement).value as Mode).catch((er) => log('err', er.message)));

let lastPttOnAt = 0;
/** DitDahDeck keyed the radio and hasn't un-keyed it since (not the radio's own tuner, mic or foot switch). */
let keyedByUs = false;
// ---- How the transmitter is keyed (Settings → Radio → Transmit (PTT)) and the CAT port's DTR/RTS ----
/** The CAT connection's transport (for its DTR/RTS lines); null for a radio without CAT. */
let catTransport: Transport | null = null;
const pttS = () => settings.ptt ?? defaultPtt();
/** DTR/RTS for the CAT port when it opens. */
const catLines = () => lineStates(settings.rig, settings.serialLines, pttS(), settings.cwKey);
/** Switch one line of the CAT port (leaving the other as it is). */
async function setCatLine(line: KeyLine, on: boolean) {
  const t = catTransport;
  if (t instanceof WebSerialTransport) return t.setSignals(line === 'dtr' ? { dataTerminalReady: on } : { requestToSend: on });
  if (t instanceof AndroidUsbTransport) return t.setLine(line, on);
  throw new Error(t ? 'This connection has no DTR or RTS line (Bluetooth): use CAT or VOX for PTT, and CAT for CW' : 'Connect the radio first: the CAT port\'s lines are used');
}
let pttPort: KeyPort | null = null;
let pttPortOpening: Promise<KeyPort> | null = null;
const pttHint = 'Pick the port whose line keys the radio: a Digirig shows as CP210x (Silicon Labs). Not the radio\'s CAT port.';
async function getPttPort(line: KeyLine): Promise<KeyPort> {
  if (pttPort) return pttPort;
  pttPortOpening ??= (async () => {
    const p = await openSecondPort(line, pttS(), (x) => { settings.ptt = { ...pttS(), ...x }; save(settings); }, 'Choose the PTT port', pttHint);
    await p.open();
    log('info', `PTT on ${p.label} (${line.toUpperCase()})`);
    return (pttPort = p);
  })().finally(() => { pttPortOpening = null; });
  return pttPortOpening;
}
async function closePttPort() { const p = pttPort; pttPort = null; pttPortOpening = null; if (p) await p.close(); }
/** Key or unkey by the chosen method other than CAT (lines, or VOX: nothing to do). */
async function linePtt(on: boolean) {
  const m = pttS().method;
  const line = methodLine(m);
  if (m === 'vox' || !line) return;
  if (m.startsWith('cat-')) await setCatLine(line, on);
  else await (await getPttPort(line)).set(on);
}
/** Use the chosen PTT method for everything that transmits (FT8, PSK, voice, tune…), and let go of it on disconnect. */
function usePttMethod(r: Radio) {
  if (pttS().method === 'cat') return;
  const manual = r instanceof ManualRadio;
  r.setPtt = async (on: boolean) => {
    await linePtt(on);
    // A radio without CAT can't say it's transmitting: show it from here.
    if (manual) { (r as ManualRadio).state.tx = on; r.onState?.({ ...(r as ManualRadio).state }); }
  };
  const disconnect = r.disconnect.bind(r);
  r.disconnect = async () => {
    await linePtt(false).catch(() => undefined);
    await closePttPort();
    return disconnect();
  };
}
/** Outside-privileges warnings already answered "transmit anyway" this session (by the message). */
const privAcked = new Set<string>();
/**
 * Before transmitting: inside the band (in your IARU region) and, with a US licence class set, inside your privileges
 * for CW, data or phone? If not, ask once per problem this session; false = don't transmit.
 */
function privOk(kind: TxKind): boolean {
  if (!st.connected || settings.rig === 'manual') return true;
  const maxW = licenceMaxW(settings.licence);
  if (maxW && st.powerW && st.powerW > maxW && !privAcked.has(`pw${maxW}`)) {
    if (!confirm(`The radio is set to ${st.powerW} W, above the ${maxW} W your licence (${licenceName(settings.licence!)}) allows.\n\nTransmit anyway?`)) { flash('Not transmitting: above your licence\'s power', true); return false; }
    privAcked.add(`pw${maxW}`);
  }
  const why = privilegeProblem(settings.licence, st.freqHz, st.mode, kind);
  if (!why || privAcked.has(why)) return true;
  if (!confirm(`${why}\n\nTransmit anyway?`)) { log('err', `Not transmitting: ${why}`); flash('Not transmitting: outside your privileges', true); return false; }
  privAcked.add(why);
  log('info', `Transmitting outside the usual privileges (you said go ahead): ${why}`);
  return true;
}
/**
 * Transmit on/off. Every transmission has a time limit: `maxMs` for timed modes (an FT8 slot can't last more than
 * ~13 s, so a stuck one ends in seconds), never more than 3 minutes. While transmitting, a heartbeat goes to the desktop
 * app's main process, which restarts a hung page (releasing PTT) if the heartbeats stop.
 */
async function setPtt(on: boolean, maxMs = TX_TIMEOUT_MS) {
  if (!radio || !st.connected) return;
  if (on && !privOk(txKindOf(st.mode, curOpMode() === 'digi' || !!bgDigi))) return;
  if (on) lastPttOnAt = Date.now();
  const wasKeyed = keyedByUs;
  keyedByUs = on;
  if (txTimer) { clearTimeout(txTimer); txTimer = null; }
  const limit = Math.min(Math.max(1000, maxMs), TX_TIMEOUT_MS);
  if (on) txTimer = setTimeout(() => { txTimer = null; log('err', `TX time limit (${Math.round(limit / 1000)} s): PTT released`); flash(`Transmitting stopped: longer than ${Math.round(limit / 1000)} s`, true); void unkeyAll(); }, limit);
  window.ditdahdeckNative?.txBeat?.(on);
  await radio.setPtt(on).catch((e) => log('err', e.message));
  // Make sure it really stopped: if the radio still reports transmitting a moment later (and nothing keyed it again), un-key again.
  // Only after DitDahDeck's own transmission: an un-key with nothing keyed (FT8 ending a slot, Stop) must not cut off
  // the radio's tuner (it transmits while it tunes), the microphone's PTT or a foot switch. Not while tuning either.
  if (!on && wasKeyed) {
    for (const ms of [1500, 4000]) {
      // Not in CW: there the radio's own keyer or the operator's paddle transmits without PTT, and TX0 would cut it off.
      setTimeout(() => { if (st.tx && !txTimer && !keyedByUs && radio && !rigAuto.tuning && !st.mode.startsWith('CW')) { log('err', 'The radio is still transmitting after un-keying: sending TX off again'); void radio.setPtt(false).catch(() => undefined); } }, ms);
    }
  }
}
// PTT with FT8/FT4 still running in the background: the first press stops it (so the two don't key over each other).
$('#btnPtt').addEventListener('click', () => { if (bgDigi) { haltBgDigiForTx(); return; } void setPtt(!st.tx); });
// The transmit watchdog restarted the page (it stopped answering while transmitting): say so, and reconnect so PTT is
// sent off (connecting always un-keys). RTS/DTR PTT already dropped when the old page let go of the port.
void window.ditdahdeckNative?.txResetTaken?.().then((r) => {
  if (!r) return;
  const msg = `DitDahDeck stopped answering while transmitting (${Math.round(r.silentMs / 1000)} s), so it was restarted to release the radio. Reconnecting to make sure the radio isn't transmitting.`;
  log('err', msg);
  noteError('tx-watchdog', msg);
  const bar = document.createElement('div');
  bar.className = 'updbar';
  bar.innerHTML = `<span>${esc(msg)} Please send a bug report (Settings → Advanced → Copy diagnostics).</span><button type="button" class="sm">OK</button>`;
  bar.querySelector('button')!.addEventListener('click', () => bar.remove());
  document.body.append(bar);
  if (settings.rig !== 'manual') setTimeout(() => void radioconnectUi.connectRadio(false), 800);
}).catch(() => undefined);
// Android: the same watchdog on the app's native side (RigSerialPlugin.txBeat). A heartbeat every second while
// transmitting carries the radio's receive command; if they stop for 10 s the native side un-keys the radio itself.
if (platform === 'android') {
  const rs = capPlugin('RigSerial') as { txBeat?: (o: object) => Promise<void>; txResetTaken?: () => Promise<{ silentMs?: number }> } | undefined;
  let was = false;
  setInterval(() => {
    if (!rs?.txBeat) return;
    const on = !!txTimer || (st.connected && st.tx);
    if (!on && !was) return; // nothing to say while receiving (one "off" after each transmission)
    was = on;
    const cmd = on ? unkeyBytes(settings.rig, settings.civAddr) : null;
    const m = settings.ptt?.method;
    void rs.txBeat({ on, ...(on ? { unkey: cmd ? b64(cmd) : '', line: m === 'cat-rts' ? 'rts' : m === 'cat-dtr' ? 'dtr' : null } : {}) }).catch(() => undefined);
  }, 1000);
  void rs?.txResetTaken?.().then((r) => {
    if (!r?.silentMs) return;
    const msg = `DitDahDeck stopped answering while transmitting (${Math.round(r.silentMs / 1000)} s), so the radio was un-keyed. Reconnecting to make sure it isn't transmitting.`;
    log('err', msg); noteError('tx-watchdog', msg); flash(msg, true);
    if (settings.rig !== 'manual') setTimeout(() => void radioconnectUi.connectRadio(false), 800);
  }).catch(() => undefined);
}
// ---- The Digital screen's mode menu: modes this radio can't use greyed out, with the reason (radio/abilities.ts) ----
function applyDigiModeLimits() {
  const sel = document.getElementById('f8Mode') as HTMLSelectElement | null;
  if (!sel) return;
  const maxW = radio && st.connected ? radio.caps.maxPowerW : settings.rig === 'manual' ? settings.manualRig?.maxW : undefined;
  const notes = settings.ft8.allModes ? {} : digiModeNotes({ rig: settings.rig, manualModes: settings.manualRig?.modes, platform, maxW });
  for (const o of [...sel.options]) {
    o.dataset.label ??= o.textContent ?? '';
    o.dataset.tip ??= o.title;
    const n = notes[o.value as DigiMenuMode];
    o.disabled = !!n?.off && o.value !== sel.value;
    o.textContent = n?.off ? `${o.dataset.label} (not on this radio)` : o.dataset.label;
    o.title = [n?.off, n?.warn, o.dataset.tip].filter(Boolean).join('. ');
  }
}
// Checked just before the menu opens, so it always matches the radio set up now.
for (const ev of ['pointerdown', 'focus', 'keydown']) document.getElementById('f8Mode')?.addEventListener(ev, applyDigiModeLimits);
setTimeout(applyDigiModeLimits, 0);
// ---- Getting around the Digital screen (src/ui/diginav.ts) ----
const digiNav = initDigiNav({ halt: () => ($('#f8Halt') as HTMLButtonElement | null)?.click() });
// ---- Event and contest wrap-ups (src/ui/wrapup.ts) ----
const wrapupUi = initWrapup({
  qsos: () => allQsos(), events: () => settings.events, enabled: () => settings.wrapups !== false,
  countryOf: (c) => dxccOf(c)?.dxcc ?? null,
  cabrillo: (list, e) => logbookpaneUi.openCabrilloNow(list, { title: `${e.name} ${e.start.getUTCFullYear()}`, contest: e.def?.cabrillo ?? '', ...e.def?.cab }),
  saveAdif: (list, name) => void saveAdif(list, name), flash,
});
// After start-up (the logs are loaded and the first-run window, if any, has had its turn).
setTimeout(() => { if (settings.setupDone && !document.querySelector('dialog[open]')) wrapupUi.check(); }, 15_000);
// ---- Clock check: warn when this device's clock is more than a second off (FT8, FT4, JS8 and WSPR need it right) ----
let clockRes: ClockResult | null = null;
let clockBusy = false;
let clockBarShown = false;
const clockOs = (): Parameters<typeof clockFixHint>[0] => (platform === 'android' ? 'android' : /Mac/.test(navigator.platform) ? 'mac' : /Win/.test(navigator.platform) ? 'windows' : /Linux/.test(navigator.platform) ? 'linux' : 'other');
function showClockBar(r: ClockResult) {
  if (clockBarShown || document.querySelector('.clockbar')) return;
  clockBarShown = true;
  const bar = document.createElement('div');
  bar.className = 'updbar clockbar';
  bar.innerHTML = `<span><b>This device's clock is about ${esc(describeOffset(r))}.</b> FT8, FT4, JS8 and WSPR need it within a second, or other stations won't decode you. ${esc(clockFixHint(clockOs()))} (Or use Time sync on the FT8 screen once decodes come in.)</span><button type="button" class="sm" data-k="again">Check again</button><button type="button" class="sm" data-k="ok">OK</button>`;
  bar.addEventListener('click', (e) => {
    const k = (e.target as HTMLElement).closest<HTMLElement>('[data-k]')?.dataset.k;
    if (!k) return;
    bar.remove();
    if (k === 'again') { clockBarShown = false; void checkClock(true); }
  });
  document.body.append(bar);
}
/** Measure the clock (the apps only: a browser can't read the time from the reply). */
async function checkClock(say = false) {
  if (platform === 'web' || clockBusy || !navigator.onLine) return;
  clockBusy = true;
  try {
    const r = await measureClock(() => httpDate('https://www.ditdahdeck.com/robots.txt'));
    if (!r) { if (say) flash('Couldn\'t check the clock (no internet?)', true); return; }
    clockRes = r;
    log('info', `Clock check: ${clockIsOff(r) ? `about ${describeOffset(r)}` : 'right to within a second'} (between ${(r.lo / 1000).toFixed(2)} and ${(r.hi / 1000).toFixed(2)} s)`);
    if (clockIsOff(r)) showClockBar(r); else if (say) flash('The clock is right (within a second)');
  } finally { clockBusy = false; }
}
/** Before FT8/FT4/JS8/WSPR transmit: check again if the last check is over an hour old, and warn if it was off. */
function clockBeforeTx() {
  if (clockRes && clockIsOff(clockRes)) showClockBar(clockRes);
  if (!clockRes || Date.now() - clockRes.at > 3600_000) void checkClock();
}
setTimeout(() => void checkClock(), 8000);
setInterval(() => void checkClock(), 6 * 3600_000);
// Heartbeat for the desktop app's transmit watchdog (electron/main.cjs): transmitting = PTT asked for, or the radio says so.
if (window.ditdahdeckNative?.txBeat) setInterval(() => window.ditdahdeckNative?.txBeat?.(!!txTimer || (st.connected && st.tx)), 1000);
// ? help for the screen you're on: SSB or CW (the Digital screen has its own).
initMemMenu({ settings, radio: () => radio, st: () => st, flash, log: (m) => log('err', m) });
// The radio's own transmit time-out timer: offered once after connecting (totoffer.ts).
const totDeps = { settings, radio: () => radio, connected: () => !!radio && !!st.connected, model: () => (st.model && st.model !== '—' ? st.model : ''), flash, log: (k: string, m: string) => log(k as 'info', m) };
watchTot(totDeps);
document.getElementById('sTot')?.addEventListener('click', () => void checkTot(totDeps, true));
setTourScreens({
  ssb: () => { if ($('#shell').classList.contains('actmode')) returnFromAct(); if (settings.ft8Mode) setFt8Mode(false, false); void setOpMode('ssb', true); },
  cw: () => { if ($('#shell').classList.contains('actmode')) returnFromAct(); if (settings.ft8Mode) setFt8Mode(false, false); void setOpMode('cw', true); },
  digital: () => { if ($('#shell').classList.contains('actmode')) returnFromAct(); if (!settings.ft8Mode) setFt8Mode(true, false); },
  activate: () => { if (!$('#shell').classList.contains('actmode')) setActMode(true); },
});
$('#btnHelp').addEventListener('click', () => void import('./ui/help').then(({ cwHelp, showHelp, ssbHelp }) => showHelp(curOpMode() === 'cw' ? 'CW screen' : 'SSB screen', curOpMode() === 'cw' ? cwHelp() : ssbHelp())));
$('#power').addEventListener('change', (e) => radio?.setPower(Number((e.target as HTMLInputElement).value)));
$('#power').addEventListener('input', (e) => { $('#powerVal').textContent = `${(e.target as HTMLInputElement).value} W`; });

// ======================================================================
// CW strip
// ======================================================================
const cwLog = $('#cwlog');
// cwstrip: src/ui/cwstrip.ts
type cwstripUiT = ReturnType<typeof initCwStrip>;
const cwstripUi: cwstripUiT = initCwStrip({
  beforeTx: () => haltBgDigiForTx(),
  get qsos() { return qsos; },
  get cwLog() { return cwLog; },
  get flash() { return flash; },
  get getKeyer() { return getKeyer; },
  get isCwStripShown() { return isCwStripShown; },
  get keyer() { return radioconnectUi.keyer; },
  get keyerS() { return keyerS; },
  get lineKeying() { return radioconnectUi.lineKeying; },
  get log() { return log; },
  get logQso() { return logQso; },
  get powerOk() { return powerOk; },
  get qCall() { return qCall; },
  get radio() { return radio; },
  get setOpMode() { return setOpMode; },
  get setPtt() { return setPtt; },
  get settings() { return settings; },
  get sidetone() { return sidetone; },
  get ssbFor() { return ssbFor; },
  get st() { return st; },
});
function cwFor(...a: Parameters<cwstripUiT['cwFor']>): ReturnType<cwstripUiT['cwFor']> { return cwstripUi.cwFor(...a); }
function esmEnter(...a: Parameters<cwstripUiT['esmEnter']>): ReturnType<cwstripUiT['esmEnter']> { return cwstripUi.esmEnter(...a); }
function pickAgain(...a: Parameters<cwstripUiT['pickAgain']>): ReturnType<cwstripUiT['pickAgain']> { return cwstripUi.pickAgain(...a); }
function renderMacros(...a: Parameters<cwstripUiT['renderMacros']>): ReturnType<cwstripUiT['renderMacros']> { return cwstripUi.renderMacros(...a); }
function renderVk(...a: Parameters<cwstripUiT['renderVk']>): ReturnType<cwstripUiT['renderVk']> { return cwstripUi.renderVk(...a); }
function stopRepeat(...a: Parameters<cwstripUiT['stopRepeat']>): ReturnType<cwstripUiT['stopRepeat']> { return cwstripUi.stopRepeat(...a); }
function updateVkStrip(...a: Parameters<cwstripUiT['updateVkStrip']>): ReturnType<cwstripUiT['updateVkStrip']> { return cwstripUi.updateVkStrip(...a); }
pickAgain($('#f8Band') as HTMLSelectElement);
// ---- SSB / CW / Digital (the menu left of the band menu) ----
const curOpMode = (): OpMode => (settings.ft8Mode ? 'digi' : cwstripUi.cwManual ? 'cw' : 'ssb');
/** The three-way switch beside the band menu (wide screens; phones keep the menu): shows the same as the menu. */
function syncOpSwitch(m: string) {
  for (const r of document.querySelectorAll<HTMLInputElement>('#opSwitch input')) r.checked = r.value === m;
}
/** The menu shows where we are (also after a spot click or the Activate screen changed it). */
function syncOpModeUi() {
  const m = curOpMode();
  const sel = $('#opMode') as HTMLSelectElement | null;
  if (sel && !sel.dataset.picking && sel.value !== m) sel.value = m;
  syncOpSwitch(m);
  if (settings.opMode !== m) { settings.opMode = m; save(settings); }
  // PTT only on SSB (it's still there while transmitting, to stop).
  $('#btnPtt').classList.toggle('nomode', m !== 'ssb' && !st.tx);
}
/**
 * Switch between SSB, CW and Digital. This is the one place the band and mode change by themselves:
 * - SSB: the spots filtered to SSB; the radio to USB/LSB, moved to the phone part of the band if it isn't there.
 * - CW: the spots filtered to CW, the CW decoder and keyboard at the bottom; the radio to CW or CW-R in the CW part.
 * - Digital: the Digital screen, the radio to the selected mode's frequency (picking Digital again tunes it again).
 */
/**
 * Leaving the Digital screen while FT8/FT4 is calling CQ, hunting or in a QSO: ask whether to stop it, or keep it
 * running (then the switch changes the screen only: the radio's frequency, mode and power stay as they are).
 */
function askLeaveDigital(doing: string, to: string): Promise<'stop' | 'keep' | 'cancel'> {
  return new Promise((resolve) => {
    const d = document.createElement('dialog');
    d.className = 'pwrdlg';
    d.innerHTML = `<h2 style="margin-top:0">${esc(mappaneUi.digiMode())} is ${esc(doing)}</h2>
      <p>Stop it before switching to ${to}, or keep it running? Kept running, it carries on in the background and the
      radio stays where it is (frequency, data mode and power): only the screen changes.</p>
      <div class="row" style="justify-content:flex-end;gap:8px;flex-wrap:wrap">
        <button value="cancel" class="sm">Stay on Digital</button>
        <button value="keep" class="sm">Keep it running</button>
        <button value="stop" class="sm primary">Stop it and switch</button>
      </div>`;
    document.body.append(d);
    d.addEventListener('click', (e) => {
      const v = (e.target as HTMLElement).closest<HTMLButtonElement>('button')?.value as 'stop' | 'keep' | 'cancel' | undefined;
      if (!v) return;
      d.close(); d.remove(); resolve(v);
    });
    d.addEventListener('cancel', () => { d.remove(); resolve('cancel'); });
    d.showModal();
  });
}
/** FT8/FT4 left running in the background on SSB/CW: a bar that says so, with Halt; it stops by itself if the radio is
 *  tuned away or keyed for something else (that transmission would go out on the wrong frequency or over the voice). */
let bgDigi: { hz: number; timer: ReturnType<typeof setInterval> } | null = null;
function startBgDigi(doing: string) {
  stopBgDigi(false);
  const bar = document.createElement('div');
  bar.id = 'bgDigiBar'; bar.className = 'updbar';
  bar.innerHTML = `<span><b>${esc(mappaneUi.digiMode())}</b> is still ${esc(doing)} in the background on ${(st.freqHz / 1e6).toFixed(3)} MHz.
    Tuning away or keying the radio stops it.</span><button type="button" class="sm" data-back>Back to Digital</button><button type="button" class="sm primary" data-halt>Halt</button>`;
  bar.querySelector('[data-halt]')!.addEventListener('click', () => { ft8.halt(); stopBgDigi(false); flash(`${mappaneUi.digiMode()} stopped`); });
  bar.querySelector('[data-back]')!.addEventListener('click', () => { stopBgDigi(false); void setOpMode('digi', true); });
  document.body.append(bar);
  const hz = st.freqHz;
  bgDigi = { hz, timer: setInterval(() => {
    if (!ft8.busy()) { stopBgDigi(false); return; }
    if (st.connected && Math.abs(st.freqHz - hz) > 500) { ft8.halt(); stopBgDigi(false); flash(`Tuned away: ${mappaneUi.digiMode()} stopped`, true); }
  }, 1000) };
}
function stopBgDigi(halt: boolean) {
  if (halt && bgDigi) ft8.halt();
  if (bgDigi) clearInterval(bgDigi.timer);
  bgDigi = null;
  document.getElementById('bgDigiBar')?.remove();
}
/** Before something else keys the radio (PTT, CW): stop a background FT8/FT4 first. */
function haltBgDigiForTx() { if (bgDigi) { stopBgDigi(true); flash(`${mappaneUi.digiMode()} stopped (the radio is needed here)`); } }

async function setOpMode(m: OpMode, keepRadio = false) {
  const prev = curOpMode();
  if (prev === 'digi' && m !== 'digi' && !keepRadio) {
    const doing = ft8.busy();
    if (doing) {
      const a = await askLeaveDigital(doing, m === 'cw' ? 'CW' : 'SSB');
      if (a === 'cancel') { syncOpModeUi(); ($('#opMode') as HTMLSelectElement).value = 'digi'; syncOpSwitch('digi'); return; }
      if (a === 'stop') ft8.halt();
      else {
        // Keep it running: switch the screen only, leaving the radio's frequency, mode and power alone.
        settings.spots.modes = [m === 'cw' ? 'CW' : 'SSB'];
        setFt8Mode(false, false);
        cwstripUi.cwManual = m === 'cw';
        updateCwStrip();
        syncOpModeUi(); save(settings); renderSfMenu(); renderSpots();
        startBgDigi(doing);
        return;
      }
    }
  }
  if (m === 'digi') stopBgDigi(false);
  if (m !== 'digi') settings.spots.modes = [m === 'cw' ? 'CW' : 'SSB'];
  if (m === 'digi') {
    if (cwstripUi.cwManual) { cwstripUi.cwManual = false; updateCwStrip(); }
    if (!settings.ft8Mode) setFt8Mode(true);
    else modeForScreen(true);
  } else {
    if (prev === 'cw' && m !== 'cw') {
      const b = bandOf(st.freqHz);
      if (b && st.mode.startsWith('CW')) settings.cwFreqs = { ...settings.cwFreqs, [b.name]: st.freqHz };
    }
    if (settings.ft8Mode) setFt8Mode(false, false);
    cwstripUi.cwManual = m === 'cw';
    updateCwStrip();
    await tuneForOpMode(m);
  }
  syncOpModeUi();
  save(settings);
  renderSfMenu();
  renderSpots();
}
/** SSB or CW: the right mode for the band and radio, in the right part of the band. */
async function tuneForOpMode(m: 'ssb' | 'cw') {
  const r = radio;
  if (!r || !st.connected || st.tx) return;
  const band = bandOf(st.freqHz);
  const move = cwstripUi.rigAutoS().moveSegment !== false;
  try {
    if (m === 'cw') {
      const seg = band ? CW_SEGMENTS[band.name] : undefined;
      let hz = st.freqHz;
      if (seg && move && (hz < seg.lo || hz > seg.hi)) { hz = settings.cwFreqs?.[band!.name] ?? seg.start; await r.setFrequency(hz); flash(`CW: ${(hz / 1e6).toFixed(3)} MHz`); }
      await r.setMode(cwFor(hz, r));
    } else {
      let hz = st.freqHz;
      if (band && move && !inPhoneSegment(hz)) {
        const mem = settings.bandMemory[band.name];
        hz = mem && inPhoneSegment(mem.hz) && (mem.mode === 'USB' || mem.mode === 'LSB') ? mem.hz : band.startMode === 'CW' ? CW_SEGMENTS[band.name]?.start ?? band.start : band.start;
        await r.setFrequency(hz);
        flash(`SSB: ${(hz / 1e6).toFixed(3)} MHz`);
      }
      // 30 m has no phone: CW there.
      await r.setMode(band?.startMode === 'CW' ? cwFor(hz, r) : band?.startMode === 'FM' && r.caps.modes.includes('FM') ? 'FM' : ssbFor(hz));
    }
  } catch (e) { log('err', (e as Error).message); }
}
{
  const sel = $('#opMode') as HTMLSelectElement;
  sel.value = curOpMode();
  sel.addEventListener('change', () => { syncOpSwitch(sel.value); void setOpMode(sel.value as OpMode); });
  // The switch: a click (or arrow keys, which click too) picks at once; clicking the one you're on tunes again,
  // like picking the same menu entry.
  const sw = $('#opSwitch');
  syncOpSwitch(curOpMode());
  sw.addEventListener('click', (e) => {
    const r = (e.target as HTMLElement).closest('label')?.querySelector('input') ?? null;
    if (!r || (e.target as HTMLElement).tagName !== 'INPUT') return; // the label's click reaches the input too
    sel.value = r.value;
    void setOpMode(r.value as OpMode);
  });
  // Picking the same entry again (Digital → Digital) tunes again: the radio may have been moved since.
  pickAgain(sel);
  // Keep it just left of the band menu when the rig bar is rearranged (Edit layout orders it with CSS order).
  const rb = $('#rigBand') as HTMLElement;
  const follow = () => { sel.style.order = rb.style.order; sw.style.order = rb.style.order; };
  new MutationObserver(follow).observe(rb, { attributes: true, attributeFilter: ['style'] });
  follow();
}
const isCwStripShown = () => !($('#cwStrip') as HTMLElement).hidden;
function updateCwStrip() {
  const show = cwstripUi.cwManual ?? (st.connected && st.mode.startsWith('CW'));
  ($('#cwStrip') as HTMLElement).hidden = !show;
  // Decoder only when the radio can't be keyed from here.
  const ti = inp('#cwText');
  ti.disabled = !cwstripUi.cwCanSend;
  ti.placeholder = cwstripUi.cwCanSend ? 'Type CW and press Enter' : 'Receive only: this radio can\'t send CW over CAT. To send: Settings → Radio → CW sending (a keying line, or Audio tone, no cable).';
  $('#macros').toggleAttribute('hidden', !cwstripUi.cwCanSend);
  $('#btnCwToggle').classList.toggle('on', show);
  updateVkStrip();
  queueMicrotask(() => void updateCwRx(show)); // after start-up (the waterfall is set up further down)
}

// ---- CW decoder (shown with the CW keyboard; sits under the waterfall when that's open) ----
let cwDec: CwDecoder | null = null;
/** Recording for CW practice (● Rec in the decoder bar). */
let cwRecorder: CwRecorder | null = null;
/** The CW decoder's share of the radio audio (audiohub.ts). */
let cwRxAudio: AudioUse | null = null;
let cwRxStarting = false;
/** Radio tuning (Settings → Radio → Radio tuning). */
const tuningS = () => settings.tuning ?? defaultTuning();
/** The CW keyer (Settings → Radio → CW keyer); first time, taken from what CW practice used. */
function keyerS(): CwKeyerSettings {
  if (!settings.cwKeyer) {
    const d = defaultCwKeyer(), p = settings.cwPractice as (PracticeSettingsLike | undefined);
    settings.cwKeyer = p ? { ...d, type: p.keyer === 'straight' ? 'straight' : 'iambic', mode: p.keyer === 'B' ? 'B' : 'A', input: p.input === 'midi' ? 'midi' : 'keys', tone: p.tone || d.tone, volume: p.volume ?? d.volume } : d;
  }
  return settings.cwKeyer;
}
type PracticeSettingsLike = { keyer?: string; input?: string; tone?: number; volume?: number };
const sidetone = new Sidetone();
const cwPitch = () => st.cwPitchHz ?? tuningS().cwOffset;
inp('#cwRxAfc').checked = settings.cwDecode.afc;
const cwSquelch = () => settings.cwDecode.squelch ?? 14;
inp('#cwRxSq').value = String(cwSquelch()); $('#cwRxSqV').textContent = `${cwSquelch()} dB`;
inp('#cwRxSq').addEventListener('input', () => {
  settings.cwDecode.squelch = Number(inp('#cwRxSq').value); save(settings);
  $('#cwRxSqV').textContent = `${cwSquelch()} dB`;
  if (cwDec) cwDec.squelchDb = cwSquelch();
});
inp('#cwRxAfc').addEventListener('change', () => {
  settings.cwDecode.afc = inp('#cwRxAfc').checked; save(settings);
  if (cwDec) { cwDec.afcHz = settings.cwDecode.afc ? 250 : 0; if (!settings.cwDecode.afc) cwDec.setTone(cwPitch()); }
});
$('#cwRxClear').addEventListener('click', () => { $('#cwRxText').textContent = ''; });
$('#cwRxPause').addEventListener('click', () => {
  settings.cwDecode.on = !settings.cwDecode.on; save(settings);
  updateCwRx(isCwStripShown());
});
function cwRxAppend(t: string) {
  if (cwRecorder && cwDec) cwRecorder.char(t, cwDec.tone, cwDec.wpm);
  const el = $('#cwRxText');
  if (t === ' ' && (el.textContent ?? '').endsWith(' ')) return;
  el.textContent = ((el.textContent ?? '') + t).slice(-2000);
  el.scrollTop = el.scrollHeight;
}
function feedCwDecoder(d: Float32Array, rate: number) {
  if (!cwDec || (cwDec as unknown as { rate: number }).rate !== rate) {
    cwDec = new CwDecoder({ sampleRate: rate, toneHz: cwPitch(), afcHz: settings.cwDecode.afc ? 250 : 0, wpm: st.keySpeedWpm ?? 20, squelchDb: cwSquelch() });
    cwDec.onText = cwRxAppend;
  }
  // Don't decode our own sending (break-in sidetone / receiver recovering).
  if (st.tx) { cwDec.reset(); return; }
  cwRecorder?.feed(d, rate);
  cwDec.process(d);
}
async function stopCwRxAudio() {
  cwRxAudio?.release(); cwRxAudio = null;
}
// ---- QSO recordings (qsoaudio.ts): the radio's receive audio in a ring buffer while on SSB or CW ----
let recRing: AudioRing | null = null;
let recUse: { release(): void } | null = null;
let recStarting = false;
setInterval(async () => {
  const c = settings.qsoAudio ?? defaultQsoAudio();
  const want = c.on && !settings.ft8Mode && st.connected;
  // A new length needs a new buffer (a longer one would only fill the old length).
  if (recUse && recRing && recRing.seconds !== c.seconds + 5) { recUse.release(); recUse = null; recRing = null; }
  if (!want) { if (recUse) { recUse.release(); recUse = null; recRing = null; } return; }
  if (recUse || recStarting) return;
  recStarting = true;
  try {
    const ring = new AudioRing(c.seconds + 5);
    recUse = await useRadioAudio(radioAudioDevice(settings), (d, rate) => ring.push(d, rate));
    recRing = ring;
  } catch { recUse = null; recRing = null; } finally { recStarting = false; }
}, 3000);
/** A QSO was logged: keep the last seconds of audio with it (SSB, CW, AM, FM). */
async function keepQsoAudio(q: Qso) {
  const c = settings.qsoAudio ?? defaultQsoAudio();
  if (!c.on || !recRing || !RECORDED_MODES.has(q.mode) || recRing.heldSeconds < 3) return;
  try { await saveRecording(q.id, wavFile(recRing.take(c.seconds)), c.maxMb); renderLog(); }
  catch (e) { log('err', `Couldn't keep the QSO recording: ${(e as Error).message}`); }
}
// Recordings whose QSO was deleted (kept until now for Undo) go at start-up.
void loadIndex().then((list) => { if (list.length) renderLog(); }).catch(() => undefined);
setTimeout(() => {
  if (!logReady || !histReady) return; // only once the whole log is in: a part of it would look like deletions
  void loadIndex().then(async (list) => {
    const ids = new Set([...qsos, ...history.qsos].map((q) => q.id));
    const orphans = list.filter((e) => !ids.has(e.id)).map((e) => e.id);
    if (orphans.length && qsos.length) await deleteRecordings(orphans);
  }).catch(() => undefined);
}, 90_000);
async function updateCwRx(cwShown: boolean) {
  const show = cwShown && !settings.ft8Mode;
  ($('#cwRx') as HTMLElement).hidden = !show;
  const run = show && settings.cwDecode.on;
  $('#cwRxPause').textContent = settings.cwDecode.on ? 'Pause' : 'Resume';
  if (!run) { await stopCwRxAudio(); $('#cwRxNote').textContent = show ? 'Paused' : ''; return; }
  // The radio audio is shared with the waterfall and FT8 (audiohub.ts).
  if (cwRxAudio || cwRxStarting) return;
  cwRxStarting = true;
  try {
    cwRxAudio = await useRadioAudio(radioAudioDevice(settings), feedCwDecoder);
    $('#cwRxNote').textContent = '';
  } catch (e) {
    $('#cwRxNote').textContent = `No radio audio: ${(e as Error).message}. Pick the radio's audio in Settings → Radio.`;
  } finally { cwRxStarting = false; }
}
setInterval(() => {
  if (($('#cwRx') as HTMLElement).hidden) return;
  if (settings.cwDecode.on && !cwRxAudio && !cwRxStarting) void updateCwRx(isCwStripShown());
  if (!cwDec) return;
  $('#cwRxWpm').textContent = `${cwDec.wpm} wpm`;
  $('#cwRxHz').textContent = `${Math.round(cwDec.tone)} Hz`;
  if (!settings.cwDecode.afc && Math.abs(cwDec.centerHz - cwPitch()) > 1) cwDec.setTone(cwPitch());
  ($('#cwRxQ') as HTMLElement).style.width = `${Math.max(0, Math.min(100, (cwDec.snrDb - 6) * 4))}%`;
  // Green once the signal is above the squelch (being decoded), grey below it.
  ($('#cwRxQ') as HTMLElement).style.background = cwDec.snrDb >= cwDec.squelchDb ? 'var(--good)' : 'var(--dim)';
}, 500);
// mappane: src/ui/mappane.ts
type mappaneUiT = ReturnType<typeof initMapPane>;
const mappaneUi: mappaneUiT = initMapPane({
  privFor: (band) => { const kind = txKindNow(); const r = privilegeRanges(settings.licence, band, kind); return { ...r, label: `${settings.licence ? `${licenceName(settings.licence)} ` : ''}${KIND_LABEL[kind]}` }; },
  get SIG_COLORS() { return SIG_COLORS; },
  get allQsos() { return allQsos; },
  get filteredLog() { return logbookpaneUi.filteredLog; },
  get ft8() { return ft8; },
  get goodColor() { return goodColor; },
  get gridLayer() { return uploadsuiUi.gridLayer; }, set gridLayer(v) { uploadsuiUi.gridLayer = v; },
  get log() { return log; },
  get logSel() { return logbookpaneUi.logSel; },
  get logShown() { return logShown; },
  get myLatLon() { return myLatLon; },
  get pane() { return pane; },
  get placePane() { return placePane; },
  get qsos() { return qsos; },
  get radio() { return radio; },
  get radioBandList() { return radioBandList; },
  get renderLog() { return renderLog; },
  get renderSpots() { return renderSpots; },
  get selectLog() { return selectLog; },
  get selectedSpot() { return selectedSpot; },
  get settings() { return settings; },
  get showMap() { return showMap; },
  get spotOf() { return logbarUi.spotOf; },
  get spotTags() { return spotTags; },
  contestSpotClass: (call: string, hz: number, mode: string) => cwstripUi?.contest?.spotClass(call, hz, mode) ?? '',
  get st() { return st; },
  get tuneToSpot() { return tuneToSpot; },
  get visibleSpots() { return visibleSpots; },
});
function applyPane(...a: Parameters<mappaneUiT['applyPane']>): ReturnType<mappaneUiT['applyPane']> { return mappaneUi.applyPane(...a); }
function drawLogOnMap(...a: Parameters<mappaneUiT['drawLogOnMap']>): ReturnType<mappaneUiT['drawLogOnMap']> { return mappaneUi.drawLogOnMap(...a); }
function drawQsoTarget(...a: Parameters<mappaneUiT['drawQsoTarget']>): ReturnType<mappaneUiT['drawQsoTarget']> { return mappaneUi.drawQsoTarget(...a); }
function drawSavedAreas(...a: Parameters<mappaneUiT['drawSavedAreas']>): ReturnType<mappaneUiT['drawSavedAreas']> { return mappaneUi.drawSavedAreas(...a); }
function ensureMap(...a: Parameters<mappaneUiT['ensureMap']>): ReturnType<mappaneUiT['ensureMap']> { return mappaneUi.ensureMap(...a); }
function focusQsoOnMap(...a: Parameters<mappaneUiT['focusQsoOnMap']>): ReturnType<mappaneUiT['focusQsoOnMap']> { return mappaneUi.focusQsoOnMap(...a); }
function renderActivity(...a: Parameters<mappaneUiT['renderActivity']>): ReturnType<mappaneUiT['renderActivity']> { return mappaneUi.renderActivity(...a); }
function renderBand(...a: Parameters<mappaneUiT['renderBand']>): ReturnType<mappaneUiT['renderBand']> { return mappaneUi.renderBand(...a); }
function renderMap(...a: Parameters<mappaneUiT['renderMap']>): ReturnType<mappaneUiT['renderMap']> { return mappaneUi.renderMap(...a); }
function renderMapExtras(...a: Parameters<mappaneUiT['renderMapExtras']>): ReturnType<mappaneUiT['renderMapExtras']> { return mappaneUi.renderMapExtras(...a); }
function setPane(...a: Parameters<mappaneUiT['setPane']>): ReturnType<mappaneUiT['setPane']> { return mappaneUi.setPane(...a); }
function styleLogMap(...a: Parameters<mappaneUiT['styleLogMap']>): ReturnType<mappaneUiT['styleLogMap']> { return mappaneUi.styleLogMap(...a); }

// ---- Hunted parks + alerts ----
const HUNTED_KEY = 'ditdahdeck.huntedParks.v1';
let importedParks: string[] = (() => { try { return JSON.parse(localStorage.getItem(HUNTED_KEY) ?? '[]'); } catch { return []; } })();
let huntedCache: { n: number; set: Set<string> } | null = null;
function huntedParks(): Set<string> {
  const all = allQsos();
  if (huntedCache && huntedCache.n === all.length + importedParks.length) return huntedCache.set;
  const set = new Set(importedParks);
  for (const q of all) for (const a of theirActs(q)) if (a.sig === 'POTA') set.add(a.ref); // also POTA parks logged with another program (a PARC + POTA spot)
  huntedCache = { n: all.length + importedParks.length, set };
  return set;
}
/** A park is "new" only once we know some of your hunting history (imported list or logged POTA contacts). */
const isNewPark = (ref: string) => { const h = huntedParks(); return h.size > 0 && /^[A-Z0-9]{1,4}-\d{4,5}$/.test(ref) && !h.has(ref.toUpperCase()); };
/** New references for every program (refs/newref.ts), from the log and the hunted-parks list. */
let refCtxCache: { n: number; ctx: NewRefCtx & { workedBM: Map<string, Set<string>> } } | null = null;
onLogSaved(() => { refCtxCache = null; }); // an edited reference counts too, not just a new QSO
function newRefCtx(): NewRefCtx & { workedBM: Map<string, Set<string>> } {
  const all = allQsos();
  const imp = loadHuntedRefs();
  const n = all.length + importedParks.length + Object.values(imp).reduce((t, l) => t + l.length, 0) * 1e6;
  if (refCtxCache?.n === n) return refCtxCache.ctx;
  const worked = workedRefs(all);
  // Other programs' imported hunted lists count as worked too (no band or mode known, so not for band-mode tags).
  for (const [sig, list] of Object.entries(imp)) { const set = worked.get(sig) ?? new Set<string>(); for (const r of list) set.add(r); worked.set(sig, set); }
  refCtxCache = { n, ctx: { worked, workedBM: workedRefsBandMode(all, (hz) => bandOf(hz)?.name ?? null), huntedParks: huntedParks(), haveLog: all.length > 0 } };
  return refCtxCache.ctx;
}
/** A spot's references you've worked, but not on its band and mode (CW, phone, digital): POTA's band-mode awards. */
const newBandModeOf = (sp: Spot) => newOnBandMode(sp.refs, sp.sig, bandOf(sp.freqHz)?.name ?? null, sp.mode, newRefCtx());
const isNewRefAny = (ref: string, sig: string) => isNewRef(ref, sig, newRefCtx());
let workedDxcc: { n: number; set: Set<number> } | null = null;
function isNewDxcc(call: string) {
  const d = dxccOf(call);
  if (!d) return false;
  const all = allQsos();
  if (!workedDxcc || workedDxcc.n !== all.length) {
    const set = new Set<number>();
    for (const q of all) { const x = q.dxcc ?? dxccOf(q.call)?.dxcc; if (x) set.add(x); }
    workedDxcc = { n: all.length, set };
  }
  return all.length > 0 && !workedDxcc.set.has(d.dxcc);
}
const alertedIds = new Set<string>();
function spotTags(sp: Spot): string {
  let t = '';
  if (alertedIds.has(sp.id)) t += ' <b class="tag alert" title="Matches your watch list">★</b>';
  const nr = newRefsOf(sp.refs, sp.sig, newRefCtx());
  for (const sig of [...new Set(nr.map((r) => r.sig))]) t += ` <b class="tag newpark" title="${esc(nr.filter((r) => r.sig === sig).map((r) => r.id).join(', '))}: not in your log${sig === 'POTA' ? ' or hunted-parks list' : ''}">${newRefLabel(sig)}</b>`;
  { const bm = sp.mode ? newBandModeOf(sp) : [];
    const band = bandOf(sp.freqHz)?.name;
    if (bm.length && band) t += ` <b class="tag newbm" title="${esc(bm.map((r) => `${r.sig} ${r.id}`).join(', '))}: worked before, but not on ${band} m ${sp.mode}">${bandModeLabel(band, sp.mode)}</b>`; }
  for (const ev of eventsFor(sp.call, settings.events)) {
    const pr = progress(ev, allQsos());
    const done = !stillNeeds(pr, sp.call);
    const isBonus = (ev.bonus ?? []).includes(sp.call.toUpperCase());
    t += ` <b class="tag event${done ? ' done' : ''}" title="${esc(ev.name)}${isBonus ? ' (bonus station)' : ''}: ${progressLabel(pr)} worked${done ? ' (you have this one)' : ''}">${ev.emoji}${isBonus ? ' bonus' : ''} ${progressLabel(pr)}</b>`;
  }
  return t;
}
const alerter = new Alerter();
const eventAlerted = new Set<string>();
function checkEventAlerts() {
  const evs = settings.events.filter((e) => e.alert && isActive(e) && e.calls.length);
  if (!evs.length) return;
  const all = allQsos();
  const hits: { sp: Spot; ev: EventDef }[] = [];
  for (const sp of spots) {
    if (Date.now() - sp.time > 15 * 60_000 || eventAlerted.has(sp.id)) continue;
    const ev = eventsFor(sp.call, evs)[0];
    if (!ev) continue;
    eventAlerted.add(sp.id);
    if (!stillNeeds(progress(ev, all), sp.call)) continue; // already have this one
    alertedIds.add(sp.id);
    hits.push({ sp, ev });
  }
  if (!hits.length) return;
  const text = hits.slice(0, 3).map(({ sp, ev }) => `${ev.emoji} ${sp.call} ${(sp.freqHz / 1000).toFixed(1)} ${sp.mode} — ${ev.name}`).join('\n');
  flash(hits.length === 1 ? text : `${hits.length} event stations on: ${hits.map((h) => h.sp.call).slice(0, 4).join(', ')}`);
  if (settings.alerts.sound) playSound(settings.alerts.sounds.event, { call: hits[0].sp.call, volume: settings.alerts.volume });
  if (settings.alerts.voice) setTimeout(() => speak(spotSpeech(hits[0].sp, bandOf(hits[0].sp.freqHz)?.name ?? null, settings.alerts.voicePhonetic), settings.alerts.volume), settings.alerts.sound ? 900 : 0);
  if (settings.alerts.notify && (document.visibilityState !== 'visible' || !document.hasFocus()) && !desktopNotify('DitDahDeck: event station spotted', text, hits[0].sp.id)) void notify('DitDahDeck: event station spotted', text);
}
function checkAlerts() {
  checkEventAlerts();
  if (settings.chase?.length) { // worked one? off the to-chase list
    const r = pruneWorked(settings.chase, allQsos());
    if (r.worked.length) { settings.chase = r.left; save(settings); flash(`Worked ${r.worked.map((c) => c.ref).join(', ')}: off your to-chase list`); }
  }
  const a = settings.alerts;
  if (!a.calls.length && !a.refs.length && !a.programs.length && !a.newDxcc && !a.newPark && !settings.chase?.length) return;
  if (a.newDxcc) void loadDxcc();
  const hits = alerter.check(spots.filter((sp) => Date.now() - sp.time < 15 * 60_000), a, { newDxcc: isNewDxcc, newPark: isNewPark, chased: (sp) => chasedOn(settings.chase, sp)?.id ?? null }, (hz) => bandOf(hz)?.name ?? '');
  for (const { sp } of hits) alertedIds.add(sp.id);
  if (!hits.length) return;
  const text = hits.slice(0, 3).map(({ sp, why }) => `${sp.call} ${(sp.freqHz / 1000).toFixed(1)} ${sp.mode} — ${why}`).join('\n');
  flash(`★ ${hits.length === 1 ? text : `${hits.length} alerts: ${hits[0].sp.call}…`}`);
  if (a.sound) { const k = hits.some((h) => reasonKind(h.why) === 'watch') ? 'watch' : 'newOne'; playSound(a.sounds[k], { call: hits[0].sp.call, volume: a.volume }); }
  if (a.voice) setTimeout(() => speak(spotSpeech(hits[0].sp, bandOf(hits[0].sp.freqHz)?.name ?? null, a.voicePhonetic), a.volume), a.sound ? 900 : 0);
  const nTitle = `DitDahDeck: ${hits.length} spot alert${hits.length === 1 ? '' : 's'}`;
  if (a.notify && (document.visibilityState !== 'visible' || !document.hasFocus()) && !desktopNotify(nTitle, text, hits[0].sp.id)) void notify(nTitle, text);
}

// ---- Events editor (Settings → Spots & alerts → Events; src/ui/eventseditor.ts) ----
const { renderEvents, readEvents } = initEventsEditor({ settings: () => settings, save: () => save(settings), allQsos: () => allQsos(), changed: () => renderSpots(), flash, countryOf: (c) => dxccOf(c)?.dxcc ?? null });

// ---- Settings: the form is built flat; buildSettingsNav (at the end of start-up) arranges it into pages ----
/** Where late parts of the Settings form go before it's arranged (they're sorted into pages by their headings). */
const settingsPane = (_page: string) => $('#dlgSettings form') as HTMLElement;
let settingsNav = null as SettingsNav | null;
if (upgradeEvents(settings.events)) save(settings);
{ // 0.47.1 added a whole series (Chasing Cornwallis) as one year-long Event: make it one Event per station and its dates.
  const split = splitSeriesEvents(settings.events);
  if (split) { settings.events = split.map((e) => ('id' in e ? e as EventDef : newEvent(e))); save(settings); }
}

// ---- Heard me: PSK Reporter + RBN ----
/** US states for the call roster, from the offline callsign database (looked up once per call). */
const stateCache = new Map<string, string>();
function rosterState(call: string): string | undefined {
  const c = baseCall(call).toUpperCase();
  if (stateCache.has(c)) return stateCache.get(c) || undefined;
  stateCache.set(c, '');
  void lookupOffline(c).then((r) => { if (r?.state) stateCache.set(c, r.state); }).catch(() => undefined);
  return undefined;
}
// "Heard me" on the map (src/ui/heard.ts): PSK Reporter receivers and RBN skimmers that reported you.
const { rosterHeard, restyle: restyleHeard } = initHeard({
  myCall: () => settings.myCall, isWeb: () => platform === 'web', units: () => settings.units, home: myLatLon,
  map: () => { ensureMap(); return mappaneUi.map; }, getJson: httpGetJson, get: (url) => httpRequest('GET', url),
  style: () => ({ psk: settings.mapOpts.heardPsk, rbn: settings.mapOpts.heardRbn, lines: settings.mapOpts.heardLines }),
});

// ---- PSK Reporter upload of FT8/FT4 decodes ----
const psk = new PskReporter((data) => udpSend('report.pskreporter.info', 4739, data),
  () => ({ call: settings.myCall, grid: settings.myGrid, software: `DitDahDeck ${__APP_VERSION__}`, enabled: settings.psk.upload && canSendUdp() }));
$('#btnFt8').addEventListener('click', () => setFt8Mode(!settings.ft8Mode));
$('#f8Back').addEventListener('click', () => { settings.ft8.spotsWin = !settings.ft8.spotsWin; save(settings); placePane(); renderSpots(); });
$('#f8Act').addEventListener('click', () => setActMode(true));
$('#f8Gear').addEventListener('click', () => $('#btnSettings').click());
/**
 * In FT8 mode the right-hand pane (map / logbook) moves into the FT8 screen, beside the waterfall and decodes,
 * and goes back next to the spots list when you leave FT8.
 */
let spotsHome: { filtersNext: Node | null } | null = null;
/** Digital screen: the filter bar and spot list move into the side pane as a Spots window, and back after. */
function placeSpotsWin(on: boolean) {
  const win = $('#spotsWin'), filters = document.querySelector<HTMLElement>('.filters')!, list = document.querySelector<HTMLElement>('.spots-pane')!;
  const body = document.querySelector<HTMLElement>('main.body')!;
  if (!spotsHome) spotsHome = { filtersNext: filters.nextSibling };
  if (on && filters.parentElement !== win) win.append(filters, list);
  if (!on && filters.parentElement === win) { body.parentNode!.insertBefore(filters, body); body.prepend(list); }
  win.hidden = !on;
  document.querySelector('.map-pane')!.classList.toggle('spotswin', on);
  $('#f8Back').classList.toggle('on', on);
}
function placePane() {
  const aside = document.querySelector<HTMLElement>('.map-pane')!;
  const ft8View = $('#ft8View');
  const sw = settings.ft8Mode && !!settings.ft8.spotsWin;
  placeSpotsWin(sw);
  const inFt8 = settings.ft8Mode && (pane() !== 'none' || sw);
  if (inFt8 && aside.parentElement !== ft8View) ft8View.append(aside);
  if (!inFt8 && aside.parentElement === ft8View) document.querySelector('main.body')!.append(aside);
  ft8View.classList.toggle('withpane', inFt8);
  $('#f8Map').classList.toggle('on', !sw && pane() === 'map');
  $('#f8Log').classList.toggle('on', !sw && logShown());
  if (pane() === 'map') setTimeout(() => { ensureMap(); mappaneUi.map?.invalidateSize(); }, 60);
}
// Map and Logbook take the side pane back from the Spots window (and show, if they were hidden).
const offSpotsWin = () => { if (!settings.ft8.spotsWin) return false; settings.ft8.spotsWin = false; save(settings); return true; };
$('#f8Map').addEventListener('click', () => { if (offSpotsWin() && pane() === 'map') placePane(); else setPane('map'); });
$('#f8Log').addEventListener('click', () => { if (offSpotsWin() && logShown()) placePane(); else setPane('log'); });
/**
 * The keyboard modes (PSK, RTTY, Olivia, Feld Hell) are logged by hand, so the log bar stays at the bottom of the
 * Digital screen for them. FT8/FT4 log by themselves and WSPR makes no QSOs.
 */
function syncKbdLog() {
  const o = settings.ft8.other ?? '';
  $('#shell').classList.toggle('kbdlog', settings.ft8Mode && (o.startsWith('PSK') || o === 'RTTY' || o === 'OLIVIA' || o === 'CONTESTI' || o === 'HELL' || o === 'FLDIGI'));
}
/** While going back to the Digital screen's frequency, don't record the old one as its last frequency. */
let digiRestoringUntil = 0;
let lastFreqSave: ReturnType<typeof setTimeout> | undefined;
/** SSB sideband by band: LSB below 10 MHz except 60 m, USB above. */
const ssbFor = (hz: number): Mode => (hz < 10_000_000 && !(hz >= 5_000_000 && hz < 5_500_000) ? 'LSB' : 'USB');
/**
 * The radio's mode follows the screen: the Digital screen puts it in its data mode (U-D on the G90, DATA-U on the
 * FT-710; an L-D/DATA-L already set is kept), and leaving it puts a data mode back to USB/LSB for phone.
 */
function modeForScreen(digital: boolean) {
  if (!radio || !st.connected || st.tx) return;
  const r = radio;
  if (digital) {
    // To the selected mode's frequency (FT8 on 20 m → 14.074) on the band the radio is on now, so SSB on 20 m →
    // Digital stays on 20 m (it used to go back to the band the Digital screen was last used on). Off the amateur
    // bands, or on one without that mode, the Digital screen's last band. Through the Digital band menu, which also
    // sets the data mode and, for keyboard modes, the receive offset.
    const sel = $('#f8Band') as HTMLSelectElement;
    const offered = (b?: string) => !!b && [...sel.options].some((o) => o.value === b);
    const now = bandOf(st.freqHz)?.name, last = bandOf(settings.ft8.lastFreqHz ?? 0)?.name;
    const bandName = offered(now) ? now : last;
    if (bandName && offered(bandName)) {
      digiRestoringUntil = Date.now() + 3000;
      sel.value = bandName;
      sel.dispatchEvent(new Event('change'));
      flash(`${mappaneUi.digiMode()} on ${bandName} m`);
      return;
    }
    const want = rigInfo(settings.rig).dataMode;
    const m: Mode = r.caps.modes.includes(want) ? want : 'USB';
    // Always sent (not only when the mode looks different): some radios can't report their data mode.
    if (st.mode !== 'DATA-L' || !r.caps.modes.includes('DATA-L')) void r.setMode(m).catch((e: Error) => log('err', e.message));
  } else if (['DATA-U', 'DATA-L', 'USB', 'LSB'].includes(st.mode)) {
    // Out of the digital frequencies: to where the main screen was last on this band (if that's phone), or the
    // band's usual phone frequency; 30 m has no phone, so CW there. Then USB/LSB for the band, sent even if it
    // already reads USB/LSB, to be sure the data mode is off.
    void (async () => {
      let hz = st.freqHz;
      const band = bandOf(hz);
      if (band && cwstripUi.rigAutoS().moveSegment !== false && !inPhoneSegment(hz)) {
        const mem = settings.bandMemory[band.name];
        hz = mem && inPhoneSegment(mem.hz) && (mem.mode === 'USB' || mem.mode === 'LSB') ? mem.hz : band.startMode === 'CW' ? CW_SEGMENTS[band.name]?.start ?? band.start : band.start;
        await r.setFrequency(hz);
        flash(`Out of the digital frequencies: ${(hz / 1e6).toFixed(3)} MHz`);
      }
      await r.setMode(band?.startMode === 'CW' ? cwFor(hz, r) : band?.startMode === 'FM' && r.caps.modes.includes('FM') ? 'FM' : ssbFor(hz));
    })().catch((e: Error) => log('err', e.message));
  }
}
/**
 * On the Digital screen, its own band and mode menus (FT8/RTTY…, and bands at their digital frequencies) take the
 * place of the rig bar's band and mode menus, so there's one place to change them and it sets the radio properly.
 */
let digiSelHome: { parent: Node; next: Node | null } | null = null;
function placeDigiSelectors(on: boolean) {
  const mode = $('#f8Mode'), band = $('#f8Band'), rigMode = $('#rigMode');
  if (!mode || !band || !rigMode) return;
  if (!digiSelHome) digiSelHome = { parent: mode.parentNode!, next: band.nextSibling };
  ($('#rigBand') as HTMLElement).hidden = on;
  rigMode.hidden = on;
  if (on && mode.parentNode !== rigMode.parentNode) {
    rigMode.after(mode, band);
  } else if (!on && mode.parentNode === rigMode.parentNode) {
    digiSelHome.parent.insertBefore(mode, digiSelHome.next);
    digiSelHome.parent.insertBefore(band, digiSelHome.next);
  }
  mode.classList.toggle('inbar', on); band.classList.toggle('inbar', on);
  // The rig bar is ordered with CSS order (Edit layout): take the place of its mode menu.
  mode.style.order = band.style.order = on ? rigMode.style.order : '';
  syncDigiBand();
}
/** The Digital screen's header gets the Band conditions pill and the Calendar button while it's open (the
 *  tools row they live in is hidden there). The real buttons move, so their dots and the popup's place stay right. */
let digiToolsHome: { el: HTMLElement; parent: Node; next: Node | null }[] | null = null;
function placeDigiTools(on: boolean) {
  const prop = $('#propPill') as HTMLElement | null, cal = $('#btnCal') as HTMLElement | null, help = $('#f8Help'), gear = $('#f8Gear');
  if (!prop || !cal || !help || !gear) return;
  if (on && !digiToolsHome) {
    digiToolsHome = [prop, cal].map((el) => ({ el, parent: el.parentNode!, next: el.nextSibling }));
    help.after(prop);
    gear.before(cal);
    for (const el of [prop, cal]) { el.dataset.lorder = el.style.order; el.style.order = ''; }
  } else if (!on && digiToolsHome) {
    for (const h of [...digiToolsHome].reverse()) { h.parent.insertBefore(h.el, h.next); h.el.style.order = h.el.dataset.lorder ?? ''; delete h.el.dataset.lorder; }
    digiToolsHome = null;
  }
}
/** The Digital band menu shows the band the radio is on (it's the only band menu on that screen). */
function syncDigiBand() {
  const sel = $('#f8Band') as HTMLSelectElement | null;
  if (!sel || sel.dataset.picking) return;
  const b = st.connected ? bandOf(st.freqHz)?.name ?? '' : '';
  const v = [...sel.options].some((o) => o.value === b) ? b : '';
  if (sel.value !== v) sel.value = v;
}
function setFt8Mode(on: boolean, setMode = true) {
  if (on && $('#shell').classList.contains('actmode')) setActMode(false);
  if (on !== settings.ft8Mode && setMode) modeForScreen(on);
  settings.ft8Mode = on;
  save(settings);
  placePane();
  $('#shell').classList.toggle('ft8mode', on);
  $('#btnFt8').classList.toggle('on', on);
  if (on) { cwstripUi.cwManual = false; applyDigiSpotFilter(); }
  syncOpModeUi();
  void updateCwRx(isCwStripShown());
  ($('#ft8View') as HTMLElement).hidden = !on;
  placeDigiSelectors(on);
  placeDigiTools(on);
  ft8.setVisible(on);
  rigAuto.check();
  syncKbdLog();
  if (!on) setTimeout(() => mappaneUi.map?.invalidateSize(), 50);
  renderSpots(); // the map shows only the digital mode's spots in Digital mode
}
/** Digital screen: the spot filter is its mode alone (FT8, FT4, PSK, RTTY…), changed with the mode menu. */
function applyDigiSpotFilter() {
  settings.spots.modes = [mappaneUi.digiModeKey(mappaneUi.digiMode())];
  save(settings);
  renderSfMenu();
}
$('#f8Mode').addEventListener('change', () => setTimeout(() => { if (settings.ft8Mode) applyDigiSpotFilter(); renderSpots(); rigAuto.check(); }, 0));
// spotstable: src/ui/spotstable.ts
type spotstableUiT = ReturnType<typeof initSpotsTable>;
const spotstableUi: spotstableUiT = initSpotsTable({
  onSpotTuned: (sp) => rotatorUi?.spotClicked(sp.call, sp.lat !== undefined && sp.lon !== undefined ? [sp.lat, sp.lon] : cachedCallInfo(sp.call)?.grid ?? null),
  get SIGS() { return SIGS; },
  get SIG_COLORS() { return SIG_COLORS; },
  get allQsos() { return allQsos; },
  get checkAlerts() { return checkAlerts; },
  get cwFor() { return cwFor; },
  get cwManual() { return cwstripUi.cwManual; }, set cwManual(v) { cwstripUi.cwManual = v; },
  get digiMode() { return mappaneUi.digiMode; },
  get digiRestoringUntil() { return digiRestoringUntil; }, set digiRestoringUntil(v) { digiRestoringUntil = v; },
  get feed() { return feed; },
  get flash() { return flash; },
  get ft8() { return ft8; },
  get hiddenCalls() { return hiddenCalls; },
  get huntedParks() { return huntedParks; },
  get newBandModeOf() { return newBandModeOf; },
  get isNewRef() { return isNewRefAny; },
  get isCwStripShown() { return isCwStripShown; },
  get lastSpotFetch() { return lastSpotFetch; }, set lastSpotFetch(v) { lastSpotFetch = v; },
  get log() { return log; },
  get map() { return mappaneUi.map; },
  get myLatLon() { return myLatLon; },
  get openLogWindow() { return openLogWindow; },
  get qCall() { return qCall; },
  get qFreq() { return qFreq; },
  get qFreqTouched() { return qFreqTouched; }, set qFreqTouched(v) { qFreqTouched = v; },
  get qMode() { return qMode; },
  get qRef() { return qRef; },
  get qSig() { return qSig; },
  get qsos() { return qsos; },
  get radio() { return radio; },
  get renderActivity() { return renderActivity; },
  get renderBand() { return renderBand; },
  get renderMap() { return renderMap; },
  get scheduleLookup() { return scheduleLookup; },
  get selectedSpot() { return selectedSpot; }, set selectedSpot(v) { selectedSpot = v; },
  get setFt8Mode() { return setFt8Mode; },
  get setRstDefaults() { return setRstDefaults; },
  get settings() { return settings; },
  get spotTags() { return spotTags; },
  contestSpotClass: (call: string, hz: number, mode: string) => cwstripUi?.contest?.spotClass(call, hz, mode) ?? '',
  get spots() { return spots; }, set spots(v) { spots = v; },
  get st() { return st; },
  get strip() { return strip; },
  get syncOpModeUi() { return syncOpModeUi; },
  get updateCwRx() { return updateCwRx; },
  get updateCwStrip() { return updateCwStrip; },
  get updateP2pChip() { return updateP2pChip; },
  get updateQInfo() { return updateQInfo; },
});
function labelRigBand(...a: Parameters<spotstableUiT['labelRigBand']>): ReturnType<spotstableUiT['labelRigBand']> { return spotstableUi.labelRigBand(...a); }
function onRadioBand(...a: Parameters<spotstableUiT['onRadioBand']>): ReturnType<spotstableUiT['onRadioBand']> { return spotstableUi.onRadioBand(...a); }
async function powerOk(...a: Parameters<spotstableUiT['powerOk']>): ReturnType<spotstableUiT['powerOk']> {
  if (!privOk(a[0] === 'CW' ? 'cw' : 'data')) return false;
  if (a[0] !== 'CW') clockBeforeTx();
  return spotstableUi.powerOk(...a);
}
function radioBandList(...a: Parameters<spotstableUiT['radioBandList']>): ReturnType<spotstableUiT['radioBandList']> { return spotstableUi.radioBandList(...a); }
function refreshSpots(...a: Parameters<spotstableUiT['refreshSpots']>): ReturnType<spotstableUiT['refreshSpots']> { return spotstableUi.refreshSpots(...a); }
function renderSfMenu(...a: Parameters<spotstableUiT['renderSfMenu']>): ReturnType<spotstableUiT['renderSfMenu']> { return spotstableUi.renderSfMenu(...a); }
function renderSpots(...a: Parameters<spotstableUiT['renderSpots']>): ReturnType<spotstableUiT['renderSpots']> { return spotstableUi.renderSpots(...a); }
function spotFilterOpts(...a: Parameters<spotstableUiT['spotFilterOpts']>): ReturnType<spotstableUiT['spotFilterOpts']> { return spotstableUi.spotFilterOpts(...a); }
function tuneToSpot(...a: Parameters<spotstableUiT['tuneToSpot']>): ReturnType<spotstableUiT['tuneToSpot']> { return spotstableUi.tuneToSpot(...a); }
function visibleSpots(...a: Parameters<spotstableUiT['visibleSpots']>): ReturnType<spotstableUiT['visibleSpots']> { return spotstableUi.visibleSpots(...a); }

// ======================================================================
// Log bar
// ======================================================================
const qCall = inp('#qCall'), qSent = inp('#qSent'), qRcvd = inp('#qRcvd'), qRef = inp('#qRef'), qFreq = inp('#qFreq');
const qTime = inp('#qTime'), qNotes = inp('#qNotes');
const qSig = $('#qSig') as HTMLSelectElement, qMode = $('#qMode') as HTMLSelectElement;
let qFreqTouched = false, qModeTouched = false, qTimeTouched = false;
qFreq.addEventListener('input', () => { qFreqTouched = true; });
// logbar: src/ui/logbar.ts
type logbarUiT = ReturnType<typeof initLogBar>;
const logbarUi: logbarUiT = initLogBar({
  onLogged: (q) => void keepQsoAudio(q),
  get actGoal() { return actGoal; },
  get activationQsos() { return activationQsos; },
  get autoUpload() { return autoUpload; },
  get cwstripUi() { return cwstripUi; },
  get esmEnter() { return esmEnter; },
  get flash() { return flash; },
  get log() { return log; },
  get myLatLon() { return myLatLon; },
  get offerUndo() { return offerUndo; },
  get phone() { return phone; },
  get qCall() { return qCall; },
  get qFreq() { return qFreq; },
  get qFreqTouched() { return qFreqTouched; }, set qFreqTouched(v) { qFreqTouched = v; },
  get qMode() { return qMode; },
  get qModeTouched() { return qModeTouched; }, set qModeTouched(v) { qModeTouched = v; },
  get qNotes() { return qNotes; },
  get qRcvd() { return qRcvd; },
  get qRef() { return qRef; },
  get qSent() { return qSent; },
  get qSig() { return qSig; },
  get qTime() { return qTime; },
  get qTimeTouched() { return qTimeTouched; }, set qTimeTouched(v) { qTimeTouched = v; },
  get qsos() { return qsos; },
  get remember() { return remember; },
  get renderLog() { return renderLog; },
  get renderSpots() { return renderSpots; },
  get selectedSpot() { return selectedSpot; }, set selectedSpot(v) { selectedSpot = v; },
  get settings() { return settings; },
  get spots() { return spots; },
  get st() { return st; },
  get stopRepeat() { return stopRepeat; },
  get strip() { return strip; },
  get udp() { return udp; },
  get n1mm() { return n1mm; },
  get workedWith() { return workedWith; },
});
function commitQso(...a: Parameters<logbarUiT['commitQso']>): ReturnType<logbarUiT['commitQso']> { return logbarUi.commitQso(...a); }
function logFt8(...a: Parameters<logbarUiT['logFt8']>): ReturnType<logbarUiT['logFt8']> { return logbarUi.logFt8(...a); }
function logQso(...a: Parameters<logbarUiT['logQso']>): ReturnType<logbarUiT['logQso']> { return logbarUi.logQso(...a); }
function renderLogHint(...a: Parameters<logbarUiT['renderLogHint']>): ReturnType<logbarUiT['renderLogHint']> { return logbarUi.renderLogHint(...a); }
function scheduleLookup(...a: Parameters<logbarUiT['scheduleLookup']>): ReturnType<logbarUiT['scheduleLookup']> { return logbarUi.scheduleLookup(...a); }
function setRstDefaults(...a: Parameters<logbarUiT['setRstDefaults']>): ReturnType<logbarUiT['setRstDefaults']> { return logbarUi.setRstDefaults(...a); }
function syncLogBar(...a: Parameters<logbarUiT['syncLogBar']>): ReturnType<logbarUiT['syncLogBar']> { return logbarUi.syncLogBar(...a); }
function updateQInfo(...a: Parameters<logbarUiT['updateQInfo']>): ReturnType<logbarUiT['updateQInfo']> { return logbarUi.updateQInfo(...a); }
// logbookpane: src/ui/logbookpane.ts
type logbookpaneUiT = ReturnType<typeof initLogbookPane>;
initThunder({ settings, log: (d, t) => log(d, t), live: !DEV_DEMO || new URLSearchParams(location.search).has('thunder') });
rotatorUi = initRotator({
  settings, flash, log: (dir, m) => log(dir, m),
  target: () => {
    const call = (document.getElementById('qCall') as HTMLInputElement | null)?.value.trim().toUpperCase();
    if (!call) return null;
    const sp = spots.find((x) => x.call === call && x.lat !== undefined && x.lon !== undefined);
    const info = cachedCallInfo(call);
    return { call, ll: sp ? [sp.lat!, sp.lon!] : info?.lat !== undefined && info?.lon !== undefined ? [info.lat, info.lon] : null, grid: info?.grid };
  },
});
const logbookpaneUi: logbookpaneUiT = initLogbookPane({
  openWrapup: (e) => wrapupUi.open(e),
  get SIG_COLORS() { return SIG_COLORS; },
  get actView() { return actView; },
  get allQsos() { return allQsos; },
  get dlg() { return settingsdialogUi.dlg; },
  get drawLogOnMap() { return drawLogOnMap; },
  get ensureMap() { return ensureMap; },
  get flash() { return flash; },
  get focusQsoOnMap() { return focusQsoOnMap; },
  get goalsRefreshT() { return goalsRefreshT; }, set goalsRefreshT(v) { goalsRefreshT = v; },
  get goalsUi() { return goalsUi; },
  get histReady() { return histReady; }, set histReady(v) { histReady = v; },
  get history() { return history; }, set history(v) { history = v; },
  get logShown() { return logShown; },
  get mappaneUi() { return mappaneUi; },
  get offerUndo() { return offerUndo; },
  setActivations: (acts) => { settings.activations = acts.map((a) => ({ sig: a.sig, ref: a.ref })); save(settings); renderActRows(settings.activations); actView.render(); renderSpots(); renderActStrip(); updateQInfo(); },
  get openActFiles() { return openActFiles; },
  get openEditWindow() { return openEditWindow; },
  get openSettings() { return openSettings; },
  get pane() { return pane; },
  get qsos() { return qsos; }, set qsos(v) { qsos = v; },
  get remember() { return remember; },
  get renderEvents() { return renderEvents; },
  get renderLogHint() { return renderLogHint; },
  get renderSpots() { return renderSpots; },
  get setPane() { return setPane; },
  get settings() { return settings; },
  get spots() { return spots; },
  get styleLogMap() { return styleLogMap; },
  get udp() { return udp; },
  get updateQInfo() { return updateQInfo; },
  get uploadSelected() { return uploadSelected; },
  get wbIndex() { return wbIndex; }, set wbIndex(v) { wbIndex = v; },
});
function downloadText(...a: Parameters<logbookpaneUiT['downloadText']>): ReturnType<logbookpaneUiT['downloadText']> { return logbookpaneUi.downloadText(...a); }
function logRowAction(...a: Parameters<logbookpaneUiT['logRowAction']>): ReturnType<logbookpaneUiT['logRowAction']> { return logbookpaneUi.logRowAction(...a); }
function miniLogTable(...a: Parameters<logbookpaneUiT['miniLogTable']>): ReturnType<logbookpaneUiT['miniLogTable']> { return logbookpaneUi.miniLogTable(...a); }
function openCallCard(...a: Parameters<logbookpaneUiT['openCallCard']>): ReturnType<logbookpaneUiT['openCallCard']> { return logbookpaneUi.openCallCard(...a); }
function renderLog(...a: Parameters<logbookpaneUiT['renderLog']>): ReturnType<logbookpaneUiT['renderLog']> { return logbookpaneUi.renderLog(...a); }
function saveAdif(...a: Parameters<logbookpaneUiT['saveAdif']>): ReturnType<logbookpaneUiT['saveAdif']> { return logbookpaneUi.saveAdif(...a); }
function selectLog(...a: Parameters<logbookpaneUiT['selectLog']>): ReturnType<logbookpaneUiT['selectLog']> { return logbookpaneUi.selectLog(...a); }

// ======================================================================
// Rig state → UI
// ======================================================================
let lastRenderedBand = '';
let lowWarned = false;
/** Supply voltage in the top bar (radios that report it), red below the warning level, with a one-time warning. */
function renderBattery(s: RadioState) {
  const el = $('#batt');
  const v = s.connected ? s.supplyV : null;
  el.hidden = v == null || v <= 0;
  if (el.hidden) return;
  const warnAt = settings.display.lowVolts ?? 0;
  const low = warnAt > 0 && v! < warnAt && !s.tx; // voltage sags while transmitting: judge it on receive
  el.textContent = `${v!.toFixed(1)} V`;
  el.classList.toggle('low', low);
  if (low && !lowWarned) { lowWarned = true; flash(`Low battery: ${v!.toFixed(1)} V (warning below ${warnAt} V)`, true); }
  if (!low && warnAt > 0 && v! >= warnAt + 0.3) lowWarned = false;
}
let lastTunedMode = '';
/** On a mode change, set the receive filter width for SSB or data (Settings → Radio tuning), on radios that take it. */
function applyFilterWidth(s: RadioState) {
  if (!s.connected) { lastTunedMode = ''; return; }
  if (s.mode === lastTunedMode) return;
  const first = !lastTunedMode;
  lastTunedMode = s.mode;
  if (first || !radio?.setFilterHz) return; // not on connect: only when the mode changes
  const t = tuningS();
  const w = s.mode === 'USB' || s.mode === 'LSB' ? t.ssbWidth : s.mode.startsWith('DATA') ? t.digiWidth : 0;
  // A moment later: the radio sets its own width for the new mode first.
  if (w > 0) setTimeout(() => { if (st.mode === s.mode) void radio?.setFilterHz?.(w).catch((e: Error) => log('err', `Filter width: ${e.message}`)); }, 400);
}
function render(s: RadioState) {
  // A CW-by-tone message briefly puts the radio in the data mode: nothing should follow that (cwtone.ts).
  const toneTx = toneTxBusy();
  if (!toneTx) applyFilterWidth(s);
  // The Activate page's frequency, mode and power follow the radio (unless typed over).
  if (typeof actView !== 'undefined' && document.getElementById('shell')?.classList.contains('actmode')) queueMicrotask(() => actView.refreshBase());
  // The radio's keyer speed (its knob) is the keyer speed while connected.
  if (s.connected && s.keySpeedWpm && settings.cwKeyer && settings.cwKeyer.wpm !== s.keySpeedWpm) settings.cwKeyer.wpm = s.keySpeedWpm;
  renderBattery(s);
  // Remember where the Digital screen is used (band menu, tuning, clicking a spot), to come back to it next time.
  if (settings.ft8Mode && s.connected && s.freqHz && !s.tx && Date.now() > digiRestoringUntil && s.freqHz !== settings.ft8.lastFreqHz && bandOf(s.freqHz)) {
    settings.ft8.lastFreqHz = s.freqHz;
    clearTimeout(lastFreqSave); lastFreqSave = setTimeout(() => save(settings), 2000);
  }
  if (!toneTx) rigAuto.check();
  ($('#splitBadge') as HTMLElement).hidden = !(s.connected && s.split);
  st = s;
  // The "Rig's band" spot filter follows the radio: re-filter as soon as the band changes.
  const nowBand = `${s.connected}:${bandOf(s.freqHz)?.name ?? ''}`;
  if (nowBand !== lastRenderedBand) {
    lastRenderedBand = nowBand;
    labelRigBand();
    propPill?.render();
    if (($('#fBand') as HTMLSelectElement).value === '@rig') queueMicrotask(() => renderSpots());
  }
  if (s.connected !== satConnSeen) { satConnSeen = s.connected; queueMicrotask(syncSatsButton); }
  $('#dot').classList.toggle('ok', s.connected);
  $('#dot').title = s.connected ? s.model : 'Not connected';
  { const b = $('#btnConnect'), label = s.connected ? 'Disconnect' : 'Connect';
    if (b.dataset.label !== label) { b.dataset.label = label; b.innerHTML = `${icon('power')}<span>${label}</span>`; b.setAttribute('aria-label', label); } }
  $('#btnConnect').classList.toggle('primary', !s.connected);
  ($('#btnDemo') as HTMLButtonElement).hidden = s.connected || !DEV_DEMO;
  renderFreq(s.freqHz);
  $('#vfoTag').textContent = s.vfo;
  const band = bandOf(s.freqHz);
  const rb = $('#rigBand') as HTMLSelectElement;
  if (document.activeElement !== rb && !rb.dataset.picking) rb.value = band?.name ?? '';
  rb.classList.toggle('oob', s.connected && !band);
  if (settings.ft8Mode) syncDigiBand();
  const rm = $('#rigMode') as HTMLSelectElement;
  if (document.activeElement !== rm && RIG_MODES.includes(s.mode)) rm.value = s.mode;
  $('#btnPtt').classList.toggle('tx', s.tx);
  $('#btnPtt').classList.toggle('nomode', curOpMode() !== 'ssb' && !s.tx);
  $('#btnPtt').textContent = s.tx ? 'TX' : 'PTT';
  const pct = (v: number | null) => `${Math.round((v ?? 0) * 100)}%`;
  $('#mS').style.width = s.tx ? '0%' : pct(s.sMeter);
  $('#vS').textContent = s.tx ? '' : s.sLabel;
  $('#mPO').style.width = s.tx ? pct(s.poMeter) : '0%';
  $('#vPO').textContent = s.tx && s.poMeter !== null ? poText(s.poMeter) : '';
  $('#vPO').title = s.tx && s.poRaw != null ? `Power out from the radio's meter (reading ${s.poRaw} of 255)` : 'Power out, from the radio\'s meter';
  $('#mSWR').style.width = s.tx ? pct(s.swrMeter) : '0%';
  $('#vSWR').textContent = s.tx ? s.swrLabel : '';
  const pw = inp('#power');
  if (s.powerW !== null && document.activeElement !== pw) { pw.value = String(s.powerW); $('#powerVal').textContent = `${s.powerW} W`; }
  $('#wpm').textContent = `${s.keySpeedWpm ?? keyerS().wpm} wpm`;
  updateCwStrip();
  syncLogBar();
  if (s.connected) {
    const um = settings.ft8Mode ? mappaneUi.digiMode() : adifMode(s.mode).mode;
    udp.status({ dialHz: s.freqHz, mode: um, dxCall: qCall.value.trim().toUpperCase(), report: '', txMode: um, decoding: settings.ft8Mode && ft8.running,
      txEnabled: s.tx, transmitting: s.tx, deCall: settings.myCall, deGrid: settings.myGrid, dxGrid: '' });
  }
  n1mm.radio({ freqHz: s.freqHz, mode: settings.ft8Mode ? mappaneUi.digiMode() : s.mode, tx: !!s.tx, call: settings.myCall, station: 'DitDahDeck', radioName: s.model && s.model !== '—' ? s.model : 'Radio',
    connected: !!s.connected, running: !!settings.cwContest?.on && !settings.cwContest.sp });
}
// Re-mark the tuned spot when the frequency moves (cheap: only class toggles).
let lastMarkedHz = 0;
setInterval(() => {
  if (Math.abs(st.freqHz - lastMarkedHz) < 50) return;
  lastMarkedHz = st.freqHz;
  document.querySelectorAll<HTMLElement>('[data-spot]').forEach((el) => {
    const sp = spotstableUi.spotById(el.dataset.spot);
    el.classList.toggle('tuned', !!sp && st.connected && Math.abs(st.freqHz - sp.freqHz) < 600);
  });
}, 400);
// radioconnect: src/ui/radioconnect.ts
type radioconnectUiT = ReturnType<typeof initRadioConnect>;
const radioconnectUi: radioconnectUiT = initRadioConnect({
  checkControls: () => startControlCheck(),
  setPtt: (on, maxMs) => setPtt(on, maxMs),
  get SILABS() { return SILABS; },
  get catLines() { return catLines; },
  get catTransport() { return catTransport; }, set catTransport(v) { catTransport = v; },
  get cwstripUi() { return cwstripUi; },
  get digiRestoringUntil() { return digiRestoringUntil; }, set digiRestoringUntil(v) { digiRestoringUntil = v; },
  get flash() { return flash; },
  get ft8() { return ft8; },
  get isCwStripShown() { return isCwStripShown; },
  get lastPttOnAt() { return lastPttOnAt; },
  get log() { return log; },
  get modeForScreen() { return modeForScreen; },
  get powerOk() { return powerOk; },
  get radio() { return radio; }, set radio(v) { radio = v; },
  get render() { return render; },
  get setCatLine() { return setCatLine; },
  get settings() { return settings; },
  get st() { return st; },
  get stopCwRxAudio() { return stopCwRxAudio; },
  get stopRepeat() { return stopRepeat; },
  get txTimer() { return txTimer; }, set txTimer(v) { txTimer = v; },
  get updateCwRx() { return updateCwRx; },
  get updateCwStrip() { return updateCwStrip; },
  get usePttMethod() { return usePttMethod; },
  get wakeLock() { return wakeLock; }, set wakeLock(v) { wakeLock = v; },
});
function closeKeyer(...a: Parameters<radioconnectUiT['closeKeyer']>): ReturnType<radioconnectUiT['closeKeyer']> { return radioconnectUi.closeKeyer(...a); }
function connectRadio(...a: Parameters<radioconnectUiT['connectRadio']>): ReturnType<radioconnectUiT['connectRadio']> { return radioconnectUi.connectRadio(...a); }
function findMyRadio(...a: Parameters<radioconnectUiT['findMyRadio']>): ReturnType<radioconnectUiT['findMyRadio']> { return radioconnectUi.findMyRadio(...a); }
function getKeyer(...a: Parameters<radioconnectUiT['getKeyer']>): ReturnType<radioconnectUiT['getKeyer']> { return radioconnectUi.getKeyer(...a); }
function openSecondPort(...a: Parameters<radioconnectUiT['openSecondPort']>): ReturnType<radioconnectUiT['openSecondPort']> { return radioconnectUi.openSecondPort(...a); }
function pickBluetooth(...a: Parameters<radioconnectUiT['pickBluetooth']>): ReturnType<radioconnectUiT['pickBluetooth']> { return radioconnectUi.pickBluetooth(...a); }
function readCwKey(...a: Parameters<radioconnectUiT['readCwKey']>): ReturnType<radioconnectUiT['readCwKey']> { return radioconnectUi.readCwKey(...a); }
function readPortSelect(...a: Parameters<radioconnectUiT['readPortSelect']>): ReturnType<radioconnectUiT['readPortSelect']> { return radioconnectUi.readPortSelect(...a); }
function readPtt(...a: Parameters<radioconnectUiT['readPtt']>): ReturnType<radioconnectUiT['readPtt']> { return radioconnectUi.readPtt(...a); }
function renderKeyPortSelect(...a: Parameters<radioconnectUiT['renderKeyPortSelect']>): ReturnType<radioconnectUiT['renderKeyPortSelect']> { return radioconnectUi.renderKeyPortSelect(...a); }
function renderPortSelect(...a: Parameters<radioconnectUiT['renderPortSelect']>): ReturnType<radioconnectUiT['renderPortSelect']> { return radioconnectUi.renderPortSelect(...a); }
function renderPttSelect(...a: Parameters<radioconnectUiT['renderPttSelect']>): ReturnType<radioconnectUiT['renderPttSelect']> { return radioconnectUi.renderPttSelect(...a); }

// ======================================================================
// FT8
// ======================================================================
const ft8 = initFt8({
  settings: () => settings,
  save: () => save(settings),
  radio: () => radio,
  state: () => st,
  setPtt,
  log,
  flash,
  logContact: logFt8,
  qsos: allQsos,
  activatorOf: (call) => { const sp = logbarUi.spotOf(call); return sp ? { sig: sp.sig, refs: sp.refs.map((r) => r.id) } : undefined; },
  isNewRef: (ref, sig) => isNewRefAny(ref, sig),
  isNewRefBandMode: (ref, sig, band) => newOnBandMode([{ id: ref, sig }], sig, band, 'FT8', newRefCtx()).length > 0,
  cqWord: resolveCqWord,
  contest: () => ft8Contest(),
  powerOk: () => powerOk('digital'),
  stateOf: (call) => rosterState(call),
  heardMe: () => rosterHeard(),
  onOther: (m) => { setTimeout(() => { void strip.setDigiOther(m); syncKbdLog(); }, 0); },
  onOtherTune: (hz) => { if (strip.KBD_MODES.includes(strip.wfMode)) strip.startKbdDecoder(hz); },
  programs: PROGRAMS,
  onPalette: () => strip.syncWfLook(),
  onTarget: (t) => {
    mappaneUi.qsoTarget = t; drawQsoTarget();
    // No grid to place them by: ask the callbook (once; cached) and draw again with its answer.
    if (t && !t.grid && callbookPlace(t.call) && !cachedCallInfo(t.call) && settings.lookup.primary !== 'none') {
      void lookupCall(t.call, settings.lookup.primary as Provider, settings.lookup.fallback as Provider, logbarUi.lkCreds())
        .then(() => { if (mappaneUi.qsoTarget?.call === t.call) drawQsoTarget(); }).catch(() => undefined);
    }
  },
  onDecoded: (list, mode, slot) => {
    if (settings.udp.sendDecodes) {
      const tms = slot % 86_400_000;
      for (const d of list) udp.decode({ isNew: true, timeMs: tms, snr: d.snr, dt: (d as { dt?: number }).dt ?? 0, df: d.freq, mode: mode === 'FT4' ? '+' : mode === 'MSK144' ? '&' : mode === 'Q65' ? ':' : '~', message: d.msg });
    }
    if (!settings.psk.upload || !st.connected) return;
    for (const d of list) {
      const p = parseFt8(d.msg);
      if (!p.from || p.from.startsWith('<')) continue;
      psk.add({ call: p.from, grid: p.grid, freqHz: st.freqHz + d.freq, snr: d.snr, mode, time: Date.now() });
    }
  },
});
($('#ft8View') as HTMLElement).hidden = !settings.ft8Mode;
placeDigiSelectors(settings.ft8Mode);
placeDigiTools(settings.ft8Mode);
// Again once the toolbar layout has been applied (it can rebuild the rig bar).
setTimeout(() => placeDigiSelectors(settings.ft8Mode), 0);
ft8.setVisible(settings.ft8Mode);
placePane();

/**
 * The word for "CQ <word> K7STY DM43". AUTO uses the program you're activating (if it fits FT8's 4 letters).
 * A program word (POTA, SOTA…) when you aren't activating that program asks you to set your activation first.
 */
const FT8_PROGRAM_WORD: Record<string, string> = { POTA: 'POTA', SOTA: 'SOTA', WWFF: 'WWFF', HOTA: 'HOTA', GMA: 'GMA', HEMA: 'HEMA', WWBOTA: 'BOTA', USI: 'USI', Towers: 'TOTA' };
/** Contest mode with an FT8/FT4 contest: its id, and our exchange for the RTTY Roundup message (serial or state; null
 *  in a grid contest, where a normal QSO's grids are the exchange). */
function ft8Contest(): { id: string; exch: string | null } | null {
  const c = settings.cwContest;
  if (!c?.on) return null;
  const r = rulesFor(c.contestId, c.sent);
  if (!r.ft8) return null;
  if (r.ft8 === 'grid') return { id: c.contestId, exch: null };
  const ex = stxOf(exchangeFor(expandMacro(c.sent, settings, { NR: fmtNr(c.nr) }), 'digi')).split(/\s+/)[0] ?? '';
  return { id: c.contestId, exch: /^\d{1,4}$/.test(ex) && Number(ex) >= 1 && Number(ex) <= 7999 ? ex : /^[A-Z]{2,3}$/.test(ex) ? ex : fmtNr(c.nr) };
}
async function resolveCqWord(): Promise<string | null> {
  // Contest mode with an FT8/FT4 contest: its call (CQ PDC, CQ RU, else CQ TEST), which the CQ Program box shows and
  // edits while the contest is on.
  if (ft8Contest()) return ft8ContestWord(settings.cwContest);
  const word = settings.ft8.cqMod.trim().toUpperCase();
  const acts = activeRefs(settings);
  if (word === 'AUTO' || word === '') {
    if (word === '') return '';
    const a = acts.find((x) => FT8_PROGRAM_WORD[x.sig]);
    return a ? FT8_PROGRAM_WORD[a.sig] : '';
  }
  const program = Object.entries(FT8_PROGRAM_WORD).find(([, w]) => w === word)?.[0];
  if (!program || acts.some((a) => a.sig === program)) return word;
  // Calling CQ <program> without activating it: ask.
  const choice = await askActivation(program, word);
  if (choice === 'plain') return '';
  if (choice !== 'set') return null;
  return activeRefs(settings).some((a) => a.sig === program) ? word : null;
}
const dlgCqAct = $('#dlgCqAct') as HTMLDialogElement;
function askActivation(program: string, word: string): Promise<'set' | 'plain' | 'cancel'> {
  return new Promise((resolve) => {
    $('#cqActText').innerHTML = `Your FT8 CQ word is <b>${esc(word)}</b>, but you aren't activating a ${esc(program)} reference. Choose what you're activating so spots and logs carry it, or call a plain CQ.`;
    dlgCqAct.returnValue = '';
    dlgCqAct.addEventListener('close', () => {
      const v = dlgCqAct.returnValue;
      if (v !== 'set') { resolve(v === 'plain' ? 'plain' : 'cancel'); return; }
      // Open Settings at the activation editor, pre-filled with a row for this program; continue when it closes.
      $('#btnSettings').click();
      const rows = settingsdialogUi.readActRows().filter((r) => r.ref);
      renderActRows([...rows, { sig: program, ref: '' }]);
      setTimeout(() => {
        $('#actRows').scrollIntoView({ block: 'center' });
        const inputs = document.querySelectorAll<HTMLInputElement>('#actRows .actref');
        inputs[inputs.length - 1]?.focus();
      }, 50);
      settingsdialogUi.dlg.addEventListener('close', () => resolve('set'), { once: true });
    }, { once: true });
    dlgCqAct.showModal();
  });
}
// settingsdialog: src/ui/settingsdialog.ts
type settingsdialogUiT = ReturnType<typeof initSettingsDialog>;
const settingsdialogUi: settingsdialogUiT = initSettingsDialog({
  applyProfile: (name) => applyProfile(name),
  offerGridFix: (old) => logbookpaneUi.offerGridFix(old),
  pickAlertOutput: () => void pickAlertOutput(),
  restyleHeard: () => restyleHeard(),
  get HUNTED_KEY() { return HUNTED_KEY; },
  get SIGS() { return SIGS; },
  get SIG_COLORS() { return SIG_COLORS; },
  get SIG_COLORS_BASE() { return SIG_COLORS_BASE; },
  get actEditorOnActivate() { return actEditorOnActivate; },
  onJs8Settings: () => strip.js8.settingsChanged(),
  get applyActEdits() { return applyActEdits; },
  get applyPane() { return applyPane; },
  get closeKeyer() { return closeKeyer; },
  get flash() { return flash; },
  get ft8() { return ft8; },
  get huntedCache() { return huntedCache; }, set huntedCache(v) { huntedCache = v; },
  get huntedParks() { return huntedParks; },
  get importedParks() { return importedParks; }, set importedParks(v) { importedParks = v; },
  get keyerS() { return keyerS; },
  get log() { return log; },
  get lotwStatus() { return lotwStatus; },
  get mappaneUi() { return mappaneUi; },
  get myLatLon() { return myLatLon; },
  get offlineDeps() { return actdashUi.offlineDeps; },
  get pane() { return pane; },
  get phone() { return phone; },
  get psk() { return psk; },
  get radio() { return radio; },
  get readCwKey() { return readCwKey; },
  get readEvents() { return readEvents; },
  get readLines() { return radioconnectUi.readLines; },
  get readPortSelect() { return readPortSelect; },
  get readPtt() { return readPtt; },
  get renderActivatedNote() { return renderActivatedNote; },
  get renderEvents() { return renderEvents; },
  get renderKeyPortSelect() { return renderKeyPortSelect; },
  get renderLog() { return renderLog; },
  get renderMacros() { return renderMacros; },
  get renderOfflineNote() { return renderOfflineNote; },
  get renderPortSelect() { return renderPortSelect; },
  get renderPttSelect() { return renderPttSelect; },
  get renderSfMenu() { return renderSfMenu; },
  get renderSpots() { return renderSpots; },
  get renderVk() { return renderVk; },
  get setPane() { return setPane; },
  get settings() { return settings; }, set settings(v) { settings = v; },
  get settingsNav() { return settingsNav; },
  get sidetone() { return sidetone; },
  get spotstableUi() { return spotstableUi; },
  get st() { return st; },
  get startCompanions() { return startCompanions; },
  get strip() { return strip; },
  get syncSatsButton() { return syncSatsButton; },
  get tuningS() { return tuningS; },
  get udp() { return udp; },
});
function applyDisplay(...a: Parameters<settingsdialogUiT['applyDisplay']>): ReturnType<settingsdialogUiT['applyDisplay']> { return settingsdialogUi.applyDisplay(...a); }
function fillSettingsForm(...a: Parameters<settingsdialogUiT['fillSettingsForm']>): ReturnType<settingsdialogUiT['fillSettingsForm']> { return settingsdialogUi.fillSettingsForm(...a); }
function openSettings(...a: Parameters<settingsdialogUiT['openSettings']>): ReturnType<settingsdialogUiT['openSettings']> { return settingsdialogUi.openSettings(...a); }
function poText(...a: Parameters<settingsdialogUiT['poText']>): ReturnType<settingsdialogUiT['poText']> { return settingsdialogUi.poText(...a); }
function renderActRows(...a: Parameters<settingsdialogUiT['renderActRows']>): ReturnType<settingsdialogUiT['renderActRows']> { return settingsdialogUi.renderActRows(...a); }
function resetSettingsSection(...a: Parameters<settingsdialogUiT['resetSettingsSection']>): ReturnType<settingsdialogUiT['resetSettingsSection']> { return settingsdialogUi.resetSettingsSection(...a); }

// ======================================================================
// Self-spot
// ======================================================================
const dlgSpot = $('#dlgSpot') as HTMLDialogElement;
$('#btnSpotMe').addEventListener('click', () => {
  if (!settings.myCall) { flash('Set your callsign in Settings first', true); return; }
  const acts = activeRefs(settings);
  // Filled in as Re-spot sends it: the radio, else the log bar, else where you were last spotted.
  const prev = actdashUi.lastSpot();
  const typedKhz = parseFloat(qFreq.value);
  const khz = st.connected && st.freqHz > 0 ? st.freqHz / 1000 : typedKhz > 0 ? typedKhz : prev ? prev.freqHz / 1000 : NaN;
  inp('#spFreq').value = Number.isFinite(khz) ? String(Math.round(khz * 10) / 10) : '';
  const mode = st.connected ? adifMode(st.mode).mode : qMode.value || prev?.mode || '';
  const modeSel = $('#spMode') as HTMLSelectElement;
  if (mode && ![...modeSel.options].some((o) => o.value === mode)) modeSel.add(new Option(mode));
  modeSel.value = mode || 'SSB';
  syncSpotBand();
  $('#spTitle').textContent = actdashUi.spottedThisActivation() ? 'Re-spot' : 'Spot me';
  inp('#spComment').value = settings.spotting.comment;
  $('#spResults').innerHTML = '';
  $('#spTargets').innerHTML = acts.length
    ? `<p class="hint">Spotting <b>${esc(settings.myCall)}</b> at:</p>` + acts.map((a, i) => {
      const r = routeFor(a.sig, settings.spotting);
      return `<label class="sptarget"><span><input type="checkbox" data-act="${i}" ${r.ready ? 'checked' : 'disabled'} />
        <span class="sb" style="--c:${SIG_COLORS[a.sig] ?? '#8b9bab'}">${esc(a.sig)}</span> <b class="mono">${esc(a.ref)}</b>
        <span class="hint">${esc(cachedRef(a.sig, a.ref)?.name ?? '')}</span></span>
        <span class="hint">${r.ready ? `→ ${esc(r.via)}` : `needs ${esc(r.need ?? '')}`}</span></label>`;
    }).join('') + (settings.spotting.spottedHamOn && settings.spotting.spottedHamKey ? '<p class="hint">Also → Spotted Ham (spottedham.com)</p>' : '')
    : '<p class="hint">Add what you are activating first: <button type="button" class="mini" id="spGoAct">Open Activate</button></p>';
  ($('#btnSendSpot') as HTMLButtonElement).disabled = !acts.length;
  document.getElementById('spGoAct')?.addEventListener('click', () => { dlgSpot.close(); if (!$('#shell').classList.contains('actmode')) setActMode(true); });
  dlgSpot.showModal();
});
/** The Band box follows the frequency typed. */
function syncSpotBand() { ($('#spBand') as HTMLSelectElement).value = bandOf(parseFloat(inp('#spFreq').value.replace(',', '.')) * 1000)?.name ?? ''; }
inp('#spFreq').addEventListener('input', syncSpotBand);
// Picking a band fills in a frequency there (where you last were in this mode, else the usual one).
$('#spBand').addEventListener('change', () => {
  const hz = freqForBand(($('#spBand') as HTMLSelectElement).value, ($('#spMode') as HTMLSelectElement).value, allQsos());
  if (hz) { inp('#spFreq').value = String(Math.round(hz / 100) / 10); inp('#spFreq').focus(); inp('#spFreq').select(); }
});
$('#btnSendSpot').addEventListener('click', async () => {
  const acts = activeRefs(settings);
  const chosen = [...document.querySelectorAll<HTMLInputElement>('[data-act]')].filter((c) => c.checked).map((c) => acts[Number(c.dataset.act)]);
  const khz = parseFloat(inp('#spFreq').value.replace(',', '.'));
  if (!chosen.length) { $('#spResults').innerHTML = '<div class="bad">Tick at least one reference to spot.</div>'; return; }
  if (!Number.isFinite(khz) || khz <= 0) { $('#spResults').innerHTML = '<div class="bad">Type the frequency in kHz (for example 14285).</div>'; inp('#spFreq').focus(); return; }
  const btn = $('#btnSendSpot') as HTMLButtonElement;
  btn.disabled = true; btn.textContent = 'Sending…';
  let results: SpotResult[] = [];
  try {
    results = await sendSelfSpots({ myCall: settings.myCall, freqHz: khz * 1000, mode: ($('#spMode') as HTMLSelectElement).value,
      comment: inp('#spComment').value.trim(), activations: chosen }, settings.spotting);
  } catch (e) { results = [{ target: 'Spot', ok: false, message: (e as Error).message }]; }
  btn.disabled = false; btn.textContent = 'Send spot';
  $('#spResults').innerHTML = results.map((r) => `<div class="${r.ok ? 'ok' : 'bad'}">${r.ok ? '✓' : '✕'} ${esc(r.target)} — ${esc(r.message)}</div>`).join('');
  const sp: SelfSpot = { myCall: settings.myCall, freqHz: khz * 1000, mode: ($('#spMode') as HTMLSelectElement).value, comment: inp('#spComment').value.trim(), activations: chosen };
  const queued = queueFailed(sp, results);
  if (queued) $('#spResults').innerHTML += `<div class="hint">No signal: ${queued} spot${queued === 1 ? '' : 's'} queued — sent automatically when you're back online (within 20 minutes).</div>`;
  if (results.some((r) => r.ok)) { flash(`Spotted: ${results.filter((r) => r.ok).map((r) => r.target).join(', ')}`); lastSpotFetch = 0; markSpotted(); renderActStrip(); rememberSpot(khz * 1000, ($('#spMode') as HTMLSelectElement).value); }
});
// uploadsui: src/ui/uploadsui.ts
type uploadsuiUiT = ReturnType<typeof initUploadsUi>;
const uploadsuiUi: uploadsuiUiT = initUploadsUi({
  get SIG_COLORS() { return SIG_COLORS; },
  get actView() { return actView; },
  get allQsos() { return allQsos; },
  get applyDisplay() { return applyDisplay; },
  get downloadText() { return downloadText; },
  get ensureMap() { return ensureMap; },
  get fillSettingsForm() { return fillSettingsForm; },
  get flash() { return flash; },
  get ft8() { return ft8; },
  get goodColor() { return goodColor; },
  get histReady() { return histReady; },
  get history() { return history; }, set history(v) { history = v; },
  get huntedCache() { return huntedCache; }, set huntedCache(v) { huntedCache = v; },
  get importedActivated() { return importedActivated; }, set importedActivated(v) { importedActivated = v; },
  get importedParks() { return importedParks; }, set importedParks(v) { importedParks = v; },
  get log() { return log; },
  get logReady() { return logReady; },
  get mappaneUi() { return mappaneUi; },
  get openCallCard() { return openCallCard; },
  get openStatsUi() { return openStatsUi; },
  get pane() { return pane; },
  get qsos() { return qsos; }, set qsos(v) { qsos = v; },
  get render() { return render; },
  get renderActStrip() { return renderActStrip; },
  get renderLog() { return renderLog; },
  get renderSpots() { return renderSpots; },
  get saveAdif() { return saveAdif; },
  get setPane() { return setPane; },
  get settings() { return settings; },
  get settingsPane() { return settingsPane; },
  get st() { return st; },
  get unkeyAll() { return unkeyAll; },
  get updateQInfo() { return updateQInfo; },
  get wbIndex() { return wbIndex; }, set wbIndex(v) { wbIndex = v; },
});
function autoUpload(...a: Parameters<uploadsuiUiT['autoUpload']>): ReturnType<uploadsuiUiT['autoUpload']> { return uploadsuiUi.autoUpload(...a); }
function lotwStatus(...a: Parameters<uploadsuiUiT['lotwStatus']>): ReturnType<uploadsuiUiT['lotwStatus']> { return uploadsuiUi.lotwStatus(...a); }
function openActFiles(...a: Parameters<uploadsuiUiT['openActFiles']>): ReturnType<uploadsuiUiT['openActFiles']> { return uploadsuiUi.openActFiles(...a); }
function uploadSelected(...a: Parameters<uploadsuiUiT['uploadSelected']>): ReturnType<uploadsuiUiT['uploadSelected']> { return uploadsuiUi.uploadSelected(...a); }

// ======================================================================
// Rig panel (filters, noise, AGC, split, RIT…) and rig profiles
// ======================================================================
let rigVals: Record<string, number> = {};
let rigTouchedAt = 0;
let rigPanelTimer: ReturnType<typeof setInterval> | null = null;
let rigPanelMode = '';
// The NanoVNA SWR sweep (ui/vnaui.ts), loaded the first time it's opened.
let vnaP: Promise<{ open: () => void }> | null = null;
async function openVna() {
  vnaP ??= import('./ui/vnaui').then((m) => m.initVnaUi({
    antenna: () => stationFor(settings).myAntenna ?? '', freqHz: () => st.freqHz, flash,
    radioOnUsb: () => !!radio && !!st.connected && !settings.netRig,
    saveText: (name, text) => void downloadText(name, text),
  }));
  (await vnaP).open();
}
function renderRigPanel() {
  const el = $('#rigPanel');
  const ctrls: RigControl[] = radio?.controls?.() ?? [];
  const vnaBtn = '<div class="rpgroup"><span class="rplabel">Antenna</span><button class="sm" data-vna="1" title="Sweep the antenna with a NanoVNA (H4 or F V2, stock firmware or DipStick) over USB: SWR across a band, the best match and the 2:1 range, saved by antenna">SWR sweep (NanoVNA)…</button></div>';
  if (!radio || !st.connected) { el.innerHTML = `<span class="hint">${st.connected ? 'No extra controls for this radio.' : 'Connect the radio to use these controls.'}</span>${vnaBtn}`; return; }
  rigPanelMode = st.mode;
  const groups = ['CW', 'Receive', 'Filter', 'Noise', 'Transmit'] as const; // CW: only in CW modes, first
  const vfo = `<div class="rpgroup"><span class="rplabel">VFO</span><button class="sm" data-vfo="1" title="Switch between VFO A and B">A/B <span class="hint">(on ${esc(st.vfo ?? 'A')})</span></button>${radio.caps.hasTuner ? `<button class="sm" data-atu="1" title="Run the radio's antenna tuner (at low power, then back to your power)">${icon('tune')} Tune</button>` : ''}</div>`;
  el.innerHTML = vfo + groups.map((g) => {
    const items = ctrls.filter((c) => c.group === g);
    if (!items.length) return '';
    return `<div class="rpgroup"><span class="rplabel">${g}</span>${items.map((c) => {
      const v = rigVals[c.id];
      const t = c.hint ? ` title="${esc(c.hint)}"` : '';
      if (c.kind === 'toggle') return `<button class="sm ${v ? 'on' : ''}" data-rc="${c.id}" data-kind="toggle"${t}>${esc(c.label)}</button>`;
      if (c.kind === 'button') return `<button class="sm" data-rc="${c.id}" data-kind="button"${t}>${esc(c.label)}</button>`;
      if (c.kind === 'select') return `<label class="rpsel"${t}>${esc(c.label)} <select class="sm" data-rc="${c.id}">${(c.options ?? []).map((o) => `<option value="${o.v}" ${o.v === v ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}${v === undefined ? '<option selected value="">—</option>' : ''}</select></label>`;
      return `<label class="rprange"${t}>${esc(c.label)} <input type="range" data-rc="${c.id}" min="${c.min}" max="${c.max}" step="${c.step ?? 1}" value="${v ?? 0}" /><output>${v === undefined ? '—' : `${v}${c.unit ? ` ${c.unit}` : ''}`}</output></label>`;
    }).join('')}</div>`;
  }).join('') + vnaBtn + (ctrls.some((c) => c.kind !== 'button') ? `<div class="rpgroup"><button class="sm" data-ccheck="1" title="Change each control once, say whether the radio followed, and send the results as a radio report (some radios answer OK and ignore a command)">Check controls…</button></div>` : '');
}
async function refreshRigPanel(force = false) {
  if (!radio?.readControls || !st.connected || (!force && Date.now() - rigTouchedAt < 3000)) return;
  try { rigVals = await radio.readControls(); } catch { /* ignore */ }
  if (!force && Date.now() - rigTouchedAt < 3000) return;
  renderRigPanel();
}
$('#btnRigPanel').addEventListener('click', () => {
  const open = ($('#rigPanel') as HTMLElement).hidden === true;
  ($('#rigPanel') as HTMLElement).hidden = !open;
  $('#btnRigPanel').classList.toggle('on', open);
  if (rigPanelTimer) clearInterval(rigPanelTimer);
  rigPanelTimer = null;
  if (open) {
    renderRigPanel();
    void refreshRigPanel(true);
    rigPanelTimer = setInterval(() => { if (st.mode !== rigPanelMode) renderRigPanel(); void refreshRigPanel(); }, 5000);
  }
});
$('#rigPanel').addEventListener('click', async (e) => {
  if ((e.target as HTMLElement).closest('[data-atu]')) { void rigAuto.tune(); return; }
  if ((e.target as HTMLElement).closest('[data-vna]')) { void openVna(); return; }
  if ((e.target as HTMLElement).closest('[data-ccheck]')) { startControlCheck(); return; }
  if ((e.target as HTMLElement).closest('[data-vfo]')) {
    if (radio) { await radio.selectVfo(st.vfo === 'A' ? 'B' : 'A').catch((err: Error) => log('err', err.message)); setTimeout(renderRigPanel, 400); }
    return;
  }
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-rc]');
  if (!b || !radio?.setControl) return;
  const id = b.dataset.rc!;
  const v = b.dataset.kind === 'toggle' ? (rigVals[id] ? 0 : 1) : 0;
  rigTouchedAt = Date.now();
  try { await radio.setControl(id, v); rigVals[id] = v; if (id === 'clarclr') rigVals.clar = 0; } catch (err) { flash((err as Error).message, true); }
  renderRigPanel();
});
$('#rigPanel').addEventListener('input', (e) => {
  const r = e.target as HTMLInputElement;
  if (r.type !== 'range') return;
  rigTouchedAt = Date.now();
  const c = radio?.controls?.().find((x) => x.id === r.dataset.rc);
  (r.nextElementSibling as HTMLOutputElement).textContent = `${r.value}${c?.unit ? ` ${c.unit}` : ''}`;
});
$('#rigPanel').addEventListener('change', async (e) => {
  const el = e.target as HTMLInputElement | HTMLSelectElement;
  if (!el.dataset.rc || !radio?.setControl || el.value === '') return;
  rigTouchedAt = Date.now();
  const v = Number(el.value);
  try { await radio.setControl(el.dataset.rc, v); rigVals[el.dataset.rc] = v; } catch (err) { flash((err as Error).message, true); }
});

/** Rig ▾ → Check controls (also offered by the untested-radio notice). */
function startControlCheck() {
  if (!radio?.controls) return;
  rigTouchedAt = Date.now() + 600_000; // no panel refresh while checking
  void refreshRigPanel(true).catch(() => undefined).finally(() => {
    openControlCheck({ radio: () => radio, values: () => rigVals, setValue: (id, v) => { rigVals[id] = v; }, version: __APP_VERSION__, onDone: () => { rigTouchedAt = 0; renderRigPanel(); void refreshRigPanel(true); } });
  });
}

// ---- Profiles ----
function currentProfile(name: string): RigProfile {
  return { name, rig: settings.rig, baudRate: settings.baudRate, stopBits: settings.stopBits, cwSlot: settings.cwSlot,
    powerW: st.connected && st.powerW !== null ? st.powerW : undefined, ft8Input: settings.ft8.input, ft8Output: settings.ft8.output,
    ft8Level: settings.ft8.level, cqMod: settings.ft8.cqMod, vkSource: settings.vk.source, catPort: { ...settings.catPort },
    manualRig: settings.rig === 'manual' && settings.manualRig ? { ...settings.manualRig } : undefined,
    netRig: isNetRig(settings.rig) && settings.netRig ? { ...settings.netRig } : undefined, civAddr: isIcom(settings.rig) || isXiegu(settings.rig) ? settings.civAddr : undefined,
    defaultPowerW: settings.defaultPowerW ?? 0, powerWarnW: settings.powerWarnW ?? 0, myRig: settings.myRig ?? '', myAntenna: settings.myAntenna ?? '' };
}
function renderProfiles() {
  const sel = $('#profSel') as HTMLSelectElement;
  sel.hidden = !settings.profiles.length;
  // Names are kept to 15 characters; older, longer ones are shortened here so the bar stays tidy.
  const short = (n: string) => (n.length > 15 ? `${n.slice(0, 14)}…` : n);
  // The same list in Settings → Radio.
  const pick = $('#sProfPick') as HTMLSelectElement;
  ($('#sProfPickL') as HTMLElement).hidden = !settings.profiles.length;
  pick.innerHTML = `${settings.profiles.some((p) => p.name === settings.activeProfile) ? '' : '<option value="">—</option>'}${settings.profiles.map((p) => `<option value="${esc(p.name)}" ${p.name === settings.activeProfile ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}`;
  sel.innerHTML = `<option value="">Profile…</option>${settings.profiles.map((p) => `<option value="${esc(p.name)}" title="${esc(p.name)}" ${p.name === settings.activeProfile ? 'selected' : ''}>${esc(short(p.name))}</option>`).join('')}`;
}
async function applyProfile(name: string) {
  const p = settings.profiles.find((x) => x.name === name);
  if (!p) return;
  const rigChanged = p.rig !== settings.rig;
  Object.assign(settings, { rig: p.rig, baudRate: p.baudRate, stopBits: p.stopBits, cwSlot: p.cwSlot, activeProfile: p.name });
  if (p.cwKey) { settings.cwKey = { ...p.cwKey }; void closeKeyer(); }
  if (p.ptt) { settings.ptt = { ...defaultPtt(), ...p.ptt }; void closePttPort(); }
  if (p.serialLines) settings.serialLines = { ...defaultSerialLines(), ...p.serialLines };
  if (p.manualRig) settings.manualRig = { ...p.manualRig };
  if (p.netRig) settings.netRig = { ...p.netRig };
  if (isIcom(p.rig) || isXiegu(p.rig)) settings.civAddr = p.civAddr;
  settings.ft8 = { ...settings.ft8, input: p.ft8Input, output: p.ft8Output, level: p.ft8Level, cqMod: p.cqMod };
  settings.vk = { ...settings.vk, source: p.vkSource };
  if (p.catPort) settings.catPort = { ...p.catPort };
  // Profiles saved before these were per radio keep the current values.
  if (p.defaultPowerW !== undefined) settings.defaultPowerW = p.defaultPowerW > 0 ? p.defaultPowerW : undefined;
  if (p.powerWarnW !== undefined && p.powerWarnW !== (settings.powerWarnW ?? 0)) { settings.powerWarnW = p.powerWarnW; spotstableUi.powerAckW = 0; }
  if (p.myRig !== undefined) settings.myRig = p.myRig || undefined;
  if (p.myAntenna !== undefined) settings.myAntenna = p.myAntenna || undefined;
  save(settings);
  ft8.applySettings();
  renderProfiles();
  if (rigChanged && radio && st.connected) {
    radioconnectUi.userDisconnect = true;
    await radio.disconnect(); radio = null;
    flash(`Profile ${p.name}: press Connect for the ${rigInfo(p.rig).label}`);
  } else {
    if (p.powerW && radio && st.connected) await radio.setPower(p.powerW).catch(() => undefined);
    flash(`Profile: ${p.name}`);
  }
}
($('#profSel') as HTMLSelectElement).addEventListener('change', (e) => void applyProfile((e.target as HTMLSelectElement).value));
$('#btnProfSave').addEventListener('click', () => {
  const name = inp('#sProfName').value.trim().slice(0, 15);
  if (!name) { inp('#sProfName').focus(); return; }
  // Save with the values currently in the dialog (so the radio choice in this dialog counts).
  const p = currentProfile(name);
  p.rig = ($('#sRig') as HTMLSelectElement).value as RigModel;
  p.baudRate = Number(($('#sBaud') as HTMLSelectElement).value);
  p.stopBits = Number(($('#sStop') as HTMLSelectElement).value) as 1 | 2;
  p.cwSlot = Number(($('#sSlot') as HTMLSelectElement).value) as RigProfile['cwSlot'];
  p.ft8Input = ($('#sF8In') as HTMLSelectElement).value; p.ft8Output = ($('#sF8Out') as HTMLSelectElement).value;
  p.ft8Level = settings.ft8.level; p.cqMod = settings.ft8.cqMod;
  p.catPort = readPortSelect();
  p.cwKey = readCwKey();
  p.ptt = readPtt(); p.serialLines = radioconnectUi.readLines();
  p.vkSource = ($('#sVkSrc') as HTMLSelectElement).value as RigProfile['vkSource'];
  { const w = Number(inp('#sPwrDefault').value); p.defaultPowerW = Number.isFinite(w) && w > 0 ? Math.round(w * 10) / 10 : 0; }
  { const w = Number(inp('#sPwrWarn').value); p.powerWarnW = Number.isFinite(w) && w > 0 ? Math.round(w) : 0; }
  p.myRig = inp('#sMyRig').value.trim(); p.myAntenna = inp('#sMyAnt').value.trim();
  settings.profiles = [...settings.profiles.filter((x) => x.name !== name), p];
  settings.activeProfile = name;
  save(settings); renderProfiles();
  flash(`Saved profile ${name}${p.powerW ? ` (${p.powerW} W)` : ''}`);
});
$('#btnProfDel').addEventListener('click', () => {
  const name = inp('#sProfName').value.trim() || settings.activeProfile;
  if (!settings.profiles.some((x) => x.name === name)) { flash('Type the name of a saved profile to delete it', true); return; }
  if (!confirm(`Delete profile "${name}"?`)) return;
  settings.profiles = settings.profiles.filter((x) => x.name !== name);
  if (settings.activeProfile === name) settings.activeProfile = '';
  save(settings); renderProfiles(); inp('#sProfName').value = '';
});
renderProfiles();
// actdash: src/ui/actdash.ts
type actdashUiT = ReturnType<typeof initActDash>;
const actdashUi: actdashUiT = initActDash({
  get SIG_COLORS() { return SIG_COLORS; },
  get SIGS() { return SIGS; },
  get actView() { return actView; },
  get allQsos() { return allQsos; },
  get curOpMode() { return curOpMode; },
  get downloadText() { return downloadText; },
  get drawSavedAreas() { return drawSavedAreas; },
  get ensureMap() { return ensureMap; },
  get flash() { return flash; },
  get goalsUi() { return goalsUi; }, set goalsUi(v) { goalsUi = v; },
  get hiddenCalls() { return hiddenCalls; },
  get importedActivated() { return importedActivated; },
  get importedParks() { return importedParks; },
  get lastSpotFetch() { return lastSpotFetch; }, set lastSpotFetch(v) { lastSpotFetch = v; },
  get log() { return log; },
  get mappaneUi() { return mappaneUi; },
  get onRadioBand() { return onRadioBand; },
  get openActFiles() { return openActFiles; },
  get pane() { return pane; },
  get propPill() { return propPill; }, set propPill(v) { propPill = v; },
  get qFreq() { return qFreq; },
  get qMode() { return qMode; },
  get qsos() { return qsos; },
  get radio() { return radio; },
  get radioBandList() { return radioBandList; },
  get renderActRows() { return renderActRows; },
  get renderMapExtras() { return renderMapExtras; },
  get renderSpots() { return renderSpots; },
  get setPane() { return setPane; },
  get settings() { return settings; },
  get settingsdialogUi() { return settingsdialogUi; },
  get spotFilterOpts() { return spotFilterOpts; },
  get spots() { return spots; },
  get st() { return st; },
  get updateQInfo() { return updateQInfo; },
  get uploadsuiUi() { return uploadsuiUi; },
});
function activationQsos(...a: Parameters<actdashUiT['activationQsos']>): ReturnType<actdashUiT['activationQsos']> { return actdashUi.activationQsos(...a); }
function markSpotted(...a: Parameters<actdashUiT['markSpotted']>): ReturnType<actdashUiT['markSpotted']> { return actdashUi.markSpotted(...a); }
function rememberSpot(...a: Parameters<actdashUiT['rememberSpot']>): ReturnType<actdashUiT['rememberSpot']> { return actdashUi.rememberSpot(...a); }
function renderActStrip(...a: Parameters<actdashUiT['renderActStrip']>): ReturnType<actdashUiT['renderActStrip']> { return actdashUi.renderActStrip(...a); }
function syncSatsButton(...a: Parameters<actdashUiT['syncSatsButton']>): ReturnType<actdashUiT['syncSatsButton']> { return actdashUi.syncSatsButton(...a); }
function updateP2pChip(...a: Parameters<actdashUiT['updateP2pChip']>): ReturnType<actdashUiT['updateP2pChip']> { return actdashUi.updateP2pChip(...a); }


// ======================================================================
// Waterfall strip and the Digital screen's other modes (src/ui/digistrip.ts)
// ======================================================================
const strip = initDigiStrip({
  settings: () => settings, st: () => st, radio: () => radio, ft8: () => ft8, psk: () => psk, cwDec: () => cwDec,
  touchFreq: () => { qFreqTouched = true; }, touchMode: () => { qModeTouched = true; },
  flash, log, cwPitch, myLatLon, openCallCard, powerOk, renderSpots, setPtt, setRstDefaults, isCwStripShown, stopCwRxAudio, updateCwRx,
  visibleSpots, SIG_COLORS, qCall, qFreq, qMode,
  showHeard: (l, c) => mappaneUi.showHeard(l, c),
});

// ======================================================================
// Companion apps (WSJT-X incl. JTTY, JS8Call): log what they log
// ======================================================================
let companionNote = '';
async function startCompanions() {
  const c = settings.companion;
  if (platform === 'web') return;
  if (c.wsjtxPort === settings.udp.port && c.enabled) { companionNote = `WSJT-X port ${c.wsjtxPort} is the same as your logging port; pick another (e.g. 2238).`; $('#cpNote').dataset.err = companionNote; flash(companionNote, true); return; }
  try {
    const r = await udpListen(c.enabled ? [c.wsjtxPort, c.js8Port] : [], onCompanionPacket);
    companionNote = r.errors.length ? `Couldn't listen: ${r.errors.join('; ')}` : c.enabled ? `Listening on ${r.listening.join(', ')}` : '';
    if (r.errors.length) log('err', companionNote);
  } catch (e) { companionNote = (e as Error).message; log('err', `Companion apps: ${companionNote}`); }
}
const companionSeen = new Set<string>();
async function onCompanionPacket(port: number, data: Uint8Array) {
  const ev = port === settings.companion.js8Port ? parseJs8(data) : parseWsjtx(data);
  if (!ev) return;
  if (ev.kind === 'status') { $('#wfInfo').textContent = `${ev.app}: ${ev.mode} ${(ev.dialHz / 1e6).toFixed(3)} MHz${ev.dxCall ? ` · ${ev.dxCall}` : ''}${ev.transmitting ? ' · TX' : ''}`; return; }
  if (ev.kind !== 'qso' || !settings.companion.enabled) return;
  const q = ev.qso;
  const key = `${q.call}|${q.timeOn.slice(0, 16)}|${q.mode}`;
  if (companionSeen.has(key)) return;
  companionSeen.add(key);
  const sp = logbarUi.spotOf(q.call);
  const full: Qso = {
    ...q, id: newId(), myCall: q.myCall || settings.myCall, myGrid: q.myGrid || settings.myGrid || undefined,
    theirSig: q.theirSig ?? sp?.sig, theirRef: q.theirRef ?? (sp?.refs.map((r) => r.id).join(',') || undefined),
    theirActs: q.theirActs ?? (!q.theirRef && sp?.refs.length ? spotActs(sp) : undefined),
    mySig: q.mySig ?? activeRefs(settings)[0]?.sig, myRef: q.myRef ?? (activationLabel(settings) || undefined),
    myActs: q.myActs ?? (activeRefs(settings).length ? activeRefs(settings).map((a) => ({ ...a })) : undefined),
    powerW: q.powerW ?? txPowerW(),
  };
  const dup = logbarUi.findDup(full);
  if (dup && Math.abs(Date.parse(dup.timeOn) - Date.parse(full.timeOn)) < 10 * 60_000) return;
  await commitQso(full);
  flash(`✓ Logged ${full.call} (${full.mode}) from ${ev.app}`);
}
void startCompanions();


// ======================================================================
// Shared QSO form: the Log window (@ on a spot) and the Activate screen
// ======================================================================
document.addEventListener('click', async (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-sndtest]');
  if (!b) return;
  const k = b.dataset.sndtest as 'watch' | 'newOne' | 'event';
  await pickAlertOutput(($('#alOut') as HTMLSelectElement | null)?.value);
  playSound(($(`#alSnd_${k}`) as HTMLSelectElement).value as SoundId, { call: settings.myCall || 'K7STY', volume: Number(inp('#alVol').value) || 0.6 });
});
/** Point alert sounds at the right output (see alertout.ts); again whenever devices come and go or Settings change. */
async function pickAlertOutput(choice = settings.alerts.output) {
  try {
    const outs = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'audiooutput').map((d) => ({ id: d.deviceId, label: d.label }));
    setSoundOutput(chooseAlertOutput(outs, choice ?? 'auto', settings.ft8.output || undefined));
  } catch { setSoundOutput(undefined); }
}
void pickAlertOutput();
navigator.mediaDevices?.addEventListener?.('devicechange', () => void pickAlertOutput());

const LOG_MODES = ['SSB', 'CW', 'FT8', 'FT4', 'MSK144', 'Q65', 'AM', 'FM', 'RTTY', 'PSK31', 'JS8', 'JTTY', 'WSPR'];
/** Callbook first, then the offline database. */
async function lookupAny(call: string): Promise<{ name?: string; qth?: string; state?: string; grid?: string; source?: string } | null> {
  if (settings.lookup.primary !== 'none' && navigator.onLine !== false) {
    try {
      const r = await lookupCall(call, settings.lookup.primary as Provider, settings.lookup.fallback as Provider, logbarUi.lkCreds());
      if (r.ok) return { name: r.info.name, qth: r.info.qth, state: r.info.state, grid: r.info.grid, source: r.info.source };
      if (r.notFound) { const o = await lookupOffline(call); return o ? { name: o.name, qth: o.qth, state: o.state, source: 'offline' } : null; }
    } catch { /* fall through to offline */ }
  }
  const o = await lookupOffline(call);
  return o ? { name: o.name, qth: o.qth, state: o.state, source: 'offline (FCC)' } : null;
}
const callSuggestions = (partial: string) => checkPartial(partial, [...spots.map((sp) => sp.call), ...qsos.slice(-500).map((q) => q.call)]);
const formDeps = (): QsoFormDeps => ({
  programs: SIGS,
  modes: LOG_MODES,
  defaultRst: (m) => defaultRst(m === 'FT4' || m === 'MSK144' || m === 'Q65' ? 'FT8' : m),
  lookup: lookupAny,
  workedBefore: (call) => {
    const prior = workedWith(call);
    if (!prior.length) return '';
    const today = new Date().toISOString().slice(0, 10);
    return `Worked ${prior.length}× (last ${prior[prior.length - 1].timeOn.slice(0, 10)}${prior.some((q) => q.timeOn.slice(0, 10) === today) ? ', today' : ''})`;
  },
  suggest: callSuggestions,
  onAir: (call) => {
    // The same operator spotted as K7ABC/P (or logged as K7ABC/P and spotted plain) counts.
    const base = (c: string) => c.split('/').reduce((a, b) => (b.length > a.length ? b : a), '');
    const sp = logbarUi.spotOf(call) ?? mergeSpots(spots.filter((x) => x.sig !== 'DX' && x.refs.length && base(x.call) === base(call)))[0];
    if (!sp?.refs.length) return null;
    const acts = spotActs(sp);
    return { acts: acts.map((a, i) => ({ ...a, name: sp.refs[i].name })), freqKhz: (sp.freqHz / 1000).toFixed(1), mode: sp.mode || undefined };
  },
});
/** The power to log: the radio's reading when it gives one, otherwise Settings → Radio → Default TX power. */
function txPowerW(): number | undefined {
  if (st.connected && st.powerW != null && st.powerW > 0) return st.powerW;
  return settings.defaultPowerW && settings.defaultPowerW > 0 ? settings.defaultPowerW : undefined;
}
const rigFields = (): Partial<QsoFields> => {
  const now = new Date();
  return {
    // The radio's frequency and mode, or (no radio) the band and mode picked in the rig bar, or the log bar's.
    freqKhz: st.freqHz ? (st.freqHz / 1000).toFixed(1) : qFreq.value,
    mode: st.freqHz && st.mode ? (adifMode(st.mode).mode === 'SSB' ? 'SSB' : adifMode(st.mode).mode) : qMode.value,
    power: txPowerW() != null ? String(Math.round(txPowerW()! * 10) / 10) : '',
    date: now.toISOString().slice(0, 10), time: now.toISOString().slice(11, 16).replace(':', ''),
  };
};
function qsoFromFields(f: QsoFields, base?: Qso): Qso | null {
  const call = f.call.toUpperCase();
  if (!/^[A-Z0-9/]{3,}$/.test(call)) return null;
  const khz = parseFloat(f.freqKhz.replace(',', '.'));
  const freqHz = Number.isFinite(khz) ? (khz < 100 ? khz * 1e6 : khz * 1000) : st.freqHz;
  const t = f.time.replace(/\D/g, '').padStart(4, '0').slice(0, 4);
  const d = /^\d{4}-\d{2}-\d{2}$/.test(f.date) ? f.date : new Date().toISOString().slice(0, 10);
  const timeOn = new Date(`${d}T${t.slice(0, 2)}:${t.slice(2)}:00Z`).toISOString();
  const rst = defaultRst(f.mode === 'FT4' || f.mode === 'MSK144' || f.mode === 'Q65' ? 'FT8' : f.mode);
  const mode = f.mode;
  return {
    ...(base ?? {
      id: newId(), mySig: activeRefs(settings)[0]?.sig, myRef: activationLabel(settings) || undefined,
      myActs: activeRefs(settings).length ? activeRefs(settings).map((a) => ({ ...a })) : undefined,
      myCall: settings.myCall, myGrid: settings.myGrid || undefined, powerW: txPowerW(),
    }),
    timeOn, call, freqHz, mode,
    submode: mode === 'SSB' ? (freqHz < 10e6 && !(freqHz >= 5.33e6 && freqHz <= 5.41e6) ? 'LSB' : 'USB') : undefined,
    rstSent: f.rstSent || rst, rstRcvd: f.rstRcvd || rst,
    ...theirFromFields(f),
    name: f.name || undefined, qth: f.qth || undefined, state: f.state.toUpperCase() || undefined, grid: f.grid || undefined,
    comment: f.notes || undefined,
    ...(f.power.trim() ? { powerW: Number(f.power.replace(',', '.')) > 0 ? Number(f.power.replace(',', '.')) : undefined } : {}),
  } as Qso;
}
const qsoToFields = (q: Qso): Partial<QsoFields> => ({
  call: q.call, date: q.timeOn.slice(0, 10), time: q.timeOn.slice(11, 16).replace(':', ''), freqKhz: (q.freqHz / 1000).toFixed(1),
  mode: q.mode, rstSent: q.rstSent, rstRcvd: q.rstRcvd, ...theirToFields(q),
  name: q.name ?? '', qth: q.qth ?? '', state: q.state ?? '', grid: q.grid ?? '', notes: q.comment ?? '',
  power: q.powerW != null ? String(q.powerW) : '',
});
async function logFromFields(f: QsoFields, extra: Partial<Qso> = {}): Promise<Qso | null> {
  if (!settings.myCall) { flash('Set your callsign in Settings first', true); return null; }
  const q = qsoFromFields(f);
  if (!q) { flash('Enter a callsign', true); return null; }
  Object.assign(q, extra);
  if (logbarUi.findDup(q) && !confirm(`${q.call} is already logged today on this band and mode. Log again?`)) return null;
  await commitQso(q);
  renderSpots();
  return q;
}
/** `myGrid`: the Edit window's My grid ('' clears it, undefined leaves it: not a grid). */
async function updateQso(id: string, f: QsoFields, myGrid?: string): Promise<boolean> {
  const setMy = (q: Qso, was: Qso) => { if (myGrid === undefined) return; const g = myGrid || undefined; if ((g ?? '') !== (was.myGrid ?? '')) { q.myGrid = g; delete q.distKm; } };
  const hi = history.qsos.findIndex((q) => q.id === id);
  if (hi >= 0) {
    const q = qsoFromFields(f, history.qsos[hi]);
    if (!q) return false;
    setMy(q, history.qsos[hi]);
    if (q.grid !== history.qsos[hi].grid || q.call !== history.qsos[hi].call) { delete q.distKm; delete q.lat; delete q.lon; }
    remember(`Edited ${q.call}`, true);
    history.qsos = history.qsos.slice(); history.qsos[hi] = q; await saveHistory(history); wbIndex = null;
    renderLog(); flash(`Updated ${q.call} (imported QSO)`); offerUndo();
    return true;
  }
  const i = qsos.findIndex((q) => q.id === id);
  if (i < 0) return false;
  const q = qsoFromFields(f, qsos[i]);
  if (!q) return false;
  setMy(q, qsos[i]);
  if (q.grid !== qsos[i].grid || q.call !== qsos[i].call) { delete q.distKm; delete q.lat; delete q.lon; }
  backfillDistance([q], settings.myGrid);
  remember(`Edited ${q.call}`, false);
  qsos = qsos.slice(); qsos[i] = q;
  saveLog(qsos);
  renderLog();
  flash(`Updated ${q.call}${(['qrz', 'clublog', 'wrl', 'hamqth', 'wavelog', 'ham365'] as const).some((t) => isUploaded(t, id)) ? ' (already uploaded: fix it there too)' : ''}`);
  offerUndo();
  return true;
}
async function removeQso(id: string): Promise<boolean> {
  remember('Deleted a QSO', history.qsos.some((q) => q.id === id));
  setTimeout(offerUndo, 0);
  if (history.qsos.some((q) => q.id === id)) { history.qsos = history.qsos.filter((q) => q.id !== id); await saveHistory(history); wbIndex = null; renderLog(); return true; }
  qsos = qsos.filter((q) => q.id !== id);
  saveLog(qsos);
  renderLog();
  return true;
}

// ---- Log window (@) ----
const dlgLog = $('#dlgLogQso') as HTMLDialogElement;
let logForm: QsoForm | null = null;
let logSpot: Spot | null = null;
let editId: string | null = null;
/** Edit a logged QSO (click it in the logbook). */
function openEditWindow(id: string) {
  const q = qsos.find((x) => x.id === id) ?? history.qsos.find((x) => x.id === id);
  if (!q) return;
  editId = id; logSpot = null;
  // Looked up only on "Look up again" or a changed call: what's there is kept either way.
  logForm = new QsoForm($('#lqForm'), formDeps(), qsoToFields(q));
  ($('#lqEdit') as HTMLElement).hidden = false;
  (($('#lqMyGrid') as HTMLInputElement)).value = q.myGrid ?? '';
  $('#dlgLogQso h2').firstChild!.textContent = 'Edit QSO ';
  $('#lqSub').textContent = `logged ${q.timeOn.slice(0, 16).replace('T', ' ')}z`;
  $('#lqSubmit').textContent = 'Save';
  dlgLog.showModal();
  setTimeout(() => logForm?.focus('call'), 30);
}
$('#lqLook').addEventListener('click', () => logForm?.lookUp());
function openLogWindow(sp: Spot | null) {
  logSpot = sp; editId = null;
  ($('#lqEdit') as HTMLElement).hidden = true;
  $('#dlgLogQso h2').firstChild!.textContent = 'Log QSO ';
  $('#lqSubmit').textContent = 'Submit';
  const init: Partial<QsoFields> = { ...rigFields() };
  if (sp) {
    const m = rigModeForSpot(sp);
    Object.assign(init, {
      call: sp.call, freqKhz: (sp.freqHz / 1000).toFixed(1),
      mode: m === 'CW' ? 'CW' : LOG_MODES.includes(modeKey(sp.mode)) ? modeKey(sp.mode) : modeKey(sp.mode) === 'PSK' ? 'PSK31' : m === 'AM' ? 'AM' : m === 'FM' ? 'FM' : m === 'DATA-U' ? 'FT8' : 'SSB',
      ...(sp.sig !== 'DX' && sp.refs.length ? actsToFields(spotActs(sp)) : {}),
      name: sp.opName ?? '', qth: sp.location ?? '',
      notes: sp.refs[0]?.name ? sp.refs[0].name : '',
    });
  }
  logForm = new QsoForm($('#lqForm'), formDeps(), init);
  $('#lqSub').textContent = sp ? `${sp.sig !== 'DX' ? `${sp.sig} ` : ''}${sp.refs.map((r) => r.id).join(', ')}` : '';
  dlgLog.showModal();
  setTimeout(() => logForm?.focus(sp ? 'rstSent' : 'call'), 30);
}
$('#lqForm').addEventListener('keydown', (e) => { if ((e as KeyboardEvent).key === 'Enter' && (e.target as HTMLElement).tagName === 'INPUT') { e.preventDefault(); $('#lqSubmit').click(); } });
dlgLog.addEventListener('close', async () => {
  if (dlgLog.returnValue !== 'ok' || !logForm) { editId = null; return; }
  const f = logForm.read();
  if (editId) {
    const id = editId; editId = null;
    const mg = ($('#lqMyGrid') as HTMLInputElement).value.trim();
    if (mg && !validGrid(mg)) flash(`My grid "${mg}" isn't a grid (like DM43 or DM43cf): the rest was saved, my grid left as it was`, true);
    await updateQso(id, f, mg ? validGrid(mg) || undefined : '');
    renderSpots(); return;
  }
  const q = await logFromFields(f, logSpot?.lat !== undefined && !f.grid && logSpot.lon !== undefined ? { grid: latLonToGrid(logSpot.lat, logSpot.lon).slice(0, 6) } : {});
  if (!q && f.call) { logForm = null; } // dupe declined or no call: nothing logged
});
// The Submit button closes the dialog only if there's a callsign.
$('#lqSubmit').addEventListener('click', (e) => { if (logForm && !logForm.valid()) { e.preventDefault(); logForm.focus('call'); } });

// ---- Activate screen ----
const ACT_GOALS: Record<string, number> = { POTA: 10, SOTA: 4, WWFF: 44, WWBOTA: 25, LLOTA: 10, HOTA: 10, GMA: 4, HEMA: 4 };
/** QSOs needed for a valid activation of what's being activated (the largest goal of its programs). */
function actGoal() { return Math.max(0, ...activeRefs(settings).map((a) => ACT_GOALS[a.sig] ?? 0)); }
const actView = new ActivateView({
  form: formDeps(),
  base: rigFields,
  header: () => {
    const label = activationLabel(settings);
    const acts = activeRefs(settings);
    const today = new Date().toISOString().slice(0, 10);
    const count = qsos.filter((q) => q.timeOn.slice(0, 10) === today && (!label || q.myRef === label)).length;
    const goal = Math.max(0, ...acts.map((a) => ACT_GOALS[a.sig] ?? 0));
    // Just the callsign QSOs are logged under (the rig bar already shows the radio).
    return { title: label ? `Activating ${label}` : 'Not activating — add a reference below', count, goal, activating: !!label,
      detail: settings.myCall ? `Logging as ${settings.myCall}` : 'Set your callsign in Settings' };
  },
  log: (f) => logFromFields(f),
  update: updateQso,
  remove: removeQso,
  find: (id) => qsos.find((q) => q.id === id),
  toFields: qsoToFields,
  recent: () => {
    const label = activationLabel(settings);
    const today = new Date().toISOString().slice(0, 10);
    return qsos.filter((q) => q.timeOn.slice(0, 10) === today && (!label || q.myRef === label)).slice().reverse();
  },
  logTable: miniLogTable,
  onLogClick: (e) => { logRowAction(e); },
  onBack: () => setActMode(false),
  onReturn: () => returnFromAct(),
  onSpotMe: () => $('#btnSpotMe').click(),
  isDupe: (call) => {
    const b = rigFields();
    const fq = parseFloat(b.freqKhz ?? '') * 1000;
    const band = bandOf(fq)?.name;
    const today = new Date().toISOString().slice(0, 10);
    return qsos.some((q) => q.call === call && q.timeOn.slice(0, 10) === today && bandOf(q.freqHz)?.name === band && q.mode === b.mode);
  },
});
// The "What I'm activating" editor lives on the Activate page
// (where changes apply straight away).
const actEditorOnActivate = () => $('#actEditor').parentElement?.id === 'avSetup';
function placeActEditor() {
  // It lives on the Activate page (it used to be in Settings → Station too).
  if ($('#actEditor').parentElement?.id !== 'avSetup') { $('#avSetup').append($('#actEditor')); renderActRows(settings.activations); }
}
function applyActEdits() {
  if (!actEditorOnActivate()) return;
  const next = settingsdialogUi.readActRows();
  if (JSON.stringify(next) === JSON.stringify(settings.activations)) return;
  settings.activations = next;
  save(settings);
  actView.render();
  renderSpots();
}
// Starting an activation offers a logbook for it (log/logbooks.ts), once per activation and day.
{
  let lastKey = '';
  const offered = new Set<string>();
  setInterval(() => {
    const acts = activeRefs(settings).filter((a) => a.ref);
    const today = new Date().toISOString().slice(0, 10);
    const key = acts.length ? `${today}|${acts.map((a) => `${a.sig} ${a.ref}`).join(',')}` : '';
    if (key === lastKey) return;
    lastKey = key;
    const wants = settings.offerActBooks ?? (settings.logbooks ?? []).length > 0; // on once you use logbooks, unless turned off
    if (!key || offered.has(key) || !wants) return;
    offered.add(key);
    const a = acts[0];
    const have = findActivationBook(settings.logbooks, today, a.sig, a.ref);
    if (have) { if (settings.activeBook !== have.id) flash(`There's a logbook for this activation (${have.name}): pick it in the logbook's "Logging into"`); return; }
    document.querySelector('.actbookbar')?.remove();
    const bar = document.createElement('div');
    bar.className = 'updbar actbookbar';
    const name = suggestName({ basis: 'activation', date: today, acts: acts.map((x) => ({ sig: x.sig, ref: x.ref })) });
    bar.innerHTML = `<span>Make a logbook for this activation (${esc(name)}) and log into it?</span><button type="button" class="sm primary" data-k="yes">Make it</button><button type="button" class="sm" data-k="no">No</button>`;
    bar.addEventListener('click', (e) => {
      const k = (e.target as HTMLElement).closest<HTMLElement>('[data-k]')?.dataset.k;
      if (!k) return;
      bar.remove();
      if (k !== 'yes') return;
      const nb = activationBook(bookId(), today, acts.map((x) => ({ sig: x.sig, ref: x.ref })), name);
      settings.logbooks = [...(settings.logbooks ?? []), nb]; settings.activeBook = nb.id; save(settings); renderLog();
      flash(`Logging into ${name}`);
    });
    document.body.append(bar);
    setTimeout(() => bar.remove(), 60_000);
  }, 3000);
}
let actEditTimer: ReturnType<typeof setTimeout> | undefined;
placeActEditor();
$('#actEditor').addEventListener('change', () => applyActEdits());
$('#actEditor').addEventListener('input', () => { clearTimeout(actEditTimer); actEditTimer = setTimeout(applyActEdits, 900); });
$('#actEditor').addEventListener('click', (e) => { if ((e.target as HTMLElement).closest('.actdel')) setTimeout(applyActEdits, 0); });
function setActMode(on: boolean) {
  const s2 = settings as Settings & { actMode?: boolean; actFrom?: 'digital' | 'main' };
  // Remember where Activate was opened from, for Return.
  if (on && !s2.actMode) s2.actFrom = settings.ft8Mode ? 'digital' : 'main';
  s2.actMode = on;
  save(settings);
  if (on && settings.ft8Mode) setFt8Mode(false);
  $('#shell').classList.toggle('actmode', on);
  $('#btnAct').classList.toggle('on', on);
  ($('#actView') as HTMLElement).hidden = !on;
  placeActEditor();
  if (on) actView.show();
  if (on) void suggestNearby();
  else setTimeout(() => mappaneUi.map?.invalidateSize(), 50);
}
/** Return: back to the screen Activate was opened from (the Digital screen, or the spots). */
function returnFromAct() {
  const from = (settings as Settings & { actFrom?: 'digital' | 'main' }).actFrom;
  setActMode(false);
  if (from === 'digital') setFt8Mode(true);
}
$('#btnAct').addEventListener('click', () => { if ($('#shell').classList.contains('actmode')) returnFromAct(); else setActMode(true); });
// Activate header ⋯ (phones): the buttons that don't fit, as a menu.
$('#avMore').addEventListener('click', (e) => {
  e.stopPropagation();
  const menu = $('#avMoreMenu');
  if (!menu.hidden) { menu.hidden = true; return; }
  const btns = [...document.querySelectorAll<HTMLButtonElement>('.avhead .avx')];
  menu.innerHTML = btns.map((b, i) => `<button type="button" data-avx="${i}">${b.innerHTML}<span>${esc(b.getAttribute('aria-label') ?? '')}</span></button>`).join('');
  menu.querySelectorAll<HTMLElement>('[data-avx]').forEach((x) => x.addEventListener('click', () => { menu.hidden = true; btns[Number(x.dataset.avx)].click(); }));
  menu.hidden = false;
});
document.addEventListener('click', (e) => { if (!(e.target as HTMLElement).closest('#avMore')) $('#avMoreMenu').hidden = true; });
setInterval(() => { if ($('#shell').classList.contains('actmode')) { actView.refreshBase(); actView.render(); } }, 5000);
if ((settings as Settings & { actMode?: boolean }).actMode) setActMode(true);

// ---- Offline callsigns ----
async function renderOfflineNote() {
  const m = await offlineMeta();
  $('#ocNote').textContent = m ? `${m.count.toLocaleString()} US callsigns stored (${m.source}, ${m.date}).` : 'No offline callsign database yet.';
  const d = await scpDate();
  $('#scpNote').textContent = scpSize() ? `${scpSize().toLocaleString()} calls${d ? ` (${d})` : ''}` : '';
  ($('#btnOcFcc') as HTMLElement).hidden = platform !== 'electron' && platform !== 'android';
}
void loadScp();
$('#btnOcFcc').addEventListener('click', async () => {
  const desktop = window.ditdahdeckNative?.buildFcc;
  if (!desktop && platform !== 'android') { flash('Building the FCC database needs the desktop or Android app', true); return; }
  if (!confirm(`Download the FCC amateur license file (about 170 MB) and build the offline callsign database? This takes a few minutes${platform === 'android' ? '; Wi-Fi is best, and keep DitDahDeck open until it finishes' : ''}.`)) return;
  const btn = $('#btnOcFcc') as HTMLButtonElement;
  btn.disabled = true; btn.textContent = 'Downloading…';
  // Say what's happening straight away: the first progress note only comes once a few MB have arrived.
  const note = (m: string) => { $('#ocNote').textContent = m; };
  note('Connecting to the FCC… (this takes a few minutes; the progress shows here)');
  let ok = false;
  try {
    let gz: Uint8Array;
    if (desktop) { window.ditdahdeckNative?.onFccProgress?.(note); gz = (await desktop()).gz; }
    else gz = await buildFccAndroid(note);
    note('Saving…');
    const n = await importOfflineText(await gunzipText(gz), 'FCC', note);
    flash(`Offline database ready: ${n.toLocaleString()} US callsigns`);
    ok = true;
  } catch (e) {
    // Keep the reason on screen (it used to be replaced at once by "No offline callsign database yet"), and in the
    // diagnostics.
    const why = errText(e).replace(/^FCC download failed:\s*/i, '');
    const msg = /not implemented|RigFcc/i.test(why) ? 'this version of DitDahDeck can\'t build it on the phone: update it, or import a database file saved on a computer' : why;
    note(`FCC download failed: ${msg}`);
    log('err', `FCC download failed: ${why}`);
    flash(`FCC download failed: ${msg}`, true);
  } finally {
    btn.disabled = false; btn.textContent = 'Download US database (FCC)';
    if (ok) void renderOfflineNote();
  }
});
$('#btnOcImport').addEventListener('click', () => inp('#fOc').click());
inp('#fOc').addEventListener('change', async (e) => {
  const f = (e.target as HTMLInputElement).files?.[0];
  (e.target as HTMLInputElement).value = '';
  if (!f) return;
  $('#ocNote').textContent = 'Reading…';
  try {
    const n = await importOfflineText(await gunzipText(new Uint8Array(await f.arrayBuffer())), 'imported file', (m) => { $('#ocNote').textContent = m; });
    flash(`Imported ${n.toLocaleString()} callsigns`);
  } catch (err) { flash(`Import failed: ${(err as Error).message}`, true); }
  void renderOfflineNote();
});
$('#btnOcExport').addEventListener('click', async () => {
  if (!(await offlineMeta())) { flash('No offline database to save yet', true); return; }
  $('#ocNote').textContent = 'Packing…';
  const gz = await gzipText(await exportOfflineText());
  const file = new File([gz as Uint8Array<ArrayBuffer>], `ditdahdeck-callsigns-${new Date().toISOString().slice(0, 10)}.txt.gz`, { type: 'application/gzip' });
  try { if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file] }); else { const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click(); } }
  catch { /* cancelled */ }
  void renderOfflineNote();
});
$('#btnOcClear').addEventListener('click', async () => {
  if (!confirm('Delete the offline callsign database from this device?')) return;
  await clearOffline(); void renderOfflineNote();
});
$('#btnScp').addEventListener('click', async () => {
  $('#scpNote').textContent = 'Downloading…';
  try {
    const r = await httpRequest('GET', 'https://www.supercheckpartial.com/MASTER.SCP');
    if (r.status !== 200) throw new Error(`HTTP ${r.status}`);
    const list = parseScp(r.text);
    if (list.length < 1000) throw new Error('unexpected file');
    await saveScp(list);
  } catch (e) { $('#scpNote').textContent = `Couldn't download: ${(e as Error).message}`; return; }
  void renderOfflineNote();
});

// ---- POTA parks: clear hunted, import/clear activated ----
const ACTIVATED_KEY = 'ditdahdeck.activatedParks.v1';
let importedActivated: Record<string, number> = (() => { try { return JSON.parse(localStorage.getItem(ACTIVATED_KEY) ?? '{}'); } catch { return {}; } })();
const renderActivatedNote = () => { $('#activatedNote').textContent = Object.keys(importedActivated).length ? `${Object.keys(importedActivated).length} activated parks imported` : ''; };
$('#btnActivated').addEventListener('click', () => inp('#fActivated').click());
inp('#fActivated').addEventListener('change', async (e) => {
  const f = (e.target as HTMLInputElement).files?.[0];
  (e.target as HTMLInputElement).value = '';
  if (!f) return;
  const parks = parseActivatedParks(await f.text());
  if (!Object.keys(parks).length) { flash('No park references found in that file', true); return; }
  importedActivated = parks;
  try { localStorage.setItem(ACTIVATED_KEY, JSON.stringify(parks)); } catch { /* full */ }
  renderActivatedNote();
  flash(`Imported ${Object.keys(parks).length} activated parks`);
});
$('#btnActivatedClear').addEventListener('click', () => {
  if (!Object.keys(importedActivated).length || !confirm('Clear the imported activated-parks list?')) return;
  importedActivated = {}; localStorage.removeItem(ACTIVATED_KEY); renderActivatedNote();
});
$('#btnHuntedClear').addEventListener('click', () => {
  if (!importedParks.length) { flash('No imported hunted parks to clear'); return; }
  if (!confirm(`Clear the ${importedParks.length} imported hunted parks? Parks in your log still count.`)) return;
  importedParks = []; localStorage.removeItem(HUNTED_KEY); huntedCache = null;
  $('#huntedNote').textContent = `${huntedParks().size} parks known as hunted`;
  renderSpots();
});

// ======================================================================
// Clock, polling, start
// ======================================================================
setInterval(() => {
  $('#utc').textContent = `${new Date().toISOString().slice(11, 19)}z`;
  syncLogBar();
  renderActStrip();
}, 1000);
setInterval(() => {
  if ((document.visibilityState === 'visible' || keepingRunning()) && Date.now() - lastSpotFetch >= (settings.spots.refreshSec ?? 60) * 1000 * (phone?.saver ? 3 : 1)) void refreshSpots();
  else if (spots.length) $('#spStatus').textContent = $('#spStatus').textContent!.replace(/· \d+[smh] ago/, `· ${spotstableUi.ageText(lastSpotFetch)} ago`);
}, 5_000);
if (platform === 'web' && 'serviceWorker' in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register('./sw.js').catch(() => undefined);
}

applyDisplay();
render(st);
renderMacros();
renderLog();
setRstDefaults(true);
void refreshSpots();

// ======================================================================
// First-run setup, diagnostics
// ======================================================================
const setup = initSetup({
  settings: () => settings, save: () => save(settings),
  applied: () => { ft8.applySettings(); render(st); updateQInfo(); renderActStrip(); },
  gridFromLocation: async () => { const loc = await settingsdialogUi.getLocation(); return loc ? latLonToGrid(loc.lat, loc.lon) : null; },
  findRadio: (note, ft817) => findMyRadio(note, ft817),
});
$('#btnSetupAgain').addEventListener('click', () => { ($('#dlgSettings') as HTMLDialogElement).close(); setup.open(); });
setTimeout(() => setup.maybeFirstRun(), 400);
{
  const sec = document.createElement('div');
  sec.innerHTML = `<h3>Diagnostics</h3>
    ${platform === 'android' ? `<div class="diagusb"><div class="row"><b>Radio's USB sound card</b><span class="hint">If the radio keys up but puts out no power from this device, its sound chip's own playback volume may be off or muted (a computer sets it; Android doesn't). Check reads it; Set to full unmutes it and turns it up. The radio's audio stops for a second and comes back.</span></div>
    <div class="row"><label>Use <select id="usbCardSel"><option value="">The first USB sound card</option></select></label><span class="hint">With two plugged in (the radio's own and a Digirig on its DATA jack, say), pick the one for the radio's audio.</span></div>
    <div class="row"><button type="button" class="sm" id="btnUsbVolCheck">Check</button><button type="button" class="sm" id="btnUsbVolSet">Set to full</button></div>
    <pre class="hint" id="usbVolOut" hidden style="white-space:pre-wrap"></pre></div>` : ''}
    ${platform !== 'web' ? `<div class="row"><button type="button" class="sm" id="btnClock" title="Compare this device's clock with the time from DitDahDeck's website (it's also checked at start-up and before FT8/FT4/JS8/WSPR transmit)">Check the clock</button><span class="hint">FT8, FT4, JS8 and WSPR need the clock within a second.</span></div>` : ''}
    <div class="row diagrep"><b>Bug reports</b></div>
    <div class="row"><button type="button" class="sm" id="btnDiagCopy" title="Copy the same report to paste into a GitHub issue or an email (passwords, keys and email addresses left out)">Copy diagnostics</button><button type="button" class="sm" id="btnDiag">Save diagnostics report…</button><button type="button" class="sm" id="btnDiagClear">Clear the error list</button><span class="hint" id="diagNote"></span></div>
    <div class="row"><label><span><input type="checkbox" id="sCrashOffer" /> When something goes wrong, offer to report it</span></label></div>
    <p class="hint">Off unless you turn it on. When DitDahDeck hits an error it shows a bar: <b>Report it</b> opens a new GitHub issue with the error filled in (no settings, keys or log), for you to read and submit; nothing is sent by itself.</p>
    <p class="hint">For bug reports: one text file with the app version, your radio and audio devices, recent errors, the CAT log and your settings, with passwords, API keys and email addresses taken out. Errors are only kept on this device; nothing is sent anywhere unless you send the file yourself.</p>`;
  settingsPane('field').append(...sec.children);
  const note = () => { const n = loadErrors().length; $('#diagNote').textContent = n ? `${n} error${n === 1 ? '' : 's'} recorded` : 'No errors recorded'; };
  note();
  $('#btnSettings').addEventListener('click', note);
  $('#btnDiagClear').addEventListener('click', () => { clearErrors(); note(); });
  // The error-report offer (off unless turned on): a bar once per error message per session.
  inp('#sCrashOffer').checked = !!settings.crashOffer;
  inp('#sCrashOffer').addEventListener('change', () => { settings.crashOffer = inp('#sCrashOffer').checked; save(settings); });
  const offered = new Set<string>();
  onAppError((e) => {
    if (!settings.crashOffer || offered.has(e.msg) || document.querySelector('.errbar')) return;
    offered.add(e.msg);
    const bar = document.createElement('div');
    bar.className = 'updbar errbar';
    bar.innerHTML = `<span>DitDahDeck hit an error: <span class="mono">${esc(e.msg.slice(0, 160))}</span>. Report it? A GitHub issue opens with the error filled in, for you to read and submit.</span><button type="button" class="sm primary" data-e="report">Report it</button><button type="button" class="sm" data-e="copy" title="The full diagnostics report (passwords, keys and email addresses left out)">Copy details</button><button type="button" class="sm" data-e="no">Not now</button>`;
    bar.addEventListener('click', async (ev) => {
      const k = (ev.target as HTMLElement).closest<HTMLElement>('[data-e]')?.dataset.e;
      if (!k) return;
      bar.remove();
      if (k === 'report') window.open(issueUrl(e, __APP_VERSION__, platform), '_blank', 'noopener');
      if (k === 'copy') { try { await navigator.clipboard.writeText(await buildDiag()); flash('Copied: paste it in your report'); } catch { flash('Couldn\'t copy', true); } }
    });
    document.body.append(bar);
  });
  const usbVol = async (set: boolean) => {
    const out = document.getElementById('usbVolOut');
    if (!out) return;
    out.hidden = false; out.textContent = set ? 'Setting…' : 'Reading…';
    try {
      const r = await usbSoundCardVolume(set, 1);
      out.textContent = `${r.device}\n${r.lines.join('\n')}`;
      log('info', `USB sound card ${set ? 'set' : 'checked'}: ${r.lines.join(' | ')}`);
    } catch (e) { out.textContent = (e as Error).message; log('err', `USB sound card: ${(e as Error).message}`); }
    // Android reconnects the card's audio driver after this: reopen the radio audio once it's back.
    setTimeout(() => void reopenRadioAudio().catch(() => undefined), 2500);
  };
  // Which USB sound card (Android, when there are several).
  const cardSel = document.getElementById('usbCardSel') as HTMLSelectElement | null;
  const fillCards = async () => {
    if (!cardSel) return;
    const cards = await usbSoundCards();
    const cur = settings.phone.usbCard;
    const list = [...cards];
    if (cur && !list.some((c) => c.address === cur.address)) list.push({ ...cur, name: `${cur.name} (not plugged in)` });
    cardSel.innerHTML = `<option value="">The first USB sound card</option>${list.map((c, i) => `<option value="${i}">${esc(c.name)} — ${esc(c.address.replace(/;/g, ', '))}</option>`).join('')}`;
    cardSel.value = cur ? String(list.findIndex((c) => c.address === cur.address)) : '';
    cardSel.onchange = async () => {
      const c = cardSel.value === '' ? undefined : list[Number(cardSel.value)];
      settings.phone.usbCard = c ? { address: c.address, name: c.name.replace(/ \(not plugged in\)$/, '') } : undefined;
      save(settings);
      await chooseUsbSoundCard(settings.phone.usbCard ?? null);
      void reopenRadioAudio().catch(() => undefined);
    };
  };
  if (cardSel) { $('#btnSettings').addEventListener('click', () => void fillCards()); void fillCards(); }
  document.getElementById('btnUsbVolCheck')?.addEventListener('click', () => void usbVol(false));
  document.getElementById('btnUsbVolSet')?.addEventListener('click', () => void usbVol(true));
  const buildDiag = async () => {
    let audio = { inputs: [] as string[], outputs: [] as string[], notes: [...audioNotes] };
    try { const a = await listAudioDevices(); audio = { ...audio, inputs: a.inputs.map((x) => x.label), outputs: a.outputs.map((x) => x.label) }; } catch { /* no permission */ }
    const u = await usbAudioInfo();
    if (u) {
      const h = hubState() as { open: boolean; native?: boolean };
      audio.outputs.push(`[Android: USB sound card in ${u.usbIn ? 'yes' : 'no'}, out ${u.usbOut ? 'yes' : 'no'}${u.name ? ` (${u.name})` : ''}; radio audio ${h.open ? (h.native ? 'through Android' : 'through the web engine') : 'not open'}]`);
    }
    const text = diagReport({
      version: __APP_VERSION__, build: typeof __APP_BUILD__ === 'string' ? __APP_BUILD__ : undefined, platform, userAgent: navigator.userAgent, settings, radio: { ...st, rig: settings.rig },
      audio, catLog: [...consoleEl.children].map((x) => x.textContent ?? ''), qsoCount: qsos.length, importedCount: history.qsos.length,
    });
    return text;
  };
  document.getElementById('btnClock')?.addEventListener('click', () => void checkClock(true));
  $('#btnDiagCopy').addEventListener('click', async (e) => {
    const b = e.currentTarget as HTMLButtonElement;
    const say = (t: string) => { b.textContent = t; setTimeout(() => { b.textContent = 'Copy diagnostics'; }, 2500); };
    try { await navigator.clipboard.writeText(await buildDiag()); say('Copied: paste it in your report'); } catch { say('Couldn\'t copy'); }
  });
  $('#btnDiag').addEventListener('click', async () => {
    const text = await buildDiag();
    const name = `ditdahdeck-diagnostics-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.txt`;
    const nat = platform === 'electron' ? window.ditdahdeckNative : undefined;
    if (nat?.saveTextAs) { const p = await nat.saveTextAs(name, text); if (p) flash(`Saved ${p}`); }
    else await uploadsuiUi.saveFiles([{ name, text }]);
  });
}

if (new URLSearchParams(location.search).has('demo')) (window as unknown as { __audioHub?: unknown }).__audioHub = hubState;
// Tests put made-up spots in the list (they never reach a spot service).
if (new URLSearchParams(location.search).has('demo')) (window as unknown as { __setSpots?: unknown }).__setSpots = (list: Spot[]) => { spots = list; renderSpots(); };
// Development (?demo): Q65 and MSK144 round trips in the browser (the Q65 codec is WebAssembly).
if (new URLSearchParams(location.search).has('demo')) (window as unknown as { __wsjtSelfTest?: unknown }).__wsjtSelfTest = async () => {
  const { q65Wave, decodeQ65 } = await import('./digi/wsjt/q65');
  const { msk144Wave, decodeMsk144 } = await import('./digi/wsjt/msk144');
  const q = (await q65Wave('CQ K7STY DM43', 30, 0, 12000, 1200))!, x = new Float32Array(360000);
  for (let i = 0; i < q.length; i++) x[6000 + i] = 3000 * q[i];
  for (let i = 0; i < x.length; i++) x[i] += 3000 * (Math.random() - 0.5);
  const m = msk144Wave('CQ K7STY DM43', 2, 12000, 1500)!, y = new Float32Array(m.length);
  for (let i = 0; i < m.length; i++) y[i] = 3000 * m[i] + 1000 * (Math.random() - 0.5);
  return { q65: (await decodeQ65(x, { period: 30, sub: 0, rxHz: 1200, tol: 100, depth: 1 })).map((d) => d.msg), msk: decodeMsk144(y).map((d) => d.msg) };
};

// ---- Offline maps: saved areas, kept tiles and clear (Settings → Advanced → Offline (field) use) ----
{
  const note = async () => {
    renderSavedAreas($('#offAreas'), () => { void note(); drawSavedAreas(); });
    const st2 = await tileCacheStats().catch(() => null);
    $('#tileNote').textContent = st2 ? `Map files kept on this device, including places you've viewed: ${st2.count} (${(st2.bytes / 1e6).toFixed(1)} MB). They're used when there's no signal.` : 'This device can\'t keep map tiles.';
  };
  $('#btnSettings').addEventListener('click', () => void note());
  $('#btnTileClear').addEventListener('click', async () => { if (!confirm('Delete all maps kept on this device, including maps saved for offline? Maps will need a signal until you view or save them again.')) return; await clearTileCache(); forgetAllAreas(); void note(); drawSavedAreas(); });
}

// ---- Tuning and power per mode (Settings → Radio) ----
{
  const box = document.createElement('div');
  settingsPane('radio').append(box);
  rigAuto.bind(box);
  $('#btnSettings').addEventListener('click', () => rigAuto.bind(box));
  $('#sRig').addEventListener('change', () => rigAuto.bind(box, ($('#sRig') as HTMLSelectElement).value, true));
}

// ---- Settings window layout (after every part of the form is in place) ----
settingsNav = buildSettingsNav(settingsdialogUi.dlg, {
  onPage: (id) => { if (settings.settingsTab !== id) { settings.settingsTab = id; save(settings); } },
  onReset: (sec) => resetSettingsSection(sec),
});
$('#f8Gear').replaceWith($('#f8Gear').cloneNode(true));
$('#f8Gear').addEventListener('click', () => { $('#btnSettings').click(); settingsNav?.goTo('digital'); });
// ---- CW practice: record QSOs from the decoder, practise copying or one side of a QSO (nothing transmits) ----
// The practice window (and its audio code) loads the first time it's used.
let practiceP: Promise<{ open(id?: string): Promise<void> | void; saveRecording(r: import('./ui/practice').PracticeRec): Promise<void> }> | null = null;
const practiceMod = () => import('./ui/practice');
const getPractice = () => (practiceP ??= practiceMod().then((m) => m.initPractice({
  settings: () => (settings.cwPractice ??= m.defaultPractice()),
  save: () => save(settings), myCall: () => settings.myCall, flash,
  paletteId: () => settings.ft8.wfPalette ?? 'classic',
  keyer: () => keyerS(),
  openKeyerSettings: () => openSettings('radio', 'cw-keyer'),
  logContacts: () => qsos.slice(-500).filter((q) => q.call).map((q) => ({ call: q.call, name: q.name, st: q.state, park: q.theirRef?.split(',').map((r) => r.trim()).find((r) => isPotaRef(r.toUpperCase())), rst: q.rstSent, mode: q.mode })),
})));
$('#btnCwPractice').addEventListener('click', async () => void (await getPractice()).open());
let cwRecTimer: ReturnType<typeof setInterval> | undefined;
$('#cwRec').addEventListener('click', async () => {
  const b = $('#cwRec');
  if (!cwRecorder) {
    if (!settings.cwDecode.on) $('#cwRxPause').click(); // the decoder has to be listening
    cwRecorder = new (await practiceMod()).CwRecorder();
    b.classList.add('on');
    const tick = () => { const s = Math.floor(cwRecorder?.seconds ?? 0); b.innerHTML = `${icon('stop')} ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; if (s >= 20 * 60) b.click(); };
    tick(); cwRecTimer = setInterval(tick, 500);
    flash('Recording the CW you hear (press ■ to stop)');
    return;
  }
  clearInterval(cwRecTimer);
  const rec = cwRecorder.finish(st.freqHz);
  cwRecorder = null;
  b.classList.remove('on'); b.innerHTML = `${icon('rec')} Rec`;
  if (!rec.overs.length) { flash('Nothing was decoded, so the recording wasn\'t kept', true); return; }
  try { const pr = await getPractice(); await pr.saveRecording(rec); flash(`Saved for CW practice: ${rec.title}`); void pr.open(rec.id); }
  catch (e) { flash(`Couldn't save the recording: ${(e as Error).message}`, true); }
});
$('#phBtPick').addEventListener('click', async () => {
  try { await pickBluetooth(true); inp('#phBt').checked = true; settings.phone.useBluetooth = true; save(settings); fillSettingsForm(); flash(`Bluetooth adapter: ${settings.phone.btName}. Connect to use it.`); }
  catch (e) { if ((e as Error).name !== 'NotFoundError') flash((e as Error).message, true); }
});
$('#btnCwSettings').addEventListener('click', () => { $('#btnSettings').click(); settingsNav?.goTo('radio', 'cw-keying'); });

// ======================================================================
// Phone (Android): keep running, never leave the radio keyed, Back, shortcuts, opened files, tabs…
// ======================================================================
function unkeyAll(): Promise<void> {
  try { ft8.haltTx(); } catch { /* not running */ }
  try { strip.stopTx(); } catch { /* not running */ }
  ($('#btnCwStop') as HTMLButtonElement).click();
  ($('#vkStop') as HTMLButtonElement).click();
  return st.tx || st.connected ? setPtt(false).then(() => undefined, () => undefined) : Promise.resolve();
}
/** Android Back: close the top window or menu, then go back a screen. False when there's nowhere left to go back. */
function phoneBack(): boolean {
  const open = [...document.querySelectorAll<HTMLDialogElement>('dialog[open]')];
  if (open.length) { open[open.length - 1].close(); return true; }
  const menu = [...document.querySelectorAll<HTMLElement>('.pmenu, .fmenu, .lookmenu, .menu')].find((m) => !m.hidden && m.offsetParent !== null);
  if (menu) { menu.hidden = true; return true; }
  if ($('#shell').classList.contains('actmode')) { returnFromAct(); return true; }
  if (settings.ft8Mode) { setFt8Mode(false); return true; }
  if (pane() !== 'none' && window.matchMedia('(max-width: 700px)').matches) { setPane(pane()); return true; }
  if (activationLabel(settings) || st.connected) {
    // Leaving mid-activation or connected: keep going in the background (Android moves the app back) — say so.
    flash(keepingRunning() ? 'Still running in the background (see the notification).' : 'DitDahDeck is in the background.');
  }
  return false;
}
// ---- Download your log from QRZ Logbook, LoTW and Club Log into the imported logs (src/ui/pullbooks.ts) ----
$('#btnPullBooks').addEventListener('click', () => openPullBooks({
  settings: () => settings, platform: () => platform, qsos: () => qsos, history: () => history,
  changed: () => { wbIndex = null; renderLog(); updateQInfo(); },
}));

async function importAdifText(name: string, text: string) {
  try {
    const recs = parseAdif(text).map(adifToQso).filter((q): q is Qso => !!q);
    if (!recs.length) { flash(`${name} has no QSOs DitDahDeck can read (is it an ADIF file?).`, true); return; }
    const added = await addToHistory(history, recs, name);
    wbIndex = null; renderLog(); updateQInfo();
    flash(`Imported ${name}: ${added} new QSO${added === 1 ? '' : 's'} of ${recs.length}.`);
  } catch (e) { flash(`Couldn't import ${name}: ${(e as Error).message}`, true); }
}
phone = initPhone({
  settings: () => settings.phone,
  save: () => save(settings),
  unkey: unkeyAll,
  transmitting: () => !!st.tx,
  status: () => ({
    connected: st.connected, rig: rigInfo(settings.rig).label, freqHz: st.connected ? st.freqHz : 0, mode: st.mode,
    activating: activationLabel(settings), count: activationQsos().length, goal: actGoal(), digital: !!settings.ft8Mode,
    listening: ft8.running, spots: spots.length, logShown: logShown(),
  }),
  spotMe: () => ($('#btnSpotMe') as HTMLButtonElement).click(),
  openSpots: () => { if ($('#shell').classList.contains('actmode')) setActMode(false); if (settings.ft8Mode) setFt8Mode(false); if (pane() !== 'none' && window.matchMedia('(max-width: 700px)').matches) setPane(pane()); },
  openActivate: () => { if (!$('#shell').classList.contains('actmode')) setActMode(true); },
  openDigital: () => { if ($('#shell').classList.contains('actmode')) setActMode(false); if (!settings.ft8Mode) setFt8Mode(true); },
  digitalTop: () => digiNav.toTop(),
  openLog: () => { if ($('#shell').classList.contains('actmode')) setActMode(false); if (settings.ft8Mode) setFt8Mode(false); if (!logShown()) setPane('log'); },
  importAdif: (name, text) => void importAdifText(name, text),
  back: phoneBack,
  refreshSpots: () => void refreshSpots(),
  nextContest: () => {
    const now = new Date();
    const next = entriesBetween(now, new Date(now.getTime() + 21 * 86_400_000), settings.events).find((e) => (e.kind === 'contest' || e.kind === 'event') && e.end > now);
    return next ? `${next.start <= now ? 'On now' : `Next ${next.start.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`}: ${next.name}` : '';
  },
  flash, log,
  tune: (dir) => void tuneBy(dir * step),
  ptt: (on) => { if (!st.connected) return; if (on && bgDigi) { haltBgDigiForTx(); return; } void setPtt(on); }, // headset / volume-key PTT
  connected: () => !!st.connected,
  // Plugged in: connect, unless DitDahDeck is already reconnecting to it.
  connectUsb: () => { if (!st.connected && !radioconnectUi.reconnecting && !settings.phone.useBluetooth) void connectRadio(false); },
});

$('#phBattBtn').addEventListener('click', () => { void askBatteryExempt(); setTimeout(fillSettingsForm, 4000); });

// ---------- Desktop: menu bar, shortcuts, Dock, notifications, quit safety (src/desktop.ts) ----------
/** The keyboard is in a text box (where ⌘↑ / ⌘↓ / ⌘[ / ⌘] are the text's own keys). */
function inText(): boolean {
  const t = document.activeElement as HTMLElement | null;
  if (!t) return false;
  if (t instanceof HTMLInputElement) return !['checkbox', 'radio', 'range', 'button', 'submit', 'color', 'file'].includes(t.type);
  return !!t.closest('textarea, [contenteditable]');
}
/** ⌘↓ / ⌘↑ in a text box: to the end / start of its text (what the key would have done without the menu). */
function textEnd(end: boolean): boolean {
  const t = document.activeElement as HTMLInputElement | HTMLTextAreaElement | null;
  if (t && typeof t.setSelectionRange === 'function') { const n = end ? t.value.length : 0; try { t.setSelectionRange(n, n); } catch { /* not a text type */ } }
  return true;
}
/** Next or previous spot in the list as shown, tuning to it. */
function stepSpot(dir: number): boolean {
  const rows = [...document.querySelectorAll<HTMLElement>('#spotRows tr[data-spot]')];
  if (!rows.length) return false;
  const i = rows.findIndex((r) => r.dataset.spot === selectedSpot?.id);
  const next = rows[Math.max(0, Math.min(rows.length - 1, i < 0 ? 0 : i + dir))];
  const sp = spots.find((x) => x.id === next.dataset.spot);
  if (!sp) return false;
  next.scrollIntoView({ block: 'nearest' });
  void tuneToSpot(sp);
  return true;
}
function stepBand(dir: number): boolean {
  const sel = $('#rigBand') as HTMLSelectElement;
  const opts = [...sel.options].filter((o) => o.value);
  const i = opts.findIndex((o) => o.value === sel.value);
  const n = opts[i < 0 ? 0 : i + dir];
  if (!n || !st.connected) return false;
  sel.value = n.value; sel.dispatchEvent(new Event('change'));
  return true;
}
const click = (id: string) => { const b = document.getElementById(id) as HTMLButtonElement | null; if (!b || b.disabled) return false; b.click(); return true; };
const showView = (v: 'spots' | 'map' | 'log' | 'cal' | 'wf' | 'act' | 'digi') => {
  const act = $('#shell').classList.contains('actmode');
  if (v === 'act') { if (!act) setActMode(true); return true; }
  if (act) setActMode(false);
  if (v === 'digi') { if (!settings.ft8Mode) setFt8Mode(true); return true; }
  if (settings.ft8Mode) setFt8Mode(false);
  if (v === 'cal') return click('btnCal');
  if (v === 'wf') return click('btnWf');
  if (v === 'spots') { if (pane() !== 'none') setPane(pane()); return true; }
  if (v === 'map') { if (pane() !== 'map') setPane('map'); return true; }
  if (v === 'log') { if (!logShown()) setPane('log'); return true; }
  return false;
};
const desktop = initDesktop({
  unkeyAll,
  status: () => ({
    connected: !!st.connected, transmitting: !!st.tx, decoding: ft8.running, freqHz: st.connected ? st.freqHz : 0, mode: st.mode,
    activating: activationLabel(settings), count: activationQsos().length, canSpot: !!activationLabel(settings) && !!st.connected,
  }),
  act: (a) => {
    switch (a) {
      case 'settings': return click('btnSettings');
      case 'connect': return click('btnConnect');
      case 'import': return click('btnImport');
      case 'export': return click('btnExport');
      case 'cabrillo': return click('btnExportCab');
      case 'actfiles': return click('btnPotaFiles');
      case 'backup': void uploadsuiUi.backupUi.runNow(); return true;
      case 'undo': {
        // In a text box ⌘Z undoes typing; elsewhere it undoes the last change to the log.
        const t = document.activeElement as HTMLElement | null;
        if (t?.closest('input, textarea, [contenteditable]')) { document.execCommand('undo'); return true; }
        void undoLast(); return true;
      }
      case 'find': { const f = inp('#fCall'); if (settings.ft8Mode) setFt8Mode(false); f.focus(); f.select(); return true; }
      case 'focus-call': { if (settings.ft8Mode) setFt8Mode(false); const c = inp('#qCall'); c.focus(); c.select(); return true; }
      case 'log': return click('btnLog');
      case 'spotme': return click('btnSpotMe');
      case 'keypad': openKeypad(); return !!st.connected;
      // In a text box these keys belong to the text (⌘↑ / ⌘↓ move to the start / end): they mustn't retune the radio
      // while you type a macro, a note or a comment.
      case 'band-up': return inText() ? true : stepBand(1);
      case 'band-down': return inText() ? true : stepBand(-1);
      case 'next-spot': return inText() ? textEnd(true) : stepSpot(1);
      case 'prev-spot': return inText() ? textEnd(false) : stepSpot(-1);
      case 'view-spots': return showView('spots');
      case 'view-map': return showView('map');
      case 'view-log': return showView('log');
      case 'view-cal': return showView('cal');
      case 'view-wf': return showView('wf');
      case 'view-act': return showView('act');
      case 'view-digi': return showView('digi');
      // SSB and CW: the same as clicking them at the top (the radio's mode and frequency, the spot filter, the screen).
      case 'view-ssb': case 'view-cw': {
        const el = document.querySelector<HTMLInputElement>(`#opSwitch input[value=${a === 'view-ssb' ? 'ssb' : 'cw'}]`);
        if (!el) return false;
        if ($('#shell').classList.contains('actmode')) setActMode(false);
        el.click(); return true;
      }
      case 'sunlight': return click('btnField');
      case 'howto': void openUrl('https://github.com/ivanemoore/ditdahdeck/blob/main/docs/HOWTO.md'); return true;
      case 'check-updates': void updateCheck(true); return true;
      case 'unkey': void unkeyAll(); return true;
      case 'shortcuts': desktop.shortcuts(); return true;
      case 'about': desktop.about(); return true;
      default: return false;
    }
  },
  importAdif: (name, text) => void importAdifText(name, text),
  tuneSpot: (id) => { const sp = spots.find((x) => x.id === id); if (sp) void tuneToSpot(sp); else flash('That spot has gone', true); },
  showSpot: (id) => { showView('spots'); const r = document.querySelector<HTMLElement>(`#spotRows tr[data-spot="${CSS.escape(id)}"]`); r?.scrollIntoView({ block: 'center' }); r?.classList.add('flashrow'); setTimeout(() => r?.classList.remove('flashrow'), 2500); },
  version: __APP_VERSION__, flash,
  menuBarOn: () => !!settings.desktop.menuBar,
  keys: () => settings.shortcuts,
  saveKeys: (m) => { settings.shortcuts = Object.keys(m).length ? m : undefined; save(settings); },
  openDiagnostics: () => { click('btnSettings'); settingsPane('field').scrollIntoView(); setTimeout(() => document.getElementById('btnDiag')?.scrollIntoView({ block: 'center' }), 200); },
});
document.addEventListener('ddd-shortcuts', () => desktop.shortcuts());
window.matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => { if (settings.theme.id === 'system') applyDisplay(); });

// The Mac checks (radio port, microphone, TQSL): once after setup, and any time from Settings → Display → Desktop app.
async function showMacChecks(force: boolean) {
  if (platform !== 'electron' || (!force && settings.desktop.checked) || !settings.setupDone) return;
  const list = await macChecks();
  if (!list.length) return;
  settings.desktop.checked = true; save(settings);
  showChecks(list, () => void showMacChecks(true));
}
setTimeout(() => void showMacChecks(false), 3000);
$('#mcCheck').addEventListener('click', () => void showMacChecks(true));
// After a crash: offer the diagnostics report (crash details stay on this Mac).
setTimeout(() => void crashNotice((c) => noteError('crash', `The app's page stopped (${c.reason}, code ${c.exitCode}) at ${c.at} in ${c.version}`), () => document.getElementById('btnDiag')?.click()), 5000);

// ---------- Anonymous usage reports (src/ui/startnotices.ts) ----------
initStartupNotices({ settings: () => settings, save: () => save(settings), qsos: () => qsos, platform, version: __APP_VERSION__ });

// ---------- "A newer version is out" (src/ui/updatebar.ts) ----------
const updateCheck = (manual = false) => checkUpdates(manual, { enabled: () => platform !== 'web' && settings.phone.updateCheck, version: __APP_VERSION__, flash });
// Just updated: say so once, with a link to what's new (not in automated browsers, where it would be in the way).
if (!navigator.webdriver) { const existing = !!settings.setupDone || !!settings.myCall; setTimeout(() => noticeUpdated(__APP_VERSION__, existing), 4000); }
setTimeout(() => void updateCheck(), 30_000);
setInterval(() => void updateCheck(), 12 * 3600_000);

/** Opening Activate with nothing set on a phone: look up what's nearby and offer it (once every 20 minutes). */
let nearbyAt = 0;
async function suggestNearby() {
  if (!settings.phone.nearbyOnActivate || activeRefs(settings).length || Date.now() - nearbyAt < 20 * 60_000) return;
  if (!isAndroid() && !window.matchMedia('(max-width: 700px)').matches) return;
  nearbyAt = Date.now();
  const host = $('#avSetup');
  let box = document.getElementById('avNearby');
  if (!box) { box = document.createElement('div'); box.id = 'avNearby'; box.className = 'avnearby'; host.prepend(box); }
  box.innerHTML = `<span class="hint">${icon('pin')} Looking for places to activate near you…</span>`;
  try {
    const loc = navigator.geolocation ? await new Promise<GeolocationPosition | null>((res) => navigator.geolocation.getCurrentPosition(res, () => res(null), { timeout: 15_000, maximumAge: 5 * 60_000 })) : null;
    if (!loc) { box.remove(); return; }
    const found = (await nearbyRefs(loc.coords.latitude, loc.coords.longitude, SIGS)).slice(0, 4);
    if (!found.length || activeRefs(settings).length) { box.remove(); return; }
    box.innerHTML = `<b>Near you</b>${found.map((r) => `<span class="nb"><span class="sb" style="--c:${SIG_COLORS[r.sig] ?? '#8b9bab'}">${esc(r.sig)}</span> ${esc(r.ref)} ${esc(r.name)} <span class="hint">${settingsdialogUi.fmtNear(r.distM)}${r.likely ? ' · likely here' : ''}</span></span>`).join('')}
      <button type="button" class="sm" id="avNearPick">${icon('pin')} Choose…</button> <button type="button" class="sm icob" id="avNearX" aria-label="Dismiss" title="Dismiss">${icon('x')}</button>`;
    box.querySelector('#avNearPick')?.addEventListener('click', () => { box?.remove(); actView.showTab('near'); });
    box.querySelector('#avNearX')?.addEventListener('click', () => box?.remove());
  } catch { box.remove(); }
}

document.addEventListener('ddd-contest', () => renderSpots()); // contest on or off, or another contest: dupe and multiplier colours

// The CQ Program box while an FT8/FT4 contest is on: it shows the contest's word (PDC, RU, TEST) and typing in it
// changes the contest's CQ; your own word (POTA…) comes back when contest mode goes off.
let cqBoxContest = false;
function syncCqWordBox() {
  const box = document.getElementById('f8CqWord') as HTMLInputElement | null;
  if (!box) return;
  const on = !!ft8Contest();
  if (on) {
    box.value = ft8ContestWord(settings.cwContest); box.placeholder = 'TEST';
    box.title = `Contest mode (${settings.cwContest?.name || 'contest'}): your CQ is CQ ${box.value}. Change it here; your own word comes back when contest mode is off.`;
  } else if (cqBoxContest) {
    box.value = settings.ft8.cqMod; box.placeholder = 'POTA'; box.title = '';
  }
  box.classList.toggle('contest', on);
  cqBoxContest = on;
}
// Typing in the box during a contest: the contest's CQ, not your own word (ahead of the panel's own handler).
document.addEventListener('change', (e) => {
  const box = e.target as HTMLInputElement;
  if (box?.id !== 'f8CqWord' || !ft8Contest() || !settings.cwContest) return;
  e.stopImmediatePropagation();
  settings.cwContest.cq = box.value.trim().toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4) || 'TEST';
  save(settings);
  box.value = settings.cwContest.cq;
  cwstripUi.contest.renderContest();
}, true);
document.addEventListener('ddd-contest', syncCqWordBox);
document.addEventListener('ddd-contest-cq', syncCqWordBox);
setTimeout(syncCqWordBox, 0);
