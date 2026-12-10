#!/usr/bin/env python3
"""Render the app icon, Android adaptive icon layers and splash from the Opinion Threads mark:
a flat, hollow speech bubble with a tail leaning out from its bottom-left edge.
Usage: python3 scripts/make-brand-assets.py   (needs Pillow). Keep the geometry in sync with
apps/mobile/assets/brand/logo.svg and apps/mobile/src/components/logo.tsx."""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

OUT = Path(__file__).resolve().parent.parent / "apps/mobile/assets/images"
BG, LIME = (11, 12, 16, 255), (209, 254, 23)
N, S = 1024, 4

# Outer silhouette (bubble + tail) and the hollow inside; stroke = 56.
OUTER = (170, 204, 854, 690)
OUTER_R = 90
TAIL = [(170, 630), (112, 822), (340, 690), (170, 690)]  # leans outward to the left
INNER = (226, 260, 798, 634)
INNER_R = 44


def mark_mask() -> Image.Image:
    big = Image.new("L", (N * S, N * S), 0)
    d = ImageDraw.Draw(big)
    k = lambda v: v * S
    d.rounded_rectangle([k(c) for c in OUTER], radius=k(OUTER_R), fill=255, corners=(True, True, True, False))
    d.polygon([(k(x), k(y)) for x, y in TAIL], fill=255)
    d.rounded_rectangle([k(c) for c in INNER], radius=k(INNER_R), fill=0)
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


render(0.84, BG, False, LIME).convert("RGB").save(OUT / "icon.png")
render(0.78, (0, 0, 0, 0), False, LIME).save(OUT / "android-icon-foreground.png")
render(0.78, (0, 0, 0, 0), False, (255, 255, 255)).save(OUT / "android-icon-monochrome.png")
Image.new("RGB", (N, N), BG[:3]).save(OUT / "android-icon-background.png")
render(1.0, (0, 0, 0, 0), False, LIME).save(OUT / "splash-icon.png")
print("wrote", sorted(p.name for p in OUT.iterdir()))
