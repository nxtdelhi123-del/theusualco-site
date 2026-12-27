#!/usr/bin/env python3
"""
Makes the small web fonts in assets/fonts/ from the full fonts in tools/fonts/.

    pip install fonttools brotli
    python3 tools/make_fonts.py

Both are the brand kit's fonts. Anek Latin sets everything in English: the copy
made here keeps two of its sliders, weight (400 to 800) and width (100 to 125,
the wide end is the headline style). Anek Devanagari sets the Hindi words. It is
a large font, so the copy made here is cut down twice: only the letters of the
Hindi words typed on the pages are kept, and only the one style those words are
set in (extra bold, wide).

The Hindi words are read from the built pages. So after a new Hindi word goes
into catalog.json: run `node build.mjs` (it will say the font is missing
letters), run this, then build once more. To set Hindi in another weight or
width, change HINDI_STYLE (a pair like (400, 800) keeps a slider) and the
matching @font-face line in src/site.css.

It also writes two small files next to the fonts: OFL.txt, the fonts' licence,
which has to travel with them, and anek-devanagari.txt, the Hindi words the cut
down font can set (build.mjs reads it to check that nothing is missing).
"""
import re
import shutil
from io import BytesIO
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "tools" / "fonts"
OUT = ROOT / "assets" / "fonts"

# Basic Latin, plus: no-break space, (c), middle dot, multiply, en and em dash,
# curly quotes, ellipsis, rupee, minus
LATIN = (
    list(range(0x20, 0x7F))
    + [0xA0, 0xA9, 0xB7, 0xD7, 0x2013, 0x2014, 0x2018, 0x2019, 0x201C, 0x201D, 0x2026, 0x20B9, 0x2212]
)

DEVANAGARI = re.compile("[\u0900-\u097F]+")

LATIN_STYLE = {"wght": (400, 800), "wdth": (100, 125)}
HINDI_STYLE = {"wght": 800, "wdth": 125}


def build(src, out, style, **what):
    font = TTFont(SRC / src)
    font = instancer.instantiateVariableFont(font, style)
    # Write and re-read the narrowed font: straight after narrowing, glyphs
    # that never change shape have no entry in the variation table, and the
    # subsetter expects one for every glyph.
    buf = BytesIO()
    font.save(buf)
    buf.seek(0)
    font = TTFont(buf)
    opts = subset.Options()
    opts.flavor = "woff2"
    opts.layout_features = ["*"]
    opts.name_IDs = [0, 1, 2, 3, 4, 5, 6]
    opts.notdef_outline = True
    opts.hinting = False
    sub = subset.Subsetter(opts)
    sub.populate(**what)
    sub.subset(font)
    font.flavor = "woff2"
    font.save(OUT / out)
    print(f"{out:24} {len(font.getGlyphOrder()):4} glyphs {(OUT / out).stat().st_size / 1024:6.1f} KB")


def hindi_words():
    """Every Hindi word typed on a built page. (The Hindi on the cans is part of
    the label pictures, so it does not need the font.)"""
    words = set()
    for page in ROOT.rglob("*.html"):
        if {"tools", "node_modules"} & set(page.relative_to(ROOT).parts):
            continue
        words.update(DEVANAGARI.findall(page.read_text(encoding="utf8")))
    return sorted(words)


def main():
    words = hindi_words()
    if not words:
        raise SystemExit("No Hindi words found on the pages. Run `node build.mjs` first.")
    OUT.mkdir(parents=True, exist_ok=True)
    build("AnekLatin-VF.ttf", "anek-latin.woff2", LATIN_STYLE, unicodes=LATIN)
    build("AnekDevanagari-VF.ttf", "anek-devanagari.woff2", HINDI_STYLE, text="".join(words))
    (OUT / "anek-devanagari.txt").write_text("\n".join(words) + "\n", encoding="utf8")
    shutil.copyfile(SRC / "OFL-AnekLatin.txt", OUT / "OFL.txt")
    print("Hindi words:", " ".join(words))


if __name__ == "__main__":
    main()
