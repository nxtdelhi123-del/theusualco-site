# The Usual Co website

The source of <https://theusualco.in>: one page where a customer picks cleaning
liquids and sends the order on WhatsApp.

It is a plain static site on GitHub Pages. There is no server, no database and
no payment. Whatever is pushed to the `main` branch is live about a minute later.

## Change a price, or mark a product as made

Everything the site sells is in **`catalog.json`**.

1. Open `catalog.json` and find the product.
2. Change `"price"`. Or, for a product that is now made, change
   `"status": "soon"` to `"status": "ready"` and add a `"price"`.
3. Run `node build.mjs` (needs Node 18 or newer, nothing to install).
4. Commit and push to `main`.

`index.html` is written by `build.mjs`. Never edit it by hand: the next build
overwrites it.

Other things `catalog.json` holds: the WhatsApp number and email (`site`), the
joke on each label (`line`), the order of the cans in the scrolling part
(`scene`: 1 comes first, leave it out to keep a product out of that part), and
the questions and answers (`faq`).

## What is where

| Path | What it is |
| --- | --- |
| `catalog.json` | Products, prices, questions. The one file to edit for everyday changes. |
| `build.mjs` | Makes `index.html`, `404.html`, `sitemap.xml`, `robots.txt`, `site.webmanifest`, `assets/app.js` and `assets/viewer.js`. |
| `src/styles.css` | All styling. It is put inside `index.html` by the build. |
| `src/render.js` | Small templates shared by the build and the page (buy box, quantity buttons, WhatsApp links). |
| `src/app.js` | The page's behaviour: the order, the product picker, the two 3D scenes. |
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
node build.mjs                   # the page picks up the new colours
node tools/shoot.mjs             # share picture and icons (needs: npm i -D playwright)
```

A new product also needs a line in the `VARIANTS` list at the top of
`tools/make_assets.py`, and an entry in `catalog.json`.

## How the page works

- **Order.** The order lives in the browser only (`localStorage`). "Send order"
  is a normal link to `wa.me` with the order typed out as the message. Nothing
  reaches The Usual Co until the customer presses send in WhatsApp.
- **Same again.** The last order sent from a device is remembered on that
  device, so a repeat order is one tap.
- **Coming soon.** A product with `"status": "soon"` cannot be ordered. Its
  button sends a "tell me when it is ready" message instead.
- **3D.** The bottles are real 3D models built from the flat artwork. On a
  device that cannot do 3D, or that asks for less motion or less data, the page
  shows the flat pictures and a simple list. Add `?flat` to the address to see
  that version.
- **Links to a product.** `theusualco.in/#rose` opens the page on that product
  (any variant or product id from `catalog.json`).

## Rules for the content

- Prices are before GST and must match the price list sent to customers.
- No customer reviews, ratings or numbers that are not real.
- No claims that have not been tested (germ kill rates, dilution, safety).
- The labels on the page are a preview until the printed labels arrive. The
  page says so, and it should keep saying so until they do.

## Hosting

- GitHub Pages, branch `main`, root folder, custom domain `theusualco.in`.
- DNS at GoDaddy: four `A` records for `@` (185.199.108.153 to 185.199.111.153)
  and a `CNAME` for `www` pointing to `theusualco.in`. Email records are
  separate and must be left alone.

## Earlier versions

- tag `before-brand-polish`: the dark store page with the first 3D scroll.
- tag `before-3d-scroll`: the dark store page without scroll effects.
