// Find which radio is on a serial port, and at what speed, by asking it to identify itself.
// Only read commands are sent, never anything that transmits or changes the radio:
//  - Yaesu "new CAT" and Kenwood-style radios: "ID;" (Yaesu answers four digits naming the model; the QMX and
//    (tr)uSDX answer the TS-480's "020"; the TS-590/890/990 name themselves; Elecrafts answer "017"), then "OM;"
//    (the QMX answers OMQ…, an Elecraft its option list), "K4;" (only a K4 answers) and "PC;" (a TS-480 answers its
//    power setting, a (tr)uSDX doesn't). All read-only.
//  - Icom and Xiegu (CI-V): "read frequency" (03) to each known address; the address that answers names the radio
//    (some addresses are shared, then the USB device name or the user picks).
//  - FT-817/818/857/897 (binary CAT, no framing: they act on every 5 bytes): single 0x03 bytes, the "read frequency
//    and mode" opcode. Whatever the radio had buffered, the first command it runs is a read, and it answers 5 bytes.
// Every byte value the other probes send was checked against the FT-817's opcodes: none keys it, switches it off,
// locks it or writes its memory. DTR and RTS stay off (some setups key the radio with them).
import type { Transport } from './types';
import { YAESU_MODELS } from './yaesu-models';
import { elecraftFromOm, KENWOOD_MODELS } from './kenwood';
import type { RigModel } from '../settings';

export interface PortToProbe {
  /** Shown in progress messages. */
  label: string;
  /** The USB product name / description, when the system gives one (helps tell radios apart). */
  name?: string;
  vendorId?: number;
  productId?: number;
  /** Open the port at this speed (DTR and RTS off). */
  open(baud: number, stopBits: 1 | 2): Promise<Transport>;
}

export interface Detected {
  rig: RigModel;
  baud: number;
  stopBits: 1 | 2;
  /** CI-V address the radio answered at. */
  civAddr?: number;
  /** Other radios that answer the same way (shared CI-V address); the UI asks which. */
  alternatives?: RigModel[];
  /** What it said, for the message. */
  detail: string;
}

/** Speeds to try, most likely first. */
export const PROBE_BAUDS = [38400, 19200, 115200, 9600, 4800, 57600];
/** FT-817 family: the speeds their CAT RATE menu offers. */
export const FT817_BAUDS = [38400, 9600, 4800];

/** CI-V addresses and who uses them (the radio's default). */
export const CIV_ADDRESSES: { addr: number; rigs: RigModel[] }[] = [
  { addr: 0x94, rigs: ['ic7300'] },
  { addr: 0x98, rigs: ['ic7610'] },
  { addr: 0xa2, rigs: ['ic9700'] },
  { addr: 0x88, rigs: ['ic7100', 'g90'] }, // Hamlib also lists 0x88 for the G90
  { addr: 0xa4, rigs: ['ic705', 'x6100', 'x6200'] },
  { addr: 0x70, rigs: ['g90', 'g106', 'x5105'] },
];

/** FT-817 opcodes a probe byte must never be (in case an FT-817 groups our bytes into a command). */
export const FT817_UNSAFE = new Set([0x00, 0x01, 0x02, 0x05, 0x07, 0x08, 0x09, 0x0a, 0x0b, 0x0c, 0x0f, 0x80, 0x81, 0x82, 0x85, 0x8f, 0xba, 0xbc, 0xbe, 0xf5]);

const enc = (s: string) => new TextEncoder().encode(s);
export const ASCII_PROBES = { id: enc(';ID;'), om: enc('OM;'), k4: enc('K4;'), pc: enc('PC;') };
export const civRead = (addr: number) => new Uint8Array([0xfe, 0xfe, addr, 0xe0, 0x03, 0xfd]);

/** Collects what a port sends back. */
class Listener {
  bytes: number[] = [];
  private wake: (() => void) | null = null;
  constructor(t: Transport) { t.onData = (d) => { for (const b of d) this.bytes.push(b); const w = this.wake; this.wake = null; w?.(); }; }
  text() { return String.fromCharCode(...this.bytes.filter((b) => b < 128)); }
  clear() { this.bytes = []; }
  /** Wait until `done()` or the time runs out. */
  async until(ms: number, done: () => boolean) {
    const end = Date.now() + ms;
    while (!done()) {
      const left = end - Date.now();
      if (left <= 0) return false;
      await new Promise<void>((r) => { this.wake = r; setTimeout(r, Math.min(left, 50)); });
    }
    return true;
  }
}

/** The CI-V frames in some bytes: [to, from, command…]. */
export function civFrames(bytes: number[]): number[][] {
  const out: number[][] = [];
  for (let i = 0; i + 4 < bytes.length; i++) {
    if (bytes[i] !== 0xfe || bytes[i + 1] !== 0xfe) continue;
    const end = bytes.indexOf(0xfd, i + 2);
    if (end < 0) break;
    const f = bytes.slice(i + 2, end);
    if (f.length >= 3 && !f.includes(0xfe)) out.push(f);
    i = end;
  }
  return out;
}

/** Which radio a USB device name points to, among some choices. */
export function pickByName(name: string | undefined, choices: RigModel[]): RigModel | null {
  if (!name) return null;
  const n = name.toUpperCase().replace(/[\s_-]/g, '');
  const tests: [RigModel, RegExp][] = [
    ['ic705', /IC705/], ['ic7100', /IC7100/], ['ic7300', /IC7300/], ['ic7610', /IC7610/], ['ic9700', /IC9700/],
    ['x6100', /X6100/], ['x6200', /X6200/], ['g106', /G106/], ['x5105', /X5105/], ['g90', /G90/],
  ];
  for (const [rig, re] of tests) if (choices.includes(rig) && re.test(n)) return rig;
  return null;
}

/** What a Yaesu/Kenwood ID answer means. */
export function yaesuFromId(id: string): RigModel | null {
  const m = Object.values(YAESU_MODELS).find((x) => x.ids.includes(id));
  return m ? (m.id as RigModel) : null;
}

/** Kenwoods that name themselves in their ID answer (017, 020 need a second look). */
export function kenwoodFromId(id: string): RigModel | null {
  const m = Object.values(KENWOOD_MODELS).find((x) => x.maker === 'Kenwood' && x.id !== 'ts480' && x.ids.includes(id));
  return m ? m.id : null;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Try one port at one speed with the ASCII and CI-V probes. */
async function probeAt(port: PortToProbe, baud: number, log: (s: string) => void): Promise<Detected | null> {
  let t: Transport;
  try { t = await port.open(baud, 2); } catch (e) { log(`${port.label}: can't open (${(e as Error).message})`); throw e; }
  const L = new Listener(t);
  try {
    // Yaesu / Kenwood
    await t.write(ASCII_PROBES.id);
    await L.until(300, () => /ID\d{3,4};/.test(L.text()));
    const id = /ID(\d{3,4});/.exec(L.text())?.[1];
    if (id && id.length === 4) {
      const rig = yaesuFromId(id);
      return { rig: rig ?? 'ft710', baud, stopBits: rig === 'ftx1' ? 1 : 2, detail: rig ? `answered ID ${id}` : `answered ID ${id} (a Yaesu DitDahDeck doesn't know: using the FT-710's commands)` };
    }
    if (id) {
      // Kenwood-style: Kenwoods name themselves; 017 is an Elecraft; 020 is a TS-480, a QMX or a (tr)uSDX.
      const kw = kenwoodFromId(id);
      if (kw) return { rig: kw, baud, stopBits: 1, detail: `answered ID ${id}` };
      L.clear();
      await t.write(ASCII_PROBES.om);
      await L.until(300, () => /OM[^;]*;/.test(L.text()));
      const om = /OM[^;]*;/.exec(L.text())?.[0] ?? '';
      if (id === '017') {
        L.clear();
        await t.write(ASCII_PROBES.k4);
        await L.until(250, () => /K4\d;|\?;/.test(L.text()));
        const rig = elecraftFromOm(om, /K4\d;/.test(L.text()));
        return { rig, baud, stopBits: 1, detail: `answered as an ${KENWOOD_MODELS[rig].label}` };
      }
      if (/OMQ/.test(om)) return { rig: 'qmx', baud, stopBits: 1, detail: 'answered as a QMX' };
      // A TS-480 answers its power setting; the (tr)uSDX has no power command.
      L.clear();
      await t.write(ASCII_PROBES.pc);
      await L.until(250, () => /PC\d{3};|\?;/.test(L.text()));
      if (/PC\d{3};/.test(L.text())) return { rig: 'ts480', baud, stopBits: 1, detail: `answered ID ${id} and a power reading (Kenwood TS-480)` };
      return { rig: 'trusdx', baud, stopBits: 1, detail: `answered ID ${id} (Kenwood TS-480 style)` };
    }
    // Icom / Xiegu
    L.clear();
    await t.write(new Uint8Array([0xfd])); // end anything left over (the ID; probe) before the frames
    for (const a of CIV_ADDRESSES) await t.write(civRead(a.addr));
    await L.until(400, () => civFrames(L.bytes).some((f) => f[0] === 0xe0));
    await sleep(80); // a second radio on the bus, or the rest of the frame
    const reply = civFrames(L.bytes).find((f) => f[0] === 0xe0 && CIV_ADDRESSES.some((a) => a.addr === f[1]));
    if (reply) {
      const addr = reply[1];
      const rigs = CIV_ADDRESSES.find((a) => a.addr === addr)!.rigs;
      const named = pickByName(port.name, rigs);
      const rig = named ?? rigs[0];
      return {
        rig, baud, stopBits: 1, civAddr: addr, detail: `answered at CI-V address 0x${addr.toString(16).toUpperCase()}`,
        ...(named || rigs.length === 1 ? {} : { alternatives: rigs }),
      };
    }
    return null;
  } finally {
    t.onData = null;
    try { await t.close(); } catch { /* closed */ }
  }
}

/** FT-817/818/857/897: send 0x03 a byte at a time until it answers 5 bytes (frequency in BCD and a mode). */
async function probeFt817(port: PortToProbe, baud: number): Promise<Detected | null> {
  const t = await port.open(baud, 2);
  const L = new Listener(t);
  try {
    for (let i = 0; i < 5; i++) {
      await t.write(new Uint8Array([0x03]));
      if (await L.until(120, () => L.bytes.length >= 5)) break;
    }
    const b = L.bytes.slice(-5);
    if (b.length < 5) return null;
    const bcdOk = b.slice(0, 4).every((x) => (x >> 4) <= 9 && (x & 15) <= 9);
    let f = 0; for (let i = 0; i < 4; i++) f = f * 100 + (b[i] >> 4) * 10 + (b[i] & 15);
    const hz = f * 10;
    if (!bcdOk || hz < 100_000 || hz > 470_000_000) return null;
    return { rig: 'ft817', baud, stopBits: 2, alternatives: ['ft817', 'ft857', 'ft897'], detail: `answered a frequency read (${(hz / 1e6).toFixed(3)} MHz)` };
  } finally {
    t.onData = null;
    try { await t.close(); } catch { /* closed */ }
  }
}

export interface DetectOptions {
  log?: (s: string) => void;
  /** Also look for the FT-817 family (binary CAT) on ports nothing else answered. Off unless asked for: at a wrong
   *  speed an FT-817 can receive scrambled bytes, and it acts on any 5 bytes. */
  ft817?: boolean;
  cancelled?: () => boolean;
  bauds?: number[];
}

/** Look for a radio on one port. */
export async function detectOnPort(port: PortToProbe, o: DetectOptions = {}): Promise<Detected | null> {
  const log = o.log ?? (() => undefined);
  for (const baud of o.bauds ?? PROBE_BAUDS) {
    if (o.cancelled?.()) return null;
    log(`${port.label}: trying ${baud} baud…`);
    try {
      const r = await probeAt(port, baud, log);
      if (r) return r;
    } catch { return null; } // can't open it: in use, or no permission
  }
  if (o.ft817) {
    for (const baud of FT817_BAUDS) {
      if (o.cancelled?.()) return null;
      log(`${port.label}: trying FT-817/857/897 at ${baud} baud…`);
      try { const r = await probeFt817(port, baud); if (r) return r; } catch { return null; }
    }
  }
  return null;
}

/** Look on several ports; the first radio found wins (a radio's second port, e.g. Yaesu's Standard COM, won't answer). */
export async function detectRadio(ports: PortToProbe[], o: DetectOptions = {}): Promise<{ port: PortToProbe; found: Detected } | null> {
  for (const p of ports) {
    if (o.cancelled?.()) return null;
    const found = await detectOnPort(p, o);
    if (found) return { port: p, found };
  }
  return null;
}
