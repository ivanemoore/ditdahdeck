// Propagation at a glance: a small pill with the solar flux and K-index (and how the radio's band is doing right
// now, day or night where you are), opening a panel with the band conditions. Refreshed every 30 minutes.
import { icon } from './icons';
import { estimateBands, groupOf, parseHamqsl, sunElevation, type Cond, type Propagation } from '../solar';

const KEY = 'ditdahdeck.prop.v1';
const FRESH = 30 * 60_000;

export interface PropDeps {
  getText: (url: string) => Promise<string>;
  getJson: (url: string) => Promise<unknown>;
  latLon: () => [number, number] | null;
  rigBand: () => string | null;
  greyline: () => boolean;
  setGreyline: (on: boolean) => void;
}

const condClass = (c: Cond | undefined) => (c === 'Good' ? 'pgood' : c === 'Fair' ? 'pfair' : c === 'Poor' ? 'ppoor' : '');
const kClass = (k: number | null) => (k == null ? '' : k >= 5 ? 'ppoor' : k >= 4 ? 'pfair' : 'pgood');

async function fetchProp(d: PropDeps): Promise<Propagation> {
  try {
    const p = parseHamqsl(await d.getText('https://www.hamqsl.com/solarxml.php'));
    if (p) return p;
  } catch { /* the browser can't reach HamQSL: use NOAA and estimate */ }
  const flux = (await d.getJson('https://services.swpc.noaa.gov/products/summary/10cm-flux.json')) as { flux: number | string }[] | { Flux: string };
  const sfi = Number(Array.isArray(flux) ? flux[0]?.flux : flux.Flux);
  const kp = (await d.getJson('https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json')) as ({ Kp: number } | string[])[];
  const last = kp[kp.length - 1];
  const k = Math.round(Array.isArray(last) ? Number(last[1]) : last.Kp);
  if (!Number.isFinite(sfi)) throw new Error('no solar flux');
  return { sfi, k, bands: estimateBands(sfi, k), source: 'NOAA SWPC (bands estimated)', at: Date.now(), estimated: true };
}

export function initProp(pill: HTMLElement, d: PropDeps) {
  let prop: Propagation | null = null;
  try { prop = JSON.parse(localStorage.getItem(KEY) ?? 'null'); } catch { /* none */ }
  const pop = document.createElement('div');
  pop.className = 'proppop';
  pop.hidden = true;
  document.body.append(pop);

  const isDay = () => { const ll = d.latLon(); return ll ? sunElevation(ll[0], ll[1], new Date()) > -6 : new Date().getHours() >= 7 && new Date().getHours() < 19; };
  function render() {
    if (!prop) { pill.innerHTML = icon('prop'); pill.title = 'Band conditions: solar flux and K-index (not loaded yet)'; return; }
    const g = groupOf(d.rigBand() ?? '');
    const day = isDay();
    const bc = g ? prop.bands.find((b) => b.band === g) : undefined;
    const now = bc ? (day ? bc.day : bc.night) : undefined;
    // An icon with a dot for how the radio's band is doing; the numbers are in the tooltip and the popup.
    pill.innerHTML = `${icon('prop')}${now ? `<i class="pdot ${condClass(now)}" aria-hidden="true"></i>` : ''}`;
    pill.title = `Band conditions · solar flux ${prop.sfi}, K-index ${prop.k}${now ? ` · ${d.rigBand()} m looks ${now.toLowerCase()} (${day ? 'day' : 'night'} here)` : ''}. Click for band conditions.`;
  }
  function renderPop() {
    if (!prop) return;
    const day = isDay();
    const age = Math.round((Date.now() - prop.at) / 60_000);
    pop.innerHTML = `<div class="pophead"><b>Band conditions</b><span class="muted">${day ? 'Daytime' : 'Night-time'} here</span></div>
      <table><thead><tr><th></th><th>Day</th><th>Night</th></tr></thead><tbody>
      ${prop.bands.map((b) => `<tr class="${groupOf(d.rigBand() ?? '') === b.band ? 'cur' : ''}"><td>${b.band}</td><td class="${condClass(b.day)}${day ? ' now' : ''}">${b.day}</td><td class="${condClass(b.night)}${day ? '' : ' now'}">${b.night}</td></tr>`).join('')}
      </tbody></table>
      <div class="propnums">Solar flux <b>${prop.sfi ?? '—'}</b> · K <b class="${kClass(prop.k)}">${prop.k ?? '—'}</b>${prop.a != null ? ` · A <b>${prop.a}</b>` : ''}${prop.geomag ? ` · ${prop.geomag.toLowerCase()}` : ''}</div>
      <label class="propgl"><input type="checkbox" id="propGrey" ${d.greyline() ? 'checked' : ''}/> Show day and night (greyline) on the map</label>
      <p class="hint">${prop.source}, ${age < 1 ? 'just now' : `${age} min ago`}. Higher flux opens the high bands; a K-index of 4 or more means a disturbed, noisy ionosphere.</p>`;
    pop.querySelector<HTMLInputElement>('#propGrey')!.addEventListener('change', (e) => d.setGreyline((e.target as HTMLInputElement).checked));
  }
  async function refresh(force = false) {
    if (!force && prop && Date.now() - prop.at < FRESH) { render(); return; }
    try { prop = await fetchProp(d); localStorage.setItem(KEY, JSON.stringify(prop)); } catch { /* keep the last figures */ }
    render();
    if (!pop.hidden) renderPop();
  }
  pill.addEventListener('click', (e) => {
    e.stopPropagation();
    if (!pop.hidden) { pop.hidden = true; return; }
    renderPop();
    const r = pill.getBoundingClientRect();
    pop.style.top = `${r.bottom + 6}px`;
    pop.style.left = `${Math.max(8, Math.min(window.innerWidth - 300, r.left))}px`;
    pop.hidden = false;
  });
  document.addEventListener('click', (e) => { if (!pop.hidden && !pop.contains(e.target as Node)) pop.hidden = true; });
  void refresh();
  setInterval(() => void refresh(), 5 * 60_000);
  return { render, refresh };
}
