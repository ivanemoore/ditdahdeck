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
import { BUSY_BOOKS, BUSY_STEPS, busyLog, CHECK } from './fitcheck';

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

interface Scene { name: string; steps: string[]; settings?: object; log?: object[] }
const SCENES: Scene[] = [
  { name: 'main', steps: [] },
  { name: 'main-log', steps: [], settings: { pane: 'log' } },
  { name: 'log-busy', steps: BUSY_STEPS, settings: { pane: 'log', ...BUSY_BOOKS }, log: busyLog() },
  { name: 'digi-log-busy', steps: BUSY_STEPS, settings: { pane: 'log', ft8Mode: true, opMode: 'digi', ...BUSY_BOOKS }, log: busyLog() },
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
        await pg.evaluate(([s, l]) => { localStorage.clear(); localStorage.setItem('ditdahdeck.settings.v1', s); if (l) localStorage.setItem('ditdahdeck.log.v1', l); }, [JSON.stringify({ ...READY, ...sc.settings }), sc.log ? JSON.stringify(sc.log) : '']);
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
