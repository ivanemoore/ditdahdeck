// WPX prefix of a callsign (CQ WPX rules, also the PRO contests' multiplier):
//  - the letters and digits up to and including the last digit before the suffix: N8BJQ → N8, WB2OSZ → WB2,
//    2E0ABC → 2E0, 9A1A → 9A1, YT2000A → YT2000;
//  - a call with no digit gets a 0 after its first two letters: RAEM → RA0;
//  - a prefix before a slash replaces it: VE3/K7STY → VE3, KH6/K7STY → KH6, PA/K7STY → PA0;
//  - a single digit after a slash replaces the call's digit: K7STY/6 → K6;
//  - /P, /M, /MM, /AM, /QRP, /A and the like are ignored.
const SUFFIXES = new Set(['P', 'M', 'MM', 'AM', 'QRP', 'QRPP', 'A', 'B', 'R', 'LH', 'LGT', 'J', 'E']);

function basePrefix(call: string): string {
  const m = /^(.*\d)[A-Z]+$/.exec(call);
  if (m) return m[1];
  if (/\d/.test(call)) return call; // ends in a digit (a bare prefix such as VE3)
  return `${call.slice(0, 2)}0`;
}

export function wpxPrefix(raw: string): string {
  const call = raw.trim().toUpperCase().replace(/\s+/g, '');
  if (!call) return '';
  const parts = call.split('/').filter(Boolean);
  const kept = parts.filter((p, i) => i === 0 || !SUFFIXES.has(p));
  if (kept.length === 1) return basePrefix(kept[0]);
  const [a, b] = kept;
  // CALL/7: the district digit replaces the call's.
  if (/^\d$/.test(b)) return basePrefix(a).replace(/\d+$/, '') + b;
  // The shorter part is the prefix (VE3/K7STY, K7STY/VE3); a tie goes to the first.
  const pre = b.length < a.length ? b : a;
  return /\d$/.test(pre) ? pre : /\d/.test(pre) ? basePrefix(pre) : `${pre}0`;
}
