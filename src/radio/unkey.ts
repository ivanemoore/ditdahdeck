// The CAT command that stops a radio transmitting, as bytes: the Android transmit watchdog sends it from the app's
// native side if the page stops answering while transmitting (the page can't, if it's hung).
import type { RigModel } from '../settings';

const ascii = (s: string) => new TextEncoder().encode(s);
const YAESU = new Set<RigModel>(['ft710', 'ft891', 'ft991', 'ftdx10', 'ftdx101d', 'ftdx101mp', 'ftx1']);
const RX = new Set<RigModel>(['ts480', 'ts590', 'ts890', 'ts990', 'kx2', 'kx3', 'k3', 'k4', 'trusdx']);
const CIV_DEFAULT: Partial<Record<RigModel, number>> = { ic7300: 0x94, ic7610: 0x98, ic9700: 0xa2, ic7100: 0x88, ic705: 0xa4, x6100: 0xa4, x6200: 0xa4, g90: 0x70, g106: 0x70, x5105: 0x70 };

/** The "receive" command for this radio, or null for radios not keyed over a serial CAT port (network, no CAT). */
export function unkeyBytes(rig: RigModel, civAddr?: number): Uint8Array | null {
  if (YAESU.has(rig)) return ascii('TX0;');
  if (RX.has(rig)) return ascii('RX;');
  if (rig === 'qmx') return ascii('TQ0;');
  if (rig === 'ft817' || rig === 'ft857' || rig === 'ft897') return new Uint8Array([0, 0, 0, 0, 0x88]);
  const addr = civAddr ?? CIV_DEFAULT[rig];
  if (addr !== undefined) return new Uint8Array([0xfe, 0xfe, addr, 0xe0, 0x1c, 0x00, 0x00, 0xfd]);
  return null;
}
