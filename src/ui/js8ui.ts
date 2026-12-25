// Built-in JS8 on the Digital screen: records each JS8 cycle from the radio's audio, decodes it in a worker, and
// shows the band activity, the calls heard and messages for you. Sending builds JS8Call's frames from what you type
// (a CQ, a heartbeat, a directed command or free text) and transmits one frame a cycle.
import { COSTAS, js8Audio, js8Encode, JS8_SUBMODES, type Js8Decode, type Js8Submode } from '../digi/js8/js8';
import { buildMessageFrames, js8Text, loadJscWords, TX, type Js8TxFrame } from '../digi/js8/varicode';
import type { Radio, RadioState } from '../radio/types';
import { save as saveSettings, type Settings } from '../settings';
import type { WaterfallStrip } from '../waterfall';

type SubName = 'Normal' | 'Fast' | 'Turbo' | 'Slow';

export interface Js8Deps {
  settings: () => Settings;
  st: () => RadioState;
  radio: () => Radio | null;
  wf: WaterfallStrip;
  playTx: (samples: Float32Array, rate: number, onEnd: () => void) => Promise<{ stop(): void }>;
  setPtt: (on: boolean) => Promise<void>;
  flash: (msg: string, bad?: boolean) => void;
  log: (dir: string, text: string) => void;
  powerOk: (kind: 'digital' | 'CW') => Promise<boolean>;
  openCallCard: (call: string) => void;
  qCall: HTMLInputElement; qMode: HTMLSelectElement;
}

const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector(sel) as T;
const inp = (sel: string) => $(sel) as HTMLInputElement;
const esc = (s: string | undefined | null) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const hhmm = (t: number) => new Date(t).toISOString().slice(11, 16);

interface ActLine { text: string; t: number; snr: number | null; low: boolean; tx?: boolean; open: boolean; toMe: boolean; from?: string }
interface Act { freq: number; lines: ActLine[] }
interface Heard { call: string; snr: number; grid?: string; freq: number; t: number }

export function initJs8Ui(D: Js8Deps) {
  const S = D.settings;
  const cfg = () => (S().ft8.js8 ??= { submode: 'Normal', txHz: 1000 });
  const sub = (): Js8Submode => JS8_SUBMODES[cfg().submode];
  const now = () => Date.now() + (S().ft8.clockMs || 0);
  let active = false;

  // ---------------- receive ----------------
  interface Rec { start: number; buf: Float32Array; n: number; acc: number; accN: number; pos: number; ratio: number; dial: number; tx: boolean; sub: SubName }
  let rec: Rec | null = null;
  let worker: Worker | null = null;
  let job = 0, busy = false;
  const acts: Act[] = [];
  const heard = new Map<string, Heard>();

  const newRec = (start: number, ratio: number, n = 0): Rec => {
    const s = sub();
    return { start, buf: new Float32Array(s.txSeconds * 12000), n, acc: 0, accN: 0, pos: 0, ratio, dial: D.st().freqHz, tx: !!txPlaying, sub: s.name as SubName };
  };
  const tap = (d: Float32Array, rate: number) => {
    const cyc = sub().txSeconds * 1000;
    const ratio = rate / 12000;
    if (!rec || rec.sub !== cfg().submode) {
      const t = now(), into = t % cyc;
      if (into > cyc * 0.4) { rec = null; return; } // wait for the next cycle
      rec = newRec(t - into, ratio, Math.round((into / 1000) * 12000));
    }
    for (let k = 0; k < d.length; k++) {
      const r = rec!;
      r.acc += d[k]; r.accN++; r.pos += 1;
      if (r.pos >= r.ratio) {
        r.pos -= r.ratio;
        if (r.n < r.buf.length) r.buf[r.n++] = r.acc / r.accN;
        r.acc = 0; r.accN = 0;
        if (r.n >= r.buf.length) {
          if (txPlaying) r.tx = true;
          void decodeCycle(r);
          // The next cycle follows straight on. Check it against the clock (the sound card's rate drifts).
          const sampleT = now() - ((d.length - 1 - k) / rate) * 1000;
          const next = r.start + cyc, off = sampleT - next;
          if (Math.abs(off) <= 500) rec = newRec(next, ratio, Math.max(0, Math.round(off * 12)));
          else {
            const into = ((sampleT % cyc) + cyc) % cyc;
            rec = into < cyc * 0.4 ? newRec(sampleT - into, ratio, Math.round(into * 12)) : null;
            if (!rec) return;
          }
        }
      }
    }
    if (txPlaying && rec) rec.tx = true;
  };

  async function decodeCycle(r: Rec) {
    if (r.tx || busy || !active) return;
    if (Math.abs(D.st().freqHz - r.dial) > 500) return; // the band changed under it
    busy = true;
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
      if (list.some((d) => d.type & TX.Data || /[a-z+\-]/.test(d.frame[0]))) await loadJscWords();
      else void loadJscWords(); // load in the background for the next free text
      for (const d of list.sort((a, b) => a.freq - b.freq)) onDecode(d, r.start);
      render();
    } catch (e) { D.log('err', `JS8 decode: ${(e as Error).message}`); }
    finally { busy = false; }
  }

  function onDecode(d: Js8Decode, cycleStart: number) {
    const t = js8Text(d.frame, d.type);
    const me = S().myCall.toUpperCase();
    const toMe = !!me && (t.to === me || (t.text.includes(` ${me} `) || t.text.includes(`: ${me}`)));
    const baud = 12000 / JS8_SUBMODES[cfg().submode].nsps;
    let a = acts.find((x) => Math.abs(x.freq - d.freq) < Math.max(6, baud * 1.5));
    if (!a) { a = { freq: d.freq, lines: [] }; acts.push(a); }
    a.freq = d.freq;
    const last = a.lines[a.lines.length - 1];
    let text = t.text;
    if (last && last.open && !t.first) {
      // A compound call's frame is followed by "<....>:" standing for it.
      if (/: $/.test(last.text) && text.startsWith('<....>: ')) text = text.slice(8);
      last.text += text; last.t = cycleStart; last.snr = d.snr; last.low = last.low || d.quality < 0.17; last.toMe ||= toMe;
      if (t.last) { last.open = false; last.text = `${last.text.trimEnd()} ♢`; }
    } else {
      a.lines.push({ text: t.last ? `${text.trimEnd()} ♢` : text, t: cycleStart, snr: d.snr, low: d.quality < 0.17, open: !t.last, toMe, from: t.from });
      if (a.lines.length > 20) a.lines.shift();
    }
    const cur = a.lines[a.lines.length - 1];
    if (t.from && t.from !== '<....>' && !t.from.startsWith('@')) {
      cur.from ??= t.from;
      const h = heard.get(t.from);
      heard.set(t.from, { call: t.from, snr: d.snr, grid: t.grid ?? h?.grid, freq: d.freq, t: cycleStart });
    }
    if (toMe && cur.from) D.flash(`JS8 from ${cur.from}: ${cur.text.slice(0, 80)}`);
  }

  function render() {
    if (!active) return;
    const cutoff = now() - 15 * 60_000;
    for (let i = acts.length - 1; i >= 0; i--) { acts[i].lines = acts[i].lines.filter((l) => l.t > cutoff || l.tx); if (!acts[i].lines.length) acts.splice(i, 1); }
    const rows = acts.slice().sort((x, y) => x.freq - y.freq).flatMap((a) => a.lines.slice(-3).map((l) => ({ a, l })));
    $('#js8Act').innerHTML = rows.length
      ? rows.map(({ a, l }) => `<div class="js8line${l.toMe ? ' me' : ''}${l.tx ? ' tx' : ''}${l.low ? ' low' : ''}" data-from="${esc(l.from ?? '')}" data-hz="${Math.round(a.freq)}"><span class="d">${Math.round(a.freq)}</span><span class="d">${l.snr === null ? 'TX' : `${l.snr > 0 ? '+' : ''}${l.snr}`}</span><span class="d">${hhmm(l.t)}</span><span class="t">${esc(l.text)}</span></div>`).join('')
      : `<p class="hint" style="padding:4px 8px">${D.wf.running ? `Listening on JS8 ${cfg().submode}. Decodes appear at the end of each ${sub().txSeconds}-second cycle.` : 'No radio audio yet: pick it in Settings → Radio.'}</p>`;
    const calls = [...heard.values()].filter((h) => h.t > now() - 60 * 60_000).sort((x, y) => y.t - x.t).slice(0, 150);
    const to = inp('#js8To').value.trim().toUpperCase();
    $('#js8Calls').innerHTML = calls.map((h) => `<div class="js8call${h.call === to ? ' sel' : ''}" data-call="${esc(h.call)}" title="Click: send to ${esc(h.call)}; double-click: call details"><b>${esc(h.call)}</b><span>${esc(h.grid ?? '')}</span><span>${h.snr > 0 ? '+' : ''}${h.snr}</span><span>${hhmm(h.t)}</span></div>`).join('') || '<p class="hint" style="padding:4px 8px">—</p>';
  }

  const pick = (call: string) => {
    if (!call) return;
    inp('#js8To').value = call;
    D.qCall.value = call; D.qCall.dispatchEvent(new Event('input'));
    if ([...D.qMode.options].some((o) => o.value === 'JS8')) D.qMode.value = 'JS8';
    render();
    inp('#js8Text').focus();
  };
  $('#js8Calls').addEventListener('click', (e) => { const c = (e.target as HTMLElement).closest<HTMLElement>('[data-call]')?.dataset.call; if (c) pick(c); });
  $('#js8Calls').addEventListener('dblclick', (e) => { const c = (e.target as HTMLElement).closest<HTMLElement>('[data-call]')?.dataset.call; if (c) D.openCallCard(c); });
  $('#js8Act').addEventListener('click', (e) => { const c = (e.target as HTMLElement).closest<HTMLElement>('[data-from]')?.dataset.from; if (c) pick(c); });
  $('#js8ClearAct').addEventListener('click', () => { acts.length = 0; render(); });

  // ---------------- send ----------------
  const queue: Js8TxFrame[] = [];
  let txTimer: ReturnType<typeof setTimeout> | null = null;
  let txPlaying: { stop(): void } | null = null;
  let txLine: ActLine | null = null;
  const note = (s: string) => { $('#js8TxNote').textContent = s; };

  function echo(text: string) {
    const hz = cfg().txHz;
    let a = acts.find((x) => Math.abs(x.freq - hz) < 6);
    if (!a) { a = { freq: hz, lines: [] }; acts.push(a); }
    txLine = { text, t: now(), snr: null, low: false, tx: true, open: false, toMe: false };
    a.lines.push(txLine);
    render();
  }

  async function send(text: string, directed = true) {
    text = text.trim();
    if (!text) return;
    const call = S().myCall.toUpperCase();
    if (!call) { D.flash('Set your callsign in Settings → Station first', true); return; }
    if (!D.radio() || !D.st().connected) { D.flash('Connect the radio to transmit', true); return; }
    if (!(await D.powerOk('digital'))) return;
    await loadJscWords();
    const frames = buildMessageFrames({ mycall: call, mygrid: S().myGrid || '', selectedCall: directed ? inp('#js8To').value.trim().toUpperCase() : '', text, submode: sub().id });
    if (!frames.length) { D.flash('JS8 can\'t send that text', true); return; }
    queue.push(...frames);
    echo(frames.map((f) => js8Text(f.frame, f.type).text).join('').trimEnd());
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
      const s = sub(), rate = 48000;
      const sig = js8Audio(js8Encode(f.type, f.frame, COSTAS[s.costas]), s, cfg().txHz, rate, 0.9);
      // Key now and start the tones at the cycle's start delay.
      const lead = Math.max(0, Math.round(((start + s.startDelayMs - now()) / 1000) * rate));
      const audio = new Float32Array(lead + sig.length);
      audio.set(sig, lead);
      await D.setPtt(true);
      if (rec) rec.tx = true;
      note(`Transmitting${queue.length ? ` (${queue.length} more)` : ''}…`);
      txPlaying = await D.playTx(audio, rate, () => {
        txPlaying = null;
        void D.setPtt(false);
        if (queue.length) schedule(); else note('Sent');
      });
    } catch (e) { txPlaying = null; queue.length = 0; await D.setPtt(false).catch(() => undefined); note((e as Error).message); }
  }

  function stopTx() {
    queue.length = 0;
    if (txTimer) { clearTimeout(txTimer); txTimer = null; }
    const p = txPlaying; txPlaying = null;
    try { p?.stop(); } catch { /* ended */ }
    if (p) void D.setPtt(false);
    if (txLine && !txLine.text.endsWith('(stopped)')) txLine.text += ' (stopped)';
    note('');
    render();
  }

  const doSend = () => { const t = inp('#js8Text').value; inp('#js8Text').value = ''; void send(t); };
  inp('#js8Text').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); doSend(); } });
  $('#js8Send').addEventListener('click', doSend);
  $('#js8Stop').addEventListener('click', stopTx);
  $('#js8Cq').addEventListener('click', () => void send(`CQ CQ CQ ${(S().myGrid || '').slice(0, 4)}`.trim(), false));
  $('#js8Hb').addEventListener('click', () => void send(`@HB HEARTBEAT ${(S().myGrid || '').slice(0, 4)}`.trim(), false));
  inp('#js8To').addEventListener('input', () => render());

  // ---------------- settings ----------------
  ($('#js8Sub') as HTMLSelectElement).value = cfg().submode;
  inp('#js8Hz').value = String(cfg().txHz);
  $('#js8Sub').addEventListener('change', () => { cfg().submode = ($('#js8Sub') as HTMLSelectElement).value as SubName; saveSettings(S()); rec = null; render(); });
  const setTxHz = (hz: number) => {
    hz = Math.round(Math.max(300, Math.min(2700, hz)));
    cfg().txHz = hz; inp('#js8Hz').value = String(hz); saveSettings(S());
  };
  inp('#js8Hz').addEventListener('change', () => setTxHz(Number(inp('#js8Hz').value) || 1000));

  let clock: ReturnType<typeof setInterval> | null = null;
  function start() {
    if (active) return;
    active = true;
    rec = null;
    D.wf.taps.add(tap);
    clock = setInterval(() => {
      const cyc = sub().txSeconds * 1000;
      $('#js8Clock').textContent = `${Math.ceil((cyc - (now() % cyc)) / 1000)} s`;
      $('#js8Clock').classList.toggle('on', !!txPlaying);
    }, 500);
    render();
  }
  function stop() {
    if (!active) return;
    active = false;
    D.wf.taps.delete(tap);
    rec = null;
    if (clock) clearInterval(clock);
    clock = null;
    stopTx();
  }

  // Development (?demo): decode a cycle handed over by a test.
  if (new URLSearchParams(location.search).has('demo')) {
    (window as unknown as { __js8feed?: unknown }).__js8feed = (samples: Float32Array) => {
      const r = newRec(Math.floor(now() / (sub().txSeconds * 1000)) * sub().txSeconds * 1000, 4);
      r.buf.set(samples.subarray(0, r.buf.length)); r.n = r.buf.length; r.tx = false; r.dial = D.st().freqHz;
      return decodeCycle(r);
    };
  }

  return { start, stop, stopTx, setTxHz, get txHz() { return cfg().txHz; }, get active() { return active; } };
}
