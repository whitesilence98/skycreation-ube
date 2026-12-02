"""
Build the Cyberpunk town (C:\\Users\\kenko\\Desktop\\Cyber) into one GLB:
static BSTriShape meshes decoded straight from .nif, laid out as a street block,
DDS textures downscaled and embedded.

Why not Blender: 5.3 ships no NIF importer (`import_scene` = fbx/gltf only, no
`io_scene_nif` on disk, `online_access = False`) and the Store build refuses CLI
launches, so the .nif files are decoded here. Raw NIF units are centimetres, so
`NIF_SCALE` alone lands every piece at its authored real-world size.

    python scripts/build_cyber_town.py
"""
import argparse
import io
import json
import math
import struct
import sys
from pathlib import Path

from PIL import Image

sys.path.insert(0, str(Path(__file__).parent))
from convert_worker import (  # noqa: E402
    _nif_parse, _nif_name, _nif_shape_fields, _nif_net_end,
    _nif_parents, _nif_world, _nif_shader,
)

NIF_SCALE = 0.01288          # same as DEFAULT_NIF_TO_RENDER_SCALE
TEX_PX = 384

# (rel path, x, z, rotation about Y in degrees, drop floor to y=0)
# Character stands at the origin facing +Z. The street runs along Z; buildings
# line x = Â±. Placed by authored size, not by eye.
PLACEMENTS = [
    ("city/architecture/street.nif", 0.0, 0.0, 0, True),
    ("city/architecture/building01.nif", -26.0, -10.0, 90, True),
    ("city/architecture/building09.nif", 26.0, -8.0, -90, True),
    ("city/architecture/building04.nif", 26.0, -40.0, -90, True),
    ("city/architecture/storefront.nif", -11.0, 8.0, 90, True),
    ("city/architecture/storefront.nif", 11.0, 8.0, -90, True),
    ("city/clutter/lamp01.nif", -6.0, 6.0, 0, True),
    ("city/clutter/lamp01.nif", 6.0, 6.0, 0, True),
    ("city/clutter/lamp01.nif", -6.0, 18.0, 0, True),
    ("city/clutter/lamp01.nif", 6.0, 18.0, 0, True),
    ("city/clutter/neonring_g.nif", 0.0, 14.0, 0, True),
    ("city/clutter/overhead.nif", 0.0, 4.0, 0, True),
    ("city/clutter/parkbench.nif", -5.0, 1.0, 0, True),
    ("city/clutter/parkbench.nif", 5.0, 1.0, 180, True),
    ("city/clutter/bonsai.nif", -6.5, -2.0, 0, True),
    ("city/clutter/bin.nif", 5.5, 3.0, 0, True),
    ("city/clutter/bollard01.nif", -4.0, -6.0, 0, True),
    ("city/clutter/bollard01.nif", 4.0, -6.0, 0, True),
    ("city/cars/ve1.nif", -3.2, -9.0, 12, True),
]


def _decode_static(nif_path: Path):
    """Every static BSTriShape in one .nif: world-space, Z-up -> Y-up, metres."""
    nif = _nif_parse(nif_path)
    raw = nif["raw"]
    parents = _nif_parents(nif)
    cache: dict[int, list[float]] = {}
    out = []

    for block, kind in enumerate(nif["types"]):
        if kind not in ("BSTriShape", "BSDynamicTriShape"):
            continue
        fields = _nif_shape_fields(nif, block)
        desc = fields["desc"]
        stride = (desc & 0xF) * 4
        flags = (desc >> 44) & 0xFFFF
        nv, nt = int(fields["numVertices"]), int(fields["numTriangles"])
        if stride == 0 or nv == 0 or nt == 0:
            continue
        if not (flags & 0x001 and flags & 0x002):
            continue
        start = _nif_net_end(nif, block) + 4 + 12 + 36 + 4 + 4 + 44
        if start + stride * nv + nt * 6 > len(raw):
            continue

        uv_at = (desc >> 6) & 0x3C
        nrm_at = (desc >> 14) & 0x3C
        has_nrm = bool(flags & 0x008)

        w = _nif_world(nif, block, cache, parents)
        pos = [0.0] * (nv * 3)
        nrm = [0.0] * (nv * 3)
        uv = [0.0] * (nv * 2)
        for i in range(nv):
            base = start + i * stride
            x, y, z = struct.unpack_from("<3f", raw, base)
            wx = w[0] * x + w[1] * y + w[2] * z + w[3]
            wy = w[4] * x + w[5] * y + w[6] * z + w[7]
            wz = w[8] * x + w[9] * y + w[10] * z + w[11]
            pos[i * 3] = wx * NIF_SCALE
            pos[i * 3 + 1] = wz * NIF_SCALE
            pos[i * 3 + 2] = wy * NIF_SCALE

            u, v = struct.unpack_from("<2e", raw, base + uv_at)
            uv[i * 2] = u if math.isfinite(u) else 0.0
            uv[i * 2 + 1] = 1.0 - (v if math.isfinite(v) else 0.0)

            if has_nrm:
                nrm[i * 3] = raw[base + nrm_at] / 127.5 - 1.0
                nrm[i * 3 + 1] = raw[base + nrm_at + 2] / 127.5 - 1.0
                nrm[i * 3 + 2] = raw[base + nrm_at + 1] / 127.5 - 1.0

        tris = struct.unpack_from(f"<{nt * 3}H", raw, start + stride * nv)
        idx = []
        for t in range(0, len(tris), 3):
            a, b, c = tris[t], tris[t + 1], tris[t + 2]
            if a < nv and b < nv and c < nv:
                idx.extend((a, c, b))            # glTF winding
        if not idx:
            continue
        if not has_nrm:
            nrm = _face_normals(pos, idx)

        slots, flags2 = [], 0
        if int(fields["shader"]) >= 0:
            try:
                slots, flags2 = _nif_shader(nif, int(fields["shader"]))
            except Exception:
                pass
        out.append({
            "name": f"{nif_path.stem}_{_nif_name(nif, block) or block}".replace(".", "_"),
            "positions": pos, "normals": nrm, "uvs": uv, "indices": idx,
            "albedo": (slots[0] if slots else "").replace("/", "\\"),
            "normal": (slots[1] if len(slots) > 1 else "").replace("/", "\\"),
            "double_sided": bool(flags2 & 0x10),
        })
    return out


def _face_normals(pos, idx):
    acc = [0.0] * len(pos)
    for t in range(0, len(idx), 3):
        ia, ib, ic = idx[t], idx[t + 1], idx[t + 2]
        ax, ay, az = pos[ia * 3:ia * 3 + 3]
        bx, by, bz = pos[ib * 3:ib * 3 + 3]
        cx, cy, cz = pos[ic * 3:ic * 3 + 3]
        ux, uy, uz = bx - ax, by - ay, bz - az
        vx, vy, vz = cx - ax, cy - ay, cz - az
        nx, ny, nz = uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx
        ln = (nx * nx + ny * ny + nz * nz) ** 0.5 or 1.0
        for ii in (ia, ib, ic):
            acc[ii * 3] += nx / ln
            acc[ii * 3 + 1] += ny / ln
            acc[ii * 3 + 2] += nz / ln
    for i in range(0, len(acc), 3):
        ln = (acc[i] ** 2 + acc[i + 1] ** 2 + acc[i + 2] ** 2) ** 0.5 or 1.0
        acc[i] /= ln
        acc[i + 1] /= ln
        acc[i + 2] /= ln
    return acc


def _load_texture(mod_root: Path, rel: str):
    if not rel:
        return None
    p = mod_root / rel
    if p.suffix.lower() != ".dds" or not p.is_file():
        return None
    try:
        with Image.open(p) as im:
            im = im.convert("RGBA")
            im.thumbnail((TEX_PX, TEX_PX), Image.LANCZOS)
            if im.getchannel("A").getextrema()[0] >= 250:
                im = im.convert("RGB")
            buf = io.BytesIO()
            if im.mode == "RGB":
                im.save(buf, "JPEG", quality=80, optimize=True)
                return buf.getvalue(), "image/jpeg"
            im.save(buf, "PNG", optimize=True)
            return buf.getvalue(), "image/png"
    except Exception as exc:
        print(f"  tex skip {rel}: {exc}")
        return None


def build(mod_root: Path, out: Path) -> dict:
    nodes, meshes, materials = [], [], []
    images, textures = [], []
    tex_by_path: dict[str, int] = {}
    mat_by_key: dict[tuple, int] = {}
    total_tris = 0

    def tex_id(rel: str):
        key = rel.lower()
        if not rel:
            return None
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
             "pbrMetallicRoughness": {"metallicFactor": 0.15, "roughnessFactor": 0.78},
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

    for rel, px, pz, rot, drop in PLACEMENTS:
        path = mod_root / "meshes" / "an" / rel
        if not path.is_file():
            print(f"  missing {rel}")
            continue
        shapes = _decode_static(path)
        if not shapes:
            print(f"  no static geometry in {rel}")
            continue

        floor = 0.0
        if drop:
            floor = min(min(s["positions"][1::3]) for s in shapes)
        h = math.radians(rot)
        c, sn = math.cos(h), math.sin(h)
        k = 1.0

        for s in shapes:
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
                "name": s["name"],
                "primitives": [{
                    "attributes": {}, "indices": None,
                    "material": mat_id(s["albedo"], s["normal"], s["double_sided"]),
                }],
                "_geo": s,
            })
            nodes.append({"name": s["name"], "mesh": len(meshes) - 1})
            total_tris += len(s["indices"]) // 3
        print(f"  {rel:42s} {len(shapes):3d} shapes")

    nodes.append({"name": "CyberTown", "children": list(range(len(nodes)))})
    res = _write_glb(out, nodes, len(nodes) - 1, meshes, materials, textures, images)
    res["tris"] = total_tris
    return res


def _write_glb(out, nodes, root_idx, meshes, materials, textures, images) -> dict:
    bin_buf = bytearray()
    views, accs = [], []

    def view(data: bytes, target: int | None = None) -> int:
        bin_buf.extend(b"\x00" * ((-len(bin_buf)) % 4))
        v = {"buffer": 0, "byteOffset": len(bin_buf), "byteLength": len(data)}
        if target:
            v["target"] = target
        views.append(v)
        bin_buf.extend(data)
        return len(views) - 1

    for img in images:
        img["bufferView"] = view(img.pop("bytes"))

    for mesh in meshes:
        g = mesh.pop("_geo")
        pos, nrm, uvs, idx = g["positions"], g["normals"], g["uvs"], g["indices"]
        nv = len(pos) // 3
        prim = mesh["primitives"][0]

        prim["attributes"]["POSITION"] = len(accs)
        accs.append({"bufferView": view(struct.pack(f"<{len(pos)}f", *pos), 34962),
                     "componentType": 5126, "count": nv, "type": "VEC3",
                     "min": [min(pos[0::3]), min(pos[1::3]), min(pos[2::3])],
                     "max": [max(pos[0::3]), max(pos[1::3]), max(pos[2::3])]})

        prim["attributes"]["NORMAL"] = len(accs)
        accs.append({"bufferView": view(struct.pack(f"<{len(nrm)}f", *nrm), 34962),
                     "componentType": 5126, "count": nv, "type": "VEC3"})

        prim["attributes"]["TEXCOORD_0"] = len(accs)
        accs.append({"bufferView": view(struct.pack(f"<{len(uvs)}f", *uvs), 34962),
                     "componentType": 5126, "count": nv, "type": "VEC2"})

        wide = max(idx) >= 65535
        prim["indices"] = len(accs)
        accs.append({"bufferView": view(
            struct.pack(f"<{len(idx)}{'I' if wide else 'H'}", *idx), 34963),
            "componentType": 5125 if wide else 5123,
            "count": len(idx), "type": "SCALAR"})

    doc = {
        "asset": {"version": "2.0", "generator": "CC-Kit cyber town builder"},
        "scene": 0,
        "scenes": [{"name": "CyberTown", "nodes": [root_idx]}],
        "nodes": nodes, "meshes": meshes, "materials": materials,
        "textures": textures, "images": images,
        "samplers": [{"magFilter": 9729, "minFilter": 9987,
                      "wrapS": 10497, "wrapT": 10497}],
        "accessors": accs, "bufferViews": views,
        "buffers": [{"byteLength": len(bin_buf)}],
    }
    js = json.dumps(doc, separators=(",", ":")).encode()
    js += b" " * ((-len(js)) % 4)
    bin_buf.extend(b"\x00" * ((-len(bin_buf)) % 4))

    out.parent.mkdir(parents=True, exist_ok=True)
    total = 12 + 8 + len(js) + 8 + len(bin_buf)
    with open(out, "wb") as f:
        f.write(struct.pack("<4sII", b"glTF", 2, total))
        f.write(struct.pack("<I4s", len(js), b"JSON"))
        f.write(js)
        f.write(struct.pack("<I4s", len(bin_buf), b"BIN\x00"))
        f.write(bin_buf)

    return {"out": str(out), "mb": round(total / 1048576, 2), "meshes": len(meshes),
            "materials": len(materials), "images": len(images)}


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--mod", default=r"C:\Users\kenko\Desktop\Cyber")
    ap.add_argument("--out", default=r"public/assets/rooms/cyber_town.glb")
    a = ap.parse_args()
    print(json.dumps(build(Path(a.mod), Path(a.out)), indent=2))
