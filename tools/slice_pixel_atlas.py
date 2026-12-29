"""Deterministic slicer & edge flood-fill alpha cutout for 32-bit HD pixel sprites."""

from collections import deque
from pathlib import Path
from PIL import Image

BRAIN_DIR = Path(
    r"C:\Users\76335\.gemini\antigravity\brain\90f9baca-2bbc-47e6-a103-c4b057efb98d"
)
OUT_DIR = Path(
    r"C:\Users\76335\.gemini\antigravity\scratch\fake-it-till-six\public\assets\pixel"
)

CHARS_SRC = BRAIN_DIR / "raw_pixel_chars_1798522370479.jpg"
PROPS_SRC = BRAIN_DIR / "raw_pixel_props_1798522367384.jpg"


def is_bg_white(r: int, g: int, b: int) -> bool:
    hi = max(r, g, b)
    lo = min(r, g, b)
    return lo >= 224 and (hi - lo) <= 28


def cutout_pixel_cell(cell: Image.Image, target_height: int) -> Image.Image:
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

    # Crisp 1px outer dark fringe cleanup so white never halos on dark tiles
    fringe: list[tuple[int, int, tuple[int, int, int, int]]] = []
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
                if mean > 175 and (max(r, g, b) - min(r, g, b)) < 32:
                    fringe.append((x, y, (0, 0, 0, 0)))

    for x, y, val in fringe:
        px[x, y] = val

    bbox = rgba.getbbox()
    if bbox:
        rgba = rgba.crop((max(0, bbox[0] - 2), max(0, bbox[1] - 2), min(w, bbox[2] + 2), min(h, bbox[3] + 2)))

    if rgba.height > 0:
        scale = target_height / rgba.height
        new_w = max(1, round(rgba.width * scale))
        rgba = rgba.resize((new_w, target_height), Image.Resampling.NEAREST)

    return rgba


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    total_bytes = 0

    chars = Image.open(CHARS_SRC)
    cw, ch = chars.size
    char_names = [
        "px_intern",
        "px_veteran",
        "px_workaholic",
        "px_prompter",
        "px_boss_human",
        "px_boss_ai",
    ]
    for idx, name in enumerate(char_names):
        col = idx % 3
        row = idx // 3
        cell = chars.crop(
            (round(col * cw / 3), round(row * ch / 2), round((col + 1) * cw / 3), round((row + 1) * ch / 2))
        )
        out = cutout_pixel_cell(cell, target_height=84)
        dest = OUT_DIR / f"{name}.png"
        out.save(dest, "PNG", optimize=True)
        sz = dest.stat().st_size
        total_bytes += sz
        print(f"Saved {dest.name}: {out.size} ({sz} bytes)")

    props = Image.open(PROPS_SRC)
    pw, ph = props.size
    prop_specs: list[tuple[str, int]] = [
        ("prop_desk", 72),
        ("prop_toilet_stall", 76),
        ("prop_sink", 68),
        ("prop_coffee", 64),
        ("prop_fridge", 72),
        ("prop_cooler", 68),
        ("prop_printer", 68),
        ("prop_server_rack", 78),
        ("prop_pro_desk", 74),
        ("prop_breaker", 68),
        ("prop_whiteboard", 68),
        ("prop_sofa", 64),
    ]
    for idx, (name, th) in enumerate(prop_specs):
        col = idx % 4
        row = idx // 4
        cell = props.crop(
            (round(col * pw / 4), round(row * ph / 3), round((col + 1) * pw / 4), round((row + 1) * ph / 3))
        )
        out = cutout_pixel_cell(cell, target_height=th)
        dest = OUT_DIR / f"{name}.png"
        out.save(dest, "PNG", optimize=True)
        sz = dest.stat().st_size
        total_bytes += sz
        print(f"Saved {dest.name}: {out.size} ({sz} bytes)")

    print(f"Total HD pixel atlas size: {total_bytes / 1024:.1f} KB")


if __name__ == "__main__":
    main()
