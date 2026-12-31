"""Shop pictures from the pack renders: python3 tools/make_cards.py <folder with transparent/ and on-newsprint/>
Each pack stands on a floor in a soft tone of its liquid, on the newsprint wall, as on the home page."""
import os, sys
import numpy as np
from PIL import Image
src, out = sys.argv[1], os.path.join(os.path.dirname(__file__), '..', 'assets', 'shots')
os.makedirs(out, exist_ok=True)
PAPER = (238, 234, 224)
W, H, LINE = 900, 1080, 760          # the picture, and where the wall meets the floor
def wall(tone):
    im = Image.new('RGB', (W, H), PAPER); im.paste(tone, (0, LINE, W, H)); return im
# render, floor tone, height of the pack in the picture, its box in the render, middle of the picture
JOBS = {
    'floor-rose': ('can-5l-rose', (230, 195, 188), 760), 'floor-passionfruit': ('can-5l-passionfruit', (230, 216, 160), 760),
    'floor-white': ('can-5l-white', (220, 214, 200), 760), 'glass-spray': ('spray-500ml', (196, 217, 224), 800),
}
for name, (render, tone, tall) in JOBS.items():
    cut = Image.open(f'{src}/transparent/{render}-transparent.png').convert('RGBA')
    x0, y0, x1, y1 = cut.getchannel('A').point(lambda a: 255 * (a > 200)).getbbox()
    k = tall / (y1 - y0)
    size = (round(cut.width * k), round(cut.height * k))
    at = (round(W * .47 - (x0 + x1) / 2 * k), round(950 - y1 * k))
    page = wall(tone)
    if name == 'glass-spray':        # a clear bottle: what is behind it shows through, so multiply it over the floor
        flat = Image.open(f'{src}/on-newsprint/{render}.png').convert('RGB').resize(size, Image.LANCZOS)
        layer = Image.new('RGB', (W, H), PAPER); layer.paste(flat, at)
        a = np.asarray(layer, float) / np.array(PAPER) * np.asarray(page, float)
        page = Image.fromarray(np.clip(a, 0, 255).round().astype('uint8'))
    else:
        cut = cut.resize(size, Image.LANCZOS); page.paste(cut, at, cut)
    page.save(f'{out}/{name}.webp', quality=86, method=6)
    print(name, os.path.getsize(f'{out}/{name}.webp') // 1024, 'KB')
three = Image.open(f'{src}/transparent/cans-5l-three-transparent.png').convert('RGBA')
im = Image.new('RGB', three.size, PAPER); im.paste((220, 214, 200), (0, 800, *three.size)); im.paste(three, (0, 0), three)
im.crop((60, 160, 1960, 1130)).resize((1600, 817), Image.LANCZOS).save(f'{out}/three.webp', quality=86, method=6)
