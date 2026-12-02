"""
Build the Geisha ryokan compound from the updated asset pack

    C:\\Users\\kenko\\Desktop\\geisha_room_scene\\.mygamesasset_nif

Why Python and not Blender: the Store build of Blender 5.3 refuses CLI launches
and ships no NIF importer, so the .nif files are decoded directly with the
project's own `convert_worker` primitives and assembled here.

Layout: the kit's authored room module is 6.24 x 6.24 m with 3.08 m walls, so a
single room caps at 39 m2. This tiles it into a 3 x 3 walled courtyard (18.7 m
square) and zones it as a ryokan: central tatami hall, vanity alcove, katana
display, bath, garden, and a gated approach.

    python scripts/build_geisha_compound.py
"""
import argparse
import json
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import build_cyber_town as town  # noqa: E402
from build_cyber_town import _decode_static, _load_texture, _write_glb  # noqa: E402

MOD_ROOT = Path(r"C:\Users\kenko\Desktop\geisha_room_scene\.mygamesasset_nif")
MESH_ROOT = MOD_ROOT / "meshes"

town.TEX_PX = 512          # a backdrop read at 2-6 m; 512 quadruples the download
town.TEX_QUALITY = 80

# The kit is authored as a render prop pack, not a game set: the headdress alone
# is 126k triangles on a 20 cm object. Vertex clustering to a target triangle
# budget keeps the silhouette at camera distance for a fraction of the bytes.
# Raise TARGET_TRIS if the props are ever examined close up.
TARGET_TRIS = 2600


def _cluster(s: dict, target: int) -> dict:
    """Weld vertices onto a uniform grid until the mesh fits `target` triangles."""
    pos, idx = s["positions"], s["indices"]
    n = len(pos) // 3
    if n == 0 or len(idx) // 3 <= target:
        return s

    xs, ys, zs = pos[0::3], pos[1::3], pos[2::3]
    extent = max(max(xs) - min(xs), max(ys) - min(ys), max(zs) - min(zs)) or 1.0
    x0, y0, z0 = min(xs), min(ys), min(zs)

    g = extent / 48.0
    for _ in range(14):                     # converge up to ~50x coarser
        key, remap = {}, [0] * n
        for i in range(n):
            k = (int((pos[i * 3] - x0) / g), int((pos[i * 3 + 1] - y0) / g),
                 int((pos[i * 3 + 2] - z0) / g))
            j = key.get(k)
            if j is None:
                j = len(key)
                key[k] = j
            remap[i] = j
        tri = 0
        for t in range(0, len(idx), 3):
            a, b, c = remap[idx[t]], remap[idx[t + 1]], remap[idx[t + 2]]
            if a != b and b != c and a != c:
                tri += 1
        if tri <= target:
            break
        g *= 1.6

    cnt = len(key)
    P = [0.0] * (cnt * 3)
    N = [0.0] * (cnt * 3)
    U = [0.0] * (cnt * 2)
    seen = [0] * cnt
    for i in range(n):
        j = remap[i]
        seen[j] += 1
        P[j * 3] += pos[i * 3]
        P[j * 3 + 1] += pos[i * 3 + 1]
        P[j * 3 + 2] += pos[i * 3 + 2]
        N[j * 3] += s["normals"][i * 3]
        N[j * 3 + 1] += s["normals"][i * 3 + 1]
        N[j * 3 + 2] += s["normals"][i * 3 + 2]
        U[j * 2] += s["uvs"][i * 2]
        U[j * 2 + 1] += s["uvs"][i * 2 + 1]
    for j in range(cnt):
        d = seen[j] or 1
        P[j * 3] /= d
        P[j * 3 + 1] /= d
        P[j * 3 + 2] /= d
        nx, ny, nz = N[j * 3], N[j * 3 + 1], N[j * 3 + 2]
        ln = (nx * nx + ny * ny + nz * nz) ** 0.5 or 1.0
        N[j * 3], N[j * 3 + 1], N[j * 3 + 2] = nx / ln, ny / ln, nz / ln
        U[j * 2] /= d
        U[j * 2 + 1] /= d

    out = []
    for t in range(0, len(idx), 3):
        a, b, c = remap[idx[t]], remap[idx[t + 1]], remap[idx[t + 2]]
        if a != b and b != c and a != c:
            out.extend((a, c, b))
    return {"positions": P, "normals": N, "uvs": U, "indices": out,
            "name": s["name"], "albedo": s["albedo"], "normal": s["normal"],
            "double_sided": s["double_sided"]}

M = 6.24                   # authored room module width (metres)
H = M * 1.5                # compound half-span: 3 modules across -> 9.36 m

# ── Walls ────────────────────────────────────────────────────────────────────
# The outer ring is a closed square with a gate on the approach side, so the
# courtyard reads as an enclosure you can walk into rather than a floating set.
# Interior partitions are deliberately low (`panel_divider_wall`, 1.6 m) instead
# of full walls: a third-person camera at 2 m has to see across the compound.
WALLS = []
for k in (-1, 0, 1):
    WALLS += [
        # north side: shoji window wall (the light source)
        (f"an/timeless/geisha/wall_window02", k * M, -H, 0),
        # south side: gate in the middle, wood walls either side
        ("an/timeless/geisha/wall_gate02" if k == 0 else "an/timeless/geisha/wall_03",
         k * M, H, 180),
        # west side: moon gate
        ("an/timeless/geisha/wall_gate02" if k == 0 else "an/timeless/geisha/wall_02",
         -H, k * M, 90),
        # east side
        ("an/timeless/geisha/wall_01", H, k * M, -90),
    ]

# Low dividers that separate the hall from the side zones. Authored height is
# 1.6 m, so they read as a room boundary without blocking the camera.
DIVIDERS = [
    ("an/timeless/geisha/panel_divider_wall", -M * 0.5, 0.0, 90),
    ("an/timeless/geisha/panel_divider_wall", M * 0.5, 0.0, -90),
    ("an/timeless/geisha/panel_divider_wall", 0.0, -M * 0.5, 0),
]

# ── Zones ────────────────────────────────────────────────────────────────────
# (rel, x, z, yaw, scale). Character stands at the origin facing -Z (into the
# hall); the gate is behind at +Z.
PLACEMENTS = []

FLOOR_ZONE = 0.02

# Ground: 3 x 3 modules of the authored floor tile.
for cx in (-M, 0.0, M):
    for cz in (-M, 0.0, M):
        PLACEMENTS.append(("an/timeless/geisha/floor", cx, cz, 0, 1.0))

# Central hall: tatami mat field (authored 1.63 x 1.86 m each).
for cx, cz in ((-1.7, -1.9), (1.7, -1.9), (-1.7, 1.9), (1.7, 1.9)):
    PLACEMENTS.append(("an/timeless/geisha/tatami", cx, cz, 0, 1.0))

# Back console against the north shoji wall, with the two screens flanking it.
PLACEMENTS += [
    ("an/timeless/geisha/console_small", 0.0, -M * 0.62, 0, 1.0),
    ("an/timeless/geisha/shoji", -2.35, -M * 0.62, 0, 1.0),
    ("an/timeless/geisha/shoji", 2.35, -M * 0.62, 0, 1.0),
    # Headdress + necklace displayed on the console, as in the original room.
    ("an/timeless/geisha/vignette/headdress", -0.34, -M * 0.62, 12, 1.0),
    ("an/timeless/geisha/vignette/necklace", 0.34, -M * 0.62, -15, 1.0),
    # Banner + folding screen
    ("an/timeless/geisha/sahimono", -2.75, -1.9, 24, 1.0),
    ("an/timeless/geisha/panel_divider", 2.9, -2.3, -52, 1.0),
]

# Vanity alcove (west of centre).
VANITY = (0.0, 0.0, 0.0)
PLACEMENTS += [
    ("an/timeless/geisha/vignette/table", -3.5, 0.6, 150, 1.0),
    ("an/timeless/clutter/stool", -4.3, 1.5, 20, 1.0),
    ("an/timeless/geisha/vignette/box", -3.5, 0.55, 172),
    ("an/timeless/geisha/vignette/comb", -3.8, 0.42, 152),
    ("an/timeless/geisha/vignette/hairpin01", -3.2, 0.45, 132),
    ("an/timeless/geisha/vignette/hairpin02", -3.1, 0.75, 25),
    ("an/timeless/geisha/vignette/earrings_display", -3.9, 0.75, 165),
    ("an/timeless/geisha/vignette/vase01", -4.05, 0.4, 0),
    ("an/timeless/geisha/vignette/flowers", -4.05, 0.4, 18),
    ("an/timeless/geisha/vignette/cabinet", -2.95, 0.35, 340),
]

# Katana display (east of centre).
PLACEMENTS += [
    ("an/timeless/geisha/katanakake", 3.5, -1.2, -72, 1.0),
    ("an/timeless/geisha/katana", 3.5, -0.9, -72, 1.0),
    ("an/timeless/geisha/katana_wall", 4.6, 2.2, -90, 1.0),
]

# Bath zone (east cell).
PLACEMENTS += [
    ("an/timeless/clutter/bathtube", 6.6, 1.2, -20, 1.0),
    ("an/timeless/clutter/pillow01", 6.0, 2.6, 12, 1.0),
    ("an/timeless/clutter/plant01", 7.6, 3.0, 0, 1.0),
]

# Garden (west cell): bamboo, planters, lanterns.
PLACEMENTS += [
    ("an/timeless/lotus/bamboo01", -6.8, -2.4, 0, 1.0),
    ("an/timeless/lotus/bamboo01", -7.6, -0.6, 40, 1.0),
    ("an/timeless/clutter/plant01", -6.2, 2.8, 0, 1.0),
    ("an/timeless/clutter/plant01", -7.8, 1.4, 0, 1.0),
    ("an/timeless/clutter/fashion/plant", -5.9, 1.2, 0, 1.0),
    ("an/timeless/lotus/lamp01", -7.4, 3.2, 0, 1.0),
]

# Approach (south): the character enters here.
PLACEMENTS += [
    ("an/timeless/geisha/claustra01", 0.0, H - 0.35, 0, 1.0),
    ("an/timeless/geisha/lantern", -1.5, H - 0.9, 0, 1.0),
    ("an/timeless/geisha/lantern", 1.5, H - 0.9, 0, 1.0),
]

# Standing lanterns around the hall — warm practicals at night.
LANTERNS = [
    (-2.6, -2.6, 25), (2.62, -2.55, -35), (-2.7, 2.5, 55), (2.7, 2.5, -55),
]
for lx, lz, lr in LANTERNS:
    PLACEMENTS.append(("an/timeless/geisha/lantern", lx, lz, lr, 1.0))

CANDLES = [(-3.0, -1.2), (-2.2, -2.4), (1.8, 1.6), (2.4, -0.4)]
for cx, cz in CANDLES:
    PLACEMENTS.append(("an/timeless/clutter/candle01", cx, cz, 0, 1.0))

# Petals on the tatami.
PLACEMENTS += [
    ("an/timeless/geisha/vignette/peddals02", -1.2, 1.4, 0, 1.0),
    ("an/timeless/geisha/vignette/peddals02", 1.6, -0.6, 0, 1.0),
]


def build(mod_root: Path, out: Path) -> dict:
    nodes, meshes, materials = [], [], []
    images, textures = [], []
    tex_by_path: dict[str, int] = {}
    mat_by_key: dict[tuple, int] = {}
    total_tris = 0

    def tex_id(rel: str):
        if not rel:
            return None
        key = rel.lower()
        if key in tex_by_path:
            return tex_by_path[key] if tex_by_path[key] >= 0 else None
        got = _load_texture(mod_root, rel)
        if got is None:
            tex_by_path[key] = -1
            return None
        data, mime = got
        images.append({"bytes": data, "mimeType": mime, "name": Path(rel).stem})
        textures.append({"sampler": 0, "source": len(images) - 1})
        tex_by_path[key] = len(textures) - 1
        return len(textures) - 1

    def mat_id(albedo: str, normal: str, double_sided: bool) -> int:
        alb, nrm = tex_id(albedo), tex_id(normal)
        key = (alb, nrm, bool(double_sided))
        if key in mat_by_key:
            return mat_by_key[key]
        m = {"name": f"Mat{len(materials)}",
             "pbrMetallicRoughness": {"metallicFactor": 0.1, "roughnessFactor": 0.72},
             "doubleSided": bool(double_sided)}
        if alb is not None:
            m["pbrMetallicRoughness"]["baseColorTexture"] = {"index": alb}
            if images[textures[alb]["source"]]["mimeType"] == "image/png":
                m["alphaMode"] = "MASK"
                m["alphaCutoff"] = 0.35
        if nrm is not None:
            m["normalTexture"] = {"index": nrm}
        materials.append(m)
        mat_by_key[key] = len(materials) - 1
        return len(materials) - 1

    slots = [(rel, x, z, rot, 1.0) for rel, x, z, rot in WALLS]
    slots += [(rel, x, z, rot, 1.0) for rel, x, z, rot in DIVIDERS]
    slots += [(p + (1.0,)) if len(p) == 4 else p for p in PLACEMENTS]

    for rel, px, pz, rot, k in slots:
        path = MESH_ROOT / (rel + ".nif")
        if not path.is_file():
            print(f"  missing {rel}")
            continue
        shapes = _decode_static(path)
        if not shapes:
            print(f"  no static geometry in {rel}")
            continue

        floor = min(min(s["positions"][1::3]) for s in shapes)
        h = math.radians(rot)
        c, sn = math.cos(h), math.sin(h)

        for s in shapes:
            s = _cluster(s, TARGET_TRIS)
            p = s["positions"]
            for i in range(0, len(p), 3):
                x = p[i] * k
                y = (p[i + 1] - floor) * k
                z = p[i + 2] * k
                p[i] = x * c + z * sn + px
                p[i + 1] = y
                p[i + 2] = -x * sn + z * c + pz
            n = s["normals"]
            for i in range(0, len(n), 3):
                x, z = n[i], n[i + 2]
                n[i] = x * c + z * sn
                n[i + 2] = -x * sn + z * c

            meshes.append({
                "name": f"{rel.split('/')[-1]}_{s['name']}"[:60],
                "primitives": [{
                    "attributes": {}, "indices": None,
                    "material": mat_id(s["albedo"], s["normal"], s["double_sided"]),
                }],
                "_geo": s,
            })
            nodes.append({"name": meshes[-1]["name"], "mesh": len(meshes) - 1})
            total_tris += len(s["indices"]) // 3

    nodes.append({"name": "GeishaCompound", "children": list(range(len(nodes)))})
    res = _write_glb(out, nodes, len(nodes) - 1, meshes, materials, textures, images)
    res["tris"] = total_tris
    res["materials"] = len(materials)
    return res


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--mod", default=str(MOD_ROOT))
    ap.add_argument("--out", default=r"public/assets/rooms/geisha_compound.glb")
    a = ap.parse_args()
    print(json.dumps(build(Path(a.mod), Path(a.out)), indent=2))
