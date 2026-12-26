# The Usual Co website

The source of <https://theusualco.in>: a brand home page, a shop, and a page for
each product. A customer picks cleaning liquids and sends the order on WhatsApp.

It is a plain static site on GitHub Pages. There is no server, no database and
no payment. Whatever is pushed to the `main` branch is live about a minute later.

## The pages

| Address | What it is |
| --- | --- |
| `/` | The home page: what The Usual Co is, the rate card, how ordering works. Nothing is sold on this page. |
| `/shop/` | Every product with its price and an Add button. |
| `/shop/<product>/` | One page per product, with a bottle that can be turned. A colour is picked with the address ending, for example `/shop/floor-cleaner/#rose`. |
| the order tray | Opens over any page from "Your order". It ends in "Send order on WhatsApp". |

## Change a price, or mark a product as made

Everything the site sells is in **`catalog.json`**.

1. Open `catalog.json` and find the product.
2. Change `"price"`. Or, for a product that is now made, change
   `"status": "soon"` to `"status": "ready"` and add a `"price"`.
3. Run `node build.mjs` (needs Node 18 or newer, nothing to install).
4. Commit and push to `main`.

The `.html` files, `assets/site.css` and `assets/app.js` are written by
`build.mjs`. Never edit them by hand: the next build overwrites them.

Other things `catalog.json` holds: the WhatsApp number and email (`site`), the
joke on each label (`line`), each product's page address (`slug`), the order of
the cans on the colour shelf at the top of the home page (`shelf`: 1 comes
first, leave it out to keep a product off the shelf), and the questions and
answers (`faq`).

## What is where

| Path | What it is |
| --- | --- |
| `catalog.json` | Products, prices, questions. The one file to edit for everyday changes. |
| `build.mjs` | Makes every page (`index.html`, `shop/`, `404.html`), `sitemap.xml`, `robots.txt`, `site.webmanifest`, `assets/site.css`, `assets/app.js` and `assets/viewer.js`. |
| `src/styles.css` | All styling, for every page. |
| `src/render.js` | Small templates shared by the build and the pages (buy box, quantity buttons, WhatsApp links). |
| `src/app.js` | The pages' behaviour: the order, the colour picker, the bottle that turns. |
| `src/viewer.js` | The 3D bottle viewer (WebGL, no library). |
| `assets/p`, `assets/t`, `assets/m` | Flat pictures, 3D textures and 3D shapes of the bottles. Made by `tools/make_assets.py`. |
| `assets/fonts` | The web fonts, cut down to the characters the site uses. Made by `tools/make_fonts.py`. Licence in `assets/fonts/LICENSE.txt`. |
| `assets/icon`, `assets/og.jpg` | Tab icons and the picture shown when the link is shared. Made by `tools/shoot.mjs`. |
| `art/` | The label artwork from the brand kit: one front view per product, plus the logo. |
| `tools/` | The scripts above. Not needed for everyday changes. |
| `CNAME`, `.nojekyll` | Tell GitHub Pages the domain, and to serve the files as they are. Leave them. |

## New label artwork

When the labels change, replace the pictures in `art/` (same file names, same
size, transparent background) and run:

```
pip install pillow numpy scipy fonttools brotli
python3 tools/make_assets.py     # pictures, textures, 3D shapes, label colours
node build.mjs                   # the pages pick up the new colours
node tools/shoot.mjs             # share picture and icons (needs: npm i -D playwright)
```

A new product also needs a line in the `VARIANTS` list at the top of
`tools/make_assets.py`, and an entry in `catalog.json`.

## How the site works

- **Order.** The order lives in the browser only (`localStorage`), so it follows
  the customer from page to page. "Send order" is a normal link to `wa.me` with
  the order typed out as the message. Nothing reaches The Usual Co until the
  customer presses send in WhatsApp.
- **Same again.** The last order sent from a device is remembered on that
  device, so a repeat order is one tap.
- **Coming soon.** A product with `"status": "soon"` cannot be ordered. Its
  button sends a "tell me when it is ready" message instead.
- **3D.** On a product page the bottle is a real 3D model built from the flat
  artwork. On a device that cannot do 3D, or that asks for less data, the flat
  picture stays. Add `?flat` to a product page's address to see that version.
- **Old links.** Links to the earlier one-page site, such as
  `theusualco.in/#rose`, are sent on to the right product page.

## Rules for the content

- Prices are before GST and must match the price list sent to customers.
- No customer reviews, ratings or numbers that are not real.
- Say only what a product cleans and how it smells. No claims about health or
  protection of any kind, no test results, no dilution or safety promises, and
  no chemical names in product names: the cans are "floor cleaner". This is
  the owner's rule (27 Dec 2026) and it covers every word on the site, the
  labels shown on it, and the WhatsApp messages it writes.
- The labels on the site are a preview until the printed labels arrive. The
  site says so, and it should keep saying so until they do.

## The look

White page, black Anton headlines, Bricolage Grotesque for everything else, and
one flat colour per product taken from its label. No gradients, shadows or
glass effects. Motion is short and happens once.

## Hosting

- GitHub Pages, branch `main`, root folder, custom domain `theusualco.in`,
  "Enforce HTTPS" switched on.
- DNS at GoDaddy: four `A` records for `@` (185.199.108.153 to 185.199.111.153)
  and a `CNAME` for `www` pointing to `nxtdelhi123-del.github.io`. Email
  records are separate and must be left alone.

## Earlier versions

Every earlier version is still in the history of `main`. To bring one back,
restore its files in a new commit and push it. Never rewrite history.

    git restore --source=b85e5a3 --staged --worktree -- .
    git commit -m "Go back to the 26 Dec site"

- commit `b85e5a3`: the dark one-page store with 3D bottles (26 Dec 2026). It
  still has the old product names, so apply the wording rules above before it
  goes live again.
- commit `1b134bb`: the dark store page with the first 3D scroll (24 Dec 2026).
- commit `9ddaa97`: the dark store page without scroll effects (24 Dec 2026).
