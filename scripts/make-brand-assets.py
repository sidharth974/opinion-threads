#!/usr/bin/env python3
"""Render the app icon, Android adaptive icon layers and splash from the Opinion Threads mark:
a lime circle with two dark chat bubbles (Lucide "messages-square", stroke 2), the icon box being 50% of the
circle's diameter. Same geometry as apps/mobile/src/components/logo.tsx and apps/mobile/assets/brand/logo.svg.
Usage: python3 scripts/make-brand-assets.py   (needs Pillow and svgpathtools)."""
from pathlib import Path

from PIL import Image, ImageDraw
from svgpathtools import parse_path

OUT = Path(__file__).resolve().parent.parent / "apps/mobile/assets/images"
LIME, INK = (209, 254, 23), (16, 16, 16)
N, S = 1024, 4  # canvas, supersampling
PATHS = [
    "M16 10a2 2 0 0 1-2 2H6.828a2 2 0 0 0-1.414.586l-2.202 2.202A.71.71 0 0 1 2 14.286V4a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z",
    "M20 9a2 2 0 0 1 2 2v10.286a.71.71 0 0 1-1.212.502l-2.202-2.202A2 2 0 0 0 17.172 19H10a2 2 0 0 1-2-2v-1",
]


def strokes(box: float) -> Image.Image:
    """Mask of the two bubbles, centred, icon box `box` px wide (24 units), stroke 2 units, round caps and joins."""
    big = Image.new("L", (N * S, N * S), 0)
    d = ImageDraw.Draw(big)
    unit = box * S / 24
    ox = oy = (N * S - 24 * unit) / 2
    r = unit  # half of stroke width 2
    for dpath in PATHS:
        path = parse_path(dpath)
        steps = max(400, int(path.length() * unit))
        for i in range(steps + 1):
            p = path.point(i / steps)
            x, y = ox + p.real * unit, oy + p.imag * unit
            d.ellipse([x - r, y - r, x + r, y + r], fill=255)
    return big.resize((N, N), Image.LANCZOS)


def layer(mask: Image.Image, colour, bg=None, circle: float | None = None) -> Image.Image:
    img = Image.new("RGBA", (N, N), bg if bg else (0, 0, 0, 0))
    if circle:
        big = Image.new("L", (N * S, N * S), 0)
        ImageDraw.Draw(big).ellipse([(N * S - circle * S) / 2] * 2 + [(N * S + circle * S) / 2] * 2, fill=255)
        disc = Image.new("RGBA", (N, N), LIME + (255,))
        disc.putalpha(big.resize((N, N), Image.LANCZOS))
        img = Image.alpha_composite(img, disc)
    ink = Image.new("RGBA", (N, N), colour + (255,))
    ink.putalpha(mask)
    return Image.alpha_composite(img, ink)


# Store icon: lime fills the square (the system rounds it), icon box = half the canvas.
layer(strokes(N * 0.5), INK, bg=LIME + (255,)).convert("RGB").save(OUT / "icon.png")
# Android adaptive icon: 108dp canvas, ~72dp visible circle => the box is half of that circle.
small = strokes(N * (2 / 3) * 0.5)
Image.new("RGB", (N, N), LIME).save(OUT / "android-icon-background.png")
layer(small, INK).save(OUT / "android-icon-foreground.png")
layer(small, (255, 255, 255)).save(OUT / "android-icon-monochrome.png")
# Splash: the circle logo on transparent, shown over the splash background colour.
layer(strokes(N * 0.78 * 0.5), INK, circle=N * 0.78).save(OUT / "splash-icon.png")
print("wrote", sorted(p.name for p in OUT.iterdir()))
