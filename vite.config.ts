import { defineConfig } from 'vite';
import { readFileSync } from 'node:fs';
const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));
// Relative base so the same build works on GitHub Pages (sub-path), Electron (file://) and Capacitor.
// ft8ts starts its decoder workers with new URL('./ft8ts-worker.mjs', import.meta.url): keep it out of
// dependency pre-bundling so that URL still resolves, and emit workers as ES modules.
export default defineConfig({
  base: './',
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  optimizeDeps: { exclude: ['@e04/ft8ts'] },
  worker: { format: 'es' },
  build: { target: 'es2022', chunkSizeWarningLimit: 1000 }, // the DXCC data chunk (~770 kB) loads on demand
});
