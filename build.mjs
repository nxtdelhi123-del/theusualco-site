// Builds the whole site from catalog.json and src/.
//
//   node build.mjs
//
// Writes the pages (index.html, shop/, about/, contact/, 404.html),
// sitemap.xml and robots.txt, and copies the stylesheet and scripts
// to assets/. Never edit those by hand: change catalog.json or src/
// and run this again.

import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, copyFileSync, rmSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(fileURLToPath(import.meta.url));
const cat = JSON.parse(readFileSync(join(ROOT, 'catalog.json'), 'utf8'));
const site = cat.site;
const logo = readFileSync(join(ROOT, 'src', 'logo.svg'), 'utf8').trim();
const tally = readFileSync(join(ROOT, 'src', 'tally.svg'), 'utf8').trim();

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
const VIEWER = publish('src/viewer.js', 'assets/viewer.js');

// ---- products
const variants = [];
for (const p of cat.products) {
  for (const v of p.variants) {
    variants.push({
      ...v, product: p,
      title: p.pick ? `${p.name}, ${v.name}` : (v.extra ? `${p.name}, ${v.name.toLowerCase()}` : p.name),
      picture: v.extra ? null : v.id,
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
  ...Object.fromEntries(Object.entries(OLD_PICKS).map(([was, id]) => [was, byId[id].href])),
  shop: '/shop/', scents: '/shop/floor-cleaner/', scented: '/shop/floor-cleaner/', camphor: '/shop/floor-cleaner/',
  gap: '/shop/floor-cleaner/', dish: '/shop/', hand: '/shop/', car: '/shop/', how: '/#order', faq: '/#questions',
};
for (const id of Object.values(OLD_PICKS)) if (!byId[id]) throw new Error(`OLD_PICKS points at ${id}, which is not in catalog.json`);
const fromCan = Math.min(...variants.filter((v) => v.product.shape === 'can' && !v.extra).map((v) => v.price));   // cheapest 5 L can

// what the script needs to know about the catalogue
const forScript = {
  wa: site.whatsapp,
  viewer: VIEWER,
  was: OLD_PICKS,
  variants: Object.fromEntries(variants.map((v) => [v.id, { t: v.title, u: v.unit, p: v.price, pic: v.picture, shape: v.product.shape, job: v.product.colour }])),
};

// ---- shared pieces
function head({ title, desc, path, image = '/assets/img/og.jpg', extra = '' }) {
  const url = site.url.replace(/\/$/, '') + path;
  return `<!doctype html>
<html lang="en-IN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${url}">
<meta name="theme-color" content="#FFC72E">
<meta name="color-scheme" content="only light">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(site.name)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${site.url.replace(/\/$/, '')}${image}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="The usual, please. Three five litre cans of The Usual floor cleaner.">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/assets/img/icon.svg" type="image/svg+xml">
<link rel="icon" href="/assets/img/icon-48.png" sizes="48x48" type="image/png">
<link rel="apple-touch-icon" href="/assets/img/icon-180.png">
<link rel="preload" href="/assets/fonts/anek-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${CSS}">
<noscript><style>[data-buy], [data-cart-open] { display: none !important; }</style></noscript>${extra}
</head>`;
}

const NAV = [
  ['/shop/', 'Shop'],
  ['/#order', 'How to order'],
  ['/about/', 'About'],
  ['/contact/', 'Contact'],
];

function header(path) {
  const links = NAV.map(([href, label]) => `<a href="${href}"${href === path ? ' aria-current="page"' : ''}>${label}</a>`).join('\n    ');
  return `<body>
<a class="skip" href="#main">Skip to content</a>
<header>
<p class="strip">Free delivery in Dwarka. GST bill with every order.</p>
<noscript><p class="strip strip-plain">The cart needs JavaScript, which is switched off in this browser. To order, <a href="${wa('Hi The Usual, I would like to order.')}">message us on WhatsApp</a>.</p></noscript>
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
    <h2 id="again-title">Same again?</h2>
    <p data-again-none>Send your order on WhatsApp. We reply with your delivery day.</p>
    <p data-again-last hidden>Last time: <span data-last-text></span></p>
    <p class="again-act">
      <button class="btn is-light" type="button" data-last-fill data-again-last hidden>Same again</button>
      <a class="btn is-light" href="/shop/" data-again-none>Open the shop</a>
      <a class="again-chat" href="/shop/" data-again-last hidden>Open the shop</a>
      <a class="again-chat" href="${wa('Hi The Usual, I would like to order.')}" target="_blank" rel="noopener">Message us on WhatsApp</a>
    </p>
  </div>
</section>
<footer class="foot">
  <div class="foot-in">
    <a class="foot-brand" href="/" aria-label="${esc(site.name)}, home">${logo}</a>
    <nav class="foot-nav" aria-label="Footer">
      <div>
        <h2>Shop</h2>
        <a href="/shop/floor-cleaner/">Floor cleaner</a>
        <a href="/shop/glass-cleaner/">Glass cleaner</a>
        <a href="/#prices">Price list</a>
      </div>
      <div>
        <h2>Help</h2>
        <a href="/#order">How to order</a>
        <a href="/#questions">Questions</a>
        <a href="/about/">About</a>
      </div>
      <div>
        <h2>Contact</h2>
        <a href="${wa('Hi The Usual')}" target="_blank" rel="noopener">WhatsApp ${esc(site.whatsappPretty)}</a>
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
    <a class="btn is-wide" data-cart-send href="${wa('Hi The Usual')}" target="_blank" rel="noopener">Send order on WhatsApp</a>
    <p class="fine">WhatsApp opens with your order typed out. Nothing is sent until you press send there.</p>
  </div>
</dialog>

<div class="orderbar" data-orderbar hidden>
  <p><b data-cart-count>0</b> <span data-cart-noun>items</span> in your cart, <b data-cart-total>₹0</b></p>
  <button class="btn is-light" type="button" data-cart-open>View cart</button>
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

function chip(v) {
  return `<span class="chip" style="--chip:${v.chip}">${esc(v.name)}</span>`;
}

// tag: the heading level that fits where the card sits on the page
function card(v, tag = 'h3') {
  const p = v.product;
  const sub = p.pick === 'Scent' ? chip(v) : `<span class="card-size">${esc(v.unit)}</span>`;
  return `<li class="card">
      <a class="card-pic" href="${v.href}" tabindex="-1" aria-hidden="true">
        <img src="/assets/shots/card-${v.picture}.webp" width="700" height="900" alt="" loading="lazy" decoding="async">
      </a>
      <div class="card-text">
        <${tag} class="card-name"><a href="${v.href}">${esc(p.name)}</a></${tag}>
        <p class="card-sub">${sub}${p.pick === 'Scent' ? ` <span class="card-size">${esc(v.size)}</span>` : ''}</p>
        <p class="card-price">${rupee(v.price)}</p>
        ${buy(v.id)}
      </div>
    </li>`;
}

const shelf = variants.filter((v) => !v.extra);

// ---- home
function home() {
  const steps = ['floor-rose', 'floor-passionfruit', 'floor-white', 'glass-spray'].map((id) => byId[id]);
  const stepHtml = steps.map((v, i) => {
    const p = v.product;
    return `<li class="step${i === 0 ? ' is-on' : ''}" data-step data-pic="${v.picture}" data-shape="${p.shape}" data-job="${p.colour}">
        <div class="step-text">
          <p class="step-word">${esc(p.job)} <span lang="hi">${p.hindi}</span></p>
          <p class="step-name">${p.pick === 'Scent' ? chip(v) + ' ' : ''}${esc(p.name)}, ${esc(v.unit)}</p>
          <div class="step-buy">
            <b class="price">${rupee(v.price)}</b>
            ${buy(v.id, 'Add to cart')}
          </div>
        </div>
        <img class="step-pic" src="/assets/shots/card-${v.picture}.webp" width="700" height="900" alt="${esc(v.title)}, ${esc(v.unit)}" loading="lazy" decoding="async">
      </li>`;
  }).join('\n      ');

  const priceRows = [
    ['Floor cleaner, White', '5 L can', byId['floor-white'].price, ''],
    ['Floor cleaner, Rose, Passionfruit or Fountain Blue', '5 L can', byId['floor-rose'].price, ''],
    ['Glass cleaner', '500 ml spray bottle', byId['glass-spray'].price, ''],
    ['Glass cleaner, refill can', '5 L can', byId['glass-refill'].price, 'Made to order'],
  ].map(([name, size, price, note]) => `<tr>
          <th scope="row">${esc(name)}${note ? ` <small>${esc(note)}</small>` : ''}</th>
          <td>${esc(size)}</td>
          <td class="num">${rupee(price)}</td>
        </tr>`).join('\n        ');

  // each one is drawn like its label: the brand, the job word in English and Hindi, the product
  const soon = cat.soon.map((s) => `<li class="soon soon-${s.colour}">
        <span class="soon-logo" aria-hidden="true">${logo}</span>
        <p class="soon-word">${esc(s.job)}${s.hindi ? ` <span lang="hi">${s.hindi}</span>` : ''}</p>
        <div class="soon-foot">
          <div>
            <h3>${esc(s.name)}</h3>
            <p>${esc(s.use)}</p>
          </div>
          <a href="${wa(`Hi The Usual, tell me when this is ready: ${s.name}.`)}" target="_blank" rel="noopener" aria-label="Tell me when it is ready: ${esc(s.name)}">Tell me when it is ready</a>
        </div>
      </li>`).join('\n      ');

  const faq = cat.faq.map((f) => `<details>
        <summary>${esc(f.q)}</summary>
        <p>${esc(f.a)}</p>
      </details>`).join('\n      ');

  const sample = `Hi The Usual, here is my order:
2 x Floor cleaner, Rose, 5 L can = ${rupee(2 * byId['floor-rose'].price)}
1 x Glass cleaner, 500 ml spray bottle = ${rupee(byId['glass-spray'].price)}
Total before GST: ${rupee(2 * byId['floor-rose'].price + byId['glass-spray'].price)}`;

  return head({
    title: 'The Usual. Floor and glass cleaners for hotels, restaurants and offices in Delhi',
    desc: `Floor cleaner in 5 L cans from ${rupee(fromCan)} and glass cleaner in 500 ml sprays at ${rupee(byId['glass-spray'].price)}. Order on WhatsApp, free delivery in Dwarka, GST bill with every order.`,
    path: '/',
    extra: `
<script>(function(){var m=${JSON.stringify(OLD_HOME)},h=location.hash.slice(1);if(m.hasOwnProperty(h))location.replace(m[h])})()</script>`,
  }) + `
${header('/')}
<main id="main">
  <section class="hero">
    <div class="hero-copy">
      <h1>The usual,<br>please.</h1>
      <p>Floor and glass cleaners for hotels, restaurants and offices in Delhi. Order on WhatsApp, then reorder with one message.</p>
    </div>
    <div class="hero-act">
      <a class="btn" href="/shop/">Shop the range</a>
      <span>From ${rupee(fromCan)} for 5 L, before GST</span>
    </div>
    <div class="hero-cans">
      <img class="back-l" src="/assets/shots/hero-white.webp" width="1050" height="1350" alt="" decoding="async">
      <img class="back-r" src="/assets/shots/hero-passionfruit.webp" width="1050" height="1350" alt="" decoding="async">
      <img class="front" src="/assets/shots/hero-rose.webp" width="1050" height="1350" alt="Three five litre cans of The Usual floor cleaner: Rose, Passionfruit and White." fetchpriority="high">
    </div>
  </section>

  <section class="scene" id="range" data-scene>
    <div class="scene-pin">
      <div class="scene-head">
        <h2>The word is the job.</h2>
        <p>One label for each job, in English and Hindi. The colour of the liquid tells you the scent.</p>
      </div>
      <ol class="scene-steps">
      ${stepHtml}
      </ol>
      <div class="scene-stage" aria-hidden="true"><canvas data-scene-canvas></canvas></div>
      <div class="scene-floor" data-scene-floor aria-hidden="true"></div>
      <div class="scene-tally" aria-hidden="true">${tally}</div>
    </div>
  </section>

  <section class="order" id="order">
    <div class="order-in">
      <div>
        <h2>Order on WhatsApp.</h2>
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

  <section class="prices" id="prices">
    <div class="prices-in">
      <h2>Price list</h2>
      <table>
        <thead class="sr"><tr><th scope="col">Product</th><th scope="col">Size</th><th scope="col">Price before GST</th></tr></thead>
        <tbody>
        ${priceRows}
        </tbody>
      </table>
      <div class="prices-note">
        <p>Prices are before ${site.gstPercent}% GST. Buying 50 cans or more? Ask us for the big-order rate.</p>
        <a class="btn" href="/shop/">Open the shop</a>
      </div>
    </div>
  </section>

  <figure class="batch">
    <img src="/assets/img/batch.webp" width="1540" height="490" alt="Rows of five litre cans on a stone floor, filled with yellow, pink and white liquid." loading="lazy" decoding="async">
    <figcaption>Our first batch, December 2026.</figcaption>
  </figure>

  <section class="next">
    <div class="next-in">
      <h2>Coming next</h2>
      <ul class="next-list">
      ${soon}
      </ul>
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

// ---- shop
function shop() {
  return head({
    title: 'Shop. The Usual floor and glass cleaners',
    desc: `Floor cleaner in 5 L cans from ${rupee(fromCan)} and glass cleaner in 500 ml sprays at ${rupee(byId['glass-spray'].price)}. Prices before GST, free delivery in Dwarka.`,
    path: '/shop/',
  }) + `
${header('/shop/')}
<main id="main">
  <section class="shop">
    <div class="shop-head">
      <h1>Shop</h1>
      <p>Prices are before ${site.gstPercent}% GST. Delivery in Dwarka is free.</p>
    </div>
    <ul class="shelf">
    ${shelf.map((v) => card(v, 'h2')).join('\n    ')}
    </ul>
    <p class="shop-note">Glass cleaner also comes as a 5 L refill can for ${rupee(byId['glass-refill'].price)}, made to order. <a href="/shop/glass-cleaner/">See the refill can</a></p>
  </section>
</main>
${footer()}`;
}

// ---- product page
function product(p) {
  const all = variants.filter((v) => v.product === p);
  const vs = all.filter((v) => !v.extra);
  const first = vs[0];
  const extras = all.filter((v) => v.extra).map((v) => `<div class="also">
        <p><b>${esc(v.name)}, ${esc(v.size)}</b> <span>${rupee(v.price)}${v.note ? `, ${esc(v.note.toLowerCase())}` : ''}</span></p>
        ${buy(v.id)}
      </div>`).join('\n      ');
  const options = vs.map((v, i) => `<label class="opt">
            <input type="radio" name="variant" value="${v.id}"${i === 0 ? ' checked' : ''}>
            <span class="opt-box" style="--chip:${v.chip}"><b>${esc(v.name)}</b> <span>${esc(v.size)}, ${rupee(v.price)}</span></span>
          </label>`).join('\n          ');
  const others = shelf.filter((v) => v.product !== p).slice(0, 4);
  return head({
    title: `${p.name}. The Usual`,
    desc: `${p.about} From ${rupee(Math.min(...all.map((v) => v.price)))}, before GST.`,
    path: `/shop/${p.slug}/`,
  }) + `
${header('')}
<main id="main">
  <nav class="crumbs" aria-label="You are here"><a href="/shop/">Shop</a> <span aria-hidden="true">/</span> <span>${esc(p.name)}</span></nav>
  <section class="pdp pdp-${p.colour}" data-pdp>
    <div class="pdp-stage">
      <img data-pdp-still src="/assets/shots/card-${first.picture}.webp" width="700" height="900" alt="${esc(first.title)}, ${esc(first.unit)}" fetchpriority="high">
      <canvas data-pdp-canvas aria-hidden="true"></canvas>
      <p class="pdp-hint" data-pdp-hint hidden>Drag to turn it</p>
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
      ${extras}
      <dl class="facts">
        <div><dt>For</dt><dd>${esc(p.use)}</dd></div>
        <div><dt>Delivery</dt><dd>Free in Dwarka. Elsewhere in Delhi, ask us on WhatsApp.</dd></div>
        <div><dt>Bill</dt><dd>GST bill with every order</dd></div>
        <div><dt>Big orders</dt><dd>50 cans or more: ask for the big-order rate</dd></div>
      </dl>
    </div>
  </section>
  <section class="more">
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
    title: 'About The Usual',
    desc: 'The Usual makes floor and glass cleaners in Dwarka, New Delhi, for hotels, restaurants, offices and housing societies.',
    path: '/about/',
  }) + `
${header('/about/')}
<main id="main">
  <section class="page">
    <h1>About The Usual</h1>
    <p class="lead">We make cleaning liquids for places that go through a lot of them: hotels, restaurants, offices and housing societies. We are in ${esc(site.place)}.</p>
  </section>
  <figure class="batch">
    <img src="/assets/img/batch.webp" width="1540" height="490" alt="Rows of five litre cans on a stone floor, filled with yellow, pink and white liquid." decoding="async">
    <figcaption>Our first batch, December 2026.</figcaption>
  </figure>
  <section class="page page-why">
    <h2>Why the name</h2>
    <p class="lead">Cleaning supplies get bought again and again, the same thing every month. So the shop remembers your last order, and sending it again takes one message.</p>
  </section>
  <section class="specimens">
    <figure class="specimen">
      <div class="specimen-box specimen-tally" aria-hidden="true">${tally}</div>
      <figcaption>
        <h2>The tally</h2>
        <p>Five strokes, five litres. A tally counts what you order again and again. It also counts the litres in the can.</p>
      </figcaption>
    </figure>
    <figure class="specimen">
      <div class="specimen-box soon soon-floor" role="img" aria-label="The label on a five litre can. It reads: The Usual, Floor, in English and in Hindi, Rose, Floor cleaner, 5 L.">
        <span class="soon-logo">${logo}</span>
        <p class="soon-word">Floor <span lang="hi">फ़र्श</span></p>
        <div class="soon-foot">
          <p><span class="chip" style="--chip:#F7A8BF">Rose</span> Floor cleaner</p>
          <b>5 L</b>
        </div>
      </div>
      <figcaption>
        <h2>The label</h2>
        <p>The word is the job. Each label says what the liquid is for, in English and Hindi, so anyone on your staff can pick the right can.</p>
      </figcaption>
    </figure>
  </section>
</main>
${footer()}`;
}

// ---- contact
function contact() {
  return head({
    title: 'Contact The Usual',
    desc: `Message The Usual on WhatsApp at ${site.whatsappPretty} or write to ${site.email}. We are in ${site.place}.`,
    path: '/contact/',
  }) + `
${header('/contact/')}
<main id="main">
  <section class="page">
    <h1>Contact</h1>
    <p class="lead">WhatsApp is the quickest way to reach us.</p>
    <p><a class="btn" href="${wa('Hi The Usual')}" target="_blank" rel="noopener">Message us on WhatsApp</a></p>
    <dl class="facts facts-wide">
      <div><dt>WhatsApp</dt><dd><a href="${wa('Hi The Usual')}" target="_blank" rel="noopener">${esc(site.whatsappPretty)}</a></dd></div>
      <div><dt>Email</dt><dd><a href="mailto:${site.email}">${site.email}</a></dd></div>
      <div><dt>Where</dt><dd>${esc(site.place)}</dd></div>
      <div><dt>Big orders</dt><dd>Buying 50 cans or more? Ask us for the big-order rate.</dd></div>
      <div><dt>Other supplies</dt><dd>Tissue, garbage bags, mops and more. Ask for the full list and a quote for your place.</dd></div>
    </dl>
  </section>
</main>
${footer()}`;
}

function notFound() {
  return head({ title: 'Page not found. The Usual', desc: 'This page does not exist.', path: '/404.html' }) + `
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

// The Hindi font holds only the letters of the Hindi words on the pages (tools/make_fonts.py).
// A new Hindi word would quietly show in some other font, so say so here.
const hindiFile = join(ROOT, 'assets', 'fonts', 'anek-devanagari.txt');
const hindiInFont = existsSync(hindiFile) ? readFileSync(hindiFile, 'utf8') : '';
const hindiLost = [...new Set(written.join('').match(/[\u0900-\u097F]/g) || [])].filter((ch) => !hindiInFont.includes(ch));
if (hindiLost.length) {
  console.error(`The Hindi font is missing ${hindiLost.length} letter(s) the pages now use: ${hindiLost.join(' ')}
Run: python3 tools/make_fonts.py   and then build again.`);
  process.exitCode = 1;
}

console.log(`built ${pages.length + 1} pages, ${Object.keys(MOVED).length} forwards, ${variants.length} things to order`);
