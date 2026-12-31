// "Heard me": who has reported hearing you lately (PSK Reporter receivers and RBN skimmers), on the map, and for the
// call roster's "Hrd me" column. (Moved out of main.ts.)
import { viewGet, viewSet } from '../viewstate';
import type * as L from 'leaflet';
import { Lf } from '../leafletlazy';
import { baseCall } from '../lookup/callbook';
import { distanceMiles, greatCircle } from '../geo';
import { parsePskReports, parseRbnSpots, type HeardBy } from '../net/pskreporter';
import { fmtDist } from '../units';
import { HEARD_COLORS } from '../settings';

export interface HeardDeps {
  myCall: () => string;
  isWeb: () => boolean;
  units: () => 'mi' | 'km';
  home: () => [number, number] | null;
  map: () => L.Map | null;
  getJson: (url: string) => Promise<unknown>;
  get: (url: string) => Promise<{ status: number; text: string }>;
  /** Colours and line weight chosen in Settings → Display → Map. */
  style?: () => { psk?: string; rbn?: string; lines?: 'thin' | 'bold' | 'off' };
}

const HEARD_TITLE = "Who's hearing you right now? PSK Reporter (digital) and the Reverse Beacon Network (CW)";

export function initHeard(d: HeardDeps) {
  const $ = (sel: string) => document.querySelector<HTMLElement>(sel)!;
  let heardLayer: L.LayerGroup | null = null;
  let heardTimer: ReturnType<typeof setInterval> | null = null;
  /**
   * Who has heard us lately (PSK Reporter receivers, last hour), for the roster's "Hrd me" column. Fetched at most
   * every 5 minutes, PSK Reporter's limit (shared with the map's Heard me), while the roster is showing.
   */
  let rosterHeardSet = new Set<string>();
  function rosterHeard(): Set<string> {
    if (!d.isWeb() && d.myCall() && Date.now() - heardLastPsk >= 5 * 60_000) {
      heardLastPsk = Date.now();
      void d.get(`https://retrieve.pskreporter.info/query?senderCallsign=${encodeURIComponent(d.myCall())}&flowStartSeconds=-3600&rronly=1&appcontact=ditdahdeck`)
        .then((r) => { if (r.status === 200) heardCache = parsePskReports(r.text); })
        .catch(() => undefined);
    }
    if (heardCache !== rosterHeardFrom) {
      rosterHeardFrom = heardCache;
      rosterHeardSet = new Set(heardCache.filter((h) => h.source === 'PSK').flatMap((h) => [h.call.toUpperCase(), baseCall(h.call).toUpperCase()]));
    }
    return rosterHeardSet;
  }
  let rosterHeardFrom: HeardBy[] | null = null;
  let heardLastPsk = 0;
  let heardCache: HeardBy[] = [];
  const heardMin = () => Number(($('#heardWin') as HTMLSelectElement).value) || 15;
  async function refreshHeard() {
    const call = d.myCall();
    const win = heardMin();
    if (!call) { $('#heardInfo').textContent = 'Set your callsign first'; return; }
    $('#heardInfo').textContent = 'Checking…';
    const got: HeardBy[] = [];
    const notes: string[] = [];
    try {
      const rbn = await d.getJson(`https://spothole.app/api/v3/spots?dx_call_includes=${encodeURIComponent(call)}&max_age=${win * 60}&limit=500`);
      got.push(...parseRbnSpots(rbn, call));
    } catch { notes.push('RBN unavailable'); }
    // PSK Reporter asks clients not to query more than every 5 minutes, so it's fetched for the last hour at most every
    // 5 minutes and the window is applied here. It also needs the app (no browser access).
    if (d.isWeb()) notes.push('PSK Reporter needs the desktop/Android app');
    else if (Date.now() - heardLastPsk >= 5 * 60_000) {
      heardLastPsk = Date.now();
      try {
        const r = await d.get(`https://retrieve.pskreporter.info/query?senderCallsign=${encodeURIComponent(call)}&flowStartSeconds=-3600&rronly=1&appcontact=ditdahdeck`);
        heardCache = r.status === 200 ? parsePskReports(r.text) : heardCache;
        if (r.status !== 200) notes.push(`PSK Reporter HTTP ${r.status}`);
      } catch { notes.push('PSK Reporter unavailable'); }
    }
    const since = Date.now() - win * 60_000;
    got.push(...heardCache);
    plotHeard(got.filter((h) => !h.time || h.time >= since), notes);
  }
  let lastPlot: { list: HeardBy[]; notes: string[] } | null = null;
  // The map may still be loading when the reports come in (the map library loads when a map is first shown).
  window.addEventListener('ddd-map-ready', () => { if (lastPlot) plotHeard(lastPlot.list, lastPlot.notes); });
  function plotHeard(list: HeardBy[], notes: string[]) {
    lastPlot = { list, notes };
    const map = d.map();
    if (!map) return;
    heardLayer?.remove();
    heardLayer = Lf().layerGroup().addTo(map);
    const home = d.home();
    // One marker per receiver (best SNR).
    const best = new Map<string, HeardBy>();
    for (const h of list) { const o = best.get(h.call); if (!o || (h.snr ?? -99) > (o.snr ?? -99)) best.set(h.call, h); }
    const st = d.style?.() ?? {};
    const bold = st.lines === 'bold';
    for (const h of best.values()) {
      const color = h.source === 'RBN' ? st.rbn || HEARD_COLORS.rbn : st.psk || HEARD_COLORS.psk;
      const path = home ? greatCircle(home, [h.lat, h.lon]) : null;
      if (path && st.lines !== 'off') Lf().polyline(path, { color, weight: bold ? 2.5 : 1, opacity: bold ? 0.8 : 0.45 }).addTo(heardLayer);
      // A dark rim keeps light colours visible on light maps, and a light one dark colours on dark maps.
      Lf().circleMarker(path ? path.at(-1)! : [h.lat, h.lon], { radius: bold ? 6 : 5, color: bold ? '#000' : color, fillColor: color, fillOpacity: 0.9, weight: bold ? 1.5 : 1 })
        .bindTooltip(`${h.call} · ${h.source} · ${h.snr !== null ? `${h.snr} dB` : ''} ${h.mode} ${(h.freqHz / 1000).toFixed(1)} kHz${home ? ` · ${fmtDist(distanceMiles(home, [h.lat, h.lon]), d.units())}` : ''}`).addTo(heardLayer);
    }
    const vals = [...best.values()];
    const far = home ? vals.reduce<HeardBy | null>((m, h) => (!m || distanceMiles(home, [h.lat, h.lon]) > distanceMiles(home, [m.lat, m.lon]) ? h : m), null) : null;
    const n = (s: string) => vals.filter((h) => h.source === s).length;
    // Shown while hovering Heard me (see styles.css), so it can be the whole sentence.
    const farTxt = far && home ? `${far.call} ${fmtDist(distanceMiles(home, [far.lat, far.lon]), d.units())}` : '';
    const srcs = ['RBN', 'PSK'].filter((s) => n(s)).map((s) => `${s} ${n(s)}`).join(', ');
    const info = $('#heardInfo');
    info.textContent = (vals.length
      ? `${vals.length} heard you in the last ${heardMin()} min${srcs ? ` (${srcs})` : ''}${farTxt ? ` · farthest ${farTxt}` : ''}`
      : `Nobody has reported you in the last ${heardMin()} min`) + (notes.length ? ` · ${notes.join(', ')}` : '');
    // Its own tooltip would only cover the summary.
    $('#btnHeard').removeAttribute('title');
  }
  $('#btnHeard').addEventListener('click', () => {
    const on = !$('#btnHeard').classList.contains('on');
    $('#btnHeard').classList.toggle('on', on);
    if (heardTimer) clearInterval(heardTimer);
    heardTimer = null;
    ($('#heardWin') as HTMLElement).hidden = !on;
    ($('#heardRefresh') as HTMLElement).hidden = !on;
    if (on) { void refreshHeard(); heardTimer = setInterval(() => { if (mapShowing()) void refreshHeard(); else heardStale = true; }, 60_000); }
    else { heardLayer?.remove(); heardLayer = null; $('#heardInfo').textContent = ''; $('#btnHeard').title = HEARD_TITLE; }
  });
  $('#heardWin').addEventListener('change', () => { saveHeardView(); void refreshHeard(); });
  // Kept across a restart (on this device, with the layout): whether Heard me is on and how far back it looks.
  const saveHeardView = () => viewSet('heard', { on: $('#btnHeard').classList.contains('on'), min: heardMin() });
  $('#btnHeard').addEventListener('click', saveHeardView);
  {
    const v = viewGet<{ on?: boolean; min?: number }>('heard', {});
    const sel = $('#heardWin') as HTMLSelectElement;
    if (v.min && [...sel.options].some((o) => Number(o.value) === v.min)) sel.value = String(v.min);
    // Wait for the map before drawing on it.
    if (v.on) setTimeout(() => { if (!$('#btnHeard').classList.contains('on')) $('#btnHeard').click(); }, 1500);
  }
  $('#heardRefresh').addEventListener('click', () => void refreshHeard());
  // While the map is hidden (another pane, or a phone on another tab), don't ask PSK Reporter and the RBN every minute;
  // catch up as soon as the map shows again.
  let heardStale = false;
  const mapShowing = () => { const m = document.getElementById('map'); return !!m && m.offsetParent !== null && m.clientWidth > 0 && document.visibilityState !== 'hidden'; };
  const catchUp = () => { if (heardStale && heardTimer && mapShowing()) { heardStale = false; void refreshHeard(); } };
  if (typeof IntersectionObserver !== 'undefined') { const m = document.getElementById('map'); if (m) new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) catchUp(); }).observe(m); }
  document.addEventListener('visibilitychange', catchUp);
  /** Draw again with the current colours (after Settings change them). */
  const restyle = () => { if (heardLayer && lastPlot) plotHeard(lastPlot.list, lastPlot.notes); };
  return { rosterHeard, restyle };
}
