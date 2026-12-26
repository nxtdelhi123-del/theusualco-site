"""
Makes the small web fonts in assets/fonts/ from the full fonts in tools/fonts/.

Only the characters the site uses are kept, so the five files weigh about 58 KB
together instead of over 1 MB. If the site ever needs another character (a new
symbol, an accented letter), add it to KEEP below and run this again.

    pip install fonttools brotli
    python3 tools/make_fonts.py

The mono font is a cut-down IBM Plex Mono. Its licence keeps the name "Plex"
for the original, so the cut-down copy is named "Usual Mono" (see
assets/fonts/LICENSE.txt).
"""
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "tools" / "fonts"
OUT = ROOT / "assets" / "fonts"

# Basic Latin, plus: no-break space, (c), middle dot, multiply, en and em dash,
# curly quotes, ellipsis, rupee, arrows right / down / up-right, minus, tick
KEEP = (
    list(range(0x20, 0x7F))
    + [0xA0, 0xA9, 0xB7, 0xD7, 0x2013, 0x2014, 0x2018, 0x2019, 0x201C, 0x201D, 0x2026, 0x20B9, 0x2192, 0x2193, 0x2197, 0x2212, 0x2713]
)

# source file, output file, keep the small-size hints, new family name (only where the licence asks for one)
# Anton is only used for big headlines, so its hints are dropped: that halves the file.
FONTS = [
    ("Anton.ttf", "anton.woff2", False, None),
    ("Inter-400.ttf", "inter-400.woff2", True, None),
    ("Inter-500.ttf", "inter-500.woff2", True, None),
    ("Inter-600.ttf", "inter-600.woff2", True, None),
    ("PlexMono-500.ttf", "mono-500.woff2", True, ("IBM Plex Mono", "Usual Mono")),
]


def rename(font, old, new):
    """Give a changed font its own name, in every place the name is written."""
    pairs = [(old, new), (old.replace(" ", ""), new.replace(" ", ""))]
    for rec in font["name"].names:
        if rec.nameID == 0:                      # the copyright line stays as it is
            continue
        text = rec.toUnicode()
        if rec.nameID == 3:                      # the unique id also carries the maker's tag
            text = text.replace(";IBM ;", ";TUC ;")
        for a, b in pairs:
            text = text.replace(a, b)
        rec.string = text


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for src, out, hints, new_name in FONTS:
        opts = subset.Options()
        opts.flavor = "woff2"
        opts.layout_features = opts.layout_features + ["tnum", "pnum"]   # even-width digits for prices
        opts.name_IDs = [0, 1, 2, 3, 4, 5, 6]
        opts.notdef_outline = True
        opts.hinting = hints
        font = TTFont(SRC / src)
        sub = subset.Subsetter(opts)
        sub.populate(unicodes=KEEP)
        sub.subset(font)
        if new_name:
            rename(font, *new_name)
        font.flavor = "woff2"
        font.save(OUT / out)
        print(f"{out:18} {len(font.getGlyphOrder()):4} glyphs {(OUT / out).stat().st_size / 1024:6.1f} KB")


if __name__ == "__main__":
    main()
