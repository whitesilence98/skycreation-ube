# Unity Decisions — Phase 0 Record

Phase 0 of [UNITY_MIGRATION_PLAN.md](./UNITY_MIGRATION_PLAN.md) has no code. It has **decisions**, and they must be written down before any C# is authored — because each one is expensive to reverse later.

Update this file as decisions are made. Anything marked `OPEN` is blocking.

---

## D1. Target platform

- [ ] Desktop only (Windows / Linux)
- [ ] Desktop + mobile
- [ ] Desktop + console

**Consequence if mobile:** the 236-slider compute approach in Phase 3 is not viable — mobile GPUs cannot sustain a compute buffer that size at 60 fps. It forces a "~30 user-facing sliders baked dense" model instead, which caps fidelity below parity.

**Decided:** OPEN

---

## D2. Render pipeline

- [ ] **URP** *(recommended)*
- [ ] HDRP
- [ ] Built-in

**URP** — faster, better documented, cheaper to author custom HLSL for. Skin SSS is not free, so it means writing a custom skin shader to replace `enb_skin_v2` + [SkinShader.ts](../components/scene/SkinShader.ts).
**HDRP** — SSS and skin diffusion ship in the box, which matters for a character creator, but HDRP at this scene complexity is a trap: heavier pipeline, stricter hardware floor, more shader-graph friction.

**Decided:** OPEN

---

## D3. Canonical head vertex count *(blocker 2)*

- [ ] **11,498** — the real mesh and every UBE `.tri`
- [ ] 11,761 — what [sculptPayload.ts](../lib/head/sculptPayload.ts) declares

The mesh is 11,498. The `.tri` deltas are 11,498. The 11,761 figure is a stale declaration, and `morphs/ube/index.json` ships a `headSeamMap11761` table of that length as a translation layer.

**Recommended:** adopt **11,498** as the single truth, keep `headSeamMap11761` as a one-way translation table, and fix the TS declarations so the repo stops disagreeing with its own assets.

**Decided:** OPEN

---

## D4. BodySlide morph strategy *(blocker 3)*

- [ ] All 236 blocks as Unity BlendShapes, sparse-preserved
- [ ] **~30 user-facing sliders dense, rest on demand** *(recommended for v1)*
- [ ] 236 blocks via compute shader over raw buffers

Baking all 236 dense is **≈ 1.1 GB**. The web build avoids this with `morphTargetInfluences` + sparse expansion ([gpuMorphUtils.ts](../lib/morphs/gpuMorphUtils.ts)). v1 should ship the small set that the UI actually exposes and add the rest behind the compute path once Phase 3 is proven.

**Decided:** OPEN

---

## D5. Bone mapping

- [ ] Unity **Humanoid** avatar
- [ ] **Generic** avatar *(recommended)*

Humanoid buys retargeting and Mecanim convenience, but XP32 has bones Unity's Humanoid definition has no slot for, and the facial rig is entirely custom. Generic preserves the 333-bone hierarchy exactly — which is what parity requires.

**Decided:** OPEN

---

## D6. Soft-body replacement *(blocker 5)*

- [ ] Magica Cloth 2 *(paid)*
- [ ] Dynamic Bone *(paid)*
- [ ] Custom Burst `IJob` port of [wiggleDriver.ts](../lib/character/wiggleDriver.ts)
- [ ] Ship v1 without soft body

This is **new work**, not a port. 222 lines of TS become a job system or a purchased asset. Do not schedule it before Phase 5.

**Decided:** OPEN

---

## D7. Scope of v1

- [ ] Character creation only — single grey-box studio scene, skip Phase 6
- [ ] Creator + environments
- [ ] Full game

If it is only the creator, Phase 6 (environments, 1–2 weeks) is unnecessary and the parity gate narrows to the character alone.

**Decided:** OPEN

---

## D8. Web build in parallel?

- [ ] **Yes — keep it running as the parity oracle** *(strongly recommended)*
- [ ] No — commit to Unity and accept losing the reference

The web build is the only working specification of correct behaviour. Deleting it before Phase 9 signs off means every visual judgement becomes memory.

**Decided:** OPEN

---

## D9. Asset ingest path — **already settled, recorded for completeness**

- [x] **Read raw `.tri` / `.osd` / `.json` directly with C# parsers.** Do **not** route through [exportGlb.ts](../lib/exportGlb.ts).

Reason: the exporter emits zero `morphTarget` / `blendShape` data (blocker 1). Any pipeline built on it silently loses the entire morph system. This decision costs one baker (Phase 1) and saves a rewrite of the exporter.

---

## D10. Unity version pin

- [ ] Unity 6000.x LTS, exact patch: `__________`

Record the exact patch once the project is created. The other machines must match it — Unity silently upgrades project files and cannot downgrade.

**Decided:** OPEN
