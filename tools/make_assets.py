#!/usr/bin/env python3
"""
Builds every picture and 3D data file the site needs from the artwork in art/.

  python3 tools/make_assets.py

Needs: Pillow, numpy, scipy. Fonts for the back sticker are read from
tools/fonts/ (Anton, IBM Plex Mono), see README.

Outputs, all under assets/:
  p/<id>.webp      flat picture with transparency (fallback, lists, sharing)
  p/<id>-s.webp    small thumbnail
  t/<id>-f.webp    front texture for the 3D bottle (no transparency)
  t/<id>-b.webp    back texture: same bottle without the label, plus a sticker
  m/<shape>.json   depth grids for the 3D shape (see tools/shapes.py)
  meta.json        label colours measured from the artwork
"""
import json
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage as ndi

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE)
import shapes  # noqa: E402

ART = os.path.join(ROOT, "art")
OUT = os.path.join(ROOT, "assets")
FONTS = os.path.join(HERE, "fonts")

# id, artwork file, shape
VARIANTS = [
    ("rose", "03-floor-cleaner-rose-5L", "can"),
    ("passionfruit", "03-floor-cleaner-passionfruit-5L", "can"),
    ("blue", "03-floor-cleaner-fountain-blue-5L", "can"),
    ("camphor", "03-floor-cleaner-camphor-5L", "can"),
    ("gap", "03-floor-cleaner-gap-5L", "can"),
    ("white", "02-white-floor-cleaner-5L", "can"),
    ("glass5", "01-glass-cleaner-5L", "can"),
    ("glass", "01-glass-cleaner-500ml-spray", "spray"),
    ("dish", "04-dish-wash-lemon-500ml", "bottle"),
    ("hand", "05-hand-wash-rose-500ml", "pump"),
    ("car", "06-car-shampoo-500ml", "bottle"),
]

# label rectangle in artwork pixels: x0, y0, x1, y1 (inclusive)
LABEL = {
    "can": (115, 458, 786, 1249),
    "spray": (73, 586, 492, 1305),
    "pump": (73, 502, 438, 1221),
    "bottle": (50, 513, 441, 1205),
}
FRONT_SIZE = {"can": (1024, 1024), "spray": (512, 1024), "pump": (512, 1024), "bottle": (512, 1024)}
BACK_SIZE = {"can": (512, 512), "spray": (256, 512), "pump": (256, 512), "bottle": (256, 512)}
FLAT_H = 760
THUMB_H = 200

WHATSAPP_PRETTY = "89204 95489"


def hexcol(c):
    return "#%02X%02X%02X" % tuple(int(v) for v in c)


def load(name):
    return np.array(Image.open(os.path.join(ART, name + ".png")).convert("RGBA"))


def bleed(rgba, shape):
    """Opaque copy of the artwork for the 3D shell.

    The drawn grey outline is dropped (in 3D the light draws the outline) and
    colours spill past the edge so the shell never samples a transparent pixel."""
    inside = rgba[..., 3] > 200
    depth = ndi.distance_transform_edt(inside)
    keep = depth > 7.5
    idx = ndi.distance_transform_edt(~keep, return_distances=False, return_indices=True)
    rgb = rgba[..., :3][idx[0], idx[1]].copy()
    if shape == "can":
        # the grip slot is a real hole in 3D, so paint out its drawn outline
        rgb[112:232, 146:494] = (249, 249, 246)
    if shape == "bottle":
        # this label runs edge to edge in the flat artwork. On the round
        # bottle it wraps part of the way, so the sides show the liquid.
        x0, y0, x1, y1 = LABEL[shape]
        body = rgba[y0 - 12, (x0 + x1) // 2, :3]
        rgb[y0 - 1:y1 + 2, :x0] = body
        rgb[y0 - 1:y1 + 2, x1 + 1:] = body
    return rgb


def measure(rgba, shape):
    """Read the label colours straight from the artwork."""
    x0, y0, x1, y1 = LABEL[shape]
    rgb = rgba[..., :3]
    cx = (x0 + x1) // 2
    body = rgb[y0 - 12, cx]
    # main label colour: the most common colour in the top block of the label
    block = rgb[y0 + 4:y0 + 60, x0 + 4:x1 - 4].reshape(-1, 3)
    vals, counts = np.unique(block, axis=0, return_counts=True)
    main = vals[counts.argmax()]
    # ink: most common colour in the label that is far from the main colour
    lab = rgb[y0 + 4:y1 - 140, x0 + 4:x1 - 4].reshape(-1, 3)
    far = lab[np.abs(lab.astype(int) - main.astype(int)).sum(1) > 150]
    if len(far):
        v2, c2 = np.unique(far, axis=0, return_counts=True)
        ink = v2[c2.argmax()]
    else:
        ink = np.array([17, 17, 17])
    strip = rgb[y1 - 30, x0 + 12]
    return {"body": hexcol(body), "label": hexcol(main), "ink": hexcol(ink), "strip": hexcol(strip)}


def sticker(size_px, meta):
    """The reorder sticker for the back of the bottle, drawn the right way
    round. The caller mirrors it, because the back texture is seen from behind."""
    w, h = size_px
    S = 3  # supersample
    im = Image.new("RGB", (w * S, h * S), (244, 243, 239))
    d = ImageDraw.Draw(im)
    ink = (17, 17, 17)
    pad = int(w * S * 0.075)
    anton = ImageFont.truetype(os.path.join(FONTS, "Anton.ttf"), int(h * S * 0.265))
    mono = ImageFont.truetype(os.path.join(FONTS, "PlexMono-500.ttf"), int(h * S * 0.058))
    # top rule in the label colour
    d.rectangle([0, 0, w * S, int(h * S * 0.07)], fill=meta["label"])
    y = int(h * S * 0.13)
    for line in ("RUNNING", "LOW?"):
        d.text((pad, y), line, font=anton, fill=ink)
        y += int(h * S * 0.265)
    y += int(h * S * 0.07)
    d.rectangle([pad, y, w * S - pad, y + max(2, S * 2)], fill=ink)
    y += int(h * S * 0.035)
    d.text((pad, y), "SAME AGAIN ON WHATSAPP", font=mono, fill=ink)
    y += int(h * S * 0.078)
    d.text((pad, y), WHATSAPP_PRETTY + "  THEUSUALCO.IN", font=mono, fill=ink)
    return im.resize((w, h), Image.LANCZOS)


def build_variant(vid, fname, shape, meta_out):
    rgba = load(fname)
    h, w = rgba.shape[:2]
    meta = measure(rgba, shape)
    meta["shape"] = shape
    meta["w"], meta["h"] = w, h
    meta_out[vid] = meta

    # flat pictures
    im = Image.fromarray(rgba)
    flat = im.resize((round(w * FLAT_H / h), FLAT_H), Image.LANCZOS)
    flat.save(os.path.join(OUT, "p", vid + ".webp"), "WEBP", quality=88, method=6, alpha_quality=100)
    thumb = im.resize((round(w * THUMB_H / h), THUMB_H), Image.LANCZOS)
    thumb.save(os.path.join(OUT, "p", vid + "-s.webp"), "WEBP", quality=86, method=6, alpha_quality=100)
    meta["fw"], meta["fh"] = flat.size

    # front texture
    rgb = bleed(rgba, shape)
    front = Image.fromarray(rgb).resize(FRONT_SIZE[shape], Image.LANCZOS)
    front.save(os.path.join(OUT, "t", vid + "-f.webp"), "WEBP", quality=90, method=6)

    # back texture: label painted over with the bottle colour, plus sticker
    x0, y0, x1, y1 = LABEL[shape]
    back = rgb.copy()
    body = np.array([int(meta["body"][i:i + 2], 16) for i in (1, 3, 5)], np.uint8)
    back[y0 - 2:y1 + 3, x0 - 2:x1 + 3] = body
    bim = Image.fromarray(back)
    lw, lh = x1 - x0 + 1, y1 - y0 + 1
    sw = int(lw * (0.74 if shape == "can" else 0.86))
    sh = int(sw * 0.74)
    st = sticker((sw, sh), meta).transpose(Image.FLIP_LEFT_RIGHT)
    sx = x0 + (lw - sw) // 2
    sy = y0 + int(lh * 0.16)
    bim.paste(st, (sx, sy))
    bim = bim.resize(BACK_SIZE[shape], Image.LANCZOS)
    bim.save(os.path.join(OUT, "t", vid + "-b.webp"), "WEBP", quality=88, method=6)
    return rgba


def pack_shape(shape, rgba):
    g = shapes.grids(rgba, shape)

    def delta(a, q):
        v = np.rint(a.ravel() * q).astype(np.int64)
        return np.diff(v, prepend=0).tolist()

    sd = np.clip(g["sd"], -31.0, 31.0)
    obj = {
        "w": g["w"], "h": g["h"], "cell": g["cell"], "gw": g["gw"], "gh": g["gh"],
        "zq": 8, "sq": 4,
        "z": delta(g["z"], 8), "lift": delta(g["lift"], 1), "sd": delta(sd, 4),
    }
    if g["wrap"] is not None:
        obj["wrap"] = delta(g["wrap"], 2)
    path = os.path.join(OUT, "m", shape + ".json")
    with open(path, "w") as f:
        json.dump(obj, f, separators=(",", ":"))
    return os.path.getsize(path)


def main():
    for sub in ("p", "t", "m"):
        os.makedirs(os.path.join(OUT, sub), exist_ok=True)
    meta = {}
    done_shapes = {}
    for vid, fname, shape in VARIANTS:
        rgba = build_variant(vid, fname, shape, meta)
        if shape not in done_shapes:
            done_shapes[shape] = pack_shape(shape, rgba)
    with open(os.path.join(OUT, "meta.json"), "w") as f:
        json.dump(meta, f, indent=1)
    total = 0
    for sub in ("p", "t", "m"):
        for n in sorted(os.listdir(os.path.join(OUT, sub))):
            s = os.path.getsize(os.path.join(OUT, sub, n))
            total += s
            print("%-28s %7d" % (sub + "/" + n, s))
    print("total", total)
    print(json.dumps(meta, indent=1))


if __name__ == "__main__":
    main()
