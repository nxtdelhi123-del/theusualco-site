#!/usr/bin/env node
/*
 * Builds the site. No dependencies.
 *
 *   node build.mjs
 *
 * Reads   catalog.json (products, prices, questions), assets/meta.json
 *         (label colours measured by tools/make_assets.py) and src/*.
 * Writes  index.html              the home page (the brand, no shop on it)
 *         shop/index.html         every product, with Add buttons
 *         shop/<slug>/index.html  one page per product
 *         404.html, sitemap.xml, robots.txt, site.webmanifest
 *         assets/site.css, assets/app.js, assets/viewer.js
 *
 * Every page is generated. Change catalog.json or src/, never the HTML.
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const R = require("./src/render.js");
const read = (p) => fs.readFileSync(path.join(ROOT, p), "utf8");
const write = (p, s) => {
  const full = path.join(ROOT, p);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, s);
};
const hash = (s) => crypto.createHash("sha1").update(s).digest("hex").slice(0, 8);
const { esc, money, icon } = R;

const catalog = JSON.parse(read("catalog.json"));
const meta = JSON.parse(read("assets/meta.json"));
const site = catalog.site;
const YEAR = 2026;

/* ---------- catalog: add the colours measured from the artwork ---------- */

function luminance(hex) {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
const contrast = (a, b) => { const x = luminance(a) + 0.05, y = luminance(b) + 0.05; return x > y ? x / y : y / x; };

const products = catalog.products.map((p) => {
  if (!/^[a-z0-9-]+$/.test(p.slug || "")) throw new Error(p.id + " needs a slug made of small letters, digits and dashes");
  return {
    ...p,
    variants: p.variants.map((v) => {
      const m = meta[v.id];
      if (!m) throw new Error("No artwork for variant " + v.id + ". Add it to tools/make_assets.py and run it.");
      if (v.status === "ready" && !(v.price > 0)) throw new Error(v.id + " is ready but has no price");
      // c is the product's flat colour (the label colour unless the catalog names another), on is the text set on it
      const c = v.ui || m.label;
      const on = contrast(c, "#111111") >= contrast(c, "#FFFFFF") ? "#111111" : "#FFFFFF";
      if (contrast(c, on) < 4.5) throw new Error(v.id + ": text on " + c + " would be hard to read (" + contrast(c, on).toFixed(2) + ":1). Pick another ui colour.");
      return { ...v, pid: p.id, shape: m.shape, c, on, fw: m.fw, fh: m.fh };
    }),
  };
});
const variants = products.flatMap((p) => p.variants.map((v) => ({ p, v })));
const ready = variants.filter((x) => x.v.status === "ready");
const soon = variants.filter((x) => x.v.status !== "ready");
const shelf = variants.filter((x) => x.v.shelf).sort((a, b) => a.v.shelf - b.v.shelf);
const tint = (v) => `--c:${v.c};--on:${v.on}`;
const GST = site.gstPercent;

const waChat = R.wa(site, "Hi The Usual Co, I would like to place an order.");
const waQuote = R.wa(site, "Hi The Usual Co, please send me your full housekeeping list and a quote.");
const waBulk = R.wa(site, "Hi The Usual Co, I need 50 cans or more. What is your big-order rate?");
const waShare = "https://wa.me/?text=" + encodeURIComponent("Floor and glass cleaners for hotels, restaurants and offices in Delhi. You order on WhatsApp: " + site.url);

/* ---------- small pieces ---------- */

const lineText = (v) => v.line.join(" ");
const pic = (root, v, small, extra = "") => {
  const h = small ? 200 : v.fh, w = small ? Math.round((v.fw * 200) / v.fh) : v.fw;
  // a 500 ml bottle stands shorter than a 5 L can wherever the two are shown side by side
  const k = small ? 1 : { can: 1, spray: 0.88 }[v.shape] || 0.74;
  return `<img src="${root}assets/p/${v.id}${small ? "-s" : ""}.webp" width="${w}" height="${h}"${k < 1 ? ` style="--k:${k}"` : ""} ${extra}>`;
};
const alt = (p, v) => `${v.unit} of The Usual Co ${R.fullName(p, v).toLowerCase()}`;
// the part of the full name the short label leaves out, for screen readers
const rest = (p, v) => (p.variants.length > 1 && p.id !== "glass" ? " " + p.name.toLowerCase() : p.id === "glass" ? " cleaner" : " floor cleaner") + ", " + v.unit;
const shortName = (p, v) => (p.variants.length > 1 && p.id !== "glass" ? v.label : p.name.split(" ")[0]);

const symbols = `
<svg width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false">
<symbol id="logo" viewBox="58 46 850 150"><g transform="translate(60,48) scale(2.6)"><rect x="2" y="2" width="36" height="52" rx="6" fill="none" stroke="currentColor" stroke-width="4"/><path d="M2 24H38V48A6 6 0 0 1 32 54H8A6 6 0 0 1 2 48Z" fill="currentColor"/></g><path fill="currentColor" d="${read("src/logo-wordmark.txt").trim()}"/></symbol>
<symbol id="i-wa" viewBox="0 0 24 24"><path fill="currentColor" d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></symbol>
<symbol id="i-plus" viewBox="0 0 16 16"><path d="M8 2v12M2 8h12" stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none"/></symbol>
<symbol id="i-minus" viewBox="0 0 16 16"><path d="M2 8h12" stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none"/></symbol>
<symbol id="i-close" viewBox="0 0 20 20"><path d="M4 4l12 12M16 4L4 16" stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none"/></symbol>
<symbol id="i-check" viewBox="0 0 16 16"><path d="M2.5 8.5l3.5 3.5 7.5-8" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"/></symbol>
<symbol id="i-ticks" viewBox="0 0 18 12"><path d="M1 6.5l3.2 3.300L11 2.200M7.200 9.300l.6.5L14.600 2.200" stroke="currentColor" stroke-width="1.500" stroke-linecap="round" stroke-linejoin="round" fill="none"/></symbol>
<symbol id="i-turn" viewBox="0 0 20 20"><path d="M3 10c0-2.2 3.1-4 7-4s7 1.800 7 4-3.100 4-7 4c-.7 0-1.400-.1-2-.2M9.500 11.500L7.700 13.800l2.600 1.500" stroke="currentColor" stroke-width="1.600" stroke-linecap="round" stroke-linejoin="round" fill="none"/></symbol>
</svg>`;

/* ---------- the frame every page shares ---------- */

const css = read("src/styles.css");
const minCss = css.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\s+/g, " ").replace(/\s*([{};,])\s*/g, "$1").replace(/:\s+/g, ":").replace(/;}/g, "}").trim();
const viewerSrc = read("src/viewer.js");
const appSrc = read("src/render.js").replace(/\nif \(typeof module[\s\S]*$/, "\n") + "\n" + read("src/app.js");
write("assets/site.css", minCss + "\n");
write("assets/viewer.js", viewerSrc);
write("assets/app.js", appSrc);

// what the page script needs to know about the catalog
const pageData = (root, extra = {}) => ({
  site,
  root,
  viewer: root + "assets/viewer.js?v=" + hash(viewerSrc),
  assetV: hash(JSON.stringify(meta)),
  products: products.map((p) => ({
    id: p.id, slug: p.slug, name: p.name, pick: p.pick,
    variants: p.variants.map((v) => ({
      id: v.id, label: v.label, unit: v.unit, price: v.price, status: v.status, note: v.note, line: v.line,
      shape: v.shape, c: v.c, on: v.on, fw: v.fw, fh: v.fh,
    })),
  })),
  ...extra,
});

// An address typed with http:// lands on https://. GitHub does this too; this covers a stale link opened from a cache.
const httpsJump = `<script>if(location.protocol==="http:"&&/(^|\\.)theusualco\\.in$/.test(location.hostname))location.replace("https://theusualco.in"+location.pathname+location.search+location.hash)</script>`;

const head = ({ root, title, description, url, ogTitle, ogAlt, extra = "", noindex = false }) => `<meta charset="utf-8">
${httpsJump}
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#FFFFFF">
<meta name="color-scheme" content="light">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">${noindex ? '\n<meta name="robots" content="noindex">' : `
<link rel="canonical" href="${url}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(site.name)}">
<meta property="og:title" content="${esc(ogTitle || title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${site.url}assets/og.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${esc(ogAlt || "Seven cans and bottles of The Usual Co cleaners on colour stripes, under the words: Your usual. One message away.")}">
<meta property="og:locale" content="en_IN">
<meta name="twitter:card" content="summary_large_image">`}
<link rel="icon" href="${root}assets/icon/favicon-32.png" sizes="32x32" type="image/png">
<link rel="icon" href="${root}assets/icon/icon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="${root}assets/icon/apple-touch-icon.png">
<link rel="manifest" href="${root}site.webmanifest">
<link rel="preload" href="${root}assets/fonts/anton.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="${root}assets/fonts/bricolage.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${root}assets/site.css?v=${hash(minCss)}">${extra}`;

const header = (root, here) => {
  const home = root || "./";
  const cur = (k) => (k === here ? ' aria-current="page"' : "");
  return `
<header class="top" id="top">
  <div class="wrap top-in">
    <a class="brand" href="${home}" aria-label="The Usual Co, home"><svg class="logo" role="img" aria-label="the usual co."><use href="#logo"/></svg></a>
    <nav class="nav" aria-label="Main">
      <a href="${root}shop/"${cur("shop")}>Shop</a><a class="nav-more" href="${home}#how">How it works</a><a class="nav-more" href="${home}#faq">Questions</a>
    </nav>
    <button class="order-btn" type="button" data-open-tray id="orderBtn"><span>Your order</span> <b class="order-n" id="orderN" hidden>0</b><span class="sr" id="orderSr">, empty</span></button>
  </div>
</header>`;
};

// the closing block and footer, on every page
const footer = (root, here) => {
  const home = root || "./";
  // on the shop itself a button to the shop would lead nowhere, so it goes back up to the products
  const second = here === "shop"
    ? `<a class="btn btn-line btn-big" href="#main">Back to the top</a>
      <p>One tap brings back your last order.</p>`
    : `<a class="btn btn-line btn-big" href="${root}shop/">Open the shop</a>
      <p>One tap brings back your last order. First time here? Start in the shop.</p>`;
  return `
<footer class="end">
  <div class="wrap">
    <p class="display end-big">Running low?</p>
    <div class="end-row">
      <button class="btn btn-ink btn-big" type="button" data-same>Same again</button>
      ${second}
    </div>
    <div class="foot-cols">
      <div><h2>Order</h2><ul><li><a href="${esc(waChat)}" target="_blank" rel="noopener">WhatsApp ${esc(site.whatsappPretty)}</a></li><li><a href="mailto:${site.email}">${site.email}</a></li><li><a href="${esc(waShare)}" target="_blank" rel="noopener">Send this site to a friend</a></li></ul></div>
      <div><h2>Shop</h2><ul>${products.map((p) => `<li><a href="${root}shop/${p.slug}/">${esc(p.name)}</a></li>`).join("")}</ul></div>
      <div><h2>Find us</h2><p>${esc(site.name)}<br>${esc(site.place)}<br>Free delivery in Dwarka</p><ul><li><a href="${home}#how">How it works</a></li><li><a href="${home}#faq">Questions</a></li></ul></div>
      <div><h2>Small print</h2><p>Prices are before ${GST}% GST. Labels shown are a preview. Printed labels are on the way.</p></div>
    </div>
    <p class="legal"><span>© <span id="year">${YEAR}</span> ${esc(site.name)}</span><span>The usual, please.</span></p>
  </div>
</footer>`;
};

// the order: a bar at the bottom of the shop pages, and the tray that opens over any page
const orderUi = (root, withBar) => `${withBar ? `
<section class="bar" id="bar" aria-label="Your order" inert>
  <div class="wrap bar-in">
    <button class="bar-sum" type="button" data-open-tray><b id="barTotal">${money(0)}</b><span id="barNote">Nothing yet</span></button>
    <button class="btn btn-wa" type="button" data-open-tray>${icon("wa")}<span>Send order</span></button>
  </div>
</section>` : ""}
<div class="shade" id="shade" hidden></div>
<div class="tray" id="tray" role="dialog" aria-modal="true" aria-labelledby="trayH" hidden>
  <div class="tray-head"><h2 class="display" id="trayH">Your order.</h2><button class="tray-x" type="button" data-close-tray aria-label="Close">${icon("close")}</button></div>
  <div class="tray-body">
    <div id="trayLines"></div>
    <form class="who" id="trayWho" novalidate hidden>
      <label class="field"><span>Your name or business (optional)</span><input id="whoName" name="name" type="text" autocomplete="name" maxlength="80" enterkeyhint="next"></label>
      <label class="field"><span>Delivery address or area (optional)</span><input id="whoPlace" name="address" type="text" autocomplete="street-address" maxlength="160" enterkeyhint="done"></label>
      <p class="fine">Saved only on this device, so it is filled in next time.</p>
    </form>
  </div>
  <div class="tray-foot" id="trayFoot" hidden>
    <p class="tray-bulk" id="trayBulk" hidden>That is 50 or more. Your message asks for the big-order rate.</p>
    <p class="tray-total"><span>Total before GST</span><b id="trayTotal">${money(0)}</b></p>
    <a class="btn btn-wa btn-big btn-wide" id="traySend" data-send target="_blank" rel="noopener" href="${esc(waChat)}">${icon("wa")}Send order on WhatsApp</a>
    <p class="fine">WhatsApp opens with your order typed out. Nothing is sent until you press send there. ${GST}% GST is added on the bill.</p>
  </div>
</div>
<div class="toast" id="toast" aria-hidden="true"></div>
<div class="sr" id="live" role="status" aria-live="polite"></div>`;

const noscript = `<noscript><p class="nojs">To order, message us on WhatsApp: <a href="${esc(waChat)}">${esc(site.whatsappPretty)}</a></p></noscript>`;

// Chrome fetches a page the pointer rests on, so it opens at once
const speculation = (root) => `<script type="speculationrules">${JSON.stringify({ prefetch: [{ where: { and: [{ href_matches: "/*" }, { not: { href_matches: "/assets/*" } }] }, eagerness: "moderate" }] })}</script>`;

const doc = ({ root, here, cls, headHtml, main, bar, data, ld }) => `<!DOCTYPE html>
<!-- Generated by build.mjs from catalog.json and src/. Do not edit this file by hand. -->
<html lang="en-IN">
<head>
${headHtml}
${ld.map((x) => `<script type="application/ld+json">${JSON.stringify(x).replace(/</g, "\\u003c")}</script>`).join("\n")}
</head>
<body class="${cls}">
<a class="skip" href="#main">Skip to the content</a>
${symbols}
${header(root, here)}
<main id="main">
${main}
</main>
${footer(root, here)}
${orderUi(root, bar)}
${noscript}
<script type="application/json" id="catalog">${JSON.stringify(data).replace(/</g, "\\u003c")}</script>
<script src="${root}assets/app.js?v=${hash(appSrc)}" defer></script>
${speculation(root)}
</body>
</html>
`;

const store = {
  "@type": "Store",
  "@id": site.url + "#store",
  name: site.name,
  url: site.url,
  image: site.url + "assets/og.jpg",
  logo: site.url + "assets/icon/icon-512.png",
  email: site.email,
  telephone: "+" + site.whatsapp,
  address: { "@type": "PostalAddress", addressLocality: "Dwarka", addressRegion: "Delhi", addressCountry: "IN" },
  areaServed: { "@type": "City", name: "Delhi" },
  priceRange: "₹",
};
const offer = (p, v) => ({
  "@type": "Offer",
  url: site.url + "shop/" + p.slug + "/" + (p.variants.length > 1 ? "#" + v.id : ""),
  priceCurrency: "INR",
  price: v.price,
  availability: "https://schema.org/" + (/made to order/i.test(v.note || "") ? "MadeToOrder" : "InStock"),
  seller: { "@id": site.url + "#store" },
});

/* ---------- a product tile, used on the shop page and under each product ---------- */

const tile = (root, { p, v }) => {
  const name = R.fullName(p, v), url = R.href(root, p, v), isReady = v.status === "ready";
  const unit = p.id === "glass" ? v.unit : v.unit + (v.note ? " · " + v.note : "");
  return `<li class="tile${isReady ? "" : " is-soon"}" data-tile="${v.id}" style="${tint(v)}">
      <a class="tile-pic" href="${url}" tabindex="-1" aria-hidden="true">${pic(root, v, false, `alt="" loading="lazy" decoding="async" data-can="${v.id}"`)}</a>
      <h3><a href="${url}">${esc(v.listName || name)}</a></h3>
      <p class="tile-unit">${esc(unit)}${p.id === "glass" && v.note ? " · " + esc(v.note) : ""}</p>
      <div class="tile-buy">${isReady
        ? `<span class="tile-price">${money(v.price)}</span><span class="tile-ctl" data-ctl="${v.id}">${R.ctl(p, v, 0)}</span>`
        : `<span class="tile-price">Soon</span><a class="btn btn-line" href="${esc(R.tellLink(site, p, v))}" target="_blank" rel="noopener" aria-label="Tell me when ${esc(name)} is ready">Tell me</a>`}</div>
    </li>`;
};

/* ====================================================================== */
/* Home: the brand. No shop on it.                                         */
/* ====================================================================== */

function homePage() {
  const root = "";
  const title = "The Usual Co | Floor and glass cleaners in Delhi";
  const description = "Floor cleaner and glass cleaner for hotels, restaurants, offices and societies in Delhi. Order on WhatsApp. Free delivery in Dwarka.";

  const hero = `
<section class="hero" aria-labelledby="h1">
  <div class="wrap hero-copy">
    <h1 class="display" id="h1"><span class="ln">Your usual.</span> <span class="ln">One message</span> <span class="ln">away.</span></h1>
    <div class="hero-side">
      <p>Floor and glass cleaners for Delhi’s hotels, restaurants, offices and societies. Pick what you use and send it to us on WhatsApp.</p>
      <div class="hero-cta"><a class="btn btn-ink btn-big" href="shop/">Open the shop</a><a class="btn btn-line btn-big" href="#how">How it works</a></div>
    </div>
  </div>
  <ul class="shelf" aria-label="On the shelf">
    ${shelf.map(({ p, v }, i) => `<li><a class="stripe" href="${R.href(root, p, v)}" style="${tint(v)};--d:${[0, 40, 70, 110, 140, 190, 220][i % 7]}ms">
      <span class="stripe-name">${esc(shortName(p, v))}<span class="sr">${esc(rest(p, v))}</span></span>
      ${pic(root, v, false, `alt="" decoding="async" data-can="${v.id}"${i < 4 ? ' fetchpriority="high"' : ""}`)}
    </a></li>`).join("\n    ")}
  </ul>
</section>`;

  const mark = (id, words) => { const v = variants.find((x) => x.v.id === id).v; return `<mark style="${tint(v)}">${words}</mark>`; };
  const about = `
<section class="about" aria-labelledby="aboutH">
  <div class="wrap about-grid">
    <div>
      <h2 class="sr" id="aboutH">What The Usual Co is</h2>
      <p class="lead">The Usual Co makes the cleaning liquids a building runs out of every month: floor cleaner in ${mark("rose", "rose")}, ${mark("passionfruit", "passionfruit")} and ${mark("blue", "fountain blue")}, a plain ${mark("white", "white")} one, and ${mark("glass", "glass cleaner")}.</p>
      <p class="lead">We mix and fill every can ourselves in Delhi. You order in one WhatsApp message. Next month, same again.</p>
    </div>
    <dl class="spec">
      <div><dt>Made</dt><dd>Mixed and filled by us in Delhi</dd></div>
      <div><dt>Packs</dt><dd>5 L cans and 500 ml spray bottles</dd></div>
      <div><dt>Order</dt><dd>On WhatsApp, <a href="${esc(waChat)}" target="_blank" rel="noopener">${esc(site.whatsappPretty)}</a></dd></div>
      <div><dt>Delivery</dt><dd>Free in Dwarka. Elsewhere in Delhi, ask us</dd></div>
      <div><dt>Bill</dt><dd>GST bill with every order</dd></div>
      <div><dt>Big orders</dt><dd>50 cans or more? Ask for the big-order rate</dd></div>
    </dl>
  </div>
</section>`;

  const rate = ({ p, v }) => {
    const isReady = v.status === "ready";
    const unit = v.unit + (v.note ? " · " + v.note : "");
    return `<li><a class="rate${isReady ? "" : " is-soon"}" href="${R.href(root, p, v)}" style="${tint(v)}">
      <span class="rate-pic">${pic(root, v, true, `alt="" loading="lazy" decoding="async" data-can="${v.id}"`)}</span>
      <span class="rate-name">${esc(v.listName || R.fullName(p, v))}</span>
      <span class="rate-unit">${esc(unit)}</span>
      <span class="rate-price">${isReady ? money(v.price) : "Soon"}</span>
    </a></li>`;
  };
  const rates = `
<section class="rates" id="prices" aria-labelledby="ratesH">
  <div class="wrap sec-head">
    <h2 class="display" id="ratesH">The rate card.</h2>
    <p>Per piece, before ${GST}% GST. Tap a name to see it.</p>
  </div>
  <ul class="rates-list">
    ${ready.map(rate).join("\n    ")}
  </ul>
  <h3 class="wrap rates-sub">On the way</h3>
  <ul class="rates-list">
    ${soon.map(rate).join("\n    ")}
  </ul>
  <div class="wrap rates-foot">
    <a class="btn btn-ink btn-big" href="shop/">Open the shop</a>
    <p>Buying 50 cans or more? <a href="${esc(waBulk)}" target="_blank" rel="noopener">Ask for the big-order rate</a>.</p>
  </div>
</section>`;

  // the sample uses real names and prices from the catalog, so it can never drift from the shop
  const pickV = (id) => variants.find((x) => x.v.id === id);
  const sample = [[pickV("rose"), 2], [pickV("white"), 1]];
  const sampleLines = ["Hi The Usual Co, here is my usual:"]
    .concat(sample.map(([x, q]) => `${q} x ${R.fullName(x.p, x.v)} (${x.v.unit}) = ₹${R.group(q * x.v.price)}`))
    .concat(["Total before GST: ₹" + R.group(sample.reduce((s, [x, q]) => s + q * x.v.price, 0))]);
  const how = `
<section class="how" id="how" aria-labelledby="howH">
  <div class="wrap how-grid">
    <div>
      <h2 class="display" id="howH">An order is one message.</h2>
      <p class="how-lede">No app, no login, no sales call.</p>
      <ol class="how-steps">
        <li><b>Pick</b><span>Open the shop and tap Add on what you use.</span></li>
        <li><b>Send</b><span>Press Send order. WhatsApp opens with everything typed out, and we reply there with your delivery day.</span></li>
        <li><b>Repeat</b><span>Next month, tap Same again. That is the whole job.</span></li>
      </ol>
    </div>
    <div class="chat" role="group" aria-label="What your order message looks like">
      <p class="chat-to"><b>The Usual Co</b><span>${esc(site.whatsappPretty)}</span></p>
      <div class="bubble" id="preview">${sampleLines.map((l, i) => `<span class="ml" style="--i:${i}">${esc(l)}</span>`).join("")}<span class="bubble-meta" style="--i:${sampleLines.length}">ready to send <svg class="i" aria-hidden="true"><use href="#i-ticks"/></svg></span></div>
      <p class="chat-note" id="previewNote">A sample order. Yours shows up here.</p>
      <div id="previewCta"><a class="btn btn-ink btn-big btn-wide" href="shop/">Start my order</a></div>
    </div>
  </div>
</section>`;

  const batch = `
<section class="batch" aria-labelledby="batchH">
  <div class="wrap sec-head">
    <h2 class="display" id="batchH"><span class="ln">Real cans.</span> <span class="ln">No stock photos.</span></h2>
    <p>This is our own batch, filled and waiting for its labels. What you see here is what lands at your door.</p>
  </div>
  <figure class="wrap batch-fig" id="batchFig">
    <picture><source srcset="assets/batch.webp" type="image/webp"><img src="assets/batch.jpg" width="1540" height="490" alt="Rows of 5 litre cans filled with yellow, pink and white cleaning liquid, without labels yet" loading="lazy" decoding="async"></picture>
    <figcaption>Our 5 L cans, filled and waiting for their labels.</figcaption>
  </figure>
</section>`;

  const who = `
<section class="who" aria-labelledby="whoH">
  <div class="wrap">
    <div class="sec-head"><h2 class="display" id="whoH">Who orders the usual.</h2><p>Anyone with floors and a monthly cleaning bill.</p></div>
    <ul class="who-list">
      <li><h3 class="display">Hotels</h3><p>Fresh floors and clean mirrors for rooms, lobbies and washrooms.</p></li>
      <li><h3 class="display">Restaurants</h3><p>Floors that survive a full service, and glass that stays clear.</p></li>
      <li><h3 class="display">Offices</h3><p>One monthly order for the pantry, washrooms and common areas.</p></li>
      <li><h3 class="display">Societies</h3><p>5 L cans for corridors, lifts, parking and the clubhouse.</p></li>
    </ul>
  </div>
</section>`;

  const more = `
<section class="more" aria-labelledby="moreH">
  <div class="wrap">
    <div><h2 class="display" id="moreH">Need tissue, garbage bags or mops too?</h2><p>We also supply everyday housekeeping items along with our liquids. Ask for the full list and a quote for your place.</p></div>
    <a class="btn btn-wa btn-big" href="${esc(waQuote)}" target="_blank" rel="noopener">${icon("wa")}Ask for a quote</a>
  </div>
</section>`;

  const faq = `
<section class="faq" id="faq" aria-labelledby="faqH">
  <div class="wrap faq-grid">
    <h2 class="display" id="faqH">Questions? Fair.</h2>
    <dl>
      ${catalog.faq.map((f) => `<div class="qa"><dt>${esc(f.q)}</dt><dd>${esc(f.a)}</dd></div>`).join("\n      ")}
    </dl>
  </div>
</section>`;

  // old links to the one-page site: /#rose opened a product, /#shop and /#range the price list
  const oldLinks = Object.fromEntries(variants.map(({ p, v }) => [v.id, R.href("", p, v)]).concat(products.map((p) => [p.id, "shop/" + p.slug + "/"]), [["shop", "shop/"], ["range", "shop/"], ["scents", "shop/floor-cleaner/"]]));
  const headHtml = head({ root, title, description, url: site.url, ogTitle: "Your usual. One message away.", extra: `
<script>(function(){var m=${JSON.stringify(oldLinks)},h=location.hash.slice(1);if(m.hasOwnProperty(h))location.replace(m[h])})()</script>
<link rel="preload" as="image" href="assets/p/${shelf[0].v.id}.webp" fetchpriority="high">` });

  const ld = [{
    "@context": "https://schema.org",
    "@graph": [
      { ...store, description, makesOffer: ready.map(({ p, v }) => ({ ...offer(p, v), itemOffered: { "@type": "Product", name: R.fullName(p, v) + ", " + v.unit, category: p.kind, brand: { "@type": "Brand", name: site.name }, image: site.url + "assets/p/" + v.id + ".webp" } })) },
      { "@type": "FAQPage", mainEntity: catalog.faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) },
    ],
  }];

  return doc({
    root, here: "home", cls: "page-home", headHtml, bar: false, ld,
    main: hero + about + rates + how + batch + who + more + faq,
    data: pageData(root, { page: "home", sample: sampleLines }),
  });
}

/* ====================================================================== */
/* Shop: everything, with Add buttons                                      */
/* ====================================================================== */

function shopPage() {
  const root = "../";
  const title = "Shop | " + site.name;
  const names = [...new Set(ready.map(({ p }) => p.name.toLowerCase()))];
  const description = `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]} for hotels, restaurants and offices in Delhi. Prices before GST. Send your order on WhatsApp.`.replace(/^./, (c) => c.toUpperCase());
  const main = `
<section class="shop-head wrap" aria-labelledby="h1">
  <h1 class="display" id="h1">The shop.</h1>
  <p>Tap Add on what you use, then send the order on WhatsApp. Prices are per piece, before ${GST}% GST.</p>
</section>
<section class="wrap shop-sec" aria-labelledby="readyH">
  <h2 class="shop-sub" id="readyH">Ready to order</h2>
  <ul class="tiles">
    ${ready.map((x) => tile(root, x)).join("\n    ")}
  </ul>
</section>
<section class="wrap shop-sec" aria-labelledby="soonH">
  <h2 class="shop-sub" id="soonH">On the way</h2>
  <ul class="tiles">
    ${soon.map((x) => tile(root, x)).join("\n    ")}
  </ul>
</section>
<section class="wrap shop-facts" aria-label="Good to know">
  <ul class="facts">
    <li>${icon("check")}<span>Free delivery in Dwarka</span></li>
    <li>${icon("check")}<span>GST bill with every order</span></li>
    <li>${icon("check")}<span>50 cans or more? <a href="${esc(waBulk)}" target="_blank" rel="noopener">Ask for the big-order rate</a></span></li>
  </ul>
</section>`;
  const ld = [{
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: "The Usual Co shop",
    itemListElement: products.map((p, i) => ({ "@type": "ListItem", position: i + 1, name: p.name, url: site.url + "shop/" + p.slug + "/" })),
  }];
  return doc({
    root, here: "shop", cls: "page-shop", bar: true, ld, main,
    headHtml: head({ root, title, description, url: site.url + "shop/" }),
    data: pageData(root, { page: "shop" }),
  });
}

/* ====================================================================== */
/* One page per product                                                    */
/* ====================================================================== */

function productPage(p) {
  const root = "../../";
  const v = p.variants[0];
  const url = site.url + "shop/" + p.slug + "/";
  const anyReady = p.variants.some((o) => o.status === "ready");
  const prices = [...new Set(p.variants.filter((o) => o.status === "ready").map((o) => o.price))].sort((a, b) => a - b);
  const title = `${p.name} | ${site.name}`;
  const description = p.desc + " " + (anyReady
    ? `${prices.length > 1 ? "From ₹" + prices[0] : "₹" + prices[0]} before GST. Order on WhatsApp, free delivery in Dwarka.`
    : "Coming soon from The Usual Co, Delhi.");
  // four other products, ready ones first, and never two with the same colour side by side
  const others = [];
  for (const x of variants.filter((x) => x.p.id !== p.id && x.v === x.p.variants[0]).sort((a, b) => (a.v.status === "ready" ? 0 : 1) - (b.v.status === "ready" ? 0 : 1))) {
    if (others.length < 4 && !others.some((o) => o.v.c === x.v.c)) others.push(x);
  }
  // enough to show the right bottle and colour before the page script has loaded
  const early = Object.fromEntries(p.variants.map((o) => [o.id, [o.c, o.on, o.fw, o.fh]]));

  const main = `
<div class="pdp" id="pdp" style="${tint(v)}">
  <div class="stage" id="stage" tabindex="0" role="img" aria-label="${esc(alt(p, v))}. Drag, or use the left and right arrow keys, to turn it.">
    ${pic(root, v, false, `class="stage-img" id="stageImg" alt="" draggable="false" fetchpriority="high" decoding="async"`)}
    <canvas class="stage-gl" id="stageGl" aria-hidden="true"></canvas>
    <p class="stage-note">Label preview</p>
    <p class="stage-hint">${icon("turn")}Drag to turn</p>
  </div>${p.variants.length > 1 ? `
  <script>(function(){var m=${JSON.stringify(early)},h;try{h=decodeURIComponent(location.hash.slice(1))}catch(e){return}var o=m[h];if(!o||h==="${v.id}")return;var s=document.getElementById("pdp").style,i=document.getElementById("stageImg");s.setProperty("--c",o[0]);s.setProperty("--on",o[1]);i.width=o[2];i.height=o[3];i.src=i.src.replace(/[^\\/]+\\.webp$/,h+".webp");document.documentElement.className+=" is-early";setTimeout(function(){document.documentElement.classList.remove("is-early")},2500)})()</script>` : ""}
  <div class="pdp-side">
    <nav class="crumbs" aria-label="Breadcrumb"><a href="${root}shop/">Shop</a><span aria-hidden="true">/</span><span aria-current="page">${esc(p.name)}</span></nav>
    <h1 class="display" id="h1">${esc(p.name)}</h1>
    <p class="pdp-desc">${esc(p.desc)}</p>
    <div class="buy" id="buy">${R.buy(site, p, v, 0)}</div>
    <ul class="facts">
      <li>${icon("check")}<span>Free delivery in Dwarka</span></li>
      <li>${icon("check")}<span>GST bill with every order</span></li>
      <li>${icon("check")}<span>50 cans or more? <a href="${esc(waBulk)}" target="_blank" rel="noopener">Ask for the big-order rate</a></span></li>
    </ul>
    <figure class="says">
      <figcaption>It says so on the label</figcaption>
      <blockquote class="display" id="says">${esc(lineText(v))}</blockquote>
    </figure>
    <dl class="spec">
      <div><dt>Size</dt><dd id="specUnit">${esc(v.unit)}</dd></div>
      <div><dt>For</dt><dd>${esc(p.use)}</dd></div>
      <div><dt>Delivery</dt><dd>Free in Dwarka. Elsewhere in Delhi, ask us</dd></div>
      <div><dt>Bill</dt><dd>GST bill with every order. Prices are before ${GST}% GST</dd></div>
      <div><dt>Label</dt><dd>The label shown is a preview. Printed labels are on the way</dd></div>
    </dl>
  </div>
</div>
<section class="wrap also" aria-labelledby="alsoH">
  <h2 class="display" id="alsoH">Also on the shelf.</h2>
  <ul class="tiles">
    ${others.map((x) => tile(root, x)).join("\n    ")}
  </ul>
  <p class="also-all"><a class="btn btn-line btn-big" href="${root}shop/">See everything</a></p>
</section>`;

  const ld = [{
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Product",
        name: p.name,
        description: p.desc,
        category: p.kind,
        brand: { "@type": "Brand", name: site.name },
        image: p.variants.map((o) => site.url + "assets/p/" + o.id + ".webp"),
        url,
        ...(anyReady ? { offers: p.variants.filter((o) => o.status === "ready").map((o) => ({ ...offer(p, o), name: R.fullName(p, o) + ", " + o.unit })) } : {}),
      },
      { "@type": "BreadcrumbList", itemListElement: [{ "@type": "ListItem", position: 1, name: "Shop", item: site.url + "shop/" }, { "@type": "ListItem", position: 2, name: p.name, item: url }] },
    ],
  }];

  return doc({
    root, here: "product", cls: "page-product", bar: true, ld, main,
    headHtml: head({ root, title, description, url, extra: `
<link rel="preload" as="image" href="${root}assets/p/${v.id}.webp" fetchpriority="high">` }),
    data: pageData(root, { page: "product", product: p.id }),
  });
}

/* ---------- not found ---------- */

const notFound = `<!DOCTYPE html>
<html lang="en-IN">
<head>
${head({ root: "/", title: "Page not found | " + site.name, description: "This page does not exist.", noindex: true })}
</head>
<body class="page-404">
${symbols}
<main class="lost">
  <a class="brand" href="/" aria-label="The Usual Co, home"><svg class="logo" role="img" aria-label="the usual co."><use href="#logo"/></svg></a>
  <h1 class="display">Not the usual.</h1>
  <p>This page does not exist, or it ran out. The shop is still open.</p>
  <p class="lost-cta"><a class="btn btn-ink btn-big" href="/shop/">Open the shop</a><a class="btn btn-line btn-big" href="/">Go to the home page</a></p>
</main>
</body>
</html>
`;

/* ---------- write everything ---------- */

const pages = [["index.html", homePage()], ["shop/index.html", shopPage()]].concat(products.map((p) => ["shop/" + p.slug + "/index.html", productPage(p)]));
// a product taken out of the catalog must not leave its page behind
const keep = new Set(products.map((p) => p.slug));
if (fs.existsSync(path.join(ROOT, "shop"))) {
  for (const d of fs.readdirSync(path.join(ROOT, "shop"), { withFileTypes: true })) {
    if (d.isDirectory() && !keep.has(d.name)) fs.rmSync(path.join(ROOT, "shop", d.name), { recursive: true });
  }
}
pages.forEach(([file, html]) => write(file, html));
write("404.html", notFound);
// the folders the pages are made from are not pages: keep them out of search
write("robots.txt", `User-agent: *\nAllow: /\nDisallow: /src/\nDisallow: /tools/\nDisallow: /art/\n\nSitemap: ${site.url}sitemap.xml\n`);
const locs = ["", "shop/"].concat(products.map((p) => "shop/" + p.slug + "/"));
write("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${locs.map((l) => `  <url><loc>${site.url}${l}</loc><changefreq>weekly</changefreq></url>`).join("\n")}\n</urlset>\n`);
write("site.webmanifest", JSON.stringify({
  name: site.name, short_name: "The Usual", description: "Reorder your cleaning liquids in one tap.",
  start_url: "/", scope: "/", display: "standalone", background_color: "#FFFFFF", theme_color: "#FFFFFF",
  icons: [
    { src: "/assets/icon/icon-192.png", sizes: "192x192", type: "image/png" },
    { src: "/assets/icon/icon-512.png", sizes: "512x512", type: "image/png" },
    { src: "/assets/icon/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
  ],
}, null, 1) + "\n");

const kb = (s) => (Buffer.byteLength(s) / 1024).toFixed(1) + " KB";
console.log(pages.map(([f, h]) => f + " " + kb(h)).join("\n"));
console.log("css", kb(minCss), "| app.js", kb(appSrc), "| viewer.js", kb(viewerSrc));
console.log(variants.length + " variants, " + ready.length + " ready, " + shelf.length + " on the home shelf");
