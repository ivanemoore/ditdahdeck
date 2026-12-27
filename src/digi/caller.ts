// Keyboard modes (PSK, RTTY, Olivia, Feld Hell): spotting a station calling you in the received text
// ("K7STY de KW9D", "K7STY K7STY DE KW9D KW9D") so its call can go in the log bar. Tested in tests/caller.ts.

const CALL = '[A-Z0-9]{1,3}[0-9][A-Z]{1,4}(?:/[A-Z0-9]+)?';

/** Two calls a copying error apart (one or two letters added, lost or changed). */
export function nearCall(a: string, b: string): boolean {
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  }
  return d[a.length][b.length] <= 2;
}

/**
 * The latest "MYCALL [MYCALL…] DE CALL [CALL…]" in `text`: the caller, and where the match ends in `text`.
 * When the call came through two ways ("DE W7TY W7RTY", a letter lost in one copy), the copy seen most often in
 * `text` wins, the last one on a tie.
 */
export function findCaller(text: string, myCall: string): { call: string; end: number } | null {
  const me = myCall.toUpperCase().trim();
  if (!me) return null;
  const up = text.toUpperCase();
  const mine = me.replace(/[/]/g, '\\/');
  const re = new RegExp(`\\b${mine}(?:\\s+${mine})*\\s+DE((?:\\s+${CALL}\\b){1,3})`, 'g');
  const m = [...up.matchAll(re)].pop();
  if (!m) return null;
  const words = up.split(/[^A-Z0-9/]+/);
  const seen = (c: string) => words.filter((w) => w === c).length;
  const cands = m[1].trim().split(/\s+/).filter((c) => c !== me);
  if (!cands.length) return null;
  return { call: cands.reduce((best, c) => (seen(c) >= seen(best) ? c : best)), end: m.index! + m[0].length };
}

/**
 * Follows the received text and says when a caller should go in the call box. Each "… DE CALL" is used once, so
 * after Log empties the box the same caller still in the recent text isn't put back. A call you typed or clicked
 * stays; one put there by this is corrected when a cleaner copy of nearly the same call comes in.
 */
export class CallerWatch {
  private recent = '';
  private total = 0;
  private usedAt = 0;
  private auto = '';

  add(text: string) { this.recent = (this.recent + text).slice(-160); this.total += text.length; }

  /** The call to put in the call box now, or null. `box` is what the call box holds. */
  next(myCall: string, box: string): string | null {
    const f = findCaller(this.recent, myCall);
    if (!f) return null;
    const at = this.total - this.recent.length + f.end;
    if (at <= this.usedAt) return null;
    this.usedAt = at;
    const b = box.trim().toUpperCase();
    if (b === f.call) return null;
    if (b && !(b === this.auto && nearCall(b, f.call))) return null;
    this.auto = f.call;
    return f.call;
  }
}

/**
 * The keyboard modes' CQ / Answer / Exch / 73 buttons. Answer, Exch and 73 need their call: with none, those three
 * have `needsCall` and the screen asks for it rather than sending (they once went out as "{CALL}", which RTTY and
 * Feld Hell sent as "?CALL?").
 */
export function kbdMacros(o: { myCall: string; myName?: string; myGrid?: string; call: string; theirName?: string }): { label: string; text: string; needsCall: boolean }[] {
  const me = o.myCall.trim().toUpperCase() || 'MYCALL', c = o.call.trim().toUpperCase();
  const their = (o.theirName ?? '').trim(), name = (o.myName ?? '').trim().split(/\s+/)[0] || 'op';
  const need = !c;
  return [
    { label: 'CQ', text: `CQ CQ CQ de ${me} ${me} ${me} pse k`, needsCall: false },
    { label: 'Answer', text: `${c} ${c} de ${me} ${me} k`, needsCall: need },
    { label: 'Exch', text: `${c} de ${me} - thanks for the call${their ? ` ${their}` : ''}. ur RST 599 599. name ${name} qth ${o.myGrid || '?'}. btu ${c} de ${me} k`, needsCall: need },
    { label: '73', text: `${c} tnx fer the qso${their ? ` ${their}` : ''}. 73 de ${me} sk`, needsCall: need },
  ];
}
