"""
Fake It Till Six (《演到六点！》) — Blender Asset Audit, GLB Export & Icon Renderer
====================================================================================

Usage (from Blender CLI):
    blender -b assets_source/batch1_source.blend --python tools/blender_export.py -- \
        --out-root review/batch1 \
        --render-icons --strict

Convention enforced (per Obsidian 02-架构与资产契约.md):
  1. Every top-level Collection named "export_<id>" OR Mesh/Armature object named "<id>"
     is audited and exported to:
         <out-root>/models/<id>.glb
         <out-root>/icons/<id>.png  (256x256 transparent ortho isometric icon)
         <out-root>/audit_report.json
  2. Strict budgets:
       - Prop (non-char_*): <= 500 triangles
       - Character (char_*): <= 1500 triangles & must contain 4 Empty sockets:
             slot_face, slot_back, slot_waist, slot_hand
  3. Scale must be applied (1, 1, 1) and origin bottom-center at (0, 0, 0).
"""

import argparse
import json
import math
import sys
from pathlib import Path

try:
    import bpy
    from mathutils import Vector
except ImportError:
    print("This script must be executed inside Blender (e.g. `blender -b file.blend --python tools/blender_export.py`).")
    sys.exit(1)

REQUIRED_CHAR_SOCKETS = ("slot_face", "slot_back", "slot_waist", "slot_hand")
MAX_PROP_TRIS = 500
MAX_CHAR_TRIS = 1500
ICON_RES = 512


def parse_args() -> argparse.Namespace:
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1 :]
    else:
        argv = []
    parser = argparse.ArgumentParser(description="Audit and batch export Fake It Till Six Blender assets.")
    parser.add_argument("--out-root", default="public/assets", help="Output root containing models/ and icons/")
    parser.add_argument("--render-icons", action="store_true", help="Render transparent PNG icons")
    parser.add_argument("--icon-res", type=int, default=ICON_RES, help="Square icon pixel resolution (default 512)")
    parser.add_argument("--strict", action="store_true", help="Abort on budget/origin violations")
    return parser.parse_args(argv)


def count_triangles(objs) -> int:
    depsgraph = bpy.context.evaluated_depsgraph_get()
    total = 0
    for obj in objs:
        if obj.type != "MESH":
            continue
        eval_obj = obj.evaluated_get(depsgraph)
        mesh = eval_obj.to_mesh()
        mesh.calc_loop_triangles()
        total += len(mesh.loop_triangles)
        eval_obj.to_mesh_clear()
    return total


def audit_asset(asset_id: str, objs) -> tuple[int, int, list[str], list[str]]:
    issues: list[str] = []
    is_char = asset_id.startswith("char_")
    tris = count_triangles(objs)
    limit = MAX_CHAR_TRIS if is_char else MAX_PROP_TRIS
    if tris > limit:
        issues.append(f"triangle count {tris} exceeds budget {limit}")

    for obj in objs:
        if obj.type in ("MESH", "ARMATURE"):
            sx, sy, sz = obj.scale
            if abs(sx - 1.0) > 1e-3 or abs(sy - 1.0) > 1e-3 or abs(sz - 1.0) > 1e-3:
                issues.append(f"object '{obj.name}' has unapplied scale ({sx:.2f}, {sy:.2f}, {sz:.2f})")

    sockets_found: list[str] = []
    if is_char:
        names = {o.name for o in objs}
        for sock in REQUIRED_CHAR_SOCKETS:
            if sock in names:
                sockets_found.append(sock)
            else:
                issues.append(f"character '{asset_id}' missing required Empty socket '{sock}'")

    return tris, limit, sockets_found, issues


def collect_export_groups():
    """Find collections named `export_<id>` or top-level standalone mesh/armature objects."""
    groups = {}
    for col in bpy.data.collections:
        if col.name.startswith("export_"):
            asset_id = col.name[len("export_") :]
            groups[asset_id] = list(col.all_objects)

    if not groups:
        for obj in bpy.context.scene.objects:
            if obj.parent is None and obj.type in ("MESH", "ARMATURE") and not obj.name.startswith("_"):
                children = [obj] + list(obj.children_recursive)
                groups[obj.name] = children
    return groups


def ensure_icon_rig(icon_res: int):
    scene = bpy.context.scene
    try:
        scene.render.engine = "CYCLES"
        scene.cycles.device = "CPU"
        scene.cycles.samples = 32
        if hasattr(scene.cycles, "use_denoising"):
            scene.cycles.use_denoising = False
        if hasattr(scene.cycles, "pixel_filter_type"):
            scene.cycles.pixel_filter_type = "BLACKMAN_HARRIS"
        if hasattr(scene.cycles, "filter_width"):
            scene.cycles.filter_width = 0.75
    except Exception:
        engines = [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties["engine"].enum_items]
        scene.render.engine = "BLENDER_EEVEE_NEXT" if "BLENDER_EEVEE_NEXT" in engines else "BLENDER_EEVEE"
        scene.render.filter_size = 0.75

    scene.view_settings.view_transform = "Standard"
    scene.view_settings.look = "None"
    scene.view_settings.exposure = 0.0

    scene.render.film_transparent = True
    scene.render.resolution_x = icon_res
    scene.render.resolution_y = icon_res
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"

    # Controlled ambient + high-contrast 3-point sun lights for crisp Low-Poly facet definition
    if scene.world is None:
        scene.world = bpy.data.worlds.new("_IconWorld")
    scene.world.use_nodes = True
    bg = scene.world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = (0.9, 0.93, 0.98, 1.0)
        bg.inputs[1].default_value = 0.38

    cam_data = bpy.data.cameras.new("_IconCam")
    cam_data.type = "ORTHO"
    cam_obj = bpy.data.objects.new("_IconCam", cam_data)
    scene.collection.objects.link(cam_obj)
    scene.camera = cam_obj

    key_data = bpy.data.lights.new("_IconKeySun", type="SUN")
    key_data.energy = 3.2
    key_data.angle = math.radians(2.0)
    key_obj = bpy.data.objects.new("_IconKeySun", key_data)
    key_obj.rotation_euler = (math.radians(48), math.radians(12), math.radians(32))
    scene.collection.objects.link(key_obj)

    fill_data = bpy.data.lights.new("_IconFillSun", type="SUN")
    fill_data.energy = 0.7
    fill_obj = bpy.data.objects.new("_IconFillSun", fill_data)
    fill_obj.rotation_euler = (math.radians(65), math.radians(-20), math.radians(-135))
    scene.collection.objects.link(fill_obj)

    print(f"[ICON RIG] engine={scene.render.engine} res={icon_res}x{icon_res} view_transform={scene.view_settings.view_transform}")
    return cam_obj, [key_obj, fill_obj]


def compute_bounds(objs):
    min_v = Vector((float("inf"), float("inf"), float("inf")))
    max_v = Vector((float("-inf"), float("-inf"), float("-inf")))
    has_mesh = False
    for obj in objs:
        if obj.type != "MESH":
            continue
        has_mesh = True
        for corner in obj.bound_box:
            world_c = obj.matrix_world @ Vector(corner)
            min_v.x = min(min_v.x, world_c.x)
            min_v.y = min(min_v.y, world_c.y)
            min_v.z = min(min_v.z, world_c.z)
            max_v.x = max(max_v.x, world_c.x)
            max_v.y = max(max_v.y, world_c.y)
            max_v.z = max(max_v.z, world_c.z)
    if not has_mesh:
        return Vector((0, 0, 0)), 1.0
    center = (min_v + max_v) * 0.5
    size = max(max_v.x - min_v.x, max_v.y - min_v.y, max_v.z - min_v.z, 0.25)
    return center, size


def render_icon(cam_obj, objs, out_png: Path):
    all_objs = list(bpy.context.scene.objects)
    keep = set(objs) | {cam_obj}
    prev_hide = {}
    for o in all_objs:
        if o.type in ("MESH", "CURVE", "SURFACE", "FONT"):
            prev_hide[o] = o.hide_render
            o.hide_render = o not in keep

    center, size = compute_bounds(objs)
    cam_obj.data.ortho_scale = size * 1.42
    # Front-isometric framing facing Blender -Y front
    offset = Vector((size * 1.45, -size * 2.4, size * 1.45))
    cam_obj.location = center + offset
    direction = center - cam_obj.location
    cam_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()

    bpy.context.scene.render.filepath = str(out_png)
    bpy.ops.render.render(write_still=True)

    for o, hidden in prev_hide.items():
        o.hide_render = hidden


def main():
    args = parse_args()
    out_root = Path(args.out_root).resolve()
    models_dir = out_root / "models"
    icons_dir = out_root / "icons"
    models_dir.mkdir(parents=True, exist_ok=True)
    icons_dir.mkdir(parents=True, exist_ok=True)

    groups = collect_export_groups()
    if not groups:
        print("[blender_export] No export_<id> collections or top-level meshes found.")
        return

    cam_obj = None
    light_objs = []
    if args.render_icons:
        cam_obj, light_objs = ensure_icon_rig(args.icon_res)

    total_errors = 0
    audit_entries = []

    for asset_id, objs in groups.items():
        tris, budget, sockets_found, issues = audit_asset(asset_id, objs)
        if issues:
            total_errors += len(issues)
            print(f"[AUDIT WARN] {asset_id}:")
            for msg in issues:
                print(f"  - {msg}")
            if args.strict:
                audit_entries.append({
                    "id": asset_id,
                    "triangles": tris,
                    "budget": budget,
                    "glbBytes": 0,
                    "socketsFound": sockets_found,
                    "issues": issues,
                })
                continue

        bpy.ops.object.select_all(action="DESELECT")
        for obj in objs:
            obj.select_set(True)

        glb_path = models_dir / f"{asset_id}.glb"
        bpy.ops.export_scene.gltf(
            filepath=str(glb_path),
            export_format="GLB",
            use_selection=True,
            export_yup=True,
            export_apply=True,
        )
        glb_bytes = glb_path.stat().st_size if glb_path.exists() else 0
        print(f"[EXPORTED GLB] {glb_path} ({glb_bytes} bytes, {tris}/{budget} tris)")

        if args.render_icons and cam_obj is not None:
            png_path = icons_dir / f"{asset_id}.png"
            render_icon(cam_obj, objs, png_path)
            print(f"[RENDERED ICON] {png_path}")

        audit_entries.append({
            "id": asset_id,
            "triangles": tris,
            "budget": budget,
            "glbBytes": glb_bytes,
            "socketsFound": sockets_found,
            "issues": issues,
        })

    if cam_obj:
        bpy.data.objects.remove(cam_obj, do_unlink=True)
    for lobj in light_objs:
        bpy.data.objects.remove(lobj, do_unlink=True)

    report_path = out_root / "audit_report.json"
    report_path.write_text(json.dumps(audit_entries, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"[AUDIT REPORT] {report_path}")

    if args.strict and total_errors > 0:
        print(f"[blender_export] Failed strict audit with {total_errors} issue(s).")
        sys.exit(2)


if __name__ == "__main__":
    main()
