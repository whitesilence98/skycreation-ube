# Skeleton Bone & Industry Rules Reference

Canonical map of the XP32/XPMSE skeleton (`150` nodes in `public/assets/animations/animations.glb`, `XP32_CANONICAL_PARENTS` in `lib/character/skeleton.ts`, and dynamic chains in `lib/character/secondaryBones.ts`) paired with standard 3D game rig rules and this app's current runtime behavior.

---

## 1. Core Hierarchy

```mermaid
flowchart TD
  SceneRoot["Scene Root"] --> XP32["XP32_Skeleton / NPC"]
  XP32 --> Root["NPC Root [Root] (floor y=0)"]
  Root --> COM["NPC COM [COM ] (hips)"]

  COM --> Pelvis["NPC Pelvis [Pelv]"]
  COM --> Spine0["NPC Spine [Spn0]"]

  Spine0 --> Spine1["NPC Spine1 [Spn1]"]
  Spine1 --> Spine2["NPC Spine2 [Spn2]"]
  Spine2 --> Neck["NPC Neck [Neck] (Anchor)"]
  Neck --> Head["NPC Head [Head]"]
  Head --> Eye["NPCEyeBone"]

  Spine2 --> Clav["NPC L/R Clavicle [LClv/RClv]"]
  Clav --> UArm["NPC L/R UpperArm [LUar/RUar]"]
  UArm --> UTwist["UpperarmTwist1..2"]
  UArm --> FArm["NPC L/R Forearm [LLar/RLar]"]
  FArm --> FTwist["ForearmTwist1..2"]
  FArm --> Hand["NPC L/R Hand [LHnd/RHnd] (Anchor)"]
  Hand --> Fingers["NPC L/R Finger00..42 (30 bones)"]

  Pelvis --> Thigh["NPC L/R Thigh [LThg/RThg]"]
  Thigh --> ThighCorr["FrontThigh / RearThigh"]
  Thigh --> Calf["NPC L/R Calf [LClf/RClf]"]
  Calf --> CalfCorr["RearCalf [LrClf/RrClf]"]
  Calf --> Foot["NPC L/R Foot [Lft /Rft ] (Anchor)"]
  Foot --> Toe["NPC L/R Toe0 [LToe/RToe]"]

  Spine1 --> Belly["Belly / NPC Belly / HDT Belly"]
  Spine2 --> Breast["Breast / L/R Breast00..03"]
  Pelvis --> Butt["Butt / NPC L/R Butt"]
  XP32 --> CME["CME * (RaceMenu proportion wrappers)"]
  Head --> SecHair["Dynamic Hair / Cloth / Accessory chains"]
```

---

## 2. The 6 Universal 3D Game Rig Rules (TL;DR)

1. **Rotation-only on joints; translation only on `Root` and `COM`.** Keying translation on limbs or spine breaks retargeting across character heights.
2. **Floor `Root` (`y = 0`) owns world travel & interaction snaps; `COM` owns body weight.** Separate *where the character stands* (`NPC Root [Root]`) from walk bob, crouch, and hip sway (`NPC COM [COM ]`).
3. **Twist & corrective bones are procedural, never hand-keyed.** Drive forearm/upperarm twist as a fractional roll of the wrist/shoulder to prevent candy-wrapper mesh collapse.
4. **Counter-scale anatomical anchors whenever parent torso/limbs scale.** Keep `NPC Neck [Neck]`, `NPC L/R Hand`, and `NPC L/R Foot` at world scale `1.0` so neck seams, gloves/weapons, and shoes don't warp.
5. **One driver per bone.** A bone is owned by keyframe animation *or* IK *or* physics (or blended with an explicit mask) — never two systems writing blindly.
6. **Layer masks split lower body vs upper body.** Locomotion drives `NPC Pelvis [Pelv]` + legs; aim/hold/look-at overrides `NPC Spine1 [Spn1]`..`NPC Head [Head]` + arms.

---

## 3. Master Bone Reference

### Root & Navigation

| Bone(s) | Parent | Channels (T / R / S) | What Most 3D Games Do | This App Currently |
| --- | --- | --- | --- | --- |
| `Scene Root`, `XP32_Skeleton`, `NPC` | — | None | Static rig container at `(0,0,0)` | Container nodes; `SkeletonRegistry.group` holds roots in render space |
| `NPC Root [Root]` | `Scene Root` | T (world), R (yaw) | Floor-pinned (`y = 0`) locomotion/interaction root; consumed as root motion for vaults/doors/sits or kept at origin for capsule movement | `ROOT_TRANSLATION` whitelist in `animation.ts`; `glbClipRetarget.ts` strips all translation (in-place); `SceneWalkController.tsx` drives capsule at `~0.95 m/s` walk / `~3.0 m/s` run |
| `x_NPC Translate [Pos ]` | `Scene Root` | T | Legacy/modder translation helper | Whitelisted in `ROOT_TRANSLATION` (`animation.ts`, `poses.ts`) |
| `NPC COM [COM ]` | `NPC Root [Root]` | T (hip bob/crouch), R | Owns pelvis height, walk bounce, crouch, jump arc, hip sway | Excluded from secondary physics; `glbClipRetarget.ts` strips translation (no runtime COM bob yet) |

### Pelvis & Spine

| Bone(s) | Parent | Channels (T / R / S) | What Most 3D Games Do | This App Currently |
| --- | --- | --- | --- | --- |
| `NPC Pelvis [Pelv]` | `NPC COM [COM ]` | R (S for body weight) | Lower-body root; carries hip tilt/twist during stride | Scaled by `SKELETON_WEIGHT_SCALES` (`~9%`); rotated by retargeted GLB clips |
| `NPC Spine [Spn0]` | `NPC COM [COM ]` | R (S for body weight) | Base torso flexion/twist | Scaled by `SKELETON_WEIGHT_SCALES` (`3.5%`) |
| `NPC Spine1 [Spn1]`, `NPC Spine2 [Spn2]` | `Spn0` → `Spn1` | R (S for body weight) | Upper-body layer mask boundary; breathing, aim pitch, look-at | `SKELETON_WEIGHT_SCALES` (`3.5%`, `2.5%`); `IDLE_MOTION` breathing in `animation.ts` |

### Neck, Head & Eyes

| Bone(s) | Parent | Channels (T / R / S) | What Most 3D Games Do | This App Currently |
| --- | --- | --- | --- | --- |
| `NPC Neck [Neck]` | `NPC Spine2 [Spn2]` | R | Look-at distribution; counter-scaled anchor | In `ANCHOR_BONES` (counter-scaled to `1.0` world scale on weight pass) |
| `NPC Head [Head]` | `NPC Neck [Neck]` | R | Look-at target; head/hair attachment parent | `HeadModel.tsx` follows `NPC Head [Head]` via `rig.root` (`followHead`) + `applyNeckDelta` seam closure |
| `NPCEyeBone` | `NPC Head [Head]` | R | Procedural eye saccades / look-at | Registered in `XP32_CANONICAL_PARENTS`; blinks & expressions use morph targets instead |

### Shoulders & Arms

| Bone(s) | Parent | Channels (T / R / S) | What Most 3D Games Do | This App Currently |
| --- | --- | --- | --- | --- |
| `NPC L Clavicle [LClv]`, `NPC R Clavicle [RClv]` | `NPC Spine2 [Spn2]` | R | Auto-raised when arm abducts > 90° | Retargeted from GLB clips; excluded from secondary physics |
| `NPC L UpperArm [LUar]`, `NPC R UpperArm [RUar]` | `LClv` / `RClv` | R (S for weight) | 2-bone arm IK + upper-body aim/hold | `SKELETON_WEIGHT_SCALES` (`6%`); retargeted from GLB clips |
| `NPC L Forearm [LLar]`, `NPC R Forearm [RLar]` | `LUar` / `RUar` | R | Hinge-axis elbow bend + 2-bone IK | Retargeted from GLB clips; excluded from secondary physics |
| `NPC L Hand [LHnd]`, `NPC R Hand [RHnd]` | `LLar` / `RLar` | R | IK effector + weapon/prop socket; counter-scaled anchor | In `ANCHOR_BONES` (world scale `1.0`); retargeted from GLB clips |

### Twist & Corrective Bones

| Bone(s) | Parent | Channels (T / R / S) | What Most 3D Games Do | This App Currently |
| --- | --- | --- | --- | --- |
| `NPC L UpperarmTwist1 [LUt1]`, `NPC L UpperarmTwist2 [LUt2]`, `NPC R UpperarmTwist1 [RUt1]`, `NPC R UpperarmTwist2 [RUt2]` | `LUar` / `RUar` | R (twist axis only) | Procedural fraction of shoulder twist | Excluded from secondary physics (`EXCLUDED_PATTERNS`); driven only by baked GLB clip data |
| `NPC L ForearmTwist1 [LLt1]`, `NPC L ForearmTwist2 [LLt2]`, `NPC R ForearmTwist1 [RLt1]`, `NPC R ForearmTwist2 [RLt2]` | `LLar` / `RLar` | R (twist axis only) | Procedural `50%` / `100%` wrist roll to prevent candy-wrapper collapse | Excluded from secondary physics; driven only by baked GLB clip data |
| `NPC L FrontThigh`, `NPC L RearThigh`, `NPC L RearCalf [LrClf]`, `NPC R FrontThigh`, `NPC R RearThigh`, `NPC R RearCalf [RrClf]` (+ `Pre*` helpers) | `LThg`/`RThg`, `LClf`/`RClf` | R / T (corrective) | Pose-space deformation / volume preservation on deep knee/hip bends | Present in `animations.glb`; excluded from secondary physics |

### Fingers (30 Bones)

| Bone(s) | Parent | Channels (T / R / S) | What Most 3D Games Do | This App Currently |
| --- | --- | --- | --- | --- |
| `NPC L Finger00 [LF00]`–`[LF42]`, `NPC R Finger00 [RF00]`–`[RF42]` | `LHnd` / `RHnd` | R | `0x` Thumb, `1x` Index, `2x` Middle, `3x` Ring, `4x` Pinky (`x0` proximal → `x2` distal). Driven by grip poses or 1D curl; LOD'd off at distance | Enforced by `XP32_CANONICAL_PARENTS`; retargeted from GLB clips; excluded from secondary physics |

### Legs & Feet

| Bone(s) | Parent | Channels (T / R / S) | What Most 3D Games Do | This App Currently |
| --- | --- | --- | --- | --- |
| `NPC L Thigh [LThg]`, `NPC R Thigh [RThg]` | `NPC Pelvis [Pelv]` | R (S for weight) | 2-bone leg IK | `SKELETON_WEIGHT_SCALES` (`-1%`); retargeted from GLB clips |
| `NPC L Calf [LClf]`, `NPC R Calf [RClf]` | `LThg` / `RThg` | R (S for weight) | Knee hinge + 2-bone IK | `SKELETON_WEIGHT_SCALES` (`-3.5%`); retargeted from GLB clips |
| `NPC L Foot [Lft ]`, `NPC R Foot [Rft ]` | `LClf` / `RClf` | R | Grounded via Foot IK + foot-locking; counter-scaled anchor | In `ANCHOR_BONES`; `applySkeletonWeight` measures `footDrop` to re-plant soles. *(Note: `secondaryBones.ts` lists `[LFt ]`/`[RFt ]`, caught via case-insensitive `EXCLUDED_PATTERNS`)* |
| `NPC L Toe0 [LToe]`, `NPC R Toe0 [RToe]` | `Lft ` / `Rft ` | R | Toe-off roll during walk/run | Retargeted from GLB clips; excluded from secondary physics |

### Counter-Scaled Anchor Bones

- **Members (`ANCHOR_BONES` in `lib/character/skeleton.ts`):** `NPC Neck [Neck]`, `NPC L Hand [LHnd]`, `NPC R Hand [RHnd]`, `NPC L Foot [Lft ]`, `NPC R Foot [Rft ]`.
- **Rule:** `applySkeletonWeight` counter-scales these to rest world scale `1.0` after `SKELETON_WEIGHT_SCALES`, *before* RaceMenu `rootScale` is applied — so weight sliders don't break head/glove/shoe seams, while height scaling (`rootScale`) still scales the whole character uniformly.

### CME / RaceMenu Proportion Offset Bones

| Bone(s) | Parent | Channels (T / R / S) | What Most 3D Games Do | This App Currently |
| --- | --- | --- | --- | --- |
| `CME Body [Body]`, `CME UBody [UBody]`, `CME LBody [LBody]`, `CME Spine [Spn0]`, `CME Spine1 [Spn1]`, `CME Spine2 [Spn2]`, `CME Neck [Neck]`, `CME Pelvis [Pelv]`, `CME L Shoulder`, `CME R Shoulder`, `CME L Hip`, `CME R Hip`, `CME L Clavicle [LClv]`, `CME R Clavicle [RClv]`, `CME L UpperArm [LUar]`, `CME R UpperArm [RUar]`, `CME L Forearm [LLar]`, `CME R Forearm [RLar]`, `CME L Thigh [LThg]`, `CME R Thigh [RThg]`, `CME L Calf [LClf]`, `CME R Calf [RClf]`, `CME L PreBreast`, `CME R PreBreast`, `CME L PreBreastRoot`, `CME R PreBreastRoot`, `CME L PreButt`, `CME R PreButt`, `CME L PreButtRoot` | Parallel `CME` wrappers | T / S (proportion sliders only) | Modern engines (UE/Unity) use retarget translation modes or non-animatable proportion overlays; Skyrim XPMSE uses `CME` wrappers so sliders don't collide with `NPC *` anim tracks | Present in `animations.glb`; never keyed by locomotion |

### Soft-Body Physics (CBPC / 3BA)

| Bone(s) | Parent | Channels (T / R / S) | What Most 3D Games Do | This App Currently |
| --- | --- | --- | --- | --- |
| `Breast`, `L Breast00`–`L Breast03`, `R Breast00`–`R Breast03`, `NPC L Breast`, `NPC R Breast`, `NPC L PreBreast`, `NPC R PreBreast`, `NPC L Pectoral`, `NPC R Pectoral` | `NPC Spine2 [Spn2]` | Physics (R/T), S (weight) | Spring-damper jiggle driven post-animation from parent acceleration; never hand-keyed | Excluded from `secondaryBones.ts`; simulated by `BodyPhysics` (CBPC) + scaled by `SKELETON_WEIGHT_SCALES` |
| `Butt`, `NPC L Butt`, `NPC R Butt`, `NPC L PreButt`, `NPC R PreButt`, `NPC L PreButt0`, `NPC R PreButt0` | `NPC Pelvis [Pelv]` | Physics (R/T), S (weight) | Same | Excluded from `secondaryBones.ts`; simulated by `BodyPhysics` + `SKELETON_WEIGHT_SCALES` |
| `Belly`, `NPC Belly`, `HDT Belly`, `NPC Belly01` | `NPC Spine1 [Spn1]` | Physics (R/T), S (weight) | Same | Excluded from `secondaryBones.ts`; simulated by `BodyPhysics` + `SKELETON_WEIGHT_SCALES` |

### Dynamic Secondary Chains (Hair / Cloth / Accessories)

| Bone(s) | Parent | Channels (T / R / S) | What Most 3D Games Do | This App Currently |
| --- | --- | --- | --- | --- |
| Pattern-matched (`HAIR_PATTERNS`, `CLOTH_PATTERNS`, `ACCESSORY_PATTERNS` in `secondaryBones.ts`) | `NPC Head [Head]` / torso | Physics (Verlet R) | Spring/Verlet chains with capsule colliders and distance constraints; culled at far LOD | `buildSecondaryChains` builds Verlet particles with head/chest/limb collision avoidance |

### Sockets, Cameras & Ignored Nodes

| Bone(s) | Parent | Channels | What Most 3D Games Do | This App Currently |
| --- | --- | --- | --- | --- |
| `Weapon`, `Shield`, `Quiver`, `Arrow`, `Torch` | `Hand` / `Spine2` | Attachment only | Socket transforms for equipped gear | Excluded from secondary physics (`EXCLUDED_PATTERNS`) |
| `Camera`, `Camera1st`, `Camera3rd` | `Root` / `Head` | Camera mount | Cutscene / first-person camera anchor | Excluded from secondary physics |
| `ColHead`, `Collision`, `Proxy`, `Bound`, `Dummy` | Various | Collider / helper | Physics proxy shapes | Excluded from secondary physics |
| Unused XPMSE anatomical nodes (`~20` nodes in `animations.glb`, e.g. `NPC Genitals*`, `NPC Anus*`, `Vagina*`, `Clitoral1`) | `Pelvis` | None | Ignored unless explicitly driven | Present in `animations.glb`; untouched by locomotion, IK, or physics |

---

## 4. Channel Permission Matrix

| Bone Group | Translate | Rotate | Scale | IK | Physics | Layer Mask |
| --- | --- | --- | --- | --- | --- | --- |
| `Root` (`NPC Root [Root]`) | World travel / snaps | Yaw only | Uniform `rootScale` | No | No | Full-body |
| `COM` (`NPC COM [COM ]`) | Hip bob / crouch | Yes | No | Pelvis shift | No | Lower-body |
| `Pelvis / Spine` | No | Yes | Weight pass | Spine aim | No | Split at `Spine1` |
| `Neck / Head` | No | Yes | Anchor `1.0` | Look-at | No | Upper-body |
| `Limbs` (`Arm` / `Leg`) | No | Yes | Weight pass | 2-bone IK | No | Upper / Lower |
| `Twist / Corrective` | No | Procedural roll | No | No | No | Follows parent |
| `Fingers` | No | Yes | Inherited | Grip | No | Upper-body |
| `Anchors` (`Neck/Hand/Foot`) | No | Yes | Counter-scaled `1.0` | Effector | No | Upper / Lower |
| `CME` Offsets | Sliders only | No | Sliders only | No | No | Static / rest |
| `Soft-Body` (`Breast/Butt/Belly`) | Spring | Spring | Weight pass | No | CBPC | Post-anim |
| `Hair / Cloth / Accessory` | No | Verlet | No | No | Verlet | Post-anim |

---

## 5. Blender Authoring & Export Checklist (`animations.glb`)

1. **Keep `NPC Root [Root]` at `(0, 0, 0)`** on the floor for in-place locomotion clips.
2. **Put vertical bounce, crouch, and hip sway on `NPC COM [COM ]`** (note: `glbClipRetarget.ts` currently strips translation, so COM bob will only appear once scaled COM translation is enabled).
3. **Never key `CME *` or soft-body (`Breast`/`Butt`/`Belly`) bones** in locomotion clips.
4. **Avoid non-uniform bone scale** in animation clips.
5. **Keep exact XP32 bone names** — `glbClipRetarget.ts` binds tracks by `bone.uuid` (because `[`/`]` breaks `THREE.PropertyBinding`) and applies `diag(-1, 1, 1)` mirror conjugation for the NIF reflection frame.
