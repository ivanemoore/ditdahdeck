// Thunderstorm warning while activating (thunder.ts has the sources and wording). Checks every 10 minutes while a
// reference is set in "What I'm activating" on the Activate page (or always, if chosen), online, with a grid. A bar shows the warning;
// the same warning isn't shown again once dismissed.
import { activeRefs, save, type Settings } from '../settings';
import { gridToLatLon } from '../geo';
import { inNwsArea, nowcastUrl, nwsAlertsUrl, parseNowcast, parseNwsAlerts, thunderMessage, type StormAlert, type ThunderForecast } from '../thunder';

export interface ThunderSettings { on: boolean; always: boolean }
export const defaultThunder = (): ThunderSettings => ({ on: true, always: false });
const EVERY = 10 * 60_000;

/** `live`: false in the demo (the settings work, nothing is fetched). */
export function initThunder(D: { settings: Settings; log: (dir: 'err' | 'info', t: string) => void; fetchJson?: (url: string) => Promise<unknown>; live?: boolean }) {
  const get = D.fetchJson ?? (async (url: string) => {
    const r = await fetch(url, { headers: { Accept: 'application/geo+json, application/json' } });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.json();
  });
  const dismissed = new Set<string>();
  let shownKey = '';
  let last = 0;
  const cfg = () => D.settings.thunder ?? defaultThunder();

  function show(m: { text: string; key: string } | null) {
    const old = document.querySelector<HTMLElement>('.thunderbar');
    if (!m || dismissed.has(m.key)) { old?.remove(); shownKey = ''; return; }
    if (old && shownKey === m.key) return;
    old?.remove();
    shownKey = m.key;
    const bar = document.createElement('div');
    bar.className = 'updbar thunderbar';
    bar.setAttribute('role', 'alert');
    const span = document.createElement('span');
    span.textContent = m.text;
    const x = document.createElement('button');
    x.type = 'button'; x.className = 'sm'; x.textContent = 'OK'; x.title = "Hide this warning (it shows again if a new one comes)";
    x.addEventListener('click', () => { dismissed.add(m.key); bar.remove(); shownKey = ''; });
    bar.append(span, x);
    document.body.append(bar);
    D.log('err', m.text);
  }

  async function check(force = false) {
    if (D.live === false) return;
    const c = cfg();
    const ll = gridToLatLon(D.settings.myGrid);
    // Not checking (off, no grid, not activating): no old warning either. Offline: the last one stays.
    if (!c.on || !ll || (!c.always && !activeRefs(D.settings).length)) { show(null); last = 0; return; }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    if (!force && Date.now() - last < EVERY - 5000) return;
    last = Date.now();
    const [lat, lon] = ll;
    let f: ThunderForecast | null = null, alerts: StormAlert[] = [];
    await Promise.all([
      get(nowcastUrl(lat, lon)).then((j) => { f = parseNowcast(j); }).catch(() => undefined),
      inNwsArea(lat, lon) ? get(nwsAlertsUrl(lat, lon)).then((j) => { alerts = parseNwsAlerts(j); }).catch(() => undefined) : Promise.resolve(),
    ]);
    show(thunderMessage(f, alerts));
  }

  // Settings → Station → Thunderstorm warning.
  const on = document.getElementById('thOn') as HTMLInputElement | null;
  const always = document.getElementById('thAlways') as HTMLInputElement | null;
  const fill = () => { const c = cfg(); if (on) on.checked = c.on; if (always) { always.checked = c.always; always.disabled = !c.on; } };
  const read = () => { D.settings.thunder = { on: !!on?.checked, always: !!always?.checked }; save(D.settings); fill(); void check(true); };
  fill();
  on?.addEventListener('change', read); always?.addEventListener('change', read);
  document.getElementById('btnSettings')?.addEventListener('click', () => setTimeout(fill, 0));

  setTimeout(() => void check(), 15_000);
  setInterval(() => void check(), 60_000);
  addEventListener('online', () => void check(true));
  return { check };
}
