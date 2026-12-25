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

/**
 * Starting powers (W) for each radio, filled in when it's first set up: full power for SSB and CW, about half for the
 * modes that transmit continuously (FT8, RTTY…) so the finals stay cool, the limits the radio has for AM (the FT-710
 * makes 25 W carrier, the G90 5 W), and 5 W for WSPR. Radios whose power follows the supply voltage (QMX, (tr)uSDX)
 * and radios without CAT have none.
 */
export const RECOMMENDED_POWER: Partial<Record<Settings['rig'], Record<string, number>>> = {
  ft710: { SSB: 100, CW: 100, AM: 25, FM: 50, FT8: 50, FT4: 50, RTTY: 50, PSK: 30, OLIVIA: 40, HELL: 50, WSPR: 5, DATA: 50 },
  g90: { SSB: 20, CW: 20, AM: 5, FM: 10, FT8: 10, FT4: 10, RTTY: 10, PSK: 10, OLIVIA: 10, HELL: 10, WSPR: 5, DATA: 10 },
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
      <p class="hint">Power for each mode on the <b>${info.label}</b> (W). It's set when you change to that mode, on the radio or on the Digital screen. Leave a box empty to leave the power alone. Each radio model keeps its own list: pick another radio above to set its powers.${RECOMMENDED_POWER[rig as Settings['rig']] ? '' : ` The ${info.label}'s power ${rig === 'manual' ? 'is set on the radio' : 'follows its supply voltage, so DitDahDeck can\'t set it'}.`}</p>
      <div class="row wraprow" id="raPowers">${row}</div>
      ${RECOMMENDED_POWER[rig as Settings['rig']] ? `<div class="row"><button type="button" class="sm" id="raRec" title="${esc(Object.entries(RECOMMENDED_POWER[rig as Settings['rig']]!).map(([k, v]) => `${k} ${v} W`).join(', '))}">Use recommended powers</button><span class="hint">Full power for SSB and CW, about half for FT8, RTTY and the other modes that transmit continuously, the radio's AM limit, and 5 W for WSPR.</span></div>` : ''}`;
  }
  /** Fill the settings section for a radio model (the one picked in Settings, which may not be saved yet). */
  function bind(root: HTMLElement, rig: string = d.settings().rig, picked = false) {
    // A radio picked in Settings for the first time starts with the recommended powers.
    if (picked && seedPower(A(), rig)) d.save();
    root.innerHTML = settingsHtml(rig);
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

  return { tune, check, bind, get tuning() { return tuning; } };
}
