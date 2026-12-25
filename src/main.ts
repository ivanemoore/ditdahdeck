import './migrate';   // first: moves data saved under the old RigDeck name
// DitDahDeck UI — one screen: rig bar (top), spots table + optional map (middle), CW strip and log bar (bottom).
import './styles.css';
import { icon } from './ui/icons';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { BANDS, bandOf, CW_SEGMENTS, FT4_FREQS, FT8_FREQS, inPhoneSegment, otherFreqs } from './bands';
import { cwDurationMs, Ft710 } from './radio/ft710';
import { G90 } from './radio/g90';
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
import { isIcom, isNetRig, NET_PORTS } from './settings';
import { Icom, icomModel } from './radio/icom';
import { RigctldRadio } from './radio/rigctld';
import { FlrigRadio } from './radio/flrig';
import { activeRefs, activationLabel, defaultLogView, defaultPtt, defaultSerialLines, lineStates, LOG_COLUMNS, methodLine } from './settings';
import { setAudioRate, setAudioLog } from './audiorate';
import { baseCall, lookupCall, PROVIDERS, clearCallbookSession, type CallInfo, type Provider } from './lookup/callbook';
import { initFt8, type Ft8Contact } from './ft8/panel';
import { listAudioDevices } from './ft8/engine';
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
type SortKey = 'age' | 'freq' | 'call' | 'dist' | 'sig';
let sort: { key: SortKey; dir: 1 | -1 } = { key: 'age', dir: 1 };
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
  logSel.clear(); renderLog();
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

// ======================================================================
// Map + band activity
// ======================================================================
let map: L.Map | null = null;
let markers: L.LayerGroup | null = null;
let homeMarker: L.CircleMarker | null = null;
let basemap: Basemap | null = null;
setMapStyle((settings as Settings & { mapStyle?: MapStyle }).mapStyle ?? 'dark');
/** A custom raster tile address from Settings, or '' for the default map (OpenFreeMap). */
const customTiles = () => ((settings as Settings & { tileUrl?: string }).tileUrl ?? '').trim();
function ensureMap() {
  if (map || !showMap()) return;
  map = L.map('map', { worldCopyJump: true, zoomControl: true, attributionControl: true }).setView([30, -40], 2);
  basemap = addBasemap(map, customTiles(), 16);
  drawSavedAreas();
  markers = L.layerGroup().addTo(map);
  map.on('moveend', () => renderUnworked());
}
/** Maps saved for offline, outlined (dashed) on the main map so you can see what's covered. */
let savedAreaLayer: L.LayerGroup | null = null;
function drawSavedAreas() {
  if (!map) return;
  savedAreaLayer ??= L.layerGroup().addTo(map);
  savedAreaLayer.clearLayers();
  for (const a of savedAreas()) for (const b of areaBounds(a)) {
    L.rectangle(b, { color: '#f5a524', weight: 1.5, dashArray: '6 4', fill: false, interactive: true })
      .bindTooltip(`${esc(a.name)}${a.parts ? ` (part ${a.part} of ${a.parts})` : ''}: saved for offline`, { sticky: true }).addTo(savedAreaLayer);
  }
}
/** On the Digital screen a map click doesn't retune (that would break FT8): it offers to work the station next. */
async function spotOnMapClicked(sp: Spot) {
  if (!settings.ft8Mode || settings.ft8.other) { void tuneToSpot(sp); return; }
  if (!confirm(`Hunt ${sp.call} on ${settings.ft8.mode}? DitDahDeck will call ${sp.call} as soon as it's heard calling CQ.`)) return;
  const band = bandOf(sp.freqHz)?.name;
  const dials = settings.ft8.mode === 'FT4' ? FT4_FREQS : FT8_FREQS;
  if (band && band !== bandOf(st.freqHz)?.name && dials[band] && radio && st.connected) {
    if (!confirm(`${sp.call} is on ${band} m. Move to the ${band} m ${settings.ft8.mode} frequency?`)) return;
    await radio.setFrequency(dials[band]).catch((e) => log('err', (e as Error).message));
  }
  await ft8.huntCall(sp.call);
}
/** The Digital screen's mode: FT8, FT4, or a keyboard/beacon mode (PSK31, RTTY, OLIVIA, HELL, WSPR…). */
const digiMode = () => settings.ft8.other || settings.ft8.mode;
/** PSK speeds count as one for spots (a PSK31 spot is useful when on PSK63). */
const digiModeKey = (m: string) => (m.startsWith('PSK') ? 'PSK' : m);
/** Which spots the map shows: map options, and in Digital mode only that digital mode. */
function mapSpots(list: Spot[]): Spot[] {
  const mo = settings.mapOpts;
  if (!mo.spots) return [];
  if (settings.ft8Mode) return list.filter((sp) => digiModeKey(modeKey(sp.mode)) === digiModeKey(digiMode()));
  const cls = (sp: Spot) => modeClass(sp.mode);
  switch (mo.spotModes) {
    case 'cw': return list.filter((sp) => cls(sp) === 'CW');
    case 'ssb': return list.filter((sp) => cls(sp) === 'SSB');
    case 'data': return list.filter((sp) => cls(sp) === 'DATA');
    case 'cw+ssb': return list.filter((sp) => cls(sp) !== 'DATA');
    default: return list;
  }
}
let mapLayersDirty = true;
let extraLayer: L.LayerGroup | null = null;
let unworkedLayer: L.LayerGroup | null = null;
function workedGridSet(): Set<string> {
  const g = new Set<string>();
  for (const q of allQsos()) if (q.grid && /^[A-R]{2}\d{2}/i.test(q.grid)) g.add(q.grid.slice(0, 4).toUpperCase());
  return g;
}
/** Grid overlays, my QSOs and range rings. Rebuilt when options or the log change. */
// ---- The station the Digital QSO is with, on the map ----
let qsoTarget: { call: string; grid?: string; stage: string } | null = null;
let targetLayer: L.LayerGroup | null = null;
function drawQsoTarget() {
  targetLayer?.remove(); targetLayer = null;
  if (!map || !qsoTarget) return;
  const sp = spotOf(qsoTarget.call);
  const ll: [number, number] | null = qsoTarget.grid ? gridToLatLon(qsoTarget.grid) : sp?.lat !== undefined && sp?.lon !== undefined ? [sp.lat, sp.lon] : null;
  if (!ll) return;
  targetLayer = L.layerGroup();
  const home = myLatLon();
  // The short way round (great circle), across the Pacific when that's shorter; the station's marker at the
  // line's end, on whichever copy of the world that is.
  const path = home ? greatCircle(home, ll, 48) : null;
  if (path) L.polyline(path, { color: '#f5a524', weight: 2, dashArray: '6 6', opacity: 0.9, interactive: false }).addTo(targetLayer);
  const at = path ? path.at(-1)! : ll;
  const stage: Record<string, string> = { call: 'calling', report: 'sending report', rreport: 'sending R-report', rr73: 'sending RR73', '73': 'sending 73' };
  L.marker(at, {
    icon: L.divIcon({ className: 'qsotarget', html: `<i></i><b>${esc(qsoTarget.call)}</b>`, iconSize: [18, 18], iconAnchor: [9, 9] }),
    zIndexOffset: 2000, interactive: true,
  }).bindTooltip(`QSO with ${esc(qsoTarget.call)}${qsoTarget.grid ? ` · ${esc(qsoTarget.grid)}` : ''} · ${stage[qsoTarget.stage] ?? qsoTarget.stage}`).addTo(targetLayer);
  targetLayer.addTo(map);
}
// ---- Logbook on the map: a line from where I was to each QSO shown in the logbook ----
let logMapLayer: L.LayerGroup | null = null;
const logMapItems = new Map<string, { line: L.Polyline; dot: L.CircleMarker }>();
const LOG_LINE = { color: '#ffd166', weight: 1.2, opacity: 0.45 };
const LOG_SEL = { color: '#ff4fa3', weight: 3, opacity: 1 };
function drawLogOnMap() {
  logMapLayer?.remove(); logMapLayer = null; logMapItems.clear();
  if (!map || pane() !== 'map' || !logShown()) return;
  logMapLayer = L.layerGroup();
  const list = filteredLog().sort((a, b) => b.timeOn.localeCompare(a.timeOn)).slice(0, 1500);
  for (const q of list) {
    const to = qsoLatLon(q), from = gridToLatLon(q.myGrid || settings.myGrid);
    if (!to || !from) continue;
    const pts = greatCircle(from, to);
    const line = L.polyline(pts, { ...LOG_LINE, interactive: false });
    const dot = L.circleMarker(pts.at(-1)!, { radius: 4, weight: 1, color: '#0f1419', fillColor: '#ffd166', fillOpacity: 0.95 })
      .bindTooltip(`<b>${esc(q.call)}</b> ${q.timeOn.slice(0, 16).replace('T', ' ')}z · ${esc(q.mode)} · ${(q.freqHz / 1000).toFixed(1)} kHz${q.theirRef ? ` · ${esc(q.theirSig ?? '')} ${esc(q.theirRef)}` : ''}`)
      .on('click', () => { selectLog(q.id, 'only'); document.querySelector(`#logList tr[data-id="${q.id}"]`)?.scrollIntoView({ block: 'nearest' }); });
    line.addTo(logMapLayer); dot.addTo(logMapLayer);
    logMapItems.set(q.id, { line, dot });
  }
  logMapLayer.addTo(map);
  styleLogMap();
}
function styleLogMap() {
  for (const [id, it] of logMapItems) {
    const on = logSel.has(id);
    it.line.setStyle(on ? LOG_SEL : LOG_LINE);
    it.dot.setStyle(on ? { fillColor: '#ff4fa3', radius: 7 } : { fillColor: '#ffd166', radius: 4 });
    if (on) { it.line.bringToFront(); it.dot.bringToFront(); }
  }
}
function focusQsoOnMap(id: string) {
  const it = logMapItems.get(id);
  if (!map || !it) return;
  const b = it.line.getBounds();
  if (!map.getBounds().contains(b)) map.fitBounds(b.pad(0.3), { maxZoom: 6, animate: true });
}
function renderMapExtras() {
  if (!map) return;
  if (logShown() && !logMapLayer) drawLogOnMap();
  if (qsoTarget && !targetLayer) drawQsoTarget();
  const mo = settings.mapOpts;
  const key = `${JSON.stringify(mo)}|${qsos.length}|${settings.myGrid}|${activationLabel(settings)}|${mo.greyline ? Math.floor(Date.now() / 300_000) : ''}`;
  if (!mapLayersDirty && extraLayer && (extraLayer as L.LayerGroup & { key?: string }).key === key) return;
  mapLayersDirty = false;
  extraLayer?.remove();
  extraLayer = L.layerGroup();
  (extraLayer as L.LayerGroup & { key?: string }).key = key;
  if (mo.greyline) {
    // night side, with a lighter band for twilight (the greyline itself)
    const t = new Date();
    for (const w of [[0, 0.2], [-6, 0.14], [-12, 0.12]] as const) {
      const ring = nightPolygon(t, w[0]);
      for (const shift of [-360, 0, 360]) L.polygon(ring.map(([la, lo]) => [la, lo + shift] as [number, number]), { stroke: false, fillColor: '#000814', fillOpacity: w[1], interactive: false }).addTo(extraLayer);
    }
  }
  const worked = workedGridSet();
  if (mo.grids === 'worked' || mo.grids === 'both') {
    for (const g of worked) L.rectangle(gridBounds(g), { color: goodColor(), weight: 0.6, fillOpacity: 0.22, interactive: false }).addTo(extraLayer);
  }
  if (mo.qsos !== 'off') {
    const today = new Date().toISOString().slice(0, 10);
    const label = activationLabel(settings);
    for (const q of qsos) {
      if (mo.qsos === 'today' && q.timeOn.slice(0, 10) !== today) continue;
      if (mo.qsos === 'activation' && (q.timeOn.slice(0, 10) !== today || (label && q.myRef !== label))) continue;
      const pt = q.grid ? gridToLatLon(q.grid) : null;
      if (!pt) continue;
      L.circleMarker(pt, { radius: 4, weight: 1, color: '#0f1419', fillColor: '#ffd166', fillOpacity: 0.9 })
        .bindTooltip(`<b>${esc(q.call)}</b> ${q.timeOn.slice(0, 16).replace('T', ' ')}z ${esc(q.mode)}`).addTo(extraLayer);
    }
  }
  const home = myLatLon();
  if (home && mo.range > 0) for (let r = mo.range; r <= mo.range * 3; r += mo.range) {
    L.circle(home, { radius: unitMetres(r, settings.units), color: '#8b9bab', weight: 1, fill: false, dashArray: '4 6', interactive: false }).bindTooltip(`${r} ${settings.units}`).addTo(extraLayer);
  }
  extraLayer.addTo(map);
  renderUnworked();
}
/** Not-worked grids: only for what's on screen (there are 32,400 grid squares). */
function renderUnworked() {
  unworkedLayer?.remove(); unworkedLayer = null;
  const mo = settings.mapOpts;
  if (!map || (mo.grids !== 'unworked' && mo.grids !== 'both')) return;
  const b = map.getBounds();
  const s0 = Math.max(-90, Math.floor(b.getSouth())), n0 = Math.min(90, Math.ceil(b.getNorth()));
  const w0 = Math.floor(b.getWest() / 2) * 2, e0 = Math.ceil(b.getEast() / 2) * 2;
  const cells = ((n0 - s0) * (e0 - w0)) / 2;
  if (cells > 2500) { $('#map').dataset.gridhint = 'Zoom in to see not-worked grids'; return; }
  delete $('#map').dataset.gridhint;
  const worked = workedGridSet();
  unworkedLayer = L.layerGroup();
  for (let lat = s0; lat < n0; lat++) for (let lon = w0; lon < e0; lon += 2) {
    const g = latLonToGrid(lat + 0.5, ((lon + 1 + 540) % 360) - 180).slice(0, 4);
    if (worked.has(g)) continue;
    L.rectangle([[lat, lon], [lat + 1, lon + 2]], { color: '#ff8fab', weight: 0.5, fillOpacity: 0.06, dashArray: '2 3', interactive: false }).addTo(unworkedLayer);
  }
  unworkedLayer.addTo(map);
}
function renderMap(list: Spot[]) {
  if (!showMap()) return;
  ensureMap();
  if (!map || !markers) return;
  markers.clearLayers();
  for (const sp of mapSpots(list)) {
    if (sp.lat === undefined || sp.lon === undefined) continue;
    const sel = selectedSpot?.id === sp.id;
    const m = L.circleMarker([sp.lat, sp.lon], {
      radius: sel ? 9 : 6, weight: sel ? 3 : 1, color: sel ? '#fff' : '#0f1419',
      fillColor: SIG_COLORS[sp.sig] ?? SIG_COLORS.DX, fillOpacity: 0.9,
    });
    m.bindTooltip(`<b>${esc(sp.call)}</b> ${(sp.freqHz / 1000).toFixed(1)} ${esc(sp.mode)}<br>${esc(sp.sig)} ${esc(sp.refs.map((r) => r.id).join(', '))}<br>${esc(sp.refs[0]?.name ?? '')}`,
      settings.mapOpts.labels ? { permanent: true, direction: 'right', className: 'maplabel', offset: [6, 0] } : undefined);
    m.on('click', () => void spotOnMapClicked(sp));
    m.addTo(markers);
  }
  const home = myLatLon();
  if (home) {
    if (!homeMarker) homeMarker = L.circleMarker(home, { radius: 6, color: '#fff', weight: 2, fillColor: '#e5484d', fillOpacity: 1 }).bindTooltip('You');
    homeMarker.setLatLng(home).addTo(map);
  }
  renderMapExtras();
}
function renderActivity(list: Spot[]) {
  if (settings.mapOpts.activity === false) return;
  if (!showMap()) return;
  const conts = ['NA', 'SA', 'EU', 'AF', 'AS', 'OC'];
  // The radio's bands (HF for the HF radios; 2 m / 70 cm for a handheld).
  const okB = radioBandList();
  const bands = BANDS.map((b) => b.name).filter((b) => !okB || okB.includes(b));
  const counts: Record<string, Record<string, number>> = {};
  for (const sp of list) {
    const b = bandOf(sp.freqHz)?.name;
    if (!b || !sp.continent) continue;
    (counts[sp.continent] ??= {})[b] = ((counts[sp.continent] ??= {})[b] ?? 0) + 1;
  }
  const max = Math.max(1, ...Object.values(counts).flatMap((r) => Object.values(r)));
  const rig = bandOf(st.freqHz)?.name;
  $('#activity').innerHTML = `<tr><th></th>${bands.map((b) => `<th class="${b === rig ? 'rig' : ''}" data-actband="${b}">${b === '70c' ? '70cm' : b}</th>`).join('')}</tr>` +
    conts.map((c) => `<tr><th>${c}</th>${bands.map((b) => {
      const n = counts[c]?.[b] ?? 0;
      return `<td style="--a:${n ? 0.15 + 0.85 * (n / max) : 0}" data-actband="${b}">${n || ''}</td>`;
    }).join('')}</tr>`).join('');
  document.querySelectorAll<HTMLElement>('[data-actband]').forEach((el) => el.addEventListener('click', () => {
    (inp('#fBand') as unknown as HTMLSelectElement).value = el.dataset.actband!;
    renderSpots();
  }));
}
function setPane(p: Pane) {
  const cur = pane(), lv = settings.logView;
  let next: Pane = cur === p ? 'none' : p;
  if (lv.together) {
    // Map and Logbook can share the side pane: each button shows or hides its own half.
    if (p === 'log' && cur === 'map') { lv.dualLog = !lv.dualLog; next = 'map'; if (lv.dualLog && settings.layout.paneWidth < 48) { settings.layout.paneWidth = 55; applyLayout(settings.layout); } }
    else if (p === 'map' && cur === 'map' && lv.dualLog) { lv.dualLog = false; next = 'log'; }
    else if (p === 'map' && cur === 'log') { lv.dualLog = true; next = 'map'; if (settings.layout.paneWidth < 48) { settings.layout.paneWidth = 55; applyLayout(settings.layout); } }
    else if (p === 'log') lv.dualLog = false;
  }
  (settings as Settings & { pane?: Pane }).pane = next;
  save(settings);
  applyPane();
}
function applyPane() {
  const next = pane();
  const shell = $('#shell');
  shell.classList.toggle('nomap', next === 'none');
  shell.classList.remove('pane-map', 'pane-log', 'pane-band', 'pane-none');
  shell.classList.add(`pane-${next}`);
  const dual = next === 'map' && logShown();
  document.querySelector('.map-pane')!.classList.toggle('dual', dual);
  document.querySelector('.map-pane')!.classList.toggle('stack', settings.logView.place === 'below');
  ($('#btnLogPlace') as HTMLElement).hidden = !dual;
  ($('#mapView') as HTMLElement).hidden = next !== 'map';
  ($('#logView') as HTMLElement).hidden = !logShown();
  ($('#bandView') as HTMLElement).hidden = next !== 'band';
  $('#btnBandMap').classList.toggle('on', next === 'band');
  placePane();
  if (next === 'band') renderBand();
  $('#btnMap').classList.toggle('on', next === 'map');
  $('#btnLogbook').classList.toggle('on', logShown());
  if (logShown()) renderLog(); else drawLogOnMap();
  if (next === 'map') { renderSpots(); setTimeout(() => map?.invalidateSize(), 50); } else { gridLayer?.remove(); gridLayer = null; }
}
$('#btnMap').addEventListener('click', () => setPane('map'));
$('#btnBandMap').addEventListener('click', () => setPane('band'));

// ---- Band map ----
function bandForMap() {
  const sel = ($('#bmBand') as HTMLSelectElement).value;
  return (sel ? BANDS.find((b) => b.name === sel) : null) ?? (st.connected ? bandOf(st.freqHz) : null) ?? BANDS.find((b) => b.name === '20')!;
}
function renderBand() {
  if (pane() !== 'band' || settings.ft8Mode) return;
  const band = bandForMap();
  const today = new Date().toISOString().slice(0, 10);
  const workedToday = new Set(qsos.filter((q) => q.timeOn.slice(0, 10) === today && bandOf(q.freqHz)?.name === band.name).map((q) => q.call));
  const list = visibleSpots().filter((sp) => sp.freqHz >= band.lo && sp.freqHz <= band.hi);
  $('#bmInfo').textContent = `${band.name}m · ${list.length} spot${list.length === 1 ? '' : 's'}`;
  renderBandMap($('#bandMap'), {
    band, vfoHz: st.connected ? st.freqHz : null, spots: list, pxPerKhz: settings.bandMapZoom, colors: SIG_COLORS,
    tags: spotTags, worked: (sp) => workedToday.has(sp.call),
    onTune: (hz) => { if (radio && st.connected) void radio.setFrequency(hz).catch((e) => log('err', e.message)); },
    onSpot: (sp) => void tuneToSpot(sp),
  });
}
($('#bmBand') as HTMLSelectElement).addEventListener('change', () => renderBand());
$('#bmIn').addEventListener('click', () => { settings.bandMapZoom = Math.min(40, settings.bandMapZoom * 1.5); save(settings); renderBand(); });
$('#bmOut').addEventListener('click', () => { settings.bandMapZoom = Math.max(0.5, settings.bandMapZoom / 1.5); save(settings); renderBand(); });
let lastBandVfo = 0;
setInterval(() => { if (pane() === 'band' && Math.abs(st.freqHz - lastBandVfo) > 50) { lastBandVfo = st.freqHz; renderBand(); } }, 500);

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
  map: () => { ensureMap(); return map; }, getJson: httpGetJson, get: (url) => httpRequest('GET', url),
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
  if (pane() === 'map') setTimeout(() => { ensureMap(); map?.invalidateSize(); }, 60);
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
      flash(`${digiMode()} on ${bandName} m`);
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
  if (!on) setTimeout(() => map?.invalidateSize(), 50);
  renderSpots(); // the map shows only the digital mode's spots in Digital mode
}
/** Digital screen: the spot filter is its mode alone (FT8, FT4, PSK, RTTY…), changed with the mode menu. */
function applyDigiSpotFilter() {
  settings.spots.modes = [digiModeKey(digiMode())];
  save(settings);
  renderSfMenu();
}
$('#f8Mode').addEventListener('change', () => setTimeout(() => { if (settings.ft8Mode) applyDigiSpotFilter(); renderSpots(); rigAuto.check(); }, 0));

// ======================================================================
// Spots
// ======================================================================
const ageText = (ms: number) => { const s = Math.max(0, Math.round((Date.now() - ms) / 1000)); return s < 60 ? `${s}s` : s < 3600 ? `${Math.round(s / 60)}m` : `${Math.round(s / 3600)}h`; };
const spotDist = (sp: Spot) => {
  const home = myLatLon();
  return home && sp.lat !== undefined && sp.lon !== undefined ? distanceMiles(home, [sp.lat, sp.lon]) : null;
};

async function refreshSpots() {
  lastSpotFetch = Date.now();
  $('#spStatus').textContent = 'Loading…';
  const shOn = settings.spotting.spottedHamFeed !== false;
  const [main, hota, sham] = await Promise.allSettled([feed.poll(settings.spots.includeDx || settings.spots.sigs.some((x) => x === 'DX' || COMMENT_PROGRAMS.includes(x))), hotaSource.fetch(), shOn ? spottedHamSource.fetch() : Promise.resolve([] as Spot[])]);
  const notes: string[] = [];
  let merged: Spot[] = [];
  if (main.status === 'fulfilled') merged = main.value;
  else {
    try { merged = await potaSource.fetch(); notes.push('Spothole down, POTA only'); }
    catch { notes.push(`Spothole: ${(main.reason as Error).message}`); }
  }
  if (hota.status === 'fulfilled') {
    const seen = new Set(merged.filter((x) => x.sigs.includes('HOTA')).map((x) => x.call));
    merged = merged.concat(hota.value.filter((x) => !seen.has(x.call)));
  } else notes.push('HOTA unavailable');
  if (sham.status === 'fulfilled') merged = merged.concat(sham.value);
  else if (shOn) notes.push('Spotted Ham unavailable');
  spots = merged;
  noteFirstSeen(merged);
  $('#spStatus').dataset.base = notes.join(' · ');
  checkAlerts();
  renderSpots();
}

// ---- Hide ▾ filters ----
let hideCache: { n: number; day: string; calls: Map<string, Set<string>>; refs: Set<string>; grids: Set<string> } | null = null;
function hideIndex() {
  const all = allQsos();
  const day = new Date().toISOString().slice(0, 10);
  if (hideCache && hideCache.n === all.length && hideCache.day === day) return hideCache;
  const calls = new Map<string, Set<string>>(); const refs = new Set<string>(); const grids = new Set<string>();
  for (const q of all) {
    const k = baseCall(q.call).toUpperCase();
    const b = bandOf(q.freqHz)?.name ?? '?';
    const set = calls.get(k) ?? calls.set(k, new Set()).get(k)!;
    set.add('ever'); set.add(`b:${b}`);
    if (q.timeOn.slice(0, 10) === day) { set.add('today'); set.add(`t:${b}`); }
    for (const r of (q.theirRef ?? '').split(',')) if (r.trim()) refs.add(r.trim().toUpperCase());
    if (q.grid && q.grid.length >= 4) grids.add(q.grid.slice(0, 4).toUpperCase());
  }
  hideCache = { n: all.length, day, calls, refs, grids };
  return hideCache;
}
let myDxccNo: number | null | undefined;
let dxccReady = false;
function hideCtx(): HideCtx {
  const ix = hideIndex();
  let hpCache: Set<string> | null = null;
  if (settings.spots.hide.dxOnly && (myDxccNo === undefined || (myDxccNo === null && settings.myCall && dxccReady))) {
    myDxccNo = null;
    const first = !dxccReady;
    void loadDxcc().then(() => { dxccReady = true; myDxccNo = settings.myCall ? dxccOf(settings.myCall)?.dxcc ?? null : null; if (first) renderSpots(); });
  }
  return {
    workedCall: (call: string, band: string | null, scope: WorkedScope) => {
      const set = ix.calls.get(baseCall(call).toUpperCase());
      if (!set) return false;
      return scope === 'ever' ? true : scope === 'today' ? set.has('today') : scope === 'band' ? set.has(`b:${band}`) : set.has(`t:${band}`);
    },
    workedRef: (ref: string, sig: string) => (sig === 'POTA' && huntedParks().has(ref.toUpperCase())) || ix.refs.has(ref.toUpperCase()),
    workedGrid: (g: string) => ix.grids.has(g),
    gridOf: (sp: Spot) => (sp.lat !== undefined && sp.lon !== undefined ? latLonToGrid(sp.lat, sp.lon).slice(0, 4) : null),
    isDx: (call: string) => {
      if (!myDxccNo) return null; // not loaded yet, or my call isn't set
      const d = dxccOf(call);
      return d ? d.dxcc !== myDxccNo : null;
    },
    isEvent: (call: string) => eventsFor(call, settings.events).length > 0,
    isWatched,
    isNewPark: (sp: Spot) => { const hp = (hpCache ??= huntedParks()); return sp.sigs.includes('POTA') && sp.refs.some((r) => isPotaRef(r.id) && !hp.has(r.id.toUpperCase()) && !ix.refs.has(r.id.toUpperCase())); },
    bandOf: (hz: number) => bandOf(hz)?.name ?? null,
  };
}
/** On the watch list: a watched call, reference or program (not the "new park / new DXCC" alerts). */
const isWatched = (sp: Spot) => {
  const why = alertReason(sp, { ...settings.alerts, newPark: false, newDxcc: false }, { newDxcc: () => false, newPark: () => false });
  return !!why;
};
const sfCount = () => hideCount(settings.spots.hide) + settings.spots.modes.length + (settings.spots.maxAgeMin !== 10 ? 1 : 0);
function spotModesOffered(): string[] {
  const present = spots.map((sp) => modeKey(sp.mode)).filter((m) => m !== 'CW' && m !== 'SSB' && !NOT_A_MODE.has(m));
  return [...new Set([...DATA_MODES, ...present, ...settings.spots.modes.filter((m) => m !== 'CW' && m !== 'SSB' && !NOT_A_MODE.has(m))])];
}
function renderSfMenu() {
  const h = settings.spots.hide;
  const ms = new Set(settings.spots.modes);
  const n = sfCount();
  for (const id of ['#btnSf']) { $(id).innerHTML = n ? `Spot Filters: <b>${n}</b> ▾` : 'Spot Filters ▾'; $(id).classList.toggle('on', n > 0); }
  const item = (key: string, label: string, on: boolean, title = '') => `<button class="menuitem ${on ? 'on' : ''}" data-sf="${key}" title="${esc(title)}"><span class="check">${on ? '✓' : ''}</span>${label}</button>`;
  const chip = (m: string) => `<button class="sm ${ms.has(m) ? 'on' : ''}" data-spmode="${esc(m)}">${esc(m)}</button>`;
  const scopes: [WorkedScope, string][] = [['bandToday', 'on this band today'], ['today', 'today, any band'], ['band', 'ever, on this band'], ['ever', 'ever, any band']];
  const activeEvents = settings.events.filter((e) => isActive(e));
  const watching = settings.alerts.calls.length + settings.alerts.refs.length + settings.alerts.programs.length;
  $('#sfMenu').innerHTML = `
    <div class="sfsec"><button class="menuitem" data-sf="reset" title="All programs, all modes, all bands, the last 10 minutes, nothing hidden"><span class="check">↺</span>Reset all spot filters</button></div>
    <div class="sfsec"><label class="sfage" title="Leave out spots older than this">Spots from the last <select id="fAge" class="sm">${[10, 20, 30, 60].map((m) => `<option value="${m}" ${settings.spots.maxAgeMin === m ? 'selected' : ''}>${m} min</option>`).join('')}</select></label></div>
    <div class="sfsec"><div class="sfh">Modes <button class="linkbtn" data-sf="allmodes">${ms.size ? 'All modes' : ''}</button></div>
      <div class="sfchips">${chip('CW')}${chip('SSB')}</div>
      <div class="sfchips">${spotModesOffered().map(chip).join('')}</div>
      <p class="hint">${ms.size ? `Showing ${[...ms].join(', ')}` : 'All modes shown. Tap modes to show only those.'}</p></div>
    <div class="sfsec">${item('dx', 'Include DX cluster / RBN spots', settings.spots.includeDx, 'Also show spots of non-activators from the DX cluster and Reverse Beacon Network')}</div>
    <div class="sfsec"><div class="sfh">Hide</div>
      ${item('worked', 'Worked stations', h.worked, 'Hide stations already in your log')}
      <div class="menusub">${scopes.map(([k, l]) => `<label><input type="radio" name="hideScope" value="${k}" ${h.workedScope === k ? 'checked' : ''}/> ${l}</label>`).join('')}</div>
      ${item('refs', 'Worked parks / references', h.refs, 'Hide spots whose park/summit/reference you have already worked (POTA uses your hunted list too)')}
      ${item('grids', 'Worked grids', h.grids, 'Hide spots in grid squares you have already worked (spots with a known location)')}
      ${item('rigBands', `Bands the ${esc(rigInfo(settings.rig).label)} doesn't have`, settings.spots.rigBandsOnly !== false, 'Hide spots on bands your radio can\'t work (for example 6 m and 2 m on the G90)')}
    </div>
    <div class="sfsec"><div class="sfh">Only Show</div>
      ${item('dxOnly', 'Show DX only', h.dxOnly, 'Only stations outside your own country')}
      ${item('eventsOnly', `Show Event stations only${activeEvents.length ? '' : ' <span class="dim">(no event on now)</span>'}`, h.eventsOnly, 'Only stations in an active event (Settings → Spots & alerts → Events)')}
      ${item('watchOnly', `Show Watch list only${watching ? '' : ' <span class="dim">(list is empty)</span>'}`, h.watchOnly, 'Only spots matching your watch list (★): calls, references and programs in Settings → Spots & alerts')}
      ${item('newParks', 'Show parks I haven\'t worked', !!h.newParks, 'Only POTA parks that aren\'t in your log or your hunted-parks list (marked ★ in the list)')}
      ${item('p2pOnly', `Show other activators (park-to-park)${activeRefs(settings).length ? '' : ' <span class="dim">(you\'re not activating)</span>'}`, !!h.p2pOnly, 'Only stations activating a park, summit or other reference, for park-to-park contacts')}
    </div>
    ${n ? '<div class="sfsec"><button class="menuitem nocheck" data-sf="none">✕ Clear all spot filters</button></div>' : ''}`;
}
// The menu lives on <body> so it also works on the Digital screen (where the filter bar is hidden).
document.body.append($('#sfMenu'));
function toggleSfMenu(btn: HTMLElement) {
  const m = $('#sfMenu') as HTMLElement;
  m.hidden = !m.hidden;
  if (!m.hidden) {
    renderSfMenu();
    const r = btn.getBoundingClientRect();
    m.style.top = `${r.bottom + 4}px`;
    m.style.left = `${Math.max(6, Math.min(r.left, window.innerWidth - 300))}px`;
    m.style.maxHeight = `${Math.max(200, window.innerHeight - r.bottom - 16)}px`;
  }
}
$('#btnSf').addEventListener('click', (e) => { e.stopPropagation(); toggleSfMenu($('#btnSf')); });
$('#sfMenu').addEventListener('click', (e) => {
  e.stopPropagation();
  const t = e.target as HTMLElement;
  const mb = t.closest<HTMLElement>('[data-spmode]');
  if (mb) {
    const set = new Set(settings.spots.modes); const v = mb.dataset.spmode!;
    set.has(v) ? set.delete(v) : set.add(v);
    settings.spots.modes = [...set]; save(settings); renderSfMenu(); renderSpots(); return;
  }
  const b = t.closest<HTMLElement>('[data-sf]');
  if (!b) return;
  const k = b.dataset.sf!;
  const h = settings.spots.hide;
  if (k === 'reset') {
    settings.spots = { ...settings.spots, sigs: [], modes: [], maxAgeMin: 10, hideQrt: true, hide: defaultHide() };
    ($('#fBand') as HTMLSelectElement).value = ''; inp('#fCall').value = ''; hiddenCalls.clear();
    save(settings); renderSfMenu(); renderSpots(); void refreshSpots(); return;
  }
  if (k === 'allmodes') settings.spots.modes = [];
  else if (k === 'rigBands') { settings.spots.rigBandsOnly = settings.spots.rigBandsOnly === false; save(settings); renderSfMenu(); renderSpots(); return; }
  else if (k === 'dx') { settings.spots.includeDx = !settings.spots.includeDx; save(settings); renderSfMenu(); renderSpots(); void refreshSpots(); return; }
  else if (k === 'none') { h.worked = h.refs = h.grids = h.dxOnly = h.eventsOnly = h.watchOnly = h.newParks = h.p2pOnly = false; settings.spots.modes = []; }
  else if (k in h) (h as unknown as Record<string, boolean>)[k] = !(h as unknown as Record<string, boolean>)[k];
  save(settings); renderSfMenu(); renderSpots();
});
$('#sfMenu').addEventListener('change', (e) => {
  const r = e.target as HTMLInputElement;
  if (r.name !== 'hideScope') return;
  settings.spots.hide.workedScope = r.value as WorkedScope; settings.spots.hide.worked = true;
  save(settings); renderSfMenu(); renderSpots();
});
document.addEventListener('click', (e) => { if (!(e.target as HTMLElement).closest('#sfDrop, #sfMenu')) ($('#sfMenu') as HTMLElement).hidden = true; });

function renderFilters() {
  const present = new Set(spots.flatMap((s) => s.sigs).filter((x) => x !== 'DX' && /OTA$/.test(x)));
  const sigs = [...new Set([...SIGS, ...present])];
  const sel = new Set(settings.spots.sigs);
  const label = sel.size === 0 ? 'All' : sel.size <= 2 ? [...sel].join(', ') : `${sel.size} selected`;
  // DX: with All programs it follows "Include DX cluster / RBN"; with specific programs it's one of the picks.
  const dxOn = sel.size === 0 ? settings.spots.includeDx : sel.has('DX');
  $('#btnProgToggle').innerHTML = `Programs: <b>${esc(label)}${sel.size === 0 && settings.spots.includeDx ? ' + DX' : ''}</b> ▾`;
  { const n = sfCount(); $('#btnSf').innerHTML = n ? `Spot Filters: <b>${n}</b> ▾` : 'Spot Filters ▾'; $('#btnSf').classList.toggle('on', n > 0); }
  $('#sigChips').innerHTML = `<button class="menuitem ${sel.size === 0 ? 'on' : ''}" data-sig="*"><span class="check">${sel.size === 0 ? '✓' : ''}</span>All programs</button><hr />` +
    sigs.map((x) => `<button class="menuitem ${sel.has(x) ? 'on' : ''}" data-sig="${esc(x)}"><span class="check">${sel.has(x) ? '✓' : ''}</span><span class="sb" style="--c:${SIG_COLORS[x] ?? '#8b9bab'}">${esc(x)}</span></button>`).join('') +
    `<hr /><button class="menuitem ${dxOn ? 'on' : ''}" data-sig="DX" title="DX cluster and Reverse Beacon Network spots of stations that aren't activating a program"><span class="check">${dxOn ? '✓' : ''}</span><span class="sb" style="--c:${SIG_COLORS.DX}">DX</span> <span class="hint">cluster / RBN</span></button>`;
}
$('#btnProgToggle').addEventListener('click', (e) => {
  e.stopPropagation();
  const m = $('#sigChips') as HTMLElement;
  m.hidden = !m.hidden;
  if (!m.hidden) { // fixed position so a scrolling filter row can't clip it
    const r = $('#btnProgToggle').getBoundingClientRect();
    m.style.top = `${r.bottom + 4}px`;
    m.style.left = `${Math.max(6, Math.min(r.left, window.innerWidth - 200))}px`;
  }
});
document.addEventListener('click', (e) => {
  if (!(e.target as HTMLElement).closest('#progDrop')) ($('#sigChips') as HTMLElement).hidden = true;
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') ($('#sigChips') as HTMLElement).hidden = true; });
$('#sigChips').addEventListener('click', (e) => {
  e.stopPropagation(); // keep the menu open so several programs can be ticked
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-sig]');
  if (!b) return;
  const v = b.dataset.sig!;
  if (v === '*') settings.spots.sigs = [];
  else if (v === 'DX' && settings.spots.sigs.length === 0) { settings.spots.includeDx = !settings.spots.includeDx; save(settings); renderSfMenu(); renderSpots(); void refreshSpots(); return; }
  else { const s = new Set(settings.spots.sigs); s.has(v) ? s.delete(v) : s.add(v); settings.spots.sigs = [...s]; }
  save(settings); renderSpots();
  // DX, DTMBA and JCC come from cluster spots: fetch those too when they're picked.
  if (v === 'DX' || COMMENT_PROGRAMS.includes(v)) void refreshSpots();
});
$('#fBand').addEventListener('change', () => renderSpots());
// The age select lives in the Spot Filters menu, which is redrawn: listen on the menu.
$('#sfMenu').addEventListener('change', (e) => { const t = e.target as HTMLSelectElement; if (t.id !== 'fAge') return; settings.spots.maxAgeMin = Number(t.value); save(settings); renderSpots(); renderSfMenu(); });
inp('#fCall').addEventListener('input', () => renderSpots());
$('#btnSpRefresh').addEventListener('click', () => void refreshSpots());
document.querySelectorAll<HTMLElement>('[data-sort]').forEach((th) => th.addEventListener('click', () => {
  const k = th.dataset.sort as SortKey;
  sort = sort.key === k ? { key: k, dir: (sort.dir * -1) as 1 | -1 } : { key: k, dir: 1 };
  renderSpots();
}));

/** The band the radio is on (nearest band when it's tuned just outside one); null when not connected. */
function rigBand() {
  if (!st.connected || !st.freqHz) return null;
  return bandOf(st.freqHz) ?? BANDS.reduce<(typeof BANDS)[number] | null>((best, b) => {
    const d = Math.min(Math.abs(st.freqHz - b.lo), Math.abs(st.freqHz - b.hi));
    return d < st.freqHz * 0.05 && (!best || d < Math.min(Math.abs(st.freqHz - best.lo), Math.abs(st.freqHz - best.hi))) ? b : best;
  }, null);
}
function labelRigBand() {
  const o = ($('#fBand') as HTMLSelectElement).querySelector('option[value="@rig"]');
  const rb = rigBand();
  if (o) o.textContent = `Rig's${rb ? ` (${rb.name}m)` : ''}`;
}
/** Max distance (Settings → Spot list): spots farther away are hidden; 0 = no limit; spots with no location show. */
function withinDist(sp: Spot): boolean {
  const max = settings.spots.maxDist ?? 0;
  if (!max) return true;
  const mi = spotDist(sp);
  return mi === null || (settings.units === 'km' ? mi * 1.609 : mi) <= max;
}
/** The spot filters as set now (Programs, band, modes, age, QRT). */
function spotFilterOpts() {
  const fb = ($('#fBand') as HTMLSelectElement).value;
  return {
    sigs: new Set(settings.spots.sigs), includeDx: settings.spots.includeDx, band: fb === '@rig' ? rigBand()?.name ?? null : fb || null,
    modes: new Set(settings.spots.modes), maxAgeMin: settings.spots.maxAgeMin, hideQrt: settings.spots.hideQrt,
  };
}
/** The radio's bands (the connected radio, else the radio picked in Settings), or null when it has them all. */
function radioBandList(): string[] | null {
  if (settings.spots.rigBandsOnly === false) return null;
  return (radio && st.connected ? radio.caps.bands : undefined) ?? (settings.rig === 'manual' ? settings.manualRig?.bands : rigInfo(settings.rig).bands) ?? null;
}
/** Spot filter: on a band the radio has (Spot Filters → Hide → Bands the radio doesn't have). */
function onRadioBand(sp: Spot): boolean {
  const list = radioBandList();
  if (!list) return true;
  const b = bandOf(sp.freqHz)?.name;
  return !!b && list.includes(b);
}
/** Why the list is empty: which filters hide the spots there are. */
function emptySpotsText(): string {
  if (!spots.length) return lastSpotFetch ? 'No spots right now.' : 'Loading spots…';
  const o = spotFilterOpts();
  const bandFn = (hz: number) => bandOf(hz)?.name ?? null;
  const n = (x: typeof o, rb = true, dist = true) => filterSpots(spots, x, bandFn).filter((sp) => !hiddenCalls.has(sp.call) && (!rb || onRadioBand(sp)) && (!dist || withinDist(sp))).length;
  const why: string[] = [];
  if (o.sigs.size && n({ ...o, sigs: new Set() })) why.push(`Programs (${[...o.sigs].join(', ')})`);
  if (o.band && n({ ...o, band: null })) why.push(`band ${o.band} m${($('#fBand') as HTMLSelectElement).value === '@rig' ? ' (the radio\'s band)' : ''}`);
  if (o.modes.size && n({ ...o, modes: new Set() })) why.push(`modes (${[...o.modes].join(', ')})`);
  if (n({ ...o, maxAgeMin: 100_000 })) why.push(`age (last ${o.maxAgeMin} min)`);
  if (radioBandList() && n(o, false)) why.push(`bands the ${rigInfo(settings.rig).label} doesn't have`);
  if (o.hideQrt && n({ ...o, hideQrt: false })) why.push('hiding QRT');
  if (!why.length && n(o)) why.push(inp('#fCall').value.trim() ? 'the search box' : 'Spot Filters → Hide / Only show');
  if (!why.length && o.sigs.size && !n({ ...o, sigs: new Set(), band: null, modes: new Set(), maxAgeMin: 100_000 })) why.push('the filters together');
  return `${spots.length} spots, none shown${why.length ? `: ${why.join(', ')} ${why.length === 1 ? 'hides' : 'hide'} them` : ''}. Change the filters above, or use Spot Filters → Reset.`;
}
// ---- Power check before digital / CW transmissions ----
/** Highest power the operator has said yes to this session (asked again only if it goes higher). */
let powerAckW = 0;
let powerAsking: Promise<boolean> | null = null;
/** The user said go ahead although the power couldn't be read (this session). */
let powerAckUnknown = false;
async function powerOk(kind: 'digital' | 'CW'): Promise<boolean> {
  // Read the power now: it may have been turned up on the radio's own knob since DitDahDeck last looked.
  if (radio?.readPower && st.connected && !st.tx) await Promise.race([radio.readPower().catch(() => undefined), new Promise((r) => setTimeout(r, 1500))]);
  const p = st.powerW, max = radio?.caps.maxPowerW;
  if (!st.connected || !max) return true;
  const limit = settings.powerWarnW && settings.powerWarnW > 0 ? settings.powerWarnW : Math.round(max / 2);
  // Power not known (the radio didn't answer): ask once a session rather than let it through unchecked.
  if (!p) {
    if (max <= limit || powerAckUnknown) return true;
    if (!confirm(`DitDahDeck couldn't read the ${st.model}'s power setting. ${kind === 'CW' ? 'CW' : 'Digital modes'} send at full power for long stretches: check the radio is at ${limit} W or less.\n\nTransmit?`)) return false;
    powerAckUnknown = true;
    return true;
  }
  if (p <= limit || p <= powerAckW) return true;
  if (powerAsking) return powerAsking;
  powerAsking = new Promise<boolean>((resolve) => {
    const d = document.createElement('dialog');
    d.className = 'pwrdlg';
    d.innerHTML = `<h2 style="margin-top:0">Transmit at ${p} W?</h2>
      <p>The radio is set to <b>${p} W</b>${max ? ` (its maximum is ${max} W)` : ''}. ${kind === 'CW' ? 'CW' : 'Digital modes'} send at full power for long stretches, which works the radio hard. The usual advice is ${limit} W or less${settings.powerWarnW ? ' (your setting)' : ' (half its maximum)'}.</p>
      <div class="row" style="justify-content:flex-end;gap:8px;flex-wrap:wrap">
        <button value="cancel" class="sm">Don't transmit</button>
        <button value="keep" class="sm">Transmit at ${p} W</button>
        <button value="lower" class="sm primary">Lower to ${limit} W and transmit</button>
      </div>
      <p class="hint">Change when this asks in Settings → Radio → "Ask above". You won't be asked again this session unless the power goes higher.</p>`;
    document.body.append(d);
    d.addEventListener('click', async (e) => {
      const v = (e.target as HTMLElement).closest<HTMLButtonElement>('button')?.value;
      if (!v) return;
      d.close(); d.remove();
      if (v === 'lower') {
        try { await radio?.setPower(limit); powerAckW = limit; resolve(true); } catch (err) { flash(`Couldn't set the power: ${(err as Error).message}`, true); resolve(false); }
      } else if (v === 'keep') { powerAckW = p; resolve(true); } else resolve(false);
    });
    d.addEventListener('cancel', () => { d.remove(); resolve(false); });
    d.showModal();
  }).finally(() => { powerAsking = null; });
  return powerAsking;
}

/** Merged spots as last shown, by id (a merged line carries every program and reference). */
const shownSpots = new Map<string, Spot>();
const spotById = (id?: string) => (id ? shownSpots.get(id) ?? spots.find((x) => x.id === id) : undefined);
function visibleSpots(): Spot[] {
  const fb = ($('#fBand') as HTMLSelectElement).value;
  const band = fb === '@rig' ? rigBand()?.name ?? null : fb || null;
  let list = filterSpots(spots, { ...spotFilterOpts(), band }, (hz) => bandOf(hz)?.name ?? null).filter((s) => !hiddenCalls.has(s.call) && onRadioBand(s) && withinDist(s));
  for (const sp of list) shownSpots.set(sp.id, sp);
  if (shownSpots.size > 3000) { shownSpots.clear(); for (const sp of list) shownSpots.set(sp.id, sp); }
  list = applyHide(list, settings.spots.hide, hideCtx());
  const q = inp('#fCall').value.trim().toUpperCase();
  if (q) list = list.filter((s) => s.call.includes(q) || s.refs.some((r) => r.id.toUpperCase().includes(q)));
  const key = (s: Spot): number | string => {
    switch (sort.key) {
      case 'age': return -s.time;
      case 'freq': return s.freqHz;
      case 'call': return s.call;
      case 'sig': return s.sig;
      case 'dist': return spotDist(s) ?? 1e9;
    }
  };
  return list.sort((a, b) => { const x = key(a), y = key(b); return (x < y ? -1 : x > y ? 1 : 0) * sort.dir; });
}

function renderSpots() {
  renderFilters();
  updateP2pChip();
  labelRigBand();
  { const a = document.querySelector<HTMLSelectElement>('#fAge'); if (a) a.value = String(settings.spots.maxAgeMin); }
  const list = visibleSpots();
  const today = new Date().toISOString().slice(0, 10);
  const worked = new Set(qsos.filter((q) => q.timeOn.slice(0, 10) === today).map((q) => q.call));
  const myRefActive = activeRefs(settings).length > 0;
  const hunted = huntedParks();
  /** A shape before the call as well as a colour, so it reads in colour-blind mode too: ✓ worked today, ★ new park. */
  const mark = (sp: Spot) => worked.has(sp.call) ? '<span class="mk mk-worked" title="Worked today">✓</span>'
    : sp.sigs.includes('POTA') && sp.refs.some((r) => isPotaRef(r.id) && !hunted.has(r.id)) ? '<span class="mk mk-new" title="A park you haven\'t worked">★</span>' : '';
  document.querySelectorAll<HTMLElement>('[data-sort]').forEach((th) =>
    th.classList.toggle('sorted', th.dataset.sort === sort.key));

  const rowHtml = (sp: Spot) => {
    const ref = sp.refs.map((r) => r.id).join(', ');
    const name = sp.refs[0]?.name || sp.comment;
    const d = spotDist(sp);
    const onFreq = st.connected && Math.abs(st.freqHz - sp.freqHz) < 600;
    const cls = [onFreq ? 'tuned' : '', worked.has(sp.call) ? 'worked' : '', selectedSpot?.id === sp.id ? 'sel' : '',
      myRefActive && sp.sig !== 'DX' ? 'p2p' : '', isFresh(sp) ? 'fresh' : '', isHot(sp) ? 'hot' : ''].join(' ');
    return { sp, ref, name, d, cls };
  };
  const rows = list.slice(0, 300).map(rowHtml);
  $('#spotRows').innerHTML = rows.map(({ sp, ref, name, d, cls }) => `
    <tr class="${cls}" data-spot="${esc(sp.id)}"${sp.merged ? ` title="${sp.merged} spots merged from ${esc((sp.sources ?? []).join(', '))}"` : ''}>
      <td class="mono dim">${ageText(sp.time)}${sp.merged ? `<sup class="mrg" ${isHot(sp) ? 'title="Spotted by several people in the last few minutes"' : ''}>×${sp.merged}</sup>` : ''}${isFresh(sp) ? '<sup class="newtag" title="Just appeared">new</sup>' : ''}</td>
      <td class="mono call">${mark(sp)}${esc(sp.call)}</td>
      <td class="mono fq" style="--bc:${bandColor(sp.freqHz)}">${(sp.freqHz / 1000).toFixed(1)}</td>
      <td><span class="mb m-${modeClass(sp.mode)}">${esc(sp.mode || '?')}</span></td>
      <td>${sp.sig !== 'DX' ? sp.sigs.map((x) => `<span class="sb" style="--c:${SIG_COLORS[x] ?? '#8b9bab'}">${esc(x)}</span>`).join(' ') : '<span class="dim">DX</span>'}</td>
      <td class="mono">${esc(ref)}${spotTags(sp)}</td>
      <td class="wide ell">${esc(name)}</td>
      <td class="ell dim">${esc(sp.location ?? '')}</td>
      <td class="mono dim">${d === null ? '' : Math.round(toUnit(d, settings.units))}</td>
      <td class="acts"><button class="mini logat" data-logspot="${esc(sp.id)}" title="Log a QSO with ${esc(sp.call)}">@</button></td>
      <td class="acts"><button class="mini" data-hide="${esc(sp.call)}" title="Hide ${esc(sp.call)} for this session" aria-label="Hide">${icon('x')}</button></td>
    </tr>`).join('') || `<tr><td colspan="11" class="hint" style="padding:16px">${esc(emptySpotsText())}</td></tr>`;
  $('#spotCards').innerHTML = rows.map(({ sp, ref, name, d, cls }) => `
    <div class="card ${cls}" data-spot="${esc(sp.id)}" role="button" tabindex="0">
      <button class="mini logat cardlog" data-logspot="${esc(sp.id)}" title="Log a QSO with ${esc(sp.call)}">@</button>
      <span class="mono fq" style="color:${bandColor(sp.freqHz)}">${(sp.freqHz / 1000).toFixed(1)}</span>
      <b class="mono call">${mark(sp)}${esc(sp.call)}</b>
      <span class="mb m-${modeClass(sp.mode)}">${esc(sp.mode || '?')}</span>
      <span class="dim age">${ageText(sp.time)}</span>
      <span class="sub">${sp.sig !== 'DX' ? `<span class="sb" style="--c:${SIG_COLORS[sp.sig] ?? '#8b9bab'}">${esc(sp.sig)}</span> ${esc(ref)} · ` : ''}${esc(name)}${d !== null ? ` · ${fmtDist(d, settings.units)}` : ''}</span>
    </div>`).join('') || `<p class="hint" style="padding:16px">${esc(emptySpotsText())}</p>`;
  const base = $('#spStatus').dataset.base;
  $('#spStatus').textContent = `${list.length} spots${lastSpotFetch ? ` · ${ageText(lastSpotFetch)} ago` : ''}${base ? ` · ${base}` : ''}`;
  $('#btnSpRefresh').title = `Refresh spots · ${$('#spStatus').textContent}`;
  renderMap(list);
  renderActivity(list);
  renderBand();
}
$('.spots-pane').addEventListener('click', (e) => {
  const lg = (e.target as HTMLElement).closest<HTMLElement>('[data-logspot]');
  if (lg) { e.stopPropagation(); const sp = spotById(lg.dataset.logspot); if (sp) openLogWindow(sp); return; }
  const hide = (e.target as HTMLElement).closest<HTMLElement>('[data-hide]');
  if (hide) { e.stopPropagation(); hiddenCalls.add(hide.dataset.hide!); renderSpots(); return; }
  const row = (e.target as HTMLElement).closest<HTMLElement>('[data-spot]');
  if (row) { const sp = spotById(row.dataset.spot); if (sp) void tuneToSpot(sp); }
});

/** The Digital screen's mode for a spot, if DitDahDeck runs that mode ('' = not one of ours). */
function digiModeForSpot(sp: Spot): string {
  const u = sp.mode.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (u === 'FT8' || u === 'FT4' || u === 'RTTY' || u === 'WSPR') return u;
  if (u.startsWith('RTTY')) return 'RTTY';
  const psk = u.match(/^B?PSK(31|63|125)/);
  if (psk) return `PSK${psk[1]}`;
  if (u.startsWith('OLIVIA') || u.startsWith('CONTESTI')) return 'OLIVIA';
  if (u.includes('HELL')) return 'HELL';
  return '';
}
/**
 * Go where a clicked spot is, on the right screen: a digital spot in a mode DitDahDeck runs opens the Digital
 * screen in that mode (FT8/FT4: the band's dial frequency, and call the station when it's heard; keyboard modes:
 * the signal on the waterfall); a CW spot opens the CW panel in CW / CW-R; a phone spot closes both and sets
 * USB/LSB/AM/FM.
 */
async function goToSpot(sp: Spot, r: Radio, m: ReturnType<typeof rigModeForSpot>) {
  const dm = digiModeForSpot(sp);
  const closeCw = () => { if (isCwStripShown()) { cwManual = false; updateCwStrip(); void updateCwRx(false); } };
  if (dm) {
    closeCw();
    const sel = $('#f8Mode') as HTMLSelectElement;
    if (digiMode() !== dm) { sel.value = dm; sel.dispatchEvent(new Event('change')); await new Promise((res) => setTimeout(res, 50)); }
    if (!settings.ft8Mode) setFt8Mode(true, false);
    const band = bandOf(sp.freqHz)?.name;
    const want = rigInfo(settings.rig).dataMode;
    const dataMode: Mode = r.caps.modes.includes(want) ? want : 'USB';
    digiRestoringUntil = Date.now() + 2000;
    if (dm === 'FT8' || dm === 'FT4') {
      const dials = dm === 'FT4' ? FT4_FREQS : FT8_FREQS;
      await r.setFrequency(band && dials[band] ? dials[band] : sp.freqHz);
      await r.setMode(dataMode);
      void ft8.huntCall(sp.call);
    } else {
      // Keyboard modes: the dial below the signal, so it sits at the mode's usual audio frequency on the waterfall.
      const audio = otherFreqs(dm)?.audioHz ?? 1500;
      await r.setFrequency(Math.round(sp.freqHz - audio));
      await r.setMode(dataMode);
      if (strip.KBD_MODES.includes(dm as typeof strip.wfMode)) strip.startKbdDecoder(audio);
    }
    return;
  }
  if (m === 'CW') {
    if (settings.ft8Mode) setFt8Mode(false, false);
    if (!isCwStripShown()) {
      cwManual = true;
      updateCwStrip();
      void updateCwRx(true);
    }
    await r.setFrequency(sp.freqHz);
    await r.setMode(cwFor(sp.freqHz, r));
    return;
  }
  // Phone (and digital modes DitDahDeck doesn't run): off the CW panel and the Digital screen.
  closeCw();
  if (settings.ft8Mode) setFt8Mode(false, false);
  const mm = (m && !r.caps.modes.includes(m as Mode) && m.startsWith('DATA') ? 'USB' : m) as Mode;
  await r.setFrequency(sp.freqHz);
  if (mm && r.caps.modes.includes(mm)) await r.setMode(mm);
}
// "Back to where I was": the frequency before a run of spot clicks (kept for 30 minutes).
let backPoint: { hz: number; mode: Mode; digi: boolean; at: number } | null = null;
function rememberBackPoint() {
  if (backPoint && Date.now() - backPoint.at < 30 * 60_000) { backPoint.at = Date.now(); return; }
  if (!st.freqHz) return;
  backPoint = { hz: st.freqHz, mode: st.mode as Mode, digi: !!settings.ft8Mode, at: Date.now() };
  showBackFreq();
}
function showBackFreq() {
  const b = $('#btnBackFreq');
  b.hidden = !backPoint;
  if (backPoint) { $('#backFreqVal').textContent = (backPoint.hz / 1e6).toFixed(3); b.title = `Back to ${(backPoint.hz / 1e6).toFixed(3)} MHz ${backPoint.mode}, where you were before clicking spots`; }
}
$('#btnBackFreq').addEventListener('click', async () => {
  const bp = backPoint;
  backPoint = null; showBackFreq();
  if (!bp || !radio || !st.connected || st.tx) return;
  try {
    if (bp.digi && !settings.ft8Mode) setFt8Mode(true);
    else if (!bp.digi && settings.ft8Mode) setFt8Mode(false, false);
    await radio.setFrequency(bp.hz);
    if (radio.caps.modes.includes(bp.mode)) await radio.setMode(bp.mode);
    syncOpModeUi();
  } catch (e) { log('err', (e as Error).message); }
});
setInterval(() => { if (backPoint && Date.now() - backPoint.at > 30 * 60_000) { backPoint = null; showBackFreq(); } }, 60_000);
async function tuneToSpot(sp: Spot) {
  selectedSpot = sp;
  qCall.value = sp.call;
  qSig.value = SIGS.includes(sp.sig) ? sp.sig : '';
  qRef.value = sp.refs.map((r) => r.id).join(',');
  const m = rigModeForSpot(sp);
  qMode.value = m === 'CW' ? 'CW' : m === 'DATA-U' ? (sp.mode === 'FT4' ? 'FT4' : 'FT8') : m === 'AM' ? 'AM' : m === 'FM' ? 'FM' : 'SSB';
  qFreqTouched = false;
  qFreq.value = (sp.freqHz / 1000).toFixed(1);
  if (radio && st.connected && !st.tx) {
    rememberBackPoint();
    try { await goToSpot(sp, radio, m); } catch (e) { log('err', (e as Error).message); }
    syncOpModeUi();
  }
  updateQInfo();
  scheduleLookup();
  setRstDefaults(true);
  renderSpots();
  if (map && sp.lat !== undefined && sp.lon !== undefined && !map.getBounds().contains([sp.lat, sp.lon])) map.panTo([sp.lat, sp.lon]);
}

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

// ======================================================================
// Logbook (right pane)
// ======================================================================
// ---- Callsign page ----
let ccMarker: L.Layer | null = null;
function openCallCard(call: string) {
  return openCallCardUi(call, {
    myGrid: () => settings.myGrid, units: () => settings.units,
    lookup: () => ({ primary: settings.lookup.primary, fallback: settings.lookup.fallback, qrzUser: settings.lookup.qrzUser, qrzPass: settings.lookup.qrzPass,
      hamqthUser: settings.lookup.hamqthUser, hamqthPass: settings.lookup.hamqthPass, hamqthKey: settings.lookup.hamqthKey }),
    qsos: allQsos, isImported: (q) => !qsos.includes(q),
    confirmed: (q) => ({ lotw: isLotwConfirmed(q), eqsl: isEqslConfirmed(q) }),
    dxcc: (c) => dxccOf(c), sigColor: (sig) => SIG_COLORS[sig] ?? '#8b9bab',
    spotted: (c) => { const sp = spots.find((x) => x.call === c); return sp ? { sig: sp.sig, ref: sp.refs.map((r) => r.id).join(','), freqHz: sp.freqHz, mode: sp.mode } : null; },
    showOnMap: (c, ll) => {
      if (pane() !== 'map') setPane('map');
      setTimeout(() => {
        ensureMap(); if (!map) return;
        ccMarker?.remove();
        ccMarker = L.marker(ll, { icon: L.divIcon({ className: 'qsotarget', html: `<i></i><b>${esc(c)}</b>`, iconSize: [18, 18], iconAnchor: [9, 9] }) }).addTo(map);
        map.setView(ll, Math.max(map.getZoom(), 5));
        setTimeout(() => { ccMarker?.remove(); ccMarker = null; }, 60_000);
      }, 120);
    },
    online: () => navigator.onLine,
  });
}

// Selection, filters and paging for the logbook.
const logSel = new Set<string>();
let logAnchor = '';
let logLimit = 400;
let logDupes: Set<string> | null = null;
const logFilter = (): LogFilter => ({
  sig: ($('#lfSig') as HTMLSelectElement).value, ref: inp('#lfRef').value, text: inp('#lfText').value, ids: logDupes ?? undefined,
  band: ($('#lfBand') as HTMLSelectElement).value, mode: ($('#lfMode') as HTMLSelectElement).value,
  role: ($('#lfRole') as HTMLSelectElement).value as LogFilter['role'],
  ...(($('#lfWhen') as HTMLSelectElement).value === 'act' ? { act: activeRefs(settings) } : {}),
  ...dateRange(($('#lfWhen') as HTMLSelectElement).value, new Date(), inp('#lfFrom').value, inp('#lfTo').value),
});
/** Imported QSOs (from ADIF files), by id. */
let histIds = new Set<string>();
const isImportedQso = (q: Qso) => histIds.has(q.id);
/** The QSOs the logbook draws from: both logs by default. */
const logSource = (): Qso[] => {
  const src = ($('#lfSrc') as HTMLSelectElement).value;
  return src === 'mine' ? qsos : src === 'imported' ? history.qsos : allQsos();
};
const filteredLog = () => { const f = logFilter(); return logSource().filter((q) => matchesFilter(q, f)); };
const findQso = (id: string) => qsos.find((q) => q.id === id) ?? history.qsos.find((q) => q.id === id);
const uploadBadges = (q: Qso) => `${isImportedQso(q) ? '<i class="upb imp" title="Imported from an ADIF file">I</i>' : ''}${isUploaded('qrz', q.id) ? '<i class="upb" title="In QRZ Logbook">Q</i>' : ''}${isUploaded('clublog', q.id) ? '<i class="upb" title="In Club Log">C</i>' : ''}${isUploaded('wrl', q.id) ? '<i class="upb" title="In World Radio League">W</i>' : ''}${isEqslConfirmed(q) ? '<i class="upb conf" title="eQSL received">E</i>' : isUploaded('eqsl', q.id) ? '<i class="upb" title="Sent to eQSL">E</i>' : ''}${isLotwConfirmed(q) ? '<i class="upb conf" title="Confirmed in LoTW">L</i>' : isUploaded('lotw', q.id) ? '<i class="upb" title="Sent to LoTW">l</i>' : ''}`;
const sigBadge = (sig: string, ref: string) => `<span class="sb" style="--c:${SIG_COLORS[sig] ?? '#8b9bab'}">${esc(sig)}</span> <span class="mono">${esc(ref)}</span>`;
/** One logbook cell. */
function logCell(col: string, q: Qso): string {
  switch (col) {
    case 'date': return `<td class="mono dim">${q.timeOn.slice(0, 10)}</td>`;
    case 'time': return `<td class="mono dim">${q.timeOn.slice(11, 16)}z</td>`;
    case 'call': return `<td><a class="mono lcall" href="#" data-call="${esc(q.call)}" title="Details for ${esc(q.call)}">${esc(q.call)}</a></td>`;
    case 'freq': return `<td class="mono lfq">${(q.freqHz / 1000).toFixed(1)}</td>`;
    case 'band': return `<td class="mono">${bandOf(q.freqHz)?.name ? `${bandOf(q.freqHz)!.name}m` : ''}</td>`;
    case 'mode': return `<td><span class="mb m-${modeClass(q.mode)}">${esc(q.mode)}</span></td>`;
    case 'sent': return `<td class="mono">${esc(q.rstSent)}</td>`;
    case 'rcvd': return `<td class="mono">${esc(q.rstRcvd)}</td>`;
    case 'power': return `<td class="mono dim">${q.powerW ? `${Math.round(q.powerW)} W` : ''}</td>`;
    case 'grid': return `<td class="mono">${esc(q.grid ?? '')}</td>`;
    case 'state': return `<td>${esc(q.state ?? '')}</td>`;
    case 'country': return `<td class="ell">${esc(q.country ?? '')}</td>`;
    case 'name': return `<td class="ell">${esc(q.name ?? '')}</td>`;
    case 'dist': { const mi = qsoMiles(q, settings.myGrid); return `<td class="mono dim num">${mi === null ? '' : Math.round(toUnit(mi, settings.units)).toLocaleString()}</td>`; }
    case 'ref': {
      // Only what they were activating (your side is in the My activation column).
      const t = theirActsOf(q);
      return `<td class="ell">${t.length ? sigBadge(q.theirSig!, t.map((a) => a.ref).join(',')) : ''}</td>`;
    }
    case 'myref': return `<td class="ell">${(q.myActs ?? []).map((a) => sigBadge(a.sig, a.ref)).join(' ') || (q.myRef ? sigBadge(q.mySig ?? '', q.myRef) : '')}</td>`;
    case 'status': return `<td class="nowrap">${uploadBadges(q)}</td>`;
    case 'notes': return `<td class="ell dim">${esc(q.comment ?? '')}</td>`;
    default: return '<td></td>';
  }
}
function renderLogFilters() {
  const sel = $('#lfSig') as HTMLSelectElement, cur = sel.value;
  const src = logSource();
  const progs = programsIn(src);
  const ms = $('#lfMode') as HTMLSelectElement, mcur = ms.value;
  const modes = [...new Set(src.map((q) => q.mode))].sort();
  const mhtml = '<option value="">All modes</option>' + modes.map((m) => `<option>${esc(m)}</option>`).join('');
  if (ms.dataset.h !== mhtml) { ms.innerHTML = mhtml; ms.dataset.h = mhtml; ms.value = modes.includes(mcur) ? mcur : ''; }
  const html = '<option value="">All programs</option>' + progs.map((x) => `<option>${esc(x)}</option>`).join('');
  if (sel.dataset.h !== html) { sel.innerHTML = html; sel.dataset.h = html; sel.value = progs.includes(cur) ? cur : ''; }
  { const lbl = activationLabel(settings);
    $('#lfWhenAct').textContent = lbl ? `Current activation (${lbl}, today)` : 'Current activation (none set)'; }
  ($('#lfRole') as HTMLElement).hidden = !sel.value && !inp('#lfRef').value.trim();
}
function renderLog() {
  clearTimeout(goalsRefreshT); goalsRefreshT = setTimeout(() => goalsUi?.refresh(), 400);
  $('#logCount').textContent = String(qsos.length);
  const today = new Date().toISOString().slice(0, 10);
  const todays = qsos.filter((q) => q.timeOn.slice(0, 10) === today);
  renderLogHint();
  if (typeof actView !== 'undefined' && $('#shell').classList.contains('actmode')) actView.renderLog();
  histIds = new Set(history.qsos.map((q) => q.id));
  for (const id of [...logSel]) if (!findQso(id)) logSel.delete(id);
  updateLogSelUi();
  if (!logShown()) return;
  renderLogFilters();
  const list = filteredLog();
  const total = qsos.length + history.qsos.length;
  const filtered = list.length !== total;
  ($('#lfClear') as HTMLElement).hidden = !filtered || !!logDupes;
  $('#lfDupes').classList.toggle('on', !!logDupes);
  updateLogFiltBtn();
  $('#logSummary').textContent = filtered
    ? `${list.length.toLocaleString()} of ${total.toLocaleString()} shown`
    : `${todays.length} today · ${qsos.length} on this device${history.qsos.length ? ` · ${history.qsos.length} imported` : ''}`;
  const cols = settings.logView.cols.filter((c) => LOG_COLUMNS.some((x) => x.id === c));
  const head = `<thead><tr><th class="lsel"><input type="checkbox" id="logSelAll" title="Select all shown" /></th>${cols.map((c) => {
    const l = c === 'dist' ? (settings.units === 'km' ? 'Km' : 'Mi') : c === 'sent' ? 'Sent' : c === 'rcvd' ? 'Rcvd' : c === 'freq' ? 'kHz' : c === 'ref' ? 'Their ref' : c === 'status' ? 'Up' : LOG_COLUMNS.find((x) => x.id === c)!.label;
    return `<th class="lc-${c}">${esc(l)}</th>`; }).join('')}<th></th></tr></thead>`;
  const groups = groupByDay(list);
  let shown = 0;
  const body: string[] = [];
  for (const g of groups) {
    if (shown >= logLimit) break;
    const refs = [...new Set(g.qsos.flatMap((q) => (q.myActs ?? []).map((a) => `${a.sig} ${a.ref}`)))];
    body.push(`<tr class="logday${g.date === today ? ' today' : ''}"><td colspan="${cols.length + 2}"><span class="ldate">${esc(dayLabel(g.date))}</span>
      <span class="hint">${g.qsos.length} QSO${g.qsos.length === 1 ? '' : 's'}${refs.length ? ` · ${esc(refs.join(', '))}` : ''}</span>
      <span class="ldayacts"><button class="mini" data-dsel="${g.date}" title="Select this day's QSOs">Select</button><button class="mini" data-dexp="${g.date}" title="Export this day's QSOs (ADIF, or the activation files)">Export</button><button class="mini" data-dcab="${g.date}" title="This day's QSOs as a Cabrillo contest log">Cabrillo</button></span></td></tr>`);
    for (const q of g.qsos) {
      if (shown++ >= logLimit) break;
      const cls = [logSel.has(q.id) ? 'sel' : '', logDupes?.has(q.id) ? 'dupe' : ''].join(' ');
      body.push(`<tr class="logr ${cls}" data-id="${q.id}"><td class="lsel"><input type="checkbox" data-pick="${q.id}" ${logSel.has(q.id) ? 'checked' : ''} aria-label="Select" /><button class="mini ledit" data-edit="${q.id}" title="Edit this QSO">✎</button></td>${cols.map((c) => logCell(c, q)).join('')}
        <td class="lacts"><button class="mini" data-del="${q.id}" title="Delete this QSO">✕</button></td></tr>`);
    }
  }
  const more = list.length > logLimit ? `<div class="logmore"><button class="sm" id="logMoreRows">Show ${Math.min(400, list.length - logLimit)} more (${list.length - logLimit} older)</button></div>` : '';
  $('#logList').innerHTML = list.length ? `<table class="logtbl">${head}<tbody>${body.join('')}</tbody></table>${more}`
    : total ? (logDupes ? '' : '<p class="hint">Nothing matches the filters.</p>')
    : `<div class="emptystate">${icon('book')}<b>No QSOs yet</b>
        <ol><li>Click a spot (or type a call in the log bar at the bottom).</li><li>Fill in the reports and press <b>Log</b>.</li>
        <li>Already have a log? <b>⋯ → Import ADIF</b> brings it in (from POTA, QRZ, LoTW or another logger).</li></ol></div>`;
  const all = document.querySelector<HTMLInputElement>('#logSelAll');
  if (all) { all.checked = list.length > 0 && list.every((q) => logSel.has(q.id)); all.indeterminate = !all.checked && list.some((q) => logSel.has(q.id)); }
  drawLogOnMap();
}
function updateLogSelUi() {
  const n = logSel.size;
  $('#logSelN').textContent = n ? `${n} selected` : '';
  $('#logMoreSelN').textContent = n ? `(${n})` : '(none)';
  $('#logMoreSel').hidden = !n;
  document.querySelectorAll<HTMLButtonElement>('#logMore [data-needsel]').forEach((b) => { b.disabled = !n; });
}
/** Re-mark selected rows without rebuilding the table. */
function refreshLogSel() {
  document.querySelectorAll<HTMLElement>('#logList tr.logr').forEach((tr) => {
    const on = logSel.has(tr.dataset.id!);
    tr.classList.toggle('sel', on);
    const cb = tr.querySelector<HTMLInputElement>('[data-pick]'); if (cb) cb.checked = on;
  });
  updateLogSelUi();
  styleLogMap();
}
function selectLog(id: string, how: 'only' | 'toggle' | 'range') {
  if (how === 'range' && logAnchor) {
    const ids = [...document.querySelectorAll<HTMLElement>('#logList tr.logr')].map((tr) => tr.dataset.id!);
    const a = ids.indexOf(logAnchor), b = ids.indexOf(id);
    if (a >= 0 && b >= 0) { for (const x of ids.slice(Math.min(a, b), Math.max(a, b) + 1)) logSel.add(x); refreshLogSel(); return; }
  }
  if (how === 'toggle') { if (logSel.has(id)) logSel.delete(id); else logSel.add(id); }
  else { const was = logSel.size === 1 && logSel.has(id); logSel.clear(); if (!was) logSel.add(id); }
  logAnchor = id;
  refreshLogSel();
  if (logSel.has(id)) focusQsoOnMap(id);
}
/** A call link, ✎ or ✕ in a logbook row (the Logbook, or the Activate page's). True when it was one. */
function logRowAction(e: Event): boolean {
  const t = e.target as HTMLElement;
  const callA = t.closest<HTMLElement>('[data-call]');
  if (callA) { e.preventDefault(); void openCallCard(callA.dataset.call!); return true; }
  const ed = t.closest<HTMLElement>('[data-edit]');
  if (ed) { openEditWindow(ed.dataset.edit!); return true; }
  const del = t.closest<HTMLElement>('[data-del]');
  if (del) {
    if (!confirm('Delete this QSO from DitDahDeck\'s log? (It stays in your logger if it was already sent.)')) return true;
    const id = del.dataset.del!;
    remember('Deleted a QSO', histIds.has(id));
    if (histIds.has(id)) { history.qsos = history.qsos.filter((q) => q.id !== id); void saveHistory(history); wbIndex = null; }
    else { qsos = qsos.filter((q) => q.id !== id); saveLog(qsos); }
    logSel.delete(id); renderLog(); offerUndo(); return true;
  }
  return false;
}
/** The logbook's table (your chosen columns) for a short list, without the selection boxes. */
function miniLogTable(list: Qso[]): string {
  const cols = settings.logView.cols.filter((c) => LOG_COLUMNS.some((x) => x.id === c) && c !== 'status');
  const head = `<thead><tr><th></th>${cols.map((c) => {
    const l = c === 'dist' ? (settings.units === 'km' ? 'Km' : 'Mi') : c === 'sent' ? 'Sent' : c === 'rcvd' ? 'Rcvd' : c === 'freq' ? 'kHz' : c === 'ref' ? 'Their ref' : LOG_COLUMNS.find((x) => x.id === c)!.label;
    return `<th class="lc-${c}">${esc(l)}</th>`; }).join('')}<th></th></tr></thead>`;
  const rows = list.map((q) => `<tr class="logr" data-id="${q.id}"><td class="lsel"><button class="mini ledit" data-edit="${q.id}" title="Edit this QSO">✎</button></td>${cols.map((c) => logCell(c, q)).join('')}
    <td class="lacts"><button class="mini" data-del="${q.id}" title="Delete this QSO">✕</button></td></tr>`).join('');
  return `<table class="logtbl">${head}<tbody>${rows}</tbody></table>`;
}
$('#logList').addEventListener('click', (e) => {
  const t = e.target as HTMLElement;
  if (logRowAction(e)) return;
  const pick = t.closest<HTMLInputElement>('[data-pick]');
  if (pick) { selectLog(pick.dataset.pick!, (e as MouseEvent).shiftKey ? 'range' : 'toggle'); return; }
  if (t.id === 'logSelAll') {
    const list = filteredLog();
    if ((t as HTMLInputElement).checked) list.forEach((q) => logSel.add(q.id)); else list.forEach((q) => logSel.delete(q.id));
    refreshLogSel(); return;
  }
  const ds = t.closest<HTMLElement>('[data-dsel]');
  if (ds) { filteredLog().filter((q) => q.timeOn.startsWith(ds.dataset.dsel!)).forEach((q) => logSel.add(q.id)); refreshLogSel(); return; }
  const dc = t.closest<HTMLElement>('[data-dcab]');
  if (dc) { openCabrilloNow(filteredLog().filter((q) => q.timeOn.startsWith(dc.dataset.dcab!)), { title: dayLabel(dc.dataset.dcab!), contest: '' }); return; }
  const dx = t.closest<HTMLElement>('[data-dexp]');
  if (dx) { void exportDay(dx.dataset.dexp!); return; }
  if (t.id === 'logMoreRows') { logLimit += 400; renderLog(); return; }
  const row = t.closest<HTMLElement>('tr.logr');
  if (row) { const me = e as MouseEvent; selectLog(row.dataset.id!, me.shiftKey ? 'range' : me.metaKey || me.ctrlKey ? 'toggle' : 'only'); }
});
$('#logList').addEventListener('dblclick', (e) => {
  const row = (e.target as HTMLElement).closest<HTMLElement>('tr.logr');
  if (row && !(e.target as HTMLElement).closest('a,button,input')) openEditWindow(row.dataset.id!);
});
/** A day's QSOs: the activation files when it was an activation, otherwise one ADIF file. */
async function exportDay(date: string) {
  const day = filteredLog().filter((q) => q.timeOn.startsWith(date));
  const groups = activationGroups(day.filter((q) => !histIds.has(q.id)));
  if (groups.length) { openActFiles({ preselect: groups, title: `Export ${dayLabel(date)}` }); return; }
  await saveAdif(day, `${(settings.myCall || 'log').replace(/\//g, '-')}-${date}.adi`);
}
async function saveAdif(list: Qso[], name: string) {
  if (!list.length) { flash('Nothing to export'); return; }
  if (isAndroid()) { try { await shareFiles([{ name, text: toAdifFile(list) }]); } catch (e) { flash((e as Error).message, true); } return; }
  const file = new File([toAdifFile(list)], name, { type: 'text/plain' });
  try { if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: name }); return; } } catch { /* fall through */ }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
const selectedQsos = () => allQsos().filter((q) => logSel.has(q.id));
['#lfSig', '#lfRole', '#lfSrc', '#lfBand', '#lfMode', '#lfFrom', '#lfTo'].forEach((id) => $(id).addEventListener('change', () => { logLimit = 400; renderLog(); }));
['#lfRef', '#lfText'].forEach((id) => $(id).addEventListener('input', () => { logLimit = 400; renderLog(); }));
$('#lfWhen').addEventListener('change', () => {
  const custom = ($('#lfWhen') as HTMLSelectElement).value === 'custom';
  ($('#lfFrom') as HTMLElement).hidden = !custom; ($('#lfTo') as HTMLElement).hidden = !custom;
  logLimit = 400; renderLog();
});
// In a narrow logbook pane the filters fold away behind "Filters ▾ (n)", so the list gets the room.
function updateLogFiltBtn() {
  const n = [...document.querySelectorAll<HTMLInputElement | HTMLSelectElement>('.logfilt select, .logfilt input')]
    .filter((e) => !e.hidden && e.value && e.value !== '').length + (logDupes ? 1 : 0);
  const open = $('#logView').classList.contains('filtopen');
  $('#btnLogFilt').textContent = `Filters${n ? ` (${n})` : ''} ${open ? '▴' : '▾'}`;
  $('#btnLogFilt').classList.toggle('fset', n > 0);
}
$('#btnLogFilt').addEventListener('click', () => { $('#logView').classList.toggle('filtopen'); updateLogFiltBtn(); });
new ResizeObserver(([e]) => { $('#logView').classList.toggle('narrowlog', e.contentRect.width > 0 && e.contentRect.width < 620); }).observe($('#logView'));
$('.logfilt').addEventListener('change', () => updateLogFiltBtn());
$('#lfClear').addEventListener('click', () => {
  ['#lfSig', '#lfRole', '#lfSrc', '#lfBand', '#lfMode', '#lfWhen'].forEach((id) => { ($(id) as HTMLSelectElement).value = ''; });
  inp('#lfRef').value = ''; inp('#lfText').value = ''; inp('#lfFrom').value = ''; inp('#lfTo').value = '';
  ($('#lfFrom') as HTMLElement).hidden = true; ($('#lfTo') as HTMLElement).hidden = true;
  renderLog();
});
function toggleDupes(on = !logDupes) {
  if (!on) { logDupes = null; ($('#logDupNote') as HTMLElement).hidden = true; renderLog(); return; }
  const groups = findDuplicates(logSource());
  logDupes = new Set([...groups.values()].flat());
  const n = groups.size;
  $('#logDupNote').innerHTML = `${n ? `<b>${n}</b> set${n === 1 ? '' : 's'} of duplicates (${logDupes.size} QSOs): the same call, UTC day, band and mode for the same place. Select the extra ones and use ⋯ → Delete selected, or edit them.` : 'No duplicates found.'}
    <button class="mini" id="dupSelExtra" title="Select all but the first QSO of each set" ${n ? '' : 'hidden'}>Select extras</button>
    <button class="mini" id="dupClose">Done</button>`;
  ($('#logDupNote') as HTMLElement).hidden = false;
  $('#dupClose').onclick = () => toggleDupes(false);
  $('#dupSelExtra').onclick = () => {
    for (const ids of groups.values()) {
      const sorted = ids.map((id) => findQso(id)!).sort((a, b) => a.timeOn.localeCompare(b.timeOn));
      sorted.slice(1).forEach((q) => logSel.add(q.id));
    }
    refreshLogSel();
  };
  renderLog();
}
$('#lfDupes').addEventListener('click', () => toggleDupes());
$('#btnFindDupes').addEventListener('click', () => { if (!logShown()) setPane('log'); toggleDupes(true); });
$('#btnSelClear').addEventListener('click', () => { logSel.clear(); refreshLogSel(); });
$('#btnSelExport').addEventListener('click', () => void saveAdif(selectedQsos(), `${(settings.myCall || 'log').replace(/\//g, '-')}-selected-${new Date().toISOString().slice(0, 10)}.adi`));
$('#btnSelDelete').addEventListener('click', () => {
  const list = selectedQsos();
  if (!list.length || !confirm(`Delete ${list.length} selected QSO${list.length === 1 ? '' : 's'} from DitDahDeck's log? (They stay in your logger and online logbooks if already sent.)`)) return;
  const hadImported = history.qsos.some((q) => logSel.has(q.id));
  remember(`Deleted ${list.length} QSO${list.length === 1 ? '' : 's'}`, hadImported);
  qsos = qsos.filter((q) => !logSel.has(q.id)); saveLog(qsos);
  if (hadImported) { history.qsos = history.qsos.filter((q) => !logSel.has(q.id)); void saveHistory(history); wbIndex = null; }
  logSel.clear(); renderLog(); offerUndo();
  if (logDupes) toggleDupes(true);
});
$('#btnSelLogger').addEventListener('click', async () => {
  const list = selectedQsos();
  if (!settings.udp.enabled) { flash('Logging over UDP is off (Settings → Logging)', true); return; }
  if (!confirm(`Send ${list.length} selected QSO${list.length === 1 ? '' : 's'} to the logger (${settings.udp.host}:${settings.udp.port})? It may create duplicates there.`)) return;
  for (const q of list) { await udp.logQso(q); await new Promise((r) => setTimeout(r, 100)); }
  flash(`Sent ${list.length} QSOs to the logger`);
});
$('#btnSelUpload').addEventListener('click', () => void uploadSelected(selectedQsos()));
$('#btnLogCols').addEventListener('click', () => {
  $('#colList').innerHTML = LOG_COLUMNS.map((c) => `<label class="colpick"><input type="checkbox" value="${c.id}" ${settings.logView.cols.includes(c.id) ? 'checked' : ''} /> ${esc(c.label)}</label>`).join('');
  ($('#dlgCols') as HTMLDialogElement).showModal();
});
$('#dlgCols').addEventListener('close', () => {
  if (($('#dlgCols') as HTMLDialogElement).returnValue !== 'ok') return;
  const picked = [...document.querySelectorAll<HTMLInputElement>('#colList input:checked')].map((c) => c.value);
  settings.logView.cols = picked.length ? picked : ['time', 'call'];
  save(settings); renderLog();
});
$('#colReset').addEventListener('click', () => {
  const d = defaultLogView().cols;
  document.querySelectorAll<HTMLInputElement>('#colList input').forEach((c) => { c.checked = d.includes(c.value); });
});
$('#btnLogStats').addEventListener('click', () => $('#btnAwards').click());
// Cabrillo contest logs (from a contest in the calendar, or the selected QSOs).
const openCabrilloNow = (list: Qso[], preset: import('./ui/cabrilloui').CabrilloPreset) => {
  if (!list.length) { flash('Nothing to export'); return; }
  // No contest named: if the QSOs fall in a contest on the calendar, start from that one (and only its QSOs).
  if (!preset.contest) {
    const g = guessContest(list);
    if (g) { list = g.list; preset = { ...preset, title: `${g.entry.name} ${g.entry.start.getUTCFullYear()}`, contest: g.entry.def!.cabrillo!, ...g.entry.def!.cab }; }
  }
  void openCabrilloUi(list, preset);
};
const openCabrilloUi = (list: Qso[], preset: import('./ui/cabrilloui').CabrilloPreset) => import('./ui/cabrilloui').then((m) => m.openCabrillo({
  me: () => ({ call: settings.myCall, state: settings.myState, grid: settings.myGrid }), version: __APP_VERSION__, save: downloadText, flash,
}, list, preset));
/** The calendar contest most of these QSOs were made in (at least half of them), with its QSOs. */
function guessContest(list: Qso[]) {
  const times = list.map((q) => q.timeOn).sort();
  const from = new Date(new Date(times[0]).getTime() - 86_400_000), to = new Date(new Date(times[times.length - 1]).getTime() + 86_400_000);
  let best: { entry: CalEntry; list: Qso[] } | null = null;
  for (const e of entriesBetween(from, to).filter((x) => x.def?.cabrillo && x.kind !== 'sprint')) {
    const got = contestQsos(e, list);
    if (got.length && (!best || got.length > best.list.length)) best = { entry: e, list: got };
  }
  return best && best.list.length * 2 >= list.length ? best : null;
}
$('#btnSelCabrillo').addEventListener('click', () => openCabrilloNow(selectedQsos(), { title: 'selected QSOs', contest: '' }));
// The calendar icon lights up while a contest or event is on (the kinds picked in the calendar's filter).
function updateCalLive() {
  let kinds = ['contest', 'event', 'mine'];
  let muted: string[] = [];
  try { const p = JSON.parse(localStorage.getItem('ditdahdeck.cal.v1') ?? '{}'); if (Array.isArray(p.kinds)) kinds = p.kinds; if (Array.isArray(p.muted)) muted = p.muted; } catch { /* defaults */ }
  const key = (e: CalEntry) => (e.event ? `mine:${e.event.id}` : e.def?.id ?? e.key);
  const now = new Date();
  const on = entriesBetween(new Date(now.getTime() - 60_000), new Date(now.getTime() + 60_000), settings.events)
    .filter((e) => kinds.includes(e.kind) && !muted.includes(key(e)) && e.start <= now && e.end > now);
  const b = $('#btnCal');
  b.classList.toggle('live', on.length > 0);
  // A contest or event just started: a notification on the phone (once each).
  if (isAndroid() && on.length) {
    let seen: string[] = [];
    try { seen = JSON.parse(localStorage.getItem('dd.calNotified') ?? '[]'); } catch { /* none */ }
    const fresh = on.filter((e) => !seen.includes(e.key) && now.getTime() - e.start.getTime() < 30 * 60_000);
    for (const e of fresh) void phoneNotify(`On now: ${e.name}`, e.def?.exchange?.[0] ? `Exchange: ${e.def.exchange[0]}` : 'Open the calendar for the details.', 'spots');
    if (fresh.length) { try { localStorage.setItem('dd.calNotified', JSON.stringify([...seen, ...fresh.map((e) => e.key)].slice(-60))); } catch { /* storage off */ } }
  }
  b.title = on.length ? `On now: ${on.map((e) => e.name).join(', ')}. Click for the calendar.` : 'Calendar: contests and operating events coming up, with their rules, exchange and how to take part';
}
updateCalLive();
setInterval(updateCalLive, 60_000);
// Calendar: contests and operating events.
let calWinP: Promise<{ open(): void }> | null = null;
$('#btnCal').addEventListener('click', async () => {
  calWinP ??= import('./ui/calendar').then((m) => m.initCalendar({
    events: () => settings.events,
    qsos: allQsos,
    addEvents: (list) => {
      settings.events = [...settings.events, ...list.map((e) => newEvent(e))];
      save(settings);
      if (dlg.open) renderEvents(settings.events.map((e) => ({ ...e, calls: [...e.calls] })));
      renderSpots();
    },
    watchCalls: (calls) => {
      const have = new Set(settings.alerts.calls.map((c) => c.toUpperCase()));
      const add = calls.map((c) => c.toUpperCase()).filter((c) => !have.has(c));
      settings.alerts.calls = [...settings.alerts.calls, ...add];
      save(settings);
      if (dlg.open) inp('#alCalls').value = settings.alerts.calls.join(', ');
      renderSpots();
      return add.length;
    },
    watched: () => settings.alerts.calls,
    openEvents: () => openSettings('spots', 'events'),
    mutedChanged: updateCalLive,
    cabrillo: (list, e) => openCabrilloNow(list, { title: `${e.name} ${e.start.getUTCFullYear()}`, contest: e.def?.cabrillo ?? '', ...e.def?.cab }),
    flash,
  }));
  (await calWinP).open();
  $('#dlgCal')?.addEventListener('close', updateCalLive, { once: true });
});
$('#btnLogbook').addEventListener('click', () => setPane('log'));
// "⋯" menu
$('#btnLogMore').addEventListener('click', (e) => {
  e.stopPropagation();
  const m = $('#logMore');
  m.hidden = !m.hidden;
  if (m.hidden || window.matchMedia('(max-width: 700px)').matches) return;
  // On top of everything (the toolbar too): the menu lives on <body>, placed by the button. It opens downward if
  // there's room, otherwise upward (the logbook below the map), and scrolls if it's still too long.
  if (m.parentElement !== document.body) document.body.append(m);
  const r = $('#btnLogMore').getBoundingClientRect();
  const below = window.innerHeight - r.bottom - 12, above = r.top - 12;
  m.style.maxHeight = '';
  m.classList.add('floating');
  m.style.right = `${Math.max(8, window.innerWidth - r.right)}px`;
  const up = m.scrollHeight > below && above > below;
  m.style.top = up ? 'auto' : `${r.bottom + 4}px`;
  m.style.bottom = up ? `${window.innerHeight - r.top + 4}px` : 'auto';
  m.style.maxHeight = `${Math.max(160, up ? above : below)}px`;
});
document.addEventListener('click', () => { $('#logMore').hidden = true; });
// ADIF import → history
$('#btnImport').addEventListener('click', () => inp('#fImport').click());
inp('#fImport').addEventListener('change', async (e) => {
  const files = [...((e.target as HTMLInputElement).files ?? [])];
  (e.target as HTMLInputElement).value = '';
  let added = 0, read = 0;
  for (const f of files) {
    try {
      const recs = parseAdif(await f.text()).map(adifToQso).filter((q): q is Qso => !!q);
      read += recs.length;
      added += await addToHistory(history, recs, f.name);
    } catch (err) { alert(`Couldn't import ${f.name}: ${(err as Error).message}`); }
  }
  wbIndex = null;
  renderLog(); updateQInfo();
  alert(read ? `Imported ${added} QSO${added === 1 ? '' : 's'} (${read - added} already there).\n\nThey're used for worked-before, hunting and awards. They aren't sent to your logger or included in DitDahDeck's exports.`
    : 'No QSOs found in that file. Is it an ADIF (.adi) export?');
});
$('#btnClearHist').addEventListener('click', async () => {
  if (!history.qsos.length) { flash('No imported history'); return; }
  if (!confirm(`Remove the ${history.qsos.length} imported QSOs? Your DitDahDeck log isn't affected.${settings.sync.on ? '\n\nSync is on, so they\'re removed from your other devices too.' : ''}`)) return;
  await clearHistory(history); wbIndex = null; renderLog(); updateQInfo();
});
void loadHistory().then((h) => { history = h; histReady = true; wbIndex = null; renderLog(); updateQInfo(); });
async function downloadText(name: string, text: string) {
  if (isAndroid()) { try { await shareFiles([{ name, text }]); } catch (e) { flash((e as Error).message, true); } return; }
  const file = new File([text], name, { type: 'text/plain' });
  try { if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: name }); return; } } catch { /* fall through */ }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
$('#btnExport').addEventListener('click', () => {
  const name = `ditdahdeck-${activationLabel(settings).replace(/[^A-Z0-9-]+/gi, '_') || 'log'}-${new Date().toISOString().slice(0, 10)}.adi`;
  void saveAdif(filteredLog(), name);
});
$('#btnExportCab').addEventListener('click', () => openCabrilloNow(filteredLog(), { title: 'the logbook as shown', contest: '' }));
$('#btnResend').addEventListener('click', async () => {
  const today = new Date().toISOString().slice(0, 10);
  const todays = qsos.filter((q) => q.timeOn.slice(0, 10) === today);
  if (!confirm(`Send today's ${todays.length} QSOs to the logger again? It may create duplicates there.`)) return;
  for (const q of todays) { await udp.logQso(q); await new Promise((r) => setTimeout(r, 100)); }
  flash(`Re-sent ${todays.length} QSOs`);
});
$('#btnClearLog').addEventListener('click', () => {
  if (!confirm(settings.sync.on ? 'Delete all QSOs in your DitDahDeck log? Sync is on, so they\'re deleted on your other devices too. Export first if you need them.' : 'Delete all QSOs stored in DitDahDeck on this device? Export first if you need them.')) return;
  remember('Cleared the log', false);
  qsos = []; saveLog(qsos); renderLog(); offerUndo();
});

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
    const um = settings.ft8Mode ? digiMode() : adifMode(s.mode).mode;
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
    const sp = spotById(el.dataset.spot);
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
      : await pickSerial({ baudRate: settings.baudRate, stopBits: settings.stopBits, ...catLines(), usbVendorIds: settings.rig === 'ft710' || isIcom(settings.rig) ? [SILABS] : undefined,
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
  void attach(settings.rig === 'manual' ? makeManual() : makeRadio(settings.rig === 'g90' ? new SimG90Transport() : settings.rig === 'qmx' ? new SimQmxTransport() : settings.rig === 'trusdx' ? new SimTrUsdxTransport() : new SimFt710Transport()));
});
function makeRadio(t: Transport): Radio & { stopCw?: () => void } {
  catTransport = t;
  const ic = icomModel(settings.rig);
  if (ic) return new Icom(t, ic, { address: settings.civAddr });
  return settings.rig === 'g90' ? new G90(t) : settings.rig === 'qmx' ? new Qmx(t) : settings.rig === 'trusdx' ? new TrUsdx(t) : new Ft710(t, { cwMemorySlot: settings.cwSlot });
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
  : settings.rig === 'qmx' ? 'Pick the QMX\'s USB serial port (it appears with a USB sound card; pick the serial one).'
  : settings.rig === 'trusdx' ? 'Pick the (tr)uSDX\'s USB serial port (usually CH340 / USB-SERIAL).'
  : 'The FT-710 shows two ports. Pick the Enhanced COM port (CAT-1), usually the first.';
if (platform === 'electron') {
  window.ditdahdeckNative!.onSerialPortList(async (ports) => {
    const label = (p: (typeof ports)[number]) => `${p.displayName || p.portName}${p.displayName && p.portName ? ` (${p.portName})` : ''}`;
    if (portListOnly) { const f = portListOnly; portListOnly = null; f(ports.map((p) => ({ key: p.portName, label: label(p) }))); window.ditdahdeckNative!.chooseSerialPort(''); return; }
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
  const noCatCw = rig === 'g90' || rig === 'trusdx';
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
  onTarget: (t) => { qsoTarget = t; drawQsoTarget(); },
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
      const rows = readActRows().filter((r) => r.ref);
      renderActRows([...rows, { sig: program, ref: '' }]);
      setTimeout(() => {
        $('#actRows').scrollIntoView({ block: 'center' });
        const inputs = document.querySelectorAll<HTMLInputElement>('#actRows .actref');
        inputs[inputs.length - 1]?.focus();
      }, 50);
      dlg.addEventListener('close', () => resolve('set'), { once: true });
    }, { once: true });
    dlgCqAct.showModal();
  });
}

// ======================================================================
// Settings dialog
// ======================================================================
const dlg = $('#dlgSettings') as HTMLDialogElement;
$('#btnSettings').addEventListener('click', () => openSettings());
/** Open Settings, on its last page or at a given page and section (the ⚙ buttons around the app). */
function openSettings(page?: string, section?: string) {
  if (dlg.open) { if (page) settingsNav?.goTo(page, section); return; }
  fillSettingsForm();
  dlg.showModal();
  settingsNav?.refresh();
  if (page) settingsNav?.goTo(page, section); else settingsNav?.showPage(settings.settingsTab);
}
/** Put the current settings into the form's fields. */
function fillSettingsForm() {
  { const ph = settings.phone;
    inp('#phKeep').checked = ph.keepRunning; inp('#phUnkey').checked = ph.unkeyOnBackground; ($('#phSaver') as HTMLSelectElement).value = ph.batterySaver;
    inp('#phTabs').checked = ph.tabs; inp('#phHaptic').checked = ph.haptics; inp('#phNear').checked = ph.nearbyOnActivate; inp('#phBt').checked = ph.useBluetooth;
    $('#phBtName').textContent = ph.btAddress ? `Adapter: ${ph.btName || ph.btAddress}` : isAndroid() ? 'No adapter chosen yet.' : 'Bluetooth needs the Android app.';
    ($('#phBtPick') as HTMLButtonElement).disabled = !isAndroid();
    inp('#phUsb').checked = ph.autoConnectUsb; ($('#phVol') as HTMLSelectElement).value = ph.volumeKeys; inp('#phHead').checked = ph.headsetPtt;
    inp('#phYou').checked = ph.materialYou; inp('#phUpd').checked = ph.updateCheck;
    inp('#mbOn').checked = settings.desktop.menuBar; $('#macSec').hidden = platform !== 'electron';
    ($('#phBattBtn') as HTMLButtonElement).disabled = !isAndroid();
    $('#phBattState').textContent = isAndroid() ? '' : 'Background running needs the Android app.';
    if (isAndroid()) void batteryExempt().then((ok) => { $('#phBattState').textContent = ok ? 'Android lets DitDahDeck run in the background.' : 'Android may stop DitDahDeck in the background to save battery.'; ($('#phBattBtn') as HTMLButtonElement).hidden = ok; }); }
  inp('#sCall').value = settings.myCall; inp('#sState').value = settings.myState; inp('#sGrid').value = settings.myGrid;
  inp('#sHotaKey').value = settings.spotting.hotaKey; inp('#sSpotholeKey').value = settings.spotting.spotholeKey;
  inp('#sClusterOn').checked = settings.spotting.clusterOn; inp('#sClusterHost').value = settings.spotting.clusterHost; inp('#sClusterPort').value = String(settings.spotting.clusterPort);
  inp('#sShOn').checked = !!settings.spotting.spottedHamOn; inp('#sShKey').value = settings.spotting.spottedHamKey ?? ''; inp('#sShFeed').checked = settings.spotting.spottedHamFeed !== false;
  inp('#sGmaPw').value = settings.spotting.gmaPassword; inp('#sTilesPin').value = settings.spotting.tilesPin; inp('#sParcKey').value = settings.spotting.parcKey ?? '';
  inp('#usOn').checked = !!settings.stats?.on; ($('#usReport') as HTMLElement).hidden = true;
  inp('#sSpotComment').value = settings.spotting.comment;
  inp('#sTiles').value = (settings as Settings & { tileUrl?: string }).tileUrl ?? '';
  ($('#sMapStyle') as HTMLSelectElement).value = (settings as Settings & { mapStyle?: MapStyle }).mapStyle ?? 'dark';
  ($('#dBase') as HTMLSelectElement).value = String(settings.display.base);
  ($('#dTable') as HTMLSelectElement).value = String(settings.display.table);
  ($('#dMenu') as HTMLSelectElement).value = String(settings.display.menu ?? 0);
  inp('#dLogBar').checked = settings.display.logBar !== false;
  ($('#dLog') as HTMLSelectElement).value = String(settings.display.log);
  ($('#dFreq') as HTMLSelectElement).value = String(settings.display.freq);
  ($('#dFont') as HTMLSelectElement).value = settings.display.font;
  ($('#dUnits') as HTMLSelectElement).value = settings.units;
  inp('#dTogether').checked = settings.logView.together;
  ($('#dLogPlace') as HTMLSelectElement).value = settings.logView.place ?? 'right';
  ($('#dPoUnit') as HTMLSelectElement).value = settings.display.poUnit ?? 'w';
  inp('#dPoFull').value = settings.display.poFullW ? String(settings.display.poFullW) : '';
  inp('#dLowV').value = settings.display.lowVolts ? String(settings.display.lowVolts) : '';
  ($('#dCvd') as HTMLSelectElement).value = settings.display.cvd ?? 'off';
  inp('#dAutoNight').checked = !!settings.display.autoNight;
  ($('#dNightTheme') as HTMLSelectElement).value = settings.display.nightTheme || 'dusk';
  inp('#dNightDim').value = String(settings.display.nightDim ?? 0);
  syncNightForm();
  ($('#dTheme') as HTMLSelectElement).value = settings.theme.id;
  inp('#dAccent').value = settings.theme.accent || (getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#f5a524');
  accentTouched = !!settings.theme.accent;
  $('#gridHint').hidden = true;
  updateGridHint();
  ($('#lkPrimary') as HTMLSelectElement).value = settings.lookup.primary;
  ($('#lkFallback') as HTMLSelectElement).value = settings.lookup.fallback;
  inp('#lkQrzUser').value = settings.lookup.qrzUser; inp('#lkQrzPass').value = settings.lookup.qrzPass;
  inp('#lkHqUser').value = settings.lookup.hamqthUser; inp('#lkHqPass').value = settings.lookup.hamqthPass; inp('#lkHqKey').value = settings.lookup.hamqthKey;
  $('#lkTestOut').textContent = '';
  updateLkNote();
  inp('#sUdpOn').checked = settings.udp.enabled; inp('#sUdpHost').value = settings.udp.host;
  inp('#sUdpPort').value = String(settings.udp.port); inp('#sUdpId').value = settings.udp.clientId;
  inp('#sUdpStatus').checked = settings.udp.sendStatus;
  inp('#sUdpDecodes').checked = !!settings.udp.sendDecodes;
  const u = settings.uploads;
  inp('#upQrzKey').value = u.qrzKey; inp('#upQrzAuto').checked = u.qrzAuto;
  inp('#upClEmail').value = u.clublogEmail; inp('#upClPass').value = u.clublogPassword; inp('#upClCall').value = u.clublogCall;
  inp('#upClApi').value = u.clublogApi; inp('#upClAuto').checked = u.clublogAuto;
  inp('#upWrlKey').value = u.wrlKey; inp('#upWrlAuto').checked = u.wrlAuto; inp('#upTilesKey').value = u.tilesKey ?? '';
  ($('#upWrlBook') as HTMLSelectElement).innerHTML = `<option value="">Default logbook</option>${u.wrlLogbook ? `<option value="${esc(u.wrlLogbook)}">${esc(u.wrlLogbookName || u.wrlLogbook)}</option>` : ''}`;
  ($('#upWrlBook') as HTMLSelectElement).value = u.wrlLogbook;
  inp('#upEqUser').value = u.eqslUser; inp('#upEqPass').value = u.eqslPassword; inp('#upEqNick').value = u.eqslNickname; inp('#upEqAuto').checked = u.eqslAuto;
  inp('#upLotwCall').value = u.lotwCall;
  ($('#btnLotwFind') as HTMLElement).hidden = platform !== 'electron';
  inp('#upHold').checked = !!u.hold;
  inp('#upLotwLoc').value = u.lotwLocation; inp('#upLotwPath').value = u.lotwTqslPath; inp('#upLotwAuto').checked = u.lotwAuto;
  inp('#upLotwUser').value = u.lotwUser; inp('#upLotwPass').value = u.lotwPassword;
  inp('#cpOn').checked = settings.companion.enabled; inp('#cpWsjtx').value = String(settings.companion.wsjtxPort); inp('#cpJs8').value = String(settings.companion.js8Port);
  ($('#upLotwPath').closest('label') as HTMLElement).hidden = platform !== 'electron';
  ($('#upLotwAuto').closest('label') as HTMLElement).hidden = platform !== 'electron';
  ($('#btnLotwUp') as HTMLElement).hidden = platform !== 'electron';
  $('#lotwNote').textContent = lotwStatus();
  renderEvents(settings.events.map((e) => ({ ...e, calls: [...e.calls] })));
  ($('#wfH') as HTMLSelectElement).value = String(settings.waterfall.height);
  void renderOfflineNote(); renderActivatedNote();
  renderPortSelect();
  { const m = settings.mapOpts; inp('#moSpots').checked = m.spots; ($('#moModes') as HTMLSelectElement).value = m.spotModes; inp('#moLabels').checked = m.labels; inp('#moGrey').checked = !!m.greyline; inp('#moAct').checked = m.activity !== false;
    ($('#moGrids') as HTMLSelectElement).value = m.grids; ($('#moQsos') as HTMLSelectElement).value = m.qsos; ($('#moRange') as HTMLSelectElement).value = String(m.range); }
  void strip.fillWfDevices();
  ($('#sRig') as HTMLSelectElement).value = settings.rig;
  { const n = settings.netRig ?? { host: 'localhost', port: NET_PORTS[settings.rig] ?? 4532, maxW: 100 };
    inp('#nrHost').value = n.host; inp('#nrPort').value = String(n.port); inp('#nrMaxW').value = String(n.maxW);
    inp('#civAddr').value = settings.civAddr ? settings.civAddr.toString(16).toUpperCase() : ''; }
  { const m = settings.manualRig ?? defaultManualRig();
    inp('#mrName').value = m.name; inp('#mrMaxW').value = String(m.maxW);
    document.querySelectorAll<HTMLInputElement>('[data-mrband]').forEach((c) => { c.checked = m.bands.includes(c.dataset.mrband!); });
    document.querySelectorAll<HTMLInputElement>('[data-mrmode]').forEach((c) => { c.checked = m.modes.includes(c.dataset.mrmode as Mode); }); }
  inp('#sProfName').value = settings.activeProfile;
  updateRigNote();
  void fillAudio();
  inp('#alCalls').value = settings.alerts.calls.join(', '); inp('#alRefs').value = settings.alerts.refs.join(', ');
  inp('#alProgs').value = settings.alerts.programs.join(', ');
  inp('#alNewPark').checked = settings.alerts.newPark; inp('#alNewDxcc').checked = settings.alerts.newDxcc;
  inp('#alSound').checked = settings.alerts.sound; inp('#alNotify').checked = settings.alerts.notify; inp('#alVoice').checked = !!settings.alerts.voice; inp('#alVoicePh').checked = !!settings.alerts.voicePhonetic;
  for (const k of ['watch', 'newOne', 'event'] as const) ($(`#alSnd_${k}`) as HTMLSelectElement).value = settings.alerts.sounds[k];
  inp('#alVol').value = String(settings.alerts.volume);
  $('#huntedNote').textContent = `${huntedParks().size} parks known as hunted${importedParks.length ? ` (${importedParks.length} imported)` : ''}`;
  inp('#pskUp').checked = settings.psk.upload; inp('#pskAnt').value = settings.psk.antenna;
  $('#pskNote').textContent = canSendUdp() ? `Uploads every 5 minutes while FT8/FT4 is decoding.${psk.sent ? ` ${psk.sent} reports sent this session.` : ''}${psk.lastError ? ` Last error: ${psk.lastError}` : ''}` : 'Needs the desktop or Android app (a browser can\'t send UDP).';
  ($('#sVkSrc') as HTMLSelectElement).value = settings.vk.source;
  inp('#sVkLabels').value = settings.vk.labels.join(', ');
  inp('#sVkLevel').value = String(settings.vk.level);
  const sets = offlineRefSets();
  $('#offRefsNote').textContent = sets.length ? `Saved: ${sets.map((x) => `${x.count} refs near ${latLonToGrid(x.lat, x.lon).slice(0, 4)} (${x.at.slice(0, 10)})`).join('; ')}` : 'Nothing saved yet.';
  ($('#sF8Depth') as HTMLSelectElement).value = String(settings.ft8.depth);
  inp('#sF8Rep').value = String(settings.ft8.maxRepeats);
  inp('#sF8Skip').value = String(settings.ft8.skipMin ?? 30);
  inp('#sF8Queue').checked = settings.ft8.queueCallers !== false;
  inp('#sF8CmtOn').checked = settings.ft8.logCommentOn !== false;
  inp('#sF8Cmt').value = settings.ft8.logComment ?? 'DitDahDeck FT8';
  { const t = tuningS(); inp('#tnCwOff').value = String(t.cwOffset); inp('#tnSsbW').value = String(t.ssbWidth); inp('#tnDigiW').value = String(t.digiWidth); }
  { const k = keyerS();
    ($('#ckType') as HTMLSelectElement).value = k.type; ($('#ckMode') as HTMLSelectElement).value = k.mode; inp('#ckSwap').checked = k.swap;
    ($('#ckInput') as HTMLSelectElement).value = k.input;
    const ms = $('#ckMidi') as HTMLSelectElement;
    if (k.midiId && ![...ms.options].some((o) => o.value === k.midiId)) ms.add(new Option('The device picked before', k.midiId));
    ms.value = k.midiId;
    inp('#ckWpm').value = String(k.wpm); inp('#ckSide').checked = k.sidetone; inp('#ckTone').value = String(k.tone); inp('#ckVol').value = String(k.volume);
    syncKeyerForm(); }
  ($('#spMaxAge') as HTMLSelectElement).value = String(settings.spots.maxAgeMin);
  { const r = $('#spRefresh') as HTMLSelectElement; const v = String(settings.spots.refreshSec ?? 60); if (![...r.options].some((o) => o.value === v)) r.add(new Option(`${v} s`, v)); r.value = v; }
  inp('#spMaxDist').value = settings.spots.maxDist ? String(settings.spots.maxDist) : '';
  $('#spDistUnit').textContent = settings.units === 'km' ? 'km' : 'mi';
  ($('#sF8QWhen') as HTMLSelectElement).value = settings.ft8.queueWhen === 'free' ? 'free' : 'now';
  renderColorTable(colorsWithDefaults(settings.ft8.colors));
  $('#sF8Note').textContent = `${settings.rig === 'g90'
    ? 'G90: use an audio interface (e.g. Digirig) on the G90\'s audio jacks; DitDahDeck keys the radio over CI-V.'
    : settings.rig === 'trusdx' ? '(tr)uSDX: it has no USB sound card. Connect its audio jacks to the computer or an interface (e.g. Digirig) and pick that for input and output; DitDahDeck sets USB mode and keys over CAT.'
    : settings.rig === 'qmx' ? 'QMX: pick the QMX USB sound card for input and output. DitDahDeck sets USB mode with USB audio as the source and keys over CAT.'
    : isIcom(settings.rig) ? `${rigInfo(settings.rig).label}: pick its USB sound card ("USB Audio CODEC") for input and output and set DATA MOD to USB in the radio's menu. DitDahDeck uses USB-D and keys over CI-V.`
    : isNetRig(settings.rig) ? 'rigctld / FLRig: the audio isn\'t carried over the network. Pick the radio\'s USB sound card (or an interface) plugged into this device; DitDahDeck sets the data mode and keys through rigctld / FLRig.'
    : 'FT-710: set DATA MOD SOURCE to USB. Start with TX level low and raise it until power just stops rising (no ALC).'}${settings.ft8.clockMs ? ` FT8 clock correction: ${(settings.ft8.clockMs / 1000).toFixed(1)} s.` : ''}`;
  ($('#sBaud') as HTMLSelectElement).value = String(settings.baudRate);
  ($('#sARate') as HTMLSelectElement).value = String(settings.audioRate || 0);
  inp('#sPwrWarn').value = settings.powerWarnW ? String(settings.powerWarnW) : '';
  ($('#sStop') as HTMLSelectElement).value = String(settings.stopBits);
  updateRigNote(); // after baud and stop bits: the G90's are fixed
  ($('#sSlot') as HTMLSelectElement).value = String(settings.cwSlot);
  ($('#sCwKey') as HTMLSelectElement).value = settings.cwKey.method;
  renderKeyPortSelect();
  ($('#sPtt') as HTMLSelectElement).value = (settings.ptt ?? defaultPtt()).method;
  ($('#sDtr') as HTMLSelectElement).value = (settings.serialLines ?? defaultSerialLines()).dtr;
  ($('#sRts') as HTMLSelectElement).value = (settings.serialLines ?? defaultSerialLines()).rts;
  ($('#sPttPort') as HTMLSelectElement).value = '';
  renderPttSelect();
  inp('#sAwake').checked = settings.keepAwake;
  inp('#sReconnect').checked = settings.autoReconnect !== false;
  ($('#sMacros') as HTMLTextAreaElement).value = settings.macros.map((m) => `${m.label} | ${m.text}`).join('\n');
  $('#udpNote').textContent = canSendUdp()
    ? '127.0.0.1 when PoLo runs on this device; a multicast address (224.0.0.1 or 239.255.0.1) for apps elsewhere on your network.'
    : 'Running in a browser, which cannot send UDP. Use the DitDahDeck app on a computer or Android for logger integration.';
}
// Save as you go: each change is applied and saved a moment later ("✓ Saved" in the header).
let settingsApplyT: ReturnType<typeof setTimeout> | undefined;
let settingsApplying = false;
dlg.querySelector('form')!.addEventListener('change', (e) => {
  const t = e.target as HTMLElement;
  if (settingsApplying || t.closest('.ssearch') || !t.closest('.ssec')) return;
  clearTimeout(settingsApplyT);
  settingsApplyT = setTimeout(() => { applySettingsForm(false); settingsNav?.saved(); }, 350);
});
dlg.addEventListener('close', () => { clearTimeout(settingsApplyT); applySettingsForm(true); });
/** "Reset" on a section: its fields go back to the defaults, then are saved. */
/** The CW keyer form: show only what applies (mode for a paddle, the MIDI device for MIDI). */
function syncKeyerForm() {
  const type = ($('#ckType') as HTMLSelectElement).value, midi = ($('#ckInput') as HTMLSelectElement).value === 'midi';
  ($('#ckMode') as HTMLSelectElement).disabled = type !== 'iambic';
  ($('#ckMidiWrap') as HTMLElement).hidden = !midi; ($('#ckMidiFind') as HTMLElement).hidden = !midi;
}
$('#ckType').addEventListener('change', syncKeyerForm);
$('#ckInput').addEventListener('change', syncKeyerForm);
$('#ckMidiFind').addEventListener('click', async () => {
  if (!('requestMIDIAccess' in navigator)) { flash('MIDI isn\'t available here', true); return; }
  try {
    const m = await navigator.requestMIDIAccess();
    const sel = $('#ckMidi') as HTMLSelectElement, keep = sel.value;
    sel.innerHTML = '<option value="">Any MIDI input</option>';
    m.inputs.forEach((i) => sel.add(new Option(i.name || i.id, i.id)));
    sel.value = [...sel.options].some((o) => o.value === keep) ? keep : '';
    flash(m.inputs.size ? `${m.inputs.size} MIDI input${m.inputs.size === 1 ? '' : 's'} found` : 'No MIDI inputs found: plug in the adapter and try again');
  } catch (e) { flash(`MIDI: ${(e as Error).message}`, true); }
});
$('#ckTest').addEventListener('click', () => {
  const tone = Number(inp('#ckTone').value) || 600, vol = Number(inp('#ckVol').value) || 0.5, wpm = Number(inp('#ckWpm').value) || 20;
  void sidetone.playText('TEST', wpm, tone, vol);
});
function resetSettingsSection(sec: HTMLElement) {
  const fields = [...sec.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>('input[id], select[id], textarea[id]')];
  const real = settings;
  // Fill the form from the defaults (keeping who you are) and note this section's values, then put yours back.
  settings = { ...defaults(), myCall: real.myCall, myGrid: real.myGrid, myState: real.myState, rig: real.rig, activations: real.activations, uploads: real.uploads, spotting: { ...defaults().spotting, ...real.spotting, comment: defaults().spotting.comment, clusterOn: defaults().spotting.clusterOn, spottedHamFeed: defaults().spotting.spottedHamFeed } };
  settingsApplying = true;
  try {
    fillSettingsForm();
    const vals = fields.map((f) => [f, f instanceof HTMLInputElement && f.type === 'checkbox' ? f.checked : f.value] as const);
    settings = real;
    fillSettingsForm();
    for (const [f, v] of vals) { if (typeof v === 'boolean') (f as HTMLInputElement).checked = v; else f.value = v; }
  } finally { settings = real; settingsApplying = false; }
  // Parts drawn by their own module (tuning and power) reset through their settings.
  if (sec.querySelector('#raTuneBand')) settings.rigAuto = { tuneOnBand: false, tuneLow: true, modePower: {}, cwrLow: true, moveSegment: true };
  applySettingsForm(false);
  if (sec.querySelector('#raTuneBand')) $('#sRig').dispatchEvent(new Event('change'));
  settingsNav?.refresh();
  settingsNav?.saved();
}
/** Read the form into the settings and apply them. final = the window is closing (asks about the grid). */
function applySettingsForm(final: boolean) {
  queueMicrotask(syncSatsButton);
  settings.phone = { ...settings.phone, keepRunning: inp('#phKeep').checked, unkeyOnBackground: inp('#phUnkey').checked,
    batterySaver: ($('#phSaver') as HTMLSelectElement).value as 'auto' | 'on' | 'off', tabs: inp('#phTabs').checked, haptics: inp('#phHaptic').checked,
    nearbyOnActivate: inp('#phNear').checked, useBluetooth: inp('#phBt').checked, autoConnectUsb: inp('#phUsb').checked,
    volumeKeys: ($('#phVol') as HTMLSelectElement).value as 'off' | 'tune' | 'ptt', headsetPtt: inp('#phHead').checked,
    materialYou: inp('#phYou').checked, updateCheck: inp('#phUpd').checked };
  phone?.applyKeys();
  settings.desktop.menuBar = inp('#mbOn').checked;
  settings.theme = { id: ($('#dTheme') as HTMLSelectElement).value, accent: accentTouched ? inp('#dAccent').value : '' };
  const site = siteGrid();
  const gridNow = inp('#sGrid').value.trim();
  if (final && site && !(gridNow && sameGrid(gridNow, site.grid))
    && confirm(`You're activating ${site.ref}${site.name ? ` (${site.name})` : ''}, which is in grid ${site.grid}.\n\nUpdate your grid from ${gridNow || '(none)'} to ${site.grid}?`)) {
    inp('#sGrid').value = site.grid;
  }
  settings.display = readDisplay(); applyDisplay();
  const lk = readLookup();
  if (JSON.stringify(lk) !== JSON.stringify(settings.lookup)) clearCallbookSession();
  settings.lookup = lk;
  settings.myCall = inp('#sCall').value.trim().toUpperCase();
  settings.myState = inp('#sState').value.trim().toUpperCase();
  settings.myGrid = ((g) => g.slice(0, 4).toUpperCase() + g.slice(4).toLowerCase())(inp('#sGrid').value.trim());
  settings.spotting = {
    hotaKey: inp('#sHotaKey').value.trim(), spotholeKey: inp('#sSpotholeKey').value.trim(),
    gmaPassword: inp('#sGmaPw').value, tilesPin: inp('#sTilesPin').value.trim(), parcKey: inp('#sParcKey').value.trim(), comment: inp('#sSpotComment').value.trim(),
    spottedHamOn: inp('#sShOn').checked && !!inp('#sShKey').value.trim(), spottedHamKey: inp('#sShKey').value.trim(), spottedHamFeed: inp('#sShFeed').checked,
    clusterOn: inp('#sClusterOn').checked, clusterHost: inp('#sClusterHost').value.trim() || 've7cc.net', clusterPort: Number(inp('#sClusterPort').value) || 23,
  };
  (settings as Settings & { mapStyle?: MapStyle }).mapStyle = ($('#sMapStyle') as HTMLSelectElement).value as MapStyle;
  setMapStyle((settings as Settings & { mapStyle?: MapStyle }).mapStyle!);
  const tiles = inp('#sTiles').value.trim();
  if (tiles !== ((settings as Settings & { tileUrl?: string }).tileUrl ?? '')) {
    (settings as Settings & { tileUrl?: string }).tileUrl = tiles;
    if (map) { basemap?.remove(); basemap = addBasemap(map, tiles, 16); }
  }
  settings.udp = {
    enabled: inp('#sUdpOn').checked, host: inp('#sUdpHost').value.trim() || '127.0.0.1',
    port: Number(inp('#sUdpPort').value) || 2237, clientId: inp('#sUdpId').value.trim() || 'DitDahDeck',
    sendStatus: inp('#sUdpStatus').checked, sendDecodes: inp('#sUdpDecodes').checked,
  };
  settings.uploads = { qrzKey: inp('#upQrzKey').value.trim(), qrzAuto: inp('#upQrzAuto').checked,
    clublogEmail: inp('#upClEmail').value.trim(), clublogPassword: inp('#upClPass').value, clublogCall: inp('#upClCall').value.trim().toUpperCase(),
    clublogApi: inp('#upClApi').value.trim(), clublogAuto: inp('#upClAuto').checked,
    wrlKey: inp('#upWrlKey').value.trim(), wrlAuto: inp('#upWrlAuto').checked, wrlLogbook: ($('#upWrlBook') as HTMLSelectElement).value,
    wrlLogbookName: ($('#upWrlBook') as HTMLSelectElement).selectedOptions[0]?.textContent ?? '',
    eqslUser: inp('#upEqUser').value.trim().toUpperCase(), eqslPassword: inp('#upEqPass').value, eqslNickname: inp('#upEqNick').value.trim(), eqslAuto: inp('#upEqAuto').checked,
    lotwCall: inp('#upLotwCall').value.trim().toUpperCase(), lotwKeyPassword: '',
    lotwLocation: inp('#upLotwLoc').value.trim(), lotwTqslPath: inp('#upLotwPath').value.trim(), lotwAuto: inp('#upLotwAuto').checked, hold: inp('#upHold').checked,
    lotwUser: inp('#upLotwUser').value.trim().toUpperCase(), lotwPassword: inp('#upLotwPass').value,
    tilesKey: inp('#upTilesKey').value.trim(), tilesSent: settings.uploads.tilesSent, parcSent: settings.uploads.parcSent };
  settings.events = readEvents();
  settings.mapOpts = { spots: inp('#moSpots').checked, spotModes: ($('#moModes') as HTMLSelectElement).value as Settings['mapOpts']['spotModes'], labels: inp('#moLabels').checked, greyline: inp('#moGrey').checked,
    grids: ($('#moGrids') as HTMLSelectElement).value as Settings['mapOpts']['grids'], qsos: ($('#moQsos') as HTMLSelectElement).value as Settings['mapOpts']['qsos'], range: Number(($('#moRange') as HTMLSelectElement).value) || 0, activity: inp('#moAct').checked };
  mapLayersDirty = true;
  if ($('#activity').hidden !== !settings.mapOpts.activity) { $('#activity').hidden = !settings.mapOpts.activity; setTimeout(() => map?.invalidateSize(), 50); if (settings.mapOpts.activity) renderSpots(); }
  { const c = { ...settings.companion, enabled: inp('#cpOn').checked, wsjtxPort: Number(inp('#cpWsjtx').value) || 2238, js8Port: Number(inp('#cpJs8').value) || 2242 };
    const changed = JSON.stringify(c) !== JSON.stringify(settings.companion);
    settings.companion = c;
    if (changed || final) void startCompanions(); }
  const oldIn = radioAudioDevice(settings);
  settings.waterfall = { ...settings.waterfall, source: ($('#wfIn') as HTMLSelectElement).value, height: Number(($('#wfH') as HTMLSelectElement).value) || 140 };
  strip.applyWaterfallSettings();
  settings.rig = ($('#sRig') as HTMLSelectElement).value as RigModel;
  if (isNetRig(settings.rig)) settings.netRig = { host: inp('#nrHost').value.trim() || 'localhost', port: Number(inp('#nrPort').value) || NET_PORTS[settings.rig], maxW: Math.max(1, Number(inp('#nrMaxW').value) || 100) };
  { const a = parseInt(inp('#civAddr').value.replace(/^0x|h$/gi, ''), 16); settings.civAddr = a > 0 && a < 0xe0 ? a : undefined; }
  { const old = settings.manualRig ?? defaultManualRig();
    const bands = [...document.querySelectorAll<HTMLInputElement>('[data-mrband]:checked')].map((c) => c.dataset.mrband!);
    const modes = [...document.querySelectorAll<HTMLInputElement>('[data-mrmode]:checked')].map((c) => c.dataset.mrmode as Mode);
    settings.manualRig = { ...old, name: inp('#mrName').value.trim() || 'My radio', maxW: Math.max(0.1, Number(inp('#mrMaxW').value) || 5), bands, modes: modes.length ? modes : ['FM'] }; }
  settings.catPort = readPortSelect();
  { const k = readCwKey(); if (JSON.stringify(k) !== JSON.stringify(settings.cwKey)) { settings.cwKey = k; void closeKeyer(); } }
  {
    // PTT and the CAT port's lines: used from the next Connect (the radio is told so if it's connected now).
    const p = readPtt()!, l = readLines()!;
    const changed = JSON.stringify(p) !== JSON.stringify(settings.ptt ?? defaultPtt()) || JSON.stringify(l) !== JSON.stringify(settings.serialLines ?? defaultSerialLines());
    settings.ptt = p; settings.serialLines = l;
    if (changed && final && st.connected) flash('PTT and serial line settings take effect the next time you connect');
  }
  settings.ft8 = {
    ...settings.ft8,
    input: ($('#sF8In') as HTMLSelectElement).value, output: ($('#sF8Out') as HTMLSelectElement).value,
    depth: Number(($('#sF8Depth') as HTMLSelectElement).value) as 1 | 2 | 3,
    maxRepeats: Math.max(2, Math.min(30, Number(inp('#sF8Rep').value) || 6)),
    skipMin: Math.max(1, Math.min(720, Number(inp('#sF8Skip').value) || 30)),
    colors: readColorTable(),
    queueCallers: inp('#sF8Queue').checked,
    queueWhen: ($('#sF8QWhen') as HTMLSelectElement).value === 'free' ? 'free' : 'now',
    logCommentOn: inp('#sF8CmtOn').checked,
    logComment: inp('#sF8Cmt').value.trim(),
  };
  { const n = (id: string, lo: number, hi: number, d: number) => { const v = Number(inp(id).value); return Number.isFinite(v) && inp(id).value !== '' ? Math.max(lo, Math.min(hi, Math.round(v))) : d; };
    const old = tuningS(), dt = defaultTuning();
    const t = { cwOffset: n('#tnCwOff', 300, 1050, dt.cwOffset), ssbWidth: n('#tnSsbW', 0, 4000, dt.ssbWidth), digiWidth: n('#tnDigiW', 0, 4000, dt.digiWidth) };
    settings.tuning = t;
    if (t.cwOffset !== old.cwOffset && st.connected) void radio?.setCwPitch?.(t.cwOffset).catch((e: Error) => log('err', e.message));
    const ok = keyerS(), dk = defaultCwKeyer();
    const k: CwKeyerSettings = {
      type: ($('#ckType') as HTMLSelectElement).value as CwKeyerSettings['type'], mode: ($('#ckMode') as HTMLSelectElement).value as CwKeyerSettings['mode'],
      swap: inp('#ckSwap').checked, input: ($('#ckInput') as HTMLSelectElement).value === 'midi' ? 'midi' : 'keys', midiId: ($('#ckMidi') as HTMLSelectElement).value,
      wpm: n('#ckWpm', 5, 50, dk.wpm), sidetone: inp('#ckSide').checked, tone: n('#ckTone', 300, 1200, dk.tone), volume: Math.max(0, Math.min(1, Number(inp('#ckVol').value) || 0)),
    };
    settings.cwKeyer = k;
    if (k.wpm !== ok.wpm && st.connected) void radio?.setKeySpeed?.(k.wpm).catch((e: Error) => log('err', e.message));
    syncKeyerForm(); }
  { const age = Number(($('#spMaxAge') as HTMLSelectElement).value) || 10, ref = Number(($('#spRefresh') as HTMLSelectElement).value) || 60;
    const dist = Math.max(0, Math.round(Number(inp('#spMaxDist').value) || 0));
    if (age !== settings.spots.maxAgeMin || dist !== (settings.spots.maxDist ?? 0)) queueMicrotask(() => { renderSpots(); renderSfMenu(); });
    settings.spots = { ...settings.spots, maxAgeMin: age, refreshSec: ref, maxDist: dist }; }
  ft8.applySettings();
  const list = (sel: string) => inp(sel).value.split(',').map((x) => x.trim()).filter(Boolean);
  settings.alerts = { calls: list('#alCalls').map((x) => x.toUpperCase()), refs: list('#alRefs').map((x) => x.toUpperCase()),
    programs: list('#alProgs').map((x) => PROGRAMS.find((p) => p.toUpperCase() === x.toUpperCase()) ?? x),
    newPark: inp('#alNewPark').checked, newDxcc: inp('#alNewDxcc').checked, sound: inp('#alSound').checked, notify: inp('#alNotify').checked, voice: inp('#alVoice').checked, voicePhonetic: inp('#alVoicePh').checked,
    sounds: { watch: ($('#alSnd_watch') as HTMLSelectElement).value as SoundId, newOne: ($('#alSnd_newOne') as HTMLSelectElement).value as SoundId, event: ($('#alSnd_event') as HTMLSelectElement).value as SoundId },
    volume: Number(inp('#alVol').value) || 0.6 };
  if (settings.alerts.notify && 'Notification' in window && Notification.permission === 'default') void Notification.requestPermission();
  settings.psk = { upload: inp('#pskUp').checked, antenna: inp('#pskAnt').value.trim() };
  settings.vk = { ...settings.vk, source: ($('#sVkSrc') as HTMLSelectElement).value as Settings['vk']['source'],
    labels: inp('#sVkLabels').value.split(',').map((x) => x.trim()).slice(0, 5), level: Number(inp('#sVkLevel').value) || 0.5 };
  renderVk();
  if (oldIn !== radioAudioDevice(settings)) void strip.restartRadioAudio(radioAudioDevice(settings));
  settings.baudRate = Number(($('#sBaud') as HTMLSelectElement).value);
  { const w = Number(inp('#sPwrWarn').value); const nw = Number.isFinite(w) && w > 0 ? Math.round(w) : 0; if (nw !== (settings.powerWarnW ?? 0)) { settings.powerWarnW = nw; powerAckW = 0; } }
  { const pl = ($('#dLogPlace') as HTMLSelectElement).value === 'below' ? 'below' : 'right';
    if (pl !== (settings.logView.place ?? 'right')) { settings.logView.place = pl; $('#btnLogPlace').innerHTML = pl === 'below' ? `${icon('right')} Right` : `${icon('below')} Below`; queueMicrotask(applyPane); } }
  if (inp('#dTogether').checked !== settings.logView.together) {
    settings.logView.together = inp('#dTogether').checked;
    if (!settings.logView.together && settings.logView.dualLog) settings.logView.dualLog = false;
    queueMicrotask(applyPane);
  }
  { const u = ($('#dUnits') as HTMLSelectElement).value === 'km' ? 'km' : 'mi';
    if (u !== settings.units) { settings.units = u; $('#thDist').textContent = u === 'km' ? 'Km' : 'Mi'; mapLayersDirty = true; queueMicrotask(() => { renderSpots(); renderLog(); }); } }
  { const r = Number(($('#sARate') as HTMLSelectElement).value) || 0;
    if (r !== settings.audioRate) { settings.audioRate = r; setAudioRate(r); void strip.restartRadioAudio(); } }
  settings.stopBits = Number(($('#sStop') as HTMLSelectElement).value) as 1 | 2;
  settings.cwSlot = Number(($('#sSlot') as HTMLSelectElement).value) as Settings['cwSlot'];
  settings.keepAwake = inp('#sAwake').checked;
  settings.autoReconnect = inp('#sReconnect').checked;
  settings.macros = ($('#sMacros') as HTMLTextAreaElement).value.split('\n').map((l) => l.split('|'))
    .filter((p) => p.length >= 2 && p[0].trim()).map(([label, ...rest]) => ({ label: label.trim(), text: rest.join('|').trim() }));
  save(settings);
  renderMacros(); renderLog(); renderSpots();
  { const u = JSON.stringify(settings.udp); if (final || u !== lastUdpCfg) { lastUdpCfg = u; udp.start(); } }
}
let lastUdpCfg = '';

async function fillAudio(ask = false) {
  try {
    if (ask) { const t = await navigator.mediaDevices.getUserMedia({ audio: true }); t.getTracks().forEach((x) => x.stop()); }
    const { inputs, outputs } = await listAudioDevices();
    const opts = (list: { id: string; label: string }[], dflt: string, cur: string) =>
      `<option value="">${dflt}</option>${list.filter((d) => d.id && d.id !== 'default').map((d) => `<option value="${esc(d.id)}" ${d.id === cur ? 'selected' : ''}>${esc(d.label)}</option>`).join('')}`;
    ($('#sF8In') as HTMLSelectElement).innerHTML = opts(inputs, 'Default input', settings.ft8.input);
    ($('#sF8Out') as HTMLSelectElement).innerHTML = opts(outputs, 'Default output', settings.ft8.output);
    if (!ask && inputs.some((d) => d.label.startsWith('Input '))) $('#sF8Note').textContent = 'Press Find devices to see device names (asks for microphone access).';
  } catch (e) { $('#sF8Note').textContent = `Audio devices: ${(e as Error).message}`; }
}
$('#sF8Devs').addEventListener('click', () => void fillAudio(true));
$('#btnHunted').addEventListener('click', () => inp('#fHunted').click());
inp('#fHunted').addEventListener('change', async (e) => {
  const f = (e.target as HTMLInputElement).files?.[0];
  (e.target as HTMLInputElement).value = '';
  if (!f) return;
  const refs = parseParkList(await f.text());
  if (!refs.length) { alert('No park references (like US-1061) found in that file.'); return; }
  importedParks = [...new Set([...importedParks, ...refs])];
  try { localStorage.setItem(HUNTED_KEY, JSON.stringify(importedParks)); } catch { /* full */ }
  huntedCache = null;
  $('#huntedNote').textContent = `Imported ${refs.length} parks · ${huntedParks().size} known as hunted`;
  renderSpots();
});
$('#btnSaveRefs').addEventListener('click', async () => {
  const g = inp('#sGrid').value.trim() || settings.myGrid;
  const ll = g ? gridToLatLon(g) : null;
  if (!ll) { alert('Set your grid first (or use GPS to get it).'); return; }
  const b = $('#btnSaveRefs') as HTMLButtonElement;
  b.disabled = true; b.textContent = 'Downloading…';
  try {
    const n = await saveRefsForOffline(ll[0], ll[1], SIGS);
    $('#offRefsNote').textContent = `Saved ${n} references near ${g.slice(0, 4)}.`;
  } catch (e) { $('#offRefsNote').textContent = `Couldn't save: ${(e as Error).message}`; }
  b.disabled = false; b.textContent = 'Save parks & summits near my grid';
});
$('#btnGpsTime').addEventListener('click', () => {
  if (!navigator.geolocation) { $('#gpsTimeNote').textContent = 'No location services on this device.'; return; }
  if (platform === 'electron') { $('#gpsTimeNote').textContent = 'This computer has no GPS receiver. Use Sync on the FT8 screen (internet time) instead.'; return; }
  $('#gpsTimeNote').textContent = 'Waiting for a GPS fix…';
  navigator.geolocation.getCurrentPosition((pos) => {
    const offset = pos.timestamp - Date.now();
    // A "fix time" equal to the system clock means the device didn't report satellite time.
    if (Math.abs(offset) < 30) { $('#gpsTimeNote').textContent = 'This device reports its own clock, not GPS time, so there is nothing to correct. Use Sync on the FT8 screen instead.'; return; }
    if (Math.abs(offset) > 120_000) { $('#gpsTimeNote').textContent = `GPS time differs by ${(offset / 1000).toFixed(0)} s — too far to trust; check the device's date and time.`; return; }
    settings.ft8.clockMs = Math.round(offset);
    save(settings); ft8.applySettings();
    $('#gpsTimeNote').textContent = `FT8 clock set from GPS: ${(offset / 1000).toFixed(2)} s correction.`;
  }, (err) => { $('#gpsTimeNote').textContent = `No GPS fix: ${err.message}`; }, { enableHighAccuracy: true, maximumAge: 0, timeout: 60_000 });
});
// ---- Band activity colours (Settings → Digital) ----
function renderColorTable(c: Record<ColorKey, ColorRule>) {
  $('#sF8Colors').innerHTML = COLOR_CATS.map(({ key, label, hint }) => `
    <label title="${esc(hint)}"><input type="checkbox" data-cc-on="${key}" ${c[key].on ? 'checked' : ''} /> ${esc(label)}</label>
    <span class="prev" data-cc-prev="${key}" style="color:${c[key].fg};background:${c[key].bg || 'transparent'}">CQ K7STY DM43</span>
    <input type="color" data-cc-fg="${key}" value="${c[key].fg}" title="Text colour" />
    <span><input type="color" data-cc-bg="${key}" value="${c[key].bg || '#000000'}" title="Background (tick to use)" /> <input type="checkbox" data-cc-bgon="${key}" ${c[key].bg ? 'checked' : ''} title="Use a background colour" /></span>`).join('');
}
function readColorTable(): Record<ColorKey, ColorRule> {
  const out = {} as Record<ColorKey, ColorRule>;
  for (const { key } of COLOR_CATS) {
    const q = (a: string) => document.querySelector<HTMLInputElement>(`[data-cc-${a}="${key}"]`)!;
    out[key] = { on: q('on').checked, fg: q('fg').value, bg: q('bgon').checked ? q('bg').value : '' };
  }
  return out;
}
$('#sF8Colors').addEventListener('input', () => {
  const c = readColorTable();
  for (const { key } of COLOR_CATS) { const el = document.querySelector<HTMLElement>(`[data-cc-prev="${key}"]`)!; el.style.color = c[key].fg; el.style.background = c[key].bg || 'transparent'; }
});
$('#btnF8ColorReset').addEventListener('click', () => renderColorTable(colorsWithDefaults()));
function updateRigNote() {
  const id = ($('#sRig') as HTMLSelectElement).value as RigModel;
  ($('#sSlotWrap') as HTMLElement).hidden = id !== 'ft710';
  // Baud and stop bits don't matter over the QMX's USB; a radio without CAT has no port at all.
  const manual = id === 'manual', net = isNetRig(id);
  for (const sel of ['#sBaud', '#sStop']) ($(sel).closest('label') as HTMLElement).hidden = id === 'qmx' || manual || net;
  $('#manualBox').hidden = !manual;
  $('#netBox').hidden = !net;
  $('#civBox').hidden = !isIcom(id);
  for (const sel of ['#sPortRow', '#sPortNote', '#sLinesRow', '#sLinesNote']) ($(sel) as HTMLElement).hidden = manual || net;
  // The G90's CI-V speed is fixed (19200 bps, 1 stop bit): filled in and not changeable.
  const fixed = id === 'g90';
  if (fixed) { ($('#sBaud') as HTMLSelectElement).value = '19200'; ($('#sStop') as HTMLSelectElement).value = '1'; }
  ($('#sBaud') as HTMLSelectElement).disabled = fixed; ($('#sStop') as HTMLSelectElement).disabled = fixed;
  renderKeyPortSelect();
  renderPttSelect();
  $('#rigNote').textContent = isIcom(id)
    ? `${rigInfo(id).label}: one USB cable gives CAT (CI-V, address ${(icomModel(id)?.addr ?? 0).toString(16).toUpperCase()}h unless you set another) and a USB sound card. In the radio's menu: CI-V USB Baud Rate Auto (or the baud here), CI-V USB Echo Back OFF, and DATA MOD (or MOD Input → DATA) set to USB. Keyboard CW uses the radio's keyer (CI-V command 17).`
    : id === 'rigctld' ? 'Hamlib rigctld: start rigctld for your radio (for example "rigctld -m 3073 -r /dev/ttyUSB0" on a Raspberry Pi by the radio, or the rigctld that comes with WSJT-X), then enter its host and port (4532). Works with any radio Hamlib supports, including network ones. Audio still comes from a sound card on this device.'
    : id === 'flrig' ? 'FLRig: run FLRig for your radio with XML-RPC on (Config → Setup → Server, port 12345), then enter its host and port. Works with any radio FLRig supports. Audio still comes from a sound card on this device.'
    : id === 'g90'
    ? 'G90: CI-V at 19200 bps, 1 stop bit, address 0x70, cable into the display head\'s COMM port. FT8 uses USB mode; CW text sending is not available over CAT.'
    : id === 'manual' ? 'A radio without CAT: DitDahDeck uses the name, bands, modes and power you give it for the spot filters, band menus and log. Connect just starts using it; set the radio to the frequency and mode DitDahDeck shows (click a spot, use the band menu, or double-click the frequency to type it). Transmitting is up to you (PTT or VOX).'
    : id === 'trusdx' ? '(tr)uSDX: CAT over its USB port at 115200 bps (38400 on firmware before 2.00t); DitDahDeck holds DTR high and RTS low, as it needs. It has no sound card, so for FT8 and the other data modes connect its speaker and mic jacks to the computer or an audio interface. Output power follows the supply voltage; CW text can\'t be sent over CAT.'
    : id === 'qmx' ? 'QMX / QMX+: one USB cable gives CAT and audio. Keyboard CW uses the QMX\'s text buffer (KY); output power is set by its supply voltage. Leave "TS-480 KY mode" off in the QMX System menu. Baud rate doesn\'t matter over USB.'
    : `FT-710: set CAT-1 RATE to match (OPERATION SETTING → GENERAL). For keyboard CW, set CW memory ${($('#sSlot') as HTMLSelectElement).value} to TEXT in the radio's keyer menu (CW SETTING → KEYER); DitDahDeck turns BK-IN on when it sends. FT8 uses DATA-U.`;
}
$('#sSlot').addEventListener('change', () => updateRigNote());
$('#sRig').addEventListener('change', () => {
  const r = rigInfo(($('#sRig') as HTMLSelectElement).value as RigModel);
  // Switching between rigctld and FLRig: their usual ports.
  if (isNetRig(r.id)) { const p = Number(inp('#nrPort').value); if (!p || Object.values(NET_PORTS).includes(p)) inp('#nrPort').value = String(NET_PORTS[r.id]); if (!inp('#nrHost').value.trim()) inp('#nrHost').value = 'localhost'; }
  ($('#sBaud') as HTMLSelectElement).value = String(r.baud);
  ($('#sStop') as HTMLSelectElement).value = String(r.stopBits);
  updateRigNote();
});

// ---- Theme (live preview) ----
let accentTouched = false;
($('#dTheme') as HTMLSelectElement).addEventListener('change', () => {
  accentTouched = false;
  applyTheme(($('#dTheme') as HTMLSelectElement).value);
  inp('#dAccent').value = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim();
});
inp('#dAccent').addEventListener('input', () => { accentTouched = true; document.documentElement.style.setProperty('--accent', inp('#dAccent').value); });
$('#dAccentReset').addEventListener('click', () => { accentTouched = false; applyTheme(($('#dTheme') as HTMLSelectElement).value); inp('#dAccent').value = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim(); });

// ---- Layout editing ----
document.body.insertAdjacentHTML('beforeend', `
<div id="layoutBar" hidden>
  <b>Editing layout</b>
  <span class="hint grow">Drag anything outlined to move it · tap it to hide or show it</span>
  <label>Theme <select id="lyTheme" class="sm"><option value="system">Match the computer (light / dark)</option>${THEMES.map((t) => `<option value="${t.id}">${t.label}</option>`).join('')}</select></label>
  <label>Side pane <select id="lySide" class="sm"><option value="right">Right</option><option value="left">Left</option></select></label>
  <label>Width <input type="range" id="lyWidth" min="22" max="60" step="1" /></label>
  <label>Waterfall <input type="range" id="lyWf" min="40" max="300" step="10" /></label>
  <label><input type="checkbox" id="lySwap" /> FT8: My activity first</label>
  <button type="button" class="sm" id="lyMove" title="Move this bar to the other end of the screen">⇅ Move bar</button>
  <button type="button" class="sm" id="lyReset">Reset</button>
  <button type="button" class="sm primary" id="lyDone">Done</button>
</div>`);
function enterLayoutEdit() {
  const l = settings.layout;
  ($('#lyTheme') as HTMLSelectElement).value = settings.theme.id;
  ($('#lySide') as HTMLSelectElement).value = l.paneSide;
  inp('#lyWidth').value = String(l.paneWidth); inp('#lyWf').value = String(l.wfHeight); inp('#lySwap').checked = l.ft8Swap;
  if (pane() === 'none' && !settings.ft8Mode) setPane('map'); // show the side pane so its place and width can be seen
  $('#shell').classList.add('editing');
  $('#layoutBar').hidden = false;
}
function exitLayoutEdit() {
  $('#shell').classList.remove('editing');
  $('#layoutBar').hidden = true;
  save(settings);
  setTimeout(() => map?.invalidateSize(), 50);
  flash('Layout saved');
}
const lyChanged = () => { applyLayout(settings.layout); save(settings); setTimeout(() => map?.invalidateSize(), 50); };
$('#btnEditLayout').addEventListener('click', () => { dlg.close('ok'); setTimeout(enterLayoutEdit, 50); });
($('#lyTheme') as HTMLSelectElement).addEventListener('change', (e) => { settings.theme = { id: (e.target as HTMLSelectElement).value, accent: '' }; save(settings); applyDisplay(); });
($('#lySide') as HTMLSelectElement).addEventListener('change', (e) => { settings.layout.paneSide = (e.target as HTMLSelectElement).value as 'left' | 'right'; lyChanged(); });
inp('#lyWidth').addEventListener('input', () => { settings.layout.paneWidth = Number(inp('#lyWidth').value); lyChanged(); });
inp('#lyWf').addEventListener('input', () => { settings.layout.wfHeight = Number(inp('#lyWf').value); lyChanged(); });
inp('#lySwap').addEventListener('change', () => { settings.layout.ft8Swap = inp('#lySwap').checked; lyChanged(); });
$('#lyReset').addEventListener('click', () => {
  if (!confirm('Put the layout back to the original?')) return;
  document.querySelectorAll<HTMLElement>('[data-lid]').forEach((el) => { el.style.order = ''; });
  settings.layout = defaultLayout(); lyChanged(); enterLayoutEdit();
});
$('#lyDone').addEventListener('click', exitLayoutEdit);
$('#lyMove').addEventListener('click', () => $('#layoutBar').classList.toggle('top'));
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('#shell').classList.contains('editing')) exitLayoutEdit(); });
tagLayout();
applyLayout(settings.layout);
enableEditing(() => settings.layout, () => save(settings));

// ---- Draggable borders (sizes saved per device) ----
function applySplits() {
  const sh = $('#shell'), sp = settings.splits;
  const set = (k: string, v: string | null) => (v === null ? sh.style.removeProperty(k) : sh.style.setProperty(k, v));
  set('--maplog', sp.maplog ? `${sp.maplog}%` : null);
  set('--maplog-v', sp.maplogv ? `${sp.maplogv}%` : null);
  set('--f8a', sp.f8a ? `${sp.f8a}%` : null);
  set('--cwrx-h', sp.cwrx ? `${sp.cwrx}px` : null);
  set('--wf-hm', sp.wfm ? `${sp.wfm}px` : null);
  set('--pane-h', sp.paneh ? `${sp.paneh}px` : null);
  sh.classList.toggle('paneh', !!sp.paneh);
}
applySplits();
const splitSaved = () => { save(settings); setTimeout(() => map?.invalidateSize(), 30); };
{
  const aside = document.querySelector<HTMLElement>('.map-pane')!;
  // Side pane width (left edge when the pane is on the right).
  addSplitter({ host: aside, edge: 'left', title: 'Drag to change the width of the side pane',
    move: (x) => {
      const box = aside.parentElement!.getBoundingClientRect();
      const left = settings.layout.paneSide === 'left';
      const pct = left ? ((x - box.left) / box.width) * 100 : ((box.right - x) / box.width) * 100;
      settings.layout.paneWidth = Math.round(clamp(pct, 18, 80));
      applyLayout(settings.layout); map?.invalidateSize();
    },
    done: splitSaved, reset: () => { settings.layout.paneWidth = defaultLayout().paneWidth; applyLayout(settings.layout); } });
  // Phone: height of the map / logbook above the spots.
  addSplitter({ host: aside, edge: 'bottom', title: 'Drag to change the height of the map / logbook',
    move: (_x, y) => { settings.splits.paneh = Math.round(clamp(y - aside.getBoundingClientRect().top, 120, window.innerHeight * 0.8)); applySplits(); map?.invalidateSize(); },
    done: splitSaved, reset: () => { delete settings.splits.paneh; applySplits(); } });
  // Map | Logbook when both are shown.
  addSplitter({ host: $('#logView'), edge: 'left', title: 'Drag to share the space between the map and the logbook',
    move: (x) => { const box = aside.getBoundingClientRect(); settings.splits.maplog = Math.round(clamp(((x - box.left) / box.width) * 100, 15, 85)); applySplits(); map?.invalidateSize(); },
    done: splitSaved, reset: () => { delete settings.splits.maplog; applySplits(); } });
  // Map above the Logbook (stacked).
  addSplitter({ host: $('#logView'), edge: 'top', title: 'Drag to share the space between the map and the logbook',
    move: (_x, y) => { const box = aside.getBoundingClientRect(); settings.splits.maplogv = Math.round(clamp(((y - box.top) / box.height) * 100, 15, 85)); applySplits(); map?.invalidateSize(); },
    done: splitSaved, reset: () => { delete settings.splits.maplogv; applySplits(); } });
  $('#btnLogPlace').addEventListener('click', () => {
    settings.logView.place = settings.logView.place === 'below' ? 'right' : 'below';
    $('#btnLogPlace').innerHTML = settings.logView.place === 'below' ? `${icon('right')} Right` : `${icon('below')} Below`;
    ($('#dLogPlace') as HTMLSelectElement).value = settings.logView.place;
    save(settings); applyPane();
  });
  // Digital: Band activity | My activity.
  const cols = document.querySelector<HTMLElement>('.f8cols')!;
  addSplitter({ host: cols, edge: 'var-x', left: 'var(--f8a, 60%)', title: 'Drag to resize the Band activity and My activity columns',
    move: (x) => { const box = cols.getBoundingClientRect(); settings.splits.f8a = Math.round(clamp(((x - box.left) / box.width) * 100, 20, 80)); applySplits(); },
    done: () => save(settings), reset: () => { delete settings.splits.f8a; applySplits(); } });
  // Digital waterfall height.
  const f8wf = document.querySelector<HTMLElement>('.f8wfwrap')!;
  addSplitter({ host: f8wf, edge: 'bottom', title: 'Drag to change the waterfall height',
    move: (_x, y) => {
      const h = Math.round(clamp(y - ($('#f8Wf') as HTMLElement).getBoundingClientRect().top, 40, 400));
      if (window.innerWidth <= 760) settings.splits.wfm = h; else settings.layout.wfHeight = h;
      applyLayout(settings.layout); applySplits();
    },
    done: () => save(settings), reset: () => { delete settings.splits.wfm; settings.layout.wfHeight = defaultLayout().wfHeight; applyLayout(settings.layout); applySplits(); } });
  // Waterfall strip height (top edge).
  let wfDragH0: number | null = null;
  addSplitter({ host: $('#wfStrip'), edge: 'top', title: 'Drag to change the waterfall height',
    // Relative to where the drag started, so the border stays under the pointer. In the Digital screen the strip
    // sits at the top (its handle is on the bottom edge of the waterfall), so dragging down makes it taller there.
    move: (_x, y, start) => {
      if (wfDragH0 === null) wfDragH0 = ($('#wfCanvas') as HTMLElement).getBoundingClientRect().height;
      const dy = $('#wfStrip').classList.contains('indigi') ? y - start.y : start.y - y;
      settings.waterfall.height = Math.round(clamp(wfDragH0 + dy, 40, 500)); strip.applyWaterfallSettings();
    },
    done: () => { wfDragH0 = null; save(settings); }, reset: () => { settings.waterfall.height = 140; strip.applyWaterfallSettings(); } });
  // CW decoder text height (top edge).
  addSplitter({ host: $('#cwRx'), edge: 'top', title: 'Drag to change the height of the decoded text',
    move: (_x, y) => { const t = $('#cwRxText') as HTMLElement; settings.splits.cwrx = Math.round(clamp(t.getBoundingClientRect().bottom - y - 30, 30, 500)); applySplits(); },
    done: () => save(settings), reset: () => { delete settings.splits.cwrx; applySplits(); } });
}
applyTheme(settings.theme.id, settings.theme.accent);

// Display settings → CSS variables
const FONTS: Record<string, string> = {
  system: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
  rounded: 'ui-rounded, "SF Pro Rounded", "Nunito", "Varela Round", system-ui, sans-serif',
  mono: 'ui-monospace, "SF Mono", "Roboto Mono", Menlo, monospace',
};
let nightNow = false;
/** The phone's wallpaper colors (Android 12+), read once at start-up. */
let sysColors: SystemColors = {};
void systemColors().then((c) => { sysColors = c; if (c.accent && settings.phone.materialYou) applyDisplay(); });
/** "Material You": the accent and the panels' tint follow the wallpaper; the dark backgrounds stay dark for contrast. */
function applySystemColors() {
  const c = sysColors, r = document.documentElement.style;
  if (!c.accent) return;
  if (!settings.theme.accent) r.setProperty('--accent', c.accent);
  const a = settings.theme.accent || c.accent;
  r.setProperty('--tint-accent', `color-mix(in srgb, ${a} 16%, var(--panel))`);
  r.setProperty('--accent-line', `color-mix(in srgb, ${a} 45%, var(--panel))`);
  r.setProperty('--accent-text', `color-mix(in srgb, ${a} 55%, white)`);
  if (document.documentElement.style.getPropertyValue('color-scheme') === 'dark' && c.panel && c.bg) {
    r.setProperty('--panel', `color-mix(in srgb, ${c.panel} 35%, var(--panel))`);
    r.setProperty('--panel2', `color-mix(in srgb, ${c.panel} 30%, var(--panel2))`);
    r.setProperty('--bg', `color-mix(in srgb, ${c.bg} 35%, var(--bg))`);
  }
}
/** The sun more than 6 degrees below the horizon at your grid square (local clock as a fallback). */
function darkOutside(): boolean {
  const ll = gridToLatLon(settings.myGrid);
  if (!ll) { const h = new Date().getHours(); return h >= 19 || h < 6; }
  return sunElevation(ll[0], ll[1], new Date()) < -6;
}
setInterval(() => { if (settings.display.autoNight && darkOutside() !== nightNow) applyDisplay(); }, 60_000);
function syncNightForm() {
  const on = inp('#dAutoNight').checked;
  ($('#dNightWrap') as HTMLElement).hidden = !on; ($('#dNightDimWrap') as HTMLElement).hidden = !on;
  $('#dNightDimV').textContent = `${inp('#dNightDim').value || 0}%`;
}
function applyDisplay(d = settings.display) {
  const r = document.documentElement.style;
  // Field mode: everything a quarter bigger and higher contrast (styles.css .fieldmode), for sunlight.
  const k = d.field ? 1.25 : 1;
  r.setProperty('--fs-base', `${Math.round(d.base * k)}px`);
  r.setProperty('--fs-table', `${Math.round(d.table * k)}px`);
  r.setProperty('--fs-log', `${Math.round(d.log * k)}px`);
  r.setProperty('--fs-freq', `${Math.round(d.freq * k)}px`);
  document.documentElement.classList.toggle('menufs', !!d.menu);
  document.getElementById('shell')?.classList.toggle('nologbar', d.logBar === false);
  if (d.menu) r.setProperty('--fs-menu', `${Math.round(d.menu * k)}px`);
  document.documentElement.classList.toggle('fieldmode', !!d.field);
  // After dark: the theme picked for it (Dusk unless changed), with its own colours (not your accent), and the
  // screen darkened as much as asked.
  nightNow = !!d.autoNight && darkOutside();
  const themeId = nightNow ? d.nightTheme || 'dusk' : settings.theme.id === 'system' ? (window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark') : settings.theme.id;
  let dim = document.getElementById('nightDim');
  if (!dim) { dim = document.createElement('div'); dim.id = 'nightDim'; dim.setAttribute('aria-hidden', 'true'); document.body.append(dim); }
  dim.style.opacity = String(nightNow ? Math.max(0, Math.min(70, d.nightDim ?? 0)) / 100 : 0);
  applyTheme(themeId, nightNow ? undefined : settings.theme.accent);
  if (settings.phone.materialYou && !nightNow && !d.field) applySystemColors();
  document.documentElement.classList.toggle('nighttheme', themeId === 'night');
  if (d.field && !nightNow) applyFieldColors(themeId);
  applyCvdColors(d.cvd, themeId);
  // Program colours on the map, band map and badges follow too.
  Object.assign(SIG_COLORS, SIG_COLORS_BASE, d.cvd && d.cvd !== 'off' ? CVD_COLORS[d.cvd].sigs : {});
  mapLayersDirty = true;
  $('#btnField').classList.toggle('on', !!d.field);
  r.setProperty('--font-ui', FONTS[d.font] ?? FONTS.system);
  setTimeout(() => map?.invalidateSize(), 50);
}
const readDisplay = (): Settings['display'] => ({
  logBar: inp('#dLogBar').checked, base: Number(($('#dBase') as HTMLSelectElement).value), table: Number(($('#dTable') as HTMLSelectElement).value), menu: Number(($('#dMenu') as HTMLSelectElement).value) || undefined,
  log: Number(($('#dLog') as HTMLSelectElement).value), freq: Number(($('#dFreq') as HTMLSelectElement).value),
  font: ($('#dFont') as HTMLSelectElement).value as Settings['display']['font'],
  poUnit: ($('#dPoUnit') as HTMLSelectElement).value as 'pct' | 'w', poFullW: Number(inp('#dPoFull').value) || 0,
  field: settings.display.field,
  lowVolts: Number(inp('#dLowV').value) || 0,
  cvd: ($('#dCvd') as HTMLSelectElement).value as 'off' | 'rg' | 'by',
  autoNight: inp('#dAutoNight').checked, nightTheme: ($('#dNightTheme') as HTMLSelectElement).value, nightDim: Number(inp('#dNightDim').value) || 0,
});
$('#btnField').addEventListener('click', () => { settings.display.field = !settings.display.field; save(settings); applyDisplay(); });
/** PO meter text: watts (measured if the radio reports it, else meter × full scale) or percent. */
function poText(frac: number): string {
  if (settings.display.poUnit === 'pct') return `${Math.round(frac * 100)}%`;
  if (st.poWatts != null) return `${st.poWatts < 10 ? st.poWatts.toFixed(1) : Math.round(st.poWatts)} W`;
  const full = settings.display.poFullW || radio?.caps.maxPowerW || 100;
  const w = frac * full;
  return `${w < 10 ? w.toFixed(1) : Math.round(w)} W`;
}
['#dBase', '#dTable', '#dMenu', '#dLogBar', '#dLog', '#dFreq', '#dFont'].forEach((id) => $(id).addEventListener('change', () => applyDisplay(readDisplay())));
['#dAutoNight', '#dNightTheme', '#dNightDim'].forEach((id) => $(id).addEventListener('input', () => { syncNightForm(); applyDisplay(readDisplay()); }));

// Grid: offer the activation site's grid, or this device's GPS position.
function siteGrid(): { grid: string; ref: string; name: string } | null {
  for (const row of document.querySelectorAll<HTMLElement>('.actrow')) {
    const sig = (row.querySelector('.actsig') as HTMLSelectElement).value;
    const ref = (row.querySelector('.actref') as HTMLInputElement).value.trim().toUpperCase();
    const info = ref ? cachedRef(sig, ref) : undefined;
    if (info?.status !== 'found') continue;
    const grid = info.grid && info.grid.length >= 6 ? info.grid.slice(0, 4).toUpperCase() + info.grid.slice(4, 6).toLowerCase()
      : info.lat !== undefined && info.lon !== undefined ? latLonToGrid(info.lat, info.lon) : '';
    if (grid) return { grid, ref, name: info.name ?? '' };
  }
  return null;
}
function updateGridHint() {
  const site = siteGrid();
  const cur = inp('#sGrid').value.trim();
  const el = $('#gridHint');
  if (!site || (cur && sameGrid(cur, site.grid))) { el.hidden = true; return; }
  el.hidden = false;
  el.innerHTML = `${icon('pin')} ${esc(site.ref)}${site.name ? ` (${esc(site.name)})` : ''} is in <b class="mono">${esc(site.grid)}</b>${cur ? `, your grid is <span class="mono">${esc(cur)}</span>` : ''}.
    <button type="button" class="sm" id="btnUseSiteGrid">Use ${esc(site.grid)}</button>`;
  $('#btnUseSiteGrid').addEventListener('click', () => { inp('#sGrid').value = site.grid; updateGridHint(); });
}
inp('#sGrid').addEventListener('input', updateGridHint);
$('#btnGps').addEventListener('click', async () => {
  const btn = $('#btnGps') as HTMLButtonElement;
  btn.disabled = true; btn.innerHTML = `${icon('pin')} …`;
  const loc = await getLocation();
  btn.disabled = false; btn.innerHTML = `${icon('pin')} GPS`;
  if (!loc) return;
  const g = latLonToGrid(loc.lat, loc.lon);
  inp('#sGrid').value = g;
  $('#gridHint').hidden = false;
  $('#gridHint').innerHTML = `${icon('pin')} ${loc.source === 'gps' ? `Location ${loc.lat.toFixed(4)}, ${loc.lon.toFixed(4)} (±${Math.round(loc.accuracy)} m)` : 'Location set by hand'} → <b class="mono">${esc(g)}</b>`;
});

// ---- Location: GPS with a retry, then a manual fallback (src/ui/location.ts) ----
const getLocation = initLocation({
  platform: () => platform, startText: () => inp('#sGrid')?.value ?? '', home: myLatLon,
  tileUrl: customTiles,
});

// Callsign lookup settings
const readLookup = (): Settings['lookup'] => ({
  primary: ($('#lkPrimary') as HTMLSelectElement).value, fallback: ($('#lkFallback') as HTMLSelectElement).value,
  qrzUser: inp('#lkQrzUser').value.trim(), qrzPass: inp('#lkQrzPass').value,
  hamqthUser: inp('#lkHqUser').value.trim(), hamqthPass: inp('#lkHqPass').value, hamqthKey: inp('#lkHqKey').value.trim(),
});
function updateLkNote() {
  const l = readLookup();
  const used = new Set([l.primary, l.fallback]);
  ($('.lk-qrz') as HTMLElement).hidden = !used.has('qrz');
  ($('.lk-hamqth') as HTMLElement).hidden = !used.has('hamqth');
  $('#lkNote').textContent = [l.primary, l.fallback].filter((x, i, a) => x !== 'none' && a.indexOf(x) === i)
    .map((id) => { const p = PROVIDERS.find((x) => x.id === id)!; return `${p.label}: ${p.note}`; }).join(' · ');
}
['#lkPrimary', '#lkFallback'].forEach((id) => $(id).addEventListener('change', updateLkNote));
$('#btnLkTest').addEventListener('click', async () => {
  const l = readLookup();
  const call = inp('#sCall').value.trim().toUpperCase() || 'W1AW';
  $('#lkTestOut').textContent = `Looking up ${call}…`;
  clearCallbookSession();
  const res = await lookupCall(call, l.primary as Provider, 'none', { qrzUser: l.qrzUser, qrzPass: l.qrzPass, hamqthUser: l.hamqthUser, hamqthPass: l.hamqthPass, hamqthKey: l.hamqthKey }, false);
  $('#lkTestOut').textContent = res.ok
    ? `✓ ${res.info.call}: ${[res.info.name, res.info.qth, res.info.country, res.info.grid].filter(Boolean).join(' · ')} (via ${res.info.source})`
    : `✕ ${res.error}`;
});

// "Save map here": the map around where you are now, for when the signal goes (src/ui/offlineui.ts).
$('#btnMapHere').addEventListener('click', async () => {
  const btn = $('#btnMapHere') as HTMLButtonElement;
  btn.disabled = true;
  const loc = await getLocation().finally(() => { btn.disabled = false; });
  if (!loc) return;
  saveOffline(offlineDeps, activationLabel(settings) || `Near ${latLonToGrid(loc.lat, loc.lon)}`, [{ lat: loc.lat, lon: loc.lon }], new Date());
});

// "What can I activate here?" — GPS + nearby references
const dlgNear = $('#dlgNear') as HTMLDialogElement;
let nearFound: NearbyRef[] = [];
let nearGridValue = '';
const fmtNear = (m: number) => (settings.units === 'km'
  ? (m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(1)} km`)
  : (m < 1609 ? `${Math.round(m * 1.0936)} yd` : `${(m / 1609.344).toFixed(1)} mi`));
$('#btnNearMe').addEventListener('click', async () => {
  const btn = $('#btnNearMe') as HTMLButtonElement;
  btn.disabled = true; btn.innerHTML = `${icon('pin')} Getting location…`;
  const loc = await getLocation();
  if (!loc) { btn.disabled = false; btn.innerHTML = `${icon('pin')} What can I activate here?`; return; }
  const { lat, lon, accuracy } = loc;
  btn.innerHTML = `${icon('pin')} Looking up references…`;
  try { nearFound = await nearbyRefs(lat, lon, SIGS); }
  catch (e) { alert(`Couldn't look up nearby references (${(e as Error).message}). This needs an internet connection.`); nearFound = []; }
  btn.disabled = false; btn.innerHTML = `${icon('pin')} What can I activate here?`;
  if (!nearFound.length) { alert('No references found within 10 km.'); return; }
  nearGridValue = latLonToGrid(lat, lon);
  $('#nearWhere').textContent = loc.source === 'gps'
    ? `You're at ${lat.toFixed(5)}, ${lon.toFixed(5)} (±${Math.round(accuracy)} m), grid ${nearGridValue}.`
    : `Using the location you set (${lat.toFixed(4)}, ${lon.toFixed(4)}), grid ${nearGridValue}.`;
  $('#nearGridVal').textContent = nearGridValue;
  ($('#nearGridRow') as HTMLElement).hidden = sameGrid(inp('#sGrid').value.trim() || 'XX00', nearGridValue);
  const already = new Set(readActRows().map((a) => `${a.sig}|${a.ref}`));
  $('#nearList').innerHTML = nearFound.map((r, i) => `
    <label class="nearitem ${r.likely ? 'likely' : ''}">
      <input type="checkbox" data-near="${i}" ${r.likely || already.has(`${r.sig}|${r.ref.toUpperCase()}`) ? 'checked' : ''} />
      <span class="sb" style="--c:${SIG_COLORS[r.sig] ?? '#8b9bab'}">${esc(r.sig)}</span>
      <b class="mono">${esc(r.ref)}</b>
      <span class="nm">${esc(r.name)}</span>
      <span class="hint dist">${r.sig === 'Tiles' ? 'here' : fmtNear(r.distM)}</span>
      <span class="hint note">${r.likely ? '✓ ' : ''}${esc(r.note)}</span>
    </label>`).join('');
  dlgNear.showModal();
});
$('#btnUseNear').addEventListener('click', () => {
  const chosen = [...document.querySelectorAll<HTMLInputElement>('[data-near]')].filter((c) => c.checked).map((c) => nearFound[Number(c.dataset.near)]);
  if (!chosen.length) { dlgNear.close(); return; }
  renderActRows(chosen.map((r) => ({ sig: r.sig, ref: r.ref })));
  if (!($('#nearGridRow') as HTMLElement).hidden && inp('#nearGrid').checked) inp('#sGrid').value = nearGridValue;
  updateGridHint();
  dlgNear.close();
  if (actEditorOnActivate()) {
    if (!($('#nearGridRow') as HTMLElement).hidden && inp('#nearGrid').checked && nearGridValue) settings.myGrid = nearGridValue;
    applyActEdits();
    flash(`Activating ${chosen.map((r) => r.ref).join(', ')}`);
  } else flash(`Activating ${chosen.map((r) => r.ref).join(', ')} — press Save to keep it`);
});

// Activation rows in Settings — each reference is looked up so a typo shows immediately.
const refInfoHtml = (i?: RefInfo, pending = false) => {
  if (pending) return '<span class="hint">checking…</span>';
  if (!i) return '';
  if (i.status === 'found') return `<span class="refok">✓ ${esc(i.name ?? '')}</span>${i.grid && !(i.name ?? '').includes(i.grid) ? ` <span class="hint mono">${esc(i.grid)}</span>` : ''}`;
  return `<span class="${i.status === 'offline' ? 'hint' : 'refbad'}">${i.status === 'offline' ? '' : '⚠ '}${esc(i.message ?? '')}</span>`;
};
function renderActRows(rows: { sig: string; ref: string }[]) {
  if (!rows.length) { $('#actRows').innerHTML = '<p class="hint actnone">Not activating anything (hunting). Use + Add reference when you head out.</p>'; updateGridHint(); return; }
  $('#actRows').innerHTML = rows.map((a, i) => `
    <div class="actrow" data-i="${i}">
      <select class="actsig">${SIGS.filter((x) => !SPOT_ONLY_PROGRAMS.includes(x)).map((x) => `<option ${x === a.sig ? 'selected' : ''}>${x}</option>`).join('')}</select>
      <input class="actref mono ${a.sig === 'Tiles' ? 'grid' : ''}" value="${esc(a.ref)}" placeholder="reference" autocapitalize="characters" autocomplete="off" spellcheck="false" list="refsug${i}" maxlength="20" />
      <datalist id="refsug${i}"></datalist>
      <span class="actinfo">${a.ref ? refInfoHtml(cachedRef(a.sig, a.ref)) : ''}</span>
      <button type="button" class="mini actdel" aria-label="Remove">✕</button>
    </div>`).join('');
  document.querySelectorAll<HTMLElement>('.actrow').forEach((row) => {
    const ref = (row.querySelector('.actref') as HTMLInputElement).value;
    if (ref && cachedRef((row.querySelector('.actsig') as HTMLSelectElement).value, ref)?.status !== 'found') void checkRow(row);
  });
}
const rowTimers = new WeakMap<HTMLElement, ReturnType<typeof setTimeout>>();
async function checkRow(row: HTMLElement) {
  const sig = (row.querySelector('.actsig') as HTMLSelectElement).value;
  const input = row.querySelector('.actref') as HTMLInputElement;
  const ref = input.value.trim().toUpperCase();
  const out = row.querySelector('.actinfo') as HTMLElement;
  if (ref.length < 3) { out.innerHTML = ''; return; }
  out.innerHTML = refInfoHtml(undefined, true);
  const info = await lookupRef(sig, ref);
  if (input.value.trim().toUpperCase() === ref) out.innerHTML = refInfoHtml(info); // ignore stale answers
  updateGridHint();
}
async function suggestRow(row: HTMLElement) {
  const sig = (row.querySelector('.actsig') as HTMLSelectElement).value;
  const input = row.querySelector('.actref') as HTMLInputElement;
  const prefix = input.value.trim();
  const dl = row.querySelector('datalist') as HTMLDataListElement;
  if (prefix.length < 3 || sig === 'Tiles') { dl.innerHTML = ''; return; }
  const list = await searchRefs(sig, prefix);
  dl.innerHTML = list.map((r) => `<option value="${esc(r.id)}">${esc(r.name)}</option>`).join('');
}
$('#actRows').addEventListener('input', (e) => {
  const row = (e.target as HTMLElement).closest<HTMLElement>('.actrow');
  if (!row) return;
  clearTimeout(rowTimers.get(row));
  rowTimers.set(row, setTimeout(() => { void checkRow(row); void suggestRow(row); }, 450));
});
$('#actRows').addEventListener('change', (e) => {
  const row = (e.target as HTMLElement).closest<HTMLElement>('.actrow');
  if (row) void checkRow(row);
});
const readActRows = () => [...document.querySelectorAll<HTMLElement>('.actrow')].map((r) => {
  const sig = (r.querySelector('.actsig') as HTMLSelectElement).value;
  const raw = (r.querySelector('.actref') as HTMLInputElement).value.trim();
  return { sig, ref: sig === 'Tiles' ? normGrid(raw) : raw.toUpperCase() };
}).filter((a) => a.ref);
$('#btnAddAct').addEventListener('click', () => {
  const rows = [...document.querySelectorAll<HTMLElement>('.actrow')].map((r) => ({
    sig: (r.querySelector('.actsig') as HTMLSelectElement).value, ref: (r.querySelector('.actref') as HTMLInputElement).value,
  }));
  rows.push({ sig: rows[rows.length - 1]?.sig ?? 'POTA', ref: '' });
  // The "Not activating" note isn't a row; renderActRows replaces it.
  renderActRows(rows);
  (document.querySelectorAll<HTMLInputElement>('.actref')[rows.length - 1])?.focus();
});
$('#actRows').addEventListener('click', (e) => {
  const del = (e.target as HTMLElement).closest('.actdel');
  if (del) { del.closest('.actrow')!.remove(); if (!document.querySelector('.actrow')) renderActRows([]); }
});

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
      if (!map) return;
      gridLayer?.remove();
      gridLayer = L.layerGroup(  [...a.grids.keys()].map((g) => L.rectangle(gridBounds(g), { color: goodColor(), weight: 0.6, fillOpacity: 0.25 }).bindTooltip(g))).addTo(map);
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
      ensureMap(); if (!map) return;
      gridLayer?.remove();
      gridLayer = L.layerGroup(grids.map((g) => L.rectangle(gridBounds(g), { color: goodColor(), weight: 0.6, fillOpacity: 0.25 }).bindTooltip(g))).addTo(map);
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
    netRig: isNetRig(settings.rig) && settings.netRig ? { ...settings.netRig } : undefined, civAddr: isIcom(settings.rig) ? settings.civAddr : undefined };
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
  if (isIcom(p.rig)) settings.civAddr = p.civAddr;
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
  setGreyline: (on) => { settings.mapOpts = { ...settings.mapOpts, greyline: on }; save(settings); mapLayersDirty = true; renderMapExtras(); },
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
const offlineDeps: OfflineDeps = { customTiles, flash, android: isAndroid(), onSaved: () => drawSavedAreas() };
// Saved offline maps go a week after their activation or trip.
setTimeout(() => void pruneAreas().then(() => drawSavedAreas()), 15_000);
const plannerDeps: Parameters<typeof initPlanner>[0] = {
  saveOffline: (name, places, until) => saveOffline(offlineDeps, name, places, until),
  sigColor: (sig) => SIG_COLORS[sig] ?? '',
  getJson: httpGetJson, myGrid: () => settings.myGrid, km: () => settings.units === 'km', flash,
  myCall: () => settings.myCall, postedAlerts: (call) => postedAlerts(call), openUrl: (url) => { window.open(url, '_blank', 'noopener'); },
  spotholeKey: () => settings.spotting.spotholeKey,
  locate: () => getLocation(),
  openTrip: (id) => void tripPlanner().then((t) => t.open(id)),
  nearby: (lat, lon, programs) => nearbyRefs(lat, lon, programs),
  tileUrl: customTiles,
  radioBands: () => radioBandList() ?? BANDS.map((b) => b.name),
  hasVhf: () => !$('#btnSats').classList.contains('gone'),
  showOnMap: (lat, lon, label) => {
    if (pane() !== 'map') setPane('map');
    setTimeout(() => {
      ensureMap();
      if (!map) return;
      map.setView([lat, lon], 12);
      L.circleMarker([lat, lon], { radius: 7, color: '#fff', weight: 2, fillColor: '#f5a524', fillOpacity: 1 }).bindTooltip(esc(label), { permanent: true, direction: 'top' }).addTo(map);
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
  tileUrl: customTiles,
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
  const next = readActRows();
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
  else setTimeout(() => map?.invalidateSize(), 50);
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
  else if (spots.length) $('#spStatus').textContent = $('#spStatus').textContent!.replace(/· \d+[smh] ago/, `· ${ageText(lastSpotFetch)} ago`);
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
  gridFromLocation: async () => { const loc = await getLocation(); return loc ? latLonToGrid(loc.lat, loc.lon) : null; },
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
settingsNav = buildSettingsNav(dlg, {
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
    box.innerHTML = `<b>Near you</b>${found.map((r) => `<span class="nb"><span class="sb" style="--c:${SIG_COLORS[r.sig] ?? '#8b9bab'}">${esc(r.sig)}</span> ${esc(r.ref)} ${esc(r.name)} <span class="hint">${fmtNear(r.distM)}${r.likely ? ' · likely here' : ''}</span></span>`).join('')}
      <button type="button" class="sm" id="avNearPick">${icon('pin')} Choose…</button> <button type="button" class="sm icob" id="avNearX" aria-label="Dismiss" title="Dismiss">${icon('x')}</button>`;
    box.querySelector('#avNearPick')?.addEventListener('click', () => { box?.remove(); ($('#btnNearMe') as HTMLButtonElement).click(); });
    box.querySelector('#avNearX')?.addEventListener('click', () => box?.remove());
  } catch { box.remove(); }
}

