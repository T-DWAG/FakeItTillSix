"""Generate the shared 256x256 flat color palette PNG for Low-Poly Blender assets."""

from pathlib import Path
import struct
import zlib

# 8x8 swatches (each swatch is 32x32 pixels => 256x256 PNG)
SWATCHES = [
    # Row 0: Office Neutrals & Walls
    "#f8fafc", "#e2e8f0", "#cbd5e1", "#94a3b8", "#64748b", "#475569", "#334155", "#1e293b",
    # Row 1: Wood, Desk, Warm Skin
    "#fef3c7", "#fde68a", "#fcd34d", "#f59e0b", "#d97706", "#b45309", "#92400e", "#78350f",
    # Row 2: Token Greens & Heal
    "#dcfce7", "#bbf7d0", "#86efac", "#4ade80", "#22c55e", "#16a34a", "#15803d", "#14b8a6",
    # Row 3: Red Heat, 429 Alarm, Sabotage
    "#fee2e2", "#fecaca", "#fca5a5", "#f87171", "#ef4444", "#dc2626", "#be123c", "#881337",
    # Row 4: Corporate Blues & Tech Screens
    "#e0f2fe", "#bae6fd", "#7dd3fc", "#38bdf8", "#0ea5e9", "#3b82f6", "#2563eb", "#1d4ed8",
    # Row 5: Purples, Pinks, Milk Tea & Accessories
    "#f3e8ff", "#d8b4fe", "#c084fc", "#a855f7", "#ec4899", "#f472b6", "#fb7185", "#fb923c",
    # Row 6: Gold Pro Key, Wet Floor, Smile Mask
    "#fef9c3", "#fef08a", "#fde047", "#facc15", "#eab308", "#f97316", "#06b6d4", "#10b981",
    # Row 7: Skin Tones & Dark Iron Pots
    "#ffedd5", "#fed7aa", "#fdba74", "#d6a47c", "#8d5524", "#27272a", "#18181b", "#09090b",
]


def hex_to_rgb(h: str) -> tuple[int, int, int]:
    h = h.lstrip("#")
    return int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)


def make_chunk(chunk_type: bytes, data: bytes) -> bytes:
    crc = zlib.crc32(chunk_type + data) & 0xFFFFFFFF
    return struct.pack(">I", len(data)) + chunk_type + data + struct.pack(">I", crc)


def write_palette_png(out_path: Path) -> None:
    width = height = 256
    swatch_px = 32
    rows = bytearray()
    for y in range(height):
        rows.append(0)  # PNG filter type 0 (None)
        sy = y // swatch_px
        for x in range(width):
            sx = x // swatch_px
            r, g, b = hex_to_rgb(SWATCHES[sy * 8 + sx])
            rows.extend((r, g, b))

    ihdr = struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0)
    png = bytearray(b"\x89PNG\r\n\x1a\n")
    png.extend(make_chunk(b"IHDR", ihdr))
    png.extend(make_chunk(b"IDAT", zlib.compress(bytes(rows), level=9)))
    png.extend(make_chunk(b"IEND", b""))

    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_bytes(bytes(png))
    print(f"Generated shared 256x256 palette: {out_path} ({len(png)} bytes)")


if __name__ == "__main__":
    root = Path(__file__).resolve().parent.parent
    write_palette_png(root / "public" / "assets" / "palette.png")
