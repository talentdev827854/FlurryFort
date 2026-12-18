"""Turn the art in art-source/ into the files the game loads from public/assets/.

Run from the project root after changing the art (needs Pillow: pip install pillow):

    python tools/pack_assets.py

It writes public/assets/ and deletes anything else in there. If `npm run dev` is
running, save any source file afterwards so it picks up the new art. For each team it writes one 1024 x 1024
sheet of 4 x 4 cells (frame numbers match FRAMES in src/client/theme.ts):

    0-3   standing: full outfit, hat off, hat and scarf off, mittens off
    4     fallen over
    5-8   walking, one per outfit stage (same order as 0-3)
    9-12  winding up a throw, one per outfit stage
    13    throw follow-through, full outfit

The frames are cleaned up so the game can swap them freely: painted shadows, haze
and stray marks are removed, bodies have matching sizes, and the feet line up.

Most images are drawn much smaller than they are, so they get power-of-two sizes,
which WebGL needs to shrink them smoothly.
"""

import colorsys
from collections import deque
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "art-source" / "christmas-final" / "public" / "assets"
# Reward icons and enemy portraits from the upgrade kit (docs/upgrade-kit/ASSETS.md).
KIT = ROOT / "art-source" / "upgrade-kit"
OUT = ROOT / "public" / "assets"

CELL = 256
FOOT_X, FOOT_Y = 128, 240
OUTLINE = (34, 12, 10)
# Pixels at least this bright are not part of the dark outline.
LIGHT = 105
written = set()

NEIGHBOURS = ((1, 0), (-1, 0), (0, 1), (0, -1))

# (file, height in the sheet). Heads grow when the hat comes off, so those
# frames are shorter to keep the body the same size.
STANDING = [
    ("health/health_100.png", 212),
    ("health/health_60_hat_off.png", 190),
    ("health/health_30_hat_scarf_off.png", 184),
    ("health/health_10_gloves_off.png", 184),
]
# Walking (top row) and winding up a throw (bottom row) in each outfit stage
# (columns: full, hat off, scarf off, mittens off), drawn on one 4 x 2 sheet per team.
ACTIONS = {
    "red": "poses/ChatGPT Image Dec 17, 2026, 06_36_45 PM-1.png",
    "blue": "poses/ChatGPT Image Dec 17, 2026, 06_36_46 PM-2.png",
}
# The follow-through of a throw, fully dressed: whole in this red sheet only.
THROW = ("sheets/red_action_and_fall_reference.png", (408, 648, 556, 842))


def brightness(p):
    return (p[0] * 3 + p[1] * 6 + p[2]) / 10


def flood(size, seeds, allowed):
    w, h = size
    seen = set(seeds)
    queue = deque(seen)
    while queue:
        x, y = queue.popleft()
        for dx, dy in NEIGHBOURS:
            p = (x + dx, y + dy)
            if p not in seen and 0 <= p[0] < w and 0 <= p[1] < h and allowed(*p):
                seen.add(p)
                queue.append(p)
    return seen


def shapes(img, min_alpha):
    """Connected shapes, largest first."""
    px = img.load()
    left = {(x, y) for y in range(img.height) for x in range(img.width) if px[x, y][3] >= min_alpha}
    found = []
    while left:
        shape = flood(img.size, [next(iter(left))], lambda x, y: (x, y) in left)
        found.append(shape)
        left -= shape
    return sorted(found, key=len, reverse=True)


def keep_only(img, pixels):
    """Erase everything except these pixels and their soft edge."""
    px = img.load()
    edge = {(x + i, y + j) for x, y in pixels for i in (-1, 0, 1) for j in (-1, 0, 1)}
    for y in range(img.height):
        for x in range(img.width):
            if (x, y) not in edge:
                px[x, y] = (0, 0, 0, 0)


def cut_out(img):
    """Cut the snowman out along its dark outline. Returns the x of its ground shadow."""
    body = shapes(img, 120)[0]
    keep_only(img, body)
    bottom = max(y for _, y in body)
    band = [x for x, y in body if y > bottom - img.height * 0.02]
    ground_x = (min(band) + max(band)) / 2

    px = img.load()
    w, h = img.size
    border = [(x, y) for x in range(w) for y in (0, h - 1)] + [(x, y) for y in range(h) for x in (0, w - 1)]
    outside = flood(img.size, border, lambda x, y: px[x, y][3] < 60 or brightness(px[x, y]) > LIGHT)
    for x, y in outside:
        a = px[x, y][3]
        # What is left of a pixel blended with the shadow is outline.
        px[x, y] = (*OUTLINE, round(a * max(0, 1 - brightness(px[x, y]) / 170)) if a > 60 else 0)
    keep_only(img, shapes(img, 90)[0])
    return ground_x


def standing(img, height=None, k=None):
    """A cell with the snowman standing on the shared foot position, `height` tall or scaled by `k`."""
    ground_x = cut_out(img)
    _, top, _, bottom = img.getchannel("A").point(lambda v: 255 * (v > 128)).getbbox()
    if k is None:
        k = height / (bottom - top)
    img = img.resize((round(img.width * k), round(img.height * k)), Image.Resampling.LANCZOS)
    cell = Image.new("RGBA", (CELL, CELL))
    x = round(FOOT_X - ground_x * k)
    # Wide poses (an arm thrown out) slide inwards rather than lose a hand at the cell's edge.
    left, _, right, _ = img.getbbox()
    x = max(2 - left, min(CELL - 2 - right, x))
    cell.paste(img, (x, round(FOOT_Y - bottom * k)))
    return cell


def fallen(img):
    """The knockout pose, as wide as the cell. The game draws it a little larger."""
    keep_only(img, set().union(*[s for s in shapes(img, 120) if len(s) > 200]))
    img = img.crop(img.getchannel("A").point(lambda v: 255 * (v > 60)).getbbox())
    img = img.resize((CELL - 8, round(img.height * (CELL - 8) / img.width)), Image.Resampling.LANCZOS)
    cell = Image.new("RGBA", (CELL, CELL))
    cell.paste(img, (4, FOOT_Y + 6 - img.height))
    return cell


def to_blue(cell):
    """Recolour a red action frame for the blue team.

    The pack's own blue action frames have cream trim and blue mouths, unlike
    the rest of the blue art, so the game would flicker between the two.
    """
    px = cell.load()
    for y in range(CELL):
        for x in range(CELL):
            r, g, b, a = px[x, y]
            # The mouth, nose and cheeks keep their warm colors.
            face = 100 <= x <= 184 and 100 < y <= 141
            if not a or face and r - g > 45:
                continue
            # Outside the face, orange is only the blur between red and cream.
            red = g - b < 34 or not face and g < r * 0.62
            if red and g < r * 0.68:
                k = min(1, (r - g) / 60)
                new = (b * 0.5, g * 0.6 + r * 0.32, r * 0.98)
            elif r > 100 and 8 < r - b < 90 and g > r * 0.68 and (g - b < 50 or not face and y < 145):
                # Cream trim becomes cool white.
                k, new = 1, (r * 0.97, r * 0.98, min(255, r * 1.04))
            else:
                continue
            px[x, y] = tuple(round(c + (n - c) * k) for c, n in zip((r, g, b), new)) + (a,)
    return cell


def to_pine(tree):
    """Turn the crystal tree into a green Christmas tree. The star, baubles, gifts and snow keep their colors."""
    px = tree.load()
    base = int(tree.height * 0.755)
    for y in range(tree.height):
        for x in range(tree.width):
            r, g, b, a = px[x, y]
            if not a:
                continue
            h, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
            if not (0.47 < h < 0.64 and s > 0.22):
                continue
            if a < 235:
                if y >= base:
                    continue
                # The cyan glow becomes warm candle light.
                nr, ng, nb = colorsys.hsv_to_rgb(0.13, min(1, s * 0.9), v)
            elif y < base or v < 0.55 and s > 0.5 and y < base + 14:
                # Light facets stay light, so the tree keeps its cut-glass shape.
                nr, ng, nb = colorsys.hsv_to_rgb(0.36 - 0.03 * (1 - v), min(1, s * 1.08 + 0.12), v * 0.8)
            else:
                continue
            px[x, y] = (round(nr * 255), round(ng * 255), round(nb * 255), a)
    return tree


def action_cells(sheet):
    """The 8 figures of an action sheet, all scaled alike so the stages keep their drawn sizes."""
    w, h = sheet.width / 4, sheet.height / 2
    # Arms can reach past the grid lines; bits of the neighbours this catches are dropped by cut_out.
    m = w * 0.12
    figures = [
        sheet.crop((max(0, round(c * w - m)), round(r * h), min(sheet.width, round((c + 1) * w + m)), round((r + 1) * h)))
        for r in range(2)
        for c in range(4)
    ]
    # Size everything so the fully dressed walker matches the standing frames.
    first = figures[0].copy()
    cut_out(first)
    _, top, _, bottom = first.getchannel("A").point(lambda v: 255 * (v > 128)).getbbox()
    k = 212 / (bottom - top)
    return [standing(f, k=k) for f in figures]


def load(path):
    return Image.open(SRC / path).convert("RGBA")


def save(img, dst, **options):
    path = OUT / dst
    path.parent.mkdir(parents=True, exist_ok=True)
    img.save(path, optimize=True, **options)
    written.add(path)
    print(f"{path.relative_to(ROOT).as_posix()} {img.size} {path.stat().st_size // 1024} KB")


def fit(src, dst, width, height=None):
    """Trim an image and center it on a transparent canvas."""
    height = height or width
    img = load(src)
    img = img.crop(img.getchannel("A").point(lambda v: 255 * (v > 8)).getbbox())
    k = min((width - 2) / img.width, (height - 2) / img.height)
    img = img.resize((round(img.width * k), round(img.height * k)), Image.Resampling.LANCZOS)
    out = Image.new("RGBA", (width, height))
    out.paste(img, ((width - img.width) // 2, (height - img.height) // 2))
    save(out, dst)


def main():
    for team in ("red", "blue"):
        folder = f"characters/{team}/"
        cells = [standing(load(folder + f), h) for f, h in STANDING]
        cells.append(fallen(load(folder + "health/fall_over.png")))
        cells += action_cells(load(folder + ACTIONS[team]))
        throw = standing(load(THROW[0]).crop(THROW[1]), 208)
        cells.append(to_blue(throw) if team == "blue" else throw)
        sheet = Image.new("RGBA", (CELL * 4, CELL * 4))
        for i, cell in enumerate(cells):
            sheet.paste(cell, (i % 4 * CELL, i // 4 * CELL))
        save(sheet, f"sheets/snowman_{team}.png")
        save(cells[0], f"characters/snowman_{team}.png")
        for item in ("hat", "scarf", "mittens"):
            fit(f"effects/{item}_fly_{team}.png", f"effects/{item}_{team}.png", 128)

    # The four tree states share one 2 x 2 sheet: healthy, damaged, critical, destroyed.
    trees = Image.new("RGBA", (1024, 1024))
    for i, state in enumerate(("healthy", "damaged", "critical", "destroyed")):
        tree = to_pine(load(f"crystal-tree/tree_{state}.png").resize((410, 512), Image.Resampling.LANCZOS))
        trees.paste(tree, (i % 2 * 512 + 51, i // 2 * 512))
        if state == "healthy":
            splash = Image.new("RGBA", (410, 512))
            splash.paste(tree)
            save(splash, "tree/tree_healthy.png")
    save(trees, "tree/tree_states.png")

    # Surprise marks from the hat-off art, used when a snowball hits.
    marks = load("characters/red/health/health_60_hat_off.png")
    keep_only(marks, set().union(*[s for s in shapes(marks, 120)[1:] if len(s) > 200]))
    marks = marks.crop(marks.getbbox())
    out = Image.new("RGBA", (128, 128))
    out.paste(marks, ((128 - marks.width) // 2, (128 - marks.height) // 2))
    save(out, "effects/hit_marks.png")

    # A lighter outline than the original's black suits the painted art.
    ball = load("projectiles/snowball.png")
    px = ball.load()
    for y in range(ball.height):
        for x in range(ball.width):
            r, g, b, a = px[x, y]
            k = min(1, brightness((r, g, b)) / 225)
            px[x, y] = tuple(round(d + (c - d) * k) for c, d in zip((r, g, b), (72, 122, 168))) + (a,)
    ball = ball.resize((60, 60), Image.Resampling.LANCZOS)
    out = Image.new("RGBA", (64, 64))
    out.paste(ball, (2, 2))
    save(out, "effects/snowball.png")

    shadow = Image.new("RGBA", (512, 128))
    ImageDraw.Draw(shadow).ellipse((8, 4, 503, 123), fill=(74, 104, 150, 105))
    save(shadow.resize((128, 32), Image.Resampling.LANCZOS), "effects/shadow.png")

    for name in ("snow_puff", "crystal_shard", "crystal_sparkle"):
        fit(f"effects/{name}.png", f"effects/{name}.png", 128)
    for name in ("crystal_cluster", "gift_green", "gift_red", "lantern", "snow_pile"):
        fit(f"props/{name}.png", f"props/{name}.png", 128)
    for name in ("crystal_pip", "pause", "play", "snowflake", "sound", "trophy", "crown"):
        fit(f"ui/icons/{name}.png", f"ui/{name}.png", 64)
    for name in ("how_to_play", "menu", "play", "restart", "resume"):
        save(load(f"ui/buttons/{name}.png"), f"ui/button_{name}.png")
    fit("logo/flurryfort_logo.png", "ui/logo.png", 1024, 512)

    # Upgrade kit: reward and event icons, and portraits of the blue snowman types.
    for name in ("crystal", "crystal_shield", "frost_power", "gift", "snowstorm", "victory_star", "warm_winter"):
        fit(KIT / "icons" / f"{name}.png", f"upgrade/icons/{name}.png", 128)
    for name in ("blue_runner", "blue_guardian", "blue_giant"):
        fit(KIT / "enemies" / f"{name}.png", f"upgrade/enemies/{name}.png", 256)

    for path in sorted((SRC / "backgrounds").glob("bg_*.png")):
        img = Image.open(path).convert("RGB")
        save(img, f"backgrounds/{path.stem}.jpg", quality=82, progressive=True)

    # Clean up last, so a running dev build never sees an empty folder.
    for path in OUT.rglob("*"):
        if path.is_file() and path not in written:
            path.unlink()


main()
