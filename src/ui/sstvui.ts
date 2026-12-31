// SSTV on the Digital screen: the picture as it arrives, Stop and Save, and a gallery of the last pictures received.
// Receive only. The decoder (src/digi/sstv.ts) reads the mode from each picture's VIS header, so there's nothing to set.
import type { SstvDecoder, SstvPicture } from '../digi/sstv';
// The decoder loads the first time SSTV is picked (so the app starts faster).
type SstvMod = typeof import('../digi/sstv');
let modP: Promise<SstvMod> | null = null;
const loadSstv = () => (modP ??= import('../digi/sstv'));
import { shareImage, isAndroid } from '../android';

export interface SstvUiDeps {
  wf: { taps: Set<(d: Float32Array, rate: number) => void>; running: boolean };
  dialHz: () => number;
  flash: (msg: string, bad?: boolean) => void;
}
export interface SavedPicture { t: number; mode: string; dial: number; url: string }
export const SSTV_KEY = 'ditdahdeck.sstv.v1';
const MAX = 30;

const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector(sel) as T;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const utc = (t: number) => new Date(t).toISOString().slice(11, 16) + 'z';
const day = (t: number) => new Date(t).toISOString().slice(0, 10);
const mhz = (hz: number) => (hz ? `${(hz / 1e6).toFixed(3)} MHz` : '');

export function loadGallery(): SavedPicture[] {
  try { const v = JSON.parse(localStorage.getItem(SSTV_KEY) ?? '[]'); return Array.isArray(v) ? v : []; } catch { return []; }
}
/** Keep the newest first; when storage is full, drop the oldest until it fits. */
export function storeGallery(list: SavedPicture[]) {
  list.splice(MAX);
  for (;;) {
    try { localStorage.setItem(SSTV_KEY, JSON.stringify(list)); return list; } catch { if (!list.length) return list; list.pop(); }
  }
}
/** "SSTV Martin 1 2026-12-30 1822z.png" (only letters, digits, spaces, dots and dashes). */
export function pictureName(mode: string, t: number) { return `SSTV ${mode} ${day(t)} ${utc(t).replace(':', '')}.png`; }

export function initSstvUi(D: SstvUiDeps) {
  const cv = $<HTMLCanvasElement>('#sstvCanvas'), ctx = cv.getContext('2d')!;
  let dec: SstvDecoder | null = null, tap: ((d: Float32Array, rate: number) => void) | null = null;
  let gallery = loadGallery();
  /** What the canvas shows: the picture coming in, or one from the gallery. */
  let shown: { mode: string; t: number } | null = null;
  let tick: ReturnType<typeof setInterval> | null = null;

  const stat = (s: string) => { $('#sstvStat').textContent = s; };
  const blank = (w = 320, h = 256) => { cv.width = w; cv.height = h; ctx.fillStyle = '#111'; ctx.fillRect(0, 0, w, h); };

  function renderGallery() {
    $('#sstvGal').innerHTML = gallery.length
      ? gallery.map((g, i) => `<figure class="sstvthumb" data-i="${i}" title="${esc(`${g.mode}, ${day(g.t)} ${utc(g.t)}${g.dial ? `, ${mhz(g.dial)}` : ''}`)}"><img src="${g.url}" alt="${esc(g.mode)} picture" /><figcaption>${esc(utc(g.t))} · ${esc(g.mode)}</figcaption><button class="mini sstvdel" data-del="${i}" title="Delete this picture" aria-label="Delete">×</button></figure>`).join('')
      : '<p class="hint">Pictures you receive are kept here (the last 30).</p>';
  }

  function onStart(p: SstvPicture) {
    blank(p.w, p.h); shown = { mode: p.mode.name, t: p.startedAt };
    ($('#sstvStop') as HTMLButtonElement).hidden = false;
    ($('#sstvSave') as HTMLButtonElement).disabled = true;
    const total = (p.mode.lead + (p.mode.h / p.mode.per) * p.mode.lineMs) / 1000;
    const upd = () => stat(`Receiving ${p.mode.name}: line ${p.rows} of ${p.h}, ${Math.max(0, Math.round(total - (Date.now() - p.startedAt) / 1000))} s to go`);
    upd(); if (tick) clearInterval(tick); tick = setInterval(upd, 1000);
    $('#sstvInfo').textContent = `${p.mode.name}${D.dialHz() ? ` on ${mhz(D.dialHz())}` : ''}, started ${utc(p.startedAt)}${dec && Math.abs(dec.off) > 5 ? `; the sender is ${Math.round(dec.off)} Hz off (allowed for)` : ''}`;
  }
  function onRows(p: SstvPicture, from: number, to: number) {
    if (to <= from) return;
    ctx.putImageData(new ImageData(p.rgba.slice(from * p.w * 4, to * p.w * 4), p.w, to - from), 0, from);
  }
  function onDone(p: SstvPicture, complete: boolean) {
    if (tick) { clearInterval(tick); tick = null; }
    ctx.putImageData(new ImageData(p.rgba.slice(0, p.w * p.h * 4), p.w, p.h), 0, 0);
    ($('#sstvStop') as HTMLButtonElement).hidden = true;
    ($('#sstvSave') as HTMLButtonElement).disabled = false;
    stat(`${complete ? 'Received' : 'Stopped'} ${p.mode.name} at ${utc(Date.now())}. Waiting for the next picture…`);
    if (p.rows < 16) return; // a false start; nothing worth keeping
    gallery.unshift({ t: p.startedAt, mode: p.mode.name, dial: D.dialHz(), url: cv.toDataURL('image/jpeg', 0.88) });
    gallery = storeGallery(gallery);
    renderGallery();
  }

  let wanted = false;
  function start() {
    if (tap) return;
    if (!D.wf.running) { stat('No radio audio yet: pick it in Settings → Radio.'); return; }
    wanted = true;
    stat('Waiting for a picture…');
    void loadSstv().then((m) => { if (wanted && !tap) listen(m); });
  }
  function listen(m: SstvMod) {
    tap = (d, rate) => {
      if (!dec || dec.rate !== rate) {
        dec = new m.SstvDecoder(rate);
        dec.onStart = onStart; dec.onRows = onRows; dec.onDone = onDone;
        dec.onUnknown = (vis) => stat(`Heard a picture in a mode DitDahDeck doesn't read yet (VIS ${vis}). Waiting…`);
      }
      dec.process(d);
    };
    D.wf.taps.add(tap);
  }
  function stop() {
    wanted = false;
    if (tap) D.wf.taps.delete(tap);
    tap = null;
    if (dec?.mode) dec.stop();
    dec = null;
    if (tick) { clearInterval(tick); tick = null; }
  }

  async function savePicture() {
    if (!shown) return;
    const name = pictureName(shown.mode, shown.t);
    const url = cv.toDataURL('image/png');
    if (isAndroid()) { try { await shareImage(name, url.split(',')[1]); } catch (e) { D.flash((e as Error).message, true); } return; }
    const blob = await (await fetch(url)).blob();
    const file = new File([blob], name, { type: 'image/png' });
    try { if (navigator.canShare?.({ files: [file] }) && !window.ditdahdeckNative) { await navigator.share({ files: [file], title: name }); return; } } catch { /* fall back to a download */ }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(file); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }

  $('#sstvStop').addEventListener('click', () => { dec?.stop(); });
  $('#sstvSave').addEventListener('click', () => void savePicture());
  $('#sstvGal').addEventListener('click', (e) => {
    const del = (e.target as HTMLElement).closest<HTMLElement>('[data-del]');
    if (del) {
      const i = Number(del.dataset.del);
      if (!confirm('Delete this picture?')) return;
      gallery.splice(i, 1); gallery = storeGallery(gallery); renderGallery();
      return;
    }
    const f = (e.target as HTMLElement).closest<HTMLElement>('.sstvthumb');
    if (!f || dec?.mode) return; // while a picture is coming in, the canvas is busy
    const g = gallery[Number(f.dataset.i)];
    const img = new Image();
    img.onload = () => { cv.width = img.width; cv.height = img.height; ctx.drawImage(img, 0, 0); };
    img.src = g.url;
    shown = { mode: g.mode, t: g.t };
    ($('#sstvSave') as HTMLButtonElement).disabled = false;
    $('#sstvInfo').textContent = `${g.mode}, ${day(g.t)} ${utc(g.t)}${g.dial ? `, ${mhz(g.dial)}` : ''}`;
  });
  blank(); renderGallery();
  // Development (?demo): send colour bars in a mode through the receiver, as fast as it will go.
  if (new URLSearchParams(location.search).has('demo')) {
    (window as unknown as { __sstvDemo?: unknown }).__sstvDemo = async (mode: string) => {
      const { encodeSstv, sstvMode, SstvDecoder } = await loadSstv();
      const m = sstvMode(mode)!, w = 320, h = 256, img = new Uint8ClampedArray(w * h * 4);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const b = Math.floor((x * 8) / w); img.set([b & 1 ? 230 : 20, b & 2 ? 220 : 30, b & 4 ? 210 : 40, 255], (y * w + x) * 4); }
      const rate = 12000, a = encodeSstv(m, img, w, h, rate), x = new Float32Array(a.length + rate);
      x.set(a, rate / 2);
      const feed = tap ?? ((d: Float32Array, r: number) => { if (!dec) { dec = new SstvDecoder(r); dec.onStart = onStart; dec.onRows = onRows; dec.onDone = onDone; } dec.process(d); });
      for (let i = 0; i < x.length; i += 2400) feed(x.subarray(i, i + 2400), rate);
    };
  }
  return { start, stop, receiving: () => !!dec?.mode };
}
