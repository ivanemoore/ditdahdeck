// Sends WSJT-X style UDP: heartbeat, rig status, and logged QSOs (to PoLo or any WSJT-X-aware logger).
import { canSendUdp, udpSend } from '../platform';
import { toAdifRecord, adifHeader, type Qso } from '../log/qso';
import * as W from './wsjtx';

export interface UdpConfig {
  enabled: boolean;
  host: string;
  port: number;
  clientId: string;
  sendStatus: boolean;
  sendDecodes?: boolean;
}

export class WsjtxBroadcaster {
  private hb: ReturnType<typeof setInterval> | null = null;
  private lastStatus = '';
  private lastStatusAt = 0;
  onError: ((msg: string) => void) | null = null;

  constructor(private cfg: () => UdpConfig) {}

  private async send(pkt: Uint8Array) {
    const c = this.cfg();
    if (!c.enabled || !canSendUdp()) return;
    try { await udpSend(c.host, c.port, pkt); } catch (e) { this.onError?.((e as Error).message); }
  }

  start() {
    this.stop();
    const beat = () => this.send(W.heartbeat(this.cfg().clientId, '0.2.0'));
    void beat();
    this.hb = setInterval(beat, 15_000);
  }

  stop() {
    if (this.hb) { clearInterval(this.hb); this.hb = null; }
  }

  /** FT8/FT4 decodes for GridTracker-style tools. */
  decode(d: W.DecodeInfo) {
    const c = this.cfg();
    if (!c.enabled || !c.sendDecodes) return;
    void this.send(W.decode(c.clientId, d));
  }

  /** Rig status, sent on change (max 2/s) and at least every 15 s. */
  status(info: W.StatusInfo) {
    const c = this.cfg();
    if (!c.enabled || !(c.sendStatus || c.sendDecodes)) return;
    const key = JSON.stringify(info);
    const now = Date.now();
    if ((key === this.lastStatus && now - this.lastStatusAt < 15_000) || now - this.lastStatusAt < 500) return;
    this.lastStatus = key;
    this.lastStatusAt = now;
    void this.send(W.status(c.clientId, info));
  }

  /** Log a QSO exactly like WSJT-X does: a "QSO Logged" message followed by "Logged ADIF". */
  async logQso(q: Qso) {
    const c = this.cfg();
    const t = new Date(q.timeOn);
    const comment = [q.theirSig && q.theirRef ? `${q.theirSig} ${q.theirRef}` : '', q.comment ?? ''].filter(Boolean).join(' ');
    await this.send(W.qsoLogged(c.clientId, {
      timeOff: t, timeOn: t, dxCall: q.call, dxGrid: q.grid ?? '', txHz: q.freqHz,
      mode: q.mode, rstSent: q.rstSent, rstRcvd: q.rstRcvd, txPower: q.powerW ? String(q.powerW) : '',
      comments: comment, name: q.name ?? '', operatorCall: q.myCall, myCall: q.myCall, myGrid: q.myGrid ?? '',
      exchSent: '', exchRcvd: '', propMode: '',
    }));
    await this.send(W.loggedAdif(c.clientId, adifHeader() + toAdifRecord(q)));
  }
}
