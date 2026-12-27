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
}

const digi = (mode: string) => `{ const s = document.getElementById('opMode'); s.value = 'digi'; s.dispatchEvent(new Event('change')); }
  ;setTimeout(() => { const m = document.getElementById('f8Mode'); if (m) { m.value = '${mode}'; m.dispatchEvent(new Event('change')); } }, 400)`;
const op = (mode: string) => `{ const s = document.getElementById('opMode'); s.value = '${mode}'; s.dispatchEvent(new Event('change')); }`;
const mapAndLog = `for (const i of ['f8Map', 'f8Log']) { const e = document.getElementById(i); if (e && e.offsetParent && !e.classList.contains('on')) e.click(); }`;
const mainMapAndLog = `{ const m = document.getElementById('btnMap'); if (m && !m.classList.contains('on')) m.click(); }
  ;setTimeout(() => { const l = document.getElementById('btnLogbook'); if (l && !document.querySelector('.map-pane.dual')) l.click(); }, 300)`;

const DESK = { width: 1400, height: 860 }, LAPTOP = { width: 1260, height: 640 }, TABLET = { width: 820, height: 1100 }, PHONE = { width: 412, height: 860 };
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
];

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
      const covered = (await pg.evaluate(COVERED)) as string[];
      ok(!covered.length, `${sc.name}: nothing covers the controls${covered.length ? `\n      ${covered.slice(0, 8).join('\n      ')}` : ''}`);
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
