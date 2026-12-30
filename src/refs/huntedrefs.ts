// Hunted lists for other programs: each program's own record of what you've worked (SOTA's chaser CSV from SOTAdata,
// WWFF's Logsearch export, and so on), so NEW SUMMIT, NEW WWFF… are right for contacts logged outside DitDahDeck.
// Any text or CSV file works: the references are picked out by their format.

/** The programs whose worked lists can be imported, with how their references look. */
export const HUNTED_FORMATS: Record<string, { re: RegExp; example: string; where: string }> = {
  SOTA: { re: /\b[A-Z0-9]{1,4}\/[A-Z]{2}-\d{3}\b/g, example: 'W7A/MN-001', where: 'SOTAdata: My results → Chaser log → download (CSV)' },
  WWFF: { re: /\b[A-Z0-9]{1,4}FF-\d{4}\b/g, example: 'KFF-1234', where: 'WWFF Logsearch: your hunter log → export' },
  WWBOTA: { re: /\bB\/[A-Z0-9]{1,4}-\d{3,5}\b/g, example: 'B/G-0001', where: 'wwbota.net: your hunter list → export' },
  GMA: { re: /\b[A-Z0-9]{1,4}\/[A-Z]{2}-\d{3}\b/g, example: 'DL/AL-001', where: 'cqgma.org: your chaser list → export' },
  HEMA: { re: /\b[A-Z0-9]{1,4}\/H[A-Z]{2}-\d{3}\b/g, example: 'G/HSP-001', where: 'HEMA: your chaser list → export' },
  PARC: { re: /\b[A-Z]{2}-(?:[A-Z]{2,3}-)?\d{4}\b/g, example: 'US-GA-7467', where: 'parc-community.com: your hunted list → export' },
};

/** References of this program found in a file's text, in capitals, once each. */
export function parseHuntedRefs(text: string, sig: string): string[] {
  const f = HUNTED_FORMATS[sig];
  if (!f) return [];
  return [...new Set((text.toUpperCase().match(f.re) ?? []).map((r) => r.trim()))];
}

export const HUNTED_REFS_KEY = 'ditdahdeck.huntedRefs.v1';
export function loadHuntedRefs(): Record<string, string[]> {
  try { const o = JSON.parse(localStorage.getItem(HUNTED_REFS_KEY) ?? '{}'); return o && typeof o === 'object' ? o : {}; } catch { return {}; }
}
export function saveHuntedRefs(m: Record<string, string[]>) { try { localStorage.setItem(HUNTED_REFS_KEY, JSON.stringify(m)); } catch { /* full */ } }
