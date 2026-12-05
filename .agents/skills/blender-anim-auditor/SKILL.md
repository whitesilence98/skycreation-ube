---
name: blender-anim-auditor
description: Read-only Blender animation diagnostic. Returns compact JSON with scene FPS/range, active Action + slot, key counts, rotation modes, foot-skate, quaternion flips, Euler gimbal spikes, loop seam delta, and dead holds. Use before any animation edit, after each polish pass, or when a clip "won't play" or "looks static".
---

# blender-anim-auditor

Read-only: never writes keys or changes the selection; restores the current
frame. Works on Blender 4.0–5.x (legacy `action.fcurves` and slotted
channelbags).

## When to trigger
- Before the first edit on any clip (inspect-first rule).
- After each polish pass, to compare numbers.
- When an animation does not play: check `slot_ok` and `keys_total`.

## Inputs (`ARGS` dict; every key is optional)
| Key | Default | Meaning |
|---|---|---|
| `armature` | active armature, then the first armature | object name |
| `preset` | `../presets/xp32.json` next to the script | path or dict with `groups` / `ignore` |
| `groups` | from preset | overrides individual groups (`feet`, `toes`, `upper`, `head`, `hands`) |
| `ground_z` | auto: lowest foot Z + `contact_tol` | contact height in metres |
| `contact_tol` | `0.02` | metres above ground still counted as contact |
| `skate_cm` | `1.5` | horizontal drift during contact that gets reported |
| `gimbal_deg` | `45` | Euler jump between keys that gets reported |
| `seam_deg` / `seam_cm` | `0.5` / `0.5` | loop seam tolerance |
| `still_deg` | `0.05` | angle below which a bone counts as static |
| `dead_hold_frames` | `45` | minimum static span that gets reported |
| `step` | `1` | sampling step in frames |
| `max_items` | `20` | cap for each list |

Patterns use `fnmatch` syntax (`NPC ? Foot*`). Bones matching `ignore` are
skipped in every check.

## How to invoke (Blender MCP)
```python
ARGS = {"armature": "XP32_Skeleton",
        "preset": r"<repo>/.agents/skills/blender-anim-auditor/presets/xp32.json"}
exec(open(r"<repo>/.agents/skills/blender-anim-auditor/scripts/audit_action.py", encoding="utf-8").read())
```
Pass the code through `execute_blender_code`. Under `exec` the script has no
`__file__`, so always pass `preset` explicitly. It prints a single JSON line.

Headless: `blender file.blend -b --python audit_action.py -- '{"armature":"XP32_Skeleton"}'`

## Output keys
`fps, range, armature, action, slot, slot_ok, keys_total, fcurves, rot_modes,
foot_skate[], quat_flips[], gimbal_spikes[], loop_seam{}, dead_holds[], warnings[]`

## Reading it
- `slot_ok: false` or `keys_total: 0`: the clip will not play. Fix the assignment first.
- Many `quat_flips`: run `fix_quaternion_discontinuity`.
- `loop_seam.max_rot_deg` above tolerance: run `normalize_loop_tangents`.
- `dead_holds` on upper body or head: breathing, micro shifts, finger relax.
- `foot_skate`: pin the foot, or counter-animate COM/pelvis over those frames.
