# Default Look Settings (baked from Edge localStorage, 2026-12-12)

These values are the app's built-in defaults for a fresh browser (empty `localStorage`).
Source of truth in code: `lib/store.ts`, `lib/eye/settings.ts`, `lib/graphicsSettings.ts`.
Character preset slot 2 ("Ice Coffee") loads `public/assets/preset-pack/presets/default2.json`.

## Lighting & Environment
| Setting | Value |
| :--- | :--- |
| Light rig | DRAMATIC (intensity 1.15, fill 0.45, rim 1, azimuth 35°, elevation 20°, key `#fff6ed`) |
| `envMode` | `studio` |
| `envRotation` | 0 |
| `envIntensity` | 0.5 |
| `exposure` | 1 |
| `toneMapping` | `agx` |
| `cameraFov` | 30 |

## ENB
| Setting | Value |
| :--- | :--- |
| `enbPreset` / `enbEnabled` | `enb` / true |
| `enbMix` | 0.57 |
| `reshadeMix` | 1 |
| `sssWarmth` | 1.35 |
| `contrast` / `saturation` | 0.08 / 0.18 |

## ReShade (preset `pure`, all techniques)
| Technique | Settings |
| :--- | :--- |
| DPX | on, strength 0.85, contrast 0.08, colorfulness 0.18 |
| ColorMatrix | on, strength 0.75 |
| SMH split tone | on, shadow `#1f5ea8` 0.18, mid `#f0a654` 0.16, high `#fff6e8` 0.06 |
| Levels | off (black 0.01, white 0.99, gamma 1) |
| Vibrance | off (0.1) |
| Sharpen | on, strength 0.35, clamp 0.12 |
| Vignette | on, darkness 0.42, offset 0.34 |
| Grain | on, opacity 0.035 |

## PostFX
Bloom 0.16 / threshold 0.9 / radius 0.45, vignette 0.48 / 0.34, grain 0.045, floor reflection 1,
fill `#dce6f2`, rim `#f0dfbe`, bounce `#faeee4`.
Colour grade: contrast 0, saturation 1, ambient 2, filter `vanilla`.

## Skin & Face
| Setting | Value |
| :--- | :--- |
| Gloss / SSS / Detail / Sheen | 1 / 0 / 1 / 0 |
| Wetness / Lip wetness | 1 / 0 |
| Normal strength | 0 |
| Skin colour | `#FFFFFF` |
| Brows | `#000000`, opacity 1, gloss 0.15, glossy 0 |
| Lashes | `#1a1412`, opacity 1 |
| Eye | Reiko, variant `reiko-albedo3`, iris size 0.78, cornea gloss 0.9 |

## Body & Physics
Weight 0, physics on, bounciness 0.22, collisions on.

## Graphics
`custom`: render scale 1.25, shadows medium, anisotropy 4, room post-FX `station`, max 60 fps, glass blur on, baked lighting on.

## Character (Ice Coffee preset, slot 2)
Hair `asymmetrical-bob` (`#6A6A6A`), skin `skin-zhizhen-ube`, body `body-zhizhen-ube`,
equipment: top `clothingMesh-c997096dbc77557e`, bottom `clothingMesh-8931d7e315df6aea`,
accessories `clothingMesh-d0457f3b654f73f5` (GlassesA), 4 makeup overlays.
