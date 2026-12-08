"""Draws the Family Game Night app icon, Top Shelf images and the two home
screen tiles (Singo Night, Jeopardy, Family Feud, Spy Night, Pie Chase, Guys vs Gals).

`python3 Tools/make_app_art.py <Assets.xcassets> spynight [menu.webp]` draws only the Spy Night tile (and the website's menu picture);
`... piechase [menu.webp]` the same for Pie Chase, `... guysvsgals [menu.webp]` for Guys vs Gals and `... connectfour [menu.webp]` for Connect Four `... reversi [menu.webp]` for Reversi `... battleship [menu.webp]` for Battleship `... guesswho [menu.webp]` for Guess Who, `... clue [menu.webp]` for Clue `... lastcard [menu.webp]` for Last Card and `... cardgolf [menu.webp]` for Card Golf, `... overunder [menu.webp]` for Over Under and `... nobrainer [menu.webp]` for No-Brainer.

Usage: python3 Tools/make_app_art.py FamilyGameNight/Assets.xcassets

Needs Pillow and the Bebas Neue font (BEBAS below). Reuses the drawing helpers in make_icon.py (the Singo Night art).
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from PIL import Image, ImageDraw, ImageFilter, ImageFont  # noqa: E402

import make_icon as mi  # noqa: E402

GOLD = (250, 204, 21)


def gradient(w, h, top, bottom, glows):
    """Opaque diagonal gradient with soft coloured glows. glows: (fx, fy, fr, rgba)."""
    small = Image.new("RGB", (64, 64))
    px = small.load()
    for y in range(64):
        for x in range(64):
            t = min(1, max(0, (y / 63) * 0.7 + (x / 63) * 0.3))
            px[x, y] = mi.lerp(top, bottom, t)
    img = small.resize((w, h), Image.BILINEAR).convert("RGBA")
    glow = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(glow)
    for fx, fy, fr, color in glows:
        r, cx, cy = fr * h, fx * w, fy * h
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=color)
    glow = glow.filter(ImageFilter.GaussianBlur(radius=h * 0.18))
    return Image.alpha_composite(img, glow).convert("RGB")


def shadowed_text(layer, xy, text, font, fill, h, anchor="mm", blur=0.03, offset=0.025):
    shadow = Image.new("RGBA", layer.size, (0, 0, 0, 0))
    ImageDraw.Draw(shadow).text((xy[0], xy[1] + h * offset), text, font=font, fill=(0, 0, 0, 160), anchor=anchor)
    layer.alpha_composite(shadow.filter(ImageFilter.GaussianBlur(radius=h * blur)))
    ImageDraw.Draw(layer).text(xy, text, font=font, fill=fill, anchor=anchor)


def spaced_text(layer, cx, y, text, font, fill, spacing):
    d = ImageDraw.Draw(layer)
    widths = [d.textlength(ch, font=font) for ch in text]
    x = cx - (sum(widths) + spacing * (len(text) - 1)) / 2
    for ch, cw in zip(text, widths):
        d.text((x, y), ch, font=font, fill=fill, anchor="lm")
        x += cw + spacing


def board_tile(layer, cx, cy, tw, th, angle, label, h):
    """A blue game-board square with a gold label, tilted by angle degrees."""
    pad = int(h * 0.1)
    tile = Image.new("RGBA", (int(tw) + 2 * pad, int(th) + 2 * pad), (0, 0, 0, 0))
    td = ImageDraw.Draw(tile)
    box = [pad, pad, pad + tw, pad + th]
    td.rounded_rectangle(box, radius=th * 0.12, fill=(25, 52, 160, 255), outline=(120, 160, 255, 255), width=max(2, int(th * 0.03)))
    font = ImageFont.truetype(mi.TITLE_FONT, int(th * 0.62))
    td.text((pad + tw / 2, pad + th / 2), label, font=font, fill=GOLD + (255,), anchor="mm")
    tile = tile.rotate(angle, resample=Image.BICUBIC, expand=True)
    shadow = Image.new("RGBA", tile.size, (0, 0, 0, 0))
    shadow.paste((0, 0, 0, 120), mask=tile.split()[3])
    shadow = shadow.filter(ImageFilter.GaussianBlur(radius=th * 0.08))
    x, y = int(cx - tile.width / 2), int(cy - tile.height / 2)
    layer.alpha_composite(shadow, (x, y + int(th * 0.06)))
    layer.alpha_composite(tile, (x, y))


# ---------- Shared drawing helpers ----------

BEBAS = "/usr/share/fonts/opentype/bebas-neue/BebasNeue-Bold.otf"   # tall condensed capitals (apt: fonts-bebas-neue)


def vgrad(w, h, top, bottom):
    """A top-to-bottom gradient."""
    img = Image.new("RGB", (w, h))
    d = ImageDraw.Draw(img)
    for y in range(h):
        d.line([(0, y), (w, y)], fill=mi.lerp(top, bottom, y / max(1, h - 1)))
    return img.convert("RGBA")


def radial(w, h, cx, cy, radius, color, strength):
    """A soft round glow centred at (cx, cy), as a transparent layer."""
    layer = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    d.ellipse([cx - radius, cy - radius, cx + radius, cy + radius], fill=color + (int(255 * strength),))
    return layer.filter(ImageFilter.GaussianBlur(radius=radius * 0.45))


def gradient_text(layer, xy, text, font, top, bottom, anchor="mm", stroke=0, stroke_fill=(0, 0, 0, 255),
                  shadow=0.0, glow=None, spacing=0):
    """Letters filled with a vertical gradient, with an optional outline, a drop shadow and a glow."""
    w, h = layer.size
    if spacing:
        # Letter-spaced text: draw each letter, centred as a group.
        d0 = ImageDraw.Draw(layer)
        widths = [d0.textlength(ch, font=font) for ch in text]
        total = sum(widths) + spacing * (len(text) - 1)
        x = xy[0] - total / 2
        for ch, cw in zip(text, widths):
            gradient_text(layer, (x, xy[1]), ch, font, top, bottom, anchor="lm", stroke=stroke, stroke_fill=stroke_fill, shadow=shadow, glow=glow)
            x += cw + spacing
        return
    mask = Image.new("L", (w, h), 0)
    ImageDraw.Draw(mask).text(xy, text, font=font, fill=255, anchor=anchor)
    box = mask.getbbox()
    if not box:
        return
    x0, y0, x1, y1 = box
    outline = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    ImageDraw.Draw(outline).text(xy, text, font=font, fill=stroke_fill, anchor=anchor, stroke_width=stroke)
    if glow:
        halo = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        halo.paste(Image.new("RGBA", (w, h), glow), (0, 0), outline.split()[3])
        layer.alpha_composite(halo.filter(ImageFilter.GaussianBlur(radius=max(4, font.size * 0.06))))
    if shadow:
        sh = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        sh.paste(Image.new("RGBA", (w, h), (0, 0, 0, 170)), (0, int(font.size * shadow)), outline.split()[3])
        layer.alpha_composite(sh.filter(ImageFilter.GaussianBlur(radius=max(2, font.size * 0.03))))
    if stroke:
        layer.alpha_composite(outline)
    fill = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    fd = ImageDraw.Draw(fill)
    for y in range(y0, y1 + 1):
        fd.line([(x0, y), (x1, y)], fill=mi.lerp(top, bottom, (y - y0) / max(1, y1 - y0)) + (255,))
    layer.paste(fill, (0, 0), mask)


def marquee(layer, y, count, h, margin=0.04):
    """A row of glowing warm light bulbs, like the edge of a game-show stage."""
    w = layer.size[0]
    r = h * 0.014
    glow = Image.new("RGBA", layer.size, (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    xs = [w * margin + (w * (1 - 2 * margin)) * i / (count - 1) for i in range(count)]
    for x in xs:
        gd.ellipse([x - r * 2.6, y - r * 2.6, x + r * 2.6, y + r * 2.6], fill=(255, 190, 60, 120))
    layer.alpha_composite(glow.filter(ImageFilter.GaussianBlur(radius=r * 2.2)))
    d = ImageDraw.Draw(layer)
    for x in xs:
        d.ellipse([x - r, y - r, x + r, y + r], fill=(255, 236, 160, 255))
        d.ellipse([x - r * 0.45, y - r * 0.55, x + r * 0.25, y + r * 0.15], fill=(255, 255, 240, 255))


def confetti(layer, seed, count, avoid=None):
    """Small paper confetti, placed from a fixed seed so every render matches."""
    import random
    rng = random.Random(seed)
    w, h = layer.size
    colors = [(249, 115, 22), (234, 179, 8), (59, 130, 246), (217, 70, 239), (20, 184, 166), (255, 201, 60), (244, 63, 94)]
    for _ in range(count):
        x, y = rng.random() * w, rng.random() * h
        if avoid and avoid[0] < x / w < avoid[1] and avoid[2] < y / h < avoid[3]:
            continue
        size = h * rng.uniform(0.014, 0.026)
        piece = Image.new("RGBA", (int(size * 3), int(size * 3)), (0, 0, 0, 0))
        pd = ImageDraw.Draw(piece)
        col = rng.choice(colors) + (235,)
        if rng.random() < 0.25:
            pd.ellipse([size, size, size * 2, size * 2], fill=col)
        else:
            pd.rounded_rectangle([size * 0.8, size * 0.5, size * 2.2, size * 2.5], radius=size * 0.2, fill=col)
        piece = piece.rotate(rng.uniform(0, 360), resample=Image.BICUBIC, expand=True)
        layer.alpha_composite(piece, (int(x - piece.width / 2), int(y - piece.height / 2)))


def beams(w, h, cx, cy, count=14, spread=70):
    """Soft spotlight beams fanning down from a point above the picture."""
    import math
    layer = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    reach = h * 1.6
    for i in range(count):
        a = math.radians(90 - spread / 2 + spread * i / (count - 1))
        half = math.radians(2.2)
        pts = [(cx, cy), (cx + reach * math.cos(a - half), cy + reach * math.sin(a - half)),
               (cx + reach * math.cos(a + half), cy + reach * math.sin(a + half))]
        d.polygon(pts, fill=(255, 235, 190, 26))
    return layer.filter(ImageFilter.GaussianBlur(radius=h * 0.012))


# ---------- Family Game Night icon and Top Shelf ----------

def fgn_back(w, h):
    img = vgrad(w, h, (20, 14, 70), (88, 36, 150))
    img.alpha_composite(radial(w, h, w * 0.5, h * 0.35, h * 0.75, (255, 160, 80), 0.28))
    img.alpha_composite(radial(w, h, w * 0.1, h * 1.0, h * 0.7, (59, 130, 246), 0.35))
    img.alpha_composite(radial(w, h, w * 0.95, h * 0.95, h * 0.6, (236, 72, 153), 0.30))
    img.alpha_composite(beams(w, h, w * 0.5, -h * 0.25))
    vignette = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    ImageDraw.Draw(vignette).rectangle([0, 0, w, h], outline=(10, 6, 40, 150), width=int(h * 0.05))
    img.alpha_composite(vignette.filter(ImageFilter.GaussianBlur(radius=h * 0.06)))
    return img.convert("RGB")


def fgn_middle(w, h, wide=False):
    layer = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    marquee(layer, h * 0.075, 17 if wide else 13, h)
    marquee(layer, h * 0.925, 17 if wide else 13, h)
    if wide:
        confetti(layer, 7, 46, avoid=(0.2, 0.8, 0.22, 0.82))
        mi.draw_ball(layer, 0.11 * w, 0.40 * h, 0.17 * h, mi.BALL_COLORS[0], "♪")
        mi.draw_ball(layer, 0.89 * w, 0.62 * h, 0.15 * h, mi.BALL_COLORS[2], "♫")
        board_tile(layer, 0.88 * w, 0.26 * h, 0.12 * w, 0.2 * h, 8, "$", h)
        board_tile(layer, 0.12 * w, 0.78 * h, 0.1 * w, 0.17 * h, -9, "$", h)
    else:
        confetti(layer, 11, 30, avoid=(0.24, 0.76, 0.18, 0.82))
        mi.draw_ball(layer, 0.13 * w, 0.40 * h, 0.15 * h, mi.BALL_COLORS[0], "♪")
        mi.draw_ball(layer, 0.87 * w, 0.62 * h, 0.13 * h, mi.BALL_COLORS[2], "♫")
        board_tile(layer, 0.86 * w, 0.27 * h, 0.17 * w, 0.2 * h, 8, "$", h)
        board_tile(layer, 0.14 * w, 0.78 * h, 0.15 * w, 0.18 * h, -9, "$", h)
    return layer


def fgn_front(w, h, big=0.30, small=0.075):
    layer = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    cx = w / 2
    small_font = ImageFont.truetype(mi.SUB_FONT, int(small * h))
    big_font = ImageFont.truetype(BEBAS, int(big * h))
    gradient_text(layer, (cx, h * 0.225), "FAMILY", small_font, (255, 255, 255), (214, 206, 255),
                  shadow=0.08, spacing=small * h * 0.55)
    # GAME in white-lavender, NIGHT in gold: two lines, tightly stacked, with an outline for depth.
    gradient_text(layer, (cx, h * 0.46), "GAME", big_font, (255, 255, 255), (206, 198, 255), stroke=int(h * 0.012),
                  stroke_fill=(38, 16, 96, 255), shadow=0.05, glow=(255, 255, 255, 70))
    gradient_text(layer, (cx, h * 0.72), "NIGHT", big_font, (255, 236, 130), (255, 160, 24), stroke=int(h * 0.012),
                  stroke_fill=(104, 44, 4, 255), shadow=0.05, glow=(255, 190, 60, 120))
    return layer


def fgn_flat(w, h, wide=False):
    img = fgn_back(w, h).convert("RGBA")
    img.alpha_composite(fgn_middle(w, h, wide))
    img.alpha_composite(fgn_front(w, h, 0.34 if wide else 0.30, 0.085 if wide else 0.075))
    return img.convert("RGB")


# ---------- Home screen tiles ----------

def singo_tile(w, h):
    """Song bingo: a bingo card with S-I-N-G-O across the top, big title, glowing bingo balls."""
    img = vgrad(w, h, (122, 34, 176), (38, 18, 112))
    img.alpha_composite(radial(w, h, w * 0.2, h * 0.15, h * 0.8, (255, 90, 170), 0.34))
    img.alpha_composite(radial(w, h, w * 0.9, h * 0.95, h * 0.8, (70, 130, 255), 0.36))

    # The card: a header row of coloured S-I-N-G-O tiles, then rows of notes, with a gold star in the middle.
    card = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    cd = ImageDraw.Draw(card)
    cols, rows = 5, 6
    gap = h * 0.016
    mx, my = w * 0.07, h * 0.05
    cw = (w - 2 * mx - gap * (cols - 1)) / cols
    ch = (h - 2 * my - gap * (rows - 1)) / rows
    cd.rounded_rectangle([mx - gap, my - gap, w - mx + gap, h - my + gap], radius=h * 0.03, fill=(18, 6, 56, 235))
    letter_font = ImageFont.truetype(BEBAS, int(ch * 0.78))
    note_font = ImageFont.truetype(mi.NOTE_FONT, int(ch * 0.5))
    for r in range(rows):
        for c in range(cols):
            x, y = mx + c * (cw + gap), my + r * (ch + gap)
            box = [x, y, x + cw, y + ch]
            if r == 0:
                col = mi.BALL_COLORS[c % len(mi.BALL_COLORS)]
                cd.rounded_rectangle(box, radius=h * 0.016, fill=col + (255,))
                cd.text((x + cw / 2, y + ch / 2 + h * 0.004), "SINGO"[c], font=letter_font, fill=(255, 255, 255, 255), anchor="mm")
            elif (r, c) == (3, 2):
                cd.rounded_rectangle(box, radius=h * 0.016, fill=(255, 196, 40, 70))
                cd.text((x + cw / 2, y + ch / 2), "★", font=note_font, fill=(255, 210, 70, 255), anchor="mm")
            else:
                cd.rounded_rectangle(box, radius=h * 0.016, fill=(255, 255, 255, 30))
                cd.text((x + cw / 2, y + ch / 2), "♪♫"[(r + c) % 2], font=note_font, fill=(255, 255, 255, 105), anchor="mm")
    img.alpha_composite(card)

    # Darken the middle so the title reads.
    shade = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    ImageDraw.Draw(shade).rounded_rectangle([-w * 0.02, h * 0.31, w * 1.02, h * 0.77], radius=h * 0.12, fill=(20, 6, 70, 232))
    img.alpha_composite(shade.filter(ImageFilter.GaussianBlur(radius=h * 0.05)))

    # Bingo balls tumbling in from the corners.
    balls = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    # Kept to the bottom corners so the S-I-N-G-O header stays clear.
    mi.draw_ball(balls, 0.075 * w, 0.855 * h, 0.14 * h, mi.BALL_COLORS[0], "♪")
    mi.draw_ball(balls, 0.925 * w, 0.865 * h, 0.14 * h, mi.BALL_COLORS[1], "♫")
    mi.draw_ball(balls, 0.215 * w, 0.915 * h, 0.075 * h, mi.BALL_COLORS[3], "♫")
    mi.draw_ball(balls, 0.80 * w, 0.93 * h, 0.07 * h, mi.BALL_COLORS[2], "♪")
    img.alpha_composite(balls)

    front = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    title_font = ImageFont.truetype(BEBAS, int(h * 0.36))
    gradient_text(front, (w / 2, h * 0.505), "SINGO NIGHT", title_font, (255, 255, 255), (214, 196, 255),
                  stroke=int(h * 0.011), stroke_fill=(52, 14, 110, 255), shadow=0.035, glow=(255, 150, 220, 150))
    tag_font = ImageFont.truetype(mi.SUB_FONT, int(h * 0.058))
    gradient_text(front, (w / 2, h * 0.685), "NAME THAT SONG", tag_font, (255, 224, 110), (255, 178, 40),
                  shadow=0.06, spacing=h * 0.03)
    img.alpha_composite(front)
    return img.convert("RGB")


def jeopardy_tile(w, h):
    """The classic quiz-show board: vivid blue, gold dollar amounts, big silver-white title."""
    img = vgrad(w, h, (34, 62, 236), (8, 18, 140))
    img.alpha_composite(radial(w, h, w * 0.5, h * 0.2, h * 0.85, (120, 170, 255), 0.32))

    # The board: a grid of blue tiles with dark gaps, each with a gold dollar value.
    grid = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    gd = ImageDraw.Draw(grid)
    cols, rows = 6, 5
    gap = h * 0.014
    mx, my = w * 0.03, h * 0.05
    cw = (w - 2 * mx - gap * (cols - 1)) / cols
    ch = (h - 2 * my - gap * (rows - 1)) / rows
    gd.rectangle([mx - gap, my - gap, w - mx + gap, h - my + gap], fill=(2, 4, 40, 255))
    value_font = ImageFont.truetype(BEBAS, int(ch * 0.62))
    for r in range(rows):
        for c in range(cols):
            x, y = mx + c * (cw + gap), my + r * (ch + gap)
            tile = vgrad(int(cw), int(ch), (30, 56, 226), (12, 28, 170))
            grid.paste(tile, (int(x), int(y)))
            gd.line([(x, y + 1), (x + cw, y + 1)], fill=(110, 140, 255, 150), width=max(1, int(h * 0.004)))
            label = f"${(r + 1) * 200}"
            sx, sy = x + cw / 2, y + ch / 2
            gd.text((sx + h * 0.006, sy + h * 0.008), label, font=value_font, fill=(0, 0, 20, 200), anchor="mm")
            gd.text((sx, sy), label, font=value_font, fill=(255, 205, 64, 255), anchor="mm")
    img.alpha_composite(grid)

    # Darken the middle so the title reads, then draw it.
    shade = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    ImageDraw.Draw(shade).rounded_rectangle([-w * 0.02, h * 0.25, w * 1.02, h * 0.81], radius=h * 0.12, fill=(2, 6, 72, 238))
    img.alpha_composite(shade.filter(ImageFilter.GaussianBlur(radius=h * 0.05)))

    front = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    title_font = ImageFont.truetype(BEBAS, int(h * 0.40))
    gradient_text(front, (w / 2, h * 0.47), "JEOPARDY!", title_font, (255, 255, 255), (178, 190, 228),
                  stroke=int(h * 0.011), stroke_fill=(6, 12, 110, 255), shadow=0.035, glow=(130, 170, 255, 150))
    tag_font = ImageFont.truetype(mi.SUB_FONT, int(h * 0.062))
    gradient_text(front, (w / 2, h * 0.705), "FAMILY EDITION", tag_font, (255, 224, 110), (255, 178, 40),
                  shadow=0.06, spacing=h * 0.034)
    img.alpha_composite(front)
    return img.convert("RGB")


def feud_tile(w, h):
    """A game-show stage: deep blue with spotlight beams, a frame of light bulbs, a big gold FEUD and a red banner."""
    img = vgrad(w, h, (24, 52, 206), (6, 12, 86))
    img.alpha_composite(radial(w, h, w * 0.5, h * 0.42, h * 0.8, (120, 170, 255), 0.30))

    # Spotlight beams fanning out from the top middle.
    beams = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    bd = ImageDraw.Draw(beams)
    import math
    for k in range(-5, 6):
        a0, a1 = math.radians(90 + k * 15 - 3.2), math.radians(90 + k * 15 + 3.2)
        r = w * 1.4
        bd.polygon([(w / 2, -h * 0.1), (w / 2 + r * math.cos(a0), -h * 0.1 + r * math.sin(a0)), (w / 2 + r * math.cos(a1), -h * 0.1 + r * math.sin(a1))], fill=(255, 255, 255, 22))
    img.alpha_composite(beams.filter(ImageFilter.GaussianBlur(radius=h * 0.012)))

    # The frame of bulbs: gold rail, then bulbs all the way round.
    frame = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    fd = ImageDraw.Draw(frame)
    m = h * 0.055
    fd.rounded_rectangle([m, m, w - m, h - m], radius=h * 0.05, outline=(255, 205, 70, 255), width=max(3, int(h * 0.012)))
    img.alpha_composite(frame)
    r = h * 0.017
    bulbs = []
    nx, ny = 22, 12
    for i in range(nx):
        x = m + (w - 2 * m) * i / (nx - 1)
        bulbs += [(x, m), (x, h - m)]
    for j in range(1, ny - 1):
        y = m + (h - 2 * m) * j / (ny - 1)
        bulbs += [(m, y), (w - m, y)]
    glow = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    for x, y in bulbs:
        gd.ellipse([x - r * 2.4, y - r * 2.4, x + r * 2.4, y + r * 2.4], fill=(255, 190, 60, 110))
    img.alpha_composite(glow.filter(ImageFilter.GaussianBlur(radius=r * 2)))
    bl = ImageDraw.Draw(img)
    for x, y in bulbs:
        bl.ellipse([x - r, y - r, x + r, y + r], fill=(255, 238, 170, 255))
        bl.ellipse([x - r * 0.45, y - r * 0.55, x + r * 0.25, y + r * 0.15], fill=(255, 255, 245, 255))

    front = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    small = ImageFont.truetype(BEBAS, int(h * 0.19))
    gradient_text(front, (w / 2, h * 0.235), "FAMILY", small, (255, 255, 255), (184, 198, 240),
                  stroke=int(h * 0.008), stroke_fill=(10, 20, 120, 255), shadow=0.03, spacing=h * 0.05)
    big = ImageFont.truetype(BEBAS, int(h * 0.50))
    gradient_text(front, (w / 2, h * 0.565), "FEUD", big, (255, 241, 150), (245, 168, 20),
                  stroke=int(h * 0.016), stroke_fill=(120, 14, 22, 255), shadow=0.035, glow=(255, 190, 70, 170), spacing=h * 0.012)
    # A red banner, like a strike box turned sideways.
    banner = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    bw, bh = w * 0.50, h * 0.115
    bx0, by0 = w / 2 - bw / 2, h * 0.795
    ImageDraw.Draw(banner).rounded_rectangle([bx0, by0, bx0 + bw, by0 + bh], radius=bh * 0.32, fill=(214, 36, 46, 255), outline=(255, 190, 190, 255), width=max(3, int(h * 0.007)))
    sh = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    sh.paste((0, 0, 0, 150), (0, int(h * 0.012)), banner.split()[3])
    front.alpha_composite(sh.filter(ImageFilter.GaussianBlur(radius=h * 0.012)))
    front.alpha_composite(banner)
    tag = ImageFont.truetype(mi.SUB_FONT, int(h * 0.058))
    gradient_text(front, (w / 2, by0 + bh / 2), "SURVEY SAYS", tag, (255, 255, 255), (255, 225, 225), spacing=h * 0.03)
    img.alpha_composite(front)
    return img.convert("RGB")


def spy_tile(w, h):
    """Spy Night: a night-time silhouette in a fedora and dark glasses, teal on one side and red on the other (the two sides of the game)."""
    import math
    img = vgrad(w, h, (20, 28, 62), (6, 8, 22))
    img.alpha_composite(radial(w, h, w * 0.12, h * 0.55, h * 0.9, (56, 214, 196), 0.34))
    img.alpha_composite(radial(w, h, w * 0.88, h * 0.55, h * 0.9, (255, 77, 94), 0.36))

    # City skyline, far away.
    sky = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    sd = ImageDraw.Draw(sky)
    import random
    rng = random.Random(7)
    x = 0
    while x < w:
        bw = rng.uniform(0.04, 0.09) * w
        bh = rng.uniform(0.12, 0.34) * h
        sd.rectangle([x, h * 0.72 - bh, x + bw, h], fill=(10, 14, 34, 255))
        for wy in range(int(h * 0.72 - bh + h * 0.03), int(h * 0.72), int(h * 0.05)):
            for wx in range(int(x + bw * 0.15), int(x + bw * 0.85), int(w * 0.018)):
                if rng.random() < 0.22:
                    sd.rectangle([wx, wy, wx + w * 0.008, wy + h * 0.02], fill=(255, 214, 120, 150))
        x += bw + w * 0.004
    img.alpha_composite(sky)

    # A spotlight cone down onto the figure.
    cone = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    ImageDraw.Draw(cone).polygon([(w * 0.47, -h * 0.05), (w * 0.53, -h * 0.05), (w * 0.72, h * 0.8), (w * 0.28, h * 0.8)], fill=(255, 255, 255, 34))
    img.alpha_composite(cone.filter(ImageFilter.GaussianBlur(radius=h * 0.02)))

    fig = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    fd = ImageDraw.Draw(fig)
    cx = w / 2
    ink = (4, 6, 16, 255)
    # Coat and shoulders, a pale shirt collar and a tie.
    fd.polygon([(cx - w * 0.19, h * 0.74), (cx - w * 0.15, h * 0.52), (cx - w * 0.06, h * 0.45), (cx + w * 0.06, h * 0.45), (cx + w * 0.15, h * 0.52), (cx + w * 0.19, h * 0.74)], fill=ink)
    fd.polygon([(cx - w * 0.06, h * 0.45), (cx, h * 0.62), (cx + w * 0.06, h * 0.45), (cx + w * 0.025, h * 0.43), (cx - w * 0.025, h * 0.43)], fill=(226, 232, 248, 255))
    fd.polygon([(cx - w * 0.012, h * 0.5), (cx + w * 0.012, h * 0.5), (cx + w * 0.02, h * 0.68), (cx, h * 0.72), (cx - w * 0.02, h * 0.68)], fill=(214, 36, 56, 255))
    fd.polygon([(cx - w * 0.06, h * 0.45), (cx - w * 0.015, h * 0.55), (cx - w * 0.13, h * 0.6), (cx - w * 0.15, h * 0.52)], fill=ink)
    fd.polygon([(cx + w * 0.06, h * 0.45), (cx + w * 0.015, h * 0.55), (cx + w * 0.13, h * 0.6), (cx + w * 0.15, h * 0.52)], fill=ink)
    # Head: a plain dark oval, because nobody should know who this is.
    fd.ellipse([cx - w * 0.075, h * 0.2, cx + w * 0.075, h * 0.46], fill=(14, 18, 40, 255))
    # Dark glasses with a glint.
    gy = h * 0.335
    for gx in (cx - w * 0.036, cx + w * 0.036):
        fd.rounded_rectangle([gx - w * 0.03, gy - h * 0.026, gx + w * 0.03, gy + h * 0.03], radius=h * 0.014, fill=(0, 0, 0, 255), outline=(120, 140, 200, 255), width=max(2, int(h * 0.004)))
        fd.line([(gx - w * 0.02, gy - h * 0.012), (gx - w * 0.006, gy - h * 0.012)], fill=(190, 210, 255, 220), width=max(2, int(h * 0.006)))
    fd.line([(cx - w * 0.006, gy - h * 0.005), (cx + w * 0.006, gy - h * 0.005)], fill=(120, 140, 200, 255), width=max(2, int(h * 0.004)))
    # The fedora: crown, band and a wide brim tilted a little.
    fd.polygon([(cx - w * 0.07, h * 0.255), (cx - w * 0.055, h * 0.1), (cx + w * 0.055, h * 0.1), (cx + w * 0.07, h * 0.255)], fill=ink)
    fd.polygon([(cx - w * 0.069, h * 0.235), (cx + w * 0.069, h * 0.235), (cx + w * 0.07, h * 0.255), (cx - w * 0.07, h * 0.255)], fill=(214, 36, 56, 255))
    fd.ellipse([cx - w * 0.13, h * 0.235, cx + w * 0.13, h * 0.285], fill=ink)
    img.alpha_composite(fig.rotate(-3, center=(cx, h * 0.5), resample=Image.BICUBIC))

    # Question marks drifting around: who is the Spy?
    q = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    qf = ImageFont.truetype(BEBAS, int(h * 0.26))
    gradient_text(q, (w * 0.14, h * 0.3), "?", qf, (150, 255, 236), (56, 214, 196), shadow=0.02, glow=(56, 214, 196, 130))
    gradient_text(q, (w * 0.86, h * 0.27), "?", qf, (255, 170, 178), (255, 77, 94), shadow=0.02, glow=(255, 77, 94, 130))
    img.alpha_composite(q)

    front = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    shade = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    ImageDraw.Draw(shade).rounded_rectangle([-w * 0.02, h * 0.66, w * 1.02, h * 1.02], radius=h * 0.1, fill=(3, 5, 18, 225))
    img.alpha_composite(shade.filter(ImageFilter.GaussianBlur(radius=h * 0.04)))
    title_font = ImageFont.truetype(BEBAS, int(h * 0.30))
    gradient_text(front, (w / 2, h * 0.77), "SPY NIGHT", title_font, (255, 255, 255), (196, 208, 240),
                  stroke=int(h * 0.01), stroke_fill=(10, 12, 40, 255), shadow=0.03, glow=(120, 150, 255, 130), spacing=h * 0.012)
    tag_font = ImageFont.truetype(mi.SUB_FONT, int(h * 0.055))
    gradient_text(front, (w / 2, h * 0.92), "WHO CAN YOU TRUST?", tag_font, (255, 224, 110), (255, 178, 40), shadow=0.06, spacing=h * 0.03)
    img.alpha_composite(front)
    return img.convert("RGB")


PIE_COLORS = [(59, 130, 246), (236, 72, 153), (250, 204, 21), (168, 85, 247), (34, 197, 94), (249, 115, 22)]
APP_FONTS = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "FamilyGameNight", "GameNight", "Fonts")


def pie_tile(w, h):
    """Pie Chase: the wheel board seen from above, a token with four of its six wedges, and the title. Uses the app's
    own fonts (Unbounded, Outfit), so it draws anywhere."""
    import math
    img = vgrad(w, h, (22, 34, 84), (8, 11, 28))
    for (fx, fy, col, st) in ((0.2, 0.2, (59, 130, 246), 0.35), (0.85, 0.25, (236, 72, 153), 0.3), (0.75, 0.9, (249, 115, 22), 0.25), (0.15, 0.85, (34, 197, 94), 0.25)):
        img.alpha_composite(radial(w, h, w * fx, h * fy, h * 0.7, col, st))
    ss = 3   # drawn bigger, then shrunk, for smooth edges
    W, H = w * ss, h * ss
    board = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(board)
    cx, cy, R = W * 0.5, H * 0.42, H * 0.36
    d.ellipse([cx - R * 1.13, cy - R * 1.13, cx + R * 1.13, cy + R * 1.13], fill=(13, 20, 40, 255), outline=(40, 52, 96, 255), width=int(H * 0.004))
    ring = [None] * 42
    pat = [2, None, 4, 3, None, 5]
    for n in range(42):
        k, off = divmod(n, 7)
        ring[n] = ("hq", k) if off == 0 else (("again", None) if pat[off - 1] is None else ("cat", (k + pat[off - 1]) % 6))
    band = R * 0.15
    for n, (kind, c) in enumerate(ring):
        a0 = -90 + (n - 0.5) * 360 / 42 + 0.5
        a1 = -90 + (n + 0.5) * 360 / 42 - 0.5
        col = PIE_COLORS[c] + (255,) if c is not None else (27, 34, 56, 255)
        d.pieslice([cx - R - band / 2, cy - R - band / 2, cx + R + band / 2, cy + R + band / 2], a0, a1, fill=col)
    d.ellipse([cx - R + band / 2 + 6, cy - R + band / 2 + 6, cx + R - band / 2 - 6, cy + R - band / 2 - 6], fill=(18, 27, 54, 255))
    spoke = [5, 2, 4, 1, 3]
    for k in range(6):
        a = math.radians(-90 + 60 * k)
        for i in range(1, 6):
            r = R * (0.17 + i * 0.83 / 6)
            x, y = cx + math.cos(a) * r, cy + math.sin(a) * r
            s = R * 0.062
            d.rounded_rectangle([x - s, y - s, x + s, y + s], radius=s * 0.3, fill=PIE_COLORS[(k + spoke[i - 1]) % 6] + (255,))
        x, y = cx + math.cos(a) * R, cy + math.sin(a) * R
        d.ellipse([x - R * 0.12, y - R * 0.12, x + R * 0.12, y + R * 0.12], fill=PIE_COLORS[k] + (255,), outline=(255, 255, 255, 255), width=int(R * 0.022))
    hexa = [(cx + math.cos(math.radians(-60 + 60 * i)) * R * 0.17, cy + math.sin(math.radians(-60 + 60 * i)) * R * 0.17) for i in range(6)]
    d.polygon(hexa, fill=(16, 22, 38, 255), outline=(255, 255, 255, 255), width=int(R * 0.02))
    for i in range(6):
        d.pieslice([cx - R * 0.1, cy - R * 0.1, cx + R * 0.1, cy + R * 0.1], -90 + 60 * i, -30 + 60 * i, fill=PIE_COLORS[i] + (230,))
    # A big token, tilted, in front: four wedges won, two to go.
    tok = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    td = ImageDraw.Draw(tok)
    tx, ty, tr = W * 0.79, H * 0.44, H * 0.2
    td.ellipse([tx - tr * 1.1, ty - tr * 1.1 + tr * 0.12, tx + tr * 1.1, ty + tr * 1.1 + tr * 0.12], fill=(0, 0, 0, 150))
    td.ellipse([tx - tr * 1.1, ty - tr * 1.1, tx + tr * 1.1, ty + tr * 1.1], fill=(245, 247, 255, 255))
    td.ellipse([tx - tr, ty - tr, tx + tr, ty + tr], fill=(12, 16, 32, 255))
    for i in (0, 1, 2, 4):
        td.pieslice([tx - tr * 0.92, ty - tr * 0.92, tx + tr * 0.92, ty + tr * 0.92], -90 + 60 * i + 2, -30 + 60 * i - 2, fill=PIE_COLORS[i] + (255,))
    board.alpha_composite(tok.filter(ImageFilter.GaussianBlur(radius=1)))
    # A die, top left.
    dd = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ddd = ImageDraw.Draw(dd)
    dx, dy, ds = W * 0.2, H * 0.36, H * 0.12
    ddd.rounded_rectangle([dx - ds, dy - ds + ds * 0.15, dx + ds, dy + ds + ds * 0.15], radius=ds * 0.35, fill=(0, 0, 0, 140))
    ddd.rounded_rectangle([dx - ds, dy - ds, dx + ds, dy + ds], radius=ds * 0.35, fill=(255, 255, 255, 255))
    for px, py in ((-1, -1), (1, -1), (0, 0), (-1, 1), (1, 1)):
        pr = ds * 0.17
        ddd.ellipse([dx + px * ds * 0.55 - pr, dy + py * ds * 0.55 - pr, dx + px * ds * 0.55 + pr, dy + py * ds * 0.55 + pr], fill=(17, 24, 39, 255))
    board.alpha_composite(dd.rotate(14, center=(dx, dy), resample=Image.BICUBIC))
    img.alpha_composite(board.resize((w, h), Image.LANCZOS))
    shade = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    ImageDraw.Draw(shade).rounded_rectangle([-w * 0.02, h * 0.7, w * 1.02, h * 1.02], radius=h * 0.1, fill=(4, 6, 20, 225))
    img.alpha_composite(shade.filter(ImageFilter.GaussianBlur(radius=h * 0.04)))
    front = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    title_font = ImageFont.truetype(os.path.join(APP_FONTS, "Unbounded-Black.ttf"), int(h * 0.15))
    gradient_text(front, (w / 2, h * 0.8), "PIE CHASE", title_font, (255, 255, 255), (214, 222, 245),
                  stroke=int(h * 0.008), stroke_fill=(10, 12, 40, 255), shadow=0.04, glow=(140, 120, 255, 120))
    tag_font = ImageFont.truetype(os.path.join(APP_FONTS, "Outfit-ExtraBold.ttf"), int(h * 0.058))
    gradient_text(front, (w / 2, h * 0.925), "COLLECT ALL SIX WEDGES", tag_font, (255, 224, 110), (255, 178, 40), shadow=0.06, spacing=h * 0.012)
    img.alpha_composite(front)
    return img.convert("RGB")


def _cubic(p0, p1, p2, p3, n=24):
    out = []
    for i in range(n + 1):
        t = i / n
        a = (1 - t) ** 3; b = 3 * (1 - t) ** 2 * t; c = 3 * (1 - t) * t ** 2; d = t ** 3
        out.append((a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0], a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1]))
    return out


def _path(start, curves):
    """A closed shape from a start point and cubic curves [(c1, c2, end), ...] (the same paths as the web's emblems)."""
    pts = [start]
    cur = start
    for c1, c2, end in curves:
        pts += _cubic(cur, c1, c2, end)[1:]
        cur = end
    return pts


MUSTACHE = _path((0, -4), [((-5, -13), (-17, -16), (-25, -8)), ((-30, -3), (-36, 2), (-46, -3)), ((-42, 11), (-26, 15), (-13, 9)),
                           ((-7, 6), (-3, 4), (0, 3)), ((3, 4), (7, 6), (13, 9)), ((26, 15), (42, 11), (46, -3)),
                           ((36, 2), (30, -3), (25, -8)), ((17, -16), (5, -13), (0, -4))])
BOW_L = _path((-5, 0), [((-14, -17), (-40, -24), (-41, -2)), ((-42, 20), (-15, 17), (-5, 0))])
BOW_R = [(-x, y) for x, y in BOW_L]


def gvg_token(d, cx, cy, r, side, color):
    """A Guys vs Gals token: a round badge in the side's colour, white ring, and the mustache or the bow."""
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=color + (255,))
    d.ellipse([cx - r * 0.93, cy - r * 0.93, cx + r * 0.93, cy + r * 0.93], outline=(255, 255, 255, 235), width=max(2, int(r * 0.09)))
    k = r / 56 * 0.95
    dy = 6 if side == "guys" else 2
    shapes = [MUSTACHE] if side == "guys" else [BOW_L, BOW_R]
    for sh in shapes:
        d.polygon([(cx + x * k, cy + (y + dy) * k) for x, y in sh], fill=(255, 255, 255, 255))
    if side == "gals":
        d.ellipse([cx - 8 * k, cy - 7 * k, cx + 8 * k, cy + 11 * k], fill=(255, 255, 255, 255))


def gvg_tile(w, h):
    """Guys vs Gals: electric blue against hot pink, split by a lightning bolt, a token for each side, and the title."""
    blue, pink, yellow = (59, 139, 255), (255, 79, 163), (255, 225, 77)
    ss = 3
    W, H = w * ss, h * ss
    img = Image.new("RGBA", (W, H), (12, 10, 31, 255))
    d = ImageDraw.Draw(img)
    # The two halves, split on a slant.
    d.polygon([(0, 0), (W * 0.56, 0), (W * 0.44, H), (0, H)], fill=(10, 26, 80, 255))
    d.polygon([(W * 0.56, 0), (W, 0), (W, H), (W * 0.44, H)], fill=(74, 10, 52, 255))
    img.alpha_composite(radial(W, H, W * 0.18, H * 0.3, H * 0.75, blue, 0.55))
    img.alpha_composite(radial(W, H, W * 0.82, H * 0.3, H * 0.75, pink, 0.55))
    # Little stars of light.
    for i in range(70):
        x = (i * 397) % W
        y = (i * 211) % int(H * 0.7)
        rr = ss * (1 + i % 3)
        d.ellipse([x - rr, y - rr, x + rr, y + rr], fill=(255, 255, 255, 40 + (i * 13) % 60))
    # The bolt down the middle, with a glow.
    glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    bx, by, bs = W * 0.5, H * 0.36, H * 0.0062
    boltpts = [(38, 0), (4, 56), (28, 56), (20, 100), (60, 38), (34, 38)]
    pts = [(bx + (x - 32) * bs, by + (y - 50) * bs) for x, y in boltpts]
    gd.polygon(pts, fill=yellow + (255,))
    img.alpha_composite(glow.filter(ImageFilter.GaussianBlur(radius=H * 0.03)))
    d = ImageDraw.Draw(img)
    d.polygon(pts, fill=yellow + (255,), outline=(120, 70, 0, 255))
    # A token for each side.
    tok = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    td = ImageDraw.Draw(tok)
    for cx, side, col in ((W * 0.22, "guys", blue), (W * 0.78, "gals", pink)):
        r = H * 0.22
        td.ellipse([cx - r, H * 0.36 - r + r * 0.12, cx + r, H * 0.36 + r + r * 0.12], fill=(0, 0, 0, 120))
        gvg_token(td, cx, H * 0.36, r, side, col)
    img.alpha_composite(tok)
    img = img.resize((w, h), Image.LANCZOS)
    shade = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    ImageDraw.Draw(shade).rounded_rectangle([-w * 0.02, h * 0.66, w * 1.02, h * 1.02], radius=h * 0.1, fill=(6, 4, 20, 215))
    img.alpha_composite(shade.filter(ImageFilter.GaussianBlur(radius=h * 0.04)))
    front = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    title = ImageFont.truetype(os.path.join(APP_FONTS, "Unbounded-Black.ttf"), int(h * 0.135))
    gradient_text(front, (w * 0.25, h * 0.79), "GUYS", title, (214, 234, 255), blue, stroke=int(h * 0.008), stroke_fill=(6, 10, 40, 255), shadow=0.04, glow=blue + (120,))
    gradient_text(front, (w * 0.5, h * 0.79), "VS", title, (255, 246, 176), (242, 162, 0), stroke=int(h * 0.008), stroke_fill=(60, 30, 0, 255), shadow=0.04, glow=yellow + (140,))
    gradient_text(front, (w * 0.75, h * 0.79), "GALS", title, (255, 214, 236), pink, stroke=int(h * 0.008), stroke_fill=(40, 6, 24, 255), shadow=0.04, glow=pink + (120,))
    tag = ImageFont.truetype(os.path.join(APP_FONTS, "Outfit-ExtraBold.ttf"), int(h * 0.058))
    gradient_text(front, (w / 2, h * 0.925), "WHO KNOWS THE OTHER SIDE?", tag, (255, 236, 140), (255, 190, 50), shadow=0.06, spacing=h * 0.01)
    img.alpha_composite(front)
    return img.convert("RGB")



def c4_tile(w, h):
    """Connect Four: a blue board seen from the front, discs in the holes and a diagonal of four in yellow, and the title."""
    blue, red, yellow = (42, 95, 240), (239, 68, 68), (250, 204, 21)
    ss = 3
    W, H = w * ss, h * ss
    img = Image.new("RGBA", (W, H), (8, 12, 40, 255))
    img.alpha_composite(radial(W, H, W * 0.5, H * 0.32, H * 0.9, (60, 100, 255), 0.5))
    d = ImageDraw.Draw(img)
    for i in range(60):
        x = (i * 397) % W
        y = (i * 211) % int(H * 0.6)
        rr = ss * (1 + i % 3)
        d.ellipse([x - rr, y - rr, x + rr, y + rr], fill=(255, 255, 255, 36 + (i * 13) % 56))
    # The board: seven columns, five rows showing, discs behind round holes.
    cols, rows = 7, 5
    cell = H * 0.118
    bw, bh = cols * cell, rows * cell
    bx, by = (W - bw) / 2, H * 0.08
    shadow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(shadow).rounded_rectangle([bx, by + H * 0.025, bx + bw, by + bh + H * 0.025], radius=cell * 0.4, fill=(0, 0, 0, 170))
    img.alpha_composite(shadow.filter(ImageFilter.GaussianBlur(radius=H * 0.025)))
    layout = [
        "..y....",
        ".yry...",
        ".ryrr..",
        "yrryry.",
        "rryrryr",
    ]
    # Row 0 is the top. Columns/rows of the winning diagonal (bottom-left to top-right) are drawn brighter.
    win = {(4, 2), (3, 3), (2, 4), (1, 5)}
    board = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    bd = ImageDraw.Draw(board)
    bd.rounded_rectangle([bx, by, bx + bw, by + bh], radius=cell * 0.4, fill=blue + (255,))
    bd.rounded_rectangle([bx + cell * 0.04, by + cell * 0.04, bx + bw - cell * 0.04, by + bh - cell * 0.04], radius=cell * 0.38, outline=(160, 190, 255, 120), width=max(2, int(cell * 0.03)))
    hole = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    discs = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    hd = ImageDraw.Draw(hole)
    dd = ImageDraw.Draw(discs)
    r = cell * 0.4
    for rr_ in range(rows):
        for cc in range(cols):
            cx, cy = bx + (cc + 0.5) * cell, by + (rr_ + 0.5) * cell
            hd.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(0, 0, 0, 255))
            ch = layout[rr_][cc]
            if ch in "ry":
                col = red if ch == "r" else yellow
                rad = r * 0.98
                dd.ellipse([cx - rad, cy - rad, cx + rad, cy + rad], fill=col + (255,))
                dd.ellipse([cx - rad * 0.68, cy - rad * 0.68, cx + rad * 0.68, cy + rad * 0.68], outline=tuple(int(v * 0.78) for v in col) + (255,), width=max(2, int(cell * 0.03)))
                dd.ellipse([cx - rad * 0.55, cy - rad * 0.62, cx - rad * 0.15, cy - rad * 0.3], fill=(255, 255, 255, 110))
            else:
                dd.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(10, 14, 50, 255))
    # Cut the holes out of the board, put the discs behind it.
    mask = hole.split()[3]
    board_alpha = board.split()[3]
    from PIL import ImageChops
    board.putalpha(ImageChops.subtract(board_alpha, mask))
    img.alpha_composite(discs)
    # The winning four glow.
    glowl = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glowl)
    for (rr_, cc) in win:
        cx, cy = bx + (cc + 0.5) * cell, by + (rr_ + 0.5) * cell
        gd.ellipse([cx - r * 1.12, cy - r * 1.12, cx + r * 1.12, cy + r * 1.12], outline=(255, 255, 255, 255), width=max(3, int(cell * 0.07)))
    img.alpha_composite(glowl.filter(ImageFilter.GaussianBlur(radius=H * 0.008)))
    img.alpha_composite(board)
    glow2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gd2 = ImageDraw.Draw(glow2)
    for (rr_, cc) in win:
        cx, cy = bx + (cc + 0.5) * cell, by + (rr_ + 0.5) * cell
        gd2.ellipse([cx - r * 1.04, cy - r * 1.04, cx + r * 1.04, cy + r * 1.04], outline=(255, 255, 255, 235), width=max(3, int(cell * 0.05)))
    img.alpha_composite(glow2)
    img = img.resize((w, h), Image.LANCZOS)
    shade = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    ImageDraw.Draw(shade).rounded_rectangle([-w * 0.02, h * 0.7, w * 1.02, h * 1.02], radius=h * 0.1, fill=(4, 6, 24, 220))
    img.alpha_composite(shade.filter(ImageFilter.GaussianBlur(radius=h * 0.04)))
    front = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    title = ImageFont.truetype(os.path.join(APP_FONTS, "Unbounded-Black.ttf"), int(h * 0.125))
    gradient_text(front, (w * 0.34, h * 0.82), "CONNECT", title, (214, 234, 255), blue, stroke=int(h * 0.008), stroke_fill=(6, 10, 40, 255), shadow=0.04, glow=blue + (120,))
    gradient_text(front, (w * 0.76, h * 0.82), "FOUR", title, (255, 246, 176), (242, 162, 0), stroke=int(h * 0.008), stroke_fill=(60, 30, 0, 255), shadow=0.04, glow=yellow + (140,))
    tag = ImageFont.truetype(os.path.join(APP_FONTS, "Outfit-ExtraBold.ttf"), int(h * 0.055))
    gradient_text(front, (w / 2, h * 0.935), "TWO PLAYERS · FOUR IN A ROW", tag, (255, 236, 140), (255, 190, 50), shadow=0.06, spacing=h * 0.01)
    img.alpha_composite(front)
    return img.convert("RGB")


def reversi_tile(w, h):
    """Reversi: a green board seen from above with a mid-game position of black and white discs, and the title."""
    green, black, white = (23, 128, 63), (24, 26, 36), (245, 246, 250)
    ss = 3
    W, H = w * ss, h * ss
    img = Image.new("RGBA", (W, H), (6, 20, 16, 255))
    img.alpha_composite(radial(W, H, W * 0.5, H * 0.3, H * 0.9, (40, 190, 110), 0.5))
    d = ImageDraw.Draw(img)
    n = 8
    cell = H * 0.088
    bs = cell * n
    bx, by = (W - bs) / 2, H * 0.06
    shadow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(shadow).rounded_rectangle([bx, by + H * 0.025, bx + bs, by + bs + H * 0.025], radius=cell * 0.3, fill=(0, 0, 0, 170))
    img.alpha_composite(shadow.filter(ImageFilter.GaussianBlur(radius=H * 0.025)))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([bx, by, bx + bs, by + bs], radius=cell * 0.3, fill=green + (255,), outline=(120, 220, 160, 140), width=max(2, int(cell * 0.04)))
    for i in range(1, n):
        d.line([bx + i * cell, by, bx + i * cell, by + bs], fill=(0, 40, 20, 150), width=max(1, int(cell * 0.03)))
        d.line([bx, by + i * cell, bx + bs, by + i * cell], fill=(0, 40, 20, 150), width=max(1, int(cell * 0.03)))
    layout = [
        "........",
        "...b....",
        "..bwb...",
        ".bwwwb..",
        "..bwbw..",
        "...bw...",
        "....b...",
        "........",
    ]
    discs = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    dd = ImageDraw.Draw(discs)
    r = cell * 0.42
    for rr_ in range(n):
        for cc in range(n):
            ch = layout[rr_][cc]
            if ch not in "bw":
                continue
            cx, cy = bx + (cc + 0.5) * cell, by + (rr_ + 0.5) * cell
            col = black if ch == "b" else white
            dd.ellipse([cx - r, cy - r + cell * 0.05, cx + r, cy + r + cell * 0.05], fill=(0, 0, 0, 120))
            dd.ellipse([cx - r, cy - r, cx + r, cy + r], fill=col + (255,))
            rim = (70, 76, 96, 255) if ch == "b" else (178, 182, 200, 255)
            dd.ellipse([cx - r * 0.7, cy - r * 0.7, cx + r * 0.7, cy + r * 0.7], outline=rim, width=max(2, int(cell * 0.03)))
            dd.ellipse([cx - r * 0.58, cy - r * 0.66, cx - r * 0.18, cy - r * 0.32], fill=(255, 255, 255, 120 if ch == "b" else 190))
    img.alpha_composite(discs)
    img = img.resize((w, h), Image.LANCZOS)
    shade = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    ImageDraw.Draw(shade).rounded_rectangle([-w * 0.02, h * 0.72, w * 1.02, h * 1.02], radius=h * 0.1, fill=(3, 14, 10, 225))
    img.alpha_composite(shade.filter(ImageFilter.GaussianBlur(radius=h * 0.04)))
    front = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    title = ImageFont.truetype(os.path.join(APP_FONTS, "Unbounded-Black.ttf"), int(h * 0.14))
    gradient_text(front, (w / 2, h * 0.835), "REVERSI", title, (255, 255, 255), (170, 190, 205), stroke=int(h * 0.008), stroke_fill=(4, 28, 16, 255), shadow=0.04, glow=(80, 220, 140, 120))
    tag = ImageFont.truetype(os.path.join(APP_FONTS, "Outfit-ExtraBold.ttf"), int(h * 0.055))
    gradient_text(front, (w / 2, h * 0.94), "TWO PLAYERS · FLIP THEIR DISCS", tag, (255, 236, 140), (255, 190, 50), shadow=0.06, spacing=h * 0.01)
    img.alpha_composite(front)
    return img.convert("RGB")


def battleship_tile(w, h):
    """Battleship: a night sea seen from above with a grid, a few ship hulls, red hits and white misses, and the title."""
    ss = 3
    W, H = w * ss, h * ss
    img = Image.new("RGBA", (W, H), (4, 16, 34, 255))
    img.alpha_composite(radial(W, H, W * 0.5, H * 0.3, H * 0.9, (40, 150, 235), 0.55))
    n = 10
    cell = H * 0.074
    bs = cell * n
    bx, by = (W - bs) / 2, H * 0.05
    shadow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(shadow).rounded_rectangle([bx, by + H * 0.025, bx + bs, by + bs + H * 0.025], radius=cell * 0.3, fill=(0, 0, 0, 170))
    img.alpha_composite(shadow.filter(ImageFilter.GaussianBlur(radius=H * 0.025)))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([bx, by, bx + bs, by + bs], radius=cell * 0.3, fill=(20, 104, 172, 255), outline=(150, 220, 255, 150), width=max(2, int(cell * 0.04)))
    for i in range(1, n):
        d.line([bx + i * cell, by, bx + i * cell, by + bs], fill=(180, 225, 255, 70), width=max(1, int(cell * 0.025)))
        d.line([bx, by + i * cell, bx + bs, by + i * cell], fill=(180, 225, 255, 70), width=max(1, int(cell * 0.025)))
    ships = [(1, 1, 5, "h"), (3, 7, 4, "v"), (6, 2, 3, "h"), (8, 6, 2, "h"), (5, 5, 3, "v")]
    layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ld = ImageDraw.Draw(layer)
    for (r, c, size, dr) in ships:
        x0, y0 = bx + c * cell + cell * 0.08, by + r * cell + cell * 0.08
        x1 = x0 + (size * cell - cell * 0.16 if dr == "h" else cell * 0.84)
        y1 = y0 + (cell * 0.84 if dr == "h" else size * cell - cell * 0.16)
        ld.rounded_rectangle([x0, y0 + cell * 0.04, x1, y1 + cell * 0.04], radius=cell * 0.3, fill=(0, 0, 0, 110))
        ld.rounded_rectangle([x0, y0, x1, y1], radius=cell * 0.3, fill=(160, 180, 200, 255), outline=(235, 244, 255, 255), width=max(2, int(cell * 0.04)))
    marks = [(1, 3, "hit"), (1, 4, "hit"), (4, 3, "miss"), (7, 1, "miss"), (3, 5, "miss"), (6, 8, "miss"), (8, 7, "hit"), (5, 5, "hit"), (2, 8, "miss"), (9, 2, "miss")]
    for (r, c, kind) in marks:
        cx, cy = bx + (c + 0.5) * cell, by + (r + 0.5) * cell
        if kind == "miss":
            ld.ellipse([cx - cell * 0.15, cy - cell * 0.15, cx + cell * 0.15, cy + cell * 0.15], fill=(255, 255, 255, 230))
        else:
            ld.ellipse([cx - cell * 0.3, cy - cell * 0.3, cx + cell * 0.3, cy + cell * 0.3], fill=(255, 90, 54, 255), outline=(255, 214, 90, 255), width=max(2, int(cell * 0.05)))
    img.alpha_composite(layer)
    img = img.resize((w, h), Image.LANCZOS)
    shade = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    ImageDraw.Draw(shade).rounded_rectangle([-w * 0.02, h * 0.72, w * 1.02, h * 1.02], radius=h * 0.1, fill=(2, 10, 24, 230))
    img.alpha_composite(shade.filter(ImageFilter.GaussianBlur(radius=h * 0.04)))
    front = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    title = ImageFont.truetype(os.path.join(APP_FONTS, "Unbounded-Black.ttf"), int(h * 0.112))
    gradient_text(front, (w / 2, h * 0.835), "BATTLESHIP", title, (255, 255, 255), (150, 210, 255), stroke=int(h * 0.008), stroke_fill=(2, 20, 50, 255), shadow=0.04, glow=(46, 196, 255, 120))
    tag = ImageFont.truetype(os.path.join(APP_FONTS, "Outfit-ExtraBold.ttf"), int(h * 0.055))
    gradient_text(front, (w / 2, h * 0.94), "TWO PLAYERS · SINK THEIR FLEET", tag, (255, 236, 140), (255, 190, 50), shadow=0.06, spacing=h * 0.01)
    img.alpha_composite(front)
    return img.convert("RGB")


def guesswho_tile(w, h):
    """Guess Who: a grid of little faces in cards (some flipped down) over a purple table, and the title."""
    from PIL import ImageChops
    ss = 3
    W, H = w * ss, h * ss
    img = Image.new("RGBA", (W, H), (22, 10, 42, 255))
    img.alpha_composite(radial(W, H, W * 0.5, H * 0.3, H * 0.9, (140, 80, 230), 0.5))
    skins = [(246, 210, 181), (232, 181, 138), (201, 138, 94), (141, 90, 59), (90, 58, 40)]
    hairs = [(29, 27, 31), (91, 58, 34), (232, 195, 90), (194, 80, 31), (154, 160, 168), (236, 239, 244)]
    shirts = [(59, 130, 214), (236, 111, 166), (63, 154, 88), (240, 160, 48), (138, 90, 214), (214, 87, 59)]
    cols, rows = 5, 3
    cw, ch = W * 0.15, H * 0.19
    gx, gy = W * 0.02, H * 0.028
    total = cols * cw + (cols - 1) * gx
    x0, y0 = (W - total) / 2, H * 0.05
    k = 0
    for r in range(rows):
        for c in range(cols):
            x, y = x0 + c * (cw + gx), y0 + r * (ch + gy)
            down = (r, c) in ((0, 1), (1, 3), (2, 0), (2, 4))
            sh = Image.new("RGBA", (W, H), (0, 0, 0, 0))
            ImageDraw.Draw(sh).rounded_rectangle([x, y + H * 0.008, x + cw, y + ch + H * 0.008], radius=cw * 0.1, fill=(0, 0, 0, 150))
            img.alpha_composite(sh)
            face = Image.new("RGBA", (W, H), (0, 0, 0, 0))
            fd = ImageDraw.Draw(face)
            fd.rounded_rectangle([x, y, x + cw, y + ch], radius=cw * 0.1, fill=(86, 54, 150, 255))
            skin, hair, shirt = skins[(r + c * 2) % 5], hairs[(r * 2 + c) % 6], shirts[(r + c) % 6]
            fx, fy, fw = x + cw / 2, y + ch * 0.47, cw * 0.42
            fd.ellipse([fx - fw * 0.62, fy + fw * 0.5, fx + fw * 0.62, fy + fw * 1.3], fill=shirt + (255,))
            fd.ellipse([fx - fw * 0.5, fy - fw * 0.55, fx + fw * 0.5, fy + fw * 0.55], fill=skin + (255,))
            fd.ellipse([fx - fw * 0.52, fy - fw * 0.66, fx + fw * 0.52, fy - fw * 0.05], fill=hair + (255,))
            fd.ellipse([fx - fw * 0.3, fy - fw * 0.02, fx - fw * 0.14, fy + fw * 0.14], fill=(40, 30, 40, 255))
            fd.ellipse([fx + fw * 0.14, fy - fw * 0.02, fx + fw * 0.3, fy + fw * 0.14], fill=(40, 30, 40, 255))
            if k % 3 == 0:
                for ex in (fx - fw * 0.22, fx + fw * 0.22):
                    fd.ellipse([ex - fw * 0.2, fy - fw * 0.1, ex + fw * 0.2, fy + fw * 0.22], outline=(37, 35, 43, 255), width=max(2, int(cw * 0.02)))
            mask = Image.new("L", (W, H), 0)
            ImageDraw.Draw(mask).rounded_rectangle([x, y, x + cw, y + ch], radius=cw * 0.1, fill=255)
            face.putalpha(ImageChops.multiply(face.getchannel("A"), mask))
            fd = ImageDraw.Draw(face)
            fd.rounded_rectangle([x + cw * 0.14, y + ch * 0.84, x + cw * 0.86, y + ch * 0.92], radius=cw * 0.03, fill=(235, 225, 255, 235))
            fd.rounded_rectangle([x, y, x + cw, y + ch], radius=cw * 0.1, outline=(255, 176, 32, 255) if (r, c) == (1, 2) else (150, 110, 220, 255), width=max(2, int(cw * 0.025)))
            if down:
                fd.rounded_rectangle([x, y, x + cw, y + ch], radius=cw * 0.1, fill=(20, 10, 36, 130))
                fd.line([x + cw * 0.28, y + ch * 0.18, x + cw * 0.72, y + ch * 0.66], fill=(255, 255, 255, 230), width=max(3, int(cw * 0.04)))
                fd.line([x + cw * 0.72, y + ch * 0.18, x + cw * 0.28, y + ch * 0.66], fill=(255, 255, 255, 230), width=max(3, int(cw * 0.04)))
            img.alpha_composite(face)
            k += 1
    img = img.resize((w, h), Image.LANCZOS)
    shade = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    ImageDraw.Draw(shade).rounded_rectangle([-w * 0.02, h * 0.72, w * 1.02, h * 1.02], radius=h * 0.1, fill=(14, 6, 28, 232))
    img.alpha_composite(shade.filter(ImageFilter.GaussianBlur(radius=h * 0.04)))
    front = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    title = ImageFont.truetype(os.path.join(APP_FONTS, "Unbounded-Black.ttf"), int(h * 0.125))
    gradient_text(front, (w / 2, h * 0.835), "GUESS WHO?", title, (255, 255, 255), (255, 214, 120), stroke=int(h * 0.008), stroke_fill=(40, 16, 70, 255), shadow=0.04, glow=(255, 176, 32, 130))
    tag = ImageFont.truetype(os.path.join(APP_FONTS, "Outfit-ExtraBold.ttf"), int(h * 0.055))
    gradient_text(front, (w / 2, h * 0.94), "TWO PLAYERS · NAME THEIR FACE", tag, (255, 236, 140), (255, 190, 50), shadow=0.06, spacing=h * 0.01)
    img.alpha_composite(front)
    return img.convert("RGB")


def clue_tile(w, h):
    """Clue: three face-down mystery cards (a suspect, a weapon, a room: each a "?") fanned out under a brass magnifying glass, over a dark green table, and the title."""
    ss = 3
    W, H = w * ss, h * ss
    img = Image.new("RGBA", (W, H), (11, 21, 20, 255))
    img.alpha_composite(radial(W, H, W * 0.5, H * 0.32, H * 0.95, (60, 140, 120), 0.55))
    qfont = ImageFont.truetype(os.path.join(APP_FONTS, "Unbounded-Black.ttf"), int(H * 0.16))
    cw, ch = W * 0.17, H * 0.40
    stripes = [(42, 166, 160), (226, 96, 58), (138, 90, 58)]
    for k, (angle, cx, cy) in enumerate(((-14, W * 0.30, H * 0.36), (0, W * 0.46, H * 0.33), (14, W * 0.62, H * 0.36))):
        card = Image.new("RGBA", (int(cw), int(ch)), (0, 0, 0, 0))
        d = ImageDraw.Draw(card)
        d.rounded_rectangle([0, 0, cw - 1, ch - 1], radius=cw * 0.1, fill=(45, 69, 65, 255), outline=(232, 176, 74, 255), width=max(2, int(cw * 0.03)))
        d.rounded_rectangle([cw * 0.08, ch * 0.05, cw * 0.92, ch * 0.095], radius=cw * 0.02, fill=stripes[k] + (255,))
        for i in range(-12, 14):   # a woven back
            d.line([cw * 0.1 + i * cw * 0.12, ch * 0.16, cw * 0.1 + i * cw * 0.12 + ch * 0.7, ch * 0.9], fill=(58, 86, 81, 255), width=max(1, int(cw * 0.012)))
        d.rounded_rectangle([cw * 0.1, ch * 0.15, cw * 0.9, ch * 0.91], radius=cw * 0.06, outline=(232, 176, 74, 120), width=max(1, int(cw * 0.012)))
        d.text((cw / 2, ch * 0.53), "?", font=qfont, fill=(232, 176, 74, 255), anchor="mm")
        card = card.rotate(angle, expand=True, resample=Image.BICUBIC)
        sh = Image.new("RGBA", card.size, (0, 0, 0, 0))
        sh.putalpha(card.getchannel("A").point(lambda v: int(v * 0.6)))
        img.alpha_composite(sh.filter(ImageFilter.GaussianBlur(radius=H * 0.012)), (int(cx - card.width / 2), int(cy - card.height / 2 + H * 0.016)))
        img.alpha_composite(card, (int(cx - card.width / 2), int(cy - card.height / 2)))
    # The magnifying glass: a handle, a brass ring and a clear lens.
    gx, gy, gr = W * 0.60, H * 0.40, H * 0.23
    glass = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glass)
    import math
    a = math.radians(45)
    hx0, hy0 = gx + gr * 0.98 * math.cos(a), gy + gr * 0.98 * math.sin(a)
    hx1, hy1 = gx + gr * 1.95 * math.cos(a), gy + gr * 1.95 * math.sin(a)
    gd.line([hx0, hy0, hx1, hy1], fill=(120, 74, 40, 255), width=int(gr * 0.26))
    gd.line([hx0 + gr * 0.2 * math.cos(a), hy0 + gr * 0.2 * math.sin(a), hx1, hy1], fill=(176, 112, 60, 255), width=int(gr * 0.14))
    gd.ellipse([gx - gr, gy - gr, gx + gr, gy + gr], fill=(190, 240, 225, 60))
    gd.ellipse([gx - gr, gy - gr, gx + gr, gy + gr], outline=(232, 176, 74, 255), width=int(gr * 0.13))
    gd.ellipse([gx - gr * 0.93, gy - gr * 0.93, gx + gr * 0.93, gy + gr * 0.93], outline=(255, 232, 160, 255), width=max(2, int(gr * 0.03)))
    gd.arc([gx - gr * 0.72, gy - gr * 0.72, gx + gr * 0.72, gy + gr * 0.72], 200, 265, fill=(255, 255, 255, 190), width=int(gr * 0.07))
    sh = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    sh.putalpha(glass.getchannel("A").point(lambda v: int(v * 0.55)))
    img.alpha_composite(sh.filter(ImageFilter.GaussianBlur(radius=H * 0.014)), (int(W * 0.004), int(H * 0.02)))
    img.alpha_composite(glass)
    img = img.resize((w, h), Image.LANCZOS)
    shade = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    ImageDraw.Draw(shade).rounded_rectangle([-w * 0.02, h * 0.72, w * 1.02, h * 1.02], radius=h * 0.1, fill=(6, 14, 13, 232))
    img.alpha_composite(shade.filter(ImageFilter.GaussianBlur(radius=h * 0.04)))
    front = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    title = ImageFont.truetype(os.path.join(APP_FONTS, "Unbounded-Black.ttf"), int(h * 0.125))
    gradient_text(front, (w / 2, h * 0.835), "CLUE", title, (255, 255, 255), (255, 214, 120), stroke=int(h * 0.008), stroke_fill=(16, 36, 32, 255), shadow=0.04, glow=(232, 176, 74, 130))
    tag = ImageFont.truetype(os.path.join(APP_FONTS, "Outfit-ExtraBold.ttf"), int(h * 0.055))
    gradient_text(front, (w / 2, h * 0.94), "3–6 PLAYERS · SOLVE THE MYSTERY", tag, (255, 236, 140), (255, 190, 50), shadow=0.06, spacing=h * 0.01)
    img.alpha_composite(front)
    return img.convert("RGB")


def lastcard_tile(w, h):
    """Last Card: a fan of five cards (red 7, yellow skip, green +2, blue 9, wild) over a dark table, and the title."""
    ss = 3
    W, H = w * ss, h * ss
    img = Image.new("RGBA", (W, H), (10, 14, 40, 255))
    img.alpha_composite(radial(W, H, W * 0.5, H * 0.3, H * 0.9, (70, 110, 255), 0.45))
    cw, ch = int(H * 0.32), int(H * 0.46)
    symfont = ImageFont.truetype(os.path.join(APP_FONTS, "Unbounded-Black.ttf"), int(cw * 0.46))
    smallfont = ImageFont.truetype(os.path.join(APP_FONTS, "Unbounded-Black.ttf"), int(cw * 0.16))

    def card(col, sym, wild=False):
        c = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
        d = ImageDraw.Draw(c)
        d.rounded_rectangle([0, 0, cw - 1, ch - 1], radius=cw * 0.12, fill=(255, 255, 255, 255))
        m = cw * 0.06
        face = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
        fd = ImageDraw.Draw(face)
        if wild:
            for i, wc in enumerate(((229, 57, 53), (30, 136, 229), (67, 160, 71), (253, 216, 53))):
                fd.pieslice([-cw * 0.4, ch / 2 - cw * 1.1, cw * 1.4, ch / 2 + cw * 1.1], i * 90 - 90, i * 90, fill=wc + (255,))
        else:
            fd.rectangle([0, 0, cw, ch], fill=col + (255,))
        mask = Image.new("L", (cw, ch), 0)
        ImageDraw.Draw(mask).rounded_rectangle([m, m, cw - m, ch - m], radius=cw * 0.09, fill=255)
        c.paste(face, (0, 0), mask)
        ov = Image.new("RGBA", (cw * 2, ch * 2), (0, 0, 0, 0))
        od = ImageDraw.Draw(ov)
        od.ellipse([cw * 0.28, ch * 0.62, cw * 1.72, ch * 1.38], fill=(255, 255, 255, 255) if not wild else (14, 19, 48, 255))
        ov = ov.rotate(24, resample=Image.BICUBIC, center=(cw, ch)).crop((cw // 2, ch // 2, cw // 2 + cw, ch // 2 + ch))
        ovm = Image.new("L", (cw, ch), 0)
        ovm.paste(ov.split()[3], (0, 0))
        clipped = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
        clipped.paste(ov, (0, 0), ImageChops.multiply(ovm, mask))
        c.alpha_composite(clipped)
        dd = ImageDraw.Draw(c)
        fillc = (255, 255, 255, 255) if wild else col + (255,)
        if sym == "skip":
            rr = cw * 0.2
            lw = max(4, int(cw * 0.07))
            dd.ellipse([cw / 2 - rr, ch / 2 - rr, cw / 2 + rr, ch / 2 + rr], outline=fillc, width=lw)
            dd.line([cw / 2 - rr * 0.7, ch / 2 + rr * 0.7, cw / 2 + rr * 0.7, ch / 2 - rr * 0.7], fill=fillc, width=lw)
            dd.ellipse([cw * 0.14 - 6, ch * 0.07 + 2, cw * 0.14 + 22, ch * 0.07 + 30], outline=(255, 255, 255, 255), width=4)
        else:
            bb = dd.textbbox((0, 0), sym, font=symfont)
            dd.text(((cw - (bb[2] - bb[0])) / 2 - bb[0], (ch - (bb[3] - bb[1])) / 2 - bb[1]), sym, font=symfont, fill=fillc)
            sb = dd.textbbox((0, 0), sym, font=smallfont)
            dd.text((cw * 0.14 - sb[0], ch * 0.07 - sb[1]), sym, font=smallfont, fill=(255, 255, 255, 255))
        return c

    from PIL import ImageChops
    cards = [((229, 57, 53), "7", False), ((253, 216, 53), "skip", False), ((67, 160, 71), "+2", False), ((30, 136, 229), "9", False), ((0, 0, 0), "+4", True)]
    angles = [-18, -9, 0, 9, 18]
    import math
    for i, ((col, sym, wild), ang) in enumerate(zip(cards, angles)):
        c = card(col, sym, wild)
        sh = Image.new("RGBA", (cw + 60, ch + 60), (0, 0, 0, 0))
        sh.paste((0, 0, 0, 150), (30, 38), c.split()[3])
        sh = sh.filter(ImageFilter.GaussianBlur(radius=H * 0.012))
        sh.alpha_composite(c, (30, 30))
        rot = sh.rotate(-ang, resample=Image.BICUBIC, expand=True)
        cx = W * 0.5 + (i - 2) * cw * 0.74
        cy = H * 0.38 + abs(i - 2) * H * 0.03
        img.alpha_composite(rot, (int(cx - rot.width / 2), int(cy - rot.height / 2)))
    img = img.resize((w, h), Image.LANCZOS)
    shade = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    ImageDraw.Draw(shade).rounded_rectangle([-w * 0.02, h * 0.7, w * 1.02, h * 1.02], radius=h * 0.1, fill=(6, 8, 28, 225))
    img.alpha_composite(shade.filter(ImageFilter.GaussianBlur(radius=h * 0.04)))
    front = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    title = ImageFont.truetype(os.path.join(APP_FONTS, "Unbounded-Black.ttf"), int(h * 0.125))
    gradient_text(front, (w * 0.37, h * 0.82), "LAST", title, (255, 214, 214), (229, 57, 53), stroke=int(h * 0.008), stroke_fill=(50, 6, 6, 255), shadow=0.04, glow=(229, 57, 53, 120))
    gradient_text(front, (w * 0.69, h * 0.82), "CARD", title, (255, 246, 176), (242, 162, 0), stroke=int(h * 0.008), stroke_fill=(60, 30, 0, 255), shadow=0.04, glow=(253, 216, 53, 140))
    tag = ImageFont.truetype(os.path.join(APP_FONTS, "Outfit-ExtraBold.ttf"), int(h * 0.055))
    gradient_text(front, (w / 2, h * 0.935), "2-10 PLAYERS \u00b7 SECRET HANDS", tag, (255, 236, 140), (255, 190, 50), shadow=0.06, spacing=h * 0.01)
    img.alpha_composite(front)
    return img.convert("RGB")


def cardgolf_tile(w, h):
    """Card Golf: a green fairway with two rows of four cards (some face down, two matched columns), a flag, and the title."""
    ss = 3
    W, H = w * ss, h * ss
    img = Image.new("RGBA", (W, H), (5, 28, 20, 255))
    img.alpha_composite(radial(W, H, W * 0.5, H * 0.35, H * 0.95, (50, 200, 110), 0.55))
    d = ImageDraw.Draw(img)
    # Rolling fairway bands along the bottom of the picture area.
    for i, (y, col) in enumerate(((0.62, (28, 120, 70, 255)), (0.70, (22, 100, 58, 255)))):
        d.ellipse([-W * 0.2, H * y, W * 1.2, H * (y + 0.6)], fill=col)
    cw, ch = int(H * 0.15), int(H * 0.21)
    gap = int(cw * 0.14)
    font = ImageFont.truetype(os.path.join(APP_FONTS, "Unbounded-Black.ttf"), int(cw * 0.5))
    tones = {"low": (25, 181, 165), "a": (63, 163, 77), "b": (201, 151, 0), "c": (224, 70, 58)}

    def tone(v):
        return tones["low"] if v <= 0 else tones["a"] if v <= 4 else tones["b"] if v <= 8 else tones["c"]

    layout = [[7, None, 3, 9], [7, 11, None, 9]]    # None = face down; the 7s in column 0 and the 9s in column 3 are matches (a bonus)
    gw = 4 * cw + 3 * gap
    gx, gy = (W - gw) / 2 + W * 0.05, H * 0.12

    def gradient(top, bottom):
        g = Image.new("RGBA", (cw, ch))
        gd = ImageDraw.Draw(g)
        for y in range(ch):
            t = y / max(1, ch - 1)
            gd.line([(0, y), (cw, y)], fill=tuple(int(top[i] + (bottom[i] - top[i]) * t) for i in range(3)) + (255,))
        return g

    def card_image(v):
        """A Play Nine style card: a pale sky face with green hills and the number, or a sunset back with a flag in the hole."""
        face = v is not None
        c = gradient((143, 211, 240), (201, 237, 249)) if face else gradient((249, 212, 35), (249, 161, 27))
        cd = ImageDraw.Draw(c)
        cd.ellipse([-cw * 0.45, ch * 0.74, cw * 1.45, ch * 1.3], fill=(79, 155, 58, 255))
        cd.ellipse([cw * 0.0, ch * 0.8, cw * 2.2, ch * 1.3], fill=(140, 200, 75, 255))
        if face:
            t = str(v)
            bb = cd.textbbox((0, 0), t, font=font)
            cd.text(((cw - (bb[2] - bb[0])) / 2 - bb[0], ch * 0.36 - (bb[3] - bb[1]) / 2 - bb[1]), t, font=font, fill=(27, 27, 34, 255))
            cd.polygon([(cw * 0.76, 0), (cw, 0), (cw, cw * 0.24)], fill=(255, 255, 255, 255))
        else:
            cd.rectangle([cw * 0.49, ch * 0.2, cw * 0.52, ch * 0.78], fill=(217, 239, 201, 255))
            cd.polygon([(cw * 0.52, ch * 0.2), (cw * 0.86, ch * 0.27), (cw * 0.52, ch * 0.34)], fill=(122, 200, 70, 255))
            cd.ellipse([cw * 0.37, ch * 0.78, cw * 0.63, ch * 0.83], fill=(27, 42, 20, 255))
        mask = Image.new("L", (cw, ch), 0)
        ImageDraw.Draw(mask).rounded_rectangle([0, 0, cw - 1, ch - 1], radius=cw * 0.1, fill=255)
        out = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
        out.paste(c, (0, 0), mask)
        ImageDraw.Draw(out).rounded_rectangle([0, 0, cw - 1, ch - 1], radius=cw * 0.1, outline=(27, 27, 34, 255), width=max(3, int(cw * 0.04)))
        return out

    for r in range(2):
        for c in range(4):
            x = int(gx + c * (cw + gap))
            y = int(gy + r * (ch + gap))
            v = layout[r][c]
            sh = Image.new("RGBA", (W, H), (0, 0, 0, 0))
            ImageDraw.Draw(sh).rounded_rectangle([x + 6, y + 14, x + cw + 6, y + ch + 14], radius=cw * 0.12, fill=(0, 0, 0, 140))
            img.alpha_composite(sh.filter(ImageFilter.GaussianBlur(radius=H * 0.01)))
            if c in (0, 3):    # the matched columns shine
                glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
                ImageDraw.Draw(glow).rounded_rectangle([x - 8, y - 8, x + cw + 8, y + ch + 8], radius=cw * 0.14, outline=(246, 194, 27, 255), width=10)
                img.alpha_composite(glow.filter(ImageFilter.GaussianBlur(radius=3)))
            img.alpha_composite(card_image(v), (x, y))
    # The flag: a pole in the left of the picture, with a red pennant.
    fx, fy0, fy1 = W * 0.17, H * 0.2, H * 0.62
    d = ImageDraw.Draw(img)
    d.line([fx, fy0, fx, fy1], fill=(240, 240, 240, 255), width=int(H * 0.012))
    d.polygon([(fx, fy0), (fx + H * 0.13, fy0 + H * 0.05), (fx, fy0 + H * 0.1)], fill=(224, 70, 58, 255))
    d.ellipse([fx - H * 0.05, fy1 - H * 0.012, fx + H * 0.05, fy1 + H * 0.025], fill=(0, 0, 0, 120))
    img = img.resize((w, h), Image.LANCZOS)
    shade = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    ImageDraw.Draw(shade).rounded_rectangle([-w * 0.02, h * 0.72, w * 1.02, h * 1.02], radius=h * 0.1, fill=(3, 16, 12, 225))
    img.alpha_composite(shade.filter(ImageFilter.GaussianBlur(radius=h * 0.04)))
    front = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    title = ImageFont.truetype(os.path.join(APP_FONTS, "Unbounded-Black.ttf"), int(h * 0.125))
    gradient_text(front, (w * 0.37, h * 0.82), "CARD", title, (230, 255, 240), (90, 200, 140), stroke=int(h * 0.008), stroke_fill=(2, 36, 20, 255), shadow=0.04, glow=(80, 220, 140, 120))
    gradient_text(front, (w * 0.72, h * 0.82), "GOLF", title, (255, 246, 176), (242, 162, 0), stroke=int(h * 0.008), stroke_fill=(60, 30, 0, 255), shadow=0.04, glow=(250, 204, 21, 140))
    tag = ImageFont.truetype(os.path.join(APP_FONTS, "Outfit-ExtraBold.ttf"), int(h * 0.055))
    gradient_text(front, (w / 2, h * 0.935), "2-6 PLAYERS \u00b7 NINE HOLES", tag, (255, 236, 140), (255, 190, 50), shadow=0.06, spacing=h * 0.01)
    img.alpha_composite(front)
    return img.convert("RGB")


def _cubic(p0, c1, c2, p1, n=14):
    """Points along a cubic Bezier curve (Pillow has no curves of its own)."""
    pts = []
    for i in range(1, n + 1):
        t = i / n
        u = 1 - t
        pts.append((u ** 3 * p0[0] + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t ** 3 * p1[0],
                    u ** 3 * p0[1] + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t ** 3 * p1[1]))
    return pts


# The No-Brainer brain, in a 64 x 56 box: the outline (two lobes, mirrored) and its folds. The same shape as the games' own
# (public/games/nobrainer/shared.js and NoBrainerScreens.swift).
_NB_OUTLINE = [(29, 7, 26, 6, 20, 6), (14, 6, 10, 10, 10, 15), (5, 16, 2, 20, 2, 25), (2, 29, 4, 32, 7, 34),
               (6, 40, 10, 46, 17, 46), (19, 50, 23, 52, 27, 51), (29, 51, 31, 50, 32, 49),
               (33, 50, 35, 51, 37, 51), (41, 52, 45, 50, 47, 46), (54, 46, 58, 40, 57, 34), (60, 32, 62, 29, 62, 25),
               (62, 20, 59, 16, 54, 15), (54, 10, 50, 6, 44, 6), (38, 6, 35, 7, 32, 9)]
_NB_FOLDS = [(32, 11, 30, 21, 34, 30, 32, 47), (12, 22, 17, 20, 20, 24, 24, 21), (10, 32, 15, 30, 18, 35, 24, 31), (18, 40, 22, 37, 25, 41, 28, 38),
             (20, 13, 22, 17, 26, 16, 27, 20), (52, 22, 47, 20, 44, 24, 40, 21), (54, 32, 49, 30, 46, 35, 40, 31), (46, 40, 42, 37, 39, 41, 36, 38),
             (44, 13, 42, 17, 38, 16, 37, 20)]


def draw_brain(img, x, y, scale, fill=(255, 122, 192, 255), line=(42, 15, 47, 255)):
    """A brain with its top-left corner at (x, y), 64 x 56 units of `scale` pixels."""
    P = lambda px, py: (x + px * scale, y + py * scale)
    pts = [P(32, 9)]
    cur = (32, 9)
    for c in _NB_OUTLINE:
        pts += _cubic(P(*cur), P(c[0], c[1]), P(c[2], c[3]), P(c[4], c[5]))
        cur = (c[4], c[5])
    d = ImageDraw.Draw(img)
    d.polygon(pts, fill=fill)
    for f in _NB_FOLDS:
        seg = [P(f[0], f[1])] + _cubic(P(f[0], f[1]), P(f[2], f[3]), P(f[4], f[5]), P(f[6], f[7]))
        d.line(seg, fill=line[:3] + (150,), width=max(2, int(scale * 2.6)), joint="curve")
    d.line(pts + [pts[0]], fill=line, width=max(3, int(scale * 3)), joint="curve")
    d.line([P(14, 14)] + _cubic(P(14, 14), P(17, 10), P(22, 9), P(25, 10)), fill=(255, 255, 255, 190), width=max(2, int(scale * 2.4)), joint="curve")


def nobrainer_tile(w, h):
    """No-Brainer: a glowing pink brain on a violet lab wall, a DUH! stamp and a -3, four answer chips, and the title."""
    ss = 3
    W, H = w * ss, h * ss
    img = Image.new("RGBA", (W, H), (20, 7, 42, 255))
    d = ImageDraw.Draw(img)
    step = int(H * 0.075)
    for gx in range(0, W, step):
        d.line([(gx, 0), (gx, H)], fill=(255, 255, 255, 12), width=2)
    for gy in range(0, H, step):
        d.line([(0, gy), (W, gy)], fill=(255, 255, 255, 12), width=2)
    img.alpha_composite(radial(W, H, W * 0.33, H * 0.38, H * 0.7, (255, 79, 163), 0.55))
    img.alpha_composite(radial(W, H, W * 0.9, H * 0.85, H * 0.55, (34, 211, 238), 0.3))
    # The brain, with a soft glow behind it.
    scale = H * 0.0105
    bx, by = W * 0.33 - 32 * scale, H * 0.36 - 28 * scale
    glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_brain(glow, bx, by, scale, fill=(255, 122, 192, 200), line=(255, 122, 192, 200))
    img.alpha_composite(glow.filter(ImageFilter.GaussianBlur(radius=H * 0.05)))
    sh = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_brain(sh, bx + H * 0.01, by + H * 0.025, scale, fill=(0, 0, 0, 150), line=(0, 0, 0, 150))
    img.alpha_composite(sh.filter(ImageFilter.GaussianBlur(radius=H * 0.012)))
    draw_brain(img, bx, by, scale)
    # Four answer chips on the right.
    font = ImageFont.truetype(os.path.join(APP_FONTS, "Unbounded-Black.ttf"), int(H * 0.08))
    chips = [((255, 79, 163), "A"), ((34, 211, 238), "B"), ((250, 204, 21), "C"), ((251, 146, 60), "D")]
    cw, ch = W * 0.26, H * 0.115
    cx0, cy0 = W * 0.66, H * 0.08
    for i, (col, letter) in enumerate(chips):
        y = cy0 + i * (ch + H * 0.03)
        right = i == 2
        layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        ld = ImageDraw.Draw(layer)
        if right:
            ld.rounded_rectangle([cx0 - 10, y - 10, cx0 + cw + 10, y + ch + 10], radius=ch * 0.32, outline=(255, 255, 255, 255), width=10)
        ld.rounded_rectangle([cx0, y, cx0 + cw, y + ch], radius=ch * 0.28, fill=col + ((255,) if right else (70,)), outline=col + (255,), width=8)
        ld.rounded_rectangle([cx0 + ch * 0.16, y + ch * 0.16, cx0 + ch * 0.84, y + ch * 0.84], radius=ch * 0.16, fill=(255, 255, 255, 255) if right else col + (255,))
        ld.text((cx0 + ch * 0.5, y + ch * 0.52), letter, font=font, fill=(10, 143, 85, 255) if right else (23, 7, 38, 255), anchor="mm")
        bar_w = cw * (0.5 if i % 2 else 0.42)
        ld.rounded_rectangle([cx0 + ch * 1.05, y + ch * 0.4, cx0 + ch * 1.05 + bar_w, y + ch * 0.6], radius=ch * 0.1, fill=(23, 7, 38, 200) if right else (255, 255, 255, 120))
        img.alpha_composite(layer)
    d = ImageDraw.Draw(img)
    # The DUH! stamp, tilted, over the brain's corner.
    stamp = Image.new("RGBA", (int(W * 0.24), int(H * 0.16)), (0, 0, 0, 0))
    sd = ImageDraw.Draw(stamp)
    sd.rounded_rectangle([8, 8, stamp.width - 8, stamp.height - 8], radius=H * 0.02, fill=(255, 90, 95, 255), outline=(255, 255, 255, 255), width=12)
    sfont = ImageFont.truetype(os.path.join(APP_FONTS, "Unbounded-Black.ttf"), int(H * 0.095))
    sd.text((stamp.width / 2, stamp.height / 2), "DUH!", font=sfont, fill=(255, 255, 255, 255), anchor="mm")
    stamp = stamp.rotate(14, resample=Image.BICUBIC, expand=True)
    img.alpha_composite(stamp, (int(W * 0.40), int(H * 0.06)))
    mfont = ImageFont.truetype(os.path.join(APP_FONTS, "Unbounded-Black.ttf"), int(H * 0.11))
    front0 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gradient_text(front0, (W * 0.11, H * 0.55), "\u22123", mfont, (255, 140, 150), (255, 70, 80), stroke=int(H * 0.006), stroke_fill=(60, 0, 20, 255), shadow=0.05)
    img.alpha_composite(front0)
    img = img.resize((w, h), Image.LANCZOS)
    shade = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    ImageDraw.Draw(shade).rounded_rectangle([-w * 0.02, h * 0.72, w * 1.02, h * 1.02], radius=h * 0.1, fill=(12, 4, 28, 225))
    img.alpha_composite(shade.filter(ImageFilter.GaussianBlur(radius=h * 0.04)))
    front = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    title = ImageFont.truetype(os.path.join(APP_FONTS, "Unbounded-Black.ttf"), int(h * 0.125))
    gradient_text(front, (w * 0.285, h * 0.82), "NO-", title, (255, 255, 255), (220, 205, 255), stroke=int(h * 0.008), stroke_fill=(60, 15, 90, 255), shadow=0.04)
    gradient_text(front, (w * 0.6, h * 0.82), "BRAINER", title, (255, 150, 205), (255, 60, 150), stroke=int(h * 0.008), stroke_fill=(70, 5, 50, 255), shadow=0.04, glow=(255, 79, 163, 140))
    tag = ImageFont.truetype(os.path.join(APP_FONTS, "Outfit-ExtraBold.ttf"), int(h * 0.055))
    gradient_text(front, (w / 2, h * 0.935), "MISS IT, LOSE BRAIN CELLS", tag, (200, 255, 120), (150, 230, 50), shadow=0.06, spacing=h * 0.01)
    img.alpha_composite(front)
    return img.convert("RGB")


# ---------- Writing the asset catalog ----------


def overunder_tile(w, h):
    """Over Under: the thinking face between a rising chart (more) and a falling one (less), on a stage lit orange on the
    left and ice blue on the right, and the title. The pictures are Fluent Emoji (MIT), public/games/overunder/art/."""
    ss = 3
    W, H = w * ss, h * ss
    img = Image.new("RGBA", (W, H), (18, 12, 46, 255))
    img.alpha_composite(radial(W, H, W * 0.02, H * 0.45, H * 1.0, (255, 122, 26), 0.75))
    img.alpha_composite(radial(W, H, W * 0.98, H * 0.45, H * 1.0, (34, 184, 240), 0.7))
    img.alpha_composite(radial(W, H, W * 0.5, H * 0.35, H * 0.55, (139, 92, 246), 0.45))
    art = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "public", "games", "overunder", "art")

    def put(name, size, cx, cy, angle=0):
        pic = Image.open(os.path.join(art, name)).convert("RGBA").resize((int(size), int(size)), Image.LANCZOS)
        if angle:
            pic = pic.rotate(angle, resample=Image.BICUBIC, expand=True)
        sh = Image.new("RGBA", (pic.width + 80, pic.height + 80), (0, 0, 0, 0))
        sh.paste((0, 0, 0, 140), (40, 60), pic.split()[3])
        sh = sh.filter(ImageFilter.GaussianBlur(radius=H * 0.02))
        sh.alpha_composite(pic, (40, 40))
        img.alpha_composite(sh, (int(cx - sh.width / 2), int(cy - sh.height / 2)))

    put("more.png", H * 0.36, W * 0.2, H * 0.36, 10)
    put("less.png", H * 0.36, W * 0.8, H * 0.36, -10)
    put("thinking.png", H * 0.58, W * 0.5, H * 0.34)
    img = img.resize((w, h), Image.LANCZOS)
    shade = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    ImageDraw.Draw(shade).rounded_rectangle([-w * 0.02, h * 0.68, w * 1.02, h * 1.02], radius=h * 0.1, fill=(8, 6, 26, 225))
    img.alpha_composite(shade.filter(ImageFilter.GaussianBlur(radius=h * 0.04)))
    front = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    title = ImageFont.truetype(os.path.join(APP_FONTS, "Unbounded-Black.ttf"), int(h * 0.13))
    gradient_text(front, (w * 0.29, h * 0.815), "OVER", title, (255, 214, 150), (255, 122, 26), stroke=int(h * 0.008), stroke_fill=(70, 22, 0, 255), shadow=0.04, glow=(255, 122, 26, 140))
    gradient_text(front, (w * 0.70, h * 0.815), "UNDER", title, (200, 245, 255), (34, 160, 240), stroke=int(h * 0.008), stroke_fill=(5, 30, 70, 255), shadow=0.04, glow=(34, 184, 240, 140))
    arrows = ImageFont.truetype(os.path.join(APP_FONTS, "Unbounded-Black.ttf"), int(h * 0.06))
    d = ImageDraw.Draw(front)
    d.polygon([(w * 0.475, h * 0.80), (w * 0.505, h * 0.80), (w * 0.49, h * 0.765)], fill=(255, 255, 255, 235))
    d.polygon([(w * 0.475, h * 0.815), (w * 0.505, h * 0.815), (w * 0.49, h * 0.85)], fill=(255, 255, 255, 235))
    tag = ImageFont.truetype(os.path.join(APP_FONTS, "Outfit-ExtraBold.ttf"), int(h * 0.055))
    gradient_text(front, (w / 2, h * 0.935), "2-12 PLAYERS \u00b7 MORE OR LESS?", tag, (255, 236, 140), (255, 190, 50), shadow=0.06, spacing=h * 0.01)
    img.alpha_composite(front)
    return img.convert("RGB")

def save_stack(root, name, size, scales):
    stack = os.path.join(root, name + ".imagestack")
    os.makedirs(stack, exist_ok=True)
    mi.write_json(os.path.join(stack, "Contents.json"), {
        "info": {"author": "xcode", "version": 1},
        "layers": [{"filename": "Front.imagestacklayer"},
                   {"filename": "Middle.imagestacklayer"},
                   {"filename": "Back.imagestacklayer"}],
    })
    for layer, make in (("Front", fgn_front), ("Middle", fgn_middle), ("Back", fgn_back)):
        layer_dir = os.path.join(stack, layer + ".imagestacklayer")
        imageset = os.path.join(layer_dir, "Content.imageset")
        os.makedirs(imageset, exist_ok=True)
        mi.write_json(os.path.join(layer_dir, "Contents.json"), {"info": {"author": "xcode", "version": 1}})
        images = []
        for scale in scales:
            filename = f"{layer.lower()}{'' if scale == 1 else f'@{scale}x'}.png"
            make(size[0] * scale, size[1] * scale).save(os.path.join(imageset, filename))
            images.append({"filename": filename, "idiom": "tv", "scale": f"{scale}x"})
        mi.write_json(os.path.join(imageset, "Contents.json"), {"images": images, "info": {"author": "xcode", "version": 1}})


def save_shelf(root, name, size):
    imageset = os.path.join(root, name + ".imageset")
    os.makedirs(imageset, exist_ok=True)
    images = []
    for scale in (1, 2):
        filename = f"shelf{'' if scale == 1 else '@2x'}.png"
        fgn_flat(size[0] * scale, size[1] * scale, wide=True).save(os.path.join(imageset, filename))
        images.append({"filename": filename, "idiom": "tv", "scale": f"{scale}x"})
    mi.write_json(os.path.join(imageset, "Contents.json"), {"images": images, "info": {"author": "xcode", "version": 1}})


def save_tile(assets, name, make, size=(560, 336)):
    imageset = os.path.join(assets, name + ".imageset")
    os.makedirs(imageset, exist_ok=True)
    make(size[0] * 2, size[1] * 2).save(os.path.join(imageset, "tile@2x.png"))
    mi.write_json(os.path.join(imageset, "Contents.json"),
                  {"images": [{"filename": "tile@2x.png", "idiom": "tv", "scale": "2x"}],
                   "info": {"author": "xcode", "version": 1}})


def main():
    assets = sys.argv[1]
    os.makedirs(assets, exist_ok=True)
    if len(sys.argv) > 2 and sys.argv[2] == "spynight":
        # Only the Spy Night tile (and its picture for the website's menu), leaving the other art untouched.
        save_tile(assets, "Tile-SpyNight", spy_tile)
        if len(sys.argv) > 3:
            spy_tile(840, 504).save(sys.argv[3], quality=88)
        return
    if len(sys.argv) > 2 and sys.argv[2] == "piechase":
        # Only the Pie Chase tile (and its picture for the website's menu).
        save_tile(assets, "Tile-PieChase", pie_tile)
        if len(sys.argv) > 3:
            pie_tile(840, 504).save(sys.argv[3], quality=88)
        return
    if len(sys.argv) > 2 and sys.argv[2] == "connectfour":
        # Only the Connect Four tile (and its picture for the website's menu).
        save_tile(assets, "Tile-ConnectFour", c4_tile)
        if len(sys.argv) > 3:
            c4_tile(840, 504).save(sys.argv[3], quality=88)
        return
    if len(sys.argv) > 2 and sys.argv[2] == "reversi":
        # Only the Reversi tile (and its picture for the website's menu).
        save_tile(assets, "Tile-Reversi", reversi_tile)
        if len(sys.argv) > 3:
            reversi_tile(840, 504).save(sys.argv[3], quality=88)
        return
    if len(sys.argv) > 2 and sys.argv[2] == "battleship":
        # Only the Battleship tile (and its picture for the website's menu).
        save_tile(assets, "Tile-Battleship", battleship_tile)
        if len(sys.argv) > 3:
            battleship_tile(840, 504).save(sys.argv[3], quality=88)
        return
    if len(sys.argv) > 2 and sys.argv[2] == "guesswho":
        # Only the Guess Who tile (and its picture for the website's menu).
        save_tile(assets, "Tile-GuessWho", guesswho_tile)
        if len(sys.argv) > 3:
            guesswho_tile(840, 504).save(sys.argv[3], quality=88)
        return
    if len(sys.argv) > 2 and sys.argv[2] == "clue":
        # Only the Clue tile (and its picture for the website's menu).
        save_tile(assets, "Tile-Clue", clue_tile)
        if len(sys.argv) > 3:
            clue_tile(840, 504).save(sys.argv[3], quality=88)
        return
    if len(sys.argv) > 2 and sys.argv[2] == "lastcard":
        # Only the Last Card tile (and its picture for the website's menu).
        save_tile(assets, "Tile-LastCard", lastcard_tile)
        if len(sys.argv) > 3:
            lastcard_tile(840, 504).save(sys.argv[3], quality=88)
        return
    if len(sys.argv) > 2 and sys.argv[2] == "nobrainer":
        # Only the No-Brainer tile (and its picture for the website's menu).
        save_tile(assets, "Tile-NoBrainer", nobrainer_tile)
        if len(sys.argv) > 3:
            nobrainer_tile(840, 504).save(sys.argv[3], quality=88)
        return
    if len(sys.argv) > 2 and sys.argv[2] == "cardgolf":
        # Only the Card Golf tile (and its picture for the website's menu).
        save_tile(assets, "Tile-CardGolf", cardgolf_tile)
        if len(sys.argv) > 3:
            cardgolf_tile(840, 504).save(sys.argv[3], quality=88)
        return
    if len(sys.argv) > 2 and sys.argv[2] == "overunder":
        # Only the Over Under tile (and its picture for the website's menu).
        save_tile(assets, "Tile-OverUnder", overunder_tile)
        if len(sys.argv) > 3:
            overunder_tile(840, 504).save(sys.argv[3], quality=88)
        return
    if len(sys.argv) > 2 and sys.argv[2] == "guysvsgals":
        # Only the Guys vs Gals tile (and its picture for the website's menu).
        save_tile(assets, "Tile-GuysVsGals", gvg_tile)
        if len(sys.argv) > 3:
            gvg_tile(840, 504).save(sys.argv[3], quality=88)
        return
    mi.write_json(os.path.join(assets, "Contents.json"), {"info": {"author": "xcode", "version": 1}})
    brand = os.path.join(assets, "App Icon & Top Shelf Image.brandassets")
    os.makedirs(brand, exist_ok=True)
    mi.write_json(os.path.join(brand, "Contents.json"), {
        "assets": [
            {"filename": "App Icon - App Store.imagestack", "idiom": "tv", "role": "primary-app-icon", "size": "1280x768"},
            {"filename": "App Icon.imagestack", "idiom": "tv", "role": "primary-app-icon", "size": "400x240"},
            {"filename": "Top Shelf Image Wide.imageset", "idiom": "tv", "role": "top-shelf-image-wide", "size": "2320x720"},
            {"filename": "Top Shelf Image.imageset", "idiom": "tv", "role": "top-shelf-image", "size": "1920x720"},
        ],
        "info": {"author": "xcode", "version": 1},
    })
    save_stack(brand, "App Icon", (400, 240), [1, 2])
    save_stack(brand, "App Icon - App Store", (1280, 768), [1])
    save_shelf(brand, "Top Shelf Image", (1920, 720))
    save_shelf(brand, "Top Shelf Image Wide", (2320, 720))
    save_tile(assets, "Tile-Singo", singo_tile)
    save_tile(assets, "Tile-Jeopardy", jeopardy_tile)
    save_tile(assets, "Tile-Feud", feud_tile)


if __name__ == "__main__":
    main()
