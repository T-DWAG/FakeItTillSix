"""
mmorwynn-grade Cut + Scale + Palettise modular pixel pipeline (51 assets across Sheets A-D)
and realistic 6-zone architectural corporate floorplan preview (kit_diorama_v2_realistic.png).
"""

from __future__ import annotations

from collections import deque
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageFont

BRAIN_DIR = Path(
    r"C:\Users\76335\.gemini\antigravity\brain\90f9baca-2bbc-47e6-a103-c4b057efb98d"
)
SCRATCH_KIT = BRAIN_DIR / "scratch" / "modular_kit"
TILES_DIR = SCRATCH_KIT / "tiles"
PROPS_DIR = SCRATCH_KIT / "props"
CHARS_DIR = Path(
    r"C:\Users\76335\.gemini\antigravity\scratch\fake-it-till-six\public\assets\pixel"
)

SHEET_A_PATH = BRAIN_DIR / "office_architecture_tileset_1798531781466.jpg"
SHEET_B_PATH = BRAIN_DIR / "office_furniture_sprite_sheet_1798532629038.jpg"
SHEET_C_PATH = BRAIN_DIR / "office_micro_props_spritesheet_1798532729050.jpg"
SHEET_D_PATH = BRAIN_DIR / "office_executive_furniture_sheet_1798533531862.jpg"

TILE_NAMES_A: list[tuple[int, int, str]] = [
    (0, 0, "carpet_main"),
    (1, 0, "carpet_walk"),
    (2, 0, "bath_floor"),
    (3, 0, "parquet_pantry"),
    (0, 1, "server_floor"),
    (1, 1, "marble_lobby"),
    (2, 1, "hazard_stripe"),
    (3, 1, "woven_rug"),
    (0, 2, "wall_cap"),
    (1, 2, "wall_drywall"),
    (2, 2, "wall_restroom"),
    (3, 2, "wall_server"),
]

TILE_NAMES_D: list[tuple[int, int, str]] = [
    (2, 2, "walnut_boss"),
    (3, 2, "carpet_meeting"),
]

FURNITURE_SPECS_B: list[tuple[int, int, int, str, float | None]] = [
    (0, 0, 56, "desk_coder", 0.56),
    (1, 0, 58, "desk_overworked", 0.56),
    (2, 0, 56, "desk_cozy", 0.56),
    (3, 0, 58, "desk_pro_ai", 0.56),
    (0, 1, 66, "toilet_stall", None),
    (1, 1, 62, "sink_mirror", None),
    (2, 1, 62, "coffee_bar", None),
    (3, 1, 66, "retro_fridge", None),
    (0, 2, 72, "server_rack", None),
    (1, 2, 82, "elevator_doors", None),
    (2, 2, 68, "filing_bookshelf", None),
    (3, 2, 50, "fabric_sofa", None),
]

FURNITURE_SPECS_D: list[tuple[int, int, int, str, float | None]] = [
    (0, 0, 70, "conference_table", 0.54),
    (1, 0, 42, "wall_screen", None),
    (2, 0, 68, "boss_desk", 0.60),
    (3, 0, 72, "boss_bookcase", None),
    (0, 1, 32, "cubicle_divider", None),
    (1, 1, 48, "dining_table", 0.44),
    (2, 1, 62, "pantry_microwave", None),
    (3, 1, 52, "leather_sofa", None),
    (0, 2, 44, "glass_wall", None),
    (1, 2, 56, "office_door", None),
]

PROP_SPECS_C: list[tuple[int, int, list[tuple[str, int]]]] = [
    (0, 0, [("printer", 50)]),
    (1, 0, [("water_cooler", 56)]),
    (2, 0, [("whiteboard", 56)]),
    (3, 0, [("power_breaker", 42)]),
    (0, 1, [("plant_monstera", 48)]),
    (1, 1, [("plant_snake", 48)]),
    (2, 1, [("trash_bin", 28), ("archive_box", 28)]),
    (3, 1, [("side_table", 40)]),
    (0, 2, [("floor_papers", 22), ("clipboard", 22)]),
    (1, 2, [("wet_floor_sign", 32)]),
    (2, 2, [("wall_corkboard", 26), ("wall_clock", 26)]),
    (3, 2, [("fire_extinguisher", 36)]),
]


def is_bg_white(r: int, g: int, b: int) -> bool:
    hi = max(r, g, b)
    lo = min(r, g, b)
    return lo >= 218 and (hi - lo) <= 34


def cutout_cell_raw(cell: Image.Image, clean_lower_white_y_ratio: float | None = None) -> Image.Image:
    """Flood-fill remove outer white background + 1px pale fringe while keeping interior whites opaque."""
    rgba = cell.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()
    assert px is not None

    visited = [[False] * w for _ in range(h)]
    q: deque[tuple[int, int]] = deque()
    for x in range(w):
        q.append((x, 0))
        q.append((x, h - 1))
    for y in range(h):
        q.append((0, y))
        q.append((w - 1, y))

    if clean_lower_white_y_ratio is not None:
        start_y = int(h * clean_lower_white_y_ratio)
        for y in range(start_y, h):
            for x in range(w):
                r, g, b, _ = px[x, y]
                if r >= 242 and g >= 242 and b >= 242:
                    q.append((x, y))

    while q:
        cx, cy = q.popleft()
        if cx < 0 or cy < 0 or cx >= w or cy >= h or visited[cy][cx]:
            continue
        r, g, b, _ = px[cx, cy]
        if not is_bg_white(r, g, b):
            continue
        visited[cy][cx] = True
        px[cx, cy] = (0, 0, 0, 0)
        q.append((cx + 1, cy))
        q.append((cx - 1, cy))
        q.append((cx, cy + 1))
        q.append((cx, cy - 1))

    fringe: list[tuple[int, int]] = []
    for y in range(1, h - 1):
        for x in range(1, w - 1):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            touches = (
                px[x - 1, y][3] == 0
                or px[x + 1, y][3] == 0
                or px[x, y - 1][3] == 0
                or px[x, y + 1][3] == 0
            )
            if touches:
                mean = (r + g + b) / 3.0
                if mean > 170 and (max(r, g, b) - min(r, g, b)) < 36:
                    fringe.append((x, y))

    for x, y in fringe:
        px[x, y] = (0, 0, 0, 0)

    return rgba


def split_horizontal_components(rgba: Image.Image, expected_count: int) -> list[Image.Image]:
    if expected_count <= 1:
        return [rgba]

    w, h = rgba.size
    px = rgba.load()
    assert px is not None

    col_active = [any(px[x, y][3] > 0 for y in range(h)) for x in range(w)]
    spans: list[tuple[int, int]] = []
    in_span = False
    start = 0
    for x, active in enumerate(col_active):
        if active and not in_span:
            in_span = True
            start = x
        elif not active and in_span:
            in_span = False
            if x - start >= 8:
                spans.append((start, x))
    if in_span and w - start >= 8:
        spans.append((start, w))

    while len(spans) > expected_count:
        best_gap = 10**9
        best_idx = 0
        for i in range(len(spans) - 1):
            gap = spans[i + 1][0] - spans[i][1]
            if gap < best_gap:
                best_gap = gap
                best_idx = i
        merged = (spans[best_idx][0], spans[best_idx + 1][1])
        spans = spans[:best_idx] + [merged] + spans[best_idx + 2 :]

    return [rgba.crop((sx, 0, ex, h)) for sx, ex in spans]


def trim_and_scale(rgba: Image.Image, target_h: int) -> Image.Image:
    bbox = rgba.getbbox()
    if bbox:
        rgba = rgba.crop((max(0, bbox[0] - 1), max(0, bbox[1] - 1), min(rgba.width, bbox[2] + 1), bbox[3]))
    if rgba.height > 0:
        scale = target_h / rgba.height
        new_w = max(1, round(rgba.width * scale))
        rgba = rgba.resize((new_w, target_h), Image.Resampling.NEAREST)
    return rgba


def cut_tiles(sheet_a: Image.Image, sheet_d: Image.Image) -> dict[str, Image.Image]:
    tiles: dict[str, Image.Image] = {}

    def extract(src: Image.Image, specs: list[tuple[int, int, str]]) -> None:
        sw, sh = src.size
        cw, ch = sw / 4.0, sh / 3.0
        for col, row, name in specs:
            x0, y0 = col * cw, row * ch
            x1, y1 = (col + 1) * cw, (row + 1) * ch
            mx, my = (cw * 0.14, ch * 0.14) if name == "wall_cap" else (cw * 0.05, ch * 0.05)
            crop = src.crop((round(x0 + mx), round(y0 + my), round(x1 - mx), round(y1 - my)))
            tiles[name] = crop.convert("RGBA").resize((32, 32), Image.Resampling.BOX)

    extract(sheet_a, TILE_NAMES_A)
    extract(sheet_d, TILE_NAMES_D)
    return tiles


def cut_props(sheet_b: Image.Image, sheet_c: Image.Image, sheet_d: Image.Image) -> dict[str, Image.Image]:
    props: dict[str, Image.Image] = {}

    for sheet, specs in [(sheet_b, FURNITURE_SPECS_B), (sheet_d, FURNITURE_SPECS_D)]:
        sw, sh = sheet.size
        for col, row, target_h, name, lower_y in specs:
            cell = sheet.crop(
                (round(col * sw / 4), round(row * sh / 3), round((col + 1) * sw / 4), round((row + 1) * sh / 3))
            )
            raw = cutout_cell_raw(cell, clean_lower_white_y_ratio=lower_y)
            props[name] = trim_and_scale(raw, target_h)

    cw, ch = sheet_c.size
    for col, row, items in PROP_SPECS_C:
        cell = sheet_c.crop(
            (round(col * cw / 4), round(row * ch / 3), round((col + 1) * cw / 4), round((row + 1) * ch / 3))
        )
        first_name = items[0][0]
        lower_y = 0.62 if first_name in ("whiteboard", "side_table", "plant_monstera", "plant_snake") else None
        raw = cutout_cell_raw(cell, clean_lower_white_y_ratio=lower_y)
        parts = split_horizontal_components(raw, len(items))
        for idx, (name, target_h) in enumerate(items):
            part = parts[idx] if idx < len(parts) else raw
            props[name] = trim_and_scale(part, target_h)

    return props


def palettise_kit(
    tiles: dict[str, Image.Image], props: dict[str, Image.Image], chars: list[Image.Image]
) -> tuple[dict[str, Image.Image], dict[str, Image.Image]]:
    all_imgs = list(tiles.values()) + list(props.values()) + chars
    max_h = max(im.height for im in all_imgs)
    total_w = sum(im.width for im in all_imgs)
    atlas_strip = Image.new("RGB", (total_w, max_h), (24, 20, 37))
    cx = 0
    for im in all_imgs:
        rgb_bg = Image.new("RGB", im.size, (24, 20, 37))
        rgb_bg.paste(im.convert("RGBA"), (0, 0), im.convert("RGBA"))
        atlas_strip.paste(rgb_bg, (cx, 0))
        cx += im.width

    master_pal = atlas_strip.quantize(colors=112, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)

    def remap(src: Image.Image) -> Image.Image:
        rgba = src.convert("RGBA")
        alpha = rgba.getchannel("A")
        base = Image.new("RGB", rgba.size, (24, 20, 37))
        base.paste(rgba, (0, 0), alpha)
        q = base.quantize(palette=master_pal, dither=Image.Dither.NONE).convert("RGBA")
        bin_alpha = alpha.point(lambda a: 255 if a >= 128 else 0)
        q.putalpha(bin_alpha)
        return q

    return (
        {k: remap(v) for k, v in tiles.items()},
        {k: remap(v) for k, v in props.items()},
    )


def load_font(size: int) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    for p in [
        r"C:\Windows\Fonts\msyhbd.ttc",
        r"C:\Windows\Fonts\msyh.ttc",
        r"C:\Windows\Fonts\consolab.ttf",
        r"C:\Windows\Fonts\arial.ttf",
    ]:
        if Path(p).exists():
            try:
                return ImageFont.truetype(p, size)
            except OSError:
                pass
    return ImageFont.load_default()


def render_overview(tiles: dict[str, Image.Image], props: dict[str, Image.Image], out_path: Path) -> None:
    w, h = 1440, 960
    canvas = Image.new("RGBA", (w, h), (20, 18, 32, 255))
    draw = ImageDraw.Draw(canvas)
    f_title = load_font(20)
    f_sec = load_font(15)
    f_lbl = load_font(11)

    draw.text(
        (28, 16),
        f"FAKE IT TILL SIX  |  51-ASSET ORTHOGONAL 3/4 MODULAR KIT (SHEETS A-D · CUT · SCALED · PALETTISED)",
        fill=(254, 240, 138),
        font=f_title,
    )
    draw.text(
        (28, 44),
        f"{len(tiles)} Seamless Tiles + {len(props)} Orthogonal Furniture, Glass Partitions, Executive Props & Clutter",
        fill=(148, 163, 184),
        font=f_sec,
    )

    # A. 14 Tiles
    draw.text((28, 76), "A. 14 ARCHITECTURAL TILES (32x32, shown 2x)", fill=(110, 196, 232), font=f_sec)
    for idx, (name, tile) in enumerate(tiles.items()):
        cx = 28 + idx * 98
        cy = 104
        draw.rounded_rectangle((cx - 4, cy - 4, cx + 68, cy + 86), radius=6, fill=(32, 30, 50), outline=(71, 85, 105), width=1)
        big = tile.resize((64, 64), Image.Resampling.NEAREST)
        canvas.paste(big, (cx, cy), big)
        draw.text((cx, cy + 68), name[:12], fill=(226, 232, 240), font=f_lbl)

    # B. Furniture & Executive / Meeting / Partitions (22 pieces)
    furn_keys = [k for _, _, _, k, _ in FURNITURE_SPECS_B] + [k for _, _, _, k, _ in FURNITURE_SPECS_D]
    draw.text((28, 212), f"B. ORTHOGONAL FURNITURE, EXECUTIVE & PARTITION MODULES ({len(furn_keys)} PIECES)", fill=(134, 239, 172), font=f_sec)
    cols = 8
    for idx, name in enumerate(furn_keys):
        im = props[name]
        col = idx % cols
        row = idx // cols
        bx = 28 + col * 174
        by = 240 + row * 124
        draw.rounded_rectangle((bx, by, bx + 164, by + 114), radius=8, fill=(32, 30, 50), outline=(71, 85, 105), width=1)
        draw.rectangle((bx + 8, by + 76, bx + 156, by + 92), fill=(44, 42, 66))
        # Fit gently inside card preview if extra wide (e.g. conference_table)
        disp = im
        if disp.width > 148:
            ratio = 148 / disp.width
            disp = disp.resize((148, max(1, round(disp.height * ratio))), Image.Resampling.NEAREST)
        px = bx + (164 - disp.width) // 2
        py = by + 88 - disp.height
        canvas.paste(disp, (px, py), disp)
        draw.text((bx + 8, by + 95), f"{name[:16]} ({im.width}x{im.height})", fill=(226, 232, 240), font=f_lbl)

    # C. Micro-Narrative Clutter (15 pieces)
    prop_keys = [k for k in props.keys() if k not in furn_keys]
    draw.text((28, 632), f"C. MICRO-NARRATIVE CLUTTER, GADGETS & WALL DECOR ({len(prop_keys)} PIECES)", fill=(250, 204, 21), font=f_sec)
    for idx, name in enumerate(prop_keys):
        im = props[name]
        col = idx % 8
        row = idx // 8
        bx = 28 + col * 174
        by = 660 + row * 130
        draw.rounded_rectangle((bx, by, bx + 164, by + 118), radius=8, fill=(32, 30, 50), outline=(71, 85, 105), width=1)
        draw.rectangle((bx + 8, by + 82, bx + 156, by + 94), fill=(44, 42, 66))
        px = bx + (164 - im.width) // 2
        py = by + 90 - im.height
        canvas.paste(im, (px, py), im)
        draw.text((bx + 8, by + 98), name[:18], fill=(226, 232, 240), font=f_lbl)

    canvas.convert("RGB").save(out_path, "PNG", optimize=True)


def paste_grounded(
    canvas: Image.Image,
    sprite: Image.Image,
    cx: int,
    bottom_y: int,
    shadow_scale: float = 0.82,
    flip_x: bool = False,
) -> None:
    if flip_x:
        sprite = sprite.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    if shadow_scale > 0:
        sw = max(14, round(sprite.width * shadow_scale))
        sh = max(6, round(sw * 0.22))
        sh_layer = Image.new("RGBA", (sw + 8, sh + 8), (0, 0, 0, 0))
        sd = ImageDraw.Draw(sh_layer)
        sd.ellipse((4, 4, sw + 4, sh + 4), fill=(18, 16, 29, 98))
        sh_layer = sh_layer.filter(ImageFilter.GaussianBlur(1.3))
        canvas.alpha_composite(sh_layer, (cx - (sw + 8) // 2, bottom_y - sh // 2 - 2))
    canvas.alpha_composite(sprite, (cx - sprite.width // 2, bottom_y - sprite.height))


def render_realistic_6zone_diorama(
    tiles: dict[str, Image.Image],
    props: dict[str, Image.Image],
    out_path: Path,
) -> None:
    """
    Realistic 6-Zone Modern Office Architecture (40x21 tiles @ 32px = 1280x672 inside 1440x810):
      Top Wing (z=1..6):
        [3. Boss Private Office x=1..9] | [1. Meeting Room x=11..20] | [6. Pantry x=22..31] | [Restroom x=33..38]
      Central Spine (z=8..10):
        [5. Continuous Marble Corridor running E->W straight into Elevator Lobby x=32..38, z=8..19]
      Bottom Wing (z=11..19):
        [4. Dense Employee Cubicle Rows x=1..21] | [2. Collaborative & AI Tech Office x=22..30] | [5b. Elevator Hall x=32..38]
    """
    W, H = 1440, 810
    TS = 32
    COLS, ROWS = 40, 21  # 1280 x 672
    OX = (W - COLS * TS) // 2  # 80
    OY = 76

    canvas = Image.new("RGBA", (W, H), (17, 15, 28, 255))
    glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.ellipse((60, 24, W - 60, H - 16), fill=(35, 32, 56, 155))
    glow = glow.filter(ImageFilter.GaussianBlur(44))
    canvas = Image.alpha_composite(canvas, glow)

    # Outer structural walls only for top wing dividers & exterior perimeter (glass partitions handled as foreground sprites at z=7!)
    solid = [[False] * COLS for _ in range(ROWS)]
    for x in range(COLS):
        solid[0][x] = True
        solid[ROWS - 1][x] = True
    for z in range(ROWS):
        solid[z][0] = True
        solid[z][COLS - 1] = True

    # Vertical solid walls separating Top Rooms:
    for z in range(1, 8):
        solid[z][10] = True  # Boss Office | Meeting Room
        solid[z][21] = True  # Meeting Room | Pantry
        solid[z][32] = True  # Pantry | Restroom

    # Restroom south divider (solid wall + door opening x=36..37)
    for x in range(32, 39):
        solid[7][x] = True
    solid[7][36] = False
    solid[7][37] = False

    # Corridor-to-Elevator Lobby upper framing wall column at x=31, z=11..12? Keep Lobby completely open to corridor z=8..10!
    # Structural pillar between Bottom Cubicles & Tech Office at x=21, z=11..19 (with wide open doorway z=14..16)
    for z in range(11, 20):
        solid[z][21] = True
    solid[14][21] = False
    solid[15][21] = False
    solid[16][21] = False

    # Pillar dividing Tech Office & Elevator Lobby at x=31, z=11..19 (wide doorway z=14..16)
    for z in range(11, 20):
        solid[z][31] = True
    solid[14][31] = False
    solid[15][31] = False
    solid[16][31] = False

    # Soft exterior diorama drop shadow
    d_shadow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    dsd = ImageDraw.Draw(d_shadow)
    dsd.rounded_rectangle((OX - 10, OY - 8, OX + COLS * TS + 10, OY + ROWS * TS + 14), radius=16, fill=(6, 5, 12, 215))
    d_shadow = d_shadow.filter(ImageFilter.GaussianBlur(14))
    canvas = Image.alpha_composite(canvas, d_shadow)

    floor_layer = Image.new("RGBA", (COLS * TS, ROWS * TS), (0, 0, 0, 0))
    for z in range(ROWS):
        for x in range(COLS):
            if solid[z][x]:
                continue

            if 1 <= x <= 9 and 1 <= z <= 7:
                # 3. Boss Private Office
                tname = "woven_rug" if (2 <= x <= 3 and 5 <= z <= 6) else "walnut_boss"
            elif 11 <= x <= 20 and 1 <= z <= 7:
                # 1. Meeting Room
                tname = "carpet_meeting"
            elif 22 <= x <= 31 and 1 <= z <= 7:
                # 6. Pantry
                tname = "woven_rug" if (28 <= x <= 30 and 4 <= z <= 5) else "parquet_pantry"
            elif 33 <= x <= 38 and 1 <= z <= 6:
                # Compact Restroom Alcove
                tname = "bath_floor"
            elif 8 <= z <= 10 and 1 <= x <= 38:
                # 5. Central Corridor -> Elevator Hallway
                tname = "marble_lobby"
            elif 32 <= x <= 38 and 11 <= z <= 19:
                # 5b. Elevator Lobby
                tname = "hazard_stripe" if (34 <= x <= 36 and z in (12, 13)) else "marble_lobby"
            elif 22 <= x <= 30 and 11 <= z <= 14:
                # 2a. Collaborative & IT AI Server Pod
                tname = "server_floor"
            elif 22 <= x <= 30 and 15 <= z <= 19:
                # 2b. Open Collaborative Team Zone
                tname = "carpet_walk"
            else:
                # 4. Dense Aligned Employee Cubicle Hall
                is_aisle = z in (11, 15, 19) or x in (1, 4, 5, 19, 20)
                tname = "carpet_walk" if is_aisle else "carpet_main"

            floor_layer.paste(tiles[tname], (x * TS, z * TS))

    # Room-specific atmospheric lighting tints for sharp Color Script distinction
    tint = Image.new("RGBA", floor_layer.size, (0, 0, 0, 0))
    td = ImageDraw.Draw(tint)
    # Boss office warm mahogany amber glow
    td.rectangle((1 * TS, 1 * TS, 10 * TS, 8 * TS), fill=(180, 110, 50, 18))
    # Pantry sunny breakroom warmth
    td.rectangle((22 * TS, 1 * TS, 32 * TS, 8 * TS), fill=(254, 215, 102, 22))
    # Server/AI pod dark high-contrast cool tint
    td.rectangle((22 * TS, 11 * TS, 31 * TS, 15 * TS), fill=(10, 26, 36, 52))
    # Glass partition sill strip along z=7.6 separating top rooms cleanly from central corridor
    td.rectangle((1 * TS, 7 * TS + 20, 10 * TS, 7 * TS + 28), fill=(48, 54, 78, 220))
    td.rectangle((11 * TS, 7 * TS + 20, 21 * TS, 7 * TS + 28), fill=(48, 54, 78, 220))
    td.rectangle((22 * TS, 7 * TS + 20, 32 * TS, 7 * TS + 28), fill=(48, 54, 78, 220))
    # Subtle floor trim separating corridor (z=10) from bottom office wing (z=11)
    td.rectangle((1 * TS, 10 * TS + 26, 31 * TS, 11 * TS + 2), fill=(72, 80, 108, 130))
    floor_layer = Image.alpha_composite(floor_layer, tint)

    # Front-facing architectural wall faces directly below solid top walls
    for z in range(ROWS - 1):
        for x in range(COLS):
            if solid[z][x] and not solid[z + 1][x]:
                if 33 <= x <= 38 and z == 0:
                    wname = "wall_restroom"
                elif 22 <= x <= 30 and z == 10:
                    wname = "wall_server"
                else:
                    wname = "wall_drywall"
                floor_layer.paste(tiles[wname], (x * TS, (z + 1) * TS))

    # Restroom corridor doorway front wall face along z=8 below solid[7][x]
    for x in range(32, 39):
        if solid[7][x]:
            floor_layer.paste(tiles["wall_drywall"], (x * TS, 8 * TS))

    # Ambient occlusion shadows along walls & corridor edges
    ao = Image.new("RGBA", floor_layer.size, (0, 0, 0, 0))
    aod = ImageDraw.Draw(ao)
    for z in range(ROWS):
        for x in range(COLS):
            if solid[z][x]:
                if z + 2 < ROWS and not solid[z + 1][x] and not solid[z + 2][x]:
                    aod.rectangle((x * TS, (z + 2) * TS, (x + 1) * TS, (z + 2) * TS + 7), fill=(18, 16, 29, 46))
                if x + 1 < COLS and not solid[z][x + 1]:
                    aod.rectangle(((x + 1) * TS, z * TS, (x + 1) * TS + 5, (z + 1) * TS), fill=(18, 16, 29, 36))
    floor_layer = Image.alpha_composite(floor_layer, ao)

    # Beveled cutaway Wall Roof Caps
    for z in range(ROWS):
        for x in range(COLS):
            if not solid[z][x]:
                continue
            floor_layer.paste(tiles["wall_cap"], (x * TS, z * TS))
            wd = ImageDraw.Draw(floor_layer)
            px, py = x * TS, z * TS
            if z > 0 and not solid[z - 1][x]:
                wd.line((px, py, px + TS - 1, py), fill=(76, 86, 120, 255), width=2)
            if z + 1 < ROWS and not solid[z + 1][x]:
                wd.line((px, py + TS - 2, px + TS - 1, py + TS - 2), fill=(18, 16, 29, 255), width=2)
            if x > 0 and not solid[z][x - 1]:
                wd.line((px, py, px, py + TS - 1), fill=(70, 80, 114, 255), width=2)
            if x + 1 < COLS and not solid[z][x + 1]:
                wd.line((px + TS - 2, py, px + TS - 2, py + TS - 1), fill=(24, 22, 38, 255), width=2)

    # Rounded outer cutaway mask + crisp subtle frame
    mask = Image.new("L", floor_layer.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, floor_layer.width, floor_layer.height), radius=14, fill=255)
    canvas.paste(floor_layer, (OX, OY), mask)
    ImageDraw.Draw(canvas).rounded_rectangle(
        (OX, OY, OX + COLS * TS, OY + ROWS * TS), radius=14, outline=(76, 86, 118, 235), width=2
    )

    def pt(tx: float, tz: float) -> tuple[int, int]:
        return (round(OX + tx * TS), round(OY + tz * TS))

    draw_list: list[tuple[float, Image.Image, int, int, float, bool]] = []

    def add(z_order: float, spr: Image.Image, tx: float, tz: float, shadow: float = 0.8, flip: bool = False):
        sx, sy = pt(tx, tz)
        draw_list.append((z_order, spr, sx, sy, shadow, flip))

    # ================= 3. BOSS PRIVATE OFFICE (x=1..9, z=1..7) =================
    add(2.0, props["wall_clock"], 2.3, 2.0, 0.0)
    add(3.3, props["boss_bookcase"], 5.4, 3.35, 0.85)
    add(3.2, props["plant_snake"], 8.7, 3.25, 0.72)
    add(4.9, props["boss_desk"], 5.4, 4.95, 0.88)
    add(6.2, props["leather_sofa"], 2.5, 6.15, 0.86)
    add(6.3, props["side_table"], 4.4, 6.25, 0.75)
    add(6.3, props["plant_monstera"], 8.9, 6.35, 0.76)

    # Flush Glass Partition + Office Door separating Boss Office from Corridor (x=1..10, z=7.95)
    for gx in (1.72, 3.16, 4.60, 6.04, 9.25):
        add(7.9, props["glass_wall"], gx, 7.95, 0.0)
    add(7.95, props["office_door"], 7.62, 7.95, 0.0)

    # ================= 1. MEETING ROOM (x=11..20, z=1..7) =================
    add(2.5, props["wall_screen"], 15.6, 2.52, 0.0)
    add(3.2, props["plant_monstera"], 11.9, 3.3, 0.74)
    add(3.3, props["whiteboard"], 19.3, 3.4, 0.82)
    add(5.3, props["conference_table"], 15.6, 5.35, 0.9)

    # Flush Glass Partition + Office Door separating Meeting Room from Corridor (x=11..21)
    for gx in (11.72, 13.16, 16.22, 17.66, 19.10, 20.28):
        add(7.9, props["glass_wall"], gx, 7.95, 0.0)
    add(7.95, props["office_door"], 14.68, 7.95, 0.0)

    # ================= 6. PANTRY (x=22..31, z=1..7) =================
    add(2.0, props["wall_corkboard"], 25.0, 2.02, 0.0)
    add(2.0, props["wall_clock"], 29.2, 2.02, 0.0)
    # Continuous flush kitchen wall: fridge + coffee bar + microwave counter side-by-side!
    add(3.3, props["retro_fridge"], 23.2, 3.35, 0.82)
    add(3.3, props["coffee_bar"], 24.85, 3.32, 0.86)
    add(3.3, props["pantry_microwave"], 27.25, 3.32, 0.86)
    add(3.3, props["plant_monstera"], 30.8, 3.35, 0.76)
    add(5.5, props["dining_table"], 29.2, 5.6, 0.82)
    add(6.3, props["water_cooler"], 23.0, 6.35, 0.76)
    add(6.4, props["trash_bin"], 24.0, 6.4, 0.68)
    # Flush Glass Partition + doorway to corridor (x=22..32)
    for gx in (22.72, 24.16, 27.22, 28.66, 30.10, 31.28):
        add(7.9, props["glass_wall"], gx, 7.95, 0.0)
    add(7.95, props["office_door"], 25.68, 7.95, 0.0)

    # ================= COMPACT RESTROOM ALCOVE (x=33..38, z=1..7) =================
    add(3.4, props["toilet_stall"], 33.9, 3.45, 0.82)
    add(3.4, props["toilet_stall"], 35.4, 3.45, 0.82)
    add(3.0, props["sink_mirror"], 37.6, 3.08, 0.72)
    add(5.9, props["wet_floor_sign"], 34.4, 6.0, 0.72)
    add(6.0, props["trash_bin"], 33.4, 6.1, 0.68)

    # ================= 5. CORRIDOR -> ELEVATOR LOBBY (z=8..19) =================
    add(9.0, props["wall_corkboard"], 34.2, 9.0, 0.0)
    add(9.2, props["plant_snake"], 32.2, 9.5, 0.72)
    add(11.3, props["elevator_doors"], 35.5, 11.4, 0.9)
    add(11.4, props["plant_snake"], 33.3, 11.45, 0.74)
    add(11.4, props["plant_monstera"], 37.7, 11.45, 0.74)
    add(18.0, props["fabric_sofa"], 35.6, 18.1, 0.86)
    add(18.1, props["side_table"], 33.4, 18.2, 0.76)
    add(18.1, props["trash_bin"], 37.7, 18.2, 0.68)

    # ================= 4. DENSE ALIGNED EMPLOYEE DESK ROWS (x=1..20, z=11..19) =================
    # Left utility & print wall bay (x=2.2..3.6)
    add(12.8, props["filing_bookshelf"], 2.3, 12.9, 0.86)
    add(15.2, props["printer"], 2.3, 15.3, 0.8)
    add(16.7, props["archive_box"], 2.1, 16.8, 0.72)
    add(16.8, props["trash_bin"], 3.1, 16.85, 0.65)
    add(18.8, props["plant_monstera"], 2.2, 18.9, 0.76)
    add(15.6, props["floor_papers"], 3.8, 15.6, 0.0)

    # Tightly Aligned Row 1 (5 desks snapped flush side-by-side behind continuous cubicle dividers!)
    row1_x = [7.0, 8.85, 10.70, 12.55, 14.40]
    row1_desks = ["desk_coder", "desk_overworked", "desk_cozy", "desk_coder", "desk_overworked"]
    for dx, dkey in zip(row1_x, row1_desks):
        add(12.6, props["cubicle_divider"], dx, 12.68, 0.0)
        add(13.8, props[dkey], dx, 13.85, 0.86)
    add(13.9, props["trash_bin"], 16.0, 13.9, 0.68)
    add(13.8, props["plant_snake"], 18.8, 13.9, 0.72)

    # Tightly Aligned Row 2 (5 desks snapped flush side-by-side behind continuous cubicle dividers!)
    row2_desks = ["desk_cozy", "desk_coder", "desk_overworked", "desk_cozy", "desk_coder"]
    for dx, dkey in zip(row1_x, row2_desks):
        add(16.7, props["cubicle_divider"], dx, 16.75, 0.0)
        add(17.9, props[dkey], dx, 17.95, 0.86)
    add(18.0, props["trash_bin"], 16.0, 18.0, 0.68)
    add(18.0, props["archive_box"], 17.2, 18.05, 0.72)
    add(15.5, props["clipboard"], 11.4, 15.5, 0.0)
    add(15.6, props["floor_papers"], 13.8, 15.6, 0.0)

    # ================= 2. COLLABORATIVE OFFICE & AI TECH ZONE (x=22..30, z=11..19) =================
    # Tech Server Bay (top half)
    add(12.6, props["server_rack"], 23.2, 12.65, 0.82)
    add(12.6, props["server_rack"], 24.6, 12.65, 0.82)
    add(12.6, props["server_rack"], 26.0, 12.65, 0.82)
    add(11.9, props["power_breaker"], 27.6, 11.95, 0.0)
    add(13.5, props["desk_pro_ai"], 29.4, 13.6, 0.88)
    # Agile Huddle / Lounge (bottom half)
    add(16.8, props["whiteboard"], 23.8, 16.9, 0.82)
    add(17.4, props["dining_table"], 27.3, 17.5, 0.82)
    add(18.9, props["fabric_sofa"], 24.0, 19.0, 0.86)
    add(18.8, props["plant_monstera"], 29.9, 18.9, 0.76)

    # ================= CHARACTERS (Grounded & To-Scale) =================
    def load_char(name: str, h_px: int = 52) -> Image.Image:
        im = Image.open(CHARS_DIR / f"{name}.png").convert("RGBA")
        nw = max(1, round(im.width * (h_px / im.height)))
        return im.resize((nw, h_px), Image.Resampling.NEAREST)

    add(5.3, load_char("px_boss_human", 58), 7.2, 5.3, 0.8, True)
    add(5.8, load_char("px_veteran", 52), 27.0, 5.8, 0.78, True)
    add(9.8, load_char("px_intern", 52), 29.8, 9.8, 0.78, False)
    add(15.2, load_char("px_workaholic", 52), 9.6, 15.2, 0.78, False)
    add(14.3, load_char("px_prompter", 52), 27.8, 14.3, 0.78, True)

    draw_list.sort(key=lambda item: item[0])
    for _, spr, sx, sy, sh_scale, flip in draw_list:
        paste_grounded(canvas, spr, sx, sy, sh_scale, flip)

    # ================= SLEEK ZONE CALLOUT BADGES & TRANSLUCENT CORNER HUD =================
    hud = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    hd = ImageDraw.Draw(hud)
    f_hud = load_font(13)
    f_sm = load_font(11)
    f_tag = load_font(11)

    zone_tags = [
        (1.3, 0.18, "3 · 老板独立办公室"),
        (11.3, 0.18, "1 · 会议室"),
        (22.3, 0.18, "6 · 茶水间"),
        (33.3, 0.18, "洗手间"),
        (1.4, 8.28, "5 · 楼道 → 通往电梯"),
        (32.5, 8.28, "电梯大堂"),
        (1.4, 20.15, "4 · 员工成排工位区"),
        (22.3, 20.15, "2 · 办公区（AI 算力 & 协作）"),
    ]
    for tx, tz, label in zone_tags:
        bx, by = pt(tx, tz)
        tw = len(label) * 10 + 18
        hd.rounded_rectangle((bx, by, bx + tw, by + 20), radius=5, fill=(18, 16, 30, 225), outline=(148, 163, 184, 185), width=1)
        hd.text((bx + 8, by + 3), label, fill=(254, 240, 138), font=f_tag)

    # Minimal corner HUD bars
    hd.rounded_rectangle((18, 14, 304, 56), radius=8, fill=(22, 20, 38, 215), outline=(92, 106, 144, 215), width=2)
    hd.text((30, 21), "17:57   |   KPI 42%   |   Token 1850", fill=(248, 250, 252), font=f_hud)
    hd.rounded_rectangle((30, 42, 290, 48), radius=3, fill=(38, 43, 68, 255))
    hd.rounded_rectangle((30, 42, 138, 48), radius=3, fill=(244, 63, 94, 255))

    hd.rounded_rectangle((W - 236, 14, W - 18, 52), radius=8, fill=(22, 20, 38, 215), outline=(92, 106, 144, 215), width=2)
    hd.text((W - 222, 23), "摸鱼期 · 距 18:00 剩 02:34", fill=(134, 239, 172), font=f_hud)

    for i in range(4):
        sx = W - 252 + i * 58
        sy = H - 54
        hd.rounded_rectangle((sx, sy, sx + 48, sy + 42), radius=7, fill=(22, 20, 38, 220), outline=(100, 116, 139, 220), width=2)
        hd.text((sx + 34, sy + 26), ["1", "2", "3", "E"][i], fill=(250, 204, 21), font=f_sm)

    hd.rounded_rectangle((18, H - 46, 452, H - 14), radius=7, fill=(22, 20, 38, 215), outline=(92, 106, 144, 215), width=2)
    hd.text((30, H - 36), "6 区真实写字楼动线 · 玻璃隔断 · 连排工位 · 51 件可复用模块拼装", fill=(226, 232, 240), font=f_sm)

    canvas = Image.alpha_composite(canvas, hud)
    canvas.convert("RGB").save(out_path, "PNG", optimize=True)


def main() -> None:
    TILES_DIR.mkdir(parents=True, exist_ok=True)
    PROPS_DIR.mkdir(parents=True, exist_ok=True)

    sheet_a = Image.open(SHEET_A_PATH)
    sheet_b = Image.open(SHEET_B_PATH)
    sheet_c = Image.open(SHEET_C_PATH)
    sheet_d = Image.open(SHEET_D_PATH)

    raw_tiles = cut_tiles(sheet_a, sheet_d)
    raw_props = cut_props(sheet_b, sheet_c, sheet_d)
    chars = [Image.open(p).convert("RGBA") for p in sorted(CHARS_DIR.glob("px_*.png"))]

    tiles, props = palettise_kit(raw_tiles, raw_props, chars)

    total_bytes = 0
    for name, im in tiles.items():
        p = TILES_DIR / f"tile_{name}.png"
        im.save(p, "PNG", optimize=True)
        total_bytes += p.stat().st_size
    for name, im in props.items():
        p = PROPS_DIR / f"prop_{name}.png"
        im.save(p, "PNG", optimize=True)
        total_bytes += p.stat().st_size

    overview_path = BRAIN_DIR / "kit_sheet_overview.png"
    mockup_path = BRAIN_DIR / "kit_diorama_v2_realistic.png"
    render_overview(tiles, props, overview_path)
    render_realistic_6zone_diorama(tiles, props, mockup_path)

    print(f"Cut + Scaled + Palettised {len(tiles)} tiles and {len(props)} props.")
    print(f"Total modular kit size: {total_bytes / 1024:.1f} KB")
    print(f"Overview: {overview_path}")
    print(f"MockupV2: {mockup_path}")


if __name__ == "__main__":
    main()
