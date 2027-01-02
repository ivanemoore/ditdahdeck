// The audio strip: a waterfall on the main screen (click a signal to tune), and on the Digital screen the
// keyboard modes (PSK31/63/125, RTTY, Olivia/Contestia, Feld Hell, fldigi bridge) and WSPR (beacon, decoder, WSPRnet upload).
// main.ts creates it once with initDigiStrip() and talks to it through the object that returns.
import { bandOf } from '../bands';
import { reopen as reopenAudio } from '../audiohub';
import { bestSpot, freeLanes, occupancy } from '../digi/lanes';
import type { Radio, RadioState } from '../radio/types';
import { save as saveSettings, type Settings } from '../settings';
import { platform } from '../platform';
import { type Spot } from '../spots/spots';
import { initFt8 } from '../ft8/panel';
import { listAudioDevices } from '../ft8/engine';
import { rfToAudio, WaterfallStrip, type WfMarker } from '../waterfall';
import { bindLookMenu, defaultZoom, lookFrom, zoomOf } from '../wfview';
import { CONTESTIA_MODES, MFSK_MODES, OLIVIA_MODES, oliviaName, PSK_BAUDS, THOR_MODES } from '../digi/kbdmodes';
// The keyboard modes' decoders and encoders load the first time one is used.
type KbdCodecs = typeof import('../digi/kbdcodecs');
let kbd: KbdCodecs | null = null;
let kbdLoading: Promise<KbdCodecs> | null = null;
const loadKbd = () => (kbdLoading ??= import('../digi/kbdcodecs').then((m) => (kbd = m)));
let kbdSeq = 0;
import type { WsprSpot } from '../digi/wsprdec';
import { nextWsprStart, wattsToDbm, wsprAudio, WSPR_DIALS, WSPR_POWERS, wsprPlan, wsprPressIn, mss } from '../digi/wspr';
import { CwDecoder } from '../digi/cwdecode';
import { CallerWatch, kbdMacros } from '../digi/caller';
import { DIGI_CONTEST_KEYS, DIGI_CONTEST_KEYS_SP, exchangeFor, fmtNr } from '../cwcontest';
import { expandMacro } from '../settings';
import { PskReporter } from '../net/pskreporter';
import { httpGetJson, httpRequest } from '../platform';
import { distanceMiles, gridToLatLon } from '../geo';
import { toUnit } from '../units';
import { detailsFrom, sendersIn } from '../digi/qsotext';
import { WSPRNET_URL, wsprnetBodies } from '../net/wsprnet';
import { FldigiBridge, FLDIGI_PORT } from '../net/fldigi';
import { initJs8Ui } from './js8ui';
import { initSstvUi } from './sstvui';
import { canTcp, TcpTransport } from '../platform';
import { playToRadio } from '../txaudio';

export interface DigiStripDeps {
  settings: () => Settings;
  st: () => RadioState;
  radio: () => (Radio & { stopCw?: () => void }) | null;
  ft8: () => ReturnType<typeof initFt8>;
  psk: () => PskReporter;
  cwDec: () => CwDecoder | null;
  touchFreq: () => void;
  touchMode: () => void;
  flash: (msg: string, bad?: boolean) => void;
  log: (dir: string, text: string) => void;
  cwPitch: () => number;
  myLatLon: () => [number, number] | null;
  openCallCard: (call: string) => void;
  powerOk: (kind: 'digital' | 'CW') => Promise<boolean>;
  renderSpots: () => void;
  setPtt: (on: boolean, maxMs?: number) => Promise<void>;
  setRstDefaults: (force?: boolean) => void;
  isCwStripShown: () => boolean;
  stopCwRxAudio: () => Promise<void>;
  updateCwRx: (on: boolean) => Promise<void>;
  visibleSpots: () => Spot[];
  /** JS8 stations heard, on the map. */
  showHeard?: (list: { call: string; grid: string; snr: number; toMe?: boolean }[] | null, onClick?: (call: string) => void) => void;
  SIG_COLORS: Record<string, string>;
  qCall: HTMLInputElement; qFreq: HTMLInputElement; qMode: HTMLSelectElement;
}

const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector(sel) as T;
const inp = (sel: string) => $(sel) as HTMLInputElement;
const esc = (s: string | undefined | null) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** The radio's audio input: one device, shared by everything that listens. */
export const radioAudioDevice = (s: Settings) => s.ft8.input || s.waterfall.source || '';

/** Where a click on the waterfall puts the WSPR transmit offset: WSPR's 1400–1600 Hz window, to the hertz. */
export function wsprClickHz(audio: number) { return Math.max(1400, Math.min(1600, Math.round(audio))); }

export function initDigiStrip(D: DigiStripDeps) {
const S = D.settings;
const { flash, log, cwPitch, myLatLon, openCallCard, powerOk, renderSpots, setRstDefaults, visibleSpots, SIG_COLORS, qFreq, qMode } = D;
const save = (_s: Settings) => saveSettings(D.settings());
const CW_PITCH = 600;
type WfMode = '' | 'psk' | 'rtty' | 'olivia' | 'mfsk' | 'hell' | 'fldigi' | 'js8' | 'wspr' | 'sstv';
let wfMode: WfMode = '';
/** The keyboard-mode receiver in use (PSK, RTTY, Olivia or Hell). */
interface KbdRx { readonly freq: number; quality: number; afc?: boolean; setFreq(hz: number): void; process(x: Float32Array): void }
let pskDec: KbdRx | null = null;
const KBD_MODES: WfMode[] = ['psk', 'rtty', 'olivia', 'mfsk', 'hell', 'fldigi'];
let fld: FldigiBridge | null = null;
let pskTx: { stop(): void } | null = null;
let wsprTimer: ReturnType<typeof setTimeout> | null = null;
let wsprCycle = 0;
let wsprSent = 0; // which of the planned messages (Type 1/2/3) goes next
let wsprTx: { stop(): void } | null = null;
const wfRig = () => ({ dialHz: D.st().freqHz, mode: D.st().mode, connected: D.st().connected, pitchHz: D.st().cwPitchHz ?? S().tuning?.cwOffset ?? CW_PITCH });
const wf: WaterfallStrip = new WaterfallStrip($('#wfCanvas') as HTMLCanvasElement, $('#wfScale') as HTMLCanvasElement, {
  rig: wfRig,
  markers: (): WfMarker[] => {
    if (!D.st().connected || !D.st().freqHz) return [];
    const pitch = D.st().cwPitchHz ?? S().tuning?.cwOffset ?? CW_PITCH;
    return visibleSpots().slice(0, 300).map((sp): WfMarker => {
      const a = rfToAudio(D.st().freqHz, D.st().mode, sp.freqHz, pitch);
      return { hz: a, label: sp.call, color: SIG_COLORS[sp.sig] ?? '#ffb020' };
    }).filter((m) => m.hz > 50 && m.hz < wf.maxHz - 50);
  },
  cursorHz: () => (KBD_MODES.includes(wfMode) && pskDec ? pskDec.freq : wfMode === 'js8' ? js8.txHz : wfMode === 'wspr' ? Number(inp('#wsprHz').value) || 1500 : null),
  quietNoise: () => KBD_MODES.includes(wfMode),
  bandHz: () => (wfMode === 'wspr' ? [1400, 1600] : wfMode === 'sstv' ? [1100, 2300] : null),
  cursorBw: () => {
    if (!KBD_MODES.includes(wfMode) || !pskDec) return null;
    if (wfMode === 'rtty') { const o = rttyOpts(); return o.shift + 2 * o.baud; }
    if (wfMode === 'olivia') return Number(oliviaMode().bw) || 250;
    if (wfMode === 'mfsk') return mfskBw();
    if (wfMode === 'hell') return 300;
    return Math.max(60, 2 * (PSK_BAUDS[($('#pskBaud') as HTMLSelectElement).value] ?? 31.25));
  },
  onPick: (rf, audio) => {
    if (KBD_MODES.includes(wfMode)) {
      // PSK/Hell: snap to the trace. RTTY: the click is between the two tones. Olivia: the middle of the signal.
      const baud = PSK_BAUDS[($('#pskBaud') as HTMLSelectElement).value] ?? 31.25;
      const hz = wfMode === 'psk' ? snapCentre(audio, baud * 1.3) : wfMode === 'hell' ? snapPeak(audio, 20) : audio;
      if (!pskDec) startKbdDecoder(hz); else pskDec.setFreq(hz);
      $('#pskHz').textContent = `${Math.round(hz)} Hz`;
      wf.drawScale(); // move the bracket now
      return;
    }
    if (wfMode === 'wspr') {
      // WSPR signals are 1400–1600 Hz above the dial: a click there picks where the beacon transmits.
      const hz = wsprClickHz(audio);
      inp('#wsprHz').value = String(hz);
      wf.drawScale();
      $('#wfInfo').textContent = `WSPR transmit offset ${hz} Hz${D.st().freqHz ? ` (${((D.st().freqHz + hz) / 1e6).toFixed(6)} MHz)` : ''}${hz !== Math.round(audio) ? ': WSPR stays inside 1400–1600 Hz' : ''}`;
      return;
    }
    if (wfMode === 'sstv') { $('#wfInfo').textContent = 'SSTV needs no clicking: a picture starts by itself (the bracket shows where it sits, 1100–2300 Hz).'; return; }
    if (wfMode === 'js8') { js8.setTxHz(audio); $('#wfInfo').textContent = `JS8 transmit offset ${Math.round(audio)} Hz`; return; }
    if (!D.radio() || !D.st().connected) { $('#wfInfo').textContent = `${(rf / 1000).toFixed(2)} kHz (connect the radio to tune)`; return; }
    // CW: rf is already the clicked signal's frequency, so tuning the dial there puts it at the pitch (zero beat).
    if (D.st().mode.startsWith('CW')) { D.cwDec()?.setTone(cwPitch()); void D.radio()!.setFrequency(Math.round(rf / 10) * 10).catch((e) => log('err', e.message)); return; }
    if (D.st().mode === 'USB' || D.st().mode === 'LSB' || D.st().mode === 'AM') { void D.radio()!.setFrequency(rf).catch((e) => log('err', e.message)); return; }
    qFreq.value = (rf / 1000).toFixed(1); D.touchFreq();
    $('#wfInfo').textContent = `${(rf / 1000).toFixed(3)} kHz (audio ${audio} Hz) put in the log bar`;
  },
});
const sstv = initSstvUi({ wf, dialHz: () => D.st().freqHz, flash: D.flash });
function syncWfLook() { wf.look = lookFrom(S().ft8); wf.zoom = zoomOf(S().ft8.wfZoom); wf.centre = S().ft8.wfCentre !== false; wf.reframe(); stripLook?.refresh(); }
// The strip's own look menu (the same settings as the Digital screen's).
// eslint-disable-next-line prefer-const
let stripLook: { refresh(): void } | null = null;
stripLook = bindLookMenu(document, 'wf', () => S().ft8, () => saveSettings(S()), () => { wf.look = lookFrom(S().ft8); wf.zoom = zoomOf(S().ft8.wfZoom); wf.centre = S().ft8.wfCentre !== false; wf.reframe(); });
// Zoom and centre on the fly: the − + ◎ buttons and the mouse wheel; the zoom is remembered.
wf.onZoom = (z) => { S().ft8.wfZoom = z; saveSettings(S()); stripLook?.refresh(); };
$('#wfZoomIn').addEventListener('click', () => wf.zoomBy(1));
$('#wfZoomOut').addEventListener('click', () => wf.zoomBy(-1));
$('#wfCentreNow').addEventListener('click', () => wf.recentre());
wf.view.onSpecPct = (pct, done) => { S().ft8.wfSpecPct = pct; if (done) { saveSettings(S()); stripLook?.refresh(); } };
syncWfLook();
function snapPeak(hz: number, span: number) {
  const a = wf.analyser, ctx = wf.ctx;
  if (!a || !ctx) return hz;
  const spec = new Float32Array(a.frequencyBinCount);
  a.getFloatFrequencyData(spec);
  const binHz = ctx.sampleRate / a.fftSize;
  let best = Math.round(hz / binHz);
  for (let b = Math.round((hz - span) / binHz); b <= Math.round((hz + span) / binHz); b++) if (b > 0 && b < spec.length && spec[b] > spec[best]) best = b;
  return best * binHz;
}
/** Centre of the energy near a click (a PSK signal has two humps either side of its centre). */
function snapCentre(hz: number, span: number) {
  const a = wf.analyser, ctx = wf.ctx;
  if (!a || !ctx) return hz;
  const spec = new Float32Array(a.frequencyBinCount);
  a.getFloatFrequencyData(spec);
  const binHz = ctx.sampleRate / a.fftSize;
  let num = 0, den = 0, floor = Infinity;
  const lo = Math.max(1, Math.round((hz - span) / binHz)), hi = Math.min(spec.length - 1, Math.round((hz + span) / binHz));
  for (let b = lo; b <= hi; b++) floor = Math.min(floor, spec[b]);
  for (let b = lo; b <= hi; b++) { const p = 10 ** ((spec[b] - floor) / 10) - 1; num += p * b * binHz; den += p; }
  return den > 0 ? num / den : hz;
}
/** Reopen every radio audio stream (after the audio rate changes). */
/** Reopen the shared radio audio (new sample rate or device); everything listening stays attached. */
async function restartRadioAudio(deviceId?: string) {
  try { await reopenAudio(deviceId); } catch (e) { log('err', `Radio audio: ${(e as Error).message}`); }
}
function wfShown() { return !($('#wfStrip') as HTMLElement).hidden; }
async function showWaterfall(show: boolean) {
  $('#btnWf').classList.toggle('on', show);
  S().waterfall.show = show; save(S());
  if ($('#wfStrip').classList.contains('indigi')) return; // the Digital screen has it; it comes back on leaving
  ($('#wfStrip') as HTMLElement).hidden = !show;
  if (show && !wf.running) {
    try {
      await wf.start(radioAudioDevice(S()));
      // Receivers chosen before the audio was open: start them now, at the real sample rate.
      if (KBD_MODES.includes(wfMode)) startKbdDecoder(pskDec?.freq ?? 1000);
      if (wfMode === 'wspr' && inp('#wsprDec').checked) startWsprRx();
      if (wfMode === 'sstv') sstv.start();
    } catch (e) { $('#wfInfo').textContent = `No audio: ${(e as Error).message}. Pick the radio's audio in Settings → Radio → Audio.`; }
  }
  if (!show && wf.running && !wsprTimer && !pskTx) { stopWsprRx(); wf.stop(); pskDec = null; }
  applyWaterfallSettings();
}
function applyWaterfallSettings() {
  const c = $('#wfCanvas') as HTMLElement;
  c.style.height = `${S().waterfall.height}px`;
  document.querySelectorAll<HTMLElement>('#wfStrip [data-wfm]').forEach((el) => { el.hidden = !el.dataset.wfm!.split(' ').includes(wfMode); });
  // On the Digital screen the resize handle sits under the waterfall instead of on the strip's top edge.
  const sp = document.querySelector<HTMLElement>('#wfStrip > .sp-top');
  if (sp) sp.style.top = $('#wfStrip').classList.contains('indigi') ? `${c.offsetTop + c.offsetHeight - 4}px` : '';
}
/** Where the strip lives on the main screen (it moves into the Digital screen for the keyboard modes and WSPR). */
const wfHome = { parent: $('#wfStrip').parentElement!, next: $('#wfStrip').nextElementSibling };
/**
 * The Digital screen's mode menu picked a keyboard or beacon mode (or went back to FT8/FT4 / left Digital: null).
 * The strip's receive and send area moves into the Digital screen and runs that mode there.
 */
async function setDigiOther(m: string | null) {
  const strip = $('#wfStrip') as HTMLElement, sel = $('#wfMode') as HTMLSelectElement;
  if (m && S().ft8Mode) {
    const wm: WfMode = m.startsWith('PSK') ? 'psk' : m === 'RTTY' ? 'rtty' : m === 'OLIVIA' ? 'olivia' : m === 'MFSK' ? 'mfsk' : m === 'HELL' ? 'hell' : m === 'FLDIGI' ? 'fldigi' : m === 'JS8' ? 'js8' : m === 'SSTV' ? 'sstv' : 'wspr';
    if (m.startsWith('PSK')) ($('#pskBaud') as HTMLSelectElement).value = m;
    if (strip.parentElement !== $('#ft8View')) $('#ft8View').insertBefore(strip, $('#ft8View .f8head').nextSibling);
    strip.classList.add('indigi');
    strip.hidden = false;
    if (!wf.running) {
      try { await wf.start(radioAudioDevice(S())); }
      catch (e) { $('#wfInfo').textContent = `No audio: ${(e as Error).message}. Pick the radio's audio in Settings → Radio.`; }
    }
    sel.value = wm;
    sel.dispatchEvent(new Event('change'));
  } else {
    if (!strip.classList.contains('indigi')) return;
    if (wfMode) { sel.value = ''; sel.dispatchEvent(new Event('change')); }
    strip.classList.remove('indigi');
    wfHome.parent.insertBefore(strip, wfHome.next);
    strip.hidden = !S().waterfall.show;
    if (!S().waterfall.show && wf.running && !wsprTimer && !pskTx) wf.stop();
    $('#wfInfo').textContent = '';
  }
  applyWaterfallSettings();
  requestAnimationFrame(() => { applyWaterfallSettings(); wf.drawScale(); });
  renderSpots();
}
async function fillWfDevices() {
  try {
    const { inputs } = await listAudioDevices();
    ($('#wfIn') as HTMLSelectElement).innerHTML = '<option value="">Same as FT8</option>' + inputs.map((d) => `<option value="${esc(d.id)}">${esc(d.label)}</option>`).join('');
    ($('#wfIn') as HTMLSelectElement).value = S().waterfall.source;
  } catch { /* no permission yet */ }
}
$('#btnWf').addEventListener('click', () => void showWaterfall(!wfShown()));
$('#wfClose').addEventListener('click', () => void showWaterfall(false));
const KBD_HINT: Record<string, string> = {
  psk: 'Click a PSK trace to read it. PSK31 is around 14.070 (20 m) and 7.070 MHz (40 m).',
  rtty: 'RTTY is two steady parallel lines 170 Hz apart: click between them. It\'s around 14.080–14.090 (20 m) and 7.080–7.100 MHz (40 m); the busy blocks at 7.074 and 14.074 are FT8.',
  olivia: 'Click the middle of an Olivia signal (8/250 is the usual one, e.g. 14.072 or 7.072 MHz).',
  mfsk: 'Click the middle of an MFSK or THOR signal, and pick its speed (MFSK32 and THOR22 are the usual NBEMS ones; ask the net which).',
  hell: 'Click a Feld Hell trace. The text is painted, not decoded: read it in the strip below.',
  fldigi: 'fldigi decodes and sends; click the waterfall to move its carrier. Point fldigi at the radio\'s sound card.',
};
$('#wfMode').addEventListener('change', () => {
  const was = wfMode;
  wfMode = ($('#wfMode') as HTMLSelectElement).value as WfMode;
  // Each mode keeps its own zoom; WSPR starts zoomed in on its 200 Hz window.
  const f = S().ft8;
  f.wfZoomBy = { ...(f.wfZoomBy ?? {}), [was || 'voice']: zoomOf(f.wfZoom) };
  f.wfZoom = zoomOf(f.wfZoomBy[wfMode || 'voice'] ?? defaultZoom(wfMode));
  saveSettings(S()); syncWfLook();
  applyWaterfallSettings();
  stopWsprRx();
  if (wfMode === 'sstv') { sstv.start(); $('#wfInfo').textContent = 'SSTV: pictures start by themselves (Robot, Martin, Scottie, PD).'; } else sstv.stop();
  if (wfMode !== 'fldigi' && fld) { fld.disconnect(); fld = null; fldUi(); }
  if (KBD_MODES.includes(wfMode)) {
    if (D.radio() && D.st().connected && D.radio()!.caps.modes.includes('DATA-U') && D.st().mode !== 'DATA-U') void D.radio()!.setMode('DATA-U').catch(() => undefined);
    startKbdDecoder(pskDec?.freq ?? (wfMode === 'olivia' || wfMode === 'mfsk' ? 1500 : 1000));
    $('#wfInfo').textContent = KBD_HINT[wfMode];
    renderPskMacros();
    if (wfMode === 'fldigi' && !fld) void connectFldigi();
  } else { pskDec = null; wf.onSamples = null; }
  if (wfMode === 'js8') {
    if (D.radio() && D.st().connected && D.radio()!.caps.modes.includes('DATA-U') && D.st().mode !== 'DATA-U') void D.radio()!.setMode('DATA-U').catch(() => undefined);
    js8.start();
    $('#wfInfo').textContent = 'JS8: click a call to talk to it; click the waterfall to set your transmit offset.';
  } else js8.stop();
  if (wfMode === 'wspr') {
    const sel = $('#wsprPwr') as HTMLSelectElement;
    if (!sel.options.length) sel.innerHTML = WSPR_POWERS.map((d) => `<option value="${d}">${d} dBm (${d >= 30 ? `${Math.round(10 ** ((d - 30) / 10))} W` : `${Math.round(10 ** ((d - 30) / 10) * 1000)} mW`})</option>`).join('');
    sel.value = String(wattsToDbm(D.st().powerW ?? (S().rig === 'qmx' ? 5 : 5)));
    $('#wfInfo').textContent = wsprTimer ? 'Beacon running' : 'Decodes WSPR every 2 minutes; the beacon sends your call, grid and power. Check "Heard me" afterwards.';
    if (inp('#wsprDec').checked) startWsprRx();
  }
  wf.drawScale();
});
['#pskBaud', '#rtShift', '#rtBaud', '#rtRev', '#olMode', '#mfMode'].forEach((id) => $(id).addEventListener('change', () => {
  S().waterfall.kbd = { psk: ($('#pskBaud') as HTMLSelectElement).value, shift: Number(($('#rtShift') as HTMLSelectElement).value), baud: Number(($('#rtBaud') as HTMLSelectElement).value), rev: inp('#rtRev').checked, olivia: ($('#olMode') as HTMLSelectElement).value, mfsk: ($('#mfMode') as HTMLSelectElement).value, hellPx: S().waterfall.kbd?.hellPx, hellDark: S().waterfall.kbd?.hellDark };
  save(S());
  if (KBD_MODES.includes(wfMode)) startKbdDecoder(pskDec?.freq ?? 1000);
}));
($('#olMode') as HTMLSelectElement).innerHTML = `<optgroup label="Olivia">${OLIVIA_MODES.map((m) => `<option value="${oliviaName(m)}">Olivia ${oliviaName(m)}</option>`).join('')}</optgroup><optgroup label="Contestia (faster, upper case only)">${CONTESTIA_MODES.map((m) => `<option value="c${oliviaName(m)}">Contestia ${oliviaName(m)}</option>`).join('')}</optgroup>`;
{
  const k = S().waterfall.kbd;
  if (k) {
    ($('#pskBaud') as HTMLSelectElement).value = k.psk; ($('#rtShift') as HTMLSelectElement).value = String(k.shift);
    ($('#rtBaud') as HTMLSelectElement).value = String(k.baud); inp('#rtRev').checked = k.rev; ($('#olMode') as HTMLSelectElement).value = k.olivia;
    if (k.mfsk) ($('#mfMode') as HTMLSelectElement).value = k.mfsk;
  } else ($('#olMode') as HTMLSelectElement).value = '8/250';
}
const oliviaMode = () => { const v = ($('#olMode') as HTMLSelectElement).value; const [t, b] = v.replace(/^c/, '').split('/').map(Number); return { tones: t || 8, bw: b || 250, contestia: v.startsWith('c') }; };
/** MFSK16/32 or THOR8–22, as picked. */
const mfskName = () => ($('#mfMode') as HTMLSelectElement).value || 'MFSK32';
const mfskBw = () => { const n = mfskName(); if (MFSK_MODES[n]) return 15 * 8000 / MFSK_MODES[n].symlen; const t = THOR_MODES[n] ?? THOR_MODES.THOR16; return 18 * t.sr * t.ds / t.symlen; };
const rttyOpts = () => ({ shift: Number(($('#rtShift') as HTMLSelectElement).value) || 170, baud: Number(($('#rtBaud') as HTMLSelectElement).value) || 45.45, reverse: inp('#rtRev').checked });
/** The mode name for the log bar and ADIF. */
const kbdLogMode = () => (wfMode === 'js8' ? 'JS8' : wfMode === 'fldigi' ? fldigiLogMode(fld?.modem ?? '') : wfMode === 'psk' ? ($('#pskBaud') as HTMLSelectElement).value : wfMode === 'rtty' ? 'RTTY' : wfMode === 'olivia' ? (oliviaMode().contestia ? 'CONTESTI' : 'OLIVIA') : wfMode === 'mfsk' ? (mfskName().startsWith('THOR') ? 'THOR' : 'MFSK') : 'HELL');

// ---- Keyboard modes: receive ----
// ---- Clear spot for the keyboard modes: the quietest stretch of the waterfall wide enough for the signal ----
let kbdEnergy: Float32Array | null = null;
let kbdBin = 0;
setInterval(() => {
  const a = wf.analyser, ctx = wf.ctx;
  if (!a || !ctx || !KBD_MODES.includes(wfMode)) return;
  const spec = new Float32Array(a.frequencyBinCount);
  a.getFloatFrequencyData(spec);
  if (!kbdEnergy || kbdEnergy.length !== spec.length) kbdEnergy = new Float32Array(spec.length);
  kbdBin = ctx.sampleRate / a.fftSize;
  for (let k = 0; k < spec.length; k++) { const p = Number.isFinite(spec[k]) ? 10 ** (spec[k] / 10) : 0; kbdEnergy[k] = kbdEnergy[k] * 0.97 + p * 0.03; }
}, 250);
/** How wide this mode's signal is (Hz). */
function kbdWidth(): number {
  if (wfMode === 'rtty') return rttyOpts().shift + 2 * rttyOpts().baud + 40;
  if (wfMode === 'olivia') return oliviaMode().bw + 40;
  if (wfMode === 'mfsk') return Math.round(mfskBw() + 40);
  if (wfMode === 'hell') return 280;
  return Math.round((PSK_BAUDS[($('#pskBaud') as HTMLSelectElement).value] ?? 31.25) * 2 + 40);
}
$('#kbdLane').addEventListener('click', () => {
  if (!kbdEnergy) { flash('Give the waterfall a few seconds first', true); return; }
  const o = { width: kbdWidth(), guard: 20, min: 300, max: 2700 };
  const now = (pskDec?.freq ?? 1500) - o.width / 2;
  const spot = bestSpot(freeLanes(occupancy([], o, kbdEnergy, kbdBin), o), o, now);
  if (!spot) { flash('No clear spot right now: the band is full', true); return; }
  const centre = spot.hz + Math.round(o.width / 2);
  startKbdDecoder(centre);
  flash(`Moved to ${centre} Hz: clear from ${spot.lane.lo} to ${spot.lane.hi} Hz`);
});
// The waterfall's help line can be cut short in a small window: its whole text is also its tooltip.
{ const info = document.getElementById('wfInfo'); if (info) new MutationObserver(() => { info.title = info.textContent ?? ''; }).observe(info, { childList: true, characterData: true, subtree: true }); }
function startKbdDecoder(hz: number) {
  const seq = ++kbdSeq;
  if (!kbd && wfMode !== 'fldigi') { void loadKbd().then(() => { if (seq === kbdSeq) startKbdDecoder(hz); }); return; }
  const { RttyDecoder, OliviaDecoder, MfskDecoder, ThorDecoder, HellDecoder, Psk31Decoder } = kbd ?? ({} as KbdCodecs);
  const rate = wf.ctx?.sampleRate ?? 48000;
  if (wfMode === 'fldigi') {
    // fldigi does the decoding; this just follows its carrier and quality.
    pskDec = {
      get freq() { return fld?.carrier ?? hz; },
      get quality() { return fld?.quality ?? 0; }, set quality(_q: number) { /* fldigi's */ },
      setFreq(f: number) { if (fld?.connected) void fld.setCarrier(f).catch((e) => log('err', `fldigi: ${(e as Error).message}`)); },
      process() { /* fldigi has its own audio */ },
    };
    wf.onSamples = null;
    $('#pskHz').textContent = `${Math.round(pskDec.freq)} Hz`;
    return;
  }
  if (wfMode === 'rtty') {
    const d = new RttyDecoder(hz, rate, rttyOpts());
    d.afc = inp('#pskAfc').checked; d.onChar = (ch) => appendPsk(ch, false); pskDec = d;
  } else if (wfMode === 'olivia') {
    const d = new OliviaDecoder(hz, rate, oliviaMode());
    d.onChar = (ch) => appendPsk(ch, false); pskDec = d;
  } else if (wfMode === 'mfsk') {
    const n = mfskName();
    const d = MFSK_MODES[n] ? new MfskDecoder(hz, rate, MFSK_MODES[n]) : new ThorDecoder(hz, rate, THOR_MODES[n] ?? THOR_MODES.THOR16);
    d.onChar = (ch) => appendPsk(ch, false); pskDec = d;
  } else if (wfMode === 'hell') {
    const d = new HellDecoder(hz, rate, 2);
    d.onColumn = drawHellColumn; pskDec = d;
  } else {
    const d = new Psk31Decoder(hz, rate, PSK_BAUDS[($('#pskBaud') as HTMLSelectElement).value] ?? 31.25);
    d.afc = inp('#pskAfc').checked; d.onChar = (ch) => appendPsk(ch, false); pskDec = d;
  }
  wf.onSamples = (d: Float32Array) => { pskDec?.process(d); };
  $('#pskHz').textContent = `${Math.round(hz)} Hz`;
}
/**
 * Feld Hell, painted like a page (as fldigi does): columns go left to right and wrap onto a new line at the edge, the
 * oldest line scrolling off the top. Each column is drawn twice, one copy above the other, so slanted text stays
 * readable. Smoothed between samples, dark text on a light page by default (or light on dark).
 */
const hellPage = { line: 0 };
const HELL_LINES = 4;
const hellHc = () => ({ 2: 22, 3: 30, 4: 40 } as Record<number, number>)[S().waterfall.kbd?.hellPx ?? 3] ?? 30; // one copy's height, CSS px
let hellLine: HTMLCanvasElement | null = null; // the current line, one pixel per column and per sample
let hellLineCols = 0;
let hellLastInk = 0;
function drawHellColumn(col: Float32Array) {
  // Squelch, like fldigi's: columns of plain noise aren't painted (the page only moves on while there's a signal, plus a
  // second and a half after it, so the spaces between words stay).
  let mx = 0; for (const v of col) mx = Math.max(mx, v);
  const now = performance.now();
  if (mx >= 0.45) hellLastInk = now; else if (now - hellLastInk > 1500) return;
  drawHellInk(col);
}
function drawHellInk(col: Float32Array) {
  const cv = $('#hellCanvas') as HTMLCanvasElement, c = cv.getContext('2d')!;
  const dpr = window.devicePixelRatio || 1, Hc = Math.round(hellHc() * dpr), gap = Math.round(6 * dpr), lineH = 2 * Hc + gap;
  const w = Math.round((cv.clientWidth || 600) * dpr), h = HELL_LINES * lineH;
  const paper = (S().waterfall.kbd?.hellDark ?? false) === false;
  const bg = paper ? '#f4f1e8' : (getComputedStyle(document.documentElement).getPropertyValue('--bg').trim() || '#000');
  const cw = Hc / 7; // the font is 5×7 doubled in height: a column as wide as a letter pixel is tall
  const perLine = Math.max(10, Math.floor(w / cw));
  if (cv.width !== w || cv.height !== h || !hellLine || hellLine.height !== col.length || hellLine.width !== perLine) {
    cv.width = w; cv.height = h; cv.style.height = `${h / dpr}px`;
    c.fillStyle = bg; c.fillRect(0, 0, w, h); hellPage.line = 0; hellLineCols = 0;
    hellLine = hellLine ?? document.createElement('canvas');
    hellLine.width = perLine; hellLine.height = col.length;
    const lg = hellLine.getContext('2d')!; lg.fillStyle = bg; lg.fillRect(0, 0, perLine, col.length);
  }
  const lg = hellLine.getContext('2d')!;
  if (hellLineCols >= perLine) { // wrap: a new line, the oldest scrolling off the top when the page is full
    hellLineCols = 0;
    if (hellPage.line < HELL_LINES - 1) hellPage.line++;
    else { c.drawImage(cv, 0, -lineH); c.fillStyle = bg; c.fillRect(0, h - lineH, w, lineH); }
    lg.fillStyle = bg; lg.fillRect(0, 0, perLine, col.length);
  }
  const img = lg.createImageData(1, col.length);
  for (let r = 0; r < col.length; r++) {
    const v = Math.round(Math.max(0, Math.min(1, col[r])) * 255), o = (col.length - 1 - r) * 4;
    const k = paper ? 244 - Math.round(v * 0.96) : v;
    img.data[o] = k; img.data[o + 1] = k; img.data[o + 2] = paper ? Math.max(0, k - 12) : Math.min(255, k + 20); img.data[o + 3] = 255;
  }
  lg.putImageData(img, hellLineCols++, 0);
  // Redraw the line scaled up with smoothing, so columns blend into each other like ink rather than blocks.
  c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
  const y0 = hellPage.line * lineH, n = hellLineCols;
  c.fillStyle = bg; c.fillRect(0, y0, Math.ceil(n * cw) + 2, 2 * Hc);
  c.drawImage(hellLine, 0, 0, n, col.length, 0, y0, n * cw, Hc);
  c.drawImage(hellLine, 0, 0, n, col.length, 0, y0 + Hc, n * cw, Hc);
}
function clearHell() { const cv = $('#hellCanvas') as HTMLCanvasElement; cv.width = 0; hellPage.line = 0; hellLineCols = 0; }
let pskLine = '';
/**
 * The receive box as a conversation: each transmission of yours is its own block (marked TX and the time), and what
 * comes in after it goes in a new receive block, so the other station's reply starts on its own line instead of
 * running into your CQ. The box follows new text only while you're at the bottom (scroll up to read back).
 */
const utcNow = () => new Date().toISOString().slice(11, 16) + 'z';
function appendPsk(text: string, mine: boolean) {
  const box = $('#pskRx');
  const atEnd = box.scrollHeight - box.scrollTop - box.clientHeight < 40;
  if (mine) {
    const t = text.replace(/^\s+|\s+$/g, '');
    if (t) box.insertAdjacentHTML('beforeend', `<div class="over tx"><span class="ovh">TX ${utcNow()}</span>${esc(t)}</div>`);
    pskLine = '';
  } else {
    let blk = box.lastElementChild as HTMLElement | null;
    if (!blk || !blk.classList.contains('rxo')) {
      if (!text.trim()) return; // don't open a block for the line breaks and spaces between transmissions
      blk = box.appendChild(Object.assign(document.createElement('div'), { className: 'over rxo' }));
      blk.innerHTML = `<span class="ovh">RX ${utcNow()}</span>`;
      text = text.replace(/^\s+/, '');
    }
    pskLine += text;
    const last = blk.lastElementChild as HTMLElement | null;
    const span = last && last.classList.contains('rx') ? last : blk.appendChild(Object.assign(document.createElement('span'), { className: 'rx' }));
    span.textContent += text === '\r' ? '' : text;
    pskRecent = (pskRecent + text).slice(-1500); callers.add(text);
    if (/\s$/.test(pskLine)) { linkCalls(span); span.classList.replace('rx', 'rxw'); reportKbdSenders(pskLine); noteCaller(); noteDetails(); pskLine = ''; }
  }
  while (box.children.length > 120) box.firstElementChild?.remove();
  if (atEnd || mine) box.scrollTop = box.scrollHeight;
}
/**
 * Someone calling you ("K7STY de KW9D", "K7STY K7STY DE KW9D"): put their call in the log bar's call box, so Answer,
 * Exch and 73 address them. Only into an empty box, or to correct a call put there this way (src/digi/caller.ts).
 */
function noteCaller() {
  const call = callers.next(S().myCall, inp('#qCall').value);
  if (!call) return;
  inp('#qCall').value = call; qMode.value = kbdLogMode(); D.touchMode(); setRstDefaults(true);
  inp('#qCall').dispatchEvent(new Event('input'));
  flash(`${call} is calling you: in the call box`);
}
/** While working someone: pick their name, QTH and report out of what they send. */
function noteDetails() {
  const c = inp('#qCall').value.trim().toUpperCase();
  if (!c) return;
  const at = pskRecent.toUpperCase().lastIndexOf(`DE ${c}`);
  const tail = at >= 0 ? pskRecent.slice(Math.max(0, at - 300)) : pskRecent.slice(-300);
  if (at >= 0 || pskRecent.toUpperCase().includes(c)) fillWho(detailsFrom(tail));
}
/** The last stretch of received text (for the QSO details when a callsign is clicked). */
let pskRecent = '';
const callers = new CallerWatch();
const kbdReported = new Map<string, number>();
/**
 * PSK Reporter for the keyboard modes: a station that identifies itself ("DE K7ABC") is reported once every
 * 10 minutes, with the signal-to-noise ratio measured on the waterfall.
 */
function reportKbdSenders(line: string) {
  if (!S().psk.upload || !D.st().connected || !pskDec || wfMode === 'hell') return;
  for (const call of sendersIn(line)) {
    if (call === S().myCall.toUpperCase() || Date.now() - (kbdReported.get(call) ?? 0) < 600_000) continue;
    const snr = measureSnr(pskDec.freq, wfMode === 'olivia' ? Number(oliviaMode().bw) : wfMode === 'mfsk' ? mfskBw() : wfMode === 'rtty' ? rttyOpts().shift + 100 : 120);
    if (snr === null) continue;
    kbdReported.set(call, Date.now());
    D.psk().add({ call, freqHz: D.st().freqHz + Math.round(pskDec.freq), snr, mode: kbdLogMode(), time: Date.now() });
  }
}
/** Signal-to-noise ratio (dB in 2500 Hz, like WSJT-X) of the signal at an audio frequency, from the waterfall. */
function measureSnr(hz: number, bwHz: number): number | null {
  const a = wf.analyser, ctx = wf.ctx;
  if (!a || !ctx) return null;
  const spec = new Float32Array(a.frequencyBinCount);
  a.getFloatFrequencyData(spec);
  const binHz = ctx.sampleRate / a.fftSize;
  const lin = Array.from(spec, (db) => 10 ** (db / 10));
  const lo = Math.round(200 / binHz), hi = Math.min(lin.length - 1, Math.round(2800 / binHz));
  const noise = lin.slice(lo, hi).sort((x, y) => x - y)[Math.floor((hi - lo) / 2)] || 1e-20;
  let sig = 0, n = 0;
  for (let b = Math.max(1, Math.round((hz - bwHz / 2) / binHz)); b <= Math.min(lin.length - 1, Math.round((hz + bwHz / 2) / binHz)); b++) { sig += lin[b] - noise; n++; }
  if (!n || sig <= 0) return null;
  return Math.max(-30, Math.min(50, Math.round(10 * Math.log10(sig / (noise * (2500 / binHz))))));
}
/** Turn callsigns in received text into clickable buttons that fill the log bar. */
function linkCalls(span: HTMLElement) {
  const t = span.textContent ?? '';
  if (!/\b[A-Z0-9]{1,3}[0-9][A-Z]{1,4}\b/i.test(t)) return;
  span.innerHTML = esc(t).replace(/\b([A-Z0-9]{1,3}[0-9][A-Z]{1,4}(?:\/[A-Z0-9]+)?)\b/gi, (m) => (/^\d+$/.test(m) || m.toUpperCase() === S().myCall.toUpperCase() ? m : `<button class="pskcall" data-call="${m.toUpperCase()}">${m}</button>`));
}
$('#pskRx').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-call]');
  if (!b) return;
  inp('#qCall').value = b.dataset.call!; qMode.value = kbdLogMode(); D.touchMode(); setRstDefaults(true);
  inp('#qCall').dispatchEvent(new Event('input'));
  // Fill in what they sent: the frequency of their signal, their report for us, name / QTH / grid in the notes.
  if (D.st().connected && pskDec) { qFreq.value = ((D.st().freqHz + pskDec.freq) / 1000).toFixed(1); D.touchFreq(); }
  const d = detailsFrom(pskRecent.slice(Math.max(0, pskRecent.toUpperCase().lastIndexOf(`DE ${b.dataset.call}`) - 200)));
  fillWho(d);
});
/** Their name / QTH / report from what they sent, into the Name and QTH boxes and the log bar (only empty boxes). */
function fillWho(d: { rst?: string; name?: string; qth?: string; grid?: string }) {
  if (d.rst && !inp('#qRcvd').value.trim()) inp('#qRcvd').value = d.rst;
  // Fill an empty box, or update one we filled before (a later, cleaner copy wins); never what you typed.
  const put = (id: string, v: string) => { const el = inp(id); if (!el.value.trim() || el.dataset.auto === el.value) { el.value = v; el.dataset.auto = v; } };
  if (d.name) put('#kbdName', d.name[0] + d.name.slice(1).toLowerCase());
  if (d.qth) put('#kbdQth', d.qth);
  if (d.grid && !inp('#qNotes').value.trim()) inp('#qNotes').value = `Grid ${d.grid}`;
  renderPskMacros();
}
/** The "Working" line: the call in the log bar's call box; a new call clears the old Name and QTH. */
let whoCall = '';
function syncWho() {
  const c = inp('#qCall').value.trim().toUpperCase();
  if (c !== whoCall) { whoCall = c; for (const id of ['#kbdName', '#kbdQth']) { inp(id).value = ''; delete inp(id).dataset.auto; } }
  $('#kbdCall').textContent = c || '—';
  renderPskMacros();
}
inp('#qCall').addEventListener('input', syncWho);
inp('#kbdName').addEventListener('input', () => renderPskMacros());
setInterval(() => { if (inp('#qCall').value.trim().toUpperCase() !== whoCall) syncWho(); }, 1000); // the call box cleared after Log, or filled by a spot
$('#pskAfc').addEventListener('change', () => { if (pskDec && 'afc' in pskDec) pskDec.afc = inp('#pskAfc').checked; });
/** Feld Hell text size (Small / Medium / Large): the strip is two copies of 14 rows. */
function applyHellSize() {
  ($('#hellSize') as HTMLSelectElement).value = String(S().waterfall.kbd?.hellPx ?? 3);
  ($('#hellDark') as HTMLSelectElement).value = S().waterfall.kbd?.hellDark ? 'dark' : 'paper';
  clearHell();
}
$('#hellSize').addEventListener('change', () => {
  const w = S().waterfall;
  w.kbd = { ...(w.kbd ?? { psk: 'PSK31', shift: 170, baud: 45.45, rev: false, olivia: 'c8/250' }), hellPx: Number(($('#hellSize') as HTMLSelectElement).value) };
  save(S()); applyHellSize();
});
$('#hellDark').addEventListener('change', () => {
  const w = S().waterfall;
  w.kbd = { ...(w.kbd ?? { psk: 'PSK31', shift: 170, baud: 45.45, rev: false, olivia: 'c8/250' }), hellDark: ($('#hellDark') as HTMLSelectElement).value === 'dark' };
  save(S()); applyHellSize();
});
applyHellSize();
$('#pskClear').addEventListener('click', () => { $('#pskRx').innerHTML = ''; clearHell(); });
setInterval(() => {
  if (!KBD_MODES.includes(wfMode) || !pskDec) return;
  ($('#pskQ') as HTMLElement).style.width = `${Math.round(Math.max(0, pskDec.quality) * 100)}%`;
  $('#pskHz').textContent = `${Math.round(pskDec.freq)} Hz`;
}, 300);

// ---- PSK31 transmit ----
const PSK_MACROS = () => {
  const c = S().cwContest;
  // Contest mode: short RTTY-contest macros with the serial number.
  if (c?.on) {
    const call = inp('#qCall').value.trim().toUpperCase(), nr = fmtNr(c.nr);
    const exch = exchangeFor(expandMacro(c.sent, S(), { NR: nr }), 'digi');
    return (c.sp ? DIGI_CONTEST_KEYS_SP : DIGI_CONTEST_KEYS).map((k) => ({ label: k.label, text: expandMacro(k.text, S(), { CALL: call, EXCH: exch, NR: nr }), needsCall: k.text.includes('{CALL}') && !call }));
  }
  return kbdMacros({ myCall: S().myCall, myName: S().myName, myGrid: S().myGrid, call: inp('#qCall').value, theirName: inp('#kbdName').value });
};
document.addEventListener('ddd-contest', () => renderPskMacros());
function renderPskMacros() { $('#pskMacros').innerHTML = PSK_MACROS().map((m, i) => `<button class="sm" data-pskm="${i}">${esc(m.label)}</button>`).join(''); }
$('#pskMacros').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-pskm]');
  if (!b) return;
  const i = Number(b.dataset.pskm);
  // Answer, Exch and 73 are addressed to someone: without their call they would go out with a placeholder in it.
  if (PSK_MACROS()[i].needsCall) { flash('Type their call in the call box first (or click it in the received text)', true); inp('#qCall').focus(); return; }
  void pskSend(PSK_MACROS()[i].text);
});
/** Play `samples` to the radio. `startAt` (epoch ms, the app's corrected clock): start exactly then, however long the
 *  sound output took to open; late by under 2 s, the start is cut so the rest still lines up with the cycle. */
const playTx = (samples: Float32Array, rate: number, onEnd: () => void, startAt?: number, clock: () => number = Date.now) => playToRadio(samples, rate, S().ft8.output, S().ft8.level, onEnd, startAt, clock);
const js8 = initJs8Ui({ settings: S, st: D.st, radio: D.radio, wf, playTx, setPtt: D.setPtt, flash, log, powerOk, openCallCard, psk: D.psk, qCall: D.qCall, qMode, showHeard: (l, c) => D.showHeard?.(l, c) });
async function pskSend(text: string) {
  if (!text.trim()) return;
  if (wfMode === 'fldigi') { await fldigiSend(text); return; }
  if (!D.radio() || !D.st().connected) { flash('Connect the radio to transmit', true); return; }
  if (pskTx) { flash('Already sending'); return; }
  if (!(await powerOk('digital'))) return;
  if (D.radio()!.caps.modes.includes('DATA-U') && D.st().mode !== 'DATA-U') await D.radio()!.setMode('DATA-U').catch(() => undefined);
  const hz = pskDec?.freq ?? 1000;
  const rate = 48000;
  const { encodeRtty, encodeOlivia, encodeMfsk, encodeThor, encodeHell, encodePsk31 } = await loadKbd();
  const audio = wfMode === 'rtty' ? encodeRtty(text, hz, rate, rttyOpts())
    : wfMode === 'olivia' ? encodeOlivia(` ${text} `, oliviaMode(), hz, rate)
    : wfMode === 'mfsk' ? (MFSK_MODES[mfskName()] ? encodeMfsk(text, MFSK_MODES[mfskName()], hz, rate) : encodeThor(text, THOR_MODES[mfskName()] ?? THOR_MODES.THOR16, hz, rate))
    : wfMode === 'hell' ? encodeHell(text, hz, rate)
    : encodePsk31(` ${text} `, hz, rate, 0.8, 24, PSK_BAUDS[($('#pskBaud') as HTMLSelectElement).value] ?? 31.25);
  if (wfMode !== 'hell') appendPsk(`\n${text}\n`, true);
  try {
    await D.setPtt(true, Math.round(audio.length / rate * 1000) + 15_000);
    pskTx = await playTx(audio, rate, () => { pskTx = null; void D.setPtt(false).catch(() => undefined); });
    if (pskDec && 'afc' in pskDec) pskDec.afc = false; // don't chase our own signal
  } catch (e) { pskTx = null; await D.setPtt(false).catch(() => undefined); flash((e as Error).message, true); }
  setTimeout(() => { if (pskDec && 'afc' in pskDec) pskDec.afc = inp('#pskAfc').checked; }, audio.length / rate * 1000 + 500);
}
function pskStop() { if (wfMode === 'fldigi' && fld?.connected) { void fld.abort().catch(() => undefined); return; } pskTx?.stop(); }
inp('#pskText').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); const t = inp('#pskText').value; inp('#pskText').value = ''; void pskSend(t); } });
$('#pskSend').addEventListener('click', () => { const t = inp('#pskText').value; inp('#pskText').value = ''; void pskSend(t); });
$('#pskStop').addEventListener('click', () => pskStop());

// ---- fldigi bridge ----
/** ADIF mode for an fldigi mode name. */
function fldigiLogMode(name: string): string {
  const u = name.toUpperCase();
  const psk = /^BPSK(31|63|125)$/.exec(u);
  if (psk) return `PSK${psk[1]}`;
  if (u.startsWith('RTTY')) return 'RTTY';
  if (u.startsWith('OLIVIA')) return 'OLIVIA';
  if (u.startsWith('CONTESTIA')) return 'CONTESTI';
  if (u.startsWith('MFSK')) return 'MFSK';
  if (u.startsWith('DOMX') || u.startsWith('DOMINO')) return 'DOMINO';
  if (u.startsWith('THOR')) return 'THOR';
  if (u.startsWith('THROB')) return 'THRB';
  if (u.startsWith('MT63')) return 'MT63';
  if (u.includes('HELL')) return 'HELL';
  return 'MFSK';
}
const fldSettings = () => (S().fldigi ??= { host: `127.0.0.1:${FLDIGI_PORT}`, keyRadio: true });
inp('#fldHost').value = fldSettings().host;
inp('#fldKey').checked = fldSettings().keyRadio;
($('#fldModem') as HTMLSelectElement).innerHTML = '<option>Mode (connect first)</option>';
function fldUi() {
  const sel = $('#fldModem') as HTMLSelectElement;
  $('#fldGo').textContent = fld?.connected ? 'Disconnect' : 'Connect';
  $('#fldGo').classList.toggle('on', !!fld?.connected);
  sel.disabled = !fld?.connected;
  if (!fld?.connected) sel.innerHTML = '<option>Mode (connect first)</option>';
  else {
    if (sel.options.length !== fld.modems.length) sel.innerHTML = fld.modems.map((m) => `<option>${esc(m)}</option>`).join('');
    if (document.activeElement !== sel) sel.value = fld.modem;
  }
}
async function connectFldigi() {
  if (fld?.connected) return;
  if (!canTcp()) { $('#wfInfo').textContent = 'fldigi needs the DitDahDeck app (Mac, Windows, Linux or Android), not the web page.'; return; }
  const [host, port] = fldSettings().host.trim().split(':');
  const b = new FldigiBridge(new TcpTransport(host || '127.0.0.1', Number(port) || FLDIGI_PORT), host || '127.0.0.1', { keyRadio: fldSettings().keyRadio });
  b.onLog = (d, t) => log(d, t);
  b.onText = (t) => appendPsk(t.replace(/\r\n?/g, '\n'), false);
  b.onTx = (tx) => {
    if (b.keysRadio && D.radio() && D.st().connected) void D.setPtt(tx).catch((e) => log('err', (e as Error).message));
    $('#wfInfo').textContent = tx ? `fldigi transmitting (${b.modem})…` : `fldigi ${b.modem}: receiving`;
  };
  fld = b;
  $('#wfInfo').textContent = 'Connecting to fldigi…';
  try {
    await b.connect();
    if (fldSettings().modem && b.modems.includes(fldSettings().modem!) && b.modem !== fldSettings().modem) await b.setModem(fldSettings().modem!).catch(() => undefined);
    $('#wfInfo').textContent = `fldigi ${b.version}: ${b.modem}. ${KBD_HINT.fldigi}`;
    startKbdDecoder(b.carrier);
  } catch (e) {
    if (fld === b) fld = null;
    $('#wfInfo').textContent = (e as Error).message;
  }
  fldUi();
}
setInterval(() => { if (fld && wfMode === 'fldigi') { if (!fld.connected) { fld = null; } fldUi(); } }, 1000);
$('#fldGo').addEventListener('click', () => {
  if (fld?.connected) { fld.disconnect(); fld = null; fldUi(); $('#wfInfo').textContent = 'Disconnected from fldigi'; return; }
  void connectFldigi();
});
inp('#fldHost').addEventListener('change', () => { fldSettings().host = inp('#fldHost').value.trim() || `127.0.0.1:${FLDIGI_PORT}`; save(S()); });
inp('#fldKey').addEventListener('change', () => {
  fldSettings().keyRadio = inp('#fldKey').checked; save(S());
  if (fld) { fld.disconnect(); fld = null; void connectFldigi(); }
});
$('#fldModem').addEventListener('change', () => {
  const m = ($('#fldModem') as HTMLSelectElement).value;
  fldSettings().modem = m; save(S());
  void fld?.setModem(m).then(() => { $('#wfInfo').textContent = `fldigi: ${m}`; }).catch((e) => flash(`fldigi: ${(e as Error).message}`, true));
});
async function fldigiSend(text: string) {
  if (!fld?.connected) { flash('Connect to fldigi first', true); return; }
  if (fld.keysRadio) {
    if (!D.radio() || !D.st().connected) { flash('Connect the radio to transmit (or untick Key radio if fldigi keys it)', true); return; }
    if (!(await powerOk('digital'))) return;
    if (D.radio()!.caps.modes.includes('DATA-U') && D.st().mode !== 'DATA-U') await D.radio()!.setMode('DATA-U').catch(() => undefined);
  }
  appendPsk(`\n${text}\n`, true);
  try { await fld.send(text); } catch (e) { flash(`fldigi: ${(e as Error).message}`, true); }
}

// ---- WSPR receive: record each even-minute cycle at 12 kHz and decode it in a worker ----
interface WsprRec { buf: Float32Array; n: number; start: number; dial: number; acc: number; accN: number; pos: number; ratio: number; tx: boolean }
let wsprRec: WsprRec | null = null;
let wsprRxTap: ((d: Float32Array, rate: number) => void) | null = null;
let wsprWorker: Worker | null = null;
let wsprSeeded = false;
/** Calls heard in WSPR Type 1 and 2 messages, kept between sessions (the decoder hashes them to fill in Type 3). */
const WSPR_CALLS_KEY = 'ditdahdeck.wsprCalls.v1';
function knownWsprCalls(): string[] { try { return JSON.parse(localStorage.getItem(WSPR_CALLS_KEY) ?? '[]') as string[]; } catch { return []; } }
function keepWsprCalls(spots: WsprSpot[]) {
  const add = spots.filter((s) => s.call && s.type !== 3).map((s) => s.call);
  if (!add.length) return;
  const list = knownWsprCalls().filter((c) => !add.includes(c));
  list.push(...add);
  try { localStorage.setItem(WSPR_CALLS_KEY, JSON.stringify(list.slice(-3000))); } catch { /* storage full */ }
}
let wsprJob = 0;
let wsprBusy = false;
const wsprHeard: (WsprSpot & { utc: string })[] = [];
function startWsprRx() {
  stopWsprRx();
  if (!wf.running) { $('#wsprRx').innerHTML = '<p class="hint">No radio audio yet: pick it in Settings → Radio.</p>'; return; }
  wsprRxTap = feedWspr;
  wf.taps.add(wsprRxTap);
  renderWsprRx();
}
function stopWsprRx() { if (wsprRxTap) wf.taps.delete(wsprRxTap); wsprRxTap = null; wsprRec = null; }
function feedWspr(d: Float32Array, rate: number) {
  const now = Date.now() + S().ft8.clockMs;
  if (!wsprRec) {
    const into = now % 120_000;
    if (into > 1500) return; // wait for the next even minute
    wsprRec = { buf: new Float32Array(12000 * 116), n: Math.round((into / 1000) * 12000), start: now - into, dial: D.st().freqHz, acc: 0, accN: 0, pos: 0, ratio: rate / 12000, tx: !!wsprTx };
    renderWsprRx();
  }
  const r = wsprRec;
  for (let k = 0; k < d.length; k++) {
    r.acc += d[k]; r.accN++; r.pos += 1;
    if (r.pos >= r.ratio) { r.pos -= r.ratio; if (r.n < r.buf.length) r.buf[r.n++] = r.acc / r.accN; r.acc = 0; r.accN = 0; }
  }
  if (wsprTx) r.tx = true;
  if (r.n >= r.buf.length) {
    wsprRec = null;
    // Skip cycles we transmitted in, or where the radio changed band.
    if (!r.tx && Math.abs(D.st().freqHz - r.dial) < 500) void decodeWsprCycle(r);
  }
}
async function decodeWsprCycle(r: WsprRec) {
  if (wsprBusy) return;
  wsprBusy = true; renderWsprRx();
  const utc = new Date(r.start).toISOString().slice(11, 16).replace(':', '');
  const done = (spots: WsprSpot[]) => {
    wsprBusy = false;
    void uploadWsprnet(r, spots);
    for (const s of spots) wsprHeard.unshift({ ...s, utc });
    wsprHeard.splice(300);
    renderWsprRx(spots.length);
  };
  try {
    // The WSPR decoder (a worker, ~150 kB) loads the first time a WSPR window is decoded.
    if (!wsprWorker) { const { default: WsprWorker } = await import('../digi/wspr.worker.ts?worker&inline'); wsprWorker = new WsprWorker(); }
    const id = ++wsprJob;
    const res = await new Promise<{ spots?: WsprSpot[]; error?: string }>((resolve) => {
      const on = (e: MessageEvent) => { if (e.data?.id === id) { wsprWorker!.removeEventListener('message', on); resolve(e.data); } };
      wsprWorker!.addEventListener('message', on);
      const known = wsprSeeded ? undefined : knownWsprCalls();
      wsprSeeded = true;
      wsprWorker!.postMessage({ samples: r.buf, rate: 12000, dialHz: r.dial, id, known }, [r.buf.buffer]);
    });
    if (res.error) throw new Error(res.error);
    keepWsprCalls(res.spots ?? []);
    done(res.spots ?? []);
  } catch (e) {
    // No worker (or it failed): decode here instead. The screen pauses for a moment.
    try {
      const m = await import('../digi/wsprdec');
      for (const c of knownWsprCalls()) m.rememberWsprCall(c);
      const bb = m.toBaseband(r.buf, 12000); const sp = m.decodeWspr(bb.i, bb.q, r.dial);
      keepWsprCalls(sp); done(sp);
    }
    catch { wsprBusy = false; log('err', `WSPR decode: ${(e as Error).message}`); renderWsprRx(); }
  }
}
/** Report one cycle's decodes to WSPRnet (opt-in; Mac and Android apps, which can post without CORS). */
async function uploadWsprnet(r: WsprRec, spots: WsprSpot[]) {
  if (!S().psk.wsprnet || platform === 'web') return;
  if (!S().myCall || !/^[A-R]{2}\d{2}/i.test(S().myGrid)) { $('#wfInfo').textContent = 'WSPRnet upload needs your callsign and grid (Settings → Station).'; return; }
  const bodies = wsprnetBodies({ call: S().myCall, grid: S().myGrid, version: `DitDahDeck ${__APP_VERSION__}` }, r.dial, r.start, spots);
  let sent = 0;
  for (const b of bodies) {
    try {
      const res = await httpRequest('POST', WSPRNET_URL, { 'Content-Type': 'application/x-www-form-urlencoded' }, b);
      if (res.status < 300) sent++; else log('err', `WSPRnet: HTTP ${res.status}`);
    } catch (e) { log('err', `WSPRnet: ${(e as Error).message}`); break; }
    await new Promise((ok) => setTimeout(ok, 200));
  }
  if (spots.length) log('info', `WSPRnet: reported ${sent} of ${spots.length} spots`);
}
function renderWsprRx(found?: number) {
  const home = myLatLon();
  const next = new Date(Math.ceil((Date.now() + S().ft8.clockMs) / 120_000) * 120_000).toISOString().slice(11, 16);
  const status = !wsprRxTap ? 'Decoding is off.' : wsprBusy ? 'Decoding…' : wsprRec ? `Listening since ${new Date(wsprRec.start).toISOString().slice(11, 16)}z; decode in about ${Math.max(0, Math.round((wsprRec.start + 116_000 - Date.now()) / 1000))} s.`
    : `Waiting for the next even minute (${next}z).`;
  $('#wsprRx').innerHTML = `<div class="hint wsprstat">${esc(status)}${found !== undefined ? ` Last cycle: ${found} decoded.` : ''}</div>
    ${wsprHeard.length ? `<table class="wsprtbl"><thead><tr><th>UTC</th><th>dB</th><th>DT</th><th>MHz</th><th>Drift</th><th>Call</th><th>Grid</th><th>Power</th><th>${S().units === 'km' ? 'Km' : 'Mi'}</th></tr></thead><tbody>
    ${wsprHeard.map((s) => { const ll = gridToLatLon(s.grid); const d = home && ll ? Math.round(toUnit(distanceMiles(home, ll), S().units)) : '';
      return `<tr><td class="mono">${s.utc}</td><td class="mono">${s.snr}</td><td class="mono">${s.dt.toFixed(1)}</td><td class="mono">${(s.freqHz / 1e6).toFixed(6)}</td><td class="mono">${s.drift}</td><td>${s.call ? `<a href="#" class="mono" data-wcall="${esc(s.call)}" title="${s.type === 3 ? 'Type 3: call from an earlier message' : s.type === 2 ? 'Type 2: call with prefix or suffix, no grid' : ''}">${s.type === 3 ? '&lt;' : ''}${esc(s.call)}${s.type === 3 ? '&gt;' : ''}</a>` : '<span class="mono" title="Type 3: 6-character grid and a hash of the call; the call shows once its station is heard in a Type 1 or 2 message">&lt;...&gt;</span>'}</td><td class="mono">${esc(s.grid)}</td><td class="mono">${s.dbm} dBm</td><td class="mono">${d.toLocaleString()}</td></tr>`; }).join('')}
    </tbody></table>` : ''}`;
}
$('#wsprRx').addEventListener('click', (e) => {
  const a = (e.target as HTMLElement).closest<HTMLElement>('[data-wcall]');
  if (a) { e.preventDefault(); void openCallCard(a.dataset.wcall!); }
});
inp('#wsprNet').checked = !!S().psk.wsprnet;
$('#wsprNet').addEventListener('change', () => {
  S().psk.wsprnet = inp('#wsprNet').checked; save(S());
  if (S().psk.wsprnet && platform === 'web') flash('WSPRnet upload needs the desktop or Android app', true);
});
$('#wsprDec').addEventListener('change', () => { if (inp('#wsprDec').checked && wfMode === 'wspr') startWsprRx(); else { stopWsprRx(); renderWsprRx(); } });
setInterval(() => { if (wfMode === 'wspr' && wfShown() && !wsprBusy) renderWsprRx(); }, 10_000);

// ---- WSPR beacon ----
function wsprStatus(t: string) { if (wfMode === 'wspr') $('#wfInfo').textContent = t; }
function scheduleWspr() {
  const at = nextWsprStart(Date.now() + S().ft8.clockMs);
  const every = Number(($('#wsprEvery') as HTMLSelectElement).value) || 5;
  const mine = wsprCycle % every === 0;
  wsprStatus(mine ? `Next transmission ${new Date(at).toISOString().slice(11, 16)}z` : `Listening this cycle; transmitting 1 in ${every}`);
  wsprTimer = setTimeout(() => { wsprCycle++; if (mine) void wsprTransmit(); scheduleWspr(); }, at - Date.now() - S().ft8.clockMs);
}
async function wsprTransmit() {
  if (!D.radio() || !D.st().connected) { wsprStatus('Radio not connected — skipped'); return; }
  const band = bandOf(D.st().freqHz)?.name;
  const dial = band ? WSPR_DIALS[band] : undefined;
  if (!dial) { wsprStatus('No WSPR frequency on this band'); return; }
  let syms: number[];
  let type = 1;
  try {
    const plan = wsprPlan(S().myCall, S().myGrid, Number(($('#wsprPwr') as HTMLSelectElement).value));
    const m = plan[wsprSent++ % plan.length]; syms = m.symbols; type = m.type;
  } catch (e) { wsprStatus((e as Error).message); stopWspr(); return; }
  try {
    if (D.radio()!.caps.modes.includes('DATA-U') && D.st().mode !== 'DATA-U') await D.radio()!.setMode('DATA-U');
    if (Math.abs(D.st().freqHz - dial) > 10) await D.radio()!.setFrequency(dial);
    const hz = Math.max(1400, Math.min(1600, Number(inp('#wsprHz').value) || 1500));
    // The UV-K5 (CEC), sending from its FT8 screen: the symbols go to it, and it keys itself.
    const r = D.radio();
    if (r?.sendWspr) {
      await r.sendWspr(syms, hz);
      wsprStatus(`Transmitting WSPR (Type ${type}) on ${((dial + hz) / 1e6).toFixed(6)} MHz: the radio sends it (110.6 s)…`);
      wsprRadioUntil = Date.now() + 110_600;
      setTimeout(() => { wsprRadioUntil = 0; wsprStatus('Sent. Check "Heard me" in a few minutes.'); }, 110_800);
      return;
    }
    await D.setPtt(true, 130_000); // a WSPR transmission is 110.6 s
    wsprStatus(`Transmitting WSPR (Type ${type}) on ${((dial + hz) / 1e6).toFixed(6)} MHz…`);
    wsprTx = await playTx(wsprAudio(syms, hz, 12000), 12000, () => { wsprTx = null; void D.setPtt(false).catch(() => undefined); wsprStatus('Sent. Check "Heard me" in a few minutes.'); });
  } catch (e) { wsprTx = null; await D.setPtt(false).catch(() => undefined); wsprStatus((e as Error).message); }
}
/** The UV-K5 (CEC) beacons WSPR from a stored message that the operator starts on the radio: store it in slot 1,
 * then count down to one second after the next even minute, when to press 1 on the radio (Menu → T.WSPR). */
async function startRadioWspr(r: NonNullable<ReturnType<typeof D.radio>>, dial: number) {
  const plan = wsprPlan(S().myCall, S().myGrid, Number(($('#wsprPwr') as HTMLSelectElement).value));
  if (plan[0].type !== 1) { flash('The UV-K5 beacon holds one message, and a call with a prefix or suffix needs two: it sends plain calls only', true); return; }
  const hz = Math.max(1400, Math.min(1600, Number(inp('#wsprHz').value) || 1500));
  const go = $('#wsprGo') as HTMLButtonElement;
  go.disabled = true; // storing it takes a moment: one click, one store
  try {
    if (Math.abs(D.st().freqHz - dial) > 10) await r.setFrequency(dial);
    await r.saveWspr!(plan[0].symbols, hz, S().myCall);
  } catch (e) { flash((e as Error).message, true); return; }
  finally { go.disabled = false; }
  $('#wsprGo').textContent = 'Stop countdown'; $('#wsprGo').classList.add('on');
  const tick = () => {
    const ms = wsprPressIn(Date.now() + S().ft8.clockMs);
    const steps = 'Stored in the radio\'s WSPR slot 1. On the radio: Menu → T.WSPR, MENU, MENU; then press 1';
    wsprStatus(ms > 118_000 ? `${steps} NOW` : `${steps} in ${mss(ms)} (1 s after the even minute). It sends once per press (110.6 s).`);
  };
  tick();
  wsprTimer = setInterval(tick, 250) as unknown as ReturnType<typeof setTimeout>;
}
/** A WSPR transmission the radio itself is sending (UV-K5 from its FT8 screen): it can't be stopped from here. */
let wsprRadioUntil = 0;
/** The UV-K5's choice of WSPR method, shown only for it. */
const wsprHow = $('#wsprHow') as HTMLSelectElement;
const showWsprHow = () => { const on = !!D.radio()?.saveWspr; if (wsprHow.hidden === on) wsprHow.hidden = !on; if (on) wsprHow.value = S().uvk5WsprWay ?? 'tw'; };
wsprHow.addEventListener('change', () => { S().uvk5WsprWay = wsprHow.value === 'ft8' ? 'ft8' : undefined; save(S()); });
setInterval(showWsprHow, 1500);
function stopWspr() {
  if (Date.now() < wsprRadioUntil) flash('The radio finishes the WSPR transmission it has started (it can\'t be stopped from the computer)', true);
  if (wsprTimer) { clearTimeout(wsprTimer); clearInterval(wsprTimer as unknown as ReturnType<typeof setInterval>); }
  wsprTimer = null;
  if (wsprTx) { try { wsprTx.stop(); } catch { /* ended */ } }
  $('#wsprGo').textContent = 'Start beacon';
  $('#wsprGo').classList.remove('on');
}
$('#wsprGo').addEventListener('click', () => {
  if (wsprTimer) { stopWspr(); wsprStatus('Beacon stopped'); return; }
  try { wsprPlan(S().myCall, S().myGrid, Number(($('#wsprPwr') as HTMLSelectElement).value)); } catch (e) { flash((e as Error).message, true); return; }
  const band = bandOf(D.st().freqHz)?.name;
  if (!D.st().connected || !band || !WSPR_DIALS[band]) { flash('Connect the radio and pick a band first (DitDahDeck moves to that band\'s WSPR frequency)', true); return; }
  const r = D.radio();
  if (r?.saveWspr && (S().uvk5WsprWay ?? 'tw') === 'tw') { void startRadioWspr(r, WSPR_DIALS[band]); return; }
  wsprCycle = 0; wsprSent = 0;
  $('#wsprGo').textContent = 'Stop beacon'; $('#wsprGo').classList.add('on');
  scheduleWspr();
});
$('#wsprHeard').addEventListener('click', async () => {
  const call = S().myCall.toUpperCase();
  if (!call) { flash('Set your callsign first', true); return; }
  wsprStatus('Asking wspr.live…');
  const sql = `SELECT time, rx_sign, rx_loc, distance, snr, band FROM wspr.rx WHERE tx_sign = '${call.replace(/[^A-Z0-9/]/g, '')}' AND time > now() - INTERVAL 2 HOUR ORDER BY distance DESC LIMIT 40 FORMAT JSON`;
  try {
    const j = await httpGetJson(`https://db1.wspr.live/?query=${encodeURIComponent(sql)}`) as { data?: { time: string; rx_sign: string; rx_loc: string; distance: number; snr: number }[] };
    const rows = j.data ?? [];
    wsprStatus(rows.length ? `Heard by ${rows.length} in 2 h: ${rows.slice(0, 8).map((r) => `${r.rx_sign} ${Math.round(r.distance * 0.621)} mi (${r.snr} dB)`).join(' · ')}` : 'Nobody has reported you in the last 2 hours yet.');
  } catch (e) { wsprStatus(`wspr.live: ${(e as Error).message}`); }
});
applyWaterfallSettings();
if (S().waterfall.show) void showWaterfall(true);



/** Stop a PSK or WSPR transmission under way (the phone was locked, a call came in…). */
function stopTx() {
  js8.stopTx();
  for (const t of [pskTx, wsprTx]) { try { t?.stop(); } catch { /* already stopped */ } }
  if (fld?.tx) void fld.abort().catch(() => undefined);
  pskTx = null; wsprTx = null;
  void D.radio()?.setPtt(false).catch(() => undefined);
}
return {
  stopTx,
  wf,
  get js8() { return js8; },
  get wfMode() { return wfMode; },
  KBD_MODES, applyWaterfallSettings, fillWfDevices, kbdLogMode, restartRadioAudio, setDigiOther, startKbdDecoder, syncWfLook,
};
}
