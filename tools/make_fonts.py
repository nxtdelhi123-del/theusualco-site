"""
Makes the small web fonts in assets/fonts/ from the full fonts in tools/fonts/.

Only the characters the site uses are kept, so the two files weigh under 60 KB
together instead of over 500 KB. If the site ever needs another character (a new
symbol, an accented letter), add it to KEEP below and run this again.

    pip install fonttools brotli
    python3 tools/make_fonts.py

Anton sets the headlines. Bricolage Grotesque sets everything else: it is a
variable font, and the copy made here keeps two of its sliders, weight (400 to
700) and optical size (so big text gets the tighter, sharper drawing and small
text the open, even one). Its third slider, width, is fixed at normal.
"""
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "tools" / "fonts"
OUT = ROOT / "assets" / "fonts"

# Basic Latin, plus: no-break space, (c), middle dot, multiply, en and em dash,
# curly quotes, ellipsis, rupee, minus
KEEP = (
    list(range(0x20, 0x7F))
    + [0xA0, 0xA9, 0xB7, 0xD7, 0x2013, 0x2014, 0x2018, 0x2019, 0x201C, 0x201D, 0x2026, 0x20B9, 0x2212]
)

# source file, output file, keep the small-size hints, sliders to fix or narrow (variable fonts only)
# Anton is only used for big headlines, so its hints are dropped: that halves the file.
FONTS = [
    ("Anton.ttf", "anton.woff2", False, None),
    ("BricolageGrotesque.ttf", "bricolage.woff2", False, {"wdth": 100, "wght": (400, 700)}),
]


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for src, out, hints, axes in FONTS:
        font = TTFont(SRC / src)
        if axes:
            font = instancer.instantiateVariableFont(font, axes)
        opts = subset.Options()
        opts.flavor = "woff2"
        opts.layout_features = opts.layout_features + ["tnum", "pnum", "case"]   # even-width digits for prices
        opts.name_IDs = [0, 1, 2, 3, 4, 5, 6]
        opts.notdef_outline = True
        opts.hinting = hints
        sub = subset.Subsetter(opts)
        sub.populate(unicodes=KEEP)
        sub.subset(font)
        font.flavor = "woff2"
        font.save(OUT / out)
        print(f"{out:18} {len(font.getGlyphOrder()):4} glyphs {(OUT / out).stat().st_size / 1024:6.1f} KB")


if __name__ == "__main__":
    main()
