// Fit checks for the Mac app (Dec 2026 review), run in the desktop app itself (Electron, the Mac build's engine), at
// Mac window sizes: a small window, a 13" MacBook and a MacBook Air full screen. Every screen and window it opens is
// checked for text cut off by its box, buttons whose label wraps onto a second line, windows taller or wider than
// the screen with no way to scroll, and controls off the edge. A picture of each goes to /tmp/macfit for a look.
// Run with: npm run build, then npm run test:macfit (on Linux: xvfb-run -a npm run test:macfit). Pictures go to
// /tmp/macfit, or the folder after --; SCENES=name,name checks only those (names below).
// Not part of npm test (it needs the Electron binary). See docs/QA-TESTS.md.
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { chromium, type Page } from 'playwright';

const OUT = process.argv[2] ?? '/tmp/macfit';
const PORT = 9341;
const SIZES = [{ width: 1024, height: 700 }, { width: 1280, height: 800 }, { width: 1470, height: 920 }];
const ONLY = (process.env.SCENES ?? '').split(',').filter(Boolean);
let fail = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); if (!c) fail++; };

const READY = { myCall: 'K7STY', myGrid: 'DM43cf', myName: 'Ivan', setupDone: true, ft8Mode: false, opMode: 'ssb', pane: 'map', desktop: { checked: true } };
const click = (id: string) => `document.getElementById('${id}')?.click()`;
const settingsPage = (p: string) => [click('btnSettings'), `document.querySelector('#dlgSettings [data-page=${p}]')?.click()`];
const digi = (mode: string) => [`document.querySelector('#opSwitch input[value=digi]').click()`,
  `{ const m = document.getElementById('f8Mode'); if (m) { m.value = '${mode}'; m.dispatchEvent(new Event('change')); } }`];
const act = (tab?: string) => [click('btnAct'), ...(tab ? [click(tab)] : [])];

interface Scene { name: string; steps: string[]; settings?: object }
const SCENES: Scene[] = [
  { name: 'main', steps: [] },
  { name: 'main-log', steps: [], settings: { pane: 'log' } },
  ...['station', 'radio', 'spots', 'digital', 'logging', 'accounts', 'sync', 'display', 'advanced'].map((p) => ({ name: `settings-${p}`, steps: settingsPage(p) })),
  { name: 'help', steps: [click('btnHelp')] },
  { name: 'shortcuts', steps: ["document.dispatchEvent(new Event('ddd-shortcuts'))"] },
  { name: 'awards', steps: [click('btnAwards')] },
  { name: 'goals', steps: [click('btnGoals')] },
  { name: 'calendar', steps: [click('btnCal')] },
  { name: 'satellites', steps: [click('btnSats')] },
  { name: 'rigpanel', steps: [click('btnRigPanel')] },
  { name: 'nanovna', steps: [click('btnRigPanel'), "document.querySelector('[data-vna]')?.click()"] },
  { name: 'memories', steps: [click('btnMem')] },
  { name: 'spotme', steps: [click('btnSpotMe')] },
  { name: 'log-stats', steps: [click('btnLogStats')], settings: { pane: 'log' } },
  { name: 'log-more', steps: [click('btnLogMore')], settings: { pane: 'log' } },
  { name: 'log-columns', steps: [click('btnLogCols')], settings: { pane: 'log' } },
  { name: 'log-filters', steps: [click('btnLogFilt')], settings: { pane: 'log' } },
  { name: 'logbooks', steps: [click('btnLbManage')], settings: { pane: 'log' } },
  { name: 'cabrillo', steps: [click('btnExportCab')], settings: { pane: 'log' } },
  { name: 'actfiles', steps: [click('btnPotaFiles')], settings: { pane: 'log' } },
  { name: 'qslneed', steps: [click('btnQslNeed')], settings: { pane: 'log' } },
  { name: 'summaries', steps: [click('btnSummaries')], settings: { pane: 'log' } },
  { name: 'act-log', steps: act() },
  { name: 'act-nearby', steps: act('avTabNear') },
  { name: 'act-schedules', steps: act('avTabPlan') },
  { name: 'act-trips', steps: act('avTabTrip') },
  { name: 'cw', steps: ["document.querySelector('#opSwitch input[value=cw]').click()"] },
  { name: 'cw-contest', steps: ["document.querySelector('#opSwitch input[value=cw]').click()", "{ const c = document.getElementById('ccOn'); if (c && !c.checked) c.click(); }"] },
  { name: 'cw-practice', steps: ["document.querySelector('#opSwitch input[value=cw]').click()", click('btnCwPractice')] },
  ...['FT8', 'FT4', 'MSK144', 'Q65', 'JS8', 'RTTY', 'PSK31', 'OLIVIA', 'MFSK', 'HELL', 'SSTV', 'WSPR'].map((m) => ({ name: `digi-${m}`, steps: digi(m) })),
  { name: 'digi-JS8-messages', steps: [...digi('JS8'), "document.getElementById('js8MsgBtn')?.click()"] },
];

/** In the page: what doesn't fit. */
const CHECK = `(() => {
  const out = [];
  const W = innerWidth, H = innerHeight;
  const vis = (el) => el.offsetParent && !el.closest('[hidden], dialog:not([open]), .leaflet-container, .tourtip');
  const name = (el) => (el.id ? '#' + el.id : el.tagName.toLowerCase() + (typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\\s+/)[0] : '')) + ' "' + (el.innerText || el.value || '').trim().replace(/\\s+/g, ' ').slice(0, 40) + '"';
  // Text cut off by its own box (hidden overflow or an ellipsis), on things that are meant to show all their words.
  for (const el of document.querySelectorAll('button, label, th, h2, h3, h4, b, .pill, .hint, summary, a, span, td, select')) {
    if (!vis(el) || el.clientWidth < 10) continue;
    // The spot list's columns are cut short on purpose (the whole text is in a tooltip).
    if (el.closest('#spotRows, #logRows, .logtable tbody, .calent')) continue;
    const cs = getComputedStyle(el);
    if (el.tagName === 'SELECT') {
      // A menu narrower than the option it shows: the words are cut off on the Mac.
      const o = el.options[el.selectedIndex]; if (!o) continue;
      const c = document.createElement('canvas').getContext('2d'); c.font = cs.font;
      const need = c.measureText(o.text).width + parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight) + 22; // the words, padding and the arrow
      if (el.clientWidth && need > el.clientWidth + 6) out.push('menu too narrow: ' + name(el) + ' needs ' + Math.round(need) + ' px, has ' + el.clientWidth);
      continue;
    }
    if (!/(hidden|clip)/.test(cs.overflowX) && cs.textOverflow !== 'ellipsis') continue;
    if (el.scrollWidth > el.clientWidth + 2 && el.clientWidth > 0 && (el.innerText || '').trim()) out.push('cut off: ' + name(el) + ' (' + el.scrollWidth + ' > ' + el.clientWidth + ')');
  }
  // Button labels that wrap onto a second line.
  for (const el of document.querySelectorAll('button')) {
    if (!vis(el) || el.querySelector('svg:only-child')) continue;
    const t = (el.innerText || '').trim(); if (!t || t.includes('\\n')) continue;
    const cs = getComputedStyle(el), lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.35;
    // Lines of its words (not icons or colour swatches beside them).
    const tops = []; const tw = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let n = tw.nextNode(); n; n = tw.nextNode()) { if (!n.textContent.trim()) continue; const rg = document.createRange(); rg.selectNodeContents(n); for (const q of rg.getClientRects()) if (q.width > 1) tops.push(q.top); }
    tops.sort((a, b) => a - b);
    const lines = tops.length ? 1 + tops.slice(1).filter((t, i) => t - tops[i] > 6).length : 0;
    const r = el.getBoundingClientRect();
    if (lines > 1 && t.length > 3) out.push('label wraps: ' + name(el) + ' (' + Math.round(r.width) + ' px wide)');
  }
  // Windows bigger than the screen with no way to scroll to the rest.
  for (const d of document.querySelectorAll('dialog[open], .pmenu, .rigpanel:not([hidden])')) {
    if (!d.offsetParent && d.tagName !== 'DIALOG') continue;
    const r = d.getBoundingClientRect();
    if (r.right > W + 1 || r.left < -1) out.push('window off the side: ' + name(d) + ' ' + Math.round(r.left) + '–' + Math.round(r.right));
    let inScroller = false;
    for (let p = d.parentElement; p; p = p.parentElement) if (/(auto|scroll)/.test(getComputedStyle(p).overflowY) && p.scrollHeight > p.clientHeight + 1) { inScroller = true; break; }
    if (!inScroller && (r.bottom > H + 1 || r.top < -1)) {
      const cs = getComputedStyle(d);
      if (!/(auto|scroll)/.test(cs.overflowY)) out.push('window off the bottom: ' + name(d) + ' ' + Math.round(r.top) + '–' + Math.round(r.bottom));
    }
  }
  // Controls past the right edge of the window that nothing scrolls into view.
  for (const el of document.querySelectorAll('button, input:not([type=hidden]), select')) {
    if (!vis(el)) continue;
    const r = el.getBoundingClientRect(); if (!r.width) continue;
    if (r.right <= W + 2) continue;
    let sc = false;
    for (let p = el.parentElement; p; p = p.parentElement) { const s = getComputedStyle(p); if (/(auto|scroll|hidden)/.test(s.overflowX) && p.getBoundingClientRect().right <= W + 2) { sc = true; break; } }
    if (!sc) out.push('off the edge: ' + name(el) + ' at ' + Math.round(r.left));
  }
  return [...new Set(out)];
})()`;

async function main() {
  rmSync(OUT, { recursive: true, force: true }); mkdirSync(OUT, { recursive: true });
  const app = spawn('npx', ['electron', '.', '--no-sandbox', `--remote-debugging-port=${PORT}`, `--user-data-dir=/tmp/macfit-profile-${process.pid}`], { stdio: 'ignore', detached: true });
  let browser;
  for (let i = 0; i < 40 && !browser; i++) { await new Promise((r) => setTimeout(r, 500)); browser = await chromium.connectOverCDP(`http://localhost:${PORT}`).catch(() => undefined); }
  if (!browser) throw new Error('The desktop app did not start');
  const pg: Page = browser.contexts()[0].pages()[0];
  const errors: string[] = [];
  pg.on('pageerror', (e) => errors.push(String(e)));
  // Never reach real services from here.
  await pg.route('**/*', (r) => (/^(file|data|blob|devtools):/.test(r.request().url()) ? r.continue() : r.abort()));
  try {
    for (const size of SIZES) {
      await pg.setViewportSize(size);
      for (const sc of SCENES) {
        if (ONLY.length && !ONLY.includes(sc.name)) continue;
        await pg.evaluate((s) => { localStorage.clear(); localStorage.setItem('ditdahdeck.settings.v1', s); }, JSON.stringify({ ...READY, ...sc.settings }));
        await pg.reload(); await pg.waitForTimeout(1500);
        await pg.evaluate("document.querySelectorAll('dialog[open]').forEach((d) => d.close()); document.querySelectorAll('.updbar').forEach((b) => b.remove())");
        // The desktop app's own start-up check ("Checking this computer") opens a moment after start: close it first.
        await pg.waitForTimeout(1500);
        await pg.evaluate("document.querySelectorAll('dialog[open]').forEach((d) => { if (/Checking this computer/.test(d.textContent)) d.close(); })");
        for (const s of sc.steps) { await pg.evaluate(s).catch(() => undefined); await pg.waitForTimeout(700); }
        await pg.evaluate("document.querySelectorAll('dialog[open]').forEach((d) => { if (/Checking this computer/.test(d.textContent)) d.close(); })");
        const probs: string[] = await pg.evaluate(CHECK);
        const tag = `${sc.name} ${size.width}×${size.height}`;
        ok(!probs.length, `${tag}${probs.length ? ':\n      ' + probs.slice(0, 12).join('\n      ') : ''}`);
        await pg.screenshot({ path: `${OUT}/${sc.name}-${size.width}.png` });
      }
    }
  } finally {
    await browser.close().catch(() => undefined);
    try { process.kill(-app.pid!); } catch { /* gone */ }
    spawnSync('pkill', ['-f', `remote-debugging-port=${PORT}`]);
  }
  ok(!errors.length, `no page errors${errors.length ? ': ' + errors.slice(0, 5).join(' | ') : ''}`);
  console.log(fail ? `${fail} fit problems` : 'Everything fits at Mac sizes');
  process.exit(fail ? 1 : 0);
}
void main();
