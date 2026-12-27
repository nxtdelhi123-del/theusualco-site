// Takes the still pictures of the packs from the 3D model.
//
//   python3 -m http.server 8770 --bind 127.0.0.1   (in the project folder)
//   node tools/shoot.js
//   python3 tools/pack_shots.py
//
// Writes PNGs to art/shots/. pack_shots.py turns them into the WebP files
// the pages use (assets/shots/).
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const OUT = path.join(__dirname, '..', 'art', 'shots');
const ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'];
const SHOTS = [
  // name, picture, shape, turn in radians (minus shows the cap side)
  ['hero-rose', 'floor-rose', 'can', -0.34],
  ['hero-passionfruit', 'floor-passionfruit', 'can', 0.30],
  ['hero-white', 'floor-white', 'can', -0.12],
  ['card-floor-rose', 'floor-rose', 'can', -0.26],
  ['card-floor-passionfruit', 'floor-passionfruit', 'can', -0.26],
  ['card-floor-fountain-blue', 'floor-fountain-blue', 'can', -0.26],
  ['card-floor-white', 'floor-white', 'can', -0.26],
  ['card-glass-spray', 'glass-spray', 'spray', -0.30],
];
(async () => {
  const b = await chromium.launch({ args: ARGS });
  const p = await (await b.newContext({ viewport: { width: 700, height: 900 }, deviceScaleFactor: 2 })).newPage();
  const errs = [];
  p.on('pageerror', e => errs.push(String(e)));
  p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto('http://localhost:8770/tools/shoot.html', { waitUntil: 'load' });
  fs.mkdirSync(OUT, { recursive: true });
  for (const [name, pic, shape, yaw] of SHOTS) {
    const url = await p.evaluate(([c, s, y]) => window.shoot(c, s, y), [pic, shape, yaw]);
    fs.writeFileSync(path.join(OUT, name + '.png'), Buffer.from(url.split(',')[1], 'base64'));
    console.log(name, Math.round(url.length / 1366) + ' KB');
  }
  if (errs.length) { console.error('page errors', errs); process.exitCode = 1; }
  await b.close();
})();
