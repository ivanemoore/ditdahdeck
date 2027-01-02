// Things the app does to the radio by itself: tune the antenna tuner when the band changes (at low power), and
// set the power you chose for each mode on each radio (e.g. G90: SSB 20 W, CW and data 10 W; FT-710: SSB 100 W,
// RTTY 40 W, WSPR 5 W).
import { BANDS, bandOf } from './bands';
import type { Mode, Radio, RadioState } from './radio/types';
import { rigInfo, type Settings } from './settings';

export interface RigAutoSettings {
  /** Tune the tuner when the band changes. */
  tuneOnBand: boolean;
  /** Drop to the radio's lowest power while tuning, then put it back (also for the Tune button). */
  tuneLow: boolean;
  /** Power (W) per operating mode, per radio model: modePower.ft710.SSB = 100. Missing = leave the power alone. */
  modePower: Record<string, Record<string, number>>;
  /** CW-R on the bands that use LSB (below 10 MHz), CW above. Off = always CW. (Missing = on.) */
  cwrLow?: boolean;
  /** Move to the CW part of the band for CW, and out of the digital frequencies to phone when leaving Digital. (Missing = on.) */
  moveSegment?: boolean;
  /** Band and mode presets: settings applied when you change to that band and/or mode. */
  presets?: BandModePreset[];
}

/** Settings to apply on a band and/or mode, for one radio model. Missing values are left as they are. */
export interface BandModePreset {
  id: string;
  rig: string;
  /** '' = any band; otherwise a band name ('20', '40'…). */
  band: string;
  /** '' = any mode; otherwise an operating-mode key (POWER_MODES). */
  mode: string;
  power?: number;
  /** Rig-panel settings by control id (preamp, ATT, AGC, NB, DNR…). */
  controls?: Record<string, number>;
  /** Run the tuner after applying. */
  tune?: boolean;
  off?: boolean;
}

/** The preset for this band and mode: band and mode both matching beats band alone, which beats mode alone. */
export function bestPreset(list: BandModePreset[] | undefined, rig: string, band: string, mode: string): BandModePreset | null {
  let best: BandModePreset | null = null, score = -1;
  for (const p of list ?? []) {
    if (p.off || p.rig !== rig) continue;
    if ((p.band && p.band !== band) || (p.mode && p.mode !== mode)) continue;
    const s = (p.band ? 2 : 0) + (p.mode ? 1 : 0);
    if (s > score) { best = p; score = s; }
  }
  return best;
}
export const defaultRigAuto = (): RigAutoSettings => ({ tuneOnBand: false, tuneLow: true, modePower: {} });

/** The operating modes that can have their own power. */
export const POWER_MODES: { key: string; label: string }[] = [
  { key: 'SSB', label: 'SSB' }, { key: 'CW', label: 'CW' }, { key: 'AM', label: 'AM' }, { key: 'FM', label: 'FM' },
  { key: 'FT8', label: 'FT8' }, { key: 'FT4', label: 'FT4' }, { key: 'RTTY', label: 'RTTY' }, { key: 'PSK', label: 'PSK' },
  { key: 'OLIVIA', label: 'Olivia' }, { key: 'HELL', label: 'Feld Hell' }, { key: 'WSPR', label: 'WSPR' },
  { key: 'DATA', label: 'Other data (JS8, WSJT-X…)' },
];

/**
 * Starting powers (W) for each radio, filled in when it's first set up: full power for SSB and CW, about half for the
 * modes that transmit continuously (FT8, RTTY…) so the finals stay cool, the limits the radio has for AM (the FT-710
 * makes 25 W carrier, the G90 5 W), and 5 W for WSPR. Radios whose power follows the supply voltage (QMX, (tr)uSDX)
 * and radios without CAT have none.
 */
export const RECOMMENDED_POWER: Partial<Record<Settings['rig'], Record<string, number>>> = {
  // FT-710: 40 W for the modes that transmit continuously (K7STY's choice: cooler finals than 50 W).
  ft710: { SSB: 100, CW: 100, AM: 25, FM: 50, FT8: 40, FT4: 40, RTTY: 40, PSK: 30, OLIVIA: 40, HELL: 40, WSPR: 5, DATA: 40 },
  g90: { SSB: 20, CW: 20, AM: 5, FM: 10, FT8: 10, FT4: 10, RTTY: 10, PSK: 10, OLIVIA: 10, HELL: 10, WSPR: 5, DATA: 10 },
  ft891: { SSB: 100, CW: 100, AM: 25, FM: 50, FT8: 50, FT4: 50, RTTY: 50, PSK: 30, OLIVIA: 40, HELL: 50, WSPR: 5, DATA: 50 },
  ft991: { SSB: 100, CW: 100, AM: 25, FM: 50, FT8: 50, FT4: 50, RTTY: 50, PSK: 30, OLIVIA: 40, HELL: 50, WSPR: 5, DATA: 50 },
  ftdx10: { SSB: 100, CW: 100, AM: 25, FM: 50, FT8: 50, FT4: 50, RTTY: 50, PSK: 30, OLIVIA: 40, HELL: 50, WSPR: 5, DATA: 50 },
  ftdx101d: { SSB: 100, CW: 100, AM: 25, FM: 50, FT8: 50, FT4: 50, RTTY: 50, PSK: 30, OLIVIA: 40, HELL: 50, WSPR: 5, DATA: 50 },
  ftdx101mp: { SSB: 100, CW: 100, AM: 50, FM: 50, FT8: 50, FT4: 50, RTTY: 50, PSK: 30, OLIVIA: 40, HELL: 50, WSPR: 5, DATA: 50 },
  ftx1: { SSB: 10, CW: 10, AM: 2.5, FM: 10, FT8: 5, FT4: 5, RTTY: 5, PSK: 5, OLIVIA: 5, HELL: 5, WSPR: 1, DATA: 5 },
  x6100: { SSB: 10, CW: 10, AM: 3, FM: 5, FT8: 5, FT4: 5, RTTY: 5, PSK: 5, OLIVIA: 5, HELL: 5, WSPR: 1, DATA: 5 },
  x6200: { SSB: 8, CW: 8, AM: 2, FM: 5, FT8: 5, FT4: 5, RTTY: 5, PSK: 5, OLIVIA: 5, HELL: 5, WSPR: 1, DATA: 5 },
  g106: { SSB: 5, CW: 5, AM: 1, FM: 3, FT8: 3, FT4: 3, RTTY: 3, PSK: 3, OLIVIA: 3, HELL: 3, WSPR: 1, DATA: 3 },
  x5105: { SSB: 5, CW: 5, AM: 1, FM: 3, FT8: 3, FT4: 3, RTTY: 3, PSK: 3, OLIVIA: 3, HELL: 3, WSPR: 1, DATA: 3 },
  ts480: { SSB: 100, CW: 100, AM: 25, FM: 50, FT8: 50, FT4: 50, RTTY: 50, PSK: 30, OLIVIA: 40, HELL: 50, WSPR: 5, DATA: 50 },
  ts590: { SSB: 100, CW: 100, AM: 25, FM: 50, FT8: 50, FT4: 50, RTTY: 50, PSK: 30, OLIVIA: 40, HELL: 50, WSPR: 5, DATA: 50 },
  ts890: { SSB: 100, CW: 100, AM: 25, FM: 50, FT8: 50, FT4: 50, RTTY: 50, PSK: 30, OLIVIA: 40, HELL: 50, WSPR: 5, DATA: 50 },
  ts990: { SSB: 200, CW: 200, AM: 50, FM: 100, FT8: 100, FT4: 100, RTTY: 100, PSK: 50, OLIVIA: 75, HELL: 100, WSPR: 5, DATA: 100 },
  k3: { SSB: 100, CW: 100, AM: 25, FM: 50, FT8: 50, FT4: 50, RTTY: 50, PSK: 30, OLIVIA: 40, HELL: 50, WSPR: 5, DATA: 50 },
  k4: { SSB: 100, CW: 100, AM: 25, FM: 50, FT8: 50, FT4: 50, RTTY: 50, PSK: 30, OLIVIA: 40, HELL: 50, WSPR: 5, DATA: 50 },
  kx3: { SSB: 10, CW: 10, AM: 2, FM: 5, FT8: 5, FT4: 5, RTTY: 5, PSK: 5, OLIVIA: 5, HELL: 5, WSPR: 1, DATA: 5 },
  kx2: { SSB: 10, CW: 10, AM: 2, FM: 5, FT8: 5, FT4: 5, RTTY: 5, PSK: 5, OLIVIA: 5, HELL: 5, WSPR: 1, DATA: 5 },
  flex: { SSB: 100, CW: 100, AM: 25, FM: 50, FT8: 50, FT4: 50, RTTY: 50, PSK: 30, OLIVIA: 40, HELL: 50, WSPR: 5, DATA: 50 },
  ic7300: { SSB: 100, CW: 100, AM: 25, FM: 50, FT8: 50, FT4: 50, RTTY: 50, PSK: 30, OLIVIA: 40, HELL: 50, WSPR: 5, DATA: 50 },
  ic7610: { SSB: 100, CW: 100, AM: 30, FM: 50, FT8: 50, FT4: 50, RTTY: 50, PSK: 30, OLIVIA: 40, HELL: 50, WSPR: 5, DATA: 50 },
  ic705: { SSB: 10, CW: 10, AM: 2.5, FM: 10, FT8: 5, FT4: 5, RTTY: 5, PSK: 5, OLIVIA: 5, HELL: 5, WSPR: 1, DATA: 5 },
  ic7100: { SSB: 100, CW: 100, AM: 25, FM: 50, FT8: 50, FT4: 50, RTTY: 50, PSK: 30, OLIVIA: 40, HELL: 50, WSPR: 5, DATA: 50 },
};
/** Fill in the recommended powers for a radio that has none yet (first setup, or a radio picked for the first time). */
export function seedPower(a: RigAutoSettings, rig: string, force = false): boolean {
  const rec = RECOMMENDED_POWER[rig as Settings['rig']];
  if (!rec || (!force && a.modePower[rig] !== undefined)) return false;
  a.modePower = { ...a.modePower, [rig]: { ...rec } };
  return true;
}

/** What you're operating: the Digital screen's mode when it's open, otherwise the radio's mode. */
export function opModeKey(digitalScreen: boolean, digiMode: string, rigMode: Mode): string {
  if (digitalScreen && digiMode) {
    if (digiMode.startsWith('PSK')) return 'PSK';
    // Modes with their own power box; the rest (JS8, fldigi's modes…) use "Other data (JS8, WSJT-X…)".
    return ['FT8', 'FT4', 'RTTY', 'OLIVIA', 'HELL', 'WSPR'].includes(digiMode) ? digiMode : 'DATA';
  }
  switch (rigMode) {
    case 'USB': case 'LSB': return 'SSB';
    case 'CW': case 'CW-R': return 'CW';
    case 'AM': return 'AM';
    case 'FM': return 'FM';
    case 'RTTY': case 'RTTY-R': return 'RTTY';
    case 'DATA-U': case 'DATA-L': return 'DATA';
    default: return '';
  }
}

/** The power to set for a mode on a radio, clamped to what the radio can do; null = leave it. */
export function powerFor(a: RigAutoSettings, rig: string, key: string, caps: { minPowerW: number; maxPowerW: number }): number | null {
  const w = a.modePower[rig]?.[key];
  if (w == null || !(w > 0)) return null;
  return Math.max(caps.minPowerW, Math.min(caps.maxPowerW, Math.round(w)));
}

export interface RigAutoDeps {
  settings: () => Settings;
  save: () => void;
  radio: () => Radio | null;
  st: () => RadioState;
  /** The current operating mode key (opModeKey). */
  opMode: () => string;
  flash: (msg: string, bad?: boolean) => void;
  log: (dir: 'info' | 'err', text: string) => void;
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function initRigAuto(d: RigAutoDeps) {
  const A = (): RigAutoSettings => {
    const s = d.settings() as Settings & { rigAuto?: RigAutoSettings };
    if (!s.rigAuto) s.rigAuto = defaultRigAuto();
    s.rigAuto = { ...defaultRigAuto(), ...s.rigAuto, modePower: s.rigAuto.modePower ?? {} };
    return s.rigAuto;
  };
  let tuning = false;
  let lastBand = '';
  let bandTimer: ReturnType<typeof setTimeout> | null = null;
  let lastPowerKey = '';
  let lastPresetKey = '';

  /** Apply a preset: power, rig-panel settings, then the tuner if it asks for it. */
  async function applyPreset(p: BandModePreset, band: string) {
    const r = d.radio();
    if (!r) return;
    const done: string[] = [];
    try {
      if (p.power != null && p.power > 0) {
        const w = Math.max(r.caps.minPowerW, Math.min(r.caps.maxPowerW, Math.round(p.power)));
        await r.setPower(w); done.push(`${w} W`);
      }
      if (p.controls && r.setControl) {
        const defs = r.controls?.() ?? [];
        for (const [id, v] of Object.entries(p.controls)) {
          const def = defs.find((c) => c.id === id);
          if (!def) continue; // not available in this mode
          await r.setControl(id, v);
          done.push(def.kind === 'toggle' ? `${def.label} ${v ? 'on' : 'off'}` : `${def.label} ${def.options?.find((o) => o.v === v)?.label ?? v}`);
        }
      }
    } catch (e) { d.log('err', `Preset: ${(e as Error).message}`); }
    const what = `${p.band ? `${p.band} m` : ''}${p.band && p.mode ? ' ' : ''}${p.mode || ''}`;
    if (done.length) d.flash(`${what}: ${done.join(', ')}`);
    if (p.tune && r.caps.hasTuner) setTimeout(() => { if (bandOf(d.st().freqHz)?.name === band && !d.st().tx) void tune(`${what} preset`); }, 1200);
  }

  /**
   * Tune the tuner. With "tune at low power" on, the power goes to the radio's minimum first and is put back
   * afterwards; if the radio doesn't take the lower setting, nothing is keyed.
   */
  async function tune(why = ''): Promise<void> {
    const r = d.radio();
    if (!r || !d.st().connected) { d.flash('Connect the radio first', true); return; }
    if (!r.caps.hasTuner) { d.flash(`The ${d.st().model} has no tuner DitDahDeck can start`, true); return; }
    if (tuning) { d.flash('Already tuning'); return; }
    if (d.st().tx) { d.flash('Not tuning while transmitting', true); return; }
    tuning = true;
    const prev = r.state.powerW;
    let lowered = false, failed = false;
    try {
      if (A().tuneLow && prev != null && prev > r.caps.minPowerW) {
        await r.setPower(r.caps.minPowerW);
        await sleep(400);
        if ((r.state.powerW ?? prev) > r.caps.minPowerW + 1) { d.flash('The radio didn\'t take the lower power: not tuning', true); return; }
        lowered = true;
      }
      d.log('info', `Tuning${why ? ` (${why})` : ''} at ${r.state.powerW ?? '?'} W`);
      await r.tune();
      // The radio transmits while it tunes. Wait for that to start and finish (or give it 6 s if it never shows).
      const t0 = Date.now();
      let sawTx = false;
      while (Date.now() - t0 < 15_000) {
        await sleep(250);
        if (r.state.tx) sawTx = true;
        else if (sawTx) break;
        if (!sawTx && Date.now() - t0 > 6000) break;
      }
    } catch (e) {
      failed = true;
      d.log('err', `Tune: ${(e as Error).message}`);
    } finally {
      if (lowered && prev != null) {
        // Put the power back only once the tune has surely finished and the radio answers. Jan 2027 (K7STY): 1 s into
        // a tune the power went back to 100 W, and the radio then didn't answer for two minutes (its USB dropped as
        // it began transmitting): the tune may still have been running. So: no transmitting for 2 s, and a fresh
        // answer to "what's your power?"; otherwise the power stays low and the person is told.
        for (let i = 0; i < 40 && r.state.tx; i++) await sleep(250);
        await sleep(2000);
        for (let i = 0; i < 40 && r.state.tx; i++) await sleep(250);
        const answers = await Promise.race([
          (r.readPower ? r.readPower() : Promise.resolve()).then(() => true, () => false),
          sleep(3000).then(() => false),
        ]);
        if (failed || !answers || r.state.tx || !d.st().connected) {
          const why = failed ? 'the tune didn\'t start properly' : r.state.tx ? 'the radio still shows transmitting' : 'the radio didn\'t answer afterwards';
          const msg = `Tune: ${why}, so the power stays at ${r.state.powerW ?? r.caps.minPowerW} W. Check the radio, then set the power (it was ${prev} W).`;
          d.log('err', msg);
          d.flash(msg, true);
        } else await r.setPower(prev).catch((e) => d.log('err', `Power: ${(e as Error).message}`));
      }
      tuning = false;
    }
  }

  /** Called on every radio state change and when the Digital screen's mode changes. */
  function check() {
    const st = d.st(), r = d.radio();
    if (!st.connected || !r) { lastBand = ''; lastPowerKey = ''; lastPresetKey = ''; return; }
    const rig = d.settings().rig, curBand = bandOf(st.freqHz)?.name ?? '';
    // A band/mode preset, when the band or mode changes (not on connecting): it sets the power itself if it has one.
    const pkey = `${rig}|${curBand}|${d.opMode()}`;
    let presetPower = false, presetTune = false;
    if (curBand && pkey !== lastPresetKey && !st.tx && !tuning) {
      const firstP = lastPresetKey === '';
      lastPresetKey = pkey;
      const p = bestPreset(A().presets, rig, curBand, d.opMode());
      if (p && !firstP) {
        presetPower = p.power != null && p.power > 0;
        presetTune = !!p.tune;
        void applyPreset(p, curBand);
      }
    }
    // Power for this mode on this radio, when the mode (or radio) changes.
    const key = `${d.settings().rig}|${d.opMode()}`;
    if (presetPower) lastPowerKey = key;
    if (key !== lastPowerKey && !st.tx && !tuning) {
      const first = lastPowerKey === '';
      lastPowerKey = key;
      const w = powerFor(A(), d.settings().rig, d.opMode(), r.caps);
      if (w != null && w !== st.powerW) {
        void r.setPower(w).then(() => { if (!first) d.flash(`${d.opMode()} power: ${w} W`); }).catch((e) => d.log('err', `Power: ${(e as Error).message}`));
      }
    }
    // Tune when the band changes (after the frequency has settled), not on connecting.
    const band = bandOf(st.freqHz)?.name ?? '';
    if (!band) return;
    if (!lastBand) { lastBand = band; return; }
    if (band !== lastBand) {
      lastBand = band;
      if (!A().tuneOnBand || !r.caps.hasTuner || presetTune) return;
      if (bandTimer) clearTimeout(bandTimer);
      bandTimer = setTimeout(() => {
        bandTimer = null;
        const go = () => {
          if (bandOf(d.st().freqHz)?.name !== band || d.st().tx) return;
          // Still tuning the last band (changing bands quickly): tune this one once that's finished.
          if (tuning) { setTimeout(go, 500); return; }
          void tune(`band changed to ${band} m`);
        };
        go();
      }, 1500);
    }
  }

  /** The settings section (Settings → Radio). */
  function settingsHtml(rig: string): string {
    const a = A(), info = rigInfo(rig as Settings['rig']);
    const row = POWER_MODES.map((m) => `<label style="width:120px">${m.label} <input data-mpow="${m.key}" inputmode="numeric" placeholder="—" value="${a.modePower[rig]?.[m.key] ?? ''}" /></label>`).join('');
    return `<h3>Tuning and power per mode</h3>
      <div class="row">
        <label><span><input type="checkbox" id="raTuneBand" ${a.tuneOnBand ? 'checked' : ''}/> Tune the tuner when the band changes</span></label>
        <label><span><input type="checkbox" id="raTuneLow" ${a.tuneLow ? 'checked' : ''}/> Tune at the lowest power, then put the power back</span></label>
      </div>
      <div class="row">
        <label><span><input type="checkbox" id="raCwr" ${a.cwrLow !== false ? 'checked' : ''}/> CW-R on 160, 80 and 40 m (the LSB bands), CW above</span></label>
        <label><span><input type="checkbox" id="raSeg" ${a.moveSegment !== false ? 'checked' : ''}/> Move to the CW part of the band for CW, and to the phone part when leaving Digital</span></label>
      </div>
      <p class="hint">Power for each mode on the <b>${info.label}</b> (W). It's set when you change to that mode, on the radio or on the Digital screen. Leave a box empty to leave the power alone. Each radio model keeps its own list: pick another radio above to set its powers.${RECOMMENDED_POWER[rig as Settings['rig']] ? '' : ` The ${info.label}'s power ${rig === 'manual' ? 'is set on the radio' : 'follows its supply voltage, so DitDahDeck can\'t set it'}.`}</p>
      <div class="row wraprow" id="raPowers">${row}</div>
      ${RECOMMENDED_POWER[rig as Settings['rig']] ? `<div class="row"><button type="button" class="sm" id="raRec" title="${esc(Object.entries(RECOMMENDED_POWER[rig as Settings['rig']]!).map(([k, v]) => `${k} ${v} W`).join(', '))}">Use recommended powers</button><span class="hint">Full power for SSB and CW, about half for FT8, RTTY and the other modes that transmit continuously, the radio's AM limit, and 5 W for WSPR.</span></div>` : ''}
      <h3>Band and mode presets</h3>
      <p class="hint">Settings applied when you change to a band, a mode, or both on the <b>${info.label}</b>: power, preamp, attenuator, AGC, noise blanker and noise reduction, and the tuner. The closest match wins (band and mode, then band, then mode); anything left at "—" is left alone. A preset's power replaces the power per mode.${d.radio() && d.settings().rig === rig ? '' : ' Connect this radio to choose its receive settings here.'}</p>
      <div id="raPresets" class="presets"></div>
      <div class="row"><button type="button" class="sm" id="raAddPreset">Add a preset</button></div>
`;
  }
  /** Fill the settings section for a radio model (the one picked in Settings, which may not be saved yet). */
  function bind(root: HTMLElement, rig: string = d.settings().rig, picked = false) {
    // A radio picked in Settings for the first time starts with the recommended powers.
    if (picked && seedPower(A(), rig)) d.save();
    root.innerHTML = settingsHtml(rig);
    renderPresets(root, rig);
    root.querySelector('#raAddPreset')!.addEventListener('click', () => {
      const a = A();
      a.presets = [...(a.presets ?? []), { id: Math.random().toString(36).slice(2, 10), rig, band: bandOf(d.st().freqHz)?.name ?? '20', mode: '' }];
      d.save(); renderPresets(root, rig);
    });
    root.querySelector('#raRec')?.addEventListener('click', () => { seedPower(A(), rig, true); d.save(); lastPowerKey = ''; bind(root, rig); d.flash('Recommended powers filled in'); });
    root.querySelector('#raTuneBand')!.addEventListener('change', (e) => { A().tuneOnBand = (e.target as HTMLInputElement).checked; d.save(); });
    root.querySelector('#raCwr')!.addEventListener('change', (e) => { A().cwrLow = (e.target as HTMLInputElement).checked; d.save(); });
    root.querySelector('#raSeg')!.addEventListener('change', (e) => { A().moveSegment = (e.target as HTMLInputElement).checked; d.save(); });
    root.querySelector('#raTuneLow')!.addEventListener('change', (e) => { A().tuneLow = (e.target as HTMLInputElement).checked; d.save(); });
    root.querySelectorAll<HTMLInputElement>('[data-mpow]').forEach((inp) => inp.addEventListener('change', () => {
      const a = A(), v = Number(inp.value);
      a.modePower[rig] = { ...a.modePower[rig] };
      if (inp.value.trim() && v > 0) a.modePower[rig][inp.dataset.mpow!] = Math.round(v); else delete a.modePower[rig][inp.dataset.mpow!];
      d.save();
      lastPowerKey = ''; // apply now if it's the current mode
    }));
  }

  /** The receive settings a preset can set: the connected radio's toggles and menus for receive and noise. */
  function presetControls(rig: string) {
    const r = d.radio();
    if (!r || d.settings().rig !== rig) return [];
    return (r.controls?.() ?? []).filter((c) => (c.group === 'Receive' || c.group === 'Noise') && (c.kind === 'toggle' || c.kind === 'select'));
  }
  function renderPresets(root: HTMLElement, rig: string) {
    const box = root.querySelector<HTMLElement>('#raPresets');
    if (!box) return;
    const list = (A().presets ?? []).filter((p) => p.rig === rig);
    const ctls = presetControls(rig);
    const opt = (v: string, label: string, cur: string) => `<option value="${esc(v)}" ${v === cur ? 'selected' : ''}>${esc(label)}</option>`;
    box.innerHTML = list.length ? list.map((p) => {
      const known = new Set(ctls.map((c) => c.id));
      const ctlHtml = ctls.map((c) => {
        const cur = p.controls?.[c.id];
        const opts = c.kind === 'toggle' ? [{ v: 0, label: 'off' }, { v: 1, label: 'on' }] : c.options ?? [];
        return `<label>${esc(c.label)} <select data-pc="${esc(c.id)}">${opt('', '—', cur == null ? '' : String(cur))}${opts.map((o) => opt(String(o.v), o.label, cur == null ? '' : String(cur))).join('')}</select></label>`;
      }).join('');
      // Settings saved for controls this radio doesn't show right now (another mode): keep them, say so.
      const other = Object.keys(p.controls ?? {}).filter((k) => !known.has(k));
      return `<div class="row wraprow preset" data-pid="${esc(p.id)}">
        <label><span><input type="checkbox" data-pf="on" ${p.off ? '' : 'checked'} /> On</span></label>
        <label>Band <select data-pf="band">${opt('', 'Any', p.band)}${BANDS.filter((b) => !d.radio()?.caps.bands || d.settings().rig !== rig || d.radio()!.caps.bands!.includes(b.name) || b.name === p.band).map((b) => opt(b.name, b.name === '70c' ? '70 cm' : `${b.name} m`, p.band)).join('')}</select></label>
        <label>Mode <select data-pf="mode">${opt('', 'Any', p.mode)}${POWER_MODES.map((m) => opt(m.key, m.label, p.mode)).join('')}</select></label>
        <label>Power (W) <input data-pf="power" inputmode="numeric" placeholder="—" value="${p.power ?? ''}" /></label>
        <label><span><input type="checkbox" data-pf="tune" ${p.tune ? 'checked' : ''} /> Tune</span></label>
        ${ctlHtml}${other.length ? `<span class="hint">+ ${other.length} other setting${other.length === 1 ? '' : 's'}</span>` : ''}
        <button type="button" class="sm" data-pdel title="Delete this preset">✕</button></div>`;
    }).join('') : '<p class="hint">No presets yet.</p>';
    box.querySelectorAll<HTMLElement>('[data-pid]').forEach((row) => {
      const p = (A().presets ?? []).find((x) => x.id === row.dataset.pid);
      if (!p) return;
      row.querySelector('[data-pdel]')!.addEventListener('click', () => { A().presets = (A().presets ?? []).filter((x) => x !== p); d.save(); renderPresets(root, rig); });
      row.addEventListener('change', (e) => {
        const t = e.target as HTMLInputElement & HTMLSelectElement;
        const f = t.dataset.pf, c = t.dataset.pc;
        if (f === 'on') p.off = !t.checked;
        else if (f === 'band') p.band = t.value;
        else if (f === 'mode') p.mode = t.value;
        else if (f === 'tune') p.tune = t.checked;
        else if (f === 'power') { const v = Number(t.value); if (t.value.trim() && v > 0) p.power = Math.round(v); else delete p.power; }
        else if (c) { p.controls = { ...p.controls }; if (t.value === '') delete p.controls[c]; else p.controls[c] = Number(t.value); }
        d.save();
        lastPresetKey = ''; // it may apply to where the radio is now: on the next change
      });
    });
  }

  return { tune, check, bind, get tuning() { return tuning; } };
}
