"""
blender-anim-auditor / audit_action.py

Read-only animation diagnostic for an armature's active Action.
Blender 4.0 - 5.x (legacy action.fcurves and slotted channelbags).

Usage (Blender MCP / exec):
    ARGS = {"armature": "XP32_Skeleton", "preset": r"<path>/presets/xp32.json"}
    exec(open(r"<path>/scripts/audit_action.py", encoding="utf-8").read())

Usage (headless):
    blender file.blend -b --python audit_action.py -- '{"armature":"XP32_Skeleton"}'

Prints one compact JSON line. Never writes keys; restores the current frame.
"""

import fnmatch
import json
import math
import os
import sys

import bpy
from mathutils import Quaternion

DEFAULTS = {
    "armature": None,
    "preset": None,
    "groups": None,
    "ground_z": None,
    "contact_tol": 0.02,
    "skate_cm": 1.5,
    "gimbal_deg": 45.0,
    "seam_deg": 0.5,
    "seam_cm": 0.5,
    "still_deg": 0.05,
    "dead_hold_frames": 45,
    "step": 1,
    "max_items": 20,
}

FALLBACK_GROUPS = {
    "feet": ["*Foot*", "*foot*"],
    "toes": ["*Toe*", "*toe*"],
    "upper": ["*Spine*", "*spine*", "*Chest*", "*chest*", "*Clavicle*", "*UpperArm*", "*Forearm*", "*upper_arm*", "*forearm*"],
    "head": ["*Neck*", "*neck*", "*Head*", "*head*"],
    "hands": ["*Hand*", "*hand*", "*Finger*", "*finger*"],
}


# ---------------------------------------------------------------- args / preset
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


def _load_preset(p):
    if isinstance(p, dict):
        return p
    path = p
    if not path:
        here = globals().get("__file__")
        if here:
            path = os.path.join(os.path.dirname(os.path.abspath(here)), "..", "presets", "xp32.json")
    if path and os.path.isfile(path):
        try:
            with open(path, encoding="utf-8") as f:
                return json.load(f)
        except (OSError, ValueError):
            return {}
    return {}


def _match(name, patterns):
    return any(fnmatch.fnmatchcase(name, p) for p in (patterns or []))


# ---------------------------------------------------------------- action access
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
                        h = getattr(cb, "slot_handle", None)
                        if cb_slot is None and h is not None and h != getattr(slot, "handle", h):
                            continue
                    yield from cb.fcurves
        return
    legacy = getattr(action, "fcurves", None)
    if legacy is not None:
        yield from legacy


def _bone_of(fc):
    dp = fc.data_path
    if dp.startswith('pose.bones["'):
        return dp.split('"')[1]
    return None


def _prop_of(fc):
    return fc.data_path.rsplit(".", 1)[-1]


def _find_armature(name):
    if name:
        ob = bpy.data.objects.get(name)
        return ob if ob and ob.type == "ARMATURE" else None
    ob = bpy.context.view_layer.objects.active if bpy.context.view_layer else None
    if ob and ob.type == "ARMATURE":
        return ob
    return next((o for o in bpy.data.objects if o.type == "ARMATURE"), None)


def _local_quat(pb):
    if pb.rotation_mode == "QUATERNION":
        return pb.rotation_quaternion.copy().normalized()
    return pb.matrix_basis.to_quaternion().normalized()


def _angle_deg(qa, qb):
    d = abs(qa.dot(qb))
    return math.degrees(2.0 * math.acos(min(1.0, d)))


# ---------------------------------------------------------------- checks
def _quat_flips(action, slot, bones_ok, cap):
    by_bone = {}
    for fc in iter_fcurves(action, slot):
        b = _bone_of(fc)
        if b and bones_ok(b) and _prop_of(fc) == "rotation_quaternion" and 0 <= fc.array_index <= 3:
            by_bone.setdefault(b, {})[fc.array_index] = fc
    out = []
    for b, chans in by_bone.items():
        if len(chans) != 4:
            continue
        frames = sorted({kp.co.x for fc in chans.values() for kp in fc.keyframe_points})
        prev = None
        for f in frames:
            q = Quaternion([chans[i].evaluate(f) for i in range(4)])
            if prev is not None and prev.dot(q) < 0.0:
                out.append({"bone": b, "frame": round(f, 2)})
                if len(out) >= cap:
                    return out
            prev = q
    return out


def _gimbal_spikes(action, slot, bones_ok, thresh_deg, cap):
    out = []
    for fc in iter_fcurves(action, slot):
        b = _bone_of(fc)
        if not b or not bones_ok(b) or _prop_of(fc) != "rotation_euler":
            continue
        kps = fc.keyframe_points
        for i in range(1, len(kps)):
            jump = math.degrees(abs(kps[i].co.y - kps[i - 1].co.y))
            if jump > thresh_deg:
                out.append({"bone": b, "axis": "XYZ"[fc.array_index % 3],
                            "frame": round(kps[i].co.x, 2), "jump_deg": round(jump, 1)})
                if len(out) >= cap:
                    return out
    return out


def _runs(flags):
    """Yield (start_idx, end_idx) of consecutive True runs."""
    start = None
    for i, f in enumerate(flags):
        if f and start is None:
            start = i
        elif not f and start is not None:
            yield start, i - 1
            start = None
    if start is not None:
        yield start, len(flags) - 1


# ---------------------------------------------------------------- main
def run(args):
    out = {"warnings": []}
    W = out["warnings"]
    sc = bpy.context.scene
    out["fps"] = round(sc.render.fps / (sc.render.fps_base or 1.0), 3)
    fs, fe = int(sc.frame_start), int(sc.frame_end)
    out["range"] = [fs, fe]

    arm = _find_armature(args.get("armature"))
    if arm is None:
        W.append("no armature found")
        return out
    out["armature"] = arm.name

    preset = _load_preset(args.get("preset"))
    groups = dict(FALLBACK_GROUPS)
    groups.update(preset.get("groups") or {})
    groups.update(args.get("groups") or {})
    ignore = list(preset.get("ignore") or []) + list(args.get("ignore") or [])
    if not preset:
        W.append("no preset loaded; using generic bone-name patterns")

    def bones_ok(name):
        return not _match(name, ignore)

    ad = arm.animation_data
    action = ad.action if ad else None
    slot = getattr(ad, "action_slot", None) if ad else None
    out["action"] = action.name if action else None
    out["slot"] = getattr(slot, "identifier", None) if slot else None
    out["slot_ok"] = True
    if action is None:
        out["slot_ok"] = False
        W.append("armature has no active Action")
    elif hasattr(action, "slots") and len(action.slots):
        if slot is None:
            out["slot_ok"] = False
            W.append("Action has slots but none is assigned: nothing will play")
        elif getattr(slot, "identifier", "") != "OB" + arm.name:
            W.append("slot identifier %r does not match 'OB%s' (fine if intentional)" % (slot.identifier, arm.name))

    fcs = list(iter_fcurves(action, slot)) if action else []
    out["fcurves"] = len(fcs)
    out["keys_total"] = sum(len(fc.keyframe_points) for fc in fcs)
    if action is not None and not fcs:
        out["slot_ok"] = False
        W.append("no F-curves for this slot: Action is empty or slot mismatched")
    keyed = {b for b in (_bone_of(fc) for fc in fcs) if b}
    out["bones_keyed"] = len(keyed)
    if action is not None:
        ar = action.frame_range
        if int(ar[0]) != fs or int(ar[1]) != fe:
            W.append("scene range %s differs from Action range [%g, %g]" % ([fs, fe], ar[0], ar[1]))

    modes = {}
    for pb in arm.pose.bones:
        modes[pb.rotation_mode] = modes.get(pb.rotation_mode, 0) + 1
    out["rot_modes"] = modes

    cap = int(args["max_items"])
    out["quat_flips"] = _quat_flips(action, slot, bones_ok, cap) if action else []
    out["gimbal_spikes"] = _gimbal_spikes(action, slot, bones_ok, float(args["gimbal_deg"]), cap) if action else []

    # ---- sampled checks
    names = [pb.name for pb in arm.pose.bones if bones_ok(pb.name)]
    foot_bones = [n for n in names if _match(n, groups.get("feet")) or _match(n, groups.get("toes"))]
    hold_bones = [n for n in names if _match(n, groups.get("upper")) or _match(n, groups.get("head"))
                  or _match(n, groups.get("hands"))]
    if not foot_bones:
        W.append("no foot/toe bones matched; foot-skate skipped")
    if not hold_bones:
        W.append("no upper/head/hand bones matched; dead-hold skipped")

    step = max(1, int(args["step"]))
    frames = list(range(fs, fe + 1, step))
    if frames and frames[-1] != fe:
        frames.append(fe)

    mw = arm.matrix_world
    pbs = arm.pose.bones
    foot_pos = {n: [] for n in foot_bones}
    hold_rot = {n: [] for n in hold_bones}
    seam = {}
    cur = sc.frame_current
    try:
        for f in frames:
            sc.frame_set(f)
            for n in foot_bones:
                foot_pos[n].append((mw @ pbs[n].head).copy())
            for n in hold_bones:
                hold_rot[n].append(_local_quat(pbs[n]))
            if f in (fs, fe):
                seam[f] = {n: pbs[n].matrix_basis.copy() for n in names}
    finally:
        sc.frame_set(cur)

    # foot skate
    skate = []
    if foot_bones and frames:
        tol = float(args["contact_tol"])
        gz = args.get("ground_z")
        if gz is None:
            gz = min(p.z for n in foot_bones for p in foot_pos[n]) + tol
        else:
            gz = float(gz) + tol
        out["ground_z"] = round(gz, 4)
        lim = float(args["skate_cm"]) / 100.0
        for n in foot_bones:
            ps = foot_pos[n]
            for a, b in _runs([p.z <= gz for p in ps]):
                if b <= a:
                    continue
                o = ps[a]
                drift = max(math.hypot(p.x - o.x, p.y - o.y) for p in ps[a:b + 1])
                if drift > lim:
                    skate.append({"bone": n, "frames": [frames[a], frames[b]], "drift_cm": round(drift * 100, 2)})
        skate.sort(key=lambda r: -r["drift_cm"])
    out["foot_skate"] = skate[:cap]

    # loop seam
    if fs in seam and fe in seam:
        worst = (0.0, 0.0, None)
        over = 0
        for n in names:
            ma, mb = seam[fs][n], seam[fe][n]
            rd = _angle_deg(ma.to_quaternion(), mb.to_quaternion())
            ld = (ma.to_translation() - mb.to_translation()).length * 100.0
            if rd > float(args["seam_deg"]) or ld > float(args["seam_cm"]):
                over += 1
            if rd + ld > worst[0] + worst[1]:
                worst = (rd, ld, n)
        out["loop_seam"] = {"max_rot_deg": round(worst[0], 3), "max_loc_cm": round(worst[1], 3),
                            "worst_bone": worst[2], "bones_over_tol": over}
    else:
        out["loop_seam"] = {}

    # dead holds
    holds = []
    need = max(2, int(math.ceil(int(args["dead_hold_frames"]) / step)))
    still = float(args["still_deg"])
    for n in hold_bones:
        qs = hold_rot[n]
        i = 0
        while i < len(qs):
            j = i
            while j + 1 < len(qs) and _angle_deg(qs[i], qs[j + 1]) < still:
                j += 1
            if j - i + 1 >= need:
                holds.append({"bone": n, "frames": [frames[i], frames[j]]})
            i = j + 1
    holds.sort(key=lambda r: r["frames"][0] - r["frames"][1])
    out["dead_holds"] = holds[:cap]
    if len(holds) > cap:
        W.append("dead_holds truncated: %d total" % len(holds))
    return out


try:
    _result = run(_load_args())
except Exception as exc:  # report, never raise into the MCP bridge
    _result = {"warnings": ["audit failed: %s: %s" % (type(exc).__name__, exc)]}
print(json.dumps(_result, separators=(",", ":")))
