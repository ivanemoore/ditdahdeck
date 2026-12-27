// Build DitDahDeck's offline US callsign database from the FCC's weekly amateur license file (l_amat.zip).
// Streams the ~170 MB zip to a temp file, reads HD.dat (license status) and EN.dat (names/addresses) straight
// out of the zip with Node's zlib (no extra packages), and returns "CALL|Name|City|ST|ZIP" lines, gzipped.
const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const { Readable } = require('stream');

const FCC_URL = 'https://data.fcc.gov/download/pub/uls/complete/l_amat.zip';

/** List the entries of a zip file (supports zip64 sizes/offsets). */
function zipEntries(file) {
  const fd = fs.openSync(file, 'r');
  try {
    const size = fs.fstatSync(fd).size;
    const tailLen = Math.min(size, 65557 + 20);
    const tail = Buffer.alloc(tailLen);
    fs.readSync(fd, tail, 0, tailLen, size - tailLen);
    let eocd = -1;
    for (let i = tailLen - 22; i >= 0; i--) if (tail.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) throw new Error('Not a zip file');
    let count = tail.readUInt16LE(eocd + 10);
    let cdSize = tail.readUInt32LE(eocd + 12);
    let cdOff = tail.readUInt32LE(eocd + 16);
    if (cdOff === 0xffffffff || count === 0xffff) { // zip64
      const loc = eocd - 20;
      if (loc >= 0 && tail.readUInt32LE(loc) === 0x07064b50) {
        const z64Off = Number(tail.readBigUInt64LE(loc + 8));
        const z = Buffer.alloc(56);
        fs.readSync(fd, z, 0, 56, z64Off);
        count = Number(z.readBigUInt64LE(32));
        cdSize = Number(z.readBigUInt64LE(40));
        cdOff = Number(z.readBigUInt64LE(48));
      }
    }
    const cd = Buffer.alloc(cdSize);
    fs.readSync(fd, cd, 0, cdSize, cdOff);
    const out = [];
    let p = 0;
    for (let n = 0; n < count && p + 46 <= cd.length && cd.readUInt32LE(p) === 0x02014b50; n++) {
      const method = cd.readUInt16LE(p + 10);
      let comp = cd.readUInt32LE(p + 20), uncomp = cd.readUInt32LE(p + 24);
      const nl = cd.readUInt16LE(p + 28), el = cd.readUInt16LE(p + 30), cl = cd.readUInt16LE(p + 32);
      let local = cd.readUInt32LE(p + 42);
      const name = cd.toString('utf8', p + 46, p + 46 + nl);
      let e = p + 46 + nl;
      const eEnd = e + el;
      while (e + 4 <= eEnd) {
        const id = cd.readUInt16LE(e), len = cd.readUInt16LE(e + 2);
        if (id === 1) {
          let q = e + 4;
          if (uncomp === 0xffffffff) { uncomp = Number(cd.readBigUInt64LE(q)); q += 8; }
          if (comp === 0xffffffff) { comp = Number(cd.readBigUInt64LE(q)); q += 8; }
          if (local === 0xffffffff) { local = Number(cd.readBigUInt64LE(q)); q += 8; }
        }
        e += 4 + len;
      }
      out.push({ name, method, comp, uncomp, local });
      p = eEnd + cl;
    }
    // Where each entry's data starts (after its local header).
    for (const ent of out) {
      const lh = Buffer.alloc(30);
      fs.readSync(fd, lh, 0, 30, ent.local);
      if (lh.readUInt32LE(0) !== 0x04034b50) throw new Error(`Bad zip entry ${ent.name}`);
      ent.data = ent.local + 30 + lh.readUInt16LE(26) + lh.readUInt16LE(28);
    }
    return out;
  } finally { fs.closeSync(fd); }
}

/** Stream one zip entry line by line. */
function eachLine(file, ent, onLine) {
  return new Promise((resolve, reject) => {
    if (!ent.comp) { resolve(); return; }
    const raw = fs.createReadStream(file, { start: ent.data, end: ent.data + ent.comp - 1 });
    const src = ent.method === 8 ? raw.pipe(zlib.createInflateRaw()) : ent.method === 0 ? raw : null;
    if (!src) { reject(new Error(`Unsupported compression in ${ent.name}`)); return; }
    let rest = '';
    src.setEncoding('latin1');
    src.on('data', (chunk) => {
      const text = rest + chunk;
      const lines = text.split('\n');
      rest = lines.pop();
      for (const l of lines) onLine(l.endsWith('\r') ? l.slice(0, -1) : l);
    });
    src.on('end', () => { if (rest) onLine(rest); resolve(); });
    src.on('error', reject);
    raw.on('error', reject);
  });
}

const title = (s) => s.toLowerCase().replace(/(^|[\s\-'.(])([a-z])/g, (m, a, b) => a + b.toUpperCase()).replace(/\b(Ii|Iii|Iv)\b/g, (m) => m.toUpperCase());

/** Read l_amat.zip → Map call → "CALL|Name|City|ST|ZIP" (active licenses only). */
async function buildFromZip(file, progress = () => {}) {
  const entries = zipEntries(file);
  const find = (n) => entries.find((e) => e.name.toUpperCase().endsWith(n));
  const hd = find('HD.DAT'), en = find('EN.DAT');
  if (!hd || !en) throw new Error('HD.dat / EN.dat not found in the FCC file');
  const active = new Set();
  let n = 0;
  await eachLine(file, hd, (l) => {
    const f = l.split('|');
    if (f[0] === 'HD' && f[5] === 'A') active.add(f[1]);
    if (++n % 200000 === 0) progress(`Reading licenses… ${n.toLocaleString()}`);
  });
  const rows = new Map();
  n = 0;
  await eachLine(file, en, (l) => {
    const f = l.split('|');
    if (f[0] !== 'EN' || !active.has(f[1])) return;
    const call = (f[4] || '').trim().toUpperCase();
    if (!call) return;
    if (rows.has(call) && f[5] !== 'L') return; // prefer the licensee record
    const person = [f[8], f[10], f[11]].map((x) => (x || '').trim()).filter(Boolean).join(' ');
    const name = title(person || (f[7] || '').trim()).replace(/\|/g, ' ');
    rows.set(call, `${call}|${name}|${title((f[16] || '').trim())}|${(f[17] || '').trim().toUpperCase()}|${(f[18] || '').trim().slice(0, 5)}`);
    if (++n % 200000 === 0) progress(`Reading names… ${n.toLocaleString()}`);
  });
  return rows;
}

async function download(url, dest, progress) {
  let r;
  try { r = await require('electron').net.fetch(url, { headers: { 'User-Agent': 'DitDahDeck' } }); } // Chromium's network stack (proxies, IPv4 fallback)
  catch { r = await fetch(url, { headers: { 'User-Agent': 'DitDahDeck' } }); }
  if (!r.ok || !r.body) throw new Error(`FCC download failed: HTTP ${r.status}`);
  const total = Number(r.headers.get('content-length')) || 0;
  let got = 0, last = 0;
  const out = fs.createWriteStream(dest);
  const src = Readable.fromWeb(r.body);
  await new Promise((resolve, reject) => {
    src.on('data', (c) => {
      got += c.length;
      if (got - last > 4e6) { last = got; progress(`Downloading from the FCC… ${(got / 1e6).toFixed(0)}${total ? ` of ${(total / 1e6).toFixed(0)}` : ''} MB`); }
    });
    src.on('error', reject); out.on('error', reject); out.on('finish', resolve);
    src.pipe(out);
  });
}

/** Download + build. Resolves to { gz: Buffer, count }. */
async function buildFccDatabase(progress = () => {}) {
  const tmp = path.join(os.tmpdir(), `ditdahdeck-l_amat-${Date.now()}.zip`);
  try {
    await download(FCC_URL, tmp, progress);
    const rows = await buildFromZip(tmp, progress);
    progress(`Packing ${rows.size.toLocaleString()} callsigns…`);
    const text = [...rows.values()].sort().join('\n');
    return { gz: zlib.gzipSync(Buffer.from(text, 'utf8'), { level: 6 }), count: rows.size };
  } finally { fs.unlink(tmp, () => {}); }
}

module.exports = { buildFccDatabase, buildFromZip, zipEntries, FCC_URL };
