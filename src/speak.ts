// Spoken spot alerts: "N0ABC, park US 0262, 20 meters, CW". Uses the system's text-to-speech.
import type { Spot } from './spots/spots';

const PHONETIC = 'ALFA BRAVO CHARLIE DELTA ECHO FOXTROT GOLF HOTEL INDIA JULIETT KILO LIMA MIKE NOVEMBER OSCAR PAPA QUEBEC ROMEO SIERRA TANGO UNIFORM VICTOR WHISKEY XRAY YANKEE ZULU'.split(' ');

/** A callsign as speech: letters one by one (or phonetics), digits as words, "/" as "stroke". */
export function sayCall(call: string, phonetic = false): string {
  return [...call.toUpperCase()].map((c) => (c === '/' ? 'stroke' : /[A-Z]/.test(c) ? (phonetic ? PHONETIC[c.charCodeAt(0) - 65] : c) : c)).join(' ');
}
/** "US-0262" → "US 0 2 6 2" so it isn't read as a year or a number. */
const sayRef = (r: string) => r.replace(/-/g, ' ').replace(/\d/g, (d) => ` ${d}`).replace(/\s+/g, ' ').trim();
const MODE_WORD: Record<string, string> = { SSB: 'S S B', CW: 'C W', FT8: 'F T 8', FT4: 'F T 4', FM: 'F M', AM: 'A M', RTTY: 'R T T Y' };

export function spotSpeech(sp: Spot, band: string | null, phonetic = false): string {
  const parts = [sayCall(sp.call, phonetic)];
  const r = sp.refs[0]?.id;
  if (r && sp.sig !== 'DX') parts.push(`${sp.sig === 'POTA' ? 'park' : sp.sig === 'SOTA' ? 'summit' : sp.sig} ${sayRef(r)}`);
  if (band) parts.push(band === '70c' ? '70 centimeters' : `${band} meters`);
  if (sp.mode) parts.push(MODE_WORD[sp.mode] ?? sp.mode);
  return parts.join(', ');
}

let last = 0;
export function speak(text: string, volume = 1) {
  if (typeof speechSynthesis === 'undefined') return;
  // Don't pile up: if several alerts land together, say the first and skip the rest for a few seconds.
  if (Date.now() - last < 4000 && speechSynthesis.speaking) return;
  last = Date.now();
  const u = new SpeechSynthesisUtterance(text);
  u.rate = 1.05; u.volume = Math.max(0, Math.min(1, volume));
  speechSynthesis.speak(u);
}
export const canSpeak = () => typeof speechSynthesis !== 'undefined';
