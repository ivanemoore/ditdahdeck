// Callsign → DXCC entity, using the AD1C country files (via Ham2K's libraries, MIT).
// The data is ~1 MB, so it's loaded on first use (FT8 mode) rather than with the app.
export interface DxccInfo { dxcc: number; name: string; continent: string; prefix: string }

type Lookup = (call: string) => DxccInfo | null;
let lookup: Lookup | null = null;
let loading: Promise<void> | null = null;
const cache = new Map<string, DxccInfo | null>();

export function loadDxcc(): Promise<void> {
  loading ??= (async () => {
    const [cf, cs] = await Promise.all([import('@ham2k/lib-country-files'), import('@ham2k/lib-callsigns')]);
    cf.useBuiltinCountryFile();
    lookup = (call) => {
      const info = cf.analyzeFromCountryFile(cs.parseCallsign(call));
      return info.dxccCode ? { dxcc: info.dxccCode, name: info.entityName ?? '', continent: info.continent ?? '', prefix: info.entityPrefix ?? '' } : null;
    };
  })();
  return loading;
}

export const dxccReady = () => lookup !== null;

/** Entity for a callsign, or null if unknown or the data isn't loaded yet. */
export function dxccOf(call: string): DxccInfo | null {
  if (!lookup || !call) return null;
  const k = call.toUpperCase();
  if (cache.has(k)) return cache.get(k)!;
  let v: DxccInfo | null = null;
  try { v = lookup(k); } catch { v = null; }
  cache.set(k, v);
  return v;
}
