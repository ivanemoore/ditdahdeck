// Fit checks for the Android app (Dec 2026 review), in Chromium (the engine of Android's WebView) with a phone's
// touch screen and pixel density: a small phone, a Pixel-size phone, a phone on its side, an opened foldable and a
// tablet. Every tab, Digital mode, Settings page and window it opens is checked for text cut off by its box, button
// labels that wrap, windows bigger than the screen, controls off the edge and, on phones, buttons too small to tap.
// A picture of each goes to /tmp/androidfit (or the folder after --). Run with: npm run build, then
// npm run test:androidfit. SCENES=name,name checks only those (names below). Not part of npm test. See docs/QA-TESTS.md.
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { chromium } from 'playwright';
import { BUSY_BOOKS, BUSY_STEPS, busyLog, CHECK } from './fitcheck';

const OUT = process.argv[2] ?? '/tmp/androidfit';
const PORT = 4187;
const ONLY = (process.env.SCENES ?? '').split(',').filter(Boolean);
let fail = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); if (!c) fail++; };

/** Phones get every scene; on its side, the foldable and the tablet, the main screens. */
const SIZES = [
  { name: 'small phone', width: 360, height: 780, dpr: 3, all: true },
  { name: 'Pixel', width: 412, height: 915, dpr: 2.625, all: true },
  { name: 'phone on its side', width: 915, height: 412, dpr: 2.625, all: false },
  { name: 'foldable open', width: 673, height: 841, dpr: 2.5, all: false },
  { name: 'tablet', width: 800, height: 1280, dpr: 2, all: false },
];
const READY = { myCall: 'K7STY', myGrid: 'DM43cf', myName: 'Ivan', setupDone: true, ft8Mode: false, opMode: 'ssb' };
const click = (id: string) => `document.getElementById('${id}')?.click()`;
const tab = (t: string) => `document.querySelector('#phoneTabs [data-tab=${t}]')?.click()`;
const op = (m: string) => `{ const s = document.getElementById('opMode'); s.value = '${m}'; s.dispatchEvent(new Event('change')); }`;
const digi = (mode: string) => [op('digi'), `{ const m = document.getElementById('f8Mode'); if (m) { m.value = '${mode}'; m.dispatchEvent(new Event('change')); } }`];
const settingsPage = (p: string) => [click('btnSettings'), `document.querySelector('#dlgSettings [data-page=${p}]')?.click()`];

interface Scene { name: string; steps: string[]; settings?: object; main?: boolean; log?: object[] }
const SCENES: Scene[] = [
  { name: 'spots', steps: [], main: true },
  { name: 'more-menu', steps: [tab('more')], main: true },
  { name: 'activate-log', steps: [tab('activate')], main: true },
  { name: 'activate-nearby', steps: [tab('activate'), click('avTabNear')] },
  { name: 'activate-schedules', steps: [tab('activate'), click('avTabPlan')] },
  { name: 'activate-trips', steps: [tab('activate'), click('avTabTrip')], main: true },
  { name: 'log', steps: [tab('log')], main: true },
  { name: 'log-busy', steps: [tab('log'), ...BUSY_STEPS], settings: BUSY_BOOKS, log: busyLog(), main: true },
  { name: 'cw', steps: [op('cw')], main: true },
  { name: 'cw-contest', steps: [op('cw'), "{ const c = document.getElementById('ccOn'); if (c && !c.checked) c.click(); }"] },
  ...['FT8', 'MSK144', 'Q65', 'JS8', 'RTTY', 'PSK31', 'OLIVIA', 'MFSK', 'HELL', 'SSTV', 'WSPR'].map((m) => ({ name: `digi-${m}`, steps: digi(m), main: m === 'FT8' || m === 'JS8' || m === 'RTTY' })),
  ...['station', 'radio', 'spots', 'digital', 'logging', 'accounts', 'sync', 'display', 'advanced'].map((p) => ({ name: `settings-${p}`, steps: settingsPage(p), main: p === 'radio' })),
  { name: 'help', steps: [click('btnHelp')] },
  { name: 'rigpanel', steps: [click('btnRigPanel')] },
  { name: 'nanovna', steps: [click('btnRigPanel'), "document.querySelector('[data-vna]')?.click()"] },
  { name: 'memories', steps: [click('btnMem')] },
  { name: 'calendar', steps: [click('btnCal')] },
  { name: 'satellites', steps: [click('btnSats')] },
  { name: 'stats', steps: [tab('log'), click('btnLogStats')] },
  { name: 'log-more', steps: [tab('log'), click('btnLogMore')] },
  { name: 'logbooks', steps: [tab('log'), click('btnLbManage')] },
  { name: 'actfiles', steps: [tab('log'), click('btnPotaFiles')] },
  { name: 'cw-practice', steps: [op('cw'), click('btnCwPractice')] },
];

async function main() {
  rmSync(OUT, { recursive: true, force: true }); mkdirSync(OUT, { recursive: true });
  const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore', detached: true });
  await new Promise((r) => setTimeout(r, 3500));
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  const errors: string[] = [];
  try {
    for (const size of SIZES) {
      const ctx = await browser.newContext({ viewport: { width: size.width, height: size.height }, deviceScaleFactor: size.dpr, isMobile: true, hasTouch: true,
        userAgent: 'Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Mobile Safari/537.36' });
      const pg = await ctx.newPage();
      await pg.route('**/*', (r) => (r.request().url().includes('localhost') ? r.continue() : r.abort())); // never real services
      pg.on('pageerror', (e) => errors.push(`${size.name}: ${e}`));
      for (const sc of SCENES) {
        if (ONLY.length ? !ONLY.includes(sc.name) : !size.all && !sc.main) continue;
        await pg.evaluate(([s, l]) => { localStorage.clear(); localStorage.setItem('ditdahdeck.settings.v1', s); if (l) localStorage.setItem('ditdahdeck.log.v1', l); }, [JSON.stringify({ ...READY, ...sc.settings }), sc.log ? JSON.stringify(sc.log) : '']).catch(() => undefined);
        await pg.goto(`http://localhost:${PORT}/?demo`); await pg.waitForTimeout(1200);
        await pg.evaluate((s) => { if (!localStorage.getItem('ditdahdeck.settings.v1')?.includes('K7STY')) { localStorage.setItem('ditdahdeck.settings.v1', s); location.reload(); } }, JSON.stringify({ ...READY, ...sc.settings }));
        await pg.waitForTimeout(800);
        await pg.evaluate("document.querySelectorAll('dialog[open]').forEach((d) => d.close()); document.querySelectorAll('.updbar').forEach((b) => b.remove()); window.__fitTouch = innerWidth < 700");
        for (const s of sc.steps) { await pg.evaluate(s).catch(() => undefined); await pg.waitForTimeout(700); }
        const probs: string[] = await pg.evaluate(CHECK);
        ok(!probs.length, `${sc.name} · ${size.name} ${size.width}×${size.height}${probs.length ? ':\n      ' + probs.slice(0, 14).join('\n      ') : ''}`);
        await pg.screenshot({ path: `${OUT}/${sc.name}-${size.width}x${size.height}.png` });
      }
      await ctx.close();
    }
  } finally {
    await browser.close();
    try { process.kill(-server.pid!); } catch { /* gone */ }
    spawnSync('pkill', ['-f', `vite preview --port ${PORT}`]);
  }
  ok(!errors.length, `no page errors${errors.length ? ': ' + errors.slice(0, 5).join(' | ') : ''}`);
  console.log(fail ? `${fail} fit problems` : 'Everything fits on Android sizes');
  process.exit(fail ? 1 : 0);
}
void main();
