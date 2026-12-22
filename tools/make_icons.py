"""Draws the app icon in every size the web app and phones ask for. Needs Pillow.

    python -I tools/make_icons.py

The shape is the same as web/public/icons/icon.svg: a play sign with a cut through it.
"""
from pathlib import Path
from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parent.parent / "web/public/icons"
S = 2048

def draw(size, round_corners, scale):
    im = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    if round_corners: d.rounded_rectangle((0, 0, S - 1, S - 1), radius=int(S * 116 / 512), fill="#17191d")
    else: d.rectangle((0, 0, S, S), fill="#17191d")
    p = lambda x, y: ((x - 256) * scale * S / 512 + S / 2, (y - 256) * scale * S / 512 + S / 2)
    d.polygon([p(172, 136), p(172, 376), p(262, 323), p(262, 189)], fill="#ff6a4d")
    d.polygon([p(286, 203), p(286, 309), p(376, 256)], fill="#f4f5f7")
    return im.resize((size, size), Image.LANCZOS)

OUT.mkdir(parents=True, exist_ok=True)
for size in (32, 192, 512): draw(size, True, 1).save(OUT / f"icon-{size}.png", optimize=True)
for size in (192, 512): draw(size, False, 0.86).convert("RGB").save(OUT / f"maskable-{size}.png", optimize=True)
draw(180, False, 0.95).convert("RGB").save(OUT / "apple-180.png", optimize=True)
