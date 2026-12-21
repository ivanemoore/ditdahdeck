// Reading a keyboard-mode QSO: who is sending (for PSK Reporter), and the details worth putting in the log
// bar when you click a callsign (their report, name, QTH, grid).

const CALL = /^(?=.*\d)(?=.*[A-Z])[A-Z0-9]{1,3}[0-9][A-Z0-9]{0,3}[A-Z](?:\/[A-Z0-9]{1,4})?$|^[A-Z0-9]{1,4}\/[A-Z0-9]{1,3}[0-9][A-Z0-9]{0,3}[A-Z](?:\/[A-Z0-9]{1,4})?$/;
export const isCall = (s: string) => CALL.test(s.toUpperCase()) && !/^\d+[A-Z]?$/.test(s);

/** Stations identifying themselves in the text: "DE K7STY", "CQ CQ DE K7STY K7STY", "K7STY DE W1AW". */
export function sendersIn(text: string): string[] {
  const out = new Set<string>();
  for (const m of text.toUpperCase().matchAll(/\bDE\s+([A-Z0-9/]{3,12})\b/g)) if (isCall(m[1])) out.add(m[1]);
  return [...out];
}

export interface QsoDetails { rst?: string; name?: string; qth?: string; grid?: string }

/** What the other station told us, from the text they sent. */
export function detailsFrom(text: string): QsoDetails {
  const t = text.toUpperCase().replace(/\s+/g, ' ');
  const last = (re: RegExp) => { let v: string | undefined; for (const m of t.matchAll(re)) v = m[1]; return v; };
  const d: QsoDetails = {};
  d.rst = last(/\b(?:UR|YR|YOUR)\s+(?:RST\s+(?:IS\s+)?)?([1-5][1-9][1-9]|[1-5][1-9])\b/g) ?? last(/\bRST\s+(?:IS\s+)?([1-5][1-9][1-9]|[1-5][1-9])\b/g);
  d.name = last(/\b(?:NAME|OP|NAME HR|NAME IS|OP IS|NAME HERE IS)\s+(?:IS\s+|HR\s+)?([A-Z]{2,12})\b/g);
  if (d.name && ['IS', 'HR', 'HERE'].includes(d.name)) d.name = undefined;
  d.qth = last(/\bQTH\s+(?:IS\s+|HR\s+)?([A-Z][A-Z .]{1,30}?)(?=\s(?:NAME|OP|RST|UR|GRID|LOC|HW|BTU|DE|K|KN|SK)\b|[,.]|$)/g)?.trim();
  d.grid = last(/\b(?:GRID|LOC|LOCATOR|QRA)\s+(?:IS\s+)?([A-R]{2}[0-9]{2}(?:[A-X]{2})?)\b/g);
  return d;
}
