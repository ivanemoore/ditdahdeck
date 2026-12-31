// Start-up size: the main bundle stays under budget, and the parts loaded only when used (the Q65 codec, MSK144 and
// SSTV) aren't in it. Builds into a temporary folder.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const out = mkdtempSync(join(tmpdir(), 'ddd-bundle-'));
try {
  const r = spawnSync('npx', ['vite', 'build', '--outDir', out, '--emptyOutDir', '--logLevel', 'error'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const main = readdirSync(join(out, 'assets')).find((f) => /^index-.*\.js$/.test(f))!;
  const js = readFileSync(join(out, 'assets', main), 'utf8'), kb = statSync(join(out, 'assets', main)).size / 1024;
  assert.ok(kb < 1450, `the main bundle is under 1450 kB (${kb.toFixed(0)} kB)`);
  // The Q65 codec is base64 WebAssembly starting with "AGFzbQ" ("\0asm"); MSK144's and SSTV's code by their names.
  assert.ok(!js.includes('AGFzbQ'), 'the Q65 WebAssembly codec loads only when Q65 is used');
  assert.ok(!/Msk144Decoder|msk144Tones/.test(js), 'MSK144 loads only when used');
  assert.ok(!/Robot 72|Scottie 2/.test(js), 'the SSTV decoder loads only when SSTV is picked');
  console.log(`PASS  start-up bundle ${kb.toFixed(0)} kB, with Q65, MSK144 and SSTV loaded only when used`);
} finally { rmSync(out, { recursive: true, force: true }); }
