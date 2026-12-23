// Colour themes: each sets the CSS variables the stylesheet uses.
export interface Theme { id: string; label: string; scheme: 'dark' | 'light'; vars: Record<string, string> }

const DARK: Record<string, string> = {
  '--bg': '#0d1217', '--bg2': '#0b0f13', '--panel': '#151d25', '--panel2': '#1c2630', '--panel3': '#10171e', '--hover': '#18222b',
  '--line': '#26333f', '--line2': '#1a242d', '--text': '#e6edf3', '--dim': '#8b9bab', '--accent': '#f5a524', '--good': '#3ddc97',
  '--warn': '#ffcc4d', '--bad': '#ff5c5c', '--tx': '#e5484d', '--sel': '#1f3a2e',
  '--tint-good': '#14201a', '--tint-good2': '#1d4d36', '--good-line': '#2b5d47', '--good-text': '#c9f7e1',
  '--tint-bad': '#3a1d22', '--bad-text': '#ffb3b8', '--tint-accent': '#2a2212', '--accent-line': '#6b5216', '--accent-text': '#ffd98a',
  '--call': '#9fd3ff', '--mode-cw': '#173547', '--mode-data': '#33204a', '--wf-bg': '#070b10',
  '--tile-filter': 'invert(1) hue-rotate(180deg) brightness(.85) contrast(.9) saturate(.6)',
};

export const THEMES: Theme[] = [
  { id: 'dark', label: 'Dark (default)', scheme: 'dark', vars: DARK },
  {
    id: 'midnight', label: 'Midnight blue', scheme: 'dark', vars: {
      ...DARK, '--bg': '#0a1020', '--bg2': '#080d1a', '--panel': '#111a30', '--panel2': '#18233f', '--panel3': '#0d1528', '--hover': '#16213a',
      '--line': '#24324f', '--line2': '#1a2540', '--dim': '#8a9bc0', '--accent': '#5aa9ff', '--good': '#4ee0b0', '--sel': '#16304a',
      '--tint-accent': '#14243d', '--accent-line': '#2d5a8c', '--accent-text': '#bcdcff', '--call': '#ffd27a',
    },
  },
  {
    id: 'slate', label: 'Slate grey', scheme: 'dark', vars: {
      ...DARK, '--bg': '#16181b', '--bg2': '#121417', '--panel': '#1e2125', '--panel2': '#272b30', '--panel3': '#1a1d20', '--hover': '#24282d',
      '--line': '#33383e', '--line2': '#2a2e33', '--dim': '#9aa1a9', '--accent': '#e0a458', '--call': '#a8cfff', '--sel': '#243329',
    },
  },
  {
    id: 'contrast', label: 'High contrast', scheme: 'dark', vars: {
      ...DARK, '--bg': '#000000', '--bg2': '#000000', '--panel': '#0a0a0a', '--panel2': '#1a1a1a', '--panel3': '#050505', '--hover': '#222',
      '--line': '#6b6b6b', '--line2': '#444', '--text': '#ffffff', '--dim': '#cfcfcf', '--accent': '#ffd400', '--good': '#00ff9c',
      '--warn': '#ffd400', '--bad': '#ff4d4d', '--call': '#7fdcff', '--good-text': '#ffffff', '--bad-text': '#ffffff', '--accent-text': '#ffffff',
    },
  },
  {
    // Dim and warm, low contrast and little blue: easy on the eyes after dark without the harsh red.
    id: 'dusk', label: 'Dusk (dim, warm)', scheme: 'dark', vars: {
      ...DARK, '--bg': '#0b0907', '--bg2': '#090705', '--panel': '#13100c', '--panel2': '#1b1610', '--panel3': '#0f0c09', '--hover': '#211b13',
      '--line': '#2b2419', '--line2': '#221c14', '--text': '#bfae90', '--dim': '#7d705b', '--accent': '#c8924a', '--good': '#8fa36a',
      '--warn': '#c9984d', '--bad': '#c06a52', '--call': '#c9b98f', '--sel': '#1f1a12',
      '--tint-good': '#141a0e', '--tint-good2': '#1d2614', '--good-line': '#3a4a26', '--good-text': '#a9bb86',
      '--tint-bad': '#24120c', '--bad-text': '#d08a72', '--tint-accent': '#21180c', '--accent-line': '#4a3618', '--accent-text': '#d6a766',
      '--wf-bg': '#060504',
      '--tile-filter': 'invert(1) hue-rotate(180deg) brightness(.55) sepia(.6) saturate(.8)',
    },
  },
  {
    id: 'night', label: 'Night (red, keeps night vision)', scheme: 'dark', vars: {
      ...DARK, '--bg': '#0a0000', '--bg2': '#080000', '--panel': '#140303', '--panel2': '#1f0606', '--panel3': '#100202', '--hover': '#240808',
      '--line': '#3d0c0c', '--line2': '#2a0808', '--text': '#ff5a4a', '--dim': '#a8302a', '--accent': '#ff3b2f', '--good': '#ff6a55',
      '--warn': '#ff7a3a', '--bad': '#ff2a1a', '--tx': '#ff1a0a', '--sel': '#2a0a0a', '--call': '#ff8a7a',
      '--tint-good': '#1c0505', '--tint-good2': '#3a0b0b', '--good-line': '#5a1414', '--good-text': '#ff8a7a',
      '--tint-bad': '#300808', '--bad-text': '#ff9a8a', '--tint-accent': '#260606', '--accent-line': '#5a1414', '--accent-text': '#ff8a7a',
      '--mode-cw': '#2a0808', '--mode-data': '#2a0808', '--wf-bg': '#050000',
      '--tile-filter': 'invert(1) hue-rotate(180deg) brightness(.6) sepia(1) saturate(5) hue-rotate(-50deg)',
    },
  },
  {
    id: 'amber', label: 'Amber terminal', scheme: 'dark', vars: {
      ...DARK, '--bg': '#0e0a03', '--bg2': '#0b0802', '--panel2': '#241a08', '--panel3': '#120d04', '--hover': '#2a1f0a',
      '--panel': '#171106', '--line': '#3d2d0f', '--line2': '#2c210b', '--text': '#ffcf7a', '--dim': '#b38a45', '--accent': '#ffb000',
      '--good': '#ffd060', '--call': '#ffe2a8', '--sel': '#2e2208',
    },
  },
  {
    id: 'light', label: 'Light (daylight / outdoors)', scheme: 'light', vars: {
      '--bg': '#f4f6f8', '--bg2': '#ffffff', '--panel': '#ffffff', '--panel2': '#e9edf1', '--panel3': '#eef1f4', '--hover': '#e3eaf1',
      '--line': '#c9d2db', '--line2': '#dde3e9', '--text': '#111a22', '--dim': '#5a6875', '--accent': '#c26a00', '--good': '#0f8a5a',
      '--warn': '#a66b00', '--bad': '#c62828', '--tx': '#d32f2f', '--sel': '#d8f2e6',
      '--tint-good': '#e3f5ec', '--tint-good2': '#bfe8d3', '--good-line': '#7cc7a3', '--good-text': '#0b4d33',
      '--tint-bad': '#fde3e3', '--bad-text': '#8e1b1b', '--tint-accent': '#fff1d9', '--accent-line': '#e0b26a', '--accent-text': '#6b4200',
      '--call': '#0b5cad', '--mode-cw': '#cfe6f7', '--mode-data': '#e6d8f5', '--wf-bg': '#070b10', '--tile-filter': 'none',
    },
  },
];

/**
 * Field mode colours, on top of the current theme: light themes get black text and dark lines, dark themes get the
 * High contrast palette. Both read better in sunlight.
 */
export function applyFieldColors(themeId: string) {
  const t = THEMES.find((x) => x.id === themeId) ?? THEMES[0];
  const r = document.documentElement.style;
  const vars: Record<string, string> = t.scheme === 'light'
    ? { '--text': '#000000', '--dim': '#2b3640', '--line': '#6d7b88', '--line2': '#9aa6b1', '--call': '#003f7d', '--bg': '#ffffff', '--panel': '#ffffff' }
    : THEMES.find((x) => x.id === 'contrast')!.vars;
  for (const [k, v] of Object.entries(vars)) if (k !== '--accent') r.setProperty(k, v);
}

/**
 * Colour-blind friendly colours, on top of the theme: the good / bad / warning colours (connected, transmitting,
 * worked, errors…) move to pairs that stay apart for that kind of colour vision (from the Okabe–Ito palette).
 * - rg (red-green, the most common): blue for good, orange-vermillion for bad, yellow for warnings.
 * - by (blue-yellow): teal-green for good, red-pink for bad, orange for warnings.
 */
export const CVD_COLORS: Record<'rg' | 'by', { good: string; bad: string; warn: string; tx: string; sigs: Record<string, string> }> = {
  rg: { good: '#56b4e9', bad: '#e66100', warn: '#f0e442', tx: '#e66100',
    sigs: { POTA: '#56b4e9', SOTA: '#e69f00', WWFF: '#f0e442', WWBOTA: '#cc79a7', LLOTA: '#0072b2', HOTA: '#d55e00', DX: '#8b9bab' } },
  by: { good: '#00c49a', bad: '#ff4b6e', warn: '#ff8c42', tx: '#ff4b6e',
    sigs: { POTA: '#00c49a', SOTA: '#ff8c42', WWFF: '#ff4b6e', WWBOTA: '#c77dff', LLOTA: '#7fd3c8', HOTA: '#ff9db0', DX: '#8b9bab' } },
};
export function applyCvdColors(kind: 'off' | 'rg' | 'by' | undefined, themeId: string) {
  document.documentElement.dataset.cvd = kind && kind !== 'off' ? kind : '';
  if (!kind || kind === 'off') return;
  const c = CVD_COLORS[kind];
  const light = (THEMES.find((x) => x.id === themeId) ?? THEMES[0]).scheme === 'light';
  const r = document.documentElement.style;
  // On light themes the same hues, darker, so they read on white.
  const shade = (hex: string) => light ? `color-mix(in srgb, ${hex} 70%, #000)` : hex;
  r.setProperty('--good', shade(c.good)); r.setProperty('--bad', shade(c.bad)); r.setProperty('--warn', shade(c.warn)); r.setProperty('--tx', shade(c.tx));
  r.setProperty('--good-line', `color-mix(in srgb, ${c.good} 55%, transparent)`);
  r.setProperty('--tint-good', `color-mix(in srgb, ${c.good} ${light ? 14 : 12}%, ${light ? '#fff' : '#000'})`);
  r.setProperty('--tint-good2', `color-mix(in srgb, ${c.good} ${light ? 28 : 30}%, ${light ? '#fff' : '#000'})`);
  r.setProperty('--tint-bad', `color-mix(in srgb, ${c.bad} ${light ? 14 : 22}%, ${light ? '#fff' : '#000'})`);
  r.setProperty('--good-text', light ? `color-mix(in srgb, ${c.good} 45%, #000)` : `color-mix(in srgb, ${c.good} 35%, #fff)`);
  r.setProperty('--bad-text', light ? `color-mix(in srgb, ${c.bad} 45%, #000)` : `color-mix(in srgb, ${c.bad} 40%, #fff)`);
}

export function applyTheme(id: string, accent?: string) {
  const t = THEMES.find((x) => x.id === id) ?? THEMES[0];
  const r = document.documentElement.style;
  for (const [k, v] of Object.entries(t.vars)) r.setProperty(k, v);
  if (accent) r.setProperty('--accent', accent);
  r.setProperty('color-scheme', t.scheme);
  document.documentElement.dataset.theme = t.id;
}
