# Unity Setup Guide — Skycreation UBE

*Companion to [UNITY_MIGRATION_PLAN.md](./UNITY_MIGRATION_PLAN.md). That document is the roadmap; this one is the **bootstrap**: from an empty folder to a skinned body, a rigged head, and one working morph. Everything after that is in the plan.*

> [!NOTE] Nothing here requires the web app to change.
> The Unity project lives **outside** this repo. This repo stays the source of truth for assets, parsers, and behaviour. No file in `lib/`, `components/`, or `app/` is touched by the Unity port until Phase 4.

---

## The first 60 minutes

1. Install Unity Hub + **Unity 6000.x LTS** with URP support.
2. Create project `SkycreationUbe` from the **Universal 3D** template, outside this repo.
3. Install packages: `com.unity.collections`, `com.unity.mathematics`, `com.unity.burst`, `com.unity.cloud.gltfast`.
4. Create the folder skeleton under `Assets/` (§4).
5. Copy **only** the filtered set from this repo into `RawData/` (§5) — meshes, textures, poses, catalogue, morphs, bodyslide core files, rooms, animations, hair, eyes.
6. Set `Quality → Skin Weights = 4 Bones` and `Player → Color Space = Linear`.
7. Write `Assets/Scripts/Import/SkyrimConvert.cs` (the swizzle + scale helper).
8. Write `Assets/Editor/BodyMeshImporter.cs` — read the body JSON, build the `Mesh`, build 333 `Transform` bones, assign `BoneWeight[]`.
9. Open a scene, add a `SkinnedMeshRenderer`, confirm the body stands in T-pose without collapsing.
10. Then do the head. It is not an import — it is a rig you write.

If step 9 works and step 10 renders a face that follows the head bone, the port is viable. Everything else is volume.

---

## 1. Prerequisites

| Item | Version | Why |
|---|---|---|
| Unity Hub | latest | Project management |
| Unity Editor | **6000.x LTS** | URP + UI Toolkit + `Mesh.AddBlendShapeFrame` are all stable here |
| Git + Git LFS | latest | See §5 on why assets do not come from `git clone` |
| Python | 3.11.x | Only if you run the existing `scripts/*.py` bakers |
| Node.js | 20.x | Keeps the web build alive as the visual reference during the port |
| Disk free | **~25 GB** | ~394 MB filtered assets + ~1.5 GB `Library/` + editor install |

> [!IMPORTANT]
> Keep the web app runnable (`npm install` → `npm run dev` → http://localhost:3000) for the entire port. It is your ground truth for every visual comparison. Every morph, slider, and shader tweak is checked against it side by side.

---

## 2. Create the project

**Unity Hub → New Project → Universal 3D → Unity 6000.x LTS**

- Project name: `SkycreationUbe`
- Location: **outside** `skycreation-ube` (e.g. `C:\Dev\SkycreationUbe`). Do not nest it inside the Next.js project — the `.next` watcher and Unity's `Library/` will fight, and `git status` will fill with `Library/` noise.
- **Disable** Unity Version Control / DevOps when prompted.
- After creation, verify `Assets/`, `Packages/`, `ProjectSettings/` exist.

Set project-wide defaults immediately, before importing anything:

```
Edit → Project Settings → Player → Other Settings
  Color Space .................. Linear          (not Gamma)
  Api Compatibility Level ...... .NET Standard 2.1
  Scripting Backend ............ IL2CPP (Mono is fine while iterating)

Edit → Project Settings → Quality
  Skin Weights ................. 4 Bones         (matches the 4-influence body data exactly)
  Blend Weights ................ 4 Bones

Edit → Project Settings → Editor
  Asset Serialization .......... Force Text
  Version Control Mode ......... Visible Meta Files
```

---

## 3. Install packages

`Window → Package Manager → + → Add package by name`. Use exact IDs; let the Package Manager resolve versions rather than pinning by hand.

| Package ID | Purpose |
|---|---|
| `com.unity.render-pipelines.universal` | Already in the Universal 3D template — confirm it is present |
| `com.unity.collections` | `NativeArray`, `UnsafeList` for the morph buffer |
| `com.unity.mathematics` | `float3`, `AffineTransform` for the swizzle math |
| `com.unity.burst` | Compiles the dense-delta expansion to SIMD |
| `com.unity.cloud.gltfast` | Runtime `.glb` import for hair, eyes, rooms |
| `com.unity.inputsystem` | Optional; only if you port the HUD input |

> [!NOTE]
> `glTFast` is chosen over `UnityGLTF` because it is Burst-friendly and has a clean runtime API (`GltfImport.LoadAsync`), which matters when you load 12 `.glb` files at scene entry. If you need **BlendShape-preserving** import, verify the `.glb` actually contains morph targets first — this repo's [exportGlb.ts](../lib/exportGlb.ts) does **not** emit them (§10).

---

## 4. Folder skeleton

Create this before copying a single byte. It mirrors the repo so every file has an obvious home.

```
Assets/
├── Art/
│   ├── Characters/
│   │   ├── Body/
│   │   ├── Head/
│   │   ├── Hair/
│   │   └── Eyes/
│   ├── Environments/
│   │   ├── GeishaRoom/
│   │   ├── GeishaCompound/
│   │   ├── CyberTown/
│   │   ├── ClubStreet/
│   │   └── House/
│   └── Textures/
├── Data/
│   ├── Meshes/          ← preset-pack/meshes/*.json
│   ├── Morphs/          ← morphs/ube/*.tri + index.json
│   ├── SliderSets/      ← bodyslide/*.osd | *.osp | *.xml
│   ├── Poses/           ← preset-pack/poses/manifest.json
│   └── Presets/         ← preset-pack/presets + catalogue
├── Scenes/
│   ├── Bootstrap.unity
│   ├── CharacterCreator.unity
│   └── Environments/
├── Scripts/
│   ├── Import/
│   ├── Runtime/
│   │   ├── Morphs/
│   │   ├── Rig/
│   │   └── Shading/
│   └── UI/
├── Editor/
└── Settings/
```

And at the Unity project root, sibling to `Assets/`:

```
RawData/
├── meshes/        ← 88 files, 130.3 MB
├── textures/      ← 78 files, 31.5 MB
├── poses/         ← 73 files, 0.4 MB
├── catalogue/     ← 25 files, 1.9 MB
├── morphs/        ← 30 files, 75.2 MB
├── bodyslide/     ← 8 files, ~26 MB
├── rooms/         ← 7 files, 94.5 MB
├── animations/    ← animations.glb, 2.0 MB
├── hair/          ← 5 files, 29.8 MB
└── eyes/          ← 27 files, 1.5 MB
```

> [!TIP]
> Keep the raw `.json` / `.tri` / `.osd` files **outside** `Assets/`. Unity's asset database will otherwise try to import a 16 MB `.osd` as a `TextAsset` and stall. Read them via `File.ReadAllBytes(Path.Combine(Application.dataPath, "../RawData/..."))`.

---

## 5. Copy the filtered asset set

`public/assets` in this repo is **6,770.4 MB across 6,184 files**, and most of it is *not* in git — see [ASSET_SETUP.md](./ASSET_SETUP.md) for how the Google Drive ZIPs work. Unity needs **~394 MB** of the total. Copy deliberately.

### Copy these

| Source (in this repo) | Files | Size | Destination |
|---|---|---|---|
| `public/assets/preset-pack/meshes/` | 88 | 130.3 MB | `RawData/meshes/` |
| `public/assets/preset-pack/textures/` | 78 | 31.5 MB | `RawData/textures/` |
| `public/assets/preset-pack/poses/` | 73 | 0.4 MB | `RawData/poses/` |
| `public/assets/preset-pack/catalogue/` | 25 | 1.9 MB | `RawData/catalogue/` |
| `public/assets/morphs/` | 30 | 75.2 MB | `RawData/morphs/` |
| `public/assets/bodyslide/` — `.osd`, `.osp`, `.xml` only | 8 | ~26 MB | `RawData/bodyslide/` |
| `public/assets/rooms/` | 7 | 94.5 MB | `RawData/rooms/` |
| `public/assets/animations/animations.glb` | 1 | 2.0 MB | `RawData/animations/` |
| `public/assets/hair/` | 5 | 29.8 MB | `RawData/hair/` |
| `public/assets/eyes/` | 27 | 1.5 MB | `RawData/eyes/` |

`RawData/` total: **~394 MB**. That is your real starting payload.

The bodyslide files that matter: `UBE SE 2.0 - Necoco Body.osd` (16.48 MB, 236 blocks), `UBE SE 2.0 - Necoco Hand.osd` (5.66), `UBE SE 2.0 - Necoco Feet.osd` (3.47), the three matching `.osp`, plus `0NecocoSliders.xml` and `1ube.xml`.

### Do NOT copy these

| Excluded | Size | Reason |
|---|---|---|
| `preset-pack/cache/` | **3,673.7 MB** / 3,999 files | 54% of all assets. Derived cache — regenerate or drop. |
| `wardrobe/` | **1,816.1 MB** / 379 files | `.nif` + `.dds` outfit meshes. Bake-time only; not needed to prove the pipeline. |
| `preset-pack/meshes` beyond the 88 core | — | Alternate body/head resolutions; add per-feature later. |
| `bodyslide/neco_morphs_cache.json` | **34.4 MB** | Pre-baked dense morph cache. You are rebuilding this in Burst. |
| `mo2/` | 282.0 MB | Legacy fallbacks; the filtered set above supersedes it. |

> [!WARNING]
> If you drag the whole `public/assets` folder onto the Project window, Unity will spend 20–40 minutes importing 6.77 GB, will fail on `.osd` and `.tri` as unknown binary types, and will balloon `Library/` past 8 GB. Copy per-folder, and only the folders in the first table.

---

## 6. Import settings

For every mesh in `RawData/meshes/`, these are the settings that matter:

| Setting | Value | Because |
|---|---|---|
| Read/Write | **Off** | Meshes are built from JSON in code, not edited at runtime |
| Mesh Compression | **Off** | 32,512 verts at 3 floats — compression introduces drift you will fight later |
| Optimize Mesh | **Off** | Reordering vertices breaks the identity mapping the `.osd` and `.tri` deltas rely on |
| Import BlendShapes | On (if you ship any Unity-authored meshes) | — |
| Normals | **Import** | Authored normals exist in the JSON; do not recalculate |
| Tangents | Calculate MikkTSpace | Needed for the skin shader |
| Skinning | 4 Bones | Exactly matches the data |

For textures: normal maps must have **sRGB off**; skin/albedo maps **sRGB on**. `.dds` is not used in v1 — the pack textures are `.png` / `.webp` inside `preset-pack/textures`.

---

## 7. The three parsers, ported to C#

These layouts are verified against the working TypeScript in this repo. Do not re-derive them.

### 7a. `.tri` — FaceGen morph ([lib/morphs/triParser.ts](../lib/morphs/triParser.ts))

```
offset 0    : char[8]   "FRTRI003"
offset 8    : int32     numVerts
offset 12   : int32     numTris
offset 28   : int32     numUvs
offset 32   : int32     flags        (bit 0 = tri-UV indices present)
offset 36   : int32     numMorphs
offset 64   : begin morph region (after base verts / tris / UVs / triUVs)
```

Per morph, in order:

```
uint32   nameLen
byte[]   name          (nameLen bytes, ASCII)
float32  scale
int16[3] x numVerts    ← deltas, interleaved x, y, z
```

`scale` is almost always `1.0`. The **deltas are in Skyrim NIF units and must be swizzled and scaled**:

```csharp
static readonly float K = 0.01288f;   // NIF → render scale, matches triParser.ts
Vector3 SwizzleDelta(short dx, short dy, short dz, float s) =>
    new Vector3(dx * s * K, dz * s * K, dy * s * K);
```

Note the order: output **y takes the input z**, output **z takes the input y**. Getting this backwards produces a face that morphs sideways.

### 7b. `.osd` — BodySlide binary ([lib/bodyslide/osdParser.ts](../lib/bodyslide/osdParser.ts))

```
offset 0    : byte[4]   { 0x00, 0x44, 0x53, 0x4F }  ("\0DSO")
offset 4    : uint32    version    (== 1)
offset 8    : uint32    blockCount (236 for "UBE SE 2.0 - Necoco Body.osd")
offset 12   : begin blocks
```

Per block:

```
byte     nameLen
byte[]   name          (nameLen bytes)
uint16   diffCount
diffCount × 14 bytes:
    uint16 vertIdx
    float32 dx
    float32 dy
    float32 dz
```

> [!CAUTION]
> **14 bytes is not a padding-friendly struct size.** Do not declare `struct Diff { ushort i; float x, y, z; }` and blit it — C# pads that to 16 bytes and corrupts every read after the first. Use `[StructLayout(LayoutKind.Sequential, Pack = 1)]` or read field-by-field. The TypeScript reads sequentially for exactly this reason.

`DEFAULT_UBE_BODY_VERTEX_COUNT` is **32,512**. The canonical `.osd` blocks *canonical density* into far fewer user-facing sliders — see [lib/bodyslide/categories.ts](../lib/bodyslide/categories.ts).

### 7c. Sparse → dense

The `.osd` stores sparse deltas (typically tens to low hundreds per block). Unity BlendShapes need dense ones. Expand into a pooled buffer:

```csharp
// Reused across all morphs — never allocate 236 × 32512 × 12 bytes at once.
NativeArray<float3> dense = new(32512, Allocator.Persistent);

void ExpandBlock(Block b, NativeArray<float3> dense) {
    dense.Clear();                                  // Burst-friendly memset
    foreach (var d in b.Diffs)
        dense[d.Index] = new float3(d.X, d.Z, d.Y) * K;
}
```

Then `mesh.AddBlendShapeFrame(name, 100f, dense.Reinterpret<float>().ToArray(), null, null)`.

> [!IMPORTANT]
> All 236 blocks baked dense is **236 × 32,512 × 12 bytes ≈ 1.1 GB**. This is the single biggest trap in the port. Reuse one `NativeArray`, add frames one at a time, and let Unity copy each into its own compact storage. Never hold them all in managed memory.

---

## 8. Build the body skinned mesh

Source: `preset-pack/meshes/bodyMesh-0a8d1bf0f3bb1b2c.json` (5 MB). Verified key set:

```
vertexCount   32512
triangleCount 63180
positions     97536   (32512 × 3)
normals       97536
uvs           65024   (32512 × 2)
indices       189540  (63180 × 3)
bones         333     { name, parent, world[12] }
skinIndex     130048  (32512 × 4)
skinWeight    130048  (32512 × 4)
```

A clean, direct mapping. No repacking, no influence truncation — **4 influences per vertex is exactly Unity's `BoneWeight` limit**.

```csharp
var mesh = new Mesh { name = "UBE_Body" };
mesh.indexFormat = IndexFormat.UInt32;        // 32,512 verts fits UInt16, but UInt32 is safer
mesh.SetVertices(positionsAsVector3);
mesh.SetNormals(normalsAsVector3);
mesh.SetUVs(0, uvsAsVector2);
mesh.SetTriangles(indices, 0);

var weights = new BoneWeight[vertexCount];
for (int i = 0; i < vertexCount; i++) {
    weights[i] = new BoneWeight {
        boneIndex0 = skinIndex[i*4+0], weight0 = skinWeight[i*4+0],
        boneIndex1 = skinIndex[i*4+1], weight1 = skinWeight[i*4+1],
        boneIndex2 = skinIndex[i*4+2], weight2 = skinWeight[i*4+2],
        boneIndex3 = skinIndex[i*4+3], weight3 = skinWeight[i*4+3],
    };
}
mesh.boneWeights = weights;
```

### Bone transforms

Each bone's `world` is a **12-float, row-major 3×4 matrix** — rotation (9 floats) then translation (3 floats) — in **Skyrim centimeters**, Z-up.

```csharp
// Translation: (x, y, z) → (x, z, y) * 0.01288
// Rotation: swizzle the 3×3 the same way — swap rows/cols 1 and 2,
//           then negate one axis to keep it right-handed.
// Safest route: build a Matrix4x4, apply the axis swap as a basis change,
//           then Matrix4x4.TRS with recovered position/quaternion.
```

Sanity check: `NPC COM [COM ]` must land at approximately **z = 0.887 m** (`68.911301 × 0.01288`). If your root bone is at 68 metres, you forgot the scale. If it is at 0.887 but rotated 90° about X, you forgot the swap.

> [!WARNING]
> **The bone tree is not a chain.** `NPC Belly`, `NPC L/R Butt`, and the twist bones parent directly to `Scene Root` rather than through `NPC Pelvis`. Honor the `parent` field literally; do not walk the list assuming depth order. Build a name→`Transform` dictionary first, then link in a second pass.

Then:

```csharp
var smr = go.AddComponent<SkinnedMeshRenderer>();
smr.sharedMesh = mesh;
smr.bones = boneTransforms;   // exactly 333, in the same order skinIndex refers to
smr.rootBone = sceneRootTransform;
```

`smr.bones.Length == 333` is your pass condition.

---

## 9. Build the head — this is the hard part

Source: `preset-pack/meshes/headMesh-96612a53f30f4e56.json` (1.2 MB). Verified key set:

```
vertexCount   11498
triangleCount 22044
positions     34494
normals       34494
uvs           22996
indices       66132
```

> [!IMPORTANT]
> **The head has no `bones`, no `skinIndex`, and no `skinWeight`.** It is an unskinned `Mesh`. All facial skinning in the web app is **synthesized at runtime** in [lib/head/rig.ts](../lib/head/rig.ts) — `createRig()` (L237–L332), `applyFacialWeights()` (L141–L230), `applyCreationEngineWeight()` (L454–L488). Roughly 537 lines of hand-written weighting logic.

There is no import path for the head. You must port that file.

Practical sequence:

1. Build the head `Mesh` exactly as in §8, minus the weights.
2. Port `createRig()` → produce the facial bone list (eyes, jaw, brows, lids, lips) as `Transform`s parented under the head bone.
3. Port `applyFacialWeights()` → `BoneWeight[11498]`. This uses region pivots and distance falloff; it is the bulk of the work.
4. Assign the `SkinnedMeshRenderer` and verify by rotating one bone — an eyelid, say — and watching the same vertices move as on http://localhost:3000.

Budget **3–5 days** for this step alone. Do not attempt it before §8 passes.

> [!NOTE]
> The head `.tri` morphs are all **11,498** verts, matching this mesh. But [lib/head/sculptPayload.ts](../lib/head/sculptPayload.ts) declares `CANONICAL_HEAD_VERTICES = 11761`, and `morphs/ube/index.json` ships a `headSeamMap11761` array of length 11,761. Two index spaces coexist (blocker 2 in the plan). When you port, use **11,498** for mesh operations and treat `headSeamMap11761` as a translation table only.

---

## 10. First morph — prove the pipeline

Pick the smallest `.tri` that still moves something visible: `morphs/ube/face_brows.tri` (0.2 MB, 11,498 verts).

```csharp
var tri = TriParser.Parse(File.ReadAllBytes(triPath));
var deltas = tri.Morphs["..."][0];              // dense float3[11498], already swizzled + scaled
headMesh.AddBlendShapeFrame(name, 100f, ToFloatArray(deltas), null, null);
```

Then one OSD slider: parse `UBE SE 2.0 - Necoco Body.osd`, take **one** block, expand sparse→dense into the pooled buffer, `AddBlendShapeFrame` on the body.

Verify visually:

- `SkinnedMeshRenderer.SetBlendShapeWeight(index, 0f)` → matches web at slider 0.
- `SetBlendShapeWeight(index, 100f)` → matches web at slider 1.
- The body must not shear, twist, or drift in world space. If it does, the bone swizzle is wrong, not the morph.

> [!WARNING]
> **Do not "Export GLB from the web app and import it into Unity."** [lib/exportGlb.ts](../lib/exportGlb.ts) contains **zero** `morphTarget` / `blendShape` references — verified by full-file regex. The export silently drops all 236 BodySlide sliders and all 27 `.tri` morphs. The exporter must gain morph support before it is ever used as a Unity ingest path.

---

## 11. Pass/fail gate

Setup is done when one scene shows:

- [ ] Body: 32,512 verts, 333 bones, T-pose, no vertex collapse
- [ ] Head: 11,498 verts, rigged via the ported `rig.ts`, an eyelid moves correctly
- [ ] One `.tri` morph at 0 and 1 matches the web build
- [ ] One `.osd` slider at 0 and 1 matches the web build
- [ ] `Library/` is under 2 GB (if not, `preset-pack/cache` was copied by mistake)
- [ ] Web app still runs at http://localhost:3000 for comparison

If all six pass, Phase 2 onward of [UNITY_MIGRATION_PLAN.md](./UNITY_MIGRATION_PLAN.md) is mechanical. If any fail, fix it here — every later phase assumes a clean ingest.

---

## What NOT to do

| Don't | Why |
|---|---|
| Copy `preset-pack/cache/` | 3.67 GB of derived data, 54% of the asset payload |
| Copy `wardrobe/` in v1 | 1.82 GB of `.nif`/`.dds`, bake-time only |
| Import `neco_morphs_cache.json` | 34.4 MB of pre-baked dense morphs — you are rebuilding this |
| Use "Export GLB → import Unity" | Drops every morph target silently |
| Bake all 236 sliders dense at once | ~1.1 GB of `float3`; reuse one buffer |
| Assume the bone list is a chain | Multiple roots under `Scene Root` |
| Skip the `0.01288` scale | The character will be 68 metres tall |
| Build the HUD first | 18,867 LOC across 73 files — 33% of the codebase, needs a working scene underneath it |
| Set Color Space to Gamma | The skin shader and all texture work assume Linear |

---

## Reference: file-to-module map

| Repo file | Unity destination | LOC |
|---|---|---|
| [lib/morphs/triParser.ts](../lib/morphs/triParser.ts) | `Scripts/Import/TriParser.cs` | 138 |
| [lib/bodyslide/osdParser.ts](../lib/bodyslide/osdParser.ts) | `Scripts/Import/OsdParser.cs` | ~200 |
| [lib/head/rig.ts](../lib/head/rig.ts) | `Scripts/Runtime/Rig/FacialRig.cs` | 537 |
| [lib/character/skeleton.ts](../lib/character/skeleton.ts) | `Scripts/Runtime/Rig/SkeletonRegistry.cs` | 520 |
| [lib/bodyslide/morphLoader.ts](../lib/bodyslide/morphLoader.ts) | `Scripts/Runtime/Morphs/MorphLoader.cs` | 682 |
| [lib/bodyslide/categories.ts](../lib/bodyslide/categories.ts) | `Scripts/Runtime/Morphs/Categories.cs` | 595 |
| [lib/morphs/facialExpressionMorphs.ts](../lib/morphs/facialExpressionMorphs.ts) | `Scripts/Runtime/Morphs/Expressions.cs` | 546 |
| [components/scene/SkinShader.ts](../components/scene/SkinShader.ts) | `Scripts/Runtime/Shading/SkinShader.shader` | 359 |
| [lib/character/wiggleDriver.ts](../lib/character/wiggleDriver.ts) | third-party cloth asset, or Burst job | 222 |
| [lib/presetIO.ts](../lib/presetIO.ts) | `Scripts/Runtime/Presets/PresetIO.cs` | 842 |
