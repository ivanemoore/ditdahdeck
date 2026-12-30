import { defineConfig } from 'vite';
import { readFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));
// Which code a build is (the commit and when it was built), for the diagnostics: local builds keep the release's version.
const commit = (() => { try { return execSync('git rev-parse --short=10 HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { return ''; } })();
const build = `${commit || 'unknown'} built ${new Date().toISOString().slice(0, 16).replace('T', ' ')}Z`;
// Relative base so the same build works on GitHub Pages (sub-path), Electron (file://) and Capacitor.
// ft8ts starts its decoder workers with new URL('./ft8ts-worker.mjs', import.meta.url): keep it out of
// dependency pre-bundling so that URL still resolves, and emit workers as ES modules.
// version.json goes next to the built app, so phones can see when a newer version is out (src/update.ts).
const versionFile = {
  name: 'version-json',
  generateBundle(this: { emitFile: (f: { type: 'asset'; fileName: string; source: string }) => void }) {
    this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ version: pkg.version, date: new Date().toISOString().slice(0, 10) }) });
  },
};
export default defineConfig({
  base: './',
  plugins: [versionFile],
  define: { __APP_VERSION__: JSON.stringify(pkg.version), __APP_BUILD__: JSON.stringify(build) },
  optimizeDeps: { exclude: ['@e04/ft8ts'] },
  worker: { format: 'es' },
  build: { target: 'es2022', chunkSizeWarningLimit: 1000 }, // the DXCC data chunk (~770 kB) loads on demand
});
