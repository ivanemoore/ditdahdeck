// Satellites window: FM satellite passes over your grid in the next day, and during a pass the frequencies to
// dial on a handheld (UV-K5 and the like) with Doppler worked out, plus where to point the antenna.
import { gridToLatLon } from '../geo';
import { doppler, findPasses, FM_SATS, lookAt, parseTles, rangeRate, satrecOf, type Pass, type Tle } from '../sats';
import { icon } from './icons';

const TLE_URL = 'https://celestrak.org/NORAD/elements/gp.php?GROUP=amateur&FORMAT=tle';
const KEY = 'ditdahdeck.tles.v1';
const DAY = 86_400_000;

export interface SatDeps {
  myGrid: () => string;
  getText: (url: string) => Promise<string>;
  flash: (msg: string, warn?: boolean) => void;
}

const pad = (n: number) => String(n).padStart(2, '0');
const hm = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const mhz = (hz: number) => (hz / 1e6).toFixed(3);
/** A handheld tunes in 5 kHz steps (2.5 on some): dial the nearest step. */
const step5 = (hz: number) => Math.round(hz / 5000) * 5000;
const compass = (az: number) => ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(az / 45) % 8];

function loadCache(): { at: number; text: string } | null {
  try { return JSON.parse(localStorage.getItem(KEY) ?? 'null'); } catch { return null; }
}

export function initSatWin(d: SatDeps) {
  const dlg = document.createElement('dialog');
  dlg.id = 'dlgSats';
  dlg.innerHTML = `<form method="dialog">
    <div class="sumhead"><h2>${icon('sat')} FM satellites</h2><span class="spacer"></span>
      <button type="button" class="sm" id="satRefresh" title="Get new orbits from CelesTrak">${icon('refresh')} Orbits</button><button value="close" class="sm">Close</button></div>
    <div class="satbody">
      <div class="satleft">
        <table class="sattab"><thead><tr><th>Satellite</th><th>Starts</th><th>Max</th><th>Rise → set</th></tr></thead><tbody id="satPasses"></tbody></table>
        <p class="hint" id="satNote"></p>
      </div>
      <div class="satright" id="satDetail"></div>
    </div>
  </form>`;
  document.body.append(dlg);
  const tbody = dlg.querySelector<HTMLElement>('#satPasses')!;
  const detail = dlg.querySelector<HTMLElement>('#satDetail')!;
  const note = dlg.querySelector<HTMLElement>('#satNote')!;
  let tles: Tle[] = [];
  let passes: Pass[] = [];
  let sel: Pass | null = null;
  let timer = 0;

  const here = () => gridToLatLon(d.myGrid());
  const satFor = (name: string) => {
    const f = FM_SATS.find((s) => s.name === name)!;
    const t = tles.find((x) => f.match.test(x.name));
    return t ? { f, rec: satrecOf(t) } : null;
  };

  async function getTles(force = false) {
    const c = loadCache();
    if (c && !force && Date.now() - c.at < DAY) { tles = parseTles(c.text); return; }
    try {
      const text = await d.getText(TLE_URL);
      const t = parseTles(text);
      if (t.length < 5) throw new Error('no orbits in the reply');
      localStorage.setItem(KEY, JSON.stringify({ at: Date.now(), text }));
      tles = t;
    } catch (e) {
      if (c) { tles = parseTles(c.text); d.flash(`Couldn't get new orbits (${(e as Error).message}); using ones from ${new Date(c.at).toLocaleDateString()}`, true); }
      else throw e;
    }
  }

  function listPasses() {
    const ll = here();
    if (!ll) { tbody.innerHTML = ''; note.textContent = 'Set your grid square in Settings → Station to see passes.'; return; }
    const now = new Date(Date.now() - 15 * 60_000); // include a pass that's under way
    passes = FM_SATS.flatMap((s) => { const x = satFor(s.name); return x ? findPasses(x.rec, s.name, ll[0], ll[1], now, 24, 10) : []; })
      .filter((p) => p.los.getTime() > Date.now()).sort((a, b) => a.aos.getTime() - b.aos.getTime());
    tbody.innerHTML = passes.map((p, i) => {
      const live = p.aos.getTime() <= Date.now();
      return `<tr data-i="${i}" class="${p === sel ? 'sel' : ''}${live ? ' live' : ''}"><td>${p.sat}</td><td>${live ? 'now' : hm(p.aos)}</td><td>${p.maxEl}°</td><td>${compass(p.aosAz)} → ${compass(p.losAz)}</td></tr>`;
    }).join('') || '<tr><td colspan="4" class="emptystate">No passes above 10° in the next day.</td></tr>';
    note.textContent = `Passes over ${d.myGrid().toUpperCase()} above 10° in the next 24 hours, local time. Frequencies change: check AMSAT's status page before a pass.`;
    if (!sel || !passes.includes(sel)) sel = passes.find((p) => p.sat === sel?.sat && p.aos.getTime() === sel?.aos.getTime()) ?? passes[0] ?? null;
  }

  function polar(p: Pass, nowLook: { az: number; el: number } | null): string {
    const x = satFor(p.sat), ll = here();
    if (!x || !ll) return '';
    const R = 90, cx = 100, cy = 100;
    const xy = (az: number, el: number) => { const r = R * (1 - el / 90), a = (az * Math.PI) / 180; return [cx + r * Math.sin(a), cy - r * Math.cos(a)]; };
    const pts: string[] = [];
    for (let t = p.aos.getTime(); t <= p.los.getTime(); t += 20_000) {
      const l = lookAt(x.rec, ll[0], ll[1], new Date(t));
      if (l && l.el >= 0) pts.push(xy(l.az, l.el).map((v) => v.toFixed(1)).join(','));
    }
    const dot = nowLook && nowLook.el >= 0 ? (() => { const [a, b] = xy(nowLook.az, nowLook.el); return `<circle cx="${a}" cy="${b}" r="5" class="satnow"/>`; })() : '';
    const [sx, sy] = xy(p.aosAz, 0);
    return `<svg viewBox="0 0 200 200" class="satpolar" aria-label="Sky track">
      <circle cx="100" cy="100" r="90"/><circle cx="100" cy="100" r="60"/><circle cx="100" cy="100" r="30"/>
      <line x1="100" y1="10" x2="100" y2="190"/><line x1="10" y1="100" x2="190" y2="100"/>
      <text x="100" y="8">N</text><text x="196" y="103">E</text><text x="100" y="199">S</text><text x="4" y="103">W</text>
      <polyline points="${pts.join(' ')}" class="sattrack"/><circle cx="${sx}" cy="${sy}" r="3" class="satstart"/>${dot}</svg>`;
  }

  function showDetail() {
    if (!sel) { detail.innerHTML = ''; return; }
    const x = satFor(sel.sat), ll = here();
    if (!x || !ll) return;
    const now = new Date();
    const live = now >= sel.aos && now <= sel.los;
    const look = live ? lookAt(x.rec, ll[0], ll[1], now) : null;
    const at = (t: Date) => { const rr = rangeRate(x.rec, ll[0], ll[1], t) ?? 0; return doppler(x.f.upHz, x.f.downHz, rr); };
    const span = sel.los.getTime() - sel.aos.getTime();
    // The usual handheld method: five memories through the pass, switched as it goes.
    const steps = [0.04, 0.25, 0.5, 0.75, 0.96].map((f) => new Date(sel!.aos.getTime() + f * span));
    const rows = steps.map((t, i) => { const dd = at(t); return `<tr><td>${['Start', 'Early', 'Middle', 'Late', 'End'][i]}</td><td>${hm(t)}</td><td>${mhz(step5(dd.down))}</td><td>${mhz(step5(dd.up))}</td></tr>`; }).join('');
    const nowF = live ? at(now) : null;
    const wait = sel.aos.getTime() - now.getTime();
    detail.innerHTML = `
      <div class="satinfo"><b>${sel.sat}</b>
        <span>Listen ${mhz(x.f.downHz)} · Send ${mhz(x.f.upHz)}${x.f.tone ? ` · tone ${x.f.tone} Hz` : ''}</span>
        <span>${live ? `<b class="good">Up now</b> · ${Math.max(0, Math.round((sel.los.getTime() - now.getTime()) / 60_000))} min left` : `Starts in ${wait > 3600_000 ? `${Math.floor(wait / 3600_000)} h ` : ''}${Math.ceil((wait % 3600_000) / 60_000)} min (${hm(sel.aos)})`} · max ${sel.maxEl}° at ${hm(sel.tca)}</span>
      </div>
      ${nowF && look ? `<div class="satlive"><div><small>Listen on</small><b>${mhz(step5(nowF.down))}</b><small>${mhz(nowF.down)}</small></div>
        <div><small>Send on</small><b>${mhz(step5(nowF.up))}</b><small>${mhz(nowF.up)}</small></div>
        <div><small>Point</small><b>${Math.round(look.az)}° ${compass(look.az)}</b><small>up ${Math.round(look.el)}°</small></div></div>` : ''}
      <div class="satplot">${polar(sel, look)}
        <table class="sattab satsteps"><thead><tr><th></th><th>Time</th><th>Listen</th><th>Send</th></tr></thead><tbody>${rows}</tbody></table></div>
      <p class="hint">Rounded to 5 kHz handheld steps. Save the five pairs as memories and step through them as the satellite crosses. The radio never transmits from here: you key it yourself.</p>`;
  }

  tbody.addEventListener('click', (e) => {
    const tr = (e.target as HTMLElement).closest<HTMLElement>('tr[data-i]');
    if (!tr) return;
    sel = passes[Number(tr.dataset.i)] ?? null;
    tbody.querySelectorAll('tr').forEach((r) => r.classList.toggle('sel', r === tr));
    showDetail();
  });
  dlg.querySelector('#satRefresh')!.addEventListener('click', async () => {
    try { await getTles(true); listPasses(); showDetail(); d.flash('Orbits updated'); } catch (e) { d.flash(`Couldn't get orbits: ${(e as Error).message}`, true); }
  });
  dlg.addEventListener('close', () => { clearInterval(timer); timer = 0; });

  return {
    async open() {
      try { await getTles(); } catch (e) { d.flash(`Couldn't get satellite orbits: ${(e as Error).message}`, true); return; }
      listPasses(); showDetail();
      dlg.showModal();
      clearInterval(timer);
      let n = 0;
      timer = window.setInterval(() => { if (++n % 60 === 0) listPasses(); showDetail(); }, 1000);
    },
  };
}
