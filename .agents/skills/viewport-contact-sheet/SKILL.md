---
name: viewport-contact-sheet
description: Renders one labeled contact-sheet PNG of the active animation, Front and 3/4 views across 4-6 key frames, with a fast Workbench render, a temporary camera, and full scene restore. Use after every animation polish pass, or to show the user a motion preview in a single image.
---

# viewport-contact-sheet

One image per pass instead of many screenshots. Workbench render, so lights
are not needed.

## When to trigger
- After each polish pass (visual self-check, max 3 fix loops).
- When the user asks to "show me the animation".

For a throwaway glance, the Blender MCP `look(mode="frames")` is cheaper. Use
this skill when you need a saved, labeled artifact.

## Inputs (`ARGS` dict; every key is optional)
| Key | Default | Meaning |
|---|---|---|
| `armature` | active armature, then the first armature | object to frame |
| `frames` | 5 evenly spaced: start, 25%, 50%, 75%, end | explicit frame list (4–6 recommended) |
| `views` | `{"front": 0, "three_quarter": 35}` | name → yaw in degrees around Z |
| `front_axis` | `"-Y"` | direction the character faces (`-Y`, `Y`, `X`, `-X`) |
| `size` | `512` | tile size in px |
| `out_dir` | the .blend's folder, then Blender's temp dir | output folder |
| `name` | `contact_sheet.png` | output filename |
| `keep_tiles` | `False` | keep the per-tile PNGs |

## How to invoke (Blender MCP)
```python
ARGS = {"armature": "XP32_Skeleton", "out_dir": r"<scratch dir>"}
exec(open(r"<repo>/.agents/skills/viewport-contact-sheet/scripts/render_contact_sheet.py", encoding="utf-8").read())
```
Prints JSON: `{sheet, layout:[{col,row,frame,view}], size, labels_burned}`. A
`<name>.json` sidecar with the same layout is written next to the PNG.

## Behaviour
- Stitches with Blender's bundled numpy plus `bpy.data.images`, so no Pillow is
  needed. If Pillow is importable, frame and view labels are drawn on the
  image (`labels_burned: true`). Otherwise read the labels from the sidecar:
  columns are frames left to right, rows are views top to bottom.
- A `try/finally` restores render engine, resolution, filepath, format, active
  camera and current frame, and deletes the temporary camera and images.

## Reading the sheet
Check for: mesh clipping, broken silhouette, shoulder or wrist candy-wrapper
twist, feet below the floor, hands passing through the body.

In long sessions (>150k tokens), delegate the PNG read to a subagent that
returns text only.
