// Checks the built site in a real browser, before it goes live.
//
//   node build.mjs && node tools/check.js
//
// Needs Playwright with its Chromium (https://playwright.dev). The script serves
// this folder itself, so nothing else has to be running. It:
//   1. opens every page at a phone size and a computer size and looks for script
//      errors, missing files, sideways scrolling and a missing or doubled headline;
//   2. walks an order from the shop to the WhatsApp message, then "Same again";
//   3. follows addresses from the earlier sites to see that they still land;
//   4. reads every page for words the owner has ruled out (see "Words" in README.md).
// It prints what is wrong and exits with 1, or prints "all good" and exits with 0.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const cat = JSON.parse(fs.readFileSync(path.join(ROOT, 'catalog.json'), 'utf8'));
const rupee = (n) => '₹' + Number(n).toLocaleString('en-IN');
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml',
};
const SIZES = [{ name: 'phone', width: 390, height: 844, touch: true }, { name: 'computer', width: 1440, height: 900, touch: false }];
const PAGES = ['/', '/shop/', ...cat.products.map((p) => `/shop/${p.slug}/`), '/about/', '/contact/', '/404.html'];
// old address, where it must end up, and the scent that must be picked there (if any)
const OLD = [
  ['/#rose', '/shop/floor-cleaner/#floor-rose', 'floor-rose'],
  ['/#white', '/shop/floor-cleaner/#floor-white', 'floor-white'],
  ['/#shop', '/shop/', null],
  ['/#faq', '/contact/#questions', null],
  ['/preview/', '/', null],
  ['/shop/floor-cleaner/#blue', '/shop/floor-cleaner/#floor-fountain-blue', 'floor-fountain-blue'],
  ['/shop/white-floor-cleaner/', '/shop/floor-cleaner/#floor-white', 'floor-white'],
  ['/shop/dish-wash/', '/shop/', null],
  ['/no-such-page/', '/no-such-page/', null],
];
// Words the site must not use. Each is split in two so that this file passes its own rule.
const RULED_OUT = ['phen|yl', 'ge|rm', 'disin|fect', 'anti-?bac|ter', 'anti|septic', 'sani|ti[sz]', 'bac|teri', 'vi|rus', 'ki|lls?\\b']
  .map((w) => new RegExp(w.replace('|', ''), 'i'));

const problems = [];
const check = (fine, what) => { if (!fine) problems.push(what); };

function serve() {
  const server = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    if (p.endsWith('/')) p += 'index.html';
    const file = path.join(ROOT, p);
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404, { 'content-type': TYPES['.html'] });           // GitHub Pages shows 404.html for anything missing
      return res.end(fs.readFileSync(path.join(ROOT, '404.html')));
    }
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
    res.end(fs.readFileSync(file));
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

// a page that records everything that goes wrong on it
async function open(ctx, base, where) {
  const page = await ctx.newPage();
  const wrong = [];
  page.on('pageerror', (e) => wrong.push('script error: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) wrong.push('console: ' + m.text()); });
  page.on('response', (r) => {
    const missingOnPurpose = r.status() === 404 && /no-such-page|404\.html/.test(r.url());
    if (r.status() >= 400 && !missingOnPurpose && r.url().startsWith(base)) wrong.push(r.status() + ' ' + r.url().slice(base.length));
  });
  await page.goto(base + where, { waitUntil: 'load' });
  await page.waitForTimeout(700);                    // an old address forwards itself first
  await page.waitForLoadState('load');
  await page.evaluate(() => document.fonts.ready);
  return { page, wrong };
}

async function everyPage(ctx, base, size) {
  for (const where of PAGES) {
    const { page, wrong } = await open(ctx, base, where);
    const seen = await page.evaluate(() => ({
      sideways: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      headlines: document.querySelectorAll('h1').length,
      title: document.title,
      brandFont: [...document.fonts].some((f) => ['Anek Latin', 'Public Sans'].includes(f.family.replace(/"/g, '')) && f.status === 'loaded'),
    }));
    const at = `${where} on a ${size.name}`;
    check(!wrong.length, `${at}: ${wrong.join('; ')}`);
    check(seen.sideways <= 0, `${at}: the page scrolls sideways by ${seen.sideways}px`);
    check(seen.headlines === 1, `${at}: ${seen.headlines} main headlines, there should be one`);
    check(seen.title.length > 0, `${at}: no page title`);
    check(seen.brandFont, `${at}: the brand font did not load`);
    await page.close();
  }
}

async function anOrder(ctx, base, size) {
  const at = `order on a ${size.name}`;
  const first = cat.products[0].variants[0];                              // two of these
  const other = cat.products[cat.products.length - 1].variants[0];        // and one of these
  const total = 2 * first.price + other.price;
  await ctx.route('https://wa.me/**', (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<title>WhatsApp</title>' }));
  const { page, wrong } = await open(ctx, base, '/shop/');
  await page.locator(`[data-buy="${first.id}"] [data-add]`).first().click();
  await page.locator(`[data-buy="${first.id}"] [data-inc]`).first().click();
  await page.locator(`[data-buy="${other.id}"] [data-add]`).first().click();
  await page.locator('.top [data-cart-open]').click();
  await page.waitForTimeout(500);
  const cart = await page.evaluate(() => ({
    open: document.getElementById('cart').open,
    lines: document.querySelectorAll('[data-cart-lines] li').length,
    total: document.querySelector('.drawer [data-cart-total]').textContent.trim(),
    href: document.querySelector('[data-cart-send]').href,
  }));
  check(cart.open, `${at}: the cart did not open`);
  check(cart.lines === 2, `${at}: the cart shows ${cart.lines} lines, expected 2`);
  check(cart.total === rupee(total), `${at}: the cart total reads ${cart.total}, expected ${rupee(total)}`);
  const link = new URL(cart.href);
  const text = link.searchParams.get('text') || '';
  check(link.origin + link.pathname === `https://wa.me/${cat.site.whatsapp}`, `${at}: the order goes to ${link.origin + link.pathname}, expected https://wa.me/${cat.site.whatsapp}`);
  check(text.includes(`2 x ${cat.products[0].name}`) && text.includes(`= ${rupee(2 * first.price)}`), `${at}: the message does not list 2 x ${cat.products[0].name} at ${rupee(2 * first.price)}:\n${text}`);
  check(text.includes(`Total before GST: ${rupee(total)}`), `${at}: the message total is not ${rupee(total)}:\n${text}`);
  check(RULED_OUT.every((w) => !w.test(text)), `${at}: the WhatsApp message uses a ruled-out word:\n${text}`);

  // send: WhatsApp opens in a new tab, the cart empties, and "Same again" brings the order back
  const [tab] = await Promise.all([ctx.waitForEvent('page', { timeout: 8000 }).catch(() => null), page.locator('[data-cart-send]').click()]);
  check(tab && tab.url().startsWith(`https://wa.me/${cat.site.whatsapp}`), `${at}: pressing Send did not open WhatsApp`);
  if (tab) await tab.close();
  await page.waitForTimeout(1000);
  const sent = await page.evaluate(() => ({ cart: localStorage.getItem('usual.cart.v1'), note: !document.querySelector('[data-cart-sent]').hidden }));
  check(sent.cart === '{}', `${at}: the cart was not emptied after sending (${sent.cart})`);
  check(sent.note, `${at}: no note after sending`);
  await page.locator('.drawer [data-last-fill]').click();
  await page.waitForTimeout(400);
  const again = await page.evaluate(() => JSON.parse(localStorage.getItem('usual.cart.v1')));
  check(again && again[first.id] === 2 && again[other.id] === 1, `${at}: "Same again" did not bring the order back (${JSON.stringify(again)})`);
  check(!wrong.length, `${at}: ${wrong.join('; ')}`);
  await page.close();
  await ctx.unroute('https://wa.me/**');
}

async function oldAddresses(ctx, base) {
  for (const [from, to, pick] of OLD) {
    const { page, wrong } = await open(ctx, base, from);
    const got = await page.evaluate(() => ({
      at: location.pathname + location.hash,
      pick: (document.querySelector('input[name="variant"]:checked') || {}).value || null,
      headline: (document.querySelector('h1') || {}).textContent || '',
    }));
    check(got.at === to, `old address ${from} ends at ${got.at}, expected ${to}`);
    check(!pick || got.pick === pick, `old address ${from} picks ${got.pick}, expected ${pick}`);
    check(got.headline.trim().length > 0, `old address ${from} shows a page with no headline`);
    check(!wrong.length, `old address ${from}: ${wrong.join('; ')}`);
    await page.close();
  }
}

function words() {
  const files = ['catalog.json'];
  (function walk(dir) {
    for (const name of fs.readdirSync(path.join(ROOT, dir))) {
      const rel = path.join(dir, name);
      if (['tools', 'node_modules', '.git', 'art', 'src'].includes(rel)) continue;
      if (fs.statSync(path.join(ROOT, rel)).isDirectory()) walk(rel);
      else if (/\.(html|txt|xml)$/.test(name) && name !== 'OFL.txt') files.push(rel);
    }
  })('');
  for (const rel of files) {
    const text = fs.readFileSync(path.join(ROOT, rel), 'utf8').replace(/<script[^>]*src=[^>]*><\/script>/g, '');
    for (const w of RULED_OUT) {
      const hit = w.exec(text);
      if (hit) check(false, `${rel} uses a ruled-out word near: "${text.slice(Math.max(0, hit.index - 30), hit.index + 40).replace(/\s+/g, ' ')}"`);
    }
  }
  return files.length;
}

(async () => {
  const server = await serve();
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] });
  try {
    for (const size of SIZES) {
      const ctx = await browser.newContext({ viewport: { width: size.width, height: size.height }, hasTouch: size.touch, isMobile: size.touch });
      await everyPage(ctx, base, size);
      await anOrder(ctx, base, size);
      if (!size.touch) await oldAddresses(ctx, base);
      await ctx.close();
    }
    const read = words();
    if (problems.length) {
      console.error(problems.length + ' thing(s) to fix:\n' + problems.map((p) => '  - ' + p).join('\n'));
      process.exitCode = 1;
    } else {
      console.log(`all good: ${PAGES.length} pages at ${SIZES.length} sizes, an order at each size, ${OLD.length} old addresses, ${read} files read for ruled-out words`);
    }
  } finally {
    await browser.close();
    server.close();
  }
})();
