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

export function applyTheme(id: string, accent?: string) {
  const t = THEMES.find((x) => x.id === id) ?? THEMES[0];
  const r = document.documentElement.style;
  for (const [k, v] of Object.entries(t.vars)) r.setProperty(k, v);
  if (accent) r.setProperty('--accent', accent);
  r.setProperty('color-scheme', t.scheme);
  document.documentElement.dataset.theme = t.id;
}
