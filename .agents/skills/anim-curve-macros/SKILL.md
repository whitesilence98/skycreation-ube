---
name: anim-curve-macros
description: Importable bpy helpers for non-destructive animation polish. Covers versioned Action clones, quaternion flip repair, chain overlap offsets (loop-safe), NLA breathing layers, loop tangent matching, snappy easing, key thinning for baked clips, and baking NLA layers to one Action. Works on Blender 4.0–5.x (legacy and slotted Actions).
---

# anim-curve-macros

Use these instead of writing ad-hoc `bpy` key code. Every macro returns a
small dict describing what changed, ready to paste into the pass report.

## How to load (Blender MCP)
```python
exec(open(r"<repo>/.agents/skills/anim-curve-macros/scripts/curve_macros.py", encoding="utf-8").read())
# all functions are now in scope
res = duplicate_action("XP32_Skeleton", suffix="polish_v1")
```
Or `sys.path.insert(0, r"<repo>/.agents/skills/anim-curve-macros/scripts"); import curve_macros as cm`.

## Functions
| Function | Purpose |
|---|---|
| `iter_fcurves(action, slot=None)` | Yields F-curves from both legacy and slotted Actions |
| `duplicate_action(armature_name, suffix="polish_v1")` | Clones the active Action to `<name>_<suffix>`, auto-bumps `vN`, reassigns the slot, fake-users the source |
| `fix_quaternion_discontinuity(action, bone_names=None)` | Flips the sign of quaternion keys whose dot product with the previous key is < 0 |
| `offset_bone_chain(action, bone_chain, frame_step=2, wrap=True, frame_range=None)` | Delays each child by `i*frame_step`; `wrap=True` keeps loops seamless |
| `add_breathing_cycle(action, chest_bone, spine_bone, period_frames=90, amplitude_deg=1.2, armature_name=None, axis="X")` | Builds a `<action>_breath` Action on an NLA COMBINE strip; main keys untouched |
| `normalize_loop_tangents(action, start_frame, end_frame, bone_names=None)` | End key value = start; start/end Bezier slopes are averaged and matched |
| `apply_snappy_easing(action, bone_names, ease_strength=0.75, force=False)` | Fast-in, cushioned ease-out handles; holds stay flat. Refuses dense keys unless `force` |
| `thin_keys(action, bone_names=None, tolerance=0.002)` | Douglas–Peucker key reduction; channels of one property (e.g. the 4 quaternion curves) keep the same frames |
| `bake_layers(armature_name, name=None, frame_range=None)` | Samples the evaluated pose (active Action + NLA) into one new Action for export |

`bone_names` and `bone_chain` take exact bone names. Resolve them from the
auditor output or `presets/xp32.json`, never by guessing.

## Order of operations for a baked clip
1. `duplicate_action`
2. `fix_quaternion_discontinuity`
3. `thin_keys` (dense clips only)
4. `offset_bone_chain` (overlap) and `apply_snappy_easing` (only on bones that actually move)
5. `add_breathing_cycle` (when the auditor reports dead holds)
6. `normalize_loop_tangents` (loops)
7. `bake_layers` before GLB export, if any NLA layer was added

## Caveats
- `offset_bone_chain(wrap=True)` and `thin_keys` rebuild keys with
  `AUTO_CLAMPED` handles. Run easing after them, not before.
- With a breathing layer present, `add_breathing_cycle` switches the active
  Action's blend to `COMBINE` so the NLA strip under it still evaluates.
  `bake_layers` restores a single `REPLACE` Action.
- glTF `ACTIONS` export ignores NLA layers. Always bake first.
