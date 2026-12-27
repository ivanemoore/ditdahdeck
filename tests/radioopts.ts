// Options passed as undefined keep the driver's defaults (an undefined pollMs once made the poll loop run flat out).
import { Ft710, sdCodeToMs, sdMsToCode } from '../src/radio/ft710';
import { G90, XIEGU_MODELS } from '../src/radio/g90';
import { SimFt710Transport } from '../src/transport/sim-ft710';
import { SimG90Transport } from '../src/transport/sim-g90';

let failed = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); if (!c) failed++; };

const ft = new Ft710(new SimFt710Transport(), { pollMs: undefined, cwMemorySlot: undefined }) as unknown as { opts: { pollMs: number; cwMemorySlot: number } };
ok(ft.opts.pollMs === 200, `FT-710 with pollMs undefined polls every 200 ms (got ${ft.opts.pollMs})`);
ok(ft.opts.cwMemorySlot === 5, `FT-710 with cwMemorySlot undefined uses memory 5 (got ${ft.opts.cwMemorySlot})`);
const fast = new Ft710(new SimFt710Transport(), { pollMs: 500 }) as unknown as { opts: { pollMs: number } };
ok(fast.opts.pollMs === 500, 'FT-710 keeps a pollMs that is given');
const g = new G90(new SimG90Transport(), { model: XIEGU_MODELS.g90, address: undefined, pollMs: undefined }) as unknown as { opts: { pollMs: number; address: number } };
ok(g.opts.pollMs === 300, `G90 with pollMs undefined polls every 300 ms (got ${g.opts.pollMs})`);
ok(g.opts.address === 0x70, `G90 with address undefined uses 0x70 (got ${g.opts.address})`);

// FT-710 break-in delay: SD answers a step number (00 = 30 ms … 33 = 3000 ms).
ok(sdCodeToMs(0) === 30 && sdCodeToMs(1) === 50 && sdCodeToMs(4) === 200 && sdCodeToMs(6) === 300 && sdCodeToMs(33) === 3000, 'break-in delay steps to ms');
ok(sdMsToCode(200) === 4 && sdMsToCode(3000) === 33 && sdMsToCode(30) === 0, 'break-in delay ms to steps');

// And the real thing: count polls over one second with the radio connected.
const sim = new SimFt710Transport();
let sent = 0;
const write = sim.write.bind(sim);
sim.write = async (d: Uint8Array) => { sent++; return write(d); };
const rig = new Ft710(sim, { pollMs: undefined });
await rig.connect();
sent = 0;
await new Promise((r) => setTimeout(r, 1000));
await rig.disconnect();
ok(sent < 200, `about five rounds of polling a second, not a flood (${sent} commands in 1 s)`);

console.log(failed ? `\n${failed} FAILED` : '\nAll radio option tests passed');
(globalThis as any).process.exit(failed ? 1 : 0);
