# CC-Kit Roadmap

## Part 1: Browser App Wrap-Up (`cc-kit-react`)

Goal: Polish `cc-kit-react` into a self-contained, long-term browser-based Skyrim / UBE / 0NecocoSliders Character Creator & Asset Studio that also serves as an asset/GLB bridge to UE5.

### 1. Interactive Room & Single-Focus Stations (GTA-Style Flow)
Replace the all-in-one editor feel with an interactive room where each station controls **one focused area** of customization, paired with its own `Anchor_*`, `CAM_*`, animation/pose, and dedicated Wuxia panel:

| Station | Scene Markers | Action / Pose | Focused HUD Panel |
| :--- | :--- | :--- | :--- |
| **1. Salon Chair** | `Anchor_Salon`, `CAM_Salon_Hair` | Seated / mirror idle | Hairstyles, bangs/extensions, 2D Hair Dye (base/roots/tips), eyebrows & color sync |
| **2. Vanity Mirror** | `Anchor_Vanity`, `CAM_Vanity_Face` | Seated close-up | Facial sculpt sliders, eyes/irises, lashes, multi-layer makeup (lip, eye, blush, liner) |
| **3. Full-Length Mirror** | `Anchor_Body`, `CAM_FullBody` | Neutral / idle pose | Physique (0NecocoSliders grouped by Upper / Torso / Lower / Details + Skeleton Scale) |
| **4. Spa / Skincare Corner** | `Anchor_Spa`, `CAM_Spa_Skin` | Relaxed / standing | Skin tone, pores/complexion, wetness/gloss, SSS, freckles, scars, tattoos & body overlays |
| **5. Walk-In Wardrobe** | `Anchor_Wardrobe`, `CAM_FullBody` | Standing / turn idle | Outfit sets, modular clothing slots, accessories, material/color tinting, visibility toggles |
| **6. Center Stage** | `Anchor_Stage`, `CAM_Stage_Orbit` | Custom clips | Poses, animations (idle/sit/lie/action), facial expressions, eye-gaze target, playback speed |
| **7. Camera & Lighting Rig** | `Anchor_Stage`, `CAM_Portrait` / Free | Active pose | Key/fill/rim lights, HDRI/backdrop, ENB & ReShade (DoF, bloom, LUT, vignette), focal length |
| **8. Studio Desk / Terminal** | `Anchor_Desk`, `CAM_Desk` | Overview / preview | Lookbook preset slots, `.jslot` / BodySlide `.xml` import/export, before/after compare, GLB/FBX export |

- **Interaction Flow**:
  - Room overview / free camera (or clickable station markers in 3D space).
  - Clicking a station snaps/transitions the character to `Anchor_*`, plays the station pose, glides the camera to `CAM_*`, and opens only that station's Wuxia panel.
  - Pressing `Escape` (or Back) smoothly exits the station back to the room view.

### 2. Repo Cleanup & Long-Term Stability
- **Declutter `scripts/`**: Remove/archive the 27 unreferenced one-off `check_*` / `test_*` / `verify_*` / `diag_*` scripts not wired into `package.json`.
- **Save/Load & Session Reliability**: Ensure session persistence, `.jslot` presets, BodySlide `.xml` presets, and default settings load cleanly with zero broken paths.
- **GLB Export Bridge**: Keep character/pose/animation GLB export clean and reliable so any character built here can be dropped into UE5 anytime.

---

## Part 2: New Native UE5 Project (`CCKitUE5`)

Goal: Build a completely fresh, native Unreal Engine 5 project on `D:\` without Skyrim `.nif`/`.osd` runtime dependencies.

### 1. Environment & Project Setup
- Install **UE 5.5** (or 5.4) and **Visual Studio 2022 Community** on `D:\`.
- Create a blank **C++** UE5 project (`D:\Projects\CCKitUE5`) with Maximum Quality / Lumen enabled.
- Initialize studio workflow via the installed `claude-game-studio` plugin (`/setup-engine` → Unreal, `/start`).

### 2. Core Architecture
- **Base Character & Customization**: Native **UE5 Manny/Quinn + MetaHuman** with the built-in **Mutable** plugin for runtime sliders, outfit/hair swapping, color pickers, and texture overlays.
- **Rendering**: Lumen lighting, Subsurface Profile skin shaders, Groom (`.abc`) hair, and native Post Process Volumes.
- **UI**: **CommonUI** / UMG recreation of the Wuxia two-level HUD (or interactive station flow).
- **Optional Bridge**: Import exported `.glb`/`.fbx` characters or props from `cc-kit-react` via Interchange / `glTFRuntime` whenever needed.
