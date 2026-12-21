// Things the app does to the radio by itself: tune the antenna tuner when the band changes (at low power), and
// set the power you chose for each mode on each radio (e.g. G90: SSB 20 W, CW and data 10 W; FT-710: SSB 100 W,
// RTTY 40 W, WSPR 5 W).
import { bandOf } from './bands';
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
}
export const defaultRigAuto = (): RigAutoSettings => ({ tuneOnBand: false, tuneLow: true, modePower: {} });

/** The operating modes that can have their own power. */
export const POWER_MODES: { key: string; label: string }[] = [
  { key: 'SSB', label: 'SSB' }, { key: 'CW', label: 'CW' }, { key: 'AM', label: 'AM' }, { key: 'FM', label: 'FM' },
  { key: 'FT8', label: 'FT8' }, { key: 'FT4', label: 'FT4' }, { key: 'RTTY', label: 'RTTY' }, { key: 'PSK', label: 'PSK' },
  { key: 'OLIVIA', label: 'Olivia' }, { key: 'HELL', label: 'Feld Hell' }, { key: 'WSPR', label: 'WSPR' },
  { key: 'DATA', label: 'Other data (JS8, WSJT-X…)' },
];

/** What you're operating: the Digital screen's mode when it's open, otherwise the radio's mode. */
export function opModeKey(digitalScreen: boolean, digiMode: string, rigMode: Mode): string {
  if (digitalScreen && digiMode) return digiMode.startsWith('PSK') ? 'PSK' : digiMode;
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
    let lowered = false;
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
      d.log('err', `Tune: ${(e as Error).message}`);
    } finally {
      if (lowered && prev != null) {
        // Put the power back only once the radio is receiving again.
        for (let i = 0; i < 20 && r.state.tx; i++) await sleep(250);
        await r.setPower(prev).catch((e) => d.log('err', `Power: ${(e as Error).message}`));
      }
      tuning = false;
    }
  }

  /** Called on every radio state change and when the Digital screen's mode changes. */
  function check() {
    const st = d.st(), r = d.radio();
    if (!st.connected || !r) { lastBand = ''; lastPowerKey = ''; return; }
    // Power for this mode on this radio, when the mode (or radio) changes.
    const key = `${d.settings().rig}|${d.opMode()}`;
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
      if (!A().tuneOnBand || !r.caps.hasTuner) return;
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
      <p class="hint">Power for each mode on the <b>${info.label}</b> (W). It's set when you change to that mode, on the radio or on the Digital screen. Leave a box empty to leave the power alone. Each radio model keeps its own list: pick another radio above to set its powers.</p>
      <div class="row wraprow" id="raPowers">${row}</div>`;
  }
  /** Fill the settings section for a radio model (the one picked in Settings, which may not be saved yet). */
  function bind(root: HTMLElement, rig: string = d.settings().rig) {
    root.innerHTML = settingsHtml(rig);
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

  return { tune, check, bind, get tuning() { return tuning; } };
}
