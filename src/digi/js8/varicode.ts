// JS8Call's message layer: what a decoded 12-character frame says. A TypeScript port of the unpacking side of
// JS8Call's varicode.cpp, jsc.cpp and decodedtext.cpp (Jordan Sherer KN4CRD, GPL-3.0).
// Frame types (first 3 bits of the 72): heartbeat/CQ 000, compound call 001, compound directed 010, directed 011,
// data 1xx (Huffman or JSC-compressed text). In the faster submodes a frame flagged "data" in its 3-bit
// transmission type is all compressed text. Free text uses JSC: a 262,144-word list (loaded when first needed).

export const FRAME = { Heartbeat: 0, Compound: 1, CompoundDirected: 2, Directed: 3, Data: 4, DataCompressed: 6 } as const;
/** The 3-bit transmission type. */
export const TX = { First: 1, Last: 2, Data: 4 } as const;

const ALPHABET41 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ+-./?';
const ALPHABET72 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-+/?.';
const ALPHANUMERIC = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ /@';

export const NBASECALL = 37 * 36 * 10 * 27 * 27 * 27;
const NBASEGRID = 180 * 180, NUSERGRID = NBASEGRID + 10, NMAXGRID = (1 << 15) - 1;

const GROUPS = ['<....>', '@ALLCALL', '@JS8NET', '@DX/NA', '@DX/SA', '@DX/EU', '@DX/AS', '@DX/AF', '@DX/OC', '@DX/AN', '@REGION/1', '@REGION/2', '@REGION/3',
  '@GROUP/0', '@GROUP/1', '@GROUP/2', '@GROUP/3', '@GROUP/4', '@GROUP/5', '@GROUP/6', '@GROUP/7', '@GROUP/8', '@GROUP/9', '@COMMAND', '@CONTROL', '@NET', '@NTS',
  '@RESERVE/0', '@RESERVE/1', '@RESERVE/2', '@RESERVE/3', '@RESERVE/4', '@APRSIS', '@RAGCHEW', '@JS8', '@EMCOMM', '@ARES', '@MARS', '@AMRRON', '@RACES', '@RAYNET',
  '@RADAR', '@SKYWARN', '@CQ', '@HB', '@QSO', '@QSOPARTY', '@CONTEST', '@FIELDDAY', '@SOTA', '@IOTA', '@POTA', '@QRP', '@QRO'];
/** Group and special calls and their packed values. */
export const BASECALLS = new Map<string, number>(GROUPS.map((g, i) => [g, NBASECALL + 1 + i]));
const BASECALL_BY_VALUE = new Map<number, string>([...BASECALLS].map(([k, v]) => [v, k]));

/** JS8Call's directed commands (the text, with its leading space as JS8Call writes it) and their numbers. */
export const DIRECTED_CMDS: [string, number][] = [
  [' HEARTBEAT', -1], [' HB', -1], [' CQ', -1], [' SNR?', 0], ['?', 0], [' DIT DIT', 1], [' HEARING?', 3], [' GRID?', 4], ['>', 5], [' STATUS?', 6], [' STATUS', 7],
  [' HEARING', 8], [' MSG', 9], [' MSG TO:', 10], [' QUERY', 11], [' QUERY MSGS', 12], [' QUERY MSGS?', 12], [' QUERY CALL', 13], [' GRID', 15], [' INFO?', 16],
  [' INFO', 17], [' FB', 18], [' HW CPY?', 19], [' SK', 20], [' RR', 21], [' QSL?', 22], [' QSL', 23], [' CMD', 24], [' SNR', 25], [' NO', 26], [' YES', 27],
  [' 73', 28], [' NACK', 2], [' ACK', 14], [' HEARTBEAT SNR', 29], [' AGN?', 30], ['  ', 31], [' ', 31],
];
const CMD_NUM = new Map(DIRECTED_CMDS);
/** Number → command: QMap::key() gives the first key in sorted order. */
const CMD_TEXT = new Map<number, string>();
for (const [k, v] of [...DIRECTED_CMDS].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))) if (!CMD_TEXT.has(v)) CMD_TEXT.set(v, k);
export const cmdNumber = (c: string) => CMD_NUM.get(c);
export const cmdText = (n: number) => CMD_TEXT.get(n) ?? '';
const SNR_CMDS = new Set([25, 29]);
export const isSnrCommand = (c: string) => SNR_CMDS.has(CMD_NUM.get(c) ?? -99);

export const CQS = ['CQ CQ CQ', 'CQ DX', 'CQ QRP', 'CQ CONTEST', 'CQ FIELD', 'CQ FD', 'CQ CQ', 'CQ'];

export const HUFF: Record<string, string> = {
  ' ': '01', E: '100', T: '1101', A: '0011', O: '11111', I: '11100', N: '10111', S: '10100', H: '00011', R: '00000', D: '111011', L: '110011', C: '110001',
  U: '101101', M: '101011', W: '001011', F: '001001', G: '000101', Y: '000011', P: '1111011', B: '1111001', '.': '1110100', V: '1100101', K: '1100100',
  '-': '1100001', '+': '1100000', '?': '1011001', '!': '1011000', '"': '1010101', X: '1010100', '0': '0010101', J: '0010100', '1': '0010001', Q: '0010000',
  '2': '0001001', Z: '0001000', '3': '0000101', '5': '0000100', '4': '11110101', '9': '11110100', '8': '11110001', '6': '11110000', '7': '11101011', '/': '11101010',
};

// ---- bits ----
export const frameBits = (frame: string): number[] => {
  const bits: number[] = [];
  for (const ch of frame) { const v = ALPHABET72.indexOf(ch); for (let b = 5; b >= 0; b--) bits.push((v >> b) & 1); }
  return bits;
};
export const bitsToFrame = (bits: number[]): string => {
  let s = '';
  for (let i = 0; i < 72; i += 6) { let v = 0; for (let b = 0; b < 6; b++) v = v * 2 + (bits[i + b] ?? 0); s += ALPHABET72[v]; }
  return s;
};
export const bitsToNum = (bits: number[], from = 0, n = bits.length - from) => { let v = 0; for (let i = 0; i < n; i++) v = v * 2 + bits[from + i]; return v; };
export const numToBits = (v: number, n: number) => { const out = new Array<number>(n).fill(0); for (let i = n - 1; i >= 0; i--) { out[i] = v % 2; v = Math.floor(v / 2); } return out; };

// ---- calls and grids ----
export function unpackAlphaNumeric50(packed: number): string {
  const w = new Array<string>(11);
  const take = (m: number) => { const r = packed % m; packed = Math.floor(packed / m); return r; };
  w[10] = ALPHANUMERIC[take(38)]; w[9] = ALPHANUMERIC[take(38)]; w[8] = ALPHANUMERIC[take(38)];
  w[7] = take(2) ? '/' : ' ';
  w[6] = ALPHANUMERIC[take(38)]; w[5] = ALPHANUMERIC[take(38)]; w[4] = ALPHANUMERIC[take(38)];
  w[3] = take(2) ? '/' : ' ';
  w[2] = ALPHANUMERIC[take(38)]; w[1] = ALPHANUMERIC[take(38)]; w[0] = ALPHANUMERIC[take(39)];
  return w.join('').replace(/ /g, '');
}

export function unpackCallsign(value: number, portable: boolean): string {
  const g = BASECALL_BY_VALUE.get(value);
  if (g) return g;
  const w = new Array<string>(6);
  w[5] = ALPHANUMERIC[(value % 27) + 10]; value = Math.floor(value / 27);
  w[4] = ALPHANUMERIC[(value % 27) + 10]; value = Math.floor(value / 27);
  w[3] = ALPHANUMERIC[(value % 27) + 10]; value = Math.floor(value / 27);
  w[2] = ALPHANUMERIC[value % 10]; value = Math.floor(value / 10);
  w[1] = ALPHANUMERIC[value % 36]; value = Math.floor(value / 36);
  w[0] = ALPHANUMERIC[value] ?? ' ';
  let call = w.join('');
  if (call.startsWith('3D0')) call = `3DA0${call.slice(3)}`;
  if (/^Q[A-Z]/.test(call)) call = `3X${call.slice(1)}`;
  if (portable) call = `${call.trim()}/P`;
  return call.trim();
}

export function deg2grid(dlong: number, dlat: number): string {
  if (dlong < -180) dlong += 360;
  if (dlong > 180) dlong -= 360;
  const nlong = Math.trunc((60 * (180 - dlong)) / 5);
  let n1 = Math.trunc(nlong / 240), n2 = Math.trunc((nlong - 240 * n1) / 24), n3 = nlong - 240 * n1 - 24 * n2;
  const g = ['', '', '', '', '', ''];
  g[0] = String.fromCharCode(65 + n1); g[2] = String.fromCharCode(48 + n2); g[4] = String.fromCharCode(97 + n3);
  const nlat = Math.trunc((60 * (dlat + 90)) / 2.5);
  n1 = Math.trunc(nlat / 240); n2 = Math.trunc((nlat - 240 * n1) / 24); n3 = nlat - 240 * n1 - 24 * n2;
  g[1] = String.fromCharCode(65 + n1); g[3] = String.fromCharCode(48 + n2); g[5] = String.fromCharCode(97 + n3);
  return g.join('');
}

export function unpackGrid(value: number): string {
  if (value > NBASEGRID) return '';
  const dlat = (value % 180) - 90;
  const dlong = Math.trunc(value / 180) * 2 - 180 + 2;
  return deg2grid(dlong, dlat).slice(0, 4);
}

export function formatSnr(snr: number): string {
  if (snr < -60 || snr > 60) return '';
  const a = Math.abs(snr);
  return snr >= 0 ? `+${String(a).padStart(2, '0')}` : `-${String(a).padStart(2, '0')}`;
}

function unpackCmd(value: number): { cmd: number; num: number } {
  if (value & 0x80) return { cmd: value & 0x40 ? 29 : 25, num: value & 0x3f };
  return { cmd: value & 0x7f, num: 0 };
}

// ---- frames ----
interface CompoundFrame { call: string; type: number; num: number; bits3: number }
function unpackCompoundFrame(frame: string): CompoundFrame | null {
  if (frame.length < 12 || frame.includes(' ')) return null;
  const b = frameBits(frame);
  const flag = bitsToNum(b, 0, 3);
  if (flag === FRAME.Data || flag === FRAME.Directed) return null;
  const call = unpackAlphaNumeric50(bitsToNum(b, 3, 50));
  const p11 = bitsToNum(b, 53, 11), p8 = bitsToNum(b, 64, 8);
  return { call, type: flag, num: (p11 << 5) | (p8 >> 3), bits3: p8 & 7 };
}

export function unpackHeartbeat(frame: string): { call: string; grid: string; isAlt: boolean; bits3: number } | null {
  const f = unpackCompoundFrame(frame);
  if (!f || f.type !== FRAME.Heartbeat) return null;
  return { call: f.call, grid: unpackGrid(f.num & 0x7fff), isAlt: !!(f.num & 0x8000), bits3: f.bits3 };
}

export function unpackCompound(frame: string): { call: string; type: number; extra: string[] } | null {
  const f = unpackCompoundFrame(frame);
  if (!f || (f.type !== FRAME.Compound && f.type !== FRAME.CompoundDirected)) return null;
  const extra: string[] = [];
  if (f.num <= NBASEGRID) extra.push(` ${unpackGrid(f.num)}`);
  else if (f.num >= NUSERGRID && f.num < NMAXGRID) {
    const { cmd, num } = unpackCmd(f.num - NUSERGRID);
    const c = cmdText(cmd);
    extra.push(c);
    if (isSnrCommand(c)) extra.push(formatSnr(num - 31));
  }
  return { call: f.call, type: f.type, extra };
}

export function unpackDirected(frame: string): string[] | null {
  if (frame.length < 12 || frame.includes(' ')) return null;
  const b = frameBits(frame);
  if (bitsToNum(b, 0, 3) !== FRAME.Directed) return null;
  const from = bitsToNum(b, 3, 28), to = bitsToNum(b, 31, 28), cmdN = bitsToNum(b, 59, 5);
  let extra = bitsToNum(b, 64, 8);
  const pf = ((extra >> 7) & 1) === 1, pt = ((extra >> 6) & 1) === 1;
  extra %= 64;
  const cmd = cmdText(cmdN % 32);
  const out = [unpackCallsign(from, pf), unpackCallsign(to, pt), cmd];
  if (extra !== 0) out.push(isSnrCommand(cmd) ? formatSnr(extra - 31) : String(extra - 31));
  return out;
}

export function huffDecode(bits: number[]): string {
  const codes = Object.entries(HUFF);
  let text = '', s = bits.join('');
  for (;;) {
    const hit = codes.find(([, c]) => s.startsWith(c));
    if (!hit) break;
    text += hit[0];
    s = s.slice(hit[1].length);
  }
  return text;
}

// ---- JSC compressed text ----
let WORDS: string[] | null = null;
let loading: Promise<string[]> | null = null;
/** Load JS8Call's word list (about 2.4 MB, a separate file loaded the first time free text arrives). */
export function loadJscWords(): Promise<string[]> {
  loading ??= import('../../data/jsc-words.json').then((m) => { WORDS = (m.default ?? m) as unknown as string[]; return WORDS; });
  return loading;
}
/** For tests and the worker: hand the word list over directly. */
export function setJscWords(w: string[]) { WORDS = w; }
export const jscReady = () => !!WORDS;

const JSC_S = 7, JSC_C = 16 - 7;
export function jscDecompress(bits: number[]): string {
  if (!WORDS) return '…';
  const base = [0, JSC_S];
  for (let k = 2; k < 8; k++) base.push(base[k - 1] + JSC_S * JSC_C ** (k - 1));
  const bytes: number[] = [], seps: number[] = [];
  let i = 0;
  while (i < bits.length) {
    if (bits.length - i < 4) break;
    const byte = bitsToNum(bits, i, 4);
    bytes.push(byte);
    i += 4;
    if (byte < JSC_S) {
      if (bits.length - i > 0 && bits[i]) seps.push(bytes.length - 1);
      i += 1;
    }
  }
  const out: string[] = [];
  let start = 0;
  while (start < bytes.length) {
    let k = 0, j = 0;
    while (start + k < bytes.length && bytes[start + k] >= JSC_S) { j = j * JSC_C + (bytes[start + k] - JSC_S); k++; }
    if (j >= WORDS.length) break;
    if (start + k >= bytes.length) break;
    j = j * JSC_S + bytes[start + k] + base[k];
    if (j >= WORDS.length) break;
    out.push(WORDS[j]);
    if (seps.length && seps[0] === start + k) { out.push(' '); seps.shift(); }
    start += k + 1;
  }
  return out.join('');
}

export function unpackData(frame: string): string {
  if (frame.length < 12 || frame.includes(' ')) return '';
  let b = frameBits(frame);
  if (!b[0]) return '';
  b = b.slice(1);
  const compressed = b[0] === 1;
  const n = b.lastIndexOf(0);
  b = b.slice(1, n);
  return compressed ? jscDecompress(b) : huffDecode(b);
}

export function unpackFastData(frame: string): string {
  if (frame.length < 12 || frame.includes(' ')) return '';
  const b = frameBits(frame);
  return jscDecompress(b.slice(0, b.lastIndexOf(0)));
}

export interface Js8Text {
  /** What the frame says, as JS8Call shows it. */
  text: string;
  frameType: number | null;
  isHeartbeat?: boolean;
  isCq?: boolean;
  /** The sending call (heartbeats, compound and directed frames). */
  from?: string;
  /** Directed frames: the call or group it's for, and the command. */
  to?: string;
  cmd?: string;
  /** The number sent with a command (an SNR report, "-05"). */
  num?: string;
  grid?: string;
  /** "First" / "last" frame of a transmission. */
  first: boolean;
  last: boolean;
}

const buildCompound = (a: string, b: string) => [a, b].filter((x) => x).join('/');

/** What a decoded frame says (JS8Call's DecodedText). */
export function js8Text(frame: string, type: number): Js8Text {
  const first = !!(type & TX.First), last = !!(type & TX.Last), data = !!(type & TX.Data);
  const base: Js8Text = { text: frame, frameType: null, first, last };
  const m = frame.trim();
  if (m.length < 12 || m.includes(' ')) return base;
  if (data) {
    const t = unpackFastData(m);
    if (t) return { ...base, text: t, frameType: FRAME.Data };
  } else {
    const t = unpackData(m);
    if (t) return { ...base, text: t, frameType: FRAME.Data };
    const hb = unpackHeartbeat(m);
    if (hb) {
      const call = buildCompound(hb.call, '');
      const text = hb.isAlt ? `${call}: @ALLCALL ${CQS[hb.bits3] ?? 'CQ'} ${hb.grid} ` : `${call}: @HB HEARTBEAT ${hb.grid} `;
      return { ...base, text, frameType: FRAME.Heartbeat, isHeartbeat: true, isCq: hb.isAlt, from: call, grid: hb.grid || undefined };
    }
    const cp = unpackCompound(m);
    if (cp) {
      const call = buildCompound(cp.call, '');
      if (cp.type === FRAME.Compound) {
        const grid = cp.extra[0]?.trim();
        return { ...base, text: `${call}: `, frameType: cp.type, from: call, grid: grid && /^[A-R]{2}\d{2}$/.test(grid) ? grid : undefined };
      }
      return { ...base, text: `${call}${cp.extra.join(' ')} `, frameType: cp.type, to: call, cmd: cp.extra[0], num: cp.extra[1] };
    }
    const d = unpackDirected(m);
    if (d) {
      const text = d.length === 3 || d.length === 4 ? `${d[0]}: ${d[1]}${d.slice(2).join(' ')} ` : d.join('');
      return { ...base, text, frameType: FRAME.Directed, from: d[0], to: d[1], cmd: d[2], num: d[3] };
    }
  }
  return base;
}

// ======================================================================================================
// Packing (sending): the port of varicode.cpp's pack functions and buildMessageFrames.
// ======================================================================================================

const BASE_CALLSIGN_RE = /(?<callsign>\b(?<base>([0-9A-Z])?([0-9A-Z])([0-9])([A-Z])?([A-Z])?([A-Z])?)(?<portable>[/][P])?\b)/;
const COMPOUND_CALLSIGN_SRC = String.raw`(?<callsign>(?:[@]?|\b)(?<extended>[A-Z0-9\/@][A-Z0-9\/]{0,2}[\/]?[A-Z0-9\/]{0,3}[\/]?[A-Z0-9\/]{0,3})\b)`;
const PACK_CALLSIGN_RE = /([0-9A-Z ])([0-9A-Z])([0-9])([A-Z ])([A-Z ])([A-Z ])/;
const GRID_RE = /(?<grid>[A-X]{2}[0-9]{2}(?:[A-X]{2}(?:[0-9]{2})?)*)+/;
const CALLSIGN_SRC = '(?<callsign>[@]?[A-Z0-9/]+)';
const CMD_SRC = '(?<cmd>\\s?(?:AGN[?]|QSL[?]|HW CPY[?]|MSG TO[:]|SNR[?]|INFO[?]|GRID[?]|STATUS[?]|QUERY MSGS[?]|HEARING[?]|(?:(?:STATUS|HEARING|QUERY CALL|QUERY MSGS|QUERY|CMD|MSG|NACK|ACK|73|YES|NO|HEARTBEAT SNR|SNR|QSL|RR|SK|FB|INFO|GRID|DIT DIT)(?=[ ]|$))|[?> ]))?';
const GRID_OPT_SRC = '(?<grid>\\s?[A-R]{2}[0-9]{2})?';
const NUM_SRC = '(?<num>(?<=SNR)\\s?[-+]?(?:3[01]|[0-2]?[0-9]))?';
const DIRECTED_RE = new RegExp(`^${CALLSIGN_SRC}${CMD_SRC}${NUM_SRC}`);
const HEARTBEAT_RE = /^\s*(?<callsign>[@](?:ALLCALL|HB)\s+)?(?<type>CQ CQ CQ|CQ DX|CQ QRP|CQ CONTEST|CQ FIELD|CQ FD|CQ CQ|CQ|HB|HEARTBEAT(?!\s+SNR))(?:\s(?<grid>[A-R]{2}[0-9]{2}))?\b/;
const COMPOUND_RE = new RegExp(`^\\s*[\`]${CALLSIGN_SRC}(?<extra>${GRID_OPT_SRC}${CMD_SRC}${NUM_SRC})`);
const BUFFERED_CMDS = new Set([5, 9, 10, 11, 12, 13, 15, 24]);
const CHECKSUM_CMDS = new Map([[5, 16], [9, 16], [10, 16], [11, 16], [12, 16], [13, 16], [15, 0], [24, 16]]);
const ALLOWED_CMDS = new Set([-1, ...Array.from({ length: 32 }, (_, i) => i)]);
const isCommandAllowed = (c: string) => CMD_NUM.has(c) && ALLOWED_CMDS.has(CMD_NUM.get(c)!);
const isCommandBuffered = (c: string) => CMD_NUM.has(c) && (c.includes(' ') || BUFFERED_CMDS.has(CMD_NUM.get(c)!));
const commandChecksum = (c: string) => (CMD_NUM.has(c) ? CHECKSUM_CMDS.get(CMD_NUM.get(c)!) ?? -1 : -1);

export function packAlphaNumeric50(value: string): number {
  let w = value.replace(/[^A-Z0-9 /@]/g, '');
  if (w.length > 3 && w[3] !== '/') w = `${w.slice(0, 3)} ${w.slice(3)}`;
  if (w.length > 7 && w[7] !== '/') w = `${w.slice(0, 7)} ${w.slice(7)}`;
  if (w.length < 11) w += ' '.repeat(11 - w.length);
  const ix = (k: number) => ALPHANUMERIC.indexOf(w[k]);
  let p = ix(0);
  p = p * 38 + ix(1); p = p * 38 + ix(2); p = p * 2 + (w[3] === '/' ? 1 : 0);
  p = p * 38 + ix(4); p = p * 38 + ix(5); p = p * 38 + ix(6); p = p * 2 + (w[7] === '/' ? 1 : 0);
  p = p * 38 + ix(8); p = p * 38 + ix(9); p = p * 38 + ix(10);
  return p;
}

export function packCallsign(value: string): { packed: number; portable: boolean } {
  let call = value.toUpperCase().trim();
  if (BASECALLS.has(call)) return { packed: BASECALLS.get(call)!, portable: false };
  let portable = false;
  if (call.endsWith('/P')) { call = call.slice(0, -2); portable = true; }
  if (call.startsWith('3DA0')) call = `3D0${call.slice(4)}`;
  if (/^3X[A-Z]/.test(call)) call = `Q${call.slice(2)}`;
  const n = call.length;
  if (n < 2 || n > 6) return { packed: 0, portable };
  const perms = [call];
  if (n === 2) perms.push(` ${call}   `);
  if (n === 3) perms.push(` ${call}  `, `${call}   `);
  if (n === 4) perms.push(` ${call} `, `${call}  `);
  if (n === 5) perms.push(` ${call}`, `${call} `);
  let matched = '';
  for (const p of perms) { const m = PACK_CALLSIGN_RE.exec(p); if (m) matched = m[0]; }
  if (matched.length < 6) return { packed: 0, portable };
  const ix = (k: number) => ALPHANUMERIC.indexOf(matched[k]);
  let p = ix(0);
  p = 36 * p + ix(1); p = 10 * p + ix(2); p = 27 * p + ix(3) - 10; p = 27 * p + ix(4) - 10; p = 27 * p + ix(5) - 10;
  return { packed: p, portable };
}

function grid2deg(grid: string): [number, number] {
  let g = grid;
  if (g.length < 6) g = `${grid.slice(0, 4)}mm`;
  g = g.slice(0, 4).toUpperCase() + g.slice(-2).toLowerCase();
  const c = (k: number) => g.charCodeAt(k);
  const nlong = 180 - 20 * (c(0) - 65), n20d = 2 * (c(2) - 48), xminlong = 5 * (c(4) - 97 + 0.5);
  const dlong = nlong - n20d - xminlong / 60;
  const nlat = -90 + 10 * (c(1) - 65) + c(3) - 48, xminlat = 2.5 * (c(5) - 97 + 0.5);
  return [dlong, nlat + xminlat / 60];
}

export function packGrid(value: string): number {
  const g = value.trim();
  if (g.length < 4) return NMAXGRID;
  const [lo, la] = grid2deg(g.slice(0, 4));
  const ilong = Math.trunc(lo), ilat = Math.trunc(la + 90);
  return Math.trunc((ilong + 180) / 2) * 180 + ilat;
}

function packNum(num: string): { v: number; ok: boolean } {
  if (!num) return { v: 0, ok: false };
  const n = /^[-+]?\d+$/.test(num) ? parseInt(num, 10) : NaN;
  const ok = Number.isFinite(n);
  return { v: Math.max(-30, Math.min(ok ? n : 0, 31)) + 31, ok };
}

function packCmd(cmd: number, num: number): number {
  const c = cmdText(cmd);
  if (isSnrCommand(c)) return (((1 << 1) | (c === ' HEARTBEAT SNR' ? 1 : 0)) << 6) + (num & 63);
  return cmd & 127;
}

function isValidCompoundCallsign(call: string): boolean {
  if (call.length - (call.match(/\//g)?.length ?? 0) > 9) return false;
  const slash = call.indexOf('/');
  if (slash !== -1) return !BASECALLS.has(call.slice(0, slash));
  if (call.startsWith('@')) return true;
  return call.length > 2 && /[0-9][A-Z]|[A-Z][0-9]/.test(call);
}

export function isValidCallsign(call: string): { valid: boolean; compound: boolean } {
  if (BASECALLS.has(call)) return { valid: true, compound: false };
  let m = BASE_CALLSIGN_RE.exec(call);
  if (m && m.index === 0 && m[0].length === call.length) return { valid: call.length > 2 && /[0-9][A-Z]|[A-Z][0-9]/.test(call), compound: false };
  m = new RegExp(`^${COMPOUND_CALLSIGN_SRC}`).exec(call);
  if (m && m[0].length === call.length) { const v = isValidCompoundCallsign(m[0]); return { valid: v, compound: v }; }
  return { valid: false, compound: false };
}

export function isCompoundCallsign(call: string): boolean {
  if (BASECALLS.has(call) && !call.startsWith('@')) return false;
  let m = BASE_CALLSIGN_RE.exec(call);
  if (m && m.index === 0 && m[0].length === call.length) return false;
  m = new RegExp(`^${COMPOUND_CALLSIGN_SRC}`).exec(call);
  if (!m || m[0].length !== call.length) return false;
  return isValidCompoundCallsign(m[0]);
}

export function packCompoundFrame(call: string, type: number, num: number, bits3: number): string {
  if (type === FRAME.Data || type === FRAME.Directed) return '';
  const pc = packAlphaNumeric50(call);
  if (pc === 0) return '';
  const p11 = (num & (2047 << 5)) >> 5, p8 = ((num & 31) << 3) | bits3;
  return bitsToFrame([...numToBits(type, 3), ...numToBits(pc, 50), ...numToBits(p11, 11), ...numToBits(p8, 8)]);
}

export function packHeartbeatMessage(text: string, call: string): { frame: string; n: number } {
  const m = HEARTBEAT_RE.exec(text);
  if (!m || !call) return { frame: '', n: 0 };
  const extra = m.groups?.grid ?? '';
  const type = m.groups!.type;
  const isAlt = type.startsWith('CQ');
  let packedExtra = NMAXGRID;
  if (extra.length === 4 && GRID_RE.test(extra)) packedExtra = packGrid(extra);
  let cq = 0; // hbs.key(type, 0): every heartbeat status is "HB", so 0
  if (isAlt) { packedExtra |= 1 << 15; cq = Math.max(0, CQS.indexOf(type)); }
  const frame = packCompoundFrame(call, FRAME.Heartbeat, packedExtra, cq);
  return frame ? { frame, n: m[0].length } : { frame: '', n: 0 };
}

export function packCompoundMessage(text: string): { frame: string; n: number } {
  const m = COMPOUND_RE.exec(text);
  if (!m) return { frame: '', n: 0 };
  const call = m.groups!.callsign, grid = m.groups?.grid ?? '', cmd = m.groups?.cmd ?? '', num = (m.groups?.num ?? '').trim();
  if (!call) return { frame: '', n: 0 };
  let type: number = FRAME.Compound, extra = NMAXGRID;
  if (cmd && CMD_NUM.has(cmd) && isCommandAllowed(cmd)) {
    extra = NUSERGRID + packCmd(CMD_NUM.get(cmd)!, packNum(num).v);
    type = FRAME.CompoundDirected;
  } else if (grid) extra = packGrid(grid);
  return { frame: packCompoundFrame(call, type, extra, 0), n: m[0].length };
}

export function packDirectedMessage(text: string, mycall: string): { frame: string; n: number; to: string; toCompound: boolean; cmd: string; num: string } {
  const none = { frame: '', n: 0, to: '', toCompound: false, cmd: '', num: '' };
  const m = DIRECTED_RE.exec(text);
  if (!m) return none;
  let from = mycall;
  if (isCompoundCallsign(from)) from = '<....>';
  let to = m.groups!.callsign;
  const cmd = m.groups?.cmd ?? '', num = m.groups?.num ?? '';
  if (!cmd) return none;
  const v = to !== mycall ? isValidCallsign(to) : { valid: false, compound: false };
  if (!v.valid) return none;
  const toOut = to;
  if (v.compound) to = '<....>';
  if (!isCommandAllowed(cmd) && !isCommandAllowed(cmd.trim())) return none;
  const pn = packNum(num.trim());
  const pf = packCallsign(from), pt = packCallsign(to);
  if (pf.packed === 0 || pt.packed === 0) return none;
  let cmdOut = '', packedCmd = 0;
  if (CMD_NUM.has(cmd)) { cmdOut = cmd; packedCmd = CMD_NUM.get(cmd)!; }
  if (CMD_NUM.has(cmd.trim())) { cmdOut = cmd.trim(); packedCmd = CMD_NUM.get(cmdOut)!; }
  const extra = ((pf.portable ? 1 : 0) << 7) + ((pt.portable ? 1 : 0) << 6) + pn.v;
  const bits = [...numToBits(FRAME.Directed, 3), ...numToBits(pf.packed, 28), ...numToBits(pt.packed, 28), ...numToBits(((packedCmd % 32) + 32) % 32, 5), ...numToBits(extra, 8)];
  return { frame: bitsToFrame(bits), n: m[0].length, to: toOut, toCompound: v.compound, cmd: cmdOut, num: pn.ok ? num : '' };
}

function padFrame(bits: number[]): string {
  const pad = 72 - bits.length;
  for (let i = 0; i < pad; i++) bits.push(i === 0 ? 0 : 1);
  return bitsToFrame(bits);
}

function packHuffMessage(input: string, prefix: number[]): { frame: string; n: number } {
  for (const ch of input) if (!(ch.toUpperCase() in HUFF)) return { frame: '', n: 0 };
  const keys = Object.keys(HUFF).sort((a, b) => b.length - a.length || (b < a ? -1 : b > a ? 1 : 0));
  const bits = [...prefix];
  let i = 0, p = 0;
  while (p < input.length) {
    const k = keys.find((x) => input.startsWith(x, p));
    if (!k) { p++; continue; }
    const code = HUFF[k].split('').map(Number);
    if (bits.length + code.length < 72) { bits.push(...code); i += k.length; p += k.length; continue; }
    break;
  }
  return { frame: padFrame(bits), n: i };
}

/** JSC word lookup: the longest word in the list that starts the text (as JS8Call's prefix-table search finds). */
let WORD_INDEX: Map<string, number> | null = null;
let MAX_WORD = 0;
function jscLookup(w: string): number | null {
  if (!WORDS) return null;
  if (!WORD_INDEX) {
    WORD_INDEX = new Map();
    WORDS.forEach((x, i) => { if (x !== '@ALLCALL') WORD_INDEX!.set(x, i); MAX_WORD = Math.max(MAX_WORD, x.length); });
  }
  for (let L = Math.min(w.length, MAX_WORD); L >= 1; L--) { const i = WORD_INDEX.get(w.slice(0, L)); if (i !== undefined) return i; }
  return null;
}
/** Characters a list entry takes up when compressing (its stored size; two entries differ from their length). */
const jscSize = (i: number) => (WORDS![i] === 'ROSIDS' ? 1 : WORDS![i].length);

function jscCodeword(index: number, separate: boolean): number[] {
  const out: number[][] = [];
  out.unshift(numToBits(((index % JSC_S) << 1) + (separate ? 1 : 0), 5));
  let x = Math.floor(index / JSC_S);
  while (x > 0) { x -= 1; out.unshift(numToBits((x % JSC_C) + JSC_S, 4)); x = Math.floor(x / JSC_C); }
  return out.flat();
}

export function jscCompress(text: string): { bits: number[]; chars: number }[] {
  const out: { bits: number[]; chars: number }[] = [];
  const words = text.split(' ');
  for (let i = 0; i < words.length; i++) {
    let w = words[i];
    const isLastWord = i === words.length - 1;
    let isSpace = false;
    if (!w && !isLastWord) { w = ' '; isSpace = true; }
    while (w) {
      const idx = jscLookup(w);
      if (idx === null) break;
      w = w.slice(jscSize(idx));
      const append = !w && !isSpace && !isLastWord;
      out.push({ bits: jscCodeword(idx, append), chars: jscSize(idx) + (append ? 1 : 0) });
    }
  }
  return out;
}

function packCompressedMessage(input: string, prefix: number[]): { frame: string; n: number } {
  const bits = [...prefix];
  let i = 0;
  for (const p of jscCompress(input)) {
    if (bits.length + p.bits.length < 72) { bits.push(...p.bits); i += p.chars; continue; }
    break;
  }
  return { frame: padFrame(bits), n: i };
}

function packDataMessage(input: string): { frame: string; n: number } {
  const h = packHuffMessage(input, [1, 0]);
  const c = packCompressedMessage(input, [1, 1]);
  return h.n > c.n ? h : c;
}
const packFastDataMessage = (input: string) => packCompressedMessage(input, []);

/** CRC-16/KERMIT as JS8Call appends to stored messages, in three base-41 characters. */
export function checksum16(input: string): string {
  let crc = 0;
  for (const b of new TextEncoder().encode(input)) {
    crc ^= b;
    for (let k = 0; k < 8; k++) crc = crc & 1 ? (crc >>> 1) ^ 0x8408 : crc >>> 1;
  }
  const n = 41 * 41;
  const a = Math.floor(crc / n), b = Math.floor((crc - a * n) / 41), c = crc % 41;
  return ALPHABET41[a] + ALPHABET41[b] + ALPHABET41[c];
}

const startsWithCq = (t: string) => CQS.some((c) => t.startsWith(c));
const parseCallsigns = (input: string): string[] => {
  const out: string[] = [];
  const re = new RegExp(COMPOUND_CALLSIGN_SRC, 'g');
  for (const m of input.matchAll(re)) {
    const c = (m.groups?.callsign ?? '').trim();
    if (!c || !isValidCallsign(c).valid || GRID_RE.test(c)) continue;
    out.push(c);
  }
  return out;
};

export interface Js8TxFrame { frame: string; type: number }

/**
 * Split a line of text into JS8 frames, as JS8Call does: a heartbeat or CQ, a compound call, a directed command,
 * then data frames for the rest. The first frame is flagged "first", the last "last".
 */
export function buildMessageFrames(o: { mycall: string; mygrid: string; selectedCall?: string; text: string; submode: number; forceIdentify?: boolean; forceData?: boolean }): Js8TxFrame[] {
  const mycall = o.mycall.toUpperCase(), mygrid = o.mygrid.toUpperCase().slice(0, 4);
  const selectedCall = (o.selectedCall ?? '').toUpperCase();
  const mycallCompound = isCompoundCallsign(mycall);
  let line = o.text.toUpperCase();
  const frames: Js8TxFrame[] = [];
  let hasDirected = false, hasData = false;
  let forceIdentify = !!o.forceIdentify;
  if (o.forceData) { forceIdentify = false; hasData = true; }
  if (line.startsWith(`${mycall}:`) || line.startsWith(`${mycall} `)) line = line.slice(mycall.length + 1).replace(/^\s+/, '');
  if (selectedCall && !line.startsWith(selectedCall) && !line.startsWith('`') && !o.forceData) {
    const startsBase = line.startsWith('@ALLCALL') || startsWithCq(line) || line.startsWith('HB');
    const calls = parseCallsigns(line);
    const startsStd = !!calls.length && line.startsWith(calls[0]) && calls[0].length > 3;
    if (!startsBase && !startsStd) line = `${selectedCall}${line.startsWith(' ') ? '' : ' '}${line}`;
  }
  let guard = 0;
  while (line.length > 0 && guard++ < 200) {
    let frame = '';
    const hb = packHeartbeatMessage(line, mycall);
    const cp = packCompoundMessage(line);
    const dir = packDirectedMessage(line, mycall);
    const likelyData = !frames.length && !selectedCall && !dir.to && hb.n === 0 && cp.n === 0;
    if (forceIdentify && likelyData && !line.includes(mycall)) line = `${mycall}: ${line}`;
    const fast = o.submode !== 0;
    const dat = fast ? packFastDataMessage(line) : packDataMessage(line);
    if (!hasDirected && !hasData && hb.n > 0) { frame = hb.frame; frames.push({ frame, type: 0 }); line = line.slice(hb.n); continue; }
    if (!hasDirected && !hasData && cp.n > 0) { frame = cp.frame; frames.push({ frame, type: 0 }); line = line.slice(cp.n); continue; }
    if (!hasDirected && !hasData && dir.n > 0) {
      hasDirected = true;
      if (mycallCompound || dir.toCompound) {
        const de = packCompoundMessage(`\`${mycall} ${mygrid}`);
        if (de.frame) frames.push({ frame: de.frame, type: 0 });
        const dc = packCompoundMessage(`\`${dir.to}${dir.cmd}${dir.num}`);
        if (dc.frame) frames.push({ frame: dc.frame, type: 0 });
      } else frames.push({ frame: dir.frame, type: 0 });
      line = line.slice(dir.n);
      if (isCommandBuffered(dir.cmd) && line) {
        line = line.replace(/^\s+/, '');
        if (commandChecksum(dir.cmd) === 16) line = `${line} ${checksum16(line)}`;
      }
      continue;
    }
    if (dat.n > 0) { hasData = true; frames.push({ frame: dat.frame, type: fast ? TX.Data : 0 }); line = line.slice(dat.n); continue; }
    break; // nothing more can be packed (characters JS8 can't send)
  }
  if (frames.length) { frames[0].type |= TX.First; frames[frames.length - 1].type |= TX.Last; }
  return frames;
}
