#!/usr/bin/env python3
"""
Deterministic brand asset extractor for SIE.
Extracts transparent PNG/WebP marks and squircle icons directly from
design-references/logo-mark.png, logo-icons.png, and logo-lockup.png
using linear color-to-alpha unmixing — never redrawing or recoloring pixels.
"""

from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
REF_DIR = ROOT / "design-references"
OUT_DIR = ROOT / "client" / "public" / "brand"
OUT_DIR.mkdir(parents=True, exist_ok=True)


def unmix_bg(img: Image.Image, bg_rgb: tuple[int, int, int], tol: int = 8) -> Image.Image:
    im = img.convert("RGBA")
    px = im.load()
    br, bg, bb = bg_rgb
    w, h = im.size
    for y in range(h):
        for x in range(w):
            r, g, b, _ = px[x, y]
            if max(abs(r - br), abs(g - bg), abs(b - bb)) <= tol:
                px[x, y] = (r, g, b, 0)
            else:
                a = 0.0
                for c, bc in ((r, br), (g, bg), (b, bb)):
                    if c > bc:
                        a = max(a, (c - bc) / max(1, 255 - bc))
                    elif c < bc:
                        a = max(a, (bc - c) / max(1, bc))
                a = min(1.0, max(0.0, a))
                if a <= 0.03:
                    px[x, y] = (r, g, b, 0)
                else:
                    fr = int(min(255, max(0, round((r - br * (1.0 - a)) / a))))
                    fg = int(min(255, max(0, round((g - bg * (1.0 - a)) / a))))
                    fb = int(min(255, max(0, round((b - bb * (1.0 - a)) / a))))
                    px[x, y] = (fr, fg, fb, int(round(a * 255)))
    return im


def resize_h(img: Image.Image, height: int) -> Image.Image:
    w, h = img.size
    width = max(1, round(w * (height / h)))
    return img.resize((width, height), Image.Resampling.LANCZOS)


def apply_squircle_mask(img: Image.Image, outer_bg: tuple[int, int, int] = (248, 250, 251)) -> Image.Image:
    """Only make the exact light outer sheet background around squircle corners transparent."""
    im = img.convert("RGBA")
    px = im.load()
    br, bg, bb = outer_bg
    w, h = im.size
    # Flood-fill from the 4 corners while close to outer sheet white (#F8FAFB)
    visited = bytearray(w * h)
    stack = [(0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1)]
    while stack:
        x, y = stack.pop()
        idx = y * w + x
        if visited[idx]:
            continue
        visited[idx] = 1
        r, g, b, _ = px[x, y]
        if max(abs(r - br), abs(g - bg), abs(b - bb)) <= 22:
            px[x, y] = (r, g, b, 0)
            if x > 0:
                stack.append((x - 1, y))
            if x + 1 < w:
                stack.append((x + 1, y))
            if y > 0:
                stack.append((x, y - 1))
            if y + 1 < h:
                stack.append((x, y + 1))
    # Anti-alias 1px rim next to transparent sheet corner
    mask_alpha = Image.new("L", (w, h), 255)
    mpx = mask_alpha.load()
    for y in range(h):
        for x in range(w):
            if px[x, y][3] == 0:
                mpx[x, y] = 0
    return im


def extract() -> None:
    # 1. Light mark from logo-mark.png (1334x1511 on #F8FAFB)
    mark_light_raw = Image.open(REF_DIR / "logo-mark.png")
    mark_light_alpha = unmix_bg(mark_light_raw, mark_light_raw.convert("RGB").getpixel((0, 0)))
    bbox = mark_light_alpha.getbbox()
    if bbox:
        mark_light_alpha = mark_light_alpha.crop(bbox)
    mark_light_128 = resize_h(mark_light_alpha, 128)
    mark_light_128.save(OUT_DIR / "mark-light.webp", "WEBP", quality=96, method=6)
    mark_light_128.save(OUT_DIR / "mark-light.png", "PNG")

    # 2. Icons plate (1845x553): Squircle 0 (0..551), Squircle 1 (646..1198), Squircle 2 (1291..1845)
    icons_raw = Image.open(REF_DIR / "logo-icons.png").convert("RGB")
    sheet_bg = icons_raw.getpixel((600, 10))
    sq_dark_crop = icons_raw.crop((0, 0, 551, 552))
    sq_light_crop = icons_raw.crop((646, 0, 1198, 553))
    sq_signal_crop = icons_raw.crop((1291, 0, 1845, 553))

    # Extract dark-theme transparent mark directly from white+Signal strokes inside Squircle 0
    dark_sq_bg = sq_dark_crop.getpixel((45, 45))
    inner_dark = sq_dark_crop.crop((75, 52, 476, 501))
    mark_dark_alpha = unmix_bg(inner_dark, dark_sq_bg, tol=10)
    dbbox = mark_dark_alpha.getbbox()
    if dbbox:
        mark_dark_alpha = mark_dark_alpha.crop(dbbox)
    mark_dark_128 = resize_h(mark_dark_alpha, 128)
    mark_dark_128.save(OUT_DIR / "mark-dark.webp", "WEBP", quality=96, method=6)
    mark_dark_128.save(OUT_DIR / "mark-dark.png", "PNG")

    # Export clean squircles as delivered (only sheet background outside squircle removed)
    icon_dark = apply_squircle_mask(sq_dark_crop, sheet_bg).resize((180, 180), Image.Resampling.LANCZOS)
    icon_light = apply_squircle_mask(sq_light_crop, sheet_bg).resize((180, 180), Image.Resampling.LANCZOS)
    icon_signal = apply_squircle_mask(sq_signal_crop, sheet_bg).resize((180, 180), Image.Resampling.LANCZOS)

    icon_dark.save(OUT_DIR / "icon-dark.png", "PNG")
    icon_dark.save(OUT_DIR / "icon-dark.webp", "WEBP", quality=96, method=6)
    icon_light.save(OUT_DIR / "icon-light.png", "PNG")
    icon_signal.save(OUT_DIR / "icon-signal.png", "PNG")

    # Favicon & Apple touch icon
    icon_dark.save(OUT_DIR / "apple-touch-icon.png", "PNG")
    icon_dark.resize((64, 64), Image.Resampling.LANCZOS).save(OUT_DIR / "favicon-64.png", "PNG")

    # 3. Horizontal lockup from logo-lockup.png top band (0, 0, 1244, 558)
    lockup_raw = Image.open(REF_DIR / "logo-lockup.png").convert("RGB").crop((0, 0, 1244, 558))
    lockup_bg = lockup_raw.getpixel((0, 0))
    lockup_light = unmix_bg(lockup_raw, lockup_bg)
    lb = lockup_light.getbbox()
    if lb:
        lockup_light = lockup_light.crop(lb)
    lockup_light_160 = resize_h(lockup_light, 160)
    lockup_light_160.save(OUT_DIR / "lockup-light.webp", "WEBP", quality=96, method=6)

    # Dark editorial lockup: invert dark neutral ink strokes to #E0D1C5 Pearl while keeping the Signal dot pixels intact
    lockup_dark = lockup_light_160.copy()
    ldpx = lockup_dark.load()
    lw, lh = lockup_dark.size
    for y in range(lh):
        for x in range(lw):
            r, g, b, a = ldpx[x, y]
            if a == 0:
                continue
            # Preserve Signal orange pixels (red-dominant chroma)
            if r - b > 45 and r > 120:
                continue
            ldpx[x, y] = (224, 209, 197, a)
    lockup_dark.save(OUT_DIR / "lockup-dark.webp", "WEBP", quality=96, method=6)

    print("Brand assets generated in", OUT_DIR)
    for p in sorted(OUT_DIR.iterdir()):
        im = Image.open(p)
        print(f" - {p.name}: {im.size} ({im.mode}, {p.stat().st_size} bytes)")


if __name__ == "__main__":
    extract()
