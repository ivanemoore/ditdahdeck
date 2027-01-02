// Browser checks against the built web app (npm run build first): the screens open without errors, the
// Digital screen switches modes, RTTY decodes from (generated) radio audio, borders stop resizing when the mouse
// is let go, setup, backups and diagnostics work. Run with: npm run test:browser
// Set CHROMIUM_PATH to use an already-installed Chrome/Chromium instead of Playwright's own download.
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, type Page } from 'playwright';
import { encodeRtty } from '../src/digi/rtty';
import { COSTAS, js8Audio, js8Encode, JS8_SUBMODES } from '../src/digi/js8/js8';
import { buildMessageFrames } from '../src/digi/js8/varicode';

const PORT = 4179;
const URL = `http://localhost:${PORT}/?demo`;
let fail = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); if (!c) fail++; };

/** 30 s of 48 kHz audio: an RTTY CQ at 1000 Hz, twice, with a little noise. */
function rttyWav(): string {
  const rate = 48000, x = new Float32Array(rate * 30);
  for (const at of [1, 14]) {
    const s = encodeRtty('CQ CQ DE W7RTY W7RTY PSE K', 1000, rate, {}, 0.15);
    x.set(s.subarray(0, Math.min(s.length, x.length - rate * at)), rate * at);
  }
  let seed = 1;
  for (let i = 0; i < x.length; i++) { seed = (seed * 1103515245 + 12345) & 0x7fffffff; x[i] += 0.01 * (seed / 0x7fffffff - 0.5); }
  const buf = Buffer.alloc(44 + x.length * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + x.length * 2, 4); buf.write('WAVEfmt ', 8); buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22); buf.writeUInt32LE(rate, 24); buf.writeUInt32LE(rate * 2, 28);
  buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(x.length * 2, 40);
  for (let i = 0; i < x.length; i++) buf.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(x[i] * 32767))), 44 + i * 2);
  const f = join(mkdtempSync(join(tmpdir(), 'ddd-')), 'rtty.wav');
  writeFileSync(f, buf);
  return f;
}

const READY = { myCall: 'K7STY', myGrid: 'DM43cf', setupDone: true };

async function main() {
  const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore', detached: true });
  await new Promise((r) => setTimeout(r, 3500));
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${rttyWav()}`],
  });
  const errors: string[] = [];
  const page = async (settings: object | null): Promise<Page> => {
    const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
    const pg = await ctx.newPage();
    // Never reach real services from a test.
    await pg.route('**/*', (r) => (r.request().url().includes('localhost') ? r.continue() : r.abort()));
    pg.on('pageerror', (e) => errors.push(String(e)));
    if (settings) await pg.addInitScript((s) => localStorage.setItem('ditdahdeck.settings.v1', s), JSON.stringify(settings));
    await pg.goto(URL);
    await pg.waitForTimeout(1200);
    return pg;
  };
  try {
    // ---- First-run setup ----
    {
      const pg = await page(null);
      ok(await pg.isVisible('#dlgSetup'), 'setup opens on first run');
      await pg.fill('#suCall', 'k7sty'); await pg.fill('#suGrid', 'dm43cf'); await pg.click('#suNext');
      await pg.check('input[name=suRig][value=g90]'); await pg.click('#suNext'); await pg.waitForTimeout(1200);
      await pg.click('#suNext'); await pg.click('#suNext');
      const s = await pg.evaluate(() => JSON.parse(localStorage.getItem('ditdahdeck.settings.v1')!));
      ok(s.myCall === 'K7STY' && s.myGrid === 'DM43cf' && s.rig === 'g90' && s.baudRate === 19200 && s.setupDone, 'setup saves station and radio');
      await pg.reload(); await pg.waitForTimeout(800);
      ok(!(await pg.isVisible('#dlgSetup')), 'setup does not come back');
      await pg.context().close();
    }
    // ---- Main screen, settings, logging, backups, diagnostics ----
    {
      const pg = await page(READY);
      await pg.click('#btnDemo'); await pg.waitForTimeout(1200);
      await pg.fill('#qCall', 'W1AW'); await pg.click('#btnLog'); await pg.waitForTimeout(400);
      ok((await pg.evaluate(() => JSON.parse(localStorage.getItem('ditdahdeck.log.v1') ?? '[]').length)) === 1, 'logging a QSO saves it');
      await pg.click('#btnLogbook'); await pg.waitForTimeout(400);
      ok((await pg.textContent('#logView'))!.includes('W1AW'), 'the QSO shows in the logbook');
      // Mac review (Dec 2026): ⌘↓ / ⌘↑ (Ctrl in the browser) in a text box move in the text; they mustn't change spot or band.
      {
        const fr = () => pg.evaluate(() => document.querySelector('.freq')!.textContent);
        const f0 = await fr();
        await pg.fill('#qNotes', 'tnx fer call'); await pg.evaluate(() => (document.getElementById('qNotes') as HTMLInputElement).setSelectionRange(0, 0));
        await pg.press('#qNotes', 'Control+ArrowDown'); await pg.press('#qNotes', 'Control+BracketRight'); await pg.waitForTimeout(500);
        const pos = await pg.evaluate(() => (document.getElementById('qNotes') as HTMLInputElement).selectionStart);
        ok(pos === 12 && (await fr()) === f0, `next-spot / band keys in a text box stay in the text (caret ${pos}, frequency unchanged)`);
        await pg.fill('#qNotes', '');
      }
      // Contacts made before the activation was set up: select them and put them in one.
      await pg.fill('#qCall', 'K1ABC'); await pg.click('#btnLog'); await pg.waitForTimeout(300);
      await pg.check('#logSelAll'); await pg.waitForTimeout(200);
      await pg.evaluate(() => (document.querySelector('#btnSelAct') as HTMLButtonElement).click());
      ok(await pg.isVisible('dialog.assignact'), 'Put selected in an activation opens');
      await pg.fill('dialog.assignact .aaRef >> nth=0', 'us-4432');
      await pg.check('#aaSet');
      await pg.click('#aaOk'); await pg.waitForTimeout(400);
      const log2 = await pg.evaluate(() => JSON.parse(localStorage.getItem('ditdahdeck.log.v1') ?? '[]') as { myRef?: string; mySig?: string }[]);
      const st2 = await pg.evaluate(() => JSON.parse(localStorage.getItem('ditdahdeck.settings.v1')!) as { activations: { sig: string; ref: string }[] });
      ok(log2.length === 2 && log2.every((x) => x.mySig === 'POTA' && x.myRef === 'US-4432'), 'both QSOs are now in POTA US-4432');
      ok(st2.activations.length === 1 && st2.activations[0].ref === 'US-4432', '…and it became the activation set now');
      // Jan 2027: my grid forgotten before the first contacts. Change it on the selected QSOs, then on one in Edit QSO.
      {
        if (!(await pg.isChecked('#logSelAll'))) await pg.check('#logSelAll');
        await pg.evaluate(() => (document.querySelector('#btnSelMyGrid') as HTMLButtonElement).click()); await pg.waitForTimeout(200);
        await pg.fill('dialog .mgGrid', 'dm43gl'); await pg.click('dialog .mgGrid >> xpath=ancestor::form//button[@value="ok"]'); await pg.waitForTimeout(300);
        const lg = await pg.evaluate(() => JSON.parse(localStorage.getItem('ditdahdeck.log.v1') ?? '[]') as { myGrid?: string }[]);
        ok(lg.length === 2 && lg.every((x) => x.myGrid === 'DM43gl'), 'Change my grid… puts DM43gl on the selected QSOs');
        await pg.click('#logList [data-edit] >> nth=0'); await pg.waitForTimeout(300);
        ok(await pg.isVisible('#lqLook') && (await pg.inputValue('#lqMyGrid')) === 'DM43gl', 'Edit QSO shows Look up again and My grid');
        await pg.fill('#lqMyGrid', 'DM33'); await pg.click('#lqSubmit'); await pg.waitForTimeout(300);
        const lg2 = await pg.evaluate(() => JSON.parse(localStorage.getItem('ditdahdeck.log.v1') ?? '[]') as { myGrid?: string }[]);
        ok(lg2.filter((x) => x.myGrid === 'DM33').length === 1, 'My grid changed on the edited QSO only');
      }
      await pg.click('#btnSettings'); await pg.click('.snav [data-page=sync]');
      ok(await pg.isVisible('.ssearch') && (await pg.$$('.snav .spage')).length === 9, 'Settings: search and 9 pages');
      ok(await pg.evaluate(() => !!document.getElementById('sParcKey')?.closest('label')?.classList.contains('gone')), 'the PARC API key is hidden while PARC\'s API is switched off');
      ok(await pg.isVisible('#syncOn') && await pg.isVisible('#cfgExport'), 'sync and settings file on the Sync & backup page');
      ok(await pg.isVisible('#bkNow'), 'backup settings present');
      const dl = pg.waitForEvent('download'); await pg.click('#bkNow');
      ok(/^ditdahdeck-log-\d{4}-\d{2}-\d{2}_\d{4}\.adi$/.test((await dl).suggestedFilename()), 'Back up now saves an ADIF file');
      await pg.click('.snav [data-page=advanced]');
      const dd = pg.waitForEvent('download'); await pg.click('#btnDiag');
      ok((await dd).suggestedFilename().startsWith('ditdahdeck-diagnostics-'), 'diagnostics report saves');
      await pg.fill('.ssearch', 'lotw');
      ok(await pg.isVisible('#ss-lotw-logbook-of-the-world') && !(await pg.isVisible('#ss-log-backups')), 'search finds LoTW');
      await pg.fill('.ssearch', '');
      await pg.click('.snav [data-page=display]'); await pg.selectOption('#dUnits', 'km'); await pg.waitForTimeout(700);
      ok(await pg.evaluate(() => JSON.parse(localStorage.getItem('ditdahdeck.settings.v1')!).units === 'km'), 'settings save as you go');
      await pg.keyboard.press('Escape');
      await pg.context().close();
    }
    // ---- Rig automation, split, Programs menu ----
    {
      const pg = await page({ ...READY, rigAuto: { tuneOnBand: true, tuneLow: true, modePower: { ft710: { SSB: 100 } } } });
      await pg.click('#btnDemo'); await pg.waitForTimeout(2500);
      await pg.selectOption('#rigMode', 'USB'); await pg.waitForTimeout(2500);
      ok((await pg.textContent('#powerVal')) === '100 W', 'SSB power from the per-mode list');
      await pg.selectOption('#rigBand', '40'); await pg.waitForTimeout(2200);
      ok(JSON.stringify(await pg.evaluate(() => (globalThis as { __simTunes?: number[] }).__simTunes)) === '[5]', 'band change tunes at the lowest power');
      // The power comes back once the tune is over, 2 s of receiving and the radio answering (Jan 2027).
      for (let i = 0; i < 20 && (await pg.textContent('#powerVal')) !== '100 W'; i++) await pg.waitForTimeout(500);
      ok((await pg.textContent('#powerVal')) === '100 W', 'power put back after tuning');
      // A Stop while the radio's tuner transmits (it keys itself) isn't "still transmitting after un-keying" (a Jan 2027
      // diagnostics report): DitDahDeck didn't key it, so no second TX0 and no error.
      await pg.click('#btnRigPanel'); await pg.waitForTimeout(600); await pg.click('[data-atu]'); await pg.waitForTimeout(900);
      await pg.evaluate(() => (document.getElementById('vkStop') as HTMLButtonElement).click()); await pg.waitForTimeout(4500);
      ok(!/still transmitting after un-keying/.test((await pg.evaluate(() => document.getElementById('console')?.textContent)) ?? ''), 'no "still transmitting" after a Stop during a tune');
      ok(((await pg.evaluate(() => (globalThis as { __simTuneTx0?: number }).__simTuneTx0)) ?? 0) <= 1, 'only the Stop\'s own TX0 during the tune, no second one');
      await pg.click('#btnRigPanel'); await pg.waitForTimeout(400);
      // Keyboard CW through the radio's keyer: DitDahDeck must not send TX0 while the keyer is still sending.
      await pg.selectOption('#rigMode', 'CW'); await pg.waitForTimeout(1500);
      if (!(await pg.isVisible('#cwText'))) { await pg.evaluate(() => (document.getElementById('btnCwToggle') as HTMLButtonElement).click()); await pg.waitForTimeout(500); }
      await pg.fill('#cwText', 'CQ CQ CQ DE N0XYZ N0XYZ K'); await pg.press('#cwText', 'Enter'); await pg.waitForTimeout(800);
      if (await pg.isVisible('.pwrdlg')) await pg.click('.pwrdlg button[value=keep]'); // "Transmit at 100 W?"
      await pg.waitForTimeout(6000);
      ok(JSON.stringify(await pg.evaluate(() => (globalThis as { __simPlayed?: string[] }).__simPlayed)) === '["CQ CQ CQ DE N0XYZ N0XYZ K"]', 'keyboard CW goes to the radio\'s keyer');
      ok(!(await pg.evaluate(() => (globalThis as { __simKeyerCut?: number }).__simKeyerCut)), 'keyboard CW isn\'t cut off by a TX0 while the radio\'s keyer sends');
      await pg.click('#btnRigPanel'); await pg.waitForTimeout(800); await pg.click('[data-rc=split]'); await pg.waitForTimeout(600);
      ok(await pg.isVisible('#splitBadge'), 'SPLIT shows when split is on');
      await pg.click('#btnProgToggle');
      const progs = await pg.$$eval('#sigChips [data-sig]', (b) => b.map((x) => (x as HTMLElement).dataset.sig).join(','));
      ok(progs.includes('DTMBA') && progs.includes('JCC') && progs.endsWith(',DX'), 'Programs list has DTMBA, JCC and DX');
      await pg.context().close();
    }
    // ---- Toolbar buttons open their screens ----
    {
      const pg = await page(READY);
      await pg.click('#btnAct'); await pg.waitForTimeout(500);
      ok(await pg.isVisible('#actView'), 'Activate button opens the Activate page');
      await pg.click('#avReturn'); await pg.waitForTimeout(500);
      ok(!(await pg.isVisible('#actView')), 'Return goes back from Activate');
      await pg.click('#btnLogbook'); await pg.waitForTimeout(500);
      ok(await pg.isVisible('#logView'), 'Logbook button shows the logbook');
      await pg.click('#btnSettings'); await pg.waitForTimeout(500);
      ok(await pg.isVisible('#dlgSettings'), 'Settings opens');
      await pg.context().close();
    }
    // ---- FT8: Band activity matching the Custom hunt, and history kept by time (Dec 2026) ----
    {
      const hunt = { newDxcc: false, newDxccBand: false, newGrid: false, newGridBand: false, newCall: false, activators: false, program: '', dx: false, calls: 'JA*', countries: '', grids: '', continents: '', notWorkedBand: false, minSnr: null };
      const pg = await page({ ...READY, ft8Mode: true, ft8: { bandCustom: true, huntCustom: hunt, bandKeep: 't5' } });
      await pg.click('#btnDemo'); await pg.waitForTimeout(2500);
      const slot = await pg.evaluate(() => Math.floor(Date.now() / 15000) * 15000);
      const feed = (s: number, d: unknown) => pg.evaluate(([a, b]) => (window as unknown as { __ft8feed: (s: number, d: unknown) => void }).__ft8feed(a as number, b), [s, d] as const);
      await feed(slot - 10 * 60_000, [{ msg: 'CQ W9OLD EN52', freq: 900, snr: -5, dt: 0.1 }]);
      await feed(slot, [{ msg: 'CQ W1AB FN31', freq: 400, snr: -10, dt: 0.1 }, { msg: 'CQ JA1ABC PM95', freq: 1200, snr: -15, dt: 0.1 }, { msg: 'K7STY N0XYZ DM79', freq: 1500, snr: -12, dt: 0.1 }]);
      await pg.waitForTimeout(1500);
      const shown = await pg.evaluate(() => [...document.querySelectorAll<HTMLElement>('#f8List .f8row:not(.fhide)')].map((e) => e.dataset.msg));
      ok(shown.includes('CQ JA1ABC PM95') && !shown.includes('CQ W1AB FN31'), `Band activity matches the Custom hunt (${shown.join(' | ')})`);
      ok(shown.includes('K7STY N0XYZ DM79'), 'a station calling you still shows');
      ok(!(await pg.evaluate(() => !!document.querySelector('#f8List .f8row[data-msg="CQ W9OLD EN52"]'))), 'decodes older than 5 minutes are dropped');
      await pg.context().close();
    }
    // ---- FT8: moving on from a half-done QSO keeps it; its late RR73 logs it (Jan 2027, K7STY: W3ALT's RR73 came
    // after a click on another caller, got a 73 and was never logged). Fake calls; the demo radio. ----
    {
      const pg = await page({ ...READY, ft8Mode: true, ft8: { autoLog: true, holdTx: true } });
      await pg.click('#btnDemo'); await pg.waitForTimeout(2500);
      const slot = await pg.evaluate(() => Math.floor(Date.now() / 15000) * 15000);
      const feed = (s: number, d: unknown) => pg.evaluate(([a, b]) => (window as unknown as { __ft8feed: (s: number, d: unknown) => void }).__ft8feed(a as number, b), [s, d] as const);
      const click = (msg: string) => pg.evaluate((m) => ([...document.querySelectorAll<HTMLElement>('#f8Mine .mrow, #f8Mine > div, #f8List .f8row')].reverse().find((e) => (e.dataset.msg ?? e.textContent ?? '').includes(m)))?.click(), msg);
      const logged = () => pg.evaluate(() => (JSON.parse(localStorage.getItem('ditdahdeck.log.v1') ?? '[]') as { call: string }[]).map((q) => q.call));
      await feed(slot - 45_000, [{ msg: 'K7STY N0ALT -13', freq: 2479, snr: -10, dt: 0.1 }]);
      await pg.waitForTimeout(500); await click('K7STY N0ALT -13'); await pg.waitForTimeout(500);
      ok(/N0ALT/.test((await pg.textContent('#f8Qso')) ?? ''), 'clicked N0ALT\'s report: in QSO with N0ALT');
      await feed(slot - 30_000, [{ msg: 'K7STY N5XYZ EM26', freq: 2659, snr: -10, dt: 0.1 }]);
      await pg.waitForTimeout(500); await click('K7STY N5XYZ EM26'); await pg.waitForTimeout(500);
      ok(/N5XYZ/.test((await pg.textContent('#f8Qso')) ?? '') && /N0ALT: set aside/.test((await pg.textContent('#f8Mine')) ?? ''), 'moved on to N5XYZ: N0ALT set aside');
      await feed(slot - 15_000, [{ msg: 'K7STY N0ALT RR73', freq: 2479, snr: -7, dt: 0.1 }]);
      await pg.waitForTimeout(1200);
      ok((await logged()).includes('N0ALT') && /N0ALT confirmed late \(RR73\) — logged/.test((await pg.textContent('#f8Mine')) ?? ''), `N0ALT's late RR73 while busy with N5XYZ logs N0ALT (${(await logged()).join(', ')})`);
      await pg.context().close();
    }
    // ---- FT8/FT4 contest exchange: PRO DIGI in contest mode. YO2RR calls with RST + serial; our R + serial;
    // his RR73 logs it with both serials and the contest, and the serial moves on. Fake calls; the demo radio. ----
    {
      const pg = await page({ ...READY, ft8Mode: true, ft8: { autoLog: true, holdTx: true }, cwContest: { on: true, name: 'PRO DIGI Contest (PDC)', contestId: 'PRO-DIGI-CONTEST', sent: '5NN {NR}', cq: 'PDC', nr: 5, since: '2020-01-01T00:00:00.000Z' } });
      await pg.click('#btnDemo'); await pg.waitForTimeout(2500);
      ok(await pg.evaluate("!!document.querySelector('#f8ContestHost #cwContest.on')") && await pg.evaluate("document.getElementById('f8Contest').classList.contains('on')"), 'Digital screen: the contest bar under its controls, and its 🏆 lit');
      const opts = await pg.$$eval('#ccPick option', (o) => o.map((x) => x.textContent));
      ok(opts.includes('FT4 Field Day') && opts.includes('PRO DIGI Contest (PDC)') && !opts.includes('PRO CW Contest (PCC)'), `FT8/FT4 contests in the list (${opts.length})`);
      // What the bar shows on the Digital screen (K7STY's screenshot: two CQ boxes, and "Call: CQ TEST · Say: 59 DM43" as on SSB).
      const shown = (sel: string) => pg.evaluate((s) => { const l = document.querySelector(s)?.closest('label') as HTMLElement | null; return !!l && !l.hidden && l.offsetParent !== null; }, sel);
      ok(!(await shown('#ccCq')) && !(await shown('#ccSent')) && await shown('#ccNr'), 'PRO DIGI on the Digital screen: no second CQ box and no Send box; the serial shows');
      ok((await pg.inputValue('#f8CqWord')) === 'PDC' && !(await pg.isDisabled('#f8CqWord')), 'the CQ Program box shows PDC (the one place for the CQ word)');
      ok(/^CQ PDC K7STY DM43 · sends 5x9 005$/.test((await pg.textContent('#ccNow')) ?? ''), `what FT4 will send (${await pg.textContent('#ccNow')})`);
      await pg.selectOption('#ccPick', 'FT4-FIELD-DAY'); await pg.waitForTimeout(300);
      const now = (await pg.textContent('#ccNow')) ?? '';
      ok(/^CQ TEST K7STY DM43 · sends your grid and a dB report$/.test(now) && !/Say|Call:/.test(now) && !(await shown('#ccNr')), `FT4 Field Day: CQ TEST, grid and report, no serial (${now})`);
      ok((await pg.inputValue('#f8CqWord')) === 'TEST', 'FT4 Field Day: the CQ Program box shows TEST (not POTA)');
      await pg.fill('#f8CqWord', 'fd'); await pg.dispatchEvent('#f8CqWord', 'change'); await pg.waitForTimeout(200);
      const saved = await pg.evaluate("JSON.parse(localStorage.getItem('ditdahdeck.settings.v1'))") as { cwContest: { cq: string }; ft8: { cqMod: string } };
      ok(/^CQ FD K7STY/.test((await pg.textContent('#ccNow')) ?? '') && saved.cwContest.cq === 'FD' && saved.ft8.cqMod !== 'FD', `typing in the box during a contest changes the contest's CQ, not your own word (${saved.cwContest.cq}/${saved.ft8.cqMod})`);
      await pg.click('#f8Contest'); await pg.waitForTimeout(300);
      ok((await pg.inputValue('#f8CqWord')) === saved.ft8.cqMod, `contest mode off: your own word is back ("${saved.ft8.cqMod}")`);
      await pg.click('#f8Contest'); await pg.waitForTimeout(300);
      await pg.selectOption('#ccPick', 'PRO-DIGI-CONTEST'); await pg.waitForTimeout(300);
      const slot = await pg.evaluate(() => Math.floor(Date.now() / 15000) * 15000);
      const feed = (s: number, d: unknown) => pg.evaluate(([a, b]) => (window as unknown as { __ft8feed: (s: number, d: unknown) => void }).__ft8feed(a as number, b), [s, d] as const);
      const click = (msg: string) => pg.evaluate((m) => ([...document.querySelectorAll<HTMLElement>('#f8Mine .mrow, #f8Mine > div, #f8List .f8row')].reverse().find((e) => (e.dataset.msg ?? e.textContent ?? '').includes(m)))?.click(), msg);
      await feed(slot - 30_000, [{ msg: 'K7STY YO2RR 579 0013', freq: 1400, snr: -8, dt: 0.1 }]);
      await pg.waitForTimeout(500); await click('K7STY YO2RR 579 0013'); await pg.waitForTimeout(700);
      ok(/YO2RR K7STY R 5\d9 005/.test((await pg.textContent('#f8Qso')) ?? ''), `answering with R + RST + our serial (${(await pg.textContent('#f8Qso'))?.slice(0, 120)})`);
      await feed(slot - 15_000, [{ msg: 'K7STY YO2RR RR73', freq: 1400, snr: -8, dt: 0.1 }]);
      await pg.waitForTimeout(1500);
      const last = await pg.evaluate("JSON.parse(localStorage.getItem('ditdahdeck.log.v1') || '[]').at(-1)") as { call?: string; stx?: string; srx?: string; contestId?: string; rstRcvd?: string };
      ok(last?.call === 'YO2RR' && last.stx === '005' && last.srx === '013' && last.contestId === 'PRO-DIGI-CONTEST' && last.rstRcvd === '579', `logged with both serials and the contest (${JSON.stringify(last)})`);
      ok((await pg.inputValue('#ccNr')) === '006', 'the serial moves on');
      await pg.context().close();
    }
    // ---- UV-K5 (CEC): Settings → Radio has the 10 m / 6 m filter setting, off by default, only for that radio ----
    {
      const pg = await page({ ...READY, rig: 'uvk5cec' });
      await pg.click('#btnSettings'); await pg.click('.snav [data-page=radio]'); await pg.waitForTimeout(300);
      ok(await pg.isVisible('#sUvK5Hf') && !(await pg.isChecked('#sUvK5Hf')) && /harmonics/.test((await pg.textContent('#uvk5Box')) ?? ''), 'UV-K5: "Allow 10 m and 6 m" shown, off, with why');
      await pg.selectOption('#sRig', 'ft710'); await pg.waitForTimeout(200);
      ok(!(await pg.isVisible('#sUvK5Hf')), 'another radio: not shown');
      ok(await pg.$eval('#wsprHow', (e) => (e as HTMLSelectElement).hidden && (e as HTMLSelectElement).value === 'tw'), 'UV-K5 WSPR method: hidden with no UV-K5 connected; T.WSPR first');
      await pg.context().close();
    }
    // ---- The logbook's header stays one row in a narrow pane: the ⋯ menu doesn't wrap onto its own row (Mac review) ----
    {
      const pg = await page({ ...READY, ft8Mode: false, pane: 'log', layout: { order: {}, hidden: [], paneSide: 'right', paneWidth: 25, ft8Swap: false, wfHeight: 120 } });
      await pg.waitForTimeout(600);
      const rows = await pg.evaluate(() => {
        const head = document.querySelector<HTMLElement>('#logView > .pane-head')!;
        const b = head.querySelector('b'), m = document.getElementById('btnLogMore');
        const rb = b?.getBoundingClientRect(), rm = m?.getBoundingClientRect();
        return { title: rb ? Math.round(rb.top + rb.height / 2) : -1, more: rm ? Math.round(rm.top + rm.height / 2) : -1, w: Math.round(head.getBoundingClientRect().width), over: head.scrollWidth - head.clientWidth };
      });
      ok(rows.title > 0 && Math.abs(rows.more - rows.title) < 8 && rows.over <= 1, `a ${rows.w} px logbook: ⋯ on the title's row, nothing cut off (${JSON.stringify(rows)})`);
      await pg.context().close();
    }
    // ---- Leaving Digital while hunting: asks; "Keep it running" leaves the radio alone (Dec 2026) ----
    {
      const pg = await page({ ...READY, ft8Mode: true, ft8: { hunt: 'any', autoCall: true } });
      await pg.click('#btnDemo'); await pg.waitForTimeout(3000);
      const freqNow = () => pg.evaluate(() => document.querySelector('.freq')!.textContent!.replace(/[^0-9]/g, '').replace(/^0+/, ''));
      const before = await freqNow(), modeBefore = await pg.inputValue('#rigMode').catch(() => '');
      await pg.selectOption('#opMode', 'ssb'); await pg.waitForTimeout(600);
      ok(await pg.isVisible('dialog.pwrdlg button[value=keep]'), 'switching to SSB while hunting asks first');
      await pg.click('dialog.pwrdlg button[value=keep]'); await pg.waitForTimeout(1200);
      ok(await pg.isVisible('#bgDigiBar') && !(await pg.isVisible('#ft8View')), 'kept running: SSB screen, with the "still running" bar');
      ok((await freqNow()) === before && (await pg.inputValue('#rigMode').catch(() => '')) === modeBefore, `kept running: frequency and mode unchanged (${before} ${modeBefore})`);
      await pg.click('#bgDigiBar [data-halt]'); await pg.waitForTimeout(500);
      ok(!(await pg.isVisible('#bgDigiBar')), 'Halt stops it and the bar goes');
      await pg.selectOption('#opMode', 'digi'); await pg.waitForTimeout(1200);
      await pg.selectOption('#opMode', 'cw'); await pg.waitForTimeout(800);
      ok(!(await pg.isVisible('dialog.pwrdlg')) && await pg.isVisible('#cwStrip'), 'nothing running: switches without asking');
      await pg.context().close();
    }
    // ---- FT8: roster and clear spot ----
    {
      const pg = await page({ ...READY, ft8Mode: true, ft8: { txHz: 800 } });
      await pg.click('#btnDemo'); await pg.waitForTimeout(2500);
      await pg.click('#f8RosterTgl');
      const slot = await pg.evaluate(() => Math.floor(Date.now() / 15000) * 15000);
      const decs = [...Array(12)].map((_, i) => ({ msg: `CQ W${i}AB FN31`, freq: 300 + i * 100, snr: -10, dt: 0.1 })).concat([{ msg: 'CQ JA1ABC PM95', freq: 2500, snr: -15, dt: 0.1 }]);
      await pg.evaluate(([s, d]) => (window as unknown as { __ft8feed: (s: number, d: unknown) => void }).__ft8feed(s as number, d), [slot, decs] as const);
      await pg.waitForTimeout(2500);
      ok((await pg.$$('#f8Roster .rrow')).length === 13 && (await pg.textContent('#f8Roster'))!.includes('Japan'), 'roster: one line per station with country');
      await pg.click('#f8Lane');
      const tx = Number(await pg.inputValue('#f8TxHz'));
      ok(tx >= 1450 && tx + 50 <= 2485, `clear spot between the signals (${tx} Hz)`);
      // Band conditions and Calendar are in the Digital screen's header (their tools row is hidden there), and go back.
      const where = () => pg.evaluate(() => ['#propPill', '#btnCal'].map((s) => { const e = document.querySelector<HTMLElement>(s)!; return `${e.parentElement!.className.split(' ')[0]}:${e.getBoundingClientRect().width > 0}:${e.style.order}`; }).join(' '));
      const inDigi = await where();
      ok(inDigi === 'f8head:true: f8head:true:', `Digital screen: Band conditions and Calendar in its header and showing (${inDigi})`);
      await pg.click('#opSwitch input[value=ssb]', { force: true }); await pg.waitForTimeout(500);
      const back = await where();
      ok(/^tools:true:\d+ tools:true:\d+$/.test(back), `Back from Digital: both in the tools row with their places (${back})`);
      await pg.context().close();
    }
    // ---- Not-worked grids hidden at a wide zoom: a small ? by Heard me (no note across the map) ----
    {
      const pg = await page({ ...READY, ft8Mode: false, pane: 'map', mapOpts: { spots: true, spotModes: 'filters', labels: false, grids: 'unworked', qsos: 'off', range: 0 } });
      await pg.waitForTimeout(800);
      const q = await pg.evaluate(() => ({ shown: !(document.getElementById('gridQ') as HTMLElement).hidden, note: getComputedStyle(document.getElementById('map')!, '::after').content }));
      ok(q.shown && (q.note === 'none' || q.note === 'normal' || q.note === ''), `grids hidden at this zoom: a ? by Heard me, no note over the map (${JSON.stringify(q)})`);
      await pg.hover('#gridQ');
      ok(await pg.isVisible('#gridQTip'), 'hovering the ? says why (zoom in to see the not-worked grids)');
      await pg.context().close();
    }
    // ---- Comes back as you left it: logbook filters, spot sort and search, the map; adding the logbook keeps the width ----
    {
      const pg = await page({ ...READY, ft8Mode: false, pane: 'map', layout: { order: {}, hidden: [], paneSide: 'right', paneWidth: 36, ft8Swap: false, wfHeight: 120 }, logView: { cols: ['time', 'call'], together: true, dualLog: false, dupBandMode: false, place: 'beside' } });
      await pg.click('#btnLogbook'); await pg.waitForTimeout(300);
      const lw = await pg.evaluate(() => JSON.parse(localStorage.getItem('ditdahdeck.settings.v1')!).layout.paneWidth);
      ok(lw === 36, `adding the logbook beside the map keeps the pane width (36%, now ${lw}%)`);
      await pg.evaluate(() => {
        for (const [id, v, ev] of [['lfBand', '20', 'change'], ['lfText', 'N0XYZ', 'input'], ['fCall', 'W7', 'input']]) {
          const e = document.getElementById(id) as HTMLInputElement; e.value = v; e.dispatchEvent(new Event(ev, { bubbles: true }));
        }
        (document.querySelector('[data-sort=call]') as HTMLElement).click();
      });
      await pg.click('#map .leaflet-control-zoom-in'); await pg.waitForTimeout(900);
      await pg.click('#btnHeard'); await pg.selectOption('#heardWin', '30'); await pg.waitForTimeout(400);
      const before = await pg.evaluate(() => JSON.parse(localStorage.getItem('ditdahdeck.view.v1') ?? '{}'));
      await pg.reload(); await pg.waitForTimeout(1500);
      ok(await pg.inputValue('#lfBand') === '20' && await pg.inputValue('#lfText') === 'N0XYZ', 'the logbook filters come back after a restart');
      ok(await pg.inputValue('#fCall') === 'W7' && before.spotSort?.key === 'call', 'the spot search and sort come back');
      const after = await pg.evaluate(() => JSON.parse(localStorage.getItem('ditdahdeck.view.v1') ?? '{}'));
      await pg.waitForTimeout(1200);
      ok(await pg.evaluate(() => document.getElementById('btnHeard')!.classList.contains('on')) && await pg.inputValue('#heardWin') === '30', `Heard me comes back on, with its 30-minute window (${JSON.stringify(after.heard)})`);
      ok(before.map?.z === 3 && after.map?.z === 3, `the map comes back where it was (zoom ${before.map?.z} → ${after.map?.z})`);
      await pg.click('#btnLogbook'); await pg.waitForTimeout(400); // the test puts the starting settings back on each load
      const shows = await pg.evaluate(() => ({ x: !(document.getElementById('lfClear') as HTMLElement).hidden, n: document.getElementById('btnLogFilt')?.textContent ?? '' }));
      ok(shows.x && /Filters \(2\)/.test(shows.n), `a filtered logbook says so: ✕ to clear, "${shows.n.trim()}" when the filters are folded away`);
      await pg.click('#btnSettings'); await pg.waitForTimeout(300);
      await pg.evaluate(() => document.querySelectorAll<HTMLButtonElement>('.snav button').forEach((b) => { if (/Display/.test(b.textContent ?? '')) b.click(); }));
      pg.once('dialog', (d) => void d.accept());
      await pg.click('#btnResetView'); await pg.waitForTimeout(600);
      ok(await pg.inputValue('#lfBand') === '' && await pg.inputValue('#fCall') === '', 'Reset layout clears the filters and search');
      await pg.context().close();
    }

    // ---- QRT ends the activation: no radio, no QSOs, nothing set up to spot ----
    {
      const pg = await page({ ...READY, activations: [{ sig: 'Tiles', ref: 'DM43cf' }] });
      await pg.click('#btnQrt');
      await pg.waitForSelector('#dlgQrt[open]');
      ok((await pg.textContent('#dlgQrt'))!.includes('End activation') && (await pg.isDisabled('#qrtSpot')), 'QRT asks End activation / Keep activating (spot box off when nothing can spot)');
      await pg.click('#dlgQrt [data-q=yes]');
      await pg.waitForTimeout(800);
      ok(await pg.evaluate(() => { const e = document.querySelector('#actStrip') as HTMLElement | null; return !e || e.hidden || e.offsetParent === null; }), 'QRT ends the activation without a radio or QSOs');
      await pg.context().close();
    }
    // ---- FT8 Hound mode: call above 1000 Hz, R+report where the Fox called, end at RR73 ----
    {
      const pg = await page({ ...READY, ft8Mode: true, ft8: { txHz: 500, hound: true, holdTx: false, power: undefined } });
      await pg.click('#btnDemo'); await pg.waitForTimeout(2500);
      const feed = async (decs: { msg: string; freq: number }[]) => {
        const slot = await pg.evaluate(() => Math.floor(Date.now() / 15000) * 15000);
        await pg.evaluate(([s, d]) => (window as unknown as { __ft8feed: (s: number, d: unknown) => void }).__ft8feed(s as number, d), [slot, decs.map((x) => ({ ...x, snr: -9, dt: 0.1 }))] as const);
        await pg.waitForTimeout(800);
      };
      ok(await pg.isChecked('#f8Hound'), 'Hound box ticked from settings');
      await feed([{ msg: 'CQ VP8PJ GD18', freq: 420 }]);
      await pg.evaluate(() => (document.querySelector('#f8List .f8row[data-msg="CQ VP8PJ GD18"]') as HTMLElement).click());
      await pg.waitForTimeout(800);
      // A power check may ask first: accept it if it does.
      await pg.evaluate(() => (document.querySelector('dialog[open] .primary, dialog[open] button[value="ok"]') as HTMLElement | null)?.click());
      const callHz = Number(await pg.inputValue('#f8TxHz'));
      ok(callHz >= 1000, `Hound calls above 1000 Hz (${callHz} Hz), not on the Fox (420 Hz)`);
      await feed([{ msg: 'K7STY VP8PJ -12', freq: 480 }]);
      ok(Number(await pg.inputValue('#f8TxHz')) === 480, `the Fox's report moves Tx to where it called (480 Hz)`);
      // While a transmission of the earlier message is under way the line shows "TX …"; the R+report follows it.
      await pg.waitForFunction(() => document.querySelector('#f8Qso')?.textContent?.includes('R-'), undefined, { timeout: 17_000 }).catch(() => undefined);
      ok((await pg.textContent('#f8Qso'))!.includes('R-'), `next: R+report (${(await pg.textContent('#f8Qso'))!.trim().slice(0, 80)})`);
      const before = Number(await pg.textContent('#logCount')) || 0;
      await feed([{ msg: 'K7STY RR73; W6CZ <VP8PJ> -10', freq: 480 }]);
      await pg.waitForTimeout(800);
      ok(Number(await pg.inputValue('#f8TxHz')) === callHz, `back to the calling frequency after RR73 (${await pg.inputValue('#f8TxHz')} Hz)`);
      ok(!(await pg.textContent('#f8Qso'))!.includes(' 73'), "no 73 after a Fox's RR73");
      await pg.waitForTimeout(700);
      const after = Number(await pg.textContent('#logCount')) || 0;
      ok(after === before + 1, `the Hound QSO is logged at RR73 (log ${before} → ${after})`);
      await pg.click('#f8Cq');
      ok((await pg.textContent('#flash').catch(() => ''))!.includes('Hound') || !(await pg.evaluate(() => document.querySelector('#f8Cq')!.classList.contains('cqon'))), 'CQ is refused in Hound mode');
      await pg.context().close();
    }
    // ---- Download US database (FCC): says it started, and a failure stays on screen (Dec 2026, Android) ----
    {
      const pg = await page({ ...READY });
      // As a string: esbuild would name the functions (__name), which the page doesn't have.
      await pg.evaluate(`(() => {
        const box = {};
        window.ditdahdeckNative = { buildFcc: () => new Promise((_r, j) => { box.j = j; }), onFccProgress: () => undefined };
        window.__fccBox = box;
        document.getElementById('btnOcFcc').hidden = false;
      })()`);
      pg.once('dialog', (d) => void d.accept());
      await pg.evaluate(() => (document.getElementById('btnOcFcc') as HTMLElement).click());
      await pg.waitForTimeout(200);
      const during = await pg.evaluate(() => ({ note: document.getElementById('ocNote')?.textContent ?? '', btn: document.getElementById('btnOcFcc')?.textContent ?? '' }));
      ok(/Connecting to the FCC/.test(during.note) && /Downloading/.test(during.btn), `the FCC download says it has started ("${during.note.slice(0, 40)}", "${during.btn}")`);
      await pg.evaluate("window.__fccBox.j(new Error('FCC download failed: HTTP 403'))");
      await pg.waitForTimeout(400);
      const after = await pg.evaluate(() => document.getElementById('ocNote')?.textContent ?? '');
      ok(/FCC download failed: .*HTTP 403/.test(after), `a failed FCC download keeps its reason on screen ("${after.slice(0, 60)}")`);
      await pg.context().close();
    }

    // ---- Menus stay on screen in a short window (Dec 2026: the Band activity filter menu ran off the bottom) ----
    {
      const pg = await page({ ...READY, ft8Mode: true });
      await pg.setViewportSize({ width: 1366, height: 600 }); await pg.waitForTimeout(400);
      await pg.evaluate(() => (document.getElementById('f8FiltBtn') as HTMLElement).scrollIntoView({ block: 'end' }));
      await pg.click('#f8FiltBtn'); await pg.waitForTimeout(300);
      const m = await pg.evaluate(() => { const r = document.getElementById('f8FiltMenu')!.getBoundingClientRect(); const el = document.getElementById('f8FiltMenu')!; return { top: r.top, bottom: r.bottom, vh: innerHeight, scrolls: el.scrollHeight > el.clientHeight + 1, overflow: getComputedStyle(el).overflowY }; });
      ok(m.top >= 0 && m.bottom <= m.vh && (!m.scrolls || m.overflow === 'auto'), `the Band activity filter menu fits a 600 px window (${Math.round(m.top)}–${Math.round(m.bottom)} of ${m.vh}${m.scrolls ? ', scrolls' : ''})`);
      await pg.context().close();
    }
    // ---- FT8: the station you're calling answers someone else → wait for their 73 / CQ, then call again ----
    {
      const pg = await page({ ...READY, ft8Mode: true, ft8: { txHz: 1500, holdTx: true, queueWhen: 'free', power: undefined } });
      await pg.click('#btnDemo'); await pg.waitForTimeout(2500);
      const feed = async (decs: { msg: string; freq: number }[]) => {
        const slot = await pg.evaluate(() => Math.floor(Date.now() / 15000) * 15000);
        await pg.evaluate(([s, d]) => (window as unknown as { __ft8feed: (s: number, d: unknown) => void }).__ft8feed(s as number, d), [slot, decs.map((x) => ({ ...x, snr: -9, dt: 0.1 }))] as const);
        await pg.waitForTimeout(600);
      };
      await feed([{ msg: 'CQ N0XYZ EM12', freq: 800 }]);
      await pg.evaluate(() => (document.querySelector('#f8List .f8row[data-msg="CQ N0XYZ EM12"]') as HTMLElement).click());
      await pg.waitForTimeout(600);
      await pg.evaluate(() => (document.querySelector('dialog[open] .primary, dialog[open] button[value="ok"]') as HTMLElement | null)?.click());
      await feed([{ msg: 'W1ABC N0XYZ -05', freq: 800 }]);
      // While a transmission already under way finishes, the line shows "TX …"; then it says it's waiting.
      await pg.waitForFunction(() => /Waiting for N0XYZ/.test(document.querySelector('#f8Qso')?.textContent ?? ''), undefined, { timeout: 17_000 }).catch(() => undefined);
      ok(/Waiting for N0XYZ: working W1ABC/.test((await pg.textContent('#f8Qso')) ?? ''), `calling a station that answers someone else waits (${((await pg.textContent('#f8Qso')) ?? '').trim().slice(0, 70)})`);
      ok(/N0XYZ is working W1ABC/.test((await pg.textContent('#f8Mine')) ?? ''), 'My activity says why it stopped calling');
      await feed([{ msg: 'W1ABC N0XYZ RR73', freq: 800 }]);
      ok(/N0XYZ is free: calling again/.test((await pg.textContent('#f8Mine')) ?? '') && !/Waiting for/.test((await pg.textContent('#f8Qso')) ?? ''), 'their RR73 ends the wait: calling again');
      await pg.context().close();
    }
    // ---- Outside your privileges: a US Technician pressing CQ on 20 m FT8 is asked first ----
    {
      const pg = await page({ ...READY, ft8Mode: true, licence: 'tech' });
      await pg.click('#btnDemo'); await pg.waitForTimeout(2500);
      let asked = '';
      pg.once('dialog', (d) => { asked = d.message(); void d.dismiss(); });
      await pg.click('#f8Cq'); await pg.waitForTimeout(1500);
      ok(/US Technician has no privileges on 20 m/.test(asked) && /Transmit anyway/.test(asked), `outside your privileges asks first ("${asked.split('\n')[0]}")`);
      ok(/Not transmitting/.test((await pg.textContent('#logHint')) ?? ''), 'saying no doesn\'t transmit');
      await pg.context().close();
    }
    // ---- SSB / CW / Digital switch, and Activate's Log / Nearby tabs ----
    {
      const pg = await page({ ...READY, ft8Mode: false, activations: [{ sig: 'POTA', ref: 'US-4432' }] });
      await pg.route('**/spothole.app/api/v3/refs**', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify([{ activity: 'SOTA', id: 'W7A/MN-001', name: 'Flatiron', latitude: 33.25, longitude: -111.77 }, { activity: 'POTA', id: 'US-4432', name: 'Lost Dutchman State Park', latitude: 33.22, longitude: -111.80 }]) }));
      await pg.click('#btnDemo'); await pg.waitForTimeout(1500);
      ok(await pg.isVisible('#opSwitch') && await pg.isChecked('#opSwitch input[value=ssb]'), 'the SSB / CW / Digital switch shows where you are (SSB)');
      await pg.click('#opSwitch label:has(input[value=cw])'); await pg.waitForTimeout(1500);
      ok(await pg.isChecked('#opSwitch input[value=cw]') && await pg.inputValue('#opMode') === 'cw' && /CW/.test(await pg.inputValue('#rigMode')), `one click on CW switches (radio ${await pg.inputValue('#rigMode')})`);
      await pg.keyboard.press('ArrowDown'); await pg.waitForTimeout(1800);
      ok(await pg.isVisible('#ft8View') && await pg.isChecked('#opSwitch input[value=digi]'), 'arrow keys move the switch on (Digital)');
      await pg.click('#opSwitch label:has(input[value=ssb])'); await pg.waitForTimeout(1200);
      await pg.evaluate("document.getElementById('btnAct').click()"); await pg.waitForTimeout(600);
      ok(await pg.isVisible('#avBody') && !(await pg.isVisible('#avNear')), 'Activate opens on the Log tab');
      await pg.click('#avTabNear'); await pg.waitForTimeout(1500);
      const near = (await pg.textContent('#avNearList')) ?? '';
      ok(/Flatiron/.test(near) && /Lost Dutchman/.test(near) && /✓ Activating/.test(near), `Nearby lists what's around (by the grid at first), the current one marked (${near.slice(0, 80)})`);
      await pg.click('#avNearList .nref:has-text("Flatiron") [data-nact=add]'); await pg.waitForTimeout(600);
      const acts = await pg.evaluate(() => JSON.parse(localStorage.getItem('ditdahdeck.settings.v1')!).activations.map((a: { ref: string }) => a.ref).join('+'));
      const curTxt = (await pg.textContent('#avNearCur')) ?? '';
      ok(acts === 'US-4432+W7A/MN-001' && await pg.isVisible('#avNear') && /US-4432/.test(curTxt) && /W7A\/MN-001/.test(curTxt), `+ Add adds it, stays on Nearby and lists both (${acts})`);
      await pg.click('#avNearCur [data-nrm="0"]'); await pg.waitForTimeout(400);
      const acts2 = await pg.evaluate(() => JSON.parse(localStorage.getItem('ditdahdeck.settings.v1')!).activations.map((a: { ref: string }) => a.ref).join('+'));
      ok(acts2 === 'W7A/MN-001', `✕ takes one off (${acts2})`);
      // Selected tab: readable text on the highlight, whatever colour it is.
      const ink = await pg.evaluate(() => getComputedStyle(document.getElementById('avTabNear')!).color);
      ok(ink === 'rgb(13, 18, 23)' || ink === 'rgb(255, 255, 255)', `the selected tab's text is black or white (${ink})`);
      await pg.click('#avTabPlan'); await pg.waitForTimeout(1500);
      ok(await pg.evaluate(() => { const d = document.querySelector('#avPlanHost > dialog') as HTMLDialogElement | null; return !!d && d.open && getComputedStyle(d).position === 'static'; }), 'Schedules opens inside its tab (not a window)');
      await pg.click('#avTabTrip'); await pg.waitForTimeout(1500);
      ok(await pg.evaluate(() => { const d = document.querySelector('#avTripHost > dialog') as HTMLDialogElement | null; return !!d && d.open && (document.getElementById('avTripHost') as HTMLElement).getBoundingClientRect().height > 300; }), 'Trips opens inside its tab');
      await pg.click('#tpProgLbl'); await pg.waitForTimeout(200);
      const tpBox = await pg.evaluate(() => { const l = document.querySelector('.tpproglist') as HTMLElement; const r = l.getBoundingClientRect(); return { n: l.querySelectorAll('[data-tpprog]').length, w: r.width, h: r.height }; });
      ok(tpBox.n >= 14 && tpBox.h > 100, `Trips: the programs list opens with every program (${tpBox.n})`);
      await pg.click('#tpProgNone');
      ok((await pg.textContent('#tpProgLbl'))?.trim() === 'No programs', 'Deselect all clears them');
      await pg.click('.tpproglist [data-tpprog="WLOTA"]'); await pg.click('.tpproglist [data-tpprog="POTA"]');
      ok((await pg.textContent('#tpProgLbl'))?.trim() === 'POTA, WLOTA', 'picking two names them on the button');
      await pg.click('#tpProgAll');
      ok((await pg.textContent('#tpProgLbl'))?.trim() === 'All programs', 'Select all picks every one');
      await pg.click('#tpProgLbl');
      // Several travel days: Add stop turns the To into a night and starts the next row from it.
      await pg.fill('#tpTo', 'DM79');
      await pg.click('#tpAddGo'); await pg.waitForTimeout(300);
      const goRows = await pg.evaluate(() => ({ n: document.querySelectorAll('#tpGoRows .tprow').length, from2: (document.querySelector('#tpGoExtra .tpfromtxt') as HTMLElement)?.textContent, toIn2: !!document.querySelector('#tpGoExtra #tpTo'), first: (document.querySelector('#tpGoTo0 input') as HTMLInputElement)?.value, empty: (document.getElementById('tpTo') as HTMLInputElement).value }));
      ok(goRows.n === 2 && goRows.from2 === 'DM79' && goRows.toIn2 && goRows.first === 'DM79' && goRows.empty === '', `Trips: Add stop adds a day that starts where the first ends (${JSON.stringify(goRows)})`);
      ok(await pg.isVisible('#tpGoExtra [data-tpnday]') && await pg.isVisible('#tpGoExtra [data-tpntime]'), 'and the new day has its own leaving date and time');
      await pg.click('#tpAddBack'); await pg.waitForTimeout(200);
      ok(await pg.isVisible('#tpBackRows [data-tpnnew]'), 'Coming back: Add stop gives a row for where that day ends');
      await pg.click('#tpGoExtra [data-tpnrm]'); await pg.click('[data-tpnpendrm]'); await pg.waitForTimeout(300);
      ok(await pg.evaluate(() => document.querySelectorAll('#tpGoRows .tprow').length === 1 && !!document.querySelector('#tpGoTo0 #tpTo')), '✕ takes a stop off again');
      await pg.click('#avTabLog'); await pg.waitForTimeout(300);
      ok(!(await pg.isVisible('#btnNearMe')), '"What can I activate here?" is gone from the Log tab (Nearby does it)');
      await pg.reload(); await pg.waitForTimeout(1500);
      await pg.click('#btnDemo').catch(() => undefined); await pg.waitForTimeout(800);
      await pg.evaluate("document.getElementById('btnAct').click()"); await pg.waitForTimeout(600);
      ok(await pg.isVisible('#avBody'), 'the tab you were on comes back (Log)');
      await pg.context().close();
    }
    // ---- Default TX power: used when the radio's can't be read; the radio's reading wins ----
    {
      const pg = await page({ ...READY, defaultPowerW: 10, activations: [{ sig: 'POTA', ref: 'US-4432' }] });
      await pg.evaluate("document.getElementById('btnAct').click()"); await pg.waitForTimeout(800);
      ok(await pg.inputValue('#avForm [data-f=power]') === '10', `no radio: Activate's TX power is the default (${await pg.inputValue('#avForm [data-f=power]')})`);
      await pg.click('#btnDemo').catch(() => undefined); await pg.waitForTimeout(7000);
      ok(await pg.inputValue('#avForm [data-f=power]') === '50', `radio connected: the radio's power (${await pg.inputValue('#avForm [data-f=power]')})`);
      await pg.context().close();
    }
    // ---- Activate: the call is spotted activating something → Use spot fills their programs; several programs ----
    {
      const pg = await page({ ...READY, activations: [{ sig: 'POTA', ref: 'US-4432' }] });
      await pg.evaluate(`window.__setSpots([{ id: 't1', call: 'N0XYZ', freqHz: 14062000, mode: 'CW', sig: 'POTA', sigs: ['POTA', 'WWFF'], time: Date.now(), source: 'test',
        refs: [{ id: 'US-0001', name: 'Test Park', sig: 'POTA' }, { id: 'US-0002', sig: 'POTA' }, { id: 'KFF-0001', sig: 'WWFF' }] }])`);
      await pg.evaluate("document.getElementById('btnAct').click()"); await pg.waitForTimeout(600);
      await pg.fill('#avAdd', 'N0XYZ'); await pg.press('#avAdd', 'Enter'); await pg.waitForTimeout(700);
      ok(/On the air: POTA US-0001 Test Park/.test(await pg.textContent('#avForm [data-info]') ?? ''), `the spot is offered (${(await pg.textContent('#avForm [data-info]'))?.trim()})`);
      await pg.click('#avForm [data-usespot]'); await pg.waitForTimeout(300);
      const rows = async () => pg.evaluate("[...document.querySelectorAll('#avForm .qfactrow')].map((r) => r.querySelector('select').value + ' ' + r.querySelector('input').value).join(' | ')");
      ok(await rows() === 'POTA US-0001, US-0002 | WWFF KFF-0001', `Use spot: one row per program (${await rows()})`);
      ok(/in this QSO/.test(await pg.textContent('#avForm [data-info]') ?? ''), 'the offer turns into ✓ in this QSO');
      // Add a third program by hand, then remove it.
      await pg.click('#avForm [data-actadd]'); await pg.waitForTimeout(200);
      ok(await pg.locator('#avForm .qfactrow').count() === 3, '+ Program adds a row');
      await pg.click('#avForm [data-actrm="2"]'); await pg.waitForTimeout(200);
      ok(await pg.locator('#avForm .qfactrow').count() === 2, '✕ removes it');
      // Clearing the call clears their programs and references; so does another call after Use spot.
      await pg.fill('#avForm [data-f=call]', ''); await pg.waitForTimeout(300);
      ok(await rows() === ' ', `clearing the call clears their programs (${JSON.stringify(await rows())})`);
      await pg.fill('#avForm [data-f=call]', 'N0XYZ'); await pg.waitForTimeout(700);
      await pg.click('#avForm [data-usespot]'); await pg.waitForTimeout(300);
      await pg.fill('#avForm [data-f=call]', 'N0ABC'); await pg.waitForTimeout(300);
      ok(await rows() === ' ', `another call clears references that came from the spot (${JSON.stringify(await rows())})`);
      await pg.fill('#avForm [data-f=call]', 'N0XYZ'); await pg.waitForTimeout(700);
      await pg.click('#avForm [data-usespot]'); await pg.waitForTimeout(300);
      await pg.click('#avLog'); await pg.waitForTimeout(800);
      ok(/US-0001,US-0002,KFF-0001/.test(await pg.textContent('#avRecent') ?? ''), `logged with every reference (${(await pg.textContent('#avRecent'))?.replace(/\s+/g, ' ').slice(0, 160)})`);
      // Opening the logged QSO again shows the two programs as two rows.
      await pg.click('#avList .avitem.logged'); await pg.waitForTimeout(500);
      ok(await rows() === 'POTA US-0001, US-0002 | WWFF KFF-0001', `the logged QSO keeps one row per program (${await rows()})`);
      await pg.context().close();
    }
    // ---- Radio profiles: switch inside Settings; Default TX power and Ask above are per profile ----
    {
      const prof = (name: string, rig: string, d: number, w: number) => ({ name, rig, baudRate: 38400, stopBits: 2, cwSlot: 1, ft8Input: '', ft8Output: '', ft8Level: 0.5, cqMod: '', vkSource: 'auto', defaultPowerW: d, powerWarnW: w });
      const pg = await page({ ...READY, rig: 'ft710', activeProfile: 'Home', defaultPowerW: 100, powerWarnW: 50, profiles: [prof('Home', 'ft710', 100, 50), prof('QMX', 'qmx', 5, 0)] });
      await pg.click('#btnSettings'); await pg.click('.snav [data-page=radio]'); await pg.waitForTimeout(300);
      ok(await pg.isVisible('#sProfPick') && await pg.inputValue('#sProfPick') === 'Home', 'Settings → Radio shows the profile in use');
      await pg.selectOption('#sProfPick', 'QMX'); await pg.waitForTimeout(600);
      ok(await pg.isVisible('#dlgSettings') && await pg.inputValue('#sPwrDefault') === '5' && await pg.inputValue('#sPwrWarn') === '', `switching in Settings stays open and shows QMX's powers (${await pg.inputValue('#sPwrDefault')}/${await pg.inputValue('#sPwrWarn')})`);
      ok(await pg.inputValue('#sRig') === 'qmx' && await pg.inputValue('#profSel') === 'QMX', `the radio and the bar's profile menu follow (${await pg.inputValue('#sRig')})`);
      await pg.fill('#sPwrDefault', '4'); await pg.waitForTimeout(600);
      await pg.selectOption('#sProfPick', 'Home'); await pg.waitForTimeout(600);
      ok(await pg.inputValue('#sPwrDefault') === '100' && await pg.inputValue('#sPwrWarn') === '50', `Home's powers come back (${await pg.inputValue('#sPwrDefault')}/${await pg.inputValue('#sPwrWarn')})`);
      await pg.selectOption('#sProfPick', 'QMX'); await pg.waitForTimeout(600);
      ok(await pg.inputValue('#sPwrDefault') === '4', `a change to QMX's default power stayed with QMX (${await pg.inputValue('#sPwrDefault')})`);
      await pg.context().close();
    }
    // ---- Dec 30 batch: type a frequency in place; privileges beside the frequency and on spots; modes per radio ----
    {
      const pg = await page({ ...READY, licence: 'general', spots: { sigs: [], includeDx: true, currentBandOnly: false, modes: [], maxAgeMin: 60, hideQrt: true, hide: { worked: false, workedScope: 'bandToday', refs: false, grids: false, dxOnly: false, eventsOnly: false, watchOnly: false }, refreshSec: 60, maxDist: 0, rigBandsOnly: false } });
      await pg.click('#btnDemo'); await pg.waitForTimeout(2500);
      await pg.click('#freq'); await pg.waitForTimeout(200);
      ok(await pg.isVisible('.freqedit'), 'clicking the frequency opens a box to type one');
      await pg.fill('.freqedit', '14010'); await pg.press('.freqedit', 'Enter'); await pg.waitForTimeout(1500);
      const fq = (await pg.textContent('#freq'))!.replace(/\D/g, '');
      ok(/^0?14010/.test(fq), `typed 14010 kHz tunes there (${fq})`);
      ok(await pg.isVisible('#privMark'), `outside a General's phone/data privileges: marked beside the frequency (${await pg.getAttribute('#privMark', 'title')})`);
      await pg.click('#freq'); await pg.fill('.freqedit', '14.074'); await pg.press('.freqedit', 'Escape'); await pg.waitForTimeout(600);
      ok(!(await pg.isVisible('.freqedit')) && /^0?14010/.test((await pg.textContent('#freq'))!.replace(/\D/g, '')), 'Esc leaves the frequency as it was');
      // Scrolling over a digit: a trackpad swipe (40 small events) moves a few steps, not 40 (Mac review, Dec 2026).
      {
        const khz = () => pg.evaluate(() => Number((document.getElementById('freq')!.textContent ?? '').replace(/\D/g, '')) / 1000);
        const before = await khz();
        await pg.evaluate(() => { for (let i = 0; i < 40; i++) document.querySelector<HTMLElement>('#freq .d[data-place="1000"]')!.dispatchEvent(new WheelEvent('wheel', { deltaY: -3, deltaMode: 0, bubbles: true, cancelable: true })); }); // (the digits are redrawn as it tunes)
        await pg.waitForTimeout(1500);
        const moved = Math.round(await khz() - before);
        ok(moved >= 3 && moved <= 5, `a trackpad swipe over the kHz digit tunes a few kHz, not 40 (${moved} kHz)`);
        const b2 = await khz();
        await pg.evaluate(() => { const d = document.querySelector<HTMLElement>('#freq .d[data-place="1000"]')!; d.dispatchEvent(new WheelEvent('wheel', { deltaY: 3, deltaMode: 1, bubbles: true, cancelable: true })); });
        await pg.waitForTimeout(1200);
        ok(Math.round(b2 - (await khz())) === 1, 'and a mouse-wheel notch tunes one step');
      }
      // Spots outside your privileges: faded with the reason; Spot Filters → Hide leaves them out.
      await pg.evaluate(`window.__setSpots([{ id: 'p1', call: 'N0CW', freqHz: 14020000, mode: 'CW', sig: 'DX', sigs: ['DX'], refs: [], time: Date.now(), source: 'test', comment: '' },
        { id: 'p2', call: 'N0FT', freqHz: 14074000, mode: 'FT8', sig: 'DX', sigs: ['DX'], refs: [], time: Date.now(), source: 'test', comment: '' }])`);
      await pg.waitForTimeout(400);
      ok(await pg.locator('#spotRows tr.nopriv').count() === 1 && /General/.test(await pg.getAttribute('#spotRows tr.nopriv', 'title') ?? ''), 'a CW spot on 14.020 is faded for a General, with the reason');
      await pg.click('#btnSf'); await pg.click('#sfMenu [data-sf=privHide]'); await pg.waitForTimeout(300);
      ok(await pg.locator('#spotRows tr[data-spot]').count() === 1, 'Hide → Spots outside my privileges leaves it out');
      await pg.context().close();
    }
    {
      const pg = await page({ ...READY, rig: 'qmx' });
      const opt = async (v: string) => pg.evaluate(`(() => { const s = document.getElementById('f8Mode'); s.dispatchEvent(new Event('focus')); const o = [...s.options].find((x) => x.value === '${v}'); return { off: o.disabled, title: o.title }; })()`) as Promise<{ off: boolean; title: string }>;
      ok((await opt('PSK31')).off && /one tone/.test((await opt('PSK31')).title) && !(await opt('RTTY')).off, 'QMX: PSK greyed out in the Digital mode menu, RTTY not');
      await pg.context().close();
    }
    // ---- More than one logbook; program info; FT8 waterfall zoom ----
    {
      const pg = await page({ ...READY, logbooks: [{ id: 'lb1', name: 'Park day', basis: 'day', date: '2026-12-30' }], activeBook: 'lb1' });
      await pg.click('#btnDemo'); await pg.waitForTimeout(1200);
      await pg.fill('#qCall', 'N0XYZ'); await pg.click('#btnLog'); await pg.waitForTimeout(400);
      const saved = await pg.evaluate("JSON.parse(localStorage.getItem('ditdahdeck.log.v1') ?? '[]')") as { call: string; book?: string; myRig?: string }[];
      ok(saved[0]?.book === 'lb1', `a new QSO goes into the logbook being logged into (${saved[0]?.book})`);
      ok(!!saved[0]?.myRig, `and carries the rig (MY_RIG ${saved[0]?.myRig})`);
      await pg.click('#btnLogbook'); await pg.waitForTimeout(400);
      ok((await pg.textContent('#logList'))!.includes('N0XYZ'), 'it shows in that logbook');
      ok(/^Logbook/.test(((await pg.textContent('.lbbar label')) ?? '').trim()) && !(await pg.isVisible('.lbbar #btnLbManage')), 'The bar says Logbook; Logbooks… is in the ⋯ menu');
      ok(!(await pg.$('#lfSrc')), 'The logbook filter replaces the All logs / DitDahDeck log / Imported chooser');
      if (!(await pg.isVisible('#lbView'))) { await pg.click('#btnLogFilt'); await pg.waitForTimeout(200); }
      await pg.selectOption('#lbView', ''); await pg.waitForTimeout(300);
      ok(!(await pg.textContent('#logList'))!.includes('N0XYZ'), 'not in the main logbook');
      await pg.selectOption('#lbView', '@all'); await pg.waitForTimeout(300);
      ok((await pg.textContent('#logList'))!.includes('N0XYZ'), 'All logbooks shows it');
      // Logbooks… (⋯ menu): pick one from the list, then rename or delete it.
      await pg.evaluate("document.querySelector('#btnLbManage').click()"); await pg.waitForTimeout(300);
      ok(await pg.isVisible('dialog.lbdlg .lbPick') && (await pg.$$('dialog.lbdlg .lbRename')).length === 1, 'Logbooks…: one list to pick from, then its name and Delete');
      await pg.selectOption('dialog.lbdlg .lbPick', 'lb1'); await pg.waitForTimeout(200);
      await pg.fill('dialog.lbdlg .lbRename', 'Park day 2'); await pg.press('dialog.lbdlg .lbRename', 'Tab'); await pg.waitForTimeout(200);
      ok((await pg.evaluate("JSON.parse(localStorage.getItem('ditdahdeck.settings.v1')).logbooks[0].name")) === 'Park day 2', 'renamed the one picked');
      await pg.click('dialog.lbdlg button[value=ok]'); await pg.waitForTimeout(200);
      await pg.check('#logSelAll'); await pg.waitForTimeout(200);
      await pg.evaluate("document.querySelector('#btnSelBook').click()"); await pg.waitForTimeout(200);
      await pg.selectOption('dialog.lbdlg .lbTo', ''); await pg.click('dialog.lbdlg button[value=ok]'); await pg.waitForTimeout(400);
      const moved = await pg.evaluate("JSON.parse(localStorage.getItem('ditdahdeck.log.v1') ?? '[]')") as { book?: string }[];
      ok(moved.every((q) => !q.book), 'Move selected to logbook → Main logbook');
      // Program information from the Activate page's ⓘ.
      await pg.evaluate("document.getElementById('btnAct').click()"); await pg.waitForTimeout(500);
      await pg.evaluate("document.getElementById('btnAddAct').click()"); await pg.waitForTimeout(300);
      await pg.click('#actRows .actpi'); await pg.waitForTimeout(200);
      ok(await pg.isVisible('#dlgProgInfo') && /Parks on the Air|Summits/.test(await pg.textContent('#dlgProgInfo') ?? ''), 'ⓘ opens the program information window');
      await pg.click('#dlgProgInfo [data-close]');
      await pg.context().close();
    }
    // ---- Band lists for your region: a Region 1 grid leaves 1.25 m out of the band picker ----
    {
      const pg = await page({ ...READY, myGrid: 'IO91wm' });
      const has = async () => pg.evaluate(() => [...document.querySelectorAll('#rigBand option')].map((o) => (o as HTMLOptionElement).value));
      ok(!(await has()).includes('1.25') && (await has()).includes('40'), `Region 1 band picker has no 1.25 m (${(await has()).join(',')})`);
      await pg.context().close();
    }
    // ---- FT8: while waiting for a busy station, work the next one in line; the busy one goes back to the front ----
    {
      const pg = await page({ ...READY, ft8Mode: true, ft8: { txHz: 1500, holdTx: true, queueWhen: 'free', queueCallers: true } });
      await pg.click('#btnDemo'); await pg.waitForTimeout(2500);
      const feed = async (decs: { msg: string; freq: number }[]) => {
        const slot = await pg.evaluate(() => Math.floor(Date.now() / 15000) * 15000);
        await pg.evaluate(([s, d]) => (window as unknown as { __ft8feed: (s: number, d: unknown) => void }).__ft8feed(s as number, d), [slot, decs.map((x) => ({ ...x, snr: -9, dt: 0.1 }))] as const);
        await pg.waitForTimeout(600);
      };
      await feed([{ msg: 'CQ N0XYZ EM12', freq: 800 }]);
      await pg.evaluate(() => (document.querySelector('#f8List .f8row[data-msg="CQ N0XYZ EM12"]') as HTMLElement).click());
      await pg.waitForTimeout(600);
      await pg.evaluate(() => (document.querySelector('dialog[open] .primary, dialog[open] button[value="ok"]') as HTMLElement | null)?.click());
      // Someone else calls us (they go in the line), then N0XYZ answers someone else.
      await feed([{ msg: 'K7STY N0ABC EM10', freq: 1200 }, { msg: 'W1ABC N0XYZ -05', freq: 800 }]);
      await pg.waitForFunction(() => /working N0ABC meanwhile/.test(document.querySelector('#f8Mine')?.textContent ?? ''), undefined, { timeout: 32_000 }).catch(() => undefined);
      const mine = (await pg.textContent('#f8Mine')) ?? '';
      ok(/N0XYZ is busy with W1ABC: working N0ABC meanwhile, back to N0XYZ after/.test(mine), `a busy station: the next one in line is worked meanwhile (${mine.slice(-90)})`);
      const q = await pg.evaluate(() => [...document.querySelectorAll('#f8Queue .qchip')].map((c) => `${c.textContent?.trim().split(' ')[0]}${c.classList.contains('busy') ? ':busy' : ''}`));
      ok(q[0] === 'N0XYZ:busy', `the busy station waits at the front of the line, marked busy (${q.join(', ')})`);
      await pg.context().close();
    }
    // ---- JS8: a generated cycle through the app's decoder worker ----
    {
      const pg = await page({ ...READY, ft8: { js8: { submode: 'Normal', txHz: 1000, autoReply: true } } });
      await pg.click('#btnDemo'); await pg.waitForTimeout(1200);
      await pg.selectOption('#opMode', 'digi'); await pg.waitForTimeout(800);
      await pg.selectOption('#f8Mode', 'JS8'); await pg.waitForTimeout(600);
      ok(await pg.isVisible('#js8Act') && await pg.isVisible('#js8Text'), 'JS8: band activity and message line shown');
      ok(await pg.isVisible('#wfLookBtn') && !(await pg.isVisible('#f8LookBtn')), 'JS8: one waterfall look button (the one by the waterfall)');
      await pg.click('#wfZoomIn'); await pg.click('#wfLookBtn');
      ok(await pg.inputValue('#wfZoom') === '2' && await pg.isChecked('#wfCentre'), 'JS8: + zooms the waterfall in (remembered in the look menu), centring on by default');
      await pg.click('#wfZoomOut'); await pg.keyboard.press('Escape'); await pg.click('#js8Text');
      const f = buildMessageFrames({ mycall: 'G4ABC', mygrid: 'IO91', text: 'K7STY SNR?', submode: 0 })[0];
      const x = new Float32Array(15 * 12000);
      let seed = 7;
      for (let i = 0; i < x.length; i++) { seed = (seed * 1103515245 + 12345) & 0x7fffffff; x[i] = 0.02 * (seed / 0x7fffffff - 0.5); }
      const sig = js8Audio(js8Encode(f.type, f.frame, COSTAS.original), JS8_SUBMODES.Normal, 1500, 12000, 0.03);
      for (let i = 0; i < sig.length; i++) x[6000 + i] += sig[i];
      await pg.evaluate((a) => (window as unknown as { __js8feed: (s: Float32Array) => Promise<void> }).__js8feed(Float32Array.from(a)), Array.from(x));
      let got = false;
      for (let i = 0; i < 20 && !got; i++) { await pg.waitForTimeout(500); got = (await pg.textContent('#js8Act'))!.includes('G4ABC: K7STY SNR?'); }
      ok(got, 'JS8 decodes a directed message');
      ok(await pg.isVisible('#js8Act .js8line.me'), 'JS8: a message to me is highlighted');
      let auto = false;
      for (let i = 0; i < 10 && !auto; i++) { await pg.waitForTimeout(300); auto = /\(auto\) K7STY: G4ABC SNR [+-]\d\d/.test((await pg.textContent('#js8Act'))!); }
      ok(auto && await pg.isVisible('#js8Auto'), 'JS8: SNR? to me is answered automatically (when turned on)');
      // By time: every message in the order heard (the auto-reply after the message it answers), remembered.
      await pg.selectOption('#js8Order', 'time'); await pg.waitForTimeout(200);
      const order = await pg.evaluate("[...document.querySelectorAll('#js8Act .js8line .t')].map((e) => e.textContent)");
      const iq = (order as string[]).findIndex((t) => t.includes('G4ABC: K7STY SNR?')), ia = (order as string[]).findIndex((t) => /\(auto\)/.test(t));
      ok(iq >= 0 && ia > iq, `JS8 Band activity by time: oldest first (${JSON.stringify(order)})`);
      await pg.click('#js8Stop');
      await pg.click('#js8Calls [data-call="G4ABC"]');
      ok(await pg.inputValue('#js8To') === 'G4ABC' && await pg.inputValue('#qCall') === 'G4ABC', 'JS8: clicking a call heard picks it to send to and logs it');
      await pg.click('#js8Log');
      ok(await pg.inputValue('#qMode') === 'JS8' && /^[+-]\d\d$/.test(await pg.inputValue('#qSent')), 'JS8: Log fills the log bar with mode and the report sent');
      await pg.context().close();
    }
    // ---- Digital screen: modes, RTTY decode, resizing ----
    {
      const pg = await page(READY);
      await pg.click('#btnDemo'); await pg.waitForTimeout(1200);
      await pg.selectOption('#opMode', 'digi'); await pg.waitForTimeout(800);
      const modes = await pg.$$eval('#f8Mode option', (o) => o.map((x) => (x as HTMLOptionElement).value).join(','));
      ok(modes === 'FT8,FT4,MSK144,Q65,PSK31,PSK63,PSK125,RTTY,OLIVIA,MFSK,HELL,FLDIGI,JS8,WSPR,SSTV', `mode menu: ${modes}`);
      await pg.selectOption('#f8Mode', 'MSK144'); await pg.waitForTimeout(500);
      const mskBands = await pg.$$eval('#f8Band option', (o) => o.map((x) => x.textContent).join('|'));
      ok(/6m · 50\.26/.test(mskBands), `MSK144: its frequencies in the band menu (${mskBands})`);
      ok(await pg.isVisible('.f8cols'), 'MSK144 uses the FT8 screen (Band activity, the sequencer)');
      const txl = await pg.evaluate(() => (document.getElementById('f8TxLine') as HTMLElement).style.left);
      ok(Math.abs(parseFloat(txl) - 50) < 1, `MSK144: the transmit line sits at 1500 Hz, the middle of the 3 kHz (${txl})`);
      await pg.selectOption('#f8Mode', 'Q65'); await pg.waitForTimeout(500);
      const q65Bands = await pg.$$eval('#f8Band option', (o) => o.map((x) => x.textContent).join('|'));
      ok(/6m · 50\.275/.test(q65Bands) && await pg.isVisible('#f8Q65') && await pg.inputValue('#f8Q65') === '30A', `Q65: its frequencies, and the period/spacing menu at 30A (${q65Bands})`);
      await pg.selectOption('#f8Q65', '60A'); await pg.waitForTimeout(200);
      const self = await pg.evaluate('window.__wsjtSelfTest()') as { q65: string[]; msk: string[] };
      ok(self.q65.includes('CQ K7STY DM43') && self.msk.includes('CQ K7STY DM43'), `Q65 (WebAssembly codec) and MSK144 encode and decode in the browser (${JSON.stringify(self)})`);
      ok(/even minutes/.test(await pg.$eval('#f8Even', (s) => (s as HTMLSelectElement).options[0].text)), 'Q65-60A: Tx 1st is on even minutes');
      await pg.selectOption('#f8Mode', 'RTTY'); await pg.waitForTimeout(600);
      ok(await pg.evaluate(() => document.querySelector('#wfStrip')!.parentElement!.id === 'ft8View'), 'RTTY runs inside the Digital screen');
      ok(!(await pg.isVisible('.f8cols')) && await pg.isVisible('#rtShift'), 'FT8 parts hidden, RTTY controls shown');
      ok(await pg.isVisible('.logbar'), 'log bar shown for RTTY');
      const box = (await pg.$('#wfCanvas'))!; const bb = (await box.boundingBox())!;
      // The receiver starts at 1000 Hz and the strip keeps it in the middle (centring on by default): click there.
      await pg.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2);
      // Up to 30 s: the generated audio loops, and a busy machine can miss the first pass.
      let heard = false;
      for (let i = 0; i < 30 && !heard; i++) { await pg.waitForTimeout(1000); heard = (await pg.textContent('#pskRx'))!.includes('DE W7RTY'); }
      ok(heard, 'RTTY decodes');
      // Drag the waterfall border down 60 px, let go, keep moving: the size must stop changing.
      const sp = (await (await pg.$('#wfStrip > .sp-top'))!.boundingBox())!;
      const h0 = bb.height;
      await pg.mouse.move(sp.x + 300, sp.y + 4); await pg.mouse.down(); await pg.mouse.move(sp.x + 300, sp.y + 64, { steps: 6 }); await pg.mouse.up();
      const h1 = (await box.boundingBox())!.height;
      await pg.mouse.move(sp.x + 300, sp.y + 220, { steps: 6 });
      const h2 = (await box.boundingBox())!.height;
      ok(Math.abs(h1 - h0 - 60) < 4 && h2 === h1, `resize follows the drag and stops on release (${h0} → ${h1} → ${h2})`);
      // WSPR: starts zoomed in on its 200 Hz window, centred on the transmit offset; a click there moves it.
      await pg.selectOption('#f8Mode', 'WSPR'); await pg.waitForTimeout(600);
      await pg.click('#wfLookBtn');
      ok(await pg.inputValue('#wfZoom') === '8', `WSPR starts zoomed in on its window (zoom ${await pg.inputValue('#wfZoom')})`);
      await pg.click('#wsprRx');
      const wb = (await (await pg.$('#wfCanvas'))!.boundingBox())!;
      await pg.mouse.click(wb.x + wb.width * 0.75, wb.y + wb.height / 2);
      const wHz = Number(await pg.inputValue('#wsprHz'));
      ok(wHz > 1560 && wHz < 1620 && wHz <= 1600, `WSPR: clicking the waterfall sets the transmit offset (${wHz} Hz)`);
      await pg.mouse.click(wb.x + 4, wb.y + wb.height / 2);
      ok(Number(await pg.inputValue('#wsprHz')) >= 1400, `WSPR: a click outside the window stays inside 1400–1600 (${await pg.inputValue('#wsprHz')})`);
      await pg.selectOption('#f8Mode', 'RTTY'); await pg.waitForTimeout(400); await pg.click('#wfLookBtn');
      ok(await pg.inputValue('#wfZoom') === '1', 'each mode keeps its own zoom (RTTY back to the whole span)');
      await pg.click('#pskRx');
      await pg.selectOption('#f8Mode', 'FT8'); await pg.waitForTimeout(500);
      ok(await pg.isVisible('.f8cols'), 'back to FT8');
      await pg.click('#f8Back'); await pg.waitForTimeout(400);
      ok(await pg.isVisible('#spotsWin') && await pg.isVisible('#spotsWin .filters'), 'Spots window beside the Digital screen');
      await pg.selectOption('#opMode', 'ssb'); await pg.waitForTimeout(600);
      ok(await pg.evaluate(() => !document.querySelector('#wfStrip')!.classList.contains('indigi')), 'strip returns to the main screen');
      ok(await pg.evaluate(() => document.querySelector('.filters')!.nextElementSibling === document.querySelector('main.body') && document.querySelector('main.body')!.firstElementChild!.classList.contains('spots-pane')), 'filters and spot list back on the main screen');
      await pg.selectOption('#opMode', 'cw'); await pg.waitForTimeout(800);
      ok(await pg.isVisible('#cwStrip') && (await pg.inputValue('#rigMode')).startsWith('CW'), 'CW: CW panel open and the radio in CW');
      // Stay on the band (Dec 2026): Digital on 20 m → CW → 40 m → Digital is FT8 on 40 m, not back to 20 m.
      await pg.selectOption('#rigBand', '40'); await pg.waitForTimeout(800);
      await pg.selectOption('#opMode', 'digi'); await pg.waitForTimeout(1500);
      const fr = await pg.evaluate(() => document.querySelector('.freq')!.textContent!.replace(/[^0-9]/g, '').replace(/^0+/, ''));
      ok(fr.startsWith('7074'), `Digital after changing band in CW stays on the new band (${fr})`);
      await pg.selectOption('#f8Mode', 'MFSK'); await pg.waitForTimeout(500);
      ok(await pg.isVisible('#mfMode') && /MFSK32|THOR22/.test(await pg.$$eval('#mfMode option', (o) => o.map((x) => x.textContent).join(','))), 'MFSK / THOR: its speed menu shows');
      // SSTV: colour bars through the receiver; the picture shows, goes into the gallery, and a thumbnail shows it again.
      await pg.selectOption('#f8Mode', 'SSTV'); await pg.waitForTimeout(500);
      ok(await pg.isVisible('#sstvCanvas') && await pg.isVisible('#sstvStat') && !(await pg.isVisible('.f8cols')), 'SSTV: the picture area and status show');
      const sstvBands = await pg.$$eval('#f8Band option', (o) => o.map((x) => x.textContent).join('|'));
      ok(/20m · 14\.23/.test(sstvBands) && /40m · 7\.171/.test(sstvBands), `SSTV: its calling frequencies in the band menu (${sstvBands})`);
      await pg.evaluate("localStorage.removeItem('ditdahdeck.sstv.v1')");
      await pg.evaluate("window.__sstvDemo('Robot 36')");
      await pg.waitForTimeout(300);
      const px = await pg.evaluate(() => { const c = document.querySelector('#sstvCanvas') as HTMLCanvasElement; const d = c.getContext('2d')!.getImageData(Math.round(c.width * 0.2), 100, 1, 1).data; return [c.width, c.height, d[0], d[1], d[2]]; });
      ok(px[0] === 320 && px[1] === 240 && px[2] > 180 && px[3] < 80 && px[4] < 90, `SSTV: Robot 36 bars come out (red bar ${px.join(',')})`);
      ok(/Received Robot 36/.test((await pg.textContent('#sstvStat'))!), `SSTV: status says received (${await pg.textContent('#sstvStat')})`);
      ok(await pg.locator('#sstvGal .sstvthumb').count() === 1 && /Robot 36/.test((await pg.textContent('#sstvGal'))!), 'SSTV: the picture is kept in the gallery');
      ok(await pg.isEnabled('#sstvSave'), 'SSTV: Save picture is available');
      await pg.context().close();
    }
    // ---- Find my radio: a fake serial port that answers like an FT-991A, only at 4800 baud ----
    {
      const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
      const pg = await ctx.newPage();
      await pg.route('**/*', (r) => (r.request().url().includes('localhost') ? r.continue() : r.abort()));
      pg.on('pageerror', (e) => errors.push(String(e)));
      await pg.addInitScript((s) => localStorage.setItem('ditdahdeck.settings.v1', s), JSON.stringify(READY));
      // Plain JavaScript (not compiled), so the page gets exactly this.
      await pg.addInitScript({ content: `(() => {
        const port = { baud: 0, ctrl: null,
          getInfo() { return { usbVendorId: 0x10c4, usbProductId: 0xea70 }; },
          async open(o) {
            port.baud = o.baudRate;
            port.readable = new ReadableStream({ start(c) { port.ctrl = c; } });
            port.writable = new WritableStream({ write(chunk) {
              if (port.baud === 4800 && new TextDecoder().decode(chunk).includes('ID;')) setTimeout(() => port.ctrl.enqueue(new TextEncoder().encode('ID0670;')), 5);
            } });
          },
          async setSignals() {},
          async close() { try { port.ctrl.close(); } catch (e) {} },
        };
        Object.defineProperty(navigator, 'serial', { value: { getPorts: async () => [port], requestPort: async () => port, addEventListener() {} } });
      })();` });
      await pg.goto(URL); await pg.waitForTimeout(1200);
      await pg.click('#btnSettings'); await pg.waitForTimeout(300);
      await pg.evaluate(() => document.querySelectorAll<HTMLButtonElement>('.snav button').forEach((b) => { if (/Radio/.test(b.textContent ?? '')) b.click(); }));
      await pg.waitForTimeout(300);
      await pg.click('#sFind');
      await pg.waitForFunction(() => /Found|No radio|Couldn|No serial/.test(document.querySelector('#sFindNote')!.textContent ?? ''), null, { timeout: 20000 }).catch(() => undefined);
      ok(/Found: Yaesu FT-991/.test(await pg.innerText('#sFindNote')) && await pg.inputValue('#sRig') === 'ft991' && await pg.inputValue('#sBaud') === '4800',
        `Find my radio: FT-991A at 4800 baud fills in Settings (${await pg.innerText('#sFindNote')})`);
      await ctx.close();
    }
    // Click the frequency to type one: anywhere on it (the dots too), and typing tunes. Not connected: says so.
    {
      const pg = await page(READY);
      const fb = (await (await pg.$('#freq'))!.boundingBox())!;
      await pg.mouse.click(fb.x + fb.width / 2, fb.y + fb.height / 2); await pg.waitForTimeout(200);
      ok(/Connect the radio/.test((await pg.textContent('#logHint')) ?? ''), 'Clicking the frequency with no radio says to connect');
      await pg.click('#btnDemo'); await pg.waitForTimeout(1200);
      const bb = (await (await pg.$('#freq'))!.boundingBox())!;
      let opened = 0, tries = 0;
      for (let x = bb.x + 3; x < bb.x + bb.width - 3; x += 6) {
        tries++;
        await pg.mouse.click(x, bb.y + bb.height / 2); await pg.waitForTimeout(50);
        if (await pg.evaluate("document.activeElement?.classList.contains('freqedit')")) { opened++; await pg.keyboard.press('Escape'); await pg.waitForTimeout(30); }
      }
      ok(opened === tries, `A click anywhere on the frequency opens the box, focused (${opened} of ${tries})`);
      await pg.mouse.click(bb.x + 5, bb.y + bb.height / 2); await pg.waitForTimeout(100);
      await pg.keyboard.type('7.074'); await pg.keyboard.press('Enter'); await pg.waitForTimeout(800);
      ok(((await pg.textContent('#freq')) ?? '').includes('7.074'), 'Typing 7.074 and Enter tunes there');
      await pg.context().close();
    }
    // The radio's own time-out timer (Settings → Radio): read from the demo FT-710, offered, set over CAT.
    {
      const pg = await page(READY);
      await pg.click('#btnDemo'); await pg.waitForTimeout(1200);
      await pg.click('#btnSettings'); await pg.waitForTimeout(300);
      await pg.evaluate(() => document.querySelectorAll<HTMLButtonElement>('.snav button').forEach((b) => { if (/Radio/.test(b.textContent ?? '')) b.click(); }));
      await pg.waitForTimeout(200);
      await pg.click('#sTot'); await pg.waitForTimeout(600);
      ok(/time-out timer is off/.test((await pg.textContent('.totbar').catch(() => '')) ?? ''), 'Time-out timer: the demo FT-710 reads off, and it offers to set it');
      await pg.evaluate("document.querySelector('#dlgSettings')?.close()");
      await pg.click('.totbar [data-t="3"]'); await pg.waitForTimeout(600);
      ok(/set to 3 minutes/.test((await pg.textContent('#logHint')) ?? ''), 'Set 3 min: set over CAT and read back');
      await pg.context().close();
    }
    // Frequency memories: save where you are, tune away, recall.
    {
      const pg = await page(READY);
      await pg.click('#btnDemo'); await pg.waitForTimeout(1200);
      const f0 = (await pg.textContent('#freq')) ?? '';
      await pg.click('#btnMem'); await pg.waitForTimeout(200);
      await pg.fill('#memName', 'My spot'); await pg.click('#memMenu [data-msave]'); await pg.waitForTimeout(200);
      ok(/My spot/.test((await pg.textContent('#memMenu')) ?? ''), 'Memories: saved with its name, listed under its band');
      await pg.keyboard.press('Escape');
      await pg.click('[data-tune="1"]'); await pg.click('[data-tune="1"]'); await pg.waitForTimeout(500);
      ok(((await pg.textContent('#freq')) ?? '') !== f0, 'tuned away');
      await pg.click('#btnMem'); await pg.waitForTimeout(200);
      await pg.click('#memMenu [data-mgo]'); await pg.waitForTimeout(700);
      ok(((await pg.textContent('#freq')) ?? '') === f0, `Memories: a click tunes back (${f0})`);
      ok((await pg.evaluate(() => JSON.parse(localStorage.getItem('ditdahdeck.settings.v1')!).memories?.length)) === 1, 'Memories are kept in the settings (so they sync)');
      await pg.click('#btnMem'); await pg.waitForTimeout(200);
      let asked = '';
      pg.once('dialog', (dl) => { asked = dl.message(); void dl.dismiss(); });
      await pg.click('#memMenu [data-mdel]'); await pg.waitForTimeout(200);
      ok(/Delete the memory "My spot"/.test(asked) && (await pg.evaluate(() => JSON.parse(localStorage.getItem('ditdahdeck.settings.v1')!).memories?.length)) === 1, 'Deleting a memory asks first (Cancel keeps it)');
      pg.once('dialog', (dl) => void dl.accept());
      await pg.click('#memMenu [data-mdel]'); await pg.waitForTimeout(200);
      ok((await pg.evaluate(() => JSON.parse(localStorage.getItem('ditdahdeck.settings.v1')!).memories?.length)) === 0, 'and OK deletes it');
      // Spot me with nothing being activated: a button to open Activate (it pointed to Settings, where that no longer is).
      await pg.evaluate("document.getElementById('btnSpotMe')?.click()"); await pg.waitForTimeout(300);
      const spGo = await pg.isVisible('#spGoAct');
      await pg.evaluate("document.getElementById('spGoAct')?.click()"); await pg.waitForTimeout(500);
      ok(spGo && (await pg.evaluate(() => document.getElementById('shell')!.classList.contains('actmode'))), 'Spot me with nothing activated: Open Activate takes you there');
      await pg.context().close();
    }
    // To chase: ☆ beside a NEW reference adds it; the activation strip's goal follows the programs.
    {
      const pg = await page({ ...READY, activations: [{ sig: 'SOTA', ref: 'W7A/MN-001' }] });
      // A log with one QSO (with no log at all, nothing is called NEW).
      await pg.evaluate(() => localStorage.setItem('ditdahdeck.log.v1', JSON.stringify([{ id: 'q1', call: 'N0ABC', timeOn: '2026-01-01T00:00:00Z', freqHz: 14062000, mode: 'CW', rstSent: '599', rstRcvd: '599', myCall: 'K7STY' }])));
      await pg.reload(); await pg.waitForTimeout(1200);
      await pg.evaluate(`window.__setSpots([{ id: 'c1', call: 'N0XYZ', freqHz: 14062000, mode: 'CW', sig: 'POTA', sigs: ['POTA'], time: Date.now(), source: 'test', comment: '',
        refs: [{ id: 'US-0001', name: 'Test Park', sig: 'POTA' }] }])`);
      await pg.waitForTimeout(400);
      ok(await pg.isVisible('#spotRows [data-chase]'), 'To chase: ☆ beside a NEW reference');
      await pg.click('#spotRows [data-chase]'); await pg.waitForTimeout(200);
      const ch = await pg.evaluate(() => JSON.parse(localStorage.getItem('ditdahdeck.settings.v1')!).chase?.map((c: { ref: string }) => c.ref).join());
      ok(ch === 'US-0001' && (await pg.textContent('#spotRows [data-chase]')) === '★', `To chase: added, shown as ★ (${ch})`);
      ok((await pg.textContent('#actGoal')) === '4', 'Activation strip: the goal follows the program (SOTA 4)');
      ok(/⏱ 0:0\d/.test((await pg.textContent('#actTimer')) ?? ''), 'Activation strip: time on site starts at 0:00');
      await pg.context().close();
    }
    // Logbooks…: an activation logbook's programs and references can be changed.
    {
      const pg = await page({ ...READY, logbooks: [{ id: 'lb2', name: 'Park', basis: 'activation', date: '2026-12-31', sig: 'POTA', ref: 'US-0001' }] });
      await pg.evaluate("document.querySelector('#btnLogbook').click()"); await pg.waitForTimeout(300);
      await pg.evaluate("document.querySelector('#btnLbManage').click()"); await pg.waitForTimeout(300);
      await pg.selectOption('dialog.lbdlg .lbPick', 'lb2'); await pg.waitForTimeout(200);
      await pg.click('dialog.lbdlg .lbactadd'); await pg.waitForTimeout(200);
      await pg.selectOption('dialog.lbdlg .lbactrow:last-child .lbSig', 'WWFF');
      await pg.fill('dialog.lbdlg .lbactrow:last-child .lbRef', 'KFF-0001'); await pg.press('dialog.lbdlg .lbactrow:last-child .lbRef', 'Tab'); await pg.waitForTimeout(200);
      const acts = await pg.evaluate("JSON.parse(localStorage.getItem('ditdahdeck.settings.v1')).logbooks[0].acts?.map((a) => a.sig + ' ' + a.ref).join()");
      ok(acts === 'POTA US-0001,WWFF KFF-0001', `Logbooks…: add a program and reference to a logbook (${acts})`);
      await pg.click('dialog.lbdlg .lbactrow:first-child .lbactrm'); await pg.waitForTimeout(200);
      const left = await pg.evaluate("(() => { const b = JSON.parse(localStorage.getItem('ditdahdeck.settings.v1')).logbooks[0]; return b.sig + ' ' + b.ref + '|' + (b.acts ? b.acts.length : 0); })()");
      ok(left === 'WWFF KFF-0001|0', `and remove one (${left})`);
      await pg.context().close();
    }
    // Every tour, every step in order: Next never skips a step or closes the tour early.
    {
      const pg = await page(READY);
      for (const id of ['basics', 'cw', 'digital', 'activate']) {
        await pg.evaluate("document.querySelector('.tourbox [data-tour=\"skip\"]')?.click()");
        await pg.evaluate("document.querySelector('#btnHelp').click()"); await pg.waitForTimeout(300); // (hidden on the Digital screen, which has its own ?)
        await pg.click(`#dlgHelp [data-tourgo="${id}"]`); await pg.waitForTimeout(700);
        const seen: string[] = [];
        for (let k = 0; k < 12; k++) {
          const t = (await pg.textContent('.tourbox .tourhd').catch(() => null)) ?? '';
          const m = / (\d+) of (\d+)/.exec(t);
          if (!m) break;
          seen.push(m[1]);
          if (m[1] === m[2]) break;
          await pg.click('.tourbox [data-tour="next"]'); await pg.waitForTimeout(650);
        }
        const n = seen.length ? Number(/ of (\d+)/.exec((await pg.textContent('.tourbox .tourhd').catch(() => '')) ?? '')?.[1] ?? seen.length) : 0;
        ok(seen.length > 2 && seen.join(',') === Array.from({ length: n }, (_, i) => String(i + 1)).join(','), `Tour ${id}: every step in order (${seen.join(',')})`);
        await pg.evaluate("document.querySelector('.tourbox [data-tour=\"next\"]')?.click()"); await pg.waitForTimeout(300);
        await pg.evaluate("document.getElementById('shell').classList.contains('actmode') && document.getElementById('btnAct').click()"); await pg.waitForTimeout(300);
      }
      await pg.context().close();
    }
    // Contest mode on SSB and RTTY: the bar follows the panel in use, the exchange follows the mode, and it's logged.
    {
      const pg = await page(READY);
      await pg.click('#btnDemo'); await pg.waitForTimeout(1200);
      await pg.selectOption('#opMode', 'ssb'); await pg.waitForTimeout(600);
      ok(!(await pg.isVisible('#ccOn')), 'SSB with contest mode off: no contest bar');
      await pg.evaluate("const c = document.querySelector('#sContest'); c.checked = true; c.dispatchEvent(new Event('change'))"); await pg.waitForTimeout(300);
      ok(await pg.evaluate("!!document.querySelector('#contestHost #cwContest')") && await pg.isVisible('#ccNow'), 'SSB: contest mode (Settings → Logging) puts its bar above the log bar');
      ok(/Say: 59 001/.test((await pg.textContent('#ccNow')) ?? ''), `SSB: what to say (${await pg.textContent('#ccNow')})`);
      await pg.fill('#qCall', 'N0XYZ'); await pg.fill('#ccFields .ccf', '123'); await pg.click('#btnLog'); await pg.waitForTimeout(400);
      const last = await pg.evaluate("JSON.parse(localStorage.getItem('ditdahdeck.log.v1')).at(-1)") as { call: string; stx?: string; srx?: string; mode: string };
      ok(last?.call === 'N0XYZ' && last.stx === '001' && last.srx === '123' && last.mode === 'SSB', `SSB contest QSO logged with the exchanges (${JSON.stringify(last)})`);
      ok(/Say: 59 002/.test((await pg.textContent('#ccNow')) ?? ''), 'the serial moves on');
      await pg.selectOption('#opMode', 'digi'); await pg.waitForTimeout(800);
      await pg.selectOption('#f8Mode', 'RTTY'); await pg.waitForTimeout(800);
      ok(await pg.evaluate("!!document.querySelector('#wfStrip #cwContest')"), 'contest bar in the RTTY panel');
      const mac = await pg.$$eval('#pskMacros button', (b) => b.map((x) => x.textContent).join(','));
      ok(mac === 'CQ,Exch,TU,AGN', `RTTY: contest macros (${mac})`);
      await pg.selectOption('#opMode', 'ssb'); await pg.waitForTimeout(400);
      await pg.uncheck('#ccOn');
      ok(!(await pg.isVisible('#ccOn')), 'contest off on SSB: the bar goes away');
      await pg.context().close();
    }
    // Contest mode from the log bar's 🏆 on SSB, with PRO SSB: its exchange box, Space to it, a bad serial caught,
    // NEW MULT, the score, DUPE, the contest call, and a dupe spot faded.
    {
      const pg = await page(READY);
      await pg.click('#btnDemo'); await pg.waitForTimeout(1200);
      await pg.selectOption('#opMode', 'ssb'); await pg.waitForTimeout(600);
      await pg.click('#btnContest'); await pg.waitForTimeout(400);
      ok(await pg.evaluate("!!document.querySelector('#contestHost #cwContest.on')") && await pg.evaluate("document.getElementById('btnContest').classList.contains('on')"), 'the log bar\'s Contest button turns contest mode on, with its bar above the log bar on SSB');
      const opts = await pg.$$eval('#ccPick option', (o) => o.map((x) => x.textContent));
      ok(opts.includes('PRO SSB Contest (PSC)') && !opts.includes('PRO CW Contest (PCC)') && !opts.includes('FT4 Field Day'), `SSB: phone contests only in the list (${opts.length})`);
      await pg.selectOption('#ccPick', 'PRO-SSB-CONTEST'); await pg.waitForTimeout(1500); // the country data loads
      ok((await pg.inputValue('#ccCq')) === 'PRO CONTEST' && /CQ PRO CONTEST K7STY/.test((await pg.textContent('#ccNow')) ?? ''), `PRO SSB: its contest call (${await pg.textContent('#ccNow')})`);
      ok((await pg.$$('#ccFields .ccf')).length === 1 && (await pg.getAttribute('#ccFields .ccf', 'placeholder')) === 'Nr', 'one exchange box: the serial number');
      await pg.fill('#qCall', 'YO2RR'); await pg.press('#qCall', ' ');
      ok(await pg.evaluate("document.activeElement?.classList.contains('ccf')") && (await pg.inputValue('#qRcvd')) === '59', 'Space: on to the exchange box, with 59 put in');
      await pg.keyboard.type('01X'); await pg.waitForTimeout(100);
      ok(await pg.evaluate("document.querySelector('#ccFields .ccf').classList.contains('bad')"), 'a serial with a letter is marked');
      ok(await pg.isVisible('#ccMult') && /YO2/.test((await pg.textContent('#ccMult')) ?? ''), `NEW MULT for YO2 (${await pg.textContent('#ccMult')})`);
      pg.once('dialog', (d) => void d.dismiss());
      await pg.click('#btnLog'); await pg.waitForTimeout(300);
      ok(!(await pg.evaluate("JSON.parse(localStorage.getItem('ditdahdeck.log.v1') || '[]').some((q) => q.call === 'YO2RR')")), 'the bad exchange asks first (and Cancel doesn\'t log)');
      await pg.fill('#ccFields .ccf', '017'); await pg.click('#btnLog'); await pg.waitForTimeout(400);
      const q1 = await pg.evaluate("JSON.parse(localStorage.getItem('ditdahdeck.log.v1')).at(-1)") as { call: string; srx?: string; contestId?: string };
      ok(q1.call === 'YO2RR' && q1.srx === '017' && q1.contestId === 'PRO-SSB-CONTEST', `logged with the exchange and the contest (${JSON.stringify(q1)})`);
      ok(/1 QSO · 1 mult · 2 pts/.test((await pg.textContent('#ccScore')) ?? ''), `score: a DX QSO is 2 points × 1 prefix (${await pg.textContent('#ccScore')})`);
      await pg.fill('#qCall', 'YO2RR'); await pg.dispatchEvent('#qCall', 'input'); await pg.waitForTimeout(100);
      ok(await pg.isVisible('#ccDupe') && /Worked: \d+ SSB/.test((await pg.textContent('#ccInfo')) ?? ''), `the same call on the same band: DUPE, and where it was worked (${await pg.textContent('#ccInfo')})`);
      // CW: the contest keys, Run and then search-and-pounce (your call first).
      await pg.fill('#qCall', ''); await pg.selectOption('#opMode', 'cw'); await pg.waitForTimeout(600);
      await pg.selectOption('#ccPick', 'PRO-CW-CONTEST'); await pg.waitForTimeout(300);
      const run = await pg.$$eval('#macros button', (b) => b.map((x) => x.textContent).join(','));
      ok(run.startsWith('CQ,EXCH,TU') && /CQ PCC/.test((await pg.getAttribute('#macros button', 'title')) ?? ''), `CW Run keys, CQ PCC (${run})`);
      // A contest picked on SSB isn't listed for CW: the list says so instead (K7STY: PRO SSB showed in another list).
      await pg.selectOption('#ccPick', 'PRO-SSB-CONTEST').catch(() => undefined);
      await pg.selectOption('#opMode', 'ssb'); await pg.waitForTimeout(400); await pg.selectOption('#ccPick', 'PRO-SSB-CONTEST'); await pg.selectOption('#opMode', 'cw'); await pg.waitForTimeout(600);
      const cwOpts = await pg.$$eval('#ccPick option', (o) => o.map((x) => `${x.value}${(x as HTMLOptionElement).disabled ? '!' : ''}`));
      const cwText = await pg.$$eval('#ccPick option', (o) => o.map((x) => x.textContent ?? '').join('|'));
      ok(cwOpts[0] === '__other!' && !cwOpts.includes('PRO-SSB-CONTEST') && !/PRO SSB|PRO DIGI/.test(cwText) && (await pg.inputValue('#ccPick')) === '__other' && /Pick a CW contest/.test(cwText),
        `PRO SSB picked, CW panel: no PRO SSB (or PRO DIGI) anywhere in the list, "Pick a CW contest…" shown (${cwText.slice(0, 60)})`);
      ok(/PRO SSB Contest \(PSC\) is for another mode/.test((await pg.textContent('#ccNow')) ?? ''), 'and the bar says why');
      await pg.selectOption('#ccPick', 'PRO-CW-CONTEST'); await pg.waitForTimeout(200);
      await pg.selectOption('#ccRun', 'sp'); await pg.waitForTimeout(200);
      const sp = await pg.$$eval('#macros button', (b) => b.map((x) => x.textContent).join(','));
      ok(sp.startsWith('MY,EXCH,TU'), `CW S&P keys: your call first (${sp})`);
      await pg.context().close();
    }
    // Keyboard shortcuts from Help: the whole list, and changing one (Log the QSO to Ctrl+J).
    {
      const pg = await page(READY);
      await pg.click('#btnHelp'); await pg.waitForTimeout(300);
      await pg.click('#dlgHelp [data-keys]'); await pg.waitForTimeout(300);
      const txt = (await pg.textContent('#dlgShortcuts')) ?? '';
      ok(/F1–F8/.test(txt) && /Tune up \/ down/.test(txt) && /Log the QSO/.test(txt), 'Help → Keyboard shortcuts lists them all (with and without Ctrl)');
      await pg.click('#dlgShortcuts [data-kchange="log"]');
      await pg.keyboard.press('Control+k');
      ok(/already used/.test((await pg.textContent('#kNote')) ?? ''), 'a key already in use is refused');
      await pg.keyboard.press('Control+j'); await pg.waitForTimeout(200);
      const keys = await pg.evaluate("JSON.parse(localStorage.getItem('ditdahdeck.settings.v1')).shortcuts");
      ok(keys?.log === 'J' && /Ctrl\+J[\s\S]*Log the QSO/.test((await pg.textContent('#dlgShortcuts')) ?? ''), `Log the QSO changed to Ctrl+J (${JSON.stringify(keys)})`);
      await pg.context().close();
    }
    // The error-report offer (on): an uncaught error shows a bar; Report it opens a GitHub issue with the error.
    {
      const pg = await page({ ...READY, crashOffer: true });
      await pg.evaluate("window.__opened = []; window.open = (u) => { window.__opened.push(u); return null; }; setTimeout(() => { throw new Error('test boom'); }, 0)");
      await pg.waitForTimeout(400);
      ok(/test boom/.test((await pg.textContent('.errbar').catch(() => '')) ?? ''), 'error report: a bar offers to report an uncaught error');
      await pg.click('.errbar [data-e="report"]');
      const opened = await pg.evaluate('window.__opened') as string[];
      ok(opened.length === 1 && opened[0].startsWith('https://github.com/ivanemoore/ditdahdeck/issues/new?title=Error%3A%20test%20boom'), `Report it opens a filled-in GitHub issue (${opened[0]?.slice(0, 90)})`);
      { const i = errors.findIndex((x) => /test boom/.test(x)); if (i >= 0) errors.splice(i, 1); } // the test's own error isn't a page error
      await pg.context().close();
    }
    // The backup reminder: a log never backed up or synced gets a bar with Back up now; Don't remind me turns it off.
    {
      const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } }); const pg = await ctx.newPage();
      await pg.route('**/*', (r) => (r.request().url().includes('localhost') ? r.continue() : r.abort()));
      pg.on('pageerror', (e) => errors.push(String(e)));
      const q = { id: 'q1', timeOn: '2026-12-01T12:00:00.000Z', call: 'N0XYZ', freqHz: 14_074_000, mode: 'FT8', rstSent: '-10', rstRcvd: '-12' };
      await pg.addInitScript(([s, l]) => { localStorage.setItem('ditdahdeck.settings.v1', s); localStorage.setItem('ditdahdeck.log.v1', l); localStorage.setItem('ditdahdeck.test.nudges', '1'); }, [JSON.stringify(READY), JSON.stringify([q])]);
      await pg.goto(URL); await pg.waitForTimeout(1500);
      await pg.evaluate('window.__backupMaybe()'); await pg.waitForTimeout(300);
      ok(/hasn't been backed up or synced yet/.test((await pg.textContent('.backupbar').catch(() => '')) ?? ''), `backup reminder shown for a log never backed up (${await pg.textContent('.backupbar').catch(() => 'none')})`);
      await pg.click('.backupbar [data-b="off"]'); await pg.waitForTimeout(200);
      const remind = await pg.evaluate("JSON.parse(localStorage.getItem('ditdahdeck.settings.v1')).backup?.remind");
      ok(remind === false && !(await pg.isVisible('.backupbar')), `Don't remind me turns it off (remind=${remind})`);
      await ctx.close();
    }
    // A scheduled activation 5 minutes away: the reminder bar, and Start it now sets what you're activating.
    {
      const start = new Date(Date.now() + 5 * 60_000).toISOString();
      const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } }); const pg = await ctx.newPage();
      await pg.route('**/*', (r) => (r.request().url().includes('localhost') ? r.continue() : r.abort()));
      pg.on('pageerror', (e) => errors.push(String(e)));
      await pg.addInitScript(([s, p]) => { localStorage.setItem('ditdahdeck.settings.v1', s); localStorage.setItem('ditdahdeck.plans.v1', p); }, [JSON.stringify(READY), JSON.stringify([{ id: 'p1', sig: 'POTA', ref: 'US-0001', name: 'Test Park', lat: 33, lon: -112, grid: 'DM43', start, minutes: 120, modes: ['SSB'], comment: '' }])]);
      await pg.goto(URL);
      await pg.waitForSelector('.schedbar', { timeout: 12_000 }).catch(() => undefined);
      ok(/POTA US-0001 \(Test Park\) activation starts at .*in [45] minutes/.test((await pg.textContent('.schedbar').catch(() => '')) ?? ''), `scheduled activation: a reminder 5 minutes before (${await pg.textContent('.schedbar').catch(() => 'none')})`);
      await pg.click('.schedbar [data-s="start"]'); await pg.waitForTimeout(500);
      const acts = await pg.evaluate("JSON.parse(localStorage.getItem('ditdahdeck.settings.v1')).activations");
      ok(JSON.stringify(acts) === '[{"sig":"POTA","ref":"US-0001"}]', `Start it now: activating US-0001 (${JSON.stringify(acts)})`);
      await pg.reload(); await pg.waitForTimeout(7000);
      ok(!(await pg.isVisible('.schedbar')), 'the reminder comes once');
      await ctx.close();
    }
    // Weather in a schedule: the forecast (Open-Meteo, mocked) for the activation's hours, with its warnings and credit.
    {
      const start = new Date(Date.now() + 2 * 86_400_000); start.setUTCMinutes(0, 0, 0);
      const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } }); const pg = await ctx.newPage();
      await pg.route('**/*', (r) => (r.request().url().includes('localhost') ? r.continue() : r.abort()));
      const t0 = Math.floor(start.getTime() / 1000) - 3600;
      let asked = '';
      await pg.route('**/api.open-meteo.com/**', (r) => { asked = r.request().url(); return r.fulfill({ json: { hourly: { time: [0, 1, 2, 3, 4].map((i) => t0 + i * 3600), temperature_2m: [70, 72, 75, 78, 77], precipitation_probability: [0, 0, 10, 10, 0], precipitation: [0, 0, 0, 0, 0], wind_speed_10m: [5, 9, 14, 18, 12], wind_gusts_10m: [8, 36, 26, 15, 20], weather_code: [0, 1, 1, 2, 2] } } }); });
      pg.on('pageerror', (e) => errors.push(String(e)));
      await pg.addInitScript(([s2, p2]) => { localStorage.setItem('ditdahdeck.settings.v1', s2); localStorage.setItem('ditdahdeck.plans.v1', p2); }, [JSON.stringify(READY), JSON.stringify([{ id: 'w1', sig: 'POTA', ref: 'US-0001', name: 'Test Park', lat: 33.45, lon: -112.07, grid: 'DM33', start: start.toISOString(), minutes: 120, modes: ['SSB'], comment: '' }])]);
      await pg.goto(URL); await pg.waitForTimeout(1500);
      await pg.evaluate("document.getElementById('btnAct').click()"); await pg.waitForTimeout(500);
      await pg.click('#avTabPlan'); await pg.waitForTimeout(1500);
      await pg.click('[data-plid="w1"]'); await pg.waitForTimeout(1200);
      const wx = (await pg.textContent('#plWx').catch(() => '')) ?? '';
      ok(/Weather/.test(wx) && /°F/.test(wx) && /Gusts to 36 mph/.test(wx) && /Open-Meteo/.test(wx), `schedule: weather for its hours, the gust warning and the credit (${wx.replace(/\s+/g, ' ').slice(0, 140)})`);
      ok(/latitude=33\.450/.test(asked) && /temperature_unit=fahrenheit/.test(asked), `asked for this place in °F (${asked.slice(0, 120)})`);
      await ctx.close();
    }
    // NanoVNA SWR sweep (a pretend NanoVNA on a pretend end-fed in Demo): connect, sweep 20 m, save, compare.
    {
      const pg = await page(READY);
      await pg.click('#btnDemo'); await pg.waitForTimeout(1200);
      await pg.click('#btnRigPanel'); await pg.waitForTimeout(300);
      await pg.click('#rigPanel [data-vna]'); await pg.waitForTimeout(600);
      ok(await pg.isVisible('#dlgVna'), 'Rig ▾ → SWR sweep opens');
      await pg.click('#dlgVna .vnConn'); await pg.waitForTimeout(600);
      ok(/NanoVNA-H 4/.test((await pg.textContent('#dlgVna .vnInfo')) ?? ''), `connected (${await pg.textContent('#dlgVna .vnInfo')})`);
      await pg.selectOption('#dlgVna .vnBand', '20');
      await pg.click('#dlgVna .vnGo'); await pg.waitForTimeout(1500);
      const sum = (await pg.textContent('#dlgVna .vnSum')) ?? '';
      ok(/Best 1\.\d\d:1 at 14\.(1|2)\d\d MHz/.test(sum) && /under 2:1 from/.test(sum), `20 m sweep: best match and 2:1 range (${sum})`);
      await pg.fill('#dlgVna .vnAnt', 'EFHW test'); await pg.click('#dlgVna .vnSave'); await pg.waitForTimeout(200);
      ok(await pg.locator('#dlgVna .vnrow').count() === 1 && /EFHW test/.test((await pg.textContent('#dlgVna .vnSaved')) ?? ''), 'the sweep is saved under the antenna name');
      await pg.click('#dlgVna .vnrow [data-sshow]'); await pg.waitForTimeout(200);
      ok(await pg.evaluate("document.querySelector('#dlgVna .vnrow').classList.contains('on')"), 'Compare shows it with the current sweep');
      await pg.context().close();
    }
    // F1–F8 send CW, but never from behind an open window (CW practice above all, which must never key the radio).
    {
      const pg = await page(READY);
      await pg.click('#btnDemo'); await pg.waitForTimeout(1200);
      await pg.selectOption('#opMode', 'cw'); await pg.waitForTimeout(800);
      const sent = () => pg.evaluate("document.querySelectorAll('#cwlog .sent').length") as Promise<number>;
      await pg.click('#cwlog').catch(() => undefined);
      await pg.keyboard.press('F1'); await pg.waitForTimeout(400);
      const n1 = await sent();
      ok(n1 === 1, `F1 sends the first CW macro (${n1} sent)`);
      await pg.click('#btnHelp'); await pg.waitForTimeout(300);
      await pg.keyboard.press('F1'); await pg.waitForTimeout(400);
      ok(await sent() === n1, `F1 with a window open sends nothing (${await sent()} sent)`);
      await pg.context().close();
    }
    // CW contest bar, JS8 messages, guided tours.
    {
      const pg = await page({ ...READY, opMode: 'cw' });
      await pg.selectOption('#opMode', 'cw').catch(() => undefined); await pg.waitForTimeout(500);
      await pg.evaluate("document.querySelector('#btnCwToggle')?.classList.contains('on') || document.querySelector('#btnCwToggle')?.click()"); await pg.waitForTimeout(300);
      await pg.check('#ccOn'); await pg.waitForTimeout(300);
      const keys = await pg.$$eval('#macros button', (b) => b.map((x) => x.textContent).join(','));
      ok(/^CQ,EXCH,TU/.test(keys), `Contest on: contest keys on F1–F8 (${keys})`);
      ok(await pg.isVisible('#ccSent') && await pg.inputValue('#ccNr') === '001', 'Contest on: exchange and serial 001 shown');
      await pg.uncheck('#ccOn'); await pg.waitForTimeout(300);
      ok(!(await pg.isVisible('#ccSent')), 'Contest off: its fields hidden, your macros back');
      await pg.click('#btnHelp'); await pg.waitForTimeout(300);
      ok(await pg.isVisible('#dlgHelp .tourbar [data-tourgo="basics"]'), 'Help offers the guided tours');
      await pg.click('#dlgHelp [data-tourgo="basics"]'); await pg.waitForTimeout(500);
      ok(await pg.isVisible('.tourbox') && /Connect/.test((await pg.textContent('.tourbox')) ?? ''), 'A tour starts at its first step');
      await pg.click('.tourbox [data-tour="next"]'); await pg.waitForTimeout(300);
      ok(/frequency/i.test((await pg.textContent('.tourbox')) ?? ''), 'Next goes to the next step');
      await pg.keyboard.press('Escape'); await pg.waitForTimeout(200);
      ok(!(await pg.isVisible('.tourbox')), 'Esc leaves the tour');
      await pg.click('#btnHelp'); await pg.waitForTimeout(300);
      ok(/Resume Getting around \(2 of/.test((await pg.textContent('#dlgHelp .tourbar')) ?? ''), 'A tour left part-way can be resumed');
      await pg.keyboard.press('Escape');
      await pg.selectOption('#opMode', 'digi'); await pg.waitForTimeout(600);
      await pg.selectOption('#f8Mode', 'JS8'); await pg.waitForTimeout(600);
      await pg.click('#js8MsgBtn'); await pg.waitForTimeout(200);
      ok(await pg.isVisible('#js8Msgs'), 'JS8 Messages opens');
      await pg.fill('#js8HoldTo', 'N0XYZ'); await pg.fill('#js8HoldText', 'CU ON 40'); await pg.click('#js8HoldAdd'); await pg.waitForTimeout(200);
      ok(/for N0XYZ[\s\S]*CU ON 40/.test((await pg.textContent('#js8Waiting')) ?? ''), 'A message kept for a station is listed (nothing sent)');
      await pg.context().close();
    }
    // Re-spot with changes (Jan 2027): ▾ opens the spot window filled in; Band fills a frequency; the spot sends what
    // was changed. The POTA spot API is mocked: nothing is posted (fake call N0CALL).
    {
      const pg = await page({ ...READY, myCall: 'N0CALL', activations: [{ sig: 'POTA', ref: 'US-0001' }] });
      const sent: { frequency: string; mode: string; comments: string }[] = [];
      await pg.route('https://api.pota.app/spot**', (r) => { sent.push(JSON.parse(r.request().postData() ?? '{}')); return r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }); });
      await pg.evaluate("document.getElementById('btnSpotMe').click()"); await pg.waitForTimeout(300);
      ok(await pg.evaluate("document.getElementById('spTitle').textContent") === 'Spot me', 'not spotted yet: the window says Spot me');
      await pg.fill('#spFreq', '14285'); await pg.selectOption('#spMode', 'SSB');
      ok(await pg.inputValue('#spBand') === '20', 'the Band box follows the frequency (20 m)');
      await pg.click('#btnSendSpot'); await pg.waitForTimeout(500);
      await pg.evaluate("document.getElementById('dlgSpot').close()"); await pg.waitForTimeout(1200);
      ok(await pg.evaluate("!document.getElementById('btnRespotEdit').hidden"), 'once spotted, Re-spot has its ▾');
      await pg.evaluate("document.getElementById('btnRespotEdit').click()"); await pg.waitForTimeout(300);
      ok(await pg.evaluate("document.getElementById('dlgSpot').open && document.getElementById('spTitle').textContent === 'Re-spot'"), '▾ opens the spot window as Re-spot');
      ok(await pg.inputValue('#spFreq') === '14285' && await pg.inputValue('#spMode') === 'SSB', `filled in from the last spot (${await pg.inputValue('#spFreq')} ${await pg.inputValue('#spMode')})`);
      await pg.selectOption('#spMode', 'CW'); await pg.selectOption('#spBand', '40');
      ok(await pg.inputValue('#spFreq') === '7030', `Band 40 m in CW fills 7030 (${await pg.inputValue('#spFreq')})`);
      await pg.fill('#spComment', 'QSY to 40 CW');
      await pg.click('#btnSendSpot'); await pg.waitForTimeout(500);
      const last = sent.at(-1);
      ok(sent.length === 2 && last?.frequency === '7030.0' && last?.mode === 'CW' && last?.comments === 'QSY to 40 CW', `the re-spot sends the changes (${JSON.stringify(last)})`);
      await pg.context().close();
    }
    // Rotator (simulated rotctld) and the thunderstorm warning (mocked forecast).
    {
      const pg = await page({ ...READY, rotator: { kind: 'rotctld', host: 'sim', port: 4533, follow: false }, activations: [{ sig: 'POTA', ref: 'US-0001' }], thunder: { on: false, always: false } });
      await pg.evaluate("document.getElementById('rotConnect')?.click()"); await pg.waitForTimeout(1200);
      ok(await pg.isVisible('#btnRot'), 'Rotator connected: the heading button shows');
      await pg.click('#btnRot'); await pg.waitForTimeout(200);
      // Review (Jan 2027): the menu stretched across the window and the map's zoom buttons showed through it.
      const rm = await pg.evaluate(() => { const m = document.querySelector('.rotmenu')!; const b = m.getBoundingClientRect(); const pts = [[b.right - 10, b.top + 20], [b.left + b.width / 2, b.bottom - 10]]; return { w: b.width, top: pts.every(([x, y]) => m.contains(document.elementFromPoint(x, y))) }; });
      ok(rm.w <= 320 && rm.top, `the rotator menu is narrow and on top of the map (${Math.round(rm.w)} px, on top: ${rm.top})`);
      await pg.fill('.rotmenu input', '30'); await pg.keyboard.press('Enter'); await pg.waitForTimeout(400);
      const target = await pg.evaluate('(globalThis).__simRot?.target');
      ok(target === 30, `Turn 30 sends the rotator to 30° (${target})`);
      await pg.keyboard.press('Escape');
      // Thunderstorm: the forecast says thunder now; the warning shows, then OK hides it.
      await pg.route('https://api.open-meteo.com/**', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ current: { weather_code: 95 } }) }));
      await pg.route('https://api.weather.gov/**', (r) => r.fulfill({ contentType: 'application/geo+json', body: JSON.stringify({ features: [] }) }));
      await pg.goto(`${URL}&thunder`); await pg.waitForTimeout(1200);
      ok(!(await pg.isVisible('.thunderbar')), 'Thunderstorm warning off: no check');
      ok(await pg.evaluate(() => !!document.querySelector('#dlgSettings #thOn') && !(document.getElementById('thOn') as HTMLInputElement).checked), 'the thunderstorm setting is in the Settings window and shows what is saved (off)');
      await pg.evaluate("document.getElementById('thOn').click()"); await pg.waitForTimeout(800);
      ok(await pg.evaluate(() => JSON.parse(localStorage.getItem('ditdahdeck.settings.v1') ?? '{}').myCall) === 'K7STY', 'a Settings box changed before the window was opened saves nothing else (the callsign stays)');
      ok(/Thunderstorms are forecast at your location now/.test((await pg.textContent('.thunderbar').catch(() => '')) ?? ''), 'Thunderstorm warning on while activating: the forecast warning shows');
      await pg.click('.thunderbar button'); await pg.waitForTimeout(200);
      ok(!(await pg.isVisible('.thunderbar')), 'OK hides the warning');
      await pg.context().close();
    }
  } finally {
    await browser.close();
    try { process.kill(-server.pid!); } catch { server.kill(); }
  }
  ok(errors.length === 0, `no page errors${errors.length ? `: ${errors.join(' | ')}` : ''}`);
  console.log(fail ? `${fail} FAILED` : 'All browser tests passed');
  process.exit(fail ? 1 : 0);
}
void main();
