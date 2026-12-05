"""
anim-curve-macros / curve_macros.py

Importable bpy helpers for non-destructive animation polish.
Blender 4.0 - 5.x: handles legacy `action.fcurves` and slotted Actions
(layers -> strips -> channelbags, `animation_data.action_slot`).

Load:
    exec(open(r"<path>/curve_macros.py", encoding="utf-8").read())
or:
    sys.path.insert(0, r"<path>"); import curve_macros as cm

Every public function returns a small dict describing what changed.
"""

import math
import re

import bpy
from mathutils import Quaternion

__all__ = [
    "iter_fcurves", "duplicate_action", "fix_quaternion_discontinuity",
    "offset_bone_chain", "add_breathing_cycle", "normalize_loop_tangents",
    "apply_snappy_easing", "thin_keys", "bake_layers",
]

EPS = 1e-4


# ============================================================ low-level access
def iter_fcurves(action, slot=None):
    """Yield F-curves for legacy (<4.4) and slotted (4.4+/5.x) Actions."""
    if action is None:
        return
    layers = getattr(action, "layers", None)
    if layers and len(layers):
        for layer in layers:
            for strip in layer.strips:
                for cb in getattr(strip, "channelbags", ()):
                    if slot is not None:
                        cb_slot = getattr(cb, "slot", None)
                        if cb_slot is not None and cb_slot != slot:
                            continue
                    yield from cb.fcurves
        return
    legacy = getattr(action, "fcurves", None)
    if legacy is not None:
        yield from legacy


def _ensure_fcurve(action, arm, data_path, index):
    if hasattr(action, "fcurve_ensure_for_datablock"):  # 4.4+ (creates slot + channelbag)
        return action.fcurve_ensure_for_datablock(arm, data_path, index=index)
    fc = action.fcurves.find(data_path, index=index)
    return fc if fc is not None else action.fcurves.new(data_path, index=index)


def _bone_of(fc):
    dp = fc.data_path
    return dp.split('"')[1] if dp.startswith('pose.bones["') else None


def _prop_of(fc):
    return fc.data_path.rsplit(".", 1)[-1]


def _curves_for(action, bone_names=None, props=None):
    want = set(bone_names) if bone_names else None
    for fc in iter_fcurves(action):
        b = _bone_of(fc)
        if b is None or (want is not None and b not in want):
            continue
        if props and _prop_of(fc) not in props:
            continue
        yield b, fc


def _armature_for(action, armature_name=None):
    if armature_name:
        ob = bpy.data.objects.get(armature_name)
        return ob if ob and ob.type == "ARMATURE" else None
    for ob in bpy.data.objects:
        if ob.type == "ARMATURE" and ob.animation_data and ob.animation_data.action == action:
            return ob
    return None


def _key_at(fc, frame, tol=0.5):
    best, bd = None, tol
    for kp in fc.keyframe_points:
        d = abs(kp.co.x - frame)
        if d <= bd:
            best, bd = kp, d
    return best


def _rewrite(fc, pts, interpolation="BEZIER"):
    """Replace all keys on fc with (frame, value) pairs; AUTO_CLAMPED handles."""
    kps = fc.keyframe_points
    for i in range(len(kps) - 1, -1, -1):
        kps.remove(kps[i], fast=True)
    if pts:
        kps.add(len(pts))
        for kp, (x, y) in zip(kps, pts):
            kp.co = (x, y)
            kp.interpolation = interpolation
            kp.handle_left_type = kp.handle_right_type = "AUTO_CLAMPED"
    fc.update()


def _assign(arm, action):
    ad = arm.animation_data or arm.animation_data_create()
    ad.action = action
    if hasattr(ad, "action_slot") and hasattr(action, "slots") and len(action.slots):
        want = "OB" + arm.name
        slot = next((s for s in action.slots if s.identifier == want), action.slots[0])
        ad.action_slot = slot
    return ad


# ============================================================ duplicate_action
def duplicate_action(armature_name, suffix="polish_v1"):
    """Clone the active Action to <base>_<suffix> (auto-bumps vN) and assign it."""
    arm = bpy.data.objects.get(armature_name)
    if arm is None or arm.type != "ARMATURE":
        return {"ok": False, "error": "armature %r not found" % armature_name}
    ad = arm.animation_data
    src = ad.action if ad else None
    if src is None:
        return {"ok": False, "error": "armature has no active Action"}

    base = re.sub(r"_polish_v\d+$", "", src.name)
    m = re.match(r"^(.*?)(\d+)$", suffix)
    prefix, n = (m.group(1), int(m.group(2))) if m else (suffix, None)
    name = "%s_%s" % (base, suffix)
    while bpy.data.actions.get(name) is not None:
        n = (n or 1) + 1
        name = "%s_%s%d" % (base, prefix, n)

    old_slot_id = getattr(getattr(ad, "action_slot", None), "identifier", None)
    src.use_fake_user = True  # keep rollback baseline alive even at 0 users
    new = src.copy()
    new.name = name
    ad.action = new
    if hasattr(ad, "action_slot") and hasattr(new, "slots") and len(new.slots):
        slot = next((s for s in new.slots if s.identifier == old_slot_id), None) \
            or next((s for s in new.slots if s.identifier == "OB" + arm.name), new.slots[0])
        ad.action_slot = slot
    return {"ok": True, "source": src.name, "action": new.name,
            "slot": getattr(getattr(ad, "action_slot", None), "identifier", None)}


# ============================================================ quaternion flips
def fix_quaternion_discontinuity(action, bone_names=None):
    """Negate quaternion keys whose dot with the previous key is < 0."""
    by_bone = {}
    for b, fc in _curves_for(action, bone_names, {"rotation_quaternion"}):
        if 0 <= fc.array_index <= 3:
            by_bone.setdefault(b, {})[fc.array_index] = fc
    fixed, skipped = {}, []
    for b, ch in by_bone.items():
        if len(ch) != 4:
            skipped.append(b)
            continue
        maps = [{round(kp.co.x, 3): kp for kp in ch[i].keyframe_points} for i in range(4)]
        frames = sorted(set(maps[0]) & set(maps[1]) & set(maps[2]) & set(maps[3]))
        if len(frames) != len(maps[0]):
            skipped.append(b)  # misaligned keys; ponytail: resample first if this shows up
        prev, count = None, 0
        for f in frames:
            kps = [maps[i][f] for i in range(4)]
            q = Quaternion([kp.co.y for kp in kps])
            if prev is not None and prev.dot(q) < 0.0:
                for kp in kps:
                    kp.co.y = -kp.co.y
                    kp.handle_left.y = -kp.handle_left.y
                    kp.handle_right.y = -kp.handle_right.y
                q.negate()
                count += 1
            prev = q
        if count:
            for fc in ch.values():
                fc.update()
            fixed[b] = count
    return {"bones_fixed": fixed, "skipped_misaligned": skipped}


# ============================================================ overlap offsets
def offset_bone_chain(action, bone_chain, frame_step=2, wrap=True, frame_range=None):
    """Delay bone i of a parent->child chain by i*frame_step frames.

    wrap=True treats the clip as a loop: keys pushed past the end re-enter at
    the start and the end key is re-matched to the start, so the seam holds.
    """
    fs, fe = frame_range or tuple(action.frame_range)
    period = fe - fs
    if wrap and period <= 0:
        return {"ok": False, "error": "empty frame range"}
    present = {b for b, _ in _curves_for(action, bone_chain)}
    shifted, missing = {}, [b for b in bone_chain if b not in present]
    for i, bone in enumerate(bone_chain):
        shift = i * frame_step
        if shift == 0 or bone in missing:
            continue
        n = 0
        for _, fc in _curves_for(action, [bone]):
            kps = fc.keyframe_points
            if not len(kps):
                continue
            if not wrap:
                for kp in kps:
                    kp.co.x += shift
                    kp.handle_left.x += shift
                    kp.handle_right.x += shift
                fc.update()
            else:
                seam_val = fc.evaluate(fe - shift)  # new(fs) == old(fe - shift)
                interp = kps[0].interpolation
                pts = {}
                for kp in kps:
                    if abs(kp.co.x - fe) < EPS:
                        continue  # closing key duplicates the start pose
                    x = fs + ((kp.co.x - fs + shift) % period)
                    pts[round(x, 4)] = kp.co.y
                pts[round(fs, 4)] = seam_val
                pts[round(fe, 4)] = seam_val
                _rewrite(fc, sorted(pts.items()), interp)
            n += 1
        shifted[bone] = {"frames": shift, "fcurves": n}
    return {"shifted": shifted, "missing": missing, "wrap": wrap}


# ============================================================ breathing layer
def add_breathing_cycle(action, chest_bone, spine_bone, period_frames=90, amplitude_deg=1.2,
                        armature_name=None, axis="X"):
    """Put a looping breath on its own Action + NLA COMBINE strip.

    The main Action's keys are never touched. The active Action is switched to
    COMBINE blending so it layers on top of the breath strip. Call
    bake_layers() before export.
    """
    arm = _armature_for(action, armature_name)
    if arm is None:
        return {"ok": False, "error": "no armature uses this Action (pass armature_name)"}
    bones = [(b, s) for b, s in ((chest_bone, 1.0), (spine_bone, 0.5)) if b and b in arm.pose.bones]
    if not bones:
        return {"ok": False, "error": "breathing bones not found on armature"}
    ax = {"X": 1, "Y": 2, "Z": 3}.get(axis.upper(), 1)

    name = action.name + "_breath"
    old = bpy.data.actions.get(name)
    if old is not None:
        bpy.data.actions.remove(old)
    breath = bpy.data.actions.new(name)

    steps = 8
    period = max(4, int(period_frames))
    for bone, scale in bones:
        pb = arm.pose.bones[bone]
        quat = pb.rotation_mode == "QUATERNION"
        prop = "rotation_quaternion" if quat else "rotation_euler"
        path = 'pose.bones["%s"].%s' % (bone, prop)
        idx = range(4) if quat else [ax - 1]
        curves = {i: _ensure_fcurve(breath, arm, path, i) for i in idx}
        for k in range(steps + 1):
            f = period * k / steps
            a = math.radians(amplitude_deg * scale) * math.sin(2 * math.pi * k / steps)
            if quat:
                vals = [math.cos(a / 2), 0.0, 0.0, 0.0]
                vals[ax] = math.sin(a / 2)
                for i in range(4):
                    curves[i].keyframe_points.insert(f, vals[i], options={"FAST"})
            else:
                curves[ax - 1].keyframe_points.insert(f, a, options={"FAST"})
        for fc in curves.values():
            fc.update()

    ad = arm.animation_data or arm.animation_data_create()
    for t in [t for t in ad.nla_tracks if t.name == "Breath"]:
        ad.nla_tracks.remove(t)
    track = ad.nla_tracks.new()
    track.name = "Breath"
    fs, fe = action.frame_range
    strip = track.strips.new(name, int(fs), breath)
    if hasattr(strip, "action_slot") and hasattr(breath, "slots") and len(breath.slots):
        strip.action_slot = breath.slots[0]
    strip.blend_type = "COMBINE"
    strip.extrapolation = "NOTHING"
    strip.repeat = max(1.0, math.ceil((fe - fs) / period))
    ad.use_nla = True
    ad.action_blend_type = "COMBINE"
    return {"ok": True, "breath_action": name, "track": track.name,
            "bones": [b for b, _ in bones], "period": period, "amplitude_deg": amplitude_deg}


# ============================================================ loop tangents
def normalize_loop_tangents(action, start_frame, end_frame, bone_names=None):
    """Match end key value to start and give both the same Bezier slope."""
    changed, no_keys = 0, 0
    for _, fc in _curves_for(action, bone_names):
        a, b = _key_at(fc, start_frame), _key_at(fc, end_frame)
        if a is None or b is None or a == b:
            no_keys += 1
            continue
        b.co.y = a.co.y
        dx_out = max(a.handle_right.x - a.co.x, EPS)
        dx_in = max(b.co.x - b.handle_left.x, EPS)
        s_out = (a.handle_right.y - a.co.y) / dx_out
        s_in = (b.co.y - b.handle_left.y) / dx_in
        s = 0.5 * (s_out + s_in)
        for kp in (a, b):
            kp.handle_left_type = kp.handle_right_type = "FREE"
        a.handle_right.y = a.co.y + s * dx_out
        a.handle_left.y = a.co.y - s * (a.co.x - a.handle_left.x)
        b.handle_left.y = b.co.y - s * dx_in
        b.handle_right.y = b.co.y + s * (b.handle_right.x - b.co.x)
        fc.update()
        changed += 1
    return {"fcurves_matched": changed, "fcurves_missing_keys": no_keys,
            "range": [start_frame, end_frame]}


# ============================================================ snappy easing
def apply_snappy_easing(action, bone_names, ease_strength=0.75, force=False):
    """Fast-in / cushioned ease-out handles per segment; holds stay flat.

    Refuses dense (baked) curves unless force=True: run thin_keys first.
    """
    k = max(0.0, min(1.0, float(ease_strength)))
    shaped, dense = 0, []
    for b, fc in _curves_for(action, bone_names):
        kps = fc.keyframe_points
        if len(kps) < 2:
            continue
        gaps = sorted(kps[i + 1].co.x - kps[i].co.x for i in range(len(kps) - 1))
        if gaps[len(gaps) // 2] <= 1.5 and not force:
            dense.append(b)
            continue
        for kp in kps:
            kp.interpolation = "BEZIER"
            kp.handle_left_type = kp.handle_right_type = "FREE"
        for i in range(len(kps) - 1):
            p, q = kps[i], kps[i + 1]
            dx, dy = q.co.x - p.co.x, q.co.y - p.co.y
            if dx <= EPS:
                continue
            if abs(dy) < 1e-5:  # hold: flat both sides, crisp
                p.handle_right = (p.co.x + dx / 3, p.co.y)
                q.handle_left = (q.co.x - dx / 3, q.co.y)
                continue
            out_len = dx * (1 / 3) * (1 - 0.6 * k)       # short, steep departure
            p.handle_right = (p.co.x + out_len, p.co.y + out_len * (dy / dx) * (1 + k))
            in_len = dx * (1 / 3 + 0.4 * k)               # long, flat arrival
            q.handle_left = (q.co.x - in_len, q.co.y)
        first, last = kps[0], kps[-1]
        first.handle_left = (first.co.x - 1.0, first.co.y)
        last.handle_right = (last.co.x + 1.0, last.co.y)
        fc.update()
        shaped += 1
    out = {"fcurves_shaped": shaped, "ease_strength": k}
    if dense:
        out["skipped_dense_bones"] = sorted(set(dense))
        out["hint"] = "dense keys: run thin_keys() first or pass force=True"
    return out


# ============================================================ key thinning
def _rdp(pts, tol):
    keep = {0, len(pts) - 1}
    stack = [(0, len(pts) - 1)]
    while stack:
        a, b = stack.pop()
        if b <= a + 1:
            continue
        (x0, y0), (x1, y1) = pts[a], pts[b]
        best, bi = -1.0, -1
        for i in range(a + 1, b):
            x, y = pts[i]
            t = (x - x0) / (x1 - x0) if x1 != x0 else 0.0
            err = abs(y - (y0 + t * (y1 - y0)))
            if err > best:
                best, bi = err, i
        if best > tol:
            keep.add(bi)
            stack.append((a, bi))
            stack.append((bi, b))
    return keep


def thin_keys(action, bone_names=None, tolerance=0.002):
    """Douglas-Peucker key reduction. Channels of one property keep identical frames."""
    groups = {}
    for b, fc in _curves_for(action, bone_names):
        groups.setdefault((b, _prop_of(fc)), []).append(fc)
    before = after = 0
    for curves in groups.values():
        keep_frames = set()
        for fc in curves:
            pts = [(kp.co.x, kp.co.y) for kp in fc.keyframe_points]
            before += len(pts)
            if len(pts) <= 2:
                keep_frames.update(round(x, 3) for x, _ in pts)
                continue
            keep_frames.update(round(pts[i][0], 3) for i in _rdp(pts, tolerance))
        for fc in curves:
            interp = fc.keyframe_points[0].interpolation if len(fc.keyframe_points) else "BEZIER"
            pts = [(kp.co.x, kp.co.y) for kp in fc.keyframe_points if round(kp.co.x, 3) in keep_frames]
            _rewrite(fc, pts, "BEZIER" if interp == "LINEAR" else interp)
            after += len(pts)
    return {"keys_before": before, "keys_after": after,
            "reduction_pct": round(100.0 * (1 - after / before), 1) if before else 0.0,
            "tolerance": tolerance}


# ============================================================ bake layers
def bake_layers(armature_name, name=None, frame_range=None):
    """Sample the evaluated pose (active Action + NLA) into one REPLACE Action."""
    arm = bpy.data.objects.get(armature_name)
    if arm is None or arm.type != "ARMATURE":
        return {"ok": False, "error": "armature %r not found" % armature_name}
    sc = bpy.context.scene
    ad = arm.animation_data
    src = ad.action if ad else None
    fs, fe = frame_range or (int(sc.frame_start), int(sc.frame_end))
    name = name or ((src.name if src else arm.name) + "_baked")

    frames = list(range(int(fs), int(fe) + 1))
    samples = {pb.name: [] for pb in arm.pose.bones}
    cur = sc.frame_current
    try:
        for f in frames:
            sc.frame_set(f)
            for pb in arm.pose.bones:
                rot = pb.rotation_quaternion if pb.rotation_mode == "QUATERNION" else pb.rotation_euler
                samples[pb.name].append((tuple(pb.location), tuple(rot), tuple(pb.scale)))
    finally:
        sc.frame_set(cur)

    old = bpy.data.actions.get(name)
    if old is not None:
        bpy.data.actions.remove(old)
    out = bpy.data.actions.new(name)
    for pb in arm.pose.bones:
        rprop = "rotation_quaternion" if pb.rotation_mode == "QUATERNION" else "rotation_euler"
        data = samples[pb.name]
        for slot_i, prop in enumerate(("location", rprop, "scale")):
            width = len(data[0][slot_i]) if data else 0
            for i in range(width):
                fc = _ensure_fcurve(out, arm, 'pose.bones["%s"].%s' % (pb.name, prop), i)
                kps = fc.keyframe_points
                kps.add(len(frames))
                co = []
                for f, d in zip(frames, data):
                    co.extend((float(f), d[slot_i][i]))
                kps.foreach_set("co", co)
                fc.update()

    ad = _assign(arm, out)
    ad.action_blend_type = "REPLACE"
    for t in ad.nla_tracks:
        t.mute = True
    return {"ok": True, "action": out.name, "source": src.name if src else None,
            "frames": [int(fs), int(fe)], "bones": len(samples), "nla_muted": len(ad.nla_tracks)}
