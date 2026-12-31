# The Usual Co website

The source of <https://theusualco.in>: the store of The Usual Co, New Delhi. A buyer picks floor and glass cleaners and sends the order on WhatsApp.

It is a plain static site on GitHub Pages. There is no server, no database and
no payment. Whatever is pushed to the `main` branch is live about a minute later.

## The pages

| Address | What it is |
| --- | --- |
| `/` | Home: the landing page. The can turns as you scroll or drag, Prices is a drop-down, and the order button pops up at the bottom. |
| `/shop/` | Everything on sale, each with its price and an Add to cart button. |
| `/shop/<product>/` | One page per product, with a can that turns as you drag it. A scent is picked with the address ending, for example `/shop/floor-cleaner/#floor-white`. |
| `/about/`, `/contact/` | The brand, how to reach it, how to order and the questions. |
| the cart | Opens over any page from "Cart". It ends in "Send order on WhatsApp", which opens WhatsApp with the order typed out. Nothing is sent until the buyer presses send there. |

The cart and the last order are kept in the buyer's own browser, which is what
makes "Same again" work on the same phone.

## Change a price, a product or a question

Everything the site sells and says about the business is in **`catalog.json`**.

1. Edit `catalog.json`.
2. Run `node build.mjs` (Node 18 or newer, nothing to install).
3. Run `node tools/check.js` (see "Check before going live").
4. Commit and push to `main`.

The `.html` files, `sitemap.xml`, `robots.txt` and the copies in `assets/` of
`site.css` and `app.js` are written by `build.mjs`. Never edit them
by hand: the next build overwrites them. Edit `src/` and `catalog.json`.

In `catalog.json`:

- `site`: name, WhatsApp number, email, place, GST percent.
- `products`: what is on sale. A product with a `pick` (such as Scent) lets the
  buyer choose between its `variants`. A variant marked `extra` or `noPicture`
  has no picture of its own and is offered as a line with its price. `turn`
  names the folder in `landing/can/` with that can seen from every side.
- `faq`: the questions on `/contact/`.

A new product also needs its picture (see "New pictures").

## Words

The owner's rule, to be kept everywhere, including this repository:

- Say what a product is and where it is used, and nothing more. Products are
  named by their job: floor cleaner, glass cleaner.
- No claims of any kind about health, safety or results, and no chemical names.
- No invented reviews, no numbers that have not been measured, no dosage
  directions.

`tools/check.js` reads every page for the words that are ruled out and fails if
it finds one.

## Look

The look is the owner's final brand kit: newsprint, ink, one press red for the
main action, Public Sans, Anek Devanagari for Hindi, the lowercase name as on
the sign, and the paired rule of a newspaper masthead. The colours are the
variables at the top of `src/site.css` (shop pages) and `landing/app.css` (home).

## What is where

| Path | What it is |
| --- | --- |
| `catalog.json` | Products, prices, questions. The one file to edit for everyday changes. |
| `build.mjs` | Makes every page, the sitemap, and the published copies of the style sheet and script. Also holds the table of addresses from the earlier sites (`MOVED`, `OLD_PICKS`, `OLD_HOME`), so links people saved still land. |
| `src/site.css`, `src/app.js` | The styles of the shop pages; the cart, the scent picker and the turning can. No libraries. |
| `src/landing.html`, `landing/` | The home page: its words, and its styles, script, fonts and pictures. |
| `assets/shots` | The shop's pictures, made by `tools/make_cards.py`. |
| `assets/fonts` | The Hindi font of the shop pages. It holds only the letters of the two words there; a new Hindi word needs a new cut. |
| `CNAME`, `.nojekyll` | Tell GitHub Pages the domain, and to serve the files as they are. Leave them. |

## New pictures

`python3 tools/make_cards.py <folder>` (needs pillow and numpy) sets the pack
renders of the brand kit on the wall and floor of the site. The script lists each
pack and its floor colour. The earlier look and its tools are in commit `ab7b261`.

## Check before going live

```
node build.mjs && node tools/check.js
```

`tools/check.js` needs [Playwright](https://playwright.dev) with its Chromium.
It opens every page at a phone and a computer size, walks an order from the
shop to the WhatsApp message and "Same again", follows the old addresses, and
reads every page for ruled-out words. It prints what is wrong, or "all good".

To look at the site yourself: `python3 -m http.server 8770` in this folder, then
open <http://localhost:8770/>.

## The home page

The home page is a landing page and nothing else. Its words are in
`src/landing.html`; its styles, script, fonts and pictures are in `landing/`.
The can is a turntable of 3D-rendered pictures in `landing/can/`, no library.
`node build.mjs` writes it to `index.html`, and stops if a price in its Prices
menu differs from `catalog.json`: change both. How to order and the questions
are on `/contact/`. `/preview/` forwards to the home page.

## Earlier versions

Every earlier version of the site is a commit on `main`. To bring one back,
make a new commit that restores its files. Do not rewrite history.
