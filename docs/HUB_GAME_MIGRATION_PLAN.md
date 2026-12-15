# skycreation-ube: Character Creator → Hub Game Migration Plan

> Written 2026-12-14. Companion doc: [TECH_STACK_AUDIT.md](./TECH_STACK_AUDIT.md) (full library-by-library status).

## Current architectural bottlenecks (confirmed in code)

- **[lib/store.ts](../lib/store.ts) — one `CharacterState` interface, ~467 lines, one Zustand store.** Everything (character sliders, camera framing, FX, UI tabs) lives in a single flat global. A hub game needs per-scene state (room A's lamp is on, NPC B's trust level) that doesn't belong in a "character" store at all. Bolting room/NPC/dialogue state onto this object compounds the monolith; splitting it after the fact means re-threading every selector that currently assumes one global state.
- **`CameraRig` in [components/scene/CharacterScene.tsx](../components/scene/CharacterScene.tsx) — ~311 lines of hand-rolled framing math (`FRAMING_SPECS`, `goldenRatioOffset`, yaw/pitch locking) hardcoded for "look at one character's face/body."** No concept of "fly to room anchor," "cut to NPC dialogue close-up," or bounded room navigation. This is the single biggest retrofit risk — every camera behavior for the game (room entry, dialogue framing, free-look) will fight this component's assumptions unless replaced first.
- **`SceneContent` in the same file — ~214 lines wiring background + lighting + effects + character together for exactly one subject.** No scene-graph seam for "multiple rooms, each with its own props/lighting/NPCs," or for swapping which room is active without unmounting everything.
- **No FSM anywhere.** Mode switching today is plain string/enum Zustand fields (`studioStep`, `primaryTab`, `editMode`). Fine for a tool's tabs; will not scale to "Explore ↔ Dialogue ↔ Cutscene" transitions with guards, entry/exit effects, and interrupts (e.g. player walks away mid-conversation) without silent bugs.
- **No texture cache/worker layer** (see audit doc): fresh `TextureLoader` per effect, no `THREE.Cache`, no KTX2, main-thread decode. A hub game loads/unloads room and NPC textures constantly on scene transitions — this problem gets strictly worse, not better, with more scenes.

---

## 1. Do Now (Foundational)

| Change | Why early saves rewrite time |
|---|---|
| **Split the store**: separate `useCharacter` (player avatar) from a new `useScene`/`useWorld` store (active room, room-local objects, NPC state) and a `useGameMode` FSM | Every component that reads `useCharacter` today assumes it's the only state. Every week this is deferred, more code (new UI panels, camera logic) gets written against the monolith, multiplying the migration surface later. |
| **Adopt `xstate`** (or a minimal hand-rolled FSM) for game modes (`Explore` / `Station` / `Dialogue` / `Cutscene`) | Mode logic is currently implicit in scattered boolean/enum flags (`editMode`, `focusActive`, `studioStep`). Once dialogue/cutscene code starts branching on these ad-hoc flags, converting to a real FSM means rewriting every call site that mutates them directly instead of dispatching events. |
| **Replace the hand-rolled `CameraRig` with `camera-controls` (drei `<CameraControls>`)** for *scene navigation* (room-to-room glides, bounded look, dialogue cuts), keeping the existing framing math only for the character-creator "inspect face/body" mode | `CameraRig` is ~311 lines of math tightly coupled to "one subject, one studio." Multi-room navigation (`setLookAt` glides, collision-bounded orbit) is a different problem; writing it against the current rig means untangling creator-specific assumptions mid-flight instead of starting clean. |
| **Fix texture loading**: shared `THREE.TextureLoader` + bounded GPU texture LRU cache (`lib/threeCache.ts`) | Every new room/NPC adds more swappable textures on the same broken path. Fixing it now touches 2 files (`SkinnedPart.tsx`, `AuthoredPart.tsx`); fixing it after 10 more rooms exist means auditing every new texture call site too. *(Done; KTX2/Basis asset migration deferred to Section 2.)* |
| **Decouple slider/render-loop updates fully** (transient refs or `subscribeWithSelector` for high-frequency values like dialogue camera blend, NPC idle sway) — the pattern already exists in `SkinShader.ts`'s uniform updates, just not used store-wide | Right now most state goes through standard Zustand selectors that re-render subscribers. A hub scene with multiple animated NPCs + camera glides + UI will have far more concurrent "hot" values than a single character's sliders; retrofitting this after React re-render storms show up in profiling is much harder than establishing the pattern as the default now. |
| **Introduce a scene-graph/room abstraction** (even a minimal `<Room id>` wrapper that owns its own props/lights/NPCs and can mount/unmount cleanly) in place of the single always-mounted `SceneContent` | `SceneContent` currently assumes exactly one persistent subject. Every room added without this abstraction becomes another special case bolted into one giant component — the exact opposite of "hub with many rooms." |

---

## 2. Defer Until Feature Build

These plug in at the point you actually build the feature, without touching the core above:

- **`KTX2Loader` / Basis Universal textures** — GPU-compressed textures + worker transcoding. Deferred: `lib/threeCache.ts` (shared `TextureLoader` + 96-entry GPU LRU cache) already eliminates repeat-swap stutter. Add KTX2 conversion + WASM transcoder once multiple rooms/NPCs cause noticeable first-load decode hitches or VRAM pressure.
- **`ecctrl` + `@react-three/rapier`** — third-person movement/collision. Only needed once there's a room to walk around in; adding physics to a single static character today buys nothing.
- **`yuka` / `recast-navigation`** — NPC steering/navmesh. Needs actual NPCs and rooms to navigate first; the FSM/scene split above is the real prerequisite, not this.
- **`inkjs`** — dialogue/story engine. Clean to drop in once there's a Dialogue game-mode state to drive; no reason to design dialogue content structure before the mode exists.
- **`howler`** — spatial/UI/NPC audio. Self-contained; add when there's a scene that needs sound.
- **`rhubarb-lip-sync` / Web Audio FFT visemes** — the morph-target plumbing for this already exists (`facialExpressions` in the store, `facialExpressionMorphs.ts`); only the audio-driven *input* is missing, so this is a thin adapter to add later, not a core change.
- **`three-mesh-bvh`** — accelerated raycasting. Matters once you have raycasts against high-poly room geometry (click-to-interact props); not a problem yet with the current simple gizmo interactions.
- **`comlink` / Web Workers** — offload `.nif`/`.osd`/`.glb` parsing. Worth doing once asset volume grows with more rooms/props, but doesn't block any architecture decision above — can be added incrementally per hot path.
- **`tunnel-rat`** — Canvas→DOM injection. The existing `Html`/`createPortal` pattern in `FaceGizmo.tsx` works; swap only if/when its "caveats" (noted in that file's own comments) actually cause a bug in a new interaction prompt.

---

## 3. Skip / Overkill

- **`THREE.BatchedMesh`** — only pays off with many static, repeated props in one room; premature until room scenes with actual prop density exist. Decide per-room once you see draw-call counts, not now.
- **`<ContactShadows frames={1}>`** — a baked-shadow optimization; current real-time shadow map is fine for a one-character/one-room scene. Revisit only if shadow cost shows up in profiling with multiple static rooms.
- **`r3f-perf`** — already have a bespoke `StatsProbe` reading `gl.info`. Swapping to a library here is a nice-to-have, not a blocker; don't spend time on it now.
- **`<PerformanceMonitor>` / `<AdaptiveDpr>`** — adaptive DPR is solving a problem (sustained low-end frame drops) we haven't hit yet; current manual `renderScale` setting is simpler and sufficient until there's telemetry showing it's needed.
- **`AgX` tone mapping** — a visual-tuning swap from `ACESFilmic`, unrelated to the architecture question; purely cosmetic, do whenever, not urgent.
- **Spring Bones via `@pixiv/three-vrm`/`verlet-js`** — already have bespoke secondary physics (`SecondaryPhysics.tsx` + `wiggle`) doing the same job. Replacing a working system for a "more standard" library is a rewrite with no functional gain for the hub-game goal specifically.
- **`IndexedDB`** — already implemented, nothing to do.

---

## Net takeaway

The actual foundational risk isn't any single missing *package* — it's that **store, camera, and scene composition are all written as if there will only ever be one character in one studio.** Fix those three (store split, FSM, camera abstraction) plus the texture-loading fix before adding game features; everything in section 2 then drops in without touching this core again.

## Suggested execution order (smallest/safest first)

1. **Texture loading fix** — isolated, zero architecture risk, fixes the current stutter complaint. Touches only `SkinnedPart.tsx`/`AuthoredPart.tsx`.
2. **Store split** — `useCharacter` stays as-is; add empty `useScene`/`useGameMode` stores alongside it. Non-breaking.
3. **FSM for game modes** — once the store split exists, wire a minimal state machine for Explore/Dialogue/Cutscene.
4. **Camera abstraction** — biggest, riskiest (touches `CameraRig`'s ~311 lines). Do last, once room navigation is actually needed.
