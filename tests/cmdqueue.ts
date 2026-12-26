// The CAT command queue's priority lane (radio/cmdqueue.ts), and PTT going ahead of a batch of reads on real drivers.
import { CmdQueue } from '../src/radio/cmdqueue';
import { G90 } from '../src/radio/g90';
import { Ft710 } from '../src/radio/ft710';
import { SimG90Transport } from '../src/transport/sim-g90';
import { SimFt710Transport } from '../src/transport/sim-ft710';
import { pollMsFor } from '../src/settings';

let fail = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); if (!c) fail++; };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ---- The queue ----
const q = new CmdQueue();
const order: string[] = [];
const job = (name: string, ms = 10) => () => new Promise<string>((r) => setTimeout(() => { order.push(name); r(name); }, ms));
const ps = [q.run(job('r1')), q.run(job('r2')), q.run(job('r3')), q.run(job('PTT'), true), q.run(job('r4')), q.run(job('FREQ'), true)];
await Promise.all(ps);
ok(order.join() === 'r1,PTT,FREQ,r2,r3,r4', `urgent ahead of waiting reads, in their own order, after the one on the wire (${order.join()})`);
ok((await q.run(async () => 42)) === 42, 'returns the value');
let threw = false; await q.run(async () => { throw new Error('x'); }).catch(() => { threw = true; });
ok(threw && (await q.run(async () => 'next')) === 'next', 'a failed command doesn\'t stop the queue');
ok(pollMsFor('fast') === 200 && pollMsFor('slow') === 500 && pollMsFor('vslow') === 1000 && pollMsFor('normal') === undefined && pollMsFor(undefined) === undefined, 'polling rates');

// ---- G90: PTT issued behind a Rig-panel refresh (a dozen reads) goes out next ----
{
  const sim = new SimG90Transport();
  const rig = new G90(sim, { pollMs: 1000 });
  await rig.connect();
  const sent: string[] = [];
  rig.onLog = (dir, t) => { if (dir === 'tx') sent.push(t); };
  const refresh = rig.readControls!();
  await sleep(5);
  await rig.setPtt(true);
  const pttAt = sent.findIndex((t) => t.includes(' 1C 00 01 '));
  await refresh;
  const reads = sent.filter((t) => / 1[456] /.test(t) && !t.includes(' 1C ')).length;
  ok(pttAt >= 0 && pttAt <= 2, `G90: PTT sent as command ${pttAt + 1}, not after the ${reads} reads of the refresh`);
  await rig.setPtt(false);
  await rig.disconnect();
}

// ---- FT-710 (ASCII link): the same ----
{
  const sim = new SimFt710Transport();
  const rig = new Ft710(sim, { pollMs: 1000 });
  await rig.connect();
  const sent: string[] = [];
  rig.onLog = (dir, t) => { if (dir === 'tx') sent.push(t); };
  const refresh = rig.readControls!();
  await sleep(5);
  await rig.setPtt(true);
  const pttAt = sent.indexOf('TX1;');
  await refresh;
  ok(pttAt >= 0 && pttAt <= 2, `FT-710: TX1; sent as command ${pttAt + 1} of ${sent.length}, ahead of the refresh's reads`);
  await rig.setPtt(false);
  await rig.disconnect();
}

console.log(fail ? `\n${fail} failed` : '\nAll command queue tests passed');
process.exit(fail ? 1 : 0);
