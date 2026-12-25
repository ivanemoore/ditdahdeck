// JS8 decoding off the main thread: one 12 kHz cycle in, the decoded frames out.
import { Js8Decoder, JS8_SUBMODES, type Js8Submode } from './js8/js8';

const decoders = new Map<string, Js8Decoder>();
self.onmessage = (e: MessageEvent<{ id: number; samples: Float32Array; submode: Js8Submode['name']; nfa?: number; nfb?: number; nfqso?: number }>) => {
  const { id, samples, submode, nfa, nfb, nfqso } = e.data;
  try {
    let d = decoders.get(submode);
    if (!d) { d = new Js8Decoder(JS8_SUBMODES[submode]); decoders.set(submode, d); }
    const t0 = performance.now();
    const decodes = d.decode(samples, { nfa, nfb, nfqso });
    (self as unknown as Worker).postMessage({ id, decodes, ms: Math.round(performance.now() - t0) });
  } catch (err) {
    (self as unknown as Worker).postMessage({ id, error: (err as Error).message });
  }
};
