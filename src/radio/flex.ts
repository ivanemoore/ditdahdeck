// FlexRadio 6000 / 8000 series (and the Aurora) over the radio's own network API: TCP port 4992 on the radio.
// The protocol (FlexRadio's SmartSDR API, as FlexLib uses it):
//  - On connect the radio sends "V<version>" and "H<handle>", then status lines.
//  - Commands are "C<seq>|<command>", answered "R<seq>|<hex result>|<message>" (0 = OK).
//  - Status lines are "S<handle>|<object> key=value …" after "sub <object> all":
//    "slice 0 RF_frequency=14.074000 mode=DIGU tx=1 active=1 in_use=1", "transmit rfpower=50 …",
//    "interlock state=TRANSMITTING|READY|…".
//  - DitDahDeck works the slice that transmits (tx=1; else the active one): "slice tune <n> <MHz>",
//    "slice set <n> mode=USB|LSB|CW|AM|FM|DIGU|DIGL|RTTY", "xmit 1|0", "transmit set rfpower=<0–100>",
//    "atu start", "cwx send \"text\"" (spaces sent as 0x7F), "cwx wpm <n>", "cwx clear".
// Meters come over VITA-49 UDP, which isn't used here, so there's no S-meter. Audio goes through DAX (SmartSDR's
// audio streams) or an interface on the radio's rear jacks; the network API doesn't carry it.
import { emptyState, type Mode, type Radio, type RadioCapabilities, type RadioState, type RigControl, type Transport } from './types';

export const FLEX_PORT = 4992;

const TO_FLEX: Partial<Record<Mode, string>> = { LSB: 'LSB', USB: 'USB', CW: 'CW', 'CW-R': 'CW', AM: 'AM', FM: 'FM', 'DATA-U': 'DIGU', 'DATA-L': 'DIGL', RTTY: 'RTTY', 'RTTY-R': 'RTTY' };
const FROM_FLEX: Record<string, Mode> = { LSB: 'LSB', USB: 'USB', CW: 'CW', AM: 'AM', SAM: 'AM', FM: 'FM', NFM: 'FM', DFM: 'FM', DIGU: 'DATA-U', DIGL: 'DATA-L', RTTY: 'RTTY' };

/** "key=value key2=value2" → a map (values may not contain spaces in the fields used here). */
export function parseKv(s: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of s.trim().split(/\s+/)) { const i = part.indexOf('='); if (i > 0) out[part.slice(0, i)] = part.slice(i + 1); }
  return out;
}

interface Slice { id: number; freqHz: number; mode: string; tx: boolean; active: boolean; inUse: boolean }

export class FlexRadio implements Radio {
  readonly caps: RadioCapabilities;
  state: RadioState = emptyState();
  onState: ((s: RadioState) => void) | null = null;
  onLog: ((dir: 'tx' | 'rx' | 'info' | 'err', text: string) => void) | null = null;
  private buf = '';
  private seq = 1;
  private pending = new Map<number, { resolve: (m: string) => void; reject: (e: Error) => void; timer: ReturnType<typeof setTimeout> }>();
  private slices = new Map<number, Slice>();
  private handle = '';
  private version = '';
  private model = 'FlexRadio';
  private gotHandle: (() => void) | null = null;
  private holdUntil = 0;
  private maxW: number;

  constructor(private transport: Transport, opts: { maxW?: number } = {}) {
    this.maxW = opts.maxW ?? 100;
    this.caps = { modes: ['LSB', 'USB', 'CW', 'AM', 'FM', 'DATA-U', 'DATA-L', 'RTTY'], maxPowerW: this.maxW, minPowerW: 0, hasTuner: true, hasCwTextSend: true };
    transport.onData = (chunk) => this.feed(new TextDecoder().decode(chunk));
    transport.onClose = () => { this.update({ connected: false }); this.onLog?.('err', 'FlexRadio connection closed'); for (const p of this.pending.values()) p.reject(new Error('closed')); this.pending.clear(); };
  }
  private update(p: Partial<RadioState>) { Object.assign(this.state, p); this.onState?.({ ...this.state }); }

  private feed(text: string) {
    this.buf += text;
    let i;
    while ((i = this.buf.indexOf('\n')) >= 0) {
      const line = this.buf.slice(0, i).replace(/\r$/, '');
      this.buf = this.buf.slice(i + 1);
      if (line) this.line(line);
    }
  }

  private line(l: string) {
    const kind = l[0];
    if (kind === 'V') { this.version = l.slice(1); return; }
    if (kind === 'H') { this.handle = l.slice(1); this.gotHandle?.(); return; }
    if (kind === 'R') {
      const [seqS, code, msg = ''] = l.slice(1).split('|');
      const p = this.pending.get(Number(seqS));
      if (!p) return;
      this.pending.delete(Number(seqS)); clearTimeout(p.timer);
      if (parseInt(code, 16) === 0) p.resolve(msg); else p.reject(new Error(`FlexRadio: error ${code}${msg ? ` (${msg})` : ''}`));
      return;
    }
    if (kind === 'S') {
      this.onLog?.('rx', l);
      const body = l.slice(l.indexOf('|') + 1);
      this.status(body);
    }
  }

  private status(body: string) {
    const sp = body.indexOf(' ');
    const obj = sp < 0 ? body : body.slice(0, sp), rest = sp < 0 ? '' : body.slice(sp + 1);
    if (obj === 'slice') {
      const m = /^(\d+)\s*(.*)$/.exec(rest);
      if (!m) return;
      const id = Number(m[1]), kv = parseKv(m[2]);
      const s = this.slices.get(id) ?? { id, freqHz: 0, mode: 'USB', tx: false, active: false, inUse: true };
      if (kv.RF_frequency) s.freqHz = Math.round(parseFloat(kv.RF_frequency) * 1e6);
      if (kv.mode) s.mode = kv.mode;
      if (kv.tx !== undefined) s.tx = kv.tx === '1';
      if (kv.active !== undefined) s.active = kv.active === '1';
      if (kv.in_use !== undefined) s.inUse = kv.in_use === '1';
      this.slices.set(id, s);
      if (!s.inUse) this.slices.delete(id);
      this.publish();
    } else if (obj === 'transmit') {
      const kv = parseKv(rest);
      if (kv.rfpower !== undefined) this.update({ powerW: Math.round((Number(kv.rfpower) / 100) * this.maxW) });
    } else if (obj === 'interlock') {
      const kv = parseKv(rest);
      if (kv.state) this.update({ tx: kv.state === 'TRANSMITTING' || kv.state === 'TX_REQUESTED' });
    } else if (obj === 'radio') {
      const kv = parseKv(rest);
      if (kv.model) this.model = kv.model.replace(/_/g, ' ');
      if (kv.callsign || kv.model) this.update({ model: `FlexRadio ${this.model.replace(/^FLEX-?/i, 'FLEX-')}` });
    }
  }

  /** The slice DitDahDeck works: the transmit slice, else the active one, else the first. */
  private slice(): Slice | undefined {
    const all = [...this.slices.values()].sort((a, b) => a.id - b.id);
    return all.find((s) => s.tx) ?? all.find((s) => s.active) ?? all[0];
  }
  private publish() {
    const s = this.slice();
    if (!s || performance.now() < this.holdUntil) return;
    this.update({ freqHz: s.freqHz, mode: FROM_FLEX[s.mode] ?? 'OTHER', vfo: 'A' });
  }

  private cmd(text: string, timeoutMs = 3000): Promise<string> {
    const n = this.seq++;
    this.onLog?.('tx', text);
    return new Promise<string>((resolve, reject) => {
      const timer = setTimeout(() => { this.pending.delete(n); reject(new Error(`FlexRadio didn't answer "${text}"`)); }, timeoutMs);
      this.pending.set(n, { resolve, reject, timer });
      void this.transport.write(new TextEncoder().encode(`C${n}|${text}\n`)).catch((e) => { clearTimeout(timer); this.pending.delete(n); reject(e as Error); });
    });
  }

  async connect(): Promise<void> {
    await this.transport.open();
    this.onLog?.('info', `Opened ${this.transport.label}`);
    if (!this.handle) {
      const ok = await new Promise<boolean>((r) => { this.gotHandle = () => r(true); setTimeout(() => r(false), 4000); });
      this.gotHandle = null;
      if (!ok) { await this.transport.close(); throw new Error(`No answer from a FlexRadio at ${this.transport.label}. Check the radio's address (SmartSDR shows it) and that it's on.`); }
    }
    for (const s of ['sub radio all', 'sub slice all', 'sub tx all']) { try { await this.cmd(s); } catch (e) { this.onLog?.('err', (e as Error).message); } }
    try { await this.cmd('sub interlock all'); } catch { /* older firmware: interlock comes with radio */ }
    if (!this.slices.size) this.onLog?.('info', 'The FlexRadio has no slice open yet: open one in SmartSDR (or on the radio\'s front panel).');
    this.update({ connected: true, model: this.state.model === '—' ? `FlexRadio${this.version ? ` (v${this.version})` : ''}` : this.state.model });
    this.publish();
  }

  async disconnect(): Promise<void> {
    try { if (this.state.tx) await this.cmd('xmit 0'); } catch { /* ignore */ }
    await this.transport.close();
    this.update({ connected: false, tx: false });
  }

  private need(): Slice {
    const s = this.slice();
    if (!s) throw new Error('No slice open on the FlexRadio: open one in SmartSDR');
    return s;
  }

  async setFrequency(hz: number): Promise<void> {
    const s = this.need();
    hz = Math.round(hz);
    this.holdUntil = performance.now() + 500;
    s.freqHz = hz;
    this.update({ freqHz: hz });
    await this.cmd(`slice tune ${s.id} ${(hz / 1e6).toFixed(6)}`);
  }

  async setMode(m: Mode): Promise<void> {
    const s = this.need();
    const f = TO_FLEX[m];
    if (!f) throw new Error(`Mode ${m} isn't available on the FlexRadio`);
    this.holdUntil = performance.now() + 500;
    s.mode = f;
    this.update({ mode: m });
    await this.cmd(`slice set ${s.id} mode=${f}`);
  }

  async setPtt(on: boolean): Promise<void> {
    await this.cmd(`xmit ${on ? 1 : 0}`);
    this.update({ tx: on });
  }

  async readPower(): Promise<void> { /* the radio reports power changes itself (transmit status) */ }

  async setPower(w: number): Promise<void> {
    w = Math.max(0, Math.min(this.maxW, Math.round(w)));
    this.update({ powerW: w });
    await this.cmd(`transmit set rfpower=${Math.round((w / this.maxW) * 100)}`);
  }

  async selectVfo(v: 'A' | 'B'): Promise<void> {
    if (v === 'B') this.onLog?.('info', 'FlexRadio: DitDahDeck works the transmit slice; open and pick other slices in SmartSDR.');
    this.update({ vfo: 'A' });
  }
  async swapVfo(): Promise<void> { this.onLog?.('info', 'FlexRadio: no A/B swap; use SmartSDR\'s slices.'); }

  async tune(): Promise<void> { await this.cmd('atu start'); }

  async setKeySpeed(wpm: number): Promise<void> {
    wpm = Math.round(Math.max(5, Math.min(100, wpm)));
    this.update({ keySpeedWpm: wpm });
    await this.cmd(`cwx wpm ${wpm}`);
  }

  async sendCw(text: string): Promise<void> {
    const clean = text.toUpperCase().replace(/[^A-Z0-9 /?.,=+\-@]/g, '').trim();
    if (!clean) return;
    await this.cmd(`cwx send "${clean.replace(/ /g, '\x7f')}"`);
  }
  stopCw() { void this.cmd('cwx clear').catch(() => undefined); }

  controls(): RigControl[] {
    return [{ id: 'tunecarrier', label: 'Tune carrier', kind: 'toggle', group: 'Transmit', hint: 'Low-power carrier for an external tuner' }];
  }
  private tuning = 0;
  async readControls(): Promise<Record<string, number>> { return { tunecarrier: this.tuning }; }
  async setControl(id: string, v: number): Promise<void> {
    if (id !== 'tunecarrier') throw new Error(`Unknown control ${id}`);
    await this.cmd(`transmit tune ${v ? 1 : 0}`);
    this.tuning = v ? 1 : 0;
  }
}
