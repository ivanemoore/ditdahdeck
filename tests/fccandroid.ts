// The Android FCC database builder (RigFccPlugin.java) gives the same lines as the desktop one (electron/fcc.cjs):
// active licenses only, the licensee record first, names and cities in title case, 5-digit ZIP. Compiles the plugin
// against small stand-ins for Capacitor with javac and runs both on a made-up l_amat.zip. Skipped without javac.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { deflateRawSync, gunzipSync } from 'node:zlib';

const require = createRequire(import.meta.url);
try { execFileSync('javac', ['-version'], { stdio: 'ignore' }); } catch { console.log('SKIP  no javac'); process.exit(0); }

const dir = mkdtempSync(join(tmpdir(), 'fcc-'));
// A zip with HD.dat and EN.dat (deflated), written by hand.
function zip(files: Record<string, string>): Buffer {
  const parts: Buffer[] = [], cd: Buffer[] = [];
  let off = 0;
  for (const [name, text] of Object.entries(files)) {
    const raw = Buffer.from(text, 'latin1'), comp = deflateRawSync(raw), nm = Buffer.from(name);
    const crc = (() => { let c = ~0; for (const b of raw) { c ^= b; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); } return ~c >>> 0; })();
    const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(8, 8); lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(comp.length, 18); lh.writeUInt32LE(raw.length, 22); lh.writeUInt16LE(nm.length, 26);
    const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(8, 10); ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(comp.length, 20); ch.writeUInt32LE(raw.length, 24); ch.writeUInt16LE(nm.length, 28); ch.writeUInt32LE(off, 42);
    parts.push(lh, nm, comp); cd.push(ch, nm); off += 30 + nm.length + comp.length;
  }
  const cdb = Buffer.concat(cd), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(cd.length / 2, 8); end.writeUInt16LE(cd.length / 2, 10); end.writeUInt32LE(cdb.length, 12); end.writeUInt32LE(off, 16);
  return Buffer.concat([...parts, cdb, end]);
}
const en = (usi: number, call: string, typ: string, first: string, mi: string, last: string, ent: string, city: string, st: string, zp: string) => {
  const f = Array(30).fill(''); Object.assign(f, { 0: 'EN', 1: String(usi), 4: call, 5: typ, 7: ent, 8: first, 10: mi, 11: last, 16: city, 17: st, 18: zp }); return f.join('|');
};
const zipPath = join(dir, 'l_amat.zip');
writeFileSync(zipPath, zip({
  'HD.dat': 'HD|101|x|x|N0CALL|A\r\nHD|102|x|x|N0XYZ|C\r\nHD|103|x|x|N0CLB|A\r\nHD|104|x|x|N0DUP|A\r\n',
  'EN.dat': [en(101, 'N0CALL', 'L', 'JOHN', 'Q', 'SMITH III', '', 'SAN JOSE', 'ca', '950051234'), en(102, 'N0XYZ', 'L', 'A', '', 'B', '', 'X', 'NY', '10001'),
    en(103, 'N0CLB', 'CL', '', '', '', '', '', 'PA', ''), en(103, 'N0CLB', 'L', '', '', '', "O'NEIL RADIO CLUB", 'ERIE', 'PA', '16501'),
    en(104, 'N0DUP', 'CE', 'JANE', '', 'DOE', '', 'MIAMI', 'FL', '33101')].join('\r\n') + '\r\n',
}));

const src = join(dir, 'src'), pkg = join(src, 'com/ditdahdeck/app');
mkdirSync(pkg, { recursive: true });
writeFileSync(join(pkg, 'RigFccPlugin.java'), readFileSync('android/app/src/main/java/com/ditdahdeck/app/RigFccPlugin.java', 'utf8').replace('private int buildFromZip', 'int buildFromZip'));
// Reading the built file in pieces: the offset comes from JavaScript as an Integer (Capacitor's getLong ignored it, so
// every piece was the first one and the second failed with "offset is out of bounds", Dec 2026).
writeFileSync(join(pkg, 'R.java'), 'package com.ditdahdeck.app; public class R { public static void main(String[] a) throws Exception { java.nio.file.Files.write(new java.io.File(a[0], "fcc-callsigns.txt.gz").toPath(), "0123456789".getBytes()); RigFccPlugin p = new RigFccPlugin(); com.getcapacitor.PluginCall c = new com.getcapacitor.PluginCall(); c.data.put("offset", Integer.valueOf(4)); c.data.put("length", Integer.valueOf(3)); p.read(c); System.out.println(new String(java.util.Base64.getDecoder().decode((String) c.result.get("data")))); } }');
writeFileSync(join(pkg, 'T.java'), 'package com.ditdahdeck.app; public class T { public static void main(String[] a) throws Exception { System.out.println(new RigFccPlugin().buildFromZip(new java.io.File(a[0]), new java.io.File(a[1]))); } }');
const java = (d: string): string[] => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? java(p) : p.endsWith('.java') ? [p] : []; });
execFileSync('javac', ['-nowarn', '-d', join(dir, 'out'), ...java('tests/fixtures/javastubs'), ...java(src)], { stdio: ['ignore', 'ignore', 'inherit'] });
const outGz = join(dir, 'out.gz');
const count = Number(execFileSync('java', ['-cp', join(dir, 'out'), 'com.ditdahdeck.app.T', zipPath, outGz], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim());
const piece = execFileSync('java', [`-Dcachedir=${dir}`, '-cp', join(dir, 'out'), 'com.ditdahdeck.app.R', dir], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim();
assert.equal(piece, '456', 'read() uses the offset JavaScript sends (an Integer)');
const javaLines = gunzipSync(readFileSync(outGz)).toString('utf8').trim().split('\n').sort();
const nodeLines = [...(await require('../electron/fcc.cjs').buildFromZip(zipPath) as Map<string, string>).values()].sort();

assert.equal(count, 3);
assert.deepEqual(javaLines, nodeLines);
assert.deepEqual(javaLines, ['N0CALL|John Q Smith III|San Jose|CA|95005', 'N0CLB|O\'Neil Radio Club|Erie|PA|16501', 'N0DUP|Jane Doe|Miami|FL|33101']);
assert.match(readFileSync('android/app/src/main/java/com/ditdahdeck/app/MainActivity.java', 'utf8'), /registerPlugin\(RigFccPlugin\.class\)/);
assert.match(readFileSync('src/main.ts', 'utf8'), /platform !== 'electron' && platform !== 'android'/);
// Android adds Accept-Encoding by itself; without an Accept-Language too, the FCC's server answers HTTP 403.
assert.match(readFileSync('android/app/src/main/java/com/ditdahdeck/app/RigFccPlugin.java', 'utf8'), /setRequestProperty\("Accept-Language", "[^"]+"\)/);
console.log('PASS  Android FCC builder matches the desktop one, and reads the built file in pieces at the right offsets');
