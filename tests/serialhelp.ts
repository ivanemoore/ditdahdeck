import assert from 'node:assert/strict';
import { serialOpenHelp } from '../src/transport/webserial';
const raw = "Failed to execute 'open' on 'SerialPort': Failed to open serial port.";
const lin = serialOpenHelp(raw, 'Mozilla/5.0 (X11; Linux aarch64) Electron');
assert.ok(lin.includes('dialout') && lin.includes('ModemManager'));
assert.ok(serialOpenHelp(raw, 'Mozilla/5.0 (Windows NT 10.0)').includes('Device Manager'));
assert.ok(!serialOpenHelp(raw, 'Mozilla/5.0 (Linux; Android 15)').includes('dialout'));
assert.equal(serialOpenHelp('Timed out', 'Linux'), 'Timed out');
console.log('PASS serial open help'); console.log('All serial help tests passed');
