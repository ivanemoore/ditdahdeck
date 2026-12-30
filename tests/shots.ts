// Screenshots for the how-to and the store listing: JS8 (the waterfall strip) and Activate. Not part of npm test:
//   npx vite build && CHROMIUM_PATH=… npx tsx tests/shots.ts [outdir]
// Only localhost and the OpenFreeMap tiles are reached (a handful of map tiles, no prefetching); spots, lookups and
// uploads are blocked. The JS8 signals are generated here and fed both as the radio's audio (waterfall) and to the
// decoder (band activity).
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, type Page } from 'playwright';
import { COSTAS, js8Audio, js8Encode, JS8_SUBMODES } from '../src/digi/js8/js8';
import { buildMessageFrames } from '../src/digi/js8/varicode';

const OUT = process.argv[2] ?? '/tmp/shots';
const PORT = 4189;
const MSGS = [
  { call: 'KN4CRD', grid: 'EM73', text: '@ALLCALL CQ CQ CQ EM73', hz: 820, snr: 3 },
  { call: 'W1AW', grid: 'FN31', text: 'VE3XYZ GOOD MORNING FROM CONNECTICUT 73', hz: 1310, snr: 0 },
  { call: 'G4ABC', grid: 'IO91', text: 'K7STY SNR?', hz: 1730, snr: 2 },
  { call: 'JA1QRP', grid: 'PM95', text: '@HB HEARTBEAT PM95', hz: 2140, snr: -6 },
  { call: 'VK2DEF', grid: 'QF56', text: '@ALLCALL QRV ON 20M JS8 FROM SYDNEY', hz: 2480, snr: -1 },
];
const frames = MSGS.map((m) => buildMessageFrames({ mycall: m.call, mygrid: m.grid, text: m.text, submode: 0 }));
const cycles = Math.max(...frames.map((f) => f.length));
/** One 15 s cycle at `rate`: frame k of each message at its SNR (in 2500 Hz), in Gaussian noise. */
function cycle(k: number, rate: number, seed0: number): Float32Array {
  const x = new Float32Array(15 * rate);
  // mulberry32: an LCG done in floating point repeats after a short while here, and periodic "noise" leaves most of
  // the spectrum empty (the decoder's noise floor then reads far too low).
  let a = seed0 >>> 0;
  const rnd = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return (((t ^ (t >>> 14)) >>> 0) + 1) / 4294967297; };
  const sigma = 0.05;
  for (let i = 0; i < x.length; i++) x[i] = sigma * Math.sqrt(-2 * Math.log(rnd())) * Math.cos(2 * Math.PI * rnd());
  const n2500 = (sigma * sigma * 2500) / (rate / 2);
  MSGS.forEach((m, j) => {
    // In the decoder's cycles a message's frames go in order; the radio audio (waterfall) repeats them so every
    // station keeps showing.
    const f = frames[j][k] ?? (rate === 48000 ? frames[j][k % frames[j].length] : undefined);
    if (!f) return;
    const sig = js8Audio(js8Encode(f.type, f.frame, COSTAS.original), JS8_SUBMODES.Normal, m.hz, rate, Math.sqrt(2 * n2500 * 10 ** (m.snr / 10)));
    const at = Math.round(0.5 * rate);
    for (let i = 0; i < sig.length && at + i < x.length; i++) x[at + i] += sig[i];
  });
  return x;
}
function wav(): string {
  const rate = 48000, parts = Array.from({ length: cycles }, (_, k) => cycle(k, rate, 3 + k));
  const x = new Float32Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0; for (const p of parts) { x.set(p, o); o += p.length; }
  const buf = Buffer.alloc(44 + x.length * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + x.length * 2, 4); buf.write('WAVEfmt ', 8); buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22); buf.writeUInt32LE(rate, 24); buf.writeUInt32LE(rate * 2, 28);
  buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(x.length * 2, 40);
  for (let i = 0; i < x.length; i++) buf.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(x[i] * 32767))), 44 + i * 2);
  const f = join(mkdtempSync(join(tmpdir(), 'ddd-shots-')), 'js8.wav');
  writeFileSync(f, buf);
  return f;
}

const PEOPLE: Record<string, { name: string; qth: string; grid: string }> = {
  KB1AAA: { name: 'Dana Example', qth: 'Burlington VT', grid: 'FN34' }, N2BBB: { name: 'Sam Sample', qth: 'Albany NY', grid: 'FN32' },
  W5CCC: { name: 'Lee Placeholder', qth: 'Austin TX', grid: 'EM10' }, K9DDD: { name: 'Pat Testcase', qth: 'Madison WI', grid: 'EN53' },
};
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore', detached: true });
await new Promise((r) => setTimeout(r, 3500));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${wav()}`] });
const BASE = { myCall: 'K7STY', myGrid: 'DM43cf', myState: 'AZ', setupDone: true, mapStyle: 'liberty', ft8: { js8: { submode: 'Normal', txHz: 1000, autoReply: true }, wfPalette: 'classic' } };
async function open(viewport: { width: number; height: number }, scale: number, settings: object, mobile = false): Promise<Page> {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: scale, isMobile: mobile, hasTouch: mobile });
  const pg = await ctx.newPage();
  await pg.route('**/*', (r) => {
    const u = r.request().url();
    // Callsign lookups answered here with made-up people (no network).
    const m = u.match(/spothole\.app\/api\/v3\/lookup\/call\?call=([A-Z0-9/]+)/);
    if (m) { const p = PEOPLE[m[1]]; return p ? r.fulfill({ contentType: 'application/json', body: JSON.stringify({ call: m[1], country: 'United States', ...p }) }) : r.fulfill({ status: 404, body: '' }); }
    return u.includes('localhost') || u.startsWith('https://tiles.openfreemap.org/') ? r.continue() : r.abort();
  });
  await pg.addInitScript((s) => localStorage.setItem('ditdahdeck.settings.v1', s), JSON.stringify({ ...BASE, ...settings }));
  // The activation's park, as a lookup would have found it (no network here).
  await pg.addInitScript(() => localStorage.setItem('ditdahdeck.refcache.v1', JSON.stringify({ 'POTA|US-4432': { status: 'found', name: 'Lost Dutchman State Park', grid: 'DM43gl' } })));
  await pg.goto(`http://localhost:${PORT}/?demo`); await pg.waitForTimeout(1500);
  await pg.click('#btnDemo'); await pg.waitForTimeout(1500);
  return pg;
}
async function js8(pg: Page) {
  await pg.selectOption('#opMode', 'digi'); await pg.waitForTimeout(800);
  await pg.selectOption('#f8Mode', 'JS8'); await pg.waitForTimeout(1000);
  for (let k = 0; k < cycles; k++) {
    await pg.evaluate((a) => (window as unknown as { __js8feed: (s: Float32Array) => Promise<void> }).__js8feed(Float32Array.from(a)), Array.from(cycle(k, 12000, 7 + k)));
    await pg.waitForTimeout(2500);
  }
  await pg.click('#js8Calls [data-call="G4ABC"]').catch(() => undefined);
  await pg.fill('#js8Text', 'GOOD MORNING FROM ARIZONA');
  await pg.waitForTimeout(17000); // the waterfall fills, and the automatic SNR reply has been sent
  await pg.evaluate(() => { (document.activeElement as HTMLElement | null)?.blur(); for (const e of [document.scrollingElement, ...document.querySelectorAll('*')]) if (e && e.scrollTop) e.scrollTop = 0; });
  await pg.waitForTimeout(300);
}

const d = await open({ width: 1400, height: 860 }, 1, { ft8Mode: true, pane: 'map', showMap: true });
await js8(d);
await d.screenshot({ path: join(OUT, '32-js8.png') });
const p = await open({ width: 390, height: 780 }, 1080 / 390, { ft8Mode: true, activations: [{ sig: 'POTA', ref: 'US-4432' }] }, true);
await js8(p);
await p.screenshot({ path: join(OUT, 'phone-4-js8.png') });
// Activate: a few QSOs logged, four calls waiting, the first one being worked (desktop and phone).
async function activate(pg: Page, mobile: boolean) {
  await pg.evaluate("document.getElementById('btnAct').click()"); await pg.waitForTimeout(800);
  await pg.click('#avTabLog');
  const calls = ['KE0JKL', 'WA7GHI', 'N6DEF', 'K5ABC', 'W1AW'];
  for (const c of calls) {
    await pg.fill('#avForm [data-f=call]', c);
    await pg.fill('#avForm [data-f=rstRcvd]', '57');
    await pg.click('#avLog'); await pg.waitForTimeout(700);
    await pg.evaluate("document.querySelector('dialog[open] .primary, dialog[open] button[value=ok]')?.click()");
  }
  await pg.click('#avClearDone'); await pg.waitForTimeout(200);
  await pg.fill('#avAdd', 'KB1AAA N2BBB W5CCC K9DDD'); await pg.press('#avAdd', 'Enter'); await pg.waitForTimeout(400);
  await pg.click('#avList [data-avid]:has-text("KB1AAA")'); await pg.waitForTimeout(1500);
  await pg.evaluate(() => { for (const e of [document.scrollingElement, ...document.querySelectorAll('*')]) if (e && e.scrollTop) e.scrollTop = 0; });
  if (mobile) await pg.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await pg.waitForTimeout(400);
}
const ACT = { ft8Mode: false, opMode: 'ssb', activations: [{ sig: 'POTA', ref: 'US-4432' }], pane: 'map' };
const a = await open({ width: 1400, height: 860 }, 1, ACT);
await a.evaluate("document.querySelector('#opSwitch input[value=ssb]').click()"); await a.waitForTimeout(1500);
await activate(a, false);
await a.screenshot({ path: join(OUT, '06-activate.png') });
const ap = await open({ width: 412, height: 860 }, 2, ACT, true);
await ap.selectOption('#opMode', 'ssb'); await ap.waitForTimeout(1500);
await activate(ap, true);
await ap.screenshot({ path: join(OUT, '31-phone-activate.png') });
console.log(`written to ${OUT}`);
await browser.close();
process.kill(-server.pid!);
