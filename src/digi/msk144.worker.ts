// Decodes MSK144 off the main thread: one decoder a T/R period (it keeps the noise level and the dupe check), fed the
// period's audio in parts as it comes in.
import { decodeMsk144Part, Msk144Decoder } from './wsjt/msk144';

const decoders = new Map<number, Msk144Decoder>();
self.onmessage = (e: MessageEvent<{ id: number; slot: number; samples: Float32Array; t0: number; rxHz: number; tol: number; depth: 1 | 2 | 3 }>) => {
  const { id, slot, samples, t0, rxHz, tol, depth } = e.data;
  try {
    let dec = decoders.get(slot);
    if (!dec) { dec = new Msk144Decoder({ rxHz, tol, depth }); decoders.set(slot, dec); for (const k of decoders.keys()) if (k < slot - 120_000) decoders.delete(k); }
    (self as unknown as Worker).postMessage({ id, decodes: decodeMsk144Part(dec, samples, t0) });
  } catch (err) {
    (self as unknown as Worker).postMessage({ id, error: (err as Error).message });
  }
};
