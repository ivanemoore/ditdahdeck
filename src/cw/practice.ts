// CW practice: the parts with no screen or sound, so they can be tested.
// - Splitting a recorded QSO into "overs" (one station's transmission) and telling the two stations apart.
// - A paddle keyer (iambic A and B) and a decoder for what the user keys, from key-down / key-up times.
// - Comparing what was sent with what was expected, and made-up practice QSOs.
import { MORSE } from '../sounds';

/** Morse for practice: letters, figures and the usual punctuation and prosigns. */
export const PRACTICE_MORSE: Record<string, string> = {
  ...MORSE, '?': '..--..', '.': '.-.-.-', ',': '--..--', '=': '-...-', '+': '.-.-.',
};
const PROSIGNS: Record<string, string> = { '<AR>': '.-.-.', '<SK>': '...-.-', '<KN>': '-.--.', '<BT>': '-...-', '<BK>': '-...-.-' };
const REVERSE = new Map<string, string>([
  ...Object.entries(PRACTICE_MORSE).map(([c, m]) => [m, c] as [string, string]),
  ['...-.-', '<SK>'], ['-.--.', '<KN>'], ['-...-.-', '<BK>'],
]);
export const decodeCode = (code: string) => REVERSE.get(code) ?? '*';

/** Element pattern for a text: [down, up, down, up …] in dits (1 = dit, 3 = dah or letter gap, 7 = word gap). */
export function ditPattern(text: string, farnsworthGap = 1): number[] {
  const out: number[] = [];
  const words = text.toUpperCase().replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  words.forEach((w, wi) => {
    // Prosigns like <AR> are one run of elements with no letter gap.
    const toks = w.match(/<[A-Z]{2}>|./g) ?? [];
    const codes = toks.map((t) => PROSIGNS[t] ?? PRACTICE_MORSE[t]).filter(Boolean) as string[];
    codes.forEach((code, ci) => {
      [...code].forEach((el, ei) => {
        out.push(el === '.' ? 1 : 3);
        const last = ei === code.length - 1;
        out.push(!last ? 1 : ci < codes.length - 1 ? 3 * farnsworthGap : wi < words.length - 1 ? 7 * farnsworthGap : 0);
      });
    });
  });
  if (out.length) out.pop();
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// Overs: a recording's decoded characters, each with the time it was decoded and the tone it was heard at.
export interface DecodedChar { t: number; ch: string; tone: number; wpm: number }
export interface Over { start: number; end: number; text: string; side: 'A' | 'B'; tone: number; wpm: number }

/**
 * Split decoded characters into overs at pauses longer than `gapSec`, then say which station sent each.
 * Two stations are usually on slightly different tones (each zero-beats a little differently), so when the overs
 * fall into two tone groups at least `toneSplitHz` apart, the tone decides; otherwise the overs alternate.
 */
export function segmentOvers(chars: DecodedChar[], gapSec = 2.2, toneSplitHz = 35): Over[] {
  const overs: Over[] = [];
  let cur: DecodedChar[] = [];
  const flush = () => {
    const text = cur.map((c) => c.ch).join('').replace(/\s+/g, ' ').trim();
    if (text) {
      const letters = cur.filter((c) => c.ch.trim());
      const avg = (f: (c: DecodedChar) => number) => letters.reduce((s, c) => s + f(c), 0) / Math.max(1, letters.length);
      // The audio of an over starts a little before its first decoded character (that's decoded after it ends).
      overs.push({ start: Math.max(0, cur[0].t - 1.2), end: cur.at(-1)!.t + 0.4, text, side: 'A', tone: Math.round(avg((c) => c.tone)), wpm: Math.round(avg((c) => c.wpm)) });
    }
    cur = [];
  };
  for (const c of chars) {
    if (cur.length && c.t - cur.at(-1)!.t > gapSec) flush();
    cur.push(c);
  }
  flush();
  if (!overs.length) return overs;
  // Two tone groups? Split at the biggest gap between the sorted tones.
  const tones = overs.map((o) => o.tone).sort((a, b) => a - b);
  let cut = -1, best = 0;
  for (let i = 1; i < tones.length; i++) if (tones[i] - tones[i - 1] > best) { best = tones[i] - tones[i - 1]; cut = (tones[i] + tones[i - 1]) / 2; }
  if (best >= toneSplitHz) {
    const firstLow = overs[0].tone < cut;
    for (const o of overs) o.side = (o.tone < cut) === firstLow ? 'A' : 'B';
  } else {
    overs.forEach((o, i) => { o.side = i % 2 ? 'B' : 'A'; });
  }
  return overs;
}

// ---------------------------------------------------------------------------------------------------------------
/**
 * Decodes the user's keying from key-down / key-up times (ms). It learns the speed from the elements it sees, so
 * it follows a straight key or a paddle at any speed.
 */
export class TimingDecoder {
  onText: ((t: string) => void) | null = null;
  ditMs: number;
  private code = '';
  private downAt = 0;
  private upAt = 0;
  private isDown = false;
  private flushed = true;
  private timer: ReturnType<typeof setTimeout> | null = null;
  constructor(wpm = 18, private auto = true) { this.ditMs = 1200 / wpm; }
  get wpm() { return Math.round(1200 / this.ditMs); }
  down(t = performance.now()) {
    if (this.isDown) return;
    this.isDown = true; this.downAt = t;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }
  up(t = performance.now()) {
    if (!this.isDown) return;
    this.isDown = false; this.upAt = t;
    const d = t - this.downAt;
    if (d < 8) return; // contact bounce
    const dah = d > this.ditMs * 2;
    this.code += dah ? '-' : '.';
    // Follow the speed: a dit is about a third of a dah.
    if (this.auto) { const est = dah ? d / 3 : d; this.ditMs = Math.max(20, Math.min(240, this.ditMs * 0.8 + est * 0.2)); }
    this.flushed = false;
    this.schedule();
  }
  private schedule() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => this.gap(performance.now()), this.ditMs * 2.5);
  }
  /** Called by the timer, or by tests with a time, to end a letter or word after a pause. */
  gap(now: number) {
    if (this.isDown) return;
    const g = now - this.upAt;
    if (this.code && g > this.ditMs * 2) { this.onText?.(decodeCode(this.code)); this.code = ''; }
    if (!this.code && !this.flushed && g > this.ditMs * 5) { this.onText?.(' '); this.flushed = true; return; }
    if (!this.flushed) { if (this.timer) clearTimeout(this.timer); this.timer = setTimeout(() => this.gap(performance.now()), this.ditMs * 3); }
  }
  /** Time of the last key-up (ms), for "you've stopped sending". */
  lastUp() { return this.isDown ? performance.now() : this.upAt; }
  reset() { this.code = ''; this.flushed = true; if (this.timer) clearTimeout(this.timer); this.timer = null; }
}

/**
 * An iambic paddle keyer. Squeeze both paddles for alternating dits and dahs; mode B adds one more element after
 * letting go of a squeeze. It calls key(true/false) for the sidetone and the decoder.
 */
export class IambicKeyer {
  private dit = false;
  private dah = false;
  private running = false;
  private last: '.' | '-' | '' = '';
  private ditMem = false;
  private dahMem = false;
  /** The paddle pressed last (Ultimatic sends it while both are held). */
  private lastPressed: 'dit' | 'dah' | '' = '';
  constructor(public wpm: number, public mode: 'A' | 'B' | 'U', private key: (down: boolean) => void,
    private sleep: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms))) {}
  paddle(which: 'dit' | 'dah', down: boolean) {
    // A press while an element is being sent is remembered and sent next (paddle memory).
    if (down) this.lastPressed = which;
    if (which === 'dit') { this.dit = down; if (down && this.running) this.ditMem = true; } else { this.dah = down; if (down && this.running) this.dahMem = true; }
    if (down && !this.running) void this.run();
  }
  private async run() {
    this.running = true;
    try {
      for (;;) {
        const ditMs = 1200 / this.wpm;
        const alt = this.last === '.' ? '-' : '.';
        let next: '.' | '-' | '' = '';
        // Ultimatic: with both held, the paddle pressed last keeps sending; iambic alternates.
        if (this.mode === 'U' && this.dit && this.dah) next = this.lastPressed === 'dah' ? '-' : '.';
        else if ((this.dit && this.dah) || (this.ditMem && this.dahMem)) next = alt;
        else if (this.dit || this.ditMem) next = '.';
        else if (this.dah || this.dahMem) next = '-';
        // Mode B: letting go of a squeeze still sends one more, opposite element.
        else if (this.mode === 'B' && this.squeezed) next = alt;
        if (!next) break;
        this.squeezed = this.dit && this.dah;
        if (next === '.') this.ditMem = false; else this.dahMem = false;
        this.last = next;
        this.key(true);
        await this.sleep(next === '.' ? ditMs : 3 * ditMs);
        this.key(false);
        await this.sleep(ditMs);
        // A paddle pressed during the element is remembered (memory) and sent next.
      }
    } finally { this.running = false; this.last = ''; this.squeezed = false; }
  }
  private squeezed = false;
}

// ---------------------------------------------------------------------------------------------------------------
/** How close what was sent is to what was expected: share of words matched, in order (0–1), and which. */
export function compareCopy(expected: string, got: string): { score: number; words: { w: string; ok: boolean }[] } {
  const norm = (s: string) => s.toUpperCase().replace(/<(AR|SK|KN|BT|BK)>/g, ' $1 ').replace(/[^A-Z0-9/?=+ ]/g, ' ').split(/\s+/).filter(Boolean);
  const a = norm(expected), b = norm(got);
  // Longest common subsequence of words.
  const dp = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const words: { w: string; ok: boolean }[] = [];
  let i = 0, j = 0;
  while (i < a.length) {
    if (j < b.length && a[i] === b[j]) { words.push({ w: a[i], ok: true }); i++; j++; }
    else if (j < b.length && dp[i][j + 1] >= dp[i + 1][j]) j++;
    else { words.push({ w: a[i], ok: false }); i++; }
  }
  return { score: a.length ? dp[0][0] / a.length : 1, words };
}

/** Split an over into pieces of about `n` words, for copying a bit at a time. */
export function chunkWords(text: string, n: number): string[] {
  const w = text.split(/\s+/).filter(Boolean);
  if (!n || n >= w.length) return w.length ? [w.join(' ')] : [];
  const out: string[] = [];
  for (let i = 0; i < w.length; i += n) out.push(w.slice(i, i + n).join(' '));
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
/** A made-up QSO for practice (no recording needed). `me` is your call, on side B. */
export interface QsoFacts { call?: string; name?: string; st?: string; park?: string; rst?: string }
export function generatedQso(kind: 'pota' | 'ragchew' | 'contest', me: string, seed = Date.now(), facts: QsoFacts = {}): { title: string; overs: { side: 'A' | 'B'; text: string }[] } {
  let s = seed % 2147483647 || 1;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 8; i++) rnd(); // the first few values follow the seed too closely
  const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const call = () => `${pick(['K', 'W', 'N', 'AA', 'KD', 'WB', 'VE', 'KC'])}${Math.floor(rnd() * 10)}${Array.from({ length: 2 + Math.floor(rnd() * 2) }, () => pick([...letters])).join('')}`;
  const clean = (v?: string) => v?.toUpperCase().replace(/[^A-Z0-9/-]/g, '') || undefined;
  const other = clean(facts.call) ?? call();
  const my = (me || 'K7STY').toUpperCase();
  const name = clean(facts.name?.split(/\s+/)[0]) ?? pick(['BOB', 'JIM', 'SUE', 'TOM', 'ANN', 'BILL', 'MARY', 'DAVE', 'RON', 'KAY']);
  const myName = pick(['IVAN', 'AL', 'ED', 'JOE', 'PAT']);
  const st = clean(facts.st) ?? pick(['AZ', 'CA', 'TX', 'OH', 'NY', 'FL', 'CO', 'WA', 'MN', 'GA']);
  const rst = (facts.rst && /^[1-5][1-9][1-9N]?$/.test(facts.rst) ? facts.rst.replace(/99$/, 'NN') : undefined) ?? pick(['5NN', '579', '599', '559', '449']);
  const park = clean(facts.park) ?? `US-${1000 + Math.floor(rnd() * 8000)}`;
  if (kind === 'pota') return {
    title: `POTA: ${other} at ${park}`,
    overs: [
      { side: 'A', text: `CQ POTA CQ POTA DE ${other} ${other} K` },
      { side: 'B', text: `${my}` },
      { side: 'A', text: `${my} TU UR ${rst} ${rst} ${st} ${st} BK` },
      { side: 'B', text: `BK TU ${rst} ${pick(['AZ', 'NM', 'UT'])} 73` },
      { side: 'A', text: `TU 73 ${park} QRZ` },
    ],
  };
  if (kind === 'contest') return {
    title: `Contest: ${other}`,
    overs: [
      { side: 'A', text: `CQ TEST ${other} ${other}` },
      { side: 'B', text: `${my}` },
      { side: 'A', text: `${my} 5NN ${st}` },
      { side: 'B', text: `TU 5NN AZ` },
      { side: 'A', text: `TU ${other} TEST` },
    ],
  };
  return {
    title: `Ragchew: ${other} (${name}, ${st})`,
    overs: [
      { side: 'A', text: `CQ CQ CQ DE ${other} ${other} ${other} PSE K` },
      { side: 'B', text: `${other} DE ${my} ${my} K` },
      { side: 'A', text: `${my} DE ${other} GM ES TNX FER CALL = UR RST ${rst} ${rst} = NAME ${name} ${name} = QTH ${st} = HW CPY? ${my} DE ${other} KN` },
      { side: 'B', text: `${other} DE ${my} R TNX ${name} = UR RST ${pick(['579', '599', '569'])} = NAME ${myName} = QTH AZ = ${other} DE ${my} KN` },
      { side: 'A', text: `${my} DE ${other} FB ${myName} TNX FER QSO ES 73 = ${my} DE ${other} <SK>` },
      { side: 'B', text: `${other} DE ${my} TNX 73 <SK>` },
    ],
  };
}

// ---------------------------------------------------------------------------------------------------------------
// LICW (Long Island CW Club) Beginners Carousels: characters introduced three at a time in the club's order,
// at 12 WPM characters with 8 WPM spacing to start. Prosigns are written <AR>, <SK>, <BT>, <BK>.
export const LICW: { id: 'BC1' | 'BC2'; lessons: string[][] }[] = [
  { id: 'BC1', lessons: [['R', 'E', 'A'], ['T', 'I', 'N'], ['P', 'S', 'G'], ['L', 'C', 'D'], ['H', 'O', 'F'], ['U', 'W', 'B']] },
  { id: 'BC2', lessons: [['K', 'M', 'Y'], ['5', '9', ','], ['Q', 'X', 'V'], ['7', '3', '?'], ['<AR>', '<SK>', '<BT>'], ['1', '6', '.'], ['Z', 'J', '/'], ['2', '8', '<BK>'], ['4', '0']] },
];
export type DrillScope = 'new' | 'review' | 'all';
export type DrillGroup = 1 | 2 | 3 | 'words';

/** The characters a drill uses: the lesson's own, the lesson with every one before it, or everything learned. */
export function lessonChars(carousel: 'BC1' | 'BC2', lesson: number, scope: DrillScope): string[] {
  const bc1 = LICW[0].lessons.flat();
  const c = LICW.find((x) => x.id === carousel)!;
  const own = c.lessons[lesson] ?? [];
  if (scope === 'new') return own;
  if (scope === 'all') return carousel === 'BC1' ? bc1 : [...bc1, ...LICW[1].lessons.flat()];
  const before = c.lessons.slice(0, lesson + 1).flat();
  return carousel === 'BC1' ? before : [...bc1, ...before];
}

/** Words and QSO abbreviations for "short-word" practice; only those made of the drill's characters are used. */
export const DRILL_WORDS = ('ES TNX TU FB UR RST NAME QTH RIG ANT WX AGN PSE HR GE GM GA GN OM YL CQ DE K R BK 73 5NN 599 579 ' +
  'SRI CPY HW OK FER ABT ANT PWR WATTS TEMP SUN RAIN WIND THE AND FOR ARE NOT BUT HAD HAS HIS HER ONE OUR OUT SEE TWO ' +
  'NEW NOW OLD SAID TIME WEAR READ RATE TREE TEA EAT ATE ART RAT TAR NET TEN TIN PIN SIP PEG GAS SAG DIG LID CLIP ' +
  'COLD HOLD FOLD HELD SHE HE OF OFF ON SO GO NO HI FAR BEAR WEB WOW BOW BUD BUT TUBE FOUR FIVE SEVEN THREE NINE ZERO').split(' ');

/** Word for one prompt: a few random characters, or a word using only the allowed ones. */
export function drillItem(chars: string[], group: DrillGroup, rnd: () => number, weight: (ch: string) => number = () => 1): string {
  const pick = () => {
    const ws = chars.map(weight), sum = ws.reduce((a, b) => a + b, 0);
    let r = rnd() * sum;
    for (let i = 0; i < chars.length; i++) { r -= ws[i]; if (r <= 0) return chars[i]; }
    return chars.at(-1)!;
  };
  if (group === 'words') {
    const ok = new Set(chars);
    const words = DRILL_WORDS.filter((w) => [...w].every((c) => ok.has(c)));
    if (words.length >= 3) return words[Math.floor(rnd() * words.length)];
    group = 3;
  }
  let s = '';
  for (let i = 0; i < group; i++) s += pick();
  return s;
}

/** Characters compared one by one (for per-character scores). Prosigns count as one character. */
export const charsOf = (s: string) => s.toUpperCase().replace(/\s+/g, '').match(/<[A-Z]{2}>|./g) ?? [];

/** Your weakest characters: the lowest share right, among those tried at least `minTries` times. */
export function weakestChars(stats: Record<string, [number, number]>, n = 6, minTries = 3): string[] {
  return Object.entries(stats).filter(([, [, t]]) => t >= minTries)
    .map(([c, [ok, t]]) => ({ c, r: ok / t, t })).filter((x) => x.r < 0.97)
    .sort((a, b) => a.r - b.r || b.t - a.t).slice(0, n).map((x) => x.c);
}

// ---------------------------------------------------------------------------------------------------------------
// Sharing recordings: a JSON file with the audio as base64, so a recording can move between your devices or to a friend.
export interface RecFile { app: 'DitDahDeck'; kind: 'cw-recording'; version: 1; recs: { id: string; title: string; date: string; freqHz: number; rate: number; pcm: string; chars: DecodedChar[]; overs: Over[] }[] }
const toB64 = (buf: ArrayBuffer) => { const u = new Uint8Array(buf); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };
const fromB64 = (b: string) => { const s = atob(b); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u.buffer; };
export function recsToFile(recs: { id: string; title: string; date: string; freqHz: number; rate: number; pcm: ArrayBuffer; chars: DecodedChar[]; overs: Over[] }[]): string {
  const f: RecFile = { app: 'DitDahDeck', kind: 'cw-recording', version: 1, recs: recs.map((r) => ({ ...r, pcm: toB64(r.pcm) })) };
  return JSON.stringify(f);
}
export function recsFromFile(text: string): { id: string; title: string; date: string; freqHz: number; rate: number; pcm: ArrayBuffer; chars: DecodedChar[]; overs: Over[] }[] {
  const f = JSON.parse(text) as RecFile;
  if (f?.kind !== 'cw-recording' || !Array.isArray(f.recs)) throw new Error('not a DitDahDeck CW recording file');
  return f.recs.filter((r) => typeof r.pcm === 'string' && Number(r.rate) > 0).map((r) => ({
    id: String(r.id || `${Date.now()}-${Math.random().toString(36).slice(2)}`), title: String(r.title ?? 'Recording').slice(0, 200), date: String(r.date ?? new Date().toISOString()),
    freqHz: Number(r.freqHz) || 0, rate: Number(r.rate), pcm: fromB64(r.pcm), chars: Array.isArray(r.chars) ? r.chars : [], overs: Array.isArray(r.overs) ? r.overs : [],
  }));
}
