// fldigi bridge: drive a running fldigi over its XML-RPC server (port 7362 by default), so every fldigi mode
// (MFSK, DominoEX, THOR, Throb, MT63, the Hell variants, Contestia, Olivia, PSK and RTTY variants…) can be used from
// DitDahDeck's Digital screen. fldigi owns the audio (point it at the radio's sound card); DitDahDeck shows the text,
// sends what you type, picks the mode and the carrier, and, unless fldigi keys the radio itself, keys the radio
// whenever fldigi says it's transmitting.
import type { Transport } from '../radio/types';
import { XmlRpcClient, type XmlValue } from './xmlrpc';

export const FLDIGI_PORT = 7362;

/** fldigi's rx.get_data answers base64 bytes; decode them to text (fldigi's own text is Latin-1/UTF-8 bytes). */
export function decodeRxData(v: XmlValue): string {
  if (typeof v !== 'string' || !v) return '';
  let bin: string;
  try { bin = atob(v.replace(/\s+/g, '')); } catch { return v; } // some builds answer plain text
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { return bin; }
}

export interface FldigiOptions {
  /** Key the radio from DitDahDeck while fldigi transmits (when fldigi has no rig control of its own). */
  keyRadio: boolean;
  pollMs?: number;
}

export class FldigiBridge {
  onText: ((t: string) => void) | null = null;
  /** Called when fldigi starts or stops transmitting. */
  onTx: ((tx: boolean) => void) | null = null;
  onLog: ((dir: 'info' | 'err', t: string) => void) | null = null;
  version = '';
  modems: string[] = [];
  modem = '';
  carrier = 1500;
  quality = 0;
  tx = false;
  connected = false;
  private rpc: XmlRpcClient;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private misses = 0;

  constructor(transport: Transport, host: string, private opts: FldigiOptions) {
    this.rpc = new XmlRpcClient(transport, host);
  }

  call(method: string, params: XmlValue[] = []) { return this.rpc.call(method, params); }

  async connect(): Promise<void> {
    try {
      this.version = String(await this.call('fldigi.version'));
    } catch (e) {
      throw new Error(`No answer from fldigi (${(e as Error).message}). Start fldigi first; its XML-RPC server listens on port ${FLDIGI_PORT} unless you changed it.`);
    }
    const names = await this.call('modem.get_names');
    this.modems = Array.isArray(names) ? names.map(String).filter((n) => n && n !== 'NULL' && n !== 'SSB' && n !== 'WWV' && n !== 'ANALYSIS' && n !== 'FMT') : [];
    this.modem = String(await this.call('modem.get_name'));
    this.carrier = Number(await this.call('modem.get_carrier')) || this.carrier;
    await this.call('rx.get_data').catch(() => ''); // throw away what was already received
    this.connected = true;
    this.onLog?.('info', `fldigi ${this.version}: ${this.modems.length} modes, now ${this.modem}`);
    this.poll();
  }

  private poll() {
    if (!this.connected) return;
    const t0 = Date.now();
    void (async () => {
      try {
        const st = String(await this.call('main.get_trx_state'));
        const tx = st === 'TX' || st === 'TUNE';
        if (tx !== this.tx) { this.tx = tx; this.onTx?.(tx); }
        const txt = decodeRxData(await this.call('rx.get_data'));
        if (txt) this.onText?.(txt);
        if (!tx) {
          this.quality = (Number(await this.call('modem.get_quality')) || 0) / 100;
          const c = Number(await this.call('modem.get_carrier'));
          if (c) this.carrier = c;
          const m = String(await this.call('modem.get_name'));
          if (m) this.modem = m;
        }
        this.misses = 0;
      } catch (e) {
        if (++this.misses === 3) this.onLog?.('err', `fldigi: ${(e as Error).message}`);
        if (this.misses >= 10) { this.disconnect(); this.onLog?.('err', 'fldigi stopped answering'); return; }
      }
      const every = this.tx ? 200 : (this.opts.pollMs ?? 500);
      this.timer = setTimeout(() => this.poll(), Math.max(50, every - (Date.now() - t0)));
    })();
  }

  disconnect() {
    this.connected = false;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    if (this.tx) { this.tx = false; this.onTx?.(false); }
    void this.rpc.close().catch(() => undefined);
  }

  get keysRadio() { return this.opts.keyRadio; }

  async setModem(name: string) { await this.call('modem.set_by_name', [name]); this.modem = name; }
  async setCarrier(hz: number) { this.carrier = Math.round(hz); await this.call('modem.set_carrier', [this.carrier]); }

  /** Send text: fldigi transmits it and goes back to receive at the end (its ^r). */
  async send(text: string) {
    await this.call('text.clear_tx');
    await this.call('text.add_tx', [`${text}^r`]);
    await this.call('main.tx');
  }
  /** Stop now (drops what's left to send). */
  async abort() { await this.call('main.abort'); await this.call('main.rx').catch(() => undefined); }
}
