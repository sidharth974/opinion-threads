#!/usr/bin/env python3
"""Render the app icon, Android adaptive icon layers and splash from the Opinion Threads mark.
Usage: python3 scripts/make-brand-assets.py   (needs Pillow). Keep numbers in sync with
apps/mobile/assets/brand/logo.svg and src/components/logo.tsx."""
from PIL import Image, ImageDraw, ImageFilter
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "apps/mobile/assets/images"
BG, LIME = (11, 12, 16, 255), (209, 254, 23, 255)
S = 4  # supersampling
N = 1024


def mark_mask(scale: float) -> Image.Image:
    """Greyscale mask (L) of the bubble silhouette, centred on a 1024 canvas, with the fork cut out."""
    size = N * S
    solid = Image.new("L", (size, size), 0)
    d = ImageDraw.Draw(solid)
    k = lambda v: v * S
    # Square bottom-left corner + a tail that starts on the left edge: one continuous silhouette, no notch.
    d.rounded_rectangle([k(180), k(200), k(844), k(700)], radius=k(140), fill=255, corners=(True, True, True, False))
    d.polygon([(k(180), k(560)), (k(180), k(700)), (k(200), k(830)), (k(430), k(700))], fill=255)
    cut = Image.new("L", (size, size), 0)
    c = ImageDraw.Draw(cut)
    w = k(58)
    def line(p, q):
        c.line([(k(p[0]), k(p[1])), (k(q[0]), k(q[1]))], fill=255, width=w)
        for x, y in (p, q):
            c.ellipse([k(x) - w // 2, k(y) - w // 2, k(x) + w // 2, k(y) + w // 2], fill=255)
    line((512, 610), (512, 500)); line((512, 500), (390, 392)); line((512, 500), (634, 392))
    for x, y in ((390, 392), (634, 392)):
        c.ellipse([k(x) - k(52), k(y) - k(52), k(x) + k(52), k(y) + k(52)], fill=255)
    return solid, cut


def compose(scale: float, bg, glow: bool, mono: bool = False) -> Image.Image:
    solid, cut = mark_mask(scale)
    if scale != 1:
        # scale about the optical centre of the mark (512, 513)
        def sc(m):
            m = m.resize((int(N * S * scale),) * 2, Image.LANCZOS)
            canvas = Image.new("L", (N * S, N * S), 0)
            o = (N * S - m.width) // 2
            canvas.paste(m, (o, o))
            return canvas
        solid, cut = sc(solid), sc(cut)
    solid = solid.resize((N, N), Image.LANCZOS)
    cut = cut.resize((N, N), Image.LANCZOS)
    img = Image.new("RGBA", (N, N), bg)
    if glow:
        g = Image.new("RGBA", (N, N), LIME[:3] + (0,))
        g.putalpha(solid.filter(ImageFilter.GaussianBlur(38 * scale)).point(lambda v: int(v * 0.38)))
        img = Image.alpha_composite(img, g)
    body = Image.new("RGBA", (N, N), (255, 255, 255, 255) if mono else LIME)
    alpha = Image.eval(solid, lambda v: v)
    # carve the fork out of the bubble (dark on icon, transparent for the monochrome layer)
    a = Image.composite(Image.new("L", (N, N), 0), alpha, cut) if (mono or bg[3] == 0) else alpha
    body.putalpha(a)
    img = Image.alpha_composite(img, body)
    if bg[3] == 0:
        # transparent layers: punch the fork through the glow too, so the backdrop shows through cleanly
        r, g_, b, al = img.split()
        al = Image.composite(Image.new("L", (N, N), 0), al, cut)
        img = Image.merge("RGBA", (r, g_, b, al))
    if not mono and bg[3] != 0:
        fork = Image.new("RGBA", (N, N), BG)
        fork.putalpha(cut)
        img = Image.alpha_composite(img, fork)
    return img


compose(0.86, BG, glow=True).convert("RGB").save(OUT / "icon.png")
compose(0.80, (0, 0, 0, 0), glow=True).save(OUT / "android-icon-foreground.png")
compose(0.80, (0, 0, 0, 0), glow=False, mono=True).save(OUT / "android-icon-monochrome.png")
Image.new("RGB", (N, N), BG[:3]).save(OUT / "android-icon-background.png")
compose(1.0, (0, 0, 0, 0), glow=True).save(OUT / "splash-icon.png")
print("wrote", sorted(p.name for p in OUT.iterdir()))
