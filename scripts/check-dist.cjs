// electron-builder beforePack hook: refuse to package without the built web app. Running electron-builder on its own
// (without npm run build first) made an app whose window stayed blank: "Failed to load URL: …/app.asar/dist/index.html
// with error: ERR_FILE_NOT_FOUND" (Dec 2026, a local Linux build).
const fs = require('fs');
const path = require('path');
exports.default = async function checkDist(context) {
  const root = path.join(__dirname, '..');
  const index = path.join(root, 'dist', 'index.html');
  if (!fs.existsSync(index)) {
    throw new Error('dist/index.html is missing: build the app first (npm run build), then run electron-builder again, '
      + 'or use npm run linux / npm run mac / npm run windows, which do both.');
  }
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  const v = JSON.parse(fs.readFileSync(path.join(root, 'dist', 'version.json'), 'utf8')).version;
  if (v !== pkg.version) throw new Error(`dist/ was built for ${v} but package.json says ${pkg.version}: run npm run build again.`);
  void context;
};
