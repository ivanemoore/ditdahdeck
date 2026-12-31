// Decodes a Q65 period off the main thread (a few seconds at most; the codec is WSJT-X's, as WebAssembly).
import { decodeQ65, type Q65Opts } from './wsjt/q65';

self.onmessage = async (e: MessageEvent<{ id: number; samples: Float32Array; opts: Q65Opts }>) => {
  const { id, samples, opts } = e.data;
  try { (self as unknown as Worker).postMessage({ id, decodes: await decodeQ65(samples, opts) }); }
  catch (err) { (self as unknown as Worker).postMessage({ id, error: (err as Error).message }); }
};
