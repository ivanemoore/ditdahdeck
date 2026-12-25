// Decodes one WSPR cycle off the main thread (it takes a second or more).
import { decodeWspr, rememberWsprCall, toBaseband } from './wsprdec';

self.onmessage = (e: MessageEvent<{ samples: Float32Array; rate: number; dialHz: number; id: number; known?: string[] }>) => {
  const { samples, rate, dialHz, id, known } = e.data;
  // Calls heard in earlier sessions, so a Type 3 message (grid + hash) shows its call straight away.
  for (const c of known ?? []) rememberWsprCall(c);
  try {
    const bb = toBaseband(samples, rate);
    (self as unknown as Worker).postMessage({ id, spots: decodeWspr(bb.i, bb.q, dialHz) });
  } catch (err) {
    (self as unknown as Worker).postMessage({ id, error: (err as Error).message });
  }
};
