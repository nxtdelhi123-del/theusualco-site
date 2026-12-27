#!/usr/bin/env python3
"""
Paints the pictures that are wrapped onto the 3D cans and the spray bottle.

  python3 tools/make_art.py

For every product it writes, under assets/t/:
  <id>-f.webp   front: body, liquid, cap and the printed label
  <id>-b.webp   back: the same without a label

The packs are the ones in the photos: a see-through 5 L can with a white cap,
the liquid showing its colour, and a clear 500 ml spray bottle with a blue
trigger. The labels are the brand kit's own print files (art/labels/*.png,
made from the kit's PDFs), cut to their trim size.

The pictures cover the whole frame, past the edge of the pack, so the 3D
shape never picks up an empty pixel at its rim.

Needs Pillow (with raqm, for the Hindi on the scent chip) and numpy.
"""
import os

import numpy as np
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
ART = os.path.join(ROOT, "art")
OUT = os.path.join(ROOT, "assets", "t")
FONTS = os.path.join(HERE, "fonts")

MAROON = (75, 15, 35)
LABEL_BLUE = (36, 86, 199)
BLEED_PX = 26                 # 3 mm of bleed in the 220 dpi label pictures

# ---- 5 L can: the frame the can shape was measured in -------------------
CAN_W, CAN_H = 902, 1341
BODY = (231, 227, 218)        # empty plastic, above the liquid
CAP = (250, 250, 247)
CAP_RIB = (224, 221, 213)
CAP_BOX = (584, 0, 822, 186)  # x0, y0, x1, y1
RIBS_X = (631, 658, 685, 712, 739, 766)   # left edge of each groove
RIB_W = 5
RIB_Y = (58, 178)
FILL_Y = 404                  # liquid level
CAN_LABEL = (115, 470, 787, 1232)   # 672 x 762, the kit's 150 x 170 mm label

# ---- 500 ml spray --------------------------------------------------------
SPRAY_W, SPRAY_H = 581, 1415
TRIGGER = (47, 143, 227)
COLLAR = (36, 120, 200)
NECK_Y, COLLAR_Y, BOTTLE_Y = 0, 252, 372
SPRAY_EMPTY = (190, 226, 247)  # clear plastic above the liquid
SPRAY_FILL_Y = 470
SPRAY_LIQUID = (92, 182, 238)
SPRAY_LABEL = (72, 640, 492, 1240)  # 420 x 600, the kit's 70 x 100 mm label

# id, liquid colour as seen through the plastic, label picture, new chip
CANS = [
    ("floor-rose", (244, 178, 197), "5L-Floor-Rose-front", None),
    ("floor-passionfruit", (241, 222, 150), "5L-Floor-Passionfruit-front", None),
    ("floor-white", (247, 246, 241), "5L-Floor-White-front", None),
    # The kit has no Fountain Blue label yet, so its chip is set here in the
    # kit's own style on the White label. The liquid is shown undyed.
    ("floor-fountain-blue", (247, 246, 241), "5L-Floor-White-front",
     ("Fountain Blue", "फ़ाउंटेन ब्लू", (255, 255, 255))),
]


def font(name, size, wght=700, wdth=100):
    f = ImageFont.truetype(os.path.join(FONTS, name), size, layout_engine=ImageFont.Layout.RAQM)
    axes = [a["name"] if isinstance(a["name"], str) else a["name"].decode() for a in f.get_variation_axes()]
    vals = []
    for a in axes:
        vals.append(wght if a.lower().startswith("weight") else wdth)
    f.set_variation_by_axes(vals)
    return f


def trimmed_label(name):
    im = Image.open(os.path.join(ART, "labels", name + ".png")).convert("RGB")
    return im.crop((BLEED_PX, BLEED_PX, im.width - BLEED_PX, im.height - BLEED_PX))


def new_chip(im, english, hindi, fill):
    """Replaces the scent chip on a 1302 px wide floor label."""
    a = np.asarray(im).astype(int)
    h, w = a.shape[:2]
    y0, y1 = 1147, 1221                      # the chip's rows on the kit label
    x0 = 113
    d = ImageDraw.Draw(im)
    d.rectangle([x0 - 6, y0 - 6, int(w * 0.80), y1 + 6], fill=LABEL_BLUE)
    lat = font("AnekLatin-VF.ttf", 49)
    dev = font("AnekDevanagari-VF.ttf", 49)
    base = y0 + 54
    tx = x0 + 83
    left = english + " \u00b7 "
    wl = d.textlength(left, font=lat)
    wd = d.textlength(hindi, font=dev)
    x1 = int(tx + wl + wd + 38)
    r = (y1 - y0) // 2
    d.rounded_rectangle([x0, y0, x1, y1], radius=r, fill=fill)
    d.ellipse([x0 + 36, y0 + r - 14, x0 + 64, y0 + r + 14], fill=MAROON)
    d.text((tx, base), left, font=lat, fill=MAROON, anchor="ls")
    d.text((tx + wl, base), hindi, font=dev, fill=MAROON, anchor="ls")
    return im


def paint_can(liquid):
    a = np.empty((CAN_H, CAN_W, 3), np.uint8)
    a[:] = BODY
    a[FILL_Y:] = liquid
    # the surface of the liquid reads a little darker where it meets the wall
    a[FILL_Y:FILL_Y + 4] = tuple(int(c * 0.93) for c in liquid)
    x0, y0, x1, y1 = CAP_BOX
    a[y0:y1, x0:x1] = CAP
    for rx in RIBS_X:
        a[RIB_Y[0]:RIB_Y[1], rx:rx + RIB_W] = CAP_RIB
    return a


def paint_spray():
    a = np.empty((SPRAY_H, SPRAY_W, 3), np.uint8)
    a[:] = SPRAY_EMPTY
    a[NECK_Y:COLLAR_Y] = TRIGGER
    a[COLLAR_Y:BOTTLE_Y] = COLLAR
    a[SPRAY_FILL_Y:] = SPRAY_LIQUID
    a[SPRAY_FILL_Y:SPRAY_FILL_Y + 4] = tuple(int(c * 0.93) for c in SPRAY_LIQUID)
    return a


def save(cid, back, lab, box, front_size, back_size):
    front = Image.fromarray(back.copy())
    x0, y0, x1, y1 = box
    front.paste(lab.resize((x1 - x0, y1 - y0), Image.LANCZOS), (x0, y0))
    front.resize(front_size, Image.LANCZOS).save(
        os.path.join(OUT, cid + "-f.webp"), "WEBP", quality=92, method=6)
    Image.fromarray(back).resize(back_size, Image.LANCZOS).save(
        os.path.join(OUT, cid + "-b.webp"), "WEBP", quality=88, method=6)
    print(cid, os.path.getsize(os.path.join(OUT, cid + "-f.webp")),
          os.path.getsize(os.path.join(OUT, cid + "-b.webp")))


def main():
    os.makedirs(OUT, exist_ok=True)
    for cid, liquid, lab, chip in CANS:
        im = trimmed_label(lab)
        if chip:
            im = new_chip(im, *chip)
        save(cid, paint_can(liquid), im, CAN_LABEL, (1024, 1024), (512, 512))
    save("glass-spray", paint_spray(), trimmed_label("500ml-Glass-front"),
         SPRAY_LABEL, (512, 1024), (256, 512))


if __name__ == "__main__":
    main()
