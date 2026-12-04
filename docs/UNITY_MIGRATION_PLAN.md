# Unity Migration Plan — `skycreation-ube`

> [!NOTE] Scope
> This is a **plan**, not an implementation order for today. It assumes the target is Unity (URP recommended) and a **vertical-slice-first** strategy — do not start with the HUD.
>
> **Read [UNITY_SETUP_GUIDE.md](./UNITY_SETUP_GUIDE.md) first if you are starting from an empty folder.** This document is the roadmap; that one is the bootstrap.

*Measured against the repo at commit `0d37de7`. All sizes below are real file counts, not estimates.*

---

## 0. What actually has to move

| Layer | Size | Ports to Unity? |
|---|---|---|
| `lib/**` TS | 137 modules | ~60% logic reusable, rewritten as C# |
| `components/scene/**` | 28 modules / ~8,900 LOC | Yes — this is the real product |
| `components/hud/**` | **73 files / 18,867 LOC** | **No. Rewrite from scratch** (UI Toolkit) |
| `app/**` API routes | 5 routes / 698 LOC | No — replaced by `ScriptableObject` + local FS |
| `scripts/**` python | 41 scripts | Only the importers survive |
| TypeScript total | **240 files / 57,244 LOC** | — |
| `public/assets` | **6,770 MB / 6,184 files** | Yes, but needs re-baking |

**The single most important number:** the HUD is **33% of the codebase** and **100% web-specific**. Ignore it in every early phase or you will drown.

```mermaid
flowchart LR
  subgraph PORT["Ports with effort"]
    A["scene/ 8.9k LOC"]
    B["lib/morphs + bodyslide"]
    C["lib/character"]
    D["lib/exportGlb"]
  end
  subgraph REWRITE["Rewrite, not port"]
    E["hud/ 18.9k LOC"]
    F["app/api routes"]
    G["zustand store 1.8k LOC"]
  end
  subgraph DROP["Delete"]
    H["React reconciler glue"]
    I["Tailwind styling"]
  end
```

---

## 1. Asset inventory (what the port must consume)

| Bucket | Size | Files | Unity form |
|---|---|---|---|
| `preset-pack` (decoded meshes + cache) | 3,839 MB | 4,268 | `Mesh` assets / Addressables |
| ├ `cache` | 3,673 MB | 3,999 | **Skip — derived data** |
| ├ `meshes` | **130 MB** | **88** | `Mesh` — all character geometry |
| ├ `textures` | 31.5 MB | 78 | `Texture2D` |
| └ `poses`, `catalogue`, `presets` | 2.3 MB | 100 | `AnimationClip`, JSON |
| `wardrobe` (`.nif` + `.dds`) | 1,816 MB | 379 | Re-bake → `Mesh` + `Texture2D` |
| `bodyslide` (`.osd`, `.osp`) | 608 MB | 80 | **Bake → BlendShapes** |
| `mo2` | 282 MB | 1,385 | `Texture2D` atlas |
| `rooms` (`.glb`) | 94.5 MB | 7 | Import directly ✅ |
| `morphs` (`.tri`) | 75.2 MB | 30 | **Bake → BlendShapes** |
| `hair` | 29.8 MB | 5 | `.glb` import ✅ |
| `styling` | 17.8 MB | 48 | `Texture2D` |
| `animations` | 2.0 MB | 1 `.glb` | **Retarget to Humanoid** |
| `eyes`, `core`, `enb` | 5.3 MB | 30 | `Texture2D` / cubemap |

**An 11,498-vertex head plus a 32,512-vertex body is the whole morph problem.** Everything else is just files.

> [!TIP] The practical number
> `preset-pack/cache` is **3,673 MB / 3,999 files — 54% of all assets**, and Unity needs none of it. Excluding cache and `wardrobe/` drops the ingest payload from 6,770 MB to **~394 MB**. See the setup guide, §5.

---

## 2. Six pre-flight blockers — resolve before writing any C#

These are not "nice to have". Each one silently corrupts the port if deferred.

> [!WARNING] Blocker 1 — The GLB exporter does not write morph targets
> [lib/exportGlb.ts](../lib/exportGlb.ts) contains **zero** occurrences of `morphTarget`, `morphTargets`, or `blendShape`. It writes skinned meshes, textures, materials, skeleton — and drops all 236 BodySlide sliders plus 27 `.tri` morphs on the floor.
> **Therefore: "just export GLB and import into Unity" loses the entire morph system.** Extend the exporter first, or write a standalone baker.

> [!WARNING] Blocker 2 — Canonical head vertex-count mismatch
> [sculptPayload.ts#L3-L5](../lib/head/sculptPayload.ts#L3-L5) declares `CANONICAL_HEAD_VERTICES = 11761`, but the actual canonical mesh is **11,498** verts, and every UBE `.tri` is 11,498. [dynamicSculpt.ts#L208](../lib/head/dynamicSculpt.ts#L208) validates against the wrong number. `morphs/ube/index.json` ships a `headSeamMap11761` array of length **11,761**, confirming both index spaces coexist. **Pick one truth before baking**, or the Unity morph bank inherits the ambiguity permanently.

> [!WARNING] Blocker 3 — Dense BlendShape memory blowup
> 236 OSD blocks × 32,512 verts × 3 floats × 4 bytes ≈ **1.1 GB** if baked dense. Unity loads BlendShapes onto the CPU mesh by default.
> **Must preserve OSD sparsity** (store only touched indices) and drive them through a compute buffer, or use `Mesh.blendShapeCount` with only the ~30 sliders that are actually user-facing.

> [!WARNING] Blocker 4 — 7 `onBeforeCompile` GLSL injections have no Unity equivalent
> [SkinShader.ts](../components/scene/SkinShader.ts) (3), [GlbEyePart.tsx](../components/scene/GlbEyePart.tsx) (2), [GlbHairPart.tsx](../components/scene/GlbHairPart.tsx) (2). These are raw string patches into Three.js's shader chunks. They become **Shader Graph / HLSL** — a rewrite, not a translation. All shader surgery is confined to those three files; `lib/` has none.

> [!WARNING] Blocker 5 — `wiggle` soft-body has no Unity analogue
> [wiggleDriver.ts](../lib/character/wiggleDriver.ts) (222 lines) drives bones from a mass-spring sim. Unity equivalent is **Dynamic Bone / Magica Cloth 2 / a custom `IJob`** — a purchased-or-write-new asset, not a port.

> [!WARNING] Blocker 6 — No `.hkx` in the repo
> `git ls-files '*.hkx'` = **0**. Animation comes from `public/assets/animations/animations.glb` (2 MB, single file) plus `preset-pack/poses/manifest.json` (bone-quaternion tracks). Both are fine — but the Unity Humanoid retarget has to be authored from scratch against XP32 bone names.

### Blocker 7 — the head JSON is unskinned *(discovered during setup-guide work)*

`preset-pack/meshes/headMesh-*.json` ships **only** `vertexCount`, `triangleCount`, `positions`, `normals`, `uvs`, `indices`. There is **no `bones`, no `skinIndex`, no `skinWeight`**.

The body JSON, by contrast, is fully skinned: `bones[333]`, `skinIndex[130048]`, `skinWeight[130048]` — exactly 4 influences per vertex, matching Unity's `BoneWeight` one-to-one.

**Implication:** the body is a clean import. The head is not. Its facial rig is synthesized at runtime in [rig.ts](../lib/head/rig.ts) — `createRig()` (L237–L332), `applyFacialWeights()` (L141–L230), `applyCreationEngineWeight()` (L454–L488), 537 LOC of hand-written weighting. That logic must be **ported**, not imported.

---

## 3. The nine phases

Ordered so that **every phase ends with something runnable**. Do not reorder.

```mermaid
flowchart TD
  P0["Phase 0 — Pre-flight<br/>7 blockers"] --> P1["Phase 1 — Asset Baker<br/>tri + osd to BlendShapes"]
  P1 --> P2["Phase 2 — Skeleton & Skinning<br/>XP32 to Unity Humanoid"]
  P2 --> P3["Phase 3 — Morph Runtime<br/>BlendShape driver"]
  P3 --> P4["Phase 4 — Materials<br/>Shader Graph parity"]
  P4 --> P5["Phase 5 — Animation & Physics<br/>glb clips + cloth"]
  P5 --> P6["Phase 6 — Environments<br/>5 glb scenes"]
  P6 --> P7["Phase 7 — HUD Rewrite<br/>18.9k LOC"]
  P7 --> P8["Phase 8 — Presets & I/O<br/>schema lock"]
  P8 --> P9["Phase 9 — Parity Gate<br/>A/B vs web build"]
```

### Phase 0 — Pre-flight (no code)
Resolve blockers 1–7, decide render pipeline (URP recommended — HDRP's SSS is a trap at this scale), pick Unity version (6000.x LTS), and set up the asset directory mirroring `public/assets`.

**Exit criterion:** a written decision doc — [UNITY_DECISIONS.md](./UNITY_DECISIONS.md) — with one canonical vertex count and one bake format spec.

### Phase 1 — Asset Baker (C# or Python, runs once)
Port the three parsers to a standalone CLI that emits `.asset` bundles:

| Source | Parser to port | Output |
|---|---|---|
| `.tri` FRTRI003 | [triParser.ts](../lib/morphs/triParser.ts) (138 LOC) | `BlendShapeFrame[]` |
| `.osd` sparse deltas | [osdParser.ts](../lib/bodyslide/osdParser.ts) | `BlendShapeFrame[]` (sparse) |
| `.osp` slider sets | [presetParser.ts](../lib/bodyslide/presetParser.ts) | `ScriptableObject` |
| `bodyMesh-*.json` | [mo2/server.ts](../lib/mo2/server.ts) | `Mesh` |

**The parsers are already pure `DataView` — no Three.js imports.** That is the single biggest time-saver in the whole project. ~500 LOC of TS becomes ~500 LOC of C# with near-1:1 structure.

Scale constants transfer verbatim: `0.01288`, and the delta swizzle `dx=x, dy=z, dz=y` ([triParser.ts](../lib/morphs/triParser.ts)). Unity is already Y-up, 1 unit = 1 m — same target space.

> [!CAUTION] `.osd` diff records are 14 bytes
> `ushort` index + 3 × `float32`. Declared naively in C# this pads to 16 bytes and corrupts every read after the first. Use `[StructLayout(LayoutKind.Sequential, Pack = 1)]` or read field-by-field.

**Exit criterion:** a `Mesh` in Unity with N working BlendShapes, visually verified against the web build at slider 0 and slider 1.

### Phase 2 — Skeleton & Skinning
Port [skeleton.ts](../lib/character/skeleton.ts) (520 LOC) and its `SkeletonRegistry` / `applySkeletonWeight`.

- XP32 bone tree → Unity `Avatar` (Humanoid if the mapping holds, Generic otherwise).
- `skinIndex` / `skinWeight` map **directly** onto `BoneWeight` — the body already ships 4 influences, so no truncation pass is needed.
- Bone `world` matrices are 12-float row-major 3×4 in **Skyrim centimeters**, Z-up. Convert with `(x, z, y) * 0.01288`. `NPC COM [COM ]` must land at z ≈ 0.887 m.
- The bone tree is **not a chain** — `NPC Belly`, `NPC L/R Butt`, and the twist bones parent straight to `Scene Root`. Honor `parent` literally.
- [rig.ts](../lib/head/rig.ts) `applyFacialWeights` / `applyCreationEngineWeight` are the face-region bind weights and **must** be preserved exactly, or the face breaks when morphs stack.

**Exit criterion:** posed character renders identically to the web build in the rest pose.

### Phase 3 — Morph Runtime (the crown jewel)
Rebuild the driver that [morphLoader.ts](../lib/bodyslide/morphLoader.ts) (682 LOC) and [gpuMorphUtils.ts](../lib/morphs/gpuMorphUtils.ts) provide.

Decide early — this is the fork in the road:

| Approach | When to pick it | Cost |
|---|---|---|
| `SkinnedMeshRenderer.SetBlendShapeWeight` | ≤ 64 shapes, small meshes | Free, slow CPU |
| **Compute shader over raw buffers** | 236 OSD blocks, 32k verts | ~2 weeks, matches current perf |
| Bake combinations | Only if the slider space is small | Explodes combinatorially |

The web build resolves this with `morphTargetInfluences` + sparse expansion. Unity's built-in path will **not** be fast enough at 236 blocks. Plan for the compute shader.

**Exit criterion:** body slider drag at 60 fps, non-blocking, normals recomputed.

### Phase 4 — Materials & Shaders
Rewrite the 7 GLSL injections as Shader Graph. Preserve:

- `enb_skin_v2` cavity + detail maps (3 injections in `SkinShader.ts`)
- eye parallax/refraction (2 in `GlbEyePart.tsx`)
- hair anisotropic + alpha (2 in `GlbHairPart.tsx`)
- [fabricPbr.ts](../components/scene/fabricPbr.ts) garment response
- DDS → Unity needs a re-import; the `.dds` files in `wardrobe` will not auto-convert cleanly (DXT5 vs BC7 decisions)

**Exit criterion:** side-by-side screenshot diff under 2% perceptual delta.

### Phase 5 — Animation & Physics
- `animations.glb` (2 MB) → retarget to Humanoid, verify against XP32 names.
- `preset-pack/poses/manifest.json` bone-quaternion tracks → `AnimationClip` at bake time.
- Blink / facial-expression drivers: [blinkController.ts](../lib/morphs/blinkController.ts), [facialExpressionMorphs.ts](../lib/morphs/facialExpressionMorphs.ts) (546 LOC) — these become **Timeline / Animator layers**.
- Soft body: replace `wiggle` with Dynamic Bone or Magica Cloth 2. Budget this as **new work**, not a port.

**Exit criterion:** idle + one pose + blink all playing, no bone popping.

### Phase 6 — Environments
The easy phase. Five scenes (`geisha`, `geisha_compound`, `cyber`, `club`, `house`, registered in [lib/scenes/registry.ts](../lib/scenes/registry.ts)) are all already `.glb` — 7 files, 94.5 MB. Import + lightmapping + camera rig port from [camera.ts](../lib/camera.ts) (433 LOC).

Do this **last among the 3D phases** so you have a known-good character to place in them.

### Phase 7 — HUD Rewrite (the expensive one)
**18,867 LOC across 73 files** in [components/hud](../components/hud). This is a from-scratch UI Toolkit build. Nothing transfers.

Structure the port by *screen*, not by component:

| Web screen | LOC | Unity equivalent |
|---|---|---|
| `WuxiaMakeupPanel` (the reference pattern) | 1,496 | First — it defines the two-level nav |
| Face menu (5 panels) | ~2,500 | Sculpt / expressions / morphs |
| Body & BodySlide (4 panels) | ~2,000 | Slider bank |
| Hair / Makeup pickers | ~2,600 | Tile grids + 2D color |
| Presets & wardrobe | ~2,300 | Library + import |
| Shell, nav, sliders, common | ~5,000 | Reusable `VisualElement` set |
| Settings, camera, graphics | ~1,300 | Options |

> [!IMPORTANT] Preserve the Wuxia two-level hierarchy
> The category-root → drill-down pattern with breadcrumb + Escape dismissal is a **product decision**, not a web artifact — it is codified in [AGENTS.md](../AGENTS.md) §4 and [.agents/rules/ui-rules.md](../.agents/rules/ui-rules.md). Reproduce it in UI Toolkit before building any individual screen. Floors: typography ≥ 10 px, hit targets ≥ 24 px (menu cards ≥ 44 px), zero visible scrollbars.

Port [lib/editorNav.ts](../lib/editorNav.ts) and the store contract from [store.ts](../lib/store.ts) (1,834 LOC Zustand) first — as a C# observable model. The HUD binds to it; get the model right and the UI is mechanical.

### Phase 8 — Presets & I/O
[presetIO.ts](../lib/presetIO.ts) (842 LOC) defines the preset schema. **Do not invent a new one.** Port it field-for-field so web presets import into the Unity build. That cross-compatibility is worth more than any local optimisation.

`exportGlb.ts` (1,709 LOC) is a hand-written GLB writer — in Unity you get GLB export from a package. **Delete it, don't port it.**

### Phase 9 — Parity Gate
A/B harness: same preset JSON into both builds, screenshot diff per screen, per slider, per scene. Block release on any deltas above threshold.

---

## 4. Effort estimate (solo, full-time)

| Phase | Weeks | Confidence |
|---|---|---|
| 0 Pre-flight | 1 | High |
| 1 Asset Baker | 2–3 | High |
| 2 Skeleton | 2–3 | Medium |
| 3 Morph Runtime | 3–4 | Medium |
| 4 Materials | 3–4 | Low — shader rewrites always slip |
| 5 Animation & Physics | 3–4 | Low — cloth is new work |
| 6 Environments | 1–2 | High |
| 7 HUD Rewrite | **6–10** | Low — biggest single item |
| 8 Presets & I/O | 1–2 | High |
| 9 Parity Gate | 2–3 | Medium |
| **Total** | **24–36 weeks** | ~6–9 months |

The HUD alone is **25–30%** of the effort. Everything 3D — the part that makes this product special — is under half.

Add **3–5 days** for the head rig port in Phase 2; it is easy to underestimate because it looks like an import.

---

## 5. Strategy: what NOT to do

> [!CAUTION] Three traps that kill ports like this
> **1. Big-bang rewrite.** Rewriting all 57k LOC before anything runs guarantees 6 months of zero feedback. Phase 1–3 must produce a *working character* before Phase 7 starts.
> **2. Porting the HUD early.** It feels productive (visible progress) but it's the least reusable 33% of the code and it will be rewritten twice as the 3D behaviour firms up.
> **3. Killing the web build.** It is your only working reference and your parity oracle. Keep it running on localhost for the entire port. Never delete it until Phase 9 signs off.

**Recommended shape:** build the Unity character (Phases 1–5) as a *separate* headless-ish app that loads a preset JSON and renders. No HUD. Verify it against the web build daily. Only then start Phase 6–7.

---

## 6. What genuinely gets easier in Unity

Be honest about the upside — it's real, just not where people expect:

| Gain | Why |
|---|---|
| ~1,400 LOC of loaders vanish | Unity imports `.glb`/`.png` natively |
| `exportGlb.ts` (1,709 LOC) deleted | Built-in or package export |
| `.dds`, `.nif` handled by importers | No custom DDS/DXT path |
| Lighting / shadows / post | HDRP/URP gives for free what [GradeEffect.tsx](../components/scene/GradeEffect.tsx) + [EnbReshadeEffect.tsx](../components/scene/EnbReshadeEffect.tsx) hand-roll |
| Build targets | Native Windows/Android instead of browser |
| Compute shaders | Real, instead of WebGL2 fragment tricks |

Roughly **2,500–4,000 LOC** of infrastructure deletes itself. That's ~7% — a genuine win, but not a reason to migrate on its own.

---

## 7. Decision points you need to settle first

Tracked as checkboxes in [UNITY_DECISIONS.md](./UNITY_DECISIONS.md).

1. **Target platform** — desktop only, or mobile too? Mobile kills the 236-slider compute approach.
2. **URP vs HDRP** — HDRP gives skin SSS out of the box; URP is faster and better documented. Recommend URP + a custom skin shader.
3. **Character Creation only, or full game?** If it's only the creator, skip Phase 6 entirely and use a single grey-box studio scene.
4. **Keep web in parallel?** Strongly recommended — the web build is the spec.
5. **Is `.nif` still needed in Unity?** No. NIF is a **bake-time** input only (see Phase 1). Nothing at runtime reads it.
