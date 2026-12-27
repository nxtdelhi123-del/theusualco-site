#!/usr/bin/env python3
"""Turns the PNG stills in art/shots/ into the WebP files the pages use."""
import os

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "..", "art", "shots")
OUT = os.path.join(HERE, "..", "assets", "shots")
SIZES = {"hero": (1050, 1350), "card": (700, 900)}

os.makedirs(OUT, exist_ok=True)
for name in sorted(os.listdir(SRC)):
    if not name.endswith(".png"):
        continue
    size = SIZES[name.split("-")[0]]
    im = Image.open(os.path.join(SRC, name)).convert("RGBA").resize(size, Image.LANCZOS)
    out = os.path.join(OUT, name[:-4] + ".webp")
    im.save(out, "WEBP", quality=88, method=6, alpha_quality=92)
    print(name[:-4], os.path.getsize(out))
