# Tech Stack Audit — skycreation-ube

> Written 2026-12-14. Companion doc: [HUB_GAME_MIGRATION_PLAN.md](./HUB_GAME_MIGRATION_PLAN.md).

Checked against `package.json` deps (`three@0.187.0`, `@react-three/fiber@9.8.2`, `@react-three/drei@10.7.9`, `@react-three/postprocessing@3.2.2`, `postprocessing@6.39.6`, `zustand@5.0.16`, `wiggle@^0.0.17` — no other 3D/game libs installed) plus codebase search.

## 1. Camera, Motion & Controls

| Item | Status | Notes |
|---|---|---|
| `camera-controls` / drei `<CameraControls>` | **[Missing]** | Not installed, no `setLookAt`/`CameraControls` usage anywhere. Camera is hand-rolled: a custom `CameraRig` in `components/scene/CharacterScene.tsx` drives `camera.position`/`lookAt` directly via framing math (`FRAMING_SPECS`, `goldenRatioOffset`). |
| `maath/easing` | **[Partial]** | `maath` itself not a dependency. Damping exists but via `THREE.MathUtils.damp` (three's built-in, same frame-rate-independent exponential decay as `maath/easing`'s `damp`) — see `CharacterScene.tsx` lines ~595-638. Functionally equivalent, just not the `maath` package. |
| `ecctrl` + `@react-three/rapier` | **[Missing]** | No physics engine, no character controller. Confirmed no `rapier`/`RigidBody`/`ecctrl` imports (only lockfile noise). This is a static character viewer, not a movement/collision game yet. |

## 2. Performance, Stutter & Asset Loading

| Item | Status | Notes |
|---|---|---|
| `three-mesh-bvh` | **[Missing]** | Not installed, no `computeBoundsTree`/`acceleratedRaycast`. Raycasting (if any, e.g. gizmos) uses three's default brute-force BVH-less raycast. |
| `KTX2Loader` / `@gltf-transform/cli` | **[Missing]** | Confirmed — all skin/hair/outfit textures are plain PNG/WEBP loaded via `THREE.TextureLoader` (see `SkinnedPart.tsx`, `AuthoredPart.tsx`). This is the texture-decode stutter source identified in profiling. Only reference to KTX2 is a doc note in `.agents/skills/blender-export-pipelines/references/godot-web.md` (Godot pipeline, unrelated to this app). |
| `comlink` / Web Workers | **[Missing]** | No `new Worker(...)`, no `comlink`. All `.nif`/`.osd`/`.glb` parsing and export (`lib/exportGlb.ts`, `lib/bodyslide/*`) run on the main thread. |
| `<PerformanceMonitor>` / `<AdaptiveDpr>` | **[Missing]** | Not used. DPR is set manually from a persisted setting in `GraphicsRuntimeBridge.tsx` (`renderScale` user setting → `setDpr`), not adaptively from measured frame time. |
| `r3f-perf` | **[Missing]** | Not installed. A custom `StatsProbe.tsx` exists reading `gl.info` (draw calls etc.) each frame — bespoke, not `r3f-perf`, no texture-memory panel. |
| `THREE.BatchedMesh` | **[Missing]** | No usage. Not applicable yet — no static room-prop scene exists (current scene is one character + backdrop/studio set, not a multi-prop room). |
| `<ContactShadows frames={1}>` | **[Missing]** | drei's `ContactShadows` not used. Shadowing is a real-time `DirectionalLight` + shadow map (`key.shadow.mapSize`, `SHADOW_QUALITY_SPEC`), re-rendered every frame rather than baked once. |
| Browser Cache API / `THREE.Cache.enabled` | **[Partial]** | `THREE.Cache.enabled` is **not** set (each `SkinnedPart`/`AuthoredPart` effect creates a fresh `new THREE.TextureLoader()` with no shared cache). HTTP-level caching does exist: `next.config.ts` + `lib/mo2/httpCache.ts` and several `app/api/mo2/*` routes set `Cache-Control` headers for the asset/manifest APIs. So HTTP caching is implemented for some endpoints; the Three.js-side texture-decode cache is not. |
| Decoupled slider updates | **[Partial]** | `SkinShader.ts`'s `updateSkinUniforms`/`updateSkinGloss` do push live GLOSS/SSS changes straight into existing shader uniforms without a material recompile or React re-render. However `computeVertexNormals()` in `lib/bodyslide/applyMorphs.ts` runs synchronously on every morph apply, not deferred/throttled, and most slider state still lives in Zustand `useCharacter`/`useGraphicsSettings` stores that re-render subscribing components on change. No dedicated transient-ref layer bypassing React for all sliders. |
| Single-active half-res planar mirror | **[Partial]** | `MeshReflectorMaterial` is used once for the studio floor (`BackgroundStage.tsx`, gated by `floorVisible && reflectionStrength > 0.02` — i.e. it already turns off when not needed). But there is exactly one reflector by design, and resolution/`blur` params weren't confirmed as explicitly half-res. |
| `AgX` tone mapping + `multisampling={0}` | **[Partial]** | `EffectComposer multisampling={fx.smaa ? 0 : 4}` exists and is conditionally 0 (`CharacterScene.tsx`) — but it's 0 only when SMAA is on (4 otherwise), and default tone mapping is `THREE.ACESFilmicToneMapping`, not `AgXToneMapping`. No `AgX` usage found anywhere. |

## 3. Game Systems, AI NPCs & Audio

| Item | Status | Notes |
|---|---|---|
| `yuka` / `recast-navigation` | **[Missing]** | No NPC steering or navmesh code; not installed. There is no NPC/AI system in this codebase at all — it's a single-character creator/viewer. |
| Spring Bones (`@pixiv/three-vrm` or `verlet-js`) | **[Missing]** as a library, **[Partial]** as a concept | Neither package is installed/used. But `SecondaryPhysics.tsx` + `wiggle` (the one physics-adjacent dependency actually installed) and `lib/character/wiggleDriver.ts`/`secondaryBones.ts` implement bespoke hair/cloth secondary motion — same goal (spring-like bone jiggle), different, hand-rolled implementation. |
| `howler` | **[Missing]** | No audio library installed or imported anywhere. No spatial/UI/NPC audio system exists. |
| `rhubarb-lip-sync` / Web Audio FFT visemes | **[Missing]** as audio-driven, **[Partial]** as morph plumbing | No TTS/audio viseme pipeline. But the morph *target* side already exists: `facialExpressions` weights in `lib/store.ts`, `lib/morphs/facialExpressionMorphs.ts`, `gpuMorphUtils.ts`, and mouth-shape handling in `HeadModel.tsx`/`PosePanel.tsx` — so if an audio-driven viseme driver were added, the morph target plumbing to receive it is already there. |
| `inkjs` | **[Missing]** | No dialogue/story engine; not applicable (no NPC dialogue system exists). |
| `xstate` | **[Missing]** | No finite state machine library. Mode switching (`studioStep`, `primaryTab`, `editMode`) is plain Zustand string/enum state, not an explicit FSM. |
| `tunnel-rat` | **[Missing]** | Not installed. `FaceGizmo.tsx` uses drei's `Html`/`createPortal` directly to inject DOM from inside the Canvas — a different, more manual mechanism for the same Canvas→DOM problem `tunnel-rat` solves. |
| `motion` / Framer Motion | **[Missing]** | Not installed. HUD transitions, if animated, are CSS/Tailwind-driven, not JS-animation-library-driven. |
| `IndexedDB` | **[Implemented]** | Real usage: `lib/head/dynamicStorage.ts` opens a DB directly via `window.indexedDB`, and `lib/outfits/library.ts` / `lib/presets/library.ts` persist preset/outfit data through it (confirmed by their own check scripts `check_preset_library.cjs`, `check_outfit_sets.cjs`). This is the one fully-built item on the list. |

## Summary

- **Fully implemented:** `IndexedDB` persistence only.
- **Partial (bespoke equivalent, not the named library):** frame-rate-independent damping (`THREE.MathUtils.damp` vs `maath`), HTTP caching (vs `THREE.Cache`), live uniform updates (vs full decoupled-slider architecture), single floor reflector, conditional multisampling (vs AgX+always-0), secondary-motion jiggle (vs real spring bones), morph-target plumbing (vs full viseme pipeline).
- **Missing outright:** everything physics/navigation/dialogue/FSM/audio-related, `three-mesh-bvh`, KTX2 compression, Web Workers, drei perf/DPR helpers, `r3f-perf`, `BatchedMesh`, `ContactShadows`, `tunnel-rat`, Framer Motion.

Project is currently a **single-character creation/viewer tool** — most "game systems" items (NPCs, dialogue, navmesh, audio) are architecturally not applicable yet since there's no game loop or multi-NPC scene to plug them into. The performance items (KTX2, Web Workers, mesh-BVH) are the most actionable near-term given the stutter root cause confirmed in `SkinnedPart.tsx`/`AuthoredPart.tsx`.
