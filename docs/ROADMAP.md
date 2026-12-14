# CC-Kit Roadmap

## Part 1: Browser App Wrap-Up (`cc-kit-react`)

Goal: Polish `cc-kit-react` into a self-contained, long-term browser-based Skyrim / UBE / 0NecocoSliders Character Creator & Asset Studio that also serves as an asset/GLB bridge to UE5.

### 1. Interactive Room & Single-Focus Stations (GTA-Style Flow)
Replace the all-in-one editor feel with an interactive room where each station controls **one focused area** of customization, paired with its own `Anchor_*`, `CAM_*`, animation/pose, and dedicated Wuxia panel:

| Station | Scene Markers | Action / Pose | Focused HUD Panel |
| :--- | :--- | :--- | :--- |
| **1. Salon Chair** | `Anchor_Salon`, `CAM_Salon_Hair` | Seated / mirror idle | Hairstyles, bangs/extensions, 2D Hair Dye (base/roots/tips), eyebrows & color sync |
| **2. Vanity Mirror** | `Anchor_Vanity`, `CAM_Vanity_Face` | Seated close-up | Facial sculpt sliders, eyes/irises, lashes, multi-layer makeup (lip, eye, blush, liner) |
| **3. Full-Length Mirror** | `Anchor_Body`, `CAM_FullBody` | Neutral / idle pose | Body Preset selector (BodySlide `.xml` presets, quick silhouettes, before/after compare) |
| **4. Gym / Fitness Stage** | `Anchor_Gym`, `CAM_Gym_Body` | Workout / fitness animations | Fine Physique sliders (0NecocoSliders grouped by Upper / Torso / Lower / Details + Skeleton Scale) |
| **5. Spa / Skincare Corner** | `Anchor_Spa`, `CAM_Spa_Skin` | Relaxed / standing | Skin tone, pores/complexion, wetness/gloss, SSS, freckles, scars, tattoos & body overlays |
| **6. Walk-In Wardrobe** | `Anchor_Wardrobe`, `CAM_FullBody` | Standing / turn idle | Outfit sets, modular clothing slots, accessories, material/color tinting, visibility toggles |
| **7. Center Stage** | `Anchor_Stage`, `CAM_Stage_Orbit` | Custom clips | Poses, animations (idle/sit/lie/action), facial expressions, eye-gaze target, playback speed |
| **8. Camera & Lighting Rig** | `Anchor_Stage`, `CAM_Portrait` / Free | Active pose | Key/fill/rim lights, HDRI/backdrop, ENB & ReShade (DoF, bloom, LUT, vignette), focal length |
| **9. Studio Desk / Terminal** | `Anchor_Desk`, `CAM_Desk` | Overview / preview | Full Lookbook slots, `.jslot` import/export, session save/load, GLB/FBX export |

- **Interaction Flow**:
  - Room overview / station selector (clickable markers or station bar).
  - Clicking a station lazy-loads/mounts only that station's `.glb` (with a smooth camera/fade transition), snaps the character to `Anchor_*`, plays the station pose, glides the camera to `CAM_*`, and opens only that station's Wuxia panel.
  - Pressing `Escape` (or Back) smoothly exits the station back to the overview.
- **Performance Strategy (60 FPS WebGL)**:
  - **Swap / Lazy-Load per Station**: Keep a lightweight shared room shell and mount only the active station's `.glb` at a time (unmounting inactive stations) to minimize VRAM, draw calls, and initial load time.
  - **Shared Material Palette**: Normalize station props in Blender with shared PBR materials and baked AO so quality stays consistent across all 9 stations.

### 2. Repo Cleanup & Long-Term Stability
- **Declutter `scripts/`**: Remove/archive the 27 unreferenced one-off `check_*` / `test_*` / `verify_*` / `diag_*` scripts not wired into `package.json`.
- **Save/Load & Session Reliability**: Ensure session persistence, `.jslot` presets, BodySlide `.xml` presets, and default settings load cleanly with zero broken paths.
- **GLB Export Bridge**: Keep character/pose/animation GLB export clean and reliable so any character built here can be dropped into UE5 anytime.

### 3. Animation & Outfit Collision Polish (TODO)
- **Thick-Outfit Hand/Palm Clipping (`lib/character/armCollision.ts`)**: Hands/palms can still clip slightly into bulky skirts/waistbands during close-contact poses (e.g., `Workout Crouch 11`). Future polish: replace/supplement spherical waist/hip colliders with directional capsules or per-outfit surface-offset / contact-socket anchors.
- **Locomotion `animations.glb` Finger Re-Export**: Re-bake and re-export `public/assets/animations/animations.glb` (`Idle` / `Walk` / `Run` / `Sprint`) from `workout_XP32.blend` once ready so locomotion clips also use the fixed `+X` relaxed finger poses in the web app.
