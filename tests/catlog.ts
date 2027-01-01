// The CAT log hides repeated polls but never keying (Jan 2027: a diagnostics report showed TX1 at 01:15 with no TX0,
// because TX0; matched the poll pattern and one had been sent within the minute).
import assert from 'node:assert/strict';
import { isPollRequest, isPttCommand } from '../src/catlog';

for (const c of ['TX0;', 'TX1;', 'TX2;', 'RX;', ' TX0; ']) { assert.ok(isPttCommand(c), c); assert.ok(!isPollRequest(c), `${c} is never hidden`); }
for (const c of ['FA;', 'IF;', 'RM5;', 'PC;', 'TX;', 'FE FE 88 E0 03 FD', 'FE FE 88 E0 15 02 FD']) assert.ok(isPollRequest(c), `${c} is a poll`);
for (const c of ['FA014074000;', 'MD0C;', 'PC045;', 'FE FE 88 E0 1C 00 01 FD', 'FE FE 88 E0 1C 00 00 FD']) assert.ok(!isPollRequest(c), `${c} is a set command: shown`);
console.log('PASS  CAT log: polls hidden, key and un-key (TX0/TX1/RX, Icom 1C 00) always shown');
