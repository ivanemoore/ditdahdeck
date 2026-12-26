// The Yaesu radios that speak the "new CAT" (two-letter ASCII commands ending in ';'), and how they differ.
// Taken from Hamlib's Yaesu backends (rigs/yaesu/newcat.c, ft891.c, ft991.c, ftdx10.c, ftdx101*.c, ft710.c, ftx1/):
// which commands each radio has, its power range and bands, and its meter calibrations.

export type YaesuModelId = 'ft710' | 'ft891' | 'ft991' | 'ftdx10' | 'ftdx101d' | 'ftdx101mp' | 'ftx1';

export interface YaesuModel {
  id: YaesuModelId;
  label: string;
  /** What the radio answers to ID; (four digits). */
  ids: string[];
  bands: string[];
  maxW: number;
  minW: number;
  /** Clarifier: 'cf' = CF command (RX/TX switches + offset); 'rt' = RT/XT on/off + RU/RD/RC offset;
   *  'rc' = offset only (RU/RD/RC; no on/off over CAT). */
  clar: 'cf' | 'rt' | 'rc';
  /** Split: 'st' = ST0/ST1; 'ft' = FT2/FT3 (TX on VFO-A/B, read back as FT0/FT1). */
  split: 'st' | 'ft';
  /** Has VS (VFO select). Without it DitDahDeck stays on VFO-A. */
  vs: boolean;
  /** Digits of the memory channel at the start of the IF answer (3, or 5 on the FTX-1). */
  ifP1: number;
  /** Tuner start command. */
  tune: string;
  hasTuner: boolean;
  /** The FT-710/FTDX10/FTDX101 filter width table (SH0) and the full receive panel. */
  family710: boolean;
  /** PC is whole watts ('pc'), or the FTX-1's PC1 (Field head, tenths) / PC2 (SPA-1, watts). */
  power: 'pc' | 'ftx1';
  /** Raw S-meter reading at S9. */
  s9: number;
  /** RM5 (PO) raw → watts; empty = show the bar only. */
  po: [number, number][];
  /** RM8 (VDD) raw → volts; empty = don't show. */
  vd: [number, number][];
  /** A note for Settings. */
  note: string;
}

const HF6 = ['160', '80', '60', '40', '30', '20', '17', '15', '12', '10', '6'];
// FT-710: measured on K7STY's radio into a dummy load with a Surecom wattmeter (Dec 2026): RM5 64 = 10.1 W, 97 = 25.4 W,
// 137 = 53.4 W, 193 = 107.7 W (32 = 2.5 W from the curve's shape). Hamlib's points read 16 W at 10 W and 91 W at 108 W.
const PO_710: [number, number][] = [[0, 0], [32, 2.5], [64, 10.1], [97, 25.4], [137, 53.4], [193, 107.7]];
/** Hamlib's FT-710/FTDX10 points, kept for the FTDX10 until someone measures one. */
const PO_10: [number, number][] = [[0, 0], [27, 5], [94, 25], [147, 50], [176, 75], [205, 100]];
const PO_991: [number, number][] = [[0, 0], [10, 0.8], [50, 8], [100, 26], [150, 54], [200, 92], [250, 140]];
const PO_101D: [number, number][] = [[0, 0], [38, 5], [94, 25], [147, 50], [176, 75], [205, 100]];
const PO_101MP: [number, number][] = [[0, 0], [30, 5], [69, 20], [98, 40], [119, 60], [139, 80], [160, 100], [173, 120], [185, 140], [198, 160], [210, 180], [225, 200], [255, 210]];
const VD_138: [number, number][] = [[0, 0], [192, 13.8]];
const VD_DEFAULT: [number, number][] = [[0, 0], [196, 13.8], [255, 17.95]];
const VD_200W: [number, number][] = [[0, 0], [196, 50], [255, 65]];

const CAT_NOTE = 'set CAT RATE (CAT-1 RATE) to the baud rate chosen here (38400), and pick its Enhanced COM port (the first of the two)';

export const YAESU_MODELS: Record<YaesuModelId, YaesuModel> = {
  ft710: { id: 'ft710', label: 'FT-710', ids: ['0800'], bands: HF6, maxW: 100, minW: 5, clar: 'cf', split: 'st', vs: true, ifP1: 3, tune: 'AC003;', hasTuner: true, family710: true, power: 'pc', s9: 130, po: PO_710, vd: VD_138, note: '' },
  ft891: {
    id: 'ft891', label: 'FT-891', ids: ['0650', '0135'], bands: HF6, maxW: 100, minW: 5, clar: 'rc', split: 'st', vs: false, ifP1: 3, tune: 'AC002;', hasTuner: false, family710: false, power: 'pc', s9: 130, po: PO_991, vd: [],
    note: `FT-891: one USB cable gives two COM ports (CAT is the Enhanced one) but no sound card: use an interface (e.g. a Digirig) on the DATA jack for FT8. In the menu ${CAT_NOTE.replace(', and pick its Enhanced COM port (the first of the two)', '')}. Tune works only with an external FC-50 tuner.`,
  },
  ft991: {
    id: 'ft991', label: 'FT-991 / FT-991A', ids: ['0570', '0670'], bands: [...HF6, '2', '70c'], maxW: 100, minW: 5, clar: 'rt', split: 'ft', vs: false, ifP1: 3, tune: 'AC002;', hasTuner: true, family710: false, power: 'pc', s9: 130, po: PO_991, vd: VD_138,
    note: `FT-991/991A: one USB cable gives CAT and a sound card ("USB Audio CODEC"). In the menu ${CAT_NOTE}; for FT8 set the data input to the rear/USB audio in the radio's menu. 2 m and 70 cm are 50 W.`,
  },
  ftdx10: { id: 'ftdx10', label: 'FTDX10', ids: ['0761'], bands: HF6, maxW: 100, minW: 5, clar: 'cf', split: 'st', vs: true, ifP1: 3, tune: 'AC002;', hasTuner: true, family710: true, power: 'pc', s9: 130, po: PO_10, vd: VD_138, note: `FTDX10: one USB cable gives CAT and a sound card. In the menu ${CAT_NOTE}; for FT8 set the data modulation source to the rear/USB audio.` },
  ftdx101d: { id: 'ftdx101d', label: 'FTDX101D', ids: ['0681'], bands: HF6, maxW: 100, minW: 5, clar: 'rt', split: 'st', vs: true, ifP1: 3, tune: 'AC002;', hasTuner: true, family710: true, power: 'pc', s9: 160, po: PO_101D, vd: VD_DEFAULT, note: `FTDX101D: one USB cable gives CAT and a sound card. In the menu ${CAT_NOTE}; for FT8 set the data modulation source to the rear/USB audio.` },
  ftdx101mp: { id: 'ftdx101mp', label: 'FTDX101MP', ids: ['0682'], bands: HF6, maxW: 200, minW: 5, clar: 'rt', split: 'st', vs: true, ifP1: 3, tune: 'AC002;', hasTuner: true, family710: true, power: 'pc', s9: 160, po: PO_101MP, vd: VD_200W, note: `FTDX101MP: one USB cable gives CAT and a sound card. In the menu ${CAT_NOTE}; for FT8 set the data modulation source to the rear/USB audio.` },
  ftx1: {
    id: 'ftx1', label: 'FTX-1', ids: ['0840'], bands: [...HF6, '2', '70c'], maxW: 10, minW: 0.5, clar: 'cf', split: 'st', vs: true, ifP1: 5, tune: 'AC002;', hasTuner: false, family710: false, power: 'ftx1', s9: 130, po: [], vd: [],
    note: 'FTX-1: CAT over its USB port at 38400 baud. With the Field head power is 0.5–10 W (6 W on its battery); with the SPA-1 amplifier 5–100 W, which DitDahDeck notices when it connects. Tune needs the SPA-1\'s tuner.',
  },
};

export const yaesuModel = (id: string): YaesuModel => YAESU_MODELS[id as YaesuModelId] ?? YAESU_MODELS.ft710;
export const isYaesuNew = (id: string): boolean => id in YAESU_MODELS;

/** Straight lines between calibration points (raw → value). */
export function interpCal(points: [number, number][], raw: number): number {
  if (raw <= points[0][0]) return points[0][1] * (points[0][0] ? raw / points[0][0] : 1);
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i - 1], [x1, y1] = points[i];
    if (raw <= x1) return y0 + ((raw - x0) / (x1 - x0)) * (y1 - y0);
  }
  const [xa, ya] = points[points.length - 2], [xb, yb] = points[points.length - 1];
  return yb + ((raw - xb) / (xb - xa)) * (yb - ya);
}

/** The FTX-1's PC answer: "PC1005" / "PC15.5" (Field head, watts with an optional tenth) or "PC2100" (SPA-1, watts). */
export function parseFtx1Power(body: string): { head: 1 | 2; watts: number } | null {
  const m = /^([12])(\d{1,3}(?:\.\d)?)$/.exec(body);
  if (!m) return null;
  return { head: m[1] === '2' ? 2 : 1, watts: parseFloat(m[2]) };
}
export function formatFtx1Power(head: 1 | 2, w: number): string {
  if (head === 2) return `PC2${String(Math.round(w)).padStart(3, '0')};`;
  const tenths = Math.round(w * 10);
  return tenths % 10 === 0 ? `PC1${String(tenths / 10).padStart(3, '0')};` : `PC1${Math.floor(tenths / 10)}.${tenths % 10};`;
}
