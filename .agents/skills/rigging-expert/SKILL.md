---
name: rigging-expert
description: >-
  Expert knowledge base for 3D character rigging, Skyrim XP32/XPMSE skeletons,
  Blender Armature modifiers, vertex groups, skin weight painting, glTF 2.0 / GLB skinning,
  and Three.js SkinnedMesh deformation.
---

# Rigging Expert — 3D Character Rigging & Technical Art

This skill equips the agent with in-depth knowledge of character rigging, skeletal hierarchies, skin weighting, and integration between Skyrim assets, Blender, and web 3D engines (Three.js / glTF).

## Core Knowledge Domains

### 1. Skyrim & XPMSE Skeletal Architecture
- **Root**: `Scene Root` $\rightarrow$ `NPC` $\rightarrow$ `NPC Root [Root]` $\rightarrow$ `NPC COM [COM ]` $\rightarrow$ `NPC Pelvis [Pelv]`.
- **Spine Chain**: `NPC Pelvis [Pelv]` $\rightarrow$ `NPC Spine [Spn0]` $\rightarrow$ `NPC Spine1 [Spn1]` $\rightarrow$ `NPC Spine2 [Spn2]` $\rightarrow$ `NPC Neck [Neck]` $\rightarrow$ `NPC Head [Head]`.
- **Limbs**:
  - Arms: `NPC [L/R] Clavicle [LClv/RClv]` $\rightarrow$ `NPC [L/R] UpperArm [LUar/RUar]` $\rightarrow$ `Twist1` $\rightarrow$ `Forearm` $\rightarrow$ `Hand` $\rightarrow$ Fingers (`Finger00`..`Finger42`).
  - Legs: `NPC Pelvis [Pelv]` $\rightarrow$ `NPC [L/R] Thigh [LThg/RThg]` $\rightarrow$ `NPC [L/R] Calf [LClf/RClf]` $\rightarrow$ `Foot [Lft /Rft ]` $\rightarrow$ `Toe0 [LToe/RToe]`.
- **Deforming vs. Non-Deforming Bones**:
  - Out of 554 nodes in XPMSE, only ~75–95 bones actually deform the mesh.
  - Non-deforming dummy nodes include `SPH ...` (Havok collision spheres), `CME ...` / `MOV ...` (scale/position sliders), `HDT ...` (physics hulls), and `Weapon...` (sheath anchors). In Blender, these dummy nodes should either be hidden or pruned so they do not clutter viewport editing.

### 2. Blender Rigging & Skinning Workflows
- **Armature Display**: For dense skeletons like XP32, set `Object Data Properties` $\rightarrow$ `Viewport Display` $\rightarrow$ **Stick** or **Wire** to prevent overlapping octahedral bone shapes from blocking the character mesh.
- **Vertex Groups**:
  - Vertex group names on each mesh must match bone names in the Armature **byte-for-byte** (including case and bracket spacing: e.g. `NPC Head [Head]`, `NPC Spine [Spn0]`).
  - Up to 4 bone influences per vertex for Skyrim/glTF compatibility; weights per vertex must normalize to $\le 1.0$.
- **Weight Transfer**:
  - In Blender: Select source body $\rightarrow$ Shift-select target garment $\rightarrow$ Enter **Weight Paint Mode** $\rightarrow$ `Weights` menu $\rightarrow$ **Transfer Weights** (`Source Layers: By Name`).
- **Pose Mode & Rest Pose**:
  - **Edit Mode**: Defines the Armature's Rest Position (bind pose).
  - **Pose Mode**: Defines active deformations. Use `Alt + R` (Clear Rotation) and `Alt + G` (Clear Location) to return to rest.
  - To freeze a custom pose as the new permanent rest pose: `Pose` $\rightarrow$ `Apply` $\rightarrow$ `Apply Pose as Rest Pose`.

### 3. Three.js / glTF 2.0 Skinning Pipeline
- **Joints & Skins**: In glTF, joints are standard scene graph nodes indexed by `skin.joints`.
- **Inverse Bind Matrices (`inverseBindMatrices`)**: 4x4 matrix per bone defining the inverse world matrix at bind time. `jointMatrix = boneWorldMatrix * inverseBindMatrix`.
- **Multi-Mesh Single Armature**: Ensure all meshes (`Head`, `Body`, `Hands`, `Feet`, `Clothing`, `Hair`, `Eyes`, `Mouth`) reference bones under a single common root node (`NPC Root [Root]`) so glTF exporters and Blender produce **one unified Armature** instead of multiple disconnected skeletons.
- **Pose Action Export**: 2-keyframe `AnimationClip` (`time = [0, 1/30]`) named `"Pose"` targeting `bone.uuid + '.quaternion'` / `'.position'` to load the active pose immediately in Blender's Pose Mode.

## Handy Blender Python Scripts (`bpy`)

See [references/blender_rigging_scripts.py](./references/blender_rigging_scripts.py) for automations:
- `clean_non_deforming_bones()`: Removes or hides dummy collision bones with zero vertex weights.
- `set_clean_armature_display()`: Sets armature display to Wire/Stick and enables In Front.
- `normalize_all_vertex_groups()`: Normalizes all vertex weights to 1.0 and cleans tiny weights (< 0.001).


## Porting Skyrim `.hkx` Clips into `workout_XP32.blend` (`ctrl_*` @ 60fps)

**Never** bind body meshes directly to a raw Skyrim skeleton (finger bone positions/axes differ by 5–6 cm), and **never** use `mt2blender.py` (`constC.json` left-multiply) or raw analytical `skel_ref.json` on `SkeletonRoot` (skews/inverts axes on large motions). Always port `.hkx` clips onto `Armature` as 60 fps `ctrl_*` Actions:

1. **Convert `.hkx` → `.kf`** (host shell, 32-bit LE round-trip):
   - `tools\poser\hkxc.exe convert -i <clip>.hkx -o <clip>_w32.hkx -v win32`
   - `tools\poser\hkxcmd.exe ExportKF tools\poser\skeleton_female_win32.hkx <clip>_w32.hkx <clip>.kf`
2. **Import `.kf` natively with PyNifly** (inside Blender):
   - Temporarily un-exclude `HKX_Import_Helper` and unhide `XPMSSE_Import_Rig` (648-bone XPMSSE `skeleton_female.nif` from `D:\Games\Skyrim\MO2_Archive\mods\XP32 Maximum Skeleton Special Extended\meshes\actors\character\character assets female\skeleton_female.nif`).
   - Select `XPMSSE_Import_Rig` and run `bpy.ops.import_scene.pynifly_kf(filepath=<clip>.kf)`. It imports directly at 60 fps with full `NPC COM [COM ]` translation and exact Skyrim axes in `Armature`'s exact world space (`+Y` forward, scale `1.0` — no `Rz(180°)` or X-mirroring).
3. **Bake onto `Armature` (`ctrl_<name>`, 53 bones)**:
   - **Lower body / COM**: `Controller_Pelvis_Movemant` (`NPC COM [COM ]`) and `Controller_Foot_L/R` (`NPC L/R Foot [Lft /Rft ]`) — world-space loc + rot with rest head offset. Also key **`Controller_Knee_L/R`** pole targets forward (`+Y`) and outward (`±X`, at least `14` units from pelvis centerline) so the leg IK never buckles inward (knock-kneed).
   - **Direct FK**: `NPC Pelvis [Pelv]`, `Spine0..2`, `Neck`, `Head`, `L/R Clavicle`, and 30 `NPC L/R Finger*` via rest conjugation `C = M_arm_rest^-1 @ M_rig_rest`.
   - **Arm IK (constraint-space solve)**: Zero local loc/rot, call `view_layer.update()`, read evaluated world `matrix`, and solve `basis.inverted() @ (target - base)` (required because `IK_Forearm_L/R` has a `Child Of Spine2` constraint):
     - `IK_Forearm_L/R` head → `NPC L/R Hand [LHnd/RHnd]` head (identity rotation).
     - `IK_Elbow_L/R` head → `NPC L/R Forearm [LLar/RLar]` head.
     - `IK_Hand_L/R` rot → `rig_hand_world_q @ (rig_hand_rest_q^-1 @ arm_hand_rest_q)`.
   - **Blender 5.3 API**: Write F-curves via `action.layers[0].strips[0].channelbags[0].fcurves` with hemisphere continuity (`q_i.dot(q_{i-1}) >= 0`). Temporarily set `arm.data.collections['Layer 1'].is_visible = True` if selecting/baking deform bones.
4. **Cleanup & UI**:
   - Delete temporary `*_w32` Actions and any empty collections auto-created by `pynifly_kf`.
   - Re-exclude `HKX_Import_Helper` / hide `XPMSSE_Import_Rig` (only this **one** helper rig is needed), and keep all `XP32_Skeleton` constraints unmuted.
   - Add the new `ctrl_*` entries to `anim_switcher_ui.py` (60 fps) and re-register.
   - **GLB Export Gotcha (`_TMP_XP32_EXPORT`)**: When baking `Armature` onto a duplicate of `XP32_Skeleton` for web GLB export, clear constraints on `_TMP_XP32_EXPORT` and reset its object transform to identity (`location=(0,0,0)`, `rotation_euler=(0,0,0)`, `scale=(1,1,1)`) **before** exporting — `XP32_Skeleton` carries `rot=(0,0,-pi)` and `scale=77.64` in `workout_XP32.blend`, which otherwise flips/scales the exported GLB 180° and 77× in Three.js.
