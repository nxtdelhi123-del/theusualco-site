# The Usual website

The source of <https://theusualco.in>: the store of The Usual Co, Dwarka, New
Delhi. A buyer picks floor and glass cleaners and sends the order on WhatsApp.

It is a plain static site on GitHub Pages. There is no server, no database and
no payment. Whatever is pushed to the `main` branch is live about a minute later.

## The pages

| Address | What it is |
| --- | --- |
| `/` | Home: the landing page. The can turns as you scroll or drag, Prices is a drop-down, and the order button pops up at the bottom. |
| `/shop/` | Everything on sale, each with its price and an Add to cart button. |
| `/shop/<product>/` | One page per product, with a pack that can be turned. A scent is picked with the address ending, for example `/shop/floor-cleaner/#floor-white`. |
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
`site.css`, `app.js` and `viewer.js` are written by `build.mjs`. Never edit them
by hand: the next build overwrites them. Edit `src/` and `catalog.json`.

In `catalog.json`:

- `site`: name, WhatsApp number, email, place, GST percent.
- `products`: what is on sale. A product with a `pick` (such as Scent) lets the
  buyer choose between its `variants`. A variant marked `extra` has no picture
  of its own and is offered as a line under the main one.
- `soon`: the "Coming next" tiles.
- `faq`: the questions on the home page.

A new product also needs its pictures (see "New label artwork").

The picture that shows when the link is shared is a snapshot of the first
screen, and it has the lowest price on it. After that price, the headline or
the logo changes, serve the folder on port 8770 (see "New label artwork") and
run `node tools/shoot_share.js`.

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

The look follows the owner's brand kit: yellow ground, maroon text, pink accent,
one colour per job (blue Floor, sky Glass, green Dishes), the tally-mark logo,
Anek Latin (wide and extra bold for headlines) and Anek Devanagari for the Hindi
job words. The colours are the variables at the top of `src/site.css`. The logo
is never tilted, outlined or recoloured.

Sizes follow the height of the window as well as its width, so the first screen
and the product page fit a short laptop window. After a layout change, look at
1366 x 657 and 390 x 844 at least.

## What is where

| Path | What it is |
| --- | --- |
| `catalog.json` | Products, prices, questions. The one file to edit for everyday changes. |
| `build.mjs` | Makes every page, the sitemap, and the published copies of the style sheet and scripts. Also holds the table of addresses from the earlier sites (`MOVED`, `OLD_PICKS`, `OLD_HOME`), so links people saved still land. |
| `src/site.css` | All styling. |
| `src/app.js` | The cart, the scent picker, the turning pack and the scroll scene. No libraries. |
| `src/viewer.js` | The 3D pack viewer (WebGL, no library). |
| `src/logo.svg`, `src/tally.svg` | The logo and the tally mark, drawn into the pages. |
| `assets/m` | The 3D shapes of the can and the spray bottle. Carried over unchanged from the earlier site: the scripts that made them are `tools/shapes.py` and `tools/make_assets.py` in commit `9c2604b`. |
| `assets/t` | The pictures wrapped onto the shapes: plastic, liquid, cap and label. Made by `tools/make_art.py`. |
| `assets/shots` | Still pictures of the packs, shown before the 3D loads and wherever 3D is not available. Made by `tools/shoot.js` and `tools/pack_shots.py`. |
| `assets/fonts` | The web fonts, cut down to what the site uses, with their licence. Made by `tools/make_fonts.py`. |
| `assets/img` | Icons, the picture shown when the link is shared, and the photo of the first batch. The share picture and the PNG icons are made by `tools/shoot_share.js`. |
| `art/labels` | The brand kit's label print files, as pictures. |
| `tools/` | The scripts above and `check.js`. Not needed for everyday changes. |
| `CNAME`, `.nojekyll` | Tell GitHub Pages the domain, and to serve the files as they are. Leave them. |

## New label artwork

When a label changes or a product is added:

```
pip install pillow numpy fonttools brotli
python3 tools/make_art.py                 # label + pack colours -> assets/t
python3 -m http.server 8770 --bind 127.0.0.1 &
node tools/shoot.js                       # still pictures from the 3D model -> art/shots
python3 tools/pack_shots.py               # -> assets/shots
node build.mjs
```

`tools/make_art.py` lists each pack: its liquid colour, its label picture in
`art/labels`, and where the label sits. `tools/shoot.js` lists the stills to take.

## Hindi words and the fonts

The Hindi font is large, so the copy on the site holds only the letters of the
Hindi words that are typed on the pages. After a new Hindi word goes into
`catalog.json`, `node build.mjs` says that letters are missing. Then:

```
python3 tools/make_fonts.py
node build.mjs
```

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
