// CW practice window: record real QSOs from the radio (audio + what the decoder read), then replay them to copy
// along, or work one side of the QSO yourself with a paddle or key, without transmitting. Nothing here keys the
// radio: the sidetone is played by the computer or phone.
import { CwDecoder } from '../digi/cwdecode';
import { icon } from './icons';
import { palette } from '../palettes';
import { charsOf, chunkWords, compareCopy, ditPattern, drillItem, generatedQso, recsFromFile, recsToFile, weakestChars, type QsoFacts, IambicKeyer, LICW, lessonChars, segmentOvers, TimingDecoder, type DecodedChar, type DrillGroup, type DrillScope, type Over } from '../cw/practice';

const esc = (s: string | undefined | null) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const REC_RATE = 8000;

export interface PracticeRec {
  id: string;
  title: string;
  date: string;
  freqHz: number;
  rate: number;
  /** 16-bit audio at `rate`. */
  pcm: ArrayBuffer;
  chars: DecodedChar[];
  overs: Over[];
}
export interface PracticeSettings {
  mode: 'listen' | 'copy' | 'qso';
  side: 'A' | 'B';
  chunk: number;
  show: 'after' | 'always' | 'never';
  input: 'keys' | 'midi' | 'mic' | 'screen';
  keyer: 'straight' | 'A' | 'B';
  wpm: number;
  farnsworth: number;
  tone: number;
  volume: number;
  micId: string;
  /** LICW lessons: which characters, in what groups, how many prompts; and how each character has gone. */
  drillScope?: DrillScope;
  drillGroup?: DrillGroup;
  drillCount?: number;
  lesson?: string;
  stats?: Record<string, [number, number]>;
}
export const defaultPractice = (): PracticeSettings => ({ mode: 'copy', side: 'B', chunk: 0, show: 'after', input: 'keys', keyer: 'A', wpm: 18, farnsworth: 18, tone: 600, volume: 0.5, micId: '' });

// ---------------------------------------------------------------------------------------------------------------
// Storage (IndexedDB): recordings stay on this device.
const DB = 'ditdahdeck-cwpractice';
function db(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('recs', { keyPath: 'id' });
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function tx<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const d = await db();
  return new Promise((res, rej) => { const q = f(d.transaction('recs', mode).objectStore('recs')); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
}
export const listRecs = () => tx<PracticeRec[]>('readonly', (s) => s.getAll() as IDBRequest<PracticeRec[]>);
export const putRec = (r: PracticeRec) => tx('readwrite', (s) => s.put(r));
export const deleteRec = (id: string) => tx('readwrite', (s) => s.delete(id));

// ---------------------------------------------------------------------------------------------------------------
/** Records the radio audio (8 kHz, 16-bit) and the decoder's characters with their times. */
export class CwRecorder {
  private chunks: Int16Array[] = [];
  private n = 0;
  private acc = 0;
  private accN = 0;
  private phase = 0;
  private chars: DecodedChar[] = [];
  private cur = new Int16Array(4096);
  private curN = 0;
  readonly startedAt = new Date();
  /** Seconds recorded so far. */
  get seconds() { return this.n / REC_RATE; }
  feed(d: Float32Array, rate: number) {
    // Average down to 8 kHz (plenty for CW tones).
    const step = rate / REC_RATE;
    for (let i = 0; i < d.length; i++) {
      this.acc += d[i]; this.accN++; this.phase += 1;
      if (this.phase >= step) {
        this.phase -= step;
        const v = Math.max(-1, Math.min(1, (this.acc / this.accN) * 1.5));
        this.cur[this.curN++] = Math.round(v * 32767);
        this.acc = 0; this.accN = 0; this.n++;
        if (this.curN === this.cur.length) { this.chunks.push(this.cur); this.cur = new Int16Array(4096); this.curN = 0; }
      }
    }
  }
  char(ch: string, tone: number, wpm: number) { this.chars.push({ t: this.seconds, ch, tone, wpm }); }
  finish(freqHz: number): PracticeRec {
    const all = new Int16Array(this.n);
    let o = 0;
    for (const c of this.chunks) { all.set(c, o); o += c.length; }
    all.set(this.cur.subarray(0, this.curN), o);
    const overs = segmentOvers(this.chars);
    const first = overs[0]?.text.match(/\b(?:DE\s+)?([A-Z]{1,2}\d[A-Z]{1,3})\b/)?.[1];
    const d = this.startedAt;
    return {
      id: `r${d.getTime()}`, date: d.toISOString(), freqHz, rate: REC_RATE, pcm: all.buffer, chars: this.chars, overs,
      title: `${first ? `${first} · ` : ''}${freqHz ? `${(freqHz / 1e6).toFixed(3)} MHz · ` : ''}${d.toISOString().slice(0, 16).replace('T', ' ')}z`,
    };
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Sound: one AudioContext for replay, made-up QSOs and the sidetone.
class PracticeAudio {
  ctx: AudioContext | null = null;
  private side: { osc: OscillatorNode; gain: GainNode } | null = null;
  private playing: AudioScheduledSourceNode[] = [];
  private endTimer: ReturnType<typeof setTimeout> | null = null;
  private endRes: (() => void) | null = null;
  volume = 0.5;
  /** Everything played (replay, made-up QSOs, your sidetone) goes through this, so the waterfall shows it. */
  analyser: AnalyserNode | null = null;
  private busNode: GainNode | null = null;
  ac() { if (!this.ctx) this.ctx = new AudioContext(); void this.ctx.resume(); return this.ctx; }
  bus() {
    const ctx = this.ac();
    if (!this.busNode) {
      this.busNode = ctx.createGain();
      this.analyser = ctx.createAnalyser();
      this.analyser.fftSize = 2048; this.analyser.smoothingTimeConstant = 0; this.analyser.minDecibels = -95; this.analyser.maxDecibels = -15;
      this.busNode.connect(this.analyser); this.busNode.connect(ctx.destination);
    }
    return this.busNode;
  }
  stop() {
    for (const s of this.playing) { try { s.stop(); } catch { /* already stopped */ } }
    this.playing = [];
    if (this.endTimer) clearTimeout(this.endTimer);
    this.endTimer = null;
    this.endRes?.(); this.endRes = null;
  }
  private until(sec: number) { return new Promise<void>((r) => { this.endRes = r; this.endTimer = setTimeout(() => { this.endRes = null; r(); }, sec * 1000 + 60); }); }
  /** Play part of a recording (seconds). */
  playPcm(rec: PracticeRec, start: number, end: number) {
    this.stop();
    const ctx = this.ac();
    const pcm = new Int16Array(rec.pcm);
    const a = Math.max(0, Math.floor(start * rec.rate)), b = Math.min(pcm.length, Math.ceil(end * rec.rate));
    if (b <= a) return Promise.resolve();
    const buf = ctx.createBuffer(1, b - a, rec.rate);
    const ch = buf.getChannelData(0);
    for (let i = a; i < b; i++) ch[i - a] = pcm[i] / 32768;
    const src = ctx.createBufferSource();
    const g = ctx.createGain(); g.gain.value = Math.min(2, this.volume * 2);
    src.buffer = buf; src.connect(g).connect(this.bus()); src.start();
    this.playing = [src];
    return this.until((b - a) / rec.rate);
  }
  /** Play text as CW. Farnsworth: letters at `wpm`, spacing as slow as `fwpm`. */
  playText(text: string, wpm: number, fwpm: number, tone: number) {
    this.stop();
    const ctx = this.ac();
    const dit = 1.2 / wpm;
    const gapK = fwpm < wpm ? (wpm / Math.max(5, fwpm)) : 1;
    const pat = ditPattern(text, gapK);
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.frequency.value = tone; g.gain.value = 0;
    osc.connect(g).connect(this.bus());
    let t = ctx.currentTime + 0.15;
    const vol = this.volume * 0.6;
    for (let i = 0; i < pat.length; i++) {
      const d = pat[i] * dit;
      if (i % 2 === 0) { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.006); g.gain.setValueAtTime(vol, t + d - 0.006); g.gain.linearRampToValueAtTime(0, t + d); }
      t += d;
    }
    osc.start(); osc.stop(t + 0.1);
    this.playing = [osc];
    return this.until(t - ctx.currentTime + 0.1);
  }
  /** Sidetone for the user's keying. */
  key(down: boolean, tone: number, volume = this.volume) {
    const ctx = this.ac();
    if (!this.side) {
      const osc = ctx.createOscillator(), gain = ctx.createGain();
      gain.gain.value = 0; osc.connect(gain).connect(this.bus()); osc.start();
      this.side = { osc, gain };
    }
    const { osc, gain } = this.side;
    osc.frequency.value = tone;
    const t = ctx.currentTime;
    gain.gain.cancelScheduledValues(t);
    gain.gain.setTargetAtTime(down ? volume * 0.6 : 0, t, 0.003);
  }
}

// ---------------------------------------------------------------------------------------------------------------
export interface PracticeDeps {
  settings(): PracticeSettings;
  /** The waterfall colours picked for the Digital screen. */
  paletteId(): string;
  save(): void;
  myCall(): string;
  flash(msg: string, bad?: boolean): void;
  /** Contacts from your log to build made-up QSOs from (CW ones first). */
  logContacts?(): (QsoFacts & { mode?: string })[];
  saveFile?(name: string, blob: Blob): void;
  /** The CW keyer settings (Settings → Radio → CW keyer): type, mode, swap, MIDI device, speed, sidetone. */
  keyer?(): import('../settings').CwKeyerSettings;
  /** Open those settings. */
  openKeyerSettings?(): void;
}
type Item = { kind: 'rec'; rec: PracticeRec } | { kind: 'gen'; title: string; overs: { side: 'A' | 'B'; text: string }[] } | { kind: 'drill'; carousel: 'BC1' | 'BC2'; lesson: number; weak?: string[] };

export function initPractice(d: PracticeDeps) {
  const dlg = document.createElement('dialog');
  dlg.id = 'dlgPractice';
  dlg.innerHTML = `<form method="dialog">
    <div class="prhead"><h2>CW practice</h2><span class="hint">Nothing here transmits: the sound is from this device.</span><span class="spacer"></span><button value="close" class="sm">Close</button></div>
    <div class="prbody">
      <aside class="prlib">
        <div class="prlibhead"><b class="hint">Recordings</b><span class="spacer"></span><button type="button" class="sm" id="prExport" title="Save the selected recording (or all of them) as a file to share or move to another device">Export</button><button type="button" class="sm" id="prImport" title="Add recordings from a DitDahDeck CW recording file">Import…</button><input type="file" id="prImportFile" accept=".ddcw,.json,application/json" hidden /></div>
        <div id="prRecs" class="prrecs"></div>
        <b class="hint">LICW lessons</b>
        <select id="prLesson" aria-label="LICW lesson">${LICW.map((c) => `<optgroup label="Beginners Carousel ${c.id.slice(2)}">${c.lessons.map((l, i) => `<option value="${c.id}:${i}">${c.id} lesson ${i + 1}: ${l.join(' ')}</option>`).join('')}</optgroup>`).join('')}</select>
        <button type="button" class="sm" id="prLessonGo">Practise this lesson</button>
        <button type="button" class="sm" id="prWeak" title="A quick drill on the characters you miss most (from your lessons so far)">Warm up on my weakest characters</button>
        <b class="hint">Made-up QSOs</b>
        <div class="prgen"><button type="button" class="sm" data-gen="pota">POTA</button><button type="button" class="sm" data-gen="ragchew">Ragchew</button><button type="button" class="sm" data-gen="contest">Contest</button><button type="button" class="sm" data-gen="log" title="A made-up QSO with a station from your own log (call, name, state, park)">From my log</button></div>
        <b class="hint">Your key and sound</b>
        <div class="prkeyset">
          <label>Key <select id="prInput"><option value="keys">Keyboard / USB paddle</option><option value="midi">MIDI (e.g. Vail adapter)</option><option value="mic">Microphone (sidetone)</option><option value="screen">On-screen key</option></select></label>
          <div id="prKeyerL" class="prkeyer"><span class="hint" id="prKeyerInfo"></span><button type="button" class="linkbtn" id="prKeyerSet" title="Keyer type, mode, swap, MIDI device, speed and sidetone: Settings → Radio → CW keyer">Change…</button></div>
          <label id="prMicL" hidden>Microphone <select id="prMic"></select></label>
          <div class="prnums">
            <label>WPM <input id="prWpm" type="number" min="5" max="45" /></label>
            <label title="Letters at WPM, gaps as slow as this (Farnsworth)">Spacing <input id="prFw" type="number" min="5" max="45" /></label>
            <label title="The tone of the QSOs played to you (your own keying uses the sidetone pitch in the CW keyer settings)">Playback tone <input id="prTone" type="number" min="300" max="1200" step="10" /></label>
          </div>
          <label>Volume <input id="prVol" type="range" min="0" max="1" step="0.05" /></label>
          <p class="hint" id="prKeyHint"></p>
        </div>
      </aside>
      <section class="prmain">
        <div class="prtitle"><input id="prTitle" class="grow" aria-label="Title" /><button type="button" class="sm" id="prDel" title="Delete this recording">Delete</button></div>
        <div class="prset prinline">
          <label>Practice <select id="prMode"><option value="listen">Listen</option><option value="copy">Copy: repeat what you hear</option><option value="qso">QSO: you send one side</option></select></label>
          <label id="prSideL">You are <select id="prSide"><option value="A">Station A</option><option value="B">Station B</option></select></label>
          <label id="prChunkL">A piece at a time <select id="prChunk"><option value="0">Whole over</option><option value="5">About 5 words</option><option value="2">About 2 words</option><option value="1">One word</option></select></label>
          <label>Show the text <select id="prShow"><option value="after">After</option><option value="always">Always</option><option value="never">Never</option></select></label>
        </div>
        <div class="prscroll">
        <div id="prDrill" hidden>
          <div class="prset prinline">
            <label>Characters <select id="prScope"><option value="new">This lesson's</option><option value="review">This lesson and the ones before</option><option value="all">Everything in the carousel</option></select></label>
            <label>Groups <select id="prGroup"><option value="1">Single characters</option><option value="2">Pairs</option><option value="3">Threes</option><option value="words">Words</option></select></label>
            <label>Prompts <select id="prCount"><option>10</option><option>20</option><option>40</option></select></label>
            <button type="button" class="sm" id="prLicwSpeed" title="LICW starts at 12 WPM characters with 8 WPM spacing">LICW speed 12/8</button>
            <button type="button" class="sm" id="prHear" title="Play each new character three times, then show it">Hear the new characters</button>
          </div>
          <div class="prchips" id="prChips"></div>
          <p class="hint">Key each prompt back, or type it and press Enter. The characters you miss come up more often.</p>
        </div>
        <div id="prOvers" class="provers"></div>
        </div>
        <div class="prrun">
          <div class="prctl"><button type="button" class="primary" id="prStart">Start</button><button type="button" class="sm" id="prAgain" disabled>Again</button><button type="button" class="sm" id="prNext" disabled>Next</button><button type="button" class="sm" id="prStop" disabled>Stop</button><span class="hint" id="prStatus"></span></div>
          <canvas class="prwf" id="prWf" height="80" title="Waterfall of what's playing, and your sidetone"></canvas>
          <div class="prprompt" id="prPrompt"></div>
          <div class="prmine mono" id="prMine" title="What you're sending"></div>
          <div class="row"><input id="prType" class="grow mono" placeholder="…or type what you copied and press Enter" autocapitalize="characters" /><button type="button" class="sm prkey" id="prKey" hidden title="Press and hold to key">KEY</button></div>
          <div class="prresult" id="prResult"></div>
        </div>
      </section>
    </div>
  </form>`;
  document.body.append(dlg);
  const $ = <T extends HTMLElement = HTMLElement>(id: string) => dlg.querySelector<T>(`#${id}`)!;
  const P = d.settings;
  const audio = new PracticeAudio();
  let recs: PracticeRec[] = [];
  let item: Item | null = null;
  let picked = new Set<number>(); // overs to use (all by default)

  // ---- library ----
  async function loadRecs() {
    try { recs = (await listRecs()).sort((a, b) => b.date.localeCompare(a.date)); } catch { recs = []; }
    $('prRecs').innerHTML = recs.length
      ? recs.map((r) => `<button type="button" class="prrec ${item?.kind === 'rec' && item.rec.id === r.id ? 'on' : ''}" data-rec="${r.id}"><span>${esc(r.title)}</span><span class="hint">${r.overs.length} overs · ${Math.round(new Int16Array(r.pcm).length / r.rate)} s</span></button>`).join('')
      : '<p class="hint">None yet. While you listen in CW, press <b>Rec</b> in the decoder bar; the QSO lands here, split into overs.</p>';
  }
  $('prRecs').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-rec]');
    const r = recs.find((x) => x.id === b?.dataset.rec);
    if (r) select({ kind: 'rec', rec: r });
  });
  dlg.querySelector('.prgen')!.addEventListener('click', (e) => {
    const k = (e.target as HTMLElement).closest<HTMLElement>('[data-gen]')?.dataset.gen as 'pota' | 'ragchew' | 'contest' | 'log' | undefined;
    if (k === 'log') {
      const all = d.logContacts?.() ?? [];
      if (!all.length) { d.flash('Your log is empty: log some contacts first', true); return; }
      const cw = all.filter((q) => q.mode === 'CW');
      const pool = cw.length >= 5 ? cw : all;
      const f = pool[Math.floor(Math.random() * pool.length)];
      const g = generatedQso(f.park ? 'pota' : 'ragchew', d.myCall(), 1 + Math.floor(Math.random() * 2e9), f);
      select({ kind: 'gen', title: `${g.title} (from your log)`, overs: g.overs });
      return;
    }
    if (k) { const g = generatedQso(k, d.myCall(), 1 + Math.floor(Math.random() * 2e9)); select({ kind: 'gen', title: g.title, overs: g.overs }); }
  });
  const overs = (): { side: 'A' | 'B'; text: string; o?: Over }[] =>
    !item || item.kind === 'drill' ? [] : item.kind === 'gen' ? item.overs : item.rec.overs.map((o) => ({ side: o.side, text: o.text, o }));
  function select(it: Item) {
    stop();
    item = it;
    picked = new Set(overs().map((_, i) => i));
    $<HTMLInputElement>('prTitle').value = it.kind === 'rec' ? it.rec.title : it.kind === 'gen' ? it.title
      : it.weak ? `Warm-up: your weakest characters ${it.weak.join(' ')}`
      : `LICW ${it.carousel} lesson ${it.lesson + 1}: ${LICW.find((c) => c.id === it.carousel)!.lessons[it.lesson].join(' ')}`;
    $<HTMLInputElement>('prTitle').readOnly = it.kind !== 'rec';
    $('prDel').hidden = it.kind !== 'rec';
    // Lessons: drill options instead of the QSO's overs.
    const drill = it.kind === 'drill';
    $('prDrill').hidden = !drill;
    $('prOvers').hidden = drill;
    $('prScope').closest('label')!.hidden = drill && !!it.weak;
    $('prHear').hidden = drill && !!it.weak;
    for (const id of ['prMode', 'prSide', 'prChunk']) ($(id).closest('label') as HTMLElement).classList.toggle('gone', drill);
    if (drill) renderChips();
    renderOvers(); void loadRecs(); setMarks();
    $('prPrompt').textContent = ''; $('prResult').innerHTML = ''; $('prMine').textContent = '';
  }
  function renderOvers() {
    const list = overs();
    const rec = item?.kind === 'rec';
    $('prOvers').innerHTML = list.length ? list.map((o, i) => `<div class="prover side${o.side}" data-i="${i}">
        <input type="checkbox" data-pick="${i}" ${picked.has(i) ? 'checked' : ''} title="Use this over" />
        <button type="button" class="sm prside" data-side="${i}" title="Which station sent it (click to change)">${o.side}</button>
        <span class="prtext mono" ${rec ? `contenteditable="true" data-edit="${i}" title="Fix what the decoder read"` : ''}>${esc(o.text)}</span>
        ${o.o ? `<span class="hint">${o.o.wpm} wpm · ${o.o.tone} Hz</span>` : ''}
        <button type="button" class="sm" data-play="${i}" title="Play this over" aria-label="Play">${icon('play')}</button>
        ${rec ? `<button type="button" class="sm" data-rm="${i}" title="Remove this over" aria-label="Remove">${icon('x')}</button>` : ''}
      </div>`).join('') : `<div class="emptystate">${icon('wave')}<b>Pick something to practise</b><ol><li><b>LICW lessons</b>: learn characters three at a time.</li><li><b>Made-up QSOs</b>: POTA, ragchew or contest exchanges.</li><li><b>Your recordings</b>: real QSOs you recorded off the air.</li></ol></div>`;
  }
  $('prOvers').addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const side = t.closest<HTMLElement>('[data-side]'), play = t.closest<HTMLElement>('[data-play]'), rm = t.closest<HTMLElement>('[data-rm]'), pk = t.closest<HTMLInputElement>('[data-pick]');
    if (pk) { const i = +pk.dataset.pick!; if (pk.checked) picked.add(i); else picked.delete(i); return; }
    if (!item) return;
    if (side) {
      const i = +side.dataset.side!;
      if (item.kind === 'rec') { const o = item.rec.overs[i]; o.side = o.side === 'A' ? 'B' : 'A'; void putRec(item.rec); }
      else if (item.kind === 'gen') item.overs[i].side = item.overs[i].side === 'A' ? 'B' : 'A';
      renderOvers();
    } else if (play) void playOver(+play.dataset.play!);
    else if (rm && item.kind === 'rec') { item.rec.overs.splice(+rm.dataset.rm!, 1); void putRec(item.rec); picked = new Set(overs().map((_, i) => i)); renderOvers(); void loadRecs(); }
  });
  $('prOvers').addEventListener('focusout', (e) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-edit]');
    if (!el || item?.kind !== 'rec') return;
    const o = item.rec.overs[+el.dataset.edit!];
    const txt = (el.textContent ?? '').toUpperCase().replace(/\s+/g, ' ').trim();
    if (o && txt !== o.text) { o.text = txt; void putRec(item.rec); }
  });
  $<HTMLInputElement>('prTitle').addEventListener('change', () => {
    if (item?.kind !== 'rec') return;
    item.rec.title = $<HTMLInputElement>('prTitle').value.trim() || item.rec.title; void putRec(item.rec); void loadRecs();
  });
  $('prDel').addEventListener('click', async () => {
    if (item?.kind !== 'rec' || !confirm(`Delete the recording "${item.rec.title}"?`)) return;
    await deleteRec(item.rec.id); item = null; renderOvers(); void loadRecs();
    $<HTMLInputElement>('prTitle').value = '';
  });

  // ---- LICW lessons ----
  const lessonSel = $<HTMLSelectElement>('prLesson');
  $('prLessonGo').addEventListener('click', () => {
    const [c, i] = lessonSel.value.split(':');
    P().lesson = lessonSel.value; d.save();
    select({ kind: 'drill', carousel: c as 'BC1' | 'BC2', lesson: Number(i) });
  });
  const drillChars = () => (item?.kind === 'drill' ? item.weak ?? lessonChars(item.carousel, item.lesson, P().drillScope ?? 'review') : []);
  $('prWeak').addEventListener('click', () => {
    const weak = weakestChars(stats());
    if (weak.length < 2) { d.flash('Practise a few lessons first: the warm-up uses the characters you miss most', true); return; }
    const [c, i] = (P().lesson ?? lessonSel.value).split(':');
    select({ kind: 'drill', carousel: c as 'BC1' | 'BC2', lesson: Number(i), weak });
  });
  $('prExport').addEventListener('click', () => {
    const list = item?.kind === 'rec' ? [item.rec] : recs;
    if (!list.length) { d.flash('No recordings to export yet', true); return; }
    const name = list.length === 1 ? `${list[0].title.replace(/[^\w .-]+/g, '').trim() || 'recording'}.ddcw` : `cw-recordings-${new Date().toISOString().slice(0, 10)}.ddcw`;
    const blob = new Blob([recsToFile(list)], { type: 'application/json' });
    if (d.saveFile) d.saveFile(name, blob);
    else { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
  });
  $('prImport').addEventListener('click', () => $<HTMLInputElement>('prImportFile').click());
  $<HTMLInputElement>('prImportFile').addEventListener('change', async (e) => {
    const inp = e.target as HTMLInputElement;
    const f = inp.files?.[0]; inp.value = '';
    if (!f) return;
    try {
      const got = recsFromFile(await f.text());
      for (const r of got) await putRec(r);
      d.flash(`Added ${got.length} recording${got.length === 1 ? '' : 's'}`);
      await loadRecs();
      if (got[0]) { const r = recs.find((x) => x.id === got[0].id); if (r) select({ kind: 'rec', rec: r }); }
    } catch (err) { d.flash(`Couldn't import: ${(err as Error).message}`, true); }
  });
  const stats = () => (P().stats ??= {});
  function renderChips() {
    const st = stats();
    const it = item;
    const lessonNew = it?.kind === 'drill' && !it.weak ? LICW.find((c) => c.id === it.carousel)!.lessons[it.lesson] : [];
    $('prChips').innerHTML = drillChars().map((ch) => {
      const [ok, n] = st[ch] ?? [0, 0];
      const pct = n ? Math.round((ok / n) * 100) : null;
      return `<span class="prchip ${lessonNew.includes(ch) ? 'new' : ''} ${pct === null ? '' : pct >= 90 ? 'good' : pct >= 70 ? 'mid' : 'low'}" title="${n ? `${ok} of ${n} right` : 'Not practised yet'}"><b class="mono">${esc(ch)}</b>${pct === null ? '' : `<i>${pct}%</i>`}</span>`;
    }).join('');
  }
  for (const [id, k, num] of [['prScope', 'drillScope', false], ['prGroup', 'drillGroup', true], ['prCount', 'drillCount', true]] as const) {
    $(id).addEventListener('change', () => {
      const v = ($(id) as HTMLSelectElement).value;
      (P() as unknown as Record<string, unknown>)[k] = num && v !== 'words' ? Number(v) : v;
      d.save(); renderChips();
    });
  }
  $('prLicwSpeed').addEventListener('click', () => { const s = P(); s.wpm = 12; s.farnsworth = 8; d.save(); fill(); d.flash('12 WPM characters, 8 WPM spacing'); });
  $('prHear').addEventListener('click', async () => {
    const it = item;
    if (it?.kind !== 'drill' || running) return;
    const s = P();
    for (const ch of LICW.find((c) => c.id === it.carousel)!.lessons[it.lesson]) {
      $('prPrompt').innerHTML = '<b>Listen…</b>';
      for (let i = 0; i < 3; i++) { await audio.playText(ch, s.wpm, s.wpm, s.tone); await new Promise((r) => setTimeout(r, 500)); }
      $('prPrompt').innerHTML = `That was <span class="mono prbig">${esc(ch)}</span>`;
      await new Promise((r) => setTimeout(r, 1300));
    }
  });
  /** One drill: random prompts from the lesson's characters (missed ones weighted up), copied back. */
  async function runDrill() {
    const s = P();
    const chars = drillChars();
    if (!chars.length) return;
    const group = (s.drillGroup ?? 1) as DrillGroup;
    const count = s.drillCount ?? 20;
    const rnd = Math.random;
    const st = stats();
    const weight = (ch: string) => { const [ok, n] = st[ch] ?? [0, 0]; return 1 + 3 * (n ? 1 - ok / n : 0.5); };
    let right = 0, total = 0;
    const missed = new Map<string, number>();
    for (let k = 0; k < count && running; k++) {
      const expect = drillItem(chars, group, rnd, weight);
      $('prResult').innerHTML = '';
      status(`Prompt ${k + 1} of ${count}`);
      let again = true;
      let a: 'next' | 'again' | 'stop' = 'next';
      while (again && running) {
        again = false;
        $('prPrompt').innerHTML = s.show === 'always' ? `<span class="mono prbig">${esc(expect)}</span>` : '<b>Listen…</b>';
        action = null;
        await audio.playText(expect, s.wpm, s.farnsworth, s.tone);
        if ((action as string | null) === 'stop') { a = 'stop'; break; }
        a = await yourTurn(expect, false);
        if (a === 'again') again = true;
      }
      if (a === 'stop' || !running) break;
      // Score character by character.
      const want = charsOf(expect), got = charsOf(mine);
      want.forEach((ch, i) => {
        const ok = got[i] === ch;
        const cur = st[ch] ?? [0, 0];
        st[ch] = [cur[0] + (ok ? 1 : 0), cur[1] + 1];
        if (ok) right++; else missed.set(ch, (missed.get(ch) ?? 0) + 1);
        total++;
      });
      const allOk = want.length === got.length && want.every((c, i) => got[i] === c);
      $('prPrompt').innerHTML = '';
      $('prResult').innerHTML = `<span class="prscore ${allOk ? 'good' : 'low'}">${allOk ? '✓' : '✗'}</span> <span class="mono prbig">${esc(expect)}</span>${allOk ? '' : ` <span class="hint">you sent ${esc(mine.trim() || '(nothing)')}</span>`}`;
      d.save(); renderChips();
      await new Promise((r) => setTimeout(r, allOk ? 700 : 1800));
    }
    const worst = [...missed].sort((x, y) => y[1] - x[1]).slice(0, 4).map(([c]) => c);
    status(total ? `Done: ${Math.round((right / total) * 100)}% of ${total} characters.${worst.length ? ` Most missed: ${worst.join(' ')}` : ''}` : 'Done.');
  }

  // ---- playing ----
  /** Audio times for a piece of an over: the decoded characters' times bound each word. */
  function pieceTimes(o: Over, rec: PracticeRec, piece: number, n: number): [number, number] {
    if (!n) return [o.start, o.end];
    const cs = rec.chars.filter((c) => c.t >= o.start && c.t <= o.end + 0.01);
    const words: { a: number; b: number }[] = [];
    let cur: { a: number; b: number } | null = null, prevT = o.start;
    for (const c of cs) {
      if (c.ch === ' ') { if (cur) { words.push(cur); cur = null; } prevT = c.t; continue; }
      if (!cur) cur = { a: prevT, b: c.t };
      cur.b = c.t; prevT = c.t;
    }
    if (cur) words.push(cur);
    const w = words.slice(piece * n, piece * n + n);
    if (!w.length) return [o.start, o.end];
    return [Math.max(o.start, w[0].a - 0.05), w.at(-1)!.b + 0.35];
  }
  function playOver(i: number, piece = -1) {
    const s = P(), list = overs(), x = list[i];
    if (!x) return Promise.resolve();
    if (x.o && item?.kind === 'rec') {
      const [a, b] = piece >= 0 ? pieceTimes(x.o, item.rec, piece, s.chunk) : [x.o.start, x.o.end];
      return audio.playPcm(item.rec, a, b);
    }
    const text = piece >= 0 ? chunkWords(x.text, s.chunk)[piece] ?? x.text : x.text;
    return audio.playText(text, s.wpm, s.farnsworth, s.tone);
  }

  // ---- your key ----
  const K = () => d.keyer?.() ?? { type: 'iambic' as const, mode: 'A' as const, swap: false, input: 'keys' as const, midiId: '', wpm: P().wpm, sidetone: true, tone: P().tone, volume: P().volume };
  const decoder = new TimingDecoder(K().wpm, true);
  let mine = '';
  decoder.onText = (t) => { mine += t; $('prMine').textContent = mine; lastSent = performance.now(); };
  let lastSent = 0;
  const keyDown = (down: boolean) => { audio.key(down, K().tone, K().volume); if (down) decoder.down(); else decoder.up(); lastSent = performance.now(); };
  let iambic: IambicKeyer | null = null;
  const ensureKeyer = () => { const k = K(); if (!iambic) iambic = new IambicKeyer(k.wpm, k.mode, keyDown); iambic.wpm = k.wpm; iambic.mode = k.mode; return iambic; };
  /** Paddles and keys from any input: straight key, or a paddle side. */
  function input(which: 'straight' | 'dit' | 'dah', down: boolean) {
    if (!dlg.open) return;
    const k = K();
    // Swapped paddles: dit and dah change sides.
    if (k.swap && which !== 'straight') which = which === 'dit' ? 'dah' : 'dit';
    if (k.type === 'straight' || which === 'straight') keyDown(down);
    // A bug: the dit side makes dits by itself, dahs are sent by hand.
    else if (k.type === 'bug' && which === 'dah') keyDown(down);
    else ensureKeyer().paddle(which, down);
  }
  // Keyboard: [ or Left Ctrl or Z = dit, ] or Right Ctrl or X = dah, Space = straight key. Most USB paddle
  // adapters send one of these.
  const keyMap = (e: KeyboardEvent): 'straight' | 'dit' | 'dah' | null => {
    if (e.code === 'BracketLeft' || e.code === 'ControlLeft' || e.code === 'KeyZ' || e.code === 'Period') return 'dit';
    if (e.code === 'BracketRight' || e.code === 'ControlRight' || e.code === 'KeyX' || e.code === 'Slash') return 'dah';
    if (e.code === 'Space') return 'straight';
    return null;
  };
  const held = new Set<string>();
  const onKey = (down: boolean) => (e: KeyboardEvent) => {
    if (!dlg.open || P().input !== 'keys') return;
    const tgt = e.target as HTMLElement;
    if (tgt.matches('input:not([type=checkbox]):not([type=range]), select, textarea, [contenteditable=true]')) return;
    const k = keyMap(e);
    if (!k) return;
    e.preventDefault();
    if (down) { if (held.has(e.code)) return; held.add(e.code); } else held.delete(e.code);
    input(k, down);
  };
  dlg.addEventListener('keydown', onKey(true));
  dlg.addEventListener('keyup', onKey(false));
  // On-screen key.
  const sk = $('prKey');
  sk.addEventListener('pointerdown', (e) => { e.preventDefault(); sk.setPointerCapture(e.pointerId); input('straight', true); });
  sk.addEventListener('pointerup', () => input('straight', false));
  sk.addEventListener('pointercancel', () => input('straight', false));
  // MIDI (a Vail adapter in MIDI mode, or any MIDI key): note 0 = straight key, 1 = dit, 2 = dah; other notes key straight.
  let midi: MIDIAccess | null = null;
  async function startMidi() {
    if (midi || !('requestMIDIAccess' in navigator)) { if (!('requestMIDIAccess' in navigator)) d.flash('MIDI isn\'t available here', true); return; }
    try {
      midi = await navigator.requestMIDIAccess();
      const hook = () => midi!.inputs.forEach((inp) => {
        inp.onmidimessage = (m) => {
          if (P().input !== 'midi' || !m.data) return;
          if (K().midiId && inp.id !== K().midiId) return; // only the MIDI device picked in Settings
          const [st, note, vel] = m.data;
          const on = (st & 0xf0) === 0x90 && vel > 0, off = (st & 0xf0) === 0x80 || ((st & 0xf0) === 0x90 && vel === 0);
          if (!on && !off) return;
          input(note === 1 ? 'dit' : note === 2 ? 'dah' : 'straight', on);
        };
      });
      hook(); midi.onstatechange = hook;
      setHint();
    } catch (e) { d.flash(`MIDI: ${(e as Error).message}`, true); }
  }
  // Microphone: decode your keyer's sidetone (or a practice oscillator) with the CW decoder.
  let mic: { stream: MediaStream; ctx: AudioContext; proc: ScriptProcessorNode; dec: CwDecoder } | null = null;
  async function startMic() {
    stopMic();
    try {
      const s = P();
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { deviceId: s.micId ? { exact: s.micId } : undefined, echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      const ctx = new AudioContext();
      const src = ctx.createMediaStreamSource(stream);
      const proc = ctx.createScriptProcessor(2048, 1, 1);
      const dec = new CwDecoder({ sampleRate: ctx.sampleRate, toneHz: s.tone, afcHz: 300, wpm: s.wpm, squelchDb: 10 });
      dec.onText = (t) => { mine += t; $('prMine').textContent = mine; lastSent = performance.now(); };
      proc.onaudioprocess = (ev) => { const x = ev.inputBuffer.getChannelData(0); dec.process(x); if (dec.snrDb > 10) lastSent = performance.now(); };
      src.connect(proc); proc.connect(ctx.destination);
      mic = { stream, ctx, proc, dec };
      void fillMics();
    } catch (e) { d.flash(`Microphone: ${(e as Error).message}`, true); }
  }
  function stopMic() { if (!mic) return; mic.proc.disconnect(); mic.stream.getTracks().forEach((t) => t.stop()); void mic.ctx.close(); mic = null; }
  async function fillMics() {
    try {
      const list = (await navigator.mediaDevices.enumerateDevices()).filter((x) => x.kind === 'audioinput');
      $('prMic').innerHTML = `<option value="">Default microphone</option>${list.filter((x) => x.deviceId && x.deviceId !== 'default').map((x) => `<option value="${esc(x.deviceId)}">${esc(x.label || 'Microphone')}</option>`).join('')}`;
      $<HTMLSelectElement>('prMic').value = P().micId;
    } catch { /* no permission yet */ }
  }
  function setHint() {
    const s = P();
    $('prKeyHint').textContent = s.input === 'keys' ? 'Paddle: [ or Left Ctrl (or Z) = dit, ] or Right Ctrl (or X) = dah. Straight key: Space. Most USB paddle adapters send these keys.'
      : s.input === 'midi' ? (midi ? `MIDI: ${midi.inputs.size} input${midi.inputs.size === 1 ? '' : 's'}. Note 1 = dit, 2 = dah, others = straight key.` : 'MIDI: press Start to connect.')
      : s.input === 'mic' ? 'Microphone: let the computer hear your keyer\'s sidetone or practice oscillator; DitDahDeck decodes it. Use headphones for the replay so it isn\'t decoded too.'
      : 'Press and hold KEY (mouse or finger) as a straight key.';
    $('prKey').hidden = s.input !== 'screen';
    $('prMicL').hidden = s.input !== 'mic';
    $('prKeyerL').hidden = s.input === 'mic' || s.input === 'screen';
    const k = K();
    $('prKeyerInfo').textContent = `Keyer: ${k.type === 'straight' ? 'straight key' : k.type === 'bug' ? 'bug' : k.mode === 'U' ? 'Ultimatic' : `iambic ${k.mode}`}${k.swap ? ', paddles swapped' : ''}, ${k.wpm} WPM, sidetone ${k.tone} Hz`;
  }

  $('prKeyerSet').addEventListener('click', () => d.openKeyerSettings?.());

  // ---- settings fields ----
  const fields: [string, keyof PracticeSettings, 'num' | 'str'][] = [
    ['prMode', 'mode', 'str'], ['prSide', 'side', 'str'], ['prChunk', 'chunk', 'num'], ['prShow', 'show', 'str'], ['prInput', 'input', 'str'],
    ['prWpm', 'wpm', 'num'], ['prFw', 'farnsworth', 'num'], ['prTone', 'tone', 'num'], ['prVol', 'volume', 'num'], ['prMic', 'micId', 'str'],
  ];
  function fill() {
    const s = P();
    for (const [id, k] of fields) ($(id) as HTMLInputElement).value = String(s[k]);
    audio.volume = s.volume;
    ($('prScope') as HTMLSelectElement).value = s.drillScope ?? 'review';
    ($('prGroup') as HTMLSelectElement).value = String(s.drillGroup ?? 1);
    ($('prCount') as HTMLSelectElement).value = String(s.drillCount ?? 20);
    if (s.lesson) lessonSel.value = s.lesson;
    $('prSideL').hidden = s.mode !== 'qso';
    $('prChunkL').hidden = s.mode !== 'copy';
    setHint();
  }
  for (const [id, k, t] of fields) {
    $(id).addEventListener('change', () => {
      const v = ($(id) as HTMLInputElement).value;
      (P() as unknown as Record<string, unknown>)[k] = t === 'num' ? Number(v) || 0 : v;
      const s = P();
      s.wpm = Math.max(5, Math.min(45, s.wpm || 18)); s.farnsworth = Math.max(5, Math.min(s.wpm, s.farnsworth || s.wpm)); s.tone = Math.max(300, Math.min(1200, s.tone || 600));
      d.save(); fill();
      if (k === 'input' && s.input === 'midi') void startMidi();
      if ((k === 'input' || k === 'micId') && running && s.input === 'mic') void startMic(); else if (k === 'input' && s.input !== 'mic') stopMic();
    });
  }

  // ---- the practice run ----
  let running = false;
  let wake: (() => void) | null = null;
  let action: 'next' | 'again' | 'stop' | null = null;
  const wait = () => new Promise<void>((r) => { wake = r; });
  const poke = (a: 'next' | 'again' | 'stop') => { action = a; audio.stop(); wake?.(); wake = null; };
  $('prNext').addEventListener('click', () => poke('next'));
  $('prAgain').addEventListener('click', () => poke('again'));
  $('prStop').addEventListener('click', () => stop());
  $<HTMLInputElement>('prType').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); mine = $<HTMLInputElement>('prType').value.toUpperCase(); poke('next'); } });
  function stop() { if (!running) return; poke('stop'); }
  const status = (t: string) => { $('prStatus').textContent = t; };
  /** Wait for the user to send: done after a pause once they've started, or Next / Enter. */
  async function yourTurn(expect: string, showText: boolean): Promise<'next' | 'again' | 'stop'> {
    mine = ''; $('prMine').textContent = ''; $<HTMLInputElement>('prType').value = '';
    decoder.reset(); mic?.dec.reset();
    $('prPrompt').innerHTML = `<b>Your turn.</b> ${showText ? `Send: <span class="mono">${esc(expect)}</span>` : 'Send it back.'}`;
    action = null; lastSent = 0;
    const started = performance.now();
    return new Promise((res) => {
      const iv = setInterval(() => {
        const idle = lastSent && performance.now() - lastSent > Math.max(2200, 7 * 1200 / P().wpm + 1200);
        if (action || idle || performance.now() - started > 120_000) { clearInterval(iv); const a = action ?? 'next'; action = null; res(a); }
      }, 100);
      wake = () => { clearInterval(iv); const a = action ?? 'next'; action = null; res(a); };
    });
  }
  function showResult(expect: string, got: string) {
    const c = compareCopy(expect, got);
    $('prResult').innerHTML = `<span class="prscore ${c.score >= 0.9 ? 'good' : c.score >= 0.6 ? 'mid' : 'low'}">${Math.round(c.score * 100)}%</span>
      ${c.words.map((w) => `<span class="${w.ok ? 'wok' : 'wmiss'}">${esc(w.w)}</span>`).join(' ')}
      <div class="hint">You sent: <span class="mono">${esc(got.trim() || '(nothing)')}</span></div>`;
    return c.score;
  }
  async function run() {
    if (item?.kind === 'drill') {
      running = true;
      ['prAgain', 'prNext', 'prStop'].forEach((id) => { ($(id) as HTMLButtonElement).disabled = false; });
      ($('prStart') as HTMLButtonElement).disabled = true;
      if (P().input === 'mic') await startMic();
      if (P().input === 'midi') await startMidi();
      try { await runDrill(); } finally {
        running = false; audio.stop(); stopMic();
        ['prAgain', 'prNext', 'prStop'].forEach((id) => { ($(id) as HTMLButtonElement).disabled = true; });
        ($('prStart') as HTMLButtonElement).disabled = false;
      }
      return;
    }
    const list = overs();
    if (!list.length) { d.flash('Pick a recording or a made-up QSO first', true); return; }
    const s = P();
    running = true;
    ['prAgain', 'prNext', 'prStop'].forEach((id) => { ($(id) as HTMLButtonElement).disabled = false; });
    ($('prStart') as HTMLButtonElement).disabled = true;
    if (s.input === 'mic' && s.mode !== 'listen') await startMic();
    if (s.input === 'midi') await startMidi();
    const scores: number[] = [];
    const use = list.map((o, i) => ({ ...o, i })).filter((o) => picked.has(o.i));
    try {
      for (let k = 0; k < use.length && running; k++) {
        const o = use[k];
        const pieces = s.mode === 'copy' && s.chunk ? chunkWords(o.text, s.chunk) : [o.text];
        for (let p = 0; p < pieces.length && running; p++) {
          const piece = s.mode === 'copy' && s.chunk ? p : -1;
          const expect = pieces[p];
          $('prResult').innerHTML = ''; $('prMine').textContent = '';
          for (const el of $('prOvers').querySelectorAll('.prover')) el.classList.toggle('now', +(el as HTMLElement).dataset.i! === o.i);
          // QSO practice: your own overs are yours to send; the other station's are played.
          const mineToSend = s.mode === 'qso' && o.side === s.side;
          if (!mineToSend) {
            status(`Over ${k + 1} of ${use.length}${pieces.length > 1 ? `, piece ${p + 1} of ${pieces.length}` : ''}: station ${o.side}`);
            $('prPrompt').innerHTML = s.show === 'always' ? `<b>${o.side}:</b> <span class="mono">${esc(expect)}</span>` : `<b>Listen…</b>`;
            action = null;
            await playOver(o.i, piece);
            if (action === 'stop') break;
            if (action === 'again') { p--; continue; }
            if (s.mode === 'listen' || s.mode === 'qso') {
              if (s.show === 'after') $('prPrompt').innerHTML = `<b>${o.side}:</b> <span class="mono">${esc(expect)}</span>`;
              if (s.mode === 'listen') await new Promise((r) => setTimeout(r, 700));
              continue;
            }
            // Copy: send (or type) it back.
            const a = await yourTurn(expect, s.show === 'always');
            if (a === 'stop') break;
            if (a === 'again') { p--; continue; }
            scores.push(showResult(expect, mine));
            if (s.show !== 'never') $('prPrompt').innerHTML = `<b>It was:</b> <span class="mono">${esc(expect)}</span>`;
            status('Next when you\'re ready (or Again).');
            action = null; await wait();
            if ((action as string | null) === 'stop') break;
            if ((action as string | null) === 'again') { p--; continue; }
          } else {
            status(`Over ${k + 1} of ${use.length}: your turn (station ${o.side})`);
            const a = await yourTurn(expect, s.show === 'always');
            if (a === 'stop') break;
            if (a === 'again') { p--; continue; }
            scores.push(showResult(expect, mine));
            if (s.show !== 'never') $('prPrompt').innerHTML = `<b>The original:</b> <span class="mono">${esc(expect)}</span>`;
            await new Promise((r) => setTimeout(r, 1500));
          }
        }
        if ((action as string | null) === 'stop') break;
      }
      const avg = scores.length ? Math.round((scores.reduce((x, y) => x + y, 0) / scores.length) * 100) : null;
      status(avg !== null ? `Done: ${avg}% over ${scores.length} turn${scores.length === 1 ? '' : 's'}.` : 'Done.');
    } finally {
      running = false; audio.stop(); stopMic();
      ['prAgain', 'prNext', 'prStop'].forEach((id) => { ($(id) as HTMLButtonElement).disabled = true; });
      ($('prStart') as HTMLButtonElement).disabled = false;
      for (const el of $('prOvers').querySelectorAll('.prover')) el.classList.remove('now');
    }
  }
  $('prStart').addEventListener('click', () => void run());

  // ---- waterfall of what's playing: 200 to 1400 Hz, newest line at the top, a mark at each station's tone ----
  const wf = $<HTMLCanvasElement>('prWf');
  let wfRaf = 0;
  let marks: { hz: number; side: 'A' | 'B' }[] = [];
  function drawWf() {
    wfRaf = requestAnimationFrame(drawWf);
    const an = audio.analyser, ctx = audio.ctx;
    const g = wf.getContext('2d');
    if (!g) return;
    const w = wf.clientWidth | 0;
    if (wf.width !== w && w > 0) { wf.width = w; g.fillStyle = '#000'; g.fillRect(0, 0, wf.width, wf.height); }
    const lo = 200, hi = 1400;
    if (an && ctx) {
      const bins = new Uint8Array(an.frequencyBinCount);
      an.getByteFrequencyData(bins);
      const pal = palette(d.paletteId());
      // Scroll the waterfall (below the 12 px strip of tone marks) down one line; the new line goes at its top.
      const top = 12;
      g.drawImage(wf, 0, top, wf.width, wf.height - top - 1, 0, top + 1, wf.width, wf.height - top - 1);
      const row = g.createImageData(wf.width, 1);
      const binHz = ctx.sampleRate / an.fftSize;
      for (let x = 0; x < wf.width; x++) {
        const hz = lo + (x / wf.width) * (hi - lo);
        const v = bins[Math.min(bins.length - 1, Math.round(hz / binHz))];
        const [r, gg, b] = pal[v];
        row.data.set([r, gg, b, 255], x * 4);
      }
      g.putImageData(row, 0, top);
    }
    // Tone marks along the top.
    g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(0, 0, wf.width, 12);
    g.font = '10px system-ui'; g.textBaseline = 'top';
    for (const m of marks) {
      const x = ((m.hz - lo) / (hi - lo)) * wf.width;
      g.fillStyle = m.side === 'A' ? '#9fd3ff' : '#f5a524';
      g.fillRect(x - 1, 0, 2, 12); g.fillText(m.side, x + 3, 1);
    }
    const st = ((P().tone - lo) / (hi - lo)) * wf.width;
    g.fillStyle = '#ffffff'; g.fillRect(st - 0.5, 0, 1, 6);
  }
  const setMarks = () => {
    const list = overs();
    const by = new Map<string, number[]>();
    for (const o of list) if (o.o) (by.get(o.side) ?? by.set(o.side, []).get(o.side)!).push(o.o.tone);
    marks = [...by].map(([side, t]) => ({ side: side as 'A' | 'B', hz: t.reduce((a, b) => a + b, 0) / t.length }));
    if (!marks.length && item?.kind === 'gen') marks = [{ side: 'A', hz: P().tone }];
  };
  dlg.addEventListener('close', () => { stop(); audio.stop(); stopMic(); audio.key(false, K().tone, K().volume); cancelAnimationFrame(wfRaf); });

  return {
    async open(selectId?: string) {
      fill();
      await loadRecs();
      const r = selectId ? recs.find((x) => x.id === selectId) : undefined;
      if (r) select({ kind: 'rec', rec: r });
      else if (!item) renderOvers();
      dlg.showModal();
      audio.bus();
      cancelAnimationFrame(wfRaf); wfRaf = requestAnimationFrame(drawWf);
    },
    async saveRecording(rec: PracticeRec) { await putRec(rec); },
  };
}
