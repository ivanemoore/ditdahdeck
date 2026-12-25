import './migrate';   // first: moves data saved under the old RigDeck name
// DitDahDeck UI — one screen: rig bar (top), spots table + optional map (middle), CW strip and log bar (bottom).
import './styles.css';
import { icon } from './ui/icons';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { BANDS, bandOf, CW_SEGMENTS, FT4_FREQS, FT8_FREQS, inPhoneSegment, otherFreqs } from './bands';
import { cwDurationMs, Ft710 } from './radio/ft710';
import { G90, isXiegu, XIEGU_MODELS, type XieguModelId } from './radio/g90';
import { Ft817 } from './radio/ft817';
import { detectRadio, type PortToProbe } from './radio/detect';
import { SimFt817Transport } from './transport/sim-ft817';
import { isYaesuNew, yaesuModel } from './radio/yaesu-models';
import { SimG90Transport } from './transport/sim-g90';
import { Qmx } from './radio/qmx';
import { TrUsdx } from './radio/trusdx';
import { defaultManualRig, ManualRadio } from './radio/manual';
import { SimTrUsdxTransport } from './transport/sim-trusdx';
import { SimQmxTransport } from './transport/sim-qmx';
import type { Mode, Radio, RadioState, RigControl, Transport } from './radio/types';
import { emptyState } from './radio/types';
import { SimFt710Transport } from './transport/sim-ft710';
import { defaultCwKeyer, defaults, defaultTuning, expandMacro, load, onSettingsSaved, save, settingsLoadNote, rigInfo, type CwKeyerSettings, type RigModel, type RigProfile, type Settings } from './settings';
import { AndroidKeyPort, AndroidUsbTransport, TcpTransport, WebSerialKeyPort, WebSerialTransport, canSendUdp, listUsbSerial, pickSerial, platform, serialSupported, setUsbChooser, usbKey, usbLabel } from './platform';
import { adifMode, defaultRst, loadFullLog, loadLog, logLoadReport, newId, onLogSaved, saveLog, toAdifFile, type Qso } from './log/qso';
import { theirActsOf, backfillDistance, dateRange, dayLabel, findDuplicates, groupByDay, matchesFilter, programsIn, qsoLatLon, qsoMiles, type LogFilter } from './log/logview';
import { WsjtxBroadcaster } from './net/udplog';
import { adifToQso, parseAdif } from './log/adif';
import { addToHistory, clearHistory, loadHistory, onHistorySaved, saveHistory, type History } from './log/history';
import { openPullBooks } from './ui/pullbooks';
import { COMMENT_PROGRAMS, DATA_MODES, filterSpots, hotaSource, modeClass, modeKey, NOT_A_MODE, potaSource, PROGRAMS, rigModeForSpot, SPOT_ONLY_PROGRAMS, SpotholeFeed, type Spot } from './spots/spots';
import { flushQueue, queuedSpots, queueFailed, routeFor, sendSelfSpots, type SelfSpot, type SpotResult } from './spots/selfspot';
import { isRecording, loadClip, playClip, saveClip, startRecording, stopClip, stopRecording } from './voice';
import { cachedRef, lookupRef, nearbyRefs, normGrid, offlineRefSets, saveRefsForOffline, searchRefs, type NearbyRef, type RefInfo } from './spots/refs';
import { isFt817Family, isIcom, isNetRig, NET_PORTS } from './settings';
import { Icom, icomModel } from './radio/icom';
import { RigctldRadio } from './radio/rigctld';
import { FlrigRadio } from './radio/flrig';
import { activeRefs, activationLabel, defaultLogView, defaultPtt, defaultSerialLines, lineStates, LOG_COLUMNS, methodLine } from './settings';
import { setAudioRate, setAudioLog } from './audiorate';
import { baseCall, lookupCall, PROVIDERS, clearCallbookSession, type CallInfo, type Provider } from './lookup/callbook';
import { initFt8, type Ft8Contact } from './ft8/panel';
import { guessRadioDevice, listAudioDevices } from './ft8/engine';
import { renderBandMap } from './bandmap';
import { applyCvdColors, applyFieldColors, applyTheme, CVD_COLORS, THEMES } from './themes';
import { applyLayout, defaultLayout, enableEditing, tagLayout } from './layout';
import { clublogInsert, eqslInsert, isUploaded, lotwAdif, markUploaded, qrzInsert, tqslOk, TQSL_CODES, wrlCheck, wrlInsert, wrlLogbooks, type UploadTarget } from './net/uploads';
import { contestQsos, entriesBetween, splitSeriesEvents, type CalEntry } from './calendar';
import { askBatteryExempt, batteryExempt, BluetoothTransport, isAndroid, keepingRunning, listBluetooth, notify as phoneNotify, openUrl, shareFiles, systemColors, vibrate, type SystemColors } from './android';
import { initActUploads, groupKey } from './ui/actuploads';
import { initStartupNotices } from './ui/startnotices';
import { initEventsEditor } from './ui/eventseditor';
import { crashNotice, desktopNotify, desktopOsName, initDesktop, macChecks, showChecks } from './desktop';
import { showKeypad } from './ui/keypad';
import { saveFiles as saveFilesNow, type SaveFile } from './ui/savefiles';
import { checkUpdates } from './ui/updatebar';
import { initPhone } from './ui/phone';
import { eventsFor, isActive, newEvent, progress, progressLabel, stillNeeds, upgradeEvents, type EventDef } from './events';
import { applyHide, defaultHide, hideCount, isActivator, isPotaRef, type HideCtx, type WorkedScope } from './spots/hide';
import { playSound, type SoundId } from './sounds';
import { LineKeyer, type KeyLine, type KeyPort } from './cwkey';
import { webSerialSupported } from './transport/webserial';
import { COLOR_CATS, colorsWithDefaults, type ColorKey, type ColorRule } from './ft8/colors';
import { CwDecoder } from './digi/cwdecode';
import { QsoForm, type QsoFields, type QsoFormDeps } from './ui/qsoform';
import { ActivateView } from './activate';
import { checkPartial, clearOffline, exportOfflineText, gunzipText, gzipText, importOfflineText, loadScp, lookupOffline, offlineMeta, parseScp, saveScp, scpDate, scpSize } from './callsigns';
import { httpGetText, tqslLocations, tqslSign, udpListen, watchAndroidUsb } from './platform';
import { UndoStack } from './log/undo';
import type { initPlanner } from './ui/planner';
import type { initTripPlanner } from './ui/tripplanner';
import { initGoals } from './ui/goalsui';
import { speak, spotSpeech } from './speak';
import { initQslNeed } from './ui/qslneedui';
import { bandColor, isFresh, isHot, noteFirstSeen } from './spots/hot';
import { initLocation } from './ui/location';
import { initHeard } from './ui/heard';
import { eqslConf, isEqslConfirmed, isLotwConfirmed, lotwConf, pullEqsl, pullLotw, reloadConf } from './net/confirm';
import { initSync } from './sync/engine';
import { initSyncUi } from './ui/syncui';
import { initProp } from './ui/prop';
import { nightPolygon, sunElevation } from './solar';
import { parseJs8, parseWsjtx } from './net/companion';
import { computeAwards, gridBounds, US_STATES, type ModeClass } from './awards';
import { activationFile, activationGroups, activationOutings, ACT_GOALS as FILE_GOALS, type ActGroup } from './actfiles';
import { Alerter, alertReason, notify, parseActivatedParks, parseParkList, reasonKind } from './alerts';
import { PskReporter } from './net/pskreporter';
import { parse as parseFt8 } from './ft8/messages';
import { dxccOf, loadDxcc } from './dxcc';
import { httpGetJson, httpRequest, udpSend } from './platform';
import { bearing, distanceMiles, greatCircle, gridToLatLon, latLonToGrid, sameGrid } from './geo';
import { fmtDist, toUnit, unitMetres } from './units';
import { addSplitter, clamp } from './ui/splitter';
import { initBackup } from './ui/backup';
import { buildSettingsNav, type SettingsNav } from './ui/settingsnav';
import { buildSummary, initSummary, type ActSummary } from './ui/actsummary';
import { cwHelp, showHelp, ssbHelp } from './ui/help';
import { Sidetone } from './cw/sidetone';
import type { CwRecorder } from './ui/practice';
import { initRigAuto, opModeKey } from './rigauto';
import { clearTileCache, tileCacheStats } from './maptiles';
import { addBasemap, setMapStyle, type Basemap } from './basemap';
import { renderSavedAreas, saveOffline, type OfflineDeps } from './ui/offlineui';
import { areaBounds, forgetAllAreas, pruneAreas, savedAreas, type MapStyle } from './offlinemaps';
import { spottedHamSource } from './spots/spottedham';
import { initDigiStrip, radioAudioDevice } from './ui/digistrip';
import { hubState, reopen as reopenRadioAudio, setHubLog, useRadioAudio, type AudioUse } from './audiohub';
import { audioNotes, chooseUsbSoundCard, setNativeAudioLog, usbAudioInfo, usbSoundCards, usbSoundCardVolume } from './nativeaudio';
import { appHtml, RIG_MODES, type Pane } from './ui/markup';
import { initSetup } from './ui/setup';
import { captureErrors, clearErrors, diagReport, loadErrors, noteError } from './diag';
import { openCallCard as openCallCardUi } from './ui/callcard';
import type { StatsDeps } from './ui/stats';
import { initSpotsTable } from './ui/spotstable';
import { initMapPane } from './ui/mappane';
import { initLogbookPane } from './ui/logbookpane';
import { initSettingsDialog } from './ui/settingsdialog';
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
  PARC: '#2ec4b6', DTMBA: '#e76f51', JCC: '#f4a6c0', DFCF: '#a8dadc', IIA: '#48cae4', DXpedition: '#ff595e', QRP: '#ffca3a', Satellite: '#8ac926', Contest: '#f15bb5',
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
function log(dir: string, text: string) {
  const line = document.createElement('div');
  line.className = dir;
  line.textContent = `${new Date().toISOString().slice(11, 19)} ${dir === 'tx' ? '→' : dir === 'rx' ? '←' : '•'} ${text}`;
  consoleEl.append(line);
  while (consoleEl.childElementCount > 300) consoleEl.firstElementChild!.remove();
  if (dir === 'err') { flash(text, true); noteError('app', text); }
}
captureErrors();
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
  b.title = `Undo: ${e.label} (Cmd/Ctrl+Z)`;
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
  setFrequency: (hz) => void radio?.setFrequency(hz).catch((e: Error) => log('err', e.message)),
  bands: () => [...($('#rigBand') as HTMLSelectElement).options].map((o) => o.value).filter(Boolean),
  pickBand: (b) => { const sel = $('#rigBand') as HTMLSelectElement; sel.value = b; sel.dispatchEvent(new Event('change')); },
  tap: () => { if (settings.phone.haptics && isAndroid()) phone?.buzz('log'); },
});
function renderFreq(hz: number) {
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
freqEl.addEventListener('wheel', (e) => {
  e.preventDefault();
  const d = (e.target as HTMLElement).closest<HTMLElement>('.d');
  void tuneBy((e.deltaY < 0 ? 1 : -1) * (d ? Number(d.dataset.place) : step));
}, { passive: false });
// Drag a digit up or down to tune by that digit. On a touch screen, also drag sideways anywhere on the frequency to
// tune by the step (a little buzz per step), and press and hold for the number pad.
let drag: { x: number; y: number; x0: number; y0: number; place: number; acc: number; moved: boolean; side: boolean | null; touch: boolean; hold: number } | null = null;
const SIDE_PX = 14;
freqEl.addEventListener('pointerdown', (e) => {
  const d = (e.target as HTMLElement).closest<HTMLElement>('.d');
  const touch = e.pointerType === 'touch';
  if (!d && !touch) return;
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
async function setPtt(on: boolean) {
  if (!radio || !st.connected) return;
  if (on) lastPttOnAt = Date.now();
  if (txTimer) { clearTimeout(txTimer); txTimer = null; }
  if (on) txTimer = setTimeout(() => { log('err', 'TX timeout: PTT released'); void setPtt(false); }, TX_TIMEOUT_MS);
  await radio.setPtt(on).catch((e) => log('err', e.message));
  // Make sure it really stopped: if the radio still reports transmitting a moment later (and nothing keyed it again), un-key again.
  if (!on) {
    for (const ms of [1500, 4000]) {
      setTimeout(() => { if (st.tx && !txTimer && radio) { log('err', 'The radio is still transmitting after un-keying: sending TX off again'); void radio.setPtt(false).catch(() => undefined); } }, ms);
    }
  }
}
$('#btnPtt').addEventListener('click', () => void setPtt(!st.tx));
// ? help for the screen you're on: SSB or CW (the Digital screen has its own).
$('#btnHelp').addEventListener('click', () => showHelp(curOpMode() === 'cw' ? 'CW' : 'SSB', curOpMode() === 'cw' ? cwHelp() : ssbHelp()));
$('#power').addEventListener('change', (e) => radio?.setPower(Number((e.target as HTMLInputElement).value)));
$('#power').addEventListener('input', (e) => { $('#powerVal').textContent = `${(e.target as HTMLInputElement).value} W`; });

// ======================================================================
// CW strip
// ======================================================================
const cwLog = $('#cwlog');
let cwSeq = 0;
/** Once CW has finished (and nothing new was sent), make sure the radio has gone back to receive. */
function releaseAfterCw(seq: number) {
  setTimeout(() => { if (seq === cwSeq) void (radio as { endLineKeying?: () => Promise<void> } | null)?.endLineKeying?.(); }, 1200);
}
async function sendCw(raw: string) {
  if (!(radio?.sendCw || lineKeying()) || !radio || !st.connected || !raw.trim()) return;
  if (!(await powerOk('CW'))) return;
  const text = expandMacro(raw, settings, { CALL: qCall.value.trim().toUpperCase() });
  if (cwLog.querySelector('.hint')) cwLog.innerHTML = '';
  const line = document.createElement('span');
  line.className = 'sent';
  line.textContent = `${text.toUpperCase()} `;
  cwLog.append(line);
  cwLog.scrollLeft = cwLog.scrollWidth;
  if (!st.mode.startsWith('CW')) log('err', 'Radio is not in CW mode; the keyer will not transmit.');
  const seq = ++cwSeq;
  // Local sidetone (Settings → CW keyer), for when the radio's own sidetone is off.
  const ks = keyerS();
  if (ks.sidetone) void sidetone.playText(text, st.keySpeedWpm ?? ks.wpm, ks.tone, ks.volume);
  try {
    if (lineKeying()) {
      const k = await getKeyer();
      await (radio as { prepareLineKeying?: () => Promise<void> }).prepareLineKeying?.();
      await k.send(text, st.keySpeedWpm ?? keyerS().wpm);
    } else if (radio.sendCw) await radio.sendCw(text);
  } catch (e) { log('err', (e as Error).message); flash((e as Error).message, true); }
  finally { releaseAfterCw(seq); }
}
inp('#cwText').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { void sendCw((e.target as HTMLInputElement).value); (e.target as HTMLInputElement).value = ''; }
});
$('#btnCwStop').addEventListener('click', () => {
  sidetone.stop();
  radio?.stopCw?.();
  keyer?.stop();
  cwSeq++;
  void (radio as { endLineKeying?: () => Promise<void> } | null)?.endLineKeying?.();
});
document.querySelectorAll<HTMLButtonElement>('[data-wpm]').forEach((b) =>
  b.addEventListener('click', () => {
    const w = Math.max(5, Math.min(50, (st.keySpeedWpm ?? keyerS().wpm) + Number(b.dataset.wpm)));
    keyerS().wpm = w; save(settings);
    if (radio?.setKeySpeed) void radio.setKeySpeed(w); else $('#wpm').textContent = `${w} wpm`;
  }));
function renderMacros() {
  $('#macros').innerHTML = settings.macros.map((m, i) => `<button class="sm" data-macro="${i}" title="${esc(m.text)}">${esc(m.label)}</button>`).join('');
  document.querySelectorAll<HTMLButtonElement>('[data-macro]').forEach((b) =>
    b.addEventListener('click', () => void sendCw(settings.macros[Number(b.dataset.macro)].text)));
}
// ---- CW "Enter sends message" (ESM), F-keys and repeating CQ ----
inp('#cwEsm').checked = settings.esm;
inp('#cwEsm').addEventListener('change', () => { settings.esm = inp('#cwEsm').checked; save(settings); });
inp('#cwRepSec').value = String(settings.cwRepeatSec);
inp('#cwRepSec').addEventListener('change', () => { settings.cwRepeatSec = Math.max(5, Number(inp('#cwRepSec').value) || 20); inp('#cwRepSec').value = String(settings.cwRepeatSec); save(settings); });
const cwReady = () => !!(radio?.sendCw || (radio && lineKeying())) && st.connected && st.mode.startsWith('CW');
const macroFor = (label: string, idx: number) => settings.macros.find((m) => m.label.toUpperCase() === label) ?? settings.macros[idx];
let esmSentTo = '';
/** Enter in the log bar with ESM on: CQ when the call is empty, exchange once a call is typed, then TU + log. */
function esmEnter(): boolean {
  if (!settings.esm || !cwReady()) return false;
  const call = qCall.value.trim().toUpperCase();
  stopRepeat();
  if (!call) { const m = macroFor('CQ', 0); if (m) void sendCw(m.text); return true; }
  if (esmSentTo !== call) {
    const m = macroFor('EXCH', 1);
    if (m) void sendCw(m.text.includes('{CALL}') ? m.text : `{CALL} ${m.text}`);
    esmSentTo = call;
    return true;
  }
  const m = macroFor('TU', 2);
  if (m) void sendCw(m.text);
  esmSentTo = '';
  void logQso();
  return true;
}
document.addEventListener('keydown', (e) => {
  const n = /^F([1-8])$/.exec(e.key);
  if (!n) return;
  if (cwReady() && settings.macros[Number(n[1]) - 1]) { e.preventDefault(); stopRepeat(); void sendCw(settings.macros[Number(n[1]) - 1].text); }
  else if (vkReady() && Number(n[1]) <= 5) { e.preventDefault(); stopRepeat(); void vkPlay(Number(n[1])); }
});

// Repeating CQ (CW macro 1 or voice message 1) until the operator types a call or presses Stop.
let repTimer: ReturnType<typeof setTimeout> | null = null;
function stopRepeat() {
  if (repTimer) clearTimeout(repTimer);
  repTimer = null;
  inp('#cwRep').checked = false; inp('#vkRep').checked = false;
}
function startRepeat(kind: 'cw' | 'voice') {
  if (repTimer) clearTimeout(repTimer);
  const once = async () => {
    let durMs = 0;
    if (kind === 'cw') {
      const m = settings.macros[0];
      if (!m || !cwReady()) { stopRepeat(); return; }
      const text = expandMacro(m.text, settings, { CALL: '' });
      durMs = cwDurationMs(text, st.keySpeedWpm ?? 20);
      void sendCw(m.text);
    } else {
      if (!vkReady()) { stopRepeat(); return; }
      durMs = ((await vkPlay(1)) ?? 0) * 1000;
    }
    const every = (kind === 'cw' ? settings.cwRepeatSec : settings.vk.repeatSec) * 1000;
    repTimer = setTimeout(() => void once(), Math.max(every, durMs + 2500));
  };
  void once();
}
inp('#cwRep').addEventListener('change', () => (inp('#cwRep').checked ? startRepeat('cw') : stopRepeat()));
queueMicrotask(() => qCall.addEventListener('input', () => { if (repTimer && qCall.value.trim()) stopRepeat(); }));
$('#btnCwStop').addEventListener('click', () => stopRepeat());

// ---- Voice keyer: the radio's own voice memories (FT-710 DVS) or clips recorded here ----
const vkSource = (): 'dvs' | 'clips' => (settings.vk.source === 'auto' ? (radio?.playVoice ? 'dvs' : 'clips') : settings.vk.source === 'dvs' && radio?.playVoice ? 'dvs' : 'clips');
const vkReady = () => st.connected && !!radio && ['LSB', 'USB', 'AM', 'FM'].includes(st.mode);
const clipLoaded = new Set<number>();
async function refreshClips() {
  clipLoaded.clear();
  for (let i = 1; i <= 5; i++) if (await loadClip(i).catch(() => undefined)) clipLoaded.add(i);
  renderVk();
}
let vkArmRec = false;
let vkRecSlot = 0;
function renderVk() {
  const src = vkSource();
  $('#vkBtns').innerHTML = settings.vk.labels.slice(0, 5).map((l, i) => {
    const n = i + 1;
    const empty = src === 'clips' && !clipLoaded.has(n);
    return `<button class="sm ${vkRecSlot === n ? 'on' : ''} ${empty ? 'empty' : ''}" data-vk="${n}" title="F${n}${empty ? ' — nothing recorded yet' : ''}">${n} ${esc(l || `Msg ${n}`)}</button>`;
  }).join('');
  ($('#vkRec') as HTMLElement).hidden = src !== 'clips';
  $('#vkRec').innerHTML = vkRecSlot ? `${icon('stop')} Stop recording` : vkArmRec ? 'Pick a slot…' : `${icon('rec')} Rec`;
  $('#vkRec').classList.toggle('on', vkArmRec || !!vkRecSlot);
  $('#vkRepName').textContent = settings.vk.labels[0] || 'msg 1';
  $('#vkNote').textContent = src === 'dvs'
    ? 'Plays the radio\'s voice memories (record them on the radio: DVS → REC).'
    : vkRecSlot ? `Recording ${vkRecSlot}… speak now, then press Stop.` : vkArmRec ? 'Now press the slot to record into.' : '';
}
async function vkPlay(n: number): Promise<number | null> {
  if (!radio || !st.connected) { flash('Connect the radio first', true); return null; }
  if (vkSource() === 'dvs') { await radio.playVoice!(n).catch((e) => log('err', e.message)); return null; }
  const blob = await loadClip(n);
  if (!blob) { flash(`Nothing recorded in voice slot ${n} — press ● Rec, then ${n}`, true); return null; }
  await setPtt(true);
  await new Promise((r) => setTimeout(r, 150));
  try {
    return await playClip(blob, settings.ft8.output, settings.vk.level, () => setTimeout(() => void setPtt(false), 150));
  } catch (e) { void setPtt(false); flash(`Couldn't play the clip: ${(e as Error).message}`, true); return null; }
}
$('#vkBtns').addEventListener('click', async (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-vk]');
  if (!b) return;
  const n = Number(b.dataset.vk);
  if (vkArmRec) {
    vkArmRec = false;
    try { await startRecording(); vkRecSlot = n; } catch (err) { flash(`Microphone: ${(err as Error).message}`, true); }
    renderVk();
    return;
  }
  stopRepeat();
  void vkPlay(n);
});
$('#vkRec').addEventListener('click', async () => {
  if (vkRecSlot) {
    const blob = await stopRecording();
    if (blob && blob.size) { await saveClip(vkRecSlot, blob); clipLoaded.add(vkRecSlot); flash(`Saved voice message ${vkRecSlot}`); }
    vkRecSlot = 0;
  } else vkArmRec = !vkArmRec;
  renderVk();
});
$('#vkStop').addEventListener('click', () => {
  stopRepeat();
  stopClip();
  if (vkSource() === 'dvs') void radio?.stopVoice?.();
  if (st.tx) void setPtt(false);
});
inp('#vkRepSec').value = String(settings.vk.repeatSec);
inp('#vkRepSec').addEventListener('change', () => { settings.vk.repeatSec = Math.max(5, Number(inp('#vkRepSec').value) || 15); inp('#vkRepSec').value = String(settings.vk.repeatSec); save(settings); });
inp('#vkRep').addEventListener('change', () => (inp('#vkRep').checked ? startRepeat('voice') : stopRepeat()));
let vkManual: boolean | null = null;
$('#btnVkToggle').addEventListener('click', () => { vkManual = ($('#vkStrip') as HTMLElement).hidden === true; updateVkStrip(); });
/** The voice keyer is switched off for now (it may come back); its code stays. */
const VOICE_KEYER = false;
function updateVkStrip() {
  const show = VOICE_KEYER && (vkManual ?? vkReady());
  const was = ($('#vkStrip') as HTMLElement).hidden;
  ($('#vkStrip') as HTMLElement).hidden = !show;
  $('#btnVkToggle').classList.toggle('on', show);
  if (show && was) renderVk();
}
void refreshClips();
void isRecording;

let cwManual: boolean | null = settings.opMode === 'cw' && !settings.ft8Mode; // the CW panel: on in CW (the SSB / CW / Digital menu)
/** Whether this radio can send CW from the keyboard (CAT CW or a keying line). */
let cwCanSend = true;
const rigAutoS = () => settings.rigAuto ?? { cwrLow: true, moveSegment: true };
/** CW or CW-R for this band and radio: CW-R on the LSB bands when the radio has it (setting), else CW. */
function cwFor(hz: number, r: Radio): Mode {
  return rigAutoS().cwrLow !== false && r.caps.modes.includes('CW-R') && ssbFor(hz) === 'LSB' ? 'CW-R' : 'CW';
}
$('#btnCwToggle').addEventListener('click', () => void setOpMode(isCwStripShown() ? 'ssb' : 'cw'));

/**
 * A menu where picking the entry that's already selected still does something (tune again: the radio may have
 * moved). Browsers send no change event for that, so the menu is blank while it's open, and puts the entry back
 * if nothing was picked.
 */
function pickAgain(sel: HTMLSelectElement) {
  let prev = '', t: ReturnType<typeof setTimeout> | undefined;
  const end = () => { clearTimeout(t); if (!sel.dataset.picking) return; delete sel.dataset.picking; if (sel.value === '') sel.value = prev; };
  sel.addEventListener('mousedown', () => {
    if (sel.dataset.picking || !sel.value || ![...sel.options].some((o) => o.value === '')) return;
    prev = sel.value; sel.dataset.picking = '1'; sel.value = '';
    t = setTimeout(end, 8000);
  });
  sel.addEventListener('change', () => { clearTimeout(t); delete sel.dataset.picking; }, true);
  sel.addEventListener('blur', end);
  sel.addEventListener('keydown', (e) => { if (e.key === 'Escape' || e.key === 'Tab') end(); });
}
pickAgain($('#rigBand') as HTMLSelectElement);
pickAgain($('#f8Band') as HTMLSelectElement);
// ---- SSB / CW / Digital (the menu left of the band menu) ----
type OpMode = 'ssb' | 'cw' | 'digi';
const curOpMode = (): OpMode => (settings.ft8Mode ? 'digi' : cwManual ? 'cw' : 'ssb');
/** The menu shows where we are (also after a spot click or the Activate screen changed it). */
function syncOpModeUi() {
  const m = curOpMode();
  const sel = $('#opMode') as HTMLSelectElement | null;
  if (sel && !sel.dataset.picking && sel.value !== m) sel.value = m;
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
async function setOpMode(m: OpMode) {
  const prev = curOpMode();
  if (m !== 'digi') settings.spots.modes = [m === 'cw' ? 'CW' : 'SSB'];
  if (m === 'digi') {
    if (cwManual) { cwManual = false; updateCwStrip(); }
    if (!settings.ft8Mode) setFt8Mode(true);
    else modeForScreen(true);
  } else {
    if (prev === 'cw' && m !== 'cw') {
      const b = bandOf(st.freqHz);
      if (b && st.mode.startsWith('CW')) settings.cwFreqs = { ...settings.cwFreqs, [b.name]: st.freqHz };
    }
    if (settings.ft8Mode) setFt8Mode(false, false);
    cwManual = m === 'cw';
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
  const move = rigAutoS().moveSegment !== false;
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
  sel.addEventListener('change', () => void setOpMode(sel.value as OpMode));
  // Picking the same entry again (Digital → Digital) tunes again: the radio may have been moved since.
  pickAgain(sel);
  // Keep it just left of the band menu when the rig bar is rearranged (Edit layout orders it with CSS order).
  const rb = $('#rigBand') as HTMLElement;
  const follow = () => { sel.style.order = rb.style.order; };
  new MutationObserver(follow).observe(rb, { attributes: true, attributeFilter: ['style'] });
  follow();
}
const isCwStripShown = () => !($('#cwStrip') as HTMLElement).hidden;
function updateCwStrip() {
  const show = cwManual ?? (st.connected && st.mode.startsWith('CW'));
  ($('#cwStrip') as HTMLElement).hidden = !show;
  // Decoder only when the radio can't be keyed from here.
  const ti = inp('#cwText');
  ti.disabled = !cwCanSend;
  ti.placeholder = cwCanSend ? 'Type CW and press Enter' : 'Receive only: this radio can\'t send CW over CAT. Set up a keying line in Settings → Radio → CW keying to send.';
  $('#macros').toggleAttribute('hidden', !cwCanSend);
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
  get SIG_COLORS() { return SIG_COLORS; },
  get allQsos() { return allQsos; },
  get filteredLog() { return logbookpaneUi.filteredLog; },
  get ft8() { return ft8; },
  get goodColor() { return goodColor; },
  get gridLayer() { return gridLayer; }, set gridLayer(v) { gridLayer = v; },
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
  get spotOf() { return spotOf; },
  get spotTags() { return spotTags; },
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
  for (const q of all) if (q.theirRef && (q.theirSig === 'POTA' || !q.theirSig)) for (const r of q.theirRef.split(',')) set.add(r.trim().toUpperCase());
  huntedCache = { n: all.length + importedParks.length, set };
  return set;
}
/** A park is "new" only once we know some of your hunting history (imported list or logged POTA contacts). */
const isNewPark = (ref: string) => { const h = huntedParks(); return h.size > 0 && /^[A-Z0-9]{1,4}-\d{4,5}$/.test(ref) && !h.has(ref.toUpperCase()); };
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
  const np = sp.sigs.includes('POTA') ? sp.refs.find((r) => isNewPark(r.id)) : undefined;
  if (np) t += ' <b class="tag newpark">NEW PARK</b>';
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
  const a = settings.alerts;
  if (!a.calls.length && !a.refs.length && !a.programs.length && !a.newDxcc && !a.newPark) return;
  if (a.newDxcc) void loadDxcc();
  const hits = alerter.check(spots.filter((sp) => Date.now() - sp.time < 15 * 60_000), a, { newDxcc: isNewDxcc, newPark: isNewPark }, (hz) => bandOf(hz)?.name ?? '');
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
const { renderEvents, readEvents } = initEventsEditor({ settings: () => settings, save: () => save(settings), allQsos: () => allQsos(), changed: () => renderSpots(), flash });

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
const { rosterHeard } = initHeard({
  myCall: () => settings.myCall, isWeb: () => platform === 'web', units: () => settings.units, home: myLatLon,
  map: () => { ensureMap(); return mappaneUi.map; }, getJson: httpGetJson, get: (url) => httpRequest('GET', url),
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
    // To the selected mode's frequency (FT8 on 20 m → 14.074) on the band the Digital screen was last used on,
    // through the Digital band menu, which also sets the data mode and, for keyboard modes, the receive offset.
    const bandName = bandOf(settings.ft8.lastFreqHz ?? 0)?.name ?? bandOf(st.freqHz)?.name;
    const sel = $('#f8Band') as HTMLSelectElement;
    if (bandName && [...sel.options].some((o) => o.value === bandName)) {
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
      if (band && rigAutoS().moveSegment !== false && !inPhoneSegment(hz)) {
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
  if (on) { cwManual = false; applyDigiSpotFilter(); }
  syncOpModeUi();
  void updateCwRx(isCwStripShown());
  ($('#ft8View') as HTMLElement).hidden = !on;
  placeDigiSelectors(on);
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
  get SIGS() { return SIGS; },
  get SIG_COLORS() { return SIG_COLORS; },
  get allQsos() { return allQsos; },
  get checkAlerts() { return checkAlerts; },
  get cwFor() { return cwFor; },
  get cwManual() { return cwManual; }, set cwManual(v) { cwManual = v; },
  get digiMode() { return mappaneUi.digiMode; },
  get digiRestoringUntil() { return digiRestoringUntil; }, set digiRestoringUntil(v) { digiRestoringUntil = v; },
  get feed() { return feed; },
  get flash() { return flash; },
  get ft8() { return ft8; },
  get hiddenCalls() { return hiddenCalls; },
  get huntedParks() { return huntedParks; },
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
function powerOk(...a: Parameters<spotstableUiT['powerOk']>): ReturnType<spotstableUiT['powerOk']> { return spotstableUi.powerOk(...a); }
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
qMode.addEventListener('change', () => { qModeTouched = true; setRstDefaults(true); });
qTime.addEventListener('input', () => { qTimeTouched = true; });

function updateQInfo() {
  const call = qCall.value.trim().toUpperCase();
  const sp = selectedSpot && selectedSpot.call === call ? selectedSpot : spots.find((s) => s.call === call) ?? null;
  const ci = callInfo && callInfo.call === call ? callInfo : null;
  const parts: string[] = [];
  if (call && activeRefs(settings).length && ((sp && sp.sig !== 'DX' && sp.refs.length) || qRef.value.trim())) parts.push('<b class="p2p" title="Park-to-park: you are both activating">P2P</b>');
  const name = ci?.name ?? sp?.opName;
  if (name) parts.push(`<b>${esc(name)}</b>`);
  if (sp?.refs[0]?.name) parts.push(esc(sp.refs[0].name));
  const where = ci ? [ci.qth, ci.country && !/^united states/i.test(ci.country) ? ci.country : ''].filter(Boolean).join(', ') : sp?.location;
  if (where) parts.push(esc(where));
  if (ci?.grid) parts.push(`<span class="mono">${esc(ci.grid)}</span>`);
  const home = myLatLon();
  // Distance: to the activation site when it's a spot, otherwise to the station's address.
  const pt: [number, number] | null = sp?.lat !== undefined && sp.lon !== undefined ? [sp.lat, sp.lon]
    : ci?.lat !== undefined && ci.lon !== undefined ? [ci.lat, ci.lon] : ci?.grid ? gridToLatLon(ci.grid) : null;
  if (home && pt) parts.push(fmtDist(distanceMiles(home, pt), settings.units), `${Math.round(bearing(home, pt))}°`);
  renderWorkedBefore(call);
  const lk = $('#qInfo').dataset.lk ?? '';
  const status = !call ? '' : lk === 'pending' ? ' <span class="hint">looking up…</span>'
    : lk === 'notfound' && !parts.length ? '<span class="hint">Not found in callbook</span>'
      : lk.startsWith('err:') ? ` <span class="warn" title="${esc(lk.slice(4))}">⚠ lookup failed</span>` : '';
  const src = ci ? ` <span class="hint">· ${esc(ci.source)}</span>` : '';
  $('#qInfo').innerHTML = parts.length ? parts.join(' · ') + src + status
    : status || `<span class="hint">${call ? 'No info' : 'Tap a spot or type a call'}</span>`;
}
/** Worked-before strip above the log bar: past QSOs with this station (own log + imported history). */
function renderWorkedBefore(call: string) {
  const strip = $('#wbStrip');
  const prior = call.length >= 3 ? workedWith(call) : [];
  if (!prior.length) { strip.hidden = true; strip.innerHTML = ''; return; }
  const bands = [...new Set(prior.map((q) => bandOf(q.freqHz)?.name).filter(Boolean))];
  const modes = [...new Set(prior.map((q) => q.mode))];
  const today = new Date().toISOString().slice(0, 10);
  const curBand = bandOf(st.connected ? st.freqHz : parseFloat(qFreq.value) * 1000 || 0)?.name;
  const dupe = prior.some((q) => q.timeOn.slice(0, 10) === today && bandOf(q.freqHz)?.name === curBand);
  strip.hidden = false;
  strip.innerHTML = `<b class="${dupe ? 'warn' : ''}">${dupe ? '⚠ Worked today on this band · ' : ''}Worked ${esc(baseCall(call))} ${prior.length}×</b>
    <span class="hint">${esc(bands.map((b) => `${b}m`).join(' '))} · ${esc(modes.join(' '))} · since ${prior[prior.length - 1].timeOn.slice(0, 10)}</span>
    ${prior.slice(0, 8).map((q) => `<span class="wbq" title="${esc([q.call, q.rstSent && `${q.rstSent}/${q.rstRcvd}`, q.name, q.comment].filter(Boolean).join(' · '))}">${q.timeOn.slice(0, 10)} <b>${bandOf(q.freqHz)?.name ?? '?'}m</b> ${esc(q.mode)}${q.theirRef ? ` <span class="ref">${esc(q.theirRef)}</span>` : ''}</span>`).join('')}
    ${prior.length > 8 ? `<span class="hint">+${prior.length - 8} more</span>` : ''}`;
}
qCall.addEventListener('input', () => {
  if (selectedSpot && selectedSpot.call !== qCall.value.trim().toUpperCase()) selectedSpot = null;
  updateQInfo();
});

// ---- Callsign lookup (QRZ / HamQTH / HamDB / Callook / Spothole) ----
let callInfo: CallInfo | null = null;
let lookupSeq = 0;
let lookupTimer: ReturnType<typeof setTimeout> | null = null;
const lkCreds = () => ({ qrzUser: settings.lookup.qrzUser, qrzPass: settings.lookup.qrzPass,
  hamqthUser: settings.lookup.hamqthUser, hamqthPass: settings.lookup.hamqthPass, hamqthKey: settings.lookup.hamqthKey });
function scheduleLookup() {
  if (lookupTimer) clearTimeout(lookupTimer);
  const call = qCall.value.trim().toUpperCase();
  if (callInfo && callInfo.call !== call) callInfo = null;
  if (call.length < 3) return;
  lookupTimer = setTimeout(async () => {
    const seq = ++lookupSeq;
    $('#qInfo').dataset.lk = 'pending';
    // Something to show straight away while the callbook answers: the offline database, else your last QSO with them.
    const quick = await quickLookup(call);
    if (seq !== lookupSeq || qCall.value.trim().toUpperCase() !== call) return;
    if (quick && !callInfo) callInfo = quick;
    updateQInfo();
    let res: Awaited<ReturnType<typeof lookupCall>> = settings.lookup.primary === 'none' ? { ok: false, notFound: true, error: 'off' }
      : await lookupCall(call, settings.lookup.primary as Provider, settings.lookup.fallback as Provider, lkCreds());
    if (!res.ok) { // no internet or not in the callbook: try the offline database
      if (quick) res = { ok: true, info: quick };
    }
    if (seq !== lookupSeq || qCall.value.trim().toUpperCase() !== call) return; // stale
    callInfo = res.ok ? { ...res.info, call } : null;
    $('#qInfo').dataset.lk = res.ok ? '' : res.notFound ? 'notfound' : `err:${res.error}`;
    updateQInfo();
  }, 350);
}
qCall.addEventListener('input', scheduleLookup);
/** Offline database (FCC) first, then the name and state from your most recent QSO with that call. */
async function quickLookup(call: string): Promise<CallInfo | null> {
  const o = await lookupOffline(call).catch(() => null);
  if (o) return { call, name: o.name, qth: o.qth, state: o.state, country: 'United States', source: 'offline (FCC)' } as CallInfo;
  const b = baseCall(call).toUpperCase();
  for (let i = qsos.length - 1; i >= 0; i--) {
    const q = qsos[i];
    if (baseCall(q.call).toUpperCase() === b && (q.name || q.state)) return { call, name: q.name, state: q.state, grid: q.grid, source: 'your log' } as CallInfo;
  }
  return null;
}

function setRstDefaults(force = false) {
  const d = defaultRst(qMode.value === 'FT4' ? 'FT8' : qMode.value);
  if (force || !qSent.value) qSent.placeholder = d;
  if (force || !qRcvd.value) qRcvd.placeholder = d;
}

/** Keep frequency, mode and time in the log bar following the rig and the clock until the user edits them. */
function syncLogBar() {
  if (st.connected && !qFreqTouched && document.activeElement !== qFreq) qFreq.value = (st.freqHz / 1000).toFixed(1);
  if (st.connected && !qModeTouched && !selectedSpot) {
    const m = strip.wfMode && strip.wfMode !== 'wspr' && $('#wfStrip').classList.contains('indigi') ? strip.kbdLogMode() : adifMode(st.mode).mode;
    if (qMode.value !== m && [...qMode.options].some((o) => o.value === m)) { qMode.value = m; setRstDefaults(true); }
  }
  if (!qTimeTouched && document.activeElement !== qTime) qTime.value = new Date().toISOString().slice(11, 16).replace(':', '');
}

function renderLogHint() {
  const dest = !settings.udp.enabled ? 'UDP off' : canSendUdp() ? `→ ${settings.udp.host}:${settings.udp.port}` : 'saved locally (browser: no UDP)';
  const today = new Date().toISOString().slice(0, 10);
  const label = activationLabel(settings);
  const n = qsos.filter((q) => q.timeOn.slice(0, 10) === today && (!label || q.myRef === label)).length;
  const me = settings.myCall ? `${settings.myCall}${label ? ` @ ${label}` : ''}` : 'Set your call in Settings';
  const act = label ? ` · ${n}/10${n >= 10 ? ' ✓' : ''}` : ` · ${n} today`;
  const el = $('#logHint');
  el.classList.remove('bad');
  el.textContent = `${me}${act} · ${dest}`;
}

const findDup = (q: Qso) => qsos.find((x) => x.call === q.call && x.mode === q.mode && bandOf(x.freqHz)?.name === bandOf(q.freqHz)?.name
  && x.timeOn.slice(0, 10) === q.timeOn.slice(0, 10) && (x.theirRef ?? '') === (q.theirRef ?? ''));
async function commitQso(q: Qso) {
  backfillDistance([q], settings.myGrid);
  remember(`Logged ${q.call}`, false, settings.udp.enabled || (!settings.uploads.hold && (settings.uploads.qrzAuto || settings.uploads.clublogAuto || settings.uploads.wrlAuto || settings.uploads.eqslAuto || settings.uploads.lotwAuto)) ? 'If it already went to your logger or an online logbook, remove it there too.' : undefined);
  const before = activationQsos().length;
  qsos.push(q);
  saveLog(qsos);
  phone?.buzz('log');
  { // Activation valid: tell the phone (a buzz and a notification when the screen's off).
    const goal = actGoal(), n = activationQsos().length;
    if (goal && before < goal && n >= goal) { phone?.buzz('goal'); void phoneNotify(`${activationLabel(settings)} is valid`, `${n} QSOs: that's the ${goal} needed. Nice work!`, 'activate'); }
  }
  await udp.logQso(q);
  void autoUpload(q);
  renderLog();
  flash(`✓ Logged ${q.call}${q.theirRef ? ` · ${q.theirSig ?? ''} ${q.theirRef}` : ''}`);
  offerUndo();
}
/** The activator program/ref for a call if it's in the current spots. */
const spotOf = (call: string) => spots.find((sp) => sp.call === call && sp.sig !== 'DX');
/** An FT8 contact finished by the sequencer → full log record. */
async function logFt8(c: Ft8Contact): Promise<Qso | null> {
  if (!settings.myCall) return null;
  const sp = spotOf(c.call);
  let info: CallInfo | null = null;
  try {
    const r = await Promise.race([lookupCall(c.call, settings.lookup.primary as Provider, settings.lookup.fallback as Provider, settings.lookup, true), new Promise<null>((res) => setTimeout(() => res(null), 4000))]);
    if (r?.ok) info = r.info;
  } catch { /* offline */ }
  const q: Qso = {
    id: newId(), timeOn: c.timeOn, call: c.call, freqHz: c.freqHz || st.freqHz, mode: c.mode,
    rstSent: c.rstSent, rstRcvd: c.rstRcvd,
    name: info?.name ?? sp?.opName, qth: info?.qth, state: info?.state, county: info?.county, country: info?.country ?? c.country,
    grid: c.grid ?? info?.grid, lat: c.grid ? undefined : info?.lat, lon: c.grid ? undefined : info?.lon,
    theirSig: sp?.sig, theirRef: sp?.refs.map((r) => r.id).join(',') || undefined,
    mySig: activeRefs(settings)[0]?.sig, myRef: activationLabel(settings) || undefined,
    myActs: activeRefs(settings).length ? activeRefs(settings).map((a) => ({ ...a })) : undefined,
    myCall: settings.myCall, myGrid: settings.myGrid || undefined, powerW: st.powerW ?? undefined,
    comment: settings.ft8.logCommentOn !== false ? (settings.ft8.logComment ?? 'DitDahDeck FT8').trim() || undefined : undefined,
  };
  // The sequencer can see the same exchange twice (e.g. the partner repeats after our RR73): log once.
  const dup = findDup(q);
  if (dup && Math.abs(Date.parse(dup.timeOn) - Date.parse(q.timeOn)) < 10 * 60_000) return null;
  await commitQso(q);
  return q;
}
async function logQso() {
  const call = qCall.value.trim().toUpperCase();
  if (!/^[A-Z0-9/]{3,}$/.test(call)) { qCall.focus(); return; }
  if (!settings.myCall) { flash('Set your callsign in Settings first', true); return; }
  const khz = parseFloat(qFreq.value.replace(',', '.'));
  const freqHz = Number.isFinite(khz) ? (khz < 100 ? khz * 1e6 : khz * 1000) : st.freqHz;
  const mode = qMode.value;
  const submode = mode === 'SSB' ? (st.connected && st.mode === 'LSB' ? 'LSB' : st.connected && st.mode === 'USB' ? 'USB' : freqHz < 10e6 ? 'LSB' : 'USB') : undefined;
  const t = qTime.value.replace(/\D/g, '');
  const now = new Date();
  const timeOn = /^\d{4}$/.test(t)
    ? new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), Number(t.slice(0, 2)), Number(t.slice(2)))).toISOString()
    : now.toISOString();
  const rst = defaultRst(mode === 'FT4' ? 'FT8' : mode);
  const q: Qso = {
    id: newId(), timeOn, call, freqHz, mode, submode,
    rstSent: qSent.value.trim() || rst, rstRcvd: qRcvd.value.trim() || rst,
    name: (callInfo?.call === call ? callInfo.name : undefined) ?? (selectedSpot?.call === call ? selectedSpot.opName : undefined),
    qth: callInfo?.call === call ? callInfo.qth : undefined,
    state: callInfo?.call === call ? callInfo.state : undefined,
    county: callInfo?.call === call ? callInfo.county : undefined,
    country: callInfo?.call === call ? callInfo.country : undefined,
    grid: callInfo?.call === call ? callInfo.grid : undefined,
    lat: callInfo?.call === call ? callInfo.lat : undefined, lon: callInfo?.call === call ? callInfo.lon : undefined,
    theirSig: qSig.value || undefined, theirRef: qRef.value.trim().toUpperCase() || undefined,
    mySig: activeRefs(settings)[0]?.sig, myRef: activationLabel(settings) || undefined,
    myActs: activeRefs(settings).length ? activeRefs(settings).map((a) => ({ ...a })) : undefined,
    myCall: settings.myCall, myGrid: settings.myGrid || undefined, powerW: st.powerW ?? undefined,
    comment: qNotes.value.trim() || undefined,
  };
  if (findDup(q) && !confirm(`${call} is already logged today on this band and mode. Log again?`)) return;
  await commitQso(q);
  [qCall, qSent, qRcvd, qRef, qNotes].forEach((el) => { el.value = ''; });
  qSig.value = '';
  selectedSpot = null;
  callInfo = null;
  $('#qInfo').dataset.lk = '';
  qFreqTouched = qModeTouched = qTimeTouched = false;
  syncLogBar();
  updateQInfo();
  renderLog();
  renderSpots();
  qCall.focus();
}
$('#btnLog').addEventListener('click', () => void logQso());
$('.logbar').addEventListener('keydown', (e) => {
  if ((e as KeyboardEvent).key === 'Enter' && (e.target as HTMLElement).tagName === 'INPUT') { if (!esmEnter()) void logQso(); }
  if ((e as KeyboardEvent).key === 'Escape') { stopRepeat(); esmSentTo = ''; [qCall, qSent, qRcvd, qRef, qNotes].forEach((el) => { el.value = ''; }); selectedSpot = null; updateQInfo(); }
});
udp.onError = (m) => log('err', `UDP: ${m}`);
// logbookpane: src/ui/logbookpane.ts
type logbookpaneUiT = ReturnType<typeof initLogbookPane>;
const logbookpaneUi: logbookpaneUiT = initLogbookPane({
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
/** Supply voltage in the top bar (FT-710 reports it), red below the warning level, with a one-time warning. */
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
  applyFilterWidth(s);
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
  rigAuto.check();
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

// ======================================================================
// Connect
// ======================================================================
// ---- Unexpected disconnects (cable pulled, radio off, or RF getting into the USB) ----
let userDisconnect = false;
let lastUsbDev: { dev: import('./platform').UsbDeviceInfo; baudRate: number; stopBits: 1 | 2 } | null = null;
let reconnecting = false;
/** Mac / desktop: the radio's USB IDs, to open it again when it comes back. */
let lastSerialInfo: { usbVendorId?: number; usbProductId?: number } | null = null;
function onRadioState(s: RadioState) {
  const dropped = st.connected && !s.connected && !userDisconnect;
  const changed = st.connected !== s.connected;
  render(s);
  if (changed) ft8.radioChanged(s.connected);
  if (dropped) void handleDrop();
}
async function handleDrop() {
  if (txTimer) { clearTimeout(txTimer); txTimer = null; }
  ft8.linkLost();
  stopRepeat();
  const sinceTx = Date.now() - lastPttOnAt;
  const duringTx = sinceTx < 5000;
  log('err', `Radio connection lost${duringTx ? ` ${(sinceTx / 1000).toFixed(1)} s after PTT went on` : ''}`);
  if (duringTx) {
    rfiWarnings++;
    const msg = 'The USB connection dropped right after the radio started transmitting. That is almost always RF getting into the USB cable or the phone (common with end-fed antennas). '
      + 'Try: lower power, ferrite chokes (mix 31) on the USB cable at both ends, a common-mode choke at the antenna feed, a shorter or better-shielded USB cable, and powering the phone from its battery rather than a charger. '
      + 'Use "Test TX" on the FT8 screen to check after each change. DitDahDeck un-keys the radio when it reconnects.';
    if (rfiWarnings === 1) alert(msg); else flash('USB dropped while transmitting again — see the CAT traffic log', true);
    log('err', msg);
  }
  // Release the radio's USB audio while the link is down (it shares the USB connection); it reopens afterwards.
  await stopCwRxAudio();
  // Mac / desktop: wait for the same USB device to come back, then reopen it.
  if (platform !== 'android' && lastSerialInfo?.usbVendorId && !reconnecting && settings.autoReconnect !== false) { await desktopReconnect(duringTx); return; }
  // Android: the radio usually comes straight back; reopen it and make sure it isn't left transmitting.
  if (platform !== 'android' || !lastUsbDev || reconnecting || settings.autoReconnect === false) { if (!duringTx) flash('Radio disconnected', true); return; }
  // Keeps dropping straight after reconnecting? Stop retrying instead of flickering on and off.
  dropTimes = [...dropTimes.filter((t) => Date.now() - t < 90_000), Date.now()];
  if (dropTimes.length >= 3) {
    dropTimes = [];
    const msg = 'The radio keeps disconnecting, so DitDahDeck stopped reconnecting. Unplug the USB cable, turn the radio off and on, plug it back in and press Connect. '
      + 'If it happens again, note what was running (CW decoder, waterfall, FT8) and send the CAT traffic log (Settings → Advanced).';
    log('err', msg);
    alert(msg);
    return;
  }
  reconnecting = true;
  for (let i = 0; i < 15 && !st.connected && !userDisconnect; i++) {
    await new Promise((r) => setTimeout(r, 2000));
    try {
      const t = await AndroidUsbTransport.reopen(lastUsbDev.dev, { baudRate: lastUsbDev.baudRate, stopBits: lastUsbDev.stopBits, ...catLines() });
      if (!t) continue;
      lastUsbDev = { ...lastUsbDev, dev: t.dev };
      if (await attach(makeRadio(t), true)) {
        await radio?.setPtt(false).catch(() => undefined);
        flash('Radio reconnected (and un-keyed)');
        // Reopen the radio audio a little later, once the USB connection has settled.
        setTimeout(() => void updateCwRx(isCwStripShown()), 3000);
        break;
      }
    } catch { /* try again */ }
  }
  reconnecting = false;
  if (!st.connected) flash('Could not reconnect to the radio — check the cable and press Connect', true);
}
/** Desktop (Web Serial): look for the radio's USB device for a minute and open it again; un-key it straight away. */
async function desktopReconnect(duringTx: boolean) {
  const info = lastSerialInfo!;
  dropTimes = [...dropTimes.filter((t) => Date.now() - t < 90_000), Date.now()];
  if (dropTimes.length >= 3) { dropTimes = []; flash('The radio keeps disconnecting: check the USB cable, then press Connect', true); return; }
  reconnecting = true;
  if (!duringTx) flash('Radio disconnected: reconnecting when it comes back…', true);
  try {
    for (let i = 0; i < 30 && !st.connected && !userDisconnect; i++) {
      await new Promise((r) => setTimeout(r, 2000));
      if (userDisconnect || st.connected) break;
      const ports = (await WebSerialTransport.granted().catch(() => [] as SerialPort[]))
        .filter((p) => { const x = p.getInfo(); return x.usbVendorId === info.usbVendorId && x.usbProductId === info.usbProductId; });
      // Radios with two USB serial ports (the FT-710's Enhanced and Standard) give the same IDs: try each.
      for (const port of ports) {
        try {
          // Still open from before the drop (the cable wasn't pulled): close it so it can be opened again.
          if (port.readable || port.writable) await port.close().catch(() => undefined);
          const t = new WebSerialTransport({ baudRate: settings.baudRate, stopBits: settings.stopBits, ...catLines() }, port);
          if (await attach(makeRadio(t), true)) {
            await radio?.setPtt(false).catch(() => undefined);
            flash('Radio reconnected (and un-keyed)');
            setTimeout(() => void updateCwRx(isCwStripShown()), 3000);
            return;
          }
        } catch { /* not this port, or not ready yet */ }
      }
    }
    if (!st.connected && !userDisconnect) flash('Could not reconnect to the radio: check the cable and press Connect', true);
  } finally { reconnecting = false; }
}
let rfiWarnings = 0;
let dropTimes: number[] = [];

async function attach(r: Radio & { stopCw?: () => void }, quiet = false): Promise<boolean> {
  // Only one radio at a time: stop an earlier one still polling (two connects at once, e.g. plugging in during a reconnect).
  const prev = radio;
  if (prev && prev !== r) { radio = null; await prev.disconnect().catch(() => undefined); }
  usePttMethod(r);
  radio = r;
  // Only the current radio speaks: an old one (dropped, or a reconnect attempt that failed) can't report a "disconnect".
  r.onState = (s) => { if (radio === r) onRadioState(s); };
  r.onLog = (dir, text) => { if (radio === r || !radio) log(dir, text); };
  userDisconnect = false;
  // Opened on the Digital screen: don't record where the radio is until it has gone back to the last frequency.
  if (settings.ft8Mode) digiRestoringUntil = Date.now() + 15000;
  try {
    await r.connect();
    applyCaps(r);
    // Opened on the Digital screen: go to where it was last used.
    if (settings.ft8Mode) {
      // Wait for the first reading of the radio, then go back (and don't record where it was before that).
      let tries = 0;
      const go = () => { if (st.connected && st.freqHz) { digiRestoringUntil = Date.now() + 3000; modeForScreen(true); } else if (++tries < 20) setTimeout(go, 300); else digiRestoringUntil = 0; };
      setTimeout(go, 300);
    }
    log('info', `Connected: ${r.state.model}`);
    flash(`Connected: ${r.state.model}`);
    if (settings.keepAwake && 'wakeLock' in navigator) { try { wakeLock = await navigator.wakeLock.request('screen'); } catch { /* not allowed */ } }
    return true;
  } catch (e) {
    log('err', (e as Error).message);
    if (!quiet) alert((e as Error).message);
    radio = null;
    // Let go of the port this attempt opened, so it doesn't linger.
    await r.disconnect().catch(() => undefined);
    render(emptyState());
    return false;
  }
}
$('#btnConnect').addEventListener('click', async () => {
  if (radio && st.connected) {
    userDisconnect = true;
    await radio.disconnect(); radio = null;
    await closeKeyer();
    await wakeLock?.release().catch(() => undefined); wakeLock = null;
    return;
  }
  await connectRadio(false);
});
// ---- CAT port: remembered, fixed, or ask ----
/** Port chosen during this connect attempt (saved once the radio answers). */
let portChosen: { key: string; label: string; auto: boolean } | null = null;
let portAskNow = false;
/** Resolves with the port list instead of connecting (Settings → Find ports on the Mac app). */
let portListOnly: ((ports: { key: string; label: string }[]) => void) | null = null;
/** Electron, Find my radio: the next port list is wanted whole, or the next request should get this port. */
type ElectronPort = { portId: string; portName: string; displayName?: string; vendorId?: string; productId?: string };
let portListFull: ((ports: ElectronPort[]) => void) | null = null;
let portById: string | null = null;
/** "Other radio (no CAT)": nothing to open, just start using it (it remembers where it was set). */
function makeManual() {
  const cfg = (settings.manualRig ??= defaultManualRig());
  catTransport = null;
  return new ManualRadio(cfg, (hz, mode) => { cfg.freqHz = hz; cfg.mode = mode; save(settings); });
}
/** A Bluetooth serial adapter (paired in Android's settings): the remembered one, or pick from the paired list. */
async function pickBluetooth(ask: boolean): Promise<BluetoothTransport> {
  const ph = settings.phone;
  if (!ask && ph.btAddress) return new BluetoothTransport({ name: ph.btName || ph.btAddress, address: ph.btAddress });
  const list = await listBluetooth();
  if (!list.length) throw new Error('No paired Bluetooth devices. Pair the radio\'s Bluetooth serial adapter in Android\'s Bluetooth settings first.');
  const dev = await choose('Bluetooth adapter', 'Paired devices. Pick the radio\'s Bluetooth serial (CAT) adapter.', list.map((d) => ({ label: d.name, sub: d.address, value: d })));
  if (!dev) { const e = new Error('cancelled'); e.name = 'NotFoundError'; throw e; }
  ph.btAddress = dev.address; ph.btName = dev.name; save(settings);
  return new BluetoothTransport(dev);
}
let connecting = false;
async function connectRadio(ask: boolean): Promise<void> {
  if (settings.rig === 'manual') { await attach(makeManual()); return; }
  // One connect at a time: a second press (or the USB plug-in event) while one is under way would open the port twice.
  if (connecting && !ask) return;
  connecting = true;
  try { await connectRadioNow(ask); } finally { connecting = false; }
}
/** rigctld or FLRig over the network. */
function makeNetRadio(): Radio & { stopCw?: () => void } {
  const n = settings.netRig ?? { host: 'localhost', port: NET_PORTS[settings.rig], maxW: 100 };
  const t = new TcpTransport(n.host, n.port);
  catTransport = null;
  lastUsbDev = null; lastSerialInfo = null;
  return settings.rig === 'flrig' ? new FlrigRadio(t, n.host) : new RigctldRadio(t, { maxW: n.maxW });
}
async function connectRadioNow(ask: boolean): Promise<void> {
  if (isNetRig(settings.rig)) { await attach(makeNetRadio()); return; }
  const cp = settings.catPort;
  portAskNow = ask || cp.mode === 'ask';
  portChosen = null;
  try {
    const t = isAndroid() && settings.phone.useBluetooth ? await pickBluetooth(portAskNow)
      : await pickSerial({ baudRate: settings.baudRate, stopBits: settings.stopBits, ...catLines(), usbVendorIds: isYaesuNew(settings.rig) || isIcom(settings.rig) ? [SILABS] : undefined,
        portKey: portAskNow ? undefined : cp.key || undefined });
    if (t instanceof AndroidUsbTransport) portChosen = { key: usbKey(t.dev), label: usbLabel(t.dev), auto: t.autoPicked };
    lastUsbDev = t instanceof AndroidUsbTransport ? { dev: t.dev, baudRate: settings.baudRate, stopBits: settings.stopBits } : null;
    lastSerialInfo = t instanceof WebSerialTransport ? t.portInfo : null;
    const ok = await attach(makeRadio(t), !!portChosen?.auto);
    if (ok && portChosen && cp.mode === 'auto') { settings.catPort = { ...cp, key: portChosen.key, label: portChosen.label }; save(settings); }
    // The remembered port didn't answer: ask which port to use.
    if (!ok && portChosen?.auto) { flash(`No answer on ${portChosen.label} — choose the radio's port`, true); await connectRadioNow(true); }
  } catch (e) { if ((e as Error).name !== 'NotFoundError') log('err', (e as Error).message); }
  finally { portAskNow = false; }
}
$('#btnDemo').addEventListener('click', () => {
  if (isNetRig(settings.rig)) { flash('No demo for rigctld or FLRig: start one and press Connect', true); return; }
  // Icom: the CI-V simulator (it answers at the G90's address).
  const ic = icomModel(settings.rig);
  if (ic) { void attach(new Icom(Object.assign(new SimG90Transport(), { vd: 130 }), ic, { address: 0x70 })); return; }
  // Other Xiegus: the same CI-V simulator, at its address. FT-817 family: the binary-CAT simulator.
  if (isXiegu(settings.rig) && settings.rig !== 'g90') { catTransport = new SimG90Transport(); void attach(new G90(catTransport, { model: XIEGU_MODELS[settings.rig as XieguModelId], address: 0x70 })); return; }
  if (isFt817Family(settings.rig)) { void attach(makeRadio(new SimFt817Transport())); return; }
  if (isYaesuNew(settings.rig) && settings.rig !== 'ft710') { const m = yaesuModel(settings.rig); void attach(makeRadio(Object.assign(new SimFt710Transport(), { id: m.ids[0], ftx1: m.id === 'ftx1', pc: Math.min(50, m.maxW) }))); return; }
  void attach(settings.rig === 'manual' ? makeManual() : makeRadio(settings.rig === 'g90' ? new SimG90Transport() : settings.rig === 'qmx' ? new SimQmxTransport() : settings.rig === 'trusdx' ? new SimTrUsdxTransport() : new SimFt710Transport()));
});
function makeRadio(t: Transport): Radio & { stopCw?: () => void } {
  catTransport = t;
  const ic = icomModel(settings.rig);
  if (ic) return new Icom(t, ic, { address: settings.civAddr });
  if (isXiegu(settings.rig)) { const m = XIEGU_MODELS[settings.rig as XieguModelId]; return new G90(t, { model: m, address: settings.civAddr ?? m.address }); }
  if (isFt817Family(settings.rig)) return new Ft817(t, settings.rig);
  return settings.rig === 'qmx' ? new Qmx(t) : settings.rig === 'trusdx' ? new TrUsdx(t) : new Ft710(t, { cwMemorySlot: settings.cwSlot, model: yaesuModel(isYaesuNew(settings.rig) ? settings.rig : 'ft710') });
}
/** Fit the rig bar to what the connected radio can do. */
function applyCaps(r: Radio) {
  // No Tune button for radios without a tuner DitDahDeck can start (QMX, (tr)uSDX).
  const pw = inp('#power');
  pw.min = String(r.caps.minPowerW); pw.max = String(r.caps.maxPowerW);
  const sel = $('#rigMode') as HTMLSelectElement;
  // Only the bands this radio has.
  const rb = $('#rigBand') as HTMLSelectElement;
  const okBands = r.caps.bands;
  rb.innerHTML = `${BANDS.filter((b) => !okBands || okBands.includes(b.name)).map((b) => `<option value="${b.name}">${b.name}m</option>`).join('')}<option value="" hidden>—</option>`;
  rb.value = bandOf(st.freqHz)?.name ?? '';
  ft8.refreshBands();
  sel.innerHTML = RIG_MODES.filter((m) => r.caps.modes.includes(m)).map((m) => `<option value="${m}">${r.caps.modeLabels?.[m] ?? m}</option>`).join('');
  sel.value = st.mode;
  // The CW panel is always available: the decoder works on any radio. Sending needs CAT CW (FT-710, QMX) or a
  // keying line (Settings → Radio → CW keying); without one the panel says so.
  const cw = (!!r.caps.hasCwTextSend && !!r.sendCw) || lineKeying();
  const b = $('#btnCwToggle') as HTMLButtonElement;
  b.disabled = false;
  b.title = cw ? 'CW: keyboard, macros and decoder' : `CW decoder. ${r.state.model} has no CAT command for sending CW text: set up a keying line in Settings → Radio → CW keying to send`;
  cwCanSend = cw;
  updateCwStrip();
}
document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState === 'visible' && st.connected && settings.keepAwake && 'wakeLock' in navigator && !wakeLock) {
    try { wakeLock = await navigator.wakeLock.request('screen'); } catch { /* ignore */ }
  }
});

// Port chooser for Electron and Android.
const dlgChoose = $('#dlgChoose') as HTMLDialogElement;
function choose<T>(title: string, hint: string, items: { label: string; sub?: string; value: T }[]): Promise<T | null> {
  return new Promise((resolve) => {
    $('#chooseTitle').textContent = title;
    $('#chooseHint').textContent = hint;
    const list = $('#chooseList');
    list.innerHTML = '';
    let picked: T | null = null;
    items.forEach((it) => {
      const b = document.createElement('button');
      b.type = 'button'; b.style.textAlign = 'left';
      b.innerHTML = `${esc(it.label)}${it.sub ? `<br><span class="hint">${esc(it.sub)}</span>` : ''}`;
      b.addEventListener('click', () => { picked = it.value; dlgChoose.close(); });
      list.append(b);
    });
    if (!items.length) list.innerHTML = '<p class="hint">No serial ports found. Is the radio on and the USB cable connected?</p>';
    dlgChoose.addEventListener('close', () => resolve(picked), { once: true });
    dlgChoose.showModal();
  });
}
const portHint = () => settings.rig === 'g90'
  ? 'Pick the USB serial adapter plugged into the G90 head\'s COMM port (often CH340 or CP2102).'
  : isXiegu(settings.rig) ? `Pick the ${rigInfo(settings.rig).label}'s USB serial port (or the adapter on its CI-V jack).`
  : isFt817Family(settings.rig) ? `Pick the USB serial port of the CAT cable on the ${rigInfo(settings.rig).label}.`
  : isYaesuNew(settings.rig) && settings.rig !== 'ft710' ? `The ${rigInfo(settings.rig).label} shows two ports. Pick the Enhanced COM port, usually the first.`
  : settings.rig === 'qmx' ? 'Pick the QMX\'s USB serial port (it appears with a USB sound card; pick the serial one).'
  : settings.rig === 'trusdx' ? 'Pick the (tr)uSDX\'s USB serial port (usually CH340 / USB-SERIAL).'
  : 'The FT-710 shows two ports. Pick the Enhanced COM port (CAT-1), usually the first.';
if (platform === 'electron') {
  window.ditdahdeckNative!.onSerialPortList(async (ports) => {
    const label = (p: (typeof ports)[number]) => `${p.displayName || p.portName}${p.displayName && p.portName ? ` (${p.portName})` : ''}`;
    if (portListOnly) { const f = portListOnly; portListOnly = null; f(ports.map((p) => ({ key: p.portName, label: label(p) }))); window.ditdahdeckNative!.chooseSerialPort(''); return; }
    if (portListFull) { const f = portListFull; portListFull = null; f(ports); window.ditdahdeckNative!.chooseSerialPort(''); return; }
    if (portById) { const id = portById; portById = null; window.ditdahdeckNative!.chooseSerialPort(ports.some((p) => p.portId === id) ? id : ''); return; }
    if (keyPortPick) {
      const kpk = keyPortPick; keyPortPick = null;
      const f = kpk.done;
      const kp = ports.find((p) => p.portName === kpk.key);
      if (kp) { f({ key: kp.portName, label: label(kp) }); window.ditdahdeckNative!.chooseSerialPort(kp.portId); return; }
      const id = await choose(kpk.title, kpk.hint, ports.map((p) => ({ label: p.displayName || p.portName, sub: p.portName, value: p.portId })));
      const p = ports.find((x) => x.portId === id);
      f(p ? { key: p.portName, label: label(p) } : null);
      window.ditdahdeckNative!.chooseSerialPort(id ?? '');
      return;
    }
    // Remembered or fixed port present: use it without asking.
    const cp = settings.catPort;
    const known = !portAskNow && cp.key ? ports.find((p) => p.portName === cp.key) : undefined;
    if (known) { portChosen = { key: known.portName, label: label(known), auto: true }; window.ditdahdeckNative!.chooseSerialPort(known.portId); return; }
    const id = await choose('Choose the radio port', portHint(), ports.map((p) => ({
      label: p.displayName || p.portName,
      sub: `${p.portName}${p.vendorId ? ` · USB ${Number(p.vendorId).toString(16)}:${Number(p.productId).toString(16)}` : ''}`,
      value: p.portId,
    })));
    const p = ports.find((x) => x.portId === id);
    if (p) portChosen = { key: p.portName, label: label(p), auto: false };
    window.ditdahdeckNative!.chooseSerialPort(id ?? '');
  });
}
/** Ports for the Settings list. */
async function findPorts(): Promise<{ key: string; label: string }[]> {
  if (platform === 'android') return (await listUsbSerial()).map((d) => ({ key: usbKey(d), label: usbLabel(d) }));
  if (platform === 'electron') {
    return new Promise((resolve) => {
      portListOnly = resolve;
      navigator.serial.requestPort({}).catch(() => undefined);
      setTimeout(() => { if (portListOnly === resolve) { portListOnly = null; resolve([]); } }, 4000);
    });
  }
  return [];
}
// ---- Find my radio: ask each serial port who's there (src/radio/detect.ts) ----
/** The serial ports to look at, each able to open itself at any speed with DTR and RTS off. */
async function portsToProbe(): Promise<{ probe: PortToProbe; key: string }[]> {
  const ser = (baudRate: number, stopBits: 1 | 2) => ({ baudRate, stopBits, dtr: false, rts: false });
  if (platform === 'android') {
    return (await listUsbSerial()).map((d) => ({
      key: usbKey(d),
      probe: { label: usbLabel(d), name: d.name, vendorId: d.vendorId, productId: d.productId, async open(b: number, sb: 1 | 2) { const t = new AndroidUsbTransport(d, ser(b, sb)); await t.open(); return t; } },
    }));
  }
  const wrap = (port: SerialPort, label: string, name?: string) => ({
    label, name, vendorId: port.getInfo().usbVendorId, productId: port.getInfo().usbProductId,
    async open(b: number, sb: 1 | 2) { const t = new WebSerialTransport(ser(b, sb), port); await t.open(); return t; },
  });
  if (platform === 'electron') {
    const list = await new Promise<ElectronPort[]>((resolve) => {
      portListFull = resolve;
      navigator.serial.requestPort({}).catch(() => undefined);
      setTimeout(() => { if (portListFull === resolve) { portListFull = null; resolve([]); } }, 4000);
    });
    const out: { probe: PortToProbe; key: string }[] = [];
    for (const p of list) {
      portById = p.portId;
      const port = await navigator.serial.requestPort({}).catch(() => null);
      portById = null;
      const label = `${p.displayName || p.portName}${p.displayName && p.portName ? ` (${p.portName})` : ''}`;
      if (port) out.push({ key: p.portName, probe: wrap(port, label, p.displayName || p.portName) });
    }
    return out;
  }
  // Browser: the ports this site was allowed to use, or ask for one.
  let granted = await WebSerialTransport.granted();
  if (!granted.length) { const p = await navigator.serial.requestPort({}).catch(() => null); granted = p ? [p] : []; }
  return granted.map((p, i) => ({ key: '', probe: wrap(p, `Port ${i + 1}`) }));
}
interface RadioFound { rig: RigModel; baud: number; stopBits: 1 | 2; civAddr?: number; port: { key: string; label: string } | null; detail: string }
let finding = false;
/** Look for the radio on every port. Disconnects first (the port can't be opened twice). */
async function findMyRadio(note: (s: string) => void): Promise<RadioFound | null> {
  if (finding) return null;
  if (!serialSupported()) { note('This browser can\'t use serial ports: use the DitDahDeck app, or Chrome or Edge.'); return null; }
  finding = true;
  try {
    if (radio && st.connected) { note('Disconnecting the radio to look…'); userDisconnect = true; await radio.disconnect(); radio = null; await closeKeyer(); }
    note('Looking for serial ports…');
    const ports = await portsToProbe();
    if (!ports.length) { note('No serial ports found. Is the radio on and its USB cable connected? (A radio with no CAT, like the Pebble HF, can\'t be found: pick Other radio.)'); return null; }
    const hit = await detectRadio(ports.map((p) => p.probe), { log: note });
    if (!hit) { note(`No radio answered on ${ports.length} port${ports.length === 1 ? '' : 's'}. Check it's on and its CAT/USB cable is in; a radio with no CAT (Pebble HF, handhelds) can't be found.`); return null; }
    let rig = hit.found.rig;
    if (hit.found.alternatives?.length) {
      const pick = await choose('Which radio is it?', `It ${hit.found.detail}, which more than one radio uses.`, hit.found.alternatives.map((r) => ({ label: rigInfo(r).label, value: r })));
      if (!pick) { note('Cancelled'); return null; }
      rig = pick;
    }
    const key = ports.find((p) => p.probe === hit.port)!.key;
    const out: RadioFound = { rig, baud: hit.found.baud, stopBits: hit.found.stopBits, civAddr: hit.found.civAddr, port: key ? { key, label: hit.port.label } : null, detail: hit.found.detail };
    note(`Found: ${rigInfo(rig).label} on ${hit.port.label} at ${out.baud} baud (${out.detail}).`);
    return out;
  } catch (e) { note(`Couldn't finish looking: ${(e as Error).message}`); return null; }
  finally { finding = false; }
}
/** Put what was found into the Settings form (saved with Done). */
async function applyFoundToForm(f: RadioFound) {
  const sel = $('#sRig') as HTMLSelectElement;
  sel.value = f.rig; sel.dispatchEvent(new Event('change'));
  const baud = $('#sBaud') as HTMLSelectElement;
  if (![...baud.options].some((o) => o.value === String(f.baud))) baud.add(new Option(String(f.baud)));
  baud.value = String(f.baud);
  ($('#sStop') as HTMLSelectElement).value = String(f.stopBits);
  if (f.civAddr !== undefined) {
    const dflt = isXiegu(f.rig) ? XIEGU_MODELS[f.rig as XieguModelId].address : isIcom(f.rig) ? icomModel(f.rig)?.addr : undefined;
    inp('#civAddr').value = dflt === f.civAddr ? '' : f.civAddr.toString(16).toUpperCase();
  }
  if (f.port) {
    const ps = $('#sPort') as HTMLSelectElement;
    if (![...ps.options].some((o) => o.value === f.port!.key)) ps.add(new Option(f.port.label, f.port.key));
    ps.value = f.port.key;
  }
  // Its USB sound card, if one is there
  try {
    const { inputs, outputs } = await listAudioDevices();
    const i = guessRadioDevice(inputs, f.rig), o = guessRadioDevice(outputs, f.rig);
    if (i && [...($('#sF8In') as HTMLSelectElement).options].some((x) => x.value === i)) ($('#sF8In') as HTMLSelectElement).value = i;
    if (o && [...($('#sF8Out') as HTMLSelectElement).options].some((x) => x.value === o)) ($('#sF8Out') as HTMLSelectElement).value = o;
  } catch { /* no audio permission yet */ }
}
$('#sFind').addEventListener('click', async () => {
  const b = $('#sFind') as HTMLButtonElement;
  b.disabled = true;
  const f = await findMyRadio((s) => { $('#sFindNote').textContent = s; });
  b.disabled = false;
  if (f) { await applyFoundToForm(f); $('#sFindNote').textContent += ' Settings filled in: press Done to keep them, then Connect.'; }
});
function renderPortSelect(found: { key: string; label: string }[] = []) {
  const cp = settings.catPort;
  const sel = $('#sPort') as HTMLSelectElement;
  const opts = [
    `<option value="@auto">Automatic: last port that worked${cp.mode === 'auto' && cp.label ? ` (${esc(cp.label)})` : ''}</option>`,
    '<option value="@ask">Ask every time I connect</option>',
    ...found.map((f) => `<option value="${esc(f.key)}">${esc(f.label)}</option>`),
  ];
  if (cp.mode === 'fixed' && cp.key && !found.some((f) => f.key === cp.key)) opts.push(`<option value="${esc(cp.key)}">${esc(cp.label || cp.key)}</option>`);
  sel.innerHTML = opts.join('');
  sel.value = cp.mode === 'fixed' ? cp.key : `@${cp.mode}`;
  $('#sPortNote').textContent = platform === 'web' ? 'In a browser the browser always asks for the port.'
    : 'Automatic connects to the port that worked last time and asks only if it is missing or does not answer.';
}
$('#sPortFind').addEventListener('click', async () => {
  $('#sPortNote').textContent = 'Looking for ports…';
  const found = await findPorts();
  renderPortSelect(found);
  // The same list fills the CW keying-port choice.
  const kv = ($('#sKeyPort') as HTMLSelectElement).value;
  keyPortsFound = found; renderKeyPortSelect(); renderPttSelect();
  if (found.some((f) => f.key === kv)) ($('#sKeyPort') as HTMLSelectElement).value = kv;
  if (!found.length) $('#sPortNote').textContent = 'No serial ports found. Is the radio on and the USB cable connected?';
  else { ($('#sPort') as HTMLSelectElement).value = found.find((f) => f.key === settings.catPort.key)?.key ?? ($('#sPort') as HTMLSelectElement).value; $('#sPortNote').textContent = `${found.length} port${found.length === 1 ? '' : 's'} found. ${portHint()}`; }
});
function readPortSelect(): Settings['catPort'] {
  const sel = $('#sPort') as HTMLSelectElement;
  const v = sel.value;
  if (v === '@ask') return { ...settings.catPort, mode: 'ask' };
  if (v === '@auto' || !v) return { ...settings.catPort, mode: 'auto' };
  return { mode: 'fixed', key: v, label: sel.selectedOptions[0]?.textContent ?? v };
}
// ---- CW keying on a second port (DTR/RTS) ----
/** Electron: the next port-list request is for a second port (CW keying or PTT), not the CAT port. */
let keyPortPick: { done: (p: { key: string; label: string } | null) => void; key: string; title: string; hint: string } | null = null;
let keyer: LineKeyer | null = null;
let keyerOpening: Promise<LineKeyer> | null = null;
let keyPortsFound: { key: string; label: string }[] = [];
const lineKeying = () => settings.cwKey.method !== 'cat';
const cwKeyHint = 'FT-710: the Standard COM port (usually the second of its two ports). QMX: its second USB serial port. Not the CAT port.';
function readCwKey(): Settings['cwKey'] {
  const method = ($('#sCwKey') as HTMLSelectElement).value as Settings['cwKey']['method'];
  const sel = $('#sKeyPort') as HTMLSelectElement;
  const key = sel.value === '@ask' ? '' : sel.value;
  return { method, key, label: key ? sel.selectedOptions[0]?.textContent ?? key : '' };
}
function renderKeyPortSelect() {
  const k = settings.cwKey;
  const sel = $('#sKeyPort') as HTMLSelectElement;
  const opts = ['<option value="@ask">Ask the first time I send CW</option>', ...keyPortsFound.map((f) => `<option value="${esc(f.key)}">${esc(f.label)}</option>`)];
  if (k.key && !keyPortsFound.some((f) => f.key === k.key)) opts.push(`<option value="${esc(k.key)}">${esc(k.label || k.key)}</option>`);
  sel.innerHTML = opts.join('');
  sel.value = k.key || '@ask';
  // The over-CAT choice and the notes are for the radio picked in Settings.
  const rig = ($('#sRig') as HTMLSelectElement).value as RigModel;
  const catOpt = ($('#sCwKey') as HTMLSelectElement).querySelector('option[value=cat]') as HTMLOptionElement;
  const noCatCw = isXiegu(rig) || rig === 'trusdx' || isFt817Family(rig);
  catOpt.textContent = noCatCw ? `Over CAT (the ${rigInfo(rig).label} can't: use DTR or RTS)` : rig === 'qmx' ? 'The QMX\'s text buffer, over CAT' : 'Radio\'s keyer memory, over CAT';
  catOpt.disabled = noCatCw;
  if (noCatCw && ($('#sCwKey') as HTMLSelectElement).value === 'cat') ($('#sCwKey') as HTMLSelectElement).value = 'dtr';
  const m = ($('#sCwKey') as HTMLSelectElement).value;
  const radioName = rigInfo(rig).label;
  ($('#sKeyPortWrap') as HTMLElement).hidden = m === 'cat' || m.startsWith('cat-');
  ($('#btnKeyTest') as HTMLElement).hidden = m === 'cat';
  ($('#sSlotWrap') as HTMLElement).style.opacity = m === 'cat' ? '' : '.5';
  $('#sCwKeyNote').textContent = m.startsWith('cat-')
    ? `DitDahDeck makes the dots and dashes and keys the ${methodLine(m)!.toUpperCase()} line of the CAT port itself.${rig === 'qmx' ? ' QMX: set CW → Key from USB DTR to USB 1 (firmware 1.03 or later). On Linux, keying the QMX\'s own USB port may not work; a USB serial adapter (FTDI, CH340) on the key jack does.' : rig === 'trusdx' ? ' Not for the (tr)uSDX: its DTR must stay on and its RTS keys the transmitter.' : ''} Use CW mode with break-in on. "Test key" holds the key down for 2 seconds.`
    : m === 'cat'
    ? (rig === 'qmx' ? 'The QMX sends the text from its buffer (KY) at its own keyer speed.' : 'The FT-710 sends text loaded into a CW memory; that memory must be set to TEXT on the radio. If nothing goes out, use DTR keying instead.')
    : `DitDahDeck makes the dots and dashes and keys the ${m.toUpperCase()} line of a second serial port (not the CAT port)${rig === 'g90' || rig === 'trusdx' ? `, for example a Digirig's, wired to the ${rigInfo(rig).label}'s key jack`  : rig === 'ft710' ? ': the FT-710\'s Standard COM port. FT-710 menus: PC KEYING = ' + m.toUpperCase() + ', and RPTT SELECT must NOT be ' + m.toUpperCase() + ' (set it to OFF — DitDahDeck switches transmit over CAT). If the radio clicks in and out of transmit but sends nothing, that line is working the PTT instead of the CW key: fix RPTT SELECT / PC KEYING' : ''}. Use CW mode with break-in on; speed follows DitDahDeck's WPM. "Test key" holds the key down for 2 seconds: you should see power out on the ${radioName}.${platform === 'web' ? ' (Browser: needs Chrome or Edge.)' : ''}`;
}
$('#sCwKey').addEventListener('change', () => { renderKeyPortSelect(); renderPttSelect(); });

/** Settings → Radio: Transmit (PTT) and the CAT port's lines, with notes for the radio picked. */
function readPtt(): Settings['ptt'] {
  const method = ($('#sPtt') as HTMLSelectElement).value as NonNullable<Settings['ptt']>['method'];
  const sel = $('#sPttPort') as HTMLSelectElement;
  const key = sel.value === '@ask' ? '' : sel.value;
  return { method, key, label: key ? sel.selectedOptions[0]?.textContent ?? key : '' };
}
const readLines = (): Settings['serialLines'] => ({ dtr: ($('#sDtr') as HTMLSelectElement).value as 'auto', rts: ($('#sRts') as HTMLSelectElement).value as 'auto' });
function renderPttSelect() {
  const rig = ($('#sRig') as HTMLSelectElement).value as RigModel;
  const manual = rig === 'manual';
  const p = settings.ptt ?? defaultPtt();
  const sel = $('#sPttPort') as HTMLSelectElement;
  const opts = ['<option value="@ask">Ask the first time it transmits</option>', ...keyPortsFound.map((f) => `<option value="${esc(f.key)}">${esc(f.label)}</option>`)];
  if (p.key && !keyPortsFound.some((f) => f.key === p.key)) opts.push(`<option value="${esc(p.key)}">${esc(p.label || p.key)}</option>`);
  const keep = sel.value;
  sel.innerHTML = opts.join('');
  sel.value = keep && [...sel.options].some((o) => o.value === keep) ? keep : p.key || '@ask';
  const ps = $('#sPtt') as HTMLSelectElement;
  // Without CAT there's no CAT port: no CAT command and no CAT-port lines.
  for (const o of ps.options) o.disabled = manual && (o.value === 'cat-rts' || o.value === 'cat-dtr');
  (ps.querySelector('option[value=cat]') as HTMLOptionElement).textContent = manual ? 'Nothing: I key the radio myself' : 'CAT command';
  if (manual && ps.value.startsWith('cat-')) ps.value = 'vox';
  const m = ps.value;
  const usesPort = m.startsWith('port-');
  ($('#sPttPortWrap') as HTMLElement).hidden = !usesPort;
  ($('#btnPttTest') as HTMLElement).hidden = m === 'cat' || m === 'vox';
  const cw = ($('#sCwKey') as HTMLSelectElement).value;
  const clash = methodLine(m) && methodLine(m) === methodLine(cw) && m.startsWith('cat-') === cw.startsWith('cat-');
  const name = rigInfo(rig).label;
  $('#sPttNote').textContent = (clash ? '⚠ CW keying uses the same line: pick the other line for one of them. ' : '') + ({
    cat: manual ? 'DitDahDeck won\'t try to transmit (the Digital screen can\'t send). Use the radio\'s PTT, or pick VOX or a Digirig\'s RTS.' : `DitDahDeck tells the ${name} to transmit over CAT. Best for most radios.`,
    vox: 'DitDahDeck sends audio and the interface (SignaLink) or the radio\'s VOX keys the transmitter. Turn VOX on and set its delay short.',
    'cat-rts': `The CAT port's RTS line keys the transmitter.${rig === 'ft710' ? ' FT-710: set RPTT SELECT to RTS for the modes you use (and PC KEYING not to RTS).' : rig === 'trusdx' ? ' (tr)uSDX: RTS keys it, as its manual says.' : ''}`,
    'cat-dtr': `The CAT port's DTR line keys the transmitter.${rig === 'ft710' ? ' FT-710: set RPTT SELECT to DTR (and PC KEYING not to DTR).' : rig === 'trusdx' ? ' Not for the (tr)uSDX: its DTR must stay on.' : ''}`,
    'port-rts': 'The RTS line of another port keys the transmitter: a Digirig\'s PTT works this way (its port shows as CP210x). Keep the radio\'s CAT on its own port.',
    'port-dtr': 'The DTR line of another port keys the transmitter (some home-made and CH340 interfaces).',
  } as Record<string, string>)[m];
  renderLinesNote();
}
function renderLinesNote() {
  const rig = ($('#sRig') as HTMLSelectElement).value as RigModel;
  const l = readLines()!;
  const now = lineStates(rig, l, readPtt(), readCwKey());
  ($('#sLinesRow') as HTMLElement).hidden = rig === 'manual';
  ($('#sLinesNote') as HTMLElement).hidden = rig === 'manual';
  const usual = rig === 'trusdx' ? 'the (tr)uSDX needs DTR on and RTS off (RTS keys it)' : rig === 'qmx' ? 'both off: with CW → Key from USB DTR set, DTR on would key the QMX' : rig === 'ft710' ? 'both off, so the FT-710 doesn\'t transmit if RPTT SELECT or PC KEYING is set to one of them' : 'both off, so nothing keys the radio by accident';
  $('#sLinesNote').textContent = `While connected: DTR ${now.dtr ? 'on' : 'off'}, RTS ${now.rts ? 'on' : 'off'}. Radio's usual: ${usual}. Turn one on only if your interface needs it (some take power from it).${l.rts === 'on' && rig === 'trusdx' ? ' ⚠ RTS on keys the (tr)uSDX.' : ''}`;
}
$('#sPtt').addEventListener('change', renderPttSelect);
$('#sDtr').addEventListener('change', renderLinesNote);
$('#sRts').addEventListener('change', renderLinesNote);
$('#btnPttTest').addEventListener('click', async () => {
  const p = readPtt()!;
  if (!radio || !st.connected) { flash('Connect the radio first', true); return; }
  if (JSON.stringify(p) !== JSON.stringify(settings.ptt)) { flash('Close Settings and connect again to use the new PTT setting, then test', true); return; }
  if (!(await powerOk('digital'))) return;
  try {
    flash('Transmitting for 2 seconds: watch the radio');
    await radio.setPtt(true);
    setTimeout(() => void radio?.setPtt(false).catch((e) => flash((e as Error).message, true)), 2000);
  } catch (e) { await radio.setPtt(false).catch(() => undefined); flash((e as Error).message, true); }
});
$('#btnKeyTest').addEventListener('click', async () => {
  const k = readCwKey();
  if (k.method === 'cat') { flash('Test key is for DTR / RTS keying', true); return; }
  if (!radio || !st.connected) { flash('Connect the radio first', true); return; }
  if (!st.mode.startsWith('CW')) { flash('Put the radio in CW mode first', true); return; }
  if (JSON.stringify(k) !== JSON.stringify(settings.cwKey)) { settings.cwKey = k; save(settings); await closeKeyer(); }
  try {
    const kr = await getKeyer();
    await (radio as { prepareLineKeying?: () => Promise<void> }).prepareLineKeying?.();
    flash(`Key down 2 s on ${kr.label} (${k.method.toUpperCase()}) — watch the PO meter`);
    await kr.hold(2000);
    setTimeout(() => { void (radio as { endLineKeying?: () => Promise<void> } | null)?.endLineKeying?.(); }, 800);
  } catch (e) { flash((e as Error).message, true); }
});
async function closeKeyer() { const k = keyer; keyer = null; keyerOpening = null; if (k) await k.close(); }
/**
 * Open a second serial port to key one of its lines (CW keying or PTT). `pick` remembers the choice.
 * Desktop: Web Serial (the Mac/Windows/Linux app asks which port the first time); Android: one extra USB port.
 */
async function openSecondPort(line: KeyLine, saved: { key: string; label: string }, pick: (p: { key: string; label: string }) => void, title: string, hint: string): Promise<KeyPort> {
  if (platform === 'android') {
    const devs = await listUsbSerial();
    let dev = saved.key ? devs.find((d) => usbKey(d) === saved.key) : undefined;
    if (!dev) {
      const cat = settings.catPort.key;
      const choices = devs.filter((d) => usbKey(d) !== cat);
      dev = (await choose(title, hint, choices.map((d) => ({ label: usbLabel(d), sub: `${d.driver} · USB ${d.vendorId.toString(16)}:${d.productId.toString(16)}`, value: d })))) ?? undefined;
      if (!dev) throw new Error('No port chosen');
      pick({ key: usbKey(dev), label: usbLabel(dev) });
    }
    return new AndroidKeyPort(dev, line);
  }
  if (!webSerialSupported()) throw new Error('This browser can\'t use serial ports');
  let sp: SerialPort;
  let label = saved.label;
  if (platform === 'electron') {
    const picked = new Promise<{ key: string; label: string } | null>((r) => { keyPortPick = { done: r, key: saved.key, title, hint }; });
    const req = navigator.serial.requestPort({});
    const p = await picked;
    if (!p) { await req.catch(() => undefined); throw new Error('No port chosen'); }
    sp = await req;
    label = p.label;
    if (p.key !== saved.key) pick(p);
  } else sp = await navigator.serial.requestPort({});
  return new WebSerialKeyPort(sp, line, label || 'serial port');
}
/** One line of the CAT port as a keying "port" (QMX: Key from USB DTR = USB 1). */
const catLinePort = (line: KeyLine): KeyPort => ({
  label: 'the CAT port', open: async () => undefined,
  set: (on) => setCatLine(line, on), close: async () => { await setCatLine(line, false).catch(() => undefined); },
});
async function openKeyer(): Promise<LineKeyer> {
  const m = settings.cwKey.method;
  const line: KeyLine = methodLine(m) ?? 'dtr';
  const port = m.startsWith('cat-') ? catLinePort(line)
    : await openSecondPort(line, settings.cwKey, (p) => { settings.cwKey = { ...settings.cwKey, ...p }; save(settings); }, 'Choose the CW keying port', cwKeyHint);
  await port.open();
  log('info', `CW keying on ${port.label} (${line.toUpperCase()})`);
  return new LineKeyer(port);
}
async function getKeyer(): Promise<LineKeyer> {
  if (keyer) return keyer;
  keyerOpening ??= openKeyer().then((k) => (keyer = k)).finally(() => { keyerOpening = null; });
  return keyerOpening;
}
setUsbChooser((devices) => choose('Choose the radio port', portHint(), devices.map((d) => ({
  label: `${d.name} — port ${d.port + 1}`, sub: `${d.driver} · USB ${d.vendorId.toString(16)}:${d.productId.toString(16)}`, value: d,
}))));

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
  activatorOf: (call) => { const sp = spotOf(call); return sp ? { sig: sp.sig, refs: sp.refs.map((r) => r.id) } : undefined; },
  cqWord: resolveCqWord,
  powerOk: () => powerOk('digital'),
  stateOf: (call) => rosterState(call),
  heardMe: () => rosterHeard(),
  onOther: (m) => { setTimeout(() => { void strip.setDigiOther(m); syncKbdLog(); }, 0); },
  onOtherTune: (hz) => { if (strip.KBD_MODES.includes(strip.wfMode)) strip.startKbdDecoder(hz); },
  programs: PROGRAMS,
  onPalette: () => strip.syncWfLook(),
  onTarget: (t) => { mappaneUi.qsoTarget = t; drawQsoTarget(); },
  onDecoded: (list, mode, slot) => {
    if (settings.udp.sendDecodes) {
      const tms = slot % 86_400_000;
      for (const d of list) udp.decode({ isNew: true, timeMs: tms, snr: d.snr, dt: (d as { dt?: number }).dt ?? 0, df: d.freq, mode: mode === 'FT4' ? '+' : '~', message: d.msg });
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
// Again once the toolbar layout has been applied (it can rebuild the rig bar).
setTimeout(() => placeDigiSelectors(settings.ft8Mode), 0);
ft8.setVisible(settings.ft8Mode);
placePane();

/**
 * The word for "CQ <word> K7STY DM43". AUTO uses the program you're activating (if it fits FT8's 4 letters).
 * A program word (POTA, SOTA…) when you aren't activating that program asks you to set your activation first.
 */
const FT8_PROGRAM_WORD: Record<string, string> = { POTA: 'POTA', SOTA: 'SOTA', WWFF: 'WWFF', HOTA: 'HOTA', GMA: 'GMA', HEMA: 'HEMA', WWBOTA: 'BOTA' };
async function resolveCqWord(): Promise<string | null> {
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
  get HUNTED_KEY() { return HUNTED_KEY; },
  get SIGS() { return SIGS; },
  get SIG_COLORS() { return SIG_COLORS; },
  get SIG_COLORS_BASE() { return SIG_COLORS_BASE; },
  get actEditorOnActivate() { return actEditorOnActivate; },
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
  get offlineDeps() { return offlineDeps; },
  get pane() { return pane; },
  get phone() { return phone; },
  get psk() { return psk; },
  get radio() { return radio; },
  get readCwKey() { return readCwKey; },
  get readEvents() { return readEvents; },
  get readLines() { return readLines; },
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
  inp('#spFreq').value = st.connected ? (st.freqHz / 1000).toFixed(1) : qFreq.value;
  ($('#spMode') as HTMLSelectElement).value = st.connected ? (adifMode(st.mode).mode === 'SSB' ? 'SSB' : adifMode(st.mode).mode) : qMode.value;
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
    : '<p class="hint">Add what you are activating in ⚙︎ Settings first.</p>';
  ($('#btnSendSpot') as HTMLButtonElement).disabled = !acts.length;
  dlgSpot.showModal();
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

// ======================================================================
// Online logbooks, POTA files, awards
// ======================================================================
/** Save one or more text files: share sheet where available (Android), otherwise downloads. */
const saveFiles = (files: SaveFile[]) => saveFilesNow(files, flash);
const backupUi = initBackup({
  backup: () => settings.backup, save: () => save(settings), qsos: () => qsos, history: () => history.qsos,
  flash, saveFiles, settingsPane: settingsPane('sync'), menuAfter: $('#btnExport'),
  restore: async (files) => {
    for (const f of files) {
      const recs = parseAdif(f.text).map(adifToQso).filter((q): q is Qso => !!q);
      if (!recs.length) continue;
      if (/imported/.test(f.name)) await addToHistory(history, recs, f.name);
      else { qsos = recs; backfillDistance(qsos, settings.myGrid); saveLog(qsos); }
    }
    wbIndex = null; renderLog(); updateQInfo();
    flash(`Log put back from the phone's backup: ${qsos.length} QSOs${history.qsos.length ? ` and ${history.qsos.length} imported` : ''}.`);
  },
});
// ---------- Sync between devices (Google Drive app folder) and settings files ----------
const sync = initSync({
  settings: () => settings as unknown as Record<string, unknown> & { sync: Settings['sync'] },
  saveSettings: () => save(settings),
  qsos: () => qsos,
  setQsos: (list) => { qsos = list; saveLog(qsos); wbIndex = null; renderLog(); updateQInfo(); actView.render(); renderActStrip(); },
  settingsChanged: () => { applyDisplay(); ft8.applySettings(); render(st); updateQInfo(); renderActStrip(); renderSpots(); if (($('#dlgSettings') as HTMLDialogElement).open) fillSettingsForm(); },
  storesChanged: (keys) => {
    if (keys.some((k) => /conf/.test(k))) { reloadConf(); renderLog(); }
    if (keys.includes('ditdahdeck.huntedParks.v1')) { try { importedParks = JSON.parse(localStorage.getItem('ditdahdeck.huntedParks.v1') ?? '[]'); } catch { /* keep */ } huntedCache = null; renderSpots(); }
    if (keys.includes('ditdahdeck.activatedParks.v1')) { try { importedActivated = JSON.parse(localStorage.getItem('ditdahdeck.activatedParks.v1') ?? '{}'); } catch { /* keep */ } }
    if (keys.includes('ditdahdeck.uploads.v1')) renderLog();
  },
  history: async () => history,
  setHistory: async (h) => { history = { qsos: h.qsos, files: h.files }; await saveHistory(history); wbIndex = null; renderLog(); updateQInfo(); },
  ready: () => ({ log: logReady, hist: histReady }),
  defaultDevice: platform === 'electron' ? desktopOsName() : platform === 'android' ? (window.matchMedia('(min-width: 700px)').matches ? 'Tablet' : 'Phone') : 'Browser',
});
onLogSaved(() => sync.soon());
onHistorySaved(() => sync.soonHist());
onSettingsSaved(() => sync.soon());
initSyncUi({
  pane: settingsPane('sync'), settings: () => settings as unknown as Record<string, unknown> & { sync: Settings['sync'] }, save: () => save(settings),
  sync, saveFiles, flash, version: __APP_VERSION__,
  beforeRestart: async () => { await unkeyAll(); saveLog(qsos); },
});

type ApiTarget = 'qrz' | 'clublog' | 'wrl' | 'eqsl';
const TARGET_NAME: Record<UploadTarget, string> = { qrz: 'QRZ', clublog: 'Club Log', wrl: 'World Radio League', lotw: 'LoTW', eqsl: 'eQSL' };
const eqCreds = () => ({ user: settings.uploads.eqslUser || settings.myCall, password: settings.uploads.eqslPassword, nickname: settings.uploads.eqslNickname });
/** Upload failures are shown (once a minute per service) instead of only going to the CAT log. */
const upErrShown: Record<string, number> = {};
function showUploadError(where: string, msg: string) {
  if (Date.now() - (upErrShown[where] ?? 0) < 60_000) return;
  upErrShown[where] = Date.now();
  flash(msg, true);
}
async function uploadOne(q: Qso, where: ApiTarget): Promise<boolean> {
  const u = settings.uploads;
  if (isUploaded(where, q.id)) return true;
  try {
    const r = where === 'qrz' ? await qrzInsert(u.qrzKey, q) : where === 'wrl' ? await wrlInsert(u, q) : where === 'eqsl' ? await eqslInsert(eqCreds(), q) : await clublogInsert(u, q);
    if (r.ok) { markUploaded(where, q.id); return true; }
    log('err', `${TARGET_NAME[where]} upload of ${q.call}: ${r.message}`);
    showUploadError(where, `${TARGET_NAME[where]}: ${q.call} not uploaded — ${r.message.replace(/^(World Radio League|eQSL):?\s*/, '')}`);
  } catch (e) { log('err', `${TARGET_NAME[where]} upload of ${q.call}: ${(e as Error).message}`); showUploadError(where, `${TARGET_NAME[where]} upload failed: ${(e as Error).message}`); }
  return false;
}
async function autoUpload(q: Qso) {
  if (settings.uploads.hold) return; // held for review: sent with "Upload pending" or "Send selected"
  if (platform === 'web' || !navigator.onLine) return; // offline: stays pending, uploaded when back online
  const u = settings.uploads;
  if (u.qrzAuto && u.qrzKey) await uploadOne(q, 'qrz');
  if (u.clublogAuto && u.clublogEmail && u.clublogApi) await uploadOne(q, 'clublog');
  if (u.wrlAuto && u.wrlKey) await uploadOne(q, 'wrl');
  if (u.eqslAuto && u.eqslPassword) await uploadOne(q, 'eqsl');
  renderLog();
}
async function uploadPending(quiet = false) {
  const u = settings.uploads;
  const targets: ApiTarget[] = [];
  if (u.qrzKey) targets.push('qrz');
  if (u.clublogEmail && u.clublogApi) targets.push('clublog');
  if (u.wrlKey) targets.push('wrl');
  if (u.eqslPassword) targets.push('eqsl');
  if (!targets.length) { if (!quiet) flash('Add QRZ, Club Log, World Radio League or eQSL details in Settings → Accounts first', true); return; }
  if (platform === 'web') { if (!quiet) flash('Uploads need the desktop or Android app', true); return; }
  if (!navigator.onLine) { if (!quiet) flash('No internet right now — the QSOs stay pending and go up when you\'re back online', true); return; }
  let ok = 0, failed = 0;
  for (const where of targets) {
    for (const q of qsos.filter((x) => !isUploaded(where, x.id))) { if (await uploadOne(q, where)) ok++; else failed++; await new Promise((r) => setTimeout(r, where === 'wrl' ? 1100 : where === 'eqsl' ? 600 : 250)); }
  }
  renderLog();
  if (!quiet || failed) flash(`Uploaded ${ok}${failed ? `, ${failed} failed (see CAT traffic log)` : ''}`, failed > 0);
}
$('#btnUploadPending').addEventListener('click', () => openActFiles({ title: 'Upload to online logbooks' }));
/** Send (or send again) the chosen QSOs to every online logbook that's set up. */
async function uploadSelected(list: Qso[]) {
  if (!list.length) return;
  const u = settings.uploads;
  const targets: ApiTarget[] = [];
  if (u.qrzKey) targets.push('qrz');
  if (u.clublogEmail && u.clublogApi) targets.push('clublog');
  if (u.wrlKey) targets.push('wrl');
  if (u.eqslPassword) targets.push('eqsl');
  const lotw = platform === 'electron' && !!u.lotwLocation;
  if (!targets.length && !lotw) { flash('Add QRZ, Club Log, World Radio League, eQSL or LoTW details in Settings → Accounts first', true); return; }
  if (platform === 'web') { flash('Uploads need the desktop or Android app', true); return; }
  if (!navigator.onLine) { flash('No internet right now', true); return; }
  const names = [...targets.map((t) => TARGET_NAME[t]), ...(lotw ? ['LoTW'] : [])].join(', ');
  if (!confirm(`Send ${list.length} QSO${list.length === 1 ? '' : 's'} to ${names}? QSOs already there are sent again (the services ignore exact duplicates).`)) return;
  let ok = 0, failed = 0;
  for (const where of targets) {
    for (const q of list) { if (await uploadOne(q, where)) ok++; else failed++; await new Promise((r) => setTimeout(r, where === 'wrl' ? 1100 : where === 'eqsl' ? 600 : 250)); }
  }
  if (lotw) await lotwUpload(true, list);
  renderLog();
  flash(`Sent ${ok}${failed ? `, ${failed} failed (see CAT traffic log)` : ''}${lotw ? ' · LoTW signed with TQSL' : ''}`, failed > 0);
}
// Activations logged without signal: catch up when the connection comes back (and shortly after start-up).
const anyAutoUpload = () => { const u = settings.uploads; return !u.hold && (u.qrzAuto && u.qrzKey) || (u.clublogAuto && u.clublogApi) || (u.wrlAuto && u.wrlKey) || (u.eqslAuto && u.eqslPassword); };
window.addEventListener('online', () => { setTimeout(() => { if (anyAutoUpload()) void uploadPending(true); }, 5000); });
setTimeout(() => { if (anyAutoUpload() && navigator.onLine) void uploadPending(true); }, 20_000);
setInterval(() => { const u = settings.uploads; if (!u.hold && (u.qrzAuto && u.qrzKey) || (u.clublogAuto && u.clublogApi) || (u.wrlAuto && u.wrlKey) || (u.eqslAuto && u.eqslPassword)) void uploadPending(true); }, 10 * 60_000);

// ---- World Radio League logbooks ----
$('#btnWrlBooks').addEventListener('click', async () => {
  const key = inp('#upWrlKey').value.trim();
  if (!key) { $('#wrlNote').textContent = 'Paste your API key first.'; return; }
  if (platform === 'web') { $('#wrlNote').textContent = 'Needs the desktop or Android app.'; return; }
  $('#wrlNote').textContent = 'Loading logbooks…';
  try {
    const books = await wrlLogbooks(key);
    const sel = $('#upWrlBook') as HTMLSelectElement;
    const cur = sel.value || settings.uploads.wrlLogbook;
    sel.innerHTML = '<option value="">Default logbook</option>' + books.map((b) => `<option value="${esc(b.id)}" ${b.locked ? 'disabled' : ''}>${esc(b.name)}${b.call ? ` (${esc(b.call)})` : ''}${b.locked ? ' — locked' : ''}</option>`).join('');
    sel.value = books.some((b) => b.id === cur) ? cur : books.length === 1 ? books[0].id : '';
    $('#wrlNote').textContent = `${books.length} logbook${books.length === 1 ? '' : 's'} found${books.length > 1 ? ' — pick one' : ''}`;
  } catch (e) { $('#wrlNote').textContent = `Couldn't load logbooks: ${(e as Error).message}`; }
});

// ---- eQSL received ----

$('#btnEqConf').addEventListener('click', async () => {
  const c = { user: inp('#upEqUser').value.trim() || settings.myCall, password: inp('#upEqPass').value, nickname: inp('#upEqNick').value.trim() };
  if (!c.user || !c.password) { $('#eqNote').textContent = 'Enter your eQSL username and password first.'; return; }
  if (platform === 'web') { $('#eqNote').textContent = 'Needs the desktop or Android app.'; return; }
  $('#eqNote').textContent = 'Downloading from eQSL…';
  try {
    const n = await pullEqsl(c); renderLog();
    $('#eqNote').textContent = `${n} new eQSL${n === 1 ? '' : 's'} · ${eqslConf.keys.size} received in all`;
  } catch (e) { $('#eqNote').textContent = (e as Error).message; }
});

// ---- TQSL station locations ----
$('#btnLotwFind').addEventListener('click', async () => {
  const r = await tqslLocations();
  if (!r.found) { $('#lotwNote').textContent = 'Couldn\'t find TQSL\'s station locations. Open TQSL and create one (Station Locations tab).'; return; }
  $('#lotwLocs').innerHTML = r.locations.map((l) => `<option value="${esc(l.name)}">${esc(l.call)}${l.grid ? ` ${esc(l.grid)}` : ''}</option>`).join('');
  const cur = inp('#upLotwLoc').value.trim();
  const pick = r.locations.find((l) => l.name === cur) ?? (r.locations.length === 1 ? r.locations[0] : r.locations.find((l) => l.call.toUpperCase() === settings.myCall.toUpperCase()));
  if (pick) { inp('#upLotwLoc').value = pick.name; if (!inp('#upLotwCall').value) inp('#upLotwCall').value = pick.call; }
  $('#lotwNote').textContent = r.locations.length
    ? `TQSL locations: ${r.locations.map((l) => `${l.name} (${l.call})`).join(', ')}`
    : 'TQSL has no station locations yet. Create one in TQSL first.';
});

// ---- World Radio League key test ----
$('#btnWrlTest').addEventListener('click', async () => {
  const key = inp('#upWrlKey').value.trim();
  if (!key) { $('#wrlNote').textContent = 'Paste your API key first.'; return; }
  if (platform === 'web') { $('#wrlNote').textContent = 'Needs the desktop or Android app (WRL doesn\'t allow web pages to call it).'; return; }
  $('#wrlNote').textContent = 'Checking…';
  try { $('#wrlNote').textContent = await wrlCheck(key); } catch (e) { $('#wrlNote').textContent = (e as Error).message; }
});

// ---- LoTW ----

function lotwStatus() {
  const unsent = qsos.filter((q) => !isUploaded('lotw', q.id)).length;
  return `${unsent} QSO${unsent === 1 ? '' : 's'} not yet sent to LoTW · ${lotwConf.keys.size} confirmation${lotwConf.keys.size === 1 ? '' : 's'}${lotwConf.since ? ` (checked ${lotwConf.since})` : ''}`;
}
async function lotwUpload(quiet = false, only?: Qso[], interactive = false) {
  const u = { ...settings.uploads, lotwLocation: inp('#upLotwLoc').value.trim() || settings.uploads.lotwLocation, lotwTqslPath: inp('#upLotwPath').value.trim() || settings.uploads.lotwTqslPath,
    lotwCall: inp('#upLotwCall').value.trim().toUpperCase() || settings.uploads.lotwCall };
  const list = only ?? qsos.filter((q) => !isUploaded('lotw', q.id));
  if (!list.length) { if (!quiet) flash('Everything is already sent to LoTW'); return; }
  if (!u.lotwLocation) { if (!quiet) flash('Set your TQSL station location name in Settings → Accounts → LoTW first', true); return; }
  $('#lotwNote').textContent = interactive ? `TQSL is open: sign the ${list.length} QSOs there (it asks for your certificate's password if it has one)…` : `Signing ${list.length} QSOs with TQSL…`;
  try {
    const r = await tqslSign(lotwAdif(list), { location: u.lotwLocation, path: u.lotwTqslPath, call: u.lotwCall || undefined, interactive });
    if (!r.found) { $('#lotwNote').textContent = 'TQSL isn\'t installed (or set its path). Get it from arrl.org/tqsl-download.'; if (!quiet) flash('TQSL not found', true); return; }
    const msg = TQSL_CODES[r.code] ?? `TQSL exit code ${r.code}`;
    if (tqslOk(r.code)) { for (const q of list) markUploaded('lotw', q.id); renderLog(); }
    else log('err', `LoTW: ${msg}. ${r.out}`);
    const detail = !tqslOk(r.code) ? (r.out.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !/^TQSL Version/i.test(l)).slice(-2).join(' ') || '') : '';
    const pw = !tqslOk(r.code) && !interactive && /password|passphrase|private key/i.test(r.out);
    $('#lotwNote').textContent = pw ? 'Your callsign certificate has a password, so TQSL needs to ask for it: press "Sign in TQSL…".' : `${msg}${detail ? `: ${detail}` : ''}. ${lotwStatus()}`;
    if (!quiet || !tqslOk(r.code)) flash(`LoTW: ${msg}`, !tqslOk(r.code));
  } catch (e) { $('#lotwNote').textContent = (e as Error).message; if (!quiet) flash((e as Error).message, true); }
}
$('#btnLotwUp').addEventListener('click', () => void lotwUpload());
$('#btnLotwUpTq').addEventListener('click', () => void lotwUpload(false, undefined, true));
$('#btnLotwExport').addEventListener('click', async () => {
  const list = qsos.filter((q) => !isUploaded('lotw', q.id));
  if (!list.length) { flash('Everything is already sent to LoTW'); return; }
  await downloadText(`lotw-${(settings.myCall || 'log').replace(/\//g, '-')}-${new Date().toISOString().slice(0, 10)}.adi`, lotwAdif(list));
  if (confirm(`Saved ${list.length} QSOs for TQSL. Mark them as sent to LoTW? (Choose Cancel if you might not sign this file.)`)) { for (const q of list) markUploaded('lotw', q.id); renderLog(); }
  $('#lotwNote').textContent = lotwStatus();
});
$('#btnLotwConf').addEventListener('click', async () => {
  const user = inp('#upLotwUser').value.trim(), pass = inp('#upLotwPass').value;
  if (!user || !pass) { $('#lotwNote').textContent = 'Enter your LoTW website username and password first.'; return; }
  if (platform === 'web') { $('#lotwNote').textContent = 'Needs the desktop or Android app.'; return; }
  $('#lotwNote').textContent = 'Downloading confirmations from LoTW…';
  try {
    const n = await pullLotw(user, pass); renderLog();
    $('#lotwNote').textContent = `${n} new confirmation${n === 1 ? '' : 's'}. ${lotwStatus()}`;
  } catch (e) { $('#lotwNote').textContent = (e as Error).message; }
});
/** Check LoTW and eQSL for new confirmations with the saved accounts (apps only). */
async function checkConfirmations(quiet: boolean): Promise<string> {
  if (platform === 'web') return 'Checking confirmations needs the desktop or Android app.';
  const u = settings.uploads;
  const out: string[] = [];
  let total = 0;
  if (u.lotwUser && u.lotwPassword) { try { const n = await pullLotw(u.lotwUser, u.lotwPassword); renderLog(); total += n; out.push(`LoTW: ${n} new`); } catch (e) { out.push(`LoTW: ${(e as Error).message}`); } }
  if (u.eqslPassword && (u.eqslUser || settings.myCall)) { try { const n = await pullEqsl({ user: u.eqslUser || settings.myCall, password: u.eqslPassword, nickname: u.eqslNickname }); renderLog(); total += n; out.push(`eQSL: ${n} new`); } catch (e) { out.push(`eQSL: ${(e as Error).message}`); } }
  if (!out.length) return 'Set up LoTW or eQSL in Settings → Accounts to check confirmations.';
  try { localStorage.setItem('ditdahdeck.confCheck.v1', String(Date.now())); } catch { /* full */ }
  if (!quiet || total) flash(`${total} new confirmation${total === 1 ? '' : 's'} (${out.join(' · ')})`);
  return out.join(' · ');
}
// Every 6 hours (and a minute after start if it's been that long), when an account is set up.
const confDue = () => Date.now() - Number(localStorage.getItem('ditdahdeck.confCheck.v1') || 0) > 6 * 3600_000;
setTimeout(() => { if (confDue() && navigator.onLine) void checkConfirmations(true); }, 60_000);
setInterval(() => { if (confDue() && navigator.onLine) void checkConfirmations(true); }, 30 * 60_000);
setInterval(() => { if (platform === 'electron' && !settings.uploads.hold && settings.uploads.lotwAuto && settings.uploads.lotwLocation) void lotwUpload(true); }, 30 * 60_000);

// Activation log files (every programme) + online-logbook catch-up
const dlgPota = $('#dlgPota') as HTMLDialogElement;
let actG: ActGroup[] = [];
const actUploads = initActUploads({ settings: () => settings, save: () => save(settings), flash, groups: () => actG, version: __APP_VERSION__ });
let actPreselect: Set<string> | null = null;
/** The first and last QSO times of an activation (ms). */
const groupSpan = (g: ActGroup): [number, number] => { const t = g.qsos.map((q) => Date.parse(q.timeOn)).filter(Number.isFinite); return t.length ? [Math.min(...t), Math.max(...t)] : [0, 0]; };
/**
 * The most recent activation: the references worked last, together (an n-fer is several references at once, so all
 * whose QSOs overlap the newest one, give or take an hour).
 */
function recentGroups(): Set<ActGroup> {
  const spans = actG.map((g) => [g, groupSpan(g)] as const);
  const newest = spans.reduce<readonly [ActGroup, [number, number]] | null>((m, x) => (!m || x[1][1] > m[1][1] ? x : m), null);
  if (!newest) return new Set();
  const [a, b] = newest[1], hr = 3600_000;
  return new Set(spans.filter(([, [s0, s1]]) => s1 >= a - hr && s0 <= b + hr).map(([g]) => g));
}
function inWhen(g: ActGroup, when: string): boolean {
  if (when === 'all') return true;
  if (when === 'recent') return recentGroups().has(g);
  const days = when === '24h' ? 1 : when === '7d' ? 7 : 30;
  return groupSpan(g)[1] >= Date.now() - days * 86_400_000;
}
function renderActFiles() {
  const sig = ($('#potaSig') as HTMLSelectElement).value;
  const when = ($('#potaWhen') as HTMLSelectElement).value;
  const list = actG.filter((g) => (!sig || g.sig === sig) && inWhen(g, when));
  $('#potaCount').textContent = `${list.length} activation${list.length === 1 ? '' : 's'}`;
  $('#potaList').innerHTML = list.length ? list.map((g) => {
    const i = actG.indexOf(g);
    const goal = FILE_GOALS[g.sig] ?? 0;
    const okN = !goal || g.qsos.length >= goal;
    const checked = actPreselect ? actPreselect.has(groupKey(g)) : (i < 4 && g.date === actG[0].date);
    return `<label class="potarow"><input type="checkbox" data-pg="${i}" ${checked ? 'checked' : ''} />
      <b class="pill">${esc(g.sig)}</b> <b class="mono">${esc(g.ref)}</b> <span class="mono">${g.date}</span>
      <span class="${okN ? 'ok' : 'warn'}">${g.qsos.length} QSO${g.qsos.length === 1 ? '' : 's'}${goal ? (okN ? ' ✓' : ` (needs ${goal})`) : ''}</span>
      <span class="hint">${esc(cachedRef(g.sig, g.ref)?.name ?? '')} · ${esc(activationFile(g, settings.myCall, __APP_VERSION__).how)}</span></label>`;
  }).join('') : '<p class="hint">No activations in DitDahDeck\'s log yet. Set what you\'re activating before logging.</p>';
}
function renderUploadNote() {
  const u = settings.uploads;
  const parts: string[] = [];
  const pend = (w: UploadTarget) => qsos.filter((q) => !isUploaded(w, q.id)).length;
  if (u.qrzKey) parts.push(`QRZ ${pend('qrz')}`);
  if (u.clublogEmail && u.clublogApi) parts.push(`Club Log ${pend('clublog')}`);
  if (u.wrlKey) parts.push(`World Radio League ${pend('wrl')}`);
  if (u.eqslPassword) parts.push(`eQSL ${pend('eqsl')}`);
  if (platform === 'electron' && u.lotwLocation) parts.push(`LoTW ${pend('lotw')}`);
  $('#potaUpNote').textContent = parts.length
    ? `QSOs not yet uploaded: ${parts.join(' · ')}. QSOs logged without internet stay here until they're uploaded${navigator.onLine ? '.' : ' — you look offline right now.'}`
    : 'No online logbooks set up (Settings → Accounts: QRZ, Club Log, World Radio League, eQSL, LoTW).';
  ($('#btnPotaUpload') as HTMLButtonElement).disabled = !parts.length;
}
function openActFiles(opts: { preselect?: ActGroup[]; title?: string } = {}) {
  actG = activationGroups(qsos);
  actPreselect = opts.preselect ? new Set(opts.preselect.map(groupKey)) : null;
  const sigs = [...new Set(actG.map((g) => g.sig))];
  ($('#potaSig') as HTMLSelectElement).innerHTML = '<option value="">All</option>' + sigs.map((x) => `<option>${esc(x)}</option>`).join('');
  $('#potaTitle').textContent = opts.title ?? 'Activation log files';
  // Just finished: only that activation (change Show for older ones). Opened from the menu: the last 30 days.
  ($('#potaWhen') as HTMLSelectElement).value = opts.preselect ? 'recent' : (actG.length > 20 ? '30d' : 'all');
  renderActFiles();
  renderUploadNote();
  actUploads.renderNotes();
  if (!dlgPota.open) dlgPota.showModal();
}
$('#btnPotaFiles').addEventListener('click', () => openActFiles());
$('#potaSig').addEventListener('change', renderActFiles);
$('#potaList').addEventListener('change', () => actUploads.renderNotes());
$('#potaWhen').addEventListener('change', renderActFiles);
$('#btnPotaSave').addEventListener('click', async () => {
  const chosen = [...document.querySelectorAll<HTMLInputElement>('[data-pg]')].filter((c) => c.checked).map((c) => actG[Number(c.dataset.pg)]);
  if (!chosen.length) return;
  await saveFiles(chosen.map((g) => {
    const f = activationFile(g, settings.myCall, __APP_VERSION__);
    return { name: f.name, text: f.text, about: { sig: g.sig, ref: g.ref, name: cachedRef(g.sig, g.ref)?.name ?? '', date: g.date, qsos: g.qsos.length, how: f.how } };
  }));
});
$('#btnPotaUpload').addEventListener('click', async () => {
  const b = $('#btnPotaUpload') as HTMLButtonElement;
  b.disabled = true; b.textContent = 'Uploading…';
  await uploadPending();
  if (platform === 'electron' && settings.uploads.lotwLocation) await lotwUpload(true);
  b.textContent = 'Upload pending now';
  renderUploadNote();
});

// Awards
const dlgAwards = $('#dlgAwards') as HTMLDialogElement;
let gridLayer: L.LayerGroup | null = null;
async function renderAwards() {
  $('#awBody').innerHTML = '<p class="hint">Working it out…</p>';
  await loadDxcc();
  const a = computeAwards(allQsos(), dxccOf, ($('#awBand') as HTMLSelectElement).value, ($('#awMode') as HTMLSelectElement).value as ModeClass);
  // pota.app lists (all bands/modes) count too when no band/mode filter is set.
  const unfiltered = !($('#awBand') as HTMLSelectElement).value && !($('#awMode') as HTMLSelectElement).value;
  if (unfiltered) {
    for (const r of importedParks) a.parksHunted.add(r);
    for (const [r, n] of Object.entries(importedActivated)) a.parksActivated.set(r, Math.max(n, a.parksActivated.get(r) ?? 0));
  }
  const conts = ['NA', 'SA', 'EU', 'AF', 'AS', 'OC', 'AN'];
  const dx = [...a.dxcc.values()].sort((x, y) => x.name.localeCompare(y.name));
  const act = [...a.parksActivated.entries()].sort((x, y) => y[1] - x[1]);
  $('#awBody').innerHTML = `
    <p class="hint">${a.qsos} QSOs counted (your DitDahDeck log plus imported history).</p>
    ${settings.events.filter((e) => e.calls.length).map((e) => { const pr = progress(e, allQsos()); return `<section><h3>${esc(e.emoji)} ${esc(e.name)} <span class="awn">${progressLabel(pr)}</span>${pr.done ? ' <span class="ok">complete</span>' : ''}</h3>
      <div class="wasgrid">${e.calls.filter((c) => !c.includes('*')).map((c, i, arr) => { const nth = arr.slice(0, i).filter((x) => x === c).length; return `<span class="${(pr.contexts.get(c)?.size ?? 0) > nth ? 'yes' : ''}">${esc(c)}</span>`; }).join('')}${[...pr.worked.keys()].filter((c) => !e.calls.includes(c)).map((c) => `<span class="yes">${esc(c)}</span>`).join('')}${(e.bonus ?? []).map((c) => `<span class="${pr.bonus.has(c) ? 'yes' : ''}" title="Bonus">${esc(c)}★</span>`).join('')}</div>
      <p class="hint">${esc(e.start)} → ${esc(e.end)}${isActive(e) ? ' · on now' : ''}</p></section>`; }).join('')}
    <section><h3>Worked All States <span class="awn">${a.states.size}/50</span></h3>
      <div class="wasgrid">${US_STATES.map((st2) => `<span class="${a.states.has(st2) ? 'yes' : ''}" title="${a.states.get(st2) ?? 'not yet'}">${st2}</span>`).join('')}</div>
      ${a.states.size < 50 ? `<p class="hint">Needed: ${US_STATES.filter((x) => !a.states.has(x)).join(' ')}</p>` : '<p class="ok">All 50 worked!</p>'}</section>
    <section><h3>DXCC <span class="awn">${a.dxcc.size}</span></h3>
      <p class="hint">${conts.map((c) => `${c} ${dx.filter((d) => d.continent === c).length}`).join(' · ')}</p>
      <div class="dxlist">${dx.map((d) => `<span title="first ${d.first}">${esc(d.name)}</span>`).join('')}</div></section>
    <section><h3>Grids <span class="awn">${a.grids.size}</span></h3>
      <div class="dxlist mono">${[...a.grids.keys()].sort().map((g) => `<span>${g}</span>`).join('')}</div></section>
    <section><h3>POTA <span class="awn">${a.parksHunted.size} hunted · ${a.parksActivated.size} activated</span></h3>
      ${act.length ? `<div class="dxlist">${act.map(([p2, n]) => `<span>${esc(p2)}${n > 1 ? ` ×${n}` : ''}</span>`).join('')}</div>` : '<p class="hint">No valid activations (10+ QSOs in a UTC day) logged in DitDahDeck yet.</p>'}
      <p class="hint">${unfiltered ? 'Includes the hunted and activated park lists imported from pota.app (Settings → Spots &amp; alerts).' : 'With a band or mode picked, only QSOs in your logs count (pota.app lists have no band/mode).'}</p></section>`;
  ($('#btnGridMap') as HTMLButtonElement).onclick = () => {
    if (pane() !== 'map') setPane('map');
    setTimeout(() => {
      ensureMap();
      if (!mappaneUi.map) return;
      gridLayer?.remove();
      gridLayer = L.layerGroup(  [...a.grids.keys()].map((g) => L.rectangle(gridBounds(g), { color: goodColor(), weight: 0.6, fillOpacity: 0.25 }).bindTooltip(g))).addTo(mappaneUi.map);
      flash(`${a.grids.size} worked grids on the map — click Map twice to clear`);
    }, 100);
    dlgAwards.close();
  };
}
$('#btnAwards').addEventListener('click', () => void openStatsUi(statsDeps()));
const qslNeed = initQslNeed({
  qsos: allQsos, confirmed: (q) => isLotwConfirmed(q) || isEqslConfirmed(q),
  dxccName: (q) => dxccOf(q.call)?.name ?? (q.dxcc ? `DXCC ${q.dxcc}` : null),
  loadDxcc, exportAdif: (list, name) => void saveAdif(list, name),
  uploadedTo: (q) => (['qrz', 'clublog', 'wrl', 'eqsl', 'lotw'] as UploadTarget[]).filter((t) => isUploaded(t, q.id)).map((t) => ({ qrz: 'QRZ', clublog: 'Club Log', wrl: 'WRL', eqsl: 'eQSL', lotw: 'LoTW' } as Record<string, string>)[t] ?? t),
  checkNow: () => checkConfirmations(false),
});
$('#btnQslNeed').addEventListener('click', () => void qslNeed.open());
const statsDeps = (): StatsDeps => ({
  qsos: allQsos, confirmed: (q) => isLotwConfirmed(q) || isEqslConfirmed(q), dxccOf, loadDxcc,
  miles: (q) => qsoMiles(q, settings.myGrid), units: () => settings.units, events: () => settings.events,
  sigColor: (sig) => SIG_COLORS[sig] ?? '#8b9bab',
  importedPota: () => ({ hunted: importedParks, activated: importedActivated }),
  showGrids: (grids) => {
    if (pane() !== 'map') setPane('map');
    setTimeout(() => {
      ensureMap(); if (!mappaneUi.map) return;
      gridLayer?.remove();
      gridLayer = L.layerGroup(grids.map((g) => L.rectangle(gridBounds(g), { color: goodColor(), weight: 0.6, fillOpacity: 0.25 }).bindTooltip(g))).addTo(mappaneUi.map);
      flash(`${grids.length} worked grids on the map — click Map twice to clear`);
    }, 100);
  },
  openCall: (c) => void openCallCard(c),
});
($('#awBand') as HTMLSelectElement).addEventListener('change', () => void renderAwards());
($('#awMode') as HTMLSelectElement).addEventListener('change', () => void renderAwards());

// ======================================================================
// Rig panel (filters, noise, AGC, split, RIT…) and rig profiles
// ======================================================================
let rigVals: Record<string, number> = {};
let rigTouchedAt = 0;
let rigPanelTimer: ReturnType<typeof setInterval> | null = null;
let rigPanelMode = '';
function renderRigPanel() {
  const el = $('#rigPanel');
  const ctrls: RigControl[] = radio?.controls?.() ?? [];
  if (!radio || !st.connected) { el.innerHTML = `<span class="hint">${st.connected ? 'No extra controls for this radio.' : 'Connect the radio to use these controls.'}</span>`; return; }
  rigPanelMode = st.mode;
  const groups = ['Receive', 'Filter', 'Noise', 'Transmit'] as const;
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
  }).join('');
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

// ---- Profiles ----
function currentProfile(name: string): RigProfile {
  return { name, rig: settings.rig, baudRate: settings.baudRate, stopBits: settings.stopBits, cwSlot: settings.cwSlot,
    powerW: st.connected && st.powerW !== null ? st.powerW : undefined, ft8Input: settings.ft8.input, ft8Output: settings.ft8.output,
    ft8Level: settings.ft8.level, cqMod: settings.ft8.cqMod, vkSource: settings.vk.source, catPort: { ...settings.catPort },
    manualRig: settings.rig === 'manual' && settings.manualRig ? { ...settings.manualRig } : undefined,
    netRig: isNetRig(settings.rig) && settings.netRig ? { ...settings.netRig } : undefined, civAddr: isIcom(settings.rig) || isXiegu(settings.rig) ? settings.civAddr : undefined };
}
function renderProfiles() {
  const sel = $('#profSel') as HTMLSelectElement;
  sel.hidden = !settings.profiles.length;
  // Names are kept to 15 characters; older, longer ones are shortened here so the bar stays tidy.
  const short = (n: string) => (n.length > 15 ? `${n.slice(0, 14)}…` : n);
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
  save(settings);
  ft8.applySettings();
  renderProfiles();
  if (rigChanged && radio && st.connected) {
    userDisconnect = true;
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
  p.ptt = readPtt(); p.serialLines = readLines();
  p.vkSource = ($('#sVkSrc') as HTMLSelectElement).value as RigProfile['vkSource'];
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

// ======================================================================
// Activation dashboard
// ======================================================================
let lastSelfSpotAt = 0;
// Whether this activation (these references, this UTC day) has been spotted yet: the button says Spot me until it has.
const SPOTTED_KEY = 'ditdahdeck.spottedActivation.v1';
const activationSig = () => `${new Date().toISOString().slice(0, 10)}|${activeRefs(settings).map((a) => `${a.sig}:${a.ref.toUpperCase()}`).sort().join(',')}`;
function markSpotted() { lastSelfSpotAt = Date.now(); try { localStorage.setItem(SPOTTED_KEY, activationSig()); } catch { /* ignore */ } }
const spottedThisActivation = () => { try { return localStorage.getItem(SPOTTED_KEY) === activationSig(); } catch { return lastSelfSpotAt > 0; } };
function activationQsos() {
  const acts = activeRefs(settings);
  if (!acts.length) return [];
  const today = new Date().toISOString().slice(0, 10);
  const refs = new Set(acts.map((a) => a.ref.toUpperCase()));
  return qsos.filter((q) => q.timeOn.slice(0, 10) === today
    && ((q.myActs ?? []).some((a) => refs.has(a.ref.toUpperCase())) || (q.myRef ?? '').split(',').some((r) => refs.has(r.trim().toUpperCase()))));
}
const ago = (ms: number) => { const m = Math.floor(ms / 60_000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : `${Math.floor(m / 60)} h ${m % 60} min ago`; };
function renderActStrip() {
  const acts = activeRefs(settings);
  const strip = $('#actStrip');
  strip.hidden = !acts.length;
  if (!acts.length) return;
  const list = activationQsos();
  $('#actRefs').innerHTML = acts.map((a) => `<span class="sb" style="--c:${SIG_COLORS[a.sig] ?? '#8b9bab'}">${esc(a.sig)}</span> <b class="mono">${esc(a.ref)}</b>`).join(' ');
  $('#actN').textContent = String(list.length);
  ($('#actBar') as HTMLElement).style.width = `${Math.min(100, list.length * 10)}%`;
  $('#actBar').classList.toggle('done', list.length >= 10);
  const byBand: Record<string, number> = {};
  for (const q of list) { const b = bandOf(q.freqHz)?.name ?? '?'; byBand[b] = (byBand[b] ?? 0) + 1; }
  $('#actBands').textContent = Object.entries(byBand).map(([b, n]) => `${b}m ${n}`).join(' · ');
  const first = list[0] ? Date.parse(list[0].timeOn) : 0;
  const last = list.length ? Date.parse(list[list.length - 1].timeOn) : 0;
  const el = first ? Math.floor((Date.now() - first) / 60_000) : 0;
  $('#actTimer').textContent = first ? `⏱ ${Math.floor(el / 60)}:${String(el % 60).padStart(2, '0')}` : 'no QSOs yet';
  $('#actLast').textContent = last ? `last QSO ${ago(Date.now() - last)}` : '';
  const q = queuedSpots();
  updateP2pChip();
  $('#actQueue').textContent = q ? `${q} spot${q === 1 ? '' : 's'} waiting for signal` : '';
  // Nudge: quiet for 10 minutes and no spot in the last 10 minutes.
  const quiet = Date.now() - Math.max(last, lastSelfSpotAt) > 10 * 60_000;
  const spotted = spottedThisActivation();
  const rb = $('#btnRespot');
  rb.textContent = spotted ? 'Re-spot' : 'Spot me';
  rb.classList.toggle('nudge', !spotted || (quiet && st.connected));
  rb.title = !spotted ? 'Spot this activation: choose the frequency, mode and comment'
    : quiet ? 'Quiet for 10 minutes — spot yourself again?' : 'Spot yourself again on the current frequency';
}
/** Park-to-park while activating: other activators on bands the radio has, not yet worked on that band today. */
function updateP2pChip() {
  const btn = $('#btnP2p');
  const acts = activeRefs(settings);
  if (!acts.length) { btn.hidden = true; return; }
  const today = new Date().toISOString().slice(0, 10);
  const done = new Set(qsos.filter((q) => q.timeOn.slice(0, 10) === today).map((q) => `${baseCall(q.call)}|${bandOf(q.freqHz)?.name}`));
  const me = baseCall(settings.myCall || '').toUpperCase();
  // Same mode, program and age filters as the list (so the count matches what clicking shows), any band the radio has.
  const pool = filterSpots(spots, { ...spotFilterOpts(), band: null }, (hz) => bandOf(hz)?.name ?? null);
  const n = new Set(pool.filter((sp) => isActivator(sp) && !sp.qrt && onRadioBand(sp) && !hiddenCalls.has(sp.call)
    && baseCall(sp.call).toUpperCase() !== me && !done.has(`${baseCall(sp.call)}|${bandOf(sp.freqHz)?.name}`)).map((sp) => sp.call)).size;
  $('#p2pN').textContent = String(n);
  btn.hidden = !n && !settings.spots.hide.p2pOnly;
  btn.classList.toggle('on', !!settings.spots.hide.p2pOnly);
}
$('#btnP2p').addEventListener('click', () => {
  const h = settings.spots.hide;
  h.p2pOnly = !h.p2pOnly; save(settings); renderSpots();
  flash(h.p2pOnly ? 'Showing other activators only (Spot Filters → Only Show)' : 'Showing all spots again');
});
/** Spot all ready activations on the current frequency, queueing what can't be sent for lack of signal. */
// The frequency and mode of the last self-spot, so Re-spot and QRT work without the radio connected.
const LASTSPOT_KEY = 'ditdahdeck.lastSelfSpot.v1';
function rememberSpot(freqHz: number, mode: string) { try { localStorage.setItem(LASTSPOT_KEY, JSON.stringify({ freqHz, mode, at: Date.now() })); } catch { /* ignore */ } }
function lastSpot(): { freqHz: number; mode: string } | null { try { const j = JSON.parse(localStorage.getItem(LASTSPOT_KEY) ?? 'null'); return j && j.freqHz > 0 && Date.now() - j.at < 24 * 3600_000 ? j : null; } catch { return null; } }
async function quickSpot(comment: string, detailed = false): Promise<void> {
  const acts = activeRefs(settings).filter((a) => routeFor(a.sig, settings.spotting).ready);
  if (!acts.length) { flash('Nothing to spot — add your activation (and any keys) in Settings', true); return; }
  // Frequency: the radio, else the log bar, else your last spot (a QRT goes where you were spotted).
  const prev = lastSpot();
  const typed = parseFloat(qFreq.value);
  let freqHz = st.connected ? st.freqHz : typed > 0 ? typed * 1000 : prev?.freqHz ?? 0;
  let mode = st.connected ? (adifMode(st.mode).mode === 'SSB' ? 'SSB' : adifMode(st.mode).mode) : typed > 0 ? qMode.value : prev?.mode ?? qMode.value;
  if (!freqHz) {
    const ans = prompt('Frequency to spot (kHz)? The radio isn\'t connected and there\'s no earlier spot to use.', '');
    const k = parseFloat(ans ?? '');
    if (!(k > 0)) return;
    freqHz = k * 1000;
    mode = qMode.value || mode;
  }
  const sp: SelfSpot = { myCall: settings.myCall, freqHz, mode, comment, activations: acts };
  let results: SpotResult[];
  try { results = await sendSelfSpots(sp, settings.spotting); } catch (e) { results = [{ target: 'Spot', ok: false, message: (e as Error).message, network: true, acts }]; }
  const queued = queueFailed(sp, results);
  const ok = results.filter((r) => r.ok);
  if (ok.length) { if (!/\bQRT\b/i.test(comment)) markSpotted(); else lastSelfSpotAt = Date.now(); lastSpotFetch = 0; if (!/\bQRT\b/i.test(comment)) rememberSpot(freqHz, mode); }
  for (const r of results) log(r.ok ? 'info' : 'err', `Spot ${r.target}: ${r.message}`);
  // QRT: say what each site answered, so a refused QRT doesn't look like it went out.
  if (detailed) { alert(results.map((r) => `${r.ok ? '✓' : '✗'} ${r.target}: ${r.message}`).join('\n') || 'Nothing was spotted.'); renderActStrip(); return; }
  flash(ok.length ? `Spotted: ${ok.map((r) => r.target).join(', ')}${queued ? ` · ${queued} queued` : ''}`
    : queued ? `No signal — spot queued, it goes out when you're back online` : `Spot failed: ${results.map((r) => r.message).join('; ')}`, !ok.length && !queued);
  renderActStrip();
}
// The first spot of an activation opens Spot me (frequency, mode and comment to check); after that it re-spots at once.
$('#btnRespot').addEventListener('click', () => { if (spottedThisActivation()) void quickSpot(settings.spotting.comment); else $('#btnSpotMe').click(); });
// ---- Activation summary (after QRT, or the Summary button while activating) ----
const actSummary = initSummary({
  list: () => logSummaries(),
  km: () => settings.units === 'km', flash,
  groupBy: () => settings.sumBy ?? 'outing',
  setGroupBy: (g) => { settings.sumBy = g; save(settings); },
  savePng: async (name, blob) => {
    const f = new File([blob], name, { type: 'image/png' });
    try { if (navigator.canShare?.({ files: [f] })) { await navigator.share({ files: [f], title: name }); return; } } catch { /* fall back */ }
    const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  },
});
/** Every activation in the log: one per outing, or per UTC day and set of references (like the log files). */
function logSummaries(): ActSummary[] {
  const by = new Map<string, { refs: ActSummary['refs']; qsos: Qso[] }>();
  for (const g of (settings.sumBy === 'day' ? activationGroups : activationOutings)(qsos)) {
    // A two-fer's references have the same QSOs: one summary for them.
    const k = `${g.date}|${g.qsos.map((q) => q.id).join(',')}`;
    const e = by.get(k) ?? by.set(k, { refs: [], qsos: g.qsos }).get(k)!;
    e.refs.push({ sig: g.sig, ref: g.ref });
  }
  return [...by.values()].map((e) => buildSummary(e.qsos, e.refs, e.qsos[0]?.myCall || settings.myCall, settings.myGrid, (q) => qsoLatLon(q)))
    .sort((a, b) => b.first.localeCompare(a.first));
}
function currentSummary() {
  return buildSummary(activationQsos(), activeRefs(settings).map((a) => ({ sig: a.sig, ref: a.ref.toUpperCase() })), settings.myCall, settings.myGrid, (q) => qsoLatLon(q));
}
$('#btnActSum').addEventListener('click', () => actSummary.open(currentSummary()));
$('#btnSummaries').addEventListener('click', () => actSummary.open());
propPill = initProp($('#propPill'), {
  getText: httpGetText, getJson: httpGetJson,
  latLon: () => gridToLatLon(settings.myGrid),
  rigBand: () => (st.connected ? bandOf(st.freqHz)?.name : null) ?? null,
  greyline: () => !!settings.mapOpts.greyline,
  setGreyline: (on) => { settings.mapOpts = { ...settings.mapOpts, greyline: on }; save(settings); mappaneUi.mapLayersDirty = true; renderMapExtras(); },
});
setInterval(() => { if (settings.mapOpts.greyline) renderMapExtras(); }, 60_000);
goalsUi = initGoals($('#goalStrip'), {
  goals: () => settings.goals ?? [], setGoals: (g) => { settings.goals = g; save(settings); },
  streakKind: () => settings.streakKind ?? 'hunt', setStreakKind: (k) => { settings.streakKind = k; save(settings); },
  stripOn: () => settings.goalStrip !== false, setStripOn: (on) => { settings.goalStrip = on; save(settings); },
  qsos: allQsos, importedParks: () => importedParks, dxccOf: (c) => dxccOf(c)?.dxcc ?? null, flash,
});
$('#btnGoals').addEventListener('click', () => goalsUi?.open());
setTimeout(() => goalsUi?.refresh(), 1500); // once the country data has loaded
setInterval(() => goalsUi?.refresh(), 10 * 60_000);
/** Your scheduled activations already posted (sig|ref|yyyy-mm-dd), from Spothole's list of upcoming activations. */
async function postedAlerts(call: string): Promise<Set<string>> {
  const list = (await httpGetJson(`https://spothole.app/api/v3/alerts?dx_call_includes=${encodeURIComponent(baseCall(call))}&limit=200`)) as { start_time_iso?: string; activity_refs?: { activity: string; id: string }[] }[];
  const out = new Set<string>();
  for (const a of Array.isArray(list) ? list : []) for (const r of a.activity_refs ?? []) out.add(`${r.activity}|${r.id}|${(a.start_time_iso ?? '').slice(0, 10)}`);
  return out;
}
// Schedules and the trip planner load the first time they're opened (they're big, and most sessions don't use them).
const offlineDeps: OfflineDeps = { customTiles: mappaneUi.customTiles, flash, android: isAndroid(), onSaved: () => drawSavedAreas() };
// Saved offline maps go a week after their activation or trip.
setTimeout(() => void pruneAreas().then(() => drawSavedAreas()), 15_000);
const plannerDeps: Parameters<typeof initPlanner>[0] = {
  saveOffline: (name, places, until) => saveOffline(offlineDeps, name, places, until),
  sigColor: (sig) => SIG_COLORS[sig] ?? '',
  getJson: httpGetJson, myGrid: () => settings.myGrid, km: () => settings.units === 'km', flash,
  myCall: () => settings.myCall, postedAlerts: (call) => postedAlerts(call), openUrl: (url) => { window.open(url, '_blank', 'noopener'); },
  spotholeKey: () => settings.spotting.spotholeKey,
  locate: () => settingsdialogUi.getLocation(),
  openTrip: (id) => void tripPlanner().then((t) => t.open(id)),
  nearby: (lat, lon, programs) => nearbyRefs(lat, lon, programs),
  tileUrl: mappaneUi.customTiles,
  radioBands: () => radioBandList() ?? BANDS.map((b) => b.name),
  hasVhf: () => !$('#btnSats').classList.contains('gone'),
  showOnMap: (lat, lon, label) => {
    if (pane() !== 'map') setPane('map');
    setTimeout(() => {
      ensureMap();
      if (!mappaneUi.map) return;
      mappaneUi.map.setView([lat, lon], 12);
      L.circleMarker([lat, lon], { radius: 7, color: '#fff', weight: 2, fillColor: '#f5a524', fillOpacity: 1 }).bindTooltip(esc(label), { permanent: true, direction: 'top' }).addTo(mappaneUi.map);
      flash('Map tiles you look at are kept for use without signal. For the whole area, use Save map for offline in Schedules');
    }, 150);
  },
  startActivation: (acts) => {
    settings.activations = acts.map((a) => ({ sig: a.sig, ref: a.ref }));
    save(settings);
    renderActRows(settings.activations);
    actView.render(); renderActStrip(); renderSpots();
    flash(`Activating ${acts.map((a) => `${a.sig} ${a.ref}`).join(' + ')}`);
  },
};
const tripDeps: Parameters<typeof initTripPlanner>[0] = {
  getJson: httpGetJson, myGrid: () => settings.myGrid, myCall: () => settings.myCall, km: () => settings.units === 'km', flash,
  tileUrl: mappaneUi.customTiles,
  activated: () => {
    const set = new Set<string>(Object.keys(importedActivated).map((r) => `POTA|${r.toUpperCase()}`));
    for (const q of qsos) for (const a of q.myActs?.length ? q.myActs : q.mySig && q.myRef ? q.myRef.split(',').map((r) => ({ sig: q.mySig!, ref: r.trim() })) : []) set.add(`${a.sig}|${a.ref.toUpperCase()}`);
    return set;
  },
  postedAlerts: (call) => postedAlerts(call),
  saveFile: (name, text) => void downloadText(name, text),
  saveOffline: (name, places, until) => saveOffline(offlineDeps, name, places.map(([lat, lon]) => ({ lat, lon })), until),
  openUrl: (url) => { window.open(url, '_blank', 'noopener'); },
  openPlanner: (sig, ref, at) => void planner().then((p) => p.open(ref, at, sig)),
};
let plannerP: Promise<ReturnType<typeof initPlanner>> | null = null, tripP: Promise<ReturnType<typeof initTripPlanner>> | null = null;
const planner = () => (plannerP ??= import('./ui/planner').then((m) => m.initPlanner(plannerDeps)));
const tripPlanner = () => (tripP ??= import('./ui/tripplanner').then((m) => m.initTripPlanner(tripDeps)));
$('#avTrip').addEventListener('click', () => void tripPlanner().then((t) => t.open()));
const openSchedules = () => { const r = activeRefs(settings)[0]; void planner().then((p) => p.open(r?.ref, undefined, r?.sig)); };
$('#avPlan').addEventListener('click', openSchedules);
$('#avHelp').addEventListener('click', () => showHelp(curOpMode() === 'cw' ? 'CW' : 'SSB', curOpMode() === 'cw' ? cwHelp() : ssbHelp(), 'activate'));
// The satellites window (and the orbit maths) loads the first time it's opened.
let satWinP: Promise<{ open(): Promise<void> }> | null = null;
$('#btnSats').addEventListener('click', async () => {
  satWinP ??= import('./ui/satwin').then((m) => m.initSatWin({ myGrid: () => settings.myGrid, getText: httpGetText, flash }));
  void (await satWinP).open();
});
/** The Sats button shows when the radio has 2 m or 70 cm (a handheld or VHF/UHF rig). */
function syncSatsButton() {
  const b = (radio && st.connected ? radio.caps.bands : undefined) ?? (settings.rig === 'manual' ? settings.manualRig?.bands : rigInfo(settings.rig).bands) ?? [];
  $('#btnSats').classList.toggle('gone', !b.some((x) => x === '2' || x === '70c'));
}
syncSatsButton();
$('#btnQrt').addEventListener('click', async () => {
  const n = activationQsos().length;
  const summary = n ? currentSummary() : null;
  if (!confirm(`Send a QRT spot for ${activationLabel(settings)}? (${n} QSO${n === 1 ? '' : 's'} today)`)) return;
  await quickSpot(`QRT${n ? ` 73 thanks for ${n} QSOs` : ' 73'}`, true);
  if (confirm('Finish this activation? This clears what you\'re activating (your log is kept).')) {
    const refs = new Set(activeRefs(settings).map((a) => `${a.sig}|${a.ref.toUpperCase()}`));
    const today = new Date().toISOString().slice(0, 10);
    settings.activations = []; save(settings); renderActStrip(); updateQInfo();
    // Offer this session's log files (and uploads) straight away.
    const session = activationGroups(qsos).filter((g) => g.date === today && refs.has(`${g.sig}|${g.ref}`));
    if (session.length) openActFiles({ preselect: session, title: 'Activation finished — save your logs' });
    backupUi.afterActivation();
  }
  // The summary card, kept with the log (Logbook ⋯ → Activation summaries shows them again).
  if (summary) actSummary.open(summary);
});
async function tryFlushSpots() {
  if (!queuedSpots() || !navigator.onLine) return;
  const r = await flushQueue(settings.spotting).catch(() => []);
  if (r.some((x) => x.ok)) { markSpotted(); flash(`Sent queued spot: ${r.filter((x) => x.ok).map((x) => x.target).join(', ')}`); }
  renderActStrip();
}
window.addEventListener('online', () => void tryFlushSpots());
setInterval(() => void tryFlushSpots(), 60_000);


// ======================================================================
// Waterfall strip and the Digital screen's other modes (src/ui/digistrip.ts)
// ======================================================================
const strip = initDigiStrip({
  settings: () => settings, st: () => st, radio: () => radio, ft8: () => ft8, psk: () => psk, cwDec: () => cwDec,
  touchFreq: () => { qFreqTouched = true; }, touchMode: () => { qModeTouched = true; },
  flash, log, cwPitch, myLatLon, openCallCard, powerOk, renderSpots, setPtt, setRstDefaults, isCwStripShown, stopCwRxAudio, updateCwRx,
  visibleSpots, SIG_COLORS, qCall, qFreq, qMode,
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
  const sp = spotOf(q.call);
  const full: Qso = {
    ...q, id: newId(), myCall: q.myCall || settings.myCall, myGrid: q.myGrid || settings.myGrid || undefined,
    theirSig: q.theirSig ?? sp?.sig, theirRef: q.theirRef ?? (sp?.refs.map((r) => r.id).join(',') || undefined),
    mySig: q.mySig ?? activeRefs(settings)[0]?.sig, myRef: q.myRef ?? (activationLabel(settings) || undefined),
    myActs: q.myActs ?? (activeRefs(settings).length ? activeRefs(settings).map((a) => ({ ...a })) : undefined),
    powerW: q.powerW ?? st.powerW ?? undefined,
  };
  const dup = findDup(full);
  if (dup && Math.abs(Date.parse(dup.timeOn) - Date.parse(full.timeOn)) < 10 * 60_000) return;
  await commitQso(full);
  flash(`✓ Logged ${full.call} (${full.mode}) from ${ev.app}`);
}
void startCompanions();


// ======================================================================
// Shared QSO form: the Log window (@ on a spot) and the Activate screen
// ======================================================================
document.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-sndtest]');
  if (!b) return;
  const k = b.dataset.sndtest as 'watch' | 'newOne' | 'event';
  playSound(($(`#alSnd_${k}`) as HTMLSelectElement).value as SoundId, { call: settings.myCall || 'K7STY', volume: Number(inp('#alVol').value) || 0.6 });
});

const LOG_MODES = ['SSB', 'CW', 'FT8', 'FT4', 'AM', 'FM', 'RTTY', 'PSK31', 'JS8', 'JTTY', 'WSPR'];
/** Callbook first, then the offline database. */
async function lookupAny(call: string): Promise<{ name?: string; qth?: string; state?: string; grid?: string; source?: string } | null> {
  if (settings.lookup.primary !== 'none' && navigator.onLine !== false) {
    try {
      const r = await lookupCall(call, settings.lookup.primary as Provider, settings.lookup.fallback as Provider, lkCreds());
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
  defaultRst: (m) => defaultRst(m === 'FT4' ? 'FT8' : m),
  lookup: lookupAny,
  workedBefore: (call) => {
    const prior = workedWith(call);
    if (!prior.length) return '';
    const today = new Date().toISOString().slice(0, 10);
    return `Worked ${prior.length}× (last ${prior[prior.length - 1].timeOn.slice(0, 10)}${prior.some((q) => q.timeOn.slice(0, 10) === today) ? ', today' : ''})`;
  },
  suggest: callSuggestions,
});
const rigFields = (): Partial<QsoFields> => {
  const now = new Date();
  return {
    // The radio's frequency and mode, or (no radio) the band and mode picked in the rig bar, or the log bar's.
    freqKhz: st.freqHz ? (st.freqHz / 1000).toFixed(1) : qFreq.value,
    mode: st.freqHz && st.mode ? (adifMode(st.mode).mode === 'SSB' ? 'SSB' : adifMode(st.mode).mode) : qMode.value,
    power: st.connected && st.powerW != null ? String(Math.round(st.powerW * 10) / 10) : '',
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
  const rst = defaultRst(f.mode === 'FT4' ? 'FT8' : f.mode);
  const mode = f.mode;
  return {
    ...(base ?? {
      id: newId(), mySig: activeRefs(settings)[0]?.sig, myRef: activationLabel(settings) || undefined,
      myActs: activeRefs(settings).length ? activeRefs(settings).map((a) => ({ ...a })) : undefined,
      myCall: settings.myCall, myGrid: settings.myGrid || undefined, powerW: st.powerW ?? undefined,
    }),
    timeOn, call, freqHz, mode,
    submode: mode === 'SSB' ? (freqHz < 10e6 && !(freqHz >= 5.33e6 && freqHz <= 5.41e6) ? 'LSB' : 'USB') : undefined,
    rstSent: f.rstSent || rst, rstRcvd: f.rstRcvd || rst,
    theirSig: f.sig || undefined, theirRef: f.ref.toUpperCase() || undefined,
    name: f.name || undefined, qth: f.qth || undefined, state: f.state.toUpperCase() || undefined, grid: f.grid || undefined,
    comment: f.notes || undefined,
    ...(f.power.trim() ? { powerW: Number(f.power.replace(',', '.')) > 0 ? Number(f.power.replace(',', '.')) : undefined } : {}),
  } as Qso;
}
const qsoToFields = (q: Qso): Partial<QsoFields> => ({
  call: q.call, date: q.timeOn.slice(0, 10), time: q.timeOn.slice(11, 16).replace(':', ''), freqKhz: (q.freqHz / 1000).toFixed(1),
  mode: q.mode, rstSent: q.rstSent, rstRcvd: q.rstRcvd, sig: q.theirSig ?? '', ref: q.theirRef ?? '',
  name: q.name ?? '', qth: q.qth ?? '', state: q.state ?? '', grid: q.grid ?? '', notes: q.comment ?? '',
  power: q.powerW != null ? String(q.powerW) : '',
});
async function logFromFields(f: QsoFields, extra: Partial<Qso> = {}): Promise<Qso | null> {
  if (!settings.myCall) { flash('Set your callsign in Settings first', true); return null; }
  const q = qsoFromFields(f);
  if (!q) { flash('Enter a callsign', true); return null; }
  Object.assign(q, extra);
  if (findDup(q) && !confirm(`${q.call} is already logged today on this band and mode. Log again?`)) return null;
  await commitQso(q);
  renderSpots();
  return q;
}
async function updateQso(id: string, f: QsoFields): Promise<boolean> {
  const hi = history.qsos.findIndex((q) => q.id === id);
  if (hi >= 0) {
    const q = qsoFromFields(f, history.qsos[hi]);
    if (!q) return false;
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
  if (q.grid !== qsos[i].grid || q.call !== qsos[i].call) { delete q.distKm; delete q.lat; delete q.lon; }
  backfillDistance([q], settings.myGrid);
  remember(`Edited ${q.call}`, false);
  qsos = qsos.slice(); qsos[i] = q;
  saveLog(qsos);
  renderLog();
  flash(`Updated ${q.call}${isUploaded('qrz', id) || isUploaded('clublog', id) || isUploaded('wrl', id) ? ' (already uploaded: fix it there too)' : ''}`);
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
  logForm = new QsoForm($('#lqForm'), { ...formDeps(), lookup: undefined }, qsoToFields(q));
  $('#dlgLogQso h2').firstChild!.textContent = 'Edit QSO ';
  $('#lqSub').textContent = `logged ${q.timeOn.slice(0, 16).replace('T', ' ')}z`;
  $('#lqSubmit').textContent = 'Save';
  dlgLog.showModal();
  setTimeout(() => logForm?.focus('call'), 30);
}
function openLogWindow(sp: Spot | null) {
  logSpot = sp; editId = null;
  $('#dlgLogQso h2').firstChild!.textContent = 'Log QSO ';
  $('#lqSubmit').textContent = 'Submit';
  const init: Partial<QsoFields> = { ...rigFields() };
  if (sp) {
    const m = rigModeForSpot(sp);
    Object.assign(init, {
      call: sp.call, freqKhz: (sp.freqHz / 1000).toFixed(1),
      mode: m === 'CW' ? 'CW' : LOG_MODES.includes(modeKey(sp.mode)) ? modeKey(sp.mode) : modeKey(sp.mode) === 'PSK' ? 'PSK31' : m === 'AM' ? 'AM' : m === 'FM' ? 'FM' : m === 'DATA-U' ? 'FT8' : 'SSB',
      sig: SIGS.includes(sp.sig) ? sp.sig : '', ref: sp.refs.map((r) => r.id).join(','),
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
  if (editId) { const id = editId; editId = null; await updateQso(id, f); renderSpots(); return; }
  const q = await logFromFields(f, logSpot?.lat !== undefined && !f.grid && logSpot.lon !== undefined ? { grid: latLonToGrid(logSpot.lat, logSpot.lon).slice(0, 6) } : {});
  if (!q && f.call) { logForm = null; } // dupe declined or no call: nothing logged
});
// The Submit button closes the dialog only if there's a callsign.
$('#lqSubmit').addEventListener('click', (e) => { if (logForm && !logForm.valid()) { e.preventDefault(); logForm.focus('call'); } });

// ---- Activate screen ----
const ACT_GOALS: Record<string, number> = { POTA: 10, SOTA: 4, WWFF: 44, WWBOTA: 10, LLOTA: 10, HOTA: 10, GMA: 4, HEMA: 4 };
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
  ($('#btnOcFcc') as HTMLElement).hidden = platform !== 'electron';
}
void loadScp();
$('#btnOcFcc').addEventListener('click', async () => {
  const fn = window.ditdahdeckNative?.buildFcc;
  if (!fn) { flash('Building the FCC database needs the desktop app', true); return; }
  if (!confirm('Download the FCC amateur license file (about 170 MB) and build the offline callsign database? This takes a few minutes.')) return;
  ($('#btnOcFcc') as HTMLButtonElement).disabled = true;
  window.ditdahdeckNative?.onFccProgress?.((m) => { $('#ocNote').textContent = m; });
  try {
    const r = await fn();
    $('#ocNote').textContent = 'Saving…';
    const n = await importOfflineText(await gunzipText(r.gz), 'FCC', (m) => { $('#ocNote').textContent = m; });
    flash(`Offline database ready: ${n.toLocaleString()} US callsigns`);
  } catch (e) { $('#ocNote').textContent = `FCC download failed: ${(e as Error).message}`; }
  finally { ($('#btnOcFcc') as HTMLButtonElement).disabled = false; void renderOfflineNote(); }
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
  findRadio: (note) => findMyRadio(note),
});
$('#btnSetupAgain').addEventListener('click', () => { ($('#dlgSettings') as HTMLDialogElement).close(); setup.open(); });
setTimeout(() => setup.maybeFirstRun(), 400);
{
  const sec = document.createElement('div');
  sec.innerHTML = `<h3>Diagnostics</h3>
    ${platform === 'android' ? `<div class="row"><b>Radio's USB sound card</b><span class="hint">If the radio keys up but puts out no power from this device, its sound chip's own playback volume may be off or muted (a computer sets it; Android doesn't). Check reads it; Set to full unmutes it and turns it up. The radio's audio stops for a second and comes back.</span></div>
    <div class="row"><label>Use <select id="usbCardSel"><option value="">The first USB sound card</option></select></label><span class="hint">With two plugged in (the radio's own and a Digirig on its DATA jack, say), pick the one for the radio's audio.</span></div>
    <div class="row"><button type="button" class="sm" id="btnUsbVolCheck">Check</button><button type="button" class="sm" id="btnUsbVolSet">Set to full</button></div>
    <pre class="hint" id="usbVolOut" hidden style="white-space:pre-wrap"></pre>` : ''}
    <div class="row"><button type="button" class="sm" id="btnDiag">Save diagnostics report…</button><button type="button" class="sm" id="btnDiagClear">Clear the error list</button><span class="hint" id="diagNote"></span></div>
    <p class="hint">For bug reports: one text file with the app version, your radio and audio devices, recent errors, the CAT log and your settings, with passwords, API keys and email addresses taken out. Errors are only kept on this device; nothing is sent anywhere unless you send the file yourself.</p>`;
  settingsPane('field').append(...sec.children);
  const note = () => { const n = loadErrors().length; $('#diagNote').textContent = n ? `${n} error${n === 1 ? '' : 's'} recorded` : 'No errors recorded'; };
  note();
  $('#btnSettings').addEventListener('click', note);
  $('#btnDiagClear').addEventListener('click', () => { clearErrors(); note(); });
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
  $('#btnDiag').addEventListener('click', async () => {
    let audio = { inputs: [] as string[], outputs: [] as string[], notes: [...audioNotes] };
    try { const a = await listAudioDevices(); audio = { ...audio, inputs: a.inputs.map((x) => x.label), outputs: a.outputs.map((x) => x.label) }; } catch { /* no permission */ }
    const u = await usbAudioInfo();
    if (u) {
      const h = hubState() as { open: boolean; native?: boolean };
      audio.outputs.push(`[Android: USB sound card in ${u.usbIn ? 'yes' : 'no'}, out ${u.usbOut ? 'yes' : 'no'}${u.name ? ` (${u.name})` : ''}; radio audio ${h.open ? (h.native ? 'through Android' : 'through the web engine') : 'not open'}]`);
    }
    const text = diagReport({
      version: __APP_VERSION__, platform, userAgent: navigator.userAgent, settings, radio: { ...st, rig: settings.rig },
      audio, catLog: [...consoleEl.children].map((x) => x.textContent ?? ''), qsoCount: qsos.length, importedCount: history.qsos.length,
    });
    const name = `ditdahdeck-diagnostics-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.txt`;
    const nat = platform === 'electron' ? window.ditdahdeckNative : undefined;
    if (nat?.saveTextAs) { const p = await nat.saveTextAs(name, text); if (p) flash(`Saved ${p}`); }
    else await saveFiles([{ name, text }]);
  });
}

if (new URLSearchParams(location.search).has('demo')) (window as unknown as { __audioHub?: unknown }).__audioHub = hubState;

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
  ptt: (on) => { if (st.connected) void setPtt(on); },
  connected: () => !!st.connected,
  // Plugged in: connect, unless DitDahDeck is already reconnecting to it.
  connectUsb: () => { if (!st.connected && !reconnecting && !settings.phone.useBluetooth) void connectRadio(false); },
});

$('#phBattBtn').addEventListener('click', () => { void askBatteryExempt(); setTimeout(fillSettingsForm, 4000); });

// ---------- Desktop: menu bar, shortcuts, Dock, notifications, quit safety (src/desktop.ts) ----------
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
      case 'backup': void backupUi.runNow(); return true;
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
      case 'band-up': return stepBand(1);
      case 'band-down': return stepBand(-1);
      case 'next-spot': return stepSpot(1);
      case 'prev-spot': return stepSpot(-1);
      case 'view-spots': return showView('spots');
      case 'view-map': return showView('map');
      case 'view-log': return showView('log');
      case 'view-cal': return showView('cal');
      case 'view-wf': return showView('wf');
      case 'view-act': return showView('act');
      case 'view-digi': return showView('digi');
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
  openDiagnostics: () => { click('btnSettings'); settingsPane('field').scrollIntoView(); setTimeout(() => document.getElementById('btnDiag')?.scrollIntoView({ block: 'center' }), 200); },
});
window.matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => { if (settings.theme.id === 'system') applyDisplay(); });

// The Mac checks (radio port, microphone, TQSL): once after setup, and any time from Settings → Display → Mac app.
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

// ---------- Windows/Linux "untested" notice and anonymous usage reports (src/ui/startnotices.ts) ----------
initStartupNotices({ settings: () => settings, save: () => save(settings), qsos: () => qsos, platform, version: __APP_VERSION__ });

// ---------- "A newer version is out" (src/ui/updatebar.ts) ----------
const updateCheck = (manual = false) => checkUpdates(manual, { enabled: () => platform !== 'web' && settings.phone.updateCheck, version: __APP_VERSION__, flash });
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
    box.querySelector('#avNearPick')?.addEventListener('click', () => { box?.remove(); ($('#btnNearMe') as HTMLButtonElement).click(); });
    box.querySelector('#avNearX')?.addEventListener('click', () => box?.remove());
  } catch { box.remove(); }
}

