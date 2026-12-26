#!/usr/bin/env node
/*
 * Builds the site. No dependencies.
 *
 *   node build.mjs
 *
 * Reads   catalog.json (products, prices, questions), assets/meta.json
 *         (label colours measured by tools/make_assets.py) and src/*.
 * Writes  index.html, 404.html, sitemap.xml, robots.txt, site.webmanifest,
 *         assets/app.js and assets/viewer.js.
 *
 * index.html is generated. Change catalog.json or src/, never index.html.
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
const write = (p, s) => fs.writeFileSync(path.join(ROOT, p), s);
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
const toHex = (c) => "#" + c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("").toUpperCase();
const fromHex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
// the product colour, lightened until small text in it reads on the dark page
function readable(hex) {
  let c = fromHex(hex);
  for (let i = 0; i < 20 && contrast(toHex(c), "#181818") < 5.6; i++) c = c.map((v) => v + (255 - v) * 0.1);
  return toHex(c);
}

const products = catalog.products.map((p) => ({
  ...p,
  variants: p.variants.map((v) => {
    const m = meta[v.id];
    if (!m) throw new Error("No artwork for variant " + v.id + ". Add it to tools/make_assets.py and run it.");
    if (v.status === "ready" && !(v.price > 0)) throw new Error(v.id + " is ready but has no price");
    const ui = v.ui || m.label;
    return {
      ...v,
      pid: p.id,
      shape: m.shape,
      color: m.label,           // label colour
      on: m.ink,                // text colour printed on the label
      soft: m.strip,
      body: m.body,
      ui,                       // accent used around the page for this product
      uiOn: v.ui ? (luminance(ui) > 0.35 ? "#111111" : "#FFFFFF") : m.ink,
      text: readable(ui),       // the same colour, light enough for small text
      fw: m.fw, fh: m.fh,
    };
  }),
}));
const variants = products.flatMap((p) => p.variants.map((v) => ({ p, v })));
const scene = variants.filter((x) => x.v.scene).sort((a, b) => a.v.scene - b.v.scene);
const first = variants[0];
const accent = (v) => `--c:${v.ui};--on:${v.uiOn};--ct:${v.text};--cr:${fromHex(v.ui).join(",")}`;

const waChat = R.wa(site, "Hi The Usual Co, I would like to place an order.");
const waQuote = R.wa(site, "Hi The Usual Co, please send me your full housekeeping list and a quote.");
const waShare = "https://wa.me/?text=" + encodeURIComponent("Cleaning liquids for hotels, restaurants and offices in Delhi. You order on WhatsApp: " + site.url);

/* ---------- pieces ---------- */

const lineHtml = (v) => v.line.map(esc).join("<br>");
const lineText = (v) => v.line.join(" ").toUpperCase();
const pic = (v, small, extra = "") => {
  const h = small ? 200 : v.fh, w = small ? Math.round((v.fw * 200) / v.fh) : v.fw;
  return `<img src="assets/p/${v.id}${small ? "-s" : ""}.webp" width="${w}" height="${h}" ${extra}>`;
};
const alt = (p, v) => `${v.unit} of The Usual Co ${R.fullName(p, v).toLowerCase()}`;

const symbols = `
<svg width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false">
<symbol id="logo" viewBox="58 46 850 150"><g transform="translate(60,48) scale(2.6)"><rect x="2" y="2" width="36" height="52" rx="6" fill="none" stroke="currentColor" stroke-width="4"/><path d="M2 24H38V48A6 6 0 0 1 32 54H8A6 6 0 0 1 2 48Z" fill="currentColor"/></g><path fill="currentColor" d="${read("src/logo-wordmark.txt").trim()}"/></symbol>
<symbol id="i-fill" viewBox="0 0 40 56"><rect x="2" y="2" width="36" height="52" rx="6" fill="none" stroke="currentColor" stroke-width="4"/><path d="M2 24H38V48A6 6 0 0 1 32 54H8A6 6 0 0 1 2 48Z" fill="currentColor"/></symbol>
<symbol id="i-wa" viewBox="0 0 24 24"><path fill="currentColor" d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></symbol>
<symbol id="i-plus" viewBox="0 0 16 16"><path d="M8 2v12M2 8h12" stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none"/></symbol>
<symbol id="i-minus" viewBox="0 0 16 16"><path d="M2 8h12" stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none"/></symbol>
<symbol id="i-close" viewBox="0 0 20 20"><path d="M4 4l12 12M16 4L4 16" stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none"/></symbol>
<symbol id="i-check" viewBox="0 0 16 16"><path d="M2.5 8.5l3.5 3.5 7.5-8" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"/></symbol>
<symbol id="i-arrow" viewBox="0 0 20 20"><path d="M3 10h13M11 5l5 5-5 5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"/></symbol>
<symbol id="i-turn" viewBox="0 0 20 20"><path d="M3 10c0-2.2 3.1-4 7-4s7 1.800 7 4-3.100 4-7 4c-.7 0-1.400-.1-2-.2M9.500 11.500L7.700 13.800l2.600 1.500" stroke="currentColor" stroke-width="1.600" stroke-linecap="round" stroke-linejoin="round" fill="none"/></symbol>
<symbol id="i-hotel" viewBox="0 0 32 32"><path d="M4 25V9m0 12h24v4M4 17h13v4m0-4v-3h7a4 4 0 0 1 4 4v3M9.500 13.500a2 2 0 1 0 0-.010" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"/></symbol>
<symbol id="i-food" viewBox="0 0 32 32"><path d="M5 23h22M7 23a9 9 0 0 1 18 0M16 14v-2m-2-2h4M3 27h26" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"/></symbol>
<symbol id="i-office" viewBox="0 0 32 32"><path d="M6 28V5h13v23M19 12h7v16M3 28h26M10 10h5m-5 5h5m-5 5h5m8-3v.010M23 22v.010" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"/></symbol>
<symbol id="i-society" viewBox="0 0 32 32"><path d="M4 28V14l6-4 6 4v14M16 28V8l6-4 6 4v20M2 28h28M8.500 18v.010m3 0v.010m-3 4v.010m3 0v.010M20.500 12v.010m3 0v.010m-3 4.500v.010m3 0v.010m-3 4.500v.010m3 0v.010" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"/></symbol>
</svg>`;

const header = `
<header class="top wrap">
  <a class="brand" href="#top" aria-label="The Usual Co, back to top"><svg class="logo" role="img" aria-label="the usual co."><use href="#logo"/></svg></a>
  <nav class="nav" aria-label="Sections">
    <a href="#shop">Shop</a><a href="#scents">Scents</a><a href="#range">Price list</a><a href="#how">How it works</a><a href="#faq">Questions</a>
  </nav>
  <a class="btn btn-line" href="${esc(waChat)}" target="_blank" rel="noopener">${icon("wa")}<span>WhatsApp us</span></a>
</header>`;

const rail = products.map((p, i) => {
  const v = p.variants[0], soon = p.variants.every((o) => o.status === "soon");
  return `<button class="thumb" type="button" aria-pressed="${i === 0}" data-product="${p.id}" style="--tc:${v.ui}" aria-label="No.${p.no} ${esc(p.name)}${soon ? ", coming soon" : ""}">${pic(v, true, 'alt="" decoding="async"')}${soon ? '<span class="soon">SOON</span>' : ""}</button>`;
}).join("\n      ");

const hero = `
<section class="hero wrap" id="shop" aria-labelledby="h1">
  <div class="intro">
    <h1 class="display" id="h1">The usual, please.</h1>
    <p>Cleaning liquids for Delhi’s hotels, restaurants and offices. <span class="wide">Pick your cans, send the order on WhatsApp. Next month, same again.</span></p>
  </div>
  <div class="shop" id="shopGrid">
    <div class="rail" role="group" aria-label="Products">
      ${rail}
    </div>
    <div class="stage" id="stage" tabindex="0" role="img" aria-label="${esc(alt(first.p, first.v))}. Drag, or use the left and right arrow keys, to turn it.">
      <span class="stage-no" id="stageNo" aria-hidden="true">${first.p.no}</span>
      <span class="stage-tag mono" id="stageTag">No.${first.p.no} · ${esc(first.p.kind)}</span>
      <span class="stage-note mono">Label preview</span>
      ${pic(first.v, false, `class="stage-img" id="stageImg" alt="" draggable="false" fetchpriority="high" decoding="async"`)}
      <canvas class="stage-gl" id="stageGl" aria-hidden="true"></canvas>
      <span class="stage-hint mono">${icon("turn")}Drag to turn</span>
    </div>
    <div class="buy" id="buy">${R.buy(site, first.p, first.v, 0)}</div>
  </div>
</section>`;

const tickerLines = variants.map((x) => lineText(x.v)).filter((t, i, a) => a.indexOf(t) === i);
const tickerRun = tickerLines.map((t) => `<span>${esc(t)}</span>`).join("");
const ticker = `
<div class="ticker" aria-hidden="true"><div class="ticker-track">${tickerRun}${tickerRun}</div></div>`;

// the joke in big type. A long one can carry a shorter break for phones (lineShort).
const sceneLine = (v) => {
  const spans = (list, cls) => list.map((l, i) => `<span class="${(i % 2 ? "b" : "a") + cls}">${esc(l)}</span>`).join("");
  return v.lineShort ? spans(v.line, " on-wide") + spans(v.lineShort, " on-narrow") : spans(v.line, "");
};
const priceText = (v) => (v.status === "ready" ? `₹${v.price} before GST` : "Coming soon");
const scents = `
<section class="scents" id="scents" aria-labelledby="scentsH" style="--steps:${scene.length}">
  <div class="wrap scents-head">
    <h2 class="display" id="scentsH">Pick your usual.</h2>
    <p>Our 5 L cans, one label joke each. Find the one that sounds like your place.</p>
  </div>
  <div class="wrap scent-list">
    ${scene.map(({ p, v }) => `<article class="scent" style="--sc:${v.ui};--so:${v.uiOn}">
      <span class="mono tag">No.${p.no} · ${esc(v.unit)}</span>
      <h3 class="display">${lineHtml(v)}</h3>
      ${pic(v, false, `class="scent-pic" alt="${esc(alt(p, v))}" loading="lazy" decoding="async"`)}
      <div class="scent-meta">
        <div class="scent-name">${esc(R.fullName(p, v))}<span>${priceText(v)}</span></div>
        ${v.status === "ready"
          ? `<button class="btn" type="button" data-add="${v.id}">Add</button>`
          : `<a class="btn" target="_blank" rel="noopener" href="${esc(R.tellLink(site, p, v))}">Tell me</a>`}
      </div>
    </article>`).join("\n    ")}
  </div>
  <div class="scene" id="scene">
    <div class="scene-pin">
      <div class="scene-disc" id="sceneDisc"></div>
      <div class="scene-lines" aria-hidden="true">
        ${scene.map(({ v }, i) => `<div class="scene-line display" data-i="${i}">${sceneLine(v)}</div>`).join("\n        ")}
      </div>
      <canvas class="scene-gl" id="sceneGl" aria-hidden="true"></canvas>
      <div class="scene-top mono"><span>Pick your usual<i> · keep scrolling</i></span><a href="#range">Skip to the price list ↓</a></div>
      <div class="scene-card">
        <div class="scene-name"><small id="sceneNo"></small><span id="sceneName"></span></div>
        <div class="scene-price" id="scenePrice"></div>
        <span id="sceneCta"></span>
      </div>
      <div class="scene-dots" id="sceneDots">
        ${scene.map(({ p, v }, i) => `<button type="button" data-step="${i}" style="--dc:${v.ui}" aria-label="${esc(R.fullName(p, v))}"></button>`).join("")}
      </div>
    </div>
  </div>
</section>`;

const rowName = (p, v) => (p.variants.length > 1 ? v.label : p.name);
// the size under the name, unless the name already says it ("500 ml spray")
const rowUnit = (p, v) => {
  const size = v.unit.toLowerCase().startsWith(rowName(p, v).toLowerCase()) ? "" : esc(v.unit);
  const note = v.note ? `<b>${esc(v.note)}</b>` : "";
  return size || note ? `<div class="row-unit">${size}${note}</div>` : "";
};
const range = `
<section class="sec range" id="range" aria-labelledby="rangeH">
  <div class="wrap">
    <div class="sec-head rv">
      <h2 class="display" id="rangeH">The whole shelf.</h2>
      <p>Tap plus on what you use. Prices are per piece, before ${site.gstPercent}% GST.</p>
    </div>
    ${products.map((p) => `<div class="group rv" style="--gc:${p.variants[0].text}">
      <div class="group-head"><span class="mono">No.${p.no}</span><h3 class="display">${esc(p.name)}</h3><p>${esc(p.desc)}</p></div>
      <div class="rows">
        ${p.variants.map((v) => `<div class="row" data-row="${v.id}" style="--rc:${v.ui}">
          <div class="row-pic">${pic(v, true, 'alt="" loading="lazy" decoding="async"')}</div>
          <div class="row-name">${esc(rowName(p, v))}</div>
          ${rowUnit(p, v)}
          ${v.status === "ready"
            ? `<div class="row-price">${money(v.price)}</div><div class="row-ctl">${R.stepper(v.id, 0, R.fullName(p, v) + ", " + v.unit)}</div>`
            : `<div class="row-price is-soon">Soon</div><div class="row-ctl"><a class="btn btn-line" target="_blank" rel="noopener" href="${esc(R.tellLink(site, p, v))}"><span>Tell me<span class="wide"> when ready</span></span></a></div>`}
        </div>`).join("\n        ")}
      </div>
    </div>`).join("\n    ")}
    <p class="range-note">Buying 50 cans or more? <a href="${esc(R.wa(site, "Hi The Usual Co, I need 50 cans or more. What is your big-order rate?"))}" target="_blank" rel="noopener">Ask for the big-order rate</a>.</p>
  </div>
</section>`;

const how = `
<section class="sec how" id="how" aria-labelledby="howH">
  <div class="wrap">
    <div class="sec-head rv">
      <h2 class="display" id="howH"><span>Three steps.</span> <span>No forms.</span></h2>
      <p>No app, no login, no sales call. Your order is one WhatsApp message.</p>
    </div>
    <div class="how-grid">
      <ol class="steps">
        <li class="rv"><span class="mono">Step 01</span><h3 class="display">Pick.</h3><p>Tap plus on the cans you use. The bar at the bottom keeps count.</p></li>
        <li class="rv"><span class="mono">Step 02</span><h3 class="display">Send.</h3><p>Press Send order. WhatsApp opens with everything typed out, and we reply with your delivery day.</p></li>
        <li class="rv"><span class="mono">Step 03</span><h3 class="display">Repeat.</h3><p>Next month, tap Same again. That is the whole job.</p></li>
      </ol>
      <div class="phone rv" role="group" aria-label="What your order message looks like">
        <div class="phone-top"><span class="ava"><svg aria-hidden="true"><use href="#i-fill"/></svg></span><span><b>The Usual Co</b><small>${esc(site.whatsappPretty)}</small></span></div>
        <div class="bubble" id="preview">Hi The Usual Co, here is my usual:
2 x Rose Scented Phenyl (5 L can) = ₹398
1 x White Phenyl (5 L can) = ₹150
Total before GST: ₹548<span class="bubble-meta">ready to send ✓</span></div>
        <p class="mono phone-note" id="previewNote">A sample order. Yours will show up here.</p>
      </div>
    </div>
  </div>
</section>`;

const batch = `
<section class="sec batch" aria-labelledby="batchH">
  <div class="wrap batch-grid">
    <div class="rv">
      <span class="mono eyebrow">Mixed and filled by us in Delhi</span>
      <h2 class="display" id="batchH"><span>Real cans.</span> <span>No stock photos.</span></h2>
      <p>This is our own batch, filled and waiting for its labels. What you see here is what lands at your door.</p>
    </div>
    <figure class="rv">
      <span class="sticker" aria-hidden="true">Not a<br>stock photo.</span>
      <picture><source srcset="assets/batch.webp" type="image/webp"><img src="assets/batch.jpg" width="1540" height="490" alt="Rows of 5 litre cans filled with yellow, pink and white cleaning liquid, without labels yet" loading="lazy" decoding="async"></picture>
      <figcaption class="mono">Our 5 L cans, filled and waiting for their labels.</figcaption>
    </figure>
  </div>
</section>`;

const who = `
<section class="sec who" aria-labelledby="whoH">
  <div class="wrap">
    <div class="sec-head rv"><h2 class="display" id="whoH"><span>Who orders</span> <span>the usual.</span></h2><p>Anyone with floors and a monthly cleaning bill.</p></div>
    <div class="who-grid">
      <article class="card rv" style="--kc:#F25C84"><svg aria-hidden="true"><use href="#i-hotel"/></svg><h3 class="display">Hotels</h3><p>Fresh floors and streak-free mirrors for rooms, lobbies and washrooms.</p></article>
      <article class="card rv" style="--kc:#FFD23F;--d:.06s"><svg aria-hidden="true"><use href="#i-food"/></svg><h3 class="display">Restaurants</h3><p>Floors that survive a full service, and glass that stays clear.</p></article>
      <article class="card rv" style="--kc:#7CCBF2;--d:.12s"><svg aria-hidden="true"><use href="#i-office"/></svg><h3 class="display">Offices</h3><p>One monthly order for the pantry, washrooms and common areas.</p></article>
      <article class="card rv" style="--kc:#1FA37A;--d:.18s"><svg aria-hidden="true"><use href="#i-society"/></svg><h3 class="display">Societies</h3><p>5 L cans for corridors, lifts, parking and the clubhouse.</p></article>
    </div>
  </div>
</section>`;

const faq = `
<section class="sec faq" id="faq" aria-labelledby="faqH">
  <div class="wrap faq-grid">
    <h2 class="display rv" id="faqH"><span>Questions?</span> <span>Fair.</span></h2>
    <div class="rv">
      ${catalog.faq.map((f) => `<details class="qa"><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join("\n      ")}
    </div>
  </div>
</section>`;

const more = `
<section class="more" aria-labelledby="moreH">
  <div class="wrap">
    <div><h2 class="display" id="moreH">Need tissue, garbage bags or mops too?</h2><p>We also supply everyday housekeeping items along with our liquids. Ask for the full list and a quote for your place.</p></div>
    <a class="btn btn-ink btn-big" href="${esc(waQuote)}" target="_blank" rel="noopener">${icon("wa")}Ask for a quote</a>
  </div>
</section>`;

const footer = `
<footer class="foot">
  <div class="wrap">
    <p class="display foot-big" aria-hidden="true">Running low?</p>
    <div class="foot-row">
      <button class="btn btn-paper btn-big" type="button" data-same>Same again</button>
      <p>One tap brings back your last order. First time here? It starts you a new one.</p>
    </div>
    <div class="foot-cols">
      <div><h3>Order</h3><a href="${esc(waChat)}" target="_blank" rel="noopener">WhatsApp ${esc(site.whatsappPretty)}</a><a href="mailto:${site.email}">${site.email}</a><a href="${esc(waShare)}" target="_blank" rel="noopener">Send this page to a friend</a></div>
      <div><h3>Find us</h3><p>${esc(site.name)}<br>${esc(site.place)}<br>Free delivery in Dwarka</p></div>
      <div><h3>Small print</h3><p>Prices are before ${site.gstPercent}% GST. Labels shown are a preview. Printed labels are on the way.</p></div>
    </div>
    <p class="legal mono"><span>© <span id="year">${YEAR}</span> ${esc(site.name)}</span><span>The usual, please.</span></p>
  </div>
</footer>`;

const bar = `
<section class="bar" id="bar" aria-label="Your order">
  <div class="wrap bar-in">
    <button class="bar-sum" type="button" data-open-tray>
      <svg class="fill" viewBox="0 0 40 56" aria-hidden="true"><rect class="lvl" x="4" y="4" width="32" height="48" rx="4"/><rect x="2" y="2" width="36" height="52" rx="6" fill="none" stroke="currentColor" stroke-width="4"/></svg>
      <span class="bar-text"><b id="barTotal">Your usual</b><span id="barNote">Tap plus to start</span></span>
    </button>
    <span id="barCta"><a class="btn btn-wa" href="${esc(waChat)}" target="_blank" rel="noopener">${icon("wa")}<span>Chat with us</span></a></span>
  </div>
</section>
<div class="shade" id="shade" hidden></div>
<div class="tray" id="tray" role="dialog" aria-modal="true" aria-labelledby="trayH" hidden>
  <div class="tray-head"><h2 class="display" id="trayH">Your usual.</h2><button class="tray-x" type="button" data-close-tray aria-label="Close">${icon("close")}</button></div>
  <div class="tray-body">
    <div id="trayLines"></div>
    <form class="who" id="trayWho" novalidate hidden>
      <label class="field"><span class="mono">Your name or business (optional)</span><input id="whoName" name="name" type="text" autocomplete="name" maxlength="80" enterkeyhint="next"></label>
      <label class="field"><span class="mono">Delivery address or area (optional)</span><input id="whoPlace" name="address" type="text" autocomplete="street-address" maxlength="160" enterkeyhint="done"></label>
      <p class="tray-fine">Saved only on this device, so it is filled in next time.</p>
    </form>
  </div>
  <div class="tray-foot" id="trayFoot" hidden>
    <p class="tray-bulk" id="trayBulk" hidden>That is 50 or more. Your message asks for the big-order rate.</p>
    <div class="tray-total"><span class="mono">Total before GST</span><b id="trayTotal">${money(0)}</b></div>
    <a class="btn btn-wa btn-big btn-full" id="traySend" data-send target="_blank" rel="noopener" href="${esc(waChat)}">${icon("wa")}Send order on WhatsApp</a>
    <p class="tray-fine">WhatsApp opens with your order typed out. Nothing is sent until you press send there. ${site.gstPercent}% GST is added on the bill.</p>
  </div>
</div>
<div class="toast" id="toast" aria-hidden="true"></div>
<div class="sr" id="live" role="status" aria-live="polite"></div>`;

/* ---------- data for the page script ---------- */

const css = read("src/styles.css");
const minCss = css.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\s+/g, " ").replace(/\s*([{};,])\s*/g, "$1").replace(/:\s+/g, ":").replace(/;}/g, "}").trim();

const viewerSrc = read("src/viewer.js");
const appSrc = read("src/render.js").replace(/\nif \(typeof module[\s\S]*$/, "\n") + "\n" + read("src/app.js");
write("assets/viewer.js", viewerSrc);
write("assets/app.js", appSrc);

const pageData = {
  site,
  viewer: "assets/viewer.js?v=" + hash(viewerSrc),
  assetV: hash(JSON.stringify(meta)),
  products: products.map((p) => ({
    id: p.id, no: p.no, name: p.name, kind: p.kind, pick: p.pick, desc: p.desc,
    variants: p.variants.map((v) => ({
      id: v.id, label: v.label, unit: v.unit, price: v.price, status: v.status, note: v.note, line: v.line,
      shape: v.shape, color: v.color, on: v.on, ui: v.ui, uiOn: v.uiOn, text: v.text, disc: v.disc, invert: v.invert, fw: v.fw, fh: v.fh,
    })),
  })),
  scene: scene.map((x) => x.v.id),
};

// short enough to show in full in a search result
const title = "The Usual Co | Phenyl and cleaning liquids in Delhi";
const description = "Scented phenyl, white phenyl and glass cleaner for hotels, restaurants and offices in Delhi. Order on WhatsApp. Free delivery in Dwarka.";
const shareLine = "Cleaning liquids for Delhi’s hotels, restaurants and offices. Pick your cans and send the order on WhatsApp.";

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "Store",
  name: site.name,
  url: site.url,
  image: site.url + "assets/og.jpg",
  logo: site.url + "assets/icon/icon-512.png",
  description,
  email: site.email,
  telephone: "+" + site.whatsapp,
  address: { "@type": "PostalAddress", addressLocality: "Dwarka", addressRegion: "Delhi", addressCountry: "IN" },
  areaServed: { "@type": "City", name: "Delhi" },
  priceRange: "₹",
  makesOffer: variants.filter((x) => x.v.status === "ready").map(({ p, v }) => ({
    "@type": "Offer",
    priceCurrency: "INR",
    price: v.price,
    availability: "https://schema.org/" + (/made to order/i.test(v.note || "") ? "MadeToOrder" : "InStock"),
    itemOffered: { "@type": "Product", name: R.fullName(p, v) + ", " + v.unit, category: p.kind, brand: { "@type": "Brand", name: site.name }, image: site.url + "assets/p/" + v.id + ".webp" },
  })),
};

const head = (root, extra = "") => `<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#111111">
<meta name="color-scheme" content="dark">
<link rel="icon" href="${root}assets/icon/favicon-32.png" sizes="32x32" type="image/png">
<link rel="icon" href="${root}assets/icon/icon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="${root}assets/icon/apple-touch-icon.png">
<link rel="manifest" href="${root}site.webmanifest">
<link rel="preload" href="${root}assets/fonts/anton.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="${root}assets/fonts/inter-400.woff2" as="font" type="font/woff2" crossorigin>${extra}`;

const index = `<!DOCTYPE html>
<!-- Generated by build.mjs from catalog.json and src/. Do not edit this file by hand. -->
<html lang="en-IN" style="${accent(first.v)}">
<head>
${head("", `
<link rel="preload" as="image" href="assets/p/${first.v.id}.webp" fetchpriority="high">`)}
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${site.url}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(site.name)}">
<meta property="og:title" content="The usual, please.">
<meta property="og:description" content="${esc(shareLine)}">
<meta property="og:url" content="${site.url}">
<meta property="og:image" content="${site.url}assets/og.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="A 5 litre can of The Usual Co rose scented phenyl next to the words: The usual, please.">
<meta property="og:locale" content="en_IN">
<meta name="twitter:card" content="summary_large_image">
<style>${minCss}</style>
<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, "\\u003c")}</script>
</head>
<body>
<a class="skip" href="#shop">Skip to the shop</a>
${symbols}
${header}
<main id="top">
${hero}
${ticker}
${scents}
${range}
${how}
${batch}
${who}
${faq}
${more}
</main>
${footer}
${bar}
<noscript><p style="position:fixed;left:0;right:0;bottom:0;z-index:99;margin:0;padding:14px 16px;background:#FFD23F;color:#111;font:600 15px/1.4 system-ui,sans-serif;text-align:center">To order, message us on WhatsApp: <a href="${esc(waChat)}" style="color:#111">${esc(site.whatsappPretty)}</a></p></noscript>
<script type="application/json" id="catalog">${JSON.stringify(pageData).replace(/</g, "\\u003c")}</script>
<script src="assets/app.js?v=${hash(appSrc)}" defer></script>
</body>
</html>
`;

const notFound = `<!DOCTYPE html>
<html lang="en-IN">
<head>
${head("/")}
<title>Page not found | ${esc(site.name)}</title>
<meta name="robots" content="noindex">
<style>
@font-face{font-family:"Anton";src:url("/assets/fonts/anton.woff2") format("woff2");font-display:swap}
@font-face{font-family:"Inter";src:url("/assets/fonts/inter-400.woff2") format("woff2");font-display:swap}
html,body{height:100%}body{margin:0;background:#111;color:#F4F3EF;font:400 17px/1.5 "Inter",system-ui,sans-serif;display:grid;place-items:center;padding:24px;box-sizing:border-box}
main{max-width:720px}p.k{font:500 12px/1.4 ui-monospace,Menlo,monospace;letter-spacing:.09em;text-transform:uppercase;color:#FFD23F;margin:0 0 14px}
h1{font:400 clamp(64px,16vw,170px)/.88 "Anton","Arial Narrow",Impact,sans-serif;text-transform:uppercase;margin:0}
p{color:#A9A8A2;margin:22px 0 28px;max-width:40ch}a{display:inline-flex;align-items:center;min-height:54px;padding:0 24px;background:#F4F3EF;color:#111;border-radius:6px;font-weight:600;text-decoration:none}
a:focus-visible{outline:2px solid #FFD23F;outline-offset:3px}
</style>
</head>
<body>
<main>
<p class="k">Error 404</p>
<h1>Not the usual.</h1>
<p>This page does not exist, or it ran out. The shop is still open.</p>
<a href="/">Back to the shop</a>
</main>
</body>
</html>
`;

write("index.html", index);
write("404.html", notFound);
// the folders the page is made from are not pages: keep them out of search
write("robots.txt", `User-agent: *\nAllow: /\nDisallow: /src/\nDisallow: /tools/\nDisallow: /art/\n\nSitemap: ${site.url}sitemap.xml\n`);
write("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>${site.url}</loc><changefreq>weekly</changefreq></url>\n</urlset>\n`);
write("site.webmanifest", JSON.stringify({
  name: site.name, short_name: "The Usual", description: "Reorder your cleaning liquids in one tap.",
  start_url: "/", scope: "/", display: "standalone", background_color: "#111111", theme_color: "#111111",
  icons: [
    { src: "/assets/icon/icon-192.png", sizes: "192x192", type: "image/png" },
    { src: "/assets/icon/icon-512.png", sizes: "512x512", type: "image/png" },
    { src: "/assets/icon/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
  ],
}, null, 1) + "\n");

const kb = (s) => (Buffer.byteLength(s) / 1024).toFixed(1) + " KB";
console.log("index.html", kb(index), "| css", kb(minCss), "| app.js", kb(appSrc), "| viewer.js", kb(viewerSrc));
console.log(variants.length + " variants, " + variants.filter((x) => x.v.status === "ready").length + " ready, " + scene.length + " in the scroll scene");
