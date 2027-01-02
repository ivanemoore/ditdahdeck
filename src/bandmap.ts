// Band map: a vertical frequency scale for one band with spots placed at their frequency and the VFO marked.
import type { Spot } from './spots/spots';

export interface BandMapOpts {
  band: { name: string; lo: number; hi: number };
  vfoHz: number | null;
  spots: Spot[];
  pxPerKhz: number;
  colors: Record<string, string>;
  tags: (sp: Spot) => string;           // extra HTML (e.g. NEW PARK, ★ alert)
  worked: (sp: Spot) => boolean;
  /** Extra classes (a contest's dupes and new multipliers). */
  cls?: (sp: Spot) => string;
  onTune: (hz: number) => void;
  onSpot: (sp: Spot) => void;
  /** Where you may transmit now (your privileges for the current mode), and the band's edges in your region. */
  priv?: { ok: [number, number][]; edges: [number, number] | null; label: string };
}

const esc = (s: string | undefined | null) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const LABEL_H = 18;

// Simplified US band plan: [startKhz, endKhz, kind]. Everything else on the band counts as phone.
const PLAN: Record<string, [number, number, 'cw' | 'data'][]> = {
  '160': [[1800, 1840, 'cw'], [1840, 1850, 'data']],
  '80': [[3500, 3570, 'cw'], [3570, 3600, 'data']],
  '40': [[7000, 7070, 'cw'], [7070, 7125, 'data']],
  '30': [[10100, 10130, 'cw'], [10130, 10150, 'data']],
  '20': [[14000, 14070, 'cw'], [14070, 14150, 'data']],
  '17': [[18068, 18095, 'cw'], [18095, 18110, 'data']],
  '15': [[21000, 21070, 'cw'], [21070, 21200, 'data']],
  '12': [[24890, 24915, 'cw'], [24915, 24930, 'data']],
  '10': [[28000, 28070, 'cw'], [28070, 28300, 'data']],
  '6': [[50000, 50100, 'cw'], [50100, 50400, 'data']],
};

let userScrolledAt = 0;
let lastAutoVfo = 0;

export function renderBandMap(el: HTMLElement, o: BandMapOpts) {
  const { lo, hi } = o.band;
  const kHz = (hi - lo) / 1000;
  const height = Math.max(400, Math.round(kHz * o.pxPerKhz));
  const y = (hz: number) => ((hz - lo) / 1000) * o.pxPerKhz;
  // Tick spacing that keeps labels ~40 px apart.
  const step = [1, 2, 5, 10, 25, 50, 100, 250, 500].find((s) => s * o.pxPerKhz >= 40) ?? 1000;
  const ticks: string[] = [];
  for (let f = Math.ceil(lo / 1000 / step) * step; f <= hi / 1000; f += step) {
    ticks.push(`<div class="bm-tick" style="top:${y(f * 1000)}px"><span>${f % 1000 === 0 ? (f / 1000).toFixed(0) + ' MHz' : f.toLocaleString()}</span></div>`);
  }
  const segs = (PLAN[o.band.name] ?? []).map(([a, b, k]) => `<div class="bm-seg ${k}" style="top:${y(a * 1000)}px;height:${(b - a) * o.pxPerKhz}px" title="${k === 'cw' ? 'CW' : 'Digital'}"></div>`).join('');
  // Your privileges for the mode you're in: a green bar where you may transmit, the rest of the band shaded; band edges marked.
  let privHtml = '';
  if (o.priv) {
    const p = o.priv;
    privHtml = p.ok.map(([a, b]) => `<div class="bm-priv" style="top:${y(Math.max(a, lo))}px;height:${(Math.min(b, hi) - Math.max(a, lo)) / 1000 * o.pxPerKhz}px" title="${esc(`You may transmit ${p.label} here: ${(a / 1e6).toFixed(3)}–${(b / 1e6).toFixed(3)} MHz`)}"></div>`).join('');
    let at = lo;
    for (const [a, b] of [...p.ok, [hi, hi] as [number, number]]) {
      if (a > at) privHtml += `<div class="bm-nopriv" style="top:${y(at)}px;height:${(Math.min(a, hi) - at) / 1000 * o.pxPerKhz}px" title="${esc(`Outside your ${p.label} privileges`)}"></div>`;
      at = Math.max(at, b);
    }
    if (p.edges) for (const e of p.edges) if (e >= lo && e <= hi) privHtml += `<div class="bm-edge" style="top:${y(e)}px" title="Band edge in your region: ${(e / 1e6).toFixed(3)} MHz"></div>`;
  }
  // Labels: sorted by frequency, pushed down to avoid overlaps, with a leader line to the true frequency.
  const inBand = o.spots.filter((s) => s.freqHz >= lo && s.freqHz <= hi).sort((a, b) => a.freqHz - b.freqHz);
  let nextFree = -Infinity;
  const labels = inBand.map((sp) => {
    const ty = y(sp.freqHz);
    const ly = Math.max(ty - LABEL_H / 2, nextFree);
    nextFree = ly + LABEL_H;
    const c = o.colors[sp.sig] ?? '#8b9bab';
    const ref = sp.refs[0]?.id ?? '';
    const lead = Math.abs(ly + LABEL_H / 2 - ty) > 2 ? `<i class="bm-lead" style="top:${Math.min(ty, ly + LABEL_H / 2)}px;height:${Math.abs(ly + LABEL_H / 2 - ty)}px"></i>` : '';
    return `${lead}<div class="bm-spot ${o.worked(sp) ? 'wkd' : ''} ${o.cls?.(sp) ?? ''}" data-id="${esc(sp.id)}" style="top:${ly}px;--c:${c}" title="${esc(`${sp.call} ${(sp.freqHz / 1000).toFixed(1)} ${sp.mode} ${ref} ${sp.refs[0]?.name ?? ''} ${sp.comment}`)}">
      <i class="bm-dot" style="top:${ty - ly - 3}px"></i><b>${esc(sp.call)}</b> <span class="mono">${(sp.freqHz / 1000).toFixed(1)}</span> <span class="bm-mode">${esc(sp.mode)}</span>${sp.sig !== 'DX' ? ` <span class="bm-sig">${esc(sp.sig)}${ref ? ` ${esc(ref)}` : ''}</span>` : ''}${o.tags(sp)}</div>`;
  }).join('');
  const vfo = o.vfoHz && o.vfoHz >= lo && o.vfoHz <= hi
    ? `<div class="bm-vfo" style="top:${y(o.vfoHz)}px"><span>${(o.vfoHz / 1000).toFixed(1)}</span></div>` : '';
  const prevScroll = el.scrollTop;
  el.innerHTML = `<div class="bm-inner" style="height:${Math.max(height, nextFree + 10)}px">${privHtml}${segs}${ticks.join('')}${labels}${vfo}<div class="bm-hit"></div></div>`;
  el.scrollTop = prevScroll;
  // Keep the VFO in view unless the operator scrolled in the last 20 s.
  if (o.vfoHz && vfo && Date.now() - userScrolledAt > 20_000 && Math.abs(o.vfoHz - lastAutoVfo) > 200) {
    lastAutoVfo = o.vfoHz;
    el.scrollTop = y(o.vfoHz) - el.clientHeight / 2;
  }
  if (!el.dataset.wired) {
    el.dataset.wired = '1';
    el.addEventListener('wheel', () => { userScrolledAt = Date.now(); }, { passive: true });
    el.addEventListener('touchmove', () => { userScrolledAt = Date.now(); }, { passive: true });
  }
  el.querySelector('.bm-inner')!.addEventListener('click', (e) => {
    const t = (e.target as HTMLElement).closest<HTMLElement>('.bm-spot');
    if (t) { const sp = inBand.find((s) => s.id === t.dataset.id); if (sp) o.onSpot(sp); return; }
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const hz = lo + (((e as MouseEvent).clientY - r.top) / o.pxPerKhz) * 1000;
    o.onTune(Math.round(hz / 100) * 100);
  });
}
