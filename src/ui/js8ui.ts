// Built-in JS8 on the Digital screen: records each JS8 cycle from the radio's audio (one speed, or two at once),
// decodes it in a worker, and shows the band activity, the calls heard and messages for you. Sending builds
// JS8Call's frames from what you type (a CQ, a heartbeat, a directed command or free text) and transmits one frame a
// cycle. Optional: answer SNR?, GRID? and INFO? automatically, as JS8Call does; report decodes to PSK Reporter.
import { COSTAS, formatSnr, JS8_SUBMODES, type Js8Submode } from '../digi/js8/js8modes';
import type { Js8Decode } from '../digi/js8/js8';
import type { Js8TxFrame } from '../digi/js8/varicode';
// The JS8 codec (frames, text and audio) loads the first time JS8 decodes or sends.
type Js8Codec = typeof import('../digi/js8/js8') & typeof import('../digi/js8/varicode');
let codec: Js8Codec | null = null;
let codecLoading: Promise<Js8Codec> | null = null;
const loadCodec = () => (codecLoading ??= Promise.all([import('../digi/js8/js8'), import('../digi/js8/varicode')]).then(([a, b]) => (codec = { ...a, ...b } as Js8Codec)));
import type { PskReporter } from '../net/pskreporter';
import type { Radio, RadioState } from '../radio/types';
import { save as saveSettings, type Settings } from '../settings';
import type { WaterfallStrip } from '../waterfall';
import { viewGet, viewSet } from '../viewstate';
import { addInbox, heartbeatDue, loadStore, parseToMe, relayText, saveStore, waitingFor, type Js8Msg } from '../digi/js8/js8store';

type SubName = 'Normal' | 'Fast' | 'Turbo' | 'Slow';

export interface Js8Deps {
  settings: () => Settings;
  st: () => RadioState;
  radio: () => Radio | null;
  wf: WaterfallStrip;
  playTx: (samples: Float32Array, rate: number, onEnd: () => void, startAt?: number, clock?: () => number) => Promise<{ stop(): void }>;
  setPtt: (on: boolean, maxMs?: number) => Promise<void>;
  flash: (msg: string, bad?: boolean) => void;
  log: (dir: string, text: string) => void;
  powerOk: (kind: 'digital' | 'CW') => Promise<boolean>;
  openCallCard: (call: string) => void;
  psk: () => PskReporter;
  qCall: HTMLInputElement; qMode: HTMLSelectElement;
  /** Show the stations heard (with grids) on the map; null clears it. */
  showHeard?: (list: { call: string; grid: string; snr: number; toMe?: boolean }[] | null, onClick?: (call: string) => void) => void;
}

const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector(sel) as T;
const inp = (sel: string) => $(sel) as HTMLInputElement;
const esc = (s: string | undefined | null) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const hhmm = (t: number) => new Date(t).toISOString().slice(11, 16);
const CALL_RE = /^(?:[A-Z0-9]{1,3}\/)?[A-Z0-9]{1,3}\d[A-Z0-9]{0,3}[A-Z](?:\/[A-Z0-9]{1,4})?$/;

interface ActLine { text: string; t: number; snr: number | null; low: boolean; tx?: boolean; open: boolean; toMe: boolean; from?: string; cmd?: string }
interface Act { freq: number; sub: SubName; lines: ActLine[] }
interface Heard { call: string; snr: number; grid?: string; freq: number; t: number; sub: SubName }

/** What an automatic reply to a question says (JS8Call's wording), or null for no reply. */
export function js8AutoReply(cmd: string, from: string, o: { snr: number; grid: string; info: string }): string | null {
  switch (cmd.trim()) {
    case 'SNR?': return `${from} SNR ${formatSnr(o.snr)}`;
    case 'GRID?': return o.grid ? `${from} GRID ${o.grid.slice(0, 4).toUpperCase()}` : null;
    case 'INFO?': return o.info ? `${from} INFO ${o.info}` : null;
    default: return null;
  }
}

/** How a heartbeat is acknowledged (JS8Call's wording): their call, HEARTBEAT SNR and the SNR they were heard at. */
export const js8HeartbeatAck = (from: string, snr: number) => `${from} HEARTBEAT SNR ${formatSnr(snr)}`;
/** One acknowledgement per station in this long (heartbeats come every 10 minutes or more). */
export const HB_ACK_GAP_MS = 10 * 60_000;

export function initJs8Ui(D: Js8Deps) {
  const S = D.settings;
  const cfg = () => (S().ft8.js8 ??= { submode: 'Normal', txHz: 1000 });
  const sub = (): Js8Submode => JS8_SUBMODES[cfg().submode];
  const now = () => Date.now() + (S().ft8.clockMs || 0);
  /** The speeds being listened to: the one picked, and maybe a second one. */
  const listening = (): SubName[] => { const a = cfg().also; return a && a !== cfg().submode ? [cfg().submode, a] : [cfg().submode]; };
  let active = false;

  // ---------------- receive ----------------
  interface Rec { start: number; buf: Float32Array; n: number; acc: number; accN: number; pos: number; ratio: number; dial: number; tx: boolean; sub: SubName }
  const recs = new Map<SubName, Rec | null>();
  let worker: Worker | null = null;
  let job = 0;
  const busy = new Set<SubName>();
  const acts: Act[] = [];
  const heard = new Map<string, Heard>();
  /** The SNR each station reported for us (from "THEM: ME SNR -05"). */
  const theirReport = new Map<string, string>();

  const newRec = (name: SubName, start: number, ratio: number, n = 0): Rec =>
    ({ start, buf: new Float32Array(JS8_SUBMODES[name].txSeconds * 12000), n, acc: 0, accN: 0, pos: 0, ratio, dial: D.st().freqHz, tx: !!txPlaying, sub: name });

  function feedOne(name: SubName, d: Float32Array, rate: number) {
    const cyc = JS8_SUBMODES[name].txSeconds * 1000, ratio = rate / 12000;
    let rec = recs.get(name) ?? null;
    if (!rec) {
      const t = now(), into = t % cyc;
      if (into > cyc * 0.4) return; // wait for the next cycle
      rec = newRec(name, t - into, ratio, Math.round(into * 12));
      recs.set(name, rec);
    }
    for (let k = 0; k < d.length; k++) {
      const r: Rec = rec;
      r.acc += d[k]; r.accN++; r.pos += 1;
      if (r.pos < r.ratio) continue;
      r.pos -= r.ratio;
      if (r.n < r.buf.length) r.buf[r.n++] = r.acc / r.accN;
      r.acc = 0; r.accN = 0;
      if (r.n < r.buf.length) continue;
      if (txPlaying) r.tx = true;
      void decodeCycle(r);
      // The next cycle follows straight on. Check it against the clock (the sound card's rate drifts).
      const sampleT = now() - ((d.length - 1 - k) / rate) * 1000;
      const next = r.start + cyc, off = sampleT - next;
      if (Math.abs(off) <= 500) rec = newRec(name, next, ratio, Math.max(0, Math.round(off * 12)));
      else {
        const into = ((sampleT % cyc) + cyc) % cyc;
        if (into >= cyc * 0.4) { recs.set(name, null); return; }
        rec = newRec(name, sampleT - into, ratio, Math.round(into * 12));
      }
      recs.set(name, rec);
    }
    if (txPlaying) rec.tx = true;
  }
  const tap = (d: Float32Array, rate: number) => {
    const want = listening();
    for (const k of [...recs.keys()]) if (!want.includes(k)) recs.delete(k);
    for (const name of want) feedOne(name, d, rate);
  };

  async function decodeCycle(r: Rec) {
    if (r.tx || busy.has(r.sub) || !active) return;
    if (Math.abs(D.st().freqHz - r.dial) > 500) return; // the band changed under it
    busy.add(r.sub);
    try {
      if (!worker) { const { default: W } = await import('../digi/js8.worker.ts?worker&inline'); worker = new W(); }
      const id = ++job;
      const res = await new Promise<{ decodes?: Js8Decode[]; error?: string }>((resolve) => {
        const on = (e: MessageEvent) => { if (e.data?.id === id) { worker!.removeEventListener('message', on); resolve(e.data); } };
        worker!.addEventListener('message', on);
        worker!.postMessage({ id, samples: r.buf, submode: r.sub, nfa: 200, nfb: 2950, nfqso: cfg().txHz }, [r.buf.buffer]);
      });
      if (res.error) throw new Error(res.error);
      const list = res.decodes ?? [];
      if (list.length) { await loadCodec(); await codec!.loadJscWords(); }
      for (const d of list.sort((a, b) => a.freq - b.freq)) onDecode(d, r);
      render();
    } catch (e) { D.log('err', `JS8 decode: ${(e as Error).message}`); }
    finally { busy.delete(r.sub); }
  }

  function onDecode(d: Js8Decode, r: Rec) {
    const t = codec!.js8Text(d.frame, d.type);
    const me = S().myCall.toUpperCase();
    const toMe = !!me && (t.to === me || t.text.includes(` ${me} `) || t.text.includes(`: ${me}`));
    const baud = 12000 / JS8_SUBMODES[r.sub].nsps;
    let a = acts.find((x) => x.sub === r.sub && Math.abs(x.freq - d.freq) < Math.max(6, baud * 1.5));
    if (!a) { a = { freq: d.freq, sub: r.sub, lines: [] }; acts.push(a); }
    a.freq = d.freq;
    const last = a.lines[a.lines.length - 1];
    let text = t.text;
    let cur: ActLine;
    if (last && last.open && !t.first && !last.tx) {
      // A compound call's frame is followed by "<....>:" standing for it.
      if (/: $/.test(last.text) && text.startsWith('<....>: ')) text = text.slice(8);
      last.text += text; last.t = r.start; last.snr = d.snr; last.low = last.low || d.quality < 0.17; last.toMe ||= toMe;
      cur = last;
    } else {
      cur = { text, t: r.start, snr: d.snr, low: d.quality < 0.17, open: true, toMe, from: t.from };
      a.lines.push(cur);
      if (a.lines.length > 20) a.lines.shift();
    }
    if (t.from && t.from !== '<....>' && !t.from.startsWith('@')) cur.from ??= t.from;
    if (cur.from === '<....>') cur.from = undefined;
    if (t.cmd && t.to === me) cur.cmd = t.cmd;
    const from = cur.from;
    if (from) {
      noticeWaiting(from);
      const h = heard.get(from);
      heard.set(from, { call: from, snr: d.snr, grid: t.grid ?? h?.grid, freq: d.freq, t: r.start, sub: r.sub });
      // Their report of us.
      if (t.to === me && t.cmd?.trim() === 'SNR' && t.num) theirReport.set(from, t.num);
      if (S().psk.upload && CALL_RE.test(from) && d.quality >= 0.17) {
        D.psk().add({ call: from, grid: t.grid ?? h?.grid, freqHz: r.dial + Math.round(d.freq), snr: d.snr, mode: 'JS8', time: Date.now() });
      }
    }
    if (t.last) {
      cur.open = false;
      cur.text = `${cur.text.trimEnd()} ♢`;
      if (cur.toMe && from) {
        D.flash(`JS8 from ${from}: ${cur.text.slice(0, 80)}`);
        storeToMe(cur.text, r.start);
        if (cur.cmd && r.sub === cfg().submode) maybeAutoReply(from, cur.cmd, d.snr);
      }
      // A heartbeat (not a CQ) from someone else: acknowledge it with the SNR heard, as JS8Call's heartbeat network does.
      if (t.isHeartbeat && !t.isCq && from && from !== me && r.sub === cfg().submode) maybeAckHeartbeat(from, d.snr);
    }
  }

  // ---------------- stored messages and relays (js8store.ts) ----------------
  const store = loadStore();
  const keep = () => { saveStore(store); renderMsgs(); };
  /** A finished message to you: into the inbox (stored messages, relay requests and directed text alike). */
  function storeToMe(text: string, t: number) {
    const p = parseToMe(text, S().myCall);
    if (!p || /^(SNR|GRID|INFO|HEARTBEAT|ACK|AGN|QSL)\b/i.test(p.body) || /^[A-Z]+\?$/.test(p.body)) return; // commands and replies aren't messages
    const m = addInbox(store, { from: p.from, to: S().myCall.toUpperCase(), text: p.body, t, relayTo: p.relayTo });
    if (!m) return;
    if (p.relayTo) D.flash(`JS8: ${p.from} asks you to relay to ${p.relayTo}: open Messages to pass it on`);
    keep();
  }
  /** Someone you've left a message for is on: say so once in 30 minutes. */
  const toldWaiting = new Map<string, number>();
  function noticeWaiting(call: string) {
    const w = waitingFor(store, call);
    if (!w.length || (toldWaiting.get(call) ?? 0) > now() - 30 * 60_000) return;
    toldWaiting.set(call, now());
    D.flash(`JS8: ${call} is on, and you have ${w.length} message${w.length > 1 ? 's' : ''} waiting for them (Messages → Send)`);
    renderMsgs();
  }
  function renderMsgs() {
    const unread = store.inbox.filter((m) => !m.read && !m.done).length;
    $('#js8MsgN').textContent = unread ? String(unread) : '';
    if ($('#js8Msgs').hidden) return;
    const row = (m: Js8Msg, kind: 'in' | 'w') => {
      const ready = kind === 'w' && heard.has(m.to.toUpperCase()) && heard.get(m.to.toUpperCase())!.t > now() - 30 * 60_000;
      const btns = kind === 'in'
        ? `${m.relayTo && !m.done ? `<button class="mini" data-mrelay="${m.id}" title="Send it on to ${esc(m.relayTo)}, with who it's from">Relay to ${esc(m.relayTo)}</button>` : ''}${m.relayTo && m.done ? '<span class="hint">relayed</span>' : ''}<button class="mini" data-mreply="${esc(m.from)}">Reply</button><button class="mini" data-mdel="${m.id}" title="Delete">✕</button>`
        : `<button class="mini" data-msend="${m.id}" title="${ready ? 'They were heard in the last 30 minutes' : 'Not heard lately: it may not reach them'}">Send</button><button class="mini" data-wdel="${m.id}" title="Delete">✕</button>`;
      return `<div class="js8msg${kind === 'in' && !m.read ? ' unread' : ''}${ready ? ' ready' : ''}"><b>${kind === 'in' ? esc(m.from) : `for ${esc(m.to)}`}</b> <span class="hint">${new Date(m.t).toISOString().slice(5, 16).replace('T', ' ')}z${m.relayTo ? ` · relay to ${esc(m.relayTo)}` : ''}</span><span class="t">${esc(m.text)}</span><span class="row">${btns}</span></div>`;
    };
    $('#js8Inbox').innerHTML = store.inbox.slice().reverse().map((m) => row(m, 'in')).join('') || '<p class="hint" style="padding:4px 8px">Nothing sent to you yet. Messages to you are kept here.</p>';
    $('#js8Waiting').innerHTML = store.waiting.filter((w) => !w.done).map((m) => row(m, 'w')).join('') || '<p class="hint" style="padding:4px 8px">—</p>';
  }
  $('#js8MsgBtn').addEventListener('click', () => {
    const box = $('#js8Msgs'); box.hidden = !box.hidden;
    if (!box.hidden) { renderMsgs(); for (const m of store.inbox) m.read = true; saveStore(store); setTimeout(() => { $('#js8MsgN').textContent = ''; }, 0); }
  });
  $('#js8MsgClose').addEventListener('click', () => { $('#js8Msgs').hidden = true; });
  $('#js8Msgs').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('button'); if (!b) return;
    const d = b.dataset;
    if (d.mdel) { store.inbox = store.inbox.filter((m) => m.id !== d.mdel); keep(); }
    else if (d.wdel) { store.waiting = store.waiting.filter((m) => m.id !== d.wdel); keep(); }
    else if (d.mreply) { pick(d.mreply); }
    else if (d.mrelay) {
      const m = store.inbox.find((x) => x.id === d.mrelay); if (!m?.relayTo) return;
      inp('#js8To').value = m.relayTo;
      void send(relayText(m)).then(() => { if (queue.length || txPlaying || txTimer) { m.done = true; keep(); } });
    } else if (d.msend) {
      const m = store.waiting.find((x) => x.id === d.msend); if (!m) return;
      inp('#js8To').value = m.to;
      void send(m.text).then(() => { if (queue.length || txPlaying || txTimer) { m.done = true; keep(); } });
    }
  });
  $('#js8HoldAdd').addEventListener('click', () => {
    const to = inp('#js8HoldTo').value.trim().toUpperCase(), text = inp('#js8HoldText').value.trim().toUpperCase();
    if (!CALL_RE.test(to) || !text) { D.flash('Type their call and the message', true); return; }
    store.waiting.push({ id: Date.now().toString(36), from: S().myCall.toUpperCase(), to, text, t: Date.now() });
    inp('#js8HoldText').value = ''; keep();
    D.flash(`Kept for ${to}: you'll be told when they're heard`);
  });
  renderMsgs();

  // ---------------- automatic replies ----------------
  const replied = new Map<string, number>();
  function maybeAutoReply(from: string, cmd: string, snr: number) {
    if (!cfg().autoReply || !active) return;
    if (!D.radio() || !D.st().connected || txPlaying || txTimer || queue.length) return;
    const key = `${from}|${cmd.trim()}`;
    if ((replied.get(key) ?? 0) > now() - 120_000) return;
    const text = js8AutoReply(cmd, from, { snr, grid: S().myGrid || '', info: cfg().info ?? '' });
    if (!text) return;
    replied.set(key, now());
    D.log('info', `JS8 auto-reply to ${from}: ${text}`);
    void send(text, { directed: false, auto: true });
  }

  /**
   * Heartbeat acknowledgements (Settings → Digital → JS8, off unless turned on): "<them> HEARTBEAT SNR -12" at the next
   * free cycle, once per station in 10 minutes, never while sending or with something queued to send.
   */
  const hbAcked = new Map<string, number>();
  function maybeAckHeartbeat(from: string, snr: number) {
    if (!cfg().hbAck || !active) return;
    if (!D.radio() || !D.st().connected || txPlaying || txTimer || queue.length) return;
    if ((hbAcked.get(from) ?? 0) > now() - HB_ACK_GAP_MS) return;
    hbAcked.set(from, now());
    const text = js8HeartbeatAck(from, snr);
    D.log('info', `JS8 heartbeat acknowledged: ${text}`);
    void send(text, { directed: false, auto: true });
  }

  function render() {
    if (!active) return;
    const cutoff = now() - 15 * 60_000;
    for (let i = acts.length - 1; i >= 0; i--) { acts[i].lines = acts[i].lines.filter((l) => l.t > cutoff || l.tx); if (!acts[i].lines.length) acts.splice(i, 1); }
    const main = cfg().submode;
    const byTime = viewGet<string>('js8Order', 'freq') === 'time';
    const rows = byTime
      ? acts.flatMap((a) => a.lines.map((l) => ({ a, l }))).sort((x, y) => x.l.t - y.l.t)
      : acts.slice().sort((x, y) => x.freq - y.freq).flatMap((a) => a.lines.slice(-3).map((l) => ({ a, l })));
    const box = $('#js8Act');
    // By time reads like a chat: stay at the bottom unless scrolled up to read.
    const atBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 24;
    box.innerHTML = rows.length
      ? rows.map(({ a, l }) => `<div class="js8line${l.toMe ? ' me' : ''}${l.tx ? ' tx' : ''}${l.low ? ' low' : ''}" data-from="${esc(l.from ?? '')}" data-hz="${Math.round(a.freq)}"><span class="d">${Math.round(a.freq)}</span><span class="d">${l.snr === null ? 'TX' : `${l.snr > 0 ? '+' : ''}${l.snr}`}</span><span class="d">${hhmm(l.t)}</span><span class="t">${a.sub !== main ? `<i class="js8sub">${a.sub}</i> ` : ''}${esc(l.text)}</span></div>`).join('')
      : `<p class="hint" style="padding:4px 8px">${D.wf.running ? `Listening on JS8 ${listening().join(' and ')}. Decodes appear at the end of each ${sub().txSeconds}-second cycle.` : 'No radio audio yet: pick it in Settings → Radio.'}</p>`;
    if (byTime && atBottom) box.scrollTop = box.scrollHeight;
    const calls = [...heard.values()].filter((h) => h.t > now() - 60 * 60_000).sort((x, y) => y.t - x.t).slice(0, 150);
    const to = inp('#js8To').value.trim().toUpperCase();
    $('#js8Calls').innerHTML = calls.map((h) => `<div class="js8call${h.call === to ? ' sel' : ''}" data-call="${esc(h.call)}" title="Click: send to ${esc(h.call)}; double-click: call details${h.sub !== main ? ` (heard on JS8 ${h.sub})` : ''}"><b>${esc(h.call)}${h.sub !== main ? ` <i class="js8sub">${h.sub[0]}</i>` : ''}</b><span>${esc(h.grid ?? '')}</span><span>${h.snr > 0 ? '+' : ''}${h.snr}</span><span>${hhmm(h.t)}</span></div>`).join('') || '<p class="hint" style="padding:4px 8px">—</p>';
    $('#js8Auto').hidden = !cfg().autoReply && !cfg().hbAck;
    const toMeCalls = new Set(acts.flatMap((a) => a.lines.filter((l) => l.toMe && l.from).map((l) => l.from!)));
    D.showHeard?.(calls.filter((h) => h.grid).map((h) => ({ call: h.call, grid: h.grid!, snr: h.snr, toMe: toMeCalls.has(h.call) })), (c) => pick(c));
  }

  const pick = (call: string) => {
    if (!call) return;
    inp('#js8To').value = call;
    D.qCall.value = call; D.qCall.dispatchEvent(new Event('input'));
    if ([...D.qMode.options].some((o) => o.value === 'JS8')) D.qMode.value = 'JS8';
    const h = heard.get(call);
    if (h && h.sub !== cfg().submode) D.flash(`${call} was heard on JS8 ${h.sub}: switch to ${h.sub} to talk to them`);
    render();
    inp('#js8Text').focus();
  };
  $('#js8Calls').addEventListener('click', (e) => { const c = (e.target as HTMLElement).closest<HTMLElement>('[data-call]')?.dataset.call; if (c) pick(c); });
  $('#js8Calls').addEventListener('dblclick', (e) => { const c = (e.target as HTMLElement).closest<HTMLElement>('[data-call]')?.dataset.call; if (c) D.openCallCard(c); });
  $('#js8Act').addEventListener('click', (e) => { const c = (e.target as HTMLElement).closest<HTMLElement>('[data-from]')?.dataset.from; if (c) pick(c); });
  $('#js8ClearAct').addEventListener('click', () => { acts.length = 0; render(); });
  { const o = $('#js8Order') as HTMLSelectElement; o.value = viewGet<string>('js8Order', 'freq');
    o.addEventListener('change', () => { viewSet('js8Order', o.value); const b = $('#js8Act'); render(); if (o.value === 'time') b.scrollTop = b.scrollHeight; }); }

  /** Put the contact with the station in To into the log bar: call, mode, their frequency, reports both ways. */
  function logIt() {
    const call = inp('#js8To').value.trim().toUpperCase();
    if (!call) { D.flash('Pick the station first (click a call heard)', true); return; }
    const h = heard.get(call);
    D.qCall.value = call; D.qCall.dispatchEvent(new Event('input'));
    if ([...D.qMode.options].some((o) => o.value === 'JS8')) { D.qMode.value = 'JS8'; D.qMode.dispatchEvent(new Event('change')); }
    const qFreq = $('#qFreq') as HTMLInputElement | null;
    if (qFreq && D.st().freqHz) { qFreq.value = ((D.st().freqHz + (h?.freq ?? cfg().txHz)) / 1000).toFixed(1); qFreq.dispatchEvent(new Event('input')); }
    const sent = $('#qSent') as HTMLInputElement | null, rcvd = $('#qRcvd') as HTMLInputElement | null;
    if (sent && h) sent.value = formatSnr(h.snr);
    if (rcvd && theirReport.has(call)) rcvd.value = theirReport.get(call)!;
    const notes = $('#qNotes') as HTMLInputElement | null;
    if (notes && h?.grid && !notes.value.includes(h.grid)) notes.value = `${notes.value ? `${notes.value} ` : ''}Grid ${h.grid}`.trim();
    D.flash(`${call} is in the log bar: check it and press Log`);
    D.qCall.focus();
  }
  $('#js8Log').addEventListener('click', logIt);

  // ---------------- send ----------------
  const queue: Js8TxFrame[] = [];
  /** When you last sent anything (a timed heartbeat waits this long after it). */
  let lastTxAt = Date.now();
  let txTimer: ReturnType<typeof setTimeout> | null = null;
  let txPlaying: { stop(): void } | null = null;
  let txLine: ActLine | null = null;
  const note = (s: string) => { $('#js8TxNote').textContent = s; };

  function echo(text: string) {
    const hz = cfg().txHz, s = cfg().submode;
    let a = acts.find((x) => x.sub === s && Math.abs(x.freq - hz) < 6);
    if (!a) { a = { freq: hz, sub: s, lines: [] }; acts.push(a); }
    txLine = { text, t: now(), snr: null, low: false, tx: true, open: false, toMe: false };
    a.lines.push(txLine);
    render();
  }

  async function send(text: string, o: { directed?: boolean; auto?: boolean } = {}) {
    text = text.trim();
    if (!text) return;
    const call = S().myCall.toUpperCase();
    if (!call) { D.flash('Set your callsign in Settings → Station first', true); return; }
    if (!D.radio() || !D.st().connected) { if (!o.auto) D.flash('Connect the radio to transmit', true); return; }
    if (!(await D.powerOk('digital'))) return;
    const { loadJscWords, buildMessageFrames, js8Text } = await loadCodec();
    await loadJscWords();
    const frames = buildMessageFrames({ mycall: call, mygrid: S().myGrid || '', selectedCall: o.directed === false ? '' : inp('#js8To').value.trim().toUpperCase(), text, submode: sub().id });
    if (!frames.length) { D.flash('JS8 can\'t send that text', true); return; }
    queue.push(...frames);
    lastTxAt = now();
    echo(`${o.auto ? '(auto) ' : ''}${frames.map((f) => js8Text(f.frame, f.type).text).join('').trimEnd()}`);
    schedule();
  }

  function schedule() {
    if (txTimer || txPlaying || !queue.length) return;
    const cyc = sub().txSeconds * 1000, t = now();
    let start = Math.ceil(t / cyc) * cyc;
    if (start - t < 400) start += cyc;
    note(`Sending ${queue.length} frame${queue.length > 1 ? 's' : ''}, starting ${hhmm(start)}:${new Date(start).getUTCSeconds().toString().padStart(2, '0')}`);
    txTimer = setTimeout(() => { txTimer = null; void txFrame(start); }, Math.max(0, start - t - 250));
  }

  async function txFrame(start: number) {
    const f = queue.shift();
    if (!f) return;
    const r = D.radio();
    if (!r || !D.st().connected) { queue.length = 0; note('Radio not connected: stopped'); return; }
    try {
      if (r.caps.modes.includes('DATA-U') && D.st().mode !== 'DATA-U') await r.setMode('DATA-U').catch(() => undefined);
      const { js8Audio, js8Encode } = codec ?? (await loadCodec());
      const s = sub(), rate = 48000;
      const sig = js8Audio(js8Encode(f.type, f.frame, COSTAS[s.costas]), s, cfg().txHz, rate, 0.9);
      // Key now; the tones start exactly at the cycle's start delay (0.5 s for Normal, as JS8Call), however long keying
      // and opening the sound output took.
      await D.setPtt(true, Math.round(sig.length / rate * 1000) + s.startDelayMs + 10_000);
      for (const rec of recs.values()) if (rec) rec.tx = true;
      note(`Transmitting${queue.length ? ` (${queue.length} more)` : ''}…`);
      txPlaying = await D.playTx(sig, rate, () => {
        txPlaying = null;
        void D.setPtt(false);
        if (queue.length) schedule(); else note('Sent');
      }, start + s.startDelayMs, now);
    } catch (e) { txPlaying = null; queue.length = 0; await D.setPtt(false).catch(() => undefined); note((e as Error).message); }
  }

  function stopTx() {
    const was = !!(txPlaying || txTimer || queue.length);
    queue.length = 0;
    if (txTimer) { clearTimeout(txTimer); txTimer = null; }
    const p = txPlaying; txPlaying = null;
    try { p?.stop(); } catch { /* ended */ }
    if (p) void D.setPtt(false);
    if (was && txLine && !txLine.text.endsWith('(stopped)')) txLine.text += ' (stopped)';
    note('');
    render();
  }

  const doSend = () => { const t = inp('#js8Text').value; inp('#js8Text').value = ''; void send(t); };
  inp('#js8Text').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); doSend(); } });
  $('#js8Send').addEventListener('click', doSend);
  $('#js8Stop').addEventListener('click', stopTx);
  $('#js8Cq').addEventListener('click', () => void send(`CQ CQ CQ ${(S().myGrid || '').slice(0, 4)}`.trim(), { directed: false }));
  $('#js8Hb').addEventListener('click', () => void send(`@HB HEARTBEAT ${(S().myGrid || '').slice(0, 4)}`.trim(), { directed: false }));
  inp('#js8To').addEventListener('input', () => render());

  // ---------------- settings ----------------
  ($('#js8Sub') as HTMLSelectElement).value = cfg().submode;
  inp('#js8Hz').value = String(cfg().txHz);
  $('#js8Sub').addEventListener('change', () => { cfg().submode = ($('#js8Sub') as HTMLSelectElement).value as SubName; saveSettings(S()); recs.clear(); render(); });
  const setTxHz = (hz: number) => {
    hz = Math.round(Math.max(300, Math.min(2700, hz)));
    cfg().txHz = hz; inp('#js8Hz').value = String(hz); saveSettings(S());
  };
  inp('#js8Hz').addEventListener('change', () => setTxHz(Number(inp('#js8Hz').value) || 1000));

  let clock: ReturnType<typeof setInterval> | null = null;
  function start() {
    if (active) return;
    active = true;
    lastTxAt = now(); // a timed heartbeat comes one interval after opening JS8, not straight away
    recs.clear();
    D.wf.taps.add(tap);
    clock = setInterval(() => {
      const cyc = sub().txSeconds * 1000;
      $('#js8Clock').textContent = `${Math.ceil((cyc - (now() % cyc)) / 1000)} s`;
      $('#js8Clock').classList.toggle('on', !!txPlaying);
      // Heartbeats on a timer (Settings → Digital → JS8; off unless set).
      if (heartbeatDue({ everyMin: cfg().hbEvery ?? 0, lastTxAt, now: now(), idle: !txPlaying && !txTimer && !queue.length && !!D.radio() && D.st().connected, listening: D.wf.running })) {
        lastTxAt = now();
        D.log('info', 'JS8 timed heartbeat');
        void send(`@HB HEARTBEAT ${(S().myGrid || '').slice(0, 4)}`.trim(), { directed: false, auto: true });
      }
    }, 500);
    render();
  }
  function stop() {
    if (!active) return;
    active = false;
    D.wf.taps.delete(tap);
    recs.clear();
    D.showHeard?.(null);
    if (clock) clearInterval(clock);
    clock = null;
    stopTx();
  }

  // Development (?demo): decode a cycle handed over by a test.
  if (new URLSearchParams(location.search).has('demo')) {
    (window as unknown as { __js8feed?: unknown }).__js8feed = (samples: Float32Array, name?: SubName) => {
      const n = name ?? cfg().submode, cyc = JS8_SUBMODES[n].txSeconds * 1000;
      const r = newRec(n, Math.floor(now() / cyc) * cyc, 4);
      r.buf.set(samples.subarray(0, r.buf.length)); r.n = r.buf.length; r.tx = false; r.dial = D.st().freqHz;
      return decodeCycle(r);
    };
  }

  return {
    start, stop, stopTx, setTxHz,
    /** Settings → Digital → JS8 changed. */
    settingsChanged() { recs.clear(); render(); },
    get txHz() { return cfg().txHz; }, get active() { return active; },
  };
}
