"""
viewport-contact-sheet / render_contact_sheet.py

Renders Front + 3/4 views of an armature at 4-6 frames with Workbench and
stitches them into one PNG. Restores every scene setting it touches and
removes all temporary data.

Usage (Blender MCP / exec):
    ARGS = {"armature": "XP32_Skeleton", "out_dir": r"<dir>"}
    exec(open(r"<path>/scripts/render_contact_sheet.py", encoding="utf-8").read())

Usage (headless):
    blender file.blend -b --python render_contact_sheet.py -- '{"out_dir":"//"}'

Prints JSON: {sheet, layout, size, labels_burned}.
"""

import json
import math
import os
import sys
import tempfile

import bpy
from mathutils import Matrix, Vector

DEFAULTS = {
    "armature": None,
    "frames": None,
    "views": {"front": 0.0, "three_quarter": 35.0},
    "front_axis": "-Y",
    "size": 512,
    "out_dir": None,
    "name": "contact_sheet.png",
    "keep_tiles": False,
    "fov_deg": 35.0,
    "margin": 1.15,
}

AXES = {"-Y": Vector((0, -1, 0)), "Y": Vector((0, 1, 0)), "X": Vector((1, 0, 0)), "-X": Vector((-1, 0, 0))}


def _load_args():
    args = dict(DEFAULTS)
    g = globals().get("ARGS")
    if isinstance(g, dict):
        args.update(g)
    if "--" in sys.argv:
        tail = sys.argv[sys.argv.index("--") + 1:]
        if tail:
            try:
                args.update(json.loads(tail[0]))
            except (ValueError, TypeError):
                pass
    return args


def _find_armature(name):
    if name:
        ob = bpy.data.objects.get(name)
        return ob if ob and ob.type == "ARMATURE" else None
    ob = bpy.context.view_layer.objects.active if bpy.context.view_layer else None
    if ob and ob.type == "ARMATURE":
        return ob
    return next((o for o in bpy.data.objects if o.type == "ARMATURE"), None)


def _bounds(arm):
    """World-space centre and radius of the posed skeleton (heads + tails)."""
    mw = arm.matrix_world
    pts = []
    for pb in arm.pose.bones:
        pts.append(mw @ pb.head)
        pts.append(mw @ pb.tail)
    if not pts:
        return mw.translation.copy(), 1.0
    lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    centre = (lo + hi) * 0.5
    radius = max((hi - lo).length * 0.5, 0.05)
    return centre, radius


def _out_dir(args):
    d = args.get("out_dir")
    if d:
        d = bpy.path.abspath(d)
    elif bpy.data.filepath:
        d = os.path.dirname(bpy.data.filepath)
    else:
        d = bpy.app.tempdir or tempfile.gettempdir()
    os.makedirs(d, exist_ok=True)
    return d


def _default_frames(fs, fe):
    span = fe - fs
    return sorted({int(round(fs + span * t)) for t in (0.0, 0.25, 0.5, 0.75, 1.0)})


def _stitch_bpy(tiles, cols, rows, size, path):
    import numpy as np

    sheet = np.zeros((rows * size, cols * size, 4), dtype=np.float32)
    sheet[..., 3] = 1.0
    loaded = []
    try:
        for t in tiles:
            img = bpy.data.images.load(t["tile"], check_existing=False)
            loaded.append(img)
            if tuple(img.size) != (size, size):
                img.scale(size, size)
            buf = np.empty(size * size * 4, dtype=np.float32)
            img.pixels.foreach_get(buf)
            buf = buf.reshape(size, size, 4)  # bottom-up rows
            y0 = (rows - 1 - t["row"]) * size  # row 0 at the top of the sheet
            x0 = t["col"] * size
            sheet[y0:y0 + size, x0:x0 + size] = buf
        out = bpy.data.images.new("_cs_sheet", cols * size, rows * size, alpha=True)
        loaded.append(out)
        out.pixels.foreach_set(sheet.ravel())
        out.filepath_raw = path
        out.file_format = "PNG"
        out.save()
    finally:
        for img in loaded:
            bpy.data.images.remove(img)


def _stitch_pil(tiles, cols, rows, size, path):
    from PIL import Image, ImageDraw  # optional dependency

    sheet = Image.new("RGB", (cols * size, rows * size), (32, 32, 36))
    draw = ImageDraw.Draw(sheet)
    for t in tiles:
        with Image.open(t["tile"]) as im:
            im = im.convert("RGB").resize((size, size))
            x0, y0 = t["col"] * size, t["row"] * size
            sheet.paste(im, (x0, y0))
            label = "f%d  %s" % (t["frame"], t["view"])
            draw.rectangle([x0, y0, x0 + 8 * len(label) + 10, y0 + 18], fill=(0, 0, 0))
            draw.text((x0 + 5, y0 + 3), label, fill=(255, 255, 255))
    sheet.save(path)


def run(args):
    sc = bpy.context.scene
    arm = _find_armature(args.get("armature"))
    if arm is None:
        return {"error": "no armature found"}

    fs, fe = int(sc.frame_start), int(sc.frame_end)
    frames = [int(f) for f in (args.get("frames") or _default_frames(fs, fe))]
    views = args.get("views") or DEFAULTS["views"]
    size = int(args.get("size") or 512)
    front = AXES.get(str(args.get("front_axis")), AXES["-Y"])
    out_dir = _out_dir(args)
    sheet_path = os.path.join(out_dir, args.get("name") or "contact_sheet.png")

    r = sc.render
    saved = {
        "engine": r.engine, "rx": r.resolution_x, "ry": r.resolution_y,
        "pct": r.resolution_percentage, "filepath": r.filepath,
        "fmt": r.image_settings.file_format, "camera": sc.camera,
        "frame": sc.frame_current, "transparent": r.film_transparent,
    }
    cam_data = cam = None
    tiles = []
    try:
        try:
            r.engine = "BLENDER_WORKBENCH"
        except TypeError:
            pass  # ponytail: keep current engine if Workbench id ever changes
        r.resolution_x = r.resolution_y = size
        r.resolution_percentage = 100
        r.image_settings.file_format = "PNG"
        r.film_transparent = False

        cam_data = bpy.data.cameras.new("_cs_cam")
        cam_data.lens_unit = "FOV"
        cam_data.angle = math.radians(float(args.get("fov_deg") or 35.0))
        cam_data.clip_start = 0.01
        cam_data.clip_end = 1000.0
        cam = bpy.data.objects.new("_cs_cam", cam_data)
        sc.collection.objects.link(cam)
        sc.camera = cam

        half = cam_data.angle * 0.5
        for col, f in enumerate(frames):
            sc.frame_set(f)
            centre, radius = _bounds(arm)
            dist = radius / math.tan(half) * float(args.get("margin") or 1.15)
            for row, (vname, yaw) in enumerate(views.items()):
                d = Matrix.Rotation(math.radians(float(yaw)), 3, "Z") @ front
                cam.location = centre + d * dist
                cam.rotation_euler = (centre - cam.location).to_track_quat("-Z", "Y").to_euler()
                bpy.context.view_layer.update()
                tile = os.path.join(out_dir, "_cs_%02d_%s.png" % (col, vname))
                r.filepath = tile
                bpy.ops.render.render(write_still=True)
                tiles.append({"col": col, "row": row, "frame": f, "view": vname, "tile": tile})

        cols, rows = len(frames), len(views)
        burned = False
        try:
            _stitch_pil(tiles, cols, rows, size, sheet_path)
            burned = True
        except ImportError:
            _stitch_bpy(tiles, cols, rows, size, sheet_path)

        layout = [{k: t[k] for k in ("col", "row", "frame", "view")} for t in tiles]
        result = {"sheet": sheet_path, "layout": layout, "size": size, "labels_burned": burned}
        with open(os.path.splitext(sheet_path)[0] + ".json", "w", encoding="utf-8") as fh:
            json.dump(result, fh, indent=1)
        return result
    finally:
        r.engine = saved["engine"]
        r.resolution_x, r.resolution_y = saved["rx"], saved["ry"]
        r.resolution_percentage = saved["pct"]
        r.filepath = saved["filepath"]
        r.image_settings.file_format = saved["fmt"]
        r.film_transparent = saved["transparent"]
        sc.camera = saved["camera"]
        sc.frame_set(saved["frame"])
        if cam is not None:
            bpy.data.objects.remove(cam, do_unlink=True)
        if cam_data is not None and cam_data.users == 0:
            bpy.data.cameras.remove(cam_data)
        if not args.get("keep_tiles"):
            for t in tiles:
                try:
                    os.remove(t["tile"])
                except OSError:
                    pass


try:
    _result = run(_load_args())
except Exception as exc:  # report, never raise into the MCP bridge
    _result = {"error": "%s: %s" % (type(exc).__name__, exc)}
print(json.dumps(_result, separators=(",", ":")))
