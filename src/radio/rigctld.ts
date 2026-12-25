// Hamlib's rigctld over TCP (default port 4532): any radio Hamlib supports, on this computer or another one on the
// network (a Raspberry Pi by the radio, a remote station, a network Icom or Flex through Hamlib).
// Plain rigctld protocol: one command a line; a "get" answers with its value lines, a "set" with "RPRT 0" (or a
// negative error). f / F frequency, m / M mode and passband, t / T PTT, v VFO, l / L levels (RFPOWER 0–1, STRENGTH dB
// over S9, RFPOWER_METER, SWR, KEYSPD), b send Morse, \stop_morse.
import { emptyState, type Mode, type Radio, type RadioCapabilities, type RadioState, type Transport } from './types';

const TO_HAMLIB: Partial<Record<Mode, string>> = {
  LSB: 'LSB', USB: 'USB', CW: 'CW', 'CW-R': 'CWR', AM: 'AM', FM: 'FM', 'DATA-U': 'PKTUSB', 'DATA-L': 'PKTLSB', RTTY: 'RTTY', 'RTTY-R': 'RTTYR',
};
const FROM_HAMLIB: Record<string, Mode> = {
  LSB: 'LSB', USB: 'USB', CW: 'CW', CWR: 'CW-R', AM: 'AM', SAM: 'AM', FM: 'FM', WFM: 'FM', PKTUSB: 'DATA-U', PKTLSB: 'DATA-L', PKTFM: 'FM',
  RTTY: 'RTTY', RTTYR: 'RTTY-R',
};

/** Hamlib STRENGTH (dB relative to S9) → an S-meter label and a 0–1 bar. */
export function strengthLabel(db: number): { label: string; frac: number } {
  if (db <= 0) { const s = Math.max(0, Math.min(9, Math.round(9 + db / 6))); return { label: `S${s}`, frac: Math.max(0, (54 + db) / 114) }; }
  return { label: `S9+${Math.min(60, Math.round(db / 5) * 5)}`, frac: Math.min(1, (54 + db) / 114) };
}

export interface RigctldOptions { maxW?: number; pollMs?: number; name?: string }

/** One command at a time over a line-based link. */
class LineLink {
  private buf = '';
  private lines: string[] = [];
  private waiter: (() => void) | null = null;
  private chain: Promise<unknown> = Promise.resolve();
  onLog: ((dir: 'tx' | 'rx', t: string) => void) | null = null;
  timeoutMs = 1500;
  constructor(private t: Transport) {
    t.onData = (chunk) => {
      this.buf += new TextDecoder().decode(chunk);
      let i;
      while ((i = this.buf.indexOf('\n')) >= 0) { const l = this.buf.slice(0, i).replace(/\r$/, ''); this.buf = this.buf.slice(i + 1); this.lines.push(l); this.onLog?.('rx', l); }
      const w = this.waiter; this.waiter = null; w?.();
    };
  }
  private async line(deadline: number): Promise<string> {
    while (!this.lines.length) {
      const left = deadline - Date.now();
      if (left <= 0) throw new Error('rigctld didn\'t answer');
      await new Promise<void>((r) => { this.waiter = r; setTimeout(r, Math.min(left, 200)); });
    }
    return this.lines.shift()!;
  }
  /** Send a command; read `n` value lines (a "RPRT -x" instead means an error). Set commands: n = 0 reads the RPRT. */
  cmd(text: string, n: number): Promise<string[]> {
    const run = this.chain.then(async () => {
      this.lines = [];
      this.onLog?.('tx', text);
      await this.t.write(new TextEncoder().encode(`${text}\n`));
      const deadline = Date.now() + this.timeoutMs;
      const first = await this.line(deadline);
      if (first.startsWith('RPRT')) {
        const code = Number(first.slice(5));
        if (code !== 0) throw new Error(`rigctld: ${text} → error ${code}`);
        return [];
      }
      const out = [first];
      while (out.length < n) out.push(await this.line(deadline));
      return out;
    });
    this.chain = run.catch(() => undefined);
    return run;
  }
}

export class RigctldRadio implements Radio {
  readonly caps: RadioCapabilities;
  state: RadioState = emptyState();
  onState: ((s: RadioState) => void) | null = null;
  onLog: ((dir: 'tx' | 'rx' | 'info' | 'err', text: string) => void) | null = null;
  private link: LineLink;
  private polling = false;
  private holdUntil = 0;
  private misses = 0;
  private maxW: number;
  private pollMs: number;
  private canMeter = true;
  private canStrength = true;

  constructor(private transport: Transport, opts: RigctldOptions = {}) {
    this.maxW = opts.maxW ?? 100;
    this.pollMs = opts.pollMs ?? 300;
    this.caps = { modes: ['LSB', 'USB', 'CW', 'CW-R', 'AM', 'FM', 'DATA-U', 'DATA-L', 'RTTY'], maxPowerW: this.maxW, minPowerW: 1, hasTuner: true, hasCwTextSend: true };
    this.link = new LineLink(transport);
    this.link.onLog = (d, t) => this.onLog?.(d, t);
    transport.onClose = () => { this.polling = false; this.update({ connected: false }); this.onLog?.('err', 'rigctld connection closed'); };
  }
  private update(p: Partial<RadioState>) { Object.assign(this.state, p); this.onState?.({ ...this.state }); }
  private hold(ms = 400) { this.holdUntil = performance.now() + ms; }

  async connect(): Promise<void> {
    await this.transport.open();
    let f = 0;
    try { f = Number((await this.link.cmd('f', 1))[0]); } catch (e) { await this.transport.close(); throw new Error(`No answer from rigctld at ${this.transport.label}: is rigctld running with your radio? (${(e as Error).message})`); }
    let model = 'Hamlib radio';
    try {
      const info = await this.link.cmd('\\get_info', 1);
      if (info[0] && !/^RPRT/.test(info[0])) model = info[0].trim() || model;
    } catch { /* older rigctld */ }
    this.update({ connected: true, model: `${model} (rigctld)`, freqHz: f });
    try { await this.readMode(); } catch { /* ignore */ }
    try { await this.readPower(); } catch { /* ignore */ }
    this.polling = true;
    void this.pollLoop();
  }
  private async readMode() {
    const [m] = await this.link.cmd('m', 2);
    this.update({ mode: FROM_HAMLIB[m?.trim()] ?? 'OTHER' });
  }
  async readPower() {
    const [v] = await this.link.cmd('l RFPOWER', 1);
    const w = Number(v) * this.maxW;
    if (Number.isFinite(w)) this.update({ powerW: Math.round(w) });
  }
  private async pollLoop() {
    let n = 0;
    while (this.polling) {
      const t0 = performance.now();
      if (t0 >= this.holdUntil) {
        try {
          const f = Number((await this.link.cmd('f', 1))[0]);
          if (f > 0) this.update({ freqHz: f });
          if (n % 3 === 0) await this.readMode();
          const tx = (await this.link.cmd('t', 1))[0]?.trim() === '1';
          if (tx !== this.state.tx) this.update({ tx });
          if (tx && this.canMeter) {
            try {
              const po = Number((await this.link.cmd('l RFPOWER_METER', 1))[0]);
              const swr = Number((await this.link.cmd('l SWR', 1))[0]);
              this.update({ poMeter: Number.isFinite(po) ? Math.min(1, po) : null, swrMeter: Number.isFinite(swr) ? Math.min(1, (swr - 1) / 4) : null, swrLabel: Number.isFinite(swr) ? swr.toFixed(1) : '' });
            } catch { this.canMeter = false; }
          } else if (!tx && this.canStrength) {
            try { const s = strengthLabel(Number((await this.link.cmd('l STRENGTH', 1))[0])); this.update({ sMeter: s.frac, sLabel: s.label }); } catch { this.canStrength = false; }
          }
          if (n % 15 === 7 && !tx) await this.readPower().catch(() => undefined);
          this.misses = 0;
        } catch (e) { if (++this.misses === 3) this.onLog?.('err', (e as Error).message); }
      }
      n++;
      await new Promise((r) => setTimeout(r, Math.max(30, (this.misses >= 3 ? 2000 : this.pollMs) - (performance.now() - t0))));
    }
  }
  async disconnect() {
    this.polling = false;
    try { if (this.state.tx) await this.link.cmd('T 0', 0); } catch { /* ignore */ }
    await this.transport.close();
    this.update({ connected: false, tx: false });
  }
  async setFrequency(hz: number) { this.hold(); this.update({ freqHz: Math.round(hz) }); await this.link.cmd(`F ${Math.round(hz)}`, 0); }
  async setMode(m: Mode) {
    const h = TO_HAMLIB[m];
    if (!h) throw new Error(`Mode ${m} isn't available through rigctld`);
    this.hold(800); this.update({ mode: m });
    await this.link.cmd(`M ${h} 0`, 0); // passband 0: the radio's default for the mode
  }
  async setPtt(on: boolean) { await this.link.cmd(`T ${on ? 1 : 0}`, 0); this.update({ tx: on, ...(on ? {} : { poMeter: null, swrMeter: null }) }); }
  async setPower(w: number) {
    w = Math.max(1, Math.min(this.maxW, Math.round(w)));
    this.update({ powerW: w });
    await this.link.cmd(`L RFPOWER ${(w / this.maxW).toFixed(3)}`, 0);
  }
  async selectVfo(v: 'A' | 'B') { await this.link.cmd(`V VFO${v}`, 0); this.update({ vfo: v }); }
  async swapVfo() { await this.link.cmd('G XCHG', 0); }
  async tune() { await this.link.cmd('G TUNE', 0); }
  async sendCw(text: string) { await this.link.cmd(`b ${text.toUpperCase().replace(/[^A-Z0-9 /?.,=+\-@]/g, '')}`, 0); }
  stopCw() { void this.link.cmd('\\stop_morse', 0).catch(() => undefined); }
  async setKeySpeed(wpm: number) { await this.link.cmd(`L KEYSPD ${Math.round(wpm)}`, 0); this.update({ keySpeedWpm: Math.round(wpm) }); }
}
