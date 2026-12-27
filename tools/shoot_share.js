// Takes the picture that shows when the link is shared (assets/img/og.jpg)
// and the PNG icons, from the site itself. Run it again after the first
// screen, the lowest price or the logo changes.
//
//   python3 -m http.server 8770 --bind 127.0.0.1   (in the project folder)
//   node tools/shoot_share.js
const { chromium } = require('playwright');
const path = require('path');
const IMG = path.join(__dirname, '..', 'assets', 'img');
const SITE = 'http://127.0.0.1:8770';
const ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'];

(async () => {
  const b = await chromium.launch({ args: ARGS });

  // the first screen of the home page, at the size link previews use
  const home = await b.newPage({ viewport: { width: 1200, height: 630 } });
  await home.goto(SITE + '/', { waitUntil: 'load' });
  await home.evaluate(() => document.fonts.ready);
  await home.waitForTimeout(1500);
  await home.screenshot({ path: path.join(IMG, 'og.jpg'), type: 'jpeg', quality: 88 });
  await home.close();

  // the tally mark, for browser tabs (48) and the iPhone home screen (180)
  for (const size of [48, 180]) {
    const icon = await b.newPage({ viewport: { width: size, height: size } });
    await icon.goto(SITE + '/assets/img/icon.svg');
    await icon.screenshot({ path: path.join(IMG, `icon-${size}.png`) });
    await icon.close();
  }

  await b.close();
  console.log('wrote og.jpg, icon-48.png and icon-180.png to assets/img');
})();
