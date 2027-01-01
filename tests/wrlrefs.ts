// World Radio League and the other station's references (K7STY's diagnostics, Jan 2027): a POTA + PARC hunter's
// PARC reference went as a POTA one, WRL refused it (422 "Unknown activity reference"), and the same QSOs were
// retried every 10 minutes. Each reference now goes with its own program; one WRL doesn't know is left off once
// instead of refusing the QSO. fetch is a stand-in: nothing is sent (fake calls).
import assert from 'node:assert/strict';
import { wrlContact, wrlInsert } from '../src/net/uploads';
import type { Qso } from '../src/log/qso';

const q = { id: 'w1', call: 'N0XYZ', freqHz: 14_268_000, mode: 'SSB', timeOn: '2027-01-01T21:46:00Z', rstSent: '55', rstRcvd: '55',
  theirSig: 'POTA', theirRef: 'US-1234,US-FL-8369', theirActs: [{ sig: 'POTA', ref: 'US-1234' }, { sig: 'PARC', ref: 'US-FL-8369' }] } as unknown as Qso;
const body = wrlContact(q);
assert.deepEqual(body.theirActivities, [{ ref: 'US-1234', type: 'POTA', isPrimary: true }], 'only POTA goes (PARC is not a WRL program), as POTA');

// A POTA reference WRL doesn't know: sent again without it, and uploaded.
const sent: Record<string, unknown>[] = [];
(globalThis as Record<string, unknown>).fetch = async (_url: string, init: { body: string }) => {
  const b = JSON.parse(init.body); sent.push(b);
  const refs = (b.theirActivities ?? []) as { ref: string }[];
  const bad = refs.findIndex((a) => a.ref === 'US-9999');
  if (bad >= 0) return new Response(JSON.stringify({ error: { code: 'VALIDATION_ERROR', message: 'Unknown activity reference "US-9999".', field: `theirActivities[${bad}].ref`, hint: 'Activity references must already exist in World Radio League.' } }), { status: 422 });
  return new Response('{}', { status: 201 });
};
const q2 = { ...q, theirRef: 'US-1234,US-9999', theirActs: [{ sig: 'POTA', ref: 'US-1234' }, { sig: 'POTA', ref: 'US-9999' }] } as unknown as Qso;
const r = await wrlInsert({ wrlKey: 'test-key', wrlLogbook: '' } as never, q2);
assert.equal(sent.length, 2, 'refused once, then sent without the unknown reference');
assert.deepEqual(sent[1].theirActivities, [{ ref: 'US-1234', type: 'POTA', isPrimary: true }]);
assert.ok(r.ok && /without US-9999 \(World Radio League doesn't know it\)/.test(r.message), r.message);
// Other refusals are not retried.
sent.length = 0;
(globalThis as Record<string, unknown>).fetch = async (_u: string, init: { body: string }) => { sent.push(JSON.parse(init.body)); return new Response(JSON.stringify({ error: { code: 'VALIDATION_ERROR', message: 'Bad mode', field: 'mode' } }), { status: 422 }); };
const r2 = await wrlInsert({ wrlKey: 'test-key', wrlLogbook: '' } as never, q2);
assert.ok(!r2.ok && sent.length === 1, 'a different refusal: one try, reported');
console.log('PASS  WRL: each of their references with its own program; an unknown one is left off once instead of retrying for ever');
