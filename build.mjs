// Builds the whole site from catalog.json and src/.
//
//   node build.mjs
//
// Writes the pages (index.html, shop/, about/, contact/, 404.html),
// sitemap.xml and robots.txt, and copies the stylesheet and scripts
// to assets/. Never edit those by hand: change catalog.json or src/
// and run this again.

import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(fileURLToPath(import.meta.url));
const cat = JSON.parse(readFileSync(join(ROOT, 'catalog.json'), 'utf8'));
const site = cat.site;
// the name as on the sign, in one line and stacked: the same two drawings the home page uses
const defs = /<svg class="defs"[\s\S]*?<\/svg>/.exec(readFileSync(join(ROOT, 'src', 'landing.html'), 'utf8'))[0];
const logo = '<svg class="logo" viewBox="0 0 766 171" aria-hidden="true"><use href="#logo-line"/></svg>';
const stack = '<svg class="logo-stack" viewBox="0 0 614 658" aria-hidden="true"><use href="#logo-stack"/></svg>';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const rupee = (n) => '₹' + Number(n).toLocaleString('en-IN');
const wa = (text) => `https://wa.me/${site.whatsapp}?text=${encodeURIComponent(text)}`;

// ---- files that are copied, with a short fingerprint so browsers refetch them when they change
function publish(from, to) {
  const buf = readFileSync(join(ROOT, from));
  mkdirSync(dirname(join(ROOT, to)), { recursive: true });
  writeFileSync(join(ROOT, to), buf);
  return '/' + to + '?v=' + createHash('sha1').update(buf).digest('hex').slice(0, 8);
}
const CSS = publish('src/site.css', 'assets/site.css');
const APP = publish('src/app.js', 'assets/app.js');

// ---- products
const variants = [];
for (const p of cat.products) {
  for (const v of p.variants) {
    variants.push({
      ...v, product: p,
      title: p.pick ? `${p.name}, ${v.name}` : (v.extra ? `${p.name}, ${v.name.toLowerCase()}` : p.name),
      picture: v.extra || v.noPicture ? null : v.id,
      href: `/shop/${p.slug}/#${v.id}`,
    });
  }
}
const byId = Object.fromEntries(variants.map((v) => [v.id, v]));

// Address endings from the earlier sites, so a link someone saved still opens the right thing:
// theusualco.in/#rose and theusualco.in/shop/floor-cleaner/#rose both mean the Rose can.
const OLD_PICKS = {
  rose: 'floor-rose', passionfruit: 'floor-passionfruit', blue: 'floor-fountain-blue', white: 'floor-white',
  glass: 'glass-spray', glass5: 'glass-refill',
};
const OLD_HOME = {
  ...Object.fromEntries(Object.entries(OLD_PICKS).filter(([was]) => was !== 'glass').map(([was, id]) => [was, byId[id].href])),
  shop: '/shop/', scented: '/shop/floor-cleaner/', camphor: '/shop/floor-cleaner/',
  gap: '/shop/floor-cleaner/', dish: '/shop/', hand: '/shop/', car: '/shop/', how: '/contact/#order', faq: '/contact/#questions', questions: '/contact/#questions',
};
for (const id of Object.values(OLD_PICKS)) if (!byId[id]) throw new Error(`OLD_PICKS points at ${id}, which is not in catalog.json`);
const fromCan = Math.min(...variants.filter((v) => v.product.shape === 'can' && !v.extra).map((v) => v.price));   // cheapest 5 L can

// what the script needs to know about the catalogue
const forScript = {
  wa: site.whatsapp,
  was: OLD_PICKS,
  variants: Object.fromEntries(variants.map((v) => [v.id, { t: v.title, u: v.unit, p: v.price, pic: v.picture, turn: v.turn }])),
};

// ---- shared pieces
function head({ title, desc, path, image = '/landing/img/share.jpg', extra = '' }) {
  const url = site.url.replace(/\/$/, '') + path;
  return `<!doctype html>
<html lang="en-IN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${url}">
<meta name="theme-color" content="#EEEAE0">
<meta name="color-scheme" content="only light">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(site.name)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${site.url.replace(/\/$/, '')}${image}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="A five litre can of The Usual Co floor cleaner.">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/landing/img/icon.svg" type="image/svg+xml">
<link rel="icon" href="/landing/img/icon-48.png" sizes="48x48" type="image/png">
<link rel="apple-touch-icon" href="/landing/img/icon-180.png">
<link rel="preload" href="/landing/fonts/public-sans.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${CSS}">
<noscript><style>[data-buy], [data-cart-open] { display: none !important; }</style></noscript>${extra}
</head>`;
}

const NAV = [
  ['/shop/', 'Shop'],
  ['/contact/#order', 'How to order'],
  ['/about/', 'About'],
  ['/contact/', 'Contact'],
];

function header(path) {
  const links = NAV.map(([href, label]) => `<a href="${href}"${href === path ? ' aria-current="page"' : ''}>${label}</a>`).join('\n    ');
  return `<body>
<a class="skip" href="#main">Skip to content</a>
${defs}
<header>
<noscript><p class="strip">The cart needs JavaScript, which is switched off in this browser. To order, <a href="${wa('Hello The Usual Co. I would like to order.')}">message us on WhatsApp</a>.</p></noscript>
<div class="top">
  <a class="brand" href="/" aria-label="${esc(site.name)}, home">${logo}</a>
  <nav class="nav" id="menu" aria-label="Main">
    ${links}
  </nav>
  <button class="cart" type="button" data-cart-open aria-haspopup="dialog">Cart <b data-cart-count>0</b></button>
  <button class="menu-btn" type="button" aria-expanded="false" aria-controls="menu">Menu</button>
</div>
</header>`;
}

function footer() {
  return `<section class="again" aria-labelledby="again-title">
  <div class="again-in">
    <h2 id="again-title">Same as last time?</h2>
    <p data-again-none>Send your order on WhatsApp. We reply with your delivery day.</p>
    <p data-again-last hidden>Last time: <span data-last-text></span></p>
    <p class="again-act">
      <button class="btn" type="button" data-last-fill data-again-last hidden>Same again</button>
      <a class="btn" href="/shop/" data-again-none>Open the shop</a>
      <a class="again-chat" href="/shop/" data-again-last hidden>Open the shop</a>
      <a class="again-chat" href="${wa('Hello The Usual Co. I would like to order.')}" target="_blank" rel="noopener">Message us on WhatsApp</a>
    </p>
  </div>
</section>
<footer class="foot">
  <div class="foot-in">
    <a class="foot-brand" href="/" aria-label="${esc(site.name)}, home">${stack}</a>
    <nav class="foot-nav" aria-label="Footer">
      <div>
        <h2>Shop</h2>
        <a href="/shop/floor-cleaner/">Floor cleaner</a>
        <a href="/shop/glass-cleaner/">Glass cleaner</a>
        <a href="/shop/">Price list</a>
      </div>
      <div>
        <h2>Help</h2>
        <a href="/contact/#order">How to order</a>
        <a href="/contact/#questions">Questions</a>
        <a href="/about/">About</a>
      </div>
      <div>
        <h2>Contact</h2>
        <a href="${wa('Hello The Usual Co.')}" target="_blank" rel="noopener">WhatsApp ${esc(site.whatsappPretty)}</a>
        <a href="mailto:${site.email}">${site.email}</a>
        <span>${esc(site.place)}</span>
      </div>
    </nav>
    <p class="foot-fine">Prices are before ${site.gstPercent}% GST. © 2026 ${esc(site.business)}.</p>
  </div>
</footer>

<dialog class="drawer" id="cart" aria-labelledby="cart-title">
  <div class="drawer-head">
    <h2 id="cart-title">Your cart</h2>
    <button class="drawer-close" type="button" data-cart-close>Close</button>
  </div>
  <div class="drawer-body">
    <p class="drawer-empty" data-cart-empty>Your cart is empty. <a href="/shop/">Open the shop</a></p>
    <p class="drawer-empty" data-cart-sent hidden>Your order is open in WhatsApp. Press send there, and we will reply with your delivery day.</p>
    <ul class="lines" data-cart-lines></ul>
    <div class="last" data-last hidden>
      <p>Last time: <span data-last-text></span></p>
      <button class="btn is-ghost" type="button" data-last-fill>Same again</button>
    </div>
  </div>
  <div class="drawer-foot" data-cart-foot hidden>
    <p class="total"><span>Total before GST</span> <b data-cart-total>₹0</b></p>
    <p class="fine">${site.gstPercent}% GST is added on the bill. Delivery in Dwarka is free.</p>
    <a class="btn is-wide" data-cart-send href="${wa('Hello The Usual Co.')}" target="_blank" rel="noopener">Send order on WhatsApp</a>
    <p class="fine">WhatsApp opens with your order typed out. Nothing is sent until you press send there.</p>
  </div>
</dialog>

<div class="orderbar" data-orderbar hidden>
  <p><b data-cart-count>0</b> <span data-cart-noun>items</span> in your cart, <b data-cart-total>₹0</b></p>
  <button class="btn" type="button" data-cart-open>View cart</button>
</div>
<p class="sr" role="status" aria-live="polite" data-live></p>

<script type="application/json" id="catalog">${JSON.stringify(forScript).replace(/</g, '\\u003c')}</script>
<script src="${APP}" defer></script>
</body>
</html>
`;
}

// add button + stepper for one variant
function buy(id, label = 'Add') {
  return `<div class="buy" data-buy="${id}">
          <button class="btn" type="button" data-add>${label}</button>
          <div class="qty" role="group" hidden>
            <button type="button" data-dec aria-label="One less">−</button>
            <output data-n aria-live="off">1</output>
            <button type="button" data-inc aria-label="One more">+</button>
          </div>
        </div>`;
}

// tag: the heading level that fits where the card sits on the page
function card(v, tag = 'h3') {
  const p = v.product;
  return `<li class="card">
      <a class="card-pic" href="${v.href}" tabindex="-1" aria-hidden="true">
        <img src="/assets/shots/${v.picture}.webp" width="900" height="1080" alt="" loading="lazy" decoding="async">
      </a>
      <div class="card-text">
        <${tag} class="card-name"><a href="${v.href}">${esc(p.pick ? v.name : p.name)}</a></${tag}>
        <p class="card-price">${rupee(v.price)}</p>
        <p class="card-sub">${esc(p.pick ? `${p.name}, ${v.unit}` : v.unit)}</p>
        ${buy(v.id)}
      </div>
    </li>`;
}

const shelf = variants.filter((v) => v.picture);

// a thing without a picture of its own: one line with its price
function line(v) {
  return `<li class="row">
      <p><b>${esc(v.product.pick ? v.name : `${v.product.name}, ${v.name.toLowerCase()}`)}</b> <span>${esc(v.product.pick ? `${v.product.name}, ${v.unit}` : v.unit)}${v.note ? `, ${esc(v.note.toLowerCase())}` : ''}</span></p>
      <p class="row-price">${rupee(v.price)}</p>
      ${buy(v.id)}
    </li>`;
}

// ---- home: the landing page. Its words are in src/landing.html, its styles, script and pictures in landing/.
// It is only a landing page: no cart, and one link to the shop in its Prices drop-down. Prices sit in its drop-down, taken from catalog.json by hand,
// so a changed price has to be changed in src/landing.html too (the build stops if one is missing there).
const fingerprint = (file) => createHash('sha1').update(readFileSync(join(ROOT, file))).digest('hex').slice(0, 8);
function home() {
  const page = readFileSync(join(ROOT, 'src', 'landing.html'), 'utf8');
  const get = (re) => re.exec(page)[1];
  const title = get(/<title>(.*?)<\/title>/), desc = get(/name="description" content="(.*?)"/);
  const url = site.url;
  const shown = (page.match(/<dd>₹([\d,]+)<\/dd>/g) || []).map((x) => Number(x.replace(/\D/g, ''))).sort((a, b) => a - b);
  const wanted = variants.map((v) => v.price).sort((a, b) => a - b);
  if (String(shown) !== String(wanted)) throw new Error(`the prices in src/landing.html (${shown}) are not those in catalog.json (${wanted})`);
  const extra = `<link rel="canonical" href="${url}">
<meta name="color-scheme" content="only light">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(site.business)}">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${desc}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${url}landing/img/share.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="Today’s news: same as yesterday. A five litre can of The Usual Co floor cleaner.">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/landing/img/icon.svg" type="image/svg+xml">
<link rel="icon" href="/landing/img/icon-48.png" sizes="48x48" type="image/png">
<link rel="apple-touch-icon" href="/landing/img/icon-180.png">
<script>(function(){var m=${JSON.stringify(OLD_HOME)},h=location.hash.slice(1);if(m.hasOwnProperty(h))location.replace(m[h])})()</script>`;
  return page.replace('{{head}}', () => extra)
    .replace('{{css}}', '/landing/app.css?v=' + fingerprint('landing/app.css'))
    .replace('{{js}}', '/landing/app.js?v=' + fingerprint('landing/app.js'));
}

// ---- shop
function shop() {
  return head({
    title: 'Shop: floor and glass cleaners. The Usual Co',
    desc: `Floor cleaner in 5 L cans from ${rupee(fromCan)} and glass cleaner in 500 ml sprays at ${rupee(byId['glass-spray'].price)}. Prices before GST.`,
    path: '/shop/',
  }) + `
${header('/shop/')}
<main id="main">
  <section class="shop">
    <div class="shop-head">
      <h1>Shop</h1>
      <p>Prices are before ${site.gstPercent}% GST. Every order comes with a GST bill.</p>
    </div>
    <ul class="shelf">
    ${shelf.map((v) => card(v, 'h2')).join('\n    ')}
    </ul>
    <ul class="rows">
    ${variants.filter((v) => !v.picture).map(line).join('\n    ')}
    </ul>
  </section>
</main>
${footer()}`;
}

// ---- product page
function product(p) {
  const all = variants.filter((v) => v.product === p);
  const vs = all.filter((v) => !v.extra);
  const first = vs[0];
  const extras = all.filter((v) => v.extra).map(line).join('\n      ');
  const options = vs.map((v, i) => `<label class="opt">
            <input type="radio" name="variant" value="${v.id}"${i === 0 ? ' checked' : ''}>
            <span class="opt-box" style="--dot:${v.chip}"><b>${esc(v.name)}</b> <span>${rupee(v.price)}</span></span>
          </label>`).join('\n          ');
  const others = shelf.filter((v) => v.product !== p).slice(0, 3);
  return head({
    title: `${p.name}. The Usual Co`,
    desc: `${p.about} From ${rupee(Math.min(...all.map((v) => v.price)))}, before GST.`,
    path: `/shop/${p.slug}/`,
  }) + `
${header('')}
<main id="main">
  <nav class="crumbs" aria-label="You are here"><a href="/shop/">Shop</a> <span aria-hidden="true">/</span> <span>${esc(p.name)}</span></nav>
  <section class="pdp pdp-${p.colour}" data-pdp>
    <div class="pdp-stage" data-pic="${first.id}">
      <img class="${first.turn ? 'pdp-can' : 'pdp-whole'}" data-pdp-still src="${first.turn ? `/landing/can/${first.turn}/l/088.webp" width="1200" height="1200` : `/assets/shots/${first.picture}.webp" width="900" height="1080`}" alt="${esc(first.title)}, ${esc(first.unit)}" fetchpriority="high">
      ${first.turn ? `<canvas class="pdp-can" data-pdp-canvas width="1200" height="1200" aria-hidden="true"></canvas>
      <p class="pdp-none" data-pdp-none hidden></p>
      <p class="pdp-hint" data-pdp-hint hidden>Drag to turn it</p>` : ''}
    </div>
    <div class="pdp-info">
      <h1>${esc(p.name)} <span lang="hi">${p.hindi}</span></h1>
      <p class="pdp-about">${esc(p.about)}</p>
      <p class="pdp-price"><b data-pdp-price>${rupee(first.price)}</b> <span data-pdp-unit>${esc(first.unit)}, before GST</span></p>
      ${p.pick ? `<fieldset class="opts">
        <legend>${esc(p.pick)}</legend>
        <div class="opts-list">
          ${options}
        </div>
      </fieldset>` : ''}
      <div class="pdp-buy" data-pdp-buy>
        ${buy(first.id, 'Add to cart')}
      </div>
      ${extras ? `<ul class="rows">${extras}</ul>` : ''}
      <dl class="facts">
        <div><dt>For</dt><dd>${esc(p.use)}</dd></div>
        <div><dt>Delivery</dt><dd>Free in Dwarka. Elsewhere in Delhi, ask us on WhatsApp.</dd></div>
        <div><dt>Bill</dt><dd>GST bill with every order</dd></div>
        <div><dt>Big orders</dt><dd>50 cans or more: ask for the big-order rate</dd></div>
      </dl>
    </div>
  </section>
  <section class="more more-${others.length}">
    <h2>Also in the range</h2>
    <ul class="shelf">
    ${others.map((v) => card(v)).join('\n    ')}
    </ul>
  </section>
</main>
${footer()}`;
}

// ---- about
function about() {
  return head({
    title: 'About The Usual Co',
    desc: 'The Usual Co makes floor and glass cleaners in New Delhi, for hotels, restaurants, offices and housing societies.',
    path: '/about/',
  }) + `
${header('/about/')}
<main id="main">
  <section class="page">
    <h1>About us</h1>
    <p class="lead">We make cleaning liquids for places that go through a lot of them: hotels, restaurants, offices and housing societies. We are in ${esc(site.place)}.</p>
  </section>
  <figure class="wide">
    <img src="/assets/shots/three.webp" width="1600" height="817" alt="Three five litre cans of The Usual Co floor cleaner in Rose, Passionfruit and White, each in a newsprint sleeve." decoding="async">
  </figure>
  <section class="page why">
    <h2>Why the name</h2>
    <p>Cleaning supplies get bought again and again, the same thing every month. So the shop remembers your last order, and sending it again takes one message.</p>
  </section>
  <figure class="wide batch">
    <img src="/landing/img/batch.webp" width="1406" height="461" alt="Rows of filled five litre cans on a stone floor: yellow, pink and white." loading="lazy" decoding="async">
    <figcaption>Our first batch, December 2026.</figcaption>
  </figure>
</main>
${footer()}`;
}

// ---- contact, with how to order and the questions
function contact() {
  const faq = cat.faq.map((f) => `<details>
        <summary>${esc(f.q)}</summary>
        <p>${esc(f.a)}</p>
      </details>`).join('\n      ');
  const sample = `Hello The Usual Co. Here is my order:
2 x Floor cleaner, Rose, 5 L can = ${rupee(2 * byId['floor-rose'].price)}
1 x Glass cleaner, 500 ml spray bottle = ${rupee(byId['glass-spray'].price)}
Total before GST: ${rupee(2 * byId['floor-rose'].price + byId['glass-spray'].price)}`;
  return head({
    title: 'Contact The Usual Co',
    desc: `Message The Usual Co on WhatsApp at ${site.whatsappPretty} or write to ${site.email}. We are in ${site.place}.`,
    path: '/contact/',
  }) + `
${header('/contact/')}
<main id="main">
  <section class="page">
    <h1>Contact</h1>
    <p class="lead">WhatsApp is the quickest way to reach us.</p>
    <p><a class="btn" href="${wa('Hello The Usual Co.')}" target="_blank" rel="noopener">Message us on WhatsApp</a></p>
    <dl class="facts facts-wide">
      <div><dt>WhatsApp</dt><dd><a href="${wa('Hello The Usual Co.')}" target="_blank" rel="noopener">${esc(site.whatsappPretty)}</a></dd></div>
      <div><dt>Email</dt><dd><a href="mailto:${site.email}">${site.email}</a></dd></div>
      <div><dt>Where</dt><dd>${esc(site.place)}</dd></div>
      <div><dt>Big orders</dt><dd>Buying 50 cans or more? Ask us for the big-order rate.</dd></div>
      <div><dt>Other supplies</dt><dd>Tissue, garbage bags, mops and more. Ask for the full list and a quote for your place.</dd></div>
    </dl>
  </section>
  <section class="order" id="order">
    <div class="order-in">
      <div>
        <h2>How to order</h2>
        <ol class="how">
          <li><h3>Pick what you need</h3><p>Add cans to your cart in the shop.</p></li>
          <li><h3>Send it on WhatsApp</h3><p>The order opens in WhatsApp, already typed out. You press send.</p></li>
          <li><h3>We deliver</h3><p>We reply with your delivery day. Delivery in Dwarka is free, and a GST bill comes with every order.</p></li>
          <li><h3>Next time, one message</h3><p>Come back on the same phone and tap Same again.</p></li>
        </ol>
      </div>
      <figure class="chat">
        <figcaption>What we receive from you</figcaption>
        <p class="bubble">${esc(sample).replace(/\n/g, '<br>')}</p>
      </figure>
    </div>
  </section>
  <section class="faq" id="questions">
    <div class="faq-in">
      <h2>Questions</h2>
      <div class="faq-list">
      ${faq}
      </div>
    </div>
  </section>
</main>
${footer()}`;
}

function notFound() {
  return head({ title: 'Page not found. The Usual Co', desc: 'This page does not exist.', path: '/404.html' }) + `
${header('')}
<main id="main">
  <section class="page">
    <h1>That page is not here.</h1>
    <p class="lead">The shop is.</p>
    <p><a class="btn" href="/shop/">Open the shop</a></p>
  </section>
</main>
${footer()}`;
}

// a page that sends an old address to its new home
function moved(to) {
  const url = site.url.replace(/\/$/, '') + to;
  return `<!doctype html>
<html lang="en-IN">
<head>
<meta charset="utf-8">
<title>This page has moved</title>
<link rel="canonical" href="${url}">
<meta name="robots" content="noindex">
<meta http-equiv="refresh" content="0; url=${to}">
</head>
<body>
<p>This page has moved. <a href="${to}">Go to the new page</a></p>
</body>
</html>
`;
}

// ---- write everything
const written = [];
function write(path, html) {
  const file = join(ROOT, path);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, html);
  written.push(html);
}

const pages = [
  ['index.html', home(), '/'],
  ['shop/index.html', shop(), '/shop/'],
  ...cat.products.map((p) => [`shop/${p.slug}/index.html`, product(p), `/shop/${p.slug}/`]),
  ['about/index.html', about(), '/about/'],
  ['contact/index.html', contact(), '/contact/'],
];
for (const was of Object.keys(OLD_HOME)) {
  if (pages[0][1].includes(`id="${was}"`)) throw new Error(`the home page has its own #${was}, so the old link /#${was} cannot be forwarded`);
}
for (const [path, html] of pages) write(path, html);
write('404.html', notFound());

// addresses from the earlier site
const MOVED = {
  'shop/white-floor-cleaner': '/shop/floor-cleaner/#floor-white',
  'shop/dish-wash': '/shop/',
  'shop/hand-wash': '/shop/',
  'shop/car-shampoo': '/shop/',
  preview: '/',
};
for (const [from, to] of Object.entries(MOVED)) write(`${from}/index.html`, moved(to));

const base = site.url.replace(/\/$/, '');
write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${pages.map(([, , p]) => `  <url><loc>${base}${p}</loc></url>`).join('\n')}
</urlset>
`);
write('robots.txt', `User-agent: *
Allow: /
Disallow: /src/
Disallow: /tools/
Disallow: /art/

Sitemap: ${base}/sitemap.xml
`);

console.log(`built ${pages.length + 1} pages, ${Object.keys(MOVED).length} forwards, ${variants.length} things to order`);
