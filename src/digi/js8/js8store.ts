// JS8 stored messages, relays and timed heartbeats (the parts that don't need the radio).
//
// - Inbox: messages sent to you (JS8Call's "MSG" command, and any directed text), kept between sessions.
// - Waiting: messages you've written for a station that isn't on; when they're heard, DitDahDeck says so and you send
//   it with one click. Nothing here transmits by itself.
// - Relays: "THEM: YOU>DEST text" asks you to pass a message on. DitDahDeck shows a Relay button; it never relays
//   unasked.
// - Heartbeats on a timer: off by default; only when the radio is idle and you haven't sent anything for a while.

export interface Js8Msg { id: string; from: string; to: string; text: string; t: number; read?: boolean; relayTo?: string; done?: boolean }
export interface Js8Store { inbox: Js8Msg[]; waiting: Js8Msg[] }

const KEY = 'ditdahdeck.js8store';
const MAX_INBOX = 200;

export function loadStore(ls: Pick<Storage, 'getItem'> | undefined = globalThis.localStorage): Js8Store {
  try {
    const v = JSON.parse(ls?.getItem(KEY) ?? 'null') as Partial<Js8Store> | null;
    return { inbox: Array.isArray(v?.inbox) ? v!.inbox : [], waiting: Array.isArray(v?.waiting) ? v!.waiting : [] };
  } catch { return { inbox: [], waiting: [] }; }
}
export function saveStore(s: Js8Store, ls: Pick<Storage, 'setItem'> | undefined = globalThis.localStorage) {
  try { ls?.setItem(KEY, JSON.stringify({ inbox: s.inbox.slice(-MAX_INBOX), waiting: s.waiting })); } catch { /* full or private mode */ }
}

const strip = (s: string) => s.replace(/\s*♢\s*$/, '').trim();

/**
 * What a finished message to you is: a stored message (MSG), a relay request ("YOU>DEST text"), or plain text.
 * `text` is the decoded line ("N0ABC: K7STY MSG HELLO ♢"), `me` your call.
 */
export function parseToMe(text: string, me: string): { from: string; kind: 'msg' | 'relay' | 'text'; body: string; relayTo?: string } | null {
  me = me.toUpperCase();
  const m = strip(text).match(/^([A-Z0-9/]+):\s+(.*)$/i);
  if (!m || !me) return null;
  const from = m[1].toUpperCase();
  let rest = m[2].trim();
  // Relay: "ME>DEST text", or through more stations "ME>B>DEST text" (we pass it to B with "DEST>" kept in front).
  const r = rest.match(/^([A-Z0-9/]+)>([A-Z0-9/>]+?)\s+(.*)$/i);
  if (r && r[1].toUpperCase() === me) {
    const hops = r[2].toUpperCase().split('>').filter(Boolean);
    return { from, kind: 'relay', relayTo: hops[0], body: `${hops.slice(1).map((h) => `${h}>`).join('')}${hops.length > 1 ? ' ' : ''}${r[3]}`.trim() };
  }
  if (!rest.toUpperCase().startsWith(`${me} `) && rest.toUpperCase() !== me) return null;
  rest = rest.slice(me.length).trim();
  if (/^MSG\b/i.test(rest)) return { from, kind: 'msg', body: rest.replace(/^MSG\s*/i, '') };
  return { from, kind: 'text', body: rest };
}

/** Add a message to the inbox (not twice: the same text from the same station within 10 minutes counts once). */
export function addInbox(s: Js8Store, m: Omit<Js8Msg, 'id'>): Js8Msg | null {
  if (s.inbox.some((x) => x.from === m.from && x.text === m.text && Math.abs(x.t - m.t) < 10 * 60_000)) return null;
  const msg = { ...m, id: `${m.t.toString(36)}${Math.random().toString(36).slice(2, 6)}` };
  s.inbox.push(msg);
  if (s.inbox.length > MAX_INBOX) s.inbox.splice(0, s.inbox.length - MAX_INBOX);
  return msg;
}

/** What to send to pass a relayed message on: to the next station, with who it's from. */
export const relayText = (m: Pick<Js8Msg, 'from' | 'text'>) => `${m.text} DE ${m.from}`.trim();

/** The messages waiting for this station (case doesn't matter, nor a /P after the call). */
export const waitingFor = (s: Js8Store, call: string) => {
  const base = (c: string) => c.toUpperCase().replace(/\/(P|M|MM|QRP|\d)$/, '');
  return s.waiting.filter((w) => !w.done && base(w.to) === base(call));
};

/** Is a timed heartbeat due? Only when on, idle, and nothing sent for `everyMin` minutes. */
export function heartbeatDue(o: { everyMin: number; lastTxAt: number; now: number; idle: boolean; listening: boolean }): boolean {
  if (!o.everyMin || o.everyMin < 10 || !o.idle || !o.listening) return false; // at most every 10 minutes, as JS8Call
  return o.now - o.lastTxAt >= o.everyMin * 60_000;
}
