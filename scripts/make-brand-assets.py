#!/usr/bin/env python3
"""Render the app icon, Android adaptive icon layers and splash from the Opinion Threads mark:
a flat chat frame cut by a diagonal slash, with a tail at its bottom-left.
Usage: python3 scripts/make-brand-assets.py   (needs Pillow). Keep the geometry in sync with
apps/mobile/assets/brand/logo.svg and apps/mobile/src/components/logo.tsx."""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

OUT = Path(__file__).resolve().parent.parent / "apps/mobile/assets/images"
BG, LIME = (11, 12, 16, 255), (209, 254, 23)
N, S = 1024, 4

# Mark (1024 grid, centred): rounded frame, a diagonal slash from the bottom-left of the frame up to its
# top-right corner, and a tail hanging off the bottom-left. Holes are the two windows beside the slash.
OUTER = (215, 216, 810, 678)
OUTER_R = 72
TAIL = [(215, 678), (345, 678), (215, 808)]
HOLE_LEFT = [(288, 289), (585, 289), (413, 461), (413, 605), (288, 605)]
HOLE_RIGHT = [(737, 289), (737, 605), (421, 605)]


def mark_mask() -> Image.Image:
    big = Image.new("L", (N * S, N * S), 0)
    d = ImageDraw.Draw(big)
    k = lambda v: v * S
    d.rounded_rectangle([k(c) for c in OUTER], radius=k(OUTER_R), fill=255, corners=(True, True, True, False))
    d.polygon([(k(x), k(y)) for x, y in TAIL], fill=255)
    for hole in (HOLE_LEFT, HOLE_RIGHT):
        d.polygon([(k(x), k(y)) for x, y in hole], fill=0)
    return big.resize((N, N), Image.LANCZOS)


def render(scale: float, bg, glow: bool, colour) -> Image.Image:
    m = mark_mask()
    if scale != 1:
        m = m.resize((int(N * scale),) * 2, Image.LANCZOS)
        canvas = Image.new("L", (N, N), 0)
        canvas.paste(m, ((N - m.width) // 2, (N - m.height) // 2))
        m = canvas
    img = Image.new("RGBA", (N, N), bg)
    if glow:
        for blur, strength in ((44 * scale, 0.5), (14 * scale, 0.5)):
            g = Image.new("RGBA", (N, N), LIME + (0,))
            g.putalpha(m.filter(ImageFilter.GaussianBlur(blur)).point(lambda v, s=strength: min(255, int(v * s * 1.4))))
            img = Image.alpha_composite(img, g)
    line = Image.new("RGBA", (N, N), colour + (255,))
    line.putalpha(m)
    return Image.alpha_composite(img, line)


render(1.0, BG, False, LIME).convert("RGB").save(OUT / "icon.png")
render(1.05, (0, 0, 0, 0), False, LIME).save(OUT / "android-icon-foreground.png")
render(1.05, (0, 0, 0, 0), False, (255, 255, 255)).save(OUT / "android-icon-monochrome.png")
Image.new("RGB", (N, N), BG[:3]).save(OUT / "android-icon-background.png")
render(1.0, (0, 0, 0, 0), False, LIME).save(OUT / "splash-icon.png")
print("wrote", sorted(p.name for p in OUT.iterdir()))
