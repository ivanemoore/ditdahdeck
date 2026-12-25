// FLRig (W1HKJ) over XML-RPC (default port 12345): whatever radio FLRig drives, on this computer or another one on
// the network. rig.get_vfo / set_vfo, get_mode / set_mode (names from rig.get_modes), get_ptt / set_ptt,
// get_power / set_power, get_maxpwr, get_smeter, get_pwrmeter, get_swrmeter, get_xcvr, cwio_send.
import { emptyState, type Mode, type Radio, type RadioCapabilities, type RadioState, type Transport } from './types';
import { XmlRpcClient, type XmlValue } from '../net/xmlrpc';

/** FLRig mode names for each of ours, most likely first (they differ by radio). */
const CANDIDATES: Record<Exclude<Mode, 'OTHER'>, string[]> = {
  USB: ['USB'], LSB: ['LSB'],
  CW: ['CW', 'CW-U', 'CWU', 'CW-USB'], 'CW-R': ['CW-R', 'CWR', 'CW-L', 'CWL', 'CW-LSB'],
  AM: ['AM'], FM: ['FM'],
  'DATA-U': ['DATA-U', 'USB-D', 'USB-D1', 'PKT-U', 'PKTUSB', 'D-USB', 'DIGU', 'DATA'],
  'DATA-L': ['DATA-L', 'LSB-D', 'LSB-D1', 'PKT-L', 'PKTLSB', 'D-LSB', 'DIGL'],
  RTTY: ['RTTY', 'RTTY-L', 'FSK', 'RTTYL'], 'RTTY-R': ['RTTY-R', 'RTTY-U', 'FSK-R', 'RTTYR'],
};
/** Our mode for one of FLRig's names. */
export function flrigToMode(name: string): Mode {
  const n = name.trim().toUpperCase();
  for (const [m, list] of Object.entries(CANDIDATES)) if (list.includes(n)) return m as Mode;
  if (/^CW/.test(n)) return 'CW';
  if (/^(DATA|PKT|DIG)/.test(n)) return /L/.test(n.slice(-1)) ? 'DATA-L' : 'DATA-U';
  if (/^FM/.test(n)) return 'FM';
  if (/^AM/.test(n)) return 'AM';
  return 'OTHER';
}
/** FLRig's name for our mode, from the radio's own list. */
export function modeToFlrig(m: Mode, available: string[]): string | null {
  const up = available.map((a) => a.toUpperCase());
  for (const c of CANDIDATES[m as Exclude<Mode, 'OTHER'>] ?? []) { const i = up.indexOf(c); if (i >= 0) return available[i]; }
  return null;
}

export class FlrigRadio implements Radio {
  caps: RadioCapabilities = { modes: ['LSB', 'USB', 'CW', 'AM', 'FM', 'DATA-U'], maxPowerW: 100, minPowerW: 1, hasTuner: false, hasCwTextSend: true };
  state: RadioState = emptyState();
  onState: ((s: RadioState) => void) | null = null;
  onLog: ((dir: 'tx' | 'rx' | 'info' | 'err', text: string) => void) | null = null;
  private rpc: XmlRpcClient;
  private modes: string[] = [];
  private polling = false;
  private holdUntil = 0;
  private misses = 0;

  constructor(private transport: Transport, host: string, private pollMs = 300) {
    this.rpc = new XmlRpcClient(transport, host);
    this.rpc.onLog = (d, t) => this.onLog?.(d, t);
  }
  private update(p: Partial<RadioState>) { Object.assign(this.state, p); this.onState?.({ ...this.state }); }
  private hold(ms = 500) { this.holdUntil = performance.now() + ms; }
  private call(m: string, p: XmlValue[] = []) { return this.rpc.call(m, p); }
  private async num(m: string) { return Number(await this.call(m)); }

  async connect(): Promise<void> {
    let xcvr = '';
    try { xcvr = String(await this.call('rig.get_xcvr')); }
    catch (e) { await this.rpc.close().catch(() => undefined); throw new Error(`No answer from FLRig at ${this.transport.label}: is FLRig running, with XML-RPC on that port? (${(e as Error).message})`); }
    try { const list = await this.call('rig.get_modes'); this.modes = Array.isArray(list) ? list.map(String) : []; } catch { /* old FLRig */ }
    const modes = (Object.keys(CANDIDATES) as Mode[]).filter((m) => modeToFlrig(m, this.modes));
    let maxW = 100;
    try { const w = await this.num('rig.get_maxpwr'); if (w > 0) maxW = w; } catch { /* not reported */ }
    this.caps = { ...this.caps, modes: modes.length ? modes : this.caps.modes, maxPowerW: maxW };
    this.update({ connected: true, model: `${xcvr || 'Radio'} (FLRig)` });
    await this.pollOnce(0).catch(() => undefined);
    this.polling = true;
    void this.pollLoop();
  }
  private async pollOnce(n: number) {
    const f = await this.num('rig.get_vfo');
    if (f > 0) this.update({ freqHz: f });
    if (n % 3 === 0) this.update({ mode: flrigToMode(String(await this.call('rig.get_mode'))) });
    const tx = (await this.num('rig.get_ptt')) === 1;
    if (tx !== this.state.tx) this.update({ tx });
    if (tx) {
      const po = await this.num('rig.get_pwrmeter').catch(() => NaN);
      const swr = await this.num('rig.get_swrmeter').catch(() => NaN);
      this.update({ poMeter: Number.isFinite(po) ? Math.min(1, po / 100) : null, swrMeter: Number.isFinite(swr) ? Math.min(1, swr / 100) : null });
    } else {
      // FLRig's S meter runs 0–100 with S9 at 50.
      const s = await this.num('rig.get_smeter').catch(() => NaN);
      if (Number.isFinite(s)) this.update({ sMeter: Math.min(1, s / 100), sLabel: s <= 50 ? `S${Math.round((s / 50) * 9)}` : `S9+${Math.round((((s - 50) / 50) * 60) / 10) * 10}` });
    }
    if (n % 15 === 0 && !tx) { const w = await this.num('rig.get_power').catch(() => NaN); if (w > 0) this.update({ powerW: w }); }
  }
  private async pollLoop() {
    let n = 1;
    while (this.polling) {
      const t0 = performance.now();
      if (t0 >= this.holdUntil) {
        try { await this.pollOnce(n); this.misses = 0; }
        catch (e) {
          if (++this.misses === 3) this.onLog?.('err', `FLRig: ${(e as Error).message}`);
          if (this.misses >= 8) { this.polling = false; this.update({ connected: false }); this.onLog?.('err', 'Lost FLRig'); }
        }
      }
      n++;
      await new Promise((r) => setTimeout(r, Math.max(30, (this.misses >= 3 ? 2000 : this.pollMs) - (performance.now() - t0))));
    }
  }
  async disconnect() {
    this.polling = false;
    try { if (this.state.tx) await this.call('rig.set_ptt', [0]); } catch { /* ignore */ }
    await this.rpc.close().catch(() => undefined);
    this.update({ connected: false, tx: false });
  }
  async setFrequency(hz: number) { this.hold(); this.update({ freqHz: Math.round(hz) }); await this.call('rig.set_vfo', [Math.round(hz) + 0.0001]); }
  async setMode(m: Mode) {
    const name = modeToFlrig(m, this.modes.length ? this.modes : [m]);
    if (!name) throw new Error(`This radio has no ${m} mode in FLRig`);
    this.hold(800); this.update({ mode: m });
    await this.call('rig.set_mode', [name]);
  }
  async setPtt(on: boolean) { await this.call('rig.set_ptt', [on ? 1 : 0]); this.update({ tx: on, ...(on ? {} : { poMeter: null, swrMeter: null }) }); }
  async setPower(w: number) { w = Math.max(1, Math.min(this.caps.maxPowerW, Math.round(w))); this.update({ powerW: w }); await this.call('rig.set_power', [w]); }
  async selectVfo(v: 'A' | 'B') { await this.call('rig.set_AB', [v]); this.update({ vfo: v }); }
  async swapVfo() { await this.call('rig.swap'); }
  async tune() { await this.call('rig.tune'); }
  async sendCw(text: string) { await this.call('rig.cwio_send', [text.toUpperCase()]); }
  async setKeySpeed(wpm: number) { await this.call('rig.cwio_set_wpm', [Math.round(wpm)]); this.update({ keySpeedWpm: Math.round(wpm) }); }
}
