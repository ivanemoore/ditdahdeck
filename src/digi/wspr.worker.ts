// Decodes one WSPR cycle off the main thread (it takes a second or more).
import { decodeWspr, toBaseband } from './wsprdec';

self.onmessage = (e: MessageEvent<{ samples: Float32Array; rate: number; dialHz: number; id: number }>) => {
  const { samples, rate, dialHz, id } = e.data;
  try {
    const bb = toBaseband(samples, rate);
    (self as unknown as Worker).postMessage({ id, spots: decodeWspr(bb.i, bb.q, dialHz) });
  } catch (err) {
    (self as unknown as Worker).postMessage({ id, error: (err as Error).message });
  }
};
