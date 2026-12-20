// FT8 hunting rules with the real DXCC data.
import { dxccOf, loadDxcc } from '../src/dxcc';
import { cqIsForMe, matches, pickTarget, tagsFor, type HuntCtx } from '../src/ft8/hunt';
import { parse } from '../src/ft8/messages';

let failed = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); if (!c) failed++; };
await loadDxcc();
ok(dxccOf('JA1XYZ')?.name === 'Japan' && dxccOf('K7STY')?.dxcc === 291 && dxccOf('EA8/DL1ABC')?.name === 'Canary Islands', 'DXCC lookup');

const ctx: HuntCtx = {
  myCall: 'K7STY', myState: 'AZ', me: dxccOf('K7STY'), dxccOf,
  workedToday: (c) => c === 'W9WKD', workedGrids: new Set(['FN31', 'DM43']), workedDxcc: new Set([291, 1]),
  activatorOf: (c) => (c === 'N7PRK' ? { sig: 'POTA', refs: ['US-1061'] } : undefined), program: '',
};
const cq = (m: string) => parse(m);
ok(matches('any', cq('CQ W1AW FN31'), ctx), 'anyone matches any CQ');
ok(!matches('any', cq('W1AW K7STY -10'), ctx), 'only CQs are hunted');
ok(matches('dx', cq('CQ JA1XYZ PM95'), ctx) && !matches('dx', cq('CQ W1AW FN31'), ctx), 'DX = other DXCC entity');
ok(matches('activators', cq('CQ POTA K4ABC EM73'), ctx), 'CQ POTA is an activator');
ok(matches('activators', cq('CQ N7PRK DM42'), ctx), 'a spotted activator counts even without CQ POTA');
ok(!matches('activators', cq('CQ SOTA W7XYZ DM34'), { ...ctx, program: 'POTA' }), 'program filter');
ok(matches('grids', cq('CQ W5ABC EM12'), ctx) && !matches('grids', cq('CQ W1AW FN31'), ctx), 'new grids only');
ok(matches('countries', cq('CQ G4ABC IO91'), ctx) && !matches('countries', cq('CQ VE3ABC FN03'), ctx), 'new countries only');
ok(cqIsForMe(cq('CQ DX G4ABC IO91'), ctx) && !cqIsForMe(cq('CQ DX W1AW FN31'), ctx), 'CQ DX: answer only from another continent/country');
ok(cqIsForMe(cq('CQ NA W1AW FN31'), ctx) && !cqIsForMe(cq('CQ EU G4ABC IO91'), ctx), 'continent-directed CQ');
ok(!cqIsForMe(cq('CQ TEST W1AW FN31'), ctx) && cqIsForMe(cq('CQ AZ W7ABC DM33'), ctx), 'contest / state CQs');
const t = tagsFor(cq('CQ JA1XYZ PM95'), ctx).map((x) => x.kind);
ok(t.includes('newdxcc') && t.includes('newgrid'), 'tags: new DXCC + new grid');
ok(tagsFor(cq('CQ N7PRK DM43'), ctx).some((x) => x.kind === 'act' && x.text === 'POTA US-1061'), 'tags: activator with ref');
const cands = ['CQ W9WKD EN61', 'CQ W1AW FN31', 'CQ JA1XYZ PM95', 'CQ DX W5ABC EM12'].map((m, i) => ({ p: cq(m), snr: [5, 10, -15, 0][i], item: i }));
ok(pickTarget(cands, 'any', ctx, new Set())?.p.from === 'JA1XYZ', 'pick prefers a new DXCC over a stronger signal');
ok(pickTarget(cands, 'any', ctx, new Set(['JA1XYZ']))?.p.from === 'W1AW', 'skips calls we gave up on, worked today, and CQ DX from my country');
ok(pickTarget(cands, 'countries', { ...ctx, workedDxcc: new Set([291, 339]) }, new Set()) === null, 'nothing to pick');
console.log(failed ? `\n${failed} FAILED` : '\nAll hunt tests passed');
(globalThis as any).process.exit(failed ? 1 : 0);
