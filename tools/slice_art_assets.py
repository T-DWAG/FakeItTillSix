"""Deterministic slicer & edge flood-fill alpha cutout tool for ONI x GGD 2D assets."""

from collections import deque
from pathlib import Path
from PIL import Image

BRAIN_DIR = Path(
    r"C:\Users\76335\.gemini\antigravity\brain\90f9baca-2bbc-47e6-a103-c4b057efb98d"
)
OUT_DIR = Path(
    r"C:\Users\76335\.gemini\antigravity\scratch\fake-it-till-six\public\assets\art"
)

MAP_SRC = BRAIN_DIR / "raw_office_map_1798514080172.jpg"
LOBBY_SRC = BRAIN_DIR / "raw_lobby_bg_1798514077581.jpg"
CHARS_SRC = BRAIN_DIR / "raw_chars_sheet_1798514085185.jpg"
ICONS_SRC = BRAIN_DIR / "raw_icons_sheet_1798514078341.jpg"


def is_bg_white(r: int, g: int, b: int) -> bool:
    hi = max(r, g, b)
    lo = min(r, g, b)
    return lo >= 224 and (hi - lo) <= 28


def cutout_white_bg_cell(cell: Image.Image, target_height: int | None = None) -> Image.Image:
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
        r, g, b, _a = px[cx, cy]
        if not is_bg_white(r, g, b):
            continue
        visited[cy][cx] = True
        px[cx, cy] = (0, 0, 0, 0)
        q.append((cx + 1, cy))
        q.append((cx - 1, cy))
        q.append((cx, cy + 1))
        q.append((cx, cy - 1))

    # Smooth 1px outer fringe so JPEG anti-aliased white pixels don't halo
    fringe_updates: list[tuple[int, int, tuple[int, int, int, int]]] = []
    for y in range(1, h - 1):
        for x in range(1, w - 1):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            touches_transparent = (
                px[x - 1, y][3] == 0
                or px[x + 1, y][3] == 0
                or px[x, y - 1][3] == 0
                or px[x, y + 1][3] == 0
            )
            if touches_transparent:
                mean = (r + g + b) / 3.0
                if mean > 175 and (max(r, g, b) - min(r, g, b)) < 32:
                    new_a = max(0, min(255, int((230 - mean) * 3.5)))
                    fringe_updates.append((x, y, (24, 28, 36, new_a)))

    for x, y, val in fringe_updates:
        px[x, y] = val

    bbox = rgba.getbbox()
    if bbox:
        pad = 6
        x0 = max(0, bbox[0] - pad)
        y0 = max(0, bbox[1] - pad)
        x1 = min(w, bbox[2] + pad)
        y1 = min(h, bbox[3] + pad)
        rgba = rgba.crop((x0, y0, x1, y1))

    if target_height is not None and rgba.height > 0:
        scale = target_height / rgba.height
        new_w = max(1, round(rgba.width * scale))
        rgba = rgba.resize((new_w, target_height), Image.Resampling.LANCZOS)

    return rgba


def save_backdrop(src: Path, dest: Path, max_width: int = 1600) -> tuple[int, int]:
    img = Image.open(src).convert("RGB")
    if img.width > max_width:
        new_h = round(img.height * (max_width / img.width))
        img = img.resize((max_width, new_h), Image.Resampling.LANCZOS)
    img.save(dest, "PNG", optimize=True)
    return img.size


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    map_size = save_backdrop(MAP_SRC, OUT_DIR / "office_map_bg.png", 1600)
    lobby_size = save_backdrop(LOBBY_SRC, OUT_DIR / "lobby_bg.png", 1600)
    print(f"Saved office_map_bg.png {map_size}, lobby_bg.png {lobby_size}")

    chars_img = Image.open(CHARS_SRC)
    cw, ch = chars_img.size
    char_names = [
        "char_intern",
        "char_veteran",
        "char_workaholic",
        "char_prompter",
        "boss_human",
        "boss_ai",
    ]
    for idx, name in enumerate(char_names):
        col = idx % 3
        row = idx // 3
        cell = chars_img.crop(
            (round(col * cw / 3), round(row * ch / 2), round((col + 1) * cw / 3), round((row + 1) * ch / 2))
        )
        out = cutout_white_bg_cell(cell, target_height=280)
        out_path = OUT_DIR / f"{name}.png"
        out.save(out_path, "PNG", optimize=True)
        print(f"Saved {out_path.name}: {out.size}")

    icons_img = Image.open(ICONS_SRC)
    iw, ih = icons_img.size
    icon_names = [
        "icon_smile_mask",
        "icon_pot_v18",
        "icon_token_std",
        "icon_coffee_cup",
        "icon_wet_floor_sign",
        "icon_toilet_lock",
        "icon_action_interact",
        "icon_elevator_close",
    ]
    for idx, name in enumerate(icon_names):
        col = idx % 4
        row = idx // 4
        cell = icons_img.crop(
            (round(col * iw / 4), round(row * ih / 2), round((col + 1) * iw / 4), round((row + 1) * ih / 2))
        )
        out = cutout_white_bg_cell(cell, target_height=160)
        out_path = OUT_DIR / f"{name}.png"
        out.save(out_path, "PNG", optimize=True)
        print(f"Saved {out_path.name}: {out.size}")


if __name__ == "__main__":
    main()
