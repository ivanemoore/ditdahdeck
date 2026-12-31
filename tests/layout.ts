// Layout checks against the built web app (npm run build first): on desktop, tablet and phone sizes, and with the
// draggable borders at their extremes, nothing covers a button, box or menu that's meant to be usable, and the page
// never scrolls sideways. Catches panes spilling over each other (the map over the logbook's header, Dec 2026) and
// controls running off a phone's screen (the WSPR row, Dec 2026). Run with: npm run test:layout
// Each failure names the control and what is on top of it. See docs/QA-TESTS.md.
import { spawn } from 'node:child_process';
import { chromium, type Page } from 'playwright';

const PORT = 4183;
let fail = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); if (!c) fail++; };

const READY = { myCall: 'K7STY', myGrid: 'DM43cf', myName: 'Ivan', setupDone: true };

interface Scene {
  name: string;
  viewport: { width: number; height: number };
  mobile?: boolean;
  settings?: object;
  /** Steps after the demo radio is connected (page scripts, as strings so tsx's helpers don't leak into the page). */
  steps?: string[];
  /** Clicks on these if their text matches (e.g. the logbook's Below / Right button). */
  place?: 'below' | 'right';
  /** Page script returning a list of problems specific to this scene (empty = fine). */
  expect?: string;
}

const digi = (mode: string) => `{ const s = document.getElementById('opMode'); s.value = 'digi'; s.dispatchEvent(new Event('change')); }
  ;setTimeout(() => { const m = document.getElementById('f8Mode'); if (m) { m.value = '${mode}'; m.dispatchEvent(new Event('change')); } }, 400)`;
const op = (mode: string) => `{ const s = document.getElementById('opMode'); s.value = '${mode}'; s.dispatchEvent(new Event('change')); }`;
const mapAndLog = `for (const i of ['f8Map', 'f8Log']) { const e = document.getElementById(i); if (e && e.offsetParent && !e.classList.contains('on')) e.click(); }`;
const mainMapAndLog = `{ const m = document.getElementById('btnMap'); if (m && !m.classList.contains('on')) m.click(); }
  ;setTimeout(() => { const l = document.getElementById('btnLogbook'); if (l && !document.querySelector('.map-pane.dual')) l.click(); }, 300)`;

const DESK = { width: 1400, height: 860 }, LAPTOP = { width: 1260, height: 640 }, TABLET = { width: 820, height: 1100 }, PHONE = { width: 412, height: 860 };
const SMALLPHONE = { width: 360, height: 740 }, PHONELAND = { width: 915, height: 412 }, TABPORT = { width: 800, height: 1280 }, TABLAND = { width: 1280, height: 800 };
const tab = (t: string) => `document.querySelector('#phoneTabs [data-tab=${t}]')?.click()`;
// Found in the Android review (Dec 2026):
const ONE_ROW = (sel: string, max: number) => `(() => { const e = document.querySelector('${sel}'); return e && e.offsetParent && e.getBoundingClientRect().height > ${max} ? ['${sel} wraps onto more than one row (' + Math.round(e.getBoundingClientRect().height) + ' px)'] : []; })()`;
const SPOTS_ROOM = `(() => { const p = document.querySelector('.spots-pane'); if (!p || !p.offsetParent) return []; const h = p.getBoundingClientRect().height; return h < 200 ? ['the spot list is only ' + Math.round(h) + ' px tall'] : []; })()`;
const BAND_ROOM = `(() => { const l = document.getElementById('f8List'); if (!l || !l.offsetParent) return []; const h = l.getBoundingClientRect().height; return h < 150 ? ['Band activity is only ' + Math.round(h) + ' px tall'] : []; })()`;
const LOG_ONE_ROW = `(() => { const b = document.getElementById('btnLog'), c = document.getElementById('qCall'); if (!b || !b.offsetParent) return []; return Math.abs(b.getBoundingClientRect().top - c.getBoundingClientRect().top) > 12 ? ['the Log button wrapped onto a second row of the log bar'] : []; })()`;
const SPOTS_FIT = `(() => { const t = document.querySelector('table.spots'), p = document.querySelector('.spots-pane'); if (!t || !t.offsetParent) return []; const tw = t.getBoundingClientRect().width, pw = p.clientWidth; return tw > pw + 2 ? ['the spot table is ' + Math.round(tw) + ' px in a ' + pw + ' px pane: Log and Hide sit out of view'] : []; })()`;
const PANE_ACROSS_TOP = `(() => { const e = document.querySelector('.map-pane'); if (!e || !e.offsetParent) return ['no map pane']; const r = e.getBoundingClientRect(); return r.width < innerWidth * 0.9 ? ['the map pane is a ' + Math.round(r.width) + ' px strip, not across the top'] : []; })()`;
/** The keyboard modes' send line stays above the log bar (the waterfall gives up height; Mac review, Dec 2026). */
const SEND_ABOVE_LOGBAR = `(() => { const lb = document.querySelector('.logbar'); if (!lb || !lb.offsetParent) return []; const top = lb.getBoundingClientRect().top; return [...document.querySelectorAll('.wfstrip.indigi button, .wfstrip.indigi input')].filter((e) => e.offsetParent && e.getBoundingClientRect().bottom > top + 1).slice(0, 3).map((e) => (e.id || e.textContent.trim()) + ' runs under the log bar'); })()`;
const SCENES: Scene[] = [
  { name: 'desktop main screen', viewport: DESK },
  { name: 'desktop main, map + logbook below', viewport: DESK, steps: [mainMapAndLog], place: 'below' },
  { name: 'laptop main, map + logbook below, map share dragged small', viewport: LAPTOP, settings: { splits: { maplogv: 15 } }, steps: [mainMapAndLog], place: 'below' },
  { name: 'laptop main, map + logbook side by side, map share dragged small', viewport: LAPTOP, settings: { splits: { maplog: 15 } }, steps: [mainMapAndLog], place: 'right' },
  { name: 'desktop FT8', viewport: DESK, steps: [digi('FT8')] },
  { name: 'laptop FT8, map + logbook below, map share dragged small', viewport: LAPTOP, settings: { splits: { maplogv: 15 } }, steps: [digi('FT8'), mapAndLog], place: 'below' },
  { name: 'laptop FT8, map + logbook below, map share dragged large', viewport: LAPTOP, settings: { splits: { maplogv: 85 } }, steps: [digi('FT8'), mapAndLog], place: 'below' },
  { name: 'desktop RTTY', viewport: DESK, steps: [digi('RTTY')] },
  { name: 'desktop Feld Hell', viewport: DESK, steps: [digi('HELL')] },
  { name: 'desktop WSPR', viewport: DESK, steps: [digi('WSPR')] },
  { name: 'desktop JS8', viewport: DESK, steps: [digi('JS8')] },
  { name: 'desktop CW', viewport: DESK, steps: [op('cw')] },
  { name: 'tablet main screen', viewport: TABLET, mobile: true },
  { name: 'tablet FT8', viewport: TABLET, mobile: true, steps: [digi('FT8')] },
  { name: 'phone main screen', viewport: PHONE, mobile: true },
  { name: 'phone, map pane dragged taller than the screen', viewport: PHONE, mobile: true, settings: { pane: 'map', splits: { paneh: 2000 } } },
  { name: 'phone with the map', viewport: PHONE, mobile: true, settings: { pane: 'map' } },
  { name: 'phone with the logbook', viewport: PHONE, mobile: true, settings: { pane: 'log' } },
  { name: 'tablet, map + logbook below, map share dragged small', viewport: TABLET, mobile: true, settings: { pane: 'map', logView: { together: true, dualLog: true, place: 'below' }, splits: { maplogv: 15 } } },
  { name: 'phone FT8', viewport: PHONE, mobile: true, steps: [digi('FT8')] },
  { name: 'phone RTTY', viewport: PHONE, mobile: true, steps: [digi('RTTY')] },
  { name: 'phone WSPR', viewport: PHONE, mobile: true, steps: [digi('WSPR')] },
  { name: 'phone JS8', viewport: PHONE, mobile: true, steps: [digi('JS8')] },
  { name: 'phone CW', viewport: PHONE, mobile: true, steps: [op('cw')] },
  { name: 'small phone FT8', viewport: SMALLPHONE, mobile: true, steps: [digi('FT8')], expect: ONE_ROW('.f8head', 64) },
  { name: 'small phone RTTY', viewport: SMALLPHONE, mobile: true, steps: [digi('RTTY')], expect: ONE_ROW('.kbdwho', 60) },
  { name: 'small phone Activate', viewport: SMALLPHONE, mobile: true, steps: [tab('activate')] },
  { name: 'small phone logbook', viewport: SMALLPHONE, mobile: true, steps: [tab('log')] },
  { name: 'phone landscape main screen', viewport: PHONELAND, mobile: true },
  { name: 'phone landscape FT8', viewport: PHONELAND, mobile: true, steps: [digi('FT8')] },
  { name: 'phone landscape RTTY', viewport: PHONELAND, mobile: true, steps: [digi('RTTY')] },
  { name: 'phone landscape CW', viewport: PHONELAND, mobile: true, steps: [op('cw')] },
  { name: 'phone landscape Activate', viewport: PHONELAND, mobile: true, steps: ["document.getElementById('btnAct')?.click()"] },
  { name: 'tablet portrait, map + logbook', viewport: TABPORT, mobile: true, settings: { pane: 'map', logView: { together: true, dualLog: true, place: 'right' } }, expect: PANE_ACROSS_TOP },
  { name: 'tablet portrait FT8 with the map', viewport: TABPORT, mobile: true, steps: [digi('FT8'), mapAndLog] },
  { name: 'tablet landscape main screen', viewport: TABLAND, mobile: true },
  { name: 'tablet landscape FT8', viewport: TABLAND, mobile: true, steps: [digi('FT8')] },
  // The Mac (Dec 2026 review): a small window, Split View (half the screen) and a MacBook Air full screen.
  { name: 'Mac small window CW (1024 × 700)', viewport: { width: 1024, height: 700 }, steps: [op('cw')], expect: SPOTS_FIT },
  { name: 'Mac small window main screen (1024 × 700)', viewport: { width: 1024, height: 700 }, expect: SPOTS_FIT },
  { name: 'Mac small window RTTY (1024 × 700)', viewport: { width: 1024, height: 700 }, steps: [digi('RTTY')], expect: SEND_ABOVE_LOGBAR },
  { name: 'Mac small window Olivia (1024 × 700)', viewport: { width: 1024, height: 700 }, steps: [digi('OLIVIA')], expect: SEND_ABOVE_LOGBAR },
  { name: 'Mac Split View (735 × 900)', viewport: { width: 735, height: 900 } },
  { name: 'Mac Split View FT8 (735 × 900)', viewport: { width: 735, height: 900 }, steps: [digi('FT8')] },
  // Windows (Dec 2026 review): common laptop screens less the taskbar, and a 1920 × 1080 screen at 150 % scaling.
  { name: 'Windows 1366 × 768 laptop, main screen', viewport: { width: 1366, height: 680 }, expect: `[...${SPOTS_FIT}, ...${LOG_ONE_ROW}]` },
  { name: 'Windows 1366 × 768 laptop, FT8 with map + logbook', viewport: { width: 1366, height: 680 }, steps: [digi('FT8'), mapAndLog], place: 'below' },
  { name: 'Windows 1366 × 768 laptop, CW', viewport: { width: 1366, height: 680 }, steps: [op('cw')], expect: SPOTS_FIT },
  { name: 'Windows 1920 × 1080 at 150 % (1280 × 672), Activate', viewport: { width: 1280, height: 672 }, steps: ["document.getElementById('btnAct')?.click()"] },
  { name: 'Windows 1920 × 1080 at 150 % (1280 × 672), RTTY', viewport: { width: 1280, height: 672 }, steps: [digi('RTTY')] },
  // Linux (Dec 2026 review): the Raspberry Pi touch displays hams mount in a station (800 × 480 and 1024 × 600).
  { name: 'Raspberry Pi 7" display (800 × 480), main screen', viewport: { width: 800, height: 480 }, mobile: true },
  { name: 'Raspberry Pi 7" display (800 × 480), FT8', viewport: { width: 800, height: 480 }, mobile: true, steps: [digi('FT8')] },
  { name: 'Raspberry Pi 7" display (800 × 480), CW', viewport: { width: 800, height: 480 }, mobile: true, steps: [op('cw')] },
  { name: '1024 × 600 display, main screen', viewport: { width: 1024, height: 600 } },
  { name: '1024 × 600 display, FT8', viewport: { width: 1024, height: 600 }, steps: [digi('FT8')], expect: BAND_ROOM },
  { name: '1024 × 600 display, CW', viewport: { width: 1024, height: 600 }, steps: [op('cw')], expect: SPOTS_ROOM },
  { name: '1024 × 600 display, Activate', viewport: { width: 1024, height: 600 }, steps: ["document.getElementById('btnAct')?.click()"] },
  { name: 'MacBook Air full screen, FT8 with map + logbook (1470 × 920)', viewport: { width: 1470, height: 920 }, steps: [digi('FT8'), mapAndLog], place: 'below' },
];

/** Controls off the edge of the window that no scrolling can bring into view (phone landscape, Dec 2026). */
const REACH = `(() => {
  const out = [], w = innerWidth, h = innerHeight, docScroll = document.scrollingElement.scrollHeight > h + 1;
  for (const el of document.querySelectorAll('button, input:not([type=hidden]), select')) {
    if (!el.offsetParent || el.closest('[hidden], dialog:not([open]), .leaflet-container')) continue;
    const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue;
    if (r.right <= w + 2 && r.left >= -2 && r.bottom <= h + 2 && r.top >= -2) continue;
    let sc = false;
    for (let p = el.parentElement; p; p = p.parentElement) { const s = getComputedStyle(p); if ((/(auto|scroll)/.test(s.overflowY) && p.scrollHeight > p.clientHeight + 1) || (/(auto|scroll)/.test(s.overflowX) && p.scrollWidth > p.clientWidth + 1 && !p.classList.contains('rigbar'))) { sc = true; break; } }
    if (!sc && !docScroll) out.push((el.id ? '#' + el.id : el.tagName.toLowerCase()) + ' at ' + Math.round(r.left) + ',' + Math.round(r.top));
  }
  // The rig bar's controls are always fully on screen (its hidden scroll bar left PTT and the clock out of reach).
  for (const el of document.querySelectorAll('.rigbar > *')) {
    if (!el.offsetParent) continue;
    const r = el.getBoundingClientRect();
    if (r.width && (r.right > w + 1 || r.left < -1)) out.push('rig bar: ' + (el.id || el.className) + ' runs off the edge (' + Math.round(r.left) + '–' + Math.round(r.right) + ')');
  }
  return out.slice(0, 8);
})()`;

/**
 * In the page: every visible button, box and menu whose middle is inside the window (and not clipped away by a
 * scrolling or overflow-hidden parent) must be what's under its middle. Anything else on top of it is reported.
 * Toasts and bars that come and go are left out.
 */
const COVERED = `(() => {
  const out = [];
  const transient = (el) => el && el.closest('.flash, .toast, #flash, .updbar, #uploadFailBar, .leaflet-tooltip, .leaflet-popup, dialog[open], .pmenu');
  const clippedAway = (el, x, y) => {
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      const cs = getComputedStyle(p);
      if (/(hidden|auto|scroll|clip)/.test(cs.overflow + cs.overflowX + cs.overflowY)) {
        const r = p.getBoundingClientRect();
        if (x < r.left || x > r.right || y < r.top || y > r.bottom) return true;
      }
    }
    return false;
  };
  const name = (el) => (el.id ? '#' + el.id : el.tagName.toLowerCase() + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\\s+/).slice(0, 2).join('.') : '')) + (el.textContent ? ' "' + el.textContent.trim().slice(0, 24) + '"' : '');
  for (const el of document.querySelectorAll('button, input:not([type=hidden]), select, textarea, a[href], th')) {
    if (!el.offsetParent || transient(el) || el.closest('[hidden]')) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || +cs.opacity === 0 || cs.pointerEvents === 'none') continue;
    const r = el.getBoundingClientRect();
    if (r.width < 4 || r.height < 4) continue;
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) continue;
    if (clippedAway(el, x, y)) continue;
    const hit = document.elementFromPoint(x, y);
    if (!hit || hit === el || el.contains(hit) || hit.contains(el) && hit.tagName === 'LABEL') continue;
    if (el.labels && [...el.labels].some((l) => l.contains(hit))) continue;
    if (transient(hit)) continue;
    out.push(name(el) + ' is under ' + name(hit));
  }
  return out;
})()`;

const SIDEWAYS = `(() => {
  const w = innerWidth, doc = document.scrollingElement;
  const out = [];
  if (doc.scrollWidth > w + 1) out.push('the page is ' + doc.scrollWidth + ' px wide in a ' + w + ' px window');
  // Elements sticking out past the right edge of the window (what lets a phone screen slide sideways).
  for (const el of document.querySelectorAll('body *')) {
    if (!el.offsetParent || el.closest('.leaflet-container, [hidden], dialog:not([open])')) continue;
    const r = el.getBoundingClientRect();
    if (r.width && r.right > w + 2 && r.left < w) {
      let clipped = false;
      for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
        const cs = getComputedStyle(p);
        if (/(hidden|auto|scroll|clip)/.test(cs.overflowX) && p.getBoundingClientRect().right <= w + 2) { clipped = true; break; }
      }
      if (!clipped) out.push((el.id ? '#' + el.id : el.tagName.toLowerCase() + '.' + String(el.className).split(' ')[0]) + ' reaches ' + Math.round(r.right) + ' px');
    }
  }
  return out.slice(0, 8);
})()`;

async function main() {
  const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore', detached: true });
  await new Promise((r) => setTimeout(r, 3500));
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
  const errors: string[] = [];
  try {
    for (const sc of SCENES) {
      const ctx = await browser.newContext({ viewport: sc.viewport, deviceScaleFactor: 1, isMobile: !!sc.mobile, hasTouch: !!sc.mobile });
      const pg: Page = await ctx.newPage();
      await pg.route('**/*', (r) => (r.request().url().includes('localhost') ? r.continue() : r.abort())); // never real services
      pg.on('pageerror', (e) => errors.push(`${sc.name}: ${e}`));
      await pg.addInitScript((s) => localStorage.setItem('ditdahdeck.settings.v1', s), JSON.stringify({ ...READY, ...sc.settings }));
      await pg.goto(`http://localhost:${PORT}/?demo`); await pg.waitForTimeout(1200);
      await pg.evaluate("document.getElementById('btnDemo')?.click()"); await pg.waitForTimeout(1500);
      // Close start-up windows (power check, notices) that would sit over everything.
      await pg.evaluate("document.querySelectorAll('dialog[open]').forEach((d) => d.close())");
      for (const s of sc.steps ?? []) { await pg.evaluate(s); await pg.waitForTimeout(900); }
      if (sc.place) {
        const t = (await pg.textContent('#btnLogPlace').catch(() => '')) ?? '';
        if ((sc.place === 'below' && /Below/.test(t)) || (sc.place === 'right' && /Right/.test(t))) await pg.evaluate("document.getElementById('btnLogPlace').click()");
      }
      await pg.evaluate("document.querySelectorAll('dialog[open]').forEach((d) => d.close())");
      await pg.waitForTimeout(1200);
      // A control under the phone's bottom tabs is fine if the page scrolls it clear: check again scrolled to the bottom,
      // and report only what is still covered there (or was covered and can't move).
      const atTop = (await pg.evaluate(COVERED)) as string[];
      await pg.evaluate("document.querySelectorAll('*').forEach((e) => { if (e.scrollHeight > e.clientHeight + 1) e.scrollTop = e.scrollHeight; })");
      await pg.waitForTimeout(200);
      const atBottom = (await pg.evaluate(COVERED)) as string[];
      const what = (x: string) => x.split(' is under ')[0];
      const bottomSet = new Set(atBottom.map(what));
      const movable = (await pg.evaluate("[...document.querySelectorAll('*')].some((e) => e.scrollHeight > e.clientHeight + 1 && e.scrollTop > 0)")) as boolean;
      const covered = [...atBottom, ...atTop.filter((x) => !movable && !bottomSet.has(what(x)))];
      await pg.evaluate("document.querySelectorAll('*').forEach((e) => { e.scrollTop = 0; })");
      ok(!covered.length, `${sc.name}: nothing covers the controls${covered.length ? `\n      ${covered.slice(0, 8).join('\n      ')}` : ''}`);
      const reach = (await pg.evaluate(REACH)) as string[];
      ok(!reach.length, `${sc.name}: every control can be reached${reach.length ? `\n      ${reach.join('\n      ')}` : ''}`);
      if (sc.expect) { const ex = (await pg.evaluate(sc.expect)) as string[]; ok(!ex.length, `${sc.name}: layout as designed${ex.length ? `\n      ${ex.join('\n      ')}` : ''}`); }
      const side = (await pg.evaluate(SIDEWAYS)) as string[];
      ok(!side.length, `${sc.name}: no sideways scrolling${side.length ? `\n      ${side.join('\n      ')}` : ''}`);
      if (process.env.LAYOUT_SHOTS) await pg.screenshot({ path: `${process.env.LAYOUT_SHOTS}/${sc.name.replace(/[^a-z0-9]+/gi, '-')}.png` });
      await ctx.close();
    }
    ok(!errors.length, `no page errors${errors.length ? `: ${errors.slice(0, 3).join(' | ')}` : ''}`);
  } finally {
    await browser.close();
    try { process.kill(-server.pid!); } catch { /* gone */ }
  }
  console.log(fail ? `${fail} FAILED` : 'All layout checks passed');
  process.exit(fail ? 1 : 0);
}
void main();
