// N1MM Logger+'s UDP broadcasts, so programs that listen for them (score reporters, rotator and amplifier
// controllers, packet and skimmer tools) work with DitDahDeck: <contactinfo> for each QSO logged and <RadioInfo>
// for the radio's frequency and mode. Port 12060 by default, as N1MM's.
import { bandOf } from '../bands';
import type { Qso } from '../log/qso';
import { wpxPrefix } from '../contest/wpx';

const x = (s: string | number | undefined | null) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]!);
/** N1MM's frequency unit: tens of hertz (14025.00 kHz → 1402500). */
const tens = (hz: number) => Math.round(hz / 10);
/** N1MM's band: MHz of the band's bottom (3.5, 7, 14…). */
const bandMhz = (hz: number) => { const b = bandOf(hz); return b ? String(+(b.lo / 1e6).toFixed(3)).replace(/\.0+$/, '') : String(+(hz / 1e6).toFixed(0)); };

export interface N1mmExtra { contestName: string; points?: number; isMult?: boolean; isRun?: boolean; station: string; continent?: string; countryPrefix?: string }

export function contactInfoXml(q: Qso, e: N1mmExtra): string {
  const t = q.timeOn.slice(0, 19).replace('T', ' ');
  const mode = q.mode === 'SSB' ? (q.submode || 'USB') : q.mode;
  const f = tens(q.freqHz);
  const nr = (v: string | undefined) => (v && /^\d+$/.test(v.trim()) ? String(Number(v)) : '0');
  const exch = (q.srx ?? '').trim();
  return `<?xml version="1.0" encoding="utf-8"?>
<contactinfo>
  <app>DitDahDeck</app>
  <contestname>${x(e.contestName || 'DX')}</contestname>
  <contestnr>1</contestnr>
  <timestamp>${x(t)}</timestamp>
  <mycall>${x(q.myCall)}</mycall>
  <band>${bandMhz(q.freqHz)}</band>
  <rxfreq>${f}</rxfreq>
  <txfreq>${f}</txfreq>
  <operator>${x(q.myCall)}</operator>
  <mode>${x(mode)}</mode>
  <call>${x(q.call)}</call>
  <countryprefix>${x(e.countryPrefix)}</countryprefix>
  <wpxprefix>${x(wpxPrefix(q.call))}</wpxprefix>
  <stationprefix>${x(q.myCall)}</stationprefix>
  <continent>${x(e.continent)}</continent>
  <snt>${x(q.rstSent)}</snt>
  <sntnr>${nr(q.stx)}</sntnr>
  <rcv>${x(q.rstRcvd)}</rcv>
  <rcvnr>${nr(exch.split(/\s+/)[0])}</rcvnr>
  <gridsquare>${x(q.grid)}</gridsquare>
  <exchange1>${x(exch)}</exchange1>
  <section></section>
  <comment>${x(q.comment)}</comment>
  <qth>${x(q.qth)}</qth>
  <name>${x(q.name)}</name>
  <power>${x(q.powerW)}</power>
  <misctext></misctext>
  <zone>${q.cqz ?? 0}</zone>
  <prec></prec>
  <ck>0</ck>
  <ismultiplier1>${e.isMult ? 1 : 0}</ismultiplier1>
  <ismultiplier2>0</ismultiplier2>
  <ismultiplier3>0</ismultiplier3>
  <points>${e.points ?? 1}</points>
  <radionr>1</radionr>
  <run1run2>1</run1run2>
  <RoverLocation></RoverLocation>
  <RadioInterfaced>1</RadioInterfaced>
  <NetworkedCompNr>0</NetworkedCompNr>
  <IsOriginal>True</IsOriginal>
  <NetBiosName></NetBiosName>
  <IsRunQSO>${e.isRun ? 1 : 0}</IsRunQSO>
  <StationName>${x(e.station)}</StationName>
  <ID>${x(q.id.replace(/[^A-Za-z0-9]/g, '').slice(0, 32))}</ID>
  <IsClaimedQso>True</IsClaimedQso>
</contactinfo>`;
}

export interface RadioNow { freqHz: number; mode: string; tx: boolean; call: string; station: string; radioName: string; connected: boolean; running: boolean }
export function radioInfoXml(r: RadioNow): string {
  const f = tens(r.freqHz);
  return `<?xml version="1.0" encoding="utf-8"?>
<RadioInfo>
  <app>DitDahDeck</app>
  <StationName>${x(r.station)}</StationName>
  <RadioNr>1</RadioNr>
  <Freq>${f}</Freq>
  <TXFreq>${f}</TXFreq>
  <Mode>${x(r.mode)}</Mode>
  <OpCall>${x(r.call)}</OpCall>
  <IsRunning>${r.running ? 'True' : 'False'}</IsRunning>
  <FocusEntry>0</FocusEntry>
  <EntryWindowHwnd>0</EntryWindowHwnd>
  <Antenna>0</Antenna>
  <Rotors></Rotors>
  <FocusRadioNr>1</FocusRadioNr>
  <IsStereo>False</IsStereo>
  <IsSplit>False</IsSplit>
  <ActiveRadioNr>1</ActiveRadioNr>
  <IsTransmitting>${r.tx ? 'True' : 'False'}</IsTransmitting>
  <FunctionKeyCaption></FunctionKeyCaption>
  <RadioName>${x(r.radioName)}</RadioName>
  <AuxAntSelected>-1</AuxAntSelected>
  <AuxAntSelectedName></AuxAntSelectedName>
  <IsConnected>${r.connected ? 'True' : 'False'}</IsConnected>
</RadioInfo>`;
}

/** Sends N1MM-style messages when it's turned on (Settings → Logging → Logging over UDP). */
export class N1mmBroadcaster {
  private lastRadio = '';
  private lastRadioAt = 0;
  constructor(private cfg: () => { enabled: boolean; host: string; port: number; radio: boolean }, private send: (host: string, port: number, data: Uint8Array) => Promise<void> | void) {}
  private out(xml: string) {
    const c = this.cfg();
    if (!c.enabled) return;
    try { void Promise.resolve(this.send(c.host || '127.0.0.1', c.port || 12060, new TextEncoder().encode(xml))).catch(() => undefined); } catch { /* no UDP here */ }
  }
  contact(q: Qso, e: N1mmExtra) { this.out(contactInfoXml(q, e)); }
  /** Radio state: when it changes, and every 10 s anyway (listeners expect a heartbeat). */
  radio(r: RadioNow) {
    if (!this.cfg().radio) return;
    const xml = radioInfoXml(r);
    if (xml === this.lastRadio && Date.now() - this.lastRadioAt < 10_000) return;
    this.lastRadio = xml; this.lastRadioAt = Date.now();
    this.out(xml);
  }
}
