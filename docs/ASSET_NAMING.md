# Asset Naming Convention

Blender node names are the only contract between the artist and the runtime. `SceneStage` already matches exact strings (`hiddenNodes: ['Wall_Front_Wood', 'Geisha_Ceiling', ...]`), so a typo in Blender is a silent bug in TypeScript. This documents the pattern so names can also be *parsed* later.

## Format

```
<PascalCase_With_Underscores>
```

Existing names in `geisha_room.glb` already follow this (`Vanity_Table`, `Katana_Rack`, `Wall_Left_Gate`). Keep it — no new casing.

## Prefix Table

The first segment is the **category**. It decides how the runtime treats the node.

| Prefix | Meaning | Runtime use |
| --- | --- | --- |
| `Door_` | Traversable doorway | Door hotspot + prefetch target |
| `Spawn_` | Player spawn marker | `SceneDefinition.spawns` |
| `Hotspot_` | Interaction point | `SceneDefinition.hotspots` |
| `Wall_`, `Floor_`, `Ceiling_` | Room shell | `hiddenNodes`, camera bounds |
| `Prop_` | Interactable furniture | Collider authoring |
| `Deco_` | Non-interactive dressing | Nothing — pure art |
| `Light_` | Authored light (if any) | Accent lights |
| `Cam_` | Blender camera | Always in `hiddenNodes` |
| `FX_` | Particles / volumetrics | Disabled in low quality |

## Suffix Segments

After the prefix, `<Name>_<Variant>_<Direction>`, all optional but ordered.

```
Door_Shoji_North
Door_Shoji_North_L        ← left leaf of a double door
Spawn_DoorShojiNorth_In   ← inside-facing spawn
Spawn_DoorShojiNorth_Out  ← outside-facing spawn
Prop_Vanity_Table
Deco_Petals_Tatami
```

Allowed directions: `North`, `South`, `East`, `West`, `L`, `R`, `In`, `Out`, `Upper`, `Lower`.

## Linking Door → Spawn

A door and its two spawns share a **stem**:

| Node | Stem |
| --- | --- |
| `Door_Shoji_North` | `ShojiNorth` |
| `Spawn_ShojiNorth_In` | `ShojiNorth` |
| `Spawn_ShojiNorth_Out` | `ShojiNorth` |

Runtime rule: door `Door_<Stem>` uses `Spawn_<Stem>_Out` when leaving and `Spawn_<Stem>_In` when arriving. No ID mapping table needed.

## Rules

1. **One node, one name.** No duplicates in a GLB — `collectByName` takes the first match.
2. **No spaces, no dots, no `[`/`]`.** Three.js `PropertyBinding` reads brackets as array syntax (same reason `glbClipRetarget` binds tracks by UUID).
3. **Names are stable.** Renaming a node breaks `hiddenNodes`, colliders, and any hotspot referencing it.
4. **Pivot at the interaction origin.** A `Door_` node's origin is the hinge; a `Spawn_` node's origin is the feet position. The runtime reads `position` directly.
5. **`Deco_` never gets a collider.** If it needs collision, it's a `Prop_`.

## Current Geisha Names (rename when touched)

Three nodes predate this convention:

| Now | Should be |
| --- | --- |
| `Gate_Claustra_Screen` | `Door_Claustra_West` |
| `Katana_Rack` | `Prop_Katana_Rack` |
| `Sashimono_Banner` | `Deco_Sashimono_Banner` |

Not worth a rename pass on its own — fix them the next time the room GLB is opened.

## Deferred

`ponytail:` a `scripts/check_asset_names.cjs` that walks a GLB and rejects unknown prefixes. Add when a second room exists and the convention can drift. One room cannot drift.
