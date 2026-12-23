// Turn a spoken call sign ("kilo seven sierra tango yankee", "K7 STY", "whiskey one alpha whiskey portable seven")
// into letters and digits. Used for saying calls into the log on the phone. No DOM here.

const WORDS: Record<string, string> = {
  alpha: 'A', alfa: 'A', bravo: 'B', charlie: 'C', charly: 'C', delta: 'D', echo: 'E', foxtrot: 'F', fox: 'F', golf: 'G',
  hotel: 'H', india: 'I', juliet: 'J', juliett: 'J', kilo: 'K', killo: 'K', keelo: 'K', lima: 'L', mike: 'M', november: 'N',
  oscar: 'O', papa: 'P', quebec: 'Q', romeo: 'R', sierra: 'S', tango: 'T', uniform: 'U', victor: 'V', whiskey: 'W', whisky: 'W',
  xray: 'X', 'x-ray': 'X', exray: 'X', yankee: 'Y', zulu: 'Z',
  // Common ham alternatives and mishearings
  america: 'A', boston: 'B', canada: 'C', denmark: 'D', england: 'E', france: 'F', germany: 'G', honolulu: 'H', italy: 'I',
  japan: 'J', kilowatt: 'K', king: 'K', london: 'L', mexico: 'M', norway: 'N', ontario: 'O', pacific: 'P', queen: 'Q',
  radio: 'R', santiago: 'S', sugar: 'S', tokyo: 'T', united: 'U', victoria: 'V', washington: 'W', yokohama: 'Y', zanzibar: 'Z',
  zero: '0', oh: '0', one: '1', won: '1', two: '2', to: '2', too: '2', three: '3', tree: '3', four: '4', for: '4', fower: '4',
  five: '5', fife: '5', six: '6', seven: '7', eight: '8', ate: '8', nine: '9', niner: '9',
  stroke: '/', slash: '/', portable: '/P', mobile: '/M',
};
const FILLER = new Set(['this', 'is', 'de', 'the', 'and', 'uh', 'um', 'call', 'sign', 'callsign', 'station', 'please', 'copy', 'over']);

/** Plausible amateur call sign (with an optional /P, /M, /7 or prefix/). */
export const looksLikeCall = (s: string) => /^([A-Z0-9]{1,4}\/)?[A-Z0-9]{1,3}[0-9][A-Z0-9]{0,3}[A-Z](\/[A-Z0-9]{1,4})?$/.test(s);

/** One recognized phrase → a call sign (or '' if it doesn't look like one). */
export function spokenToCall(text: string): string {
  const tokens = text.toLowerCase().replace(/[.,!?]/g, ' ').replace(/x ray/g, 'xray').split(/\s+/).filter(Boolean);
  let out = '';
  for (const t of tokens) {
    if (FILLER.has(t)) continue;
    if (WORDS[t] !== undefined) { out += WORDS[t]; continue; }
    // Already letters/digits ("k7sty", "K7", "7"), or a recognizer's spelled-out letters ("k.").
    if (/^[a-z0-9/]+$/.test(t) && t.length <= 8) { out += t.toUpperCase(); continue; }
    return '';   // a word we don't know: probably not a call sign
  }
  out = out.replace(/\/+/g, '/').replace(/^\//, '').replace(/\/$/, '');
  return looksLikeCall(out) ? out : '';
}

/** The first of the recognizer's guesses that makes a call sign. */
export function bestCall(alternatives: string[]): string {
  for (const a of alternatives) { const c = spokenToCall(a); if (c) return c; }
  return '';
}
