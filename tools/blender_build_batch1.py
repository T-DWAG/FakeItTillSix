"""
Fake It Till Six (《演到六点！》) — Procedural Low-Poly Batch 1 Builder
======================================================================

Builds the 6 Batch 1 source collections inside Blender using the shared
256x256 palette (`public/assets/palette.png`), strictly adhering to:
  - 1 Blender unit = 1m, scale applied (1, 1, 1), bottom-center origin (0, 0, 0)
  - Front faces toward -Y (exports to +Z with glTF export_yup=True)
  - Budgets: char_worker <= 1500 tris (+ 4 Empty sockets), props <= 500 tris
"""

import argparse
import math
import sys
from pathlib import Path

try:
    import bpy
    import bmesh
    from mathutils import Euler, Matrix, Vector
except ImportError:
    print("This script must be run inside Blender.")
    sys.exit(1)


# Swatch lookup matching tools/generate_palette.py (8 columns x 8 rows)
SWATCH = {
    "white": (0, 0),
    "slate_100": (1, 0),
    "slate_300": (2, 0),
    "slate_400": (3, 0),
    "slate_500": (4, 0),
    "slate_600": (5, 0),
    "slate_700": (6, 0),
    "slate_800": (7, 0),
    "cream": (0, 1),
    "amber": (3, 1),
    "wood": (5, 1),
    "dark_wood": (7, 1),
    "mint": (1, 2),
    "token_bright": (3, 2),
    "token_green": (4, 2),
    "token_dark": (5, 2),
    "red": (4, 3),
    "crimson": (5, 3),
    "sky": (3, 4),
    "screen_blue": (5, 4),
    "deep_blue": (6, 4),
    "cheek_pink": (5, 5),
    "mask_yellow": (1, 6),
    "yellow": (2, 6),
    "bright_yellow": (3, 6),
    "gold": (4, 6),
    "cyan": (6, 6),
    "skin": (1, 7),
    "hair_brown": (4, 7),
    "iron_dark": (5, 7),
    "iron_black": (6, 7),
    "black": (7, 7),
}


def parse_args() -> argparse.Namespace:
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1 :]
    else:
        argv = []
    parser = argparse.ArgumentParser()
    parser.add_argument("--palette", default="public/assets/palette.png")
    parser.add_argument("--save-blend", default="assets_source/batch1_source.blend")
    return parser.parse_args(argv)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def create_shared_material(palette_path: Path):
    mat = bpy.data.materials.new("Mat_SharedPalette")
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    nodes.clear()

    out = nodes.new("ShaderNodeOutputMaterial")
    bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = 0.72
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.22

    tex = nodes.new("ShaderNodeTexImage")
    tex.image = bpy.data.images.load(str(palette_path.resolve()))
    tex.image.pack()
    tex.interpolation = "Closest"

    links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def paint_bmesh_swatch(bm: bmesh.types.BMesh, faces, swatch_name: str):
    col, row = SWATCH[swatch_name]
    u = (col + 0.5) / 8.0
    v = 1.0 - (row + 0.5) / 8.0
    uv_layer = bm.loops.layers.uv.verify()
    for f in faces:
        f.smooth = False
        for loop in f.loops:
            loop[uv_layer].uv = (u, v)


def add_box(bm: bmesh.types.BMesh, size, center, swatch_name: str, rot_euler=(0.0, 0.0, 0.0)):
    sx, sy, sz = size
    cx, cy, cz = center
    res = bmesh.ops.create_cube(bm, size=1.0)
    verts = res["verts"]
    mat_rot = Euler(rot_euler, "XYZ").to_matrix().to_4x4()
    mat_scale = Matrix.Diagonal((sx, sy, sz, 1.0))
    mat_trans = Matrix.Translation((cx, cy, cz))
    bmesh.ops.transform(bm, matrix=mat_trans @ mat_rot @ mat_scale, verts=verts)
    faces = {f for v in verts for f in v.link_faces}
    paint_bmesh_swatch(bm, faces, swatch_name)
    return verts


def add_cyl(
    bm: bmesh.types.BMesh,
    radius: float,
    depth: float,
    segments: int,
    center,
    swatch_name: str,
    rot_euler=(0.0, 0.0, 0.0),
    radius2: float | None = None,
):
    r2 = radius if radius2 is None else radius2
    res = bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=False,
        segments=segments,
        radius1=radius,
        radius2=r2,
        depth=depth,
    )
    verts = res["verts"]
    mat_rot = Euler(rot_euler, "XYZ").to_matrix().to_4x4()
    mat_trans = Matrix.Translation(center)
    bmesh.ops.transform(bm, matrix=mat_trans @ mat_rot, verts=verts)
    faces = {f for v in verts for f in v.link_faces}
    paint_bmesh_swatch(bm, faces, swatch_name)
    return verts


def add_sphere(bm: bmesh.types.BMesh, radius: float, center, swatch_name: str, u_seg=10, v_seg=6, scale=(1.0, 1.0, 1.0)):
    res = bmesh.ops.create_uvsphere(bm, u_segments=u_seg, v_segments=v_seg, radius=radius)
    verts = res["verts"]
    mat_scale = Matrix.Diagonal((scale[0], scale[1], scale[2], 1.0))
    mat_trans = Matrix.Translation(center)
    bmesh.ops.transform(bm, matrix=mat_trans @ mat_scale, verts=verts)
    faces = {f for v in verts for f in v.link_faces}
    paint_bmesh_swatch(bm, faces, swatch_name)
    return verts


def finalize_mesh(col, name: str, bm: bmesh.types.BMesh, mat, parent=None):
    mesh = bpy.data.meshes.new(name)
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(mat)
    col.objects.link(obj)
    if parent is not None:
        obj.parent = parent
    return obj


def make_collection(name: str):
    col = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(col)
    return col


def add_socket(col, name: str, location, parent):
    emp = bpy.data.objects.new(name, None)
    emp.empty_display_type = "PLAIN_AXES"
    emp.empty_display_size = 0.14
    emp.location = Vector(location)
    emp.parent = parent
    col.objects.link(emp)
    return emp


def build_char_worker(mat):
    """Q-version Low-Poly worker (1.40m tall, origin bottom-center, facing -Y, <= 1500 tris)."""
    col = make_collection("export_char_worker")
    bm = bmesh.new()

    # Shoes
    add_box(bm, (0.14, 0.22, 0.10), (-0.11, -0.02, 0.05), "iron_black")
    add_box(bm, (0.14, 0.22, 0.10), (0.11, -0.02, 0.05), "iron_black")
    # Slacks / legs
    add_box(bm, (0.13, 0.14, 0.24), (-0.11, 0.0, 0.22), "slate_700")
    add_box(bm, (0.13, 0.14, 0.24), (0.11, 0.0, 0.22), "slate_700")
    # White shirt torso
    add_box(bm, (0.44, 0.28, 0.44), (0.0, 0.0, 0.56), "slate_100")
    # Shirt collar & tie (facing -Y)
    add_box(bm, (0.24, 0.08, 0.07), (0.0, -0.13, 0.76), "white")
    add_box(bm, (0.07, 0.04, 0.24), (0.0, -0.15, 0.60), "sky")
    # Arms + hands
    add_box(bm, (0.11, 0.13, 0.34), (-0.28, 0.0, 0.57), "slate_100", rot_euler=(0.0, math.radians(-10), 0.0))
    add_box(bm, (0.11, 0.13, 0.34), (0.28, 0.0, 0.57), "slate_100", rot_euler=(0.0, math.radians(10), 0.0))
    add_box(bm, (0.10, 0.10, 0.10), (-0.31, -0.02, 0.38), "skin")
    add_box(bm, (0.10, 0.10, 0.10), (0.31, -0.02, 0.38), "skin")
    # Neck
    add_cyl(bm, 0.08, 0.08, 8, (0.0, 0.0, 0.80), "skin")
    # Big Q-style head (reaches ~1.40m with hair)
    add_box(bm, (0.48, 0.46, 0.48), (0.0, 0.0, 1.07), "skin")
    # Hair cap + sideburns + messy bang (non-overlapping coplanar margins)
    add_box(bm, (0.51, 0.49, 0.14), (0.0, 0.02, 1.32), "hair_brown")
    add_box(bm, (0.504, 0.17, 0.23), (0.0, 0.175, 1.135), "hair_brown")
    add_box(bm, (0.18, 0.10, 0.08), (-0.10, -0.23, 1.24), "hair_brown", rot_euler=(0.0, math.radians(-12), 0.0))
    # Eyes & tired office-worker eyebrows (facing -Y)
    add_box(bm, (0.06, 0.03, 0.08), (-0.11, -0.235, 1.07), "black")
    add_box(bm, (0.06, 0.03, 0.08), (0.11, -0.235, 1.07), "black")
    add_box(bm, (0.09, 0.03, 0.03), (-0.11, -0.24, 1.15), "hair_brown", rot_euler=(0.0, math.radians(10), 0.0))
    add_box(bm, (0.09, 0.03, 0.03), (0.11, -0.24, 1.15), "hair_brown", rot_euler=(0.0, math.radians(-10), 0.0))
    # Slight helpless flat mouth
    add_box(bm, (0.11, 0.025, 0.025), (0.0, -0.235, 0.94), "iron_dark")

    root_obj = finalize_mesh(col, "char_worker", bm, mat)

    # 4 strict Empty sockets matching SocketRig.ts (Blender -Y front -> glTF +Z front)
    add_socket(col, "slot_face", (0.0, -0.26, 1.06), root_obj)
    add_socket(col, "slot_back", (0.0, 0.20, 0.58), root_obj)
    add_socket(col, "slot_waist", (0.25, -0.05, 0.36), root_obj)
    add_socket(col, "slot_hand", (0.33, -0.14, 0.44), root_obj)


def build_prop_desk(mat):
    """Office cubicle desk with glowing monitor, keyboard, mouse & coffee mug."""
    col = make_collection("export_prop_desk")
    bm = bmesh.new()

    # 4 metal legs
    for lx in (-0.64, 0.64):
        for ly in (-0.34, 0.34):
            add_box(bm, (0.07, 0.07, 0.70), (lx, ly, 0.35), "slate_600")
    # Wood tabletop
    add_box(bm, (1.48, 0.86, 0.07), (0.0, 0.0, 0.725), "wood")
    # Monitor stand & base
    add_box(bm, (0.22, 0.16, 0.03), (0.0, 0.20, 0.775), "iron_dark")
    add_box(bm, (0.07, 0.06, 0.18), (0.0, 0.24, 0.86), "iron_dark")
    # Monitor outer bezel & bright screen facing -Y
    add_box(bm, (0.70, 0.06, 0.44), (0.0, 0.19, 1.06), "iron_black")
    add_box(bm, (0.62, 0.02, 0.36), (0.0, 0.155, 1.06), "screen_blue")
    # Keyboard & mouse
    add_box(bm, (0.38, 0.14, 0.025), (-0.06, -0.10, 0.775), "slate_300", rot_euler=(math.radians(6), 0.0, 0.0))
    add_box(bm, (0.07, 0.11, 0.03), (0.24, -0.10, 0.775), "slate_100")
    # Coffee mug on right corner
    add_cyl(bm, 0.05, 0.11, 8, (0.52, -0.18, 0.815), "amber")

    finalize_mesh(col, "prop_desk", bm, mat)


def build_prop_toilet(mat):
    """1 号摸鱼隔间: booth walls, cyan hinged door, white toilet & top indicator lamp."""
    col = make_collection("export_prop_toilet")
    bm = bmesh.new()

    # Floor tile base
    add_box(bm, (1.68, 1.64, 0.06), (0.0, 0.0, 0.03), "slate_300")
    # Side & back partition walls (butt-jointed with zero coplanar overlap)
    add_box(bm, (0.11, 1.56, 1.78), (-0.78, 0.0, 0.92), "slate_500")
    add_box(bm, (0.11, 1.56, 1.78), (0.78, 0.0, 0.92), "slate_500")
    add_box(bm, (1.45, 0.11, 1.78), (0.0, 0.725, 0.92), "slate_500")
    # Front cyan door (slightly ajar / framed clearly)
    add_box(bm, (1.36, 0.07, 1.48), (0.0, -0.72, 0.88), "sky")
    # Silver door handle
    add_box(bm, (0.16, 0.06, 0.04), (0.48, -0.77, 0.88), "slate_100")
    # Toilet bowl & tank inside
    add_cyl(bm, 0.25, 0.42, 10, (0.0, 0.28, 0.27), "white", radius2=0.30)
    add_box(bm, (0.44, 0.20, 0.38), (0.0, 0.56, 0.52), "white")
    # Top lintel bar nestled between side walls + status lamp dome
    add_box(bm, (1.45, 0.14, 0.12), (0.0, -0.72, 1.75), "slate_600")
    add_sphere(bm, 0.12, (0.0, -0.72, 1.88), "token_green", u_seg=10, v_seg=6)

    finalize_mesh(col, "prop_toilet", bm, mat)


def build_token_std(mat):
    """正版 Token 算力瓶: glowing emerald battery cylinder with metal caps & energy ribs."""
    col = make_collection("export_token_std")
    bm = bmesh.new()

    # Bottom cap
    add_cyl(bm, 0.19, 0.08, 12, (0.0, 0.0, 0.04), "iron_dark")
    # Glowing emerald core
    add_cyl(bm, 0.17, 0.36, 12, (0.0, 0.0, 0.26), "token_green")
    # Bright vertical highlight ribs
    for i in range(4):
        ang = i * (math.pi / 2.0)
        rx = math.cos(ang) * 0.175
        ry = math.sin(ang) * 0.175
        add_box(bm, (0.04, 0.04, 0.30), (rx, ry, 0.26), "token_bright", rot_euler=(0.0, 0.0, ang))
    # Top cap + battery terminal nub
    add_cyl(bm, 0.19, 0.08, 12, (0.0, 0.0, 0.48), "iron_dark")
    add_cyl(bm, 0.08, 0.06, 10, (0.0, 0.0, 0.55), "gold")

    finalize_mesh(col, "token_std", bm, mat)


def build_smile_mask(mat):
    """职业假笑面具: curved bright-yellow mask facing -Y with forced ^ ^ squint & wide grin."""
    col = make_collection("export_smile_mask")
    bm = bmesh.new()

    # Curved 3-panel mask shell (origin bottom-center)
    add_box(bm, (0.34, 0.05, 0.42), (0.0, 0.0, 0.21), "bright_yellow")
    add_box(bm, (0.14, 0.05, 0.40), (-0.21, 0.04, 0.21), "yellow", rot_euler=(0.0, 0.0, math.radians(-28)))
    add_box(bm, (0.14, 0.05, 0.40), (0.21, 0.04, 0.21), "yellow", rot_euler=(0.0, 0.0, math.radians(28)))
    # Happy arched ^ ^ squinting eyes (outer corners drop down, inner corners peak up)
    add_box(bm, (0.07, 0.025, 0.03), (-0.11, -0.03, 0.28), "black", rot_euler=(0.0, math.radians(-28), 0.0))
    add_box(bm, (0.07, 0.025, 0.03), (-0.07, -0.03, 0.28), "black", rot_euler=(0.0, math.radians(28), 0.0))
    add_box(bm, (0.07, 0.025, 0.03), (0.07, -0.03, 0.28), "black", rot_euler=(0.0, math.radians(-28), 0.0))
    add_box(bm, (0.07, 0.025, 0.03), (0.11, -0.03, 0.28), "black", rot_euler=(0.0, math.radians(28), 0.0))
    # Big stiff white teeth grin + dark outline
    add_box(bm, (0.25, 0.025, 0.10), (0.0, -0.03, 0.11), "black")
    add_box(bm, (0.21, 0.028, 0.065), (0.0, -0.032, 0.11), "white")
    # Rosy forced-smile cheeks
    add_box(bm, (0.065, 0.02, 0.045), (-0.135, -0.028, 0.19), "cheek_pink")
    add_box(bm, (0.065, 0.02, 0.045), (0.135, -0.028, 0.19), "cheek_pink")

    finalize_mesh(col, "smile_mask", bm, mat)


def build_pot_v18(mat):
    """《最终版_v18》黑锅: dark iron pan with attached wood handle & bright red v18 badge on top."""
    col = make_collection("export_pot_v18")
    bm = bmesh.new()

    # Pan base + flared rim (origin bottom-center)
    add_cyl(bm, 0.21, 0.11, 14, (0.0, 0.0, 0.055), "iron_black", radius2=0.30)
    # Inner dark recess plate
    add_cyl(bm, 0.23, 0.03, 14, (0.0, 0.0, 0.095), "iron_dark")
    # Two side handles firmly embedded in rim
    add_box(bm, (0.15, 0.07, 0.045), (-0.31, 0.0, 0.10), "iron_dark")
    add_box(bm, (0.15, 0.07, 0.045), (0.31, 0.0, 0.10), "iron_dark")
    # Attached metal collar + wooden skillet handle extending from rim (+Y)
    add_box(bm, (0.07, 0.10, 0.045), (0.0, 0.29, 0.10), "iron_dark")
    add_box(bm, (0.075, 0.28, 0.048), (0.0, 0.44, 0.13), "wood", rot_euler=(math.radians(12), 0.0, 0.0))
    # Bright red urgent "FINAL_v18" sticky note slapped visibly on the pan face
    add_box(bm, (0.26, 0.20, 0.025), (0.02, -0.02, 0.12), "red", rot_euler=(0.0, 0.0, math.radians(-12)))
    add_box(bm, (0.18, 0.035, 0.03), (0.02, -0.05, 0.125), "white", rot_euler=(0.0, 0.0, math.radians(-12)))
    add_box(bm, (0.13, 0.035, 0.03), (0.01, 0.02, 0.125), "white", rot_euler=(0.0, 0.0, math.radians(-12)))

    finalize_mesh(col, "pot_v18", bm, mat)


def main():
    args = parse_args()
    clear_scene()
    mat = create_shared_material(Path(args.palette))

    build_char_worker(mat)
    build_prop_desk(mat)
    build_prop_toilet(mat)
    build_token_std(mat)
    build_smile_mask(mat)
    build_pot_v18(mat)

    save_path = Path(args.save_blend).resolve()
    save_path.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(save_path))
    print(f"[SAVED BLEND] {save_path}")


if __name__ == "__main__":
    main()
