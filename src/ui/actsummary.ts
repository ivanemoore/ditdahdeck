// Activation summary: after QRT (or any time during an activation) a card with the QSO count, where the contacts
// were (on a world map, or as a compass of bearing and distance from you), bands, modes and time on the air. It can be
// saved as a picture to share. The list of activations is worked out from the log, so the counts always match it.
import { bearing, destination, distanceMiles, gridToLatLon } from '../geo';
import { drawWorld, isWorldView, loadWorld, worldLoaded } from './worldmap';
import { bandOf } from '../bands';
import type { Qso } from '../log/qso';
import { icon } from './icons';

const esc = (s: string | undefined | null) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export interface ActSummary {
  id: string;
  date: string;
  call: string;
  refs: { sig: string; ref: string; name?: string }[];
  count: number;
  calls: number;
  p2p: number;
  bands: Record<string, number>;
  modes: Record<string, number>;
  first: string;
  last: string;
  /** Contacts as bearing (°) and distance (mi) from where you were. */
  points: { call: string; brg: number; mi: number; lat?: number; lon?: number }[];
  farthest?: { call: string; mi: number };
  grid: string;
}

export function buildSummary(list: Qso[], refs: ActSummary['refs'], call: string, myGrid: string, latLon: (q: Qso) => [number, number] | null): ActSummary {
  const sorted = [...list].sort((a, b) => a.timeOn.localeCompare(b.timeOn));
  const bands: Record<string, number> = {}, modes: Record<string, number> = {};
  const points: ActSummary['points'] = [];
  const home = gridToLatLon(sorted[0]?.myGrid || myGrid);
  for (const q of sorted) {
    const b = bandOf(q.freqHz);
    const bl = b ? `${b.name}m` : '?';
    bands[bl] = (bands[bl] ?? 0) + 1;
    modes[q.mode] = (modes[q.mode] ?? 0) + 1;
    const to = latLon(q);
    if (home && to) points.push({ call: q.call, brg: bearing(home, to), mi: distanceMiles(home, to), lat: to[0], lon: to[1] });
  }
  const far = points.reduce<ActSummary['points'][number] | null>((m, p) => (!m || p.mi > m.mi ? p : m), null);
  const date = (sorted[0]?.timeOn ?? new Date().toISOString()).slice(0, 10);
  return {
    id: `${date}|${refs.map((r) => r.ref).join(',')}`, date, call, refs,
    count: sorted.length, calls: new Set(sorted.map((q) => q.call)).size, p2p: sorted.filter((q) => q.theirRef).length,
    bands, modes, first: sorted[0]?.timeOn ?? '', last: sorted.at(-1)?.timeOn ?? '', points,
    farthest: far ? { call: far.call, mi: Math.round(far.mi) } : undefined, grid: sorted[0]?.myGrid || myGrid,
  };
}

const minutes = (s: ActSummary) => (s.first && s.last ? Math.max(0, Math.round((Date.parse(s.last) - Date.parse(s.first)) / 60000)) : 0);
const hm = (m: number) => `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min`;

/** Draw the card (1200 × 630, the usual size for a shared picture). `km` switches the distances. */
export type SumView = 'map' | 'compass';
export function drawCard(c: HTMLCanvasElement, s: ActSummary, km: boolean, colors: { accent: string; good: string }, view: SumView = 'map') {
  c.width = 1200; c.height = 630;
  const g = c.getContext('2d')!;
  const bg = g.createLinearGradient(0, 0, 0, 630);
  bg.addColorStop(0, '#17212b'); bg.addColorStop(1, '#0c1217');
  g.fillStyle = bg; g.fillRect(0, 0, 1200, 630);
  const font = (w: number, px: number, mono = false) => `${w} ${px}px ${mono ? 'ui-monospace, "SF Mono", "Cascadia Mono", Consolas, "Roboto Mono", "DejaVu Sans Mono", "Liberation Mono", Menlo, monospace' : 'system-ui, -apple-system, "Segoe UI", sans-serif'}`;
  // Left: who, where, how many.
  g.fillStyle = colors.accent; g.font = font(700, 26); g.fillText('ACTIVATION', 56, 74);
  g.fillStyle = '#e6edf3'; g.font = font(800, 58, true); g.fillText(s.call || '—', 56, 140);
  g.font = font(600, 30);
  let y = 192;
  // Up to four references (a four-fer: POTA + WWFF + LLOTA + Tiles), smaller when there are more than two.
  const many = s.refs.length > 2;
  const refs = s.refs.slice(0, 4);
  g.font = font(600, many ? 26 : 30);
  for (const r of refs) {
    g.fillStyle = '#9fd3ff'; g.fillText(`${r.sig} ${r.ref}${r === refs.at(-1) && s.refs.length > 4 ? ` +${s.refs.length - 4}` : ''}`, 56, y);
    if (r.name && !many) { g.fillStyle = '#8b9bab'; g.font = font(400, 22); g.fillText(r.name.slice(0, 38), 56, y + 28); g.font = font(600, 30); y += 30; }
    y += many ? 36 : 44;
  }
  g.fillStyle = '#8b9bab'; g.font = font(400, 22);
  g.fillText(`${new Date(`${s.date}T00:00:00Z`).toUTCString().slice(0, 16)} · ${s.grid}`, 56, y + 4);
  // The count.
  g.fillStyle = s.count >= 10 ? colors.good : '#e6edf3'; g.font = font(800, 120, true);
  g.fillText(String(s.count), 56, 470);
  g.fillStyle = '#c9d4de'; g.font = font(600, 28); g.fillText(`QSO${s.count === 1 ? '' : 's'}${s.count >= 10 ? ' · valid activation' : ''}`, 56 + g.measureText(String(s.count)).width * 4.3 + 18, 470);
  g.fillStyle = '#c9d4de'; g.font = font(400, 24);
  const dist = (mi: number) => (km ? `${Math.round(mi * 1.609)} km` : `${mi} mi`);
  const lines = [
    `${s.calls} station${s.calls === 1 ? '' : 's'}${s.p2p ? ` · ${s.p2p} park-to-park` : ''} · ${hm(minutes(s))} on the air`,
    `${Object.entries(s.bands).map(([b, n]) => `${b} ${n}`).join('  ')}   ·   ${Object.entries(s.modes).map(([m, n]) => `${m} ${n}`).join('  ')}`,
    s.farthest ? `Farthest: ${s.farthest.call}, ${dist(s.farthest.mi)}` : '',
  ];
  lines.forEach((t, i) => t && g.fillText(t.slice(0, 60), 56, 520 + i * 34));
  if (view === 'map') { drawMap(g, s, colors); g.fillStyle = '#5c6b79'; g.font = font(400, 16); g.fillText('DitDahDeck', 1060, 610); return; }
  // Right: contacts around you (bearing, distance on a square-root scale so near and far both show).
  const cx = 920, cy = 320, R = 250;
  const maxMi = Math.max(500, ...s.points.map((p) => p.mi));
  g.strokeStyle = '#2b3946'; g.lineWidth = 1.5;
  for (const f of [0.25, 0.5, 0.75, 1]) { g.beginPath(); g.arc(cx, cy, R * f, 0, Math.PI * 2); g.stroke(); }
  for (let a = 0; a < 360; a += 45) { const r = (a * Math.PI) / 180; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.sin(r) * R, cy - Math.cos(r) * R); g.stroke(); }
  g.fillStyle = '#5c6b79'; g.font = font(600, 18); g.textAlign = 'center';
  [['N', 0], ['E', 90], ['S', 180], ['W', 270]].forEach(([t, a]) => { const r = ((a as number) * Math.PI) / 180; g.fillText(t as string, cx + Math.sin(r) * (R + 20), cy - Math.cos(r) * (R + 20) + 6); });
  g.font = font(400, 14);
  for (const f of [0.5, 1]) g.fillText(dist(Math.round(maxMi * f * f)), cx + 4, cy - R * f + 16);
  g.textAlign = 'start';
  for (const p of s.points) {
    const r = R * Math.sqrt(Math.min(1, p.mi / maxMi)), a = (p.brg * Math.PI) / 180;
    const x = cx + Math.sin(a) * r, yy = cy - Math.cos(a) * r;
    g.strokeStyle = 'rgba(255,209,102,.35)'; g.beginPath(); g.moveTo(cx, cy); g.lineTo(x, yy); g.stroke();
    g.fillStyle = '#ffd166'; g.beginPath(); g.arc(x, yy, 6, 0, Math.PI * 2); g.fill();
  }
  g.fillStyle = colors.accent; g.beginPath(); g.arc(cx, cy, 8, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#5c6b79'; g.font = font(400, 16); g.fillText('DitDahDeck', 1060, 610);
}

/** Right half: the contacts on a world map (zoomed to fit them), great-circle lines from where you were. */
function drawMap(g: CanvasRenderingContext2D, s: ActSummary, colors: { accent: string }) {
  const home = gridToLatLon(s.grid);
  if (!home) return;
  // Older summaries kept only bearing and distance: work the place out from those.
  const pts = s.points.map((p) => ({ call: p.call, mi: p.mi, ll: (p.lat != null && p.lon != null ? [p.lat, p.lon] : destination(home, p.brg, p.mi)) as [number, number] }));
  const far = s.farthest?.call;
  // The whole world is wide: give it more of the card (the text on the left stops short of x 530).
  const world = isWorldView(home, pts.map((p) => p.ll));
  drawWorld(g, world ? { x: 535, y: 60, w: 640, h: 510 } : { x: 640, y: 44, w: 520, h: 530 }, home, pts.map((p) => ({ ll: p.ll, label: p.call === far ? p.call : undefined })), {
    sea: '#0d161e', land: '#2b3c4a', coast: '#4a5f70', border: 'rgba(140,160,178,.38)', grid: 'rgba(120,140,158,.10)',
    line: 'rgba(255,209,102,.45)', dot: '#ffd166', home: colors.accent,
  }, worldLoaded());
}

export interface SummaryDeps {
  /** Every activation in the log, newest first (worked out from the log each time, so the counts always match it). */
  list(): ActSummary[];
  km(): boolean;
  flash(m: string, bad?: boolean): void;
  savePng(name: string, blob: Blob): Promise<void>;
  /** Group the log's activations by outing (QSOs with no long gap, across midnight UTC) or by UTC day. */
  groupBy(): 'outing' | 'day';
  setGroupBy(g: 'outing' | 'day'): void;
}
/** The same activation (the log's and the one just shown can list their references in another order). */
const same = (a: ActSummary, b: ActSummary) => a.date === b.date && a.first === b.first && a.count === b.count;

export function initSummary(d: SummaryDeps) {
  const dlg = document.createElement('dialog');
  dlg.id = 'dlgActSum';
  dlg.innerHTML = `<form method="dialog">
    <div class="sumhead sumtop"><h2>Activation summary</h2><select id="sumPick" class="sm" aria-label="Activations in your log"></select>
      <select id="sumBy" class="sm" aria-label="Group activations" title="By outing: QSOs without a gap of more than 3 hours, even across midnight UTC. By UTC day: one per reference per UTC date (how POTA counts)."><option value="outing">By outing</option><option value="day">By UTC day</option></select></div>
    <div class="sumhead sumtools"><span class="segbtns" role="group" aria-label="Show contacts as"><button type="button" class="sm" data-sumview="map">Map</button><button type="button" class="sm" data-sumview="compass">Compass</button></span><span class="spacer"></span>
      <button type="button" class="sm" id="sumSave">${icon('share')} Save picture</button><button value="close" class="sm">Close</button></div>
    <canvas id="sumCanvas" class="sumcanvas"></canvas>
    <p class="hint" id="sumNote"></p>
  </form>`;
  document.body.append(dlg);
  const canvas = dlg.querySelector<HTMLCanvasElement>('#sumCanvas')!;
  const pick = dlg.querySelector<HTMLSelectElement>('#sumPick')!;
  let cur: ActSummary | null = null;
  const css = (v: string, f: string) => getComputedStyle(document.documentElement).getPropertyValue(v).trim() || f;
  const VKEY = 'ditdahdeck.sumview.v1';
  let view: SumView = (() => { try { return localStorage.getItem(VKEY) === 'compass' ? 'compass' : 'map'; } catch { return 'map'; } })();
  const draw = () => {
    dlg.querySelectorAll<HTMLElement>('[data-sumview]').forEach((b) => b.classList.toggle('on', b.dataset.sumview === view));
    if (!cur) return;
    drawCard(canvas, cur, d.km(), { accent: css('--accent', '#f5a524'), good: css('--good', '#3ddc97') }, view);
    // The map outlines load on first use: draw again once they're here.
    if (view === 'map' && !worldLoaded()) void loadWorld().then(draw).catch(() => { /* drawn without land */ });
  };
  dlg.querySelectorAll<HTMLElement>('[data-sumview]').forEach((b) => b.addEventListener('click', () => {
    view = b.dataset.sumview === 'compass' ? 'compass' : 'map';
    try { localStorage.setItem(VKEY, view); } catch { /* private mode */ }
    draw();
  }));
  let shown: ActSummary[] = [];
  const fillPick = () => {
    shown = d.list();
    if (cur && !shown.some((s) => same(s, cur!))) shown.unshift(cur);
    pick.innerHTML = shown.map((s, i) => `<option value="${i}">${esc(s.date)} · ${esc(s.refs.map((r) => `${r.sig} ${r.ref}`).join(', '))} · ${s.count} QSO${s.count === 1 ? '' : 's'}</option>`).join('');
    pick.hidden = shown.length < 2;
    if (cur) pick.value = String(Math.max(0, shown.findIndex((s) => same(s, cur!))));
  };
  pick.addEventListener('change', () => { cur = shown[Number(pick.value)] ?? cur; draw(); note(); });
  const by = dlg.querySelector<HTMLSelectElement>('#sumBy')!;
  by.addEventListener('change', () => {
    d.setGroupBy(by.value === 'day' ? 'day' : 'outing');
    // Show the regrouped activation that holds the first QSO of the one on screen.
    const first = cur?.first;
    cur = null;
    const list = d.list();
    cur = (first ? list.find((s) => s.first <= first && first <= s.last) : undefined) ?? list[0] ?? null;
    fillPick(); draw(); note();
  });
  const note = () => { dlg.querySelector('#sumNote')!.textContent = cur && cur.points.length < cur.count ? `${cur.count - cur.points.length} contact${cur.count - cur.points.length === 1 ? '' : 's'} without a grid or location aren't on the map.` : ''; };
  dlg.querySelector('#sumSave')!.addEventListener('click', () => {
    if (!cur) return;
    canvas.toBlob((b) => { if (b) void d.savePng(`activation-${cur!.date}-${cur!.refs.map((r) => r.ref).join('_') || 'log'}.png`, b); }, 'image/png');
  });
  return {
    /** Show this activation's summary, or the most recent activation in the log. */
    open(s?: ActSummary) {
      cur = s && s.count ? s : d.list()[0] ?? null;
      if (s && !s.count && cur) d.flash('No QSOs logged for this activation yet: showing your last one');
      if (!cur) { d.flash('No activations in your log yet: QSOs logged with a reference (on the Activate page) make one', true); return; }
      by.value = d.groupBy();
      fillPick(); draw(); note();
      dlg.showModal();
    },
  };
}
