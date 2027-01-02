// FT8 message parsing and a WSJT-X-style QSO sequencer (pure logic, no audio).
// XCH / RXCH: a contest exchange, the RTTY Roundup message ("K7STY YO2RR 579 0013", "YO2RR K7STY R 589 AZ"): an RST
// and a serial number or a state/province, as WSJT-X's RTTY Roundup mode and MSHV's contest exchange send it.
export type Kind = 'CQ' | 'GRID' | 'CALLS' | 'REPORT' | 'RREPORT' | 'XCH' | 'RXCH' | 'RRR' | 'RR73' | '73' | 'OTHER';

export interface Parsed {
  raw: string;
  kind: Kind;
  to?: string;        // first callsign (or "CQ")
  from?: string;      // sender
  grid?: string;
  report?: number;    // dB in REPORT / RREPORT
  cqMod?: string;     // e.g. POTA, DX, NA
  /** Contest exchange (XCH / RXCH): their RST (579) and exchange (a serial number without its zeros, or a state). */
  rst?: string;
  exch?: string;
  /** A DXpedition (Fox) message carries two: "K7STY RR73; W6CZ <W1AW/5AR> -10". Both parts, in order. */
  parts?: Parsed[];
}

const strip = (c: string) => c.replace(/^<|>$/g, '');
export const isGrid = (s: string) => /^[A-R]{2}[0-9]{2}$/.test(s) && s !== 'RR73';
const isCall = (s: string) => /^<?[A-Z0-9/]{3,}>?$/.test(s) && /\d/.test(s);

/**
 * Read a decoded message. A DXpedition-style message answers two stations at once,
 * "K7STY RR73; W6CZ <W1AW/5AR> -10": RR73 to K7STY and a report to W6CZ, both from W1AW/5AR. Given `me`, the part
 * addressed to me is returned (otherwise the first); `parts` has both.
 */
export function parse(msg: string, me?: string): Parsed {
  const raw0 = msg.trim().replace(/\s+/g, ' ');
  const semi = raw0.indexOf(';');
  if (semi > 0) {
    const a = raw0.slice(0, semi).trim().toUpperCase().split(' '), b = raw0.slice(semi + 1).trim().toUpperCase().split(' ');
    // "A RR73; B <FOX> rpt": the sender is the call in the second part.
    if (a.length === 2 && b.length >= 2) {
      const from = strip(b[1]);
      const p1: Parsed = { ...parseOne(`${a[0]} ${b[1]} ${a[1]}`), raw: raw0, from };
      const p2: Parsed = { ...parseOne(b.join(' ')), raw: raw0, from };
      const parts = [p1, p2];
      const M = me?.toUpperCase();
      return { ...(parts.find((p) => M && p.to === M) ?? p1), parts };
    }
  }
  return parseOne(raw0);
}

function parseOne(msg: string): Parsed {
  const raw = msg;
  // "TU; W9XYZ K1ABC R 589 MA": the runner thanking the last station as it answers the next.
  const t = raw.toUpperCase().replace(/^TU;\s*/, '').split(' ');
  if (t[0] === 'CQ') {
    let i = 1, cqMod: string | undefined;
    if (t.length >= 3 && !isCall(t[1]) && (/^[A-Z]{1,4}$/.test(t[1]) || /^\d{3}$/.test(t[1]))) { cqMod = t[1]; i = 2; }
    const from = t[i] ? strip(t[i]) : undefined;
    const grid = t[i + 1] && isGrid(t[i + 1]) ? t[i + 1] : undefined;
    return { raw, kind: 'CQ', to: 'CQ', from, grid, cqMod };
  }
  if (t.length < 2) return { raw, kind: 'OTHER' };
  const to = strip(t[0]), from = strip(t[1]), x = t[2];
  if (x === undefined) return { raw, kind: 'CALLS', to, from };
  if (x === 'RR73') return { raw, kind: 'RR73', to, from };
  if (x === 'RRR') return { raw, kind: 'RRR', to, from };
  if (x === '73') return { raw, kind: '73', to, from };
  if (/^[+-]\d{2}$/.test(x)) return { raw, kind: 'REPORT', to, from, report: Number(x) };
  if (/^R[+-]\d{2}$/.test(x)) return { raw, kind: 'RREPORT', to, from, report: Number(x.slice(1)) };
  if (isGrid(x)) return { raw, kind: 'GRID', to, from, grid: x };
  // Contest exchange: [R] 5x9 serial-or-state.
  { const r = x === 'R' ? 1 : 0, rst = t[2 + r], ex = t[3 + r];
    if (rst && ex && t.length === 4 + r && /^5[2-9]9$/.test(rst) && /^(\d{1,4}|[A-Z]{2,3})$/.test(ex))
      return { raw, kind: r ? 'RXCH' : 'XCH', to, from, rst, exch: /^\d+$/.test(ex) ? String(Number(ex)) : ex }; }
  return { raw, kind: 'OTHER', to, from };
}

export const fmtReport = (snr: number) => {
  const n = Math.max(-30, Math.min(49, Math.round(snr)));
  return `${n < 0 ? '-' : '+'}${String(Math.abs(n)).padStart(2, '0')}`;
};

/** What we're about to send. */
export type Stage = 'idle' | 'cq' | 'call' | 'report' | 'rreport' | 'rr73' | '73' | 'done';

export interface Qso {
  partner?: string;
  partnerGrid?: string;
  sentSnr?: number;      // their signal at our end (the report we send)
  rcvdReport?: number;   // the report they sent us
  stage: Stage;
  cqMode: boolean;       // we called CQ (vs answered someone)
  repeats: number;       // transmissions of the current stage without progress
  logReady: boolean;     // both reports exchanged → log it
  logged: boolean;
  rxFreq?: number;
  note?: string;
  /** Contest exchange: what they sent (RST and serial or state), and what we sent (our serial or state). */
  rcvdRst?: string;
  rcvdExch?: string;
  sentExch?: string;
}

export const newQso = (): Qso => ({ stage: 'idle', cqMode: false, repeats: 0, logReady: false, logged: false });

/** exch: in a contest with the RTTY Roundup exchange (PRO DIGI, RTTY Roundup), our serial number or state: the QSO
 *  sends "RST exchange" instead of a grid and a dB report. */
export interface Me { call: string; grid: string; cqMod?: string; exch?: string }
/** The RST sent in a contest exchange, from the signal-to-noise ratio: 529 (weakest) to 599. */
export const contestRst = (snr: number) => `5${Math.max(2, Math.min(9, Math.round((snr + 24) / 4) + 2))}9`;
const grid4 = (g: string) => g.slice(0, 4).toUpperCase();

/**
 * A call FT8's standard messages can carry in full: a base call of up to 6 letters and digits with its call-area
 * digit second or third (K7STY, W1AW, 3DA0XYZ isn't), optionally /P or /R. Others (W1AW/5AR, PJ4/K1ABC, VK9/W1ABC)
 * are "nonstandard": a message can carry one of them in plain text, and the other call only as a hash.
 */
export function isStdCall(raw: string): boolean {
  let c = raw.trim().toUpperCase().replace(/^<|>$/g, '');
  if (c.endsWith('/R') || c.endsWith('/P')) c = c.slice(0, -2);
  if (!/^[A-Z0-9]{3,6}$/.test(c)) return false;
  let area = -1;
  for (let i = c.length - 1; i >= 1; i--) if (/\d/.test(c[i])) { area = i; break; }
  if (area < 1 || area > 2) return false;
  const pre = c.slice(0, area), suf = c.slice(area + 1);
  return /[A-Z]/.test(pre) && /^[A-Z]{0,3}$/.test(suf);
}

/** The message to transmit for the current stage (null = nothing to send). */
export function txMessage(q: Qso, me: Me): string | null {
  const P = q.partner, M = me.call.toUpperCase();
  // A nonstandard call on either side: WSJT-X's forms, which fit in one FT8 message (the other call goes as a hash,
  // <K7STY>, which the other station's program fills in). Written plainly, "W1AW/5AR K7STY DM43" would go out as
  // 13 characters of free text: "W1AW/5AR K7ST".
  if (q.stage === 'cq' && !isStdCall(M)) return `CQ ${M}`;
  if (P && q.stage !== 'cq' && !isStdCall(M)) {
    switch (q.stage) {
      case 'call': return `<${P}> ${M}`;
      case 'report': return `${P} <${M}> ${fmtReport(q.sentSnr ?? -10)}`;
      case 'rreport': return `${P} <${M}> R${fmtReport(q.sentSnr ?? -10)}`;
      case 'rr73': return `<${P}> ${M} RR73`;
      case '73': return `<${P}> ${M} 73`;
      default: return null;
    }
  }
  if (P && q.stage !== 'cq' && !isStdCall(P)) {
    switch (q.stage) {
      case 'call': return `<${P}> ${M}`;
      case 'report': return `<${P}> ${M} ${fmtReport(q.sentSnr ?? -10)}`;
      case 'rreport': return `<${P}> ${M} R${fmtReport(q.sentSnr ?? -10)}`;
      case 'rr73': return `<${P}> ${M} RR73`;
      case '73': return `${P} <${M}> 73`;
      default: return null;
    }
  }
  // Contest exchange (both calls standard: the RTTY Roundup message has no room for a hash).
  const ex = q.sentExch ?? me.exch;
  if (ex && P && isStdCall(P) && isStdCall(M)) {
    switch (q.stage) {
      case 'call': case 'report': return `${P} ${M} ${contestRst(q.sentSnr ?? -10)} ${ex}`;
      case 'rreport': return `${P} ${M} R ${contestRst(q.sentSnr ?? -10)} ${ex}`;
      default: break;
    }
  }
  switch (q.stage) {
    case 'cq': return `CQ ${me.cqMod ? `${me.cqMod} ` : ''}${M} ${grid4(me.grid)}`.trim();
    case 'call': return `${P} ${M} ${grid4(me.grid)}`;
    case 'report': return `${P} ${M} ${fmtReport(q.sentSnr ?? -10)}`;
    case 'rreport': return `${P} ${M} R${fmtReport(q.sentSnr ?? -10)}`;
    case 'rr73': return `${P} ${M} RR73`;
    case '73': return `${P} ${M} 73`;
    default: return null;
  }
}

/** Start answering a station (click on its CQ or any of its messages). */
export function answer(p: Parsed, snr: number, freq: number, myCall = ''): Qso {
  const q = newQso();
  q.partner = p.from; q.partnerGrid = p.grid; q.sentSnr = snr; q.rxFreq = freq; q.stage = 'call';
  // If they were already calling us, pick up where they are, like WSJT-X does.
  if (myCall && p.to === myCall.toUpperCase()) {
    // Not cqMode: that means "go back to CQ when this QSO ends", which only a CQ run should do (the caller keeps it).
    if (p.kind === 'GRID' || p.kind === 'CALLS') q.stage = 'report';
    else if (p.kind === 'REPORT') { q.rcvdReport = p.report; q.stage = 'rreport'; }
    else if (p.kind === 'RREPORT') { q.rcvdReport = p.report; q.stage = 'rr73'; q.logReady = true; }
    else if (p.kind === 'XCH') { q.rcvdRst = p.rst; q.rcvdExch = p.exch; q.stage = 'rreport'; }
    else if (p.kind === 'RXCH') { q.rcvdRst = p.rst; q.rcvdExch = p.exch; q.stage = 'rr73'; q.logReady = true; }
  } else if (p.kind === 'REPORT' && !myCall) { q.rcvdReport = p.report; q.stage = 'rreport'; }
  return q;
}

export function callCq(): Qso { const q = newQso(); q.stage = 'cq'; q.cqMode = true; return q; }

/**
 * Feed one decoded message. Returns the updated QSO (same object if nothing relevant happened).
 * Only messages addressed to us (and, once in a QSO, from our partner) move the sequence.
 */
export function onDecode(q: Qso, p: Parsed, snr: number, freq: number, myCall: string): Qso {
  const me = myCall.toUpperCase();
  if (p.to !== me || !p.from) return q;
  if (q.partner && p.from !== q.partner) return q;
  // Calling CQ, only a new caller starts a QSO: a 73 / RR73 / RRR (or R-report) is the end of an earlier QSO arriving
  // late (the last station's 73 after our RR73), and taking it would end the CQ run.
  if (q.stage === 'cq' && (p.kind === '73' || p.kind === 'RR73' || p.kind === 'RRR' || p.kind === 'RREPORT' || p.kind === 'RXCH')) return q;
  const n: Qso = { ...q, repeats: 0, partner: p.from, rxFreq: freq };
  if (n.sentSnr === undefined || q.stage === 'cq') n.sentSnr = snr;
  switch (p.kind) {
    case 'GRID': case 'CALLS':
      n.partnerGrid = p.grid ?? n.partnerGrid;
      n.stage = 'report';
      break;
    case 'REPORT':
      n.rcvdReport = p.report;
      n.stage = 'rreport';
      break;
    case 'RREPORT':
      n.rcvdReport = p.report;
      n.stage = 'rr73';
      n.logReady = true;
      break;
    // Contest exchange: their exchange calls for ours with an R; ours with an R calls for RR73, which ends it (no 73:
    // the runner goes straight back to CQ, as in WSJT-X's contest modes).
    case 'XCH':
      n.rcvdRst = p.rst; n.rcvdExch = p.exch;
      n.stage = 'rreport';
      break;
    case 'RXCH':
      n.rcvdRst = p.rst; n.rcvdExch = p.exch;
      n.stage = 'rr73';
      n.logReady = true;
      break;
    case 'RRR': case 'RR73':
      if (n.rcvdExch !== undefined) { n.stage = 'done'; n.logReady = true; break; }
      n.stage = '73';
      n.logReady = n.rcvdReport !== undefined || n.logReady;
      break;
    case '73':
      n.stage = 'done';
      n.logReady = n.rcvdReport !== undefined || n.logReady;
      break;
    default:
      return q;
  }
  if (q.stage === 'cq') n.cqMode = true;
  return n;
}

/**
 * Called after we transmit. Final messages (RR73 / 73) are sent once; anything else repeats until the
 * partner answers or `maxRepeats` is reached. A CQ caller goes back to CQ when a QSO ends.
 */
export function afterTx(q: Qso, maxRepeats: number): Qso {
  if (q.stage === 'rr73' || q.stage === '73') return { ...q, stage: 'done', repeats: 0 };
  if (q.stage === 'cq') return { ...q, repeats: q.repeats + 1 };
  const repeats = q.repeats + 1;
  if (repeats >= maxRepeats && q.stage !== 'idle' && q.stage !== 'done') return { ...q, stage: 'done', repeats, note: 'No answer — gave up' };
  return { ...q, repeats };
}
