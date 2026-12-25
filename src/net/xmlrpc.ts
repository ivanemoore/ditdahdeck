// XML-RPC (as FLRig and fldigi speak it) over a plain TCP connection: an HTTP/1.1 POST per call on one kept-open
// connection, reopened when the other end closes it. Done over TCP rather than with an HTTP library because these are
// plain-HTTP services on this computer or the local network, which the desktop app's and Android's HTTP stacks refuse.
import type { Transport } from '../radio/types';

export type XmlValue = string | number | boolean | XmlValue[];

const escXml = (s: string) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!);

export function encodeValue(v: XmlValue): string {
  if (Array.isArray(v)) return `<value><array><data>${v.map(encodeValue).join('')}</data></array></value>`;
  if (typeof v === 'boolean') return `<value><boolean>${v ? 1 : 0}</boolean></value>`;
  if (typeof v === 'number') return Number.isInteger(v) ? `<value><i4>${v}</i4></value>` : `<value><double>${v}</double></value>`;
  return `<value><string>${escXml(v)}</string></value>`;
}
export function encodeCall(method: string, params: XmlValue[] = []): string {
  return `<?xml version="1.0"?><methodCall><methodName>${escXml(method)}</methodName><params>${params.map((p) => `<param>${encodeValue(p)}</param>`).join('')}</params></methodCall>`;
}

const unesc = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');

/** Parse one <value>…</value> (the first one in `xml`). Untyped values are strings, as XML-RPC says. */
function parseValue(xml: string): { v: XmlValue; rest: string } {
  const m = /<value>\s*/.exec(xml);
  if (!m) return { v: '', rest: '' };
  let s = xml.slice(m.index + m[0].length);
  const tag = /^<(\w+)\s*(\/?)>/.exec(s);
  if (!tag) { const end = s.indexOf('</value>'); return { v: unesc(s.slice(0, end)), rest: s.slice(end + 8) }; }
  if (tag[2] === '/') { s = s.slice(tag[0].length); const end = s.indexOf('</value>'); return { v: '', rest: s.slice(end + 8) }; }
  const t = tag[1];
  s = s.slice(tag[0].length);
  if (t === 'array') {
    const out: XmlValue[] = [];
    s = s.replace(/^\s*<data>\s*/, '');
    while (/^\s*<value>/.test(s)) { const r = parseValue(s); out.push(r.v); s = r.rest; }
    s = s.replace(/^\s*<\/data>\s*<\/array>\s*<\/value>/, '');
    return { v: out, rest: s };
  }
  const close = `</${t}>`;
  const end = s.indexOf(close);
  const raw = unesc(s.slice(0, end));
  s = s.slice(end + close.length).replace(/^\s*<\/value>/, '');
  const v: XmlValue = t === 'i4' || t === 'int' ? parseInt(raw, 10) : t === 'double' ? parseFloat(raw) : t === 'boolean' ? raw.trim() === '1' : raw;
  return { v, rest: s };
}

/** The result of a methodResponse (throws on a fault). */
export function parseResponse(xml: string): XmlValue {
  if (/<fault>/.test(xml)) {
    const msg = /<name>faultString<\/name>\s*<value>(?:<string>)?([\s\S]*?)(?:<\/string>)?<\/value>/.exec(xml)?.[1];
    throw new Error(msg ? unesc(msg) : 'XML-RPC fault');
  }
  const i = xml.indexOf('<params>');
  if (i < 0) return '';
  return parseValue(xml.slice(i)).v;
}

/** XML-RPC client over a TCP transport (reconnects for each call after the server closes the connection). */
export class XmlRpcClient {
  private buf = new Uint8Array(0);
  private waiter: (() => void) | null = null;
  private connected = false;
  private chain: Promise<unknown> = Promise.resolve();
  timeoutMs = 2500;
  onLog: ((dir: 'tx' | 'rx', t: string) => void) | null = null;
  constructor(private t: Transport, private host: string) {
    t.onData = (d) => { const n = new Uint8Array(this.buf.length + d.length); n.set(this.buf); n.set(d, this.buf.length); this.buf = n; const w = this.waiter; this.waiter = null; w?.(); };
    t.onClose = () => { this.connected = false; const w = this.waiter; this.waiter = null; w?.(); };
  }
  async close() { this.connected = false; await this.t.close(); }

  /** Wait until a whole HTTP response is in the buffer; return its body. */
  private async response(deadline: number): Promise<string> {
    for (;;) {
      const text = new TextDecoder('latin1').decode(this.buf);
      const he = text.indexOf('\r\n\r\n');
      if (he >= 0) {
        const head = text.slice(0, he);
        const len = Number(/content-length:\s*(\d+)/i.exec(head)?.[1] ?? NaN);
        const bodyStart = he + 4;
        if (Number.isFinite(len) && this.buf.length >= bodyStart + len) {
          const body = new TextDecoder().decode(this.buf.slice(bodyStart, bodyStart + len));
          this.buf = this.buf.slice(bodyStart + len);
          if (/connection:\s*close/i.test(head)) this.connected = false;
          return body;
        }
        if (!Number.isFinite(len) && !this.connected) { const body = text.slice(bodyStart); this.buf = new Uint8Array(0); return body; }
      }
      if (!this.connected) throw new Error('The connection closed before the answer');
      const left = deadline - Date.now();
      if (left <= 0) throw new Error('No answer');
      await new Promise<void>((r) => { this.waiter = r; setTimeout(r, Math.min(left, 200)); });
    }
  }

  call(method: string, params: XmlValue[] = []): Promise<XmlValue> {
    const run = this.chain.then(async () => {
      if (!this.connected) { await this.t.close().catch(() => undefined); await this.t.open(); this.connected = true; this.buf = new Uint8Array(0); }
      const body = new TextEncoder().encode(encodeCall(method, params));
      const head = `POST /RPC2 HTTP/1.1\r\nHost: ${this.host}\r\nUser-Agent: DitDahDeck\r\nContent-Type: text/xml\r\nContent-Length: ${body.length}\r\n\r\n`;
      const req = new Uint8Array(head.length + body.length);
      req.set(new TextEncoder().encode(head)); req.set(body, head.length);
      this.onLog?.('tx', `${method}(${params.map((p) => JSON.stringify(p)).join(', ')})`);
      await this.t.write(req);
      const res = parseResponse(await this.response(Date.now() + this.timeoutMs));
      this.onLog?.('rx', `${method} → ${JSON.stringify(res)}`);
      return res;
    });
    this.chain = run.catch(() => undefined);
    return run;
  }
}
