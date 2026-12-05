# Blender Animation Polish Pipeline

The workspace agent `blender-anim-polish` and three skills under `.agents/skills/` polish XP32 clips (idle, sit, lie, workout) inside Blender and export them as GLB.

```
audit (blender-anim-auditor)
  → duplicate_action (_polish_vN)
  → macros (anim-curve-macros)
  → contact sheet (viewport-contact-sheet), max 3 loops
  → bake_layers → GLB export
```

## 1. MCP configuration (sample, wire manually)

The Blender side needs the `blender_mcp.py` add-on enabled. In the N-panel, open **BlenderMCP → Connect**.

```json
{
  "mcpServers": {
    "blender": {
      "command": "uvx",
      "args": ["blender-mcp"]
    }
  }
}
```

The agent calls `execute_blender_code` and passes `ARGS` plus `exec(open(<script>).read())`. See each `SKILL.md` for details.

## 2. Recommended add-ons and tools

| Tool | Type | Stage it improves |
|---|---|---|
| AnimAide | Blender add-on | Curve polish: ease, blend-to-neighbor, anim offset |
| Animation Layers | Blender add-on | Non-destructive layering of overlays such as breathing and upper-body acting |
| Auto-Rig Pro | Blender add-on | Retargeting mocap and clips onto XP32; Remap tool |
| Rokoko Studio Live | Blender add-on | Live or recorded mocap capture and retarget |
| Wiggle 2 | Blender add-on | Baked secondary motion preview (runtime physics bones stay unkeyed in GLB) |
| VRM Add-on for Blender | Blender add-on | VRM rigs and export, only when targeting VRM avatars |
| Cascadeur | External app, FBX round-trip | AI-assisted physics posing and balance for blocking |

## 3. Prompt examples

**Audit pass**
```
@blender-anim-polish Audit the active Action on XP32_Skeleton using the xp32 preset.
Report the 5-point findings with numbers only. Do not edit anything.
```

**Polish pass (grounded realism)**
```
@blender-anim-polish Polish sit_base_v1 on XP32_Skeleton: duplicate to _polish_v1,
fix quaternion flips, thin keys, add contrapposto weight shift and 2-frame spine/arm
overlap, add breathing on Spn1/Spn2. Lower body only: do not key Spn1 or above.
Contact-sheet check, max 3 loops.
```

**Seamless loop and export prep**
```
@blender-anim-polish Make mt_idle_polish_v2 loop seamlessly over frames 1-541:
normalize loop tangents, bake layers, verify seam < 0.5 deg with the auditor,
then export GLB (+Y up, 30 FPS, ACTIONS mode, one clip) next to the .blend.
```

## 4. Rules that apply to every clip

- Never key `CME *`, `NPC Root`, `x_NPC Translate`, or physics bones (`*Breast*`, `*Butt*`, `*Belly*`, `HDT*`).
- Lower-body base clips key only COM, pelvis and legs. Upper-body overlays key `Spn1` and above.
- If the Action slot does not match the armature (`slot_ok: false` in the audit), nothing plays and no error is shown.
