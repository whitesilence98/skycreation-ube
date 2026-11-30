"""Skeleton-only NIF -> glTF 2.0 (.glb) exporter.

Reads a Skyrim SE skeleton NIF, keeps only the NiNode hierarchy, and writes a
glTF with one skin: bones become joint nodes, each carrying its NIF rest
rotation and translation. Geometry, collisions, physics and shaders are
dropped on purpose — those are the parts glTF cannot carry.

Axes: NIF is Z-up, right-handed. glTF/Blender import wants Y-up, so the world
matrix is conjugated once at the root: (x, y, z) -> (x, z, -y). Bones keep their
authored rest orientation, so no re-derivation of rolls is involved.

Run: python scripts/export_nif_skeleton_glb.py <skeleton.nif> [out.glb]
"""
from __future__ import annotations

import json
import struct
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
# Skeleton-only: no textures, so Pillow is not needed. convert_worker imports it
# at module scope, so satisfy the import without requiring the package.
sys.modules.setdefault("PIL", type(sys)("PIL"))
sys.modules.setdefault("PIL.Image", type(sys)("PIL.Image"))
from convert_worker import _nif_parse, _nif_name, _nif_parents, _nif_world  # noqa: E402

NIF_SCALE = 0.01288  # Skyrim units are centimetres-ish; rigs land in metres
ROOT_NAME = "SkeletonRoot"


def to_gltf_frame(world: list[float]) -> list[float]:
    """NIF world 3x4 -> glTF world 3x4.

    Axes: NIF is Z-up. glTF/Blender wants Y-up. Rotation rows use the proper
    handed swap (x, z, -y) so no bone rest orientation is re-derived; the
    forward translation keeps its sign, matching this project's existing rigs.

    ponytail: no unit scale here. Scaling parents *and* children cancels out in
    parent⁻¹·child, so scale is applied once, to the finished local translations
    and inverse-bind matrices.
    """
    return [
        world[0], world[1], world[2], world[3],
        world[8], world[9], world[10], world[11],
        -world[4], -world[5], -world[6], world[7],
    ]


def scale3x4(m: list[float], s: float) -> list[float]:
    """Scale only the translation column. Scaling the 3x3 too makes the
    inverse-bind rotation 1/s, and Blender's guess_original_bind_pose then
    rebuilds bone rests in centimetres."""
    out = list(m)
    for k in (3, 7, 11):
        out[k] *= s
    return out



def nif_to_gltf(nif_path: Path) -> tuple[list[dict], dict[int, list[float]]]:
    """Return (bone list in parent-before-child order, world matrices)."""
    nif = _nif_parse(nif_path)
    parents = _nif_parents(nif)

    nodes = [b for b, kind in enumerate(nif["types"]) if kind == "NiNode"]
    if not nodes:
        raise ValueError("NIF has no NiNode blocks")

    cache: dict[int, list[float]] = {}
    bones = []
    for block in nodes:
        name = _nif_name(nif, block)
        if not name:
            continue
        world = _nif_world(nif, block, cache, parents)
        parent_block = parents.get(block, -1)
        parent_name = (
            _nif_name(nif, parent_block)
            if parent_block >= 0 and nif["types"][parent_block] == "NiNode"
            else None
        )
        bones.append({"name": name, "parent": parent_name or None, "world": world})

    # parent-before-child ordering
    by_name = {b["name"]: b for b in bones}
    ordered, placed = [], set()
    while len(ordered) < len(bones):
        progress = len(ordered)
        for bone in bones:
            if bone["name"] in placed:
                continue
            parent = bone["parent"]
            if parent and parent in by_name and parent not in placed:
                continue
            placed.add(bone["name"])
            ordered.append(bone)
        if len(ordered) == progress:
            raise ValueError("bone parent graph has a cycle")
    return ordered, {}


def mat3x4_to_local(world: list[float], parent_world: list[float] | None) -> list[float]:
    """world(parent)⁻¹ · world(child) as a 3x4 row-major local matrix."""
    if parent_world is None:
        return list(world)
    # rotation only for 3x3, then translation
    r = [world[0:3], world[4:7], world[8:11]]
    t = [world[3], world[7], world[11]]
    pr = [parent_world[0:3], parent_world[4:7], parent_world[8:11]]
    pt = [parent_world[3], parent_world[7], parent_world[11]]

    def inv3(m):
        a, b, c = m[0]
        d, e, f = m[1]
        g, h, i = m[2]
        det = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g)
        if abs(det) < 1e-12:
            raise ValueError("singular parent rest matrix")
        return [
            [(e * i - f * h) / det, (c * h - b * i) / det, (b * f - c * e) / det],
            [(f * g - d * i) / det, (a * i - c * g) / det, (c * d - a * f) / det],
            [(d * h - e * g) / det, (b * g - a * h) / det, (a * e - b * d) / det],
        ]

    pir = inv3(pr)
    out = [0.0] * 12
    for row in range(3):
        for col in range(3):
            out[row * 4 + col] = sum(pir[row][k] * r[k][col] for k in range(3))
        out[row * 4 + 3] = sum(pir[row][k] * (t[k] - pt[k]) for k in range(3))
    return out


def mat3x4_to_trs(m: list[float]) -> tuple[list[float], list[float]]:
    """Row-major 3x4 -> (translation, quaternion xyzw), dropping scale."""
    translation = [m[3], m[7], m[11]]
    # columns of the 3x3
    c0 = [m[0], m[4], m[8]]
    c1 = [m[1], m[5], m[9]]
    c2 = [m[2], m[6], m[10]]

    def norm(v):
        ln = sum(x * x for x in v) ** 0.5
        return [x / ln for x in v] if ln > 0 else [0.0, 0.0, 1.0]

    x, y, z = norm(c0), norm(c1), norm(c2)
    # orthonormalise: z = x × y
    z = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]]
    z = norm(z)
    y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]]

    tr = x[0] + y[1] + z[2]
    if tr > 0:
        s = (tr + 1.0) ** 0.5 * 2
        qw, qx = 0.25 * s, (y[2] - z[1]) / s
        qy, qz = (z[0] - x[2]) / s, (x[1] - y[0]) / s
    elif x[0] > y[1] and x[0] > z[2]:
        s = (1.0 + x[0] - y[1] - z[2]) ** 0.5 * 2
        qw, qx = (y[2] - z[1]) / s, 0.25 * s
        qy, qz = (y[0] + x[1]) / s, (z[0] + x[2]) / s
    elif y[1] > z[2]:
        s = (1.0 + y[1] - x[0] - z[2]) ** 0.5 * 2
        qw, qx = (z[0] - x[2]) / s, (y[0] + x[1]) / s
        qy, qz = 0.25 * s, (z[1] + y[2]) / s
    else:
        s = (1.0 + z[2] - x[0] - y[1]) ** 0.5 * 2
        qw, qx = (x[1] - y[0]) / s, (z[0] + x[2]) / s
        qy, qz = (z[1] + y[2]) / s, 0.25 * s
    return translation, [qx, qy, qz, qw]


def build_glb(bones: list[dict], out_path: Path) -> None:
    by_name = {b["name"]: b for b in bones}
    index = {b["name"]: i + 2 for i, b in enumerate(bones)}  # 0 = proxy, 1 = root

    children: dict[int, list[int]] = {i + 2: [] for i in range(len(bones))}
    roots = []
    for i, bone in enumerate(bones):
        node = index[bone["name"]]
        parent = bone["parent"]
        if parent and parent in by_name:
            children[index[parent]].append(node)
        else:
            roots.append(node)

    ibm = bytearray()
    nodes = [{"name": "SkeletonProxy", "mesh": 0, "skin": 0}, {"name": ROOT_NAME, "children": roots}]
    for bone in bones:
        world = bone["world"]
        world_gltf = to_gltf_frame(world)
        parent = bone["parent"]
        parent_world = None
        if parent and parent in by_name:
            parent_world = to_gltf_frame(by_name[parent]["world"])
        local = mat3x4_to_local(world_gltf, parent_world)
        for k in (3, 7, 11):
            local[k] *= NIF_SCALE
        translation, rotation = mat3x4_to_trs(local)
        entry = {"name": bone["name"], "translation": translation, "rotation": rotation}
        if children[index[bone["name"]]]:
            entry["children"] = children[index[bone["name"]]]
        nodes.append(entry)

        # inverse bind = inverse of the bone's world rest
        inv = inverse3x4(scale3x4(world_gltf, NIF_SCALE))
        ibm.extend(struct.pack("<16f", *flatten4x4(inv)))

    # minimal proxy so importers create a skin
    pos = struct.pack("<9f", 0, 0, 0, 0, 0, 0, 0, 0, 0)
    joints = struct.pack("<12H", *([0] * 12))
    weights = struct.pack("<12f", 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0)
    tris = struct.pack("<3H", 0, 1, 2)

    blob = bytearray()
    views = []

    def add(data: bytes) -> int:
        while len(blob) % 4:
            blob.append(0)
        views.append({"buffer": 0, "byteOffset": len(blob), "byteLength": len(data)})
        blob.extend(data)
        return len(views) - 1

    v_pos = add(pos)
    v_j = add(joints)
    v_w = add(weights)
    v_ibm = add(bytes(ibm))
    v_tr = add(tris)

    gltf = {
        "asset": {"version": "2.0", "generator": "cckit export_nif_skeleton_glb.py"},
        "scene": 0,
        "scenes": [{"nodes": [0, 1]}],
        "nodes": nodes,
        "meshes": [{"name": "SkeletonProxy", "primitives": [{
            "attributes": {"POSITION": 0, "JOINTS_0": 1, "WEIGHTS_0": 2},
            "mode": 4, "material": 0, "indices": 4,
        }]}],
        "materials": [{"name": "placeholder", "pbrMetallicRoughness": {}}],
        "skins": [{"name": "XP32", "skeleton": 1, "joints": list(range(2, 2 + len(bones))), "inverseBindMatrices": 3}],
        "accessors": [
            {"bufferView": v_pos, "componentType": 5126, "count": 3, "type": "VEC3", "min": [0, 0, 0], "max": [0, 0, 0]},
            {"bufferView": v_j, "componentType": 5123, "count": 3, "type": "VEC4"},
            {"bufferView": v_w, "componentType": 5126, "count": 3, "type": "VEC4"},
            {"bufferView": v_ibm, "componentType": 5126, "count": len(bones), "type": "MAT4"},
            {"bufferView": v_tr, "componentType": 5123, "count": 3, "type": "SCALAR"},
        ],
        "bufferViews": views,
        "buffers": [{"byteLength": len(blob)}],
    }

    js = json.dumps(gltf, separators=(",", ":")).encode()
    while len(js) % 4:
        js += b" "
    while len(blob) % 4:
        blob.append(0)

    total = 12 + 8 + len(js) + 8 + len(blob)
    out = bytearray()
    out += b"glTF" + struct.pack("<II", 2, total)
    out += struct.pack("<I", len(js)) + b"JSON" + js
    out += struct.pack("<I", len(blob)) + b"BIN\x00" + blob
    out_path.write_bytes(bytes(out))


def inverse3x4(m: list[float]) -> list[float]:
    r = [m[0:3], m[4:7], m[8:11]]
    t = [m[3], m[7], m[11]]
    a, b, c = r[0]
    d, e, f = r[1]
    g, h, i = r[2]
    det = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g)
    if abs(det) < 1e-12:
        raise ValueError("singular rest matrix")
    inv = [
        [(e * i - f * h) / det, (c * h - b * i) / det, (b * f - c * e) / det],
        [(f * g - d * i) / det, (a * i - c * g) / det, (c * d - a * f) / det],
        [(d * h - e * g) / det, (b * g - a * h) / det, (a * e - b * d) / det],
    ]
    out = [0.0] * 12
    for row in range(3):
        out[row * 4] = inv[row][0]
        out[row * 4 + 1] = inv[row][1]
        out[row * 4 + 2] = inv[row][2]
        out[row * 4 + 3] = -sum(inv[row][k] * t[k] for k in range(3))
    return out


def flatten4x4(m3x4: list[float]) -> list[float]:
    return [
        m3x4[0], m3x4[4], m3x4[8], 0.0,
        m3x4[1], m3x4[5], m3x4[9], 0.0,
        m3x4[2], m3x4[6], m3x4[10], 0.0,
        m3x4[3], m3x4[7], m3x4[11], 1.0,
    ]


def main() -> int:
    if len(sys.argv) < 2:
        print(__doc__)
        return 2
    src = Path(sys.argv[1])
    out = (
        Path(sys.argv[2])
        if len(sys.argv) > 2
        else Path.home() / "Desktop" / (src.stem + "_skeleton.glb")
    )
    bones, _ = nif_to_gltf(src)
    build_glb(bones, out)
    print(f"{src.name}: {len(bones)} bones -> {out}")
    roots = [b["name"] for b in bones if not b["parent"]]
    print(f"roots ({len(roots)}): {roots[:12]}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
