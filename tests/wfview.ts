// Waterfall look: defaults, spectrum height, speed, smoothing and the trace scale.
import { clampPct, lookFrom, rowsFor, smoothK, specHeight, traceFrac } from '../src/wfview';
import { palette, PALETTES } from '../src/palettes';

let failed = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); if (!c) failed++; };

const d = lookFrom({});
ok(d.layout === 'wf' && d.palette === 'classic' && d.speed === 'normal' && d.smooth === 0 && d.slots && d.specPct === 40, 'defaults: plain waterfall, as before');
ok(lookFrom({ wfLayout: 'nonsense', wfSpeed: 'warp', wfSmooth: 9 }).layout === 'wf' && lookFrom({ wfSpeed: 'warp' }).speed === 'normal' && lookFrom({ wfSmooth: 9 }).smooth === 2, 'bad saved values fall back');
ok(lookFrom({ wfSlots: false }).slots === false, 'slot lines can be off');
ok(specHeight({ layout: 'wf', specPct: 40 }, 200) === 0 && specHeight({ layout: 'spec', specPct: 40 }, 200) === 200 && specHeight({ layout: 'scope', specPct: 40 }, 200) === 80, 'spectrum height per layout');
ok(clampPct(2) === 15 && clampPct(99) === 80 && specHeight({ layout: 'fill', specPct: 99 }, 100) === 80, 'spectrum height kept between 15% and 80%');
ok([0, 1, 2, 3].map((n) => rowsFor('slow', n)).join() === '1,0,1,0' && rowsFor('normal', 5) === 1 && rowsFor('fast', 5) === 2, 'speed: rows per spectrum');
ok(smoothK(0) === 1 && smoothK(1) < 1 && smoothK(2) < smoothK(1), 'smoothing gets heavier');
ok(traceFrac(-6, 6, 36) === 0 && traceFrac(30, 6, 36) === 1 && Math.abs(traceFrac(12, 6, 36) - 0.5) < 1e-9, 'trace uses brightness and contrast like the colours');
for (const id of ['icom', 'yaesu', 'flex', 'turbo']) {
  const p = palette(id);
  ok(PALETTES.some((x) => x.id === id) && p.length === 256 && p.every((c) => c.every((v) => v >= 0 && v <= 255)), `${id} colours listed and valid`);
}
ok(palette('icom')[0].join() !== palette('classic')[0].join(), 'new colours differ from the default');
console.log(failed ? `\n${failed} FAILED` : '\nAll waterfall look tests passed');
if (failed) process.exit(1);
